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
  sep     separación mediana entre una línea y su vecina (px), medida en perfiles perpendiculares a los trazos (tensor de
          estructura a σ 8 px) cada 12 px dentro del relieve: centros de los tramos con tinta > 0,3 (real 4,75; 17-11)
  sep_media  largo del perfil / líneas que lo cruzan, con el papel suelto entre filas y espolones (real 7,4)
  gruesos fracción de tramos de más de 4,5 px (trazos que se funden en manchas; real 0,14)
  largo   largo mediano de una línea (px), siguiéndola desde cada cruce del perfil anterior por su propia dirección (tensor
          de estructura a σ 2,5 px, que se curva con ella) mientras la tinta pase de 0,3, en los dos sentidos (real 23,5; 29-11)
  largo_medio  su media, con cada línea topada a 160 px (real 33,9): las líneas largas de ladera a vaguada del grabador
Cimas y crestas (21-12, encargo grabado-crestas): en el real cada pico es un cono con la cima en papel y las líneas en
rayos, y las dos laderas de una cresta no se tocan; el nuestro llegaba a la cima con tinta (los trazos convergían en ella)
y en las crestas los trazos de las dos laderas se juntaban en espiga (helecho).
  cima    tinta en el disco de 3 px de cada pico / tinta del anillo de 6–18 px (mediana): real 0,09 en los 16 conos del
          Baluarte marcados a mano (sano-real-baluarte-grabado-z6.cimas.json); al azar sobre el relieve, ~1
  radial  radialidad de los trazos del anillo (tensor de estructura: 1 rayos, 0 al azar, −1 en corona): real 0,21
  filo    tinta en el eje de las crestas (divergencia de la bajada > +0,35 px⁻¹, del modelo de elevación) / tinta de
          ladera; necesita la elevación del fotograma (`crestas`), como la nervadura de las vaguadas
Uso: python3 execution/medir_grabado.py imagen… [--cimas=puntos.json]
"""
import json
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import binary_closing, gaussian_filter, map_coordinates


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
        return {'tinta': 0.0, 'tono75': 0.0, 'huecos': 1.0, 'coh': 0.0, 'relieve': 0.0, 'sep': 0.0, 'sep_media': 0.0, 'gruesos': 0.0,
                'largo': 0.0, 'largo_medio': 0.0}
    d = {'tinta': round(float(tt[m].mean()), 3), 'tono75': round(float(np.percentile(tl[m], 75)), 3),
         'huecos': round(float((tc[mc] < 0.06).mean()), 3) if mc.any() else 1.0,
         'coh': round(float(np.median(coh[sel])), 3) if sel.any() else 0.0, 'relieve': round(float(m.mean()), 3)}
    d.update(separacion(tt, m))
    return d


def separacion(t, m, umbral=0.3, largo=48, paso=12):
    """Separación entre líneas en perfiles perpendiculares a los trazos (ver la cabecera: sep, sep_media, gruesos)."""
    H, W = t.shape
    gy, gx = np.gradient(gaussian_filter(t, 1.0))
    jxx, jyy, jxy = (gaussian_filter(q, 8) for q in (gx * gx, gy * gy, gx * gy))
    ang = 0.5 * np.arctan2(2 * jxy, jxx - jyy)  # dirección del gradiente de la tinta: perpendicular a los trazos
    s = np.arange(-largo / 2, largo / 2, 0.5)
    dens, vecinas, anchos, cy, cx = [], [], [], [], []
    for y in range(largo, H - largo, paso):
        for x in range(largo, W - largo, paso):
            if not m[y, x]:
                continue
            a = ang[y, x]
            b = map_coordinates(t, [y + s * np.sin(a), x + s * np.cos(a)], order=1) > umbral
            ini, fin = np.flatnonzero(b[1:] & ~b[:-1]), np.flatnonzero(~b[1:] & b[:-1])
            dens.append(len(ini) / largo)
            cen = []
            for i in ini:
                f = fin[fin > i]
                if len(f):
                    cen.append((i + f[0]) / 2)
                    anchos.append((f[0] - i) * 0.5)
                    k = int(round((i + f[0]) / 2))
                    cy.append(y + s[k] * np.sin(a))
                    cx.append(x + s[k] * np.cos(a))
            vecinas.extend(np.diff(cen) * 0.5)
    if not vecinas:
        return {'sep': 0.0, 'sep_media': 0.0, 'gruesos': 0.0, 'largo': 0.0, 'largo_medio': 0.0}
    L = largo_lineas(t, np.array(cy), np.array(cx), umbral)
    return {'sep': round(float(np.median(vecinas)), 2), 'sep_media': round(1 / max(float(np.mean(dens)), 1e-6), 2),
            'gruesos': round(float((np.array(anchos) > 4.5).mean()), 3),
            'largo': round(float(np.median(L)), 1), 'largo_medio': round(float(L.mean()), 1)}


def largo_lineas(t, py, px, umbral=0.3, tope=80):
    """Largo (px) de la línea que pasa por cada punto (py, px), siguiéndola por su dirección local en los dos sentidos."""
    H, W = t.shape
    gy, gx = np.gradient(gaussian_filter(t, 1.0))
    kxx, kyy, kxy = (gaussian_filter(q, 2.5) for q in (gx * gx, gy * gy, gx * gy))
    ang = 0.5 * np.arctan2(2 * kxy, kxx - kyy) + np.pi / 2  # a lo largo del trazo (perpendicular al gradiente)
    uy, ux = np.sin(ang), np.cos(ang)
    L = np.zeros(len(py))
    for sentido in (1, -1):
        y, x = py.astype(np.float64), px.astype(np.float64)
        vy = map_coordinates(uy, [y, x], order=1) * sentido
        vx = map_coordinates(ux, [y, x], order=1) * sentido
        vivo = np.ones(len(y), bool)
        for _ in range(int(tope / 0.5)):
            i = np.flatnonzero(vivo)
            if not len(i):
                break
            dy, dx = map_coordinates(uy, [y[i], x[i]], order=1), map_coordinates(ux, [y[i], x[i]], order=1)
            sg = np.where(dy * vy[i] + dx * vx[i] < 0, -1.0, 1.0)  # la dirección del tensor no tiene sentido: se sigue la anterior
            dy, dx = dy * sg, dx * sg
            y[i] += dy * 0.5
            x[i] += dx * 0.5
            vy[i], vx[i] = dy, dx
            sigue = (y[i] > 2) & (y[i] < H - 3) & (x[i] > 2) & (x[i] < W - 3) & (map_coordinates(t, [y[i], x[i]], order=1) > umbral)
            L[i[sigue]] += 0.5
            vivo[i[~sigue]] = False
    return L


def _tensor(t):
    gy, gx = np.gradient(gaussian_filter(t, 1.0))
    return [gaussian_filter(q, 2.0) for q in (gx * gx - gy * gy, 2 * gx * gy, gx * gx + gy * gy)]


def cimas(t, puntos, refinar=0, r_cima=3, anillo=(6, 18)):
    """Cima en blanco y rayos en cada pico (x, y): tinta del disco de r_cima px / tinta del anillo, y radialidad de los
    trazos del anillo. `refinar` px: el centro se lleva a lo más claro a esa distancia (puntos marcados a mano)."""
    A, B, C = _tensor(t)
    ts = gaussian_filter(t, 1.5)
    H, W = t.shape
    R = anillo[1]
    yy, xx = np.mgrid[-R:R + 1, -R:R + 1]
    rr, al = np.hypot(yy, xx), np.arctan2(yy, xx)
    ring = (rr >= anillo[0]) & (rr <= R)
    razon, radial = [], []
    for x, y in puntos:
        x, y = int(round(x)), int(round(y))
        if refinar:
            y0, x0 = max(0, y - refinar), max(0, x - refinar)
            v = ts[y0:y + refinar + 1, x0:x + refinar + 1]
            k = np.unravel_index(np.argmin(v), v.shape)
            y, x = y0 + k[0], x0 + k[1]
        if y < R or x < R or y >= H - R or x >= W - R:
            continue
        sl = (slice(y - R, y + R + 1), slice(x - R, x + R + 1))
        a = t[sl][ring].mean()
        if a < 0.08:  # sin ladera grabada alrededor: no es un pico del grabado
            continue
        razon.append(t[sl][rr <= r_cima].mean() / a)
        # Rayos: el gradiente de la tinta es tangencial (perpendicular al radio) → cos 2(φ − α) = −1.
        radial.append(-(A[sl][ring] * np.cos(2 * al[ring]) + B[sl][ring] * np.sin(2 * al[ring])).sum() / (C[sl][ring].sum() + 1e-9))
    if not razon:
        return {'cima': None, 'radial': None, 'n': 0}
    return {'cima': round(float(np.median(razon)), 3), 'radial': round(float(np.median(radial)), 3), 'n': len(razon)}


def picos_aislados(e, m_px, exag, grados=2.0, r=14, borde=25):
    """Picos aislados de un modelo de elevación alineado con la imagen (x, y): máximo en un disco de r px que domina todo
    su anillo (0,7–1 r) con una pendiente exagerada ≥ `grados` hacia lo más alto del anillo (una cima de cresta no cuenta)."""
    from scipy.ndimage import maximum_filter
    es = gaussian_filter(e, 3.4)
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
    rr = np.hypot(yy, xx)
    alto = maximum_filter(es, footprint=(rr >= 0.7 * r) & (rr <= r))
    pk = (es >= maximum_filter(es, footprint=rr <= r)) & (es > 100)
    pk &= (es - alto) * exag / (r * m_px) > np.tan(np.radians(grados))
    pk[:borde] = pk[-borde:] = False
    pk[:, :borde] = pk[:, -borde:] = False
    iy, ix = np.nonzero(pk)
    return list(zip(ix, iy))


def crestas(t, e, umbral=0.35):
    """Tinta en el eje de las crestas (las líneas de bajada divergen: divergencia > umbral px⁻¹) / tinta de ladera."""
    gy, gx = np.gradient(gaussian_filter(e, 1.4))
    tx, ty = gaussian_filter(gx, 8), gaussian_filter(gy, 8)
    m = np.hypot(tx, ty) + 1e-9
    div = np.gradient(-tx / m, axis=1) + np.gradient(-ty / m, axis=0)
    pen = np.hypot(gx, gy)
    eje, ladera = div > umbral, (np.abs(div) < 0.1) & (pen > np.percentile(pen, 50))
    return float(t[eje].mean() / max(t[ladera].mean(), 1e-3))


if __name__ == '__main__':
    pts = next((json.load(open(a.split('=', 1)[1]))['cimas'] for a in sys.argv[1:] if a.startswith('--cimas=')), None)
    for r in sys.argv[1:]:
        if r.startswith('--'):
            continue
        d = medir(r)
        if pts:
            d.update(cimas(tinta_normalizada(r), pts, refinar=5))
        print(r, d)
