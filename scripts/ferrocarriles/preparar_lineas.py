# Prepara public/data/ferrocarriles/lineas-1825-1846.geojson: tramos ferroviarios con fecha de apertura y fuente.
#
#  · Estados Unidos: Jeremy Atack, «Historical GIS database of U.S. Railroads» (RR1826-1911Modified103123, rev. 31-10-2023).
#    Cada segmento lleva `ExactDate` (año exacto de apertura, si se conoce) o `InOpBy` (en servicio hacia ese año, en
#    tramos de 5 años). Usamos ExactDate cuando existe; si no, InOpBy y lo marcamos `precision: 'en servicio hacia'`.
#  · Gran Bretaña: la geometría sale del CC BY «1851 England, Wales and Scotland Rail Lines» (CAMPOP / Lleida, UK Data
#    Service ReShare 852991, DOI 10.5255/UKDA-SN-852991): para cada línea histórica se busca el camino más corto en la red
#    de 1851 entre sus estaciones de paso. La fecha de apertura y su fuente van en LINEAS_GB (más abajo), no en el dato.
#  · Estados alemanes y Francia: SIN datos geográficos libres con fecha (docs/ferrocarriles/FUENTES.md); no se dibujan.
#
# Uso (descargas en una carpeta aparte, ver FUENTES.md):
#   python3 -I scripts/ferrocarriles/preparar_lineas.py <carpeta_atack> <carpeta_1851> public/data/ferrocarriles/lineas-1825-1846.geojson
import heapq
import json
import math
import sys

import shapefile
from pyproj import Transformer

ATACK, GB1851, SALIDA = sys.argv[1:4]
FIN = 1846


def dp(pts, tol):
    """Douglas–Peucker en grados (suficiente a la escala de un mapa de país)."""
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    dx, dy = b[0] - a[0], b[1] - a[1]
    n = math.hypot(dx, dy) or 1e-12
    imax, dmax = 0, 0.0
    for i in range(1, len(pts) - 1):
        d = abs(dy * (pts[i][0] - a[0]) - dx * (pts[i][1] - a[1])) / n
        if d > dmax:
            imax, dmax = i, d
    if dmax <= tol:
        return [a, b]
    return dp(pts[: imax + 1], tol)[:-1] + dp(pts[imax:], tol)


def r4(p):
    return [round(p[0], 4), round(p[1], 4)]


rasgos = []

# ── Estados Unidos (Atack) ─────────────────────────────────────────────────────────────────
ATACK_URL = 'https://my.vanderbilt.edu/jeremyatack/data-downloads/'
t = Transformer.from_crs(open(f'{ATACK}/RR1826-1911Modified103123.prj').read(), 'EPSG:4326', always_xy=True)
r = shapefile.Reader(f'{ATACK}/RR1826-1911Modified103123')
grupos = {}
for sr in r.iterShapeRecords(fields=['RRname', 'InOpBy', 'ExactDate', 'STATENAM']):
    nombre, inop, exacto, estado = sr.record
    anio = exacto if exacto and exacto > 0 else inop
    if anio > FIN:
        continue
    pts = [t.transform(x, y) for x, y in sr.shape.points]
    clave = (nombre.strip() or 'Sin nombre', anio, bool(exacto and exacto > 0))
    g = grupos.setdefault(clave, {'estados': set(), 'lineas': []})
    g['estados'].add(estado)
    g['lineas'].append(pts)
for (nombre, anio, exacto), g in sorted(grupos.items(), key=lambda kv: kv[0][1]):
    # Segmentos cortos unidos en cadenas (a zoom bajo el mapa descarta los trozos de menos de un píxel).
    from shapely.geometry import MultiLineString
    from shapely.ops import linemerge
    m = linemerge(MultiLineString([[(x, y) for x, y in l] for l in g['lineas']])).simplify(0.004)
    lineas = [[r4(p) for p in q.coords] for q in ([m] if m.geom_type == 'LineString' else list(m.geoms))]
    rasgos.append({'type': 'Feature', 'geometry': {'type': 'MultiLineString', 'coordinates': lineas}, 'properties': {
        'pais': 'USA', 'nombre': nombre, 'nombre_en': nombre, 'anio': anio,
        'precision': 'año exacto' if exacto else 'en servicio hacia (tramos de 5 años)',
        'estados': sorted(g['estados']),
        'fuente_fecha': f'Atack, Historical GIS database of U.S. Railroads ({"ExactDate" if exacto else "InOpBy"})',
        'url_fecha': ATACK_URL, 'fuente_geometria': 'Atack, RR1826-1911 (rev. 31-10-2023)', 'url_geometria': ATACK_URL,
        'licencia': 'Sin licencia declarada; publicado por el autor para descarga libre con cita sugerida'}})

# ── Gran Bretaña (red de 1851, CC BY) ──────────────────────────────────────────────────────
WP = 'https://en.wikipedia.org/wiki/'
# [id, nombre, nombre_en, fecha de apertura (completa), estaciones de paso [lon, lat], fuente de la fecha, url]
LINEAS_GB = [
    ['stockton-darlington', 'Stockton–Darlington', 'Stockton and Darlington Railway', '1825-09-27',
     [[-1.775, 54.667], [-1.646, 54.628], [-1.553, 54.523], [-1.312, 54.566]],
     'Science Museum Group / National Railway Museum (Locomotion No. 1); Stockton and Darlington Railway Act 1821', WP + 'Stockton_and_Darlington_Railway'],
    ['canterbury-whitstable', 'Canterbury–Whitstable', 'Canterbury and Whitstable Railway', '1830-05-03',
     [[1.072, 51.284], [1.026, 51.36]], 'Canterbury and Whitstable Railway', WP + 'Canterbury_and_Whitstable_Railway'],
    ['liverpool-manchester', 'Liverpool–Mánchester', 'Liverpool and Manchester Railway', '1830-09-15',
     [[-2.893, 53.407], [-2.766, 53.417], [-2.638, 53.452], [-2.357, 53.484], [-2.255, 53.477]], 'Science and Industry Museum, Manchester (Liverpool Road, 1830)', WP + 'Liverpool_and_Manchester_Railway'],
    ['grand-junction', 'Grand Junction (Birmingham–Warrington)', 'Grand Junction Railway', '1837-07-04',
     [[-1.885, 52.48], [-1.90, 52.52], [-1.991, 52.563], [-2.113, 52.65], [-2.123, 52.804], [-2.433, 53.089], [-2.588, 53.392], [-2.638, 53.452]],
     'Grand Junction Railway', WP + 'Grand_Junction_Railway'],
    ['newcastle-carlisle', 'Newcastle–Carlisle', 'Newcastle and Carlisle Railway', '1838-06-18',
     [[-2.933, 54.89], [-2.10, 54.97], [-1.617, 54.968]], 'Newcastle and Carlisle Railway', WP + 'Newcastle_and_Carlisle_Railway'],
    ['london-birmingham', 'Londres–Birmingham', 'London and Birmingham Railway', '1838-09-17',
     [[-0.133, 51.528], [-0.396, 51.663], [-0.81, 52.06], [-1.25, 52.379], [-1.513, 52.401], [-1.886, 52.483]],
     'London and Birmingham Railway', WP + 'London_and_Birmingham_Railway'],
    ['north-midland', 'Derby–Leeds (North Midland)', 'North Midland Railway', '1840-07-01',
     [[-1.463, 52.917], [-1.42, 53.238], [-1.42, 53.70], [-1.548, 53.794]], 'North Midland Railway', WP + 'North_Midland_Railway'],
    ['london-southampton', 'Londres–Southampton', 'London and Southampton Railway', '1840-05-11',
     [[-0.13, 51.483], [-0.558, 51.318], [-1.088, 51.268], [-1.32, 51.067], [-1.414, 50.897]],
     'London and Southampton Railway', WP + 'London_and_South_Western_Railway'],
    ['manchester-leeds', 'Mánchester–Leeds', 'Manchester and Leeds Railway', '1841-03-01',
     [[-2.23, 53.485], [-2.153, 53.61], [-2.098, 53.713], [-2.012, 53.737], [-1.42, 53.70]],
     'Manchester and Leeds Railway', WP + 'Manchester_and_Leeds_Railway'],
    ['great-western', 'Great Western (Londres–Bristol)', 'Great Western Railway (London–Bristol)', '1841-06-30',
     [[-0.177, 51.517], [-0.972, 51.459], [-1.785, 51.565], [-2.357, 51.377], [-2.581, 51.449]],
     'Great Western Railway', WP + 'Great_Western_Railway'],
    ['london-brighton', 'Londres–Brighton', 'London and Brighton Railway', '1841-09-21',
     [[-0.086, 51.505], [-0.093, 51.375], [-0.165, 51.24], [-0.105, 51.005], [-0.141, 50.829]],
     'London and Brighton Railway', WP + 'London_and_Brighton_Railway'],
    ['edinburgh-glasgow', 'Edimburgo–Glasgow', 'Edinburgh and Glasgow Railway', '1842-02-21',
     [[-3.218, 55.946], [-3.6, 55.976], [-3.792, 55.991], [-4.251, 55.862]], 'Edinburgh and Glasgow Railway', WP + 'Edinburgh_and_Glasgow_Railway'],
    ['south-eastern-dover', 'South Eastern (Redhill–Dover)', 'South Eastern Railway (Redhill–Dover)', '1844-02-07',
     [[-0.165, 51.24], [0.27, 51.191], [0.874, 51.144], [1.17, 51.083], [1.31, 51.12]],
     'South Eastern Railway', WP + 'South_Eastern_Railway_(England)'],
]
CAMPOP = 'https://reshare.ukdataservice.ac.uk/852991/'
tg = Transformer.from_crs('EPSG:27700', 'EPSG:4326', always_xy=True)
rg = shapefile.Reader(GB1851)
nodos, adj = {}, {}


def nodo(p):
    k = (round(p[0]), round(p[1]))  # metros: une extremos que coinciden al metro
    if k not in nodos:
        nodos[k] = len(nodos)
        adj[nodos[k]] = []
    return nodos[k]


coords = {}
for s in rg.shapes():
    for parte in range(len(s.parts)):
        ini = s.parts[parte]
        fin = s.parts[parte + 1] if parte + 1 < len(s.parts) else len(s.points)
        pts = s.points[ini:fin]
        for a, b in zip(pts, pts[1:]):
            ia, ib = nodo(a), nodo(b)
            coords[ia], coords[ib] = a, b
            d = math.dist(a, b)
            adj[ia].append((ib, d))
            adj[ib].append((ia, d))
# Une extremos sueltos a < 250 m de cualquier vértice (la digitalización deja huecos en los empalmes).
ids = list(coords)
celdas = {}
for i in ids:
    x, y = coords[i]
    celdas.setdefault((int(x // 250), int(y // 250)), []).append(i)
for i in ids:
    if len(adj[i]) != 1:
        continue
    x, y = coords[i]
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for j in celdas.get((int(x // 250) + dx, int(y // 250) + dy), []):
                if j != i and j not in [v for v, _ in adj[i]] and math.dist(coords[i], coords[j]) < 250:
                    adj[i].append((j, math.dist(coords[i], coords[j])))
                    adj[j].append((i, math.dist(coords[i], coords[j])))

# Después, cada extremo suelto se une al vértice más cercano de OTRO componente a < 1,5 km (huecos de digitalización
# en estaciones y cruces; la prueba de rodeo de más abajo descarta caminos absurdos).
def componentes():
    comp, n = {}, 0
    for i in ids:
        if i in comp:
            continue
        pila = [i]
        comp[i] = n
        while pila:
            u = pila.pop()
            for v, _ in adj[u]:
                if v not in comp:
                    comp[v] = n
                    pila.append(v)
        n += 1
    return comp


comp = componentes()
celdas2 = {}
for i in ids:
    x, y = coords[i]
    celdas2.setdefault((int(x // 1500), int(y // 1500)), []).append(i)
for i in ids:
    if len(adj[i]) != 1:
        continue
    x, y = coords[i]
    mejor = None
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for j in celdas2.get((int(x // 1500) + dx, int(y // 1500) + dy), []):
                if comp[j] != comp[i]:
                    d = math.dist(coords[i], coords[j])
                    if d < 1500 and (mejor is None or d < mejor[1]):
                        mejor = (j, d)
    if mejor:
        adj[i].append((mejor[0], mejor[1]))
        adj[mejor[0]].append((i, mejor[1]))


def cercano(lonlat):
    x, y = Transformer.from_crs('EPSG:4326', 'EPSG:27700', always_xy=True).transform(*lonlat)
    i = min(ids, key=lambda k: (coords[k][0] - x) ** 2 + (coords[k][1] - y) ** 2)
    return i, math.dist(coords[i], (x, y))


def camino(a, b):
    dist, prev, cola = {a: 0}, {}, [(0, a)]
    while cola:
        d, u = heapq.heappop(cola)
        if u == b:
            break
        if d > dist.get(u, 1e18):
            continue
        for v, w in adj[u]:
            if d + w < dist.get(v, 1e18):
                dist[v], prev[v] = d + w, u
                heapq.heappush(cola, (d + w, v))
    if b not in dist:
        return None, None
    out, u = [b], b
    while u != a:
        u = prev[u]
        out.append(u)
    return out[::-1], dist[b]


for lid, nombre, nombre_en, fecha, paso, fuente, url in LINEAS_GB:
    total, pts = 0.0, []
    for a, b in zip(paso, paso[1:]):
        (ia, ea), (ib, eb) = cercano(a), cercano(b)
        if max(ea, eb) > 3000:
            raise SystemExit(f'{lid}: estación de paso a {max(ea, eb):.0f} m de la red de 1851 ({a} → {b})')
        c, d = camino(ia, ib)
        if c is None:
            raise SystemExit(f'{lid}: sin camino en la red de 1851 entre {a} y {b}')
        recta = math.dist(coords[ia], coords[ib])
        if d > recta * 1.6 + 5000:
            raise SystemExit(f'{lid}: el camino ({d / 1000:.0f} km) da un rodeo frente a la recta ({recta / 1000:.0f} km) entre {a} y {b}')
        total += d
        tramo = [tg.transform(*coords[i]) for i in c]
        pts += tramo if not pts else tramo[1:]
    rasgos.append({'type': 'Feature', 'geometry': {'type': 'LineString', 'coordinates': [r4(p) for p in dp(pts, 0.002)]}, 'properties': {
        'id': lid, 'pais': 'GBR', 'nombre': nombre, 'nombre_en': nombre_en, 'apertura': fecha, 'anio': int(fecha[:4]),
        'precision': 'día (apertura completa)', 'km': round(total / 1000, 1), 'fuente_fecha': fuente, 'url_fecha': url,
        'fuente_geometria': 'Trazado sobre «1851 England, Wales and Scotland Rail Lines» (Satchell, Wrigley, Shaw-Taylor, You, Martí-Henneberg; digitalizado del atlas de M. Cobb)',
        'url_geometria': CAMPOP, 'licencia': 'CC BY 4.0 (geometría)'}})
    print(f'{lid}: {total / 1000:.0f} km, {fecha}')

json.dump({'type': 'FeatureCollection', 'metadata': {
    'descripcion': 'Tramos ferroviarios abiertos 1825–1846 con fecha y fuente (scripts/ferrocarriles/preparar_lineas.py)',
    'huecos': 'Estados alemanes, Francia, Bélgica y resto de Europa: sin datos geográficos libres fechados (docs/ferrocarriles/FUENTES.md)'},
    'features': rasgos}, open(SALIDA, 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(rasgos), 'rasgos ->', SALIDA)
