#!/usr/bin/env python3
"""QUEMADO de la caída del propulsor (23-11, reel-espacial-cero; juez del PC 16:9 t26: paso-banda 0,087 > 0,085).

Con la cámara de seguimiento sobre el propulsor a 8–32 km, la luz del relieve (sombras proyectadas de 30 m con el sol de la
hora dorada) y el sombreado salían en rayas: en la MISMA cámara de MapLibre el Sentinel-2 (EOX) y Esri del sitio dan
0,020–0,038 de paso-banda. src/exportar.ts (relieveEnAltura) baja la luz del relieve y la exageración del sombreado con la
altura del punto mirado (RELIEVE_ALTURA); a ras de suelo nada cambia.
  1. ANTES (16:9 t26–27, datos del PC, crítico local con sus cajas de texto): paso-banda de la tierra > 0,070 (0,074 / 0,078).
  2. DESPUÉS (mismos instantes): ≤ 0,070 (objetivo del coordinador; el alto del crítico es 0,085).
  3. El código lo aplica: relieveEnAltura en cada fotograma del hiperreal y RELIEVE_ALTURA medido.
Uso en la puerta: python3 scripts/critico/prueba-quemado-altura.py"""
import json, re, sys
from pathlib import Path
import numpy as np
from PIL import Image

R = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(R / 'execution'))
from critico_video import medir_quemado  # noqa: E402

CAL = R / 'scripts' / 'critico' / 'calibracion' / 'quemado-altura'
OBJ = 0.070
fallos = []


def ok(c, m):
    print(('  bien  ' if c else '  FALLO ') + m)
    if not c:
        fallos.append(m)


def bandas(d):
    out = {}
    for f in json.loads((d / 'fotos.json').read_text(encoding='utf-8'))['fotos']:
        im = Image.open(d / f['archivo']).convert('RGB')
        W, H = im.size
        k = W / 1080
        fuera = np.zeros((H, W), bool)
        for c in f.get('cajas', []):
            x0, y0, x1, y1 = [int(round(v * k)) for v in c['caja']]
            fuera[max(0, y0 - 6):max(0, y1 + 6), max(0, x0 - 6):max(0, x1 + 6)] = True
        out[f['t']] = medir_quemado(im, fuera)['banda']
    return out


a, d = bandas(CAL / 'antes'), bandas(CAL / 'despues')
txt = lambda b: ' · '.join(f't{t:g} {v:.3f}' for t, v in sorted(b.items()))
ok(max(a.values()) > OBJ, f'1. ANTES: paso-banda {txt(a)} (> {OBJ}: rayas del relieve a 8–32 km)')
ok(max(d.values()) <= OBJ, f'2. DESPUÉS: paso-banda {txt(d)} (≤ {OBJ})')
src = (R / 'src' / 'exportar.ts').read_text(encoding='utf-8')
ok("if (v && this.p.estilo === 'hiperreal') relieveEnAltura(this.map, v);" in src
   and re.search(r'export const RELIEVE_ALTURA = \{luz: 0\.15, sombreado: 0\.35, desde: 2000, hasta: 8000\};', src) is not None,
   '3. relieveEnAltura se aplica en cada fotograma del hiperreal con RELIEVE_ALTURA medido')
print('QUEMADO de la caída del propulsor: ' + ('BIEN' if not fallos else f'{len(fallos)} fallos'))
sys.exit(1 if fallos else 0)
