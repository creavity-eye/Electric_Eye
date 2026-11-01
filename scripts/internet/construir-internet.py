"""Construye las capas «Internet 1850–2026» (public/data/internet/*.geojson) a partir de puntos fechados y citados.

Trazado ESQUEMÁTICO: arcos de círculo máximo entre puntos de amarre (y puntos de paso en el mar para no cruzar tierra).
No es la ruta real del cable. Fuentes por rasgo en `fuente`. Ejecutar: python3 scripts/internet/construir-internet.py
"""
import json, math, os

SAL = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'data', 'internet')
WP_CABLE = 'https://en.wikipedia.org/wiki/Submarine_communications_cable'
WP_TA = 'https://en.wikipedia.org/wiki/Transatlantic_telegraph_cable'
WP_TAC = 'https://en.wikipedia.org/wiki/Transatlantic_communications_cable'
BBN = 'BBN, ARPANET Completion Report (1978), cap. III §1.4.5.2, figs. 5–15'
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


# ── Fibra óptica fuera del Atlántico (Pacífico, Índico / Asia–Europa, intra-Asia, vuelta a África) ──────────────
# Amarres: los que nombra el artículo de Wikipedia de cada cable (lista o tabla «Landing points»); coordenada = la de la
# localidad (±5 km). Trazado ESQUEMÁTICO: arcos de círculo máximo con puntos de paso en el mar; el orden de los tramos
# entre amarres no lo da la fuente. El mapa de TeleGeography (CC BY-NC-SA) no se usa.
FM_P = 'año de entrada en servicio (fuente citada); amarres del artículo de Wikipedia del cable'
FM_PE = 'ready-for-service year (cited source); landings from the cable\'s Wikipedia article'
WP = 'https://en.wikipedia.org/wiki/'
def fm(nombre, anio, tramos, url, fuente, fin=None, nota=None, nota_en=None, nombre_en=None):
    return rasgo(nombre, anio, tramos, fuente, url, FM_P, FM_PE, fin=fin, nota=nota, nota_en=nota_en, nombre_en=nombre_en)
# Amarres (lon, lat)
CHIKURA, NINOMIYA, SHIMA, MIURA, KITAIB, MIYAZ = (139.95, 34.95), (139.26, 35.28), (136.83, 34.30), (139.62, 35.14), (140.75, 36.80), (131.47, 31.91)
BANDON, SLO, MORRO, NEDONNA, LA = (-124.41, 43.12), (-120.75, 35.20), (-120.85, 35.37), (-123.93, 45.63), (-118.40, 33.85)
KEAWAULA, KAHE, SPENCER, TUMON = (-158.25, 21.55), (-158.13, 21.35), (-155.83, 20.03), (144.80, 13.51)
TAMSUI, CHONGMING, NANHUI, SHANTOU, LANTAU, CAPE_AG, BUSAN, GEOJE = (121.42, 25.18), (121.90, 31.55), (121.95, 30.95), (116.75, 23.30), (113.92, 22.24), (114.26, 22.21), (129.10, 35.08), (128.70, 34.85)
BATANGAS, KUANTAN, KATONG, TUAS, MALACCA, PENANG, BUTTERW = (121.00, 13.72), (103.36, 3.80), (103.90, 1.30), (103.63, 1.31), (102.25, 2.19), (100.33, 5.42), (100.37, 5.40)
SATUN, SONGKHLA, MEDAN, DUMAI, SIHANOUK, VUNGTAU = (100.05, 6.62), (100.60, 7.20), (98.70, 3.70), (101.45, 1.68), (103.50, 10.62), (107.08, 10.35)
SYD_A, SYD_B, SUVA, WHENUA, TAKAP = (151.25, -33.95), (151.29, -33.77), (178.44, -18.14), (174.55, -36.78), (174.80, -36.79)
PORTHC, ESTEPONA, PALERMO, ALEX, ABUTALAT, SUEZ, ZAFARANA, AQABA, JEDDAH, YANBU = (-5.66, 50.04), (-5.15, 36.42), (13.36, 38.13), (29.90, 31.20), (29.60, 30.95), (32.55, 29.95), (32.65, 29.11), (35.00, 29.52), (39.15, 21.50), (38.05, 24.08)
FUJ, MUMBAI, KARACHI, MUSCAT, QALHAT, ALBUSTAN, DOHA, DJIB, ADEN, HUDAYDAH = (56.36, 25.12), (72.82, 18.95), (66.98, 24.82), (58.40, 23.62), (59.37, 22.70), (58.61, 23.57), (51.53, 25.29), (43.15, 11.60), (45.03, 12.78), (42.94, 14.80)
MARSEILLE, TOULON, CATANIA, BARI, CHANIA, MARMARIS, ANNABA, BIZERTE, YEROSK, MAZARA, TETUAN, SESIMBRA, PENMARCH, GOONH, OSTEND, NORDEN = (
    (5.37, 43.30), (5.93, 43.12), (15.09, 37.50), (16.87, 41.13), (24.02, 35.52), (28.27, 36.85), (7.77, 36.90), (9.87, 37.27), (32.47, 34.75),
    (12.59, 37.65), (-5.30, 35.60), (-9.10, 38.44), (-4.37, 47.80), (-5.25, 50.03), (2.92, 51.23), (7.20, 53.60))
COLOMBO, MLAVINIA, MATARA, KOCHI, CHENNAI, COX, KUAKATA, NGWESAUNG, PYAPON = (79.85, 6.93), (79.86, 6.84), (80.55, 5.95), (76.25, 9.95), (80.29, 13.08), (91.98, 21.43), (90.12, 21.82), (94.38, 16.86), (95.68, 16.29)
JAKARTA, PERTH, MERSING, TUNGKU, DANANG, TAIPA, DEEPWATER, FANGSHAN, TOUCHENG, SHANGHAI, OKINAWA = (
    (106.83, -6.10), (115.75, -31.95), (103.84, 2.43), (114.93, 4.97), (108.22, 16.07), (113.56, 22.16), (114.18, 22.24), (120.60, 22.26), (121.82, 24.85),
    (121.90, 31.30), (127.80, 26.33))
# Puntos de paso en el mar (corredores)
IB = [(-6.0, 49.0), (-10.8, 44.0), (-10.0, 38.0), (-9.4, 36.6), (-6.5, 35.95)]                 # Canal de la Mancha → Gibraltar
MED_W = [(-2.0, 36.3), (5.0, 37.6), (11.0, 37.6), (12.2, 36.9)]                                # Alborán → canal de Sicilia
MED_E = [(15.0, 35.4), (22.0, 34.3), (27.0, 32.8)]                                               # Jónico → Alejandría
RED = [(33.0, 28.8), (33.9, 27.6), (34.8, 26.4), (36.5, 23.5), (38.4, 21.2), (40.5, 17.0), (42.0, 14.6), (43.4, 12.6)]   # Suez → Bab el-Mandeb
ARAB = [(45.5, 12.3), (51.5, 13.3), (55.0, 15.6), (57.8, 18.2), (60.0, 22.4)]                     # Adén → Ras al-Hadd
MUMB_SL = [(72.4, 15.0), (74.8, 10.5), (76.4, 7.4), (79.0, 5.6)]                                 # Bombay → sur de Sri Lanka
BENGAL = [(81.8, 5.6), (88.0, 6.0), (94.4, 6.4), (97.5, 6.4)]                                    # Sri Lanka → estrecho de Malaca
MALACA = [(98.6, 5.4), (100.2, 3.8), (101.3, 2.6), (102.6, 1.6), (103.5, 1.15)]                  # Malaca → Singapur
SCS = [(104.6, 1.4), (105.5, 4.5), (106.2, 7.5), (109.5, 10.5), (112.5, 16.0), (114.2, 20.6)]    # Singapur → Hong Kong
FORMOSA = [(117.5, 22.6), (119.6, 24.2), (121.0, 27.0), (122.6, 29.8)]                           # Hong Kong → estrecho de Taiwán → Shanghái
SUR_JP = [(129.3, 33.8), (129.6, 31.6), (131.0, 30.6), (133.5, 32.2), (135.5, 33.2), (138.6, 34.4)]   # estrecho de Corea → sur de Japón

fibra_mundo = [
    # Pacífico
    fm('TPC-5CN', 1996, [[NINOMIYA, (139.6, 34.6), (141.5, 34.3), BANDON], [BANDON, (-125.6, 40.3), (-122.5, 35.6), SLO], [SLO, KEAWAULA],
                         [KEAWAULA, TUMON], [TUMON, (133.0, 28.5), (132.0, 31.0), MIYAZ], [MIYAZ, (132.3, 31.0), (135.5, 33.2), (138.6, 34.4), (139.2, 34.55), (139.25, 35.05), NINOMIYA]],
       WP + 'TPC-5CN', 'Wikipedia: TPC-5CN (KDDI, «The Entire TPC-5CN to Begin Service», 1996)',
       nota='En servicio desde el 31 de diciembre de 1996. Amarres: Ninomiya, Bandon, San Luis Obispo, Keawaula (Oahu), Tumon (Guam), Miyazaki',
       nota_en='In service from 31 December 1996. Landings: Ninomiya, Bandon, San Luis Obispo, Keawaula (Oahu), Tumon (Guam), Miyazaki'),
    fm('Southern Cross', 2000, [[SYD_A, (152.5, -34.6), (172.0, -38.0), (173.5, -36.9), WHENUA], [TAKAP, (176.0, -35.5), SPENCER], [SPENCER, MORRO],
                                [KAHE, NEDONNA], [SUVA, (178.7, -18.4), (179.6, -17.5), KAHE], [SYD_B, SUVA], [SPENCER, (-156.9, 20.4), KAHE]],
       WP + 'Southern_Cross_Cable', 'Wikipedia: Southern Cross Cable',
       nota='Segmentos A, C, D, F, G1, G2 e I de la fuente. Amarres: Sídney (Alexandria y Brookvale), Suva, Whenuapai, Takapuna, Kahe Point, Spencer Beach, Nedonna Beach, Morro Bay',
       nota_en='Segments A, C, D, F, G1, G2 and I of the source. Landings: Sydney (Alexandria and Brookvale), Suva, Whenuapai, Takapuna, Kahe Point, Spencer Beach, Nedonna Beach, Morro Bay'),
    fm('Unity', 2010, [[CHIKURA, (141.0, 34.3), (-121.5, 33.6), LA]], WP + 'Unity_(cable_system)', 'Wikipedia: Unity (cable system)',
       nota='Listo para el servicio en abril de 2010. La fuente da Chikura y «Los Ángeles» (punto en la costa de Los Ángeles)',
       nota_en='Ready for service in April 2010. The source gives Chikura and «Los Angeles» (point on the Los Angeles coast)'),
    fm('FASTER', 2016, [[BANDON, (141.5, 34.0), (140.3, 34.6), CHIKURA], [(141.5, 34.0), (137.5, 33.6), SHIMA], [(137.5, 33.6), (131.5, 29.0), (123.5, 25.8), TAMSUI]],
       WP + 'FASTER_(cable_system)', 'Wikipedia: FASTER (cable system)',
       nota='En servicio desde la última semana de junio de 2016. Amarres: Bandon, Chikura, Shima, Tamsui',
       nota_en='In service from the last week of June 2016. Landings: Bandon, Chikura, Shima, Tamsui'),
    # Intra-Asia
    fm('APCN 2', 2001, [[KITAIB, (141.3, 36.0), (140.6, 34.7), CHIKURA], [CHIKURA, *SUR_JP[::-1], BUSAN], [BUSAN, (127.6, 33.9), (125.8, 32.8), (124.0, 31.8), CHONGMING],
                        [CHONGMING, (123.0, 30.0), (122.3, 26.0), TAMSUI], [TAMSUI, (120.8, 25.6), (119.6, 24.2), SHANTOU], [SHANTOU, (116.5, 22.6), (114.6, 21.9), LANTAU],
                        [LANTAU, (117.0, 18.0), (119.6, 14.3), (120.7, 13.6), BATANGAS], [LANTAU, *SCS[::-1][1:4], (105.2, 5.0), KUANTAN],
                        [KUANTAN, (104.5, 2.5), (104.3, 1.25), KATONG]],
       'https://www.submarinenetworks.com/en/systems/intra-asia/apcn-2', 'Wikipedia: APCN 2 (amarres) · Submarine Networks (servicio: 20 dic. 2001)',
       nota='Anillo de 19 000 km, listo el 20 de diciembre de 2001. Amarres: Kitaibaraki, Chikura, Busan, Chongming, Tamsui, Shantou, Lantau, Batangas, Kuantan, Katong',
       nota_en='19,000 km ring, ready on 20 December 2001. Landings: Kitaibaraki, Chikura, Busan, Chongming, Tamsui, Shantou, Lantau, Batangas, Kuantan, Katong'),
    # Asia–Europa
    fm('FLAG Europe-Asia (FEA)', 1997, [[PORTHC, *IB, (-5.4, 35.95), ESTEPONA], [ESTEPONA, *MED_W[:3], (12.0, 38.3), PALERMO], [PALERMO, (12.2, 38.4), (12.2, 36.9), *MED_E, ALEX],
                                        [SUEZ, *RED[:2], (34.3, 27.7), (34.6, 28.2), (34.85, 29.0), AQABA], [(33.9, 27.6), *RED[2:4], JEDDAH], [JEDDAH, (38.7, 21.3), *RED[5:], *ARAB, (60.3, 22.8), (59.0, 23.8), (57.4, 24.9), FUJ], [FUJ, (60.0, 23.6), MUMBAI],
                                        [MUMBAI, *MUMB_SL, *BENGAL, (98.6, 5.9), PENANG], [SONGKHLA, (102.5, 8.0), *SCS[2:], LANTAU], [LANTAU, *FORMOSA, NANHUI],
                                        [NANHUI, (124.5, 32.0), (126.5, 32.8), (128.0, 34.2), GEOJE], [GEOJE, *SUR_JP, (139.2, 34.55), (139.25, 35.05), NINOMIYA], [(138.6, 34.4), (139.6, 34.9), MIURA]],
       WP + 'Fibre-optic_Link_Around_the_Globe', 'Wikipedia: Fibre-optic Link Around the Globe (FLAG Europe Asia)',
       nota='En servicio comercial desde el 22 de noviembre de 1997. Alejandría–Suez y Satun–Songkhla van por tierra (no se dibujan)',
       nota_en='In commercial service from 22 November 1997. Alexandria–Suez and Satun–Songkhla run overland (not drawn)'),
    fm('SEA-ME-WE 3', 2000, [[NORDEN, (6.0, 53.9), (3.5, 51.8), OSTEND], [OSTEND, (1.6, 51.0), (-1.5, 50.2), GOONH], [GOONH, (-5.6, 49.6), PENMARCH], [PENMARCH, (-6.0, 47.0), *IB[1:3], SESIMBRA],
                             [SESIMBRA, *IB[2:], (-5.6, 35.92), (-5.15, 35.8), TETUAN], [TETUAN, *MED_W[:3], MAZARA], [MAZARA, (12.2, 36.9), *MED_E[:2], (23.0, 35.0), CHANIA], [CHANIA, (26.5, 35.8), MARMARIS],
                             [MARMARIS, (29.5, 36.0), YEROSK], [YEROSK, (31.0, 32.6), ALEX], [SUEZ, *RED[:4], JEDDAH], [JEDDAH, (38.7, 21.3), *RED[5:], DJIB], [DJIB, *ARAB, (60.3, 22.8), (59.0, 23.5), MUSCAT],
                             [MUSCAT, (57.5, 24.6), FUJ], [FUJ, (60.0, 24.0), KARACHI], [KARACHI, (69.0, 21.5), MUMBAI], [MUMBAI, *MUMB_SL[:2], KOCHI], [KOCHI, (76.0, 7.6), (79.0, 5.6), (79.5, 6.6), MLAVINIA],
                             [MLAVINIA, (79.6, 6.5), (80.2, 5.7), (81.8, 5.6), (90.0, 12.0), (94.0, 15.0), PYAPON], [(88.0, 6.0), (94.4, 6.4), (97.5, 6.4), SATUN], [SATUN, (99.0, 5.8), PENANG], [PENANG, (99.2, 4.2), MEDAN],
                             [MEDAN, (100.2, 3.8), *MALACA[2:], TUAS], [TUAS, (104.4, 1.0), (106.0, -0.5), (107.2, -2.5), (106.9, -5.6), JAKARTA],
                             [JAKARTA, (106.2, -6.0), (105.6, -6.3), (104.5, -8.5), (110.0, -15.0), (113.0, -25.0), (114.8, -31.9), PERTH],
                             [TUAS, (104.4, 1.4), MERSING], [MERSING, (106.0, 3.5), (111.0, 5.0), TUNGKU], [MERSING, *SCS[1:4], (110.0, 15.5), DANANG],
                             [DANANG, (112.0, 16.5), (116.5, 14.5), (119.8, 13.6), BATANGAS], [DANANG, (112.5, 19.0), TAIPA], [TAIPA, DEEPWATER], [DEEPWATER, (117.5, 22.6), SHANTOU],
                             [SHANTOU, (119.0, 22.4), FANGSHAN], [FANGSHAN, (121.2, 21.7), (122.3, 23.5), TOUCHENG], [TOUCHENG, (122.8, 27.0), (122.5, 30.0), SHANGHAI],
                             [SHANGHAI, (124.5, 32.0), (126.5, 32.8), (128.0, 34.2), GEOJE], [GEOJE, (128.5, 32.0), OKINAWA]],
       WP + 'SEA-ME-WE_3', 'Wikipedia: SEA-ME-WE 3', fin=2025,
       nota='39 amarres de Norden (Alemania) a Okinawa (Japón). Terminado en 2000; retirado el 2 de diciembre de 2024',
       nota_en='39 landings from Norden (Germany) to Okinawa (Japan). Completed in 2000; retired on 2 December 2024'),
    fm('SEA-ME-WE 4', 2005, [[MARSEILLE, (6.5, 41.0), (7.6, 37.4), ANNABA], [ANNABA, (8.8, 37.5), BIZERTE], [BIZERTE, (11.0, 37.9), (12.3, 38.4), PALERMO],
                             [PALERMO, (12.2, 38.4), (12.2, 36.9), *MED_E, ALEX], [SUEZ, *RED[:4], JEDDAH], [JEDDAH, (38.7, 21.3), *RED[5:], *ARAB, (60.3, 22.8), (59.0, 23.8), (57.4, 24.9), FUJ], [FUJ, (60.0, 24.0), KARACHI],
                             [KARACHI, (69.0, 21.5), MUMBAI], [MUMBAI, *MUMB_SL, COLOMBO], [COLOMBO, (79.0, 5.6), (81.8, 5.6), (82.0, 10.0), CHENNAI],
                             [CHENNAI, (86.0, 14.0), (91.2, 19.5), COX], [(82.0, 10.0), (90.0, 7.0), (94.4, 6.4), (97.5, 6.4), SATUN], [SATUN, (98.6, 5.4), (100.2, 3.8), MALACCA], [MALACCA, *MALACA[3:], TUAS]],
       WP + 'SEA-ME-WE_4', 'Wikipedia: SEA-ME-WE 4 (Fujitsu, 13 dic. 2005)',
       nota='Construcción terminada el 13 de diciembre de 2005. 16 amarres de Marsella a Singapur',
       nota_en='Construction completed on 13 December 2005. 16 landings from Marseille to Singapore'),
    fm('SEA-ME-WE 5', 2016, [[TOULON, (7.6, 39.5), (8.5, 38.4), (12.5, 37.0), (15.4, 36.6), CATANIA], [CATANIA, (16.0, 36.5), (22.0, 34.6), (26.5, 34.6), (27.6, 36.3), MARMARIS],
                             [MARMARIS, (28.5, 35.5), (29.4, 31.6), ABUTALAT], [ZAFARANA, *RED[1:4], (37.4, 24.0), YANBU], [YANBU, (37.6, 22.0), (40.5, 17.0), (42.3, 15.2), HUDAYDAH],
                             [HUDAYDAH, (42.6, 13.5), (43.4, 12.4), DJIB], [DJIB, *ARAB[:4], (60.2, 22.3), (59.7, 22.8), QALHAT], [QALHAT, (59.6, 23.4), (57.5, 25.0), FUJ], [FUJ, (60.0, 24.0), KARACHI],
                             [KARACHI, (68.0, 20.0), (73.0, 12.0), (76.4, 7.4), (79.0, 5.6), MATARA], [MATARA, (81.8, 5.6), (88.0, 12.0), (90.0, 20.5), KUAKATA],
                             [(88.0, 12.0), (93.5, 15.5), NGWESAUNG], [(88.0, 12.0), (94.4, 6.4), (97.5, 6.4), (98.6, 4.6), MEDAN], [MEDAN, (100.2, 3.4), (101.2, 2.4), DUMAI],
                             [(100.2, 3.4), (101.6, 2.5), MALACCA], [MALACCA, *MALACA[3:], TUAS]],
       WP + 'SEA-ME-WE_5', 'Wikipedia: SEA-ME-WE 5 (consorcio, dic. 2016)',
       nota='Construcción terminada en diciembre de 2016 (inauguración oficial el 16 de enero de 2017). Abu Talat–Zafarana va por tierra',
       nota_en='Construction completed in December 2016 (official launch 16 January 2017). Abu Talat–Zafarana runs overland'),
    fm('AAE-1', 2017, [[MARSEILLE, (7.6, 39.5), (8.5, 38.4), (11.0, 37.6), (12.2, 36.9), (15.0, 36.4), (17.5, 37.5), (18.7, 40.2), BARI], [(17.5, 37.5), (21.0, 35.8), CHANIA], [CHANIA, (26.0, 33.5), (29.4, 31.5), ABUTALAT],
                       [ZAFARANA, *RED[1:4], JEDDAH], [JEDDAH, (38.7, 21.3), *RED[5:], DJIB], [DJIB, (44.0, 12.4), ADEN], [ADEN, *ARAB[1:], ALBUSTAN], [ALBUSTAN, (58.0, 24.5), FUJ],
                       [FUJ, (57.0, 26.0), (56.6, 26.6), (55.5, 26.4), (53.0, 25.7), (52.2, 25.9), DOHA], [FUJ, (60.0, 24.0), KARACHI], [KARACHI, (69.0, 21.5), MUMBAI],
                       [MUMBAI, *MUMB_SL, (81.8, 5.6), (88.0, 12.0), (93.5, 15.5), NGWESAUNG], [(88.0, 12.0), (94.4, 6.4), (97.5, 6.4), SATUN], [SATUN, (99.0, 5.8), BUTTERW],
                       [SONGKHLA, (102.0, 9.0), SIHANOUK], [SIHANOUK, (104.0, 9.5), (105.3, 8.0), (107.0, 9.5), VUNGTAU], [VUNGTAU, *SCS[3:], CAPE_AG]],
       WP + 'AAE-1', 'Wikipedia: AAE-1',
       nota='Primer tráfico el 23 de junio de 2017. Abu Talat–Zafarana y Satun–Songkhla van por tierra; a Singapur llega por tierra desde Malasia',
       nota_en='First traffic on 23 June 2017. Abu Talat–Zafarana and Satun–Songkhla run overland; it reaches Singapore overland from Malaysia'),
]
# Vuelta a África
BUDE2, CARCAV, TELDE, DAKAR, ABIDJAN, ACCRA, LAGOS, AKWA, LIBREV, PNOIRE, MOANDA, LUANDA = (
    (-4.55, 50.83), (-9.33, 38.68), (-15.38, 27.99), (-17.45, 14.69), (-4.00, 5.25), (-0.20, 5.55), (3.40, 6.42), (7.95, 4.55), (9.45, 0.39), (11.86, -4.78), (12.35, -5.93), (13.23, -8.84))
YZER, DUYNE, GQEB, AMANZ, MAPUTO, MAHAJ, NACALA, DAR, MOMBASA, MTWAPA, VICTORIA, MOGAD, BERBERA, DUBA, RASGH, PORTSAID, TYMPAKI, GENOA, BARCELONA = (
    (18.15, -33.34), (18.42, -33.68), (25.62, -33.96), (30.89, -30.06), (32.58, -25.97), (46.32, -15.72), (40.68, -14.54), (39.28, -6.82), (39.67, -4.05),
    (39.75, -3.94), (55.45, -4.62), (45.34, 2.04), (45.01, 10.44), (35.69, 27.35), (33.08, 28.36), (32.30, 31.26), (24.77, 35.07), (8.93, 44.41), (2.17, 41.39))
fibra_mundo.append(fm('2Africa', 2025, [
    [BUDE2, (-5.5, 51.0), (-6.5, 50.0), (-10.8, 44.0), (-10.2, 38.7), CARCAV], [CARCAV, (-10.5, 37.0), (-14.0, 30.0), TELDE], [TELDE, (-16.5, 26.0), (-18.6, 21.0), (-18.0, 16.0), DAKAR],
    [DAKAR, (-18.4, 12.0), (-15.0, 7.0), (-8.0, 3.8), ABIDJAN], [ABIDJAN, (-2.0, 4.6), ACCRA], [ACCRA, (1.5, 5.6), LAGOS], [LAGOS, (4.0, 6.0), (5.0, 4.5), (6.2, 3.9), (7.5, 4.2), AKWA],
    [AKWA, (8.0, 3.6), (8.9, 1.0), LIBREV], [LIBREV, (8.3, -1.2), (11.4, -4.9), PNOIRE], [PNOIRE, (12.0, -5.6), MOANDA], [MOANDA, (12.0, -6.4), LUANDA],
    [LUANDA, (12.9, -8.9), (12.3, -11.0), (11.0, -15.5), (12.5, -20.0), (13.5, -25.0), (16.6, -32.0), YZER], [(16.6, -32.0), (17.7, -33.8), DUYNE], [(17.7, -33.8), (18.0, -34.6), (19.5, -35.2), (22.0, -34.8), GQEB],
    [GQEB, (28.0, -33.6), (31.3, -30.4), AMANZ], [AMANZ, (32.9, -28.5), (33.2, -26.3), MAPUTO], [MAPUTO, (35.5, -25.5), (40.0, -20.5), (42.5, -16.6), (45.6, -15.5), MAHAJ],
    [(42.5, -16.6), (41.2, -14.6), NACALA], [NACALA, (41.5, -11.5), (40.0, -7.2), DAR], [DAR, (40.0, -5.0), MOMBASA], [MOMBASA, MTWAPA], [MTWAPA, (41.5, -3.5), VICTORIA],
    [VICTORIA, MOGAD], [MOGAD, (46.0, 1.6), (49.6, 5.0), (52.4, 10.5), (51.6, 12.3), (47.0, 11.6), (45.2, 10.8), BERBERA], [BERBERA, (44.0, 11.7), DJIB], [DJIB, *RED[7::-1][:4], JEDDAH],
    [JEDDAH, (38.4, 22.5), YANBU], [YANBU, (37.7, 23.9), (36.6, 25.2), (35.4, 27.0), DUBA], [DUBA, (34.3, 27.5), (33.6, 27.9), RASGH],
    [PORTSAID, (28.0, 33.0), TYMPAKI], [TYMPAKI, (20.0, 36.0), (15.0, 36.0), (12.0, 37.4), (11.5, 40.5), (9.9, 42.6), (9.3, 43.9), GENOA], [GENOA, (7.5, 43.5), (6.0, 42.9), MARSEILLE], [MARSEILLE, (4.0, 42.3), BARCELONA]],
    'https://engineering.fb.com/connectivity/2africa/', 'Wikipedia: 2Africa (Meta: núcleo completado en noviembre de 2025)',
    nota='Meta anunció en noviembre de 2025 que el núcleo del sistema estaba completo (año = ese anuncio). 45 000 km alrededor de África. Ras Ghareb–Port Said va por tierra',
    nota_en='Meta announced in November 2025 that the core system was complete (year = that announcement). 45,000 km around Africa. Ras Ghareb–Port Said runs overland'))
fibra += fibra_mundo

# ── ARPANET 1969–1977 (nodos en los mapas fechados de BBN, figs. 5–15) ─────────────────
A_P = 'presente en el mapa de BBN de {m} (pudo instalarse antes); sitio = sede de la institución'
A_PE = 'present on the BBN map of {m} (may have been installed earlier); site = institution location'
MESES = {'dic. 1969': 'Dec 1969', 'jun. 1970': 'Jun 1970', 'dic. 1970': 'Dec 1970', 'sep. 1971': 'Sep 1971', 'mar. 1972': 'Mar 1972',
         'ago. 1972': 'Aug 1972', 'sep. 1973': 'Sep 1973', 'jun. 1974': 'Jun 1974', 'jul. 1975': 'Jul 1975', 'jul. 1976': 'Jul 1976',
         'jul. 1977': 'Jul 1977', 'dic. 1972': 'Dec 1972'}
# Nodos que ya figuran en el mapa lógico de BBN «as of December 30, 1972» (RFC 432) aunque el primer mapa geográfico
# en que salen sea el de sep. 1973 (fig. 10): se adelantan a 1972 con esa fuente.
RFC432 = 'BBN, «ARPA Network, Logical Map, January 1973» (estado a 30 dic. 1972), en N. Neigus, RFC 432 (1972)'
RFC432_URL = 'https://www.rfc-editor.org/rfc/rfc432.pdf'
EN_1972 = {'XEROX', 'FNWC', 'UCSD', 'USC-ISI', 'CCA', 'ABERDEEN', 'HAWAII'}
nodos = [
    ('UCLA', 'Universidad de California, Los Ángeles', -118.4452, 34.0689, 'dic. 1969', None, 'Primer nodo (IMP n.º 1, 1969)'),
    ('SRI', 'Stanford Research Institute, Menlo Park', -122.1765, 37.4570, 'dic. 1969', None, 'Primer mensaje UCLA → SRI, 29 oct. 1969'),
    ('UCSB', 'Universidad de California, Santa Bárbara', -119.8489, 34.4140, 'dic. 1969', 1976, 'Ya no figura en el mapa de julio de 1976'),
    ('UTAH', 'Universidad de Utah, Salt Lake City', -111.8421, 40.7649, 'dic. 1969', None, None),
    ('BBN', 'Bolt Beranek and Newman, Cambridge (MA)', -71.1449, 42.3893, 'jun. 1970', None, None),
    ('MIT', 'Instituto Tecnológico de Massachusetts', -71.0942, 42.3601, 'jun. 1970', None, None),
    ('HARVARD', 'Universidad de Harvard', -71.1167, 42.3770, 'jun. 1970', None, None),
    ('RAND', 'RAND Corporation, Santa Mónica', -118.4912, 34.0103, 'jun. 1970', None, None),
    ('SDC', 'System Development Corporation, Santa Mónica', -118.4687, 34.0283, 'jun. 1970', 1977, 'Ya no figura en el mapa de julio de 1977'),
    ('LINCOLN', 'Laboratorio Lincoln del MIT, Lexington', -71.2665, 42.4588, 'dic. 1970', None, None),
    ('STANFORD', 'Universidad de Stanford', -122.1697, 37.4275, 'dic. 1970', None, None),
    ('CASE', 'Case Western Reserve, Cleveland', -81.6086, 41.5043, 'dic. 1970', 1975, 'Ya no figura en el mapa de julio de 1975'),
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
    ('ETAC', 'USAF Environmental Technical Applications Center, Washington', -77.0000, 38.8700, 'mar. 1972', 1976, 'Ya no figura en el mapa de julio de 1976'),
    ('NOAA', 'NOAA, Boulder (CO)', -105.2705, 40.0150, 'ago. 1972', None, 'En 1973 figura como DOCB'),
    ('BELVOIR', 'Fort Belvoir (VA)', -77.1469, 38.7119, 'ago. 1972', None, None),
    ('SAAC', 'Seismic Array Analysis Center, Alexandria (VA)', -77.0469, 38.8048, 'ago. 1972', None, 'En 1973 figura como SDAC'),
    ('ARPA', 'ARPA, Arlington (VA)', -77.0727, 38.8951, 'ago. 1972', None, None),
    ('LLL', 'Lawrence Livermore Laboratory', -121.7116, 37.6878, 'sep. 1973', None, None),
    ('LBL', 'Lawrence Berkeley Laboratory', -122.2479, 37.8762, 'sep. 1973', None, None),
    ('XEROX', 'Xerox PARC, Palo Alto', -122.1496, 37.4038, 'dic. 1972', None, None),
    ('TYMSHARE', 'Tymshare, Cupertino', -122.0322, 37.3230, 'sep. 1973', None, None),
    ('FNWC', 'Fleet Numerical Weather Central, Monterey', -121.8746, 36.5952, 'dic. 1972', None, None),
    ('UCSD', 'Universidad de California, San Diego', -117.2340, 32.8801, 'dic. 1972', 1976, 'Ya no figura en el mapa de julio de 1976'),
    ('USC-ISI', 'Information Sciences Institute, Marina del Rey', -118.4400, 33.9802, 'dic. 1972', None, None),
    ('RML', 'Range Measurements Laboratory, Patrick (FL)', -80.6060, 28.2350, 'sep. 1973', 1976, 'Ya no figura en el mapa de julio de 1976'),
    ('CCA', 'Computer Corporation of America, Cambridge (MA)', -71.0870, 42.3650, 'dic. 1972', None, None),
    ('ABERDEEN', 'Aberdeen Proving Ground (MD)', -76.1300, 39.4700, 'dic. 1972', None, None),
    ('HAWAII', 'Universidad de Hawái (enlace por satélite)', -157.8167, 21.2969, 'dic. 1972', None, 'Enlace por satélite'),
    ('NORSAR', 'NORSAR, Kjeller (Noruega)', 11.0400, 59.9760, 'sep. 1973', None, 'Primer nodo fuera de EE. UU. (satélite)'),
    ('LONDON (UCL)', 'University College London', -0.1340, 51.5246, 'sep. 1973', None, 'Por NORSAR'),
    # Mapas de BBN de 1974–1977 (figs. 12–15). Mismo criterio: año = primer mapa en que figura.
    ('MOFFETT', 'Moffett Field (NASA Ames / Marina), Mountain View', -122.0490, 37.4200, 'jun. 1974', None, None),
    ('KIRTLAND', 'Base aérea Kirtland, Albuquerque', -106.6090, 35.0400, 'jun. 1974', None, 'Desde 1975 figura como AFWL (Air Force Weapons Laboratory, en Kirtland)'),
    ('WPAFB', 'Base aérea Wright-Patterson, Dayton (OH)', -84.0490, 39.8260, 'jun. 1974', None, None),
    ('RUTGERS', 'Universidad Rutgers, New Brunswick (NJ)', -74.4470, 40.5010, 'jun. 1974', None, None),
    ('ARGONNE', 'Argonne National Laboratory (IL)', -87.9820, 41.7180, 'jul. 1975', None, 'En 1977 figura como ANL'),
    ('PURDUE', 'Universidad Purdue, West Lafayette (IN)', -86.9210, 40.4240, 'jul. 1975', 1977, 'Ya no figura en el mapa de julio de 1977'),
    ('NYU', 'Universidad de Nueva York', -73.9970, 40.7290, 'jul. 1975', None, None),
    ('NSA', 'National Security Agency, Fort Meade (MD)', -76.7710, 39.1090, 'jul. 1975', None, None),
    ('SUMEX', 'SUMEX-AIM, Universidad de Stanford', -122.1760, 37.4330, 'jul. 1975', None, None),
    ('SCRL', 'Speech Communications Research Laboratory, Santa Bárbara', -119.6980, 34.4210, 'jul. 1975', None, None),
    ('GUNTER', 'Base aérea Gunter, Montgomery (AL)', -86.2470, 32.4060, 'jul. 1975', None, None),
    ('EGLIN', 'Base aérea Eglin (FL)', -86.5250, 30.4630, 'jul. 1975', None, None),
    ('SCOTT', 'Base aérea Scott (IL)', -89.8500, 38.5450, 'jul. 1976', None, None),
    ('NELC', 'Naval Electronics Laboratory Center, San Diego', -117.2420, 32.7030, 'jul. 1976', None, 'En 1977 figura como NOSC (fusión con NUC)'),
    ('NUC', 'Naval Undersea Center, San Diego', -117.2300, 32.6850, 'jul. 1976', 1977, 'Fusionado en NOSC; ya no figura en 1977'),
    ('DCEC', 'Defense Communications Engineering Center, Reston (VA)', -77.3410, 38.9590, 'jul. 1976', None, None),
    ('PENTAGON', 'Pentágono, Arlington (VA)', -77.0560, 38.8710, 'jul. 1976', None, None),
    ('TEXAS', 'Universidad de Texas, Austin', -97.7340, 30.2850, 'jul. 1977', None, None),
    ('DEC', 'Digital Equipment Corporation, Maynard (MA)', -71.4500, 42.4330, 'jul. 1977', None, None),
    ('NRL', 'Naval Research Laboratory, Washington', -77.0260, 38.8220, 'jul. 1977', None, None),
]
arpa = []
for sigla, sitio, lon, lat, mapa, fin, nota in nodos:
    p = {'nombre': sigla, 'sitio': sitio, 'anio': int(mapa[-4:]), 'mapa': mapa, 'mapa_en': MESES[mapa], 'fuente': BBN, 'url': BBN_URL,
         'precision': A_P.format(m=mapa), 'precision_en': A_PE.format(m=MESES[mapa])}
    # ARPANET se dio de baja en 1990 (Wikipedia: ARPANET, «Early packet switching network (1969–1990)»).
    p['fin'] = fin or 1990
    if sigla in EN_1972:
        p.update(fuente=RFC432, url=RFC432_URL, precision='presente en el mapa lógico de BBN a 30 dic. 1972 (RFC 432); antes no consta; sitio = sede de la institución',
                 precision_en='present on the BBN logical map as of 30 Dec 1972 (RFC 432); not attested earlier; site = institution location')
    if nota: p['nota'] = nota
    arpa.append({'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [lon, lat]}, 'properties': p})

# ── Hitos: rótulo breve con el año de cada cable importante, en un punto del mar sobre su trazado ──
def mitad(f):
    l = max(f['geometry']['coordinates'], key=len)
    return l[len(l) // 2]
HITOS = [(tele, 'Primer cable transatlántico', '1858 · 1866'), (tele, 'Dover–Calais', '1851'), (tele, 'Londres–Bombay', '1870'),
         (tele, 'Cable del Pacífico', '1902'), (tele, 'San Francisco–Honolulu', '1902'), (fibra, 'TAT-8', 'TAT-8 · 1988'),
         (fibra, 'MAREA', 'MAREA · 2018'), (fibra, 'SACS', 'SACS · 2018'), (fibra, 'Amitié', 'Amitié · 2023'),
         (fibra, 'TPC-5CN', 'TPC-5 · 1996'), (fibra, 'FLAG Europe-Asia', 'FLAG · 1997'), (fibra, 'Southern Cross', 'Southern Cross · 2000'),
         (fibra, 'APCN 2', 'APCN 2 · 2001'), (fibra, '2Africa', '2Africa · 2025')]
hitos = []
for fs, clave, texto in HITOS:
    f = next(x for x in fs if x['properties']['nombre'].startswith(clave))
    q = f['properties']
    p = {'nombre': texto, 'anio': q['anio'], 'fuente': q['fuente'], 'url': q['url'], 'precision': q['precision'], 'precision_en': q['precision_en']}
    if q.get('fin') and q['fin'] - q['anio'] > 3: p['fin'] = q['fin']  # el de 1858 no: el rótulo «1858 · 1866» sigue con el de 1866
    hitos.append({'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': mitad(f)}, 'properties': p})
arpa_h = next(x for x in arpa if x['properties']['nombre'] == 'UCLA')
hitos.append({'type': 'Feature', 'geometry': arpa_h['geometry'], 'properties': {**{k: arpa_h['properties'][k] for k in ('anio', 'fin', 'fuente', 'url', 'precision', 'precision_en')}, 'nombre': 'ARPANET · 1969'}})

# ── Enlaces lógicos ARPANET ──
# 1969–1971: mapas de BBN (Completion Report) figs. 5–8 leídos a 300 ppp; 1970 = dic. 1970. BBN IMP y TIP = un nodo.
# 1972: mapa lógico de BBN a 30 dic. 1972 (RFC 432, escaneo de archive.org). 1974: mapa lógico de enero de 1974 (RFC 616).
# 1977: mapa lógico de marzo de 1977 (David Rumsey Map Collection, 5682 × 4450 px). Varios IMP de una misma sede
# (AMES 15/16, SRI 2/51, MIT 6/44, BBN/NCC/RCC 5/49/50/BBN 30/40, ISI 22/52, los dos de EGLIN) se funden en un nodo y
# no se dibuja el circuito interno. Siglas del mapa → nodo: DOCB = NOAA, GWC = AFGWC, SDAC = SAAC, CMU = CARNEGIE,
# ANL = ARGONNE, AFWL = KIRTLAND. Huecos: 1973, 1975 y 1976 (los mapas geográficos figs. 9–15 no se leen con certeza);
# NUC (1977: UCLA–NUC, NUC–NELC) no se dibuja porque el nodo NUC termina en 1977. Un enlace solo vive en los años con mapa
# leído: si el año siguiente no tiene mapa, termina ahí (no se supone nada en los huecos).
ENL = 'línea leída en el mapa de BBN de {m}; trazo recto entre sedes (esquemático), no la ruta del circuito alquilado'
ENL_EN = 'line read off the BBN map of {m}; straight line between sites (schematic), not the leased-circuit route'
RFC616 = 'BBN, «ARPA Network, Logical Map, January 1974», en D. Walden, RFC 616 (1974)'
RUMSEY = 'BBN, «ARPANET Logical Map, March 1977» (David Rumsey Map Collection, n.º 10442.000)'
FUENTES_ENL = {1972: (RFC432, 'https://archive.org/details/networklogicalma00unse'), 1974: (RFC616, 'https://www.rfc-editor.org/rfc/rfc616.pdf'),
               1977: (RUMSEY, 'https://www.davidrumsey.com/luna/servlet/detail/RUMSEY~8~1~321998~90091121')}
MAPAS = {  # año → (mapa ES, mapa EN, enlaces «A/B» separados por espacios)
    1969: ('dic. 1969 (fig. 5)', 'Dec 1969 (fig. 5)', 'UCLA/SRI UCLA/UCSB SRI/UCSB SRI/UTAH'),
    1970: ('jun. 1970 (fig. 6) y dic. 1970 (fig. 7)', 'Jun 1970 (fig. 6) and Dec 1970 (fig. 7)',
           'UCLA/SRI UCLA/UCSB SRI/UCSB SRI/UTAH SRI/STANFORD STANFORD/UCLA UCLA/RAND RAND/SDC SDC/UTAH UTAH/MIT RAND/BBN '
           'MIT/BBN BBN/HARVARD MIT/LINCOLN LINCOLN/CASE CASE/CARNEGIE CARNEGIE/HARVARD'),
    1971: ('sep. 1971 (fig. 8)', 'Sep 1971 (fig. 8)',
           'UCLA/SRI UCLA/UCSB SRI/UCSB SRI/UTAH SRI/AMES AMES/STANFORD STANFORD/UCLA UCLA/RAND RAND/SDC SDC/UTAH UTAH/ILLINOIS '
           'ILLINOIS/MIT RAND/BBN MIT/BBN BBN/HARVARD MIT/LINCOLN LINCOLN/CASE CASE/CARNEGIE HARVARD/BURROUGHS BURROUGHS/MITRE MITRE/CARNEGIE'),
    1972: ('30 dic. 1972 (mapa lógico, RFC 432)', '30 Dec 1972 (logical map, RFC 432)',
           'UCLA/SDC SDC/USC USC/NOAA NOAA/AFGWC AFGWC/CASE CASE/CARNEGIE CASE/RADC RADC/LINCOLN LINCOLN/MIT MIT/BBN MIT/ILLINOIS '
           'ILLINOIS/UTAH UTAH/SRI SRI/XEROX XEROX/FNWC FNWC/UCSB UCSB/UCLA UCLA/UCSD UCSD/RAND RAND/USC-ISI USC-ISI/STANFORD '
           'STANFORD/AMES AMES/HAWAII AMES/SRI USC-ISI/TINKER TINKER/ETAC ETAC/ARPA ARPA/MITRE MITRE/SAAC SAAC/BELVOIR '
           'BELVOIR/CARNEGIE BELVOIR/ABERDEEN ABERDEEN/NBS NBS/ETAC ABERDEEN/HARVARD HARVARD/BBN BBN/CCA'),
    1974: ('ene. 1974 (mapa lógico, RFC 616)', 'Jan 1974 (logical map, RFC 616)',
           'MOFFETT/LBL LBL/UTAH UTAH/ILLINOIS ILLINOIS/WPAFB WPAFB/MIT MOFFETT/AMES AMES/STANFORD STANFORD/USC-ISI AMES/HAWAII '
           'AMES/SRI LBL/LLL LLL/SRI SRI/XEROX XEROX/TYMSHARE TYMSHARE/FNWC FNWC/UCSB UCSB/UCLA UCLA/SDC SDC/USC USC/NOAA '
           'NOAA/AFGWC AFGWC/CASE CASE/RADC RADC/LINCOLN LINCOLN/MIT MIT/CCA CCA/BBN BBN/HARVARD HARVARD/RUTGERS RUTGERS/ABERDEEN '
           'CASE/CARNEGIE CARNEGIE/BELVOIR BELVOIR/ABERDEEN BELVOIR/SAAC SAAC/MITRE MITRE/ARPA ARPA/ETAC ABERDEEN/NBS NBS/ETAC '
           'SAAC/NORSAR NORSAR/LONDON UCLA/UCSD UCSD/RAND RAND/USC-ISI USC-ISI/RML RML/ETAC'),
    1977: ('mar. 1977 (mapa lógico)', 'Mar 1977 (logical map)',
           'MOFFETT/LBL LBL/UTAH UTAH/ILLINOIS ILLINOIS/WPAFB WPAFB/MIT MOFFETT/AMES AMES/STANFORD STANFORD/USC-ISI AMES/HAWAII '
           'AMES/SRI LBL/LLL LLL/SRI SRI/XEROX XEROX/TYMSHARE STANFORD/SUMEX SUMEX/TYMSHARE TYMSHARE/FNWC FNWC/SCRL FNWC/SCOTT '
           'SCRL/UCLA UCLA/USC USC/NOAA NOAA/AFGWC AFGWC/ARGONNE ARGONNE/CARNEGIE ARGONNE/SCOTT CARNEGIE/RADC RADC/LINCOLN '
           'LINCOLN/MIT LINCOLN/DEC DEC/HARVARD SCOTT/HARVARD MIT/CCA CCA/BBN BBN/HARVARD HARVARD/NYU NYU/RUTGERS RUTGERS/ABERDEEN '
           'ABERDEEN/NBS BELVOIR/ABERDEEN CARNEGIE/BELVOIR BELVOIR/DCEC CCA/DCEC DCEC/SAAC SAAC/MITRE SAAC/NSA SAAC/NORSAR '
           'NORSAR/LONDON NSA/NBS NBS/PENTAGON MITRE/ARPA ARPA/PENTAGON MITRE/GUNTER GUNTER/TEXAS TEXAS/KIRTLAND KIRTLAND/USC-ISI '
           'GUNTER/EGLIN EGLIN/PENTAGON NELC/RAND RAND/USC-ISI USC-ISI/USC'),
}
ALIAS = {'LONDON': 'LONDON (UCL)'}
SATELITE = {'AMES/HAWAII', 'SAAC/NORSAR'}
enlaces_def = []  # (a, b, año, fin, mapas ES, mapas EN, fuente, url)
for par in dict.fromkeys(x for v in MAPAS.values() for x in v[2].split()):
    anios = [y for y, v in MAPAS.items() if par in v[2].split()]
    tramos = []  # años consecutivos con mapa leído
    for y in anios:
        if tramos and tramos[-1][-1] + 1 == y: tramos[-1].append(y)
        else: tramos.append([y])
    a, b = (ALIAS.get(x, x) for x in par.split('/'))
    for t in tramos:
        m = ' · '.join(MAPAS[y][0] for y in t); m_en = ' · '.join(MAPAS[y][1] for y in t)
        if par == 'SRI/UTAH' and 1970 in t:
            m += '; no figura en jun. 1970 (fig. 6) y reaparece en dic. 1970'; m_en += '; absent in Jun 1970 (fig. 6), back by Dec 1970'
        if 'BBN' in (a, b) and t[-1] >= 1971:
            m += '; BBN tiene varios IMP/TIP, aquí un solo nodo'; m_en += '; BBN has several IMPs/TIPs, one node here'
        if par in SATELITE:
            m += '; circuito por satélite'; m_en += '; satellite circuit'
        if 1977 in t:
            m += '; mapa de marzo, anterior al de nodos de jul. 1977'; m_en += '; March map, earlier than the Jul 1977 node map'
        f, u = FUENTES_ENL.get(t[0], (BBN, BBN_URL))
        enlaces_def.append((a, b, t[0], t[-1] + 1, m, m_en, f, u))
pos = {f['properties']['nombre']: f['geometry']['coordinates'] for f in arpa}
vida = {f['properties']['nombre']: (f['properties']['anio'], f['properties']['fin']) for f in arpa}
for a, b, an, fin, *_ in enlaces_def:  # cada extremo debe existir durante todo el enlace
    for n in (a, b): assert vida[n][0] <= an and vida[n][1] >= fin, (a, b, an, n, vida[n])
enlaces = [{'type': 'Feature', 'geometry': {'type': 'LineString', 'coordinates': [pos[a], pos[b]]},
            'properties': {'nombre': f'{a}–{b}', 'anio': an, 'fin': fin, 'fuente': f, 'url': u,
                           'precision': ENL.format(m=m), 'precision_en': ENL_EN.format(m=m_en)}} for a, b, an, fin, m, m_en, f, u in enlaces_def]

os.makedirs(SAL, exist_ok=True)
for nom, fs in (('telegrafo-submarino-1851-1903', tele), ('fibra-submarina-1988-2026', fibra), ('arpanet-1969-1977', arpa), ('arpanet-enlaces-1969-1977', enlaces), ('hitos-1851-2025', hitos)):
    with open(os.path.join(SAL, nom + '.geojson'), 'w', encoding='utf-8') as fh:
        json.dump({'type': 'FeatureCollection', 'features': fs}, fh, ensure_ascii=False, separators=(',', ':'))
    print(nom, len(fs))
