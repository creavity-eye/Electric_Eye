#!/usr/bin/env python3
"""Recorte en color verdadero de Sentinel-2 L2A (10 m) alrededor de un punto, leído por rangos HTTP del COG TCI.

Fuente: Copernicus Sentinel-2 L2A en el catálogo STAC abierto de Element 84 (Earth Search, AWS Open Data,
https://earth-search.aws.element84.com/v1). Licencia de los datos: libre y abierta de Copernicus (cita obligatoria:
«Contains modified Copernicus Sentinel data AAAA»). Sin GDAL ni rasterio: lee la cabecera TIFF, elige las teselas
internas (512 px, DEFLATE) que tocan el recorte y las descomprime con zlib.

Uso:
  python3 execution/recorte_sentinel2.py --lon -97.1573 --lat 25.9967 --radio 900 --salida .tmp/ref/starbase.png \
      [--desde 2025-06-01 --hasta 2026-11-01 --nubes 3]
Escribe el PNG (1 px = 10 m, norte arriba en la cuadrícula UTM) y un .json con escena, fecha, EPSG y cita.
"""
import argparse
import json
import math
import struct
import sys
import urllib.parse
import urllib.request
import zlib

import numpy as np
from PIL import Image

STAC = 'https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items'


def utm(lon, lat, zona):
    """Lon/lat (WGS84) a UTM norte/sur de la zona dada (fórmula de Krüger, error < 1 mm)."""
    a, f = 6378137.0, 1 / 298.257223563
    k0 = 0.9996
    e2 = f * (2 - f)
    ep2 = e2 / (1 - e2)
    lon0 = math.radians((zona - 1) * 6 - 180 + 3)
    phi, lam = math.radians(lat), math.radians(lon)
    N = a / math.sqrt(1 - e2 * math.sin(phi) ** 2)
    T = math.tan(phi) ** 2
    C = ep2 * math.cos(phi) ** 2
    A = math.cos(phi) * (lam - lon0)
    M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * math.sin(2 * phi)
             + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * math.sin(4 * phi) - (35 * e2 ** 3 / 3072) * math.sin(6 * phi))
    x = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000
    y = k0 * (M + N * math.tan(phi) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24
                                        + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720))
    if lat < 0:
        y += 10000000
    return x, y


def rango(url, a, b):
    req = urllib.request.Request(url, headers={'Range': f'bytes={a}-{b - 1}', 'User-Agent': 'ee-referencias/1.0'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def leer_ifd(buf, off, bo):
    n = struct.unpack(bo + 'H', buf[off:off + 2])[0]
    tags = {}
    tam = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 12: 8, 16: 8}
    fmt = {1: 'B', 2: 'c', 3: 'H', 4: 'I', 5: 'II', 7: 'B', 12: 'd', 16: 'Q'}
    for i in range(n):
        e = buf[off + 2 + i * 12: off + 14 + i * 12]
        tag, typ, cnt = struct.unpack(bo + 'HHI', e[:8])
        t = tam[typ] * cnt
        if t <= 4:
            datos = e[8:8 + t]
        else:
            p = struct.unpack(bo + 'I', e[8:12])[0]
            datos = buf[p:p + t] if p + t <= len(buf) else None
        if datos is None:
            tags[tag] = ('lejos', typ, cnt, struct.unpack(bo + 'I', e[8:12])[0])
            continue
        if typ in (1, 7):
            v = list(datos)
        elif typ == 2:
            v = datos
        elif typ == 5:
            v = struct.unpack(bo + 'I' * (2 * cnt), datos)
        else:
            v = list(struct.unpack(bo + fmt[typ] * cnt, datos))
        tags[tag] = v
    nxt = struct.unpack(bo + 'I', buf[off + 2 + n * 12: off + 6 + n * 12])[0]
    return tags, nxt


def escena(lon, lat, desde, hasta, nubes):
    q = {'bbox': f'{lon - 0.002},{lat - 0.002},{lon + 0.002},{lat + 0.002}', 'datetime': f'{desde}T00:00:00Z/{hasta}T00:00:00Z',
         'limit': '30', 'query': json.dumps({'eo:cloud_cover': {'lt': nubes}})}
    with urllib.request.urlopen(f'{STAC}?{urllib.parse.urlencode(q)}', timeout=60) as r:
        fs = json.load(r)['features']
    fs = [f for f in fs if (f['properties'].get('s2:nodata_pixel_percentage') or 0) < 60]
    if not fs:
        sys.exit('sin escena despejada en ese intervalo')
    fs.sort(key=lambda f: (f['properties']['eo:cloud_cover'] > 0.5, f['properties']['datetime']), reverse=False)
    # La más reciente entre las casi sin nubes (< 0,5 %).
    limpias = [f for f in fs if f['properties']['eo:cloud_cover'] <= 0.5] or fs
    return max(limpias, key=lambda f: f['properties']['datetime'])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--lon', type=float, required=True)
    ap.add_argument('--lat', type=float, required=True)
    ap.add_argument('--radio', type=float, default=900, help='semilado del recorte en metros')
    ap.add_argument('--desde', default='2025-06-01')
    ap.add_argument('--hasta', default='2026-11-01')
    ap.add_argument('--nubes', type=float, default=3)
    ap.add_argument('--salida', required=True)
    o = ap.parse_args()
    f = escena(o.lon, o.lat, o.desde, o.hasta, o.nubes)
    url = f['assets']['visual']['href']
    epsg = f['properties'].get('proj:epsg') or int(str(f['properties'].get('proj:code', 'EPSG:0')).split(':')[1])
    zona = epsg % 100
    cab = rango(url, 0, 262144)
    bo = '<' if cab[:2] == b'II' else '>'
    off = struct.unpack(bo + 'I', cab[4:8])[0]
    tags, _ = leer_ifd(cab, off, bo)
    W, H = tags[256][0], tags[257][0]
    tw, th = tags[322][0], tags[323][0]
    comp = tags[259][0]
    pred = tags.get(317, [1])[0]
    x0, y0 = tags[33922][3], tags[33922][4]
    px = tags[33550][0]
    if comp not in (8, 32946):
        sys.exit(f'compresión {comp} no soportada (solo DEFLATE)')

    def arr(t):
        v = tags[t]
        if isinstance(v, tuple) and v[0] == 'lejos':
            _, typ, cnt, p = v
            n = {4: 4, 16: 8}[typ]
            d = rango(url, p, p + n * cnt)
            return list(struct.unpack(bo + ('I' if n == 4 else 'Q') * cnt, d))
        return v
    offs, cnts = arr(324), arr(325)
    E, N = utm(o.lon, o.lat, zona)
    c0, r0 = int((E - o.radio - x0) / px), int((y0 - (N + o.radio)) / px)
    c1, r1 = int(math.ceil((E + o.radio - x0) / px)), int(math.ceil((y0 - (N - o.radio)) / px))
    tpr = (W + tw - 1) // tw
    out = np.zeros((r1 - r0, c1 - c0, 3), np.uint8)
    for ty in range(r0 // th, (r1 - 1) // th + 1):
        for tx in range(c0 // tw, (c1 - 1) // tw + 1):
            k = ty * tpr + tx
            d = zlib.decompress(rango(url, offs[k], offs[k] + cnts[k]))
            t = np.frombuffer(d, np.uint8).reshape(th, tw, 3).copy()
            if pred == 2:
                t = np.cumsum(t.astype(np.uint16), axis=1).astype(np.uint8)
            ya, xa = ty * th, tx * tw
            sy0, sy1 = max(r0, ya), min(r1, ya + th)
            sx0, sx1 = max(c0, xa), min(c1, xa + tw)
            out[sy0 - r0:sy1 - r0, sx0 - c0:sx1 - c0] = t[sy0 - ya:sy1 - ya, sx0 - xa:sx1 - xa]
    Image.fromarray(out).save(o.salida)
    anio = f['properties']['datetime'][:4]
    meta = {'escena': f['id'], 'fecha': f['properties']['datetime'][:10], 'nubes_pct': f['properties']['eo:cloud_cover'], 'epsg': epsg,
            'metros_por_px': px, 'centro': [o.lon, o.lat], 'radio_m': o.radio, 'url': url,
            'cita': f'Contains modified Copernicus Sentinel data {anio} (Sentinel-2 L2A, ESA/Copernicus; Earth Search, Element 84)',
            'licencia': 'Copernicus Sentinel data: libre y abierta (Reglamento Delegado UE 1159/2013), con atribución'}
    json.dump(meta, open(o.salida.rsplit('.', 1)[0] + '.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(json.dumps(meta, ensure_ascii=False))


if __name__ == '__main__':
    main()
