#!/usr/bin/env python3
"""Medidas de un fotograma de NOCHE (estilos luces, noche, noche-dramatica) contra fotos reales de la ISS y el Black Marble.

Mide con las MISMAS definiciones que el cazador (scripts/qa/detectores.mjs, medirFoto: cuadro reducido a 320 px de ancho,
luminancia Rec. 709 sobre valores 0–1 sin linealizar) y añade lo propio de la noche:
  media, negro (fracción < 0,03), rango (p98 − p2), celdas_planas (8×8 celdas con < 2 % de bordes y desviación < 0,02),
  luz (fracción de píxeles encendidos: luminancia > 0,25 y por encima de 3× la mediana del cuadro),
  rb_luz / gb_luz (R/B y G/B medios de lo encendido: sodio ámbar ≈ R/B 2–4, LED blanco ≈ 1,1–1,5),
  fino_luz (energía de detalle fino DENTRO de lo encendido: |Laplaciano| medio de la luminancia en las luces, ×100; una
  ciudad real a escala de ciudad son calles encendidas, rayas de 1–3 px: alto; una mancha del Black Marble ampliada ×16 es
  un degradado: bajo), saturadas (fracción del cuadro con luminancia > 0,95: el Black Marble ampliado quema la ciudad).

Uso:  python3 execution/medir_noche.py img... [--json]
Referentes medidos (15-11): referencias/noche/FUENTES.md.
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image

PESOS = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)


def _gauss(a, s, eje):
    r = int(np.ceil(3 * s))
    k = np.exp(-np.arange(-r, r + 1) ** 2 / (2 * s * s))
    k /= k.sum()
    p = [(0, 0)] * a.ndim
    p[eje] = (r, r)
    b = np.pad(a, p, mode='edge')
    return np.apply_along_axis(lambda v: np.convolve(v, k, mode='valid'), eje, b)


def coherencia(L, mascara, s=1.5):
    """Coherencia media del tensor de estructura (Sobel, integración gaussiana σ s) en `mascara`, ponderada por la energía
    del gradiente; None si no hay luz."""
    if not mascara.any():
        return None
    P = np.pad(L, 1, mode='edge')
    gx = (P[:-2, 2:] + 2 * P[1:-1, 2:] + P[2:, 2:]) - (P[:-2, :-2] + 2 * P[1:-1, :-2] + P[2:, :-2])
    gy = (P[2:, :-2] + 2 * P[2:, 1:-1] + P[2:, 2:]) - (P[:-2, :-2] + 2 * P[:-2, 1:-1] + P[:-2, 2:])
    g = lambda a: _gauss(_gauss(a, s, 0), s, 1)
    jxx, jyy, jxy = g(gx * gx), g(gy * gy), g(gx * gy)
    tr = jxx + jyy
    coh = np.sqrt((jxx - jyy) ** 2 + 4 * jxy ** 2) / np.maximum(tr, 1e-9)
    w = tr * mascara
    return round(float((coh * w).sum() / max(w.sum(), 1e-12)), 3)


def medir(ruta):
    im = Image.open(ruta).convert('RGB')
    w = 320
    h = round(im.height * w / im.width)
    a = np.asarray(im.resize((w, h), Image.BILINEAR), dtype=np.float32) / 255
    L = a @ PESOS
    p2, p98 = np.percentile(L, [2, 98])
    # Bordes como medirFoto: |L − derecha| + |L − abajo| > 0,05.
    b = np.zeros_like(L, dtype=bool)
    b[:-1, :-1] = (np.abs(L[:-1, :-1] - L[:-1, 1:]) + np.abs(L[:-1, :-1] - L[1:, :-1])) > 0.05
    planas = 0
    for cy in range(8):
        for cx in range(8):
            ys, ye = cy * h // 8, (cy + 1) * h // 8
            xs, xe = cx * w // 8, (cx + 1) * w // 8
            if b[ys:ye, xs:xe].mean() < 0.02 and L[ys:ye, xs:xe].std() < 0.02:
                planas += 1
    # Luces: a resolución completa (las calles encendidas son de 1–3 px).
    g = np.asarray(im.resize((960, round(im.height * 960 / im.width)), Image.BILINEAR), dtype=np.float32) / 255
    Lg = g @ PESOS
    med = float(np.median(Lg))
    luz = (Lg > 0.25) & (Lg > 3 * med)
    lap = np.zeros_like(Lg)
    lap[1:-1, 1:-1] = np.abs(4 * Lg[1:-1, 1:-1] - Lg[:-2, 1:-1] - Lg[2:, 1:-1] - Lg[1:-1, :-2] - Lg[1:-1, 2:])
    n = int(luz.sum())
    coh = coherencia(Lg, luz)
    rgb = g[luz].mean(axis=0) if n else np.zeros(3)
    return {
        'media': round(float(L.mean()), 4), 'negro': round(float((L < 0.03).mean()), 3), 'rango': round(float(p98 - p2), 3),
        'celdas_planas': round(planas / 64, 3), 'luz': round(n / Lg.size, 4),
        'rb_luz': round(float(rgb[0] / max(rgb[2], 1e-3)), 2) if n else None,
        'gb_luz': round(float(rgb[1] / max(rgb[2], 1e-3)), 2) if n else None,
        'fino_luz': round(float(lap[luz].mean() * 100), 2) if n else None,
        'saturadas': round(float((Lg > 0.95).mean()), 4),
        'coherencia_luz': coh,
    }


def main(argv):
    rutas = [a for a in argv if not a.startswith('--')]
    res = {r: medir(r) for r in rutas}
    if '--json' in argv:
        print(json.dumps(res, ensure_ascii=False))
    else:
        for r, m in res.items():
            print(Path(r).name, ' · '.join(f'{k} {v}' for k, v in m.items()))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
