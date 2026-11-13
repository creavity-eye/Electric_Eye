#!/usr/bin/env python3
"""Tierra vista desde la órbita frente a las fotos de la NASA (auditoría del 13-11, reel Necoclí → ISS).

El juez de entrega vetó el tramo espacial con R/B 0,48 del cuadro (NASA desde la ISS 0,55–0,78), el limbo lavanda
(80, 75, 142) frente al cian de la NASA (87, 152, 234), el océano saturado sin detalle y las nubes en manchas. Esto mide
por separado lo que se juzga:
  · limbo: color del pico de la banda azul justo bajo el cielo negro (la fila más azul del primer 5 %), columna a columna;
  · disco: la Tierra por debajo del limbo (sin la banda): R/B, saturación media, luminancia y DETALLE (energía de paso
    alto de la luminancia, desviación de la imagen menos su desenfoque de 3 px: océano liso y nubes en manchas = poco);
  · tono del limbo: B/R y G/R (cian de la NASA: G/R ≈ 1,7, B/R ≈ 2,7; lavanda: G/R < 1).
Uso: python3 execution/medir_tierra_orbital.py img… [--json]
"""
import json
import sys
import numpy as np
from PIL import Image, ImageFilter


def medir(ruta, arriba=0.0):
    im = Image.open(ruta).convert('RGB')
    if im.width > 960:
        im = im.resize((960, round(960 * im.height / im.width)))
    a = np.asarray(im).astype(np.float32)
    h, w, _ = a.shape
    lum = a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    borr = np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(3))).astype(np.float32)
    det = np.abs(np.asarray(im.convert('L')).astype(np.float32) - borr)
    banda = max(3, int(0.02 * h))
    limbo, disco, ys = [], [], []
    for x in range(int(w * 0.03), int(w * 0.97), 2):
        col = lum[:, x]
        # La Tierra llega al borde de abajo: se sube desde abajo mientras siga iluminada (huecos ≤ 3 px) y el limbo es el
        # primer píxel de esa racha, con cielo negro encima (si no, es una nave o un rótulo delante).
        if col[-3:].mean() < 22:
            continue
        umbral = max(22.0, 0.3 * float(np.median(col[-max(4, h // 10):])))
        y, hueco = h - 1, 0
        while y > int(h * arriba) and hueco <= 3:
            hueco = hueco + 1 if col[y] <= umbral else 0
            y -= 1
        y0 = y + hueco + 1
        if not (y0 > 12 and col[max(0, y0 - 14):y0 - 2].mean() < umbral):
            y0 = None
        if y0 is None:
            continue
        ys.append(y0)
        # Limbo: la fila más azul de los primeros 5 % bajo el negro (el pico de la banda de Rayleigh), ±1 fila.
        z = a[y0:y0 + 5 * banda // 2, x]
        k = int(np.argmax(z[:, 2]))
        limbo.append(z[max(0, k - 1):k + 2].mean(axis=0))
        y1 = y0 + 3 * banda
        if y1 < h - 4:
            disco.append((a[y1:, x], det[y1:, x]))
    if len(limbo) < 0.2 * w / 2:
        return {'ruta': ruta, 'limbo': None}
    L = np.median(np.array(limbo), axis=0)
    px = np.concatenate([d[0] for d in disco]) if disco else np.zeros((1, 3))
    dt = np.concatenate([d[1] for d in disco]) if disco else np.zeros(1)
    mx, mn = px.max(axis=1), px.min(axis=1)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    return {'ruta': ruta, 'limbo': [round(float(v), 1) for v in L], 'limbo_gr': round(float(L[1] / max(L[0], 1)), 2),
            'limbo_br': round(float(L[2] / max(L[0], 1)), 2), 'disco_rb': round(float((px[:, 0].mean() + 1) / (px[:, 2].mean() + 1)), 3),
            'disco_sat': round(float(sat.mean()), 3), 'disco_lum': round(float((px @ np.array([0.2126, 0.7152, 0.0722])).mean() / 255), 3),
            'disco_detalle': round(float(dt.mean()), 2), 'y_limbo': round(float(np.median(ys)) / h, 3)}


if __name__ == '__main__':
    rutas = [x for x in sys.argv[1:] if not x.startswith('--')]
    out = [medir(r) for r in rutas]
    if '--json' in sys.argv:
        print(json.dumps(out, ensure_ascii=False, indent=1))
    else:
        for m in out:
            print(m)
