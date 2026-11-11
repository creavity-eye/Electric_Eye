#!/usr/bin/env python3
"""El detector de baches (execution/detector_bache.py) marca las capturas del usuario con mar/tierra planos y corte recto
(u32, u34 del reel «Starship desde Necoclí» v1) y deja pasar un fotograma sano con textura real. Uso en la puerta."""
import subprocess, sys
from pathlib import Path
R = Path(__file__).resolve().parents[2]
C = R / 'scripts' / 'critico' / 'calibracion'
det = [sys.executable, str(R / 'execution' / 'detector_bache.py')]
malo = [subprocess.run(det + [str(C / f)], capture_output=True).returncode for f in ('u32.jpg', 'u34.jpg', 'pixelado-t31.jpg')]
sano = subprocess.run(det + [str(C / 'sano-region.jpg')], capture_output=True).returncode
if malo != [1, 1, 1] or sano != 0:
    print(f'MAL detector de baches: capturas planas {malo} (esperado [1, 1, 1]), sano {sano} (esperado 0)'); sys.exit(1)
print('detector de baches: BIEN')
