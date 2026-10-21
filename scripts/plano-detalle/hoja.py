# Hoja lado a lado AI Telly ↔ Electric Eye del plano de detalle (docs/img/plano-detalle-referencia.jpg).
# Uso: python3 -I scripts/plano-detalle/hoja.py <prefijo-capturas> <salida.jpg>
# Las capturas salen de: node scripts/plano-detalle/capturar.mjs <prefijo> '<héroe, holograma, rayos X, IR>' 1280
import sys
from PIL import Image, ImageDraw, ImageFont
pre, salida = sys.argv[1], sys.argv[2]
REF = 'docs/referencias/ai-telly/'
filas = [('f_0337', 'héroe', 'héroe F-15'), ('f_0181', 'resalte con rótulo', 'holograma «2 × F100 · MOTORES»'),
         ('f_0001', 'rayos X (cañón)', 'rayos X F-15 · M61 con tambor y cinta'), ('f_0277', 'pod IR', 'IR sobre T-90M')]
W, H, G = 960, 540, 10
hoja = Image.new('RGB', (2 * W + G, 4 * H + 3 * G), 'black')
try:
    fuente = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 24)
except OSError:
    fuente = ImageFont.load_default()
d = ImageDraw.Draw(hoja)
for i, (f, a, b) in enumerate(filas):
    y = i * (H + G)
    for j, (ruta, txt) in enumerate([(f'{REF}{f}.jpg', f'AI Telly {f} · {a}'), (f'{pre}-{i}.png', f'Electric Eye · {b}')]):
        x = j * (W + G)
        hoja.paste(Image.open(ruta).convert('RGB').resize((W, H), Image.LANCZOS), (x, y))
        caja = d.textbbox((x + 12, y + 8), txt, font=fuente)
        d.rectangle((x, y, caja[2] + 12, caja[3] + 8), fill='black')
        d.text((x + 12, y + 8), txt, font=fuente, fill='white')
hoja.save(salida, quality=86)
