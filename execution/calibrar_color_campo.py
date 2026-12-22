#!/usr/bin/env python3
"""Revelado de la foto EOX frente a la foto aérea real, medido en 18 sitios de cultivo (21-12, encargo jarkov-campo).

Juez absoluto (regla 10): el campo de Járkov a z14–17 en satélite y Tierra salía pardo malva y oscuro frente al caqui
verdoso de la foto de Esri del mismo encuadre (G/R 0,99–1,04 frente a 1,11; luz 0,27–0,32 frente a 0,35). La foto de debajo
es la de EOX (Sentinel-2 cloudless 2016): su revelado deja la tierra de labor en malva (azul alto), el verde frío y oscuro y
los secanos claros casi quemados. No es la estación de un campo (cada foto aérea es de otra fecha): es un sesgo del revelado
que se repite en todos los sitios, así que se mide en muchos, cada uno contra su foto aérea real del mismo sitio.

Lo que se descartó, medido (validación dejando fuera cada sitio, ΔE CIELAB de la mediana de cada sitio, 17,8 sin tocar):
  · afín por mínimos cuadrados píxel a píxel: 6,5, pero comprime el contraste entre campos a ×0,3 (cada foto aérea es de otra
    fecha: la regresión tira hacia un caqui medio = el «tinte de rastrojo inventado» que se quitó el 23-11);
  · igualar medias y covarianzas (Monge–Kantorovich): 9,1, contraste ×0,58; en log 11,9;
  · pendiente de dentro del sitio (> 1): los secanos claros (Konya, Castilla) se queman a blanco (ΔE 39–44).
El revelado de un sitio depende de su luz REGIONAL (EOX oscurece lo oscuro y quema lo claro más que la foto aérea) y el
detalle de dentro del sitio (campo contra campo) es real de 2016: el modelo es una GANANCIA por canal que depende del color
regional de la propia foto EOX (μ: EOX z7 de la tierra, desenfocada σ 2 px, ~3 km) y que multiplica cada píxel (en log: pendiente 1 para lo local,
el contraste relativo entre campos no se toca):
        log(c′ + 8) = log(μ + 8) + ℓ + (d − ℓ)·(1 − s) + K · [log(μ + 8), 1]ᵀ
   d = log(c + 8) − log(μ + 8) (desvío del píxel frente a su región), ℓ su media en los tres canales (luz: pendiente 1) y s el
   encogimiento de la croma local (la de EOX casi no predice la real: otra fecha), el que más acerca cada sitio a su foto
   dejándolo fuera sin bajar su dispersión de 3/4 de la real (con s = 0 los barbechos de Járkov salían rojos: 138, 102, 74
   frente a 100, 94, 70 de Esri); K: 3 × 4 por mínimos cuadrados.
Medida: teselas z13 (3 × 3 alrededor de cada sitio), las dos fotos desenfocadas (σ 2 px) y muestreadas cada 4 px, donde
WorldCover dice tierra en toda la ventana (≥ 95 %; `--clases=4` solo cultivo).

Salida: K (JSON) para servidor/revelado-foto.mjs y el informe por sitio. Fuente de medida: Esri World Imagery (no se
distribuye: solo se guardan los 12 coeficientes medidos).

Uso: python3 execution/calibrar_color_campo.py [--fuente=esri] [--clases=tierra|4] [--croma=s] [--json=salida.json]
     python3 execution/calibrar_color_campo.py --quemado [--json=scripts/qa/calibracion-revelado.json]   (K_quemado, 22-12)
"""
from __future__ import annotations

import json
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

R = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(R / 'execution'))
import referentes_contraste  # noqa: E402,F401  (registra esri/bing en referentes_mar.FUENTES)
import referentes_mar as rm  # noqa: E402

# Sitios de cultivo de secano y regadío de climas y continentes distintos (lon, lat). Járkov va incluido, pero la validación
# lo deja fuera al juzgarlo: su corrección sale de los otros 17.
SITIOS = {
    'jarkov': (36.6, 49.7), 'poltava': (34.4, 49.45), 'krasnodar': (39.2, 45.3), 'beauce': (1.65, 48.25),
    'champagne': (4.2, 48.9), 'iowa': (-93.6, 42.05), 'kansas': (-98.6, 38.4), 'pampa': (-61.2, -34.4),
    'punjab': (75.6, 30.6), 'saskatchewan': (-105.4, 51.6), 'hungria': (20.6, 46.9), 'castilla': (-4.6, 41.9),
    'australia': (117.6, -31.6), 'china-norte': (115.6, 37.6), 'mato-grosso': (-55.6, -13.4), 'alemania': (11.3, 51.4),
    'konya': (32.6, 38.0), 'dakota': (-97.4, 47.5),
}
# Suelo escaso (roca, desierto, tundra con musgo): los cultivos casi no lo tienen (solo Konya) y su revelado va al revés
# (lo claro se oscurece): sitios propios, de desiertos cálidos y de tundra fría.
ESCASO = {
    'islandia': (-19.5, 64.3), 'noruega-vidda': (7.6, 60.2), 'atacama': (-69.3, -23.6), 'gobi': (105.0, 43.5),
    'nevada': (-116.6, 38.6), 'namibia': (15.4, -23.6), 'tibet': (88.5, 32.5),
    # Probado y descartado (21-12, segunda vuelta): añadir desiertos de arena cálidos (Erg Oriental, Rub al-Jali, Simpson, Thar,
    # Kalahari) apenas movía el Sahara de Tamanrasset (saturación 0,35 con y sin ellos, Esri 0,39) y alejaba Nevada de su foto
    # (ΔE 8,1 → 10,3: el suelo escaso se iba a un amarillo de arena). Los dos primeros, con EOX quemado, no daban muestras.
}
# Fuera de la calibración (no entran en K): los sitios del barrido global donde Satélite y Tierra también llevan el revelado,
# cada uno con su foto aérea real (Nuuk: Esri no tiene foto a z13, Bing sí). Se mide toda la tierra (ciudad incluida, sin hielo).
FUERA = {
    'marsella': (5.37, 43.296, 'esri'), 'nuuk': (-51.722, 64.175, 'bing'), 'selva-congo': (23.6, 0.2, 'esri'),
    'sahara-tamanrasset': (5.523, 22.785, 'esri'),
}
# Desiertos con EOX QUEMADO (22-12, encargo sahara-ocre; juez absoluto: la arena de Tamanrasset a z14 salía clara y amarilla
# pálida, luz 0,567 y saturación 0,26 frente a 0,421 y 0,34 de Esri). Donde la luz regional de EOX topa en 255 en un canal su
# color no se puede leer del dato, pero SÍ se puede medir cómo es la foto real de esas regiones: en 13 desiertos quemados del
# Sahara y Arabia la foto real es ×0,5–0,8 la luz de EOX y más ocre (la sobreexposición de EOX satura el rojo antes). Esas
# muestras (sin el filtro de quemado) dan la ganancia de la región quemada `K_quemado` (servidor/revelado-foto.mjs). Tamanrasset
# no entra: es la validación (FUERA).
QUEMADO = {
    'in-salah': (2.47, 27.19), 'djanet': (9.48, 24.55), 'taoudeni': (-3.98, 22.68), 'erg-oriental': (7.5, 30.5),
    'rub-al-jali': (50.0, 20.0), 'libia': (25.0, 25.0), 'mauritania': (-11.0, 21.0), 'tenere': (10.0, 18.5),
    'egipto-oeste': (28.0, 26.0), 'nafud': (41.0, 28.0), 'adrar-argelia': (-0.29, 27.87), 'sebha': (14.43, 27.04),
    'ouargla': (5.33, 31.95),
    # 22-12 (2.ª tanda): con 13 desiertos la validación dejando fuera cada uno daba ΔE 7,0; con estos 12 más del Sahara (fuera de
    # Tamanrasset y del Hoggar, que siguen siendo la validación de FUERA) baja a 5,7 y la luz de Tamanrasset no se mueve.
    'in-guezzam': (5.77, 19.57), 'bordj-mokhtar': (0.95, 21.33), 'tindouf': (-8.15, 27.67), 'illizi': (8.47, 26.48),
    'reggane': (0.17, 26.72), 'timimoun': (0.23, 29.26), 'ghat': (10.17, 24.96), 'kufra': (23.3, 24.2),
    'bilma': (12.92, 18.69), 'faya': (19.1, 17.92), 'atar': (-13.05, 20.52), 'tidikelt': (1.5, 26.0),
}
Z = 13
ZR, SIGMA_R = 7, 2.0  # luz regional: EOX z7 (~1,2 km/px en el ecuador) desenfocada σ 2 px (servidor/revelado-foto.mjs igual)
CULTIVO = 4
DESPL = 8.0  # log(c + 8): sin infinitos en el negro y casi proporcional en los medios


def tesela_xy(lon: float, lat: float, z: int) -> tuple[int, int]:
    n = 2 ** z
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)


def srgb_a_lab(c: np.ndarray) -> np.ndarray:
    c = np.clip(np.asarray(c, np.float64) / 255.0, 0, 1)
    lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = lin @ M.T / np.array([0.9505, 1.0, 1.089])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def luz_regional(x7: int, y7: int, tmp: Path) -> np.ndarray | None:
    """Luz regional de la TIERRA: mosaico 3 × 3 de EOX z7 alrededor de (x7, y7) promediado solo sobre la tierra de WorldCover
    (el mar oscuro de una costa no cuenta) con un núcleo gaussiano de σ 2 px: 768 × 768 × 3 (centro = la tesela x7, y7).
    Igual en servidor/revelado-foto.mjs (luzRegional)."""
    m = np.zeros((768, 768, 3))
    t = np.zeros((768, 768))
    ts = [((x7 + i) % 2 ** ZR, min(max(y7 + j, 0), 2 ** ZR - 1), i, j) for j in (-1, 0, 1) for i in (-1, 0, 1)]
    falta = [(x, y) for x, y, _, _ in ts if not (tmp / f'{ZR}-{x}-{y}.bin').exists()]
    if falta:
        subprocess.run(['node', str(R / 'scripts/qa/clases-teselas.mjs'), str(tmp), *[f'{ZR}/{x}/{y}' for x, y in falta]], check=False)
    for x, y, i, j in ts:
        e = rm.tesela('eox', ZR, x, y)
        f = tmp / f'{ZR}-{x}-{y}.bin'
        if e is None or not f.exists():
            return None
        cl = np.frombuffer(f.read_bytes(), np.uint8).reshape(256, 2, 256, 2)
        tierra = ((cl > 0) & (cl != 255)).mean(axis=(1, 3))
        m[(j + 1) * 256:(j + 2) * 256, (i + 1) * 256:(i + 2) * 256] = np.asarray(e.resize((256, 256)), np.float64) * tierra[..., None]
        t[(j + 1) * 256:(j + 2) * 256, (i + 1) * 256:(i + 2) * 256] = tierra
    tb = nd.gaussian_filter(t, SIGMA_R, mode='nearest')
    mb = np.stack([nd.gaussian_filter(m[..., k], SIGMA_R, mode='nearest') for k in range(3)], -1)
    # Sin tierra cerca (mar abierto): la luz de la tierra más cercana no importa (allí no se revela nada).
    return mb / np.maximum(tb, 1e-3)[..., None]


# Grupos de clases de WorldCover (índices de servidor/cobertura-teselas.mjs) cuyo revelado se mide por separado.
GRUPOS = {'bosque': (1, 9), 'abierto': (2, 3, 4, 8), 'escaso': (6, 10), 'construido': (5,)}


def muestras(sitio: str, fuente: str, clases: str, tmp: Path, grupos: bool = False, quemadas: bool = False):
    """(EOX, real, μ regional) de las muestras de un sitio, o None; con `grupos`, también la fracción de cada grupo de
    GRUPOS en la ventana de cada muestra (n × 4). Con `quemadas`, también las muestras con EOX quemado (K_quemado)."""
    lon, lat = SITIOS.get(sitio) or ESCASO.get(sitio) or QUEMADO.get(sitio) or FUERA[sitio][:2]
    x0, y0 = tesela_xy(lon, lat, Z)
    ts = [(x0 + i, y0 + j) for j in (-1, 0, 1) for i in (-1, 0, 1)]
    falta = [t for t in ts if not (tmp / f'{Z}-{t[0]}-{t[1]}.bin').exists()]
    if falta:
        subprocess.run(['node', str(R / 'scripts/qa/clases-teselas.mjs'), str(tmp), *[f'{Z}/{x}/{y}' for x, y in falta]], check=False)
    s7 = 2 ** (Z - ZR)
    x7, y7 = x0 // s7, y0 // s7
    reg = luz_regional(x7, y7, tmp)
    if reg is None:
        return None
    A, B, U, G = [], [], [], []
    for x, y in ts:
        f = tmp / f'{Z}-{x}-{y}.bin'
        if not f.exists():
            continue
        cl = np.frombuffer(f.read_bytes(), np.uint8).reshape(512, 512)[::2, ::2]
        e, r = rm.tesela('eox', Z, x, y), rm.tesela(fuente, Z, x, y)
        if e is None or r is None:
            continue
        e = np.asarray(e.resize((256, 256)), np.float64)
        r = np.asarray(r.resize((256, 256)), np.float64)
        if r.std() < 4:  # Esri sin foto («Map data not yet available»): gris uniforme
            continue
        mask = ((cl == CULTIVO) if clases == '4' else ((cl > 0) & (cl != 255) & (cl != 7)) if clases == 'todo'
                else ((cl > 0) & (cl != 255) & (cl != 5) & (cl != 7)))
        ok = nd.uniform_filter(mask.astype(np.float64), 9) >= 0.95
        eb = np.stack([nd.gaussian_filter(e[..., k], 2) for k in range(3)], -1)
        rb = np.stack([nd.gaussian_filter(r[..., k], 2) for k in range(3)], -1)
        jj, ii = np.mgrid[2:256:4, 2:256:4]
        # Sin las muestras con EOX quemado (un canal ≥ 250: Erg Oriental, Rub al-Jali): su color real no se puede recuperar y
        # tiraban del ajuste del suelo escaso hacia un amarillo verdoso.
        m = ok[jj, ii] & ((eb[jj, ii].max(-1) < 250) | quemadas)
        # Posición de la muestra en el mosaico regional (píxeles z7 desde la esquina del 3 × 3), bilineal.
        px = ((x - (x7 - 1) * s7) * 256 + ii[m] + 0.5) / s7 - 0.5
        py = ((y - (y7 - 1) * s7) * 256 + jj[m] + 0.5) / s7 - 0.5
        mu = np.stack([nd.map_coordinates(reg[..., k], [py, px], order=1, mode='nearest') for k in range(3)], -1)
        A.append(eb[jj, ii][m])
        B.append(rb[jj, ii][m])
        U.append(mu)
        G.append(np.stack([nd.uniform_filter(np.isin(cl, g).astype(np.float64), 9)[jj, ii][m] for g in GRUPOS.values()], -1))
    if not A:
        return None
    a, b, u, g = (np.concatenate(v) for v in (A, B, U, G))
    if len(a) < 200:
        return None
    return (a, b, u, g) if grupos else (a, b, u)


def previo(a, u, sc):
    """log(c + 8) con la croma local (desvío del color del píxel frente a μ, sin su luz) ×(1 − sc)."""
    la, lu = np.log(a + DESPL), np.log(u + DESPL)
    d = la - lu
    m = d.mean(1, keepdims=True)
    return lu + m + (d - m) * (1 - sc), lu


def por_grupo(sc):
    """Encogimiento de la croma por grupo de GRUPOS: un número (el mismo en todos) o uno por grupo."""
    return [float(sc)] * len(GRUPOS) if np.isscalar(sc) else [float(v) for v in sc]


Q0, Q1 = 215.0, 240.0  # región de EOX quemada: rampa del máximo de los canales de μ (servidor/revelado-foto.mjs igual)
PURO, MIN_PURO = 0.9, 1500  # muestras de un grupo: ≥ 90 % de su ventana; con menos de 1500, el grupo usa el ajuste común


def ajustar(a, b, u, g, sc=0.0, fuerza=1.0):
    """Ks (4 × 3 × 4, uno por grupo de GRUPOS): log(b + 8) − previo(a) ≈ [log(μ + 8), 1] · Kᵀ, ajustado en las muestras puras
    de cada grupo. El bosque solo corrige la croma (la parte de la luz, media de los tres canales, a 0): su foto real tiene la
    luz de la de EOX (Congo ×1,06) aunque los cultivos de la misma luz regional se aclaren ×1,6–2 (Pampa, Iowa, Dakota)."""
    scs = por_grupo(sc)
    Ks = []
    for k, nombre in enumerate(GRUPOS):
        p, lu = previo(a, u, scs[k])
        X, Y = np.c_[lu, np.ones(len(u))], np.log(b + DESPL) - p
        m = g[:, k] >= PURO
        K = np.linalg.lstsq(X[m] if m.sum() >= MIN_PURO else X, Y[m] if m.sum() >= MIN_PURO else Y, rcond=None)[0]
        if nombre == 'bosque':
            K = K - K.mean(1, keepdims=True)
        else:
            K = K * fuerza
        Ks.append(K.T)
    return np.array(Ks)


def quemado(u):
    """Cuánto está quemada la luz regional μ (n × 1): 0 bajo Q0 en todos los canales, 1 desde Q1 (rampa suave)."""
    t = np.clip((u.max(1, keepdims=True) - Q0) / (Q1 - Q0), 0, 1)
    return t * t * (3 - 2 * t)


def aplicar(Ks, a, u, g, sc=0.0, Kq=None):
    """Mezcla en log de lo revelado con cada grupo, pesado por su fracción (sin ningún grupo, el abierto). En la región de EOX
    quemada (μ con un canal en Q0–Q1) la ganancia va hacia la medida en los desiertos quemados (`Kq`, 3 × 4); sin `Kq`, la de
    antes (solo la luz de la ganancia del grupo y el tono de la foto). servidor/revelado-foto.mjs igual."""
    scs = por_grupo(sc)
    w = g / np.maximum(g.sum(1, keepdims=True), 1e-6)
    w[g.sum(1) < 1e-6, list(GRUPOS).index('abierto')] = 1
    q = quemado(u)
    gq = None if Kq is None else rasgos_quemado(a, u) @ np.asarray(Kq).T
    cal = calido(u)
    out = 0
    for k in range(len(GRUPOS)):
        p, lu = previo(a, u, scs[k])
        gk = np.c_[lu, np.ones(len(u))] @ Ks[k].T
        solo_luz = gk.mean(1, keepdims=True) - gk
        out = out + w[:, [k]] * (p + gk + q * (solo_luz if gq is None else cal * (gq - gk) + (1 - cal) * solo_luz))
    return np.clip(np.exp(out) - DESPL, 0, 255)


def calido(u):
    """Región quemada CÁLIDA (arena: el azul de μ ≥ 20 % bajo el rojo; los desiertos medidos, 25–50 %): K_quemado solo vale
    ahí. Un casquete o un glaciar también quema la luz regional (azul ≥ rojo): allí sigue la ganancia del grupo solo en luz."""
    t = np.clip(((u[:, :1] - u[:, 2:3]) / np.maximum(u[:, :1], 1) - 0.05) / 0.15, 0, 1)
    return t * t * (3 - 2 * t)


LAMBDA_Q = 1e-3  # cresta de los términos de luz regional de K_quemado (con μ casi topada en 255 el rojo apenas varía)


def rasgos_quemado(a, u):
    """Rasgos de K_quemado: [log(μ + 8) (3), log(EOX + 8) − log(μ + 8) (3), 1]. El desvío del píxel frente a su región entra
    con su propia pendiente medida (22-12, 2.ª tanda): en EOX quemada el rojo del píxel topa en 255 y su desvío no dice lo mismo
    que en una foto sin quemar (con la pendiente fija del revelado, la arena más clara que su región salía verdosa y gris:
    la tesela de erg de Tamanrasset G/R 0,92, saturación 0,33, frente a 0,87 · 0,42 de Esri)."""
    lu = np.log(u + DESPL)
    return np.c_[lu, np.log(a + DESPL) - lu, np.ones(len(u))]


def ajustar_quemado(datos, sc):
    """K_quemado (3 × 7): log(real + 8) − previo(EOX) ≈ rasgos_quemado · Kᵀ en las muestras de región quemada (q > 0,5) de
    los sitios de `datos`, cada sitio con el mismo peso, con cresta LAMBDA_Q en la parte de μ."""
    X, Y, W = [], [], []
    for a, b, u, *_ in datos.values():
        m = quemado(u)[:, 0] > 0.5
        if m.sum() < 100:
            continue
        p, lu = previo(a[m], u[m], sc)
        X.append(rasgos_quemado(a[m], u[m]))
        Y.append(np.log(b[m] + DESPL) - p)
        W.append(np.full(m.sum(), 1.0 / m.sum()))
    X, Y, W = np.concatenate(X), np.concatenate(Y), np.sqrt(np.concatenate(W))[:, None]
    A = (X * W).T @ (X * W) + LAMBDA_Q * np.diag([1.0, 1.0, 1.0, 0.0, 0.0, 0.0, 0.0]) * float((W ** 2).sum())
    return np.linalg.solve(A, (X * W).T @ (Y * W)).T


def calibrar_quemado(opt, tmp):
    """--quemado: K_quemado sobre los desiertos de QUEMADO con la calibración vigente (K, croma), su validación dejando fuera
    cada desierto y el Sahara de Tamanrasset (FUERA, no entra en el ajuste); reescribe `quemado` y `fuera` del JSON."""
    ruta = Path(opt.get('json', R / 'scripts/qa/calibracion-revelado.json'))
    cal = json.loads(ruta.read_text(encoding='utf-8'))
    Ks, sc = np.array([cal['K'][n] for n in GRUPOS]), cal['encoge_croma']
    rng = np.random.default_rng(1)
    datos = {}
    for s in QUEMADO:
        r = muestras(s, 'esri', 'todo', tmp, grupos=True, quemadas=True)
        if r is None:
            print(f'{s:14s} sin muestras')
            continue
        i = rng.choice(len(r[0]), min(4000, len(r[0])), replace=False)
        datos[s] = tuple(v[i] for v in r)
    MED = ('luz', 'gr', 'sat')
    por_sitio, cuenta = {}, {k: 0 for k in MED}
    dE = lambda v, b: float(np.linalg.norm(srgb_a_lab(np.median(v, 0)) - srgb_a_lab(np.median(b, 0))))  # noqa: E731
    for s, (a, b, u, g) in datos.items():
        Kq = ajustar_quemado({t: v for t, v in datos.items() if t != s}, sc)
        antes, ahora = aplicar(Ks, a, u, g, sc), aplicar(Ks, a, u, g, sc, Kq)
        m0, m1, mr = medidas(antes), medidas(ahora), medidas(b)
        for k in MED:
            cuenta[k] += int(mas_cerca(k, m1, m0, mr))
        por_sitio[s] = {'dE': [round(dE(antes, b), 2), round(dE(ahora, b), 2)], 'medidas': {k: [round(m0[k], 3), round(m1[k], 3), round(mr[k], 3)] for k in MED}}
        print(f"{s:14s} ΔE {por_sitio[s]['dE'][0]:5.1f} → {por_sitio[s]['dE'][1]:5.1f}   " + '   '.join(f'{k} {m0[k]:.3f} → {m1[k]:.3f} (real {mr[k]:.3f})' for k in MED))
    t = np.array([v['dE'] for v in por_sitio.values()])
    print(f'desiertos quemados dejando fuera cada uno: ΔE {t[:, 0].mean():.1f} → {t[:, 1].mean():.1f}, mejora en {int((t[:, 1] < t[:, 0]).sum())}/{len(t)};'
          f' más cerca de la foto real que el revelado anterior: {cuenta} de {len(t)}')
    Kq = ajustar_quemado(datos, sc)
    print('K_quemado (log(μ+8) r g b, log(EOX+8) − log(μ+8) r g b, 1):')
    print(np.array2string(Kq, precision=4, suppress_small=True))
    cal['quemado'] = {'sitios': list(datos), 'lambda': LAMBDA_Q, 'K': np.round(Kq, 5).tolist(),
                      'loo': {'dE': [round(float(t[:, 0].mean()), 2), round(float(t[:, 1].mean()), 2)], 'mejora': int((t[:, 1] < t[:, 0]).sum()),
                              'n': len(t), 'mas_cerca': cuenta, 'por_sitio': por_sitio}}
    # Fuera de la muestra con K_quemado (los sitios sin región quemada no cambian).
    lz = lambda v: float(np.median(v @ np.array([0.2126, 0.7152, 0.0722])))  # noqa: E731
    for s, (_, _, fr) in FUERA.items():
        r = muestras(s, fr, 'todo', tmp, grupos=True)
        if r is None:
            continue
        ea, eb, u, g = r
        c = aplicar(Ks, ea, u, g, sc, np.round(Kq, 5))
        me, mr, mc = (np.median(v, 0) for v in (ea, eb, c))
        d0, d1 = (float(np.linalg.norm(srgb_a_lab(v) - srgb_a_lab(mr))) for v in (me, mc))
        L0, L1, Lr = (srgb_a_lab(v)[:, 0] for v in (ea, c, eb))
        k0, k1, kr = (float(L.std() / max(L.mean(), 1)) for L in (L0, L1, Lr))
        m0, m1, mr_ = medidas(ea), medidas(c), medidas(eb)
        cal['fuera'][s] = {'medidas': {k: [round(m0[k], 3), round(m1[k], 3), round(mr_[k], 3)] for k in ('luz', 'gr', 'sat', 'dL', 'dC')},
                           'luz': [round(lz(ea) / lz(eb), 3), round(lz(c) / lz(eb), 3)], 'fuente': fr, 'n': int(len(ea)), 'eox': me.round(1).tolist(),
                           'real': mr.round(1).tolist(), 'revelada': mc.round(1).tolist(), 'dE': [round(d0, 2), round(d1, 2)],
                           'contraste': [round(k0, 3), round(k1, 3), round(kr, 3)]}
        print(f'{s:18s} ({fr}) EOX {str(me.astype(int)):>14s} real {str(mr.astype(int)):>14s} revelada {str(mc.astype(int)):>14s}   ΔE {d0:5.1f} → {d1:5.1f}')
    ruta.write_text(json.dumps(cal, indent=1), encoding='utf-8')
    return 0


def croma(c):
    L = srgb_a_lab(c)
    return np.hypot(L[:, 1], L[:, 2])


def entre_campos(c):
    """Dispersión del color entre las muestras de un sitio (cada una, ~40 m: un trozo de campo) en CIELAB: σ de L* y σ del
    vector (a*, b*). Es el mosaico de parcelas de tonos distintos que una foto aérea tiene y un velo uniforme no."""
    L = srgb_a_lab(c)
    return float(L[:, 0].std()), float(np.sqrt(L[:, 1].var() + L[:, 2].var()))


def medidas(c):
    """Luz (Rec. 709 de la mediana de la luz), G/R y saturación de la mediana, y dispersión entre campos."""
    m = np.median(c, 0)
    dL, dC = entre_campos(c)
    return {'luz': float(np.median(c @ np.array([0.2126, 0.7152, 0.0722]))) / 255, 'gr': float(m[1] / max(m[0], 1)),
            'sat': float((m.max() - m.min()) / max(m.max(), 1)), 'dL': dL, 'dC': dC}


def mas_cerca(k, rev, eox, real):
    """¿El revelado queda más cerca de la foto real que EOX en la medida k? (razones en log, el resto en diferencia)."""
    d = (lambda x: abs(math.log(max(x, 1e-6) / max(real[k], 1e-6)))) if k in ('luz', 'gr') else (lambda x: abs(x - real[k]))
    return d(rev[k]) < d(eox[k])


def campo_unico(datos):
    """Pendiente del desvío de UN campo frente a su región, de la foto real sobre EOX, dentro de cada sitio (muestras de ~40 m
    de campo abierto, ≥ 90 % del grupo): luz (media de los tres canales en log) y croma (el resto). Con muchos campos en cuadro
    se conserva la dispersión; con uno solo (z17), el mejor color es el de su región más su desvío por esta pendiente
    (servidor/revelado-foto.mjs, CAMPO_UNICO)."""
    LA, LB, CA, CB = [], [], [], []
    k = list(GRUPOS).index('abierto')
    for a, b, u, g in (v[:4] for v in datos.values()):
        m = g[:, k] >= PURO
        if m.sum() < 300:
            continue
        for x, L, C in ((a, LA, CA), (b, LB, CB)):
            d = np.log(x[m] + DESPL) - np.log(u[m] + DESPL)
            d = d - d.mean(0)
            l = d.mean(1)
            L.append(l)
            C.append(d - l[:, None])
    la, lb, ca, cb = (np.concatenate(v) for v in (LA, LB, CA, CB))
    return {'luz': round(float((la * lb).sum() / (la * la).sum()), 4), 'croma': round(float((ca * cb).sum() / (ca * ca).sum()), 4),
            'correlacion_luz': round(float(np.corrcoef(la, lb)[0, 1]), 3)}


def loo(datos, sub, sc, fuerza=1.0, Kq=None):
    """Validación dejando fuera cada sitio: filas (ΔE antes, después, contraste EOX, revelado, real, croma σ revelada, real).
    `Kq`: K_quemado vigente (ajustado en otros sitios, los desiertos quemados de QUEMADO)."""
    tot = []
    for s in datos:
        K = ajustar(*(np.concatenate([sub[t][k] for t in sub if t != s]) for k in range(4)), sc, fuerza)
        ea, eb, u, g = datos[s]
        c = aplicar(K, ea, u, g, sc, Kq)
        me, mr, mc = (np.median(v, 0) for v in (ea, eb, c))
        d0, d1 = (float(np.linalg.norm(srgb_a_lab(v) - srgb_a_lab(mr))) for v in (me, mc))
        L0, L1, Lr = (srgb_a_lab(v)[:, 0] for v in (ea, c, eb))
        k0, k1, kr = (L.std() / max(L.mean(), 1) for L in (L0, L1, Lr))
        tot.append((d0, d1, k0, k1, kr, croma(c).std(), croma(eb).std(), s, me, mr, mc, medidas(ea), medidas(eb), medidas(c)))
    return tot


def main(argv: list[str]) -> int:
    opt = {k[2:]: v for k, v in (x.split('=', 1) for x in argv if x.startswith('--') and '=' in x)}
    fuente, clases = opt.get('fuente', 'esri'), opt.get('clases', 'todo')
    tmp = R / '.tmp' / 'clases-calibracion'
    if '--quemado' in argv:
        return calibrar_quemado(opt, tmp)
    rng = np.random.default_rng(1)
    # K_quemado vigente (--quemado lo mide aparte sobre los desiertos quemados): se conserva y entra en la validación y en FUERA.
    previa = R / 'scripts/qa/calibracion-revelado.json'
    quem = json.loads(previa.read_text(encoding='utf-8')).get('quemado') if previa.exists() else None
    Kq = np.array(quem['K']) if quem else None
    datos, sub = {}, {}
    for s in [*SITIOS, *ESCASO]:
        r = muestras(s, fuente, clases, tmp, grupos=True)
        if r is None:
            print(f'{s:14s} sin muestras')
            continue
        datos[s] = r
        i = rng.choice(len(r[0]), min(3000, len(r[0])), replace=False)  # el mismo peso por sitio
        sub[s] = tuple(v[i] for v in r)
    print(f'{len(datos)} sitios · fuente {fuente} · clases {clases}')
    # Lo que se elige (21-12, segunda vuelta del juez absoluto): con la croma local ×0,35 y la ganancia entera la mediana de cada
    # sitio quedaba más cerca (ΔE), pero el mosaico de parcelas se perdía (Járkov: σ del color entre campos 3,6 frente a 5,8 de
    # Esri; media de los sitios ×0,70 la real) y el campo era un velo caqui uniforme; y con la ganancia entera Járkov salía
    # ×1,19 la luz de Esri (Ucrania sale más clara que el resto, Pampa e Iowa más oscuras: la ganancia de un sitio que no se
    # ha visto lleva ese error). Minimizar el ΔE de la mediana premia aplanar (regresión a la media): se elige la FUERZA de la
    # ganancia (fuera del bosque) por el error de luz dejando fuera cada sitio y el encogimiento de la croma para que la
    # dispersión del color entre campos sea la de las fotos reales (σ (a*, b*) revelada / real ≈ 1).
    # La fuerza: la que deja MÁS sitios más cerca de su foto real que EOX en luz, G/R y saturación a la vez (el criterio del juez:
    # que ningún sitio empeore) y, a igualdad, la MENOR (la corrección más pequeña que logra lo mismo: la ganancia de un sitio
    # no visto lleva un error de ±20 %, y Ucrania sale ×1,19 más clara que Esri con la entera). La media del error de luz sola
    # elige la entera (0,103 frente a 0,112 con 0,7) por los sitios que más se aclaran (Pampa, Iowa) a costa de pasarse en otros.
    rejilla_f = [0.5, 0.6, 0.7, 0.8, 0.9, 1.0]
    puntos = {}
    for f in rejilla_f:
        r = loo(datos, sub, 0.3, f)
        n = sum(mas_cerca(k, q[13], q[11], q[12]) for q in r for k in ('luz', 'gr', 'sat'))
        puntos[f] = (n, -f, float(np.mean([abs(math.log(q[13]['luz'] / q[12]['luz'])) for q in r])))
    fuerza = max(puntos, key=puntos.get) if 'fuerza' not in opt else float(opt['fuerza'])
    print('sitios × medida más cerca que EOX y error de luz por fuerza:', {f: (v[0], round(v[2], 4)) for f, v in puntos.items()}, '→', fuerza)
    rejilla = [round(0.05 * i, 2) for i in range(15)]
    disp = {c: np.mean([r[13]['dC'] / r[12]['dC'] for r in loo(datos, sub, c, fuerza)]) for c in rejilla}
    sc = min(disp, key=lambda c: abs(math.log(disp[c]))) if 'croma' not in opt else float(opt['croma'])
    print('dispersión entre campos revelada/real por encogimiento:', {c: round(float(v), 3) for c, v in disp.items()}, '→', sc)
    # La fuerza y la croma se eligen sin K_quemado (la ganancia de los grupos no depende de la arena quemada: con ella la croma
    # pasaba de ×0,70 a ×0,75 y movía todos los sitios); la validación que se guarda es la de la fórmula del servidor, con ella.
    tot = loo(datos, sub, sc, fuerza, Kq)
    gr = lambda v: v[1] / max(v[0], 1)  # noqa: E731
    for d0, d1, k0, k1, kr, c1, cr, s, me, mr, mc, *_ in tot:
        print(f'{s:14s} EOX {str(me.astype(int)):>14s} real {str(mr.astype(int)):>14s} revelada {str(mc.astype(int)):>14s}   '
              f'ΔE {d0:5.1f} → {d1:5.1f}   G/R {gr(me):.2f} → {gr(mc):.2f} (real {gr(mr):.2f})   contraste {k0:.3f} → {k1:.3f} (real {kr:.3f})'
              f'   croma σ {c1:.2f} (real {cr:.2f})')
    t = np.array([r[:7] for r in tot], dtype=float)
    print(f'MEDIA dejando fuera cada sitio (croma ×{1 - sc:.2f}): ΔE de la mediana {t[:, 0].mean():.1f} → {t[:, 1].mean():.1f} · mejora en '
          f'{int((t[:, 1] < t[:, 0]).sum())}/{len(t)} · contraste relativo {t[:, 2].mean():.3f} → {t[:, 3].mean():.3f} (real {t[:, 4].mean():.3f})'
          f' · croma σ {t[:, 5].mean():.2f} (real {t[:, 6].mean():.2f})')
    K = ajustar(*(np.concatenate([v[k] for v in sub.values()]) for k in range(4)), sc, fuerza)
    MED = ('luz', 'gr', 'sat', 'dL', 'dC')
    cu = campo_unico(datos)
    print('un solo campo: pendiente del desvío frente a la región (real / EOX)', cu)
    cuenta = {k: int(sum(mas_cerca(k, r[13], r[11], r[12]) for r in tot)) for k in MED}
    print('más cerca de la foto real que EOX (dejando fuera cada sitio):', cuenta, f'de {len(tot)}')
    for nombre, Kg in zip(GRUPOS, K):
        print(f'K {nombre} (log(μ+8) r g b, 1):')
        print(np.array2string(Kg, precision=4, suppress_small=True))
    # Fuera de la muestra: que ningún sitio del barrido se aleje de su foto real (ΔE de la mediana) ni pierda contraste.
    fuera = {}
    for s, (_, _, fr) in FUERA.items():
        r = muestras(s, fr, 'todo', tmp, grupos=True)
        if r is None:
            print(f'{s:18s} sin muestras ({fr})')
            continue
        ea, eb, u, g = r
        c = aplicar(K, ea, u, g, sc, Kq)
        me, mr, mc = (np.median(v, 0) for v in (ea, eb, c))
        d0, d1 = (float(np.linalg.norm(srgb_a_lab(v) - srgb_a_lab(mr))) for v in (me, mc))
        L0, L1, Lr = (srgb_a_lab(v)[:, 0] for v in (ea, c, eb))
        k0, k1, kr = (float(L.std() / max(L.mean(), 1)) for L in (L0, L1, Lr))
        lz = lambda v: float(np.median(v @ np.array([0.2126, 0.7152, 0.0722])))  # noqa: E731
        m0, m1, mr_ = medidas(ea), medidas(c), medidas(eb)
        fuera[s] = {'medidas': {k: [round(m0[k], 3), round(m1[k], 3), round(mr_[k], 3)] for k in MED},
                    'luz': [round(lz(ea) / lz(eb), 3), round(lz(c) / lz(eb), 3)], 'fuente': fr, 'n': int(len(ea)), 'eox': me.round(1).tolist(), 'real': mr.round(1).tolist(), 'revelada': mc.round(1).tolist(),
                    'dE': [round(d0, 2), round(d1, 2)], 'contraste': [round(k0, 3), round(k1, 3), round(kr, 3)]}
        print(f'{s:18s} ({fr}) EOX {str(me.astype(int)):>14s} real {str(mr.astype(int)):>14s} revelada {str(mc.astype(int)):>14s}   '
              f'ΔE {d0:5.1f} → {d1:5.1f}   luz/real {fuera[s]["luz"][0]:.2f} → {fuera[s]["luz"][1]:.2f}   contraste {k0:.3f} → {k1:.3f} (real {kr:.3f})')
    if 'json' in opt:
        Path(opt["json"]).write_text(encoding="utf-8", data=json.dumps({
            'fuente': fuente, 'clases': clases, 'sitios': list(datos), 'zr': ZR, 'sigma': SIGMA_R, 'desplazamiento': DESPL,
            'grupos': {n: list(v) for n, v in GRUPOS.items()}, 'K': {n: np.round(Kg, 5).tolist() for n, Kg in zip(GRUPOS, K)},
            'encoge_croma': sc, 'fuerza': fuerza, 'mas_cerca': cuenta, 'campo_unico': cu,
            'entre_campos': [round(float(np.mean([r[11]['dC'] / r[12]['dC'] for r in tot])), 3),
                             round(float(np.mean([r[13]['dC'] / r[12]['dC'] for r in tot])), 3)],
            'loo': {'dE_mediana': [round(float(t[:, 0].mean()), 2), round(float(t[:, 1].mean()), 2)],
                    'mejora': int((t[:, 1] < t[:, 0]).sum()), 'n': len(t),
                    'contraste': [round(float(t[:, 2].mean()), 3), round(float(t[:, 3].mean()), 3), round(float(t[:, 4].mean()), 3)],
                    'croma': [round(float(t[:, 5].mean()), 2), round(float(t[:, 6].mean()), 2)],
                    'por_sitio': {r[7]: {'eox': r[8].round(1).tolist(), 'real': r[9].round(1).tolist(), 'revelada': r[10].round(1).tolist(),
                                         'dE': [round(r[0], 2), round(r[1], 2)],
                                         'medidas': {k: [round(r[11][k], 3), round(r[13][k], 3), round(r[12][k], 3)] for k in MED}} for r in tot}},
            'fuera': fuera, **({'quemado': quem} if quem else {})}, indent=1))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
