#!/usr/bin/env python3
"""Lleva una foto de la ISS al encuadre de un fotograma EN PLANTA del mapa (encargo noche-luz-iss, 23-11).

«Lo encendido» de execution/medir_noche.py (> 0,25 y > 3 × la mediana del cuadro) depende del encuadre: ISS035-E-8056
tiene un 30 % de agua negra y su mediana es 0,18; el fotograma del barrido de Nueva York es casi todo ciudad (0,23–0,26).
Para comparar la luz con la foto en el MISMO suelo, esta herramienta:
  1. ajusta una semejanza (escala, giro, traslación) entre la foto y Web Mercator con los puntos de control de
     referencias/noche/georreferencia.json (mínimos cuadrados; da el residuo en px);
  2. remuestrea la foto (bilineal) en la rejilla del fotograma: centro lon, lat, zoom de MapLibre con teselas de 512 y
     tamaño del fotograma (el del cazador: 1920×1080 guardado a 960×540, --escala=2);
  3. recorta los dos (foto y fotograma) al mayor rectángulo centrado que la foto cubre entero y los guarda.
Uso:
  python3 execution/encuadre_iss.py FOTO_ISS FOTOGRAMA --centro=-73.985,40.748 --zoom=11 [--escala=2] --salida=DIR
Escribe DIR/iss-<foto>.png y DIR/nuestro-<fotograma>.png (mismo tamaño y suelo) y dice el recorte y los metros por píxel.
"""
import json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
PUNTOS = RAIZ / 'referencias/noche/georreferencia.json'


def mercator(lon, lat, z):
    n = 512 * 2 ** z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def semejanza(origen, destino):
    """w = a·z + b en complejos (sin espejo) por mínimos cuadrados; devuelve (a, b, residuo máximo en px)."""
    z = np.array([complex(*p) for p in origen]); w = np.array([complex(*p) for p in destino])
    A = np.stack([z, np.ones_like(z)], 1)
    (a, b), *_ = np.linalg.lstsq(A, w, rcond=None)
    return a, b, float(np.abs(A @ np.array([a, b]) - w).max())


def remuestrear(foto, x, y):
    """Bilineal de la foto (H, W, 3) en las coordenadas x, y; máscara de lo que cae dentro."""
    H, W = foto.shape[:2]
    dentro = (x >= 0) & (y >= 0) & (x <= W - 1) & (y <= H - 1)
    xc, yc = np.clip(x, 0, W - 1.001), np.clip(y, 0, H - 1.001)
    x0, y0 = np.floor(xc).astype(int), np.floor(yc).astype(int)
    tx, ty = (xc - x0)[..., None], (yc - y0)[..., None]
    f = foto.astype(np.float32)
    v = (f[y0, x0] * (1 - tx) + f[y0, x0 + 1] * tx) * (1 - ty) + (f[y0 + 1, x0] * (1 - tx) + f[y0 + 1, x0 + 1] * tx) * ty
    return v, dentro


def mayor_rectangulo(dentro):
    """Mayor rectángulo centrado (misma proporción libre) dentro de la máscara: crece por filas y columnas desde el centro."""
    H, W = dentro.shape
    cy, cx = H // 2, W // 2
    t, b, l, r = cy, cy + 1, cx, cx + 1
    crece = True
    while crece:
        crece = False
        for lado in ('t', 'b', 'l', 'r'):
            T, B, L, R = t - (lado == 't'), b + (lado == 'b'), l - (lado == 'l'), r + (lado == 'r')
            if T >= 0 and L >= 0 and B <= H and R <= W and dentro[T:B, L:R].all():
                t, b, l, r = T, B, L, R
                crece = True
    return t, b, l, r


def encuadrar(foto, fotograma, centro, zoom, escala=2, salida='.'):
    puntos = json.loads(PUNTOS.read_text(encoding='utf-8'))[Path(foto).name]
    im = np.asarray(Image.open(foto).convert('RGB'))
    if im.shape[1] != 960:
        raise SystemExit(f'{foto}: los puntos de control son de la foto de 960 px de ancho')
    a, b, res = semejanza([mercator(lon, lat, zoom) for _, _, lon, lat in puntos], [(x, y) for x, y, _, _ in puntos])
    nuestro = np.asarray(Image.open(fotograma).convert('RGB'))
    H, W = nuestro.shape[:2]
    X0, Y0 = mercator(*centro, zoom)
    jj, ii = np.mgrid[0:H, 0:W]
    Z = (X0 + (ii + 0.5 - W / 2) * escala) + 1j * (Y0 + (jj + 0.5 - H / 2) * escala)
    w = a * Z + b
    v, dentro = remuestrear(im, w.real - 0.5, w.imag - 0.5)
    t, bb, l, r = mayor_rectangulo(dentro)
    mpx = 40075016.686 * math.cos(math.radians(centro[1])) / (512 * 2 ** zoom) * escala
    Path(salida).mkdir(parents=True, exist_ok=True)
    ri = Path(salida) / f'iss-{Path(foto).stem}.png'
    rn = Path(salida) / f'nuestro-{Path(fotograma).stem}.png'
    Image.fromarray(np.clip(v[t:bb, l:r] + 0.5, 0, 255).astype(np.uint8)).save(ri)
    Image.fromarray(nuestro[t:bb, l:r]).save(rn)
    return {'iss': str(ri), 'nuestro': str(rn), 'recorte': [l, t, r, bb], 'mpx': round(mpx, 1),
            'escala_foto_mpx': round(mpx / escala / abs(a), 1), 'residuo_px': round(res, 1),
            'giro_grados': round(math.degrees(np.angle(a)), 1)}


def main(argv):
    pos = [x for x in argv if not x.startswith('--')]
    op = dict(x[2:].split('=', 1) for x in argv if x.startswith('--') and '=' in x)
    centro = tuple(float(v) for v in op['centro'].split(','))
    r = encuadrar(pos[0], pos[1], centro, float(op['zoom']), float(op.get('escala', 2)), op.get('salida', '.tmp/encuadre-iss'))
    print(json.dumps(r, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
