#!/usr/bin/env python3
"""Render cine (Blender) · exportador: proyecto de Electric Eye → paquete de escena para Blender.

Uso:
  python3 execution/blender/exportar_escena.py <proyecto.json> --salida <carpeta> [--tiempos 4,12,22]
         [--ancho 1920 --alto 1080] [--fecha 2026-11-10T17:05-05:00] [--tex-max 8192] [--sin-red]

Genera en <carpeta>:
  escena.json        cámara por fotograma (posición/objetivo en metros ENU desde el origen, lente, foco), sol (azimut y
                     elevación reales para lugar/fecha/hora), parches de terreno, elementos y vehículo.
  terreno/*.npy      alturas (m, Terrarium de AWS Open Data, con curvatura terrestre) + *.jpg foto Sentinel-2 (EOX, CC BY 4.0)
                     + *-agua.png (máscara de agua y espuma de costa).
  escena_blender.py  constructor bpy (se ejecuta dentro de Blender: `blender -b -P escena_blender.py -- <carpeta>`).
  Render cine.bat    lanzador para Windows (busca blender.exe, GPU OptiX/CUDA/HIP).
  LEEME.txt          fuentes y licencias.
Solo usa la biblioteca estándar + numpy + Pillow. Sin --sin-red descarga las teselas (con caché local).
"""
import argparse, concurrent.futures as cf, datetime as dt, io, json, math, os, shutil, sys, urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

AQUI = Path(__file__).resolve().parent
R_TIERRA = 6371008.8
CIRC = 2 * math.pi * 6378137.0
URL_DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
URL_EOX = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'
FOV_MAPLIBRE = 36.87  # grados, vertical (el mismo encuadre que el render del navegador)
SINTETICO = False
CACHE = Path(os.environ.get('EE_DATOS_GRANDES', Path.home() / '.cache' / 'electric-eye')) / 'blender-cine'
ATRIBUCION = ('Sentinel-2 cloudless – https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel '
              'data 2016), CC BY 4.0 · Elevación: Terrarium (Mapzen/Joerd) en AWS Open Data: SRTM, GMTED, ETOPO1/GEBCO')

# ---------------------------------------------------------------- geodesia

def merc(lon, lat):
    x = (lon + 180) / 360
    s = math.sin(math.radians(lat))
    y = 0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)
    return x, y  # 0..1


def inv_merc(x, y):
    lon = x * 360 - 180
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y))))
    return lon, lat


class Local:
    """Plano tangente ENU (metros) en el origen. x = este, y = norte."""
    def __init__(self, lon, lat):
        self.lon, self.lat = lon, lat
        self.mx, self.my = merc(lon, lat)
        self.k = CIRC * math.cos(math.radians(lat))  # metros por unidad de Mercator normalizada en el origen

    def xy(self, lon, lat):
        mx, my = merc(lon, lat)
        return (mx - self.mx) * self.k, (self.my - my) * self.k

    def lonlat(self, x, y):
        return inv_merc(self.mx + x / self.k, self.my - y / self.k)


def curvatura(x, y):
    return -(x * x + y * y) / (2 * R_TIERRA)

# ---------------------------------------------------------------- sol (NOAA, precisión ~0,1°)

def sol(lat, lon, cuando_utc):
    jd = cuando_utc.timestamp() / 86400 + 2440587.5
    t = (jd - 2451545) / 36525
    l0 = (280.46646 + t * (36000.76983 + 0.0003032 * t)) % 360
    m = math.radians(357.52911 + t * (35999.05029 - 0.0001537 * t))
    e = 0.016708634 - t * (0.000042037 + 1.267e-7 * t)
    c = (math.sin(m) * (1.914602 - t * (0.004817 + 0.000014 * t)) + math.sin(2 * m) * (0.019993 - 0.000101 * t)
         + math.sin(3 * m) * 0.000289)
    om = math.radians(125.04 - 1934.136 * t)
    lam = math.radians(l0 + c - 0.00569 - 0.00478 * math.sin(om))
    eps = math.radians(23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * math.cos(om))
    dec = math.asin(math.sin(eps) * math.sin(lam))
    y = math.tan(eps / 2) ** 2
    l0r = math.radians(l0)
    eqt = 4 * math.degrees(y * math.sin(2 * l0r) - 2 * e * math.sin(m) + 4 * e * y * math.sin(m) * math.cos(2 * l0r)
                           - 0.5 * y * y * math.sin(4 * l0r) - 1.25 * e * e * math.sin(2 * m))
    minutos = cuando_utc.hour * 60 + cuando_utc.minute + cuando_utc.second / 60
    ha = math.radians(((minutos + eqt + 4 * lon) / 4) - 180)
    la = math.radians(lat)
    cz = math.sin(la) * math.sin(dec) + math.cos(la) * math.cos(dec) * math.cos(ha)
    zen = math.acos(max(-1, min(1, cz)))
    az = math.degrees(math.atan2(math.sin(ha), math.cos(ha) * math.sin(la) - math.tan(dec) * math.cos(la))) + 180
    return 90 - math.degrees(zen), az % 360  # elevación, azimut (desde el norte, horario)


def hora_dorada(lat, lon, dia, elev=12.0):
    """Primera hora UTC de la tarde (tras el mediodía solar) en que el sol baja a `elev` grados."""
    base = dt.datetime(dia.year, dia.month, dia.day, tzinfo=dt.timezone.utc) - dt.timedelta(hours=lon / 15)
    previo = None
    for minuto in range(12 * 60, 20 * 60):
        t = base + dt.timedelta(minutes=minuto)
        e, _ = sol(lat, lon, t)
        if previo is not None and previo >= elev > e:
            return t
        previo = e
    return base + dt.timedelta(hours=17)

# ---------------------------------------------------------------- teselas

def traer(url, ruta, red=True):
    if ruta.exists() and ruta.stat().st_size > 0:
        return ruta.read_bytes()
    if not red:
        return None
    for _ in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'electric-eye-render-cine/1.0'})
            with urllib.request.urlopen(req, timeout=30) as r:
                datos = r.read()
            ruta.parent.mkdir(parents=True, exist_ok=True)
            ruta.write_bytes(datos)
            return datos
        except Exception:  # noqa: BLE001 (reintento)
            pass
    return None


def mosaico(fuente, z, x0, y0, nx, ny, red):
    """Mosaico de nx×ny teselas de 256 px (dem → float32 en metros; eox → RGB uint8)."""
    if SINTETICO:  # pruebas sin red: colina y costa sintéticas (scripts/prueba-render-cine.mjs)
        yy, xx = np.mgrid[0:ny * 256, 0:nx * 256] / (256.0 * max(nx, ny))
        if fuente == 'dem':
            return (np.sin(xx * 6) * 40 + xx * 120 - 30).astype(np.float32)
        return np.stack([xx * 90 + 60, yy * 60 + 90, np.full_like(xx, 70)], -1).astype(np.uint8)
    url = URL_DEM if fuente == 'dem' else URL_EOX
    ext = 'png' if fuente == 'dem' else 'jpg'
    lienzo = np.zeros((ny * 256, nx * 256, 3), np.uint8)
    n = 2 ** z
    trabajos = {}
    with cf.ThreadPoolExecutor(8) as ex:
        for j in range(ny):
            for i in range(nx):
                x, y = (x0 + i) % n, y0 + j
                trabajos[ex.submit(traer, url.format(z=z, x=x, y=y), CACHE / fuente / str(z) / str(x) / f'{y}.{ext}', red)] = (i, j)
        faltan = 0
        for f, (i, j) in trabajos.items():
            datos = f.result()
            if not datos:
                faltan += 1
                continue
            im = Image.open(io.BytesIO(datos)).convert('RGB').resize((256, 256))
            lienzo[j * 256:(j + 1) * 256, i * 256:(i + 1) * 256] = np.asarray(im)
    if faltan:
        print(f'  aviso: {faltan} teselas {fuente} z{z} sin datos', file=sys.stderr)
    if fuente == 'dem':
        a = lienzo.astype(np.float32)
        return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return lienzo


def parche(nombre, loc, cx, cy, radio, z_foto, z_dem, carpeta, red, malla=640):
    """Parche cuadrado de terreno (centro cx,cy en metros ENU, semilado radio)."""
    lon0, lat0 = loc.lonlat(cx - radio, cy + radio)
    lon1, lat1 = loc.lonlat(cx + radio, cy - radio)
    res = {}
    for clave, z in (('foto', z_foto), ('dem', z_dem)):
        n = 2 ** z
        ax, ay = merc(lon0, lat0)
        bx, by = merc(lon1, lat1)
        tx0, ty0 = int(ax * n), int(ay * n)
        tx1, ty1 = int(bx * n), int(by * n)
        img = mosaico('eox' if clave == 'foto' else 'dem', z, tx0, ty0, tx1 - tx0 + 1, ty1 - ty0 + 1, red)
        # recorte exacto al cuadrado pedido
        px0, py0 = (ax * n - tx0) * 256, (ay * n - ty0) * 256
        px1, py1 = (bx * n - tx0) * 256, (by * n - ty0) * 256
        recorte = img[int(py0):int(math.ceil(py1)), int(px0):int(math.ceil(px1))]
        res[clave] = recorte
    foto = Image.fromarray(res['foto'])
    lado = max(foto.size)
    foto.save(carpeta / f'{nombre}.jpg', quality=93)
    dem = Image.fromarray(res['dem']).resize((malla, malla), Image.BILINEAR)
    h = np.asarray(dem, np.float32).copy()
    # curvatura de la Tierra (a 150 km el horizonte cae ~1,8 km: sin ella el relieve lejano se ve en «maqueta»)
    xs = np.linspace(cx - radio, cx + radio, malla)
    ys = np.linspace(cy + radio, cy - radio, malla)
    gx, gy = np.meshgrid(xs, ys)
    np.save(carpeta / f'{nombre}.npy', h)
    # agua (Terrarium ≤ 0 m) y banda de espuma en la costa (0–60 m de la orilla, difuminada)
    agua = (h <= 0.3).astype(np.float32)
    im_agua = Image.fromarray((agua * 255).astype(np.uint8)).resize((1024, 1024), Image.BILINEAR)
    a = np.asarray(im_agua, np.float32) / 255
    borde = np.abs(np.gradient(a)[0]) + np.abs(np.gradient(a)[1])
    espuma = Image.fromarray(np.clip(borde * 4 * 255, 0, 255).astype(np.uint8))
    from PIL import ImageFilter
    espuma = espuma.filter(ImageFilter.GaussianBlur(2))
    Image.merge('RGB', (im_agua, espuma, Image.new('L', (1024, 1024)))).save(carpeta / f'{nombre}-agua.png')
    return {'nombre': nombre, 'centro': [cx, cy], 'radio': radio, 'malla': malla, 'z_foto': z_foto, 'z_dem': z_dem,
            'foto_px': lado, 'alt_min': float(h.min()), 'alt_max': float(h.max()),
            'curvatura_borde_m': float(curvatura(radio, radio))}


def ajustar_a_tierra(lon, lat, red=True, huella=250.0, margen=300.0):
    """Plataforma en tierra firme con el DEM real (Terrarium z14, ~7 m): si a menos de huella+margen (550 m) del centro hay
    agua (≤ 1 m), el centro se mueve al punto más cercano que deja 550 m de tierra alrededor. La máscara de Natural Earth
    (servidor/sitio-tierra.mjs) es de ~110 m; esta afina a la costa real de la foto. Devuelve (lon, lat, movido_m)."""
    z = 14
    n = 2 ** z
    mx, my = merc(lon, lat)
    tx, ty = int(mx * n) - 1, int(my * n) - 1
    h = mosaico('dem', z, tx, ty, 3, 3, red)
    if h is None or not h.any():
        return lon, lat, 0.0
    mpp = CIRC * math.cos(math.radians(lat)) / (256 * n)
    paso = 3
    tierra = h[::paso, ::paso] > 1.0
    r = int((huella + margen) / (mpp * paso))
    ok = tierra.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy > r * r:
                continue
            ok &= np.roll(np.roll(tierra, dy, 0), dx, 1)
    ok[:r], ok[-r:], ok[:, :r], ok[:, -r:] = False, False, False, False
    cy0, cx0 = (my * n - ty) * 256 / paso, (mx * n - tx) * 256 / paso
    if ok[int(cy0), int(cx0)]:
        return lon, lat, 0.0
    ys, xs = np.nonzero(ok)
    if not len(ys):
        return lon, lat, 0.0
    i = int(np.argmin((ys - cy0) ** 2 + (xs - cx0) ** 2))
    nlon, nlat = inv_merc((tx + xs[i] * paso / 256) / n, (ty + ys[i] * paso / 256) / n)
    return nlon, nlat, float(math.hypot(ys[i] - cy0, xs[i] - cx0) * mpp * paso)


def zoom_para(lado_m, lat, px_max):
    """Zoom de teselas (256 px) para que lado_m quepa en ≤ px_max píxeles."""
    for z in range(17, 3, -1):
        mpp = CIRC * math.cos(math.radians(lat)) / (256 * 2 ** z)
        if lado_m / mpp <= px_max:
            return z
    return 4

# ---------------------------------------------------------------- proyecto → cámara

def suave(u, curva):
    if curva in ('lineal', 'linear'):
        return u
    return u * u * (3 - 2 * u)


def toma_en(camara, t):
    """Toma interpolada (MapLibre: centro, zoom, rumbo, inclinación) en el segundo t. Respeta los cortes."""
    ks = sorted(camara, key=lambda k: k['t'])
    if not ks:
        return None
    if t <= ks[0]['t']:
        return dict(ks[0])
    for a, b in zip(ks, ks[1:]):
        if a['t'] <= t < b['t']:
            if b.get('corte'):
                return dict(a)
            u = suave((t - a['t']) / max(1e-6, b['t'] - a['t']), b.get('curva', 'suave'))
            r = dict(a)
            r['centro'] = [a['centro'][0] + (b['centro'][0] - a['centro'][0]) * u, a['centro'][1] + (b['centro'][1] - a['centro'][1]) * u]
            r['zoom'] = a['zoom'] + (b['zoom'] - a['zoom']) * u
            db = ((b.get('rumbo', 0) - a.get('rumbo', 0) + 540) % 360) - 180
            r['rumbo'] = a.get('rumbo', 0) + db * u
            r['inclinacion'] = a.get('inclinacion', 0) + (b.get('inclinacion', 0) - a.get('inclinacion', 0)) * u
            return r
    return dict(ks[-1])


ACEL_DESPEGUE = 4.2  # m/s² (Starship: empuje/peso ≈ 1,4 al despegar)
T_ENCENDIDO = 2.2   # s de vídeo desde el inicio del elemento (src/mision-starship.ts, TIEMPOS_MISION.despegue)


T_SEPARACION = 17.0  # s de vídeo (TIEMPOS_MISION.separacion)
T_CAPTURA = 31.0     # s de vídeo (TIEMPOS_MISION.regreso): Super Heavy entre los palillos de la torre
ALT_CAPTURA = 14.0   # m sobre la mesa (22 m): base del propulsor a 36 m, aletas de rejilla sobre los palillos (102 m)


def altitud_vehiculo(lanz, t):
    tau = t - (lanz.get('desde', 0) + T_ENCENDIDO)
    return 0.0 if tau <= 0 else 0.5 * ACEL_DESPEGUE * tau * tau, max(0.0, tau)


def vuelo(lanz, t):
    """Pila → separación → regreso del Super Heavy a la torre (tiempo de vídeo, comprimido como en src/mision-starship.ts).
    Altitudes en m sobre la mesa de lanzamiento; la nave sigue subiendo tras la separación."""
    d = lanz.get('desde', 0)
    pila, tau = altitud_vehiculo(lanz, t)
    ts, tc = d + T_SEPARACION, d + T_CAPTURA
    if t < ts:
        return {'booster_alt': pila, 'nave_alt': pila, 'tau': tau, 'motor_booster': tau > 0, 'motor_nave': False}
    h_sep, _ = altitud_vehiculo(lanz, ts)
    u = min(1.0, (t - ts) / (tc - ts))
    e = u * u * u * (u * (6 * u - 15) + 10)  # smootherstep: frena hasta posarse sin golpe
    b = h_sep + (ALT_CAPTURA - h_sep) * e
    quema = (t - ts) < 2.0 or tc - 5.0 < t < tc  # retroceso (boostback) y encendido de aterrizaje
    return {'booster_alt': b, 'nave_alt': altitud_vehiculo(lanz, t)[0] * 1.6, 'tau': tau, 'motor_booster': quema,
            'motor_nave': True}


def camara_3d(toma, loc, alto_px, objetivo_z=0.0):
    lat = toma['centro'][1]
    mpp = CIRC * math.cos(math.radians(lat)) / (512 * 2 ** toma['zoom'])
    d = (0.5 * alto_px / math.tan(math.radians(FOV_MAPLIBRE / 2))) * mpp
    # MapLibre fija la distancia a 1,5 alturas de 1080 px: escalar a la altura de referencia del proyecto
    p = math.radians(min(89.0, toma.get('inclinacion', 0)))
    b = math.radians(toma.get('rumbo', 0))
    cx, cy = loc.xy(*toma['centro'])
    dirx, diry = math.sin(b), math.cos(b)
    pos = [cx - dirx * d * math.sin(p), cy - diry * d * math.sin(p), objetivo_z + d * math.cos(p)]
    return {'pos': pos, 'mira': [cx, cy, objetivo_z], 'distancia': d, 'fov_v': FOV_MAPLIBRE}


def exportar(proyecto, salida, tiempos=None, tramos=None, ancho=None, alto=None, fecha=None, tex_max=8192, red=True, malla=640):
    salida = Path(salida)
    (salida / 'terreno').mkdir(parents=True, exist_ok=True)
    ancho = ancho or proyecto.get('ancho', 1920)
    alto = alto or proyecto.get('alto', 1080)
    fps = proyecto.get('fps', 30)
    dur = proyecto.get('duracion', 10)
    elementos = proyecto.get('elementos', [])
    lanz = next((e for e in elementos if e.get('tipo') == 'lanzamiento'), None)
    camara = proyecto.get('camara', [])
    if lanz and lanz.get('origen'):
        o = lanz['origen']
    elif camara:
        o = camara[0]['centro']
    else:
        raise SystemExit('El proyecto no tiene cámara ni lanzamiento: no hay lugar que renderizar.')
    movido = 0.0
    if lanz and not SINTETICO:
        lon_a, lat_a, movido = ajustar_a_tierra(o[0], o[1], red)
        if movido > 0:
            print(f'  plataforma movida {movido:.0f} m tierra adentro: [{lon_a:.5f}, {lat_a:.5f}]', file=sys.stderr)
            # la cámara se mueve con la plataforma (mismo encuadre relativo)
            for k in camara:
                if abs(k['centro'][0] - o[0]) < 0.05 and abs(k['centro'][1] - o[1]) < 0.05:
                    k['centro'] = [k['centro'][0] + lon_a - o[0], k['centro'][1] + lat_a - o[1]]
            lanz = {**lanz, 'origen': [lon_a, lat_a]}
            o = [lon_a, lat_a]
    loc = Local(o[0], o[1])
    # fecha y hora: la del proyecto (`fecha`), la pedida, o la hora dorada de hoy en el lugar
    if fecha:
        cuando = dt.datetime.fromisoformat(fecha).astimezone(dt.timezone.utc)
    elif proyecto.get('fecha'):
        cuando = dt.datetime.fromisoformat(proyecto['fecha']).astimezone(dt.timezone.utc)
    else:
        cuando = hora_dorada(o[1], o[0], dt.date.today())
    sol_elev, sol_az = sol(o[1], o[0], cuando)

    if tramos:
        fotogramas = []
        for a, b in tramos:
            fotogramas += list(range(int(round(a * fps)), int(round(b * fps))))
    elif tiempos is None:
        fotogramas = list(range(int(round(dur * fps))))
    else:
        fotogramas = [int(round(t * fps)) for t in tiempos]
    camaras = []
    alcance = 60000.0  # el horizonte desde 300 m de altura está a ~62 km: siempre tierra real hasta allí
    for f in fotogramas:
        t = f / fps
        toma = toma_en(camara, t)
        if toma is None:
            continue
        objetivo_z = 0.0
        v = vuelo(lanz, t) if lanz else {'booster_alt': 0.0, 'nave_alt': 0.0, 'tau': 0.0, 'motor_booster': False, 'motor_nave': False}
        objetivo_z = float(toma.get('altura', 0.0))  # extensión: altura del punto mirado (m sobre el suelo)
        if toma.get('seguir') and lanz:
            toma['centro'] = list(lanz['origen'])
            sigue_b = toma['seguir'] in ('propulsor', 'super heavy', 'booster')
            objetivo_z = 22 + (v['booster_alt'] + 35.0 if sigue_b else v['nave_alt'] + 60.0)
        c = camara_3d(toma, loc, 1080, objetivo_z)  # MapLibre: el encuadre es el de 1080 px de alto
        c.update({'fotograma': f, 't': t, **v,
                  'plano': toma.get('plano') or ('detalle' if c['distancia'] < 2500 else 'general')})
        camaras.append(c)
        # lo que se ve: hasta ~6 veces la distancia de la cámara (con niebla de distancia el resto se funde)
        alcance = max(alcance, min(260000.0, math.hypot(c['pos'][0], c['pos'][1]) + 6 * c['distancia']))

    terreno = salida / 'terreno'
    parches = []
    lado_amplio = 2 * alcance
    z_a = zoom_para(lado_amplio, o[1], tex_max)
    parches.append(parche('amplio', loc, 0, 0, alcance, z_a, min(z_a, 11), terreno, red, malla))
    # LOD: parche medio de 40 km (EOX z13–14) entre el amplio y el de detalle: el plano general no se ve borroso
    if alcance > 30000:
        r_med = 20000.0
        z_m = zoom_para(2 * r_med, o[1], tex_max)
        parches.append(parche('medio', loc, 0, 0, r_med, z_m, min(z_m, 13), terreno, red, malla))
    # parche de detalle alrededor de la plataforma (EOX z16, DEM z14): plano de torre y despegue
    cerca = min((c['distancia'] for c in camaras), default=5000)
    if cerca < 30000:
        r_det = 6000.0
        z_d = min(16, zoom_para(2 * r_det, o[1], tex_max))
        parches.append(parche('detalle', loc, 0, 0, r_det, z_d, min(z_d, 14), terreno, red, malla))

    elems = []
    for e in elementos:
        pos = None
        for k in ('origen', 'centro', 'posicion', 'en', 'lugar'):
            v = e.get(k)
            if isinstance(v, list) and len(v) == 2 and all(isinstance(n, (int, float)) for n in v):
                pos = loc.xy(*v)
                break
        glb = None
        for k in ('glb', 'modelo3d', 'url'):
            v = e.get(k)
            if isinstance(v, str) and v.endswith('.glb'):
                glb = v
        elems.append({'tipo': e.get('tipo'), 'modelo': e.get('modelo'), 'pos': pos, 'glb': glb,
                      'desde': e.get('desde', 0), 'hasta': e.get('hasta')})
        if glb:
            src = (AQUI.parent.parent / 'public' / glb.lstrip('/'))
            if src.exists():
                (salida / 'modelos').mkdir(exist_ok=True)
                shutil.copy2(src, salida / 'modelos' / src.name)
                elems[-1]['glb'] = f'modelos/{src.name}'

    escena = {
        'version': 1, 'generador': 'electric-eye/execution/blender/exportar_escena.py',
        'proyecto': proyecto.get('nombre', 'proyecto'), 'idioma': proyecto.get('idioma') or (proyecto.get('opciones') or {}).get('idioma', 'es'),
        'ancho': ancho, 'alto': alto, 'fps': fps, 'duracion': dur,
        'origen': {'lon': o[0], 'lat': o[1], 'movido_a_tierra_m': movido},
        'fecha_utc': cuando.isoformat(), 'sol': {'elevacion': sol_elev, 'azimut': sol_az},
        'camaras': camaras, 'terreno': parches, 'elementos': elems,
        'lanzamiento': ({'modelo': lanz.get('modelo', 'starship'), 'pos': [0, 0], 'regreso': lanz.get('regreso'),
                         'desde': lanz.get('desde', 0), 'aceleracion': ACEL_DESPEGUE, 'encendido': T_ENCENDIDO} if lanz else None),
        'perfil_luz': 'hora_dorada' if 0 < sol_elev < 25 else ('dia' if sol_elev >= 25 else 'noche'),
        'atribucion': ATRIBUCION,
    }
    (salida / 'escena.json').write_text(json.dumps(escena, ensure_ascii=False, indent=1), encoding='utf-8')
    shutil.copy2(AQUI / 'escena_blender.py', salida / 'escena_blender.py')
    for bat in ('Render cine.bat', 'Medir render.bat'):
        if (AQUI / bat).exists():
            shutil.copy2(AQUI / bat, salida / bat)
    (salida / 'LEEME.txt').write_text(
        'Render cine (Blender) · Electric Eye\n\n'
        'Doble clic en «Render cine.bat» (Windows, Blender 4.2+ instalado). Opciones: --muestras 256 --cpu --mp4 --tiempos 12\n'
        'Manual: blender -b -P escena_blender.py -- . [--muestras N] [--tiempos 4,12]\n\n'
        f'Fuentes: {ATRIBUCION}\n'
        'Starship (SpaceX): 121 m, 9 m de diámetro, 33 Raptor; sitio hipotético si el proyecto lo dice.\n'
        'Licencia de la textura: CC BY 4.0 (atribución obligatoria en el vídeo). Ver directives/render-cine-blender.md.\n',
        encoding='utf-8')
    return escena


def validar(escena, carpeta):
    """Errores de un paquete (lista vacía = válido). La usa scripts/noche/verificar.mjs."""
    carpeta = Path(carpeta)
    err = []
    for k in ('ancho', 'alto', 'fps', 'sol', 'camaras', 'terreno', 'origen'):
        if k not in escena:
            err.append(f'falta {k}')
    if not escena.get('camaras'):
        err.append('sin cámaras')
    for c in escena.get('camaras', []):
        if not all(math.isfinite(v) for v in c['pos'] + c['mira']):
            err.append(f'cámara no finita en {c.get("fotograma")}')
        if c['pos'][2] <= c['mira'][2] - 1:
            err.append(f'cámara bajo su objetivo en {c.get("fotograma")}')
    s = escena.get('sol', {})
    if not (-90 <= s.get('elevacion', 999) <= 90 and 0 <= s.get('azimut', -1) < 360):
        err.append('sol fuera de rango')
    for p in escena.get('terreno', []):
        for suf in ('.npy', '.jpg', '-agua.png'):
            if not (carpeta / 'terreno' / f'{p["nombre"]}{suf}').exists():
                err.append(f'falta terreno/{p["nombre"]}{suf}')
    if not (carpeta / 'escena_blender.py').exists():
        err.append('falta escena_blender.py')
    return err


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('proyecto')
    ap.add_argument('--salida', required=True)
    ap.add_argument('--tiempos', help='segundos separados por comas (por defecto, todos los fotogramas)')
    ap.add_argument('--tramos', help='intervalos de vídeo a renderizar seguidos, p. ej. 0-5,27-32 (montaje corto)')
    ap.add_argument('--fps', type=int, help='fotogramas por segundo del render (p. ej. 24); por defecto, los del proyecto')
    ap.add_argument('--ancho', type=int)
    ap.add_argument('--alto', type=int)
    ap.add_argument('--fecha', help='ISO 8601 con zona; por defecto, hora dorada (sol a 12°) de hoy en el lugar')
    ap.add_argument('--tex-max', type=int, default=8192, help='lado máximo de la foto de cada parche (px)')
    ap.add_argument('--malla', type=int, default=640, help='vértices por lado de cada parche de terreno')
    ap.add_argument('--sin-red', action='store_true', help='solo caché local (pruebas)')
    ap.add_argument('--sintetico', action='store_true', help='terreno y foto sintéticos, sin red (prueba de la puerta)')
    a = ap.parse_args()
    global SINTETICO
    SINTETICO = a.sintetico
    proyecto = json.loads(Path(a.proyecto).read_text(encoding='utf-8'))
    tiempos = [float(t) for t in a.tiempos.split(',')] if a.tiempos else None
    tramos = [tuple(float(x) for x in t.split('-')) for t in a.tramos.split(',')] if a.tramos else None
    if a.fps:
        proyecto = {**proyecto, 'fps': a.fps}
    e = exportar(proyecto, a.salida, tiempos, tramos, a.ancho, a.alto, a.fecha, a.tex_max, not a.sin_red, a.malla)
    errores = validar(e, a.salida)
    print(json.dumps({'ok': not errores, 'errores': errores, 'camaras': len(e['camaras']), 'sol': e['sol'],
                      'fecha_utc': e['fecha_utc'], 'parches': [p['nombre'] for p in e['terreno']]}, ensure_ascii=False))
    sys.exit(1 if errores else 0)


if __name__ == '__main__':
    main()
