#!/usr/bin/env python3
"""Crítico de vídeo (execution/critico_video.py), criterio TEXTO con las placas de telemetría (13-11).
En el 9:16 del reel Necoclí → ISS, de t 14 a 17 s, el título «PASO 2 / SEPARACIÓN EN CALIENTE» caía encima de la placa
«STARSHIP · ASCENSO … km» (WebGL, src/mision-starship.ts) y el crítico dio 0 hallazgos: la placa no salía en las cajas.
Casos reales (scripts/critico/casos/rotulos-916):
  antes/    los fotogramas del defecto con las cajas del motor + la placa medida en el fotograma → TEXTO alta en los 4;
  despues/  los mismos segundos renderizados con el arreglo (cajas exportadas por el motor, placa incluida) → sin TEXTO
            de solape, y la placa SÍ está en las cajas (el crítico ya no está ciego a ella).
Uso en la puerta: python3 scripts/critico/prueba-critico-rotulos.py"""
import json, shutil, subprocess, sys, tempfile
from pathlib import Path

R = Path(__file__).resolve().parents[2]
CASOS = R / 'scripts' / 'critico' / 'casos' / 'rotulos-916'


def criticar(caso):
    with tempfile.TemporaryDirectory() as d:
        for f in (CASOS / caso).iterdir():
            shutil.copy(f, d)
        subprocess.run([sys.executable, str(R / 'execution' / 'critico_video.py'), d], capture_output=True, text=True)
        informe = (Path(d) / 'informe.md').read_text()
        fotos = json.loads((Path(d) / 'fotos.json').read_text())['fotos']
        return informe, fotos


fallos = 0
antes, _ = criticar('antes')
pisadas = [l for l in antes.splitlines() if '| alta | TEXTO |' in l and 'pisa' in l and 'STARSHIP' in l]
if len(pisadas) < 4:
    fallos += 1
    print(f'MAL: el crítico ve el título encima de la placa en {len(pisadas)} de 4 fotogramas (t14–17)')

despues, fotos = criticar('despues')
if any('| TEXTO |' in l and 'pisa' in l for l in despues.splitlines()):
    fallos += 1
    print('MAL: la versión arreglada sigue con textos que se pisan:\n' + '\n'.join(l for l in despues.splitlines() if 'pisa' in l))
con_placa = [f['t'] for f in fotos if any(c.get('tipo') == 'placa' or str(c.get('texto', '')).startswith('STARSHIP') for c in f['cajas'])]
if len(con_placa) < len(fotos):
    fallos += 1
    print(f'MAL: la placa de telemetría no sale en las cajas del motor (solo en t={con_placa})')
con_titulo = [f['t'] for f in fotos if any(str(c.get('texto', '')).startswith('PASO 2') for c in f['cajas'])]
if len(con_titulo) < len(fotos):
    fallos += 1
    print(f'MAL: el título de paso desaparece en la versión arreglada (solo en t={con_titulo})')

print('prueba-critico-rotulos: BIEN' if not fallos else f'prueba-critico-rotulos: {fallos} fallo(s)')
sys.exit(1 if fallos else 0)
