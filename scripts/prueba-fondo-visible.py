#!/usr/bin/env python3
"""Prueba del fondo visible del agua (17-11): el término de fondo de src/agua-viva.ts (T = exp(−2·Kd·prof), arena y
praderas a manchas) se fiaba solo de GEBCO. Su celda de ~450 m da por somero todo el puerto de Nuuk (y el pie de los
acantilados de las calanques) y el color regional lo clasifica como agua clara, así que el hiperreal pintaba un mar
turquesa con manchas oscuras de «Posidonia» (detector: borrón, nitidez 4,89) donde la foto real es azul marino casi negro
y lisa. Ahora el fondo solo se ve donde hay evidencia de agua somera: en el pase de costa, la foto EOX del mismo sitio
(agua turquesa); en el pase GEBCO, una celda sin tierra alrededor (la profundidad no es la media de una celda mixta).

Referentes medidos con la misma medida (medir() de abajo, sin el 7 % inferior de créditos):
  · Nuuk z17, Bing aéreo (execution/referentes_contraste.py --fuentes=bing --sitios=groenlandia --zooms=17): turquesa
    0,000, manchas 0,011, agua (2, 14, 23). Antes: turquesa 0,643, manchas 0,126, agua (58, 101, 99).
  · Calanques z15, ortofoto IGN: turquesa 0,002, manchas 0,046. Antes: 0,318 y 0,111.
  · San Andrés z14, Sentinel-2 EOX: turquesa 0,207 (arrecife). Mallorca z15, PNOA: 0,084 (calas). Deben conservarlo.
  · Marsella mar abierto z15/z16 (60–90 m al S del Frioul), ortofoto IGN: agua (17, 34, 51) y (15, 32, 49). La celda
    GEBCO, mixta con las islas, también pintaba allí manchas de fondo: antes (24, 56, 77), a 35–37 niveles de la IGN.
  · Urabá z15 (turbia): el fondo no se ve (Kd ~1 m⁻¹); su color no debe moverse.

1. Calibración: los fotogramas «antes» de Nuuk y las calanques FALLAN y los «después» pasan.
2. Con puerto: render real (scripts/mar/fotos-mar.mjs) de los 7 encuadres en hiperreal y los criterios de arriba.
Uso: python3 scripts/prueba-fondo-visible.py [puerto] [--dist=carpeta]"""
import json, shutil, subprocess, sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

R = Path(__file__).resolve().parents[1]
CAL = R / 'scripts' / 'critico' / 'calibracion' / 'fondo-visible'
fallos = []


def ok(c, m):
    print(('ok   ' if c else 'FALLO'), m)
    if not c:
        fallos.append(m)


def medir(f):
    """Agua = azul > rojo + 0,04. Turquesa = agua con G/B ≥ 0,8, R/B ≤ 0,6 y luz ≥ 0,2 (fondo de arena visible; el verde
    turbio de Urabá tiene R/B ~0,7 y no cuenta). Manchas = desviación de la luz del agua tras un desenfoque de caja de
    12 px (a 1920 px): las praderas y la arena a manchas de 60–400 m; el oleaje fino no cuenta."""
    im = Image.open(f).convert('RGB')
    if im.width != 1920:
        im = im.resize((1920, round(im.height * 1920 / im.width)))
    h = int(im.height * 0.93)
    a = np.asarray(im, np.float32)[:h] / 255
    bl = np.asarray(im.filter(ImageFilter.BoxBlur(12)), np.float32)[:h] / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    agua = b > r + 0.04
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    tq = agua & (g / np.maximum(b, 1e-3) >= 0.80) & (r / np.maximum(b, 1e-3) <= 0.6) & (lum >= 0.20)
    lb = bl @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    n = max(int(agua.sum()), 1)
    return {'agua': round(float(agua.mean()), 3), 'turquesa': round(float(tq.sum() / n), 3),
            'manchas': round(float(lb[agua].std()) if agua.any() else 0.0, 3),
            'rgb': [round(float(x) * 255) for x in (a[agua].mean(0) if agua.any() else np.zeros(3))]}


# Criterios por encuadre: (clave, mínimo, máximo). Urabá: el agua turbia no cambia (±5 niveles frente al render de main
# del 17-11). Marsella: distancia RGB del agua media a la de la ortofoto IGN del mismo encuadre ≤ 22 (antes 35–37).
CRITERIOS = {
    'nuuk-z17': [('turquesa', None, 0.05), ('manchas', None, 0.06)],
    'marsella-calanques-z15': [('turquesa', None, 0.08), ('manchas', None, 0.07)],
    'sanandres-z14': [('turquesa', 0.05, None)],
    'mallorca-z15': [('turquesa', 0.02, None)],
    'uraba-z15': [('rgb', (51, 76, 83), (61, 86, 93))],
    'marsella-z15': [('turquesa', None, 0.06), ('manchas', None, 0.06), ('ign', None, 22)],
    'marsella-z16': [('turquesa', None, 0.06), ('manchas', None, 0.06), ('ign', None, 22)],
}
# Agua media de la ortofoto IGN BD ORTHO (© IGN, Licence Ouverte Etalab 2.0) con medir(): execution/referentes_mar.py
# marsella-abierto-z15-ign y -z16-ign.
IGN = {'marsella-z15': (17, 34, 51), 'marsella-z16': (15, 32, 49)}


def juzgar(caso, m):
    fl = []
    for k, lo, hi in CRITERIOS[caso]:
        if k == 'ign':
            d = float(np.linalg.norm(np.subtract(m['rgb'], IGN[caso])))
            if d > hi:
                fl.append(f'agua {m["rgb"]} a {d:.1f} niveles de la IGN {IGN[caso]} (≤ {hi})')
            continue
        v = m[k]
        if k == 'rgb':
            if any(x < l or x > u for x, l, u in zip(v, lo, hi)):
                fl.append(f'agua {v} fuera de {lo}–{hi}')
        elif (lo is not None and v < lo) or (hi is not None and v > hi):
            fl.append(f'{k} {v} ({"≥ " + str(lo) if lo is not None else "≤ " + str(hi)})')
    return fl


# 1. Calibración.
for caso in ('nuuk-z17', 'marsella-calanques-z15'):
    for cual, debe in (('antes', False), ('despues', True)):
        f = CAL / f'{cual}-{caso}.jpg'
        if not f.exists():
            ok(False, f'calibración: falta {f.relative_to(R)}')
            continue
        m = medir(f)
        fl = juzgar(caso, m)
        ok((not fl) == debe, f'calibración {cual} {caso}: {json.dumps(m)} · {"pasa" if not fl else "; ".join(fl)} '
           f'(debe {"pasar" if debe else "fallar"})')

# 2. Render real.
puerto = next((x for x in sys.argv[1:] if x.isdigit()), None)
if puerto:
    sal = R / '.tmp' / 'prueba-fondo-visible'
    shutil.rmtree(sal, ignore_errors=True)
    dist = next((x.split('=', 1)[1] for x in sys.argv if x.startswith('--dist=')), 'dist')
    r = subprocess.run(['node', 'scripts/mar/fotos-mar.mjs', puerto, dist, str(sal), '--casos=' + ','.join(CRITERIOS),
                        '--estilos=hiperreal'], cwd=R, capture_output=True, text=True, timeout=3600)
    print(r.stdout[-600:])
    for caso in CRITERIOS:
        f = sal / f'{caso}-hiperreal.png'
        if not f.exists():
            ok(False, f'render {caso}: sin fotograma')
            continue
        m = medir(f)
        fl = juzgar(caso, m)
        ok(not fl, f'render {caso}: {json.dumps(m)}' + (' · ' + '; '.join(fl) if fl else ''))
else:
    print('(sin puerto: solo calibración)')

print('TODO BIEN' if not fallos else f'{len(fallos)} FALLO(S)')
sys.exit(1 if fallos else 0)
