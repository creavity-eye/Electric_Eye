#!/usr/bin/env python3
"""Crítico de vídeo (regla dura 11): mide la carpeta que deja scripts/qa/critico-video.mjs (fotogramas + fotos.json) como
lo vería un espectador, no fotograma a fotograma: cortes y duración de planos, cuadros vacíos, saltos de escala del
sujeto dentro de un plano, penacho desmesurado, choques/saturación de texto y tierra QUEMADA (color ácido, relieve en
rayas, luces recortadas; medir_quemado frente a los planos aéreos de AI Telly). Escribe informe.md y hoja.jpg (hallazgos
en rojo) en la carpeta. Sale con 1 si hay hallazgos altos.
Umbrales (12-11): referentes AI Telly (docs/referencias/ANALISIS-AI-TELLY.md: plano mediano ~4 s, ≤ 2–3 bloques de
texto) y transmisiones de SpaceX (el cohete crece en pantalla solo por la cámara, de forma continua)."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from genero_estilo import genero_de  # noqa: E402

CORTE = 0.16          # diferencia media (0–1) entre fotogramas a 64×36 por encima de la cual hay cambio de plano
PLANO_MIN = 1.5       # s: un plano más corto es un corte feo (salto)
VACIO = 0.55          # fracción del cuadro negra y lisa
SALTO_ESCALA = 2.5    # × de área del sujeto brillante entre dos fotogramas del mismo plano
PENACHO_MAX = 0.22    # fracción del cuadro con penacho/llama
TEXTOS_MAX = 4        # bloques de texto a la vez
# Color (crítico del usuario 12-11: «se ve quemada, ultrabrillante, no se distingue el cohete»): saturación media HSV
# (max−min)/max; 551 fotogramas de AI Telly: mediana 0,257, p75 0,401, p90 0,577. El reel de main daba mediana 0,458.
SAT_FOTO = 0.55       # un fotograma por encima: color quemado
SAT_VIDEO = 0.40      # mediana del vídeo por encima: todo el vídeo saturado
CONTRASTE_SUJETO = 0.10  # diferencia de luminancia del cohete/penacho con su entorno inmediato
# Mar (queja del usuario 12-11: «el mar, ya llevas 2 días con el mar y nada»; reel Necoclí → ISS t = 26–29 s: golfo casi
# negro y pardo con un rectángulo claro de teselas). Referentes medidos (misma luminancia gris() que aquí): Sentinel-2 sin
# nubes del golfo de Urabá (EOX s2cloudless) 0,24; mar abierto de AI Telly (f_0520) 0,20; el render malo daba 0,15–0,17
# con la tierra del mismo cuadro a 0,30–0,40.
MAR_FRACCION = 0.10   # el agua tiene que ocupar al menos esto del cuadro para juzgarla
MAR_LUM_MIN = 0.18    # mediana de luminancia del agua por debajo (con la tierra iluminada): mar casi negro (malo 0,15–0,175)
MAR_TIERRA_LIT = 0.24 # mediana de la tierra a partir de la cual el cuadro es «de día» (de noche el mar oscuro es real)
MAR_TURBIO_RB = 0.55  # R/B del agua por encima: verde pardo turbio. El océano hondo SÍ es azul marino oscuro en satélite
                      # (lámina regional sana del Caribe: lum 0,14, R/B 0,45; AI Telly 0,20, R/B 0,44): no es fallo.
MAR_RECTA = 0.14      # borde recto (±10° de horizontal/vertical) dentro del agua más largo que esto del lado del cuadro
MAR_SALTO = 0.025     # salto de luminancia mínimo a los dos lados de ese borde (costura de teselas de otro brillo)
# QUEMADO (queja del usuario 12-11, t27–27,5 del reel Necoclí → ISS: «los colores, está quemado esto, muy quemado… que
# siempre se vea cálido, armónico»): tierra amarillo-verde ácida, crestas en rayas claras/oscuras duras y el pueblo en
# crema. Se mide SOLO la tierra (sin agua, cielo ni acero claro; medir_quemado) a 640×360 y se compara con los 11 planos
# aéreos de paisaje de AI Telly con tierra (docs/referencias/ai-telly f_0011–0013, 0186–0187, 0206–0210, 0469):
#   saturación mediana de la tierra 0,22–0,40 (mediana 0,27) · croma (máx−mín) mediana de los amarillo-verdes 0,055–0,19
#   (mediana 0,082) · relieve: desviación del paso-banda de luminancia (σ 0,8 − σ 4 px) 0,023–0,060 (mediana 0,049)
#   · luces recortadas en tierra (algún canal ≥ 250 y L > 0,85) ≤ 1,3 %.
# Antes (main b2f1e05e, t8–31) el reel daba 0,34–0,40 · 0,13–0,19 · 0,056–0,075. Ninguna medida sola separa (la loma
# dorada a contraluz de AI Telly, f_0469, tiene la croma 0,19; la selva, f_0186, la saturación 0,40), así que el índice es
# la media de las tres razones frente a la mediana de AI Telly: AI Telly 0,83–1,14 y 1,39 en f_0469 (mediana 1,04); el
# reel de antes 1,36–1,77 (t27: 1,77) y después del arreglo de color (wip/color-calido) 0,94–1,11. Un fotograma por encima
# de 1,42 es alto; el vídeo entero, mediana por encima de 1,2.
QUEMADO_REF = {'sat': 0.27, 'croma': 0.082, 'banda': 0.049}
QUEMADO_INDICE = 1.42    # índice de un fotograma (AI Telly máx 1,39, f_0469)
QUEMADO_VIDEO = 1.2      # mediana del índice en los fotogramas con tierra (AI Telly 1,05)
# Relieve en rayas duras aunque el color esté bien. El paso-banda también sube con la densidad de detalle (un plano de
# 100 km de serranía a 672 px, el del crítico, da 0,065–0,073 leyéndose natural a ojo, 12-11; los planos de AI Telly son
# de pocos km: ≤ 0,060), así que solo, sin color quemado, es alto a partir de 0,085; por debajo pesa dentro del índice.
QUEMADO_BANDA = 0.085
QUEMADO_RECORTE = 0.02   # fracción de la tierra con luces recortadas (AI Telly máx 1,3 %)
QUEMADO_TIERRA_MIN = 0.15  # con menos tierra en el cuadro (espacio, mar) no se juzga


def gris(a):
    return a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)


def rotulos_sin_caja(m, l):
    """Máscara de las letras de rótulos (blanco puro sobre placa oscura) dentro de la máscara de sujeto `m`, o None."""
    from scipy import ndimage
    blanco = m & (l >= 0.96)
    if not blanco.any():
        return None
    lab, n = ndimage.label(m, structure=np.ones((3, 3), bool))
    fuera = np.zeros_like(m)
    for i in range(1, n + 1):
        c = lab == i
        if l[c].mean() < 0.96:
            continue
        anillo = ndimage.binary_dilation(c, iterations=3) & ~c & ~m
        if anillo.any() and l[anillo].mean() < 0.3:
            fuera |= c
    return fuera if fuera.any() else None


def tono_tierra(im, abajo=0.45):
    """Tono de la tierra (13-11, 3.ª vuelta: «Urabá sale parda/sabana seca»): G/R y B/R de las medias y saturación mediana
    de la tierra (sin agua oscura azulada ni nubes/blanco neutro) por debajo de `abajo` del alto (arriba, en un plano
    inclinado, está el aire). Se compara con el Sentinel-2 real del mismo sitio (scripts/prueba-tono-satelite.py)."""
    a = np.asarray(im.convert('RGB'), dtype=np.float32) / 255
    a = a[int(a.shape[0] * abajo):]
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    L = gris(a)
    mx, mn = a.max(-1), a.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-3)
    t = ~((b >= r) & (b >= 0.9 * g) & (L < 0.36)) & (L > 0.04) & ~((sat < 0.12) & (L > 0.45))
    if t.mean() < QUEMADO_TIERRA_MIN:
        return None
    return {'gr': float(g[t].mean() / r[t].mean()), 'br': float(b[t].mean() / r[t].mean()), 'sat': float(np.median(sat[t])),
            'verde': float((g[t] >= 1.05 * r[t]).mean())}


def medir_quemado(im, fuera=None):
    """Medidas de lo «quemado» en la TIERRA de un fotograma (PIL RGB). `fuera`: máscara (H×W) de lo que no se juzga
    (cajas de texto). Devuelve None si hay poca tierra."""
    from PIL import ImageFilter
    W, H = 640, 360
    a = np.asarray(im.convert('RGB').resize((W, H), Image.BILINEAR), dtype=np.float32) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(-1), a.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-3)
    L = gris(a)
    # Tierra: familia cálida o verde (rojo y verde ≥ azul: fuera el agua y el cielo), sin acero/nubes claras y neutras.
    tierra = (r >= 0.95 * b) & (g >= 0.9 * b) & (L > 0.04) & ~((sat < 0.1) & (L > 0.45))
    if fuera is not None:
        tierra &= ~np.asarray(Image.fromarray(fuera.astype(np.uint8) * 255).resize((W, H), Image.NEAREST), bool)
    if tierra.mean() < QUEMADO_TIERRA_MIN:
        return None
    tono = np.degrees(np.arctan2(np.sqrt(3) * (g - b), 2 * r - g - b)) % 360
    amar = tierra & (tono > 35) & (tono < 85) & (sat > 0.05)
    li = Image.fromarray((np.clip(L, 0, 1) * 255).astype(np.uint8))
    banda = (np.asarray(li.filter(ImageFilter.GaussianBlur(0.8)), np.float32) - np.asarray(li.filter(ImageFilter.GaussianBlur(4)), np.float32)) / 255
    m = {'tierra': float(tierra.mean()), 'sat': float(np.median(sat[tierra])),
         'croma': float(np.median((mx - mn)[amar])) if amar.sum() > 200 else QUEMADO_REF['croma'],
         'banda': float(banda[tierra].std()),
         'recorte': float(((mx >= 250 / 255) & (L > 0.85) & tierra).sum() / tierra.sum())}
    m['indice'] = (m['sat'] / QUEMADO_REF['sat'] + m['croma'] / QUEMADO_REF['croma'] + m['banda'] / QUEMADO_REF['banda']) / 3
    return m


# FANTASMA (23-12, three-movimiento): el desenfoque de movimiento de antes (3 vistas fijas por fotograma) daba en un barrido
# rápido 3 COPIAS separadas del sujeto, no una estela. En la caja del sujeto, la autocorrelación de la derivada a lo largo
# del movimiento tiene entonces un SEGUNDO PICO aislado a la distancia entre copias, con un valle entre el origen y él; una
# estela continua (o un sujeto quieto) decae sin segundo pico. La derivada a lo largo de cada dirección probada (cada 15°)
# borra los bordes paralelos a ella, que esconden las copias (un helicóptero que se mueve en horizontal). Una celosía (la
# torre) da picos parecidos en direcciones separadas ≥ 30°: no es una copia. Calibrado con fotos reales (torre, cohete,
# helicóptero de DVIDS) movidas con 3 vistas (malo: pico 0,59–0,70) y con N adaptativo (bueno: ≤ 0,36) en
# scripts/critico/calibracion/fantasma/.
FANTASMA_PICO = 0.45     # altura mínima del segundo pico (autocorrelación normalizada de la derivada)
FANTASMA_VALLE = 0.55    # el valle entre el origen y el pico, como mucho esta fracción del pico
FANTASMA_CRUZADO = 0.6   # otro pico ≥ esta fracción del primero a ≥ 30°: textura periódica en 2D, no copias
FANTASMA_LADO = 24       # px: lado mínimo de la caja para medir


def _suave(a, s):
    k = np.exp(-0.5 * (np.arange(-3 * s, 3 * s + 1) / s) ** 2)
    k /= k.sum()
    a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, 3 * s, mode='edge'), k, 'valid'), 0, a)
    return np.apply_along_axis(lambda v: np.convolve(np.pad(v, 3 * s, mode='edge'), k, 'valid'), 1, a)


def _perfil_direccion(g, ang, rmax):
    """Autocorrelación (normalizada) de la derivada de g a lo largo de `ang` (grados), leída en el rayo de esa dirección."""
    h, w = g.shape
    ux, uy = np.cos(np.radians(ang)), np.sin(np.radians(ang))
    gx = np.zeros_like(g); gy = np.zeros_like(g)
    gx[:, 1:-1] = (g[:, 2:] - g[:, :-2]) / 2
    gy[1:-1, :] = (g[2:, :] - g[:-2, :]) / 2
    dd = (gx * ux + gy * uy) * np.outer(np.hanning(h), np.hanning(w))
    if float((dd ** 2).sum()) < 1e-8:
        return None
    F = np.fft.rfft2(dd, s=(2 * h, 2 * w))
    R = np.fft.fftshift(np.fft.irfft2(np.abs(F) ** 2, s=(2 * h, 2 * w)))
    R /= R[h, w]
    rs = np.arange(0, rmax + 1, 0.5)
    x, y = w + rs * ux, h + rs * uy
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    return rs, (R[y0, x0] * (1 - fx) * (1 - fy) + R[y0, x0 + 1] * fx * (1 - fy) + R[y0 + 1, x0] * (1 - fx) * fy + R[y0 + 1, x0 + 1] * fx * fy)


def medir_fantasma(l):
    """Segundo pico aislado de la autocorrelación a lo largo de la dirección que más lo da (luminancia 0–1 del recorte del
    sujeto): {'pico', 'ang' (grados), 'd' (px entre copias), 'otro' (el mejor pico a ≥ 30°)} o None si es pequeño."""
    h, w = l.shape
    if min(h, w) < FANTASMA_LADO:
        return None
    g = l - _suave(l, 2)
    rmax = int(min(40, min(h, w) // 3))
    S = {}
    for ang in range(0, 180, 15):
        r = _perfil_direccion(g, ang, rmax)
        if r is None:
            continue
        rs, P = r
        mejor = (0.0, 0.0)
        for i in range(6, len(rs) - 1):  # desde 3 px
            if P[i] >= P[i - 1] and P[i] >= P[i + 1] and P[i] > 0.08 and P[2:i].min() < FANTASMA_VALLE * P[i] and P[i] > mejor[0]:
                mejor = (float(P[i]), float(rs[i]))
        S[ang] = mejor
    if not S:
        return {'pico': 0.0, 'ang': 0, 'd': 0.0, 'otro': 0.0}
    a = max(S, key=lambda k: S[k][0])
    otros = [S[b][0] for b in S if min(abs(b - a), 180 - abs(b - a)) >= 30]
    return {'pico': round(S[a][0], 3), 'ang': a, 'd': S[a][1], 'otro': round(max(otros) if otros else 0.0, 3)}


def hay_fantasma(m):
    return m is not None and m['pico'] >= FANTASMA_PICO and m['otro'] < FANTASMA_CRUZADO * m['pico']


def hallazgos_quemado(m):
    """Lista de textos de hallazgo (alto) para las medidas de medir_quemado."""
    if m is None:
        return []
    h = []
    if m['indice'] > QUEMADO_INDICE:
        h.append(f'tierra sobreprocesada: índice {m["indice"]:.2f} > {QUEMADO_INDICE} (saturación {m["sat"]:.2f}, croma de amarillo-verdes '
                 f'{m["croma"]:.2f}, relieve {m["banda"]:.3f}; AI Telly 0,27 · 0,082 · 0,049, índice ≤ 1,39)')
    if m['banda'] > QUEMADO_BANDA:
        h.append(f'relieve en rayas duras: paso-banda {m["banda"]:.3f} > {QUEMADO_BANDA} (AI Telly ≤ 0,060; detalle denso ≤ 0,075): filtro de nitidez, no foto')
    if m['recorte'] > QUEMADO_RECORTE:
        h.append(f'luces recortadas en el {m["recorte"]*100:.1f} % de la tierra (> {QUEMADO_RECORTE*100:.0f} %; AI Telly ≤ 1,3 %): tejados/arena reventados')
    return h


def medir(ruta):
    im = Image.open(ruta).convert('RGB')
    a = np.asarray(im, dtype=np.float32) / 255
    l = gris(a)
    peq = np.asarray(im.resize((64, 36), Image.BILINEAR).convert('L'), dtype=np.float32) / 255
    # Negro y liso: luminancia < 0,06 y sin detalle local (desviación en bloques de 8 px < 0,02).
    h, w = l.shape
    hb, wb = h // 8, w // 8
    bl = l[:hb * 8, :wb * 8].reshape(hb, 8, wb, 8)
    liso = (bl.std(axis=(1, 3)) < 0.02) & (bl.mean(axis=(1, 3)) < 0.06)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # Penacho/llama: naranja-amarillo saturado y brillante. Sujeto claro: casi blanco (cuerpo del cohete, humo cercano).
    # Penacho/llama: cálido y claro (el penacho del render es crema anaranjado, no naranja puro: r−b ~0,2–0,5).
    # y saturado (> 0,45): la bruma cálida del horizonte (melocotón, saturación 0,29–0,43 medida en t15) no es llama (falsos TEXTO sobre
    # «penacho» en t14–21, 12-11).
    sat_px = (a.max(axis=2) - a.min(axis=2)) / np.maximum(a.max(axis=2), 1e-3)
    penacho = (l > 0.55) & (r - b > 0.16) & (r > 0.7) & (sat_px > 0.45)
    claro = (l > 0.82) & (np.abs(r - b) < 0.12)
    mx, mn = a.max(axis=2), a.min(axis=2)
    satm = float(((mx - mn) / np.maximum(mx, 1e-3)).mean())
    hist = np.histogramdd((np.asarray(im.resize((96, 54)), dtype=np.int32) // 64).reshape(-1, 3), bins=(4, 4, 4),
                          range=((0, 4),) * 3)[0].ravel()
    suj = penacho | claro
    # Máscara holgada (umbrales de luz 0,08 más bajos): un sujeto que solo se oscurece un poco no «encoge».
    suj_r = ((l > 0.47) & (r - b > 0.16) & (r > 0.62) & (sat_px > 0.45)) | ((l > 0.74) & (np.abs(r - b) < 0.12))
    # Rótulos sin caja: la ficha «109 m · altura de Starship» (t10 del reel Necoclí, 13-11) no llega en `cajas` y sus cifras
    # blancas (0,99) daban ESCALA ×2,8. Letras = blanco puro (luz ≥ 0,96) sobre una placa oscura (anillo < 0,3); el cohete
    # (≈ 0,88) y las nubes no son blanco puro y están sobre la tierra.
    for m_ in (suj, suj_r):
        texto = rotulos_sin_caja(m_, l)
        if texto is not None:
            m_ &= ~texto
    contraste = None
    if suj.mean() > 0.0004:
        from PIL import ImageFilter
        m8 = Image.fromarray((suj * 255).astype(np.uint8))
        anillo = (np.asarray(m8.filter(ImageFilter.MaxFilter(13))) > 0) & ~suj
        if anillo.sum() > 50:
            contraste = float(abs(l[suj].mean() - l[anillo].mean()))
    # Sujeto contra el borde (se sale del cuadro): píxeles de sujeto en la franja del 2 % de cada lado.
    # Solo arriba y a los lados (abajo está el suelo: la base de la torre o la Tierra lo tocan con razón), y solo un
    # OBJETO (0,5–35 % de la franja): un cielo claro o una nube que llena la franja es fondo, no algo que se sale.
    bh, bw = max(2, h // 50), max(2, w // 50)
    borde = 0
    # Y que destaque de su franja (desviación > 0,12): el horizonte brumoso del atardecer (t0–t7) es claro pero
    # uniforme (0,07); la nave que se sale por arriba sobre el golfo (t23) da 0,17.
    # Y que sea un objeto, no el horizonte: la bruma clara y los campos al sol del fondo de un plano inclinado (t26 del reel
    # Necoclí, 12-11: manchas crema repartidas por el 36 % del ancho de la franja de arriba) no son algo que se sale; un
    # cohete o una nave que se sale por arriba ocupa una parte estrecha (< 25 % del lado).
    # Y que sea el CUERPO (claro), no solo la estela: el penacho de la etapa de arriba que entra por el borde mientras la
    # cámara sigue al propulsor (9:16 t20, 13-11: 0,0015 en main, 0,0017 con la tierra menos saturada) es una estela cortada
    # por el cuadro, como en las transmisiones de SpaceX; un cohete que se sale lleva su cuerpo claro al borde.
    cuerpo = suj & ~penacho
    for franja, lf in ((cuerpo[:bh], l[:bh]), (cuerpo[:, :bw], l[:, :bw]), (cuerpo[:, -bw:], l[:, -bw:])):
        fr = float(franja.mean())
        eje = franja.any(axis=0) if franja.shape[0] < franja.shape[1] else franja.any(axis=1)
        idx = np.nonzero(eje)[0]
        ancho = (idx[-1] - idx[0] + 1) / eje.size if idx.size else 0
        if 0.005 < fr < 0.35 and float(lf.std()) > 0.12 and ancho < 0.25:
            borde += int(franja.sum())
    return {'peq': peq, 'hist': hist / hist.sum(), 'vacio': float(liso.mean()), 'penacho': float(penacho.mean()),
            'sujeto': float(suj.mean()), 'borde': borde / float(h * w), 'mascara': penacho, 'sat': satm, 'suj': suj, 'suj_r': suj_r,
            'contraste': contraste}


def placas_sin_caja(a):
    """Cajas (x0, y0, x1, y1) de las placas de texto del lenguaje gráfico que no llegan en `cajas` (vídeo sin motor):
    rectángulos casi negros y neutros de ≥ 0,3 % del cuadro que llenan ≥ 70 % de su caja y llevan letras blancas
    (≥ 1 % de su caja; las sombras del relieve no tienen ninguna)."""
    from scipy import ndimage
    l = gris(a)
    H, W = l.shape
    oscuro = (l < 0.13) & ((a.max(2) - a.min(2)) < 0.06)
    # Las letras blancas parten la placa: se cierran antes de medir lo que llena; y la apertura (~2 % del ancho) separa la
    # placa de las sombras oscuras del relieve que la tocan (en el MP4 del PC se unían en una mancha llena al 49 %).
    oscuro = ndimage.binary_closing(oscuro, structure=np.ones((7, 7), bool))
    q = max(5, round(W / 45))
    oscuro = ndimage.binary_opening(oscuro, structure=np.ones((q, q), bool))
    lab, n = ndimage.label(oscuro)
    out = []
    for i, sl in enumerate(ndimage.find_objects(lab)):
        if sl is None:
            continue
        ys, xs = sl
        alto, ancho = ys.stop - ys.start, xs.stop - xs.start
        if alto * ancho < 0.003 * H * W or min(alto, ancho) < 8:
            continue
        lleno = float((lab[sl] == i + 1).mean())
        blancas = float((l[sl] > 0.85).mean())
        if lleno >= 0.7 and 0.01 <= blancas <= 0.5:
            out.append((xs.start, ys.start, xs.stop, ys.stop))
    return out


def mascara_agua(a, cajas=(), k=1.0):
    """Agua del cuadro: azul ≥ rojo, verde ≤ 1,25 × azul (no vegetación), ni negra ni cielo/bruma clara, y en manchas
    grandes (apertura + componentes ≥ 1 % del cuadro). Sin las cajas de texto."""
    from scipy import ndimage
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    l = gris(a)
    m = (b >= r * 1.02) & (g <= b * 1.25) & (l > 0.03) & (l < 0.55) & ((b - r) < 0.35)
    H, W = m.shape
    for c in cajas:
        x0, y0, x1, y1 = [int(round(v * k)) for v in c['caja']]
        m[max(0, y0 - 6):max(0, y1 + 6), max(0, x0 - 6):max(0, x1 + 6)] = False
    # Placas de texto sin caja (17-11, juez del PC sobre el MP4, render 1129: MAR t10 «bloque rectangular en el agua, borde
    # recto del 15 % con salto 0,13» era el borde de la ficha «120 m · altura de Starship» sobre el mar; el MP4 no trae
    # `cajas` y con ellas el mismo fotograma da recta 0). Placa = rectángulo casi negro y neutro (luz < 0,13, croma < 0,06;
    # la ficha mide 0,075 / 0,012 y el mar de día 0,21 / 0,11) que llena su caja y lleva letras blancas dentro.
    for x0, y0, x1, y1 in placas_sin_caja(a):
        m[max(0, y0 - 6):y1 + 6, max(0, x0 - 6):x1 + 6] = False
    m = ndimage.binary_opening(m, structure=np.ones((5, 5), bool))
    lab, n = ndimage.label(m)
    if n:
        tam = ndimage.sum(m, lab, range(1, n + 1))
        m = np.isin(lab, [i + 1 for i, t in enumerate(tam) if t >= 0.01 * H * W])
    return m


def rectas_en_agua(l, agua):
    """Bordes rectos largos, casi horizontales o verticales (±10°), dentro del agua: costuras de teselas de otro brillo
    (lo natural del mar —oleaje, manchas, estelas— no da escalones rectos de un 14 % del cuadro). Devuelve la recta más
    larga como fracción del lado del cuadro y su salto de luz."""
    from scipy import ndimage
    H, W = l.shape
    # Solo escalones NÍTIDOS (el salto ocurre en ~2 px): el borde suave de una isóbata o de una mancha de color natural
    # (0,08 de luz en 20 px) no cuenta; la costura de dos teselas de otro brillo, sí.
    ls = ndimage.gaussian_filter(l, 0.8)
    gy, gx = np.gradient(ls)
    # Lejos de la orilla (≥ 8 px a cada lado): la costa recta de una playa no es una costura.
    dentro = ndimage.binary_erosion(agua, iterations=8)
    mejor = (0.0, 0.0)
    d = 4
    for vertical in (True, False):
        g1, g2 = (gx, gy) if vertical else (gy, gx)
        # Agua a los dos lados del escalón (a ±6 px): un escalón que separa agua de tierra o de un rótulo no cuenta.
        lado_a = np.roll(dentro, 6, axis=1 if vertical else 0) & np.roll(dentro, -6, axis=1 if vertical else 0)
        borde = dentro & lado_a & (np.abs(g1) > 0.009) & (np.abs(g1) > 2.5 * np.abs(g2))
        ys, xs = np.nonzero(borde)
        if len(ys) < 20:
            continue
        lado = H if vertical else W
        for ang in np.radians(np.arange(-10, 11, 2)):
            # Recta x = x0 + y·tanθ (vertical) o y = y0 + x·tanθ (horizontal): acumula por x0 / y0.
            pos = (xs - ys * np.tan(ang)) if vertical else (ys - xs * np.tan(ang))
            sig = np.sign(g1[ys, xs])
            for s_ in (-1, 1):
                sel = sig == s_
                if sel.sum() < 20:
                    continue
                # Celdas de 3 px de ancho; cada fila (o columna) a lo largo de la recta cuenta una vez (el borde
                # suavizado mide 2–3 px de grueso).
                # La recta cuenta por su tramo CONTINUO más largo (huecos ≤ 4 px) Y con el MISMO escalón de luz a lo
                # largo de todo él (≥ 80 % de los puntos, midiendo a ±d px en TODOS los puntos del tramo, no solo en los
                # de borde): las crestas del oleaje alineadas en una columna dan tramos casi seguidos pero con el
                # escalón alternando de signo; la costura de dos teselas de otro brillo es un único escalón recto.
                celda = np.floor((pos[sel] - pos.min()) / 3).astype(int)
                largo = (ys if vertical else xs)[sel]
                M = max(H, W) + 1
                claves = np.unique(celda * M + largo)
                cuenta = np.bincount(claves // M)
                for c_ in np.argsort(cuenta)[::-1][:12]:
                    if cuenta[c_] / float(lado) <= max(mejor[0], MAR_RECTA * 0.5):
                        break
                    v = np.sort(claves[claves // M == c_] % M)
                    cortes_ = np.nonzero(np.diff(v) > 4)[0]
                    tramos = np.diff(np.concatenate([[0], cortes_ + 1, [len(v)]]))
                    ini = np.concatenate([[0], cortes_ + 1])
                    j = int(tramos.argmax())
                    v0, v1 = int(v[ini[j]]), int(v[ini[j] + tramos[j] - 1])
                    run = (v1 - v0 + 1) / float(lado)
                    if run <= mejor[0]:
                        continue
                    p0 = pos.min() + 3 * c_ + 1.5
                    t_ = np.arange(v0, v1 + 1)
                    if vertical:
                        cx = np.round(p0 + t_ * np.tan(ang)).astype(int)
                        ok_ = (cx - d >= 0) & (cx + d < W)
                        dif = ls[t_[ok_], cx[ok_] + d] - ls[t_[ok_], cx[ok_] - d]
                    else:
                        cy = np.round(p0 + t_ * np.tan(ang)).astype(int)
                        ok_ = (cy - d >= 0) & (cy + d < H)
                        dif = ls[cy[ok_] + d, t_[ok_]] - ls[cy[ok_] - d, t_[ok_]]
                    if len(dif) < 10:
                        continue
                    salto = float(abs(np.median(dif)))
                    coherente = float((np.sign(dif) == np.sign(np.median(dif))).mean() * ((np.abs(dif) > 0.4 * salto).mean()))
                    if salto >= MAR_SALTO and coherente >= 0.8:
                        mejor = (run, salto)
    return mejor


def medir_mar(ruta, cajas=(), k=1.0):
    a = np.asarray(Image.open(ruta).convert('RGB'), dtype=np.float32) / 255
    l = gris(a)
    agua = mascara_agua(a, cajas, k)
    frac = float(agua.mean())
    if frac < MAR_FRACCION:
        return {'frac': frac}
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    tierra = ~agua & (g > b * 1.1) & (l > 0.03)
    recta, salto = rectas_en_agua(l, agua)
    # R/B de la MITAD OSCURA del agua (13-11, relevo de la órbita t37,5–38): el «turbio casi negro» se juzga en el agua que
    # da la luminancia mediana, no mezclado con el mar lejano aclarado por la bruma (R/B 0,9): el Caribe hondo de Urabá,
    # azul marino (R/B 0,41–0,45 frente a 0,29–0,40 del Sentinel-2), salía «turbio» con 0,57–0,60 por esa mezcla.
    med = float(np.median(l[agua]))
    osc = agua & (l <= med)
    return {'frac': frac, 'lum': med, 'tierra': float(np.median(l[tierra])) if tierra.sum() > 500 else None,
            'rb': float(r[osc].mean() / max(b[osc].mean(), 1e-3)), 'rb_todo': float(r[agua].mean() / max(b[agua].mean(), 1e-3)),
            'recta': recta, 'salto': salto}


def areas_sin_bordes(s0, s1):
    """Áreas del sujeto en dos fotogramas sin lo que entra o sale del cuadro (12-11): la nube del despegue que sale por
    abajo mientras la cámara sube con la pila daba ESCALA ×2,6 en t7,5 sin que el cohete cambiara. Se quitan, en los dos
    fotogramas, las manchas que tocan el borde en cualquiera de ellos (y las que en el otro fotograma están junto a una de
    esas, a ≤ 4 % del ancho: es la misma que se mueve). Lo que queda dentro (el cohete) se sigue comparando."""
    from scipy import ndimage
    h, w = s0.shape
    r = max(3, int(0.04 * w))
    est = np.ones((3, 3), bool)
    def toca(s):
        lab, n = ndimage.label(s, structure=est)
        if not n:
            return np.zeros_like(s)
        ids = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
        return np.isin(lab, list(ids)) if ids else np.zeros_like(s)
    b0, b1 = toca(s0), toca(s1)
    cerca = ndimage.binary_dilation(b0 | b1, iterations=r)
    def quitar(s):
        lab, n = ndimage.label(s, structure=est)
        if not n:
            return []
        ids = set(np.unique(lab[cerca & s])) - {0}
        tam = ndimage.sum(s, lab, range(1, n + 1))
        return [float(tam[i - 1]) for i in range(1, n + 1) if i not in ids]
    # Y sin motas: el sujeto son las manchas de ≥ 20 % de la mayor (en los dos fotogramas). Los tejados claros del pueblo
    # que entran y salen al moverse la cámara (decenas de motas de 10–80 px frente a los ~600 px del cohete y su penacho)
    # daban ESCALA ×2,7 en t7,5 (12-11).
    c0, c1 = quitar(s0), quitar(s1)
    mayor = max(c0 + c1 + [0.0])
    umbral = 0.2 * mayor
    return sum(c for c in c0 if c >= umbral) / float(h * w), sum(c for c in c1 if c >= umbral) / float(h * w)


# SUJETO en una carta (22-12, reel de ataque en atlas: la máscara de «cohete» —claro o naranja saturado— encontraba el
# relleno naranja de Irán y el papel crema, no el misil, y daba Δluz 0,01–0,07 con el misil bien legible por su TONO). Un
# trazo sobre una carta se lee por color, no por luz: el rojo #E8460A sobre el ocre de un país tiene casi la misma luz.
# Se mide a lo largo del trazo que anota el motor (fotos.json → sujetos[].traza; src/efectos-ataque.ts MISILES_PANTALLA):
# ΔE76 (CIELAB) entre el color del trazo y el del fondo a sus dos lados. 10 de ΔE es el equivalente en Lab de los 0,10 de
# luz del cohete (ΔL* ≈ 10 por 0,1 de luminancia en los tonos medios) y casa con el umbral de «distinto a simple vista»
# de la cartografía (dos rellenos vecinos de un atlas impreso se separan ≥ 10–15). Calibración (scripts/qa/prueba-juez-
# entrega.py 13, reel de ataque a 1920): los trazos reales dan ΔE 17–80 (el más bajo, un interceptor dentro de la bola de
# fuego de t12); los mismos cuadros con los trazos borrados y rellenados desde el fondo (cv2.inpaint, malo conocido) ≤ 3,6.
CONTRASTE_TRAZO = 10.0
# Se juzga a la resolución de entrega: reducido a 0,35 (672 px, la escala por defecto del crítico) el trazo de 1,8 px se
# funde con el fondo (reel de ataque 16:9 t12: los interceptores dentro de la explosión dan ΔE 6,0–6,5 a 672 px y 19–23 a
# 1920; 9:16 t10: 6,5 a 378 px y 30,8 a 1080). Como el núcleo de la llama (juez_extra/llama.py, 11-12), por debajo de este
# ancho no se juzga y lo dice; scripts/qa/juez-entrega.mjs renderiza las cartas a escala 1.
TRAZO_ANCHO_MIN = 1000
TRAZO_LADO = (8, 12)  # px de 1080 a cada lado del trazo donde se mide el fondo (fuera del aura de 6,5 px del misil)


def lab(a):
    """sRGB 0–1 → CIELAB (D65)."""
    a = np.asarray(a, dtype=np.float64)
    li = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = li @ M.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], axis=-1)


def mascara_trazas(trazas, k, H, W):
    """Franja de ± TRAZO_LADO[0] px (de 1080) alrededor de cada trazo: el fondo de un trazo no se mide sobre otro (cuatro
    interceptores en abanico van a 7–8 px: el «fondo» de uno era el azul de su vecino y daba ΔE 9 con el abanico bien
    legible, reel de ataque 16:9 t12)."""
    m = Image.new('L', (W, H), 0)
    dr = ImageDraw.Draw(m)
    for tr in trazas:
        P = [(x * k, y * k) for x, y in tr]
        if len(P) >= 2:
            dr.line(P, fill=255, width=max(1, int(round(2 * TRAZO_LADO[0] * k))))
    return np.asarray(m) > 0


def contraste_traza(im, traza, k, tapado=None, ventana=8, otras=None):
    """ΔE76 entre el trazo (polilínea en px de 1080, ×k al cuadro) y el fondo a sus dos lados: por tramos de `ventana`
    puntos (uno cada ~3 px), la mediana Lab de los píxeles del trazo (centro ± 1 px) frente a la de cada lado (la menor de
    las dos), y la mediana de los tramos. Con medianas de muchos píxeles el relieve sombreado de la carta no cuenta como trazo (punto a
    punto, el trazo borrado aún daba ΔE 7–16 solo por la textura del fondo). Sin los puntos fuera del cuadro o bajo
    `tapado` (cajas de texto). `otras`: máscara de los demás trazos (mascara_trazas), cuyo color no es fondo. None si no
    queda ningún tramo entero."""
    H, W = im.shape[:2]
    P = np.asarray(traza, dtype=np.float64) * k
    if len(P) < 2:
        return None
    pts, nrm = [], []
    for a, b in zip(P[:-1], P[1:]):
        L = float(np.hypot(*(b - a)))
        if L < 1e-6:
            continue
        t_ = (b - a) / L
        n = np.array([-t_[1], t_[0]])
        for u in np.arange(0, L, 3.0):
            pts.append(a + t_ * u)
            nrm.append(n)
    l0, l1 = TRAZO_LADO[0] * k, TRAZO_LADO[1] * k
    lin, fon = [], []
    for q, n in zip(pts, nrm):
        x, y = q
        if not (l1 + 2 <= x < W - l1 - 2 and l1 + 2 <= y < H - l1 - 2) or (tapado is not None and tapado[int(y), int(x)]):
            lin.append(None)
            fon.append(None)
            continue
        lin.append([im[int(round(y + n[1] * o)), int(round(x + n[0] * o))] for o in (-1, 0, 1)])
        lados = []
        for s_ in (-1, 1):
            qs = [(int(round(y + n[1] * s_ * o)), int(round(x + n[0] * s_ * o))) for o in np.linspace(l0, l1, 3)]
            lados.append([im[yy, xx] for yy, xx in qs if otras is None or not otras[yy, xx]])
        fon.append(lados)
    des = []
    for i in range(0, len(lin) - ventana + 1, ventana):
        if any(v is None for v in lin[i:i + ventana]):
            continue
        cl = lab(np.median(np.concatenate([np.asarray(v) for v in lin[i:i + ventana]]), axis=0))
        # El trazo tiene que separarse de los DOS lados: sobre un borde (humo y fuego, tierra y mar) un trazo invisible
        # queda entre los dos colores y la mediana de los dos lados lo daba por distinto.
        lados = [[c for v in fon[i:i + ventana] for c in v[j]] for j in (0, 1)]
        lados = [ld for ld in lados if len(ld) >= ventana]  # un lado tapado por otro trazo no cuenta
        if lados:
            des.append(min(float(np.linalg.norm(cl - lab(np.median(np.asarray(ld), axis=0)))) for ld in lados))
    return float(np.median(des)) if des else None


NO_VEHICULO = ('penacho', 'torre', 'vapor', 'nube')  # sujetos que no son el vehículo (src/mision-starship.ts)
REFERENCIA = 'torre'  # pieza fija del suelo con la que se mide la escala del vehículo (src/mision-starship.ts)


def tam_sujetos(f, meta, W, H):
    """Tamaño en pantalla (diagonal de su caja, en px del fotograma) de cada sujeto que el motor anota en fotos.json →
    `sujetos` (src/reel.ts, anotarSujeto), si su caja no toca el borde (recortada, encoge sin que la pieza cambie).
    La diagonal y no el área: un cilindro que gira (giro del propulsor tras la separación) cambia de área de caja ×3 sin
    cambiar de tamaño; su diagonal se mantiene."""
    ac = float(meta.get('anchoCajas', 1080))
    k = W / ac
    out = {}
    for c in f.get('sujetos', []):
        if not c.get('texto') or len(c.get('caja', [])) != 4:
            continue
        x0, y0, x1, y1 = [v * k for v in c['caja']]
        if x0 <= 2 or y0 <= 2 or x1 >= W - 2 or y1 >= H - 2:
            continue
        out[c['texto']] = float(np.hypot(x1 - x0, y1 - y0))
    return out


def main(carpeta):
    d = Path(carpeta)
    meta = json.loads((d / 'fotos.json').read_text(encoding='utf-8'))
    fotos = meta['fotos']
    hallazgos = []
    # Género del estilo (22-12, execution/genero_estilo.py): en una carta, las medidas de foto (COLOR y QUEMADO frente a
    # AI Telly, MAR frente a Sentinel-2) y las que buscan el cohete por luz (SUJETO, penacho, ESCALA por área, ENCUADRE,
    # texto sobre el penacho: su máscara encuentra el papel y los rellenos claros) no se aplican; el sujeto se mide con el
    # trazo que anota el motor (SUJETO-CARTA). Foto y noche, sin cambios.
    carta = genero_de(meta, d) == 'carta'
    med = [medir(d / f['archivo']) for f in fotos]
    # Los rótulos blancos (títulos de paso, «CARGA ENTREGADA») no son el sujeto: su área clara entraba y salía y daba
    # ESCALA falsos (t47–62 del reel espacial, medido por el agente de órbita 12-11). Se recalcula el área del sujeto
    # sin las cajas de texto (con 6 px de margen).
    for f, m in zip(fotos, med):
        cajas = f.get('cajas', [])
        if not cajas:
            continue
        im = np.asarray(Image.open(d / f['archivo']).convert('RGB'), dtype=np.float32) / 255
        H, W = im.shape[:2]
        k = W / 1080.0
        fuera = np.ones((H, W), bool)
        for c in cajas:
            x0, y0, x1, y1 = [int(round(v * k)) for v in c['caja']]
            fuera[max(0, y0 - 6):max(0, y1 + 6), max(0, x0 - 6):max(0, x1 + 6)] = False
        l = gris(im)
        r, g, b = im[..., 0], im[..., 1], im[..., 2]
        sp = (im.max(axis=2) - im.min(axis=2)) / np.maximum(im.max(axis=2), 1e-3)
        suj = (((l > 0.55) & (r - b > 0.16) & (r > 0.7) & (sp > 0.45)) | ((l > 0.82) & (np.abs(r - b) < 0.12))) & fuera
        m['sujeto'] = float(suj.sum() / max(1, fuera.sum()))
        m['suj'] = suj
        m['suj_r'] = ((((l > 0.47) & (r - b > 0.16) & (r > 0.62) & (sp > 0.45)) | ((l > 0.74) & (np.abs(r - b) < 0.12))) & fuera)
    # Planos
    # Un vuelo de cámara continuo cambia mucho la imagen en cada paso; un corte cambia MÁS que sus vecinos. Corte =
    # diferencia > CORTE·0,75 y > 2,2× la mediana de las 4 diferencias de alrededor (o > CORTE·1,6 sin más).
    difs = [0.0] + [float(np.abs(med[i]['peq'] - med[i - 1]['peq']).mean()) for i in range(1, len(fotos))]
    # Cambio de color global (distancia de histogramas 4×4×4): un corte de la torre cercana a la vista aérea (t4→t5,
    # 12-11) cambiaba poco la imagen media (0,135) pero mucho el color (0,30); un vuelo continuo da 0,02–0,10.
    hdif = [0.0] + [float(np.abs(med[i]['hist'] - med[i - 1]['hist']).sum() / 2) for i in range(1, len(fotos))]
    cortes = [fotos[0]['t']]
    for i in range(1, len(fotos)):
        vec = [difs[j] for j in range(max(1, i - 2), min(len(difs), i + 3)) if j != i]
        base = float(np.median(vec)) if vec else 0
        fotos[i]['dif'] = round(difs[i], 3)
        hvec = [hdif[j] for j in range(max(1, i - 2), min(len(hdif), i + 3)) if j != i]
        hbase = float(np.median(hvec)) if hvec else 0
        if difs[i] > CORTE * 1.6 or (difs[i] > CORTE * 0.75 and difs[i] > 2.2 * base) or (hdif[i] > 0.2 and hdif[i] > 2.5 * hbase):
            cortes.append(fotos[i]['t'])
    # Cortes del montaje que da el proyecto (critico-video.mjs, cortesProyecto): un corte entre planos de colores parecidos
    # (la caída sobre el golfo → la llegada con la torre, t28, 12-11) no lo ve la diferencia de imagen y el cambio de plano
    # se medía como un salto de escala dentro del mismo plano.
    for tc in meta.get('cortesProyecto', []):
        sig = next((f['t'] for f in fotos if f['t'] >= tc - 1e-6), None)
        if sig is not None and sig not in cortes and sig > fotos[0]['t']:
            cortes.append(sig)
    cortes.sort()
    cortes.append(fotos[-1]['t'] + 1 / meta['fps'])
    planos = [round(cortes[i + 1] - cortes[i], 2) for i in range(len(cortes) - 1)]
    for i, dur in enumerate(planos):
        if dur < PLANO_MIN and i not in (0, len(planos) - 1):
            hallazgos.append(('alta', 'CORTE', cortes[i], f'plano de {dur:.1f} s (< {PLANO_MIN} s): corte seco sin tiempo de lectura'))
    plano_de = lambda t: max(i for i, c in enumerate(cortes[:-1]) if c <= t + 1e-6)
    indices = []
    for i, (f, m) in enumerate(zip(fotos, med)):
        t = f['t']
        # QUEMADO: solo la tierra, sin las cajas de texto (las placas oscuras y su tinta no son el paisaje).
        im_q = Image.open(d / f['archivo']).convert('RGB')
        fuera = None
        if f.get('cajas'):
            Wq, Hq = im_q.size
            kq = Wq / 1080.0
            fuera = np.zeros((Hq, Wq), bool)
            for c in f['cajas']:
                x0, y0, x1, y1 = [int(round(v * kq)) for v in c['caja']]
                fuera[max(0, y0 - 6):max(0, y1 + 6), max(0, x0 - 6):max(0, x1 + 6)] = True
        if carta and im_q.size[0] < TRAZO_ANCHO_MIN:
            if any(s_.get('traza') for s_ in f.get('sujetos', [])) and not any(h[1] == 'SUJETO-CARTA' for h in hallazgos):
                hallazgos.append(('media', 'SUJETO-CARTA', t, f'trazos sin juzgar: fotogramas de {im_q.size[0]} px (< {TRAZO_ANCHO_MIN}); '
                                  'el trazo fino de una carta se juzga a la resolución de entrega (--escala=1)'))
        elif carta:
            # Sujetos con trazo (misiles): ΔE del trazo con el fondo, sin lo que tapan los textos.
            a_ = np.asarray(im_q, dtype=np.float32) / 255
            kq = a_.shape[1] / 1080.0
            trs = [s_ for s_ in f.get('sujetos', []) if s_.get('traza')]
            for j_, s_ in enumerate(trs):
                otras = mascara_trazas([o['traza'] for i_, o in enumerate(trs) if i_ != j_], kq, a_.shape[0], a_.shape[1]) if len(trs) > 1 else None
                de = contraste_traza(a_, s_['traza'], kq, fuera, otras=otras)
                s_['contraste_de'] = None if de is None else round(de, 1)
                if de is not None and de < CONTRASTE_TRAZO:
                    hallazgos.append(('alta', 'SUJETO-CARTA', t, f'el trazo de «{s_["texto"]}» apenas se separa del fondo (ΔE {de:.1f} < '
                                      f'{CONTRASTE_TRAZO:.0f}): no se distingue'))
        else:
            q = medir_quemado(im_q, fuera)
            if q is not None:
                indices.append(q['indice'])
            for txt in hallazgos_quemado(q):
                hallazgos.append(('alta', 'QUEMADO', t, txt))
            if m['sat'] > SAT_FOTO:
                hallazgos.append(('alta', 'COLOR', t, f'saturación media {m["sat"]:.2f} (> {SAT_FOTO}; AI Telly mediana 0,26): color quemado'))
            if m['contraste'] is not None and m['contraste'] < CONTRASTE_SUJETO:
                hallazgos.append(('alta', 'SUJETO', t, f'el cohete/penacho apenas se separa del fondo (Δluz {m["contraste"]:.2f} < {CONTRASTE_SUJETO}): no se distingue'))
        if m['vacio'] > VACIO:
            hallazgos.append(('alta', 'VACIO', t, f'{m["vacio"]*100:.0f} % del cuadro negro y liso: no hay nada que ver'))
        if not carta and m['penacho'] > PENACHO_MAX:
            hallazgos.append(('alta', 'ESCALA', t, f'penacho/llama en el {m["penacho"]*100:.0f} % del cuadro (> {PENACHO_MAX*100:.0f} %)'))
        if i and plano_de(t) == plano_de(fotos[i - 1]['t']):
            # Siempre sin lo que entra o sale por el borde: una nube que sale también podía TAPAR un salto real del
            # cohete en el área total (prueba scripts/critico/prueba-critico-video.py, caso 3).
            a0, a1 = areas_sin_bordes(med[i - 1]['suj'], m['suj'])
            # Umbral de luz con holgura para el que encoge (12-11, 9:16 t33,5: la nube de la captura se aclaraba un poco y
            # sus píxeles cruzaban lum 0,82: ×6,2 «de área» con la imagen casi igual). Un salto real sigue siéndolo
            # aunque al menor se le cuente con la máscara holgada.
            if min(a0, a1) > 0.002 and max(a0, a1) / min(a0, a1) > SALTO_ESCALA:
                r0, r1 = areas_sin_bordes(med[i - 1]['suj_r'], m['suj_r'])
                if a0 < a1:
                    a0 = max(a0, r0)
                else:
                    a1 = max(a1, r1)
            if min(a0, a1) > 0.002 and max(a0, a1) / min(a0, a1) > SALTO_ESCALA:
                # Si el cuerpo claro sigue igual y solo cambia el penacho, es un encendido o un apagado de motores (9:16 t17,
                # 13-11: fin del encendido de vuelta, penacho de 3375 px a 0 con el propulsor igual), no un salto de escala.
                c0, c1 = areas_sin_bordes(med[i - 1]['suj'] & ~med[i - 1]['mascara'], m['suj'] & ~m['mascara'])
                if min(c0, c1) > 0.0005 and max(c0, c1) / min(c0, c1) < 1.6:
                    a0 = a1 = 1.0
            # Con las cajas del motor en los dos fotogramas y el vehículo del mismo tamaño (±25 % lineal), lo que cambió es
            # la luz del penacho o el vapor, no el sujeto (14-11: 16:9 t12,5 el núcleo blanco de la llama crece ×2,6 con el
            # cohete igual; 9:16 t32,5 el vapor de la captura): el salto de píxeles claros no cuenta. Un salto de tamaño del
            # vehículo lo sigue cazando la comprobación por cajas de abajo.
            if min(a0, a1) > 0.002 and max(a0, a1) / min(a0, a1) > SALTO_ESCALA:
                Hh_, Ww_ = m['mascara'].shape
                w0, w1 = tam_sujetos(fotos[i - 1], meta, Ww_, Hh_), tam_sujetos(f, meta, Ww_, Hh_)
                comunes = [n for n in set(w0) & set(w1) if not n.startswith(NO_VEHICULO) and min(w0[n], w1[n]) > 0]
                if comunes and all(max(w0[n], w1[n]) / min(w0[n], w1[n]) < 1.25 for n in comunes):
                    a0 = a1 = 1.0
                # Acercamiento de cámara (23-11, 9:16 t30 → t31: la cámara se acerca a la torre para la captura y la torre y el
                # propulsor crecen ×3 los dos): con la torre entera en los dos fotogramas, si cada vehículo guarda su tamaño
                # RELATIVO a ella (±25 %) es la cámara, no el sujeto (la comprobación por cajas de abajo caza lo contrario).
                # Si el vehículo no está entero en uno de los dos (t30: el propulsor entra por arriba), basta con que el área
                # clara crezca como la de la torre (×1,6 de margen): t30 → t31 torre ×3,05 de área, área clara ×3,3.
                ref0, ref1 = w0.get(REFERENCIA, 0), w1.get(REFERENCIA, 0)
                if min(ref0, ref1) > 0 and all(max(q, 1 / q) < 1.25 for q in ((w1[n] / ref1) / (w0[n] / ref0) for n in comunes)):
                    rel = (a1 / a0) / ((ref1 / ref0) ** 2)
                    if comunes or max(rel, 1 / rel) < 1.6:
                        a0 = a1 = 1.0
            if not carta and min(a0, a1) > 0.002 and max(a0, a1) / min(a0, a1) > SALTO_ESCALA:
                hallazgos.append(('alta', 'ESCALA', t, f'el sujeto cambia ×{max(a0, a1)/min(a0, a1):.1f} de área en {1/meta["fps"]:.1f} s sin corte (crece/encoge de golpe)'))
            # Con la caja REAL del vehículo (el motor la exporta: fotos.json → sujetos), no por píxeles claros, y RELATIVA a la
            # torre (pieza fija del suelo): un acercamiento o alejamiento de cámara cambia los dos por igual (la subida del
            # mapa tras la captura encoge el propulsor ×6 en 0,5 s y no es un salto); el factor de lectura que agranda solo el
            # cohete (12-11, «el cohete crece de pronto») cambia la proporción. Umbral: ×2,5 de área (√2,5 en tamaño lineal),
            # solo con las dos piezas enteras en cuadro y de ≥ 40 px (de 1080) de diagonal.
            Hh, Ww = m['mascara'].shape
            v0, v1 = tam_sujetos(fotos[i - 1], meta, Ww, Hh), tam_sujetos(f, meta, Ww, Hh)
            minimo = 40 * Ww / 1080
            if REFERENCIA in v0 and REFERENCIA in v1 and min(v0[REFERENCIA], v1[REFERENCIA]) >= minimo:
                for nombre in sorted(set(v0) & set(v1)):
                    if nombre.startswith(NO_VEHICULO) or min(v0[nombre], v1[nombre]) < minimo:
                        continue
                    q = (v1[nombre] / v1[REFERENCIA]) / (v0[nombre] / v0[REFERENCIA])
                    if max(q, 1 / q) > SALTO_ESCALA ** 0.5:
                        hallazgos.append(('alta', 'ESCALA', t, f'{nombre} cambia ×{max(q, 1 / q):.1f} de tamaño respecto a la torre '
                                          f'(cajas del motor) en {1/meta["fps"]:.1f} s sin corte (crece/encoge de golpe)'))
        if not carta and m['borde'] > 0.0015:
            hallazgos.append(('alta', 'ENCUADRE', t, f'el sujeto toca el borde del cuadro ({m["borde"]*1e4:.0f}‰ del cuadro en la franja del borde): se sale de plano'))
        cajas = f.get('cajas', [])
        # Texto sobre el penacho (no se lee): cajas en px de un cuadro de 1080 de ancho.
        H, W = m['mascara'].shape
        k = W / 1080.0
        for c in cajas:
            x0, y0, x1, y1 = [int(round(v * k)) for v in c['caja']]
            x0, y0 = max(0, x0), max(0, y0)
            zona = m['mascara'][y0:max(y0 + 1, y1), x0:max(x0 + 1, x1)]
            if not carta and zona.size > 20 and zona.mean() > 0.3:
                hallazgos.append(('alta', 'TEXTO', t, f'«{c["texto"]}» sobre el penacho ({zona.mean()*100:.0f} % de la caja): no se lee'))
        if len(cajas) > TEXTOS_MAX:
            hallazgos.append(('media', 'TEXTO', t, f'{len(cajas)} bloques de texto a la vez (> {TEXTOS_MAX})'))
        for x in range(len(cajas)):
            for y in range(x + 1, len(cajas)):
                A, B = cajas[x]['caja'], cajas[y]['caja']
                ix = min(A[2], B[2]) - max(A[0], B[0]); iy = min(A[3], B[3]) - max(A[1], B[1])
                if ix > 2 and iy > 2:
                    hallazgos.append(('alta', 'TEXTO', t, f'«{cajas[x]["texto"]}» pisa «{cajas[y]["texto"]}»'))
                # Pegadas (14-11, queja del usuario, 9:16 t3,3: la cifra «397 ft» bajo el título sin aire, un solo bloque):
                # dos placas que se solapan en horizontal con menos de 1 % del alto entre ellas. Solo bloques grandes (título,
                # cifra, placa): la fuente y los rótulos pequeños van pegados a propósito.
                grandes = ('titulo', 'cifra', 'placa', 'subtitulo')
                if ix > 2 and iy <= 2 and -iy < 0.01 * 1080 * H / W and cajas[x].get('tipo') in grandes and cajas[y].get('tipo') in grandes:
                    hallazgos.append(('media', 'TEXTO', t, f'«{cajas[x]["texto"]}» pegado a «{cajas[y]["texto"]}» ({max(0, -iy):.0f} px de aire): se leen como un bloque'))
        # Texto sobre el sujeto (14-11, misma queja: la cifra tapaba el cohete y la torre y el crítico daba «TODO BIEN»):
        # ningún bloque de texto cubre más del 15 % de la caja del vehículo o de la torre (fotos.json → sujetos; la mesa,
        # la losa, el vapor y las nubes se pueden tapar).
        for c in cajas:
            if c.get('tipo') not in ('titulo', 'cifra', 'placa', 'subtitulo', 'leyenda', 'panel'):
                continue
            A = c['caja']
            for s_ in f.get('sujetos', []):
                if any(n in str(s_.get('texto', '')).lower() for n in ('nube', 'vapor', 'mesa', 'losa', 'penacho')):
                    continue
                B = s_['caja']
                area = max(1.0, (B[2] - B[0]) * (B[3] - B[1]))
                ix = min(A[2], B[2]) - max(A[0], B[0]); iy = min(A[3], B[3]) - max(A[1], B[1])
                if ix > 0 and iy > 0 and ix * iy / area > 0.15:
                    hallazgos.append(('alta', 'TEXTO', t, f'«{c["texto"]}» tapa {s_["texto"]} ({100*ix*iy/area:.0f} % de su caja): el sujeto no se ve'))
                # Y un título o una cifra cuya caja cae en más del 15 % sobre la de un sujeto GRANDE (29-11, 16:9 t63–66 del reel
                # Necoclí → ISS: «PASO 7 · ACOPLAMIENTO» sobre los paneles de la ISS; su caja es tan grande que el 15 % de ELLA no
                # se alcanzaba). Grande: ≥ 4 veces el área del texto.
                elif ix > 0 and iy > 0 and c.get('tipo') in ('titulo', 'cifra', 'subtitulo'):
                    at = max(1.0, (A[2] - A[0]) * (A[3] - A[1]))
                    if area >= 4 * at and ix * iy / at > 0.15:
                        hallazgos.append(('alta', 'TEXTO', t, f'«{c["texto"]}» encima de {s_["texto"]} ({100*ix*iy/at:.0f} % del texto sobre su caja): el título tapa el sujeto'))
    # FANTASMA (23-12): copias separadas del sujeto en movimiento (el desenfoque de 3 vistas de antes) dentro de su caja
    # (fotos.json → sujetos: vehículo, torre; no el penacho, el vapor ni la nube, que no tienen bordes que copiar).
    ac_ = float(meta.get('anchoCajas', 1080))
    for f in fotos:
        suj_ = [s_ for s_ in f.get('sujetos', []) if len(s_.get('caja', [])) == 4
                and not any(n in str(s_.get('texto', '')).lower() for n in ('nube', 'vapor', 'penacho', 'mesa', 'losa'))]
        if not suj_:
            continue
        im_ = np.asarray(Image.open(d / f['archivo']).convert('RGB'), dtype=np.float32) / 255
        Hh_, Ww_ = im_.shape[:2]
        k_ = Ww_ / ac_
        l_ = gris(im_)
        for s_ in suj_:
            x0, y0, x1, y1 = [int(round(v * k_)) for v in s_['caja']]
            x0, y0, x1, y1 = max(0, x0 - 4), max(0, y0 - 4), min(Ww_, x1 + 4), min(Hh_, y1 + 4)
            m_ = medir_fantasma(l_[y0:y1, x0:x1]) if x1 > x0 and y1 > y0 else None
            if hay_fantasma(m_):
                hallazgos.append(('alta', 'FANTASMA', f['t'], f'{s_.get("texto", "sujeto")} sale en copias separadas {m_["d"]:.0f} px a {m_["ang"]}° '
                                                         f'(autocorrelación {m_["pico"]:.2f} ≥ {FANTASMA_PICO}): desenfoque de movimiento con pocas vistas'))
                break
    # MAR: agua casi negra con la tierra iluminada, y bloques rectangulares (costuras rectas) dentro del agua.
    for f in fotos:
        # Planos del espacio (cielo negro): el limbo de la Tierra y los paneles no son mar de mapa (9:16 t40, 12-11).
        if carta or med[fotos.index(f)]['vacio'] > 0.05:
            continue
        im_w = Image.open(d / f['archivo']).size[0]
        # Sin las cajas de los sujetos 3D (23-11, 9:16 t31–32 del reel Necoclí → ISS: la losa gris azulada de la mesa de
        # lanzamiento, de bordes rectos, contaba como «agua» y su borde como costura de teselas: recta 18 %, salto 0,07).
        mm = medir_mar(d / f['archivo'], f.get('cajas', []) + f.get('sujetos', []), im_w / 1080.0)
        f['mar'] = {k_: (round(v, 3) if isinstance(v, float) else v) for k_, v in mm.items()}
        if 'lum' not in mm:
            continue
        if mm['tierra'] is not None and mm['tierra'] > MAR_TIERRA_LIT and mm['lum'] < MAR_LUM_MIN and mm['rb'] > MAR_TURBIO_RB:
            hallazgos.append(('alta', 'MAR', f['t'], f'agua turbia casi negra: luminancia mediana {mm["lum"]:.2f} (< {MAR_LUM_MIN}; Sentinel-2 del golfo '
                                                     f'0,24) con R/B {mm["rb"]:.2f} y la tierra iluminada a {mm["tierra"]:.2f}'))
        # Solo en planos de mapa de día (tierra iluminada) y con un salto de costura (≤ 0,2): en el espacio el limbo de la
        # Tierra, los paneles de texto o una nube contra el mar dan escalones rectos de 0,26–0,28 que no son teselas.
        if mm['recta'] > MAR_RECTA and mm['tierra'] is not None and mm['tierra'] > MAR_TIERRA_LIT and mm['salto'] <= 0.2:
            hallazgos.append(('alta', 'MAR', f['t'], f'bloque rectangular en el agua: borde recto de {mm["recta"]*100:.0f} % del cuadro con salto de luz '
                                                     f'{mm["salto"]:.2f} (costura de teselas de otro brillo)'))
    mediana = float(np.median(planos)) if planos else 0
    sat_video = float(np.median([m['sat'] for m in med]))
    if not carta and sat_video > SAT_VIDEO:
        hallazgos.append(('alta', 'COLOR', fotos[0]['t'], f'saturación mediana del vídeo {sat_video:.2f} (> {SAT_VIDEO}, AI Telly p75): todo el vídeo saturado'))
    if len(indices) >= 3 and float(np.median(indices)) > QUEMADO_VIDEO:
        hallazgos.append(('alta', 'QUEMADO', fotos[0]['t'], f'índice de quemado mediano del vídeo {float(np.median(indices)):.2f} (> {QUEMADO_VIDEO}; '
                          f'AI Telly 1,04): toda la tierra del vídeo sobreprocesada'))
    altos = [h for h in hallazgos if h[0] == 'alta']
    # Informe
    lin = [f'# Crítico de vídeo · {Path(meta["proyecto"]).name}' + (' · carta' if carta else ''), '',
           f'{len(fotos)} fotogramas a {meta["fps"]} fps · {len(planos)} planos · plano mediano {mediana:.1f} s (AI Telly ~4 s) · '
           f'{len(altos)} hallazgos altos, {len(hallazgos) - len(altos)} medios', '',
           '| t (s) | Gravedad | Tipo | Hallazgo |', '|---|---|---|---|']
    lin += [f'| {t:.1f} | {g} | {k} | {txt} |' for g, k, t, txt in sorted(hallazgos, key=lambda h: h[2])]
    (d / 'informe.md').write_text('\n'.join(lin) + '\n', encoding='utf-8')
    # Hoja
    W, H = 240, round(240 * meta['alto'] / meta['ancho'])
    cols = 8
    filas = (len(fotos) + cols - 1) // cols
    hoja = Image.new('RGB', (W * cols, (H + 14) * filas), (20, 20, 22))
    malos = {}
    for g, k, t, txt in hallazgos:
        malos.setdefault(round(t, 2), []).append(k)
    for i, f in enumerate(fotos):
        im = Image.open(d / f['archivo']).convert('RGB').resize((W, H))
        x, y = (i % cols) * W, (i // cols) * (H + 14)
        hoja.paste(im, (x, y))
        dr = ImageDraw.Draw(hoja)
        ks = malos.get(round(f['t'], 2), [])
        if ks:
            dr.rectangle([x, y, x + W - 1, y + H - 1], outline=(230, 40, 40), width=3)
        if round(f['t'], 2) in [round(c, 2) for c in cortes[1:-1]]:
            dr.rectangle([x, y, x + 4, y + H], fill=(255, 210, 0))
        dr.text((x + 4, y + H + 1), f"{f['t']:.1f}s {' '.join(sorted(set(ks)))}", fill=(255, 120, 120) if ks else (200, 200, 200))
    hoja.save(d / 'hoja.jpg', quality=85)
    print('\n'.join(lin[:3]))
    for g, k, t, txt in sorted(hallazgos, key=lambda h: h[2])[:40]:
        print(f'  [{g}] {k} t={t:.1f}: {txt}')
    print(f'Informe: {d / "informe.md"} · hoja: {d / "hoja.jpg"}')
    print('Crítico de vídeo: TODO BIEN' if not altos else f'Crítico de vídeo: {len(altos)} hallazgos altos')
    return 1 if altos else 0


if __name__ == '__main__':
    if sys.argv[1] == '--medir':  # medidas QUEMADO de imágenes sueltas (referentes y láminas)
        for ruta in sys.argv[2:]:
            m = medir_quemado(Image.open(ruta))
            print(Path(ruta).name, 'poca tierra' if m is None else ' '.join(f'{k}={v:.3f}' for k, v in m.items()), *hallazgos_quemado(m), sep=' | ')
        sys.exit(0)
    sys.exit(main(sys.argv[1]))
