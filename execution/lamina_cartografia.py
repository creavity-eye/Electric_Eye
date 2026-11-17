#!/usr/bin/env python3
"""Láminas antes · después · referente real de la cartografía de región (16-11, encargo cartografia-rotulos).

Cada fila: el fotograma del barrido global (scripts/qa/cazar.mjs --global --fotogramas=DIR) de main (antes) y de la rama
(después) y el referente REAL del mismo sitio, zoom e inclinación (scripts/qa/referente-openfreemap.mjs para Positron y
Liberty; execution/referentes_contraste.py para National Geographic), con las cifras de execution/medir_contraste.py
debajo de cada panel: contraste p98 − p2, media y figura y fondo (tierra − agua).

Uso:
  python3 execution/lamina_cartografia.py <salida.jpg> <titulo> <filas.json>
filas.json: [{"titulo": "MINIMAL · Nueva York z10", "antes": ".tmp/f/antes/…jpg", "despues": "…", "ref": "…png",
              "ref_rotulo": "REAL Positron", "agua_ref": ".tmp/ref/real-positron-sinrotulos-nueva-york-z10.png"}, …]
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

R = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(R / 'execution'))
from medir_contraste import mascara_agua_ref, medir  # noqa: E402

ANCHO, ALTO = 480, 270


def fuente(t: int):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/dejavu/DejaVuSans.ttf'):
        if Path(f).exists():
            return ImageFont.truetype(f, t)
    return ImageFont.load_default()


def cifras(ruta: str, agua_ref) -> str:
    m = medir(Image.open(ruta), agua_ref)
    ta = '—' if m['tierra_agua'] is None else f"{m['tierra_agua']:+.2f}"
    return f"contraste {m['rango']:.2f} · media {m['media']:.2f} · tierra−agua {ta}"


def main(argv: list[str]) -> int:
    salida, titulo, filas = argv[0], argv[1], json.loads(Path(argv[2]).read_text(encoding="utf-8"))
    cab, pie, marg = 40, 44, 8
    W = 3 * ANCHO + 4 * marg
    H = cab + len(filas) * (26 + ALTO + pie)
    hoja = Image.new('RGB', (W, H), (22, 22, 26))
    d = ImageDraw.Draw(hoja)
    d.text((marg, 10), titulo, fill=(240, 240, 240), font=fuente(18))
    y = cab
    for f in filas:
        d.text((marg, y + 4), f['titulo'], fill=(240, 200, 120), font=fuente(14))
        y += 26
        agua = mascara_agua_ref(f['agua_ref']) if f.get('agua_ref') else None
        for i, (clave, rot) in enumerate((('antes', 'antes (main)'), ('despues', 'después (rama)'), ('ref', f.get('ref_rotulo', 'REAL')))):
            x = marg + i * (ANCHO + marg)
            ruta = f.get(clave)
            if ruta and Path(ruta).exists():
                hoja.paste(Image.open(ruta).convert('RGB').resize((ANCHO, ALTO), Image.LANCZOS), (x, y))
                d.text((x, y + ALTO + 4), rot, fill=(220, 220, 220), font=fuente(13))
                d.text((x, y + ALTO + 22), cifras(ruta, agua), fill=(170, 170, 170), font=fuente(12))
            else:
                d.rectangle((x, y, x + ANCHO, y + ALTO), fill=(60, 20, 20))
                d.text((x + 8, y + 8), f'falta {clave}', fill=(255, 160, 160), font=fuente(13))
        y += ALTO + pie
    hoja.save(salida, quality=86)
    print(salida)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
