#!/usr/bin/env python3
"""Texturas de detalle del suelo para los estilos foto (servidor/cobertura-teselas.mjs).

Baja de Poly Haven (CC0) el color 1K de texturas AÉREAS (fotografiadas desde dron, con su tamaño real en metros),
lo pasa a luminancia, quita la baja frecuencia (paso alto: solo el grano, nunca el tono, que manda la foto EOX) y lo
guarda como int8 comprimido en servidor/datos/texturas-suelo/<nombre>.bin (512 × 512, ~150 KB cada una).
Uso: python3 scripts/cobertura/preparar-texturas.py   (idempotente; solo baja lo que falta).
"""
import io, json, os, sys, urllib.request, zlib
import numpy as np
from PIL import Image, ImageFilter

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SALIDA = os.path.join(RAIZ, 'servidor', 'datos', 'texturas-suelo')
# nombre de Poly Haven -> tamaño real que cubre la textura en metros (de la ficha de Poly Haven, «dimensions» en mm)
TEXTURAS = ['aerial_grass_rock', 'aerial_ground_rock', 'dirt_aerial_02', 'aerial_asphalt_01', 'aerial_sand',
            'aerial_rocks_02', 'aerial_mud_1']
N = 512
UA = {'User-Agent': 'ElectricEye (texturas de suelo; cache local)'}
abrir = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60)

def main():
    os.makedirs(SALIDA, exist_ok=True)
    fichas = json.load(abrir('https://api.polyhaven.com/assets?t=textures'))
    meta = {}
    for t in TEXTURAS:
        metros = round(fichas[t]['dimensions'][0] / 1000, 1)
        meta[t] = {'metros': metros, 'fuente': f'https://polyhaven.com/a/{t}', 'licencia': 'CC0'}
        dest = os.path.join(SALIDA, f'{t}.bin')
        if os.path.exists(dest):
            continue
        url = json.load(abrir(f'https://api.polyhaven.com/files/{t}'))['Diffuse']['1k']['jpg']['url']
        img = Image.open(io.BytesIO(abrir(url).read())).convert('L').resize((N, N), Image.LANCZOS)
        a = np.asarray(img, dtype=np.float32)
        # paso alto: resta el desenfoque grande (con envoltura, la textura es repetible)
        grande = np.tile(a, (3, 3))
        b = np.asarray(Image.fromarray(grande.astype(np.uint8)).filter(ImageFilter.GaussianBlur(N / 16)), dtype=np.float32)[N:2 * N, N:2 * N]
        h = a - b
        h = h / (np.percentile(np.abs(h), 99) + 1e-6)  # el 99 % en [-1, 1]
        q = np.clip(np.round(h * 100), -127, 127).astype(np.int8)
        open(dest, 'wb').write(zlib.compress(q.tobytes(), 9))
        print('ok', t, metros, 'm')
    json.dump(meta, open(os.path.join(SALIDA, 'texturas.json'), 'w'), indent=1, ensure_ascii=False)

if __name__ == '__main__':
    sys.exit(main())
