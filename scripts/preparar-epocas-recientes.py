"""Fronteras de 2000 a 2026 para Electric Eye (src/epocas.ts), a partir de Natural Earth (dominio público).

Uso: python3 scripts/preparar-epocas-recientes.py      (desde la raíz del repositorio)

historical-basemaps (GPL-3.0) acaba en 1994. Desde ahí, las instantáneas salen del mapa de países del propio proyecto
(public/data/paises.geojson = Natural Earth Admin 0, dominio público) deshaciendo los cambios reales posteriores a cada año:

  año   cambios respecto al año anterior (fuente de las fechas: resoluciones ONU / declaraciones oficiales)
  2000  Eritrea ya independiente (24-05-1993). R. F. de Yugoslavia (Serbia + Montenegro + Kosovo, este bajo
        administración de la ONU, UNMIK, desde 1999). Timor Oriental bajo administración de la ONU (UNTAET, 1999-2002).
        Sudán sin dividir. Crimea en Ucrania.
  2008  Timor Oriental independiente (20-05-2002). Serbia y Montenegro separados (03/05-06-2006). Kosovo declara la
        independencia (17-02-2008): reconocimiento parcial, se marca disputado. Sudán sin dividir.
  2011  Sudán del Sur independiente (09-07-2011).
  2014  Crimea ocupada y anexionada por Rusia (marzo de 2014): ENTIDAD PROPIA «Crimea (ocupada por Rusia)», no Rusia.
        No hay datos libres fiables del frente de Donbás 2014-2022: no se dibuja (documentado en docs/epocas/FUENTES.md).
  2026  Territorios de Ucrania ocupados por Rusia (incluida Crimea) a 16-07-2026, de la serie libre oficial
        (public/data/historico/ocupado-oficial.geojson: Ministerio de Desarrollo de Ucrania, lista Perelik, y OCHA,
        CC BY-IGO; scripts/frente-ucrania/preparar-oficial.py): ENTIDAD PROPIA «Ucrania ocupada por Rusia», disputada.

Natural Earth pone Crimea dentro de Rusia: se toma de ucrania-dejure.geojson (Ucrania con Crimea) y se resta a Rusia.
Cada entidad lleva 'es' y 'en' (nombre completo en inglés) y su rótulo 'nombre' y 'nombre_en' (el mapa en inglés los usa).
Las entidades ocupadas o disputadas llevan 'disputa': 1 y 'parte' = el Estado de iure (frontera internacional intacta;
la línea de contacto va aparte como 'demarcacion', discontinua).
Reutiliza construir() y guardar() de scripts/preparar-historico.py (misma simplificación, recorte a la tierra y rótulos).
"""
import json, os, sys
from shapely.geometry import shape
from shapely.ops import unary_union

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(RAIZ)
# Funciones comunes (todo lo anterior a leer_anio: construir, tierra, nombres…) sin ejecutar la generación de ese script.
_src = open('scripts/preparar-historico.py', encoding='utf8').read()
_ns = {'__file__': os.path.abspath('scripts/preparar-historico.py'), '__name__': 'preparar_historico'}
sys.argv = [sys.argv[0]]
exec(compile(_src.split('\ndef leer_anio')[0] + '\n' + 'def guardar' + _src.split('\ndef guardar')[1].split('\nif ANTIGUOS')[0],
             'preparar-historico.py', 'exec'), _ns)
construir, guardar, SALIDA = _ns['construir'], _ns['guardar'], _ns['SALIDA']

ANIOS = [2000, 2008, 2011, 2014, 2026]

# Abreviaturas de Natural Earth → nombre completo en inglés (el rótulo del mapa en inglés).
EN_COMPLETO = {
    'Bosnia and Herz.': 'Bosnia and Herzegovina', 'Dem. Rep. Congo': 'Democratic Republic of the Congo',
    'Central African Rep.': 'Central African Republic', 'Dominican Rep.': 'Dominican Republic', 'Eq. Guinea': 'Equatorial Guinea',
    'S. Sudan': 'South Sudan', 'W. Sahara': 'Western Sahara', 'N. Cyprus': 'Northern Cyprus', 'Antigua and Barb.': 'Antigua and Barbuda',
    'Solomon Is.': 'Solomon Islands', 'Falkland Is.': 'Falkland Islands', 'Faeroe Is.': 'Faroe Islands',
    'Fr. S. Antarctic Lands': 'French Southern and Antarctic Lands', 'Fr. Polynesia': 'French Polynesia',
    'United States of America': 'United States', 'eSwatini': 'Eswatini', 'St. Kitts and Nevis': 'Saint Kitts and Nevis',
    'St. Vin. and Gren.': 'Saint Vincent and the Grenadines', 'S. Geo. and the Is.': 'South Georgia and the South Sandwich Islands',
    'Marshall Is.': 'Marshall Islands', 'N. Mariana Is.': 'Northern Mariana Islands', 'Cayman Is.': 'Cayman Islands',
    'Turks and Caicos Is.': 'Turks and Caicos Islands', 'British Virgin Is.': 'British Virgin Islands', 'U.S. Virgin Is.': 'U.S. Virgin Islands',
    'Cook Is.': 'Cook Islands', 'Pitcairn Is.': 'Pitcairn Islands', 'Heard I. and McDonald Is.': 'Heard Island and McDonald Islands',
    'Wallis and Futuna Is.': 'Wallis and Futuna', 'Br. Indian Ocean Ter.': 'British Indian Ocean Territory',
}

ne = json.load(open('public/data/paises.geojson'))['features']
geo = {f['properties']['iso']: shape(f['geometry']).buffer(0) for f in ne}
nom = {f['properties']['iso']: (f['properties']['nombre'], EN_COMPLETO.get(f['properties']['nombre_en'], f['properties']['nombre_en'])) for f in ne}
dejure = unary_union([shape(f['geometry']).buffer(0) for f in json.load(open(f'{SALIDA}/ucrania-dejure.geojson'))['features']])
crimea = dejure.difference(geo['UKR']).buffer(0)
crimea = unary_union([p for p in getattr(crimea, 'geoms', [crimea]) if p.area > 0.05])  # sin las astillas del borde
FECHA_OCUPADO = '2026-07-16'
ocupado_serie = json.load(open(f'{SALIDA}/ocupado-oficial.geojson'))['features']
ocu26 = next(f for f in ocupado_serie if f['properties']['fecha'] == FECHA_OCUPADO)
ocupado_2026 = unary_union([shape(ocu26['geometry']).buffer(0), crimea]).intersection(dejure).buffer(0)

# Nombres en español/inglés de las entidades que no están en Natural Earth tal cual.
ES = {}
def ent(en, es_):
    ES[en] = es_
    return en

def piezas(anio):
    """(en, geometría, sujeto, parte) del año, y las líneas de demarcación."""
    g = dict(geo)
    nombres = dict(nom)
    extra = {}   # iso → (es, en, sujeto, parte, disputa)
    lineas = []
    g['RUS'] = g['RUS'].difference(crimea)
    ucr = dejure
    if anio < 2014:
        g['UKR'] = dejure
    elif anio < 2022:
        g['UKR'] = dejure.difference(crimea)
        g['CRIMEA'] = crimea
        extra['CRIMEA'] = ('Crimea (ocupada por Rusia)', 'Crimea (occupied by Russia)', 'Rusia', 'Ukraine', 1)
    else:
        g['UKR'] = dejure.difference(ocupado_2026)
        g['UKR-OCU'] = ocupado_2026
        extra['UKR-OCU'] = ('Ucrania ocupada por Rusia', 'Russian-occupied Ukraine', 'Rusia', 'Ukraine', 1)
        # Línea de contacto: el borde del ocupado dentro de Ucrania (sin la frontera internacional ni la costa).
        lineas.append((ocupado_2026.boundary.difference(ucr.boundary.buffer(0.02)),
                       {'tipo': 'frontera', 'clase': 'demarcacion', 'nota': f'Línea de contacto aproximada {FECHA_OCUPADO} (Perelik/OCHA)'}))
    if anio < 2011:
        g['SDN'] = unary_union([g['SDN'], g.pop('SSD')])
    if anio < 2008:
        g.pop('KOS')
        if anio < 2006:
            g['SRB'] = unary_union([g['SRB'], g.pop('MNE'), geo['KOS']])
            nombres['SRB'] = ('Yugoslavia (R. F.)', 'Yugoslavia (FR)')
    else:
        extra['KOS'] = ('Kosovo (reconocimiento parcial)', 'Kosovo (partially recognised)', '', '', 1)
    if anio < 2002:
        extra['TLS'] = ('Timor Oriental (administración de la ONU)', 'East Timor (UN administration)', '', '', 1)
    salida = []
    for iso, gg in g.items():
        if iso in extra:
            es_, en, sujeto, parte, disputa = extra[iso]
        else:
            es_, en = nombres[iso]
            sujeto, parte, disputa = '', '', 0
        ES[en] = es_
        salida.append((en, gg, sujeto or None, parte or None, disputa))
    return salida, lineas

indice = json.load(open(f'{SALIDA}/indice.json'))
for anio in ANIOS:
    feats, lineas = piezas(anio)
    disputas = {en for en, *_r, d in feats if d}
    _ns['NOMBRES'].update(ES)   # construir() pone el español con es(): primero esta tabla
    fc = construir(anio, [(en, g, s, p) for en, g, s, p, _d in feats], extra_lineas=lineas)
    fc['metadata'] = {'anio': anio, 'fuente': 'Natural Earth Admin 0 (dominio público) vía public/data/paises.geojson; '
                      + (f'ocupación de Ucrania: Min. Desarrollo de Ucrania (Perelik) y OCHA, CC BY-IGO, {FECHA_OCUPADO}. ' if anio >= 2022 else '')
                      + 'Cambios por año: scripts/preparar-epocas-recientes.py.',
                      'nota': 'Fronteras de facto con las ocupaciones y secesiones disputadas como entidades propias (disputa=1).'}
    for f in fc['features']:
        q = f['properties']
        en = q.get('en') if q.get('tipo') is None else q.get('id')
        if q.get('tipo') == 'rotulo':
            q['nombre_en'] = q['id']
        if en in disputas:
            q['disputa'] = 1
    guardar(f'mundo_{anio}.geojson', fc)
    indice['entidades'][str(anio)] = sorted({f['properties']['es'] for f in fc['features']
                                             if f['properties'].get('tipo') is None and f['properties']['es']})
indice['anios'] = sorted(set(indice['anios']) | set(ANIOS))
with open(f'{SALIDA}/indice.json', 'w') as f:
    json.dump(indice, f, ensure_ascii=False, indent=1)
print('indice.json:', indice['anios'])


def reparar(ruta):
    """Polígonos válidos tras simplificar: con anillos que se cruzan (Ucrania menos lo ocupado), earcut pintaba una
    cuña fina de lado a lado del país en el mapa. make_valid y solo las partes de superficie, con 6 decimales."""
    from shapely.validation import make_valid
    from shapely.geometry import mapping, MultiPolygon, Polygon
    fc = json.load(open(ruta))
    n = 0
    for f in fc['features']:
        g = f.get('geometry')
        if not g or g['type'] not in ('Polygon', 'MultiPolygon'):
            continue
        s = shape(g)
        if s.is_valid:
            continue
        v = make_valid(s)
        partes = [p for p in getattr(v, 'geoms', [v]) if isinstance(p, (Polygon, MultiPolygon))]
        pols = [q for p in partes for q in (p.geoms if isinstance(p, MultiPolygon) else [p])]
        f['geometry'] = json.loads(json.dumps(mapping(MultiPolygon(pols))))
        n += 1
    with open(ruta, 'w') as fh:
        json.dump(fc, fh, ensure_ascii=False, separators=(',', ':'))
    return n


for _a in ANIOS:
    print(f'mundo_{_a}: {reparar(f"{SALIDA}/mundo_{_a}.geojson")} polígonos reparados')
