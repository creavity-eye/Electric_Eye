#!/usr/bin/env python3
"""Calibración de FANTASMA (execution/critico_video.py, 23-12, three-movimiento).

Fuentes reales (recortes de `referencias/llamas/` y de un fotograma del vídeo de DVIDS 1028586, ver FUENTES.md aquí) y,
de cada una, el mismo sujeto movido durante la exposición de un fotograma:
  · malo: el desenfoque de antes, 3 vistas fijas (desplazamientos −d, 0, +d, el centro de 3 tramos de un obturador que
    recorre 3·d px) promediadas con redondeo a 8 bits en cada paso (globalAlpha de un lienzo 2D);
  · bueno: el de ahora, N vistas (src/obturador.ts: N impar con ≤ 1,5 px entre dos seguidas, tope 15) en coma flotante y
    un solo redondeo.
`casos()` da la lista (nombre, imagen, ¿debe salir FANTASMA?) para scripts/critico/prueba-critico-video.py; con
`python3 generar.py` guarda unas muestras en esta carpeta para mirarlas.
"""
import math
from pathlib import Path
import numpy as np
from PIL import Image

D = Path(__file__).resolve().parent
FUENTES = ['sano-torre-ift5.png', 'sano-cohete-torre-ift5.png', 'sano-columna-ift5.png', 'sano-helicoptero-dvids.png']
PASO = 1.5
N_MAX = 16


def subfotogramas(px):
    """La misma cuenta que src/obturador.ts (subfotogramas)."""
    if px <= PASO:
        return 1
    n = max(1, min(N_MAX, math.ceil(px / PASO - 1e-9)))
    n = n if n % 2 else n + 1
    return n if n <= N_MAX else (N_MAX if N_MAX % 2 else N_MAX - 1)


def desplazar(a, dx, dy):
    """Desplaza la imagen (float) dx, dy px con interpolación bilineal y borde repetido."""
    h, w = a.shape[:2]
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float64)
    x, y = np.clip(xs - dx, 0, w - 1), np.clip(ys - dy, 0, h - 1)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    x1, y1 = np.minimum(x0 + 1, w - 1), np.minimum(y0 + 1, h - 1)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    return (a[y0, x0] * (1 - fx) * (1 - fy) + a[y0, x1] * fx * (1 - fy) + a[y1, x0] * (1 - fx) * fy + a[y1, x1] * fx * fy)


def mover(im, d, ang, modo):
    """`im` movido durante la exposición: el obturador recorre 3·d px en la dirección `ang` (grados)."""
    a = np.asarray(im.convert('RGB'), dtype=np.float64)
    ux, uy = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    total = 3 * d
    if modo == 'malo':
        n = 3
        acum = np.zeros_like(a)
        for k in range(n):
            s = ((k + 0.5) / n - 0.5) * total
            v = np.round(desplazar(a, s * ux, s * uy))
            al = round(255 / (k + 1)) / 255
            acum = np.round(v * al + acum * (1 - al))
        out = acum
    else:
        n = subfotogramas(total)
        acum = np.zeros_like(a)
        for k in range(n):
            s = ((k + 0.5) / n - 0.5) * total
            acum += np.round(desplazar(a, s * ux, s * uy))
        out = np.round(acum / n)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def casos():
    out = []
    for f in FUENTES:
        im = Image.open(D / f).convert('RGB')
        out.append((f, im, False))
        for d in (6, 10):
            for ang in (0, 90, 30):
                out.append((f'{f[5:-4]} · 3 vistas, {d} px entre copias, {ang}°', mover(im, d, ang, 'malo'), True))
                out.append((f'{f[5:-4]} · N = {subfotogramas(3 * d)}, mismo barrido, {ang}°', mover(im, d, ang, 'bueno'), False))
    return out


if __name__ == '__main__':
    for f in FUENTES:
        im = Image.open(D / f).convert('RGB')
        mover(im, 8, 0, 'malo').save(D / f.replace('sano-', 'malo-3vistas-d8-'))
        mover(im, 8, 0, 'bueno').save(D / f.replace('sano-', 'bueno-adaptativo-d8-'))
    print('muestras guardadas en', D)
