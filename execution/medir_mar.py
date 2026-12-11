#!/usr/bin/env python3
"""Medidor del mar (13-11, «mar claro»): color y textura del agua de un fotograma o de un referente real (foto aérea,
Sentinel-2), con las MISMAS cifras para los dos, para comparar lado a lado (regla 10: juez absoluto).

Color (máscara de agua de execution/critico_video.py, o el cuadro/caja entero con --todo):
  rgb       mediana por canal (0–255)        lum  luminancia Rec. 709 mediana (0–1)
  rb, gb    R/B y G/B de las medias          sat  saturación (máx−mín)/máx de la mediana
Textura (en la caja de agua, paso alto de la luminancia):
  fino      contraste fino relativo: desviación del paso alto (σ 1–8 px) / luz media. Mar «blando» o liso: bajo
  pendiente pendiente log-log del espectro radial de potencia entre 3 y 40 px de periodo (agua real: −1,5…−3,3;
            borrón de foto ampliada: < −3,5, todo en las frecuencias bajas; ruido de grano: > −1)
  pico      prominencia del mayor pico del espectro radial frente a su vecindad (trama repetida: alto; mar real ≤ ~2,5)
  trama     periodicidad del detector de baches (execution/detector_bache.py, autocorrelación; malo > 0,3)
  destellos fracción de píxeles por encima de mediana + 6·MAD (destellos de sol del oleaje, cola de Cox–Munk)
  asim      asimetría (skewness) de la luminancia: los destellos dan cola clara (> 0)

Uso: python3 execution/medir_mar.py img.jpg [...] [--todo] [--caja=x0,y0,x1,y1 (fracciones)] [--json]
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from critico_video import mascara_agua, gris  # noqa: E402
from detector_bache import periodicidad  # noqa: E402


def espectro_radial(c):
    c = c - c.mean()
    h, w = c.shape
    win = np.outer(np.hanning(h), np.hanning(w))
    F = np.abs(np.fft.fftshift(np.fft.fft2(c * win))) ** 2
    fy, fx = np.meshgrid(np.fft.fftshift(np.fft.fftfreq(h)), np.fft.fftshift(np.fft.fftfreq(w)), indexing='ij')
    r = np.hypot(fx, fy)
    bordes = np.geomspace(1 / 60, 0.45, 28)
    f, p = [], []
    for a, b in zip(bordes[:-1], bordes[1:]):
        s = (r >= a) & (r < b)
        if s.sum() >= 4:
            f.append(np.sqrt(a * b))
            p.append(F[s].mean())
    return np.array(f), np.array(p)


def caja_agua(agua):
    """Rectángulo más grande (aprox.) todo agua: se busca en una rejilla de 8×8 celdas con ≥ 97 % de agua."""
    H, W = agua.shape
    n = 8
    ch, cw = H // n, W // n
    ok = np.array([[agua[j * ch:(j + 1) * ch, i * cw:(i + 1) * cw].mean() >= 0.97 for i in range(n)] for j in range(n)])
    mejor = None
    for j0 in range(n):
        for i0 in range(n):
            for j1 in range(j0, n):
                for i1 in range(i0, n):
                    if ok[j0:j1 + 1, i0:i1 + 1].all():
                        a = (j1 - j0 + 1) * (i1 - i0 + 1)
                        if not mejor or a > mejor[0]:
                            mejor = (a, j0 * ch, (j1 + 1) * ch, i0 * cw, (i1 + 1) * cw)
    return mejor[1:] if mejor else None


def medir(ruta, todo=False, caja=None, cajas=(), k=1.0):
    """`cajas` (textos y sujetos 3D de fotos.json, en px de `anchoCajas`; `k` = ancho de la imagen / anchoCajas) se quitan
    de la máscara de agua como en el crítico (solo sin `caja`: el recorte movería sus coordenadas)."""
    from scipy import ndimage, stats
    im = Image.open(ruta).convert('RGB')
    a = np.asarray(im, dtype=np.float32) / 255
    # Trama en TODO el cuadro (las baldosas se ven mejor en la parte inclinada, lejos del centro).
    trama_cuadro = periodicidad(str(ruta))
    if caja:
        H, W = a.shape[:2]
        x0, y0, x1, y1 = caja
        a = a[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)]
    H, W = a.shape[:2]
    agua = np.ones((H, W), bool) if todo else mascara_agua(a, () if caja else cajas, k)
    r = {'archivo': Path(ruta).name, 'frac': round(float(agua.mean()), 3), 'trama_cuadro': trama_cuadro}
    if agua.mean() < 0.05:
        return r
    px = a[agua]
    med = np.median(px, 0)
    mean = px.mean(0)
    l = gris(a)
    r.update(rgb=[int(round(v * 255)) for v in med], lum=round(float(np.median(l[agua])), 3),
             rb=round(float(mean[0] / max(mean[2], 1e-3)), 3), gb=round(float(mean[1] / max(mean[2], 1e-3)), 3),
             sat=round(float((med.max() - med.min()) / max(med.max(), 1e-3)), 3))
    # Mitad OSCURA del agua (11-12): el color del agua se juzga donde no la tapa la bruma de la lejanía (como el MAR del
    # crítico desde el 13-11). En oblicuo el mar lejano lleva el aire de decenas de km (R/B 0,92–0,97, sat 0,04–0,08 en
    # 9:16 t37 del reel Necoclí → ISS, como el aire lejano de AI Telly) y el cercano su color (R/B 0,72, sat 0,27).
    osc = agua & (l <= np.median(l[agua]))
    po = a[osc]
    mo = np.median(po, 0)
    r.update(sat_osc=round(float((mo.max() - mo.min()) / max(mo.max(), 1e-3)), 3),
             rb_osc=round(float(po[:, 0].mean() / max(po[:, 2].mean(), 1e-3)), 3))
    # Textura en el rectángulo de agua más grande.
    bx = (0, H, 0, W) if todo else caja_agua(agua)
    if not bx or (bx[1] - bx[0]) < 64 or (bx[3] - bx[2]) < 64:
        return r
    c = l[bx[0]:bx[1], bx[2]:bx[3]].astype(np.float64)
    hp = ndimage.gaussian_filter(c, 1.0) - ndimage.gaussian_filter(c, 8.0)
    r['fino'] = round(float(hp.std() / max(c.mean(), 1e-3)), 4)
    f, p = espectro_radial(c)
    sel = (f >= 1 / 40) & (f <= 1 / 3)
    if sel.sum() >= 4:
        r['pendiente'] = round(float(np.polyfit(np.log(f[sel]), np.log(p[sel] + 1e-12), 1)[0]), 2)
        lp = np.log(p + 1e-12)
        res = lp - np.convolve(np.pad(lp, 2, mode='edge'), np.ones(5) / 5, mode='valid')
        r['pico'] = round(float(np.exp(res[sel].max())), 2)
    mad = np.median(np.abs(c - np.median(c))) + 1e-4
    r['destellos'] = round(float((c > np.median(c) + 6 * mad).mean()), 4)
    r['asim'] = round(float(stats.skew(c.ravel())), 2)
    # Trama: periodicidad del detector sobre el recorte (como imagen temporal).
    tmp = Path('/tmp') if not Path('.tmp').exists() else Path('.tmp')
    t = tmp / f'_medir_mar_{abs(hash(str(ruta))) % 10**8}.png'
    Image.fromarray((np.clip(a[bx[0]:bx[1], bx[2]:bx[3]], 0, 1) * 255).astype(np.uint8)).save(t)
    try:
        # Coherente (29-11): en la caja de agua cuenta el dibujo que se repite, no los picos casuales entre nubes sueltas.
        r['trama'] = periodicidad(str(t), coherente=True)
        r['trama_suelta'] = periodicidad(str(t))
    finally:
        t.unlink(missing_ok=True)
    return r


# Criterios por tipo de agua (13-11), medidos en la banda central del cuadro (sin el desenfoque de lente). Referentes:
#   mar claro (Mediterráneo, Marsella): ortofoto IGN z15–16 RGB (15–16, 31–33, 49–51) · R/B 0,30–0,31 · sat 0,69 · fino
#   0,015 · pendiente −1,35…−2,0; Sentinel-2 cloudless z9–z15 (8–24, 23–44, 46–77) · R/B 0,17–0,31 · sat 0,69–0,83.
#   El «antes» (12-11) daba R/B 0,62–0,74 y sat 0,32–0,42 (azul pizarra) y, de cerca, trama 0,23 y pendiente −3,4…−3,7.
#   agua turbia (golfo de Urabá): Sentinel-2 (35–45, 57–64, 63–65) · R/B 0,60–0,70 · luz 0,21–0,24; el «antes» daba
#   trama 0,46 a z15 (baldosas del normal map).
CRITERIOS = {
    'claro': {'rb': (None, 0.45), 'sat': (0.50, None), 'lum': (0.09, 0.26)},
    'turbio': {'rb': (0.50, 0.85), 'gb': (0.85, 1.15), 'lum': (0.18, 0.33)},
    # De cerca (z14–16): textura de foto aérea, sin trama ni borrón. Trama ≤ 0,18, el umbral de las fotos reales (13-11,
    # «mar cerca»: Marsella z15 daba 0,275 con un periodo fijo de 28 px en horizontal = los bloques de 8 px del JPEG de la
    # foto z14 ampliada ×3,75 que asomaban al 12 % bajo el cuerpo del agua; la prueba se había relajado a 0,30).
    'cerca': {'trama_cuadro': (None, 0.18), 'pendiente': (-3.0, -0.8), 'fino': (0.006, 0.06)},
}


def _registrar(tref, tr, escalas=np.arange(0.30, 1.001, 0.03), paso=16):
    """Encaje del fotograma (máscara de tierra tr, 16:9) en el referente cuadrado (máscara tref): fracción del ancho del
    referente que cubre el fotograma y su centro, por máxima coincidencia de tierra/agua a baja resolución. Hace falta
    porque el mosaico del referente son 4×4 teselas enteras (el punto no cae en su centro) y la escala del fotograma
    depende de la densidad de píxeles del render."""
    L = tref.shape[0]
    best = None
    for s in escalas:
        w = int(L * s); h = int(w * 9 / 16)
        for cx in range(w // 2, L - w // 2 + 1, paso):
            for cy in range(h // 2, L - h // 2 + 1, paso):
                x0, y0 = cx - w // 2, cy - h // 2
                c = np.asarray(Image.fromarray(tref[y0:y0 + h, x0:x0 + w].astype(np.uint8) * 255).resize(tr.shape[::-1]), np.float32) > 127
                sc = float((c == tr).mean())
                if not best or sc > best[0]:
                    best = (sc, x0, y0, w, h)
    return best


def agua_sobre_tierra(ruta, ref, margen=12, encaje=None):
    """Agua pintada sobre tierra (13-11, «mar cerca», calanques de Marsella: el cabo de Morgiou salía cubierto de agua
    azul en escalones de la celda de GEBCO). La tierra la dice el referente real del MISMO sitio (mosaico cenital de
    execution/referentes_mar.py): todo lo que no es agua oscura en la ortofoto, erosionado `margen` px del fotograma (la
    orilla no cuenta). El fotograma se encaja en el referente (_registrar). Devuelve la fracción de esa tierra que en el
    fotograma tiene color de agua (azul ≥ rojo, verde ≤ 1,25 × azul), la tierra medida (fracción del cuadro) y el encaje."""
    from scipy import ndimage
    a = np.asarray(Image.open(ruta).convert('RGB'), np.float32) / 255
    H, W = a.shape[:2]
    la = gris(a)
    parece_agua = (a[..., 2] >= a[..., 0] * 1.02) & (a[..., 1] <= a[..., 2] * 1.25) & (la > 0.03) & (la < 0.55)
    b = np.asarray(Image.open(ref).convert('RGB'), np.float32) / 255
    lb = gris(b)
    agua_ref = (b[..., 2] >= b[..., 0] * 1.02) & (b[..., 1] <= b[..., 2] * 1.25) & (lb < 0.30)
    agua_ref = ndimage.binary_closing(ndimage.binary_opening(agua_ref, np.ones((3, 3), bool)), np.ones((5, 5), bool))
    peq = np.asarray(Image.fromarray(parece_agua.astype(np.uint8) * 255).resize((240, 135)), np.float32) <= 127
    # El encaje se fija con el fotograma bueno (encaje=(x0, y0, w) en px del referente): con el agua pintada sobre la tierra,
    # el registro automático se va a otra escala y deja de medir lo que dice medir.
    if encaje:
        x0, y0, w = encaje
        h = int(w * 9 / 16)
        c = np.asarray(Image.fromarray((~agua_ref[y0:y0 + h, x0:x0 + w]).astype(np.uint8) * 255).resize((240, 135)), np.float32) > 127
        sc = float((c == peq).mean())
    else:
        sc, x0, y0, w, h = _registrar(~agua_ref, peq)
    t = np.asarray(Image.fromarray((~agua_ref[y0:y0 + h, x0:x0 + w]).astype(np.uint8) * 255).resize((W, H), Image.NEAREST)) > 127
    tierra = ndimage.binary_erosion(t, np.ones((2 * margen + 1, 2 * margen + 1), bool))
    pa = ndimage.binary_opening(parece_agua, np.ones((5, 5), bool))
    return {'agua_en_tierra': round(float(pa[tierra].mean()) if tierra.any() else 0.0, 3),
            'tierra': round(float(tierra.mean()), 3), 'encaje': round(sc, 3), 'escala': round(w / b.shape[1], 2)}


def juzgar(m, tipos):
    fallos = []
    for t in tipos:
        for k, (lo, hi) in CRITERIOS[t].items():
            v = m.get(k)
            if v is None:
                fallos.append(f'{k}: sin medida')
            elif (lo is not None and v < lo) or (hi is not None and v > hi):
                fallos.append(f'{k} {v} fuera de [{lo}, {hi}] ({t})')
    return fallos


if __name__ == '__main__':
    args = [x for x in sys.argv[1:] if not x.startswith('--')]
    todo = '--todo' in sys.argv
    caja = next((tuple(map(float, x.split('=')[1].split(','))) for x in sys.argv if x.startswith('--caja=')), None)
    res = [medir(x, todo, caja) for x in args]
    if '--json' in sys.argv:
        print(json.dumps(res, ensure_ascii=False))
    else:
        for m in res:
            print(' · '.join(f'{k} {v}' for k, v in m.items()))
