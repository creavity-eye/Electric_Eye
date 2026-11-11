#!/usr/bin/env python3
"""Lámina antes/después del crítico Starship Necoclí con fotogramas del circuito del PC (GPU real) y la medida del
detector de baches por fotograma. Uso: python3 scripts/critico/lamina.py <dir antes> <dir después> <salida.jpg>"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'execution'))
from detector_bache import medir  # noqa: E402

a, d, sal = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
fa = {f.name.split('-t')[-1]: f for f in sorted(a.glob('navegador-t*.jpg'))}
fd = {f.name.split('-t')[-1]: f for f in sorted(d.glob('navegador-t*.jpg'))}
ts = sorted(set(fa) | set(fd))
W, H, cab = 640, 360, 26
lam = Image.new('RGB', (2 * W + 30, len(ts) * (H + cab) + 40), '#111')
dib = ImageDraw.Draw(lam)
dib.text((10, 10), f'ANTES ({a.name})', fill='#f88')
dib.text((W + 25, 10), f'DESPUÉS ({d.name})', fill='#8f8')
for i, t in enumerate(ts):
    y = 40 + i * (H + cab)
    for j, f in enumerate((fa.get(t), fd.get(t))):
        if not f:
            continue
        lam.paste(Image.open(f).convert('RGB').resize((W, H)), (10 + j * (W + 10), y + cab))
        m = medir(f)
        dib.text((10 + j * (W + 10), y + 6), f"t={t[:-4]} s · liso {m['liso']} · mancha {m['mancha']} · borde recto {m['borde_recto']}",
                 fill='#fff')
sal.parent.mkdir(parents=True, exist_ok=True)
lam.save(sal, quality=82)
print(sal)
