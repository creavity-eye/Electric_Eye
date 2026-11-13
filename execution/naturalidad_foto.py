#!/usr/bin/env python3
"""Naturalidad de un fotograma etalonado frente al mismo fotograma sin etalonar (textura base).
Uso: python3 execution/naturalidad_foto.py base.png etalonado.png [base2 etal2 ...]  -> JSON por par:
 de: ΔE76 medio por píxel (640×360, desenfoque 2 px), luces: luminancia p99,5 del etalonado, amarillo: (R+G)/2−B medio
 del 1 % más claro (0–1), agua_hf: energía de alta frecuencia (|laplaciano|) en agua etalonado/base, bloques: razón
 bordes de rejilla 8×8 / interior en agua del etalonado dividida por la de la base (≈1 = no revela bloques),
 rb_tierra: R/B medio del etalonado fuera del agua de la base."""
import json, sys
import numpy as np
from PIL import Image, ImageFilter

def lab(a):
    a = np.where(a > 0.04045, ((a + 0.055) / 1.055) ** 2.4, a / 12.92)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = a @ M.T / np.array([0.95047, 1, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)

def arr(p, size=None, blur=0):
    im = Image.open(p).convert('RGB')
    if size: im = im.resize(size, Image.LANCZOS)
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(im, dtype=np.float32) / 255

def bloques(l, m):
    dx = np.abs(np.diff(l, axis=1)); mm = m[:, 1:] & m[:, :-1]
    borde = (np.arange(dx.shape[1]) % 8 == 7)[None, :] & mm
    inter = (~(np.arange(dx.shape[1]) % 8 == 7))[None, :] & mm
    return float(dx[borde].mean() / max(1e-6, dx[inter].mean())) if borde.sum() > 500 else 1.0

def par(pb, pe):
    b, e = arr(pb, (640, 360), 2), arr(pe, (640, 360), 2)
    de = float(np.linalg.norm(lab(b) - lab(e), axis=-1).mean())
    E, B = arr(pe), arr(pb)
    le = E @ [0.2126, 0.7152, 0.0722]; lb = B @ [0.2126, 0.7152, 0.0722]
    top = le >= np.percentile(le, 99)
    amarillo = float(((E[..., 0] + E[..., 1]) / 2 - E[..., 2])[top].mean())
    agua = (lb < 0.3) & (B[..., 2] >= B[..., 0]) & (B[..., 2] >= 0.9 * B[..., 1])
    lap = lambda l: np.abs(-4 * l[1:-1, 1:-1] + l[:-2, 1:-1] + l[2:, 1:-1] + l[1:-1, :-2] + l[1:-1, 2:])
    ma = agua[1:-1, 1:-1]
    hf = float((lap(le)[ma].mean() + 1.5 / 255) / (lap(lb)[ma].mean() + 1.5 / 255))  # suelo de 1,5/255: el redondeo a 8 bits no cuenta if ma.sum() > 1000 else 1.0
    bl = bloques(le, agua) / bloques(lb, agua) if agua.sum() > 1000 else 1.0
    # R/B medio de la TIERRA (sin el agua de la base): el perfil de luz es «sobre tierra vista desde el aire» y el agua
    # se protege del viraje (sigue azul); con un 34 % de mar azul petróleo el R/B del cuadro entero bajaba de 0,95.
    t = ~agua
    rb_tierra = float((E[..., 0][t].mean() + 1e-3) / (E[..., 2][t].mean() + 1e-3)) if t.sum() > 1000 else None
    # R/B de las LUCES de la tierra (p90+ de la luminancia sin el agua): con el mar del golfo cubierto por la capa de agua
    # (12-11) el reflejo del cielo entraba en las luces del cuadro entero (Urabá 0,84) aunque la tierra siguiera cálida.
    rb_luces_tierra = None
    # El agua turbia (golfo de Urabá, parda en la foto base) no la ve la máscara de la base; tras la capa de agua viva
    # sale azul. Para las luces de la tierra se quita también el agua del resultado (azul > rojo y < 0,5 de luz).
    t = t & ~((le < 0.5) & (E[..., 2] > E[..., 0] + 0.02))
    # Y el mar que refleja el cielo (gris cian claro en la base: azul y verde ≥ rojo + 6/255; 13-11, mar de agua viva en
    # oblicuo): junto al horizonte del ascenso era el 61 % de las «luces de la tierra».
    t = t & ~((B[..., 2] >= B[..., 0] + 6 / 255) & (B[..., 1] >= B[..., 0] + 6 / 255) & (lb >= 0.36) & (lb < 0.7))
    if t.sum() > 1000:
        lt = le[t]
        alto = lt >= np.percentile(lt, 90)
        rb_luces_tierra = float((E[..., 0][t][alto].mean() + 1e-3) / (E[..., 2][t][alto].mean() + 1e-3))
    return dict(de=de, luces=float(np.percentile(le, 99.5)), amarillo=amarillo, agua_hf=hf, bloques=float(bl), agua=float(agua.mean()),
                rb_tierra=rb_tierra, rb_luces_tierra=rb_luces_tierra)

a = sys.argv[1:]
print(json.dumps({a[i + 1]: par(a[i], a[i + 1]) for i in range(0, len(a), 2)}))
