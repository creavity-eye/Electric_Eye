#!/usr/bin/env python3
"""Telemetría de imagen de llamas de cohete (queja del usuario 13-11: «las llamas todavía no están hechas; todo muy
cuadrado; usa telemetría para medir eso»).

Mide sobre fotogramas (fotos de referentes reales o fotogramas nuestros) la llama incandescente:

  mascara     píxeles de llama: luminancia alta (umbral adaptativo entre el fondo y el máximo) y croma cálido o núcleo
              casi blanco; la mayor componente que contiene el máximo (o la que cae dentro de --roi).
  perfil      color a lo largo del eje (eje principal de la máscara; la tobera es el extremo más brillante): 8 tramos con
              RGB medio, luminancia y temperatura de color aproximada (McCamy sobre xy de sRGB lineal). Indicadores:
              nucleo_blanco  fracción de píxeles casi blancos (Y' ≥ 0,9 y saturación ≤ 0,22) en el primer 30 % del eje.
              caida_cct      correlación de Spearman entre posición y CCT (negativa: se enfría hacia la cola).
              calido_cola    (R−B)/(R+G+B) medio del último 40 % (naranja/amarillo frente a blanco o gris).
  borde       irregularidad del contorno, con la llama remuestreada a 160 px de largo (independiente de la resolución):
              rugosidad      perímetro / perímetro de la envolvente convexa (cono liso ≈ 1,0–1,1).
              solidez        área / área convexa.
              temblor        desviación del borde lateral respecto de su versión suavizada (ventana 25 % del largo),
                             relativa al ancho medio: un cono geométrico ≈ 0; una llama real de 0,03 en adelante.
              rectos         fracción del contorno en tramos rectos largos (≥ 12 % del largo con desvío < 1,2 px).
                             Se informa pero NO se juzga: la columna de 33 Raptor al nivel del mar es recta (0,64–0,97).
  halo        caída del resplandor fuera de la máscara, perpendicular al eje: distancia (en anchos de llama) a la que el
              exceso de luminancia sobre el fondo baja al 50 % y al 10 %.
  derrame     luz derramada: calidez y luminancia de lo que rodea la llama (anillo 0,3–1,5 anchos, sin la máscara)
              frente a lo lejano (anillo 3–6 anchos). derrame_calor = calidez cerca − calidez lejos.
  parpadeo    (con varias imágenes de una misma toma, --serie): coeficiente de variación del área y del flujo luminoso,
              1 − IoU medio entre máscaras consecutivas (centradas) y frecuencia dominante si se da --fps.

Uso:
  python3 execution/medir_llama.py img.jpg [img2.jpg …] [--roi x0,y0,x1,y1] [--json salida.json]
  python3 execution/medir_llama.py --serie f001.png f002.png … [--fps 24] [--roi …]
  python3 execution/medir_llama.py --referentes referencias/llamas/referentes.json   (mide la tabla de referentes)
--roi va en fracciones del cuadro (0–1). Sale con código 0; los umbrales (UMBRALES, juzgar()) los aplican
scripts/prueba-llama-natural.mjs y execution/juez_extra/llama.py.
"""
import json
import math
import sys

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import ConvexHull


def srgb_a_lineal(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def cargar(ruta, roi=None):
    im = Image.open(ruta).convert('RGB')
    a = np.asarray(im).astype(np.float32) / 255.0
    if roi:
        h, w, _ = a.shape
        x0, y0, x1, y1 = roi
        a = a[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)]
    return a


def cct_de(rgb):
    """Temperatura de color correlacionada aproximada (McCamy) de un color sRGB medio (0–1)."""
    lin = srgb_a_lineal(np.clip(np.asarray(rgb, dtype=np.float64), 0, 1))
    m = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    X, Y, Z = m @ lin
    s = X + Y + Z
    if s <= 1e-6:
        return float('nan')
    x, y = X / s, Y / s
    n = (x - 0.3320) / (0.1858 - y) if abs(0.1858 - y) > 1e-6 else 0
    return float(449 * n ** 3 + 3525 * n ** 2 + 6823.3 * n + 5520.33)


def mascara_llama(a, umbral=None):
    """Máscara de llama: brillante (umbral adaptativo) y cálida o casi blanca; mayor componente con el máximo."""
    Y = a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    mx = a.max(axis=2)
    mn = a.min(axis=2)
    sat = (mx - mn) / np.maximum(mx, 1e-4)
    calido = (a[..., 0] - a[..., 2]) / np.maximum(a.sum(axis=2), 1e-4)
    fondo = float(np.median(Y))
    pico = float(np.percentile(Y, 99.9))
    if umbral is None:
        umbral = max(0.42, fondo + 0.55 * (pico - fondo))
    m = (Y >= umbral) & ((calido >= 0.06) | ((Y >= 0.86) & (sat <= 0.3)))
    m = ndimage.binary_opening(m, iterations=1)
    lab, n = ndimage.label(m)
    if n == 0:
        return None, Y, umbral
    # La componente con más luz total (núcleo + llama), no la más grande: una nube iluminada puede ser mayor.
    flujo = ndimage.sum(Y, lab, index=np.arange(1, n + 1))
    area = ndimage.sum(np.ones_like(Y), lab, index=np.arange(1, n + 1))
    puntos = flujo * np.minimum(1.0, area / 30.0)
    k = int(np.argmax(puntos)) + 1
    mk = lab == k
    mk = ndimage.binary_fill_holes(mk)
    return mk, Y, umbral


def eje_principal(mask, Y):
    ys, xs = np.nonzero(mask)
    w = Y[ys, xs] + 1e-3
    cx, cy = np.average(xs, weights=w), np.average(ys, weights=w)
    P = np.stack([xs - cx, ys - cy])
    C = (P * w) @ P.T / w.sum()
    val, vec = np.linalg.eigh(C)
    d = vec[:, 1]
    s = d[0] * (xs - cx) + d[1] * (ys - cy)
    t = -d[1] * (xs - cx) + d[0] * (ys - cy)
    # La tobera es el extremo más brillante: el 15 % de cada punta.
    lo, hi = np.percentile(s, 2), np.percentile(s, 98)
    L = hi - lo
    b_lo = Y[ys[s < lo + 0.15 * L], xs[s < lo + 0.15 * L]].mean() if np.any(s < lo + 0.15 * L) else 0
    b_hi = Y[ys[s > hi - 0.15 * L], xs[s > hi - 0.15 * L]].mean() if np.any(s > hi - 0.15 * L) else 0
    if b_hi > b_lo:
        d = -d
        s = -s
        t = -t
        lo, hi = -hi, -lo
    return (cx, cy), d, s, t, lo, hi


def medir_borde(mask, d, centro, largo):
    """Rugosidad del contorno con la llama remuestreada a 160 px de largo (gira la máscara para alinear el eje)."""
    ang = math.degrees(math.atan2(d[1], d[0]))
    ys, xs = np.nonzero(mask)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    pad = 4
    sub = np.zeros((y1 - y0 + 2 * pad, x1 - x0 + 2 * pad), np.float32)
    sub[pad:-pad, pad:-pad] = mask[y0:y1, x0:x1]
    rot = ndimage.rotate(sub, ang, reshape=True, order=1) > 0.5
    ys, xs = np.nonzero(rot)
    if len(xs) < 20:
        return None
    rot = rot[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    esc = 160.0 / max(1, rot.shape[1])
    if esc != 1:
        rot = ndimage.zoom(rot.astype(np.float32), esc, order=1) > 0.5
    rot = ndimage.binary_fill_holes(rot)
    lab, n = ndimage.label(rot)
    if n > 1:
        rot = lab == (1 + int(np.argmax(ndimage.sum(rot, lab, index=np.arange(1, n + 1)))))
    borde = rot & ~ndimage.binary_erosion(rot)
    by, bx = np.nonzero(borde)
    if len(bx) < 10:
        return None
    # Perímetro: píxeles del borde con pasos diagonales a √2 (aprox. de Freeman), contra el de la envolvente convexa.
    n_borde = len(bx)
    pts = np.stack([bx, by], 1).astype(np.float64)
    try:
        hull = ConvexHull(pts)
        per_conv = hull.area
        area_conv = hull.volume
    except Exception:
        return None
    per = n_borde * 0.948  # factor medio de un contorno digital 8-conexo frente al euclídeo
    area = float(rot.sum())
    # Bordes laterales: para cada columna (posición en el eje), el primer y el último píxel.
    H, W = rot.shape
    sup, inf = np.full(W, np.nan), np.full(W, np.nan)
    for x in range(W):
        c = np.nonzero(rot[:, x])[0]
        if len(c):
            sup[x], inf[x] = c[0], c[-1]
    ancho = inf - sup + 1
    ok = np.isfinite(sup)
    # Solo el tramo central (10–90 %): las puntas cambian de dirección y no son «borde».
    sel = np.zeros(W, bool)
    sel[int(0.1 * W):int(0.9 * W)] = True
    sel &= ok
    temblor = 0.0
    rectos = 0.0
    if sel.sum() > 20:
        ventana = max(5, int(0.25 * W)) | 1
        for e in (sup, inf):
            ee = np.where(ok, e, np.nanmean(e[ok]))
            suave = ndimage.uniform_filter1d(ee, ventana, mode='nearest')
            temblor += float(np.std((ee - suave)[sel])) / 2
            # Tramos rectos: ventanas de 12 % del largo donde una recta ajusta con desvío < 1,2 px.
            L = max(6, int(0.12 * W))
            xs_ = np.nonzero(sel)[0]
            n_rect, n_tot = 0, 0
            for i in range(xs_[0], xs_[-1] - L, max(2, L // 3)):
                seg = ee[i:i + L]
                xx = np.arange(L)
                p = np.polyfit(xx, seg, 1)
                n_tot += 1
                if np.max(np.abs(np.polyval(p, xx) - seg)) < 1.2:
                    n_rect += 1
            rectos += (n_rect / max(1, n_tot)) / 2
        temblor /= max(1.0, float(np.nanmean(ancho[sel])))
    return {'rugosidad': round(per / per_conv, 3), 'solidez': round(area / area_conv, 3), 'temblor': round(temblor, 4),
            'rectos': round(rectos, 3), 'aspecto': round(W / max(1.0, float(np.nanmean(ancho[ok]))), 2)}


def medir(a, roi_mask=None):
    mask, Y, umbral = mascara_llama(a)
    if mask is None or mask.sum() < 25:
        return {'llama': False}
    centro, d, s, t, lo, hi = eje_principal(mask, Y)
    ys, xs = np.nonzero(mask)
    L = hi - lo
    anchoMedio = float(mask.sum()) / max(L, 1)
    # Perfil axial: 8 tramos.
    perfil = []
    nb = 8
    for i in range(nb):
        a0, a1 = lo + L * i / nb, lo + L * (i + 1) / nb
        sel = (s >= a0) & (s < a1)
        if sel.sum() < 3:
            perfil.append(None)
            continue
        rgb = a[ys[sel], xs[sel]].mean(axis=0)
        perfil.append({'pos': round((i + 0.5) / nb, 3), 'rgb': [round(float(c) * 255) for c in rgb],
                       'Y': round(float(Y[ys[sel], xs[sel]].mean()), 3), 'cct': round(cct_de(rgb))})
    pv = [p for p in perfil if p]
    # Núcleo casi blanco cerca de la tobera.
    cerca = s < lo + 0.3 * L
    px = a[ys[cerca], xs[cerca]]
    mxv, mnv = px.max(axis=1), px.min(axis=1)
    blanco = float(np.mean((px @ np.array([0.2126, 0.7152, 0.0722]) >= 0.9) & ((mxv - mnv) / np.maximum(mxv, 1e-4) <= 0.22))) if len(px) else 0
    cola = s > lo + 0.6 * L
    pc = a[ys[cola], xs[cola]]
    calido_cola = float(((pc[:, 0] - pc[:, 2]) / np.maximum(pc.sum(axis=1), 1e-4)).mean()) if len(pc) else 0
    ccts = [p['cct'] for p in pv if math.isfinite(p['cct'])]
    if len(ccts) >= 4:
        r1 = np.argsort(np.argsort(np.arange(len(ccts))))
        r2 = np.argsort(np.argsort(ccts))
        caida = float(np.corrcoef(r1, r2)[0, 1])
    else:
        caida = 0.0
    borde = medir_borde(mask, d, centro, L)
    # Halo y derrame: distancia al borde de la máscara (en píxeles), normalizada por el ancho medio.
    dist = ndimage.distance_transform_edt(~mask) / max(anchoMedio, 1.0)
    lejos = (dist >= 3) & (dist <= 6)
    cercaA = (dist > 0.3) & (dist <= 1.5)
    if lejos.sum() < 20:
        lejos = dist >= np.percentile(dist[dist > 0], 80)
    fondo = float(np.median(Y[lejos]))
    exceso_borde = float(np.median(Y[(dist > 0) & (dist <= 0.12)])) - fondo
    halo50 = halo10 = float('nan')
    if exceso_borde > 0.02:
        for r in np.arange(0.05, 6.0, 0.05):
            anillo = (dist > r) & (dist <= r + 0.05)
            if anillo.sum() < 5:
                continue
            e = (float(np.median(Y[anillo])) - fondo) / exceso_borde
            if math.isnan(halo50) and e <= 0.5:
                halo50 = r
            if e <= 0.1:
                halo10 = r
                break
    cal = (a[..., 0] - a[..., 2]) / np.maximum(a.sum(axis=2), 1e-4)
    derrame = {'calor_cerca': round(float(cal[cercaA].mean()), 4) if cercaA.any() else None,
               'calor_lejos': round(float(cal[lejos].mean()), 4) if lejos.any() else None,
               'luz_cerca': round(float(Y[cercaA].mean()), 4) if cercaA.any() else None,
               'luz_lejos': round(float(Y[lejos].mean()), 4) if lejos.any() else None}
    if derrame['calor_cerca'] is not None and derrame['calor_lejos'] is not None:
        derrame['derrame_calor'] = round(derrame['calor_cerca'] - derrame['calor_lejos'], 4)
        derrame['derrame_luz'] = round(derrame['luz_cerca'] - derrame['luz_lejos'], 4)
    return {'llama': True, 'umbral': round(umbral, 3), 'area_px': int(mask.sum()), 'largo_px': round(float(L), 1),
            'ancho_px': round(anchoMedio, 1), 'nucleo_blanco': round(blanco, 3), 'caida_cct': round(caida, 3),
            'calido_cola': round(calido_cola, 4), 'perfil': perfil, 'borde': borde,
            'halo': {'d50': None if math.isnan(halo50) else round(halo50, 2), 'd10': None if math.isnan(halo10) else round(halo10, 2),
                     'exceso_borde': round(exceso_borde, 3)},
            'derrame': derrame, '_mask': mask, '_Y': Y}


def medir_serie(rutas, roi=None, fps=None):
    """Parpadeo de una toma: área, flujo y forma entre fotogramas consecutivos."""
    areas, flujos, mascaras = [], [], []
    for r in rutas:
        a = cargar(r, roi)
        m = medir(a)
        if not m.get('llama'):
            continue
        areas.append(m['area_px'])
        flujos.append(float(m['_Y'][m['_mask']].sum()))
        ys, xs = np.nonzero(m['_mask'])
        cy, cx = int(ys.mean()), int(xs.mean())
        mascaras.append(np.roll(np.roll(m['_mask'], m['_mask'].shape[0] // 2 - cy, 0), m['_mask'].shape[1] // 2 - cx, 1))
    if len(areas) < 3:
        return {'parpadeo': None, 'n': len(areas)}
    areas, flujos = np.array(areas, float), np.array(flujos, float)
    # Tendencia lenta (la llama crece o se aleja): se quita con una recta para medir solo el temblor.
    def cv(v):
        x = np.arange(len(v))
        p = np.polyfit(x, v, 1)
        return float(np.std(v - np.polyval(p, x)) / max(np.mean(v), 1e-6))
    ious = []
    for m1, m2 in zip(mascaras, mascaras[1:]):
        if m1.shape != m2.shape:
            continue
        inter = np.logical_and(m1, m2).sum()
        uni = np.logical_or(m1, m2).sum()
        ious.append(inter / max(uni, 1))
    out = {'n': len(areas), 'cv_area': round(cv(areas), 4), 'cv_flujo': round(cv(flujos), 4),
           'cambio_forma': round(1 - float(np.mean(ious)), 4) if ious else None}
    if fps:
        f = flujos - np.polyval(np.polyfit(np.arange(len(flujos)), flujos, 1), np.arange(len(flujos)))
        esp = np.abs(np.fft.rfft(f * np.hanning(len(f))))
        fr = np.fft.rfftfreq(len(f), 1 / fps)
        if len(esp) > 2:
            out['frecuencia_hz'] = round(float(fr[1 + int(np.argmax(esp[1:]))]), 2)
    return out


# Rango real medido en los referentes (referencias/llamas/referentes.json; FUENTES.md), 13-11-2026:
#   temblor del borde 0,032–0,094 · núcleo casi blanco 0,09–0,99 · Spearman CCT −1,0…+0,07 · 1−IoU entre fotogramas
#   0,10–0,21 · CV del flujo luminoso 0,023–0,27. «rectos» y «rugosidad» no separan: la columna de 33 Raptor al nivel del
#   mar SÍ tiene bordes rectos (despegue IFT-5: rectos 0,64–0,97); se informan, no se juzgan.
UMBRALES = {
    'temblor_min': 0.025,     # borde con temblor (referentes ≥ 0,032)
    'nucleo_blanco_min': 0.08,  # núcleo casi blanco junto a la tobera (referentes ≥ 0,09; la captura, tapada por la nube)
    'nucleo_blanco_fase_min': 0.3,  # con la fase conocida y la tobera a la vista (referentes 0,61–0,99)
    'caida_cct_max': 0.1,     # se enfría (o no se calienta) hacia la cola (referentes ≤ 0,07)
    'cv_flujo_min': 0.015,    # parpadeo de la luz (referentes ≥ 0,023)
    'cambio_forma_min': 0.05,  # la forma cambia entre fotogramas a 24–30 fps (referentes ≥ 0,096)
}


def juzgar(m, serie=None, u=UMBRALES, fase=None):
    """Lista de defectos de una medida (vacía = pasa). Con la fase (despegue, ascenso, separacion, vuelta, aterrizaje) el
    núcleo blanco se exige como en los referentes con la tobera a la vista; «captura» (llama entre la nube) o sin fase,
    el mínimo general."""
    fallos = []
    if not m.get('llama'):
        return ['sin llama visible']
    b = m.get('borde') or {}
    if b.get('temblor', 0) < u['temblor_min']:
        fallos.append(f"borde liso (temblor {b.get('temblor', 0):.3f} < {u['temblor_min']})")
    nmin = u['nucleo_blanco_fase_min'] if fase and fase != 'captura' else u['nucleo_blanco_min']
    if m['nucleo_blanco'] < nmin:
        fallos.append(f"sin núcleo incandescente casi blanco ({m['nucleo_blanco']:.2f} < {nmin})")
    if m['caida_cct'] > u['caida_cct_max']:
        fallos.append(f"no se enfría hacia la cola (Spearman CCT {m['caida_cct']:.2f} > {u['caida_cct_max']})")
    if serie and serie.get('cv_flujo') is not None:
        if serie['cv_flujo'] < u['cv_flujo_min']:
            fallos.append(f"luz sin parpadeo (CV {serie['cv_flujo']:.3f} < {u['cv_flujo_min']})")
        if serie.get('cambio_forma') is not None and serie['cambio_forma'] < u['cambio_forma_min']:
            fallos.append(f"forma congelada entre fotogramas (1−IoU {serie['cambio_forma']:.3f} < {u['cambio_forma_min']})")
    return fallos


def limpio(m):
    return {k: v for k, v in m.items() if not k.startswith('_')}


def main(argv):
    roi = None
    fps = None
    salida = None
    if '--roi' in argv:
        i = argv.index('--roi')
        roi = [float(x) for x in argv[i + 1].split(',')]
        del argv[i:i + 2]
    if '--fps' in argv:
        i = argv.index('--fps')
        fps = float(argv[i + 1])
        del argv[i:i + 2]
    if '--json' in argv:
        i = argv.index('--json')
        salida = argv[i + 1]
        del argv[i:i + 2]
    res = {}
    if argv and argv[0] == '--referentes':
        import os
        tabla = json.load(open(argv[1]))
        base = os.path.dirname(argv[1])
        for r in tabla['referentes']:
            rutas = [os.path.join(base, x) for x in (r['serie'] if 'serie' in r else [r['archivo']])]
            m = limpio(medir(cargar(rutas[0], r.get('roi'))))
            s = medir_serie(rutas, r.get('roi'), r.get('fps')) if len(rutas) > 2 else None
            res[r['id']] = {'medida': m, 'serie': s, 'fallos': juzgar(m, s, fase=r.get('fase'))}
            print(r['id'], 'OK' if not res[r['id']]['fallos'] else 'FALLA: ' + '; '.join(res[r['id']]['fallos']))
    elif argv and argv[0] == '--serie':
        s = medir_serie(argv[1:], roi, fps)
        m = limpio(medir(cargar(argv[1], roi)))
        res = {'medida': m, 'serie': s, 'fallos': juzgar(m, s)}
        print(json.dumps(res, ensure_ascii=False))
    else:
        for r in argv:
            m = limpio(medir(cargar(r, roi)))
            res[r] = {'medida': m, 'fallos': juzgar(m)}
            print(r, json.dumps(m, ensure_ascii=False))
    if salida:
        json.dump(res, open(salida, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
