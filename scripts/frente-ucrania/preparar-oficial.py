#!/usr/bin/env python3
"""Territorio ocupado de Ucrania a partir de FUENTES LIBRES (sin DeepStateMap) para public/data/historico.

Fuentes (ver docs/FUENTES-FRENTE-UCRANIA.md y public/ATRIBUCIONES.md):
  1. Perelik oficial del Ministerio de Desarrollo de Comunidades y Territorios de Ucrania (orden n.º 376 de 28-02-2025, en la
     redacción de la n.º 987 de 26-05-2026 y las modificaciones hasta la n.º 1389 de 16-07-2026): localidades con la fecha de inicio y
     fin de la ocupación temporal. Documento oficial: no es objeto de derecho de autor (art. 10 de la Ley de Ucrania sobre derecho de
     autor y derechos afines). Se baja de zakon.rada.gov.ua (adjuntos .docx del acto z0380-25).
  2. Gazetteer administrativo de OCHA/Kartographia (CC BY-IGO): punto de referencia de cada localidad con su código KATOTTG
     (columna «Minrehion»), los mismos códigos del Perelik. https://data.humdata.org/dataset/cod-gz-ukr
  3. Ucrania con Crimea (Natural Earth 10 m, dominio público) para recortar: public/data/historico/ucrania-dejure.geojson.
Método: celdas de Voronoi de las ~29 700 localidades; el territorio de una fecha es la unión de las celdas de las localidades
ocupadas en ella (inicio <= fecha y sin fin o fin > fecha), recortada a Ucrania y alisada ~1 km. Resolución: la distancia entre
localidades (2–5 km en el frente). Contraste con DeepStateMap (IoU 0,95–0,97 en las mismas fechas) en docs/FUENTES-FRENTE-UCRANIA.md.
Uso:  python3 scripts/frente-ucrania/preparar-oficial.py DIRECTORIO_DE_TRABAJO [AAAA-MM-DD ...]
"""
import csv, datetime, json, math, sys, urllib.request
from pathlib import Path
import numpy as np
import docx
from shapely.geometry import shape, mapping, MultiPoint, MultiLineString, box
from shapely.ops import unary_union, linemerge, voronoi_diagram

RAIZ = Path(__file__).resolve().parents[2]
HIST = RAIZ / 'public' / 'data' / 'historico'
TRABAJO = Path(sys.argv[1]) if len(sys.argv) > 1 else RAIZ / '.tmp' / 'oficial'
FECHAS = sys.argv[2:] or ['2024-07-08', '2025-01-02', '2026-01-01', '2026-07-16']
ADJUNTOS = [f'https://zakon.rada.gov.ua/laws/file/text/140/f543637n{n}.docx' for n in (52, 54, 55)]  # tres bloques de oblasts
GAZETTEER = 'https://data.humdata.org/dataset/6b26f5e3-7884-4d7d-96e6-d724c4384e3d/resource/79e7dfa3-351e-4da0-b54e-1661a75dc441/download/ukr_admgz_adm4_20240305.csv'
K = 0.67  # cos(48°): escala de la longitud para celdas casi isótropas
TRABAJO.mkdir(parents=True, exist_ok=True)

def bajar(url, destino):
    if destino.exists(): return destino
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64)', 'Accept-Encoding': 'identity'})
    for _ in range(6):
        try:
            with urllib.request.urlopen(req, timeout=120) as r: destino.write_bytes(r.read()); return destino
        except Exception as e: print('reintento', url[-30:], e)
    raise SystemExit('no se pudo bajar ' + url)

def lee_perelik():
    filas = []
    for i, url in enumerate(ADJUNTOS):
        d = docx.Document(bajar(url, TRABAJO / f'perelik{i}.docx'))
        for t in d.tables:
            for r in t.rows:
                c = [x.text.replace('\xa0', ' ').strip() for x in r.cells]
                if len(c) >= 9 and c[4].startswith('UA') and c[5].startswith('Тимчасово окупована'):
                    filas.append((c[4], datetime.datetime.strptime(c[6], '%d.%m.%Y').date(), datetime.datetime.strptime(c[7], '%d.%m.%Y').date() if c[7] else None))
    return filas

def ocupadas(filas, f):
    return {k for k, a, b in filas if a <= f and (b is None or b > f)}

def celdas():
    adm = list(csv.DictReader(open(bajar(GAZETTEER, TRABAJO / 'adm4.csv'), encoding='utf-8-sig')))
    pts = [(float(a['ADM4_RP_LON']) * K, float(a['ADM4_RP_LAT']), a['Minrehion']) for a in adm if a['ADM4_RP_LON'] and a['Minrehion']]
    puntos = [(x, y) for x, y, _ in pts]
    cel = list(voronoi_diagram(MultiPoint(puntos), envelope=box(10 * K, 38, 50 * K, 58)).geoms)
    import shapely
    idx = shapely.STRtree(cel).query(shapely.points(np.array(puntos)), predicate='within')
    return {pts[p][2]: cel[c] for p, c in zip(idx[0], idx[1])}

def km_arco(c):
    return sum(math.hypot((x1 - x0) * 111.32 * math.cos(math.radians((y0 + y1) / 2)), (y1 - y0) * 110.574) for (x0, y0), (x1, y1) in zip(c, c[1:]))
def km(l): return sum(km_arco(list(s.coords)) for s in (l.geoms if hasattr(l, 'geoms') else [l]))
def area_km2(g):
    R = 6371.0088
    def anillo(c): return abs(sum(math.radians(x1 - x0) * (2 + math.sin(math.radians(y0)) + math.sin(math.radians(y1))) for (x0, y0), (x1, y1) in zip(c, c[1:])) * R * R / 2)
    return sum(anillo(list(p.exterior.coords)) - sum(anillo(list(i.coords)) for i in p.interiors) for p in (g.geoms if hasattr(g, 'geoms') else [g]))
def redondea(g): return json.loads(json.dumps(mapping(g)), parse_float=lambda s: round(float(s), 4))

def territorio(cel, codigos, ucrania):
    import shapely
    u = unary_union([cel[k] for k in codigos if k in cel])
    u = shapely.transform(u, lambda a: a / np.array([K, 1]))
    u = u.buffer(0.012, join_style=1).buffer(-0.024, join_style=1).buffer(0.012, join_style=1)  # cierra muescas y redondea ~1 km
    return u.intersection(ucrania).simplify(0.002)

filas = lee_perelik()
cel = celdas()
ucrania = unary_union([shape(f['geometry']) for f in json.load(open(HIST / 'ucrania-dejure.geojson'))['features']])
serie, ultimo = [], None
for f in FECHAS:
    cods = ocupadas(filas, datetime.date.fromisoformat(f))
    g = territorio(cel, cods, ucrania)
    serie.append({'type': 'Feature', 'properties': {'fecha': f, 'area_km2_aprox': round(area_km2(g)), 'localidades': len(cods)}, 'geometry': redondea(g)})
    ultimo = (f, g)
    print(f, len(cods), 'localidades', round(area_km2(g)), 'km²')
(HIST / 'ocupado-oficial.geojson').write_text(json.dumps({'type': 'FeatureCollection', 'features': serie}, separators=(',', ':'), ensure_ascii=False))

f, g = ultimo
l = g.boundary.intersection(ucrania.buffer(-0.02))
l = linemerge(l) if l.geom_type == 'MultiLineString' else l
linea = MultiLineString([s for s in (l.geoms if hasattr(l, 'geoms') else [l]) if km(s) >= 1.5])
props = {'nombre': 'Linea de frente', 'fecha': f, 'longitud_km_aprox': round(km(linea))}
for viejo in HIST.glob('frente-oficial-*.geojson'): viejo.unlink()
(HIST / f'frente-oficial-{f}.geojson').write_text(json.dumps({'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'properties': props, 'geometry': redondea(linea)}]}, separators=(',', ':')))
print('frente', props)
