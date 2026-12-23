#!/usr/bin/env python3
"""Lámina docs/img/three-movimiento.jpg (23-12, three-movimiento): antes (3 vistas fijas en 8 bits) · después (obturador de
180° con N adaptativo, src/obturador.ts) · fotograma real (barrido de una cámara de la NASA en Kennedy, 185° medidos;
referencias/movimiento). Cada columna con su recorte ampliado de un borde en movimiento. FANTASMA (execution/critico_video.py) juzga las cajas de los
sujetos (vehículos), no el mapa: en el acercamiento del mapa no separa las 3 copias de la estela continua (medido en teselas
de 160 px: 21 y 20 aciertos de 72), así que la lámina no lo rotula.
Uso: python3 scripts/lamina-movimiento.py CARPETA_FOTOGRAMAS FOTOGRAMA x0,y0,x1,y1 [salida.jpg]
(la carpeta y los PNG los deja scripts/fotogramas-movimiento.mjs: antiguo-fNNNN.png y nuevo-fNNNN.png; la caja del recorte en
px del fotograma)."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

R = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(R / 'execution'))

carpeta, f = Path(sys.argv[1]), int(sys.argv[2])
caja = [int(v) for v in sys.argv[3].split(',')]
salida = Path(sys.argv[4]) if len(sys.argv) > 4 else R / 'docs' / 'img' / 'three-movimiento.jpg'
try:
    fuente = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 22)
    chica = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 17)
except OSError:
    fuente = chica = ImageFont.load_default()

COL = 620
cols = []
real = Image.open(R / 'referencias' / 'movimiento' / 'barrido-ksc-movido.jpg').convert('RGB')
real_rec = Image.open(R / 'referencias' / 'movimiento' / 'barrido-ksc-borde-1a1.png').convert('RGB')
for nombre, titulo in (('antiguo', 'ANTES · 3 vistas fijas, 8 bits'), ('nuevo', 'DESPUÉS · 180°, N adaptativo, coma flotante')):
    im = Image.open(carpeta / f'{nombre}-f{f:04d}.png').convert('RGB')
    rec = im.crop(caja)
    txt = 'orilla en el alejamiento del mapa (101 px por exposición): ' + ('3 copias' if nombre == 'antiguo' else 'estela continua (15 vistas + relleno)')
    cols.append((titulo, im, rec, txt))
cols.append(('REAL · NASA KSC, barrido de 24 px/fotograma (185°)', real, real_rec, 'borde del edificio barrido: estela continua, sin copias'))

alto_full = round(COL * 9 / 16)
lam = Image.new('RGB', (COL * 3 + 40, 60 + alto_full + 20 + COL + 70), (16, 16, 18))
d = ImageDraw.Draw(lam)
for i, (titulo, im, rec, txt) in enumerate(cols):
    x = 10 + i * (COL + 10)
    d.text((x, 18), titulo, fill=(235, 235, 235), font=fuente)
    lam.paste(im.resize((COL, alto_full), Image.LANCZOS), (x, 60))
    if i < 2:
        k = COL / im.width
        d.rectangle([x + caja[0] * k, 60 + caja[1] * k, x + caja[2] * k, 60 + caja[3] * k], outline=(255, 210, 0), width=2)
    w, h = rec.size
    s = min(COL / w, COL / h)
    rr = rec.resize((round(w * s), round(h * s)), Image.NEAREST if s >= 2 else Image.LANCZOS)
    lam.paste(rr, (x, 60 + alto_full + 20))
    for k, linea in enumerate(f'×{s:.1f} · {txt}'.split(': ')):
        d.text((x, 60 + alto_full + 20 + COL + 8 + 24 * k), linea, fill=(255, 210, 0), font=chica)
lam.save(salida, quality=88)
print('lámina:', salida)
