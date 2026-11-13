#!/usr/bin/env python3
"""Prueba del mar claro (13-11): el Mediterráneo de Marsella salía azul pizarra apagado (R/B 0,62–0,77, saturación
0,26–0,42) y de cerca (z14–16) el agua era un dibujo blando de baldosas (pendiente del espectro −3,4…−3,7, contraste fino
0,09–0,16, trama 0,23–0,46). Referentes medidos: ortofoto IGN de Marsella (R/B 0,30, sat. 0,69, fino 0,015, pendiente
−1,3…−2,2) y Sentinel-2 cloudless (Marsella R/B 0,17–0,31; Urabá 0,60–0,70, luz 0,21–0,24). execution/medir_mar.py.

1. Calibración: los fotogramas «antes» guardados (scripts/critico/calibracion/mar-claro/) FALLAN y los «después» pasan.
2. Color regional (public/data/agua-color.jpg, execution/preparar_agua_color.py): mar abierto de Marsella, golfo de León
   y Mallorca azul limpio como el Sentinel-2 a z9–z11 (no la mezcla con la costa); Urabá sigue turbio (≈ 45, 64, 65).
1c. Calanques z15: el agua no se pinta sobre la tierra de la ortofoto IGN del mismo encuadre (≤ 8 %).
3. Con puerto: render real (scripts/mar/fotos-mar.mjs, dist ya compilado) de Marsella z11 y z15, Urabá z15 y Marsella
   z15 en atlas (estilo gráfico: mar de carta, sin oleaje ni película), a las 16:00 de la fecha del proyecto (sol a
   ~40°): sin el destello de Cox–Munk en el nadir, como las ortofotos del IGN, que se vuelan evitándolo.
Uso: python3 scripts/prueba-mar-claro.py [puerto] [--dist=carpeta]"""
import json, math, shutil, subprocess, sys
from pathlib import Path

import numpy as np
from PIL import Image

R = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(R / 'execution'))
from medir_mar import agua_sobre_tierra, juzgar, medir  # noqa: E402

CAJA = (0.15, 0.30, 0.85, 0.75)
fallos = []


def ok(c, m):
    print(('ok   ' if c else 'FALLO'), m)
    if not c:
        fallos.append(m)


TIPOS = {'marsella-z11': ['claro'], 'marsella-z15': ['claro', 'cerca'], 'marsella-z16': ['claro', 'cerca'],
         'uraba-z15': ['turbio', 'cerca']}

# 1. Calibración.
cal = R / 'scripts' / 'critico' / 'calibracion' / 'mar-claro'
for caso, tipos in TIPOS.items():
    for cual, debe in (('antes', False), ('despues', True)):
        f = cal / f'{cual}-{caso}.jpg'
        if not f.exists():
            ok(False, f'calibración: falta {f.relative_to(R)}')
            continue
        fl = juzgar(medir(str(f), caja=CAJA), tipos)
        ok((not fl) == debe, f'calibración {cual} {caso}: {"pasa" if not fl else "; ".join(fl)} (debe {"pasar" if debe else "fallar"})')

# 1b. El referente real pasa los mismos criterios: ortofoto IGN BD ORTHO del mar abierto al sur del Frioul (Marsella),
#     z15 y z16, recortes de execution/referentes_mar.py · © IGN, Licence Ouverte Etalab 2.0.
for o in ('ref-ign-marsella-z15', 'ref-ign-marsella-z16'):
    f = cal / f'{o}.jpg'
    fl = juzgar(medir(str(f), todo=True), ['claro', 'cerca']) if f.exists() else ['falta el archivo']
    ok(not fl, f'referente real {o}: {"pasa" if not fl else "; ".join(fl)} (debe pasar)')

# 1c. Agua sobre tierra (13-11, «mar cerca»): en las calanques de Marsella el pase GEBCO (celda de ~450 m) pintaba de agua
#     azul, en escalones, el cabo de Morgiou que la ortofoto y OSM dan como tierra. Tierra = lo que NO es agua en la
#     ortofoto IGN del mismo encuadre (execution/medir_mar.py → agua_sobre_tierra); ≤ 8 % de esa tierra con color de agua.
REF_CAL = cal / 'ref-ign-calanques-z15.jpg'
AGUA_TIERRA_MAX = 0.08
# Encaje del fotograma (z 14,95 de 960 px a densidad 2, centro 5,445, 43,205) en el mosaico IGN de 4×4 teselas: x0, y0,
# ancho en px del referente (registro fino sobre el fotograma bueno; con el agua sobre la tierra el registro se desvía).
ENCAJE_CAL = (168, 380, 491)
for cual, debe in (('antes', False), ('despues', True)):
    f = cal / f'{cual}-calanques-z15.jpg'
    if not f.exists():
        ok(False, f'calibración: falta {f.relative_to(R)}')
        continue
    m = agua_sobre_tierra(str(f), str(REF_CAL), encaje=ENCAJE_CAL)
    pasa = m['agua_en_tierra'] <= AGUA_TIERRA_MAX and m['tierra'] >= 0.15
    ok(pasa == debe, f'calibración {cual} calanques z15: agua sobre tierra {m} (debe {"pasar" if debe else "fallar"}, ≤ {AGUA_TIERRA_MAX})')

# 2. Color regional.
a = np.asarray(Image.open(R / 'public' / 'data' / 'agua-color.jpg').convert('RGB'), np.float32)
N = a.shape[0]


def color(lon, lat):
    px = int((lon + 180) / 360 * N)
    py = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N)
    return a[py - 1:py + 2, px - 1:px + 2].reshape(-1, 3).mean(0)


for nom, lon, lat in (('Marsella (mar abierto)', 5.30, 43.20), ('golfo de León', 4.6, 42.4), ('Mallorca', 3.3, 39.3)):
    c = color(lon, lat)
    ok(c[0] / c[2] <= 0.40 and c[1] / c[2] <= 0.65,
       f'color regional {nom}: {c.round().astype(int).tolist()} R/B {c[0] / c[2]:.2f} G/B {c[1] / c[2]:.2f} (Sentinel-2 z9–z11: R/B 0,17–0,31; ≤ 0,40 y ≤ 0,65)')
c = color(-76.85, 8.4)
ok(0.55 <= c[0] / c[2] <= 0.80 and c[1] / c[2] >= 0.85,
   f'color regional Urabá: {c.round().astype(int).tolist()} (turbio como Sentinel-2 45, 64, 65: R/B 0,55–0,80, G/B ≥ 0,85)')

# 3. Render real.
puerto = next((x for x in sys.argv[1:] if x.isdigit()), None)
if puerto:
    sal = R / '.tmp' / 'prueba-mar-claro'
    shutil.rmtree(sal, ignore_errors=True)
    dist = next((x.split('=', 1)[1] for x in sys.argv if x.startswith('--dist=')), 'dist')
    r = subprocess.run(['node', 'scripts/mar/fotos-mar.mjs', puerto, dist, str(sal), '--casos=' + ','.join(TIPOS),
                        '--estilos=hiperreal,atlas', '--hora=16'], cwd=R, capture_output=True, text=True, timeout=3600)
    r2 = subprocess.run(['node', 'scripts/mar/fotos-mar.mjs', puerto, dist, str(sal), '--casos=marsella-calanques-z15',
                         '--estilos=hiperreal', '--hora=16'], cwd=R, capture_output=True, text=True, timeout=1800)
    print(r2.stdout[-300:])
    print(r.stdout[-800:])
    for caso, tipos in TIPOS.items():
        f = sal / f'{caso}-hiperreal.png'
        if not f.exists():
            ok(False, f'render {caso}: sin fotograma')
            continue
        m = medir(str(f), caja=CAJA)
        fl = juzgar(m, tipos)
        ok(not fl, f'render {caso}: {json.dumps({k: m.get(k) for k in ("rgb", "lum", "rb", "sat", "fino", "pendiente", "trama_cuadro")})}'
           + (' · ' + '; '.join(fl) if fl else ''))
    f = sal / 'marsella-calanques-z15-hiperreal.png'
    if f.exists():
        m = agua_sobre_tierra(str(f), str(REF_CAL), encaje=ENCAJE_CAL)
        ok(m['agua_en_tierra'] <= AGUA_TIERRA_MAX and m['tierra'] >= 0.15, f'render calanques z15: agua sobre tierra {m} (≤ {AGUA_TIERRA_MAX})')
    else:
        ok(False, 'render calanques: sin fotograma')
    f = sal / 'marsella-z15-atlas.png'
    if f.exists():
        m = medir(str(f), caja=CAJA, todo=True)
        ok(m.get('trama_cuadro', 1) <= 0.18 and m.get('fino', 1) < 0.03,
           f'atlas Marsella z15: mar de carta sin oleaje ni trama (fino {m.get("fino")}, trama {m.get("trama_cuadro")})')
    else:
        ok(False, 'render atlas: sin fotograma')
else:
    print('aviso: sin puerto, no se renderiza (solo calibración y color regional)')

print(f'{len(fallos)} fallo(s)' if fallos else 'TODO BIEN')
sys.exit(1 if fallos else 0)
