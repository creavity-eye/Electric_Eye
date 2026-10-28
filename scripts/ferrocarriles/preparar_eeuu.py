# public/data/ferrocarriles/lineas-eeuu-1826-1911.geojson: red de EE. UU. por año de apertura (J. Atack, rev. 31-10-2023).
# Año = ExactDate si existe; si no, InOpBy («en servicio hacia», tramos de 5 años). Se agrupa por año y precisión y se
# simplifica (Douglas–Peucker 0,01°) para que el mapa de un continente pese poco. Uso:
#   python3 -I scripts/ferrocarriles/preparar_eeuu.py <carpeta_atack> public/data/ferrocarriles/lineas-eeuu-1826-1911.geojson
import json, sys
import shapefile
from pyproj import Transformer
sys.path.insert(0, __file__.rsplit('/', 1)[0])
ATACK, SALIDA = sys.argv[1:3]
URL = 'https://my.vanderbilt.edu/jeremyatack/data-downloads/'


def dp(pts, tol):
    import math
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


t = Transformer.from_crs(open(f'{ATACK}/RR1826-1911Modified103123.prj').read(), 'EPSG:4326', always_xy=True)
r = shapefile.Reader(f'{ATACK}/RR1826-1911Modified103123')
g = {}
for sr in r.iterShapeRecords(fields=['InOpBy', 'ExactDate']):
    inop, exacto = sr.record
    anio = exacto if exacto and exacto > 0 else inop
    pts = [[round(x, 3), round(y, 3)] for x, y in (t.transform(*p) for p in sr.shape.points)]
    l = dp(pts, 0.01)
    if len(l) >= 2:
        g.setdefault((anio, bool(exacto and exacto > 0)), []).append(l)
from shapely.geometry import MultiLineString, mapping
from shapely.ops import linemerge


def unir(ls):
    # Los segmentos de Atack son trozos cortos: unidos en cadenas largas, el mapa no los descarta por pequeños a zoom bajo.
    m = linemerge(MultiLineString(ls)).simplify(0.01)
    partes = [m] if m.geom_type == 'LineString' else list(m.geoms)
    return [[[round(x, 3), round(y, 3)] for x, y in q.coords] for q in partes if q.length > 0]


rasgos = [{'type': 'Feature', 'geometry': {'type': 'MultiLineString', 'coordinates': unir(ls)}, 'properties': {
    'pais': 'USA', 'nombre': f'Red de EE. UU. ({anio})', 'anio': anio, 'precision': 'año exacto' if ex else 'en servicio hacia (tramos de 5 años)',
    'fuente_fecha': f'Atack, Historical GIS database of U.S. Railroads ({"ExactDate" if ex else "InOpBy"})', 'url_fecha': URL,
    'fuente_geometria': 'Atack, RR1826-1911 (rev. 31-10-2023)', 'url_geometria': URL,
    'licencia': 'Sin licencia declarada; publicado por el autor para descarga libre con cita sugerida'}} for (anio, ex), ls in sorted(g.items())]
json.dump({'type': 'FeatureCollection', 'features': rasgos}, open(SALIDA, 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(rasgos), 'rasgos')
