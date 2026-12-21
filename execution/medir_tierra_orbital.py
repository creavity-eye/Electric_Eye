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
from scipy.ndimage import label, median_filter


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
        # La Tierra llega al borde de abajo: se sube desde abajo mientras siga iluminada (huecos ≤ 3 px) y el limbo es el
        # primer píxel de esa racha, con cielo negro encima (si no, es una nave o un rótulo delante).
        y0 = borde_tierra(lum, x, arriba)
        # Un borde en la última fila no tiene banda que medir (21-12: 16:9 t50 del reel Necoclí → ISS tumbaba el complemento
        # del juez con «argmax of an empty sequence» y el juez lo tomaba como «sin hallazgos»).
        if y0 is None or y0 >= h - 2:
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


def borde_tierra(lum, x, arriba=0.0):
    """Fila del primer píxel de la Tierra iluminada (con su limbo) bajo el cielo negro en la columna x, o None."""
    h = lum.shape[0]
    col = lum[:, x]
    if col[-3:].mean() < 22:
        return None
    umbral = max(22.0, 0.3 * float(np.median(col[-max(4, h // 10):])))
    y, hueco = h - 1, 0
    while y > int(h * arriba) and hueco <= 3:
        hueco = hueco + 1 if col[y] <= umbral else 0
        y -= 1
    y0 = y + hueco + 1
    return y0 if y0 > 12 and col[max(0, y0 - 14):y0 - 2].mean() < umbral else None


LISO_ANILLO = 0.3


def motas_limbo(ruta, sujetos=(), ancho_cajas=1080):
    """Motas oscuras sueltas a lo largo del limbo (21-12, reel Necoclí → ISS t41–75: el limbo de la vista orbital
    descartaba el píxel entero con antialias y las muestras del borde del poliedro sin malla quedaban negras: una fila de
    puntos de 1–2 px, ~0,72 × la luz de la bruma, bajo la banda azul). Busca, en la franja de 5 % del alto bajo el borde de
    la Tierra, píxeles que sean un valle aislado (≤ 4 px) en vertical Y en horizontal: < 0,8 × la mediana 5 × 5, < 0,88 × el
    menor de sus vecinos de arriba y abajo y < 0,85 × los de los lados (a 1–2 px), sobre bruma azulada (mediana B/R ≥ 1,05:
    el casco gris de una nave no cuenta) y fuera de las cajas de los sujetos 3D. Las nubes del borde, aplastadas por la
    perspectiva, son vetas horizontales, no valles sueltos. Devuelve (número, posiciones (y, x))."""
    a = np.asarray(Image.open(ruta).convert('RGB')).astype(np.float32)
    h, w, _ = a.shape
    lum = a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    med = median_filter(lum, 5)
    mr, mb = median_filter(a[..., 0], 5), median_filter(a[..., 2], 5)
    banda = max(12, int(0.05 * h))
    zona = np.zeros((h, w), bool)
    for x in range(2, w - 2):
        y0 = borde_tierra(lum, x)
        if y0 is not None:
            zona[y0:min(h - 2, y0 + banda), x] = True
    k = w / ancho_cajas
    for s in sujetos or ():
        x0, y0, x1, y1 = s['caja']
        zona[max(0, int(y0 * k) - 4):int(y1 * k) + 5, max(0, int(x0 * k) - 4):int(x1 * k) + 5] = False
    up, dn = np.roll(lum, 1, 0), np.roll(lum, -1, 0)
    lf, rt, lf2, rt2 = np.roll(lum, 1, 1), np.roll(lum, -1, 1), np.roll(lum, 2, 1), np.roll(lum, -2, 1)
    # Anillo de 8 vecinos (con los de los lados a 1–2 px, porque una mota puede tener 2 px de ancho): una mota es un hueco en
    # una bruma LISA (vecinos parecidos entre sí); entre nubes, el hueco oscuro tiene una nube clara a un lado y suelo al otro.
    anillo = [np.roll(np.roll(lum, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dy or dx]
    lado = [np.maximum(lf, lf2), np.maximum(rt, rt2)]
    anillo = [r for r in anillo] + lado
    amin, amax = np.minimum.reduce(anillo[:8] + lado), np.maximum.reduce(anillo)
    del amin
    vmin = np.minimum.reduce([up, dn, np.roll(up, 1, 1), np.roll(up, -1, 1), np.roll(dn, 1, 1), np.roll(dn, -1, 1)] + lado)
    c = (zona & (med > 60) & (lum < 0.8 * med) & (lum < 0.85 * vmin) & ((amax - vmin) < LISO_ANILLO * amax)
         & (mb >= 1.05 * mr))
    lab, n = label(c)
    if n == 0:
        return 0, []
    tam = np.bincount(lab.ravel())[1:]
    pos = [tuple(int(v) for v in np.argwhere(lab == i + 1)[0]) for i in range(n) if tam[i] <= 4]
    return len(pos), pos


if __name__ == '__main__':
    rutas = [x for x in sys.argv[1:] if not x.startswith('--')]
    out = [medir(r) for r in rutas]
    if '--json' in sys.argv:
        print(json.dumps(out, ensure_ascii=False, indent=1))
    else:
        for m in out:
            print(m)
