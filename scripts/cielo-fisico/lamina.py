#!/usr/bin/env python3
"""Lámina del cielo físico (docs/img/three-cielo.jpg): antes (sala de estudio de main) · después (cielo de Bruneton) · foto
real de la NASA con el sol a la misma altura, al ocaso (2,8°) y a mediodía (59°), con el R/B de la cara al sol y de la cara
en sombra de cada una. Uso: python3 scripts/cielo-fisico/lamina.py <dir de la prueba> <salida.jpg>"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

d, salida = Path(sys.argv[1]), Path(sys.argv[2])
raiz = Path(__file__).resolve().parents[2]
m = json.loads((d / 'medidas.json').read_text())
casos, obj = m['casos'], m['objetivos']
W, H = 640, 427
try:
    fuente = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 17)
    chica = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 14)
except OSError:
    fuente = chica = ImageFont.load_default()
FOTOS = {'ocaso': ('dorada-vab-2017-02-07.jpg', (300, 250, 1100, 783)),
         'mediodia': ('mediodia-vab-2017-09-27.jpg', (140, 560, 1180, 1253))}
lam = Image.new('RGB', (3 * W + 40, 2 * (H + 60) + 50), (18, 18, 20))
dib = ImageDraw.Draw(lam)
dib.text((10, 12), 'Cielo físico de las piezas 3D · antes (sala de estudio) · después (cielo de Bruneton) · foto real (NASA, KSC)', fill=(235, 235, 235), font=fuente)
for fila, (clave, rotulo) in enumerate([('ocaso', f"Ocaso: sol a {obj['dorada']['elevacion']}°"), ('mediodia', f"Mediodía: sol a {obj['mediodia']['elevacion']:.0f}°")]):
    y = 50 + fila * (H + 60)
    o = obj['dorada' if clave == 'ocaso' else 'mediodia']
    for col, (titulo, img, med) in enumerate([
            ('antes', d / f'estudio-{clave}.png', casos[f'estudio-{clave}']),
            ('después', d / f'fisico-{clave}.png', casos[f'fisico-{clave}']),
            ('foto real', None, None)]):
        x = 10 + col * (W + 10)
        if img is not None:
            im = Image.open(img).convert('RGB').resize((W, H), Image.LANCZOS)
            txt = f"{titulo} · al sol {med['panel-sol']['rb']:.2f} · sombra {med['panel-sombra']['rb']:.2f}"
        else:
            f, caja = FOTOS[clave]
            im = Image.open(raiz / 'referencias' / 'cielo' / f).convert('RGB').crop(caja).resize((W, H), Image.LANCZOS)
            txt = f"{titulo} ({f[:-4]}) · al sol {o['luz']:.2f} · sombra {o['sombra']:.2f}"
        lam.paste(im, (x, y))
        dib.text((x, y + H + 6), f'{rotulo} · {txt}', fill=(220, 220, 220), font=chica)
dib.text((10, lam.height - 24), 'R/B (sRGB) de la pintura clara: cara al sol y cara en sombra; la foto, dividida por el R/B de su pintura al sol de mediodía (1,02).',
         fill=(170, 170, 170), font=chica)
salida.parent.mkdir(parents=True, exist_ok=True)
lam.save(salida, quality=88)
