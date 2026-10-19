#!/usr/bin/env python3
"""Teselas fijas de los estilos «Hipsométrico clásico», «Tierra real» y «Noche dramática» (relieve/<estilo>/, servido como el relieve fijo y sin copia en dist/).

Por qué: igual que el relieve fijo (scripts/generar-relieve.py), una imagen de atlas calculada UNA vez que solo se
escala: no depende de la red al renderizar y no "hierve" al mover la cámara. Niveles 0–6 (256 px, WebP).

Uso:
  python3 -I scripts/generar-teselas-estilos.py hipsometrico <HYP_HR_SR_OB_DR.tif>
      Natural Earth II «Cross-blended Hypsometric Tints with Shaded Relief, Ocean Bottom and Drainages», 1:10m
      (https://naciscdn.org/naturalearth/10m/raster/HYP_HR_SR_OB_DR.zip, dominio público). Equirectangular → Mercator.
  python3 -I scripts/generar-teselas-estilos.py tierra <carpeta z/x/y.jpeg>
      NASA Blue Marble: Next Generation (agosto de 2004) bajado de NASA GIBS, capa BlueMarble_NextGeneration
      (GoogleMapsCompatible_Level8). Sin nubes. Se recomprime y se le sube un poco el contraste.
  python3 -I scripts/generar-teselas-estilos.py luces <carpeta z/x/y.png>
      NASA Black Marble 2016 (VIIRS) de GIBS, capa VIIRS_Black_Marble. Solo las luces, con transparencia y brillo
      graduado (curva gamma: los pueblos tenues, las metrópolis encendidas en ámbar → blanco cálido).
Las teselas de GIBS se bajan con https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/<capa>/default/<fecha>/
GoogleMapsCompatible_Level8/{z}/{y}/{x}.<ext> (z 0–6).
"""
import math
import os
import sys

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ZMAX = 6
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'relieve')


def guardar(img, estilo, z, x, y, calidad=80):
    ruta = os.path.join(RAIZ, estilo, str(z), str(x), f'{y}.webp')
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    img.save(ruta, 'WEBP', quality=calidad, method=6)


def piramide(estilo, teselas, calidad):
    """teselas: {(x, y): Image} del nivel máximo. Los niveles bajos se reducen de sus cuatro hijas (sin aliasing)."""
    for z in range(ZMAX, -1, -1):
        for (x, y), im in teselas.items():
            guardar(im, estilo, z, x, y, calidad)
        if z == 0:
            break
        padres = {}
        for x in range(2 ** (z - 1)):
            for y in range(2 ** (z - 1)):
                modo = teselas[(2 * x, 2 * y)].mode
                g = Image.new(modo, (512, 512))
                for dx in (0, 1):
                    for dy in (0, 1):
                        g.paste(teselas[(2 * x + dx, 2 * y + dy)], (256 * dx, 256 * dy))
                padres[(x, y)] = g.resize((256, 256), Image.LANCZOS)
        teselas = padres
        print('nivel', z - 1, flush=True)


def hipsometrico(tif):
    from scipy.ndimage import map_coordinates
    src = np.asarray(Image.open(tif).convert('RGB'))
    alto, ancho = src.shape[:2]
    canales = [src[..., c] for c in range(3)]
    n = 2 ** ZMAX
    teselas = {}
    for x in range(n):
        lon = ((x * 256 + np.arange(256) + 0.5) / (256 * n)) * 360 - 180
        cols = (lon + 180) / 360 * ancho - 0.5
        for y in range(n):
            t = (y * 256 + np.arange(256) + 0.5) / (256 * n)
            lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * t))))
            filas = (90 - lat) / 180 * alto - 0.5
            ff, cc = np.meshgrid(filas, cols, indexing='ij')
            rgb = np.stack([map_coordinates(ch, [ff, cc], order=1, mode='nearest') for ch in canales], -1)
            teselas[(x, y)] = Image.fromarray(rgb.astype(np.uint8))
        print('columna', x, flush=True)
    piramide('hipsometrico', teselas, 82)


def leer_nivel(carpeta, ext):
    n = 2 ** ZMAX
    return {(x, y): Image.open(os.path.join(carpeta, str(ZMAX), str(x), f'{y}.{ext}')) for x in range(n) for y in range(n)}


def tierra(carpeta):
    teselas = {}
    for k, im in leer_nivel(carpeta, 'jpeg').items():
        a = np.asarray(im.convert('RGB'), np.float32) / 255
        # Un punto más de contraste y saturación: el Blue Marble de origen es algo lavado para vídeo.
        a = np.clip((a - 0.5) * 1.08 + 0.5, 0, 1)
        gris = a.mean(-1, keepdims=True)
        a = np.clip(gris + (a - gris) * 1.12, 0, 1)
        teselas[k] = Image.fromarray((a * 255 + 0.5).astype(np.uint8))
    piramide('tierra', teselas, 80)


def luces(carpeta):
    teselas = {}
    for k, im in leer_nivel(carpeta, 'png').items():
        a = np.asarray(im.convert('RGB'), np.float32) / 255
        # El Black Marble trae la tierra en azul muy oscuro; la luz es la luminancia por encima de ese fondo.
        lum = a.max(-1)
        luz = np.clip((lum - 0.12) / 0.88, 0, 1)
        luz = luz ** 1.35  # brillo graduado: lo tenue se apaga, lo intenso queda
        # Color: ámbar en lo tenue, blanco cálido en el núcleo.
        ambar = np.array([1.0, 0.62, 0.22], np.float32)
        blanco = np.array([1.0, 0.95, 0.82], np.float32)
        m = np.clip(luz * 1.6 - 0.35, 0, 1)[..., None]
        col = ambar * (1 - m) + blanco * m
        alfa = np.clip(luz * 1.5, 0, 1)
        rgba = np.concatenate([col * 255, alfa[..., None] * 255], -1)
        teselas[k] = Image.fromarray((rgba + 0.5).astype(np.uint8), 'RGBA')
    piramide('luces-noche', teselas, 78)


if __name__ == '__main__':
    {'hipsometrico': hipsometrico, 'tierra': tierra, 'luces': luces}[sys.argv[1]](sys.argv[2])
