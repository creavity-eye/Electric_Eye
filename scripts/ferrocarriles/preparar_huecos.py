# Tanda 4 «huecos» (FUENTES.md §11 quater): Alemania y Francia 1827–1846, Reino Unido tras 1851, China, Australia, Turquía,
# Irán, Sudeste asiático, México, Seikan, TGV Sud-Est completo y líneas pioneras (Saint-Étienne–Lyon por tramos, Tsarskoye
# Selo, F. C. Oeste, Valparaíso–Santiago).
# Dos vías de trazado, ambas sobre OSM actual (ODbL):
#  A) Wikidata enlaza la línea a una relación OSM (P402): se toma la relación entera (rel/<id>.json, API relation/full).
#  B) Sin P402 pero con estaciones terminales (P559 + P625): camino más corto por vías OSM (railway=rail|narrow_gauge|
#     disused|preserved) bajado de Overpass en un pasillo alrededor de los terminales (op/<clave>.json); se rechaza si la
#     estación queda a > 3 km de la vía, si no hay conexión o si el camino da un rodeo > 1,6 × la recta.
#    Si el pasillo recto no basta, via.json da ciudades de paso (Colmar/Mulhouse, Nîmes/Montpellier, Ahvaz…) y el pasillo
#    sigue esa polilínea (rodeo máx. 1,8 × la suma de rectas). Huecos de digitalización < 500 m se saltan en recta.
# Fecha: Wikidata P1619 (CC0, consulta en vivo 02-11-2026) o la fuente citada en MANUAL. Nunca se inventa un año.
# Uso: python3 -I scripts/ferrocarriles/preparar_huecos.py <carpeta con sel.json, jobs.json, rel/, op/ y ruta.py>
import json
import sys
from pathlib import Path

from shapely.geometry import LineString, mapping
from shapely.ops import linemerge, unary_union

RAIZ = Path(__file__).resolve().parents[2]
SAL = RAIZ / 'public/data/ferrocarriles/1800-2000'
D = Path(sys.argv[1])
sys.path.insert(0, str(Path(__file__).resolve().parent))
import ruta_vias  # noqa: E402
from ruta_vias import trazar  # noqa: E402
ruta_vias.RAIZ_DATOS = str(D)

PAIS = {'Q183': ('Alemania', 'Germany'), 'Q142': ('Francia', 'France'), 'Q148': ('China', 'China'), 'Q408': ('Australia', 'Australia'),
        'Q43': ('Turquía', 'Turkey'), 'Q794': ('Irán', 'Iran'), 'Q145': ('Reino Unido', 'United Kingdom'), 'Q869': ('Tailandia', 'Thailand'),
        'Q881': ('Vietnam', 'Vietnam'), 'Q833': ('Malasia', 'Malaysia'), 'Q252': ('Indonesia', 'Indonesia'), 'Q836': ('Birmania', 'Myanmar'),
        'Q928': ('Filipinas', 'Philippines'), 'Q17': ('Japón', 'Japan'), 'Q96': ('México', 'Mexico'), 'Q414': ('Argentina', 'Argentina'),
        'Q298': ('Chile', 'Chile'), 'Q159': ('Rusia', 'Russia')}
# Líneas de Wikidata que abarcan cientos de km construidos durante décadas: un solo año engañaría → no se dibujan (hueco).
NO_Q = {'Q3239712', 'Q802972', 'Q802974', 'Q317129', 'Q314970', 'Q314958', 'Q803148', 'Q559037', 'Q639128'}
PREC = ('año de apertura de la línea (primer tramo); trazado actual completo', 'opening year of the line (first section); full current route')
WD = 'https://www.wikidata.org/wiki/'
# Trazados manuales (vía B) con fecha citada. (clave, año, nombre ES, nombre EN, país, precisión ES, EN, fuente, url, licencia, capa)
URL_ARA = 'https://patrimoine.auvergnerhonealpes.fr/dossier/pdf/1b68ca6d-99e3-40f6-bea9-7b1ffa555d2d/voie-ferree.pdf'
F_ARA = 'Fecha: Inventaire général du patrimoine culturel, Région Auvergne-Rhône-Alpes, dossier «voie ferrée» (Saint-Étienne–Lyon)'
URL_LGV = 'https://www.fern-express.de/wp/wp-content/uploads/2015/07/Heft-II-2015_FE_TGV_01.pdf'
MANUAL = [
    ('sel-1', 1830, 'Saint-Étienne–Lyon: Rive-de-Gier–Givors', 'Saint-Étienne–Lyon: Rive-de-Gier–Givors', 'Q142',
     'tramo terminado el 28-6-1830 (mercancías); trazado actual', 'section completed 28 June 1830 (freight); current route', F_ARA, URL_ARA, 'francia'),
    ('sel-2', 1832, 'Saint-Étienne–Lyon: Givors–Lyon-Perrache', 'Saint-Étienne–Lyon: Givors–Lyon-Perrache', 'Q142',
     'tramo terminado el 3-4-1832; trazado actual', 'section completed 3 April 1832; current route', F_ARA, URL_ARA, 'francia'),
    ('sel-3', 1832, 'Saint-Étienne–Lyon: Saint-Étienne–Rive-de-Gier', 'Saint-Étienne–Lyon: Saint-Étienne–Rive-de-Gier', 'Q142',
     'tramo terminado el 1-10-1832 (línea completa el 15-12-1832); trazado actual', 'section completed 1 Oct 1832 (whole line 15 Dec 1832); current route', F_ARA, URL_ARA, 'francia'),
    ('tsarskoye', 1837, 'Ferrocarril de Tsárskoye Seló (San Petersburgo–Pávlovsk)', 'Tsarskoye Selo Railway (Saint Petersburg–Pavlovsk)', 'Q159',
     'año de apertura (Wikidata Q148083 P1619); trazado actual de la línea de Vítebsk entre sus terminales', 'opening year (Wikidata Q148083 P1619); current Vitebsk line route between its termini',
     'Fecha: Wikidata Q148083 (P1619, CC0); terminales Q1238406 y Q4341790 (P559/P625)', WD + 'Q148083', 'mundo'),
    ('oeste', 1857, 'F. C. Oeste de Buenos Aires (Once–Floresta)', 'Buenos Aires Western Railway (Once–Floresta)', 'Q414',
     'año de apertura (Wikidata Q4985551 P1619); trazado actual Once–Floresta del Sarmiento: falta el tramo de la estación del Parque (desaparecido)',
     'opening year (Wikidata Q4985551 P1619); today\'s Sarmiento line Once–Floresta: the vanished Parque station stretch is missing',
     'Fecha: Wikidata Q4985551 (P1619, CC0)', WD + 'Q4985551', 'mundo'),
    ('valpo', 1863, 'Ferrocarril Valparaíso–Santiago', 'Valparaíso–Santiago railway', 'Q298',
     'fecha de apertura completa 14-9-1863 (Wikidata Q5860760 P1619); trazado actual por Quillota y Llay-Llay', 'full opening 14 Sep 1863 (Wikidata Q5860760 P1619); current route via Quillota and Llay-Llay',
     'Fecha: Wikidata Q5860760 (P1619, CC0); terminales Q4384922 y Q5400037', WD + 'Q5860760', 'mundo'),
    ('mexicano', 1873, 'Ferrocarril Mexicano (México–Veracruz)', 'Mexican Railway (Mexico City–Veracruz)', 'Q96',
     'año de apertura (Wikidata Q6825977 P1619); trazado actual por Apizaco y Orizaba; las Cumbres de Maltrata (Esperanza–Boca del Monte, ~16 km) sin vía en OSM: hueco', 'opening year (Wikidata Q6825977 P1619); current route via Apizaco and Orizaba; the Maltrata incline (Esperanza–Boca del Monte, ~16 km) has no OSM track: gap',
     'Fecha: Wikidata Q6825977 (P1619, CC0)', WD + 'Q6825977', 'mundo'),
    ('mendoza', 1923, 'Ramal Mendoza–Eugenio Bustos', 'Mendoza–Eugenio Bustos branch', 'Q414',
     'año de apertura (Wikidata Q28503212 P1619); su relación OSM 1687625 fue borrada: camino más corto por las vías actuales (en uso o en desuso) entre sus terminales',
     'opening year (Wikidata Q28503212 P1619); its OSM relation 1687625 was deleted: shortest path along current (active or disused) tracks between its termini',
     'Fecha: Wikidata Q28503212 (P1619, CC0); terminales Q18417796 y Q131294314 (P559/P625)', WD + 'Q28503212', 'mundo'),
]
MANUAL_LGV = [('lgv-1981', 1981, 'LGV Sud-Est: Saint-Florentin–Sathonay', 'LGV Sud-Est: Saint-Florentin–Sathonay', '22-9-1981 (servicio comercial 27-9-1981)', '22 Sep 1981 (commercial service 27 Sep 1981)'),
              ('lgv-1983', 1983, 'LGV Sud-Est: Combs-la-Ville/Lieusaint–Saint-Florentin', 'LGV Sud-Est: Combs-la-Ville/Lieusaint–Saint-Florentin', '25-9-1983 (línea completa)', '25 Sep 1983 (whole line complete)')]


def r(c):
    return [round(c[0], 5), round(c[1], 5)]


def geom(lines):
    u = unary_union(lines)
    g = mapping((linemerge(u) if u.geom_type == 'MultiLineString' else u).simplify(0.0009, preserve_topology=False))
    if g['type'] == 'LineString':
        return {'type': 'LineString', 'coordinates': [r(c) for c in g['coordinates']]}
    if g['type'] == 'MultiLineString':
        return {'type': 'MultiLineString', 'coordinates': [[r(c) for c in l] for l in g['coordinates'] if len(l) > 1]}
    return None


def ways(rid, seen):
    p = D / 'rel' / f'{rid}.json'
    if rid in seen or not p.exists():
        return []
    seen.add(rid)
    try:
        el = json.load(open(p))['elements']
    except ValueError:
        return []
    n = {e['id']: (e['lon'], e['lat']) for e in el if e['type'] == 'node'}
    w = {e['id']: e for e in el if e['type'] == 'way'}
    out = []
    for e in el:
        if e['type'] == 'relation' and str(e['id']) == rid:
            for m in e['members']:
                if m['type'] == 'way' and m['ref'] in w and m.get('role', '') not in ('platform', 'stop'):
                    c = [n[x] for x in w[m['ref']]['nodes'] if x in n]
                    if len(c) > 1:
                        out.append(LineString(c))
                elif m['type'] == 'relation':
                    out += ways(str(m['ref']), seen)
    return out


capas = {'mundo': [], 'alemania': [], 'francia': [], 'japon': [], 'alta': []}
sin = []
CAPA = {'Q183': 'alemania', 'Q142': 'francia', 'Q17': 'japon'}


def rasgo(g, anio, es, en, c, prec, fuente, url, lic, **extra):
    pe, pn = PAIS[c]
    return {'type': 'Feature', 'geometry': g, 'properties': {'anio': anio, 'precision': prec[0], 'precision_en': prec[1], 'nombre': es, 'nombre_en': en,
            **extra, 'pais': pe, 'pais_en': pn, 'fuente': fuente, 'url_fuente': url, 'licencia': lic}}


# A) relaciones OSM enlazadas por Wikidata
for q, it in json.load(open(D / 'sel.json')).items():
    ls, seen = [], set()
    for o in it['osm']:
        ls += ways(o, seen)
    g = geom(ls) if ls else None
    if not g:
        sin.append((q, it['n'], 'relación OSM vacía'))
        continue
    es = it['es'] or it['n']
    if q == 'Q99250':
        es, prec = 'Túnel Seikan', ('fecha de apertura 13-3-1988 (Wikidata P1619)', 'opened 13 March 1988 (Wikidata P1619)')
    else:
        prec = PREC
    capas[CAPA.get(it['c'], 'mundo')].append(rasgo(g, it['y'], es, it['n'], it['c'], prec,
        f"Fecha: Wikidata {q} (P1619, CC0) · trazado: © colaboradores de OpenStreetMap, relación {', '.join(it['osm'])} (ODbL)",
        WD + q, 'ODbL 1.0 (trazado OSM) + CC0 (Wikidata)', wikidata=q))
# B) terminales de Wikidata + camino más corto
# Puntos de paso (ciudades por las que pasa la línea; solo guían el pasillo y el camino, no fechan nada): via.json.
VIA = json.load(open(D / 'via.json')) if (D / 'via.json').exists() else {}
for j in json.load(open(D / 'jobs.json')):
    clave = f"v-{j['q']}" if j['q'] in VIA and (D / 'op' / f"v-{j['q']}.json").exists() else j['q']
    if j['q'] in NO_Q or not (D / 'op' / f'{clave}.json').exists():
        continue
    pts = [j['pts'][0][1:]] + [tuple(x) for x in VIA.get(j['q'], [])] * (clave != j['q']) + [j['pts'][1][1:]]
    co, info = trazar(clave, pts, rodeo=1.8 if len(pts) > 2 else 1.6)
    if co is None:
        sin.append((j['q'], j['n'], info))
        continue
    g = geom([LineString(co)])
    a, b = j['pts']
    capas[CAPA.get(j['c'], 'mundo')].append(rasgo(g, j['y'], j['n'], j['n'], j['c'], PREC,
        f"Fecha: Wikidata {j['q']} (P1619, CC0) · trazado: © colaboradores de OpenStreetMap (ODbL), camino más corto por las vías entre los terminales {a[0]} y {b[0]} (P559)",
        WD + j['q'], 'ODbL 1.0 (trazado OSM) + CC0 (Wikidata)', wikidata=j['q'], largo_km=info))
for k, anio, es, en, c, pe_, pn_, fuente, url, capa in MANUAL:
    if not (D / 'op' / f'm-{k}.json').exists():
        sin.append((k, es, 'sin descarga')); continue
    import json as _j
    pts = {'sel-1': [(4.6175, 45.5267), (4.7700, 45.5900)], 'sel-2': [(4.7700, 45.5900), (4.8263, 45.7486)], 'sel-3': [(4.3990, 45.4436), (4.6175, 45.5267)],
           'tsarskoye': [(30.32889, 59.91997), (30.44761, 59.68893)], 'oeste': [(-58.4089, -34.6086), (-58.483, -34.628)],
           'valpo': [(-71.62646, -33.03886), (-71.25, -32.88), (-70.96, -32.84), (-70.93, -33.08), (-70.6546, -33.43217)],
           'mexicano': [(-99.152, 19.448), (-98.75, 19.69), (-98.14, 19.41), (-97.361, 18.857), None, (-97.263, 18.746), (-97.10, 18.85), (-96.93, 18.89), (-96.135, 19.20)],
           'mendoza': [(-68.84808, -32.88286), (-69.06843, -33.77991)]}[k]
    # None = corte: las Cumbres de Maltrata (Esperanza–Boca del Monte, ~16 km) no tienen vía en OSM → se deja el hueco.
    trozos, cur = [], []
    for q in pts:
        if q is None:
            trozos.append(cur); cur = []
        else:
            cur.append(q)
    trozos.append(cur)
    res = [trazar(f'm-{k}', t, rodeo=1.8 if len(t) > 2 else 1.6) for t in trozos]
    malo = next((r_[1] for r_ in res if r_[0] is None), None)
    if malo:
        sin.append((k, es, malo)); continue
    co, info = None, sum(r_[1] for r_ in res)
    capas[capa].append(rasgo(geom([LineString(r_[0]) for r_ in res]), anio, es, en, c, (pe_, pn_), fuente + ' · trazado: © colaboradores de OpenStreetMap (ODbL), camino más corto por las vías',
                             url, 'ODbL 1.0 (trazado OSM) + CC0 / cita de la fecha', tramo=k, largo_km=info))
for k, anio, es, en, fe, fn in MANUAL_LGV:
    pts = {'lgv-1981': [(3.73, 47.99), (4.88, 45.84)], 'lgv-1983': [(2.58, 48.62), (3.73, 47.99)]}[k]
    co, info = trazar(f'm-{k}', pts) if (D / 'op' / f'm-{k}.json').exists() else (None, 'sin descarga')
    if co is None:
        sin.append((k, es, info)); continue
    capas['alta'].append({'type': 'Feature', 'geometry': geom([LineString(co)]), 'properties': {
        'anio': anio, 'precision': f'fecha exacta ({fe})', 'precision_en': f'exact date ({fn})', 'nombre': es, 'nombre_en': en, 'tramo': k,
        'fuente': 'Fecha: Fern-Express 2/2015 «TGV» (tabla de tramos) y Groupe SNCF · trazado: © colaboradores de OpenStreetMap, relación 270176 (P402 de Wikidata Q585219; ODbL), cortada en el punto de la LGV más cercano a Saint-Florentin',
        'url_fuente': URL_LGV, 'licencia': 'ODbL 1.0 (trazado OSM)'}})

ARCH = {'mundo': 'abiertas-mundo', 'alemania': 'abiertas-alemania', 'francia': 'abiertas-francia', 'japon': 'abiertas-japon', 'alta': 'alta-velocidad-1964-2000'}
for k, nuevas in capas.items():
    p = SAL / f'{ARCH[k]}.geojson'
    fc = json.load(open(p))
    ids = {(f['properties'].get('wikidata'), f['properties'].get('tramo')) for f in nuevas}
    viejas = [f for f in fc['features'] if (f['properties'].get('wikidata'), f['properties'].get('tramo')) not in ids]
    todas = sorted(viejas + nuevas, key=lambda f: f['properties']['anio'])
    json.dump({'type': 'FeatureCollection', 'features': todas}, open(p, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(k, len(viejas), '+', len(nuevas), sorted({f['properties']['anio'] for f in todas})[:1], max(f['properties']['anio'] for f in todas))
print('NO SE DIBUJAN:')
for s in sin:
    print(' ', *s)
