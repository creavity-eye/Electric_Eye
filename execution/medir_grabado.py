#!/usr/bin/env python3
"""Densidad y tono de un relieve grabado (normales sepia sobre papel) frente a un grabado real.

Medido el 16-11 sobre el «Lago Titicaca» de Baluarte sobre Raimondi (1893, Library of Congress, gdcwdl.wdl_15667;
scripts/qa/referencias-detector/sano-real-baluarte-grabado-z6.jpg) y el fotograma del grabado emulado a z7
(scripts/prueba-grabado-trazos.py). La tinta de cada píxel se normaliza entre el papel (p97 de la luminancia) y la tinta
más oscura (p1), así vale igual para un escaneo amarillento y para nuestra tinta plana; todo se mide DENTRO del relieve
(bloques de 24 px con tinta), no sobre la llanura, que en los dos va en blanco.

  tinta   tinta media en el relieve (real 0,35)
  tono75  p75 de la tinta suavizada a σ 6 px: lo oscuro que llega a ser una ladera en sombra (real 0,47)
  huecos  fracción de celdas de 12 px del relieve sin tinta (< 0,06): papel suelto entre trazos (real 0,08)
  coh     coherencia mediana de la orientación de los trazos (tensor de estructura, σ 6 px): líneas paralelas → 1,
          espigas y trazos sueltos en todas direcciones → 0 (real 0,54)
Uso: python3 execution/medir_grabado.py imagen…
"""
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import binary_closing, gaussian_filter


def tinta_normalizada(ruta):
    a = np.asarray(Image.open(ruta).convert('L'), np.float32)
    papel, tinta = np.percentile(a, 97), np.percentile(a, 1)
    return np.clip((papel - a) / max(papel - tinta, 1.0), 0, 1)


def medir(ruta):
    t = tinta_normalizada(ruta)
    b = 24
    H, W = (t.shape[0] // b) * b, (t.shape[1] // b) * b
    tt = t[:H, :W]
    relieve = binary_closing(tt.reshape(H // b, b, W // b, b).mean((1, 3)) > 0.04, iterations=1)
    m = np.kron(relieve, np.ones((b, b))).astype(bool)
    c = 12
    tc = tt.reshape(H // c, c, W // c, c).mean((1, 3))
    mc = m.reshape(H // c, c, W // c, c).mean((1, 3)) > 0.5
    gy, gx = np.gradient(gaussian_filter(tt, 1.0))
    jxx, jyy, jxy = (gaussian_filter(q, 6) for q in (gx * gx, gy * gy, gx * gy))
    coh = np.hypot(jxx - jyy, 2 * jxy) / (jxx + jyy + 1e-9)
    tl = gaussian_filter(tt, 6)
    sel = m & (tl > 0.12)
    if not m.any():
        return {'tinta': 0.0, 'tono75': 0.0, 'huecos': 1.0, 'coh': 0.0, 'relieve': 0.0}
    return {'tinta': round(float(tt[m].mean()), 3), 'tono75': round(float(np.percentile(tl[m], 75)), 3),
            'huecos': round(float((tc[mc] < 0.06).mean()), 3) if mc.any() else 1.0,
            'coh': round(float(np.median(coh[sel])), 3) if sel.any() else 0.0, 'relieve': round(float(m.mean()), 3)}


if __name__ == '__main__':
    for r in sys.argv[1:]:
        print(r, medir(r))
