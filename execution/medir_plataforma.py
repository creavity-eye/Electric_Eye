#!/usr/bin/env python3
"""Mide cómo se asienta un complejo de lanzamiento en el terreno, en una vista cenital (foto de satélite o fotograma).

Auditor 13-11 («Necoclí → ISS»: losa gris pegada sobre las copas). La misma medida sobre el referente real (Sentinel-2 de
Starbase / LC-39A, execution/recorte_sentinel2.py) y sobre nuestra vista cenital del render:
  area_km2       zona desbrozada conectada con el centro (umbral de Otsu sobre la luminancia suavizada: bosque oscuro
                 frente a suelo claro).
  rectos_pct     % de tramos de 40 m del borde que son rectos (< 0,5 px... 0,5 m de la cuerda): borde de plantilla.
  salto_borde    luminancia a 10–25 m DENTRO del borde / a 10–25 m FUERA (bosque): cuánto «salta» la losa sobre la selva.
  transicion_m   distancia (mediana por rayos) en la que la luminancia pasa del 20 % al 80 % entre bosque e interior.
  sombra_pct     % del área desbrozada más oscura que 0,6 × su mediana (sombras de torre, tanques y borde del bosque).
Uso: python3 execution/medir_plataforma.py IMG --mpp M [--centro x,y] [--excluir x0,y0,x1,y1 ...] [--json salida.json]
"""
import argparse
import json
import math
from collections import deque

import numpy as np
from PIL import Image, ImageFilter


def otsu(v):
    h, b = np.histogram(v, bins=128, range=(0, 255))
    p = h / h.sum()
    w = np.cumsum(p)
    mu = np.cumsum(p * (b[:-1] + b[1:]) / 2)
    mt = mu[-1]
    s = (mt * w - mu) ** 2 / (w * (1 - w) + 1e-12)
    return float(b[np.argmax(s)])


def medir(ruta, mpp, centro=None, excluir=(), sol=None):
    im = Image.open(ruta).convert('RGB')
    a = np.asarray(im).astype(float)
    L = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    r = max(1, int(round(6 / mpp)))  # suavizado a ~6 m: copas sueltas no cuentan como claro
    Ls = np.asarray(Image.fromarray(L.clip(0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(r))).astype(float)
    h, w = L.shape
    cy, cx = (h // 2, w // 2) if not centro else (centro[1], centro[0])
    valido = np.ones_like(L, bool)
    for x0, y0, x1, y1 in excluir:
        valido[y0:y1, x0:x1] = False
    # Suelo desnudo por color (no por luz: las copas al sol de la hora dorada son tan claras como la grava): tierra/grava
    # con R ≥ 1,04 G, u hormigón gris poco saturado y claro; el dosel, verde (R < G) aunque esté iluminado.
    R, G = a[..., 0], a[..., 1]
    sat = a.max(2) - a.min(2)
    desnudo = (((R >= 1.04 * G) & (L > 60)) | ((sat < 25) & (L > 120))).astype(np.uint8) * 255
    frac = np.asarray(Image.fromarray(desnudo).filter(ImageFilter.BoxBlur(r))).astype(float) / 255
    t = otsu(Ls[valido])
    m = (frac > 0.5) & valido
    # Relleno desde el punto claro más cercano al centro.
    seen = np.zeros_like(m)
    q = deque()
    ys, xs = np.nonzero(m[max(0, cy - 20):cy + 21, max(0, cx - 20):cx + 21])
    for y, x in zip(ys + max(0, cy - 20), xs + max(0, cx - 20)):
        seen[y, x] = True
        q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            Y, X = y + dy, x + dx
            if 0 <= Y < h and 0 <= X < w and m[Y, X] and not seen[Y, X]:
                seen[Y, X] = True
                q.append((Y, X))
    area = seen.sum() * mpp * mpp / 1e6
    ys, xs = np.nonzero(seen)
    if not len(xs):
        return {'area_km2': 0}
    c0 = (ys.mean(), xs.mean())
    # Borde por rayos desde el centroide.
    borde, trans, dentro, fuera = [], [], [], []
    for k in range(360):
        ang = k * math.pi / 180
        dy, dx = -math.sin(ang), math.cos(ang)
        rr, ult = 0.0, 0.0
        while True:
            y, x = int(round(c0[0] + dy * rr)), int(round(c0[1] + dx * rr))
            if not (0 <= y < h and 0 <= x < w):
                ult = None
                break
            if seen[y, x]:
                ult = rr
            elif ult is not None and rr - ult > 12 / mpp:
                break
            rr += 0.5
        if ult is None:
            continue
        borde.append((c0[1] + dx * ult, c0[0] + dy * ult))
        perfil = []
        for d in np.arange(-40, 40.01, 0.5):
            y, x = int(round(c0[0] + dy * (ult + d / mpp))), int(round(c0[1] + dx * (ult + d / mpp)))
            perfil.append(L[y, x] if (0 <= y < h and 0 <= x < w and valido[y, x]) else np.nan)
        perfil = np.array(perfil)
        ds = np.arange(-40, 40.01, 0.5)
        lin, lout = np.nanmean(perfil[(ds >= -25) & (ds <= -10)]), np.nanmean(perfil[(ds >= 10) & (ds <= 25)])
        if np.isnan(lin) or np.isnan(lout):
            continue
        dentro.append(lin)
        fuera.append(lout)
        p20, p80 = lout + 0.2 * (lin - lout), lout + 0.8 * (lin - lout)
        dentro_80 = ds[(ds <= 10) & (perfil >= p80)]
        if len(dentro_80):
            d80 = dentro_80.max()
            fuera_20 = ds[(ds > d80) & (perfil <= p20)]
            if len(fuera_20):
                trans.append(float(fuera_20.min() - d80))
    # Rectitud: tramos de 40 m.
    pts = [(x * mpp, y * mpp) for x, y in borde]
    n = len(pts)
    rectos = tot = 0
    for i in range(n):
        Lc, j = 0.0, i
        while Lc < 40 and j < i + n:
            a0, b0 = pts[j % n], pts[(j + 1) % n]
            Lc += math.hypot(b0[0] - a0[0], b0[1] - a0[1])
            j += 1
        A, B = pts[i], pts[j % n]
        cu = math.hypot(B[0] - A[0], B[1] - A[1]) or 1
        dmax = max([abs((B[0] - A[0]) * (A[1] - P[1]) - (A[0] - P[0]) * (B[1] - A[1])) / cu for P in (pts[q % n] for q in range(i + 1, j))] or [0])
        tot += 1
        rectos += dmax < max(0.5, mpp * 0.75)
    med = np.median(L[seen])
    # Sombras con el sol (norte arriba): mediana de luz del claro en el sector contrario al sol frente al del sol (±35°,
    # 25–130 m del centro: lejos de la sombra del bosque del borde). Sin sombras proyectadas ≈ 1; con ellas, < 1.
    asim = None
    if sol is not None:
        yy, xx = np.nonzero(seen)
        dx, dy = (xx - c0[1]) * mpp, -(yy - c0[0]) * mpp
        dist = np.hypot(dx, dy)
        az = (np.degrees(np.arctan2(dx, dy)) + 360) % 360
        dif = lambda a0: np.abs((az - a0 + 180) % 360 - 180)
        ok_d = (dist > 25) & (dist < 130)
        anti, haciasol = L[yy, xx][ok_d & (dif((sol + 180) % 360) < 35)], L[yy, xx][ok_d & (dif(sol) < 35)]
        if len(anti) > 20 and len(haciasol) > 20:
            asim = round(float(np.percentile(anti, 25) / np.percentile(haciasol, 25)), 2)
    return {'luz_antisol_sol_p25': asim, 'imagen': ruta, 'mpp': mpp, 'umbral_otsu': round(t, 1), 'area_km2': round(float(area), 4),
            'rectos_pct': round(100 * rectos / max(1, tot), 1),
            'salto_borde': round(float(np.median(dentro) / max(1, np.median(fuera))), 2) if dentro else None,
            'transicion_m': round(float(np.median(trans)), 1) if trans else None,
            'sombra_pct': round(float(100 * (L[seen] < 0.6 * med).mean()), 1)}


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('imagenes', nargs='+')
    ap.add_argument('--mpp', type=float, nargs='+', required=True)
    ap.add_argument('--excluir', nargs='*', default=[], help='cajas x0,y0,x1,y1 (títulos, créditos)')
    ap.add_argument('--sol', type=float, help='azimut del sol (grados, norte arriba) para medir las sombras')
    ap.add_argument('--json')
    o = ap.parse_args()
    exc = [tuple(int(v) for v in e.split(',')) for e in o.excluir]
    res = []
    for k, ruta in enumerate(o.imagenes):
        mpp = o.mpp[min(k, len(o.mpp) - 1)]
        r = medir(ruta, mpp, excluir=exc, sol=o.sol)
        res.append(r)
        print(json.dumps(r, ensure_ascii=False))
    if o.json:
        json.dump(res, open(o.json, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
