#!/usr/bin/env python3
"""Textura real de la Tierra para el estilo «Hiperreal» (docs/MAPA-HIPERREAL.md). Datos pesados FUERA del repositorio:
en $EE_DATOS_GRANDES/hiperreal (por defecto /tmp/claude-0/datos-grandes/hiperreal), servidos en /hiperreal/{z}/{x}/{y}.webp
por el servidor local (servidor/iniciar.mjs) y por Vite (vite.config.ts). Nunca en dist/ ni en git.

  · Zoom 0–5: Natural Earth II (Tom Patterson, dominio público), NE2_50M_SR_W (10 800 × 5 400 px, relieve sombreado con
    cobertura del suelo). Natural Earth III (shadedrelief.com) era la preferida, pero su web está tras un muro de
    Cloudflare que no deja descargar sin navegador; NE II es del mismo autor, misma licencia y misma paleta natural.
  · Zoom 6–9: EOX Sentinel-2 cloudless 2016 (s2cloudless_3857, CC BY 4.0: «Sentinel-2 cloudless – https://s2maps.eu by
    EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)»). Solo la versión 2016: las de 2018–2025 no
    tienen licencia libre para uso comercial. Se bajan por zonas (--zona) y quedan en disco: el render no depende de la red.
  · LUT 3D (scripts/hiperreal/hiperreal.cube, 33³, generada aquí) que lleva las dos fuentes a una paleta común: verdes
    algo apagados y cálidos, desiertos ocre, agua azul profunda; así no se nota el salto de fuente entre z5 y z6.

Uso:
  python3 scripts/hiperreal/preparar-textura.py base               # NE II, z0–5 (~1 400 teselas)
  python3 scripts/hiperreal/preparar-textura.py eox oeste,sur,este,norte z0 z1   # EOX 2016 en esa caja
  python3 scripts/hiperreal/preparar-textura.py lut                # solo reescribe hiperreal.cube
Deterministas: la misma entrada da los mismos bytes (WebP sin pérdida de calidad variable: quality fija, method fijo).
"""
import io
import math
import os
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
RAIZ = Path(__file__).resolve().parents[2]
DATOS = Path(os.environ.get('EE_DATOS_GRANDES', '/tmp/claude-0/datos-grandes')) / 'hiperreal'
NE2 = DATOS / 'fuentes' / 'NE2_50M_SR_W' / 'NE2_50M_SR_W.tif'
NE2_URL = 'https://naciscdn.org/naturalearth/50m/raster/NE2_50M_SR_W.zip'
EOX_URL = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'
CUBO = RAIZ / 'scripts' / 'hiperreal' / 'hiperreal.cube'
N = 33  # lado de la LUT


def grado(rgb):
    """Gradación a la paleta hiperreal (entrada y salida sRGB 0–1, arrays [..., 3])."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
    # Agua: azul dominante (NE II pinta el mar azul grisáceo claro; EOX, azul oscuro) → azul profundo uniforme, con algo
    # de la luz original para que las plataformas someras se lean más claras.
    agua = np.clip((b - np.maximum(r, g) - 0.015) * 12, 0, 1)
    hondo = np.stack([0.055 + 0.16 * luma, 0.16 + 0.26 * luma, 0.27 + 0.32 * luma], -1)
    # Tierra: saturación −15 %, curva en S suave, sombras con un punto frío y luces cálidas.
    sat = 0.85
    x = luma[..., None] + (rgb - luma[..., None]) * sat
    x = np.clip(x, 0, 1)
    s = x * x * (3 - 2 * x)
    x = x * 0.72 + s * 0.28
    calido = np.array([1.035, 1.0, 0.94])
    frio = np.array([0.97, 1.0, 1.05])
    k = np.clip(luma, 0, 1)[..., None]
    x = x * (frio * (1 - k) + calido * k)
    x = 0.025 + x * 0.955  # negros levantados (look de cine, sin negro puro)
    out = x * (1 - agua[..., None]) + hondo * agua[..., None]
    return np.clip(out, 0, 1)


def hacer_cubo():
    t = np.linspace(0, 1, N)
    b, g, r = np.meshgrid(t, t, t, indexing='ij')  # .cube: r varía más rápido
    c = grado(np.stack([r, g, b], -1)).reshape(-1, 3)
    CUBO.write_text('TITLE "Electric Eye hiperreal"\nLUT_3D_SIZE %d\n' % N + ''.join('%.6f %.6f %.6f\n' % tuple(v) for v in c))
    return c.reshape(N, N, N, 3)  # [b][g][r]


def leer_cubo():
    if not CUBO.exists():
        return hacer_cubo()
    filas = [l for l in CUBO.read_text().splitlines() if l and l[0] in '0123456789.']
    return np.array([[float(v) for v in l.split()] for l in filas]).reshape(N, N, N, 3)


def aplicar(img, cubo):
    """LUT 3D con interpolación trilineal (uint8 RGB → uint8 RGB)."""
    a = img.astype(np.float32) / 255 * (N - 1)
    i0 = np.floor(a).astype(np.int32).clip(0, N - 2)
    f = a - i0
    r0, g0, b0 = i0[..., 0], i0[..., 1], i0[..., 2]
    fr, fg, fb = f[..., 0:1], f[..., 1:2], f[..., 2:3]
    def C(db, dg, dr):
        return cubo[b0 + db, g0 + dg, r0 + dr]
    c00 = C(0, 0, 0) * (1 - fr) + C(0, 0, 1) * fr
    c01 = C(0, 1, 0) * (1 - fr) + C(0, 1, 1) * fr
    c10 = C(1, 0, 0) * (1 - fr) + C(1, 0, 1) * fr
    c11 = C(1, 1, 0) * (1 - fr) + C(1, 1, 1) * fr
    c0 = c00 * (1 - fg) + c01 * fg
    c1 = c10 * (1 - fg) + c11 * fg
    return np.clip((c0 * (1 - fb) + c1 * fb) * 255 + 0.5, 0, 255).astype(np.uint8)


def guardar(arr, z, x, y):
    p = DATOS / str(z) / str(x)
    p.mkdir(parents=True, exist_ok=True)
    Image.fromarray(arr).save(p / f'{y}.webp', 'WEBP', quality=86, method=4)


def base(zmax=5):
    if not NE2.exists():
        z = DATOS / 'fuentes' / 'ne2.zip'
        z.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(NE2_URL, z)
        import zipfile
        zipfile.ZipFile(z).extractall(z.parent)
    src = np.asarray(Image.open(NE2).convert('RGB'))
    H, W = src.shape[:2]
    cubo = leer_cubo()
    for z in range(zmax + 1):
        n = 2 ** z
        for x in range(n):
            for y in range(n):
                px = (np.arange(256) + 0.5) / 256
                lon = (x + px) / n * 360 - 180
                lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (y + px) / n))))
                fx = (lon + 180) / 360 * W - 0.5
                fy = (90 - lat) / 180 * H - 0.5
                X, Y = np.meshgrid(fx, fy)
                x0 = np.floor(X).astype(int)
                y0 = np.floor(Y).astype(int)
                ax = (X - x0)[..., None]
                ay = (Y - y0)[..., None]
                x0c, x1c = x0 % W, (x0 + 1) % W
                y0c, y1c = y0.clip(0, H - 1), (y0 + 1).clip(0, H - 1)
                s = lambda yy, xx: src[yy, xx].astype(np.float32)
                v = (s(y0c, x0c) * (1 - ax) + s(y0c, x1c) * ax) * (1 - ay) + (s(y1c, x0c) * (1 - ax) + s(y1c, x1c) * ax) * ay
                guardar(aplicar(v.clip(0, 255).astype(np.uint8), cubo), z, x, y)
        print(f'z{z}: {n * n} teselas', flush=True)


def tesela(lon, lat, z):
    n = 2 ** z
    x = int((lon + 180) / 360 * n)
    y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    return min(max(x, 0), n - 1), min(max(y, 0), n - 1)


def eox(caja, z0, z1):
    oeste, sur, este, norte = caja
    cubo = leer_cubo()
    for z in range(z0, z1 + 1):
        xa, ya = tesela(oeste, norte, z)
        xb, yb = tesela(este, sur, z)
        hechas = 0
        for x in range(xa, xb + 1):
            for y in range(ya, yb + 1):
                if (DATOS / str(z) / str(x) / f'{y}.webp').exists():
                    continue
                req = urllib.request.Request(EOX_URL.format(z=z, x=x, y=y), headers={'User-Agent': 'ElectricEye/1 (mapa hiperreal)'})
                datos = urllib.request.urlopen(req, timeout=60).read()
                arr = np.asarray(Image.open(io.BytesIO(datos)).convert('RGB'))
                guardar(aplicar(arr, cubo), z, x, y)
                hechas += 1
        print(f'z{z}: {hechas} teselas EOX nuevas', flush=True)


if __name__ == '__main__':
    modo = sys.argv[1] if len(sys.argv) > 1 else 'base'
    if modo == 'lut':
        hacer_cubo()
    elif modo == 'base':
        hacer_cubo()
        base()
    elif modo == 'eox':
        eox([float(v) for v in sys.argv[2].split(',')], int(sys.argv[3]), int(sys.argv[4]))
