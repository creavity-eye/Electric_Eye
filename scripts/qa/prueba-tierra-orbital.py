#!/usr/bin/env python3
"""Calibra el juez extra de la Tierra orbital (execution/juez_extra/tierra_orbital.py): las fotos reales de la NASA
desde la ISS pasan y la misma foto virada como salía el reel del 12-11 (limbo lavanda, mar azul saturado y oscuro)
falla. Uso: python3 scripts/qa/prueba-tierra-orbital.py"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path
import numpy as np
from PIL import Image

R = Path(__file__).resolve().parents[2]
NASA = R / 'scripts/qa/calibracion-juez/nasa'
JUEZ = R / 'execution/juez_extra/tierra_orbital.py'
fallos = []


def juzgar(imgs):
    with tempfile.TemporaryDirectory() as d:
        for i, im in enumerate(imgs):
            im.save(Path(d) / f't{i:03d}.png')
        r = subprocess.run([sys.executable, str(JUEZ), d], capture_output=True, text=True)
        return json.loads(r.stdout)


reales = [Image.open(NASA / n).convert('RGB') for n in ('iss-limbo.jpg', 'canadarm.jpg', 'iss-limbo.jpg')]
ok = juzgar(reales)
if ok['hallazgos'] or ok['medidas'] < 3:
    fallos.append(f"las fotos de la NASA no pasan: {ok}")


def como_el_reel(im):
    # Virado medido en el reel del 12-11: R/B del disco 0,41 y saturación 0,63, limbo (80, 75, 142).
    a = np.asarray(im).astype(np.float32) / 255
    y = a @ np.array([0.2126, 0.7152, 0.0722])
    a = y[..., None] + (a - y[..., None]) * 2.2
    a = a * np.array([0.55, 0.62, 1.15]) * 0.7
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


malo = juzgar([como_el_reel(im) for im in reales])
if not malo['hallazgos']:
    fallos.append(f"el virado del reel del 12-11 pasa el juez: {malo}")
for f in fallos:
    print('MAL:', f)
if fallos:
    sys.exit(1)
print('Juez de la Tierra orbital: NASA pasa, el virado del reel falla', [h['tipo'] for h in malo['hallazgos']])
