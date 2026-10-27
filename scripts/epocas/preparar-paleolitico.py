#!/usr/bin/env python3
"""public/data/historico/paleo_lgm.geojson: el mundo del Último Máximo Glacial (hace ~20 000 años) para la capa histórica.

Sin estados ni fronteras (no los había): solo geografía con fuente.
  - Costa con el mar a −120 m (descenso eustático del LGM; Lambeck et al. 2014, PNAS 111:15296, da −125/−134 m entre 21 y
    20 ka; −120 m es el valor redondo y conservador más citado, Clark et al. 2009, Science 325:710). Batimetría y relieve:
    NOAA ETOPO 2022 60″ «bedrock» (dominio público, doi:10.25921/fd45-gt74), promediada a 0,1°. No se corrige el rebote
    isostático (por eso la costa bajo los mantos de hielo es aproximada; allí la tapa el hielo).
  - Tierra emergida = tierra a −120 m menos la tierra de hoy (Beringia, Doggerland, Sundaland, Sahul…).
  - Mantos de hielo a los 20 ka: Gowan et al. 2021, PaleoMIST 1.0 (Nature Communications 12:1199), márgenes de
    PANGAEA doi:10.1594/PANGAEA.905800, CC BY 4.0 (ice_reconstruction/margins/<región>/20000.gmt).
  - Nombres: solo los de regiones medidas aquí (cada rótulo va en el polo de inaccesibilidad de la pieza que nombra).

Uso: python3 scripts/epocas/preparar-paleolitico.py <ETOPO_2022_v1_60s_N90W180_bed.tif> <carpeta ice_reconstruction/margins>
"""
import json, os, sys
import numpy as np
import rasterio
from rasterio.enums import Resampling
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from shapely.geometry import Polygon, MultiPolygon, mapping, box, shape
from shapely.ops import unary_union, polylabel
from shapely import make_valid, set_precision

ETOPO, MARGENES = sys.argv[1], sys.argv[2]
SALIDA = 'public/data/historico/paleo_lgm.geojson'
NIVEL = -120
PASO = 0.1

with rasterio.open(ETOPO) as r:
    w, h = int(360 / PASO), int(180 / PASO)
    z = r.read(1, out_shape=(h, w), resampling=Resampling.average).astype('float32')
lons = -180 + PASO / 2 + np.arange(w) * PASO
lats = 90 - PASO / 2 - np.arange(h) * PASO
# Bordes cerrados: se rodea de mar para que los contornos cierren.
zp = np.pad(z, 1, constant_values=-9999)
lo = np.concatenate([[lons[0] - PASO], lons, [lons[-1] + PASO]])
la = np.concatenate([[lats[0] + PASO], lats, [lats[-1] - PASO]])


def tierra(nivel):
    cs = plt.contourf(lo, la, zp, levels=[nivel, 1e5])
    pols = []
    for path in cs.get_paths():
        for poly in path.to_polygons():
            if len(poly) >= 4:
                pols.append(Polygon(poly))
    plt.close('all')
    # to_polygons mezcla exteriores y huecos: se reconstruye por paridad (los huecos van dentro de un exterior).
    pols.sort(key=lambda p: -abs(p.area))
    res = []
    for p in pols:
        p = make_valid(p)
        if p.is_empty:
            continue
        hecho = False
        for i, q in enumerate(res):
            if q.contains(p.representative_point()):
                res[i] = q.difference(p)
                hecho = True
                break
        if not hecho:
            res.append(p)
    u = unary_union([make_valid(x) for x in res])
    return u.intersection(box(-180, -90, 180, 90))


def limpiar(g, tol=0.04, min_area=0.02):
    g = g.simplify(tol, preserve_topology=True)
    partes = [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area >= min_area]
    return set_precision(make_valid(MultiPolygon(partes)), 0.001) if partes else MultiPolygon()


print('tierra −120 m…')
lgm = tierra(NIVEL)
# Tierra emergida: lo que a −120 m quedaba en seco y hoy no es tierra (países 1:50m de Natural Earth, public/data/
# paises-50m.geojson). Fuera: el Caspio (lago que no baja con el mar; su fondo somero salía «emergido») y el sur de 60° S
# (el lecho bajo el hielo antártico está hundido por su peso y la costa sale falsa; allí manda el manto de hielo).
print('tierra de hoy…')
hoy = unary_union([make_valid(shape(f['geometry'])).buffer(0.03) for f in json.load(open('public/data/paises-50m.geojson'))['features']])
CASPIO = box(45.5, 36.0, 55.5, 47.8)
emergida = limpiar(lgm.intersection(box(-180, -60, 180, 90)).difference(hoy).difference(CASPIO), min_area=0.05)

print('hielo…')
hielo = []
for reg in sorted(os.listdir(MARGENES)):
    ruta = os.path.join(MARGENES, reg, '20000.gmt')
    if not os.path.exists(ruta):
        continue
    anillo, anillos = [], []
    for ln in open(ruta):
        if ln.startswith('>') or ln.startswith('#'):
            if ln.startswith('>') and len(anillo) >= 4:
                anillos.append(anillo)
            if ln.startswith('>'):
                anillo = []
            continue
        x, y = map(float, ln.split()[:2])
        anillo.append((x, y))
    if len(anillo) >= 4:
        anillos.append(anillo)
    def cerrar(a):
        # Anillo que da la vuelta al polo (Antártida): longitudes desenrolladas, cerrado por el polo y devuelto a ±180.
        xs = [a[0][0]]
        for x, _ in a[1:]:
            d = x - xs[-1]
            xs.append(xs[-1] + d - 360 * round(d / 360))
        if abs(xs[-1] - xs[0]) < 180:
            return make_valid(Polygon(a))
        pts = list(zip(xs, [y for _, y in a])) + [(xs[-1], -90), (xs[0], -90)]
        p = make_valid(Polygon(pts))
        from shapely.affinity import translate
        return unary_union([translate(p, k * 360).intersection(box(-180, -90, 180, 90)) for k in (-2, -1, 0, 1, 2)])
    ps = [cerrar(a) for a in anillos]
    # Los huecos (nunataks, lagos) vienen como anillos sueltos dentro de otros: paridad otra vez.
    ps.sort(key=lambda p: -p.area)
    acc = []
    for p in ps:
        dentro = [i for i, q in enumerate(acc) if q.contains(p.representative_point())]
        if dentro:
            acc[dentro[0]] = acc[dentro[0]].difference(p)
        else:
            acc.append(p)
    hielo.append(unary_union(acc))
    print(' ', reg, len(anillos), 'anillos')
hielo = limpiar(unary_union(hielo), min_area=0.05)

# Nombres de regiones (ventana [O, S, E, N] donde está la pieza y qué capa nombra).
NOMBRES = [
    ('Beringia', 'Beringia', 'emergida', (160, 55, 200, 72)),
    ('Doggerland', 'Doggerland', 'emergida', (-5, 50, 10, 58)),
    ('Sondalandia', 'Sundaland', 'emergida', (95, -10, 120, 12)),
    ('Sahul', 'Sahul', 'emergida', (110, -20, 155, 0)),
    ('Manto Laurentino', 'Laurentide Ice Sheet', 'hielo', (-110, 45, -60, 70)),
    ('Manto Euroasiático', 'Eurasian Ice Sheet', 'hielo', (0, 55, 70, 80)),
    ('Manto Antártico', 'Antarctic Ice Sheet', 'hielo', (-180, -90, 180, -60)),
]


def en_ventana(g, o, s, e, n):
    # Beringia cruza el antimeridiano: se desplaza a 0–360 para medir.
    if e > 180:
        from shapely.affinity import translate
        g = unary_union([g.intersection(box(o, s, 180, n)), translate(g.intersection(box(-180, s, e - 360, n)), 360)])
        return g
    return g.intersection(box(o, s, e, n))


rotulos = []
for es, en, capa, (o, s, e, n) in NOMBRES:
    g = en_ventana(emergida if capa == 'emergida' else hielo, o, s, e, n)
    partes = [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon']
    if not partes:
        print('  sin pieza para', es)
        continue
    mayor = max(partes, key=lambda p: p.area)
    pt = polylabel(mayor, 0.05)
    x = pt.x - 360 if pt.x > 180 else pt.x
    rotulos.append({'type': 'Feature', 'properties': {'tipo': 'rotulo', 'capa': capa, 'nombre': es, 'nombre_en': en,
                                                      'area': round(mayor.area, 1)},
                    'geometry': {'type': 'Point', 'coordinates': [round(x, 3), round(pt.y, 3)]}})

fc = {'type': 'FeatureCollection', 'metadata': {
    'nota': 'Último Máximo Glacial (~20 000 años antes del presente). Costa: mar a −120 m sobre NOAA ETOPO 2022 60″ '
            '(dominio público). Hielo: Gowan et al. 2021, PaleoMIST 1.0, PANGAEA doi:10.1594/PANGAEA.905800 (CC BY 4.0). '
            'Sin corrección isostática: costa aproximada (±10–30 km en plataformas llanas).',
    'nivel_mar': NIVEL},
    'features': [
        {'type': 'Feature', 'properties': {'tipo': 'emergida'}, 'geometry': mapping(emergida)},
        {'type': 'Feature', 'properties': {'tipo': 'hielo'}, 'geometry': mapping(hielo)},
    ] + rotulos}
with open(SALIDA, 'w') as f:
    json.dump(fc, f, separators=(',', ':'))
import subprocess
subprocess.run(['node', '--max-old-space-size=6000', os.path.join(os.path.dirname(__file__), 'rejilla-paleo.mjs'), SALIDA], check=True)
print(SALIDA, f'{os.path.getsize(SALIDA) / 1e6:.2f} MB', [r['properties']['nombre'] for r in rotulos])
