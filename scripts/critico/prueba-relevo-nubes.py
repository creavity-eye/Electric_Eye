#!/usr/bin/env python3
"""Nubes del relevo mapa → órbita sin manchas rosadas y blandas (23-11, reel-espacial-cero; 16:9 t39 del reel Necoclí → ISS).

Con las nubes del día a 0,65 s del relevo y el mar atado al giro (marDesde), el blanqueo de las nubes del relevo solo actuaba con
los niveles del mar, y la nube global (~10 km por texel) estirada hacia el horizonte se pintaba porque UN eje de la textura
cumplía la resolución: arriba del cuadro salía una franja rosada y borrosa (la mitad del tercio superior, R/B 1,25).
  1. ANTES / DESPUÉS (fotogramas del crítico con los datos del PC): fracción clara (luz > 0,45) del tercio superior
     ≥ 0,40 antes y ≤ 0,30 después.
  2. Código: el blanqueo de nubes vale en toda la subida (rigorNubes) y la nube global se mide en el eje menos reducido.
Uso en la puerta: python3 scripts/critico/prueba-relevo-nubes.py"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

R = Path(__file__).resolve().parents[2]
CAL = R / 'scripts' / 'critico' / 'calibracion' / 'nubes-relevo'
fallos = []


def ok(c, m):
    print(('  bien  ' if c else '  FALLO ') + m)
    if not c:
        fallos.append(m)


def claro_arriba(p):
    a = np.asarray(Image.open(p).convert('RGB'), dtype=np.float32) / 255
    a = a[: int(a.shape[0] * 0.3)]
    return float(((a @ np.array([0.2126, 0.7152, 0.0722])) > 0.45).mean())


fa, fd = claro_arriba(CAL / 'antes-t039.png'), claro_arriba(CAL / 'despues-t039.png')
ok(fa >= 0.40, f'1. ANTES t39: franja clara arriba {fa * 100:.0f} % (≥ 40 %: manchas rosadas y blandas)')
ok(fd <= 0.30, f'1. DESPUÉS t39: franja clara arriba {fd * 100:.0f} % (≤ 30 %)')
src = (R / 'src' / 'espacio' / 'tierra-real.ts').read_text(encoding='utf-8')
ok('if (alfaN > 0.0 && (rigorNubes > 0.0 ||' in src, '2. el blanqueo de las nubes del relevo vale en toda la subida (rigorNubes)')
ok('float texPorPxMin = min(fwidth(vUv.x) * 4096.0, fwidth(vUv.y) * 2048.0);' in src and 'smoothstep(0.08, 0.2, texPorPxMin)' in src,
   '2. la nube global solo se pinta en la subida si ningún eje de su textura está ampliado')
print('nubes del relevo: ' + ('BIEN' if not fallos else f'{len(fallos)} fallos'))
sys.exit(1 if fallos else 0)
