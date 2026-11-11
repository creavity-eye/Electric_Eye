#!/usr/bin/env python3
"""Lámina antes/después del barrido global (scripts/qa/global.mjs): por caso, fila «antes» (00-global-N-<caso>-<estilo>)
y fila «después» (00-global-despues-N-...) a zooms 6/10/14/17, con el veredicto de execution/detector_bache.py.
Uso: python3 execution/qa/lamina_global.py .tmp/res docs/img/global   (carpetas traídas con pedir.py traer)."""
import json, re, subprocess, sys
from pathlib import Path
from PIL import Image, ImageDraw

res, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
W, H = 480, 270
def fila(d, rotulo):
    fs = sorted(d.glob('navegador-t*.jpg'))[:4]
    r = json.loads(subprocess.run(['python3', 'execution/detector_bache.py', *map(str, fs), '--json'], capture_output=True, text=True).stdout or '{}')
    im = Image.new('RGB', (W * 4, H + 24), (20, 20, 20)); dr = ImageDraw.Draw(im)
    dr.text((6, 5), rotulo, fill=(255, 255, 0))
    for i, f in enumerate(fs):
        a = Image.open(f).convert('RGB').resize((W, H)); m = r.get(str(f), {})
        ImageDraw.Draw(a).text((6, 6), f"z{[6,10,14,17][i]} {'OK' if m.get('bien') else 'BACHE'} liso {m.get('liso')} borde {m.get('borde_recto')}", fill=(255, 255, 0))
        im.paste(a, (i * W, 24))
    return im
despues = {re.sub(r'^00-global-despues-\d+-', '', d.name): d for d in res.glob('00-global-despues-*')}
for clave, dd in sorted(despues.items()):
    antes = [d for d in res.glob('00-global-[0-9]*') if re.sub(r'^00-global-\d+-', '', d.name) == clave]
    filas = [fila(antes[0], f'ANTES · {clave}')] if antes else []
    filas.append(fila(dd, f'DESPUÉS · {clave}'))
    lam = Image.new('RGB', (W * 4, sum(f.height for f in filas)))
    y = 0
    for f in filas: lam.paste(f, (0, y)); y += f.height
    lam.save(out / f'{clave}.jpg', quality=82); print(out / f'{clave}.jpg')
