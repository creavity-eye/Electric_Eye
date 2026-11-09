"""Fronteras por época para Electric Eye (src/epocas.ts).

Uso: python3 scripts/preparar-historico.py [carpeta-origen]
     python3 scripts/preparar-historico.py --antiguos <historical-basemaps/geojson> [año …]
       solo los años de 3000 a. C. a 1900 (scripts/epocas_antiguas.py); conserva los modernos y amplía indice.json. Con
       años, solo esos (la carpeta puede tener solo sus archivos). Aplica CORRECCIONES de epocas_antiguas.py.
  carpeta-origen: la salida del trabajo de datos (historico/, ucrania/, vietnam/, listas/, licencias/).
  Escribe public/data/historico/.

Qué hace con cada año de historical-basemaps (A. Ourednik, GPL-3.0):
  - junta los polígonos con el mismo nombre (una pieza por entidad) y los recorta a la tierra de Natural Earth 50m, para que
    la costa sea la misma que la del mapa base (si no, el relleno de época se salía al mar en los estilos sin mar encima);
  - pone el nombre en español (tabla NOMBRES; si no está, el de Natural Earth; si tampoco, el inglés) y el área aproximada;
  - calcula las fronteras SOLO en tierra (los bordes compartidos, sin costa: como 'fronteras' del mapa base) y un punto de
    rótulo por entidad (polo de inaccesibilidad de su pieza mayor);
  - años construidos: 1956 = 1960 con Vietnam partido por la línea de demarcación de Ginebra (trazado aproximado, ±3 km);
    1945 añade la RSS de Ucrania como parte de la URSS (frontera interna discontinua).
Todo se simplifica y se redondea a 3 decimales (≈100 m): la precisión de origen es de escala mundial.
"""
import json, os, sys, shutil, math
from shapely.geometry import shape, mapping, Point, LineString, Polygon, MultiPolygon, MultiLineString
from shapely.ops import unary_union, polylabel, linemerge
from shapely import set_precision

ANTIGUOS = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == '--antiguos' else None
ORIGEN = sys.argv[1] if len(sys.argv) > 1 and not ANTIGUOS else '/tmp/claude-0/noche/datos/out'
SALIDA = 'public/data/historico'
os.makedirs(SALIDA, exist_ok=True)

ANIOS = [1914, 1920, 1938, 1945, 1960, 1994]

# Nombres de historical-basemaps → español. Los que coinciden con Natural Earth (France, Spain…) salen de paises.geojson.
NOMBRES = {
    'Abyssinia': 'Abisinia', 'Algeria (France)': 'Argelia (Francia)', 'Anglo-Egyptian Sudan': 'Sudán anglo-egipcio',
    'Angola (Portugal)': 'Angola (Portugal)', 'Annam': 'Annam', 'Antigua and Barbuda': 'Antigua y Barbuda',
    'Arabia (Nejd)': 'Nejd', 'Austro-Hungarian Empire': 'Austria-Hungría', 'Belgian Congo': 'Congo belga',
    'Bosnia and Herzegovina': 'Bosnia y Herzegovina', 'British East Africa': 'África Oriental Británica',
    'British Protectorate': 'Protectorado británico', 'British Raj': 'Raj británico', 'British Somaliland': 'Somalilandia británica',
    'Burma': 'Birmania', 'Byelarus': 'Bielorrusia', 'Central African Republic': 'República Centroafricana', 'Ceylon': 'Ceilán',
    'Chinese Warlords': 'Señores de la guerra chinos', 'Chinese warlords': 'Señores de la guerra chinos',
    'Cochin China': 'Cochinchina', 'Congo (France)': 'Congo francés', 'Cyraneica (UK Lybia)': 'Cirenaica (Reino Unido)',
    'Czech Republic': 'Chequia', 'Czechoslovakia': 'Checoslovaquia', 'Dominican Republic': 'República Dominicana',
    'Dominion of Newfoundland': 'Terranova', 'Dutch East Indies': 'Indias Orientales Neerlandesas',
    'Dutch Guinea': 'Guayana Neerlandesa', 'East Germany': 'RDA', 'East Prussia': 'Prusia Oriental',
    "Emirate of Bin Shal'an": 'Emirato de Ibn Shalan', 'Empire of Japan': 'Imperio del Japón',
    'Equatorial Guinea': 'Guinea Ecuatorial', 'Eritrea (Italy)': 'Eritrea (Italia)', 'Ethiopia (Italy)': 'Etiopía (Italia)',
    'Far Eastern SSR': 'República del Lejano Oriente', 'Fezzan (Frech Lybia)': 'Fezán (Francia)',
    'French Cameroons': 'Camerún francés', 'French Equatorial Africa': 'África Ecuatorial Francesa',
    'French Guiana': 'Guayana Francesa', 'French Indo-China': 'Indochina francesa', 'French Indochina': 'Indochina francesa',
    'French Somaliland': 'Somalia francesa', 'French West Africa': 'África Occidental Francesa', 'Gambia, The': 'Gambia',
    'German E. Africa (Tanganyika)': 'África Oriental Alemana', 'German Empire': 'Imperio alemán',
    'German South-West Africa': 'África del Sudoeste Alemana', 'Germany (France)': 'Zona francesa',
    'Germany (Soviet)': 'Zona soviética', 'Germany (UK)': 'Zona británica', 'Germany (USA)': 'Zona estadounidense',
    'Gilbert and Ellice Islands': 'Islas Gilbert y Ellice', 'Gold Coast': 'Costa de Oro', 'Guadeloupe': 'Guadalupe',
    'Guinea-Bissau (Portugal)': 'Guinea portuguesa', 'Hail': 'Emirato de Hail', 'Hejaz': 'Hiyaz',
    'Italian Somaliland': 'Somalia italiana', 'Ivory Coast': 'Costa de Marfil', 'Jamaica (UK)': 'Jamaica (Reino Unido)',
    'Japan (USA)': 'Japón (ocupación de EE. UU.)', 'Kamerun': 'Camerún alemán', 'Kingdom of Italy': 'Reino de Italia',
    'Korea (USA)': 'Corea (zona de EE. UU.)', 'Korea (USSR)': 'Corea (zona soviética)',
    "Korea, Democratic People's Republic of": 'Corea del Norte', 'Korea, Republic of': 'Corea del Sur',
    'Libya (IT)': 'Libia (Italia)', 'Macedonia': 'Macedonia', 'Madagascar (France)': 'Madagascar (Francia)',
    'Malaya': 'Malaya', 'Manchu Empire': 'China', 'Manchuria': 'Manchukuo', 'Mandatory Palestine (GB)': 'Palestina (mandato británico)',
    'Martinique': 'Martinica', 'Martinique (France)': 'Martinica', 'Mesopotamia (GB)': 'Mesopotamia (mandato británico)',
    'Morocco (France)': 'Marruecos (Francia)', 'Mozambique (Portugal)': 'Mozambique (Portugal)', 'Muscat and Oman': 'Mascate y Omán',
    'Netherlands Antilles': 'Antillas Neerlandesas', 'Netherlands Indies': 'Indias Orientales Neerlandesas',
    'New Hebrides': 'Nuevas Hébridas', 'Northern Rhodesia': 'Rodesia del Norte', 'Nyasaland': 'Nyasalandia',
    'Oman (British Raj)': 'Omán (Raj británico)', 'Ottoman Empire': 'Imperio otomano', 'Ottoman Sultanate': 'Imperio otomano',
    'Persia': 'Persia', 'Portuguese Guinea': 'Guinea portuguesa', 'Rapa Nui': 'Rapa Nui', 'Rattanakosin Kingdom': 'Siam',
    'Rhodesia': 'Rodesia', 'Rio De Oro': 'Río de Oro', 'Russian Empire': 'Imperio ruso', 'Rwanda (Belgium)': 'Ruanda (Bélgica)',
    'Saar Protectorate': 'Protectorado del Sarre', 'Saint Barthelemy': 'San Bartolomé', 'Saint Kitts and Nevis': 'San Cristóbal y Nieves',
    'Saint Martin': 'San Martín', 'Saint Vincent and the Grenadines': 'San Vicente y las Granadinas', 'Saipan': 'Saipán',
    'Sakhalin (RU)': 'Sajalín (Rusia)', 'Siam': 'Siam', 'South Russia': 'Rusia del Sur', 'Southern Cameroon': 'Camerún británico',
    'Southern Rhodesia': 'Rodesia del Sur', 'Spanish Morocco': 'Marruecos español', 'Spanish Sahara': 'Sáhara español',
    'Swaziland': 'Suazilandia', 'Syria (France)': 'Siria (mandato francés)', 'Tanzania, United Republic of': 'Tanzania',
    'Tibet': 'Tíbet', 'Togoland': 'Togo alemán', 'Tonkin': 'Tonkín', 'Trinidad': 'Trinidad', 'Tripolitana (UK Lybia)': 'Tripolitania (Reino Unido)',
    'Trucial Oman': 'Estados de la Tregua', 'Turkish Cypriot-administered area': 'Chipre del Norte',
    'Turks and Caicos Islands': 'Islas Turcas y Caicos', 'USSR': 'URSS', 'Union of South Africa': 'Unión Sudafricana',
    'United Kingdom of Great Britain and Ireland': 'Reino Unido', 'United States': 'Estados Unidos',
    'United States Virgin Islands': 'Islas Vírgenes de EE. UU.', 'Walbis Bay': 'Bahía de Walvis',
    'Wallis and Futuna Islands': 'Wallis y Futuna', 'West Germany': 'RFA', 'Western Sahara': 'Sáhara Occidental',
    'White Russia': 'Rusia Blanca', 'Xinjiang': 'Sinkiang', 'Yemen (UK)': 'Adén (Reino Unido)', 'Yugoslavia': 'Yugoslavia',
    'Zaire': 'Zaire', 'Zaire (Belgium)': 'Congo belga',
    # historical-basemaps llama 'Manchu Empire' a China también en 1914, cuando ya era la República de China (1912).
    # Coinciden en inglés con Natural Earth pero en la época se llaman de otra forma.
    'Germany': 'Alemania', 'Ukraine': 'Ucrania', 'Russia': 'Rusia', 'United Kingdom': 'Reino Unido', 'Turkey': 'Turquía',
    'China': 'China', 'Japan': 'Japón', 'Italy': 'Italia', 'Austria': 'Austria', 'Hungary': 'Hungría', 'Poland': 'Polonia',
}
# Grupos: varias piezas que se pintan juntas al pedir el grupo ('Alemania (zonas de ocupación)').
GRUPOS = {
    'Germany (Soviet)': 'Alemania (zonas de ocupación)', 'Germany (UK)': 'Alemania (zonas de ocupación)',
    'Germany (USA)': 'Alemania (zonas de ocupación)', 'Germany (France)': 'Alemania (zonas de ocupación)',
    'Korea (USSR)': 'Corea (zonas de ocupación)', 'Korea (USA)': 'Corea (zonas de ocupación)',
}

# Piezas que comparten frontera de estado: entre ellas solo va su línea propia (la demarcación de 1954, discontinua).
UNIDAD_FRONTERA = {'North Vietnam': 'Vietnam', 'South Vietnam': 'Vietnam'}

ne = json.load(open('public/data/paises.geojson'))
NE_ES = {f['properties']['nombre_en']: f['properties']['nombre'] for f in ne['features']}
tierra = unary_union([shape(f['geometry']).buffer(0) for f in json.load(open('public/data/paises-50m.geojson'))['features']])
tierra = tierra.simplify(0.01, preserve_topology=True)
COSTA = tierra.boundary

# Nombres de la fuente que en inglés se leen como español/portugués: su exónimo inglés común (solo el campo 'en').
EN_COMUN = {'Cabo Verde': 'Cape Verde'}

def es(nombre):
    if not nombre:
        return ''
    return NOMBRES.get(nombre) or NE_ES.get(nombre) or nombre

def area_km2(g):
    # Área aproximada (proyección equivalente sencilla: grados² × cos(latitud) × 111,32²).
    if g.is_empty:
        return 0
    lat = g.centroid.y
    return round(g.area * math.cos(math.radians(lat)) * 111.32 ** 2)

def redondear_c(c):
    if isinstance(c, (int, float)):
        return round(c, 3)
    return [redondear_c(x) for x in c]

def redondear(geo):
    return {'type': geo['type'], 'coordinates': redondear_c(geo['coordinates'])}

def polis(g):
    return [g] if g.geom_type == 'Polygon' else [x for x in getattr(g, 'geoms', []) if x.geom_type == 'Polygon']

def construir(anio, feats, extra_lineas=None, internas=None):
    """feats: lista de (en, geometría, sujeto, parte). Devuelve el FeatureCollection del año."""
    por_nombre = {}
    sin = 0
    for en, g, sujeto, parte in feats:
        clave = en or f'_sin_nombre_{sin}'
        if not en:
            sin += 1
        a = por_nombre.setdefault(clave, {'g': [], 'sujeto': sujeto, 'parte': parte, 'en': en})
        a['g'].append(g)
    piezas = []
    for clave, a in por_nombre.items():
        g = unary_union([x.buffer(0) for x in a['g']]).intersection(tierra)
        g = g.simplify(0.02, preserve_topology=True)
        g = unary_union([p for p in polis(g) if p.area > 0.0004])  # fuera las motas de < ~5 km²
        if g.is_empty:
            continue
        piezas.append((clave, a, g))
    # Fronteras: todos los bordes menos la costa (y menos las fronteras internas, que van aparte).
    soberanas = {}
    for clave, a, g in piezas:
        s = a['parte'] or UNIDAD_FRONTERA.get(a['en'], clave)
        soberanas.setdefault(s, []).append(g)
    bordes = unary_union([unary_union(gs).boundary for gs in soberanas.values()])
    fronteras = bordes.difference(COSTA.buffer(0.03))
    fronteras = linemerge(fronteras) if fronteras.geom_type in ('MultiLineString', 'GeometryCollection') else fronteras
    salida = []
    for clave, a, g in piezas:
        en = a['en']
        nombre = es(en)
        props = {'id': clave, 'es': nombre, 'en': EN_COMUN.get(en, en) or '', 'sujeto': es(a['sujeto']) if a['sujeto'] else '',
                 'area': area_km2(g)}
        if en in GRUPOS:
            props['grupo'] = GRUPOS[en]
        if a['parte']:
            props['parte'] = a['parte']
        salida.append({'type': 'Feature', 'properties': props, 'geometry': redondear(mapping(g))})
        if en:
            # El rótulo va en la pieza mayor (Dinamarca: la de Europa, no Groenlandia).
            candidatas = [p for p in polis(g) if en != 'Denmark' or p.centroid.x > -30] or polis(g)
            mayor = max(candidatas, key=lambda p: p.area)
            punto = polylabel(mayor, tolerance=0.05)
            # Mismos campos que data/paises-etiquetas.geojson (nombre, rank, min_label, holgura): el rótulo de época usa
            # las mismas expresiones de tamaño y aparición que el del mapa actual (estilos.ts, tamanoPaisAtlas).
            radio_km = mayor.exterior.distance(punto) * 111.32 * math.cos(math.radians(punto.y)) ** 0.5
            area = props['area']
            # Un mapa de época se lee por sus nombres: entran antes que los de hoy (min_label más bajo).
            min_label = 1 if area > 3e6 else 1.5 if area > 1e6 else 2 if area > 3e5 else 2.7 if area > 1e5 else 3.5 if area > 3e4 \
                else 4.3 if area > 1e4 else 5.5
            if a['parte']:
                min_label = max(min_label, 4)
            rank = 2 if area > 3e6 else 3 if area > 1e6 else 4 if area > 3e5 else 5 if area > 1e5 else 6 if area > 3e4 else 7
            salida.append({'type': 'Feature', 'properties': {'tipo': 'rotulo', 'id': clave, 'nombre': nombre, 'area': area,
                           'holgura': round(2 * radio_km), 'min_label': min_label, 'rank': rank,
                           **({'parte': a['parte']} if a['parte'] else {}), **({'grupo': GRUPOS[en]} if en in GRUPOS else {})},
                           'geometry': {'type': 'Point', 'coordinates': [round(punto.x, 3), round(punto.y, 3)]}})
            # Imperios que van de Europa a Asia (Imperio ruso, URSS): su polo de inaccesibilidad cae en Siberia y en un mapa
            # de Europa no salía el nombre. Llevan un segundo rótulo en su parte europea (al oeste de los Urales, 60° E).
            if area > 5e6 and punto.x > 60:
                oeste = mayor.intersection(Polygon([(-30, 30), (60, 30), (60, 80), (-30, 80)]))
                if not oeste.is_empty and area_km2(oeste) > 1e6:
                    trozo = max(polis(oeste), key=lambda p: p.area)
                    p2 = polylabel(trozo, tolerance=0.05)
                    r2 = trozo.exterior.distance(p2) * 111.32 * math.cos(math.radians(p2.y)) ** 0.5
                    salida.append({'type': 'Feature', 'properties': {**salida[-1]['properties'], 'holgura': round(2 * r2)},
                                   'geometry': {'type': 'Point', 'coordinates': [round(p2.x, 3), round(p2.y, 3)]}})
    def lineas(g, props):
        if g.is_empty:
            return
        g = g.simplify(0.01)
        partes = [x for x in getattr(g, 'geoms', [g]) if x.geom_type == 'LineString' and x.length > 0.02]
        if partes:
            salida.append({'type': 'Feature', 'properties': props,
                           'geometry': redondear(mapping(MultiLineString(partes)))})
    lineas(fronteras, {'tipo': 'frontera', 'clase': 'estado'})
    for g, props in (internas or []):
        lineas(g.difference(bordes.buffer(0.03)).difference(COSTA.buffer(0.03)), props)
    for g, props in (extra_lineas or []):
        lineas(g, props)
    return {'type': 'FeatureCollection', 'metadata': {
        'anio': anio, 'fuente': 'aourednik/historical-basemaps (GPL-3.0), commit da7a4b7 (2026-09-15)',
        'nota': 'Fronteras de escala mundial (precisión baja). Recortadas a la tierra de Natural Earth 50m. Nombres en español: '
                'scripts/preparar-historico.py.'}, 'features': salida}

def leer_anio(anio):
    d = json.load(open(f'{ORIGEN}/historico/mundo_{anio}.geojson'))
    return [(f['properties'].get('NAME'), shape(f['geometry']), f['properties'].get('SUBJECTO'), None) for f in d['features']]

def guardar(nombre, fc):
    # Nombres que la tabla no cubre, culturas sin estado y vecinos de cada rótulo (scripts/epocas/limpiar_epocas.py).
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'epocas'))
    from limpiar_epocas import limpiar
    fc = limpiar(fc)
    ruta = f'{SALIDA}/{nombre}'
    with open(ruta, 'w') as f:
        json.dump(fc, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{ruta}: {os.path.getsize(ruta) / 1e6:.2f} MB')

if ANTIGUOS:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from epocas_antiguas import ANIOS_ANTIGUOS, NOMBRES_ANTIGUOS, archivo_origen, corregir, rotulos_region
    for k, v in NOMBRES_ANTIGUOS.items():
        NOMBRES.setdefault(k, v)
    ruta_indice = f'{SALIDA}/indice.json'
    indice = json.load(open(ruta_indice))
    pedidos = [int(x) for x in sys.argv[3:]]
    for anio in [a for a in ANIOS_ANTIGUOS if not pedidos or a in pedidos]:
        d = json.load(open(os.path.join(ANTIGUOS, archivo_origen(anio))))
        feats = corregir(anio, [(f['properties'].get('NAME'), shape(f['geometry']), f['properties'].get('SUBJECTO'), None)
                                for f in d['features'] if f.get('geometry')])
        fc = construir(anio, feats)
        fc['features'] += rotulos_region(anio)
        fc['metadata']['nota'] += ' Fronteras aproximadas (la fuente avisa: verificar antes de uso académico).'
        guardar(f'mundo_{anio}.geojson', fc)
        indice['entidades'][str(anio)] = sorted({f['properties']['es'] for f in fc['features']
                                                 if f['properties'].get('tipo') is None and f['properties']['es']})
    indice['anios'] = sorted(set(indice['anios']) | set(ANIOS_ANTIGUOS))
    with open(ruta_indice, 'w') as f:
        json.dump(indice, f, ensure_ascii=False, indent=1)
    print('indice.json:', indice['anios'])
    sys.exit(0)

indice = {'anios': [], 'entidades': {}}
for anio in ANIOS:
    feats = leer_anio(anio)
    internas = []
    if anio == 1945:
        # RSS de Ucrania dentro de la URSS (geometría de Natural Earth sin Crimea, recortada a la URSS de 1945).
        uc = json.load(open(f'{ORIGEN}/ucrania/ucrania-1945.geojson'))
        rss = next(shape(f['geometry']) for f in uc['features'] if f['properties'].get('tipo') == 'rss_ucrania_1945')
        urss = unary_union([g.buffer(0) for en, g, s, p in feats if en == 'USSR'])
        rss = rss.buffer(0).intersection(urss)
        feats = [(en, (g.buffer(0).difference(rss) if en == 'USSR' else g), s, p) for en, g, s, p in feats]
        feats.append(('Ukrainian SSR', rss, 'USSR', 'USSR'))
        NOMBRES['Ukrainian SSR'] = 'RSS de Ucrania'
        internas.append((rss.boundary, {'tipo': 'frontera', 'clase': 'interna'}))
    fc = construir(anio, feats, internas=internas)
    guardar(f'mundo_{anio}.geojson', fc)
    indice['anios'].append(anio)
    indice['entidades'][anio] = sorted({f['properties']['es'] for f in fc['features']
                                        if f['properties'].get('tipo') is None and f['properties']['es']})

# 1956: 1960 con Vietnam partido por la línea de demarcación provisional (Acuerdos de Ginebra, 21-07-1954).
vn = json.load(open(f'{ORIGEN}/vietnam/vietnam-1956.geojson'))
linea = next(shape(f['geometry']) for f in vn['features'] if f['properties'].get('tipo') == 'linea')
cs = list(linea.coords)
este, oeste = (cs[0], cs[-1]) if cs[0][0] > cs[-1][0] else (cs[-1], cs[0])
orden = cs if cs[0][0] > cs[-1][0] else cs[::-1]  # de este a oeste
# Todo lo que queda al norte de la línea, prolongada al oeste por Laos (al sur del paralelo 17 y al oeste de la línea no
# hay Vietnam): el noroeste (Dien Bien Phu, 103° E) es del Norte.
norte = Polygon([(este[0] + 2, este[1]), *orden, (95, oeste[1]), (95, 30), (este[0] + 2, 30)]).buffer(0)
feats = []
for en, g, s, p in leer_anio(1960):
    if en == 'Vietnam':
        g = g.buffer(0)
        feats.append(('North Vietnam', g.intersection(norte), 'North Vietnam', None))
        feats.append(('South Vietnam', g.difference(norte), 'South Vietnam', None))
    else:
        feats.append((en, g, s, p))
NOMBRES['North Vietnam'] = 'Vietnam del Norte'
NOMBRES['South Vietnam'] = 'Vietnam del Sur'
GRUPOS['North Vietnam'] = GRUPOS['South Vietnam'] = 'Vietnam'
fc = construir(1956, feats, extra_lineas=[(linea, {'tipo': 'frontera', 'clase': 'demarcacion',
               'nota': 'Línea de demarcación militar provisional (paralelo 17), trazado aproximado ±3 km'})])
fc['metadata']['nota'] += ' Vietnam partido por la línea de demarcación de 1954 (trazado aproximado).'
guardar('mundo_1956.geojson', fc)
indice['anios'] = sorted(indice['anios'] + [1956])
indice['entidades'][1956] = sorted({f['properties']['es'] for f in fc['features'] if f['properties'].get('tipo') is None and f['properties']['es']})

# Datos que se copian tal cual (pequeños).
copias = {
    'ucrania/ucrania-1945.geojson': 'ucrania-1945.geojson', 'ucrania/ucrania-dejure.geojson': 'ucrania-dejure.geojson',
    # ocupado-serie y frente-<fecha> (DeepStateMap): los genera scripts/frente-ucrania/preparar.py (no se copian de ORIGEN).
    'vietnam/vietnam-1956.geojson': 'vietnam-1956.geojson', 'listas/bloques.json': 'bloques.json',
    'listas/bases-y-cadenas.geojson': 'bases-y-cadenas.geojson',
    'licencias/historical-basemaps-GPL-3.0.txt': 'LICENCIA-historical-basemaps-GPL-3.0.txt',
}
for a, b in copias.items():
    shutil.copy(f'{ORIGEN}/{a}', f'{SALIDA}/{b}')
with open(f'{SALIDA}/indice.json', 'w') as f:
    json.dump(indice, f, ensure_ascii=False, indent=1)
print('indice.json:', indice['anios'])
