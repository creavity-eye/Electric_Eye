"""Lámina antes / después / referencia real del mar (13-11, «mar claro»): tres paneles del mismo sitio y escala, cada uno
con sus cifras de execution/medir_mar.py (color, R/B, saturación, contraste fino, pendiente del espectro, trama) y, debajo,
un recorte ×2 del centro de cada panel para juzgar la textura del agua.
Uso: python3 scripts/mar/lamina_mar_claro.py antes.png despues.png referencia.jpg salida.jpg "título" ["fuente ref"]
     (referencia puede ser '-' si no hay; un mosaico cuadrado se recorta a 16:9 por el centro)."""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'execution'))
from medir_mar import medir  # noqa: E402

CAJA = (0.15, 0.30, 0.85, 0.75)  # banda central, sin el desenfoque de lente de arriba y abajo


def a169(im):
    w, h = im.size
    if abs(w / h - 16 / 9) < 0.05:
        return im
    if w / h > 16 / 9:
        nw = int(h * 16 / 9)
        return im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    nh = int(w * 9 / 16)
    return im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))


def texto(m):
    if 'rgb' not in m:
        return 'sin agua medible'
    t = f"RGB {tuple(m['rgb'])} · luz {m['lum']:.2f} · R/B {m['rb']:.2f} · sat {m['sat']:.2f}"
    if 'fino' in m:
        t += f"\nfino {m['fino']:.3f} · pendiente {m.get('pendiente', 0):.2f} · trama {m.get('trama_cuadro', 0):.2f} · destellos {m.get('destellos', 0) * 100:.2f} %"
    return t


def main(a, d, r, sal, titulo, fuente=''):
    a0 = Image.open(a)
    vertical = a0.height > a0.width
    W, H = (400, 711) if vertical else (640, 360)
    paneles = [('ANTES', a), ('DESPUÉS', d)] + ([('REFERENCIA REAL', r)] if r != '-' else [])
    L = Image.new('RGB', (W * len(paneles), 46 + H + 54 + H), (16, 16, 18))

    g = ImageDraw.Draw(L)
    try:
        f1 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 17)
        f2 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 13)
    except OSError:
        f1 = f2 = ImageFont.load_default()
    g.text((12, 12), titulo, fill=(240, 240, 240), font=f1)
    for i, (nom, ruta) in enumerate(paneles):
        im = Image.open(ruta).convert('RGB')
        if not vertical:
            im = a169(im)
        tmp = Path(sal).with_suffix(f'.{i}.png')
        im.save(tmp)
        m = medir(str(tmp), caja=CAJA)
        tmp.unlink()
        L.paste(im.resize((W, H), Image.LANCZOS), (i * W, 46))
        w, h = im.size
        c = (int(w * 0.40), int(h * 0.40), int(w * 0.60), int(h * 0.60))
        if vertical:  # recorte del centro de la mitad baja (el mar en los planos del golfo)
            c = (int(w * 0.30), int(h * 0.62), int(w * 0.70), int(h * 0.62 + w * 0.4 * H / W))
        L.paste(im.crop(c).resize((W, H), Image.LANCZOS), (i * W, 46 + H + 54))
        g.text((i * W + 8, 46 + H + 4), f'{nom}' + (f' · {fuente}' if nom == 'REFERENCIA REAL' and fuente else ''), fill=(255, 210, 90), font=f2)
        g.text((i * W + 8, 46 + H + 20), texto(m), fill=(225, 225, 225), font=f2)
        g.rectangle([i * W + int(W * 0.4), 46 + int(H * 0.4), i * W + int(W * 0.6), 46 + int(H * 0.6)], outline=(255, 210, 90), width=1)
    L.save(sal, quality=88)


if __name__ == '__main__':
    main(*sys.argv[1:])
