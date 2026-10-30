# Subgrupo «Abiertas · precisión por línea, red actual», tanda 2 (Rusia, India, Argentina, Brasil, Sudáfrica) — FUENTES.md §11 bis.
# Mismo método que preparar_abiertos.py: Wikidata P1619 (año mínimo) + relación OSM P402 (API relation/<id>/full.json).
# Entrada: carpeta con raw/wd_<pais>.json (SPARQL de §11 con wd:Q159|Q668|Q414|Q155|Q96|Q258|Q79|Q298), raw/osm/<id>.json y
# sel.json (líneas elegidas a mano: fuera metros, metros ligeros, funiculares/planos inclinados, el Transiberiano —ver §11 bis—
# y todo lo posterior a 2000). México y Egipto solo tienen metros/tren ligero en Wikidata con P402 → hueco; Chile: consulta caducada.
# (Requiere raw/osm, borrado tras generar; volver a descargar con el fetch de §11.)
# Uso: python3 -I scripts/ferrocarriles/preparar_abiertos_mundo.py /tmp/claude-0/ferro-abiertos-2
import json
import os
import sys
from pathlib import Path

from shapely.geometry import LineString, mapping
from shapely.ops import linemerge, unary_union

RAIZ = Path(__file__).resolve().parents[2]
SAL = RAIZ / 'public/data/ferrocarriles/1800-2000'
D = Path(sys.argv[1])
# Nombres legibles (Wikidata los da ambiguos o vacíos en español).
NOMBRES = {
    'Q803184': ('San Petersburgo–Moscú (ferrocarril Nikoláyevski)', 'Saint Petersburg–Moscow (Nikolaevskaya Railway)'),
    'Q4248874': ('Moscú–Kursk', 'Moscow–Kursk line'), 'Q22117593': ('Anillo ferroviario de Moscú', 'Moscow Central Ring Railway'),
    'Q5061366': ('Bombay–Thane (Central Line de Bombay)', 'Bombay–Thane (Mumbai Central Line)'),
    'Q5654835': ('Harbour Line de Bombay', 'Mumbai Harbour Line'), 'Q17051636': ('Delhi–Kalka', 'Delhi–Kalka line'),
    'Q6697763': ('Lucknow–Kanpur', 'Lucknow–Kanpur line'),
    'Q1274493': ('Linha do Centro (E. F. Dom Pedro II)', 'Linha do Centro (Dom Pedro II Railway)'),
    'Q1370560': ('Ferrocarril de Campos do Jordão', 'Campos do Jordão Railway'), 'Q10269439': ('EF-265', 'EF-265'),
    'Q61001198': ('Ramal de São Paulo', 'São Paulo branch'), 'Q61001266': ('Variante do Parateí', 'Parateí variant'),
    'Q10318735': ('Línea troncal de la Sorocabana', 'Sorocabana trunk line'), 'Q30938175': ('Ramal Cruz Alta–Santa Rosa', 'Cruz Alta–Santa Rosa branch'),
    'Q56349294': ('Ramal de Piracicaba', 'Piracicaba branch'), 'Q59388769': ('Ramal de Suzano', 'Suzano branch'),
    'Q7530796': ('Sishen–Saldanha', 'Sishen–Saldanha line'),
}
# Una sola capa (ferro-abierta-mundo, campo «pais»): cinco capas más hacían «Añadir las capas» mucho más lento (FUENTES §11 bis).
PAISES = {'rusia': ('Rusia', 'Russia'), 'india': ('India', 'India'), 'argentina': ('Argentina', 'Argentina'),
          'brasil': ('Brasil', 'Brazil'), 'sudafrica': ('Sudáfrica', 'South Africa')}
todas = []


def ways(rid, seen):
    p = D / 'raw/osm' / f'{rid}.json'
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


def r(c):
    return [round(c[0], 5), round(c[1], 5)]


sel = json.load(open(D / 'sel.json'))
for k, (pais, pais_en) in PAISES.items():
    sal, sin = [], []
    for q, it in sorted(sel.items(), key=lambda kv: kv[1]['y']):
        if it['k'] != k:
            continue
        ls, seen = [], set()
        for o in it['osm']:
            ls += ways(o, seen)
        if not ls:
            sin.append(q)
            continue
        u = unary_union(ls)
        g = (linemerge(u) if u.geom_type == 'MultiLineString' else u).simplify(0.0009, preserve_topology=False)
        g = mapping(g)
        if g['type'] == 'LineString':
            co = [r(c) for c in g['coordinates']]
        elif g['type'] == 'MultiLineString':
            co = [[r(c) for c in l] for l in g['coordinates']]
        else:
            sin.append(q)
            continue
        es, en = NOMBRES.get(q, (it['es'] or it['n'], it['n']))
        assert 1800 <= it['y'] <= 2000
        sal.append({'type': 'Feature', 'geometry': {'type': g['type'], 'coordinates': co}, 'properties': {
            'anio': it['y'], 'precision': 'año de apertura de la línea (primer tramo); trazado actual completo',
            'precision_en': 'opening year of the line (first section); full current route',
            'nombre': es, 'nombre_en': en, 'wikidata': q, 'pais': pais, 'pais_en': pais_en,
            'fuente': f"Fecha: Wikidata {q} (P1619, CC0) · trazado: © colaboradores de OpenStreetMap, relación {', '.join(it['osm'])} (ODbL)",
            'url_fuente': f'https://www.wikidata.org/wiki/{q}', 'licencia': 'ODbL 1.0 (trazado OSM) + CC0 (Wikidata)'}})
    todas += sal
    print(k, len(sal), 'líneas', 'sin geometría:', sin)
todas.sort(key=lambda f: f['properties']['anio'])
json.dump({'type': 'FeatureCollection', 'features': todas}, open(SAL / 'abiertas-mundo.geojson', 'w'), ensure_ascii=False, separators=(',', ':'))
print('ferro-abierta-mundo', len(todas), 'líneas')
