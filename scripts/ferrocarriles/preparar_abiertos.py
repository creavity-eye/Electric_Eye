# Subgrupo «Abiertas · precisión por línea, red actual» de Ferrocarriles 1800–2000 (docs/ferrocarriles/FUENTES.md §11).
# Entrada: carpeta con japon/francia/italia/alemania/espana.geojson (Wikidata P1619 + relación OSM P402; ver su README).
# Aquí: fuera metros, tranvías, funiculares, monorraíles y teleféricos; una línea por elemento de Wikidata (sin repetir entre
# países); dos fechas corregidas con fuente; campos comunes (nombre, nombre_en, fuente, url_fuente, licencia, precision).
# Uso: python3 -I scripts/ferrocarriles/preparar_abiertos.py /tmp/claude-0/ferro-abiertos-datos
import json
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
SAL = RAIZ / 'public/data/ferrocarriles/1800-2000'
ORIG = Path(sys.argv[1])
NO_TREN = re.compile(r'\btram(way|vía|vias)?\b|tranv|straßenbahn|strassenbahn|\bmetro\b|métro|\bu-bahn\b|subway|monorail|'
                     r'schwebebahn|cable car|\bcable\b|funic|seilbahn|streetcar|ropeway|\bl[ií]nea m\d|tramvia|metropolitana', re.I)
# Correcciones (Wikidata daba otra fecha). Fuente citada en FUENTES.md §11.
CORRIGE = {
    'Kagoshima Main Line': (1889, 'Kyushu Railway abrió Mojikō–Hakata–Kumamoto de 1889 a 1891 (D. Free, Early Japanese Railways 1853–1914, Tuttle 2008, ISBN 978-4805310069; citado en en.wikipedia «Kagoshima Main Line»)',
                            'https://en.wikipedia.org/wiki/Kagoshima_Main_Line'),
    'Bordeaux–Irun railway': (1864, '1841 era solo Bordeaux–La Teste; la línea llega a Irún el 21-4-1864 (F. y M. Palau 2004, pp. 8-9; A. Joanne, Atlas historique et statistique des chemins de fer français, 1859; citado en fr.wikipedia)',
                              'https://fr.wikipedia.org/wiki/Ligne_de_Bordeaux-Saint-Jean_%C3%A0_Irun'),
}
PAISES = [('japon', 'ferro-abierta-japon'), ('alemania', 'ferro-abierta-alemania'), ('francia', 'ferro-abierta-francia'),
          ('italia', 'ferro-abierta-italia'), ('espana', 'ferro-abierta-espana')]
vistos = set()
for archivo, cid in PAISES:
    sal, fuera = [], 0
    for f in json.load(open(ORIG / f'{archivo}.geojson'))['features']:
        q = f['properties']
        if NO_TREN.search(' | '.join(str(q.get(k, '')) for k in ('nombre_es', 'nombre_en', 'nombre_local'))):
            fuera += 1
            continue
        if q['wikidata'] in vistos:
            continue
        vistos.add(q['wikidata'])
        anio, nota, url = int(q['anio']), '', f"https://www.wikidata.org/wiki/{q['wikidata']}"
        if q['nombre_en'] in CORRIGE:
            anio, nota, url = CORRIGE[q['nombre_en']]
        assert 1800 <= anio <= 2000
        rel = ', '.join(str(r) for r in q['osm_relation'])
        sal.append({'type': 'Feature', 'geometry': f['geometry'], 'properties': {
            'anio': anio, 'precision': 'año de apertura de la línea (primer tramo); trazado actual completo',
            'precision_en': 'opening year of the line (first section); full current route',
            'nombre': q['nombre_es'], 'nombre_en': q['nombre_en'], 'wikidata': q['wikidata'],
            'fuente': f"Fecha: Wikidata {q['wikidata']} (P1619, CC0){' corregida: ' + nota if nota else ''} · trazado: © colaboradores de OpenStreetMap, relación {rel} (ODbL)",
            'url_fuente': url, 'licencia': 'ODbL 1.0 (trazado OSM) + CC0 (Wikidata)'}})
    json.dump({'type': 'FeatureCollection', 'features': sal}, open(SAL / f'abiertas-{archivo}.geojson', 'w'), ensure_ascii=False, separators=(',', ':'))
    a = [x['properties']['anio'] for x in sal]
    print(cid, len(sal), 'líneas', min(a), max(a), f'({fuera} metros/tranvías/funiculares fuera)')
