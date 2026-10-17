# Hojas de comparación antes/después de la medida del 3D (scripts/rendimiento-3d/medir.mjs --ab --fotos) para
# docs/img/rendimiento-3d-*.jpg. Lee las capturas de .tmp/rendimiento-3d/ (antes-ab-*.png y despues-ab-*.png).
# Uso: python3 scripts/rendimiento-3d/hojas.py
import json
import os

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFont

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
TMP = os.path.join(RAIZ, '.tmp', 'rendimiento-3d')
IMG = os.path.join(RAIZ, 'docs', 'img')
FUENTE = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
NEGRITA = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'


def fuente(t, negrita=False):
    try:
        return ImageFont.truetype(NEGRITA if negrita else FUENTE, t)
    except OSError:
        return ImageFont.load_default()


def rotulo(im, texto, x, y, t=22):
    d = ImageDraw.Draw(im)
    f = fuente(t, True)
    w = d.textlength(texto, font=f)
    d.rectangle([x, y, x + w + 20, y + t + 14], fill=(250, 246, 238))
    d.text((x + 10, y + 6), texto, fill=(30, 26, 22), font=f)


def cabecera(ancho, texto, sub):
    im = Image.new('RGB', (ancho, 70), (244, 239, 230))
    d = ImageDraw.Draw(im)
    d.text((18, 10), texto, fill=(30, 26, 22), font=fuente(26, True))
    d.text((18, 44), sub, fill=(90, 82, 72), font=fuente(17))
    return im


def apilar(partes):
    ancho = max(p.width for p in partes)
    alto = sum(p.height for p in partes)
    im = Image.new('RGB', (ancho, alto), (244, 239, 230))
    y = 0
    for p in partes:
        im.paste(p, (0, y))
        y += p.height
    return im


def datos(et):
    with open(os.path.join(TMP, f'{et}.json')) as f:
        return json.load(f)


A, B = datos('antes-ab'), datos('despues-ab')
fmt = lambda n: f'{n:,}'.replace(',', '.')


def escena(nombre):
    a = next(e for e in A['escenas'] if e['nombre'] == nombre)
    b = next(e for e in B['escenas'] if e['nombre'] == nombre)
    return a, b


# ── 1. Escenas: antes | después, con sus cifras ─────────────────────────────────────
filas = []
for nombre in ['Irán–Israel · plano 3 (16.5 s)', 'Starship · despegue de cerca', 'Florencia z15 · ciudad 3D',
               'Florencia z16,5 · de cerca']:
    a, b = escena(nombre)
    fila = Image.new('RGB', (1920, 540), (244, 239, 230))
    for i, (e, et) in enumerate([(a, 'Antes'), (b, 'Después')]):
        im = Image.open(e['archivo']).convert('RGB').resize((960, 540), Image.LANCZOS)
        rotulo(im, f"{et} · {nombre}", 12, 12, 19)
        rotulo(im, f"{fmt(e['llamadas'])} llamadas · {fmt(e['triangulos'])} triángulos", 12, 490, 17)
        fila.paste(im, (i * 960, 0))
    filas.append(fila)
hoja = apilar([cabecera(1920, 'Rendimiento 3D · antes y después en las tres escenas de referencia',
                        'Mismo fotograma, mismo navegador (SwiftShader). Cifras del lienzo entero: MapLibre y capas Three.js.')] + filas)
hoja.save(os.path.join(IMG, 'rendimiento-3d-escenas.jpg'), quality=86)

# ── 2. Detalle a 2×: lo que cambia de verdad (diferencia ×4) ─────────────────────────
recortes = [('Irán–Israel · plano 3 (16.5 s)', (700, 560, 1180, 860), 'Piezas a escala de mapa (detalle lejano)'),
            ('Starship · despegue de cerca', (760, 120, 1240, 420), 'Pila de Starship (fundida por material, detalle completo)'),
            ('Florencia z16,5 · de cerca', (1180, 640, 1660, 940), 'Árboles y farolas cerca de la cámara'),
            ('Florencia z15 · ciudad 3D', (180, 600, 660, 900), 'Parque lejano: copas lejanas')]
filas = []
for nombre, caja, sub in recortes:
    a, b = escena(nombre)
    ia = Image.open(a['archivo']).convert('RGB').crop(caja)
    ib = Image.open(b['archivo']).convert('RGB').crop(caja)
    dif = ImageChops.difference(ia, ib)
    media = float(np.asarray(dif).mean())
    dif = dif.point(lambda v: min(255, v * 4))
    fila = Image.new('RGB', (1920, 600), (244, 239, 230))
    for i, (im, et) in enumerate([(ia, 'Antes'), (ib, 'Después'), (dif, f'Diferencia ×4 (media {media:.2f}/255)')]):
        g = im.resize((640, 400), Image.NEAREST)
        rotulo(g, et, 8, 8, 16)
        fila.paste(g, (i * 640, 0))
    d = ImageDraw.Draw(fila)
    d.text((14, 410), f'{nombre} · {sub}', fill=(30, 26, 22), font=fuente(20, True))
    filas.append(fila.crop((0, 0, 1920, 445)))
hoja = apilar([cabecera(1920, 'Rendimiento 3D · detalle a 2× (píxeles reales del vídeo)',
                        'Recortes de 480 × 300 px del fotograma de 1920 × 1080 ampliados al doble; la diferencia, multiplicada por cuatro.')] + filas)
hoja.save(os.path.join(IMG, 'rendimiento-3d-detalle.jpg'), quality=88)

# ── 3. Piezas: primer plano (completo) y tamaño de mapa (completo | lejano) ─────────
partes = [cabecera(1920, 'Piezas del catálogo · primer plano antes y después de fundirlas (detalle completo)',
                   'Las ocho con más triángulos. Arriba, antes (?r3d=0); abajo, después: mismas mallas, de 663 a 23 llamadas en la más cara.')]
for et in ['antes-ab', 'despues-ab']:
    partes.append(Image.open(os.path.join(TMP, f'{et}-piezas-cerca.png')).convert('RGB'))
partes.append(cabecera(1920, 'Las mismas a tamaño de mapa (150 px): detalle completo | detalle lejano, por parejas',
                       'Lo que dibuja el mapa por debajo de 180 px de largo (con histéresis hasta 230 px).'))
m = Image.open(os.path.join(TMP, 'despues-ab-piezas-mapa.png')).convert('RGB')
partes.append(m.resize((m.width * 2, m.height * 2), Image.NEAREST))
apilar(partes).save(os.path.join(IMG, 'rendimiento-3d-piezas.jpg'), quality=86)
print('docs/img/rendimiento-3d-escenas.jpg, -detalle.jpg, -piezas.jpg')
