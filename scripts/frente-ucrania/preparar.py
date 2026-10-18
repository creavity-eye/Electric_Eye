#!/usr/bin/env python3
"""Territorio ocupado de Ucrania y línea de frente (DeepStateMap) para public/data/historico.

Fuente: cyterat/deepstate-map-data (GPL-3.0), copia diaria del multipolígono «ocupado» de DeepStateMap
(https://deepstatemap.live; términos: https://deepstatemap.live/license-en.html). Uso decidido por el usuario el 17-10-2026.
Uso:  python3 scripts/frente-ucrania/preparar.py [AAAA-MM-DD ...]   (por defecto, las fechas de la serie y la última)
Salida: ocupado-serie.geojson (un MultiPolígono por fecha, 4 decimales) y frente-<última>.geojson (línea del frente:
borde del ocupado que cae dentro de Ucrania, a >2 km de su frontera y su costa, sin tramos de <1,5 km).
"""
import json, math, sys, urllib.request
from pathlib import Path
from shapely.geometry import shape, mapping, MultiLineString
from shapely.ops import unary_union, linemerge

RAIZ = Path(__file__).resolve().parents[2]
HIST = RAIZ / 'public' / 'data' / 'historico'
FECHAS = ['2024-07-08', '2025-01-02', '2026-01-01', '2026-10-17']
URL = 'https://raw.githubusercontent.com/cyterat/deepstate-map-data/main/data/deepstatemap_data_{}.geojson'

def bajar(f):
    with urllib.request.urlopen(URL.format(f.replace('-', ''))) as r:
        return shape(json.load(r)['features'][0]['geometry'])

def km_arco(c):
    t = 0
    for (x0, y0), (x1, y1) in zip(c, c[1:]):
        t += math.hypot((x1 - x0) * 111.32 * math.cos(math.radians((y0 + y1) / 2)), (y1 - y0) * 110.574)
    return t

def km(l):
    return sum(km_arco(list(s.coords)) for s in (l.geoms if hasattr(l, 'geoms') else [l]))

def area_km2(g):  # esfera de radio medio, polígonos con huecos
    R = 6371.0088
    def anillo(c):
        return abs(sum(math.radians(x1 - x0) * (2 + math.sin(math.radians(y0)) + math.sin(math.radians(y1))) for (x0, y0), (x1, y1) in zip(c, c[1:])) * R * R / 2)
    return sum(anillo(list(p.exterior.coords)) - sum(anillo(list(i.coords)) for i in p.interiors) for p in (g.geoms if hasattr(g, 'geoms') else [g]))

def redondea(g):
    return json.loads(json.dumps(mapping(g)), parse_float=lambda s: round(float(s), 4))

fechas = sys.argv[1:] or FECHAS
ucrania = unary_union([shape(f['geometry']) for f in json.load(open(HIST / 'ucrania-dejure.geojson'))['features']])
serie, ultimo = [], None
for f in fechas:
    g = bajar(f)
    serie.append({'type': 'Feature', 'properties': {'fecha': f, 'area_km2_aprox': round(area_km2(g))}, 'geometry': redondea(g)})
    ultimo = (f, g)
    print(f, round(area_km2(g)), 'km²')
(HIST / 'ocupado-serie.geojson').write_text(json.dumps({'type': 'FeatureCollection', 'features': serie}, separators=(',', ':'), ensure_ascii=False))

f, g = ultimo
l = g.boundary.intersection(ucrania.buffer(-0.02))
l = linemerge(l) if l.geom_type == 'MultiLineString' else l
tramos = [s for s in (l.geoms if hasattr(l, 'geoms') else [l]) if km(s) >= 1.5]
linea = MultiLineString(tramos)
props = {'nombre': 'Linea de frente', 'fecha': f, 'longitud_km_aprox': round(km(linea))}
for viejo in HIST.glob('frente-*.geojson'): viejo.unlink()
(HIST / f'frente-{f}.geojson').write_text(json.dumps({'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'properties': props, 'geometry': redondea(linea)}]}, separators=(',', ':')))
print('frente', props)
