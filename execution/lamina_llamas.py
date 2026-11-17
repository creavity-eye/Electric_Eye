#!/usr/bin/env python3
"""Láminas antes/después de las llamas con su referente real al lado (docs/img/llamas-*.jpg).

Cada fila: un momento del reel Necoclí → ISS (fotogramas de scripts/llamas-fotogramas.mjs, antes y después) recortado
alrededor del vehículo, y el referente real de ese momento (referencias/llamas/, FUENTES.md). Debajo de cada panel, la
telemetría de execution/medir_llama.py del recorte (núcleo, temblor, Spearman CCT) para leer la lámina con cifras.
Uso:
  python3 execution/lamina_llamas.py <antes_dir> <despues_dir> <formato 16x9|9x16> <salida.jpg> <filas.json>
[título]: título de la hoja (opcional; p. ej. «Blancos fílmicos · reel Necoclí → ISS (16:9)»).
filas.json: [{"t": 2.9, "titulo": "T+0 · encendido", "recorte": [x0, y0, x1, y1] (fracciones), "ref": "encendido-ift5.jpg"}, …]
  (con "archivo": "aterrizaje/f01.png" se toma ese archivo de cada carpeta: láminas del banco de llamas, scripts/llamas-banco).
"""
import json
import sys
import warnings
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

R = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(R / 'execution'))
warnings.filterwarnings('ignore')
import medir_llama as M  # noqa: E402

ALTO = 360


def fuente(t):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/dejavu/DejaVuSans.ttf'):
        if Path(f).exists():
            return ImageFont.truetype(f, t)
    return ImageFont.load_default()


def panel(im, rotulo):
    im = im.convert('RGB')
    im = im.resize((max(1, int(im.width * ALTO / im.height)), ALTO), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255
    m = M.medir(a)
    if m.get('llama'):
        b = m.get('borde') or {}
        cifras = f"núcleo {m['nucleo_blanco']:.2f} · temblor {b.get('temblor', 0):.3f} · CCT {m['caida_cct']:+.2f}"
    else:
        cifras = 'sin llama medible'
    lienzo = Image.new('RGB', (im.width, ALTO + 44), (24, 22, 20))
    lienzo.paste(im, (0, 0))
    d = ImageDraw.Draw(lienzo)
    d.text((6, ALTO + 3), rotulo, fill=(240, 232, 220), font=fuente(16))
    d.text((6, ALTO + 23), cifras, fill=(200, 190, 175), font=fuente(13))
    return lienzo


def main(antes, despues, formato, salida, filas_json, titulo_hoja=None):
    filas = json.loads(Path(filas_json).read_text(encoding='utf-8'))
    imgs = []
    for f in filas:
        nombre = f.get('archivo') or f"{formato}-t{f['t']:05.2f}.jpg"
        x0, y0, x1, y1 = f['recorte']
        fila = []
        for d, rot in ((antes, 'antes'), (despues, 'después')):
            p = Path(d) / nombre
            if not p.exists():
                continue
            im = Image.open(p)
            w, h = im.size
            fila.append(panel(im.crop((int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h))), f"{f['titulo']} · {rot}"))
        ref = R / 'referencias/llamas' / f['ref']
        fila.append(panel(Image.open(ref), f"real: {f.get('nota_ref', f['ref'])}"))
        W = sum(x.width for x in fila) + 8 * (len(fila) - 1)
        lin = Image.new('RGB', (W, ALTO + 44), (24, 22, 20))
        x = 0
        for p in fila:
            lin.paste(p, (x, 0))
            x += p.width + 8
        imgs.append(lin)
    W = max(i.width for i in imgs)
    H = sum(i.height for i in imgs) + 8 * (len(imgs) - 1) + 40
    hoja = Image.new('RGB', (W, H), (24, 22, 20))
    titulo = titulo_hoja or ('Llamas de cohete · banco a escala real (misión Starship, sin mapa)' if formato == 'banco'
                             else f'Llamas de cohete · reel Necoclí → ISS ({formato.replace("x", ":")})')
    ImageDraw.Draw(hoja).text((8, 10), f'{titulo} · antes / después / referente real (IFT-5, CC BY)',
                              fill=(240, 232, 220), font=fuente(18))
    y = 40
    for i in imgs:
        hoja.paste(i, (0, y))
        y += i.height + 8
    hoja.thumbnail((2400, 4000))
    hoja.save(salida, quality=86)
    print(salida, hoja.size)


if __name__ == '__main__':
    main(*sys.argv[1:7])
