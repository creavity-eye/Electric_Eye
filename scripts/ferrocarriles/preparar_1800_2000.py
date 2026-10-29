# Capas «Ferrocarriles 1800–2000» (grupo del catálogo `ferrocarriles-1800-2000`, docs/ferrocarriles/FUENTES.md §5).
# Cada rasgo lleva: anio (apertura o «en servicio hacia»), precision, nombre / nombre_en, fuente, url_fuente, licencia.
# Solo fuentes libres y fechadas; lo demás es HUECO (no se dibuja; tabla en FUENTES.md y en el panel del editor).
#
# Uso: python3 -I scripts/ferrocarriles/preparar_1800_2000.py <carpeta con el shapefile 1851 de UKDS ReShare 852991>
#   Descarga: https://reshare.ukdataservice.ac.uk/852991/1/1851EnglandWalesandScotlandraillines.zip (CC BY 4.0)
import json
import sys
from pathlib import Path

import shapefile
from pyproj import Transformer
from shapely.geometry import LineString, mapping, shape
from shapely.ops import linemerge, unary_union

RAIZ = Path(__file__).resolve().parents[2]
ORIG = RAIZ / 'public/data/ferrocarriles'
SAL = ORIG / '1800-2000'
SAL.mkdir(exist_ok=True)


def guardar(nombre, rasgos):
    for f in rasgos:
        p = f['properties']
        assert isinstance(p['anio'], int) and 1800 <= p['anio'] <= 2026, p
        assert p['nombre'] and p['nombre_en'] and p['fuente'] and p['url_fuente'] and p['licencia'], p
    json.dump({'type': 'FeatureCollection', 'features': rasgos}, open(SAL / nombre, 'w'), ensure_ascii=False,
              separators=(',', ':'))
    print(nombre, len(rasgos), (SAL / nombre).stat().st_size // 1024, 'KB')


def redondear(g, nd=4):
    def r(c):
        return [round(c[0], nd), round(c[1], nd)]
    if g['type'] == 'LineString':
        return {'type': 'LineString', 'coordinates': [r(c) for c in g['coordinates']]}
    return {'type': 'MultiLineString', 'coordinates': [[r(c) for c in l] for l in g['coordinates']]}


# 1. Gran Bretaña 1825–1846: las 13 troncales con fecha de apertura completa al día (ya trazadas en lineas-1825-1846).
gb = []
for f in json.load(open(ORIG / 'lineas-1825-1846.geojson'))['features']:
    p = f['properties']
    if p['pais'] != 'GBR':
        continue
    gb.append({'type': 'Feature', 'geometry': redondear(f['geometry']), 'properties': {
        'anio': int(p['anio']), 'precision': 'año exacto', 'precision_en': 'exact year',
        'nombre': p['nombre'], 'nombre_en': p.get('nombre_en') or p['nombre'],
        'fuente': 'Geometría: UKDS ReShare 852991 (1851) · fecha: ' + p.get('fuente_fecha', 'compañía'),
        'url_fuente': p.get('url_fecha') or 'https://reshare.ukdataservice.ac.uk/852991/',
        'licencia': 'CC BY 4.0'}})
guardar('gb-troncales-1825-1846.geojson', gb)

# 2. Gran Bretaña, red de 1851 (instantánea: todo lo que estaba en servicio en 1851). Simplificada a ~100 m.
if len(sys.argv) > 1:
    carpeta = Path(sys.argv[1])
    shp = next(carpeta.rglob('*Rail_Lines.shp'))
    t = Transformer.from_crs(open(shp.with_suffix('.prj')).read(), 'EPSG:4326', always_xy=True)
    r = shapefile.Reader(str(shp))
    lineas = []
    for s in r.shapes():
        for i, ini in enumerate(s.parts):
            fin = s.parts[i + 1] if i + 1 < len(s.parts) else len(s.points)
            pts = s.points[ini:fin]
            if len(pts) > 1:
                lineas.append(LineString(pts))
    red = linemerge(unary_union(lineas)).simplify(100)  # metros (British National Grid)
    partes = list(red.geoms) if hasattr(red, 'geoms') else [red]
    # Agrupadas en ~40 trozos (rejilla de 50 km) para que el motor no maneje miles de rasgos.
    celdas = {}
    for ln in partes:
        c = ln.centroid
        celdas.setdefault((int(c.x // 50000), int(c.y // 50000)), []).append(
            [list(t.transform(x, y)) for x, y in ln.coords])
    gb1851 = [{'type': 'Feature', 'geometry': redondear({'type': 'MultiLineString', 'coordinates': v}), 'properties': {
        'anio': 1851, 'precision': 'en servicio en 1851 (instantánea; apertura entre 1825 y 1851)',
        'precision_en': 'in service in 1851 (snapshot; opened 1825–1851)',
        'nombre': 'Red de Gran Bretaña en 1851', 'nombre_en': 'British rail network in 1851',
        'fuente': 'Satchell, Wrigley, Shaw-Taylor, You, Martí-Henneberg: 1851 England, Wales and Scotland Rail Lines, UKDS ReShare 852991 (atlas de M. Cobb)',
        'url_fuente': 'https://reshare.ukdataservice.ac.uk/852991/', 'licencia': 'CC BY 4.0'}} for v in celdas.values()]
    guardar('gb-red-1851.geojson', gb1851)

# 3. EE. UU. 1826–1911 (Atack): ya agregada por año; se añaden nombre inglés y fuente.
us = []
for f in json.load(open(ORIG / 'lineas-eeuu-1826-1911.geojson'))['features']:
    p = f['properties']
    a = int(p['anio'])
    exacto = p.get('precision') == 'año exacto'
    us.append({'type': 'Feature', 'geometry': redondear(mapping(linemerge(shape(f['geometry'])).simplify(0.01))),  # ~500 m
 'properties': {
        'anio': a, 'precision': 'año exacto' if exacto else 'en servicio hacia ese año (tramos de 5 años)',
        'precision_en': 'exact year' if exacto else 'in service by that year (5-year steps)',
        'nombre': f'Red de EE. UU. abierta en {a}' if exacto else f'Red de EE. UU. en servicio hacia {a}',
        'nombre_en': f'US network opened in {a}' if exacto else f'US network in service by {a}',
        'fuente': 'J. Atack, Historical GIS database of U.S. Railroads (RR1826-1911, rev. 31-10-2023)',
        'url_fuente': 'https://my.vanderbilt.edu/jeremyatack/data-downloads/', 'licencia': 'publicado por el autor para uso libre con cita'}})
guardar('eeuu-1826-1911.geojson', us)

# 4. Alta velocidad hasta 2000 (fecha oficial leída; geometría OSM, ODbL).
av = []
for f in json.load(open(ORIG / 'alta-velocidad-1964-2026.geojson'))['features']:
    p = f['properties']
    if int(p['anio']) > 2000:
        continue
    av.append({'type': 'Feature', 'geometry': redondear(f['geometry']), 'properties': {
        'anio': int(p['anio']), 'precision': 'fecha exacta (' + p.get('apertura', '') + ')', 'precision_en': 'exact date (' + p.get('apertura', '') + ')',
        'nombre': p['nombre'], 'nombre_en': p.get('nombre_en') or p['nombre'],
        'fuente': 'Fecha: ' + p['fuente_fecha'] + ' · trazado: ' + p['fuente_geometria'],
        'url_fuente': p['url_fecha'], 'licencia': 'ODbL 1.0 (trazado OSM)'}})
guardar('alta-velocidad-1964-2000.geojson', av)

# 5. Galicia y Silesia austriaca 1847–1914 (Kaim, Taczanowski, Szwagrzyk, Ostafin; Mendeley Data h2gzf2pggm v3,
#    DOI 10.17632/h2gzf2pggm.3, CC BY 4.0). Campo `date` = año de apertura de cada tramo. ETRS89-LAEA → WGS84.
#    Opcional: segundo argumento = carpeta con Railways_GASID_1847_1914.shp (descarga .7z en FUENTES.md §10).
if len(sys.argv) > 2:
    lae = Transformer.from_crs('+proj=laea +lat_0=52 +lon_0=10 +x_0=4321000 +y_0=3210000 +ellps=GRS80 +units=m', 'EPSG:4326', always_xy=True)
    rg = shapefile.Reader(str(Path(sys.argv[2]) / 'Railways_GASID_1847_1914'), encoding='utf-8')
    ga = []
    for sr in rg.iterShapeRecords():
        r = sr.record.as_dict()
        partes = [[[round(c, 4) for c in lae.transform(x, y)] for x, y in sr.shape.points[a:b]]
                  for a, b in zip(sr.shape.parts, list(sr.shape.parts[1:]) + [len(sr.shape.points)])]
        tramo = f"{r['start']} – {r['Finish']}"
        ga.append({'type': 'Feature', 'geometry': {'type': 'MultiLineString', 'coordinates': partes}, 'properties': {
            'anio': int(r['date']), 'precision': 'año de apertura del tramo', 'precision_en': 'opening year of the section',
            'nombre': tramo.replace('country border', 'frontera').replace(' pass', ' (paso)') + (' (vía estrecha)' if r['narrow_g'] else ''), 'nombre_en': tramo + (' (narrow gauge)' if r['narrow_g'] else ''),
            'compania': r['name'],
            'fuente': 'D. Kaim, J. Taczanowski, M. Szwagrzyk, K. Ostafin, «Railway network of Galicia and Austrian Silesia 1847–1914», Mendeley Data v3, DOI 10.17632/h2gzf2pggm.3',
            'url_fuente': 'https://data.mendeley.com/datasets/h2gzf2pggm/3', 'licencia': 'CC BY 4.0'}})
    guardar('galitzia-silesia-1847-1914.geojson', ga)
