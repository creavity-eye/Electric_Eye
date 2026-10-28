#!/usr/bin/env python3
"""Lugar reconocible de cada batalla (public/batallas/batallas.json → campo «lugar»).

Para cada una de las 8 batallas:
  1. Coordenadas: la propiedad P625 de la batalla en Wikidata (QID citado) contra el «campo» del JSON; la diferencia en km
     queda escrita. Gaugamela y Zama tienen sitio incierto: «aproximada»: true y una nota (la ficha y el crédito lo dicen).
  2. Suelo: cobertura real del suelo alrededor del campo (ESA WorldCover 10 m 2021 v200, CC BY 4.0, leída por rangos del
     bucket abierto de AWS) a ~30 m por píxel, con colores naturales (cultivo, pastizal, bosque, matorral, suelo desnudo,
     humedal, agua) y los ríos de OpenStreetMap (ODbL) trazados encima. Lo urbano de hoy (clase 50) no se pinta como
     ciudad: toma la cobertura de alrededor (no existía en la batalla). Borde fundido a transparente: se mezcla con el
     atlas. Sale public/batallas/lugar/<id>.webp y sus límites [oeste, sur, este, norte].
  3. Rótulos de lugar: ríos, costa, pueblos y colinas clave con coordenadas de OpenStreetMap (Nominatim, ODbL) y el mar de
     Natural Earth (dominio público), con nombre en español y en inglés. Los que caen bajo las piezas o fuera del encuadre
     del campo se descartan después (scripts/hoja-batallas-lugar.mjs mide en pantalla y marca «visible»).

Las respuestas de OSM y Wikidata se guardan en scripts/batallas-lugar/cache.json (versionado): se regenera sin red.
Uso: python3 scripts/batallas-lugar.py [--sin-red] [id …]   (rasterio, numpy, scipy y Pillow)
"""
import json
import math
import os
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
JSON_BATALLAS = os.path.join(RAIZ, 'public', 'batallas', 'batallas.json')
DESTINO = os.path.join(RAIZ, 'public', 'batallas', 'lugar')
CACHE = os.path.join(RAIZ, 'scripts', 'batallas-lugar', 'cache.json')
UA = 'ElectricEye-batallas/1.0 (https://github.com/TimothyArcher90/Electric_Eye)'
SIN_RED = '--sin-red' in sys.argv
os.environ.setdefault('CURL_CA_BUNDLE', '/root/.ccr/ca-bundle.crt')
os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')

# Batalla → QID de Wikidata (la batalla, no el pueblo) y, si el sitio es incierto, la nota.
WIKIDATA = {
    'cannas': 'Q179591', 'gaugamela': 'Q179670', 'hastings': 'Q83224', 'waterloo': 'Q48314',
    'maraton': 'Q31900', 'zama': 'Q200056', 'azincourt': 'Q188495', 'austerlitz': 'Q134114',
}
INCIERTA = {
    'gaugamela': {'es': 'Ubicación aproximada: el sitio exacto se discute (propuesta habitual: Tel Gomel, al norte de Mosul).',
                  'en': 'Approximate location: the exact site is debated (usual proposal: Tel Gomel, north of Mosul).'},
    'zama': {'es': 'Ubicación aproximada: el sitio exacto se discute (entre Siliana y Zama Regia, Túnez).',
             'en': 'Approximate location: the exact site is debated (between Siliana and Zama Regia, Tunisia).'},
}

# Candidatos a rótulo: (clase, español, inglés, consulta a Nominatim | None, [lon, lat] fijo | None).
# clase: rio (la línea se traza en el suelo y el rótulo va sobre ella), mar, pueblo, colina, sitio, marisma.
CANDIDATOS = {
    'cannas': [
        ('rio', 'Río Áufido (Ofanto)', 'Aufidus River (Ofanto)', 'Ofanto', None),
        ('mar', 'Mar Adriático', 'Adriatic Sea', None, [16.265, 41.375]),
        ('pueblo', 'Canusium (Canosa)', 'Canusium (Canosa)', 'Canosa di Puglia', None),
        ('pueblo', 'Barletta', 'Barletta', 'Barletta', None),
        ('colina', 'Colina de Cannas', 'Cannae hill', 'Canne della Battaglia', None),
    ],
    'gaugamela': [
        ('sitio', 'Tel Gomel', 'Tel Gomel', 'Tall Jumal', None),
        ('colina', 'Monte Maqlub', 'Mount Maqlub', 'Jabal Maqlub', None),
        ('rio', 'Río Jázir', 'Khazir River', 'Khazir River', None),
        ('pueblo', 'Gir Faqir', 'Gir Faqir', 'Gir Faqir', None),
        ('pueblo', 'Drishan', 'Drishan', 'Drishan', None),
        ('pueblo', 'Babaw', 'Babaw', 'Babaw', None),
        ('pueblo', 'Baraz', 'Baraz', 'Great Baraz', None),
    ],
    'hastings': [
        ('sitio', 'Abadía de Battle', 'Battle Abbey', 'Battle Abbey', None),
        ('colina', 'Colina de Telham', 'Telham Hill', 'Telham Hill', None),
        ('pueblo', 'Battle', 'Battle', 'Battle, Rother', None),
        ('pueblo', 'Catsfield', 'Catsfield', 'Catsfield', None),
        ('pueblo', 'Sedlescombe', 'Sedlescombe', 'Sedlescombe', None),
        ('pueblo', 'Netherfield', 'Netherfield', 'Netherfield', None),
    ],
    'waterloo': [
        ('sitio', 'Hougoumont', 'Hougoumont', 'Hougoumont', None),
        ('pueblo', 'Mont-Saint-Jean', 'Mont-Saint-Jean', 'Mont-Saint-Jean, Waterloo', None),
        ('pueblo', 'Plancenoit', 'Plancenoit', 'Plancenoit', None),
        ('sitio', 'La Belle Alliance', 'La Belle Alliance', 'Ferme de la Belle Alliance', None),
        ('pueblo', 'Waterloo', 'Waterloo', 'Waterloo', None),
        ('pueblo', "Braine-l'Alleud", "Braine-l'Alleud", "Braine-l'Alleud", None),
        ('pueblo', 'Lasne', 'Lasne', 'Lasne', None),
    ],
    'maraton': [
        ('mar', 'Bahía de Maratón', 'Bay of Marathon', 'Marathon Bay', None),
        ('marisma', 'Gran Marisma', 'Great Marsh', 'Έλος Σχινιά', None),
        ('colina', 'Monte Agrieliki', 'Mount Agrieliki', 'Αγριλίκι', None),
        ('rio', 'Torrente Caradro', 'Charadra stream', 'Χάραδρος', None),
        ('pueblo', 'Maratón', 'Marathon', 'Μαραθώνας', None),
    ],
    'zama': [
        ('rio', 'Uadi Siliana', 'Siliana River', 'Oued Siliana', None),
        ('rio', 'Uadi Rmil', 'Rmil River', 'Oued Ermil', None),
        ('pueblo', 'Mosrata', 'Mosrata', 'Mosrata', None),
        ('pueblo', 'El Frachich', 'El Frachich', 'El Frachich', None),
        ('pueblo', 'El Ayaida', 'El Ayaida', 'El Ayaida', None),
        ('pueblo', 'Batn Ezrayib', 'Batn Ezrayib', 'Batn Ezrayib', None),
    ],
    'azincourt': [
        ('pueblo', 'Azincourt', 'Azincourt', 'Azincourt', None),
        ('pueblo', 'Tramecourt', 'Tramecourt', 'Tramecourt', None),
        ('pueblo', 'Maisoncelle', 'Maisoncelle', 'Maisoncelle', None),
        ('pueblo', 'Ruisseauville', 'Ruisseauville', 'Ruisseauville', None),
    ],
    'austerlitz': [
        ('colina', 'Meseta de Pratzen', 'Pratzen Heights', 'Prace', None),
        ('rio', 'Arroyo Goldbach', 'Goldbach stream', 'Zlatý potok', None),
        ('colina', 'Colina del Santon', 'Santon hill', 'Santon', None),
        ('pueblo', 'Sokolnice', 'Sokolnice', 'Sokolnice', None),
        ('pueblo', 'Telnice', 'Telnice', 'Telnice', None),
    ],
}

# Ventana del suelo alrededor del campo (grados): la cámara mira al norte con 55–58° de inclinación y ve lejos.
VENTANA = {'oeste': 0.30, 'este': 0.30, 'sur': 0.16, 'norte': 0.30}
METROS_PX = 30

# WorldCover → color natural (ni el de la leyenda de «Coberturas»: aquí es paisaje, no un mapa temático).
COLOR = {
    10: (96, 120, 74),     # árboles: verde oliva hondo
    20: (156, 150, 102),   # matorral
    30: (184, 182, 124),   # pastizal
    40: (216, 198, 142),   # cultivo: paja dorada
    60: (226, 208, 170),   # suelo desnudo, desierto
    70: (240, 240, 236),   # nieve
    80: (138, 176, 186),   # agua
    90: (124, 158, 136),   # humedal
    95: (74, 112, 92),     # manglar
    100: (172, 166, 140),  # musgo y liquen
}
AGUA = (112, 158, 172)


def cargar_cache():
    try:
        return json.load(open(CACHE))
    except FileNotFoundError:
        return {}


cache = cargar_cache()


def guardar_cache():
    os.makedirs(os.path.dirname(CACHE), exist_ok=True)
    json.dump(cache, open(CACHE, 'w'), ensure_ascii=False, indent=0, sort_keys=True)


def pedir(url, intentos=5):
    if url in cache:
        return cache[url]
    if SIN_RED:
        raise SystemExit(f'sin red y sin caché: {url}')
    for k in range(intentos):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=120).read().decode()
            time.sleep(1.2)  # Nominatim: como mucho una petición por segundo
            cache[url] = d
            guardar_cache()
            return d
        except Exception as e:  # noqa: BLE001
            print('  reintento', k + 1, url[:90], e)
            time.sleep(3 + 3 * k)
    raise SystemExit(f'no responde: {url}')


def wikidata(qid):
    q = f'SELECT ?c WHERE {{ wd:{qid} wdt:P625 ?c }}'
    d = json.loads(pedir('https://query.wikidata.org/sparql?format=json&query=' + urllib.parse.quote(q)))
    v = d['results']['bindings'][0]['c']['value']  # Point(lon lat)
    lon, lat = v[v.index('(') + 1:-1].split()
    return [round(float(lon), 5), round(float(lat), 5)]


def km(a, b):
    r = math.pi / 180
    dx = (b[0] - a[0]) * 111.32 * math.cos((a[1] + b[1]) / 2 * r)
    dy = (b[1] - a[1]) * 110.57
    return math.hypot(dx, dy)


def nominatim(consulta, campo, r=0.25, rio=False):
    vb = f'{campo[0] - r},{campo[1] + r},{campo[0] + r},{campo[1] - r}'
    url = 'https://nominatim.openstreetmap.org/search?' + urllib.parse.urlencode(
        {'q': consulta, 'viewbox': vb, 'bounded': 1, 'format': 'jsonv2', 'limit': 5})
    res = json.loads(pedir(url))
    if rio:
        # Un río es su línea (waterway), no el polígono del cauce (natural=water), y mejor la relación entera.
        res = sorted([r for r in res if r.get('category') == 'waterway'], key=lambda r: r['osm_type'] != 'relation')
    else:
        # Un pueblo es su punto (place=town/village), no el centro del término municipal (boundary).
        res = sorted(res, key=lambda r: r.get('category') != 'place')
    return res[0] if res else None


def lineas_osm(r):
    """Geometría de un río de OSM: su relación (si la tiene) o el propio camino; lista de líneas [[lon, lat]…]."""
    tipo, ident = r['osm_type'], r['osm_id']
    if tipo == 'way':
        rels = ET.fromstring(pedir(f'https://api.openstreetmap.org/api/0.6/way/{ident}/relations'))
        rel = next((x.get('id') for x in rels.findall('relation')
                    if any(t.get('k') == 'waterway' for t in x.findall('tag'))), None)
        if rel:
            tipo, ident = 'relation', rel
    raiz = ET.fromstring(pedir(f'https://api.openstreetmap.org/api/0.6/{tipo}/{ident}/full'))
    nodos = {n.get('id'): (float(n.get('lon')), float(n.get('lat'))) for n in raiz.findall('node')}
    nombre = None
    out = []
    for w in raiz.findall('way'):
        tags = {t.get('k'): t.get('v') for t in w.findall('tag')}
        # Los caminos de una relación de río no siempre llevan la etiqueta: vale la de la relación.
        if tipo == 'way' and tags.get('waterway') not in ('river', 'stream', 'canal'):
            continue
        if tags.get('natural') or tags.get('waterway') in ('riverbank', 'dam', 'weir'):
            continue
        nombre = nombre or tags.get('name')
        out.append([nodos[nd.get('ref')] for nd in w.findall('nd') if nd.get('ref') in nodos])
    return out, f'{tipo}/{ident}'


def leer_worldcover(lim, ancho, alto):
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.windows import from_bounds
    o, s, e, n = lim
    out = np.zeros((alto, ancho), np.uint8)
    for la in range(int(math.floor(s / 3) * 3), int(math.floor(n / 3) * 3) + 1, 3):
        for lo in range(int(math.floor(o / 3) * 3), int(math.floor(e / 3) * 3) + 1, 3):
            nombre = f"{'N' if la >= 0 else 'S'}{abs(la):02d}{'E' if lo >= 0 else 'W'}{abs(lo):03d}"
            url = f'/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{nombre}_Map.tif'
            # Parte de la ventana que cae en esta tesela de 3°.
            to, ts, te, tn = max(o, lo), max(s, la), min(e, lo + 3), min(n, la + 3)
            if te <= to or tn <= ts:
                continue
            x0 = round((to - o) / (e - o) * ancho); x1 = round((te - o) / (e - o) * ancho)
            y0 = round((n - tn) / (n - s) * alto); y1 = round((n - ts) / (n - s) * alto)
            with rasterio.open(url) as src:
                a = src.read(1, window=from_bounds(to, ts, te, tn, src.transform), out_shape=(y1 - y0, x1 - x0),
                             resampling=Resampling.mode)
            out[y0:y1, x0:x1] = a
    return out


def pintar_suelo(b, rios):
    lon, lat = b['campo']
    lim = [round(lon - VENTANA['oeste'], 4), round(lat - VENTANA['sur'], 4), round(lon + VENTANA['este'], 4),
           round(lat + VENTANA['norte'], 4)]
    o, s, e, n = lim
    ancho = round((e - o) * 111320 * math.cos(math.radians(lat)) / METROS_PX)
    alto = round((n - s) * 110570 / METROS_PX)
    tmp = os.path.join(RAIZ, '.tmp', 'lugar', f"{b['id']}-wc.npy")
    os.makedirs(os.path.dirname(tmp), exist_ok=True)
    if os.path.exists(tmp):
        cls = np.load(tmp)
    else:
        cls = leer_worldcover(lim, ancho, alto)
        np.save(tmp, cls)
    # Lo urbano de hoy toma la clase de alrededor (moda de lo no urbano en 41 × 41 píxeles, ~1,2 km).
    from scipy import ndimage
    urb = cls == 50
    if urb.any():
        mejor = np.zeros(cls.shape, np.float32)
        sust = np.full(cls.shape, 40, np.uint8)
        for c in (10, 20, 30, 40, 60, 90):
            f = ndimage.uniform_filter((cls == c).astype(np.float32), 41)
            m = f > mejor
            mejor[m] = f[m]
            sust[m] = c
        cls = np.where(urb, sust, cls)
    # Moda 5 × 5: sin «sal y pimienta» de píxeles sueltos.
    cls = np.array(Image.fromarray(cls).filter(ImageFilter.ModeFilter(5)))
    rgb = np.zeros((alto, ancho, 3), np.float32)
    for c, col in COLOR.items():
        rgb[cls == c] = col
    nada = ~np.isin(cls, list(COLOR))
    # Textura suave fija (sembrada por batalla): campos que no son de un color plano.
    rng = np.random.default_rng(sum(map(ord, b['id'])))
    ruido = ndimage.gaussian_filter(rng.normal(0, 1, (alto, ancho)).astype(np.float32), 3)
    ruido /= max(1e-6, ruido.std())
    rgb *= (1 + 0.035 * ruido * (cls != 80))[..., None]  # el agua, lisa
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), 'RGB')
    # Ríos de OSM: línea de agua (el río ancho un poco más grueso).
    d = ImageDraw.Draw(img)
    px = lambda p: ((p[0] - o) / (e - o) * ancho, (n - p[1]) / (n - s) * alto)  # noqa: E731
    for r in rios:
        g = 3 if r['clase'] == 'rio' and r.get('ancho') else 2
        for ln in r['lineas']:
            d.line([px(p) for p in ln], fill=AGUA, width=g, joint='curve')
    img = img.filter(ImageFilter.GaussianBlur(0.6))
    # Borde fundido (12 % de cada lado) y sin dato transparente.
    yy, xx = np.mgrid[0:alto, 0:ancho]
    bx = np.minimum(xx, ancho - 1 - xx) / (0.12 * ancho)
    by = np.minimum(yy, alto - 1 - yy) / (0.12 * alto)
    a = np.clip(np.minimum(bx, by), 0, 1)
    a = a * a * (3 - 2 * a)
    a[nada] = 0
    rgba = np.dstack([np.array(img), (a * 255).astype(np.uint8)])
    os.makedirs(DESTINO, exist_ok=True)
    ruta = os.path.join(DESTINO, f"{b['id']}.webp")
    Image.fromarray(rgba, 'RGBA').save(ruta, 'WEBP', quality=82, method=6)
    clases, cuentas = np.unique(cls[~nada], return_counts=True)
    reparto = {str(int(c)): round(float(k) / max(1, float(cuentas.sum())), 3) for c, k in zip(clases, cuentas)}
    print(f"  suelo {ancho}×{alto} px, {os.path.getsize(ruta) // 1024} KB, clases {reparto}")
    return lim, reparto


def punto_mas_cercano(lineas, ref):
    mejor, dm = None, 1e9
    for ln in lineas:
        for p in ln:
            dd = km(p, ref)
            if dd < dm:
                mejor, dm = p, dd
    return mejor


def main():
    datos = json.load(open(JSON_BATALLAS))
    ids = [a for a in sys.argv[1:] if not a.startswith('--')]
    for b in datos['batallas']:
        if ids and b['id'] not in ids:
            continue
        print('==', b['id'])
        campo = b['campo']
        qid = WIKIDATA[b['id']]
        wd = wikidata(qid)
        lugar = {'qid': qid, 'wikidata': wd, 'difKm': round(km(campo, wd), 1)}
        if b['id'] in INCIERTA:
            lugar['aproximada'] = True
            lugar['nota'] = INCIERTA[b['id']]
        rotulos, rios = [], []
        viejos = {(r['es']): r for r in (b.get('lugar') or {}).get('rotulos', [])}
        for clase, es, en, consulta, fijo in CANDIDATOS[b['id']]:
            fuente = 'Natural Earth'
            if consulta:
                # Ríos: primero cerca del campo (el tramo que se ve), luego más lejos.
                r = (clase == 'rio' and nominatim(consulta, campo, 0.08, True)) or nominatim(consulta, campo, rio=clase == 'rio')
                if not r:
                    print('  sin resultado en OSM:', consulta)
                    continue
                pos = [round(float(r['lon']), 5), round(float(r['lat']), 5)]
                fuente = f"OpenStreetMap {r['osm_type']}/{r['osm_id']}"
                if clase == 'rio':
                    lineas, ref = lineas_osm(r)
                    # Recortadas a la ventana del suelo (con margen).
                    # Partidas donde salen de la ventana (quitar puntos sueltos unía tramos con rectas falsas).
                    cortadas = []
                    for ln in lineas:
                        tramo = []
                        for q in ln:
                            if abs(q[0] - campo[0]) < 0.4 and abs(q[1] - campo[1]) < 0.4:
                                tramo.append(q)
                            else:
                                if len(tramo) > 1:
                                    cortadas.append(tramo)
                                tramo = []
                        if len(tramo) > 1:
                            cortadas.append(tramo)
                    lineas = cortadas
                    rios.append({'clase': clase, 'lineas': lineas, 'ancho': consulta in ('Ofanto', 'Oued Siliana', 'Khazir River')})
                    fuente = f'OpenStreetMap {ref}'
                    # Rótulo sobre el río, en el punto más cercano a un poco al norte del campo (lo que ve la cámara).
                    p = punto_mas_cercano(lineas, [campo[0] + 0.03, campo[1] + 0.025])
                    if p:
                        pos = [round(p[0], 5), round(p[1], 5)]
            else:
                pos = fijo
            d = km(campo, pos)
            rot = {'clase': clase, 'es': es, 'en': en, 'lonlat': pos, 'km': round(d, 1), 'fuente': fuente}
            for k in ('visible', 'tramos'):
                if es in viejos and k in viejos[es]:
                    rot[k] = viejos[es][k]
            rotulos.append(rot)
            print(f'  {clase:7s} {es:28s} {pos} a {d:.1f} km ({fuente})')
        lim, reparto = pintar_suelo(b, rios)
        lugar['suelo'] = {'img': f"batallas/lugar/{b['id']}.webp", 'limites': lim, 'clases': reparto}
        lugar['rotulos'] = rotulos
        lugar['fuentes'] = ('Lugar: Wikidata ' + qid + ' (P625); suelo: ESA WorldCover 2021 (CC BY 4.0, cobertura actual); '
                            'ríos y lugares: OpenStreetMap (ODbL); mar: Natural Earth.')
        b['lugar'] = lugar
        print(f"  Wikidata {qid}: {wd} · campo {campo} · {lugar['difKm']} km")
    with open(JSON_BATALLAS, 'w') as f:
        json.dump(datos, f, ensure_ascii=False, indent=1)
        f.write('\n')


if __name__ == '__main__':
    main()
