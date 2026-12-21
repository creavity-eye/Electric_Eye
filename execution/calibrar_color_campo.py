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
}
# Fuera de la calibración (no entran en K): los sitios del barrido global donde Satélite y Tierra también llevan el revelado,
# cada uno con su foto aérea real (Nuuk: Esri no tiene foto a z13, Bing sí). Se mide toda la tierra (ciudad incluida, sin hielo).
FUERA = {
    'marsella': (5.37, 43.296, 'esri'), 'nuuk': (-51.722, 64.175, 'bing'), 'selva-congo': (23.6, 0.2, 'esri'),
    'sahara-tamanrasset': (5.523, 22.785, 'esri'),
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


def muestras(sitio: str, fuente: str, clases: str, tmp: Path, grupos: bool = False):
    """(EOX, real, μ regional) de las muestras de un sitio, o None; con `grupos`, también la fracción de cada grupo de
    GRUPOS en la ventana de cada muestra (n × 4)."""
    lon, lat = SITIOS.get(sitio) or ESCASO.get(sitio) or FUERA[sitio][:2]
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
        m = ok[jj, ii]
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


PURO, MIN_PURO = 0.9, 1500  # muestras de un grupo: ≥ 90 % de su ventana; con menos de 1500, el grupo usa el ajuste común


def ajustar(a, b, u, g, sc=0.0):
    """Ks (4 × 3 × 4, uno por grupo de GRUPOS): log(b + 8) − previo(a) ≈ [log(μ + 8), 1] · Kᵀ, ajustado en las muestras puras
    de cada grupo. El bosque solo corrige la croma (la parte de la luz, media de los tres canales, a 0): su foto real tiene la
    luz de la de EOX (Congo ×1,06) aunque los cultivos de la misma luz regional se aclaren ×1,6–2 (Pampa, Iowa, Dakota)."""
    p, lu = previo(a, u, sc)
    X, Y = np.c_[lu, np.ones(len(u))], np.log(b + DESPL) - p
    comun = np.linalg.lstsq(X, Y, rcond=None)[0]
    Ks = []
    for k, nombre in enumerate(GRUPOS):
        m = g[:, k] >= PURO
        K = np.linalg.lstsq(X[m], Y[m], rcond=None)[0] if m.sum() >= MIN_PURO else comun
        if nombre == 'bosque':
            K = K - K.mean(1, keepdims=True)
        Ks.append(K.T)
    return np.array(Ks)


def aplicar(Ks, a, u, g, sc=0.0):
    """Mezcla en log de lo revelado con cada grupo, pesado por su fracción (sin ningún grupo, el abierto)."""
    p, lu = previo(a, u, sc)
    X = np.c_[lu, np.ones(len(u))]
    w = g / np.maximum(g.sum(1, keepdims=True), 1e-6)
    w[g.sum(1) < 1e-6, list(GRUPOS).index('abierto')] = 1
    return np.clip(np.exp(sum(w[:, [k]] * (p + X @ Ks[k].T) for k in range(len(GRUPOS)))) - DESPL, 0, 255)


def croma(c):
    L = srgb_a_lab(c)
    return np.hypot(L[:, 1], L[:, 2])


def loo(datos, sub, sc):
    """Validación dejando fuera cada sitio: filas (ΔE antes, después, contraste EOX, revelado, real, croma σ revelada, real)."""
    tot = []
    for s in datos:
        K = ajustar(*(np.concatenate([sub[t][k] for t in sub if t != s]) for k in range(4)), sc)
        ea, eb, u, g = datos[s]
        c = aplicar(K, ea, u, g, sc)
        me, mr, mc = (np.median(v, 0) for v in (ea, eb, c))
        d0, d1 = (float(np.linalg.norm(srgb_a_lab(v) - srgb_a_lab(mr))) for v in (me, mc))
        L0, L1, Lr = (srgb_a_lab(v)[:, 0] for v in (ea, c, eb))
        k0, k1, kr = (L.std() / max(L.mean(), 1) for L in (L0, L1, Lr))
        tot.append((d0, d1, k0, k1, kr, croma(c).std(), croma(eb).std(), s, me, mr, mc))
    return tot


def main(argv: list[str]) -> int:
    opt = {k[2:]: v for k, v in (x.split('=', 1) for x in argv if x.startswith('--') and '=' in x)}
    fuente, clases = opt.get('fuente', 'esri'), opt.get('clases', 'todo')
    tmp = R / '.tmp' / 'clases-calibracion'
    rng = np.random.default_rng(1)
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
    # La croma local de EOX (el color de un campo frente a su región) casi no predice la de la foto real (cada foto es de otra
    # fecha: la regresión de la una sobre la otra da 0,1–0,2) y, con la ganancia sola, los barbechos de Járkov salían rojos
    # (138, 102, 74, saturación 0,46, frente a 100, 94, 70 y 0,30 de Esri) y las manchas de color de 10 m de EOX ampliadas
    # (rosa, verde) se leían dentro de un mismo campo. Se encoge lo que más acerca cada sitio a su foto real dejando fuera ese
    # sitio, sin bajar la dispersión de la croma de dentro del sitio de 3/4 de la de las fotos reales (una foto no es plana).
    rejilla = [round(0.05 * i, 2) for i in range(15)]
    croma_real = np.mean([r[6] for r in loo(datos, sub, 0.0)])
    cand = {}
    for c in rejilla:
        r = loo(datos, sub, c)
        if np.mean([q[5] for q in r]) >= 0.75 * croma_real:
            cand[c] = np.mean([q[1] for q in r])
    sc = min(cand, key=cand.get) if 'croma' not in opt else float(opt['croma'])
    tot = loo(datos, sub, sc)
    gr = lambda v: v[1] / max(v[0], 1)  # noqa: E731
    for d0, d1, k0, k1, kr, c1, cr, s, me, mr, mc in tot:
        print(f'{s:14s} EOX {str(me.astype(int)):>14s} real {str(mr.astype(int)):>14s} revelada {str(mc.astype(int)):>14s}   '
              f'ΔE {d0:5.1f} → {d1:5.1f}   G/R {gr(me):.2f} → {gr(mc):.2f} (real {gr(mr):.2f})   contraste {k0:.3f} → {k1:.3f} (real {kr:.3f})'
              f'   croma σ {c1:.2f} (real {cr:.2f})')
    t = np.array([r[:7] for r in tot], dtype=float)
    print(f'MEDIA dejando fuera cada sitio (croma ×{1 - sc:.2f}): ΔE de la mediana {t[:, 0].mean():.1f} → {t[:, 1].mean():.1f} · mejora en '
          f'{int((t[:, 1] < t[:, 0]).sum())}/{len(t)} · contraste relativo {t[:, 2].mean():.3f} → {t[:, 3].mean():.3f} (real {t[:, 4].mean():.3f})'
          f' · croma σ {t[:, 5].mean():.2f} (real {t[:, 6].mean():.2f})')
    K = ajustar(*(np.concatenate([v[k] for v in sub.values()]) for k in range(4)), sc)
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
        c = aplicar(K, ea, u, g, sc)
        me, mr, mc = (np.median(v, 0) for v in (ea, eb, c))
        d0, d1 = (float(np.linalg.norm(srgb_a_lab(v) - srgb_a_lab(mr))) for v in (me, mc))
        L0, L1, Lr = (srgb_a_lab(v)[:, 0] for v in (ea, c, eb))
        k0, k1, kr = (float(L.std() / max(L.mean(), 1)) for L in (L0, L1, Lr))
        lz = lambda v: float(np.median(v @ np.array([0.2126, 0.7152, 0.0722])))  # noqa: E731
        fuera[s] = {'luz': [round(lz(ea) / lz(eb), 3), round(lz(c) / lz(eb), 3)], 'fuente': fr, 'n': int(len(ea)), 'eox': me.round(1).tolist(), 'real': mr.round(1).tolist(), 'revelada': mc.round(1).tolist(),
                    'dE': [round(d0, 2), round(d1, 2)], 'contraste': [round(k0, 3), round(k1, 3), round(kr, 3)]}
        print(f'{s:18s} ({fr}) EOX {str(me.astype(int)):>14s} real {str(mr.astype(int)):>14s} revelada {str(mc.astype(int)):>14s}   '
              f'ΔE {d0:5.1f} → {d1:5.1f}   luz/real {fuera[s]["luz"][0]:.2f} → {fuera[s]["luz"][1]:.2f}   contraste {k0:.3f} → {k1:.3f} (real {kr:.3f})')
    if 'json' in opt:
        Path(opt["json"]).write_text(encoding="utf-8", data=json.dumps({
            'fuente': fuente, 'clases': clases, 'sitios': list(datos), 'zr': ZR, 'sigma': SIGMA_R, 'desplazamiento': DESPL,
            'grupos': {n: list(v) for n, v in GRUPOS.items()}, 'K': {n: np.round(Kg, 5).tolist() for n, Kg in zip(GRUPOS, K)},
            'encoge_croma': sc,
            'loo': {'dE_mediana': [round(float(t[:, 0].mean()), 2), round(float(t[:, 1].mean()), 2)],
                    'mejora': int((t[:, 1] < t[:, 0]).sum()), 'n': len(t),
                    'contraste': [round(float(t[:, 2].mean()), 3), round(float(t[:, 3].mean()), 3), round(float(t[:, 4].mean()), 3)],
                    'croma': [round(float(t[:, 5].mean()), 2), round(float(t[:, 6].mean()), 2)],
                    'por_sitio': {r[7]: {'eox': r[8].round(1).tolist(), 'real': r[9].round(1).tolist(), 'revelada': r[10].round(1).tolist(),
                                         'dE': [round(r[0], 2), round(r[1], 2)]} for r in tot}},
            'fuera': fuera}, indent=1))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
