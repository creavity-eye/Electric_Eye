"""Construye las capas «Internet 1850–2026» (public/data/internet/*.geojson) a partir de puntos fechados y citados.

Trazado ESQUEMÁTICO: arcos de círculo máximo entre puntos de amarre (y puntos de paso en el mar para no cruzar tierra).
No es la ruta real del cable. Fuentes por rasgo en `fuente`. Ejecutar: python3 scripts/internet/construir-internet.py
"""
import json, math, os

SAL = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'data', 'internet')
WP_CABLE = 'https://en.wikipedia.org/wiki/Submarine_communications_cable'
WP_TA = 'https://en.wikipedia.org/wiki/Transatlantic_telegraph_cable'
WP_TAC = 'https://en.wikipedia.org/wiki/Transatlantic_communications_cable'
BBN = 'BBN, ARPANET Completion Report (1978), cap. III §1.4.5.2, figs. 5–11'
BBN_URL = 'https://walden-family.com/bbn/arpanet-completion-report.pdf'

def gc(a, b, paso=1.0):
    """Puntos del círculo máximo de a a b (lon, lat en grados), cada ~paso grados."""
    l1, f1, l2, f2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    d = 2 * math.asin(math.sqrt(math.sin((f2 - f1) / 2) ** 2 + math.cos(f1) * math.cos(f2) * math.sin((l2 - l1) / 2) ** 2))
    n = max(1, int(math.degrees(d) / paso))
    out = []
    for i in range(n + 1):
        k = i / n
        if d == 0:
            out.append(list(a)); continue
        A = math.sin((1 - k) * d) / math.sin(d); B = math.sin(k * d) / math.sin(d)
        x = A * math.cos(f1) * math.cos(l1) + B * math.cos(f2) * math.cos(l2)
        y = A * math.cos(f1) * math.sin(l1) + B * math.cos(f2) * math.sin(l2)
        z = A * math.sin(f1) + B * math.sin(f2)
        out.append([round(math.degrees(math.atan2(y, x)), 4), round(math.degrees(math.atan2(z, math.hypot(x, y))), 4)])
    return out

def partir(linea):
    """Corta en el antimeridiano (±180) para que MapLibre no cruce el mapa entero."""
    trozos, cur = [], [linea[0]]
    for p, q in zip(linea, linea[1:]):
        if abs(q[0] - p[0]) > 180:
            s = 180 if p[0] > 0 else -180
            q2 = q[0] + (360 if s == 180 else -360)
            k = (s - p[0]) / (q2 - p[0])
            lat = round(p[1] + (q[1] - p[1]) * k, 4)
            cur.append([s, lat]); trozos.append(cur); cur = [[-s, lat]]
        cur.append(q)
    trozos.append(cur)
    return trozos

def ruta(*pts):
    lin = []
    for a, b in zip(pts, pts[1:]):
        seg = gc(a, b)
        lin += seg if not lin else seg[1:]
    return lin

def rasgo(nombre, anio, tramos, fuente, url, precision, precision_en, fin=None, nota=None, nota_en=None, nombre_en=None):
    lineas = []
    for t in tramos:
        lineas += partir(ruta(*t))
    p = {'nombre': nombre, 'nombre_en': nombre_en or nombre, 'anio': anio, 'fuente': fuente, 'url': url,
         'precision': precision, 'precision_en': precision_en, 'trazado': 'esquemático', 'trazado_en': 'schematic'}
    if fin: p['fin'] = fin
    if nota: p['nota'] = nota; p['nota_en'] = nota_en or nota
    return {'type': 'Feature', 'geometry': {'type': 'MultiLineString', 'coordinates': lineas}, 'properties': p}

# ── Telégrafo submarino 1851–1903 ───────────────────────────────────────────────
DOVER, SANGATTE = (-1.31, 51.12), (1.77, 50.95)
VALENTIA = (-10.35, 51.89)
PORTHCURNO = (-5.66, 50.04)
TEL_P = 'año de apertura (Wikipedia, con la referencia que cita)'
TEL_PE = 'opening year (Wikipedia, with the reference it cites)'
tele = [
    rasgo('Dover–Calais (Sangatte)', 1851, [[DOVER, SANGATTE]], 'Wikipedia: Submarine communications cable (Haigh, 1968)', WP_CABLE, TEL_P, TEL_PE,
          nota='Primer cable submarino con éxito (septiembre de 1851)', nota_en='First successful submarine cable (September 1851)'),
    rasgo('Portpatrick–Donaghadee', 1853, [[(-5.12, 54.84), (-5.54, 54.64)]], 'Wikipedia: Submarine communications cable', WP_CABLE, TEL_P, TEL_PE,
          nota='Primer enlace con Irlanda (23 de mayo de 1853)', nota_en='First link to Ireland (23 May 1853)'),
    rasgo('Dover–Ostende', 1853, [[DOVER, (2.92, 51.23)]], 'Wikipedia: Submarine communications cable', WP_CABLE, TEL_P, TEL_PE, nombre_en='Dover–Ostend'),
    rasgo('Orford Ness–Scheveningen', 1853, [[(1.58, 52.09), (4.27, 52.11)]], 'Wikipedia: Submarine communications cable', WP_CABLE, TEL_P, TEL_PE),
    rasgo('Primer cable transatlántico: Valentia–Terranova', 1858, [[VALENTIA, (-53.8, 47.8)]], 'Wikipedia: Transatlantic telegraph cable', WP_TA, TEL_P, TEL_PE,
          fin=1859, nombre_en='First transatlantic cable: Valentia–Newfoundland',
          nota='Funcionó unas tres semanas (16 de agosto – septiembre de 1858); desde 1859 no se dibuja',
          nota_en='Worked for about three weeks (16 August – September 1858); not drawn from 1859'),
    rasgo('Cable transatlántico de 1866: Valentia–Heart’s Content', 1866, [[VALENTIA, (-53.37, 47.88)]], 'Wikipedia: Transatlantic telegraph cable', WP_TA, TEL_P, TEL_PE,
          nombre_en='1866 transatlantic cable: Valentia–Heart’s Content', nota='Tendido por el Great Eastern; primer enlace transatlántico duradero',
          nota_en='Laid by the Great Eastern; first lasting transatlantic link'),
    rasgo('Londres–Bombay: Porthcurno–Lisboa–Gibraltar–Malta–Alejandría y Suez–Adén–Bombay', 1870,
          [[PORTHCURNO, (-11.0, 44.0), (-10.0, 39.5), (-9.33, 38.68)], [(-9.33, 38.68), (-9.4, 36.9), (-6.5, 35.95), (-5.35, 36.13)],
           [(-5.35, 36.13), (-2.0, 36.3), (11.0, 37.6), (14.51, 35.9)], [(14.51, 35.9), (29.9, 31.2)],
           [(32.55, 29.97), (33.0, 28.8), (33.7, 27.9), (34.8, 26.5), (36.5, 23.5), (38.5, 20.5), (40.5, 17.0), (42.4, 14.5), (43.4, 12.6), (45.0, 12.78)],
           [(45.0, 12.78), (72.83, 18.95)]],
          'Wikipedia: Submarine communications cable', WP_CABLE, TEL_P, TEL_PE, nombre_en='London–Bombay: Porthcurno–Lisbon–Gibraltar–Malta–Alexandria and Suez–Aden–Bombay',
          nota='Alejandría–Suez iba por tierra (no se dibuja)', nota_en='Alexandria–Suez ran overland (not drawn)'),
    rasgo('Australia: Darwin–Java', 1872, [[(130.84, -12.46), (120.0, -10.6), (115.5, -9.0), (114.37, -8.22)]], 'Wikipedia: Submarine communications cable', WP_CABLE, TEL_P, TEL_PE,
          nota='Australia enlazada con Bombay vía Singapur (1872)', nota_en='Australia linked to Bombay via Singapore (1872)'),
    rasgo('Nueva Zelanda: Sídney–Nelson', 1876, [[(151.23, -33.99), (173.32, -41.23)]], 'Wikipedia: Submarine communications cable', WP_CABLE, TEL_P, TEL_PE,
          nombre_en='New Zealand: Sydney–Nelson'),
    rasgo('Cable del Pacífico (All Red Line): Bamfield–Fanning–Fiyi–Norfolk–Australia y Nueva Zelanda', 1902,
          [[(-125.14, 48.83), (-159.37, 3.86)], [(-159.37, 3.86), (178.44, -18.14)], [(178.44, -18.14), (167.95, -29.05)],
           [(167.95, -29.05), (153.41, -27.97)], [(167.95, -29.05), (173.47, -34.98)]],
          'Wikipedia: Submarine communications cable', WP_CABLE, TEL_P, TEL_PE, nombre_en='Pacific Cable (All Red Line): Bamfield–Fanning–Fiji–Norfolk–Australia and New Zealand'),
    rasgo('San Francisco–Honolulu', 1902, [[(-122.51, 37.78), (-157.86, 21.31)]], 'Wikipedia: Submarine communications cable', WP_CABLE, TEL_P, TEL_PE,
          fin=1952, nota='En servicio hasta 1951', nota_en='In service until 1951'),
    rasgo('Honolulu–Midway', 1903, [[(-157.86, 21.31), (-177.37, 28.21)]], 'Wikipedia: Submarine communications cable', WP_CABLE, TEL_P, TEL_PE,
          fin=1952, nota='En servicio hasta 1951', nota_en='In service until 1951'),
    rasgo('Midway–Guam–Manila', 1903, [[(-177.37, 28.21), (144.75, 13.44)], [(144.75, 13.44), (120.6, 14.4)]], 'Wikipedia: Submarine communications cable', WP_CABLE, TEL_P, TEL_PE,
          fin=1941, nota='Servicio más allá de Midway abandonado en 1941', nota_en='Service beyond Midway abandoned in 1941'),
]

# ── Fibra óptica submarina 1988–2026 (solo cables con año de servicio y puntos de amarre nombrados en la fuente) ──
F_P = 'año de entrada en servicio (Wikipedia, tabla de cables transatlánticos)'
F_PE = 'ready-for-service year (Wikipedia, transatlantic cable table)'
def fib(nombre, anio, tramos, fin=None, nota=None, nota_en=None, url=WP_TAC):
    return rasgo(nombre, anio, tramos, 'Wikipedia: Transatlantic communications cable', url, F_P, F_PE, fin=fin, nota=nota, nota_en=nota_en)
BUDE, VB, LYNN, SHIRLEY, FORT = (-4.55, 50.83), (-75.98, 36.85), (-70.95, 42.47), (-72.87, 40.80), (-38.52, -3.72)
fibra = [
    fib('TAT-8', 1988, [[(-74.34, 39.60), (-30.0, 46.5)], [(-30.0, 46.5), (-4.65, 50.78)], [(-30.0, 46.5), (-4.33, 47.80)]], fin=2003,
        nota='Primer cable transatlántico de fibra; retirado en 2002. Amarres: Tuckerton (NJ), Widemouth Bay (GB), Penmarch (FR)',
        nota_en='First transatlantic fibre cable; retired 2002. Landings: Tuckerton (NJ), Widemouth Bay (GB), Penmarch (FR)',
        url='https://en.wikipedia.org/wiki/TAT-8'),
    fib('AC-1', 1998, [[(-72.88, 40.77), (-5.70, 50.08)], [(-5.70, 50.08), (-3.0, 50.6), (1.5, 51.3), (4.65, 52.48)], [(4.65, 52.48), (8.30, 54.90)]]),
    fib('Yellow / AC-2', 2000, [[(-72.94, 40.76), BUDE]]),
    fib('Atlantis-2', 2000, [[(-9.33, 38.68), (-16.55, 28.04)], [(-16.55, 28.04), (-23.51, 14.92)], [(-23.51, 14.92), (-17.44, 14.69)],
                               [(-17.44, 14.69), FORT], [FORT, (-34.0, -10.0), (-40.0, -25.0), (-50.0, -34.0), (-56.69, -36.57)]]),
    fib('Hibernia Atlantic', 2001, [[LYNN, (-63.60, 44.55)], [(-63.60, 44.55), (-10.6, 52.2), (-6.0, 53.35)], [(-6.0, 53.35), (-3.01, 53.65)], [(-6.0, 53.35), (-6.67, 55.13)]],
        nota='Amarres: Lynn, Herring Cove, Dublín, Southport, Coleraine', nota_en='Landings: Lynn, Herring Cove, Dublin, Southport, Coleraine'),
    fib('FLAG Atlantic-1', 2001, [[(-73.66, 40.60), (-2.77, 48.53)], [(-5.64, 50.06), (-73.35, 40.90)]]),
    fib('TGN-Atlantic', 2001, [[(-74.07, 40.18), (-3.0, 51.2)]]),
    fib('Apollo', 2003, [[(-74.05, 40.11), (-3.46, 48.73)], [BUDE, SHIRLEY]]),
    fib('Greenland Connect', 2009, [[(-53.80, 48.27), (-46.04, 60.72)], [(-46.04, 60.72), (-51.74, 64.18)], [(-51.74, 64.18), (-52.90, 65.41)],
                                    [(-52.90, 65.41), (-53.67, 66.94)], [(-53.67, 66.94), (-52.87, 68.71)], [(-46.04, 60.72), (-20.20, 63.53)]]),
    fib('Hibernia Express', 2015, [[(-63.57, 44.65), (-8.47, 51.90)], [(-8.47, 51.90), (-6.5, 51.6), (-3.01, 51.29)]]),
    fib('AEConnect-1', 2016, [[SHIRLEY, (-9.22, 54.21)]]),
    fib('MAREA', 2018, [[VB, (-2.93, 43.40)]]),
    fib('SACS', 2018, [[FORT, (13.23, -8.84)]]),
    fib('SAIL', 2018, [[FORT, (9.91, 2.94)]]),
    fib('Dunant', 2020, [[VB, (-1.96, 46.72)]]),
    fib('EllaLink', 2021, [[(-8.87, 37.95), FORT], [FORT, (-34.0, -10.0), (-40.0, -25.0), (-46.33, -23.96)]]),
    fib('Grace Hopper', 2022, [[(-72.94, 40.76), BUDE], [(-40.0, 44.0), (-2.93, 43.40)]],
        nota='Amarres: Nueva York, Bude, Bilbao', nota_en='Landings: New York, Bude, Bilbao'),
    fib('Amitié', 2023, [[LYNN, BUDE], [(-30.0, 46.5), (-1.24, 44.94)]]),
]

# ── ARPANET 1969–1973 (nodos en los mapas fechados de BBN) ─────────────────────────
A_P = 'presente en el mapa de BBN de {m} (pudo instalarse antes); sitio = sede de la institución'
A_PE = 'present on the BBN map of {m} (may have been installed earlier); site = institution location'
MESES = {'dic. 1969': 'Dec 1969', 'jun. 1970': 'Jun 1970', 'dic. 1970': 'Dec 1970', 'sep. 1971': 'Sep 1971', 'mar. 1972': 'Mar 1972',
         'ago. 1972': 'Aug 1972', 'sep. 1973': 'Sep 1973'}
nodos = [
    ('UCLA', 'Universidad de California, Los Ángeles', -118.4452, 34.0689, 'dic. 1969', None, 'Primer nodo (IMP n.º 1, 1969)'),
    ('SRI', 'Stanford Research Institute, Menlo Park', -122.1765, 37.4570, 'dic. 1969', None, 'Primer mensaje UCLA → SRI, 29 oct. 1969'),
    ('UCSB', 'Universidad de California, Santa Bárbara', -119.8489, 34.4140, 'dic. 1969', None, None),
    ('UTAH', 'Universidad de Utah, Salt Lake City', -111.8421, 40.7649, 'dic. 1969', None, None),
    ('BBN', 'Bolt Beranek and Newman, Cambridge (MA)', -71.1449, 42.3893, 'jun. 1970', None, None),
    ('MIT', 'Instituto Tecnológico de Massachusetts', -71.0942, 42.3601, 'jun. 1970', None, None),
    ('HARVARD', 'Universidad de Harvard', -71.1167, 42.3770, 'jun. 1970', None, None),
    ('RAND', 'RAND Corporation, Santa Mónica', -118.4912, 34.0103, 'jun. 1970', None, None),
    ('SDC', 'System Development Corporation, Santa Mónica', -118.4687, 34.0283, 'jun. 1970', None, None),
    ('LINCOLN', 'Laboratorio Lincoln del MIT, Lexington', -71.2665, 42.4588, 'dic. 1970', None, None),
    ('STANFORD', 'Universidad de Stanford', -122.1697, 37.4275, 'dic. 1970', None, None),
    ('CASE', 'Case Western Reserve, Cleveland', -81.6086, 41.5043, 'dic. 1970', None, None),
    ('CARNEGIE', 'Carnegie Mellon, Pittsburgh', -79.9428, 40.4433, 'dic. 1970', None, None),
    ('ILLINOIS', 'Universidad de Illinois, Urbana', -88.2272, 40.1020, 'sep. 1971', None, None),
    ('AMES', 'NASA Ames, Moffett Field', -122.0644, 37.4153, 'sep. 1971', None, None),
    ('MITRE', 'MITRE, McLean (VA)', -77.1600, 38.9230, 'sep. 1971', None, None),
    ('BURROUGHS', 'Burroughs, Paoli (PA)', -75.4880, 40.0420, 'sep. 1971', 1972, 'Ya no figura en el mapa de marzo de 1972'),
    ('McCLELLAN', 'Base aérea McClellan, Sacramento', -121.4006, 38.6676, 'mar. 1972', 1973, 'Ya no figura en el mapa de septiembre de 1973'),
    ('AFGWC', 'Air Force Global Weather Central, Offutt (NE)', -95.9125, 41.1183, 'mar. 1972', None, None),
    ('TINKER', 'Base aérea Tinker, Oklahoma City', -97.3866, 35.4147, 'mar. 1972', 1973, 'Ya no figura en el mapa de septiembre de 1973'),
    ('USC', 'Universidad del Sur de California', -118.2851, 34.0224, 'mar. 1972', None, None),
    ('RADC', 'Rome Air Development Center, Rome (NY)', -75.4070, 43.2340, 'mar. 1972', None, None),
    ('NBS', 'National Bureau of Standards, Gaithersburg', -77.2167, 39.1335, 'mar. 1972', None, None),
    ('ETAC', 'USAF Environmental Technical Applications Center, Washington', -77.0000, 38.8700, 'mar. 1972', None, None),
    ('NOAA', 'NOAA, Boulder (CO)', -105.2705, 40.0150, 'ago. 1972', None, 'En 1973 figura como DOCB'),
    ('BELVOIR', 'Fort Belvoir (VA)', -77.1469, 38.7119, 'ago. 1972', None, None),
    ('SAAC', 'Seismic Array Analysis Center, Alexandria (VA)', -77.0469, 38.8048, 'ago. 1972', None, 'En 1973 figura como SDAC'),
    ('ARPA', 'ARPA, Arlington (VA)', -77.0727, 38.8951, 'ago. 1972', None, None),
    ('LLL', 'Lawrence Livermore Laboratory', -121.7116, 37.6878, 'sep. 1973', None, None),
    ('LBL', 'Lawrence Berkeley Laboratory', -122.2479, 37.8762, 'sep. 1973', None, None),
    ('XEROX', 'Xerox PARC, Palo Alto', -122.1496, 37.4038, 'sep. 1973', None, None),
    ('TYMSHARE', 'Tymshare, Cupertino', -122.0322, 37.3230, 'sep. 1973', None, None),
    ('FNWC', 'Fleet Numerical Weather Central, Monterey', -121.8746, 36.5952, 'sep. 1973', None, None),
    ('UCSD', 'Universidad de California, San Diego', -117.2340, 32.8801, 'sep. 1973', None, None),
    ('USC-ISI', 'Information Sciences Institute, Marina del Rey', -118.4400, 33.9802, 'sep. 1973', None, None),
    ('RML', 'Range Measurements Laboratory, Patrick (FL)', -80.6060, 28.2350, 'sep. 1973', None, None),
    ('CCA', 'Computer Corporation of America, Cambridge (MA)', -71.0870, 42.3650, 'sep. 1973', None, None),
    ('ABERDEEN', 'Aberdeen Proving Ground (MD)', -76.1300, 39.4700, 'sep. 1973', None, None),
    ('HAWAII', 'Universidad de Hawái (enlace por satélite)', -157.8167, 21.2969, 'sep. 1973', None, 'Enlace por satélite'),
    ('NORSAR', 'NORSAR, Kjeller (Noruega)', 11.0400, 59.9760, 'sep. 1973', None, 'Primer nodo fuera de EE. UU. (satélite)'),
    ('LONDON (UCL)', 'University College London', -0.1340, 51.5246, 'sep. 1973', None, 'Por NORSAR'),
]
arpa = []
for sigla, sitio, lon, lat, mapa, fin, nota in nodos:
    p = {'nombre': sigla, 'sitio': sitio, 'anio': int(mapa[-4:]), 'mapa': mapa, 'mapa_en': MESES[mapa], 'fuente': BBN, 'url': BBN_URL,
         'precision': A_P.format(m=mapa), 'precision_en': A_PE.format(m=MESES[mapa])}
    # ARPANET se dio de baja en 1990 (Wikipedia: ARPANET, «Early packet switching network (1969–1990)»).
    p['fin'] = fin or 1990
    if nota: p['nota'] = nota
    arpa.append({'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [lon, lat]}, 'properties': p})

# ── Hitos: rótulo breve con el año de cada cable importante, en un punto del mar sobre su trazado ──
def mitad(f):
    l = max(f['geometry']['coordinates'], key=len)
    return l[len(l) // 2]
HITOS = [(tele, 'Primer cable transatlántico', '1858 · 1866'), (tele, 'Dover–Calais', '1851'), (tele, 'Londres–Bombay', '1870'),
         (tele, 'Cable del Pacífico', '1902'), (tele, 'San Francisco–Honolulu', '1902'), (fibra, 'TAT-8', 'TAT-8 · 1988'),
         (fibra, 'MAREA', 'MAREA · 2018'), (fibra, 'SACS', 'SACS · 2018'), (fibra, 'Amitié', 'Amitié · 2023')]
hitos = []
for fs, clave, texto in HITOS:
    f = next(x for x in fs if x['properties']['nombre'].startswith(clave))
    q = f['properties']
    p = {'nombre': texto, 'anio': q['anio'], 'fuente': q['fuente'], 'url': q['url'], 'precision': q['precision'], 'precision_en': q['precision_en']}
    if q.get('fin') and q['fin'] - q['anio'] > 3: p['fin'] = q['fin']  # el de 1858 no: el rótulo «1858 · 1866» sigue con el de 1866
    hitos.append({'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': mitad(f)}, 'properties': p})
arpa_h = next(x for x in arpa if x['properties']['nombre'] == 'UCLA')
hitos.append({'type': 'Feature', 'geometry': arpa_h['geometry'], 'properties': {**{k: arpa_h['properties'][k] for k in ('anio', 'fin', 'fuente', 'url', 'precision', 'precision_en')}, 'nombre': 'ARPANET · 1969'}})

os.makedirs(SAL, exist_ok=True)
for nom, fs in (('telegrafo-submarino-1851-1903', tele), ('fibra-submarina-1988-2026', fibra), ('arpanet-1969-1973', arpa), ('hitos-1851-2023', hitos)):
    with open(os.path.join(SAL, nom + '.geojson'), 'w', encoding='utf-8') as fh:
        json.dump({'type': 'FeatureCollection', 'features': fs}, fh, ensure_ascii=False, separators=(',', ':'))
    print(nom, len(fs))
