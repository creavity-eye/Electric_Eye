#!/usr/bin/env python3
"""El golfo de Urabá del reel Necoclí → ISS es agua turbia, no azul marino (23-11, reel-espacial-cero; hallazgo del 22-11
tras pasar la batimetría de respaldo a NOAA, 9c278fad6).

Medido con los datos del PC (servidor sin GEBCO local → NOAA ETOPO 2022) en el 16:9 t27 (plano de la caída del propulsor
sobre el golfo, inclinación 48°) frente al Sentinel-2 cloudless de EOX del MISMO golfo (2016, la foto del estilo; z10,
5 ventanas de 12 px en el centro del golfo: scripts/critico/calibracion/golfo-eox-s2-2016-z10.jpg):
  · agua del fotograma (MAR del crítico, execution/critico_video.py medir_mar): luz 0,255 · R/B de la mitad oscura 0,57 ·
    G/B 0,93 · medio (44, 67, 71)
  · Sentinel-2 2016 del golfo: (52, 75, 73) · G/B 1,04 · R/B 0,71; s2cloudless 2020: G/B 1,20 · R/B 0,80;
    referente del 12-11 (mar-referente-s2.jpg): luz 0,235 · R/B 0,63.
No es azul marino (un mar hondo desde la órbita da G/B ≈ 0,70 y R/B ≈ 0,45: 16:9 t40), sino el agua turbia algo más azul que
la foto cenital (el reflejo del cielo a 48°). Se fija: luz a ±0,06 de la del Sentinel-2, R/B ≥ 0,50 y G/B ≥ 0,88 (el 85 % del
G/B del Sentinel-2 2016). MALO conocido: el mismo fotograma con el agua llevada a azul marino (R y G ×0,6) falla.
Uso en la puerta: python3 scripts/critico/prueba-golfo-color.py"""
import math, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image

R = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(R / 'execution'))
from critico_video import medir_mar, mascara_agua  # noqa: E402

CAL = R / 'scripts' / 'critico' / 'calibracion'
fallos = []


def ok(cond, msg):
    print(('  bien  ' if cond else '  FALLO ') + msg)
    if not cond:
        fallos.append(msg)


def merc(lon, lat, z):
    n = 2 ** z
    s = math.sin(math.radians(lat))
    return (lon + 180) / 360 * n, (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n


# Sentinel-2 del golfo: mosaico z10 que empieza en la tesela de (-76,95; 8,55).
s2 = np.asarray(Image.open(CAL / 'golfo-eox-s2-2016-z10.jpg').convert('RGB'), dtype=np.float32)
x0, y0 = (int(v) for v in merc(-76.95, 8.55, 10))
muestras = []
for lon, lat in [(-76.85, 8.3), (-76.88, 8.15), (-76.80, 8.05), (-76.9, 8.45), (-76.83, 8.38)]:
    x, y = merc(lon, lat, 10)
    px, py = int((x - x0) * 256), int((y - y0) * 256)
    muestras.append(s2[max(0, py - 6):py + 6, max(0, px - 6):px + 6].reshape(-1, 3).mean(0))
ref = np.mean(muestras, 0)
gb_ref = ref[1] / ref[2]
lum_ref = float(ref @ np.array([0.2126, 0.7152, 0.0722])) / 255
print(f'Sentinel-2 2016 del golfo: {ref.round(1)} · G/B {gb_ref:.2f} · R/B {ref[0] / ref[2]:.2f} · luz {lum_ref:.3f}')
ok(0.95 < gb_ref < 1.15 and 0.18 < lum_ref < 0.32, 'el referente es agua turbia (G/B ≈ 1, luz ≈ 0,27)')


def juzgar(a, nombre):
    """(cumple, texto) para una imagen RGB 0–1 con el golfo."""
    m = mascara_agua(a, (), 1.0)
    v = a[m].mean(0)
    gb = float(v[1] / max(v[2], 1e-3))
    tmp = Path(tempfile.mkdtemp()) / f'golfo-{nombre}.png'
    Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(tmp)
    mm = medir_mar(tmp)
    tmp.unlink(missing_ok=True)
    tmp.parent.rmdir()
    bien = 'lum' in mm and abs(mm['lum'] - 0.235) <= 0.06 and mm['rb'] >= 0.50 and gb >= 0.85 * gb_ref
    return bien, f"luz {mm.get('lum', 0):.3f} · R/B {mm.get('rb', 0):.2f} · G/B {gb:.2f} (≥ {0.85 * gb_ref:.2f})"


f = np.asarray(Image.open(CAL / 'golfo-t27-16x9-noaa.png').convert('RGB'), dtype=np.float32) / 255
b, txt = juzgar(f, 'actual')
ok(b, f'16:9 t27 (datos del PC, batimetría NOAA): agua turbia como el Sentinel-2 — {txt}')
malo = f.copy()
m = mascara_agua(f, (), 1.0)
malo[m, 0] *= 0.6
malo[m, 1] *= 0.6
b, txt = juzgar(malo, 'malo')
ok(not b, f'MALO conocido (el golfo en azul marino): falla — {txt}')
print('golfo turbio frente al Sentinel-2: ' + ('BIEN' if not fallos else f'{len(fallos)} fallos'))
sys.exit(1 if fallos else 0)
