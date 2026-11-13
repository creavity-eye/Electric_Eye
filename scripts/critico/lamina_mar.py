#!/usr/bin/env python3
"""Lámina del mar (12-11, queja «el mar, ya llevas 2 días con el mar y nada»): antes | después | referente real, con la
medida del agua de execution/critico_video.py (luminancia mediana, R/B, costura recta) en cada panel.
Uso: python3 scripts/critico/lamina_mar.py <salida.jpg> <titulo> <antes.png> <despues.png> [<referente> <texto ref>]"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'execution'))
from critico_video import medir_mar  # noqa: E402

R = Path(__file__).resolve().parents[2]
sal, titulo, antes, despues = sys.argv[1:5]
ref = sys.argv[5:7] if len(sys.argv) >= 7 else None
W, H, cab = 640, 360, 44
n = 3 if ref else 2
lam = Image.new('RGB', (n * W + (n + 1) * 10, H + cab + 40), '#111')
d = ImageDraw.Draw(lam)
f1 = ImageFont.truetype(str(R / 'public/fuentes/Inter.ttf'), 17)
f2 = ImageFont.truetype(str(R / 'public/fuentes/Inter.ttf'), 13)
d.text((10, 10), titulo, fill='#fff', font=f1)


def texto(m):
    if 'lum' not in m:
        return f"agua {m['frac']*100:.0f} % del cuadro (no se juzga)"
    return f"agua {m['frac']*100:.0f} % · lum {m['lum']:.2f} · R/B {m['rb']:.2f} · costura recta {m['recta']*100:.0f} %"


paneles = [('ANTES', antes, '#f88'), ('DESPUÉS', despues, '#8f8')] + ([('REFERENTE REAL', ref[0], '#8cf')] if ref else [])
for i, (et, ruta, col) in enumerate(paneles):
    x = 10 + i * (W + 10)
    im = Image.open(ruta).convert('RGB')
    m = medir_mar(ruta)
    lam.paste(im.resize((W, H)), (x, 40 + cab))
    d.text((x, 40), et if et != 'REFERENTE REAL' else f'{et}: {ref[1]}', fill=col, font=f2)
    d.text((x, 60), texto(m), fill='#ddd', font=f2)
Path(sal).parent.mkdir(parents=True, exist_ok=True)
lam.save(sal, quality=84)
print(sal)
