# Tanda 3 de «Abiertas · precisión por línea» (FUENTES.md §11 ter): Chile y el Transiberiano por tramos, en ferro-abierta-mundo.
# - Chile: Wikidata P1619 (año) + P402 (relación OSM) consultados en vivo el 31-10-2026; solo ferrocarril de línea ≤ 2000.
# - Transiberiano: trazado = relación OSM 4224465 (P402 de Wikidata Q58767), partido por tramos con el camino más corto por sus
#   vías entre estaciones (nodos «stop» de la propia relación o, si no están, P625 de Wikidata); año = «открытие временного
#   движения» de la tabla «Хронология строительства железных дорог Транссиба» de ru.wikipedia (leída en vivo el 31-10-2026).
#   Irkutsk–Kultuk no se dibuja: el trazado actual es la variante de 1949 (el de 1898–1900 quedó bajo el embalse), sin fecha
#   leída en vivo.
# Entrada: carpeta con <relación>.json (API de OSM relation/<id>/full.json). Añade o reemplaza esos rasgos en abiertas-mundo.geojson.
# Uso: python3 -I scripts/ferrocarriles/preparar_transsib_chile.py <carpeta>
import heapq
import json
import math
import sys
from pathlib import Path

from shapely.geometry import LineString, mapping
from shapely.ops import linemerge, unary_union

RAIZ = Path(__file__).resolve().parents[2]
ARCH = RAIZ / 'public/data/ferrocarriles/1800-2000/abiertas-mundo.geojson'
D = Path(sys.argv[1])

CHILE = [  # (Wikidata, año P1619, relación OSM, nombre ES, nombre EN)
    ('Q8961474', 1856, '2926536', 'Ferrocarril Tacna–Arica', 'Tacna–Arica railway'),
    ('Q2962328', 1913, '2162567', 'Ferrocarril Arica–La Paz', 'Arica–La Paz railway'),
    ('Q89627152', 1914, '7067451', 'Longitudinal Norte', 'Longitudinal Norte (northern trunk line)'),
    ('Q6099071', 1916, '6854908', 'Ramal Rucapequén–Concepción', 'Rucapequén–Concepción branch'),
]
# Estaciones: (nombre ES, nombre EN, lon, lat, de dónde sale el punto).
E = {
    'chel': ('Cheliábinsk', 'Chelyabinsk', 61.416389, 55.136111, 'Wikidata Q4508676 P625'),
    'omsk': ('Omsk', 'Omsk', 73.3863983, 54.9395932, 'OSM nodo 241526404'),
    'ob': ('Obi (Novosibirsk)', 'Ob (Novosibirsk)', 82.8962, 55.03578, 'Wikidata Q564114 P625'),
    'kras': ('Krasnoyarsk', 'Krasnoyarsk', 92.8291344, 56.0058939, 'OSM nodo 12016522366'),
    'irk': ('Irkutsk', 'Irkutsk', 104.2605399, 52.2826492, 'OSM nodo 1500960952'),
    'kult': ('Kultuk', 'Kultuk', 103.72224, 51.729121, 'Wikidata Q4246439 P625'),
    'tanj': ('Tanjói', 'Tankhoy', 105.1132255, 51.5551646, 'OSM nodo 12518995602'),
    'mys': ('Mysóvaya', 'Mysovaya', 105.8634667, 51.7184296, 'OSM nodo 12519370504'),
    'kuen': ('Kuenga', 'Kuenga', 117.0508784, 52.0687238, 'OSM nodo Kuenga (stop)'),
    'uri': ('Uriúm', 'Uryum', 118.1099633, 53.1657875, 'OSM nodo Urium (stop)'),
    'boch': ('Bochkariovo (Belogorsk)', 'Bochkaryovo (Belogorsk)', 128.4612816, 50.9205469, 'OSM nodo 3257814472'),
    'bur': ('Bureya', 'Bureya', 129.8113092, 49.8111922, 'OSM nodo 3257814474'),
    'jab': ('Jabárovsk', 'Khabarovsk', 135.0731431, 48.4972158, 'OSM nodo 8985667568'),
    'graf': ('Gráfskaya (Dalnerechensk)', 'Grafskaya (Dalnerechensk)', 133.7235252, 45.9353145, 'OSM nodo Dalnerechensk I (stop)'),
    'vlad': ('Vladivostok', 'Vladivostok', 131.8815093, 43.1112563, 'OSM nodo 3204162813'),
}
# Tramo, año de apertura al tráfico (temporal) y al servicio permanente, según la tabla de ru.wikipedia.
TRAMOS = [
    ('chel', 'omsk', 1894, 1896, 'Западно-Сибирская'), ('omsk', 'ob', 1895, 1896, 'Западно-Сибирская'),
    ('ob', 'kras', 1895, 1898, 'Средне-Сибирская'), ('kras', 'irk', 1897, 1899, 'Средне-Сибирская'),
    ('kult', 'tanj', 1904, 1905, 'Кругобайкальская / Забайкальская'), ('tanj', 'mys', 1902, 1903, 'Забайкальская'),
    ('mys', 'kuen', 1899, 1900, 'Забайкальская'), ('kuen', 'uri', 1910, 1910, 'Амурская'),
    ('uri', 'boch', 1913, 1913, 'Амурская'), ('boch', 'bur', 1914, 1915, 'Амурская'), ('bur', 'jab', 1914, 1915, 'Амурская'),
    ('jab', 'graf', 1897, 1897, 'Уссурийская'), ('graf', 'vlad', 1894, 1896, 'Уссурийская'),
]
URL_RU = 'https://ru.wikipedia.org/wiki/%D0%A2%D1%80%D0%B0%D0%BD%D1%81%D1%81%D0%B8%D0%B1%D0%B8%D1%80%D1%81%D0%BA%D0%B0%D1%8F_%D0%BC%D0%B0%D0%B3%D0%B8%D1%81%D1%82%D1%80%D0%B0%D0%BB%D1%8C'


def r(c):
    return [round(c[0], 5), round(c[1], 5)]


def geom(lines):
    u = unary_union(lines)
    g = mapping((linemerge(u) if u.geom_type == 'MultiLineString' else u).simplify(0.0009, preserve_topology=False))
    if g['type'] == 'LineString':
        return {'type': 'LineString', 'coordinates': [r(c) for c in g['coordinates']]}
    if g['type'] == 'MultiLineString':
        return {'type': 'MultiLineString', 'coordinates': [[r(c) for c in l] for l in g['coordinates']]}
    return None


def cargar(rid):
    el = json.load(open(D / f'{rid}.json'))['elements']
    n = {e['id']: (e['lon'], e['lat']) for e in el if e['type'] == 'node'}
    w = {e['id']: e for e in el if e['type'] == 'way'}
    rel = next(e for e in el if e['type'] == 'relation' and str(e['id']) == rid)
    ways = [w[m['ref']] for m in rel['members'] if m['type'] == 'way' and m['ref'] in w and m.get('role', '') not in ('platform', 'stop')]
    return n, ways


def km(a, b):
    k = math.cos(math.radians((a[1] + b[1]) / 2))
    return math.hypot((a[0] - b[0]) * k, a[1] - b[1]) * 111.2


nuevas = []
for q, anio, rel, es, en in CHILE:
    n, ways = cargar(rel)
    g = geom([LineString([n[x] for x in wy['nodes'] if x in n]) for wy in ways if len(wy['nodes']) > 1])
    assert g and 1800 <= anio <= 2000
    nuevas.append({'type': 'Feature', 'geometry': g, 'properties': {
        'anio': anio, 'precision': 'año de apertura de la línea (primer tramo); trazado actual completo',
        'precision_en': 'opening year of the line (first section); full current route',
        'nombre': es, 'nombre_en': en, 'wikidata': q, 'pais': 'Chile', 'pais_en': 'Chile',
        'fuente': f'Fecha: Wikidata {q} (P1619, CC0) · trazado: © colaboradores de OpenStreetMap, relación {rel} (ODbL)',
        'url_fuente': f'https://www.wikidata.org/wiki/{q}', 'licencia': 'ODbL 1.0 (trazado OSM) + CC0 (Wikidata)'}})

# Transiberiano: grafo de las vías de la relación y camino más corto entre estaciones.
n, ways = cargar('4224465')
ady = {}
for wy in ways:
    ids = [x for x in wy['nodes'] if x in n]
    for a, b in zip(ids, ids[1:]):
        d = km(n[a], n[b])
        ady.setdefault(a, []).append((b, d))
        ady.setdefault(b, []).append((a, d))
nodos = list(ady)


def cercano(lon, lat):
    best = min(nodos, key=lambda x: km(n[x], (lon, lat)))
    return best if km(n[best], (lon, lat)) < 3 else None


def camino(a, b):
    dist, prev, cola = {a: 0}, {}, [(0, a)]
    while cola:
        d, u = heapq.heappop(cola)
        if u == b:
            break
        if d > dist[u]:
            continue
        for v, w in ady[u]:
            if d + w < dist.get(v, 1e18):
                dist[v], prev[v] = d + w, u
                heapq.heappush(cola, (d + w, v))
    assert b in dist, 'tramo sin continuidad en OSM'
    out = [b]
    while out[-1] != a:
        out.append(prev[out[-1]])
    return [n[x] for x in reversed(out)], dist[b]


for a, b, anio, perm, via in TRAMOS:
    na, nb = cercano(*E[a][2:4]), cercano(*E[b][2:4])
    if na is None or nb is None:
        # Cheliábinsk–Omsk: la relación sigue el trazado actual por Ekaterimburgo–Tiumén; el de 1894–1896 (por Kurgán y
        # Petropávlovsk) no está en ella → hueco, no se inventa trazado.
        print(f'{a}-{b}: estación fuera de la relación OSM 4224465 → no se dibuja')
        continue
    co, largo = camino(na, nb)
    g = geom([LineString(co)])
    assert g and 1800 <= anio <= 2000
    ea, eb = E[a], E[b]
    nuevas.append({'type': 'Feature', 'geometry': g, 'properties': {
        'anio': anio, 'anio_permanente': perm, 'tramo': f'{a}-{b}', 'largo_km': round(largo),
        'precision': f'año de apertura al tráfico (temporal) del tramo; servicio permanente en {perm}; trazado actual',
        'precision_en': f'year the section opened to (temporary) traffic; permanent service in {perm}; current route',
        'nombre': f'Transiberiano: {ea[0]}–{eb[0]}', 'nombre_en': f'Trans-Siberian: {ea[1]}–{eb[1]}',
        'wikidata': 'Q58767', 'pais': 'Rusia', 'pais_en': 'Russia',
        'fuente': (f'Fecha: Wikipedia en ruso, «Транссибирская магистраль», tabla «Хронология строительства» ({via}; CC BY-SA 4.0) · '
                   f'trazado: © colaboradores de OpenStreetMap, relación 4224465 (ODbL), cortada entre {ea[4]} y {eb[4]}'),
        'url_fuente': URL_RU, 'licencia': 'ODbL 1.0 (trazado OSM) + CC BY-SA 4.0 (fecha, Wikipedia)'}})
    print(f'{a}-{b} {anio} {round(largo)} km')

fc = json.load(open(ARCH))
quitar = {f['properties']['wikidata'] for f in nuevas}
viejas = [f for f in fc['features'] if f['properties'].get('wikidata') not in quitar]
todas = sorted(viejas + nuevas, key=lambda f: f['properties']['anio'])
json.dump({'type': 'FeatureCollection', 'features': todas}, open(ARCH, 'w'), ensure_ascii=False, separators=(',', ':'))
print('ferro-abierta-mundo', len(todas), 'líneas', f'(+{len(nuevas)})')
