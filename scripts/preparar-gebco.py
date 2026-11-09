#!/usr/bin/env python3
"""Batimetría continua del estilo «Hiperreal»: teselas Terrarium de GEBCO_2025 en datos-grandes/gebco/{z}/{x}/{y}.png (z0–7).

Fuente: GEBCO Compilation Group (2025) GEBCO 2025 Grid (catálogo: https://catalogue.ceda.ac.uk/uuid/05fba4c5b8fe4daea8ff751026daf438), dominio
público (https://www.gebco.net/data-products/gridded-bathymetry/terms-of-use). Atribución: «GEBCO_2025 Grid». No
sirve para navegar. Descarga (7,5 GB, netCDF4, rejilla de 15″):
  https://dap.ceda.ac.uk/bodc/gebco/global/gebco_2025/ice_surface_elevation/netcdf/GEBCO_2025.nc

Qué hace:
  1. Mosaico Web Mercator a z7 (32 768 px de lado, ≈1,2 km/px en el ecuador) promediando por área (caja) la rejilla de
     15″: sin escalones ni dientes, el gradiente del mar queda continuo.
  2. Máscara de mar = public/data/oceano.geojson (la MISMA costa que la capa 'mar-encima' de los estilos): fuera del
     mar la tesela vale +2 m (tierra), dentro min(GEBCO, −2 m). Así el mar Muerto, Qattara o el Caspio sobre tierra no
     salen como océano, y la orilla del degradado coincide con la del mar vectorial.
  3. Pirámide z6…z0 por media 2×2 del mosaico, y teselas PNG Terrarium (alto = R·256 + G + B/256 − 32768; B = 0, 1 m).

Las teselas pesan ~200 MB: viven fuera de git y de dist/ (datos-grandes/, en .gitignore) y las sirven
servidor/iniciar.mjs y vite (/gebco/…). Sin ellas el estilo cae al mar en terrazas de siempre.

Uso: python3 scripts/preparar-gebco.py <GEBCO_2025.nc> [destino=datos-grandes/gebco] [zmax=7]
Necesita numpy, h5py y Pillow (pip install h5py). Tarda ~20–30 min y ~3 GB de disco temporal.
"""
import json
import math
import os
import sys

import h5py
import numpy as np
from PIL import Image, ImageDraw

NC = sys.argv[1]
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DESTINO = sys.argv[2] if len(sys.argv) > 2 else os.path.join(RAIZ, 'datos-grandes', 'gebco')
ZMAX = int(sys.argv[3]) if len(sys.argv) > 3 else 7
N = 256 * 2 ** ZMAX  # lado del mosaico
TIERRA, MAR_MIN = 2.0, -2.0
TMP = os.path.join(DESTINO, '_mosaico.i16')


def lat_de_y(py):
    """Latitud del borde de píxel py (0 = arriba) del mosaico Web Mercator."""
    return math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * py / N))))


def caja_1d(cum, bordes):
    """Media por caja con bordes fraccionarios a partir de la suma acumulada (con 0 delante) a lo largo del eje 0."""
    def en(b):
        i = np.clip(np.floor(b).astype(np.int64), 0, cum.shape[0] - 2)
        f = (b - i).reshape((-1,) + (1,) * (cum.ndim - 1))
        return cum[i] * (1 - f) + cum[i + 1] * f
    a, b = en(bordes[:-1]), en(bordes[1:])
    ancho = (bordes[1:] - bordes[:-1]).reshape((-1,) + (1,) * (cum.ndim - 1))
    return (b - a) / np.where(np.abs(ancho) < 1e-9, 1e-9, ancho)


def poligonos_mar():
    with open(os.path.join(RAIZ, 'public', 'data', 'oceano.geojson')) as f:
        gj = json.load(f)
    anillos = []  # (exterior?, [(x_merc, y_merc)…]) en píxeles del mosaico
    for ft in gj['features']:
        g = ft['geometry']
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        for poly in polys:
            for k, anillo in enumerate(poly):
                a = np.asarray(anillo, np.float64)
                x = (a[:, 0] + 180) / 360 * N
                lat = np.clip(a[:, 1], -85.0511, 85.0511)
                y = (1 - np.log(np.tan(np.radians(lat)) + 1 / np.cos(np.radians(lat))) / math.pi) / 2 * N
                anillos.append((k == 0, x, y, y.min(), y.max()))
    return anillos


def mascara_banda(anillos, y0, alto):
    """Mar = 255 en la banda [y0, y0+alto) del mosaico (exteriores pintan, agujeros borran, en orden)."""
    im = Image.new('L', (N, alto), 0)
    d = ImageDraw.Draw(im)
    for ext, x, y, ymin, ymax in anillos:
        if ymax < y0 - 1 or ymin > y0 + alto + 1:
            continue
        d.polygon(list(zip(x.tolist(), (y - y0).tolist())), fill=255 if ext else 0)
    return np.asarray(im) > 127


def mosaico():
    os.makedirs(DESTINO, exist_ok=True)
    # Reanudable: el mosaico vive en disco y _mosaico.banda guarda la siguiente banda por hacer.
    marca = TMP + '.banda'
    hecho = int(open(marca).read()) if os.path.exists(marca) and os.path.exists(TMP) else 0
    mm = np.memmap(TMP, np.int16, 'r+' if hecho else 'w+', shape=(N, N))
    with h5py.File(NC, 'r') as h:
        el = h['elevation']  # (lat, lon), lat de −90 a 90 en el centro de cada celda de 15″
        nlat, nlon = el.shape
        anillos = poligonos_mar()
        BANDA = 256
        bx = np.linspace(0, nlon, N + 1)  # bordes en columnas de GEBCO
        for y0 in range(hecho, N, BANDA):
            lats = np.array([lat_de_y(py) for py in range(y0, y0 + BANDA + 1)])
            filas = (lats + 90) / 180 * nlat  # bordes en filas de GEBCO (sube con la latitud)
            r0, r1 = int(max(0, math.floor(filas.min()))), int(min(nlat, math.ceil(filas.max()) + 1))
            losa = el[r0:r1, :].astype(np.float64)
            cum = np.concatenate([np.zeros((1, nlon)), np.cumsum(losa, 0)])
            # Bordes de arriba a abajo: el borde superior es la latitud mayor, así que se invierte el orden de las filas.
            fb = filas - r0
            medias = caja_1d(cum, fb)  # fb decrece: suma y ancho negativos, la media sale bien
            cum2 = np.concatenate([np.zeros((1, medias.shape[0])), np.cumsum(medias.T, 0)])
            banda = caja_1d(cum2, bx).T  # (BANDA, N)
            mar = mascara_banda(anillos, y0, BANDA)
            # Tierra solo si Natural Earth Y GEBCO lo dicen (GEBCO ≥ −10 m): los islotes que Natural Earth dibuja más
            # grandes que la realidad salían como manchas negras (el mar oscuro de la foto asomando). Ahí manda el mar.
            tierra = (~mar) & (banda > -10)
            banda = np.where(tierra, TIERRA, np.minimum(banda, MAR_MIN))
            mm[y0:y0 + BANDA] = np.clip(np.round(banda), -11000, 9000).astype(np.int16)
            mm.flush()
            with open(marca, 'w') as f:
                f.write(str(y0 + BANDA))
            print(f'  [1/2] mosaico z{ZMAX}: banda {y0 // BANDA + 1}/{N // BANDA} ({100 * (y0 + BANDA) // N} %)', flush=True)
    mm.flush()
    return mm


def guardar(z, arr):
    """arr: mosaico float (lado 256·2^z). Una tesela PNG Terrarium por celda."""
    n = 2 ** z
    for tx in range(n):
        os.makedirs(os.path.join(DESTINO, str(z), str(tx)), exist_ok=True)
        for ty in range(n):
            t = arr[ty * 256:(ty + 1) * 256, tx * 256:(tx + 1) * 256].astype(np.float64)
            v = np.clip(np.round(t) + 32768, 0, 65535).astype(np.uint32)
            rgb = np.zeros((256, 256, 3), np.uint8)
            rgb[..., 0], rgb[..., 1] = v >> 8, v & 255
            escribir(rgb, os.path.join(DESTINO, str(z), str(tx), f'{ty}.png'))


def escribir(rgb, ruta):
    # Escritura atómica (.tmp y renombrar): si se corta, la tesela a medias no queda como buena.
    tmp = ruta + '.tmp'
    Image.fromarray(rgb, 'RGB').save(tmp, format='PNG', optimize=True)
    os.replace(tmp, ruta)


def main():
    marca = TMP + '.banda'
    completo = os.path.exists(marca) and int(open(marca).read()) >= N
    mm = np.memmap(TMP, np.int16, 'r', shape=(N, N)) if completo else mosaico()
    nivel = None
    for z in range(ZMAX, -1, -1):
        lado = 256 * 2 ** z
        if z == ZMAX:
            # z7 en franjas para no cargar 4 GB de golpe.
            for x0 in range(0, 2 ** z, 16):
                franja = np.asarray(mm[:, x0 * 256:(x0 + 16) * 256], np.float32)
                guardar_franja(z, franja, x0)
                print(f'  [2/2] teselas z{z}: {100 * (x0 + 16) // 2 ** z} %', flush=True)
            nivel = np.asarray(mm, np.float32).reshape(lado // 2, 2, lado // 2, 2).mean((1, 3))
        else:
            guardar(z, nivel)
            nivel = nivel.reshape(lado // 2, 2, lado // 2, 2).mean((1, 3)) if z > 0 else None
        print(f'  z{z} listo', flush=True)
    os.remove(TMP)
    os.remove(marca)
    with open(os.path.join(DESTINO, 'LEEME.txt'), 'w') as f:
        f.write('GEBCO_2025 Grid (GEBCO Compilation Group 2025), dominio público.\n'
                'Teselas Terrarium z0-7 generadas con scripts/preparar-gebco.py; mar = public/data/oceano.geojson. No apto para navegación.\n')


def guardar_franja(z, franja, x0):
    n = 2 ** z
    for dx in range(franja.shape[1] // 256):
        tx = x0 + dx
        os.makedirs(os.path.join(DESTINO, str(z), str(tx)), exist_ok=True)
        for ty in range(n):
            t = franja[ty * 256:(ty + 1) * 256, dx * 256:(dx + 1) * 256].astype(np.float64)
            v = np.clip(np.round(t) + 32768, 0, 65535).astype(np.uint32)
            rgb = np.zeros((256, 256, 3), np.uint8)
            rgb[..., 0], rgb[..., 1] = v >> 8, v & 255
            escribir(rgb, os.path.join(DESTINO, str(z), str(tx), f'{ty}.png'))


if __name__ == '__main__':
    main()
    # Depresiones de tierra bajo el nivel del mar (Qattara, Turfán…): a tierra, no a mar.
    import subprocess
    subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), 'gebco-depresiones.py'), DESTINO], check=True)
