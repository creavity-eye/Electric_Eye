#!/usr/bin/env python3
"""Crítico de vídeo (execution/critico_video.py), criterio ESCALA (12-11): una nube clara que SALE del cuadro por abajo
mientras el cohete sigue igual no es un salto de escala (falso ESCALA ×2,6 en t7,5 del reel Necoclí → ISS), y un cohete
que crece ×3 en medio del cuadro sí lo es. Fotogramas sintéticos; uso en la puerta.
Y QUEMADO (12-11): el fotograma t27 de antes se marca, el de después y los referentes de AI Telly no."""
import json, subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
R = Path(__file__).resolve().parents[2]
W, H = 384, 216


def cuadro(ruta, cohete_h, nube_y):
    im = Image.new('RGB', (W, H), (52, 78, 44))
    d = ImageDraw.Draw(im)
    # Suelo con algo de textura para que no sea VACIO.
    rng = np.random.default_rng(1)
    for _ in range(400):
        x, y = rng.integers(0, W), rng.integers(0, H)
        d.point((int(x), int(y)), fill=(70, 96, 58))
    cx, cy = W // 2, H // 2
    d.rectangle([cx - 4, cy - cohete_h // 2, cx + 4, cy + cohete_h // 2], fill=(240, 240, 238))
    if nube_y is not None:
        d.ellipse([cx - 60, nube_y - 25, cx + 60, nube_y + 25], fill=(236, 236, 232))
    im.save(ruta)


def informe(fotogramas):
    with tempfile.TemporaryDirectory() as d:
        fotos = []
        for i, (h, ny) in enumerate(fotogramas):
            nombre = f't{i:03d}.png'
            cuadro(Path(d) / nombre, h, ny)
            fotos.append({'t': i * 0.5, 'archivo': nombre, 'cajas': []})
        (Path(d) / 'fotos.json').write_text(json.dumps({'proyecto': 'sintetico.json', 'fps': 2, 'fotos': fotos, 'ancho': W, 'alto': H, 'anchoCajas': 1080}))
        r = subprocess.run([sys.executable, str(R / 'execution' / 'critico_video.py'), d], capture_output=True, text=True)
        if not (Path(d) / 'informe.md').exists(): print(r.stdout[-600:], r.stderr[-1200:])
        return (Path(d) / 'informe.md').read_text()


fallos = 0
# 1) La nube sale por abajo (de entera a medio fuera y a fuera), el cohete igual: sin ESCALA.
sale = informe([(40, 150), (40, 190), (40, 215), (40, None), (40, None)])
if 'ESCALA' in sale:
    fallos += 1; print('MAL: una nube que sale del cuadro se marca como salto de escala')
# 2) El cohete crece ×3 en medio del cuadro (sin nube): ESCALA.
crece = informe([(30, None), (30, None), (90, None), (90, None), (90, None)])
if 'ESCALA' not in crece:
    fallos += 1; print('MAL: un cohete que crece ×3 de golpe no se marca')
# 3) Las dos cosas a la vez: la nube sale Y el cohete crece ×3: ESCALA (la nube no tapa el salto real).
ambas = informe([(30, 180), (30, 200), (90, 215), (90, None), (90, None)])
if 'ESCALA' not in ambas:
    fallos += 1; print('MAL: con una nube saliendo, el salto real del cohete se pierde')
# 4) Motas claras (tejados del pueblo) que desaparecen al moverse la cámara, cohete igual: sin ESCALA (t7,5, 12-11).
def motas(ruta, n):
    im = Image.open(ruta); d = ImageDraw.Draw(im); rng = np.random.default_rng(7)
    for _ in range(n):
        x, y = int(rng.integers(20, W - 20)), int(rng.integers(20, H - 20))
        d.rectangle([x, y, x + 3, y + 3], fill=(245, 245, 240))
    im.save(ruta)
with tempfile.TemporaryDirectory() as d:
    fotos = []
    for i, n in enumerate([60, 60, 0, 0]):
        nombre = f't{i:03d}.png'; cuadro(Path(d) / nombre, 60, None); motas(Path(d) / nombre, n)
        fotos.append({'t': i * 0.5, 'archivo': nombre, 'cajas': []})
    (Path(d) / 'fotos.json').write_text(json.dumps({'proyecto': 'sintetico.json', 'fps': 2, 'fotos': fotos}))
    subprocess.run([sys.executable, str(R / 'execution' / 'critico_video.py'), d], capture_output=True)
    if 'ESCALA' in (Path(d) / 'informe.md').read_text():
        fallos += 1; print('MAL: unas motas claras del fondo que desaparecen se marcan como salto de escala')
# 5) Una nube blanca que solo se oscurece un poco (lum 0,88 → 0,81), mismo tamaño: sin ESCALA (9:16 t33,5, 12-11).
with tempfile.TemporaryDirectory() as d:
    fotos = []
    for i, g in enumerate([225, 225, 207, 207]):
        nombre = f't{i:03d}.png'; cuadro(Path(d) / nombre, 60, None)
        im = Image.open(Path(d) / nombre); ImageDraw.Draw(im).ellipse([60, 130, 100, 160], fill=(g, g, g - 3)); im.save(Path(d) / nombre)
        fotos.append({'t': i * 0.5, 'archivo': nombre, 'cajas': []})
    (Path(d) / 'fotos.json').write_text(json.dumps({'proyecto': 'sintetico.json', 'fps': 2, 'fotos': fotos}))
    subprocess.run([sys.executable, str(R / 'execution' / 'critico_video.py'), d], capture_output=True)
    if 'ESCALA' in (Path(d) / 'informe.md').read_text():
        fallos += 1; print('MAL: una nube que solo se oscurece un poco se marca como salto de escala')
# 6) MAR (12-11, queja del usuario «el mar, ya llevas 2 días con el mar y nada»): el fotograma real de antes del reel
#    Necoclí → ISS (t = 27 s: golfo pardo casi negro con un rectángulo claro de teselas) da MAR alto; el mismo plano después
#    del arreglo, una foto Sentinel-2 del golfo y la lámina regional sana del Caribe (océano hondo azul marino) no.
CAL = R / 'scripts' / 'critico' / 'calibracion'
def mar(nombre):
    with tempfile.TemporaryDirectory() as d:
        Image.open(CAL / nombre).convert('RGB').save(Path(d) / 't000.png')
        (Path(d) / 'fotos.json').write_text(json.dumps({'proyecto': 'mar.json', 'fps': 1, 'fotos': [{'t': 0, 'archivo': 't000.png', 'cajas': []}],
                                                       'ancho': 960, 'alto': 540}))
        subprocess.run([sys.executable, str(R / 'execution' / 'critico_video.py'), d], capture_output=True)
        return (Path(d) / 'informe.md').read_text()
antes = mar('mar-antes-t27.jpg')
if 'casi negra' not in antes or 'bloque rectangular' not in antes:
    fallos += 1; print('MAL: el golfo casi negro con un rectángulo de teselas (reel t27, antes) no da los dos MAR')
# mar-relevo-t38: relevo de la órbita (13-11), Caribe hondo azul marino (R/B 0,41–0,45) con el mar lejano en bruma (0,9).
for sano in ('mar-despues-t27.jpg', 'mar-referente-s2.jpg', 'sano-region.jpg', 'mar-relevo-t38.jpg'):
    if (CAL / sano).exists() and '| MAR |' in mar(sano):
        fallos += 1; print(f'MAL: {sano} (agua sana) da MAR')
# 6b) 17-11, juez del PC sobre el MP4 (render 1129, t10): sin `cajas`, el borde de la ficha «120 m» sobre el mar daba MAR
#     «bloque rectangular» (recta 0,15, salto 0,13). La placa de texto se reconoce sola (placas_sin_caja); una costura
#     real en el agua del MISMO fotograma (un rectángulo ×1,6 de luz lejos de la placa) sigue cayendo.
if 'bloque rectangular' in mar('mar-placa-pc-t10.jpg'):
    fallos += 1; print('MAL: la ficha de texto sobre el mar (PC t10, sin cajas) se toma por una costura de teselas')
_cos = np.asarray(Image.open(CAL / 'mar-placa-pc-t10.jpg').convert('RGB'), float)
_cos[250:374, 560:664] = np.clip(_cos[250:374, 560:664] * 1.6, 0, 255)
Image.fromarray(_cos.astype(np.uint8)).save(CAL / '_costura-tmp.png')
try:
    if 'bloque rectangular' not in mar('_costura-tmp.png'):
        fallos += 1; print('MAL: una costura real en el agua junto a la ficha ya no se caza')
finally:
    (CAL / '_costura-tmp.png').unlink()
# 5b) ENCUADRE (12-11, t26): manchas claras del horizonte repartidas por la franja de arriba no se «salen del cuadro»;
# un cohete claro que toca el borde de arriba, sí.
def encuadre(dibujo):
    with tempfile.TemporaryDirectory() as d:
        fotos = []
        for i in range(3):
            nombre = f't{i:03d}.png'; cuadro(Path(d) / nombre, 40, None)
            im = Image.open(Path(d) / nombre); dibujo(ImageDraw.Draw(im)); im.save(Path(d) / nombre)
            fotos.append({'t': i * 0.5, 'archivo': nombre, 'cajas': []})
        (Path(d) / 'fotos.json').write_text(json.dumps({'proyecto': 'sintetico.json', 'fps': 2, 'fotos': fotos}))
        subprocess.run([sys.executable, str(R / 'execution' / 'critico_video.py'), d], capture_output=True)
        return 'ENCUADRE' in (Path(d) / 'informe.md').read_text()
def bruma(dr):
    for x in range(70, 300, 23):
        dr.rectangle([x, 0, x + 9, 6], fill=(222, 220, 205))
if encuadre(bruma):
    fallos += 1; print('MAL: manchas claras del horizonte en la franja de arriba se marcan como ENCUADRE')
if not encuadre(lambda dr: dr.rectangle([172, 0, 212, 50], fill=(240, 240, 238))):
    fallos += 1; print('MAL: un cohete que se sale por arriba no se marca ENCUADRE')
# 5d) Estela que entra por el borde (13-11, 9:16 t20): un penacho naranja cortado por el lado izquierdo no es un cohete que
# se sale; el cohete blanco que toca el borde de arriba sí (caso 5b).
if encuadre(lambda dr: dr.ellipse([-40, 104, 50, 136], fill=(250, 170, 60))):
    fallos += 1; print('MAL: una estela naranja que entra por el borde se marca ENCUADRE')
# 5e) Apagado de motores (13-11, 9:16 t17): el penacho desaparece y el cuerpo del cohete sigue igual: sin ESCALA.
with tempfile.TemporaryDirectory() as d:
    fotos = []
    for i, llama in enumerate([True, True, False, False]):
        nombre = f't{i:03d}.png'; cuadro(Path(d) / nombre, 40, None)
        if llama:
            im = Image.open(Path(d) / nombre); ImageDraw.Draw(im).ellipse([176, 130, 208, 200], fill=(250, 170, 60)); im.save(Path(d) / nombre)
        fotos.append({'t': i * 0.5, 'archivo': nombre, 'cajas': []})
    (Path(d) / 'fotos.json').write_text(json.dumps({'proyecto': 'sintetico.json', 'fps': 2, 'fotos': fotos}))
    subprocess.run([sys.executable, str(R / 'execution' / 'critico_video.py'), d], capture_output=True)
    if 'ESCALA' in (Path(d) / 'informe.md').read_text():
        fallos += 1; print('MAL: un apagado de motores (el penacho desaparece, el cohete igual) se marca como salto de escala')
# 5c) Rótulo sin caja (13-11, t10): las cifras blancas de una ficha sobre placa oscura que aparece no son un salto de escala.
def ficha(dr):
    dr.rectangle([250, 20, 370, 80], fill=(18, 16, 14))
    for x in range(258, 360, 16):
        dr.rectangle([x, 30, x + 9, 60], fill=(253, 253, 253))
with tempfile.TemporaryDirectory() as d:
    fotos = []
    for i, con in enumerate([False, False, True, True]):
        nombre = f't{i:03d}.png'; cuadro(Path(d) / nombre, 40, None)
        if con:
            im = Image.open(Path(d) / nombre); ficha(ImageDraw.Draw(im)); im.save(Path(d) / nombre)
        fotos.append({'t': i * 0.5, 'archivo': nombre, 'cajas': []})
    (Path(d) / 'fotos.json').write_text(json.dumps({'proyecto': 'sintetico.json', 'fps': 2, 'fotos': fotos}))
    subprocess.run([sys.executable, str(R / 'execution' / 'critico_video.py'), d], capture_output=True)
    if 'ESCALA' in (Path(d) / 'informe.md').read_text():
        fallos += 1; print('MAL: las cifras blancas de una ficha sin caja se marcan como salto de escala')
# 6) QUEMADO (queja del usuario 12-11, t27 del reel Necoclí → ISS: «está quemado, muy quemado»): el fotograma de main
# b2f1e05e se marca; el mismo fotograma tras el arreglo de color (wip/color-calido) no; y ningún plano aéreo de paisaje de
# AI Telly (los referentes con los que se midieron los umbrales) se marca.
sys.path.insert(0, str(R / 'execution'))
from critico_video import medir_quemado, hallazgos_quemado  # noqa: E402
CAL = R / 'scripts' / 'critico' / 'calibracion'
antes = medir_quemado(Image.open(CAL / 'quemado-antes-t27.jpg'))
despues = medir_quemado(Image.open(CAL / 'quemado-despues-t27.jpg'))
if not hallazgos_quemado(antes):
    fallos += 1; print(f'MAL: el fotograma quemado de antes (t27) no se marca: {antes}')
if hallazgos_quemado(despues):
    fallos += 1; print(f'MAL: el fotograma arreglado (t27) se marca QUEMADO: {hallazgos_quemado(despues)}')
for n in (11, 12, 13, 186, 187, 206, 207, 208, 209, 210, 469):
    h = hallazgos_quemado(medir_quemado(Image.open(R / 'docs' / 'referencias' / 'ai-telly' / f'f_{n:04d}.jpg')))
    if h:
        fallos += 1; print(f'MAL: el referente AI Telly f_{n:04d} se marca QUEMADO: {h}')
# 7) FANTASMA (23-12, three-movimiento): el desenfoque de movimiento de 3 vistas fijas daba COPIAS del sujeto en un barrido
# rápido. Fotos reales (torre y cohete del IFT-5, helicóptero de DVIDS) movidas con 3 vistas se marcan; las mismas con N
# adaptativo (src/obturador.ts) y las fotos quietas (la celosía de la torre incluida) no
# (scripts/critico/calibracion/fantasma/generar.py).
sys.path.insert(0, str(CAL / 'fantasma'))
from critico_video import medir_fantasma, hay_fantasma, gris  # noqa: E402
from generar import casos as casos_fantasma, mover as mover_fantasma  # noqa: E402
for nombre, im, malo in casos_fantasma():
    m = medir_fantasma(gris(np.asarray(im, dtype=np.float32) / 255))
    if hay_fantasma(m) != malo:
        fallos += 1; print(f'MAL: FANTASMA {"no marca" if malo else "marca"} «{nombre}»: {m}')
# Y en el crítico entero, con la caja del sujeto en fotos.json: un helicóptero en 3 vistas se marca; con N adaptativo no.
heli = Image.open(CAL / 'fantasma' / 'sano-helicoptero-dvids.png').convert('RGB')
for modo, debe in (('malo', True), ('bueno', False)):
    with tempfile.TemporaryDirectory() as d:
        fotos = []
        for i in range(3):
            fondo = Image.new('RGB', (640, 360), (140, 165, 200))
            fondo.paste(mover_fantasma(heli, 8, 0, modo), (180, 90))
            nombre = f't{i:03d}.png'; fondo.save(Path(d) / nombre)
            fotos.append({'t': float(i), 'archivo': nombre, 'cajas': [], 'sujetos': [{'texto': 'helicóptero', 'caja': [180 * 1080 / 640, 90 * 1080 / 640, 450 * 1080 / 640, 270 * 1080 / 640]}]})
        (Path(d) / 'fotos.json').write_text(json.dumps({'proyecto': 'sintetico.json', 'fps': 1, 'fotos': fotos, 'ancho': 640, 'alto': 360, 'anchoCajas': 1080}))
        subprocess.run([sys.executable, str(R / 'execution' / 'critico_video.py'), d], capture_output=True)
        if ('FANTASMA' in (Path(d) / 'informe.md').read_text()) != debe:
            fallos += 1; print(f'MAL: el crítico {"no marca" if debe else "marca"} FANTASMA en el helicóptero movido ({modo})')
print('crítico de vídeo (ESCALA con objetos que salen del cuadro; MAR; QUEMADO; FANTASMA): ' + ('BIEN' if not fallos else f'{fallos} fallos'))
sys.exit(1 if fallos else 0)
