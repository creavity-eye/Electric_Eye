#!/usr/bin/env python3
"""Mide el casco de un pueblo en una imagen georreferenciada (cenital) frente a su ortofoto real.

Crítico 13-11 («Necoclí es una meseta crema»): un casco plano y claro se mide, no se juzga a ojo.

  referencia  Descarga la ortofoto (Esri World Imagery, z17 ≈ 1,1 m; SOLO para medir y comparar: sus términos no permiten
              meterla en el producto) y la foto Sentinel-2 cloudless (EOX, 10 m) de la caja, y las calles y edificios de OSM
              (scripts/pueblo/osm-pueblo.mjs). Mide tejados (mediana de cada edificio de OSM), calles y solares, y agrupa los
              tejados en materiales (k-medias). Escribe <salida>/referencia.json.
  medir       Métricas de una imagen cenital georreferenciada (--caja lon0,lat0,lon1,lat1) dentro de la huella del casco
              (edificios y calles de OSM dilatados): desviación de luminancia (a 2 m y a manzana ~40 m), textura (energía de
              paso alto), distancia de histograma de color a la ortofoto, fracción «crema» (clara, cálida, poco saturada y lisa),
              tejados claros/oscuros, contraste calle–tejado y verde intraurbano.

Uso:
  python3 execution/medir_pueblo.py referencia --caja=-76.786,8.422,-76.7805,8.428 --salida=.tmp/pueblo/necocli
  python3 execution/medir_pueblo.py referencia --caja=5.515,22.778,5.535,22.795 --salida=.tmp/pueblo/tamanrasset --iluminado
  python3 execution/medir_pueblo.py medir imagen.png --ref=scripts/pueblo/ref/necocli.json [--json] [--juzgar]
  (la imagen cubre exactamente la caja de la referencia; --guardar=scripts/pueblo/ref/<sitio>.json en `referencia`)
"""
import io, json, math, os, subprocess, sys, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
EOX = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'


def _xy(lon, lat, z):
    n = 2 ** z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def mosaico(url, caja, z, cache):
    lon0, lat0, lon1, lat1 = caja
    x0, y0 = _xy(lon0, lat1, z); x1, y1 = _xy(lon1, lat0, z)
    X0, Y0, X1, Y1 = int(x0), int(y0), int(x1), int(y1)
    im = Image.new('RGB', ((X1 - X0 + 1) * 256, (Y1 - Y0 + 1) * 256))
    os.makedirs(cache, exist_ok=True)
    for X in range(X0, X1 + 1):
        for Y in range(Y0, Y1 + 1):
            f = os.path.join(cache, f'{z}-{X}-{Y}.jpg')
            if not os.path.exists(f):
                d = urllib.request.urlopen(urllib.request.Request(url.format(z=z, x=X, y=Y), headers={'User-Agent': 'Mozilla/5.0 (medir-pueblo)'}), timeout=30).read()
                open(f, 'wb').write(d)
            im.paste(Image.open(f).convert('RGB'), ((X - X0) * 256, (Y - Y0) * 256))
    return im.crop((int((x0 - X0) * 256), int((y0 - Y0) * 256), int((x1 - X0) * 256), int((y1 - Y0) * 256)))


def osm(caja, ruta):
    if not os.path.exists(ruta):
        subprocess.run(['node', os.path.join(RAIZ, 'scripts/pueblo/osm-pueblo.mjs'), *map(str, caja), ruta], check=True, cwd=RAIZ)
    return json.load(open(ruta))


ANCHO = {'motorway': 22, 'trunk': 11, 'primary': 9, 'secondary': 8, 'tertiary': 7, 'minor': 6.5, 'service': 4, 'track': 3}


def mascaras(fc, caja, W, H):
    """Edificios (id por edificio), calles (ancho real) y huella del casco, en px de la imagen W×H de la caja."""
    lon0, lat0, lon1, lat1 = caja
    xa, ya = _xy(lon0, lat1, 20); xb, yb = _xy(lon1, lat0, 20)
    def px(p):
        x, y = _xy(p[0], p[1], 20)
        return ((x - xa) / (xb - xa) * W, (y - ya) / (yb - ya) * H)
    m_por_px = 40075016.686 * math.cos(math.radians((lat0 + lat1) / 2)) * (lon1 - lon0) / 360 / W
    ed = Image.new('I', (W, H), 0); dr = ImageDraw.Draw(ed)
    ca = Image.new('L', (W, H), 0); dc = ImageDraw.Draw(ca)
    k = 0
    for f in fc['features']:
        g = f['geometry']; p = f['properties']
        if p.get('capa') == 'building':
            k += 1
            dr.polygon([px(q) for q in g['coordinates'][0]], fill=k)
        elif p.get('class') in ANCHO:
            w = max(1, round(ANCHO[p['class']] / m_por_px))
            for l in g['coordinates']:
                if len(l) > 1:
                    dc.line([px(q) for q in l], fill=255, width=w)
    ed = np.asarray(ed); ca = np.asarray(ca) > 0
    # Huella del casco: edificios y calles dilatados ~25 m, cerrada.
    r = max(1, round(25 / m_por_px))
    huella = Image.fromarray(((ed > 0) | ca).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(max(3, 2 * (r // 2) + 1)))
    huella = huella.filter(ImageFilter.MinFilter(max(3, 2 * (r // 4) + 1)))
    return ed, ca & (ed == 0), np.asarray(huella) > 0, m_por_px


def lum(a):
    return (0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]) / 255


def sat(a):
    mx = a.max(-1); mn = a.min(-1)
    return (mx - mn) / np.maximum(mx, 1)


def verde(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (g > r * 1.04) & (g > b * 1.08)


def kmedias(x, k, it=30, semilla=1):
    rng = np.random.default_rng(semilla)
    c = x[rng.choice(len(x), k, replace=False)].astype(float)
    for _ in range(it):
        d = ((x[:, None, :] - c[None]) ** 2).sum(-1); e = d.argmin(1)
        for j in range(k):
            if (e == j).any(): c[j] = x[e == j].mean(0)
    return c, np.bincount(e, minlength=k) / len(x)


def hist3(a, n=8):
    h, _ = np.histogramdd(a.reshape(-1, 3), bins=(n, n, n), range=((0, 256),) * 3)
    return h / max(1, h.sum())


def bhatta(p, q):
    return float(math.sqrt(max(0.0, 1 - np.sqrt(p * q).sum())))


def metricas(img, ed, calle, huella, mpx, ref_hist=None):
    a = np.asarray(img.convert('RGB')).astype(float)
    m = huella
    L = lum(a)
    # A 2 m y a manzana (~40 m): una meseta lisa tiene poca desviación en las dos escalas.
    def bloques(Lx, lado):
        k = max(1, round(lado / mpx)); H, W = Lx.shape; H2, W2 = H // k * k, W // k * k
        bl = Lx[:H2, :W2].reshape(H2 // k, k, W2 // k, k).mean((1, 3))
        mb = m[:H2, :W2].reshape(H2 // k, k, W2 // k, k).mean((1, 3)) > 0.8
        return bl[mb]
    b2, b40 = bloques(L, 2), bloques(L, 40)
    pasoalto = np.abs(L - np.asarray(Image.fromarray((L * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(max(1, 4 / mpx)))) / 255)
    s = sat(a)
    crema = (L > 0.58) & (s < 0.32) & (a[..., 0] >= a[..., 2]) & (pasoalto < 0.05) & ~verde(a)
    v = verde(a)
    t = ed > 0
    out = {
        'n_px': int(m.sum()), 'lum_media': float(L[m].mean()), 'desv_lum_2m': float(b2.std()) if len(b2) else 0.0,
        'desv_lum_40m': float(b40.std()) if len(b40) else 0.0, 'textura': float(pasoalto[m].mean()),
        'crema': float(crema[m].mean()), 'verde': float(v[m].mean()),
        'tejado_claro': float(((L > 0.62) & (s < 0.18))[m & t].mean()) if (m & t).any() else 0.0,
        'tejado_oscuro': float((L < 0.36)[m & t].mean()) if (m & t).any() else 0.0,
        'lum_tejados': float(L[m & t].mean()) if (m & t).any() else 0.0,
        'lum_calles': float(L[m & calle].mean()) if (m & calle).any() else 0.0,
        'lum_solares': float(L[m & ~t & ~calle].mean()) if (m & ~t & ~calle).any() else 0.0,
        'color_medio': [float(c) for c in a[m].mean(0)],
    }
    # Contraste calle–tejado (la cuadrícula se lee si las calles se separan de los tejados vecinos).
    out['contraste_calle'] = abs(out['lum_calles'] - out['lum_tejados'])
    h = hist3(a[m])
    out['_hist'] = h
    if ref_hist is not None:
        out['dist_hist'] = bhatta(h, ref_hist)
    return out


def caja_de(arg):
    return [float(v) for v in arg.split('=', 1)[1].split(',')]


def referencia(argv):
    caja = caja_de(next(a for a in argv if a.startswith('--caja=')))
    sal = next(a for a in argv if a.startswith('--salida=')).split('=', 1)[1]
    os.makedirs(sal, exist_ok=True)
    orto = mosaico(ESRI, caja, 17, os.path.join(sal, 'esri'))
    orto.save(os.path.join(sal, 'ortofoto.jpg'), quality=92)
    eox = mosaico(EOX, caja, 14, os.path.join(sal, 'eox')).resize(orto.size, Image.BILINEAR)
    eox.save(os.path.join(sal, 'eox.jpg'), quality=92)
    fc = osm(caja, os.path.join(sal, 'osm.geojson'))
    W, H = orto.size
    ed, calle, huella, mpx = mascaras(fc, caja, W, H)
    a = np.asarray(orto).astype(float)
    # Tejados: mediana de cada edificio (sin su borde de 1 px: alero y sombra).
    ero = np.asarray(Image.fromarray((ed > 0).astype(np.uint8) * 255).filter(ImageFilter.MinFilter(3))) > 0
    ids = ed[ero & huella]; cols = a[ero & huella]
    tejados = []
    # --iluminado (22-12, encargo sahara-ocre): la mediana de la mitad CLARA de cada edificio. En una ortofoto de sol bajo
    # (Tamanrasset: sombras largas de los muros de adobe y patios con árboles) la mediana del polígono de OSM caía en la sombra
    # o en el árbol del patio y la paleta salía con un 30 % de «tejados» casi negros (33, 35, 16) que son sombra: el tejido ya
    # pinta sus sombras con el sol real, así que el material es el del tejado al sol.
    iluminado = '--iluminado' in argv
    for i in np.unique(ids):
        c = cols[ids == i]
        if iluminado and len(c) >= 12:
            l = c @ np.array([0.2126, 0.7152, 0.0722])
            c = c[l >= np.median(l)]
        if len(c) >= 6: tejados.append(np.median(c, 0))
    tejados = np.array(tejados)
    # Ganancia ortofoto → tono de la foto EOX (lo que el mapa pinta debajo), medida en el casco a 10 m (media de la huella).
    e = np.asarray(eox).astype(float)
    gan = (e[huella].mean(0) / np.maximum(1, a[huella].mean(0))).tolist()
    k = min(7, max(2, len(tejados) // 30))
    cent, pesos = kmedias(tejados, k) if len(tejados) >= 10 else (tejados, np.ones(len(tejados)) / max(1, len(tejados)))
    orden = np.argsort(-pesos)
    m = metricas(orto, ed, calle, huella, mpx)
    me = metricas(eox, ed, calle, huella, mpx, m['_hist'])
    hist = m.pop('_hist'); me.pop('_hist')
    res = {'caja': caja, 'fuente': 'Esri World Imagery (Maxar/Earthstar), z17 ≈ 1,1 m: SOLO medida; Sentinel-2 cloudless 2016 (EOX, CC BY 4.0) 10 m',
           'edificios_osm': int(ed.max()), 'tejados_medidos': len(tejados), 'ganancia_orto_a_eox': gan,
           'materiales': [{'rgb': [round(float(v)) for v in cent[j]], 'peso': round(float(pesos[j]), 3)} for j in orden],
           'calle_rgb': [round(float(v)) for v in a[calle & huella].mean(0)] if (calle & huella).any() else None,
           'solar_rgb': [round(float(v)) for v in a[huella & (ed == 0) & ~calle & ~verde(a)].mean(0)],
           'metricas_ortofoto': m, 'metricas_eox': me}
    np.save(os.path.join(sal, 'hist.npy'), hist)
    res['tam_ortofoto'] = list(orto.size)
    res['hist'] = [round(float(v), 6) for v in hist.ravel()]
    json.dump(res, open(os.path.join(sal, 'referencia.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    # Copia compacta para el repositorio (solo cifras derivadas: ni la ortofoto ni sus píxeles).
    dst = next((a.split('=', 1)[1] for a in argv if a.startswith('--guardar=')), None)
    if dst:
        json.dump(res, open(dst, 'w', encoding='utf-8'), ensure_ascii=False)
    print(json.dumps({k2: v for k2, v in res.items()}, indent=1, ensure_ascii=False))


def cargar_ref(ref):
    """Referencia: carpeta de `referencia` o el JSON compacto del repositorio (scripts/pueblo/ref/<sitio>.json)."""
    if ref.endswith('.json'):
        R = json.load(open(ref)); d = os.path.join(RAIZ, '.tmp/pueblo', os.path.basename(ref)[:-5])
    else:
        R = json.load(open(os.path.join(ref, 'referencia.json'))); d = ref
    os.makedirs(d, exist_ok=True)
    return R, d, np.array(R['hist']).reshape(8, 8, 8)


def medir_img(img, ref):
    R, d, hist = cargar_ref(ref)
    # Todo se mide a la resolución de la ortofoto (≈ 1,1 m): lo que una imagen de menos detalle no tiene, no lo tiene.
    img = img.convert('RGB').resize(tuple(R['tam_ortofoto']), Image.BILINEAR)
    fc = osm(R['caja'], os.path.join(d, 'osm.geojson'))
    ed, calle, huella, mpx = mascaras(fc, R['caja'], *img.size)
    m = metricas(img, ed, calle, huella, mpx, hist)
    m.pop('_hist')
    # La distancia de histograma y los tejados oscuros dependen del TONO global, que lo ponen la foto de base (EOX: en
    # Tombuctú 1,5× más clara que la ortofoto, en Villa de Leyva más azul) y el etalonaje, no el tejido urbano: esas dos se
    # miden con la imagen llevada a la media de color de la ortofoto (ganancia por canal 0,6–1,6). Crema, textura,
    # desviación, verde y luminancia, en crudo (la meseta crema es, sobre todo, un tono claro y liso: no se normaliza).
    a = np.asarray(img).astype(float)
    g = np.clip(np.array(R['metricas_ortofoto']['color_medio']) / np.maximum(np.array(m['color_medio']), 1), 0.6, 1.6)
    mt = metricas(Image.fromarray(np.clip(a * g, 0, 255).astype(np.uint8)), ed, calle, huella, mpx, hist)
    for k in ('dist_hist', 'tejado_oscuro'):
        m[k + '_bruto'] = m[k]; m[k] = mt[k]
    m['ganancia_tono'] = [round(float(v), 3) for v in g]
    return m, R


# Umbrales frente a la ortofoto del MISMO sitio (Necoclí y Turbo: crema 0,04–0,05, textura 0,09, desviación a 2 m 0,17–0,18,
# verde 0,19–0,25). Un casco que pasa por foto aérea se queda cerca de ellos; la meseta crema de la vuelta anterior
# (crema 0,24, textura 0,038, verde 0,08, tejados oscuros 0,01) los rompe casi todos.
def veredicto(m, o, eox=None):
    eox = eox or {}
    fallos = []
    def regla(ok, txt):
        if not ok: fallos.append(txt)
    regla(m['crema'] <= max(0.08, 1.8 * o['crema']), f"crema {m['crema']:.3f} > {max(0.08, 1.8 * o['crema']):.3f}")
    regla(m['desv_lum_2m'] >= 0.6 * o['desv_lum_2m'], f"desviación a 2 m {m['desv_lum_2m']:.3f} < 0,6 × {o['desv_lum_2m']:.3f}")
    regla(m['textura'] >= 0.5 * o['textura'], f"textura {m['textura']:.3f} < 0,5 × {o['textura']:.3f}")
    regla(m['verde'] >= 0.5 * o['verde'], f"verde intraurbano {m['verde']:.3f} < 0,5 × {o['verde']:.3f}")
    regla(abs(m['lum_media'] - o['lum_media']) <= 0.1, f"luminancia {m['lum_media']:.3f} lejos de {o['lum_media']:.3f} (±0,1)")
    regla(m['tejado_oscuro'] >= 0.4 * o['tejado_oscuro'], f"tejados oscuros {m['tejado_oscuro']:.3f} < 0,4 × {o['tejado_oscuro']:.3f}")
    # Histograma: más cerca de la ortofoto que la propia foto de base del mapa (EOX: Necoclí 0,47, Villa de Leyva 0,60,
    # Tombuctú 0,97), 0,75× su distancia, entre 0,30 y 0,45.
    tope = min(0.45, max(0.30, 0.75 * eox.get('dist_hist', 0.4)))
    regla(m.get('dist_hist', 1) <= tope, f"distancia de histograma {m.get('dist_hist', 1):.3f} > {tope:.3f}")
    return fallos


def medir(argv):
    ref = next(a for a in argv if a.startswith('--ref=')).split('=', 1)[1]
    m, R = medir_img(Image.open(argv[0]), ref)
    if '--juzgar' in argv:
        m['fallos'] = veredicto(m, R['metricas_ortofoto'], R.get('metricas_eox'))
    print(json.dumps(m, ensure_ascii=False) if '--json' in argv else '\n'.join(f'{k}: {v if not isinstance(v, float) else round(v, 4)}' for k, v in m.items()))
    return m


def componer(d):
    """Foto EOX + cobertura (teselas volcadas por scripts/prueba-pueblo-real.mjs en <d>) recortadas a la caja: el mapa cenital."""
    c = json.load(open(os.path.join(d, 'caja.json'))); z, zb = c['z'], c['zb']; k = 2 ** (z - zb)
    W = (c['X1'] - c['X0'] + 1) * 256; H = (c['Y1'] - c['Y0'] + 1) * 256
    base = Image.new('RGB', (W, H)); cob = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for x in range(c['X0'], c['X1'] + 1):
        for y in range(c['Y0'], c['Y1'] + 1):
            s = 256 // k
            e = Image.open(os.path.join(d, f'eox-{zb}-{x // k}-{y // k}.jpg')).convert('RGB')
            e = e.crop(((x % k) * s, (y % k) * s, (x % k) * s + s, (y % k) * s + s)).resize((256, 256), Image.BILINEAR)
            base.paste(e, ((x - c['X0']) * 256, (y - c['Y0']) * 256))
            f = os.path.join(d, f'cob-{z}-{x}-{y}.png')
            if os.path.exists(f):
                cob.paste(Image.open(f).convert('RGBA'), ((x - c['X0']) * 256, (y - c['Y0']) * 256))
    b = np.asarray(base).astype(float); o = np.asarray(cob).astype(float); a = o[..., 3:] / 255
    out = Image.fromarray((b * (1 - a) + o[..., :3] * a).clip(0, 255).astype('uint8'))
    x0, y0 = _xy(c['lon0'], c['lat1'], z); x1, y1 = _xy(c['lon1'], c['lat0'], z)
    return out.crop((int((x0 - c['X0']) * 256), int((y0 - c['Y0']) * 256), int((x1 - c['X0']) * 256), int((y1 - c['Y0']) * 256)))


def paleta(argv):
    """Paleta de una REGIÓN a partir de las referencias de varios pueblos (22-12, encargo sahara-ocre): cada pueblo pesa lo
    mismo; fuera los materiales más oscuros que la mitad de la luz de su suelo abierto (sombra de muro o árbol de patio dentro
    del polígono de OSM: un tejado al mismo sol no queda por debajo de la mitad del suelo); k-medias de 6 sobre la mezcla.
    Calle y solar: la media de los pueblos. Uso: medir_pueblo.py paleta ref1.json ref2.json … [--k=6]"""
    k = int(next((a.split('=', 1)[1] for a in argv if a.startswith('--k=')), 6))
    refs = [a for a in argv if not a.startswith('--')]
    pts, pes, calles, solares = [], [], [], []
    for r in refs:
        d = json.load(open(r, encoding='utf-8'))
        lsol = float(np.dot(d['solar_rgb'], [0.2126, 0.7152, 0.0722]))
        ms = [m for m in d['materiales'] if float(np.dot(m['rgb'], [0.2126, 0.7152, 0.0722])) >= 0.5 * lsol]
        tot = sum(m['peso'] for m in ms)
        for m in ms:
            pts.append(m['rgb']); pes.append(m['peso'] / tot / len(refs))
        calles.append(d['calle_rgb']); solares.append(d['solar_rgb'])
    X = np.repeat(np.array(pts, float), np.round(np.array(pes) * 400).astype(int), 0)
    cent, w = kmedias(X, k)
    o = np.argsort(-w)
    res = {'materiales': [{'rgb': [int(round(v)) for v in cent[j]], 'peso': round(float(w[j]), 3)} for j in o],
           'calle_rgb': np.mean(calles, 0).round().astype(int).tolist(), 'solar_rgb': np.mean(solares, 0).round().astype(int).tolist(),
           'pueblos': [os.path.basename(r)[:-5] for r in refs]}
    print(json.dumps(res, ensure_ascii=False))
    return 0


# Superficie de las calles (22-12, encargo sahara-pueblo): las vías que OSM da por asfaltadas (surface=paved, o sin etiqueta de
# superficie y de clase troncal: motorway, trunk, primary, secondary, tertiary) frente a las de tierra (surface=unpaved, o minor,
# service y track sin etiqueta). El renderizador (servidor/pueblo-teselas.mjs, pavimentada) usa la MISMA regla.
TRONCALES = ('motorway', 'trunk', 'primary', 'secondary', 'tertiary')


def pavimentada(clase, superficie):
    if superficie == 'paved': return True
    if superficie == 'unpaved': return False
    return clase in TRONCALES


def calles(argv):
    """Color de la calzada asfaltada y de tierra en la ortofoto de cada pueblo (mediana de los píxeles del eje de la calle, la
    mitad central de su ancho y fuera de los edificios de OSM), y la media de los pueblos (cada pueblo pesa lo mismo).
    Necesita la ortofoto de `referencia` en .tmp/pueblo/<sitio>/. Uso: medir_pueblo.py calles ref1.json ref2.json …"""
    refs = [a for a in argv if not a.startswith('--')]
    por, asf, tie = {}, [], []
    for r in refs:
        R, d, _ = cargar_ref(r)
        o = np.asarray(Image.open(os.path.join(d, 'ortofoto.jpg')).convert('RGB')).astype(float)
        H, W = o.shape[:2]
        fc = osm(R['caja'], os.path.join(d, 'osm.geojson'))
        ed, _, _, mpx = mascaras(fc, R['caja'], W, H)
        lon0, lat0, lon1, lat1 = R['caja']
        xa, ya = _xy(lon0, lat1, 20); xb, yb = _xy(lon1, lat0, 20)
        def px(p):
            x, y = _xy(p[0], p[1], 20)
            return ((x - xa) / (xb - xa) * W, (y - ya) / (yb - ya) * H)
        mk = {True: Image.new('L', (W, H), 0), False: Image.new('L', (W, H), 0)}
        for f in fc['features']:
            p = f['properties']
            if p.get('capa') == 'building' or p.get('class') not in ANCHO: continue
            dr = ImageDraw.Draw(mk[pavimentada(p['class'], p.get('surface'))])
            w = max(1, round(ANCHO[p['class']] * 0.5 / mpx))
            for l in f['geometry']['coordinates']:
                if len(l) > 1: dr.line([px(q) for q in l], fill=255, width=w)
        sitio = os.path.basename(r)[:-5]; por[sitio] = {}
        for pav, nombre, lista in ((True, 'asfalto', asf), (False, 'tierra', tie)):
            m = (np.asarray(mk[pav]) > 0) & (ed == 0)
            if m.sum() < 500: continue
            c = np.median(o[m], 0)
            por[sitio][nombre] = {'rgb': [round(float(v)) for v in c], 'px': int(m.sum())}
            lista.append(c)
    res = {'calle_asfalto_rgb': np.mean(asf, 0).round().astype(int).tolist(), 'calle_tierra_rgb': np.mean(tie, 0).round().astype(int).tolist(),
           'por_pueblo': por}
    print(json.dumps(res, ensure_ascii=False))
    return 0


def mapa(argv):
    ref = next(a for a in argv if a.startswith('--ref=')).split('=', 1)[1]
    img = componer(argv[0])
    img.save(os.path.join(argv[0], 'mapa.png'))
    m, R = medir_img(img, ref)
    m['fallos'] = veredicto(m, R['metricas_ortofoto'], R.get('metricas_eox'))
    print(json.dumps(m, ensure_ascii=False))


if __name__ == '__main__':
    if len(sys.argv) >= 2 and sys.argv[1] == 'paleta':
        sys.exit(paleta(sys.argv[2:]))
    if len(sys.argv) >= 2 and sys.argv[1] == 'calles':
        sys.exit(calles(sys.argv[2:]))
    if len(sys.argv) < 2 or sys.argv[1] not in ('referencia', 'medir', 'mapa'):
        print(__doc__); sys.exit(2)
    {'referencia': referencia, 'medir': medir, 'mapa': mapa}[sys.argv[1]](sys.argv[2:])
