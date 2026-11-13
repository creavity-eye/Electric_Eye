#!/usr/bin/env python3
"""Tono de la tierra frente al satélite real del sitio (13-11, 3.ª vuelta del color; revisión del coordinador: «la tierra de
Urabá sale parda/sabana seca; Urabá es selva y potrero verde tropical»). El TONO de la tierra se calibra con el Sentinel-2
del mismo lugar (EOX s2cloudless 2016, z11, -77,0…-76,45 E y 8,05…8,75 N, la mitad este sin el golfo:
scripts/critico/calibracion/tierra-uraba-s2.jpg), no con los paisajes áridos de AI Telly (de AI Telly solo la
saturación, la croma, el contraste y el rolloff: execution/critico_video.py, QUEMADO).

Medida (execution/critico_video.py, tono_tierra): fracción de la tierra (por debajo del 45 % del alto, sin agua ni nubes)
claramente verde, G ≥ 1,05·R. El satélite: 1,00 (G/R mediano 1,58). La hora dorada calienta y QUITA verde frente a rojo:
con R/B de la tierra ≥ 1,25 (prueba-cine-pelicula) y saturación ≤ 0,30 (QUEMADO) el G/R de un píxel con el azul como mínimo
no puede pasar de 1/(0,7·1,25) ≈ 1,14, así que no se exige el G/R del satélite sino que la tierra SIGA VERDE: ≥ 60 %.
Main b2f1e05e (ácido, pero verde) 0,60–0,83 en t8–31 · 2.ª vuelta del color (ocre) 0,29–0,45 (pardo) · arreglo ≥ 0,60.
Falla con el fotograma de la 2.ª vuelta y pasa con el de la 3.ª."""
import sys
from pathlib import Path
from PIL import Image
R = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(R / 'execution'))
from critico_video import tono_tierra  # noqa: E402
CAL = R / 'scripts' / 'critico' / 'calibracion'
VERDE_MIN = 0.60
fallos = 0
sat = tono_tierra(Image.open(CAL / 'tierra-uraba-s2.jpg'), abajo=0)
print(f'Sentinel-2 Urabá: verde {sat["verde"]:.2f} · G/R {sat["gr"]:.2f} · saturación {sat["sat"]:.2f}')
if sat['verde'] < 0.95:
    fallos += 1; print('MAL: el referente del satélite no es verde (¿imagen cambiada?)')
for nombre, debe in (('quemado-despues-t27.jpg', False), ('tono-despues-t27.jpg', True)):
    m = tono_tierra(Image.open(CAL / nombre))
    ok = m['verde'] >= VERDE_MIN
    print(f'{nombre}: verde {m["verde"]:.2f} · G/R {m["gr"]:.2f} · B/R {m["br"]:.2f} · saturación {m["sat"]:.2f} → {"verde" if ok else "pardo"}')
    if ok != debe:
        fallos += 1; print(f'MAL: {nombre} debía salir {"verde" if debe else "pardo"} (umbral {VERDE_MIN})')
print('tono de la tierra frente al satélite: ' + ('BIEN' if not fallos else f'{fallos} fallos'))
sys.exit(1 if fallos else 0)
