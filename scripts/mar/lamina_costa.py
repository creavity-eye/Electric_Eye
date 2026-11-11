"""Lámina antes/después de la costa viva: dos fotogramas lado a lado y debajo el recorte ampliado ×2 de la zona con más
diferencia (la orilla). Uso: python3 scripts/mar/lamina_costa.py antes.jpg despues.jpg salida.jpg "título"."""
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter

a, d, sal, titulo = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
A, D = Image.open(a).convert('RGB'), Image.open(d).convert('RGB')
w, h = A.size
# Zona de más cambio (rejilla de 8×8 sobre la diferencia suavizada).
# Espuma = lo que el después aclara a casi blanco: (lum(D) - lum(A)) solo donde D es claro.
la, ld = A.convert('L'), D.convert('L')
dif = ImageChops.subtract(ld, la).point(lambda v: min(255, v * 4))
dif = ImageChops.multiply(dif, ld.point(lambda v: 255 if v > 150 else 0)).filter(ImageFilter.BoxBlur(8))
cw, ch = w // 4, h // 4
mejor, caja = -1, (0, 0, cw, ch)
for gy in range(0, h - ch + 1, h // 8):
    for gx in range(0, w - cw + 1, w // 8):
        s = sum(dif.crop((gx, gy, gx + cw, gy + ch)).resize((16, 16)).getdata())
        if s > mejor:
            mejor, caja = s, (gx, gy, gx + cw, gy + ch)
mitad = (w // 2, h // 2)
L = Image.new('RGB', (w, h + 40), (18, 18, 18))
L.paste(A.resize(mitad), (0, 40))
L.paste(D.resize(mitad), (w // 2, 40))
L.paste(A.crop(caja).resize(mitad, Image.LANCZOS), (0, 40 + h // 2))
L.paste(D.crop(caja).resize(mitad, Image.LANCZOS), (w // 2, 40 + h // 2))
g = ImageDraw.Draw(L)
for x0 in (0, w // 2):
    g.rectangle([x0 + caja[0] // 2, 40 + caja[1] // 2, x0 + caja[2] // 2, 40 + caja[3] // 2], outline=(255, 200, 0), width=2)
g.text((12, 12), f'{titulo}  -  antes (izq.) / despues (dcha.)  -  abajo: recorte x2 de la orilla', fill=(235, 235, 235))
L.save(sal, quality=88)
