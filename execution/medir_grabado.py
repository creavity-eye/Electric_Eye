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
Uso: python3 execution/medir_grabado.py imagen…
"""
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


if __name__ == '__main__':
    for r in sys.argv[1:]:
        print(r, medir(r))
