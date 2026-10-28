# public/data/ferrocarriles/alta-velocidad-1964-2026.geojson: líneas de alta velocidad y grandes túneles con fecha oficial.
# Geometría: OpenStreetMap (ODbL), relación completa bajada de https://api.openstreetmap.org/api/0.6/relation/<id>/full.json.
# Fecha: fuente oficial (operador o gobierno) citada en `url_fecha` (docs/ferrocarriles/FUENTES.md, tabla 6).
# Uso: python3 -I scripts/ferrocarriles/preparar_alta_velocidad.py <carpeta_con_json_osm> <salida.geojson>
import json, sys
from shapely.geometry import LineString, MultiLineString, mapping
from shapely.ops import linemerge, unary_union

ODBL = 'ODbL 1.0 (© colaboradores de OpenStreetMap)'
LINEAS = [
  # id, rel, nombre, nombre_en, apertura, pais, fuente_fecha, url_fecha, filtro, nota
  ('tokaido-shinkansen', 5263977, 'Tōkaidō Shinkansen Tokio–Shin-Ōsaka', 'Tōkaidō Shinkansen Tokyo–Shin-Ōsaka', '1964-10-01', 'JPN',
   'MLIT, Libro blanco del transporte 1965 («東海道新幹線は,昭和39年10月1日開業»)', 'https://www.mlit.go.jp/hakusyo/transport/shouwa40/ind040103/002.html',
   'rail', 'Trazado actual de OSM; el de 1964 es el mismo salvo retoques locales.'),
  ('ave-madrid-sevilla', 1254828, 'AVE Madrid–Sevilla', 'AVE Madrid–Seville', '1992-04-21', 'ESP',
   'Fundación de los Ferrocarriles Españoles (Vía Libre), «30 años del AVE en España 1992-2022»', 'https://vialibre-ffe.com/pdf/2023_30_a%C3%B1os_AVE_Espa%C3%B1a.pdf',
   'rail', 'Fecha de entrada en servicio comercial.'),
  ('tunel-canal-mancha', 2147197, 'Túnel del Canal de la Mancha', 'Channel Tunnel', '1994-05-06', 'GBR/FRA',
   'Getlink (operador), «1994–2024 The Channel Tunnel – 30 years of unique history»', 'https://press.getlinkgroup.com/news/1994-2024-the-channel-tunnel-30-years-of-unique-history-d776-0791e.html',
   'tunel', 'Inauguración; solo los dos tubos ferroviarios.'),
  ('thsr-taiwan', 4500371, 'Alta velocidad de Taiwán (THSR)', 'Taiwan High Speed Rail', '2007-01-05', 'TWN',
   'Gobierno de la ciudad de Taichung (Urban Development Bureau)', 'https://www.ud.taichung.gov.tw/1156368/post',
   'rail', 'Sin el ramal Taipéi–Nangang (abierto después): se recorta al este de 121,52° E.'),
  ('pekin-shanghai', 356778, 'Alta velocidad Pekín–Shanghái', 'Beijing–Shanghai high-speed railway', '2011-06-30', 'CHN',
   'China Daily, portal del Gobierno (govt.chinadaily.com.cn), con datos de Xinhua: «Since its opening on June 30, 2011»', 'https://govt.chinadaily.com.cn/s/201907/02/WS5d1ab352498e5314096b6847/over-1b-trips-on-beijing-shanghai-high-speed-railway.html',
   'rail', 'Línea completa de 1 318 km abierta de una vez.'),
  ('tunel-base-gotardo', 6283450, 'Túnel de base del San Gotardo', 'Gotthard Base Tunnel', '2016-06-01', 'CHE',
   'AlpTransit Gotthard AG, folleto «Gottardo 2016» (entrega el 1-6-2016; servicio comercial el 11-12-2016)', 'https://www.alptransit-portal.ch/Storages/User/Meilensteine/Pin_051/Dokumente_051/Gottardo_2016_Booklet_RZ_GzD_0505_ENG_WEB.pdf',
   'tunel', 'Apertura oficial; servicio comercial desde el 11-12-2016.'),
]

def geometria(d, filtro, rid):
  nodos = {e['id']: (e['lon'], e['lat']) for e in d['elements'] if e['type'] == 'node'}
  segs = []
  for e in d['elements']:
    if e['type'] != 'way': continue
    t = e.get('tags', {})
    if t.get('railway') != 'rail': continue
    if t.get('service') in ('siding', 'yard', 'spur', 'crossover'): continue
    if filtro == 'tunel' and t.get('tunnel') != 'yes': continue
    pts = [nodos[n] for n in e['nodes'] if n in nodos]
    if rid == 4500371: pts = [p for p in pts if not (p[0] > 121.52 and p[1] > 25.03)]
    if len(pts) >= 2: segs.append(LineString(pts))
  g = linemerge(unary_union(segs)).simplify(0.002, preserve_topology=False)
  ls = [g] if g.geom_type == 'LineString' else list(g.geoms)
  ls = [l for l in ls if l.length > 0.01]
  return MultiLineString(ls)

carpeta, salida = sys.argv[1], sys.argv[2]
fs = []
for (i, rid, n, ne, ap, pais, ff, uf, filtro, nota) in LINEAS:
  d = json.load(open(f'{carpeta}/{rid}.json'))
  g = geometria(d, filtro, rid)
  fs.append({'type': 'Feature', 'geometry': {'type': 'MultiLineString', 'coordinates': [[[round(x, 4), round(y, 4)] for x, y in l.coords] for l in g.geoms]},
    'properties': {'id': i, 'nombre': n, 'nombre_en': ne, 'apertura': ap, 'anio': int(ap[:4]), 'pais': pais, 'categoria': 'alta_velocidad' if filtro == 'rail' else 'tunel',
      'fuente_fecha': ff, 'url_fecha': uf, 'fuente_geometria': f'OpenStreetMap, relación {rid}', 'url_geometria': f'https://www.openstreetmap.org/relation/{rid}',
      'licencia': ODBL, 'nota': nota}})
  print(i, len(g.geoms), 'tramos', round(sum(l.length for l in g.geoms), 2), '°')
json.dump({'type': 'FeatureCollection', 'descripcion': 'Alta velocidad y grandes túneles 1964–2026: geometría OSM (ODbL), fecha oficial citada. Lo que no tiene fuente oficial leída no está aquí (HUECO, docs/ferrocarriles/FUENTES.md).',
  'features': fs}, open(salida, 'w'), ensure_ascii=False, separators=(',', ':'))
