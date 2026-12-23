#!/usr/bin/env python3
"""Mide las piezas 3D en fotogramas del motor real antes y después del cielo físico (encargo three-cielo-fisico, 23-12).

Para cada fotograma con sus sujetos (fotos.json de scripts/qa/critico-video.mjs) o con su máscara (el mismo plano sin las
piezas): luz media y R/B (sRGB, media de los píxeles) de la pieza y del suelo de alrededor (anillo de 24 px fuera de la caja,
sin piezas), antes y después. La pieza son los píxeles de la caja que cambian (> 6 niveles) entre antes y después o, con
máscara, los que difieren del plano sin piezas (> 10 niveles). Saca la tabla (JSON) y la lámina antes · después.

Uso: python3 scripts/cielo-fisico/medir_mapa.py <dir antes> <dir después> <salida.json> <lámina.jpg>
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

A, D, SAL, LAM = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]), Path(sys.argv[4])
PESO = np.array([0.2126, 0.7152, 0.0722])


def lee(p):
    return np.asarray(Image.open(p).convert('RGB'), dtype=np.float64)


def medida(img, m):
    if m.sum() < 20:
        return None
    c = img[m].mean(0)
    l = (img[m] / 255) @ PESO
    return {'luz': round(float((c / 255) @ PESO), 3), 'rb': round(float(c[0] / max(c[2], 1)), 3), 'n': int(m.sum()),
            'p10': round(float(np.percentile(l, 10)), 3), 'p90': round(float(np.percentile(l, 90)), 3)}


def anillo(forma, caja, mpiezas, ancho=24):
    h, w = forma
    x0, y0, x1, y1 = [int(round(v)) for v in caja]
    m = np.zeros((h, w), bool)
    m[max(0, y0 - ancho):min(h, y1 + ancho), max(0, x0 - ancho):min(w, x1 + ancho)] = True
    m[max(0, y0):min(h, y1), max(0, x0):min(w, x1)] = False
    return m & ~mpiezas


def cajas_de(d, t):
    f = json.loads((d / 'fotos.json').read_text())
    for x in f['fotos']:
        if abs(x['t'] - t) < 1e-3:
            return x.get('sujetos') or []
    return []


filas, tiras = [], []
casos = []
for sub in ['necocli-a', 'necocli-b', 'ataque-lanzamiento', 'ataque']:
    for p in sorted((A / sub).glob('t*.png')):
        casos.append((sub, p.name, float(p.name[1:-4])))
casos.append(('florencia', None, 1.0))

for sub, nombre, t in casos:
    if sub == 'florencia':
        nombre = next(iter(sorted((A / sub).glob('t*.png')))).name
        ia, idp = lee(A / sub / nombre), lee(D / sub / nombre)
        sa, sd = lee(A / 'florencia-sin' / nombre), lee(D / 'florencia-sin' / nombre)
        mp = (np.abs(ia - sa).max(2) > 10) | (np.abs(idp - sd).max(2) > 10)
        ys, xs = np.nonzero(mp)
        sujetos = [{'caja': [xs.min(), ys.min(), xs.max() + 1, ys.max() + 1], 'texto': 'carros (máscara sin piezas)'}] if len(xs) else []
        mascaras = [mp]
    else:
        ia, idp = lee(A / sub / nombre), lee(D / sub / nombre)
        sujetos = [s for s in cajas_de(D / sub, t) if not any(k in s['texto'] for k in ('penacho', 'vapor', 'nube'))]
        dif = np.abs(ia - idp).max(2) > 6
        mascaras = []
        for s in sujetos:
            x0, y0, x1, y1 = [int(round(v)) for v in s['caja']]
            m = np.zeros(dif.shape, bool)
            m[max(0, y0):y1, max(0, x0):x1] = True
            mascaras.append(m & dif)
    todas = np.zeros(ia.shape[:2], bool)
    for m in mascaras:
        todas |= m
    for s, m in zip(sujetos, mascaras):
        an = anillo(ia.shape[:2], s['caja'], todas)
        fila = {'plano': sub, 't': t, 'pieza': s['texto'],
                'antes': medida(ia, m), 'despues': medida(idp, m),
                'suelo_antes': medida(ia, an), 'suelo_despues': medida(idp, an)}
        filas.append(fila)
    # Tira de la lámina: antes · después con las cajas.
    par = []
    for img in (ia, idp):
        im = Image.fromarray(img.astype(np.uint8))
        dib = ImageDraw.Draw(im)
        for s in sujetos:
            dib.rectangle([float(v) for v in s['caja']], outline=(255, 60, 200), width=1)
        par.append(im)
    # En la lámina, un fotograma de cada plano que no cambia (ataque: piezas que no se ven a esa escala).
    if (sub, t) not in {('ataque', 11.0), ('ataque', 13.0), ('ataque-lanzamiento', 8.0)}:
        tiras.append((f'{sub} t{t:g}', par))

SAL.write_text(json.dumps(filas, indent=1, ensure_ascii=False))
for f in filas:
    a, d, sa, sd = f['antes'], f['despues'], f['suelo_antes'], f['suelo_despues']
    g = lambda x: f"{x['luz']:.3f}/{x['rb']:.2f} (p10 {x['p10']:.2f} p90 {x['p90']:.2f})" if x else '—'
    print(f"{f['plano']:10} t{f['t']:<4g} {f['pieza'][:28]:28} pieza {g(a)} → {g(d)} · suelo {g(sa)} → {g(sd)} (n {a['n'] if a else 0})")

try:
    fuente = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 16)
except OSError:
    fuente = ImageFont.load_default()
W = 720
H = int(W * tiras[0][1][0].height / tiras[0][1][0].width)
lam = Image.new('RGB', (2 * W + 30, len(tiras) * (H + 28) + 40), (18, 18, 20))
dib = ImageDraw.Draw(lam)
dib.text((10, 10), 'Cielo físico en el motor real · antes (main) · después (rama) · cajas de los sujetos en magenta', fill=(235, 235, 235), font=fuente)
for i, (rot, par) in enumerate(tiras):
    y = 40 + i * (H + 28)
    for j, im in enumerate(par):
        lam.paste(im.resize((W, H), Image.LANCZOS), (10 + j * (W + 10), y))
    dib.text((10, y + H + 4), f"{rot} · antes", fill=(210, 210, 210), font=fuente)
    dib.text((20 + W, y + H + 4), f"{rot} · después", fill=(210, 210, 210), font=fuente)
# Detalle ampliado de las piezas (las cajas, a 3×): antes · después.
DET = [('necocli-a', 't001.00.png', (440, 240, 680, 400)), ('necocli-b', 't031.00.png', (330, 300, 720, 540)),
       ('florencia', 't001.00.png', (420, 215, 580, 290))]
filas_d = []
for sub, n, c in DET:
    if not (A / sub / n).exists():
        continue
    a, d = Image.open(A / sub / n).convert('RGB').crop(c), Image.open(D / sub / n).convert('RGB').crop(c)
    esc = W / a.width
    filas_d.append((f'{sub} {n[:-4]} (detalle)', [x.resize((W, int(a.height * esc)), Image.LANCZOS) for x in (a, d)]))
alto_d = sum(p[1][0].height + 28 for p in filas_d)
lam2 = Image.new('RGB', (lam.width, lam.height + alto_d), (18, 18, 20))
lam2.paste(lam, (0, 0))
dib = ImageDraw.Draw(lam2)
y = lam.height
for rot, par in filas_d:
    for j, im in enumerate(par):
        lam2.paste(im, (10 + j * (W + 10), y))
    dib.text((10, y + par[0].height + 4), f"{rot} · antes", fill=(210, 210, 210), font=fuente)
    dib.text((20 + W, y + par[0].height + 4), f"{rot} · después", fill=(210, 210, 210), font=fuente)
    y += par[0].height + 28
lam = lam2
LAM.parent.mkdir(parents=True, exist_ok=True)
lam.save(LAM, quality=86)
