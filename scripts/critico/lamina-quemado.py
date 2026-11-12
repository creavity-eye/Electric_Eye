#!/usr/bin/env python3
"""Lámina antes / después / AI Telly del criterio QUEMADO (execution/critico_video.py): una fila por tiempo, con el índice
de quemado y sus tres medidas (saturación de la tierra, croma de los amarillo-verdes, paso-banda del relieve) debajo de
cada fotograma. Uso: python3 scripts/critico/lamina-quemado.py <dir antes> <dir después> <salida.jpg> t:ref [t:ref …]
(t = segundos, el PNG t<t>.png de critico-video/fotos; ref = número de fotograma de docs/referencias/ai-telly)."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
R = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(R / 'execution'))
from critico_video import medir_quemado, QUEMADO_INDICE  # noqa: E402

a, d, sal = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
filas = [x.split(':') for x in sys.argv[4:]]
W, H, pie = 560, 315, 34
lam = Image.new('RGB', (3 * W + 40, 36 + len(filas) * (H + pie + 8)), '#111')
dr = ImageDraw.Draw(lam)
try:
    letra = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 15)
except OSError:
    letra = ImageFont.load_default()
for j, tit in enumerate(['ANTES (main b2f1e05e)', 'DESPUÉS (wip/color-calido)', 'REFERENTE AI Telly (plano aéreo)']):
    dr.text((10 + j * (W + 10), 10), tit, fill='#ddd', font=letra)
for i, (t, ref) in enumerate(filas):
    nombre = f't{float(t):06.2f}.png'
    for j, ruta in enumerate([a / nombre, d / nombre, R / f'docs/referencias/ai-telly/f_{int(ref):04d}.jpg']):
        im = Image.open(ruta).convert('RGB')
        m = medir_quemado(im)
        x, y = 10 + j * (W + 10), 36 + i * (H + pie + 8)
        lam.paste(im.resize((W, H), Image.LANCZOS), (x, y))
        etiqueta = (f't = {float(t):g} s · ' if j < 2 else f'f_{int(ref):04d} · ') + (
            'poca tierra' if m is None else f'índice {m["indice"]:.2f} · sat {m["sat"]:.2f} · croma {m["croma"]:.3f} · relieve {m["banda"]:.3f}')
        mal = m is not None and m['indice'] > QUEMADO_INDICE
        dr.text((x + 4, y + H + 6), etiqueta, fill='#ff7070' if mal else '#9fe09f', font=letra)
lam.save(sal, quality=88)
print(sal)
