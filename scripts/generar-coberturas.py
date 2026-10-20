#!/usr/bin/env python3
"""Coberturas del suelo de Electric Eye: relieve/coberturas/{z}/{x}/{y}.webp (niveles 0–7; WebP sin pérdida, ~16 % menos que PNG con los mismos píxeles) y la rejilla de la leyenda.

Fuente: ESA WorldCover 10 m 2021 v200 (© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data
(2021) processed by ESA WorldCover consortium; CC BY 4.0, https://esa-worldcover.org/en/data-access). Se leen las
vistas reducidas (×64, ~640 m) de los 2.651 COG del bucket abierto de AWS (s3://esa-worldcover, sin clave) con lecturas
por rangos: no hace falta bajar los ~110 GB de la resolución completa.

Pasos (cada uno se salta si ya está hecho):
  1. rejilla: clases a 1/90° (~1,2 km) en .tmp/cob/rejilla.npy (moda de cada celda).
  2. teselas: PNG indexadas, colores propios por clase (el agua queda transparente: debajo va el mar y los lagos
     del estilo). Niveles 0–7 (z7 ≈ 1,2 km/píxel; de más cerca se escala).
  3. leyenda: public/data/coberturas-rejilla.png, una clase por píxel a 1/4° para saber qué coberturas se ven.

Uso: python3 scripts/generar-coberturas.py   (necesita rasterio, numpy y Pillow)
"""
import math
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
TMP = os.path.join(RAIZ, '.tmp', 'cob')
DESTINO = os.path.join(RAIZ, 'relieve', 'coberturas')
BUCKET = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/'
RES = 90  # celdas por grado
ZMAX = 7

# Clases de WorldCover → índice propio (0 = transparente) y color. El orden es el de la leyenda.
#  10 árboles, 20 matorral, 30 pastizal, 40 cultivo, 50 urbano, 60 suelo desnudo, 70 nieve y hielo, 80 agua,
#  90 humedal herbáceo, 95 manglar, 100 musgo y liquen (tundra).
CLASES = {10: 1, 20: 2, 30: 3, 40: 4, 50: 5, 60: 6, 70: 7, 80: 0, 90: 8, 95: 9, 100: 10}
PALETA = [
    (0, 0, 0),        # 0 transparente
    (62, 107, 64),    # 1 bosque: verde musgo hondo
    (151, 150, 92),   # 2 matorral: oliva seco
    (196, 190, 118),  # 3 pastizal: paja verdosa
    (226, 196, 120),  # 4 cultivo: trigo
    (176, 64, 52),    # 5 ciudad: teja
    (232, 214, 182),  # 6 desierto / suelo desnudo: arena clara
    (246, 249, 252),  # 7 nieve y hielo
    (102, 156, 150),  # 8 humedal: verde agua
    (46, 112, 96),    # 9 manglar: verde azulado oscuro
    (170, 165, 140),  # 10 tundra (musgo y liquen): gris liquen
]


def lista():
    with open(os.path.join(TMP, 'lista.txt')) as f:
        return [l.strip() for l in f if l.strip()]


def leer(clave):
    import rasterio
    from rasterio.enums import Resampling
    nombre = os.path.basename(clave)  # ..._N03W075_Map.tif
    c = nombre.split('_')[5]
    lat = int(c[1:3]) * (1 if c[0] == 'N' else -1)
    lon = int(c[4:7]) * (1 if c[3] == 'E' else -1)
    for intento in range(4):
        try:
            with rasterio.open(BUCKET + clave) as d:
                a = d.read(1, out_shape=(3 * RES, 3 * RES), resampling=Resampling.mode)
            return lat, lon, a
        except Exception as e:  # red: se reintenta
            err = e
    print('fallo', clave, err, file=sys.stderr)
    return lat, lon, None


def rejilla():
    ruta = os.path.join(TMP, 'rejilla.npy')
    if os.path.exists(ruta):
        return np.load(ruta)
    os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
    os.environ.setdefault('CPL_VSIL_CURL_ALLOWED_EXTENSIONS', '.tif')
    g = np.zeros((180 * RES, 360 * RES), np.uint8)
    lut = np.zeros(256, np.uint8)
    for k, v in CLASES.items():
        lut[k] = v
    claves = lista()
    with ThreadPoolExecutor(24) as ex:
        for i, (lat, lon, a) in enumerate(ex.map(leer, claves)):
            if a is None:
                continue
            f0 = (90 - (lat + 3)) * RES
            c0 = (lon + 180) * RES
            g[f0:f0 + 3 * RES, c0:c0 + 3 * RES] = lut[a]
            if i % 100 == 0:
                print(f'{i}/{len(claves)}', flush=True)
    np.save(ruta, g)
    return g


def teselas(g):
    alto, ancho = g.shape
    pal = sum((list(c) for c in PALETA), []) + [0] * (768 - 3 * len(PALETA))
    total = 0
    for z in range(ZMAX + 1):
        n = 2 ** z
        # Superresolución ×4 en los niveles bajos: cada píxel es la moda de 4×4 muestras (sin ruido de aliasing).
        sub = 4 if z < ZMAX else 2
        px = 256 * sub
        for y in range(n):
            fil = (y * 256 + (np.arange(px) + 0.5) / sub) / (256 * n)
            lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * fil))))
            fi = np.clip(((90 - lat) * RES).astype(int), 0, alto - 1)
            for x in range(n):
                col = (x * 256 + (np.arange(px) + 0.5) / sub) / (256 * n)
                ci = np.clip(((col * 360) * RES).astype(int), 0, ancho - 1)
                m = g[np.ix_(fi, ci)]
                if not m.any():
                    continue
                if sub > 1:
                    b = m.reshape(256, sub, 256, sub).transpose(0, 2, 1, 3).reshape(256, 256, sub * sub)
                    cuenta = np.stack([(b == k).sum(-1) for k in range(len(PALETA))], -1)
                    # El agua (0) no gana a la tierra si hay empate: la costa queda llena.
                    cuenta[..., 0] = cuenta[..., 0] * 2 - 1
                    m = cuenta.argmax(-1).astype(np.uint8)
                im = Image.fromarray(m, 'P')
                im.putpalette(pal)
                os.makedirs(os.path.join(DESTINO, str(z), str(x)), exist_ok=True)
                ruta = os.path.join(DESTINO, str(z), str(x), f'{y}.webp')
                # Sin pérdida y con el agua (índice 0) transparente: mismos píxeles que el PNG de antes, ~16 % menos.
                im.info['transparency'] = 0
                im.convert('RGBA').save(ruta, 'WEBP', lossless=True, method=6, exact=True)
                total += os.path.getsize(ruta)
        print(f'z{z} hecho, {total / 1e6:.1f} MB', flush=True)


def leyenda(g):
    # Moda de cada celda de 1/4° (22×22 celdas de la rejilla) → PNG en escala de grises (valor = índice de clase).
    k = RES // 4 if RES % 4 == 0 else None
    paso = RES / 4
    filas, cols = 720, 1440
    out = np.zeros((filas, cols), np.uint8)
    for f in range(filas):
        a = g[int(f * paso):int((f + 1) * paso)]
        for c0 in range(0, cols, 60):
            trozo = a[:, int(c0 * paso):int((c0 + 60) * paso)]
            for c in range(60):
                b = trozo[:, int(c * paso):int((c + 1) * paso)]
                h = np.bincount(b.ravel(), minlength=len(PALETA))
                h[0] = 0
                out[f, c0 + c] = h.argmax() if h.max() * 5 > b.size else 0
    Image.fromarray(out, 'L').save(os.path.join(RAIZ, 'public', 'data', 'coberturas-rejilla.png'), optimize=True)


if __name__ == '__main__':
    g = rejilla()
    if 'teselas' in sys.argv or len(sys.argv) == 1:
        teselas(g)
    if 'leyenda' in sys.argv or len(sys.argv) == 1:
        leyenda(g)
