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
4. (16-11, pulido) Densidad y tono contra el mismo grabado de 1893 (execution/medir_grabado.py, tinta normalizada entre
   papel y tinta, dentro del relieve): tinta media ≥ 0,25 y p75 del tono ≥ 0,38 en el fotograma de Cusco y de Chamonix
   (real 0,35 / 0,47; antes 0,21 / 0,31: «menos denso y más claro que el real»).
5. (16-11) Sin espigas: en el eje de las vaguadas (las curvas de nivel se cierran: divergencia de la bajada < −0,35 px⁻¹)
   el grabado de 1893 deja el fondo en blanco o con el río; los trazos de antes giraban al llegar al eje y seguían por él
   (nervadura oscura con las líneas en espiga: tinta del eje / tinta de ladera 0,68–0,82 en los Andes). Ahora el buril
   se levanta allí: ≤ 0,45 en una tesela real de Cusco (si su elevación está en la caché) y ≤ 0,3 en el relieve
   sintético (antes 0,35).
6. (17-11) Separación entre líneas contra el mismo grabado (execution/medir_grabado.py: sep = mediana de la distancia entre
   una línea y su vecina; sep_media = con el papel suelto entre filas; gruesos = trazos fundidos en manchas): sep ≤ 5,5 px,
   sep_media ≤ 9 px y gruesos ≤ 0,18 en Cusco y Chamonix (real 4,75 / 7,4 / 0,14; antes 5,8–6,3 / 9,5–11,7 / 0,20). Las
   filas entre curvas de nivel dejaban la separación al azar de la rejilla; ahora líneas igualmente espaciadas (Jobard–Lefer).
   Y sin costura: en el relieve sintético, lo que la tesela de la izquierda graba en su margen derecho (24 px) es lo que
   graba la de la derecha en su borde (≥ 97 % de la tinta coincide): las semillas y sus rondas son globales.
7. (29-11, encargo mapas-z17-grabado) Líneas como las del real: separación entre 4 y 4,85 px (real 4,75; antes 5,0), trazos
   fundidos ≤ 0,15 (real 0,14; antes 0,16–0,165) y líneas largas: siguiéndolas por su dirección, largo mediano ≥ 20 px y
   medio ≥ 27 px (real 23 / 33,5; antes 16,5–17 / 22–23,5: se cortaban en guiones al acercarse a otra), sin perder el papel
   suelto (≤ 0,2; real 0,08) ni la coherencia (≥ 0,45; real 0,54). Con el generador anterior fallan la separación, los
   fundidos y el largo en Cusco y en Chamonix.
8. (21-12, encargo grabado-crestas) Crestas y cimas como en el real: el grabado de 1893 deja la cima de cada pico aislado
   en blanco con los trazos saliendo en rayos (cono radial) y la arista de las crestas como una costura de papel; los
   nuestros eran espinas de helecho (las líneas de las dos laderas se tocaban en el eje) y los picos, una mancha más.
   Medidas (execution/medir_grabado.py): `cima` = tinta en un disco de 3 px / tinta del anillo de 6–18 px y `radial` =
   tensor de estructura de la tinta del anillo (1 rayos, 0 al azar) en los picos aislados del relieve (`picos_aislados`,
   alineados con la elevación z7 de la caché), y `crestas` = tinta del eje de las crestas (la bajada diverge) / ladera.
   Real (18 conos marcados a mano en el Baluarte): cima 0,09, radial 0,21. Varas: Baluarte cima ≤ 0,25 y radial ≥ 0,15;
   Cusco y Chamonix cima ≤ 0,25, radial ≥ 0,2 y crestas ≤ 0,35 (antes 0,97–1,20 / 0,00–0,03 / 0,59–0,75); relieve
   sintético con conos sobre una ladera y una cresta: cima ≤ 0,25 y crestas ≤ 0,35 (antes 0,59 / 1,22).
"""
import importlib.util
import json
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
from medir_grabado import medir as medir_grabado  # noqa: E402
from medir_grabado import cimas, crestas, picos_aislados, tinta_normalizada  # noqa: E402

RAIZ = Path(os.environ.get('EE_GRABADO_TESELAS', R / 'relieve' / 'grabado'))  # otra carpeta de teselas: medir una variante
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
            f = RAIZ / str(nivel) / str(tx) / f'{ty}.webp'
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
z6 = RAIZ / '6'
n6 = sum(1 for _ in z6.rglob('*.webp')) if z6.exists() else 0
ok(n6 > 1000, f'relieve/grabado/6: {n6} teselas (las montañas del mundo; > 1000)')

def lineas_como_el_real(d):
    """7. Separación, fundidos, largo, papel suelto y coherencia del grabado de 1893 (execution/medir_grabado.py)."""
    return (4.0 <= d['sep'] <= 4.85 and d['gruesos'] <= 0.15 and d['largo'] >= 20 and d['largo_medio'] >= 27
            and d['huecos'] <= 0.2 and d['coh'] >= 0.45)


# 2. El fotograma del barrido a z6 (MapLibre z7) con las teselas del repositorio.
tmp = R / '.tmp'
tmp.mkdir(exist_ok=True)
nivel = 6 if n6 else 5
for nombre, lon, lat in (('cusco', -71.967, -13.532), ('chamonix', 6.869, 45.923)):
    ruta = tmp / f'prueba-grabado-{nombre}.jpg'
    hay = fotograma(nivel, lon, lat, 7, ruta)
    t = periodicidad(str(ruta))
    ok(hay and t <= 0.2, f'{nombre} a z7 con las teselas z{nivel}: trama {t} (≤ 0,2; grabado real de 1893 0,12–0,27)')
    d = medir_grabado(str(ruta))
    ok(d['tinta'] >= 0.25 and d['tono75'] >= 0.38,
       f"{nombre}: densidad del grabado tinta {d['tinta']} (≥ 0,25) y tono p75 {d['tono75']} (≥ 0,38); real 0,35 / 0,47")
    ok(0 < d['sep'] <= 5.5 and 0 < d['sep_media'] <= 9 and d['gruesos'] <= 0.18,
       f"{nombre}: separación entre líneas {d['sep']} px (≤ 5,5), con el papel suelto {d['sep_media']} (≤ 9) y trazos fundidos "
       f"{d['gruesos']} (≤ 0,18); real 4,75 / 7,4 / 0,14")
    ok(lineas_como_el_real(d), f"{nombre}: líneas como las del real: separación {d['sep']} px (4–4,85), fundidos {d['gruesos']} "
       f"(≤ 0,15), largo {d['largo']} / medio {d['largo_medio']} px (≥ 20 / 27), papel suelto {d['huecos']} (≤ 0,2) y "
       f"coherencia {d['coh']} (≥ 0,45); real 4,75 / 0,14 / 23 / 33,5 / 0,08 / 0,54")

# 4b. El referente real pasa la misma vara (si no, la vara está mal).
ref = medir_grabado(str(R / 'scripts' / 'qa' / 'referencias-detector' / 'sano-real-baluarte-grabado-z6.jpg'))
ok(ref['tinta'] >= 0.25 and ref['tono75'] >= 0.38, f"Baluarte 1893 pasa la vara de densidad: tinta {ref['tinta']}, tono p75 {ref['tono75']}")
ok(0 < ref['sep'] <= 5.5 and 0 < ref['sep_media'] <= 9 and ref['gruesos'] <= 0.18,
   f"Baluarte 1893 pasa la vara de separación: {ref['sep']} / {ref['sep_media']} px, fundidos {ref['gruesos']}")
ok(lineas_como_el_real(ref), f"Baluarte 1893 pasa la vara de las líneas: largo {ref['largo']} / medio {ref['largo_medio']} px")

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


def nervadura(tinta, e):
    """Tinta en el eje de las vaguadas (las líneas de bajada convergen) frente a la de las laderas empinadas."""
    gy_, gx_ = np.gradient(gaussian_filter(e, 1.4))
    tx_, ty_ = gaussian_filter(gx_, 8), gaussian_filter(gy_, 8)
    mm = np.hypot(tx_, ty_) + 1e-9
    div = np.gradient(-tx_ / mm, axis=1) + np.gradient(-ty_ / mm, axis=0)
    pen = np.hypot(gx_, gy_)
    eje, ladera = div < -0.35, (div > -0.1) & (pen > np.percentile(pen, 50))
    return float(tinta[eje].mean() / max(tinta[ladera].mean(), 1e-3))


nv = nervadura(a, np.block([[sintetico(Z + 1, 2 * X + dx, 2 * Y + dy) for dx in (0, 1)] for dy in (0, 1)]))
ok(nv <= 0.3, f'relieve sintético sin espigas: tinta del eje de las vaguadas / ladera {nv:.2f} (≤ 0,3; antes 0,35)')
# Sin costura de verdad: el margen derecho del bloque de la izquierda frente al borde izquierdo del de la derecha.
if getattr(g, 'MODO', 'filas') == 'jl':
    g.DIAG = {}
    g.grabar(Z, X, Y)
    A = g.DIAG['bloque']
    g.DIAG = {}
    g.grabar(Z, X + 1, Y)
    B = g.DIAG['bloque']
    g.DIAG = None
    mm = g.MARGEN
    fa, fb = A[mm:-mm, mm + 512:mm + 536] > 0.5, B[mm:-mm, mm:mm + 24] > 0.5
    igual = float((fa == fb)[fa | fb].mean()) if (fa | fb).any() else 1.0
    ok(igual >= 0.97, f'sin costura: la tinta del margen de una tesela coincide con la de su vecina en {igual:.3f} (≥ 0,97)')
else:
    ok(False, 'scripts/generar-grabado.py traza líneas igualmente espaciadas (MODO jl)')
costura = float(np.abs(a[:, -1] - b[:, 0]).mean())
dentro = float(np.abs(a[:, -2] - a[:, -1]).mean())
ok(costura <= dentro * 1.5 + 0.01, f'sin costura entre teselas: salto en el borde {costura:.3f} frente a {dentro:.3f} dentro')
# 5. Una tesela real de los Andes (Cusco, z6 19/34), con la elevación de la caché (sin red: si falta, se avisa y se salta).
del g.elevacion
spec.loader.exec_module(g)
ZR, XR, YR = 6, 19, 34
cache = [os.path.join(g.ORIGEN, str(ZR + 1), str(2 * XR + dx), f'{2 * YR + dy}.png') for dx in (-1, 0, 1, 2) for dy in (-1, 0, 1, 2)]
if all(os.path.exists(c) for c in cache):
    t_real = g.grabar(ZR, XR, YR)[..., 3].astype(np.float32) / 255
    nv = nervadura(t_real, np.block([[g.elevacion(ZR + 1, 2 * XR + dx, 2 * YR + dy) for dx in (0, 1)] for dy in (0, 1)]))
    ok(nv <= 0.45, f'Cusco (tesela real 6/19/34) sin espigas: tinta del eje de las vaguadas / ladera {nv:.2f} (≤ 0,45; antes 0,68)')
else:
    print('AVISO sin la elevación de Cusco en la caché (terrarium z7): se salta la prueba de espigas en el relieve real')

# 8. Crestas y cimas (21-12): cima en blanco con rayos en los picos aislados y la arista de las crestas sin espina.
def elev_fotograma(lon, lat, zoom=7):
    """Elevación z7 de la caché alineada con el fotograma de 960×540 (1 px del fotograma = 1 px de la tesela z7)."""
    W = 256 * 2 ** zoom
    cx = (lon + 180) / 360 * W
    cy = (1 - math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) / math.pi) / 2 * W
    x0, y0 = int(round(cx - 480)), int(round(cy - 270))
    tx0, ty0, tx1, ty1 = x0 // 256, y0 // 256, (x0 + 960) // 256, (y0 + 540) // 256
    rutas = [os.path.join(g.ORIGEN, str(zoom), str(tx), f'{ty}.png') for tx in range(tx0, tx1 + 1) for ty in range(ty0, ty1 + 1)]
    if not all(os.path.exists(r) for r in rutas):
        return None
    big = np.block([[g.elevacion(zoom, tx, ty) for tx in range(tx0, tx1 + 1)] for ty in range(ty0, ty1 + 1)])
    return big[y0 - ty0 * 256:y0 - ty0 * 256 + 540, x0 - tx0 * 256:x0 - tx0 * 256 + 960]


refc = R / 'scripts' / 'qa' / 'referencias-detector'
conos_ref = json.loads((refc / 'sano-real-baluarte-grabado-z6.cimas.json').read_text())['cimas']
cr = cimas(tinta_normalizada(str(refc / 'sano-real-baluarte-grabado-z6.jpg')), conos_ref, refinar=5)
ok(cr['n'] >= 12 and cr['cima'] <= 0.25 and cr['radial'] >= 0.15,
   f"Baluarte 1893: cima en blanco {cr['cima']} (≤ 0,25) y rayos {cr['radial']} (≥ 0,15) en {cr['n']} conos marcados")
for nombre, lon, lat in (('cusco', -71.967, -13.532), ('chamonix', 6.869, 45.923)):
    ev = elev_fotograma(lon, lat)
    if ev is None:
        print(f'AVISO sin la elevación z7 de {nombre} en la caché: se saltan sus crestas y cimas')
        continue
    tt = tinta_normalizada(str(tmp / f'prueba-grabado-{nombre}.jpg'))
    m_px = 40075016.686 / (256 * 2 ** 7) * math.cos(math.radians(lat))
    picos = picos_aislados(ev, m_px, 3 * 1.75 ** (6 - 7))
    cn = cimas(tt, picos)
    fl = crestas(tt, ev)
    ok(cn['n'] >= 3 and cn['cima'] <= 0.25 and cn['radial'] >= 0.2,
       f"{nombre}: picos aislados con la cima en blanco {cn['cima']} (≤ 0,25; real 0,09) y en rayos {cn['radial']} "
       f"(≥ 0,2; real 0,21) en {cn['n']} picos; antes 0,97–1,20 / 0,00–0,03")
    ok(fl <= 0.35, f"{nombre}: crestas sin espina: tinta del eje / ladera {fl:.2f} (≤ 0,35; antes 0,59–0,75)")
spec.loader.exec_module(g)
CONOS = [(4700, 8800), (4890, 9010), (5000, 8760), (4760, 9140)]


def conos_en_ladera(z, x, y, reintento=True):
    """Ladera que sube al este con cuatro conos pequeños y una cresta que baja hacia el este (z6, coordenadas globales)."""
    j, i = np.meshgrid(x * 256 + np.arange(256), y * 256 + np.arange(256))
    e = 600 + 300 * np.sin(j / 37.0 + np.sin(i / 53.0)) * np.cos(i / 41.0) + 3.0 * (j - 4608)
    for cx, cy in CONOS:
        e = e + 1100 * np.exp(-((j - cx) ** 2 + (i - cy) ** 2) / (2 * 9 ** 2))
    ax, ay, bx, by = 4620, 8930, 5100, 8990
    vx, vy = bx - ax, by - ay
    u = np.clip(((j - ax) * vx + (i - ay) * vy) / (vx * vx + vy * vy), 0, 1)
    d = np.hypot(j - (ax + u * vx), i - (ay + u * vy))
    return (e + (2600 - 900 * u) * np.exp(-d / 30.0)).astype(np.float32)


g.elevacion = conos_en_ladera
ts = g.grabar(Z, X, Y)[..., 3].astype(np.float32) / 255
es_ = np.block([[conos_en_ladera(Z + 1, 2 * X + dx, 2 * Y + dy) for dx in (0, 1)] for dy in (0, 1)])
cs = cimas(ts, [(cx - 2 * X * 256, cy - 2 * Y * 256) for cx, cy in CONOS])
fs = crestas(ts, es_)
ok(cs['n'] == 4 and cs['cima'] <= 0.25, f"conos en una ladera (sintético): cima en blanco {cs['cima']} (≤ 0,25; antes 0,59)")
ok(fs <= 0.35, f'cresta sintética sin espina: tinta del eje / ladera {fs:.2f} (≤ 0,35; antes 1,22)')
print('TODO BIEN: grabado con normales por la pendiente y sin sello' if not fallos else f'{fallos} fallos')
sys.exit(1 if fallos else 0)
