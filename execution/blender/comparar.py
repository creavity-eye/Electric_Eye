#!/usr/bin/env python3
"""Hoja comparativa referente · navegador · Blender con las métricas de directives/estilo-cine-realista.md.

Uso: python3 execution/blender/comparar.py <salida.jpg> <ref.jpg[@x,y,w,h]> <navegador.jpg[@x,y,w,h]> <blender.png> [...]
Cada entrada puede llevar un recorte @x,y,w,h (p. ej. una celda de una hoja de contacto). Imprime la tabla de métricas
(lum, contraste, R/B, sat, sombra, nitidez c/b) en Markdown y la escribe bajo cada imagen.
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from medir_estilo_video import medir  # noqa: E402

ETIQUETAS = ['Referente (AiTelly, Blender)', 'Navegador (Electric Eye)', 'Blender (Render cine)']
ALTO = 360


def abrir(arg):
    ruta, _, caja = arg.partition('@')
    im = Image.open(ruta).convert('RGB')
    if caja:
        x, y, w, h = (int(v) for v in caja.split(','))
        im = im.crop((x, y, x + w, y + h))
    return im


def main():
    salida, *entradas = sys.argv[1:]
    ims = [abrir(a) for a in entradas]
    filas = []
    for i, im in enumerate(ims):
        m = medir(im)
        filas.append((ETIQUETAS[i] if i < len(ETIQUETAS) else f'#{i + 1}', m))
    ims = [im.resize((round(im.width * ALTO / im.height), ALTO), Image.LANCZOS) for im in ims]
    ancho = sum(im.width for im in ims) + 8 * (len(ims) - 1)
    hoja = Image.new('RGB', (ancho, ALTO + 54), (16, 16, 18))
    d = ImageDraw.Draw(hoja)
    try:
        f = ImageFont.truetype('DejaVuSans.ttf', 15)
    except OSError:
        f = ImageFont.load_default()
    x = 0
    for im, (nombre, m) in zip(ims, filas):
        hoja.paste(im, (x, 0))
        d.text((x + 8, ALTO + 6), nombre, fill=(235, 235, 235), font=f)
        d.text((x + 8, ALTO + 28), f"lum {m['lum']:.2f} · contr {m['contraste']:.2f} · R/B {m['rb']:.2f} · sat {m['sat']:.2f} · "
               f"sombra {m['sombra']:.2f}", fill=(190, 190, 190), font=f)
        x += im.width + 8
    Path(salida).parent.mkdir(parents=True, exist_ok=True)
    hoja.save(salida, quality=90)
    print('| Imagen | lum | contraste | R/B | sat | sombra | nitidez c/b |\n|---|---|---|---|---|---|---|')
    for nombre, m in filas:
        print(f"| {nombre} | {m['lum']:.2f} | {m['contraste']:.2f} | {m['rb']:.2f} | {m['sat']:.2f} | {m['sombra']:.2f} | {m['dof']:.2f} |")


if __name__ == '__main__':
    main()
