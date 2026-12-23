#!/usr/bin/env python3
"""Telemetría de la nube del despegue (encargo three-nube-despegue, 23-12, regla 10: juez absoluto).

En las fotos del IFT-5 (referencias/llamas/encendido-ift5.jpg, despegue-nube-ift5.jpg; Jurvetson, CC BY 2.0) la nube de
vapor y polvo del despegue NO es un manto crema uniforme: junto a la mesa está ENCENDIDA por la llama (amarillo-naranja
casi blanco), lejos y en sombra se oscurece a gris pardo, y dentro de ella hay un contraste fuerte de luz y sombra.
Mide eso sobre la nube (máscara) y alrededor del punto donde la llama choca con la mesa (`llama`, en px):

  luz          percentiles 5/50/95 de la luminancia Y' (sRGB, 0–1) de la nube y rango = p95 − p5.
  rb, sat      R/B y saturación (HSV) medianos de la nube.
  incand       fracción de la nube encendida: Y' ≥ 0,70, R/B ≥ 1,35 y saturación ≥ 0,25 (luz cálida intensa, no el gris
               crema del sol; el sol de la mañana del IFT-5 tiñe las cimas, por eso el juicio va CERCA de la llama).
  incand_cerca fracción encendida dentro de la zona cercana (distancia a la llama < 0,3 · escala).
  cerca/lejos  luminancia media de la nube cerca de la llama (< 0,3 · escala) y lejos (> 0,65 · escala); `cerca_lejos` es
               su diferencia. La escala es el p90 de la distancia de los píxeles de nube a la llama (no depende del
               recorte ni del zoom).
  oscuro       fracción de la nube con Y' < 0,45 (sombras y partes lejanas grises).
  rango_lejos  p95 − p5 de la luminancia de la parte lejana (la nube en sombra tiene modelado, no es una lámina).

La máscara: un polígono marcado a mano (referentes, `referencias/llamas/nube-despegue.json`) o la diferencia con el
mismo fotograma sin partículas (`--sin`, banco scripts/humo-suave-banco con &sin=1).

Uso:
  python3 execution/medir_nube.py --referentes                       (los referentes marcados a mano)
  python3 execution/medir_nube.py img.png --sin img-sin.png --llama x,y [--json]
Los umbrales del rango real los aplica scripts/prueba-nube-despegue.mjs.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TABLA = os.path.join(RAIZ, 'referencias', 'llamas', 'nube-despegue.json')


def _rgb(ruta):
    return np.asarray(Image.open(ruta).convert('RGB'), dtype=np.float32) / 255.0


def mascara_poligono(forma, poligonos, quitar=()):
    h, w = forma
    m = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(m)
    for p in poligonos:
        d.polygon([tuple(x) for x in p], fill=255)
    for p in quitar:
        d.polygon([tuple(x) for x in p], fill=0)
    return np.asarray(m) > 0


def mascara_diferencia(im, sin, umbral=0.09):
    """Nube = lo que cambia al quitar las partículas (suma de |Δ| por canal ≥ umbral)."""
    return np.abs(im - sin).sum(axis=2) >= umbral


def medir(im, masc, llama):
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    Y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    mx = im.max(axis=2)
    mn = im.min(axis=2)
    sat = np.where(mx > 1e-6, (mx - mn) / np.maximum(mx, 1e-6), 0)
    rb = (r + 1e-3) / (b + 1e-3)
    ys, xs = np.nonzero(masc)
    if len(xs) < 50:
        return None
    yv, rbv, sv = Y[ys, xs], rb[ys, xs], sat[ys, xs]
    d = np.hypot(xs - llama[0], ys - llama[1])
    esc = float(np.percentile(d, 90))
    cerca = d < 0.3 * esc
    lejos = d > 0.65 * esc
    inc = (yv >= 0.70) & (rbv >= 1.35) & (sv >= 0.25)
    pc = lambda a, q: float(np.percentile(a, q))
    o = {
        'px': int(len(xs)),
        'luz_p5': pc(yv, 5), 'luz_p50': pc(yv, 50), 'luz_p95': pc(yv, 95),
        'rango': pc(yv, 95) - pc(yv, 5),
        'rb': float(np.median(rbv)), 'sat': float(np.median(sv)),
        'incand': float(inc.mean()),
        'incand_cerca': float(inc[cerca].mean()) if cerca.any() else 0.0,
        'cerca': float(yv[cerca].mean()) if cerca.any() else None,
        'lejos': float(yv[lejos].mean()) if lejos.any() else None,
        'oscuro': float((yv < 0.45).mean()),
        'rango_lejos': (pc(yv[lejos], 95) - pc(yv[lejos], 5)) if lejos.sum() > 20 else None,
        'rb_cerca': float(np.median(rbv[cerca])) if cerca.any() else None,
        'rb_lejos': float(np.median(rbv[lejos])) if lejos.any() else None,
    }
    o['cerca_lejos'] = (o['cerca'] - o['lejos']) if o['cerca'] is not None and o['lejos'] is not None else None
    return {k: (round(v, 4) if isinstance(v, float) else v) for k, v in o.items()}


def referentes():
    t = json.load(open(TABLA))
    sal = {}
    for nombre, ref in t['referentes'].items():
        im = _rgb(os.path.join(RAIZ, ref['archivo']))
        m = mascara_poligono(im.shape[:2], ref['nube'], ref.get('quitar', []))
        sal[nombre] = medir(im, m, ref['llama'])
    return sal


def medir_par(ruta, ruta_sin, llama):
    """Nube de un fotograma: máscara por diferencia con el mismo fotograma sin partículas (scripts/prueba-nube-despegue.mjs)."""
    im = _rgb(ruta)
    return medir(im, mascara_diferencia(im, _rgb(ruta_sin)), [float(x) for x in llama])


def main(a):
    if '--referentes' in a:
        print(json.dumps(referentes(), ensure_ascii=False, indent=1))
        return
    op = {}
    pos = []
    i = 0
    while i < len(a):
        if a[i].startswith('--') and a[i] != '--json':
            op[a[i][2:]] = a[i + 1]
            i += 2
        else:
            pos.append(a[i])
            i += 1
    res = []
    for ruta in [p for p in pos if p != '--json']:
        im = _rgb(ruta)
        m = mascara_diferencia(im, _rgb(op['sin']))
        res.append(medir(im, m, [float(x) for x in op['llama'].split(',')]))
    print(json.dumps(res if len(res) != 1 else res[0], ensure_ascii=False))


if __name__ == '__main__':
    main(sys.argv[1:])
