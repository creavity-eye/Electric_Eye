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

  ambar_luz (fracción de lo encendido con R/B ≥ 1,6: sodio), y con --mpx=M (metros por píxel del cuadro reducido a 960 de
  ancho) la «ciudad» y su núcleo (17-11): ciudad = donde la energía media a 1 km (luz LINEAL, sRGB deshecho) pasa de su
  p40; ciudad_q = cuantiles 25/50/75/90/95/99 de la luminancia en ella; nucleo_p90 / nucleo_p99 = p90 y p99 de la energía
  a 1 km sobre su mediana (el núcleo brillante: ISS de Nueva York 2,1–3,0 y 3,2–5,3).

Uso:  python3 execution/medir_noche.py img... [--json] [--mpx=M] [--umbral=U] [--ancho=0] [--caja=x0,y0,x1,y1]
(--mpx son los metros por píxel del cuadro REDUCIDO A 960 de ancho: para un recorte de w px a m m/px, m·w/960.)
Referentes medidos (15-11): referencias/noche/FUENTES.md.
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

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


def _caja(a, k):
    """Media en una ventana de k×k px (borde repetido)."""
    r = k // 2
    b = np.pad(a, r, mode='edge')
    c = b.cumsum(0).cumsum(1)
    c = np.pad(c, ((1, 0), (1, 0)))
    return (c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k])[:a.shape[0], :a.shape[1]] / (k * k)


def ciudad(Lg, mpx, g=None):
    """Cuantiles de la luminancia en la ciudad y razones del núcleo (energía lineal media a 1 km); con el color `g`, el grano
    y los racimos blancos (23-11, encargo noche-luz-iss):
      grano_p90 = p90 de L / (media de L en ~400 m) en la ciudad: cuánto sobresale cada luz de su barrio (punteado alto,
      tejido continuo bajo; ISS035-E-8056 en el encuadre de Nueva York a z10: ~1,3);
      blanco_luz = fracción de la ciudad blanca y clara (L > 0,45 y R/B < 1,3: focos de halogenuro y mercurio);
      blanco_racimo = área media (px a 960) de las manchas blancas conexas: los «racimos» de los polígonos industriales."""
    lin = np.where(Lg <= 0.04045, Lg / 12.92, ((Lg + 0.055) / 1.055) ** 2.4)
    k = max(3, int(round(1000 / mpx)) | 1)
    B = _caja(lin, k)
    m = B > np.percentile(B, 40)
    q = np.percentile(B[m], [50, 90, 99])
    r = {'ciudad_q': [round(float(v), 2) for v in np.percentile(Lg[m], [25, 50, 75, 90, 95, 99])],
         'nucleo_p90': round(float(q[1] / q[0]), 2), 'nucleo_p99': round(float(q[2] / q[0]), 2)}
    if g is not None:
        loc = _caja(Lg, max(3, int(round(400 / mpx)) | 1))
        mm = m & (loc > 0.05)
        r['grano_p90'] = round(float(np.percentile(Lg[mm] / loc[mm], 90)), 2) if mm.any() else None
        bl = (Lg > 0.45) & (g[..., 0] / np.maximum(g[..., 2], 1e-3) < 1.3)
        r['blanco_luz'] = round(float((bl & m).sum() / max(m.sum(), 1)), 4)
        # Color del blanco (29-11, encargo noche-blanco): mediana del blanco de la ciudad, 0–255. En ISS035-E-8056 es el de una
        # lámpara de mercurio o halogenuro, verde ≥ rojo (Nueva York a z10 en el mismo encuadre: 187, 189, 166 de media); el
        # nuestro, de chispas cálidas mezcladas con sodio, era rojo > verde (209, 200, 175).
        r['blanco_color'] = [int(v) for v in np.round(np.median(g[bl & m], axis=0) * 255)] if (bl & m).any() else None
        # Luz de lo blanco (29-11): media de L en el blanco de la ciudad. En ISS035 el blanco es LUZ (chispas casi a 1 con su
        # mancha: 0,73); un relleno gris azulado que pasa el umbral de blanco da un gris medio.
        r['blanco_L'] = round(float(Lg[bl & m].mean()), 3) if (bl & m).any() else None
        et, n = ndimage.label(bl & m)
        r['blanco_racimo'] = round(float((bl & m).sum() / n), 1) if n else 0.0
        # Placa blanca (23-11): la mayor mancha conexa de blanco quemado (L > 0,8, R/B < 1,35) como fracción del cuadro. En
        # ISS035 el blanco son chispas separadas (Nueva York a z10 en el mismo encuadre: 0,0014); con la luz de edificios
        # fundida, Midtown era una placa (0,016) y a z12 una banda (0,066).
        q = (Lg > 0.8) & (g[..., 0] / np.maximum(g[..., 2], 1e-3) < 1.35)
        eq, nq = ndimage.label(q)
        r['placa'] = round(float(np.bincount(eq.ravel())[1:].max() / q.size), 4) if nq else 0.0
        # Perfil de los puntos blancos sueltos (23-11): anillo a 1 px sobre el pico, descontado el fondo (mediana 11 px). Un
        # disco (meseta) da ~1; un punto con su caída, ~0,4–0,6 (ISS035 en el encuadre de Nueva York a z10: 0,59).
        mx = ndimage.maximum_filter(Lg, 7)
        fondo = ndimage.median_filter(Lg, 11)
        pk = (Lg == mx) & bl & (Lg - fondo > 0.15)
        pk[:2] = pk[-2:] = False
        pk[:, :2] = pk[:, -2:] = False
        ys, xs = np.nonzero(pk)
        if len(ys):
            anillo = np.mean([Lg[y - 1:y + 2, x - 1:x + 2].sum() - Lg[y, x] for y, x in zip(ys, xs)], dtype=np.float64) / 8
            r['punto_r1'] = round(float((anillo - fondo[ys, xs].mean()) / max(float((Lg[ys, xs] - fondo[ys, xs]).mean()), 1e-3)), 2)
        else:
            r['punto_r1'] = None
    return r


FRANJAS = [(0.05, 0.1), (0.1, 0.2), (0.2, 0.35), (0.35, 0.5), (0.5, 0.7), (0.7, 1.01)]


def franjas(g, Lg):
    """Color por franja de luminancia (23-11): [desde, hasta, fracción del cuadro, R/B de la media, color mediano 0–255]. La
    curva de color de una cámara: en ISS035-E-8056 (sodio de 2013) el azul casi no entra hasta 0,25 (R/B 3,3–4,4) y lo más
    claro blanquea (R/B 1,5 sobre 0,7)."""
    out = []
    for lo, hi in FRANJAS:
        m = (Lg >= lo) & (Lg < hi)
        if not m.any():
            out.append([lo, hi, 0.0, None, None])
            continue
        c = g[m].mean(axis=0)
        out.append([lo, hi, round(float(m.mean()), 4), round(float(c[0] / max(c[2], 1e-3)), 2),
                    [int(v) for v in np.round(np.median(g[m], axis=0) * 255)]])
    return out


def blanco_en_caja(ruta, caja):
    """Fracción blanca (L > 0,45 y R/B < 1,3, como blanco_luz) y luminancia media en la caja x0,y0,x1,y1 (px de la imagen tal
    cual, sin reducir): dónde está el blanco (29-11: Midtown en ISS035, en el mismo encuadre, 59 % blanco; el nuestro, 5 %)."""
    g = np.asarray(Image.open(ruta).convert('RGB'), dtype=np.float32) / 255
    x0, y0, x1, y1 = caja
    g = g[max(0, y0):y1, max(0, x0):x1]
    L = g @ PESOS
    bl = (L > 0.45) & (g[..., 0] / np.maximum(g[..., 2], 1e-3) < 1.3)
    r = {'caja_blanco': round(float(bl.mean()), 3), 'caja_media': round(float(L.mean()), 3),
         # Luz de lo blanco en la caja: chispas con su mancha (ISS035 en Midtown ~0,8) frente a un relleno gris (medio).
         'caja_L_blanco': round(float(L[bl].mean()), 3) if bl.any() else None,
         # Color del blanco en la caja (21-12, encargo midtown-chispas): mediana 0–255. El blanco de Midtown en ISS035-E-8056 es
         # más azulado que el de la ciudad (205, 204, 186 frente a 192, 194, 168: oficinas de fluorescente y mercurio); el
         # nuestro era crema (237, 232, 204).
         'caja_color_blanco': [int(v) for v in np.round(np.median(g[bl], axis=0) * 255)] if bl.any() else None}
    # Borde del núcleo (29-11): fracción blanca en anillos de ANILLO px alrededor del centro de la caja (a 58 m/px, ~350 m) y
    # el mayor salto entre dos anillos seguidos sobre el anillo más blanco. Un núcleo que se desvanece hacia fuera (ISS035) baja en
    # escalones pequeños; una mancha recortada (pegatina), de golpe.
    G = np.asarray(Image.open(ruta).convert('RGB'), dtype=np.float32) / 255
    LG = G @ PESOS
    B = (LG > 0.45) & (G[..., 0] / np.maximum(G[..., 2], 1e-3) < 1.3)
    cy, cx = (y0 + y1) / 2, (x0 + x1) / 2
    yy, xx = np.mgrid[0:B.shape[0], 0:B.shape[1]]
    d = np.hypot(yy - cy, xx - cx)
    perfil = [float(B[(d >= a) & (d < a + ANILLO)].mean()) for a in range(0, 6 * ANILLO, ANILLO)]
    r['perfil_blanco'] = [round(v, 3) for v in perfil]
    r['borde_blanco'] = round(max(perfil[i] - perfil[i + 1] for i in range(len(perfil) - 1)) / max(max(perfil), 1e-3), 2)
    return r


ANILLO = 6


def medir(ruta, mpx=None, umbral=None, ancho=960):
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
    # --ancho=0: a su tamaño (un recorte en el mismo encuadre que una foto, sin ampliarlo; --mpx entonces es el suyo).
    g = np.asarray(im if not ancho else im.resize((ancho, round(im.height * ancho / im.width)), Image.BILINEAR), dtype=np.float32) / 255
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
        # Detalle fino de la ciudad encendida (> 0,25), sin depender del encuadre (23-11): la trama de calles nítida de ISS035
        # da 12 en el encuadre de Nueva York a z10; el remuestreo lineal a 1:1 dejaba nuestro cuadro en 7.
        'fino_ciudad': round(float(lap[Lg > 0.25].mean() * 100), 2) if (Lg > 0.25).any() else None,
        'saturadas': round(float((Lg > 0.95).mean()), 4),
        'coherencia_luz': coh,
        'ambar_luz': round(float((g[luz][:, 0] / np.maximum(g[luz][:, 2], 1e-3) >= 1.6).mean()), 3) if n else None,
        **(ciudad(Lg, mpx, g) if mpx else {}),
        'franjas': franjas(g, Lg),
        # Encendido a un umbral FIJO (23-11): el de «luz» (3 × la mediana) depende del encuadre (un cuadro todo ciudad no tiene
        # nada «encendido»); con --umbral se compara con una foto en el mismo suelo (ISS035: 3 × su mediana = 0,54).
        **({'sobre_umbral': round(float((Lg > umbral).mean()), 4)} if umbral else {}),
    }


def main(argv):
    rutas = [a for a in argv if not a.startswith('--')]
    mpx = next((float(a.split('=')[1]) for a in argv if a.startswith('--mpx=')), None)
    umbral = next((float(a.split('=')[1]) for a in argv if a.startswith('--umbral=')), None)
    ancho = next((int(a.split('=')[1]) for a in argv if a.startswith('--ancho=')), 960)
    caja = next(([int(v) for v in a.split('=')[1].split(',')] for a in argv if a.startswith('--caja=')), None)
    res = {r: {**medir(r, mpx, umbral, ancho), **(blanco_en_caja(r, caja) if caja else {})} for r in rutas}
    if '--json' in argv:
        print(json.dumps(res, ensure_ascii=False))
    else:
        for r, m in res.items():
            print(Path(r).name, ' · '.join(f'{k} {v}' for k, v in m.items()))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
