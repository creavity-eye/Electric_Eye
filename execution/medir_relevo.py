#!/usr/bin/env python3
"""Relevo mapa → vista espacial medido fotograma a fotograma (13-11, «cero errores en la transición espacial»).

Lee los PNG del crítico (tNNN.NN.png en una carpeta) y, para cada fotograma, la luminancia media (Rec. 709 sobre sRGB),
el R/B medio, el detalle (desviación de la luminancia en bloques de 8 px tras quitar la media de bloque grande) y la
saturación media. Falla si:
  - VELO: un fotograma es un velo gris liso (detalle < 0,04, saturación < 0,10 y luz > 0,12): t39 del reel Necoclí → ISS
    en 16:9 daba detalle 0,023 y saturación 0,09; los planos buenos de mapa y órbita, detalle ≥ 0,10.
  - SALTO de luz: entre dos fotogramas seguidos la luminancia cambia más de 0,05 por cada 0,5 s (|ΔL|·0,5/Δt).
  - SALTO de tono: el R/B cambia más de 0,10 por cada 0,5 s.
  - MAR saturado (13-11): el mar de un fotograma del relevo con saturación media > 0,48. El punto negro del relevo restado
    canal a canal dejaba el Caribe en azul puro (t39,5–41: 0,53–0,60, R/B 0,44–0,48) frente al mar de la órbita calibrada
    contra la NASA (t42,5+: 0,39, R/B 0,62) y la foto iss-limbo (0,41, R/B 0,57).
Umbrales: un fundido de cámara real (auto-exposición de una retransmisión de SpaceX al pasar de la cámara de tierra a la
de a bordo) no cambia el brillo medio más de ~10 % de la escala en 1 s; a 2 fps el paso es 0,05.
Uso: python3 execution/medir_relevo.py <carpeta> [--desde=36] [--hasta=42] [--mar-desde=38.5] [--json]
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image

UMBRAL_L = 0.05
UMBRAL_RB = 0.10
VELO_DETALLE = 0.04
VELO_LUZ = 0.12  # un velo es gris, no el negro del espacio
VELO_SAT = 0.10
MAR_SAT = 0.48
MAR_MIN = 0.10  # fracción mínima del cuadro que es mar para juzgarlo


def medir(ruta):
    a = np.asarray(Image.open(ruta).convert('RGB'), np.float32) / 255.0
    h, w, _ = a.shape
    # Fuera los márgenes de rótulos (franja de arriba con el título de paso y la de abajo con la fuente).
    a = a[int(h * 0.18):int(h * 0.92), int(w * 0.04):int(w * 0.96)]
    L = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    # Luz y tono de la TIERRA (sin el negro del espacio, L < 0,04): que entre el cielo negro al subir la mirada al
    # horizonte es encuadre, no un salto de exposición.
    suelo = L > 0.04
    if suelo.mean() < 0.05:
        suelo = np.ones_like(L, bool)
    mx, mn = a.max(-1), a.min(-1)
    sat = float(np.mean(((mx - mn) / np.maximum(mx, 1e-3))[suelo]))
    # Detalle: desviación local (bloques de 8 px) de la luminancia; un velo liso no tiene.
    b = 8
    hh, ww = (L.shape[0] // b) * b, (L.shape[1] // b) * b
    bl = L[:hh, :ww].reshape(hh // b, b, ww // b, b)
    detalle = float(np.median(bl.std(axis=(1, 3))) + 0.5 * np.std(bl.mean(axis=(1, 3))))
    rb = float(np.mean(a[..., 0][suelo]) / max(1e-3, np.mean(a[..., 2][suelo])))
    # Mar: azul dominante, ni negro del espacio ni nube (la misma máscara para el mar de la NASA y el nuestro).
    s_px = (mx - mn) / np.maximum(mx, 1e-3)
    mar = (a[..., 2] > a[..., 0] * 1.15) & (a[..., 2] >= a[..., 1]) & (L > 0.04) & (L < 0.6)
    fm = float(mar.mean())
    sat_mar = float(np.mean(s_px[mar])) if fm >= MAR_MIN else None
    return {'lum': float(L[suelo].mean()), 'rb': rb, 'sat': sat, 'detalle': detalle, 'mar': fm, 'sat_mar': sat_mar}


def main():
    args = [x for x in sys.argv[1:] if not x.startswith('--')]
    op = {k: v for k, v in (x[2:].split('=', 1) for x in sys.argv[1:] if x.startswith('--') and '=' in x)}
    carpeta = Path(args[0])
    desde, hasta = float(op.get('desde', 0)), float(op.get('hasta', 1e9))
    # El MAR se juzga en la vista orbital (desde el relevo): el agua del mapa (golfo) tiene su propia medida (critico MAR).
    mar_desde = float(op.get('mar-desde', 0))
    fotos = []
    for f in sorted(list(carpeta.glob('t*.png')) + list(carpeta.glob('t*.jpg'))):
        m = re.match(r't0*([\d.]+)\.(png|jpg)', f.name)
        t = float(m.group(1)) if m else None
        if t is not None and desde - 1e-6 <= t <= hasta + 1e-6:
            fotos.append((t, f))
    fotos.sort()
    fallos, filas, prev = [], [], None
    for t, f in fotos:
        r = medir(f)
        r['t'] = t
        filas.append(r)
        marca = ''
        if r['detalle'] < VELO_DETALLE and r['sat'] < VELO_SAT and r['lum'] > VELO_LUZ:
            fallos.append(f'VELO t{t:.2f}: gris liso (detalle {r["detalle"]:.3f}, saturación {r["sat"]:.2f})')
            marca += ' VELO'
        if r['sat_mar'] is not None and r['sat_mar'] > MAR_SAT and t >= mar_desde - 1e-6:
            fallos.append(f'MAR saturado t{t:.2f}: saturación del mar {r["sat_mar"]:.2f} > {MAR_SAT} (órbita calibrada 0,39; NASA iss-limbo 0,41)')
            marca += ' MAR-SAT'
        if prev:
            dt = max(1e-3, t - prev['t'])
            dl = abs(r['lum'] - prev['lum']) * 0.5 / dt
            drb = abs(r['rb'] - prev['rb']) * 0.5 / dt
            if dl > UMBRAL_L:
                fallos.append(f'SALTO de luz t{prev["t"]:.2f}→t{t:.2f}: {prev["lum"]:.3f} → {r["lum"]:.3f} ({dl:.3f} por 0,5 s > {UMBRAL_L})')
                marca += ' SALTO-L'
            if drb > UMBRAL_RB:
                fallos.append(f'SALTO de tono t{prev["t"]:.2f}→t{t:.2f}: R/B {prev["rb"]:.2f} → {r["rb"]:.2f} ({drb:.2f} por 0,5 s > {UMBRAL_RB})')
                marca += ' SALTO-RB'
        print(f't{t:6.2f}  lum {r["lum"]:.3f}  R/B {r["rb"]:.2f}  sat {r["sat"]:.2f}  detalle {r["detalle"]:.3f}  mar {r["sat_mar"] if r["sat_mar"] is None else round(r["sat_mar"], 2)}{marca}')
        prev = r
    if '--json' in sys.argv:
        print(json.dumps(filas))
    if not fotos:
        print('sin fotogramas en el tramo')
        return 2
    for x in fallos:
        print('FALLO', x)
    print('relevo: ' + ('OK' if not fallos else f'{len(fallos)} fallo(s)'))
    return 1 if fallos else 0


if __name__ == '__main__':
    sys.exit(main())
