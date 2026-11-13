#!/usr/bin/env python3
"""Lámina antes/después del relevo mapa → vista espacial (13-11): filas de fotogramas del crítico con su luminancia y R/B
(execution/medir_relevo.py) bajo cada uno, para juzgar a ojo el velo, el mar y los saltos de luz.
Uso: python3 scripts/critico/lamina-relevo.py <salida.jpg> <titulo> <etiqueta>=<carpeta>[:desde:hasta] …"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'execution'))
from medir_relevo import medir  # noqa: E402

salida, titulo, filas = sys.argv[1], sys.argv[2], sys.argv[3:]
ANCHO = 300
try:
    fuente = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 15)
except OSError:
    fuente = ImageFont.load_default()
bloques = []
for f in filas:
    etiqueta, resto = f.split('=', 1)
    partes = resto.split(':')
    carpeta = Path(partes[0])
    desde, hasta = (float(partes[1]), float(partes[2])) if len(partes) == 3 else (0, 1e9)
    fotos = sorted((float(p.stem[1:]), p) for p in carpeta.glob('t*.png') if desde - 1e-6 <= float(p.stem[1:]) <= hasta + 1e-6)
    bloques.append((etiqueta, fotos))
cols = max(len(b[1]) for b in bloques)
celdas = []
for etiqueta, fotos in bloques:
    fila = []
    for t, p in fotos:
        im = Image.open(p).convert('RGB')
        im = im.resize((ANCHO, round(im.height * ANCHO / im.width)))
        m = medir(p)
        fila.append((im, f'{etiqueta} t{t:.1f} · L {m["lum"]:.2f} · R/B {m["rb"]:.2f}'))
    celdas.append(fila)
alto_celda = max(im.height for fila in celdas for im, _ in fila) + 22
lam = Image.new('RGB', (cols * (ANCHO + 4), 30 + len(celdas) * alto_celda), (16, 16, 18))
d = ImageDraw.Draw(lam)
d.text((8, 7), titulo, fill=(235, 235, 235), font=fuente)
for j, fila in enumerate(celdas):
    for i, (im, txt) in enumerate(fila):
        x, y = i * (ANCHO + 4), 30 + j * alto_celda
        lam.paste(im, (x, y))
        d.text((x + 3, y + im.height + 2), txt, fill=(160, 220, 160) if 'DESP' in txt.upper() else (240, 190, 120), font=fuente)
lam.save(salida, quality=88)
print(salida, lam.size)
