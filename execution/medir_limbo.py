#!/usr/bin/env python3
"""Tono del limbo terrestre en un fotograma de la vista espacial (reel Necoclí → ISS, 12-11).

En las fotos de la NASA desde la ISS (p. ej. iss056e201248, iss043e093593) el limbo del lado de día es una banda AZUL
(dispersión Rayleigh) y el naranja solo aparece junto al terminador. Nuestro limbo salía salmón (R > B).

Mide, columna a columna, la banda bajo el cielo negro que forman el limbo y la bruma del horizonte (del primer píxel
iluminado hasta un 4 % del alto más abajo), y devuelve la mediana de B/R de su mitad inferior (donde salía el salmón:
R 113, G 81, B 96 en t = 48 s). Uso:
  python3 execution/medir_limbo.py img1.jpg [img2.jpg …] [--min 1.2]
Sale con código 1 si alguna imagen con limbo diurno visible tiene B/R < --min.
"""
import sys
import numpy as np
from PIL import Image


def medir(ruta, banda=4):
    a = np.asarray(Image.open(ruta).convert('RGB')).astype(np.float32)
    h, w, _ = a.shape
    lum = a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    razones, pesos = [], []
    for x in range(int(w * 0.02), int(w * 0.98), 2):
        col = lum[:, x]
        # Primer píxel (desde arriba, por debajo del 35 % para saltar rótulos) con 4 seguidos iluminados: el limbo.
        ilum = col > 18
        y0 = None
        for y in range(int(h * 0.35), h - banda - 4):
            if ilum[y:y + 4].all() and ilum[y + 4:y + banda + 4].mean() > 0.9:
                y0 = y
                break
        if y0 is None:
            continue
        alto = max(6, int(h * 0.04))
        if y0 + alto >= h:
            continue
        b = a[y0 + alto // 2:y0 + alto, x]
        r, g, bl = b[:, 0].mean(), b[:, 1].mean(), b[:, 2].mean()
        if max(r, g, bl) < 50:
            continue
        razones.append(bl / max(r, 1.0))
        pesos.append(1)
    if len(razones) < w * 0.05:
        return None
    return float(np.median(razones)), len(razones)


def main():
    args = [x for x in sys.argv[1:] if not x.startswith('--')]
    minimo = float(sys.argv[sys.argv.index('--min') + 1]) if '--min' in sys.argv else 1.2
    args = [x for x in args if x != str(minimo) and not x.replace('.', '', 1).isdigit()]
    fallos = 0
    for r in args:
        m = medir(r)
        if m is None:
            print(f'{r}: sin limbo visible')
            continue
        br, n = m
        ok = br >= minimo
        fallos += not ok
        print(f'{r}: B/R del limbo = {br:.2f} ({n} columnas) {"OK" if ok else "MAL (salmón: el limbo de día debe ser azul)"}')
    sys.exit(1 if fallos else 0)


if __name__ == '__main__':
    main()
