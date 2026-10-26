#!/usr/bin/env python3
"""Portada única por batalla para la pestaña Historia (src/historia.ts).

Toma de la hoja de fotogramas revisada (docs/img/plantilla-batalla-historica*-{16x9,9x16}.jpg, rejilla 3×2) un solo
fotograma representativo — el 4.º, la maniobra con flechas y tropas — sin el rótulo de tiempo de la esquina, y lo guarda
en docs/img/portadas/<batalla>-<formato>.jpg. Se genera una vez (o al rehacer las hojas): python3 scripts/portadas-batallas.py
"""
import glob, os
from PIL import Image

RAIZ = os.path.join(os.path.dirname(__file__), '..', 'docs', 'img')
FOTOGRAMA = 3  # 0..5: 2.0 s, 6.5 s, 11.5 s, 16.5 s (maniobra), 21.5 s, 26.5 s
os.makedirs(os.path.join(RAIZ, 'portadas'), exist_ok=True)
for ruta in sorted(glob.glob(os.path.join(RAIZ, 'plantilla-batalla-historica*-*.jpg'))):
    nombre = os.path.basename(ruta)[len('plantilla-batalla-historica'):-4]  # '-16x9' o '-gaugamela-9x16'
    partes = nombre.strip('-').split('-')
    formato = partes[-1]
    batalla = partes[0] if len(partes) > 1 else 'cannas'
    hoja = Image.open(ruta).convert('RGB')
    cw, ch = hoja.width / 3, hoja.height / 2
    x0, y0 = (FOTOGRAMA % 3) * cw, (FOTOGRAMA // 3) * ch
    # Fuera la franja del rótulo «16.5 s» de arriba y el borde de la rejilla; se recorta al formato exacto.
    margen = round(ch * (0.1 if formato == '16x9' else 0.035))
    alto = ch - margen - 2
    ancho = alto * 16 / 9 if formato == '16x9' else alto * 9 / 16
    if ancho > cw - 4:
        ancho = cw - 4
        alto = ancho * 9 / 16 if formato == '16x9' else ancho * 16 / 9
    cx = x0 + cw / 2
    caja = (round(cx - ancho / 2), round(y0 + margen), round(cx + ancho / 2), round(y0 + margen + alto))
    salida = os.path.join(RAIZ, 'portadas', f'{batalla}-{formato}.jpg')
    hoja.crop(caja).save(salida, quality=86, optimize=True, progressive=True)
    print(salida, caja)
