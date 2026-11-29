#!/usr/bin/env python3
"""Láminas antes · después · referente real con las cifras del DETECTOR DE BACHES (17-11, encargo verificar-z17).

Como execution/lamina_cartografia.py, pero cada panel lleva debajo lo que mide execution/detector_bache.py con las mismas
opciones que le pasa el cazador (scripts/qa/cazar.mjs): veredicto, nitidez, borde recto, rayas y liso, y, si la fila lo
pide, una cifra propia por panel (p. ej. R/B de lo encendido de noche, medida aparte).

Uso:
  python3 execution/lamina_detector.py <salida.jpg> <titulo> <filas.json>
filas.json: [{"titulo": "SATÉLITE · Nuuk z17", "antes": "….jpg", "despues": "….jpg", "ref": "….jpg",
              "ref_rotulo": "REAL Bing aéreo", "opciones": ["--carta"], "extra": {"antes": "…", "despues": "…", "ref": "…"}}, …]
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

R = Path(__file__).resolve().parents[1]
ANCHO, ALTO = 480, 270


def fuente(t: int):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/dejavu/DejaVuSans.ttf'):
        if Path(f).exists():
            return ImageFont.truetype(f, t)
    return ImageFont.load_default()


def detector(rutas: list[str], opciones: list[str]) -> dict:
    s = subprocess.run([sys.executable, str(R / 'execution/detector_bache.py'), *rutas, '--json', *opciones],
                       capture_output=True, text=True).stdout  # sale con 1 si hay bache
    return json.loads(s)


def cifras(d: dict) -> str:
    v = 'BIEN' if d.get('bien') else 'BACHE ' + ','.join(d.get('fallos', []))
    return f"{v} · nitidez {d['nitidez']} · borde {d['borde_recto']} · rayas {d['rayas']} · liso {d['liso']}"


def main(argv: list[str]) -> int:
    salida, titulo, filas = argv[0], argv[1], json.loads(Path(argv[2]).read_text(encoding='utf-8'))
    f_tit, f_txt, f_pan = fuente(22), fuente(13), fuente(15)
    cab, pie, sep = 44, 40, 10
    alto_fila = 26 + ALTO + pie
    W = 3 * ANCHO + 4 * sep
    H = cab + len(filas) * (alto_fila + sep) + 20
    lam = Image.new('RGB', (W, H), (18, 20, 24))
    d = ImageDraw.Draw(lam)
    d.text((sep, 10), titulo, fill=(240, 240, 240), font=f_tit)
    for i, f in enumerate(filas):
        y = cab + i * (alto_fila + sep)
        d.text((sep, y), f['titulo'], fill=(255, 210, 120), font=f_pan)
        # antes_rotulo: rótulo entero del panel «antes» cuando no es main (p. ej. la misma rama de otro día).
        paneles = [('antes', f.get('antes_rotulo') or 'ANTES (main ' + f.get('rotulo_antes', '') + ')'), ('despues', 'DESPUÉS'),
                   ('ref', f.get('ref_rotulo', 'REAL'))]
        rutas = [f[k] for k, _ in paneles if f.get(k)]
        med = detector(rutas, f.get('opciones', [])) if rutas else {}
        for j, (k, rot) in enumerate(paneles):
            x = sep + j * (ANCHO + sep)
            if not f.get(k):
                d.text((x, y + 26 + ALTO // 2), 'sin referente a esta escala', fill=(160, 160, 160), font=f_txt)
                continue
            im = Image.open(f[k]).convert('RGB').resize((ANCHO, ALTO), Image.LANCZOS)
            lam.paste(im, (x, y + 26))
            rot = rot.replace(' ()', '')
            d.rectangle((x, y + 26, x + 8 + d.textlength(rot, font=f_txt), y + 44), fill=(0, 0, 0))
            d.text((x + 4, y + 28), rot, fill=(255, 255, 255), font=f_txt)
            texto = cifras(med[f[k]])
            extra = (f.get('extra') or {}).get(k)
            d.text((x, y + 26 + ALTO + 4), texto[:78], fill=(220, 220, 220), font=f_txt)
            if extra:
                d.text((x, y + 26 + ALTO + 20), extra[:78], fill=(150, 220, 255), font=f_txt)
    lam.save(salida, quality=88)
    print(f'lámina: {salida} ({W}×{H})')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
