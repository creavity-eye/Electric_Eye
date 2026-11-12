#!/usr/bin/env python3
"""Calibración del detector de baches (barrido global 11-11): los fotogramas malo-* de scripts/qa/referencias-detector
(borrón de z17 sin relevo, lámina lisa, mar liso) deben salir BACHE y los sano-* BIEN. Antes de añadir nitidez y rayas
los tres malos salían «BIEN». Los malo-trama-* (relleno repetido del mar, 12-11) deben caer por «trama»."""
import subprocess, sys, json
from pathlib import Path
R = Path(__file__).resolve().parent.parent
fs = sorted((R / 'scripts/qa/referencias-detector').glob('*.jpg'))
out = json.loads(subprocess.run([sys.executable, str(R / 'execution/detector_bache.py'), *map(str, fs), '--json'], capture_output=True, text=True).stdout)
mal = 0
for f in fs:
    esperado = not f.name.startswith('malo-')
    ok = out[str(f)]['bien'] == esperado
    # Trama repetida (12-11, mar de baldosas ee-mar-oleaje): los malo-trama-* deben caer POR trama, y ningún sano tenerla.
    if f.name.startswith('malo-trama-'):
        ok = ok and out[str(f)]['trama'] > 0.3
    if esperado:
        ok = ok and out[str(f)]['trama'] <= 0.3
    mal += not ok
    print(f"{'BIEN' if ok else 'MAL '} {f.name}: {'BIEN' if out[str(f)]['bien'] else 'BACHE'} (esperado {'BIEN' if esperado else 'BACHE'})")
print('TODO BIEN: detector calibrado' if not mal else f'{mal} fotogramas mal clasificados')
sys.exit(1 if mal else 0)
