"""Texturas de la Tierra del viaje al espacio (public/espacio/), a partir de capas oficiales de la NASA.

Entradas (carpeta del primer argumento), bajadas de NASA GIBS por WMS (EPSG:4326, 2 mitades de 4096×4096):
  bm_{w,e}.jpg    BlueMarble_NextGeneration (Blue Marble NG, 2004)
  bk_{w,e}.png    VIIRS_Black_Marble (Black Marble 2016, luces nocturnas)
  wm_{w,e}.png    MODIS_Terra_L3_Land_Water_Mask (máscara de agua, para el brillo especular del océano)
  SNPP_{w,e}.jpg, NOAA_{w,e}.jpg  VIIRS Corrected Reflectance True Color de un día (nubes reales de esa fecha)
  ter/{x}_{y}.png AWS Terrain Tiles (Terrarium, z4: SRTM/GMTED/ETOPO1) para el relieve
Salidas (segundo argumento):
  tierra-color-8192.webp   color diurno
  tierra-relieve-4096.webp normal en espacio tangente (R este, G norte, B arriba), relieve ×EXAGERA
  tierra-aux-4096.webp     R nubes, G agua, B luces nocturnas
Uso: python3 -I scripts/espacio/texturas-tierra.py <entradas> public/espacio
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ENT, SAL = Path(sys.argv[1]), Path(sys.argv[2])
EXAGERA = 18.0


def mitades(nombre, modo):
    a = [np.asarray(Image.open(ENT / f'{nombre}_{l}').convert(modo)) for l in ('w', 'e')]
    return np.concatenate(a, axis=1)


def a_4096(arr):
    im = Image.fromarray(arr)
    return np.asarray(im.resize((4096, 2048), Image.LANCZOS))


# Color: 8192×4096 (las dos mitades de 4096×4096 cubren 180° cada una).
bm = np.concatenate([np.asarray(Image.open(ENT / f'bm_{l}.jpg').convert('RGB')) for l in ('w', 'e')], axis=1)
Image.fromarray(bm).save(SAL / 'tierra-color-8192.webp', quality=86, method=6)

# Luces: luminancia del Black Marble, con un gamma que deja ver pueblos sin quemar las ciudades.
bk = np.concatenate([np.asarray(Image.open(ENT / f'bk_{l}.png').convert('L')) for l in ('w', 'e')], axis=1)
luces = a_4096(bk).astype(np.float32) / 255
luces = np.clip((luces - 0.06) / 0.94, 0, 1) ** 1.1

# Agua: la máscara MODIS (agua = tonos azules/negros según la paleta de GIBS); se decide por el color de cada píxel.
wm = np.concatenate([np.asarray(Image.open(ENT / f'wm_{l}.png').convert('RGBA')) for l in ('w', 'e')], axis=1)
wm4 = a_4096(wm).astype(np.float32)
# Sin máscara fiable en algún píxel: el color del Blue Marble (océano: azul dominante y oscuro).
bm4 = a_4096(bm).astype(np.float32) / 255
agua_bm = ((bm4[..., 2] > bm4[..., 0] * 1.15) & (bm4.mean(-1) < 0.35)).astype(np.float32)
agua = agua_bm
if wm4[..., 3].mean() > 10:
    # En la paleta de GIBS la tierra sale transparente o de otro color: agua = píxel opaco y azulado.
    agua_wm = ((wm4[..., 3] > 128) & (wm4[..., 2] > wm4[..., 0] + 20)).astype(np.float32)
    if 0.55 < agua_wm.mean() < 0.8:
        agua = agua_wm
# Hielo antártico y ártico: blanco en el Blue Marble, nunca «agua» (sin brillo especular).
agua[bm4.mean(-1) > 0.55] = 0
print('fracción de agua', round(float(agua.mean()), 3))

# Nubes del día: brillo mínimo de canal por encima del suelo del Blue Marble; los huecos entre pasadas (negro) se
# rellenan con el otro satélite.
def nubes_de(sat):
    im = np.concatenate([np.asarray(Image.open(ENT / f'{sat}_{l}.jpg').convert('RGB')) for l in ('w', 'e')], axis=1)
    im = a_4096(im).astype(np.float32) / 255
    hueco = im.max(-1) < 0.02
    # Nube = blanca (poca saturación) y clara; así no cuentan la calima, el suelo seco ni el reflejo del Sol en el mar.
    sat = im.max(-1) - im.min(-1)
    m = im.min(-1) * np.clip(1 - (sat - 0.06) / 0.14, 0, 1)
    return m, hueco


m1, h1 = nubes_de('SNPP')
try:
    m2, h2 = nubes_de('NOAA')
    m = np.where(h1, m2, m1)
    hueco = h1 & h2
except FileNotFoundError:
    m, hueco = m1, h1
suelo = bm4.min(-1)
nubes = np.clip((m - np.maximum(suelo, 0.3) - 0.04) / 0.45, 0, 1)
nubes = np.where(hueco, 0, nubes) ** 0.9
print('cobertura de nubes', round(float(nubes.mean()), 3), 'huecos', round(float(hueco.mean()), 4))

aux = np.stack([nubes, agua, luces], -1)
Image.fromarray((aux * 255 + 0.5).astype(np.uint8)).save(SAL / 'tierra-aux-4096.webp', quality=88, method=6)

# Relieve: Terrarium z4 (Mercator, 4096×4096) → equirectangular 4096×2048; fuera de ±85,05° y en el mar, plano.
N = 16
merc = np.zeros((N * 256, N * 256), np.float32)
for x in range(N):
    for y in range(N):
        t = np.asarray(Image.open(ENT / 'ter' / f'{x}_{y}.png').convert('RGB')).astype(np.float32)
        merc[y * 256:(y + 1) * 256, x * 256:(x + 1) * 256] = t[..., 0] * 256 + t[..., 1] + t[..., 2] / 256 - 32768
H, W = 2048, 4096
lat = (0.5 - (np.arange(H) + 0.5) / H) * np.pi
yy = (0.5 - np.log(np.tan(np.pi / 4 + lat / 2)) / (2 * np.pi)) * merc.shape[0]
fil = np.clip(np.round(yy).astype(int), 0, merc.shape[0] - 1)
cols = np.clip(((np.arange(W) + 0.5) / W * merc.shape[1]).astype(int), 0, merc.shape[1] - 1)
alt = merc[fil][:, cols]
alt[np.abs(lat) > np.radians(85.0)] = 0
alt = np.maximum(alt, 0)
R = 6371000.0
dx = 2 * np.pi * R * np.maximum(np.cos(lat), 0.02)[:, None] / W
dy = np.pi * R / H
gx = (np.roll(alt, -1, 1) - np.roll(alt, 1, 1)) / (2 * dx)
gy = (np.roll(alt, 1, 0) - np.roll(alt, -1, 0)) / (2 * dy)  # norte = fila anterior
gy[0] = gy[-1] = 0
n = np.stack([-gx * EXAGERA, -gy * EXAGERA, np.ones_like(gx)], -1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)
Image.fromarray(((n * 0.5 + 0.5) * 255 + 0.5).astype(np.uint8)).save(SAL / 'tierra-relieve-4096.webp', quality=90, method=6)
for f in ('tierra-color-8192.webp', 'tierra-relieve-4096.webp', 'tierra-aux-4096.webp'):
    print(f, (SAL / f).stat().st_size // 1024, 'KB')
