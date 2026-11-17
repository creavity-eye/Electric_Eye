#!/usr/bin/env python3
"""Referentes REALES del mar (13-11, «mar claro»): mosaicos de foto aérea y de satélite libres, en Web Mercator, del mismo
sitio y a la misma escala que un fotograma nuestro, para medirlos con execution/medir_mar.py y ponerlos en las láminas.

Fuentes (todas libres; la licencia va en el nombre del archivo de metadatos .json junto a cada mosaico):
  eox     Sentinel-2 cloudless 2016 de EOX (la MISMA foto base del estilo Hiperreal) · CC BY 4.0 · 10 m/px
  eox23   Sentinel-2 cloudless 2023 de EOX · CC BY-NC-SA 4.0 (solo referencia, no se distribuye en el producto)
  ign     Ortofoto IGN BD ORTHO (Francia, Géoplateforme) · Licence Ouverte Etalab 2.0 · 20 cm/px
  pdok    Luchtfoto RGB actueel (Países Bajos, PDOK) · CC BY 4.0 · 8 cm/px
  pnoa    PNOA máxima actualidad (España, IGN/CNIG) · CC BY 4.0 scne.es · 25 cm/px

Uso: python3 execution/referentes_mar.py <fuente> <lon> <lat> <z> [--n=4] [--salida=.tmp/ref/x.jpg]
     python3 execution/referentes_mar.py --lote            (todos los sitios de SITIOS a .tmp/ref/)
"""
import io, json, math, sys, concurrent.futures as cf, urllib.request
from pathlib import Path
from PIL import Image

R = Path(__file__).resolve().parents[1]
FUENTES = {
    'eox': ('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg', 'Sentinel-2 cloudless 2016, EOX IT Services · CC BY 4.0'),
    'eox23': ('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2023_3857/default/g/{z}/{y}/{x}.jpg', 'Sentinel-2 cloudless 2023, EOX IT Services · CC BY-NC-SA 4.0 (solo referencia)'),
    'ign': ('https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal'
            '&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg', 'IGN BD ORTHO (Géoplateforme) · Licence Ouverte Etalab 2.0'),
    'pdok': ('https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg', 'PDOK Luchtfoto RGB actueel · CC BY 4.0'),
    'pnoa': ('https://tms-pnoa-ma.idee.es/1.0.0/pnoa-ma/{z}/{x}/{yt}.jpeg', 'PNOA máxima actualidad, IGN España · CC BY 4.0 scne.es'),
}
# Sitios de referencia (nombre, fuente, lon, lat, z, n teselas por lado). Profundidad aproximada de la carta/GEBCO en la nota.
SITIOS = [
    ('marsella-abierto-z11', 'eox', 5.33, 43.18, 11, 4, 'Golfe de Marseille y mar abierto (0–200 m)'),
    ('marsella-abierto-z11-eox23', 'eox23', 5.33, 43.18, 11, 4, 'idem, mosaico 2023'),
    ('marsella-abierto-z15-ign', 'ign', 5.33, 43.235, 15, 4, 'mar abierto ~60–90 m al S de las islas del Frioul'),
    ('marsella-abierto-z16-ign', 'ign', 5.33, 43.235, 16, 4, 'idem z16 (oleaje y destellos)'),
    ('marsella-abierto-z15-eox', 'eox', 5.33, 43.235, 15, 4, 'idem en Sentinel-2'),
    ('marsella-calanques-z15-ign', 'ign', 5.445, 43.205, 15, 4, 'calanques de Sormiou–Morgiou (someras turquesa)'),
    ('marsella-vieuxport-z16-ign', 'ign', 5.365, 43.2945, 16, 4, 'Vieux Port y bocana'),
    ('mallorca-calas-z15-pnoa', 'pnoa', 3.19, 39.352, 15, 4, 'Cala Mondragó (Mallorca), someras y mar abierto'),
    ('mallorca-calas-z15-eox', 'eox', 3.19, 39.352, 15, 4, 'idem en Sentinel-2'),
    ('mar-del-norte-z15-pdok', 'pdok', 4.245, 52.11, 15, 4, 'Mar del Norte frente a Scheveningen (10–20 m)'),
    ('mar-del-norte-z15-eox', 'eox', 4.245, 52.11, 15, 4, 'idem en Sentinel-2'),
    ('mar-del-norte-z11-eox', 'eox', 4.0, 52.2, 11, 4, 'Mar del Norte a escala regional'),
    ('uraba-z11-eox', 'eox', -76.85, 8.45, 11, 4, 'golfo de Urabá (Necoclí)'),
    ('uraba-z15-eox', 'eox', -76.80, 8.43, 15, 4, 'golfo junto a Necoclí'),
    ('caribe-sanandres-z11-eox', 'eox', -81.70, 12.55, 11, 4, 'San Andrés: arrecife turquesa y mar hondo'),
    ('caribe-sanandres-z14-eox', 'eox', -81.68, 12.58, 14, 4, 'San Andrés z14'),
]


def quadkey(x, y, z):
    """Clave de tesela de Bing Maps (un dígito 0–3 por nivel)."""
    return ''.join(str(((x >> (i - 1)) & 1) + 2 * ((y >> (i - 1)) & 1)) for i in range(z, 0, -1))


def tesela(fuente, z, x, y):
    url = FUENTES[fuente][0].format(z=z, x=x, y=y, yt=(2 ** z - 1 - y), q=quadkey(x, y, z))
    cache = R / '.tmp' / 'ref' / 'cache' / fuente / str(z) / str(x) / f'{y}.jpg'
    if cache.exists():
        return Image.open(cache).convert('RGB')
    cache.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={'User-Agent': 'ElectricEye-referentes/1.0'})
    for _ in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                b = r.read()
            im = Image.open(io.BytesIO(b)).convert('RGB')
            cache.write_bytes(b)
            return im
        except Exception:  # noqa: BLE001
            continue
    return None


def mosaico(fuente, lon, lat, z, n=4):
    N = 2 ** z
    fx = (lon + 180) / 360 * N
    fy = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N
    x0, y0 = int(fx - n / 2 + 0.5), int(fy - n / 2 + 0.5)
    out = Image.new('RGB', (256 * n, 256 * n))
    pares = [(i, j) for j in range(n) for i in range(n)]
    with cf.ThreadPoolExecutor(8) as ex:
        for (i, j), im in zip(pares, ex.map(lambda p: tesela(fuente, z, x0 + p[0], y0 + p[1]), pares)):
            if im is None:
                return None
            out.paste(im.resize((256, 256)), (i * 256, j * 256))
    m_px = 40075016.686 * math.cos(math.radians(lat)) / (256 * N)
    return out, m_px


def guardar(nombre, fuente, lon, lat, z, n, nota=''):
    r = mosaico(fuente, lon, lat, z, n)
    if r is None:
        print(f'FALLO {nombre}: sin teselas de {fuente}')
        return None
    im, m_px = r
    sal = R / '.tmp' / 'ref' / f'{nombre}.jpg'
    sal.parent.mkdir(parents=True, exist_ok=True)
    im.save(sal, quality=92)
    meta = {'fuente': fuente, 'licencia': FUENTES[fuente][1], 'lon': lon, 'lat': lat, 'z': z, 'm_px': round(m_px, 3),
            'ancho_m': round(m_px * im.width), 'nota': nota}
    sal.with_suffix('.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'{sal.relative_to(R)} · {meta["ancho_m"]} m de ancho · {meta["licencia"]}')
    return sal


if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    if '--lote' in sys.argv:
        for s in SITIOS:
            guardar(*s)
    else:
        n = int(next((x.split('=')[1] for x in sys.argv if x.startswith('--n=')), 4))
        guardar(f'{a[0]}-{a[1]}-{a[2]}-z{a[3]}', a[0], float(a[1]), float(a[2]), int(a[3]), n)
