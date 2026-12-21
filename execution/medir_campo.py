#!/usr/bin/env python3
"""Un campo de cultivo a escala de calle, medido como una foto aérea (23-11, encargo jarkov-nuuk-real; juez absoluto, regla 10).

El campo de Járkov a z17 en satélite/Tierra pasaba el detector de baches pero no por foto: beige y MOTEADO (motas claras de
la textura de suelo de roca) frente al verde con LÍNEAS DE SIEMBRA de la foto real de Esri del mismo encuadre. Lo que el ojo
ve se convierte en medidas, sobre la franja cercana del cuadro (filas 300–540 de 960×540: suelo a escala de calle, sin la
cartela del pin ni el horizonte):

  color     mediana RGB del campo y G/R (verde de cultivo > 1, tierra parda/beige < 1).
  motas     fracción de píxeles que son una mota: máximo local del paso-banda (DoG σ 0,7 / 2 px) que pasa de 3 desviaciones
            robustas (MAD) de su vecindad. Una foto real de un campo no tiene motas sueltas (Esri Járkov z17: ~0).
  fino      contraste fino: desviación del DoG (σ 0,7 / 2) relativa a la luz media (×100).
  lineas    coherencia del tensor de estructura a escala de surco (gradiente σ 1, integración σ 6): 1 = todo el detalle fino
            va en una dirección (líneas de siembra, rodadas), 0 = isótropo (grano, motas). Mediana sobre el campo.
  angulo    dirección dominante de ese detalle (grados en la imagen, 0 = horizontal): para comparar con el real.

Con `--columnas=a,b` solo esas columnas: en los fotogramas del cazador las letras del crédito («NATURAL EARTH ·
OPENSTREETMAP», abajo a la izquierda) caen en la franja y dan solas fino 18 en su celda; la ventana del campo es
--filas=300,500 --columnas=300,660 (21-12, encargo jarkov-campo).

Uso: python3 execution/medir_campo.py img… [--json] [--filas=300,540] [--columnas=0,960]
"""
from __future__ import annotations

import json
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd


def medir(ruta: str, filas=(300, 540), columnas=(0, 960)) -> dict:
    a = np.asarray(Image.open(ruta).convert('RGB').resize((960, 540), Image.BILINEAR), dtype=np.float64)
    zona = a[filas[0]:filas[1], columnas[0]:columnas[1]]
    L = zona @ np.array([0.2126, 0.7152, 0.0722])
    med = np.median(zona.reshape(-1, 3), 0)
    dog = nd.gaussian_filter(L, 0.7) - nd.gaussian_filter(L, 2.0)
    luz = max(L.mean(), 1.0)
    # Motas: máximos locales (3×3) del paso-banda con |dog| > 3 MAD de una vecindad de 31 px.
    mad = nd.median_filter(np.abs(dog), size=31) * 1.4826 + 0.5
    pico = (dog == nd.maximum_filter(dog, size=3)) & (dog > 3 * mad)
    valle = (dog == nd.minimum_filter(dog, size=3)) & (dog < -3 * mad)
    # Tensor de estructura.
    gx = nd.gaussian_filter(L, 1.0, order=(0, 1))
    gy = nd.gaussian_filter(L, 1.0, order=(1, 0))
    jxx, jyy, jxy = (nd.gaussian_filter(v, 6.0) for v in (gx * gx, gy * gy, gx * gy))
    tr = jxx + jyy + 1e-9
    coh = np.sqrt((jxx - jyy) ** 2 + 4 * jxy ** 2) / tr
    # Ángulo dominante del detalle (perpendicular al gradiente medio): media circular de 2θ ponderada por energía.
    th = 0.5 * np.arctan2(2 * jxy, jxx - jyy)
    w = tr
    ang = np.degrees(0.5 * np.arctan2((w * np.sin(2 * th)).sum(), (w * np.cos(2 * th)).sum())) + 90
    ang = (ang + 90) % 180 - 90
    return {'color': [int(round(v)) for v in med], 'G/R': round(float(med[1] / max(med[0], 1)), 3), 'luz': round(float(luz / 255), 3),
            'motas': round(float(pico.mean() * 1000), 2), 'motas_osc': round(float(valle.mean() * 1000), 2),
            'fino': round(float(dog.std() / luz * 100), 2), 'lineas': round(float(np.median(coh)), 3), 'angulo': round(float(ang), 1)}


def main(argv: list[str]) -> int:
    filas, columnas = (300, 540), (0, 960)
    for a in argv:
        if a.startswith('--filas='):
            filas = tuple(int(v) for v in a[8:].split(','))
        if a.startswith('--columnas='):
            columnas = tuple(int(v) for v in a[11:].split(','))
    imgs = [a for a in argv if not a.startswith('--')]
    res = {r: medir(r, filas, columnas) for r in imgs}
    if '--json' in argv:
        print(json.dumps(res))
    else:
        for r, m in res.items():
            print(f"{r.split('/')[-1]:48s} color {tuple(m['color'])} G/R {m['G/R']:.2f} luz {m['luz']:.3f} · motas {m['motas']:.2f}‰"
                  f" (oscuras {m['motas_osc']:.2f}‰) · fino {m['fino']:.2f} · líneas {m['lineas']:.3f} · ángulo {m['angulo']:.0f}°")
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
