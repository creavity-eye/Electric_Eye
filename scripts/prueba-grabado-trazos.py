#!/usr/bin/env python3
"""Prueba del relieve grabado a escala de continente (encargo estilos-z6, 16-11; sin red y sin navegador).

El barrido de los 16 estilos dio en el grabado de Cusco a z6 una trama de 0,35: las normales eran 8 rejillas rectas de
periodo fijo, alineadas de fila en fila, y a z7 (el «z6» de un vídeo a 1080) la tesela z5 salía ampliada ×4 (comas de
9 px repetidas como un sello). Referente real: «Lago Titicaca», R. E. Baluarte sobre Raimondi, 1893 (Library of Congress,
gdcwdl.wdl_15667): normales finas por la línea de máxima pendiente, filas desfasadas, trama 0,12–0,27 a su escala.

1. Las teselas llegan a z6 (relieve/grabado/6 y `maxzoom: 6` en src/estilos.ts).
2. El fotograma del barrido a z6 (MapLibre z7: tesela z6 ×2) emulado con las teselas del repositorio, en los Andes de Cusco
   y en los Alpes de Chamonix: trama ≤ 0,2 (detector_bache.periodicidad; el real de 1893, 0,12–0,27; antes, 0,57).
3. El generador (scripts/generar-grabado.py) sobre un relieve sintético: los trazos siguen la pendiente (orientación de la
   tinta frente a la de la ladera), la tesela no tiene trama y casa con la de al lado (sin costura).
Con el código anterior fallan 1 y 2 (no había z6; la z5 ampliada daba 0,57) y 3 (rejillas: trama > 0,2).
"""
import importlib.util
import math
import os
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

R = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(R / 'execution'))
from detector_bache import periodicidad  # noqa: E402

PAPEL = np.array([236, 226, 203], np.float32)
TINTA = np.array([74, 48, 28], np.float32)
fallos = 0


def ok(cond, msg):
    global fallos
    fallos += not cond
    print(f"{'BIEN' if cond else 'MAL '} {msg}")


def fotograma(nivel, lon, lat, zoom, ruta):
    """Fotograma de 960×540 CSS a ese zoom con las teselas `nivel` del grabado (512 px por tesela) sobre el papel."""
    s = 2 ** (zoom - nivel - 1)  # CSS px por px de la tesela de 512
    W = 512 * 2 ** nivel * s
    cx = (lon + 180) / 360 * W
    cy = (1 - math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) / math.pi) / 2 * W
    x0, y0 = int(round(cx - 480)), int(round(cy - 270))
    T = int(round(512 * s))
    out = np.tile(PAPEL, (540, 960, 1))
    hay = 0
    for tx in range(x0 // T, (x0 + 960) // T + 1):
        for ty in range(y0 // T, (y0 + 540) // T + 1):
            f = R / 'relieve' / 'grabado' / str(nivel) / str(tx) / f'{ty}.webp'
            if not f.exists():
                continue
            hay += 1
            im = Image.open(f).convert('RGBA')
            if T != 512:
                im = im.resize((T, T), Image.BILINEAR)
            a = np.asarray(im, np.float32)[..., 3:] / 255
            X0, Y0 = tx * T - x0, ty * T - y0
            xs, ys, xe, ye = max(0, X0), max(0, Y0), min(960, X0 + T), min(540, Y0 + T)
            if xe > xs and ye > ys:
                al = a[ys - Y0:ye - Y0, xs - X0:xe - X0]
                out[ys:ye, xs:xe] = out[ys:ye, xs:xe] * (1 - al) + TINTA * al
    Image.fromarray(out.clip(0, 255).astype(np.uint8)).save(ruta, quality=92)
    return hay


# 1. Teselas hasta z6 y fuente con maxzoom 6.
estilos = (R / 'src' / 'estilos.ts').read_text()
m = re.search(r"'img-grabado':.*?maxzoom:\s*(\d+)", estilos, re.S)
ok(m and int(m.group(1)) >= 6, f"src/estilos.ts: img-grabado con maxzoom {m.group(1) if m else '?'} (≥ 6)")
z6 = R / 'relieve' / 'grabado' / '6'
n6 = sum(1 for _ in z6.rglob('*.webp')) if z6.exists() else 0
ok(n6 > 1000, f'relieve/grabado/6: {n6} teselas (las montañas del mundo; > 1000)')

# 2. El fotograma del barrido a z6 (MapLibre z7) con las teselas del repositorio.
tmp = R / '.tmp'
tmp.mkdir(exist_ok=True)
nivel = 6 if n6 else 5
for nombre, lon, lat in (('cusco', -71.967, -13.532), ('chamonix', 6.869, 45.923)):
    ruta = tmp / f'prueba-grabado-{nombre}.jpg'
    hay = fotograma(nivel, lon, lat, 7, ruta)
    t = periodicidad(str(ruta))
    ok(hay and t <= 0.2, f'{nombre} a z7 con las teselas z{nivel}: trama {t} (≤ 0,2; grabado real de 1893 0,12–0,27)')

# 3. El generador sobre un relieve sintético (sin red): cordilleras con valles en coordenadas globales.
spec = importlib.util.spec_from_file_location('grabado', R / 'scripts' / 'generar-grabado.py')
g = importlib.util.module_from_spec(spec)
argv = sys.argv
sys.argv = ['generar-grabado.py', '--destino=' + str(tmp / 'grabado-prueba')]
spec.loader.exec_module(g)
sys.argv = argv


def sintetico(z, x, y, reintento=True):
    j, i = np.meshgrid(x * 256 + np.arange(256), y * 256 + np.arange(256))
    # Cordilleras de ~2–4 km sobre una meseta, con laderas de 60–140 px (a z6, ~1,2 km por px: como los Andes).
    u, v = j * 2 * math.pi / 140, i * 2 * math.pi / 140
    e = (800 + 1500 * (1 + np.sin(u * 0.9 + 0.6 * np.sin(v * 0.7)) * np.cos(v * 0.55)) + 900 * np.sin(u * 1.7 + np.sin(v * 1.1) * 1.4) ** 2
         + 500 * np.sin(v * 2.3 + u * 0.8) ** 2)
    return e.astype(np.float32)


g.elevacion = sintetico
Z, X, Y = 5, 9, 17  # tesela de los Andes (la elevación es sintética: solo importa la latitud)
a = g.grabar(Z, X, Y)[..., 3].astype(np.float32) / 255  # tesela con la elevación sintética del nivel Z + 1
b = g.grabar(Z, X + 1, Y)
b = b[..., 3].astype(np.float32) / 255 if b is not None else np.zeros_like(a)
# Orientación: la tinta (sin la aguada) va a lo largo de la pendiente. Tensor de estructura de la tinta: su gradiente es
# perpendicular a los trazos, o sea, a lo largo de la curva de nivel: |cos| con el gradiente de la elevación ~ 0.
e = gaussian_filter(np.block([[sintetico(Z + 1, 2 * X + dx, 2 * Y + dy) for dx in (0, 1)] for dy in (0, 1)]), 8)
ey, ex = np.gradient(e)
ty, tx = np.gradient(gaussian_filter(a, 0.7))
Jxx, Jyy, Jxy = (gaussian_filter(q, 3) for q in (tx * tx, ty * ty, tx * ty))
ang_t = 0.5 * np.arctan2(2 * Jxy, Jxx - Jyy)  # dirección dominante del gradiente de la tinta
ang_e = np.arctan2(ey, ex)
fuerza = np.hypot(Jxx - Jyy, 2 * Jxy) / (Jxx + Jyy + 1e-9)
sel = (fuerza > 0.3) & (a > 0.05) & (np.hypot(ex, ey) > np.percentile(np.hypot(ex, ey), 40))
alinea = float(np.median(np.abs(np.cos(ang_t[sel] - ang_e[sel])))) if sel.any() else 1.0
ok(alinea < 0.45, f'los trazos bajan por la pendiente: |cos(gradiente de la tinta, gradiente del relieve)| mediana {alinea:.2f} (< 0,45)')
lam = np.tile(PAPEL, (512, 1024, 1))
lam = lam * (1 - np.concatenate([a, b], 1)[..., None]) + TINTA * np.concatenate([a, b], 1)[..., None]
Image.fromarray(lam.clip(0, 255).astype(np.uint8)).save(tmp / 'prueba-grabado-sintetico.jpg', quality=92)
t = periodicidad(str(tmp / 'prueba-grabado-sintetico.jpg'))
ok(t <= 0.2, f'relieve sintético: trama {t} (≤ 0,2; las rejillas de antes daban > 0,3)')
costura = float(np.abs(a[:, -1] - b[:, 0]).mean())
dentro = float(np.abs(a[:, -2] - a[:, -1]).mean())
ok(costura <= dentro * 1.5 + 0.01, f'sin costura entre teselas: salto en el borde {costura:.3f} frente a {dentro:.3f} dentro')
print('TODO BIEN: grabado con normales por la pendiente y sin sello' if not fallos else f'{fallos} fallos')
sys.exit(1 if fallos else 0)
