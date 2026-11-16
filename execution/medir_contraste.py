#!/usr/bin/env python3
"""Contraste de un fotograma con la MISMA cuenta que el LAVADO del cazador (scripts/qa/detectores.mjs, medirFoto).

Imagen reducida a 320 px de ancho, luminancia Rec. 709 sobre los valores sRGB (sin linealizar, como el cazador),
histograma de 256 cubos y p98 − p2 con «el primer cubo cuya cuenta acumulada llega a q·n». Además da la media, la
saturación media (máx − mín) / máx y la fracción de agua (azul > rojo + 0,06 con croma > 0,08), que el cazador usa para
eximir el mar abierto, y la figura y fondo de una carta (tierra_agua: mediana de luminancia de la tierra menos la del agua).

Sirve para medir referentes reales (satélite, atlas impresos, mapas de OpenFreeMap, Black Marble, fotos de la ISS) por
el MISMO camino que nuestros fotogramas antes de tocar el arte o el umbral (aprendizajes del 14-11 y 15-11).

Uso:
  python3 execution/medir_contraste.py img1.jpg [img2.jpg …]          # una línea por imagen
  python3 execution/medir_contraste.py --hoja hoja.jpg                 # los 4 fotogramas de una hoja del barrido global
  python3 execution/medir_contraste.py --json img…                     # salida JSON
  python3 execution/medir_contraste.py --agua-ref=real-positron-sinrotulos-nueva-york-z10.png img…
        # figura y fondo con el agua del referente OSM del mismo encuadre (cartas de agua gris)
"""
from __future__ import annotations

import json
import sys

import numpy as np
from PIL import Image

ANCHO = 320
# Hojas del barrido global (scripts/qa/cazar.mjs): 3 columnas de 384×216 px, cuadros en estas esquinas (z6, z10, z14, z17).
CUADROS_HOJA = [(8, 34), (400, 34), (792, 34), (8, 296)]
TAM_HOJA = (384, 216)


def reducir_como_lienzo(a: np.ndarray, w: int, h: int) -> np.ndarray:
    """Reducción como drawImage de Chromium (calidad «low»): bilineal SIN prefiltro en el centro de cada píxel de salida.
    Medido contra medirFoto en el propio navegador sobre 154 imágenes (16-11): con un filtro de área (BOX) p98 − p2 salía
    0,04 de media y hasta 0,23 más bajo en mapas con rótulos y líneas finas (el lienzo muestrea, no promedia)."""
    H, W = a.shape[:2]
    fx = np.clip((np.arange(w) + 0.5) * W / w - 0.5, 0, W - 1)
    fy = np.clip((np.arange(h) + 0.5) * H / h - 0.5, 0, H - 1)
    x0 = np.minimum(np.floor(fx).astype(int), W - 2); y0 = np.minimum(np.floor(fy).astype(int), H - 2)
    tx = (fx - x0)[None, :, None]; ty = (fy - y0)[:, None, None]
    a00 = a[y0][:, x0]; a01 = a[y0][:, x0 + 1]; a10 = a[y0 + 1][:, x0]; a11 = a[y0 + 1][:, x0 + 1]
    return (a00 * (1 - tx) + a01 * tx) * (1 - ty) + (a10 * (1 - tx) + a11 * tx) * ty


def mascara_agua_ref(ruta: str, color: str = '#C2C8CA', tol: float = 12) -> np.ndarray:
    """Agua de un referente OSM sin rótulos en la MISMA geometría (scripts/qa/referente-openfreemap.mjs --rotulos=0): los
    píxeles a < tol niveles del color del agua de su estilo (Positron: rgb(194, 200, 202)). Sirve para medir la figura y fondo
    de cartas cuya agua no es azul (atlas #C6D1CB, minimal, Positron), donde la máscara «azul > rojo» no la ve."""
    a = np.asarray(Image.open(ruta).convert('RGB'), dtype=np.float64)
    c = np.array([int(color[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float64)
    return np.abs(a - c).max(axis=2) < tol


def medir(img: Image.Image, agua_ref: np.ndarray | None = None) -> dict:
    """Medidas del cazador sobre una imagen PIL (RGB). agua_ref: máscara de agua (mascara_agua_ref) del mismo encuadre."""
    img = img.convert('RGB')
    h = max(1, round(img.height * ANCHO / img.width))
    d = reducir_como_lienzo(np.asarray(img, dtype=np.float64) / 255.0, ANCHO, h)
    r, g, b = d[..., 0], d[..., 1], d[..., 2]
    L = 0.2126 * r + 0.7152 * g + 0.0722 * b
    mx = d.max(axis=2)
    mn = d.min(axis=2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-9), 0)
    agua = (b > r + 0.06) & (mx - mn > 0.08)
    hist = np.bincount(np.clip(np.round(L * 255).astype(int), 0, 255).ravel(), minlength=256)
    acc = np.cumsum(hist)
    n = L.size

    def pct(q: float) -> float:
        i = int(np.argmax(acc >= q * n))
        return i / 255

    # Figura y fondo (16-11, cartografía clara de Nueva York a z10): mediana de la luminancia de la tierra menos la del agua,
    # con el agua como azul > rojo + 0,06 (sin el umbral de croma: el agua gris azulada de los papeles —documental #AFC3C3,
    # Positron— tiene croma 0,08 o menos). National Geographic real +0,09; nada (None) si el agua es < 3 % o > 97 % del cuadro.
    azul = b > r + 0.06
    if agua_ref is not None:
        m = Image.fromarray(agua_ref.astype(np.uint8) * 255).resize((ANCHO, h), Image.NEAREST)
        azul = np.asarray(m) > 127
    fa = float(azul.mean())
    ta = float(np.median(L[~azul]) - np.median(L[azul])) if 0.03 <= fa <= 0.97 else None
    return {'media': float(L.mean()), 'rango': pct(0.98) - pct(0.02), 'p2': pct(0.02), 'p98': pct(0.98),
            'sat': float(sat.mean()), 'agua': float(agua.mean()), 'tierra_agua': ta}


def cuadros_hoja(ruta: str) -> list[Image.Image]:
    """Los 4 fotogramas (z6, z10, z14, z17) de una hoja del barrido global."""
    im = Image.open(ruta).convert('RGB')
    w, h = TAM_HOJA
    return [im.crop((x, y, x + w, y + h)) for x, y in CUADROS_HOJA]


def main(args: list[str]) -> int:
    como_json = '--json' in args
    ref = next((a.split('=', 1)[1] for a in args if a.startswith('--agua-ref=')), None)
    agua_ref = mascara_agua_ref(ref) if ref else None
    args = [a for a in args if a != '--json' and not a.startswith('--agua-ref=')]
    salida = []
    if args and args[0] == '--hoja':
        for ruta in args[1:]:
            for z, c in zip((6, 10, 14, 17), cuadros_hoja(ruta)):
                salida.append({'img': f'{ruta}#z{z}', **medir(c)})
    else:
        for ruta in args:
            salida.append({'img': ruta, **medir(Image.open(ruta), agua_ref)})
    if como_json:
        print(json.dumps(salida, indent=1))
    else:
        for s in salida:
            ta = '  —  ' if s['tierra_agua'] is None else f"{s['tierra_agua']:+.3f}"
            print(f"rango {s['rango']:.3f}  media {s['media']:.3f}  p2 {s['p2']:.3f}  p98 {s['p98']:.3f}  "
                  f"sat {s['sat']:.3f}  agua {s['agua']:.2f}  tierra−agua {ta}  {s['img']}")
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
