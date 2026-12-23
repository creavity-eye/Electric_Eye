#!/usr/bin/env python3
"""Detector de «baches» en fotogramas de reels (crítico del 11-11, «Starship desde Necoclí»): zonas grandes de color
uniforme (mar azul plano, tierra beige plana) y BORDES RECTOS largos entre dos zonas planas (el corte diagonal de una
tesela o de un relleno recortado). Regla 1 de CLAUDE.md: nunca colores planos ni manchas.

Método (sin red, numpy + PIL):
  1. Medias por bloques de 8 px de luminancia y croma (azul−rojo); se ignora la franja baja de la línea de fuentes.
  2. Ventanas de 8×8 bloques (64 px) «lisas» si la desviación de sus medias es < UMBRAL (como scripts/hiperreal/bachas.mjs).
  3. Fracción lisa del cuadro y mayor mancha lisa conexa.
  4. Bordes rectos: bloques con salto fuerte de color cuyos dos lados son lisos; transformada de Hough sobre ellos; un
     segmento recto de ≥ BORDE_MIN del lado corto del cuadro es un corte artificial (una costa real nunca es recta).
Uso:  python3 execution/detector_bache.py fotograma.png [...] [--json] [--carta] [--regional] [--noche] [--frente-mar] [--max-liso=0.35] [--max-mancha=0.25] [--max-borde=0.25] [--max-trama=0.3]
  --carta: estilos de carta (mar de tinta lisa); --regional: fotograma a zoom < 12 (océano de foto real uniforme);
  --noche: estilos de noche (el suelo sin luces es oscuro y casi liso: noche_sin_luces).
  --frente-mar: mosaico de satélite del proveedor a escala de región (estilo satélite, z < 12): el borde recto entre dos
  mares de foto es el de la plataforma continental, no un corte (borde_recto_mar, informativo).
Trama: autocorrelación por teselas de todo el cuadro (periodicidad(); crítico 12-11, mar de baldosas).
Sale con código 1 si algún fotograma no pasa. Calibrado con las capturas del usuario (img 32 y 34: borde recto ≈ 0,6–0,9
del lado corto; mancha lisa ≈ 0,45–0,6) y con fotogramas sanos del atlas (borde 0; mancha < 0,2).
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

B = 8
V = 8
UMBRAL = 2.0


def medir(ruta, umbral=UMBRAL, salto=12, frente_mar=False):
    im = np.asarray(Image.open(ruta).convert('RGB'), dtype=np.float32)
    h, w, _ = im.shape
    hu = int(h * 0.9) // B * B
    wu = w // B * B
    im = im[:hu, :wu]
    lum = 0.2126 * im[..., 0] + 0.7152 * im[..., 1] + 0.0722 * im[..., 2]
    cro = im[..., 2] - im[..., 0]
    bh, bw = hu // B, wu // B
    L = lum.reshape(bh, B, bw, B).mean(axis=(1, 3))
    C = cro.reshape(bh, B, bw, B).mean(axis=(1, 3))
    # Desviación por ventana de V×V bloques (suma acumulada 2D).
    def ventana(a):
        s = np.lib.stride_tricks.sliding_window_view(a, (V, V))
        return s.std(axis=(2, 3))
    desv = ventana(L) + 0.5 * ventana(C)
    liso = desv < umbral
    frac = float(liso.mean()) if liso.size else 0.0
    # Mayor mancha conexa (4 vecinos).
    mayor = 0
    visto = np.zeros_like(liso, dtype=bool)
    vh, vw = liso.shape
    for y0 in range(vh):
        for x0 in range(vw):
            if not liso[y0, x0] or visto[y0, x0]:
                continue
            pila = [(y0, x0)]
            visto[y0, x0] = True
            n = 0
            while pila:
                y, x = pila.pop()
                n += 1
                for yy, xx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                    if 0 <= yy < vh and 0 <= xx < vw and liso[yy, xx] and not visto[yy, xx]:
                        visto[yy, xx] = True
                        pila.append((yy, xx))
            mayor = max(mayor, n)
    mancha = mayor / max(1, liso.size)
    # Mapa de bloques lisos (un bloque es liso si alguna ventana lisa lo cubre).
    lisoB = np.zeros((bh, bw), dtype=bool)
    for dy in range(V):
        for dx in range(V):
            lisoB[dy:dy + vh, dx:dx + vw] |= liso
    # Bordes entre dos zonas lisas de color distinto: salto de color fuerte y lisos a ambos lados (a 2 bloques).
    gx = np.zeros_like(L)
    gy = np.zeros_like(L)
    gx[:, 2:-2] = np.abs(L[:, 4:] - L[:, :-4]) + 0.5 * np.abs(C[:, 4:] - C[:, :-4])
    gy[2:-2, :] = np.abs(L[4:, :] - L[:-4, :]) + 0.5 * np.abs(C[4:, :] - C[:-4, :])
    ladoX = np.zeros_like(lisoB)
    ladoY = np.zeros_like(lisoB)
    ladoX[:, 2:-2] = lisoB[:, 4:] & lisoB[:, :-4]
    ladoY[2:-2, :] = lisoB[4:, :] & lisoB[:-4, :]
    borde = ((gx > salto) & ladoX) | ((gy > salto) & ladoY)
    ys, xs = np.nonzero(borde)
    recto = 0.0
    recto_mar = 0.0
    # Frente de océano (--frente-mar, 16-11): el estilo satélite pinta el mosaico del proveedor TAL CUAL (EOX Sentinel-2
    # cloudless) y a escala de región su océano lleva el borde de la plataforma continental como un escalón de tinta recto
    # entre dos mares de foto: en Nueva York a z7 la isóbata de 200 m (Terrarium/GEBCO) va pegada a él (±10 px en 250 px) y
    # al sur de Nueva Inglaterra es casi recta de verdad; el propio EOX de esa vista da 0,54. Ese borde no cuenta; un borde
    # recto con tierra a un lado sí, y en los mares que pintamos nosotros (sin --frente-mar) todo sigue contando.
    # Calibración: sano-real-eox-nueva-york-satelite-z6, sano-nueva-york-satelite-z6 (prueba_detector_global.py).
    Rb = im[..., 0].reshape(bh, B, bw, B).mean(axis=(1, 3))
    Bb = im[..., 2].reshape(bh, B, bw, B).mean(axis=(1, 3))
    marB = (Bb - Rb > 0.06 * 255) & (L < 0.45 * 255)
    if len(xs) > 10:
        diag = int(np.hypot(bh, bw)) + 1
        mejor = 0
        mejor_mar = 0
        for grados in np.arange(0, 180, 1.5):
            ang = np.deg2rad(grados)
            rho = np.round(xs * np.cos(ang) + ys * np.sin(ang)).astype(int) + diag
            cuenta = np.bincount(rho, minlength=2 * diag + 1)
            r = int(cuenta.argmax())
            sel = rho == r
            # Longitud del tramo contiguo más largo sobre la recta (huecos ≤ 3 bloques).
            orden = np.argsort(-xs[sel] * np.sin(ang) + ys[sel] * np.cos(ang))
            t = (-xs[sel] * np.sin(ang) + ys[sel] * np.cos(ang))[orden]
            if len(t) < 2:
                continue
            largo = 1
            inicio = t[0]
            tramo = (0, 0)
            i0 = 0
            for k, (a, b) in enumerate(zip(t[:-1], t[1:])):
                if b - a > 3:
                    inicio = b
                    i0 = k + 1
                if b - inicio > largo:
                    largo = b - inicio
                    tramo = (i0, k + 1)
            if frente_mar:
                py = ys[sel][orden][tramo[0]:tramo[1] + 1]
                px = xs[sel][orden][tramo[0]:tramo[1] + 1]
                ny, nx = np.sin(ang), np.cos(ang)  # normal de la recta (en bloques: x, y)
                lados = []
                for sgn in (1, -1):
                    qy = np.clip(np.round(py + sgn * 3 * ny).astype(int), 0, bh - 1)
                    qx = np.clip(np.round(px + sgn * 3 * nx).astype(int), 0, bw - 1)
                    lados.append(marB[qy, qx])
                if (lados[0] & lados[1]).mean() >= 0.8:
                    mejor_mar = max(mejor_mar, largo)
                    continue
            mejor = max(mejor, largo)
        recto = float(mejor / min(bh, bw))
        recto_mar = float(mejor_mar / min(bh, bw))
    # Vista espacial (cielo negro + Tierra): el negro del espacio es liso por naturaleza, no un bache del mapa.
    espacio = bool((lum < 18).mean() > 0.3)
    return {'liso': round(frac, 3), 'mancha': round(mancha, 3), 'borde_recto': round(recto, 3), 'borde_recto_mar': round(recto_mar, 3),
            'ancho': w, 'alto': h, 'espacio': espacio}


def escalera(ruta, T=64):
    """Pixelado: densidad (‰) de escalones axiales rectos (borde fuerte en un eje, nada en el otro, ≥ 6 px seguidos) en
    teselas de 64 px sin estructuras densas (piezas 3D, texto). Calibrado: foto ampliada en bloques a z17 (captura PC del
    11-11) 7–9 ‰; fotos sanas ≤ 0,3 ‰; planos con titular y placas ≤ 3,7 ‰."""
    im = np.asarray(Image.open(ruta).convert('L'), dtype=np.float32)
    im = im[:int(im.shape[0] * 0.9)]
    gx = np.abs(np.diff(im, axis=1))[:-1, :]
    gy = np.abs(np.diff(im, axis=0))[:, :-1]
    vx = ((gx > 6) & (gy < 2)).astype(np.int32)
    vy = ((gy > 6) & (gx < 2)).astype(np.int32)
    k = 6
    cx = np.cumsum(vx, 0); sx = np.zeros_like(vx); sx[k:] = (cx[k:] - cx[:-k]) >= k
    cy = np.cumsum(vy, 1); sy = np.zeros_like(vy); sy[:, k:] = (cy[:, k:] - cy[:, :-k]) >= k
    st = (sx + sy) > 0
    ed = (gx > 6) | (gy > 6)
    H, W = st.shape
    tot = n = 0
    for j in range(0, H - T, T):
        for i in range(0, W - T, T):
            if ed[j:j + T, i:i + T].mean() > 0.3:
                continue
            n += 1
            tot += st[j:j + T, i:i + T].mean()
    return round(tot / max(1, n) * 1000, 3)


def campo_foto(ruta, nit, umbral):
    """Campo de cultivo de foto real a escala de calle (29-11, encargo jarkov-nuuk-real; juez absoluto del coordinador).

    Un campo sembrado en una foto aérea de 0,3–1 m es liso a 2 px: la foto de Esri de Járkov z17 del encuadre del barrido,
    inclinada 45°, da nitidez 3,53 (umbral 6,5) y el detector la daba por borrón; para pasarlo el campo pintado llevaba
    vetas de siembra el doble de marcadas que la foto (líneas 0,63 frente a 0,40). Lo que separa la foto real de un campo
    de su misma foto AMPLIADA es la caída del detalle de 4 px frente al de 8 px (mediana del |Laplaciano| con la imagen
    reducida ×2 y ×4): Esri real 0,88, Esri ampliada ×2 0,48, EOX ×16 0,50. Solo cuenta en lo que es un campo (franja
    cercana de execution/medir_campo.py: sin motas —≤ 0,6 ‰ claras y oscuras: Esri 0,06—, luz 0,2–0,6, verde o pardo con
    G ≥ R y B < G), con al menos 0,45 × el umbral: la nieve, la selva, la noche y las cartas lisas siguen cayendo
    (malo-borron-* de scripts/qa/referencias-detector: chamonix, selva, noche dramática, hipsométrico).
    """
    if nit is None or nit < 0.45 * umbral:
        return False
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from medir_campo import medir as medir_campo_
    c = medir_campo_(ruta)
    col = c['color']
    if not (c['motas'] <= 0.6 and c['motas_osc'] <= 0.6 and 0.2 <= c['luz'] <= 0.6 and c['G/R'] >= 1.0 and col[2] < col[1]):
        return False
    im = Image.open(ruta).convert('L')
    w, h = im.size
    a = np.asarray(im.resize((960, round(960 * h / w)), Image.BILINEAR), dtype=np.float32)
    H, W = a.shape
    b = a[int(H * .3):int(H * .75), int(W * .05):int(W * .95)]

    def lap_red(k):
        r = np.asarray(Image.fromarray(b).resize((b.shape[1] // k, b.shape[0] // k), Image.BOX), dtype=np.float32)
        return float(np.median(np.abs(r[1:-1, 1:-1] * 4 - r[:-2, 1:-1] - r[2:, 1:-1] - r[1:-1, :-2] - r[1:-1, 2:])))
    return lap_red(2) / max(lap_red(4), 1e-3) >= 0.75


def nitidez(ruta, sin_mar_carta=False, sin_tinta=False, foto=False):
    """Detalle a escala de 2 px (mediana del |Laplaciano| por bloques en la banda central, sin el desenfoque de lente de
    arriba y abajo), siempre a 960 de ancho (el cazador renderiza a 960×540 y el circuito a 1920×1080). Borrón de foto
    sobreescalada, mar liso o lámina beige: < 6,5 (barrido global 11-11: sanos 7,6–36; z17 sin relevo ≤ 6; atlas liso
    0,1–3). Normalizada por luminancia (escenas oscuras de hiperreal, Járkov z10: referencia 0,4, como mucho ×2,5)."""
    im = Image.open(ruta).convert('L')
    w, h = im.size
    a = np.asarray(im.resize((960, round(960 * h / w)), Image.BILINEAR), dtype=np.float32)
    H, W = a.shape
    c = a[int(H * .3):int(H * .75), int(W * .05):int(W * .95)]
    l = np.abs(c[1:-1, 1:-1] * 4 - c[:-2, 1:-1] - c[2:, 1:-1] - c[1:-1, :-2] - c[1:-1, 2:])
    T = 16
    hh, ww = l.shape
    bl = l[:hh // T * T, :ww // T * T].reshape(hh // T, T, ww // T, T).mean((1, 3))
    med_l = float(c.mean()) / 255
    if sin_tinta:
        # Estilos de carta (14-11, barrido global completo, atlas z17): un plano impreso es tinta PLANA a propósito (manzanas,
        # solares, papel) con bordes nítidos, y la mediana del cuadro salía de la tinta: el Sanborn de Santa Mónica (1918,
        # Library of Congress) inclinado 45° daba 1,65 (borrón) y el plano de Nueva York del atlas, ya nítido, 6,46. Se mide
        # el detalle donde lo hay: fuera los bloques de tinta plana (desviación < 1,5 niveles) y los de mar de carta. Real:
        # Santa Mónica 15,0, Nueva York 1920 26,5; el mismo plano ampliado ×2 / ×3 / ×4: 6,1 / 3,0 / 2,0 (cae con el
        # umbral de siempre, 6,5). Si casi todo es tinta plana (< 20 % con detalle), None: lo juzgan liso y mancha.
        rgb = np.asarray(Image.open(ruta).convert('RGB').resize((960, round(960 * h / w)), Image.BILINEAR), dtype=np.float32)
        rgb = rgb[int(H * .3):int(H * .75), int(W * .05):int(W * .95)][1:-1, 1:-1][:hh // T * T, :ww // T * T]
        lum = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
        mar = ((rgb[..., 2] - rgb[..., 0] > 12) & (lum > 115)).reshape(hh // T, T, ww // T, T).mean((1, 3)) > 0.5
        cc = c[1:-1, 1:-1][:hh // T * T, :ww // T * T].reshape(hh // T, T, ww // T, T)
        detalle = (cc.std((1, 3)) >= 1.5) & ~mar
        if detalle.mean() < 0.2:
            return None
        med_s = float(cc.mean((1, 3))[detalle].mean()) / 255
        return round(float(np.median(bl[detalle])) * min(2.5, 0.4 / max(0.16, med_s)), 2)
    if sin_mar_carta:
        # Solo el suelo (14-11, barrido global, Marsella atlas z17): el mar de carta es liso a propósito (tinta de imprenta)
        # y, si ocupa media banda, la mediana salía de él (2,7) aunque el suelo tuviera textura (12). Bloques con más de la
        # mitad de mar de carta (azul > rojo + 12, luz > 0,45, como mar_carta) no cuentan; sin suelo bastante, None.
        rgb = np.asarray(Image.open(ruta).convert('RGB').resize((960, round(960 * h / w)), Image.BILINEAR), dtype=np.float32)
        rgb = rgb[int(H * .3):int(H * .75), int(W * .05):int(W * .95)][1:-1, 1:-1][:hh // T * T, :ww // T * T]
        lum = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
        mar = ((rgb[..., 2] - rgb[..., 0] > 12) & (lum > 115)).reshape(hh // T, T, ww // T, T).mean((1, 3)) > 0.5
        if (~mar).mean() < 0.2:
            return None
        # Normalizada por la luz del propio suelo (el mar de carta claro subía la media y rebajaba la nitidez del suelo).
        med_s = float(c[1:-1, 1:-1][:hh // T * T, :ww // T * T].reshape(hh // T, T, ww // T, T).mean((1, 3))[~mar].mean()) / 255
        return round(float(np.median(bl[~mar])) * min(2.5, 0.4 / max(0.16, med_s)), 2)
    # Foto (sin --carta, 17-11): solo se SUBE la de una escena oscura. Con 0,4 / luz para todo, una foto clara salía penalizada
    # (Sahara de Tamanrasset, foto real de EOX a z10, luz 0,72: ×0,56 → 5,6, «borrón»; la de Esri, 9,9). Con el tope en 1 la
    # foto real pasa (EOX 9,8 · Esri 14) y la misma ampliada ×2 sigue cayendo (2,9 · 4,0): referencias-detector/*-sahara-*.
    # En las cartas (papel claro y liso a propósito) sigue la de siempre.
    k = 0.4 / max(0.16, med_l)
    return round(float(np.median(bl)) * min(2.5, max(1.0, k) if foto else k), 2)


def luz_banda(ruta):
    """Luminancia media (0–1) de la banda central que mide nitidez() (a 960 de ancho)."""
    im = Image.open(ruta).convert('L')
    w, h = im.size
    a = np.asarray(im.resize((960, round(960 * h / w)), Image.BILINEAR), dtype=np.float32) / 255
    H, W = a.shape
    return float(a[int(H * .3):int(H * .75), int(W * .05):int(W * .95)].mean())


def rayas(ruta):
    """Rayas periódicas (grano con dirección): FFT 2D del paso alto en la banda central; energía en una franja estrecha
    del eje vertical de frecuencias (rayas horizontales) o del horizontal, frente a la del anillo a esa misma frecuencia."""
    im = Image.open(ruta).convert('L')
    a = np.asarray(im.resize((960, round(960 * im.size[1] / im.size[0])), Image.BILINEAR), dtype=np.float32)
    H, W = a.shape
    c = a[int(H * .3):int(H * .75), int(W * .2):int(W * .8)].copy()
    # Fuera los rótulos (17-11): en una escena de poco detalle (selva del Congo en foto, luz 0,16) la cartela clara del pin
    # en el centro del cuadro (texto y caja horizontales, 100 niveles sobre el suelo) cargaba el eje vertical de la FFT y
    # daba «rayas» 9,3 a una foto sin rayas (sin el rótulo: 1,4; EOX real del sitio: 1,4–1,6). Lo que se sale del suelo más
    # de 6 desviaciones robustas (y 25 niveles) por ENCIMA, en bloque macizo, y su entorno de 3 px se sustituye por la mediana: en una escena con detalle
    # (ciudad, relieve) la desviación es grande y no se quita nada; unas rayas de verdad del suelo no se salen tanto.
    med = float(np.median(c))
    mad = float(np.median(np.abs(c - med))) * 1.4826
    fuera = (c - med) > max(25.0, 6 * mad)  # cartelas claras sobre el suelo (las oscuras de un mapa claro no son rótulos)
    if fuera.any():
        # Solo los bloques MACIZOS (cartelas: > 50 % de una ventana de 9×9 fuera): las líneas finas de un mapa (carreteras y
        # rótulos sueltos del documental de Nueva York) no se tocan; quitarlas dejaba parches lisos que sí daban rayas (15).
        ii = np.pad(fuera.astype(np.float32), 4).cumsum(0).cumsum(1)
        ii = np.pad(ii, ((1, 0), (1, 0)))
        dens = (ii[9:, 9:] - ii[:-9, 9:] - ii[9:, :-9] + ii[:-9, :-9]) / 81
        f = fuera & (dens > 0.5)
        for _ in range(3):
            f[1:, :] |= f[:-1, :]; f[:-1, :] |= f[1:, :]; f[:, 1:] |= f[:, :-1]; f[:, :-1] |= f[:, 1:]
        if f.any() and f.mean() < 0.25:
            c[f] = med
    c = c - c.mean()
    win = np.outer(np.hanning(c.shape[0]), np.hanning(c.shape[1]))
    F = np.abs(np.fft.fftshift(np.fft.fft2(c * win))) ** 2
    h, w = F.shape
    fy, fx = np.meshgrid(np.fft.fftshift(np.fft.fftfreq(h)), np.fft.fftshift(np.fft.fftfreq(w)), indexing='ij')
    r = np.hypot(fx, fy)
    anillo = (r > 0.05) & (r < 0.3)
    ejeV = anillo & (np.abs(fx) < 0.006)
    ejeH = anillo & (np.abs(fy) < 0.006)
    v, hz = F[ejeV].mean(), F[ejeH].mean()
    # Asimetría: unas rayas de una sola dirección cargan un eje y no el otro (los rótulos y calles cargan los dos).
    return round(float(max(v, hz) / max(min(v, hz), 1e-6)), 2)


def periodicidad(ruta, T=192, coherente=False):
    """Trama repetida (crítico 12-11, mar «de videojuego de los 90»: un relleno de baldosas): autocorrelación del paso
    alto en teselas de T px de TODO el cuadro (a 960 de ancho). Un dibujo que se repite da un pico secundario alto a la
    distancia del periodo; el oleaje, el relieve y las ciudades reales decaen sin picos. Se devuelve el pico secundario
    (desplazamiento ≥ 10 px) en la mediana de las teselas con textura (las lisas no cuentan). Calibrado (prominencia del pico): mar
    con ee-mar-oleaje 0,39–0,77; fotos y planos sanos ≤ 0,18; agua procedural nueva ≤ 0,25.
    coherente (29-11, juez del PC: MAR-TRAMA 0,22 en t72/t74 del reel Necoclí → ISS): un dibujo que se REPITE da el mismo
    desplazamiento en muchas teselas (normal map de Urabá: (±33, ±24) en 6 de 9 teselas con pico); un campo de cúmulos
    dispersos (VIIRS real, sobre el mar) da picos casuales entre nubes sueltas, cada tesela con otro desplazamiento, y
    más cuanto más se amplía la caja de agua (a 672 px de ancho la tira de agua de 332 × 94 px se estira ×2,9: 0,22; el
    mismo cuadro a 1920, ≤ 0,12). Con coherente, si el desplazamiento dominante (±, a ≤ 3 px o al 10 % de su largo) no
    reúne COHERENCIA_MIN teselas y COHERENCIA_FRAC de la prominencia de las teselas con pico, no hay trama (0); si los
    reúne, la medida de siempre."""
    im = Image.open(ruta).convert('L')
    a = np.asarray(im.resize((960, round(960 * im.size[1] / im.size[0])), Image.BILINEAR), dtype=np.float32)
    a = a[:int(a.shape[0] * 0.9)]
    # Paso alto: resta una media de 9 px (quita viñeta y degradados).
    k = 9
    c = np.cumsum(np.cumsum(np.pad(a, ((k, k), (k, k)), mode='edge'), 0), 1)
    c = np.pad(c, ((1, 0), (1, 0)))
    m = (c[2 * k + 1:, 2 * k + 1:] - c[:-2 * k - 1, 2 * k + 1:] - c[2 * k + 1:, :-2 * k - 1] + c[:-2 * k - 1, :-2 * k - 1]) / (2 * k + 1) ** 2
    hp = a - m[:a.shape[0], :a.shape[1]]
    H, W = hp.shape
    yy, xx = np.meshgrid(np.arange(T) - T // 2, np.arange(T) - T // 2, indexing='ij')
    lejos = (np.hypot(yy, xx) >= 10) & (np.hypot(yy, xx) <= T // 3)
    picos, lags = [], []
    total = 0
    for j in range(0, H - T + 1, T // 2):
        for i in range(0, W - T + 1, T // 2):
            t = hp[j:j + T, i:i + T]
            t = t - t.mean()
            total += 1
            if t.std() < 2.0:
                continue
            F = np.fft.fft2(t)
            ac = np.fft.fftshift(np.real(np.fft.ifft2(np.abs(F) ** 2)))
            ac /= max(ac[T // 2, T // 2], 1e-6)
            # Prominencia: un relieve suave o un oleaje alargado también correlan a 10 px (decaen poco a poco); una trama
            # da un pico que SUBE otra vez tras un valle. Se mide cada máximo candidato contra el mínimo del rayo que lo
            # une al centro.
            cand = np.argsort(np.where(lejos, ac, -9.0).ravel())[-6:]
            mejor, lag = 0.0, (0, 0)
            for k in cand:
                py, px = divmod(int(k), T)
                dy, dx = py - T // 2, px - T // 2
                f = np.linspace(0.15, 0.95, 24)
                valle = ac[(T // 2 + np.round(dy * f)).astype(int), (T // 2 + np.round(dx * f)).astype(int)].min()
                if float(ac[py, px] - valle) > mejor:
                    mejor, lag = float(ac[py, px] - valle), (dy, dx)
            picos.append(mejor)
            lags.append(lag)
    # Un cuadro casi liso (un rótulo sobre el mar) no tiene trama que medir: eso lo juzgan liso/mancha/nitidez.
    if len(picos) < max(4, 0.25 * total):
        return 0.0
    if coherente:
        con = [n for n, p in enumerate(picos) if p >= PICO_TESELA]
        # Mismo desplazamiento (o su opuesto) a ≤ 3 px o ≤ 10 % de su largo (con la cámara inclinada el periodo de una trama
        # cambia algo con la profundidad de una tesela a otra; con más holgura, los picos casuales empiezan a casar).
        def igual(a, b):
            tol = max(3.0, 0.1 * float(np.hypot(*a)))
            return min(np.hypot(a[0] - b[0], a[1] - b[1]), np.hypot(a[0] + b[0], a[1] + b[1])) <= tol
        # El desplazamiento dominante (el que reúne más prominencia) tiene que juntar ≥ COHERENCIA_MIN teselas y
        # ≥ COHERENCIA_FRAC de la prominencia de todas las teselas con pico; si no, no hay dibujo repetido.
        if not con:
            return round(float(np.median(picos)), 3)
        grupos = [[m for m in con if igual(lags[n], lags[m])] for n in con]
        g = max(grupos, key=lambda x: sum(picos[m] for m in x))
        if len(g) < COHERENCIA_MIN or sum(picos[m] for m in g) < COHERENCIA_FRAC * sum(picos[m] for m in con):
            return 0.0
    return round(float(np.median(picos)), 3)


# Periodicidad coherente (29-11): pico de una tesela que cuenta como «con trama», teselas mínimas del desplazamiento dominante y
# fracción de la prominencia que debe reunir. Medido con tolerancia del 10 %: malos conocidos (normal map de Urabá z15, oleaje
# de baldosas de Marsella z15, malo-trama-*) 0,42–1,0; cúmulos VIIRS del reel (16:9 t72–75 a 672, 9:16 t49, t50, t66) ≤ 0,27.
PICO_TESELA = 0.12
COHERENCIA_MIN = 3
COHERENCIA_FRAC = 0.35


def mar_carta(ruta):
    """Fracción del cuadro que es mar de carta: tinta azul/turquesa clara y poco saturada (azul > rojo + 12, luz > 0,45)."""
    a = np.asarray(Image.open(ruta).convert('RGB').resize((480, 270)), dtype=np.float32) / 255
    a = a[:int(a.shape[0] * 0.9)]
    lum = a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    return round(float(((a[..., 2] - a[..., 0] > 0.047) & (lum > 0.45)).mean()), 3)


def mar_abierto(ruta):
    """Fracción del cuadro que es mar abierto de foto: azul oscuro (azul > rojo + 0,06, luz < 0,45). Con la cámara
    inclinada la perspectiva aplasta en vertical cualquier textura (rayas de la FFT 6–7) y el oleaje real es suave
    (nitidez ~3): en una foto aérea de océano abierto pasa igual (12-11, Pacífico hiperreal). Exime de borrón y rayas,
    nunca de trama; de liso y mancha solo a escala regional (--regional, 14-11): el mar claro y plano de antes
    (malo-liso-pacifico-z10) sigue cayendo porque no es azul oscuro de foto."""
    a = np.asarray(Image.open(ruta).convert('RGB').resize((480, 270)), dtype=np.float32) / 255
    a = a[:int(a.shape[0] * 0.9)]
    lum = a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    return round(float(((a[..., 2] - a[..., 0] > 0.06) & (lum < 0.45)).mean()), 3)


def contacto_recto(ruta, fondo=None, T=24, R=0.6, D=3, lados=4, capa=False, mascara=None):
    """Corte recto de partículas contra el suelo, la mesa o una fachada (three-humo-suave, 23-12): la bocanada es un cuadro de
    cara a la cámara y, sin suavizar, la superficie que cruza su plano la corta en una RECTA. Borde recto entre la nube y lo
    que queda al otro lado: paso de luz ABRUPTO saliendo de la nube (≥ T niveles en 2·D px y ≥ R veces el paso en 6·D px:
    una base que se funde en un degradado no cuenta), con nube en su lado (con `fondo`, el mismo fotograma sin partículas: la
    diferencia es la presencia del humo; sin él, nube = clara y poco saturada) y la recta a ±30° del borde: la nube encima
    del suelo y, con lados=4, también al lado de una fachada (el cuadro girado 90°, 180° y 270°). Hough como en medir(): el
    tramo recto contiguo más largo (huecos ≤ 3 px) / lado corto del recorte.
    capa=True: la imagen es SOLO la capa de partículas sobre negro (las superficies que tapan, en la profundidad y negras):
    la luz es la presencia del humo y el fondo no mete bordes (el horizonte detrás de la nube no es un corte). `mascara`:
    lo que tapa en blanco sobre negro; a ≤ 4 px de su silueta no cuenta (una pared o la mesa delante del humo lo tapan de
    verdad, también en la foto; el corte es el de DENTRO de la superficie, donde el cuadro de la bocanada la atraviesa).
    Calibración (scripts/prueba-humo-suave.mjs): las fotos del despegue del IFT-5 dan poco (la base de la nube real no tiene
    borde); la nube y el humo de main contra el suelo y la fachada del banco, mucho."""
    im = np.asarray(Image.open(ruta).convert('RGB'), dtype=np.float32)
    L = im @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    if capa:
        S = P = L
    elif fondo is not None:
        fb = np.asarray(Image.open(fondo).convert('RGB'), dtype=np.float32)
        P = np.abs(im - fb).max(axis=2)
        S = P
    else:
        mx, mn = im.max(axis=2), im.min(axis=2)
        sat = (mx - mn) / np.maximum(mx, 1)
        S = L
        P = np.where((sat < 0.25) & (L > 120), L, 0)
    fuera = np.zeros(L.shape, dtype=bool)
    if mascara is not None:
        M = np.asarray(Image.open(mascara).convert('L'), dtype=np.float32) > 128
        sil = np.zeros_like(M)
        sil[1:] |= M[1:] != M[:-1]
        sil[:, 1:] |= M[:, 1:] != M[:, :-1]
        for _ in range(2 * D + 4):
            g = sil.copy()
            g[1:] |= sil[:-1]; g[:-1] |= sil[1:]; g[:, 1:] |= sil[:, :-1]; g[:, :-1] |= sil[:, 1:]
            sil = g
        fuera = sil
    lado = min(L.shape)
    mejor = 0
    for k in range(lados):
        Sk, Pk, Fk = np.rot90(S, k), np.rot90(P, k), np.rot90(fuera, k)
        h, w = Sk.shape
        s2 = np.zeros_like(Sk)
        s8 = np.zeros_like(Sk)
        s2[D:-D] = Sk[:-2 * D] - Sk[2 * D:]
        s8[3 * D:-3 * D] = np.abs(Sk[:-6 * D] - Sk[6 * D:])
        arriba = np.zeros_like(Pk)
        arriba[D:] = Pk[:-D]
        ys, xs = np.nonzero((s2 >= T) & (s2 >= R * s8) & (arriba > 20) & ~Fk)
        if len(xs) < 10:
            continue
        diag = int(np.hypot(h, w)) + 1
        for grados in np.arange(60, 121, 1.5):
            a = np.deg2rad(grados)
            rho = np.round((xs * np.cos(a) + ys * np.sin(a)) / 2).astype(int) + diag
            r = int(np.bincount(rho).argmax())
            sel = rho == r
            t = np.sort(-xs[sel] * np.sin(a) + ys[sel] * np.cos(a))
            largo, ini = 0, t[0] if len(t) else 0
            for p, q in zip(t[:-1], t[1:]):
                if q - p > 3:
                    ini = q
                largo = max(largo, q - ini)
            mejor = max(mejor, largo)
    return round(float(mejor / lado), 3)


def noche_sin_luces(ruta):
    """Noche sin luces (estilos luces, noche y noche dramática; --noche, 15-11): cuadro oscuro (mediana de luminancia < 0,2)
    sin luz de ciudad (< 0,5 % de píxeles encendidos y CÁLIDOS: luminancia > 0,3 y rojo > azul + 0,08; los rótulos blancos no
    cuentan). Así es la realidad: el suelo sin luces de noche es oscuro y casi liso (referencias/noche/FUENTES.md): el Black
    Marble de la NASA en la selva del Congo a su resolución (luminancia 0,044, 98 % de celdas planas) y la tierra a la luz
    de la luna llena en la foto de la ISS ISS023-E-29061 (0,03, desviación por bloques 0,011, bajo el umbral de «plano»).
    Exime de liso, mancha, borrón y rayas; nunca de trama ni de borde recto. Devuelve (bool, fracción de luz cálida)."""
    a = np.asarray(Image.open(ruta).convert('RGB').resize((480, 270)), dtype=np.float32) / 255
    a = a[:int(a.shape[0] * 0.9)]
    lum = a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    calida = float(((lum > 0.3) & (a[..., 0] > a[..., 2] + 0.08)).mean())
    return bool(np.median(lum) < 0.2 and calida < 0.005), round(calida, 4)


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    opt = {a.split('=')[0][2:]: a.split('=')[1] for a in argv if a.startswith('--') and '=' in a}
    lim = {'liso': float(opt.get('max-liso', 0.5)), 'mancha': float(opt.get('max-mancha', 0.35)), 'borde_recto': float(opt.get('max-borde', 0.25))}
    # pixelado: solo informativo (las aristas de piezas 3D en diagonal y las carreteras dan escalones de antialias; no
    # separa a ciegas una foto en bloques de un plano sano con plataforma). Se puede exigir con --max-pixelado=N.
    if 'max-pixelado' in opt:
        lim['pixelado'] = float(opt['max-pixelado'])
    # Barrido global 11-11: el detector daba «OK» a borrones de z17, láminas lisas y grano rayado. Nitidez mínima 6
    # (sanos 9–36) y rayas máximo 4,6 (asimetría de ejes de la FFT; sanos 1–4,3 en atlas con relieve).
    min_nitidez = float(opt.get('min-nitidez', 6.5))
    max_rayas = float(opt.get('max-rayas', 5.0))
    max_trama = float(opt.get('max-trama', 0.3))
    fallos = 0
    res = {}
    for r in args:
        m = medir(r, frente_mar='--frente-mar' in argv)
        m['pixelado'] = escalera(r)
        m['nitidez'] = nitidez(r, foto='--carta' not in argv)
        m['rayas'] = rayas(r)
        m['trama'] = periodicidad(r)
        # Estilos de carta (--carta: atlas, documental, gráficos): el mar es una tinta lisa como en un atlas impreso
        # (decisión 12-11, referente: relieve del Mediterráneo de la CIA). Se mide la fracción de mar (azul claro) y, si
        # domina, liso/mancha/borrón no cuentan; la trama, el borde recto y las rayas siguen contando.
        m['mar_carta'] = mar_carta(r) if '--carta' in argv else 0.0
        exento = {'liso', 'mancha'} if m['mar_carta'] > 0.3 else set()
        m['mar_abierto'] = mar_abierto(r)
        # Océano de foto a escala regional (--regional: el cazador lo pasa a zoom < 12, ≥ ~40 m por píxel del cuadro de 960):
        # el mar de fondo (150–300 m) y el mar de viento caben en 1–2 px y el océano real es un azul uniforme (14-11:
        # Sentinel-2 del Pacífico junto a −140°, −10° a 40 m/px, desviación por ventanas 1,3 y liso 0,86; mosaicos EOX y
        # Esri a z6–z10, lisos casi por completo). Allí liso y mancha no son un bache; trama y borde recto siguen contando,
        # y el mar claro y plano de carta pintado en un estilo de foto (malo-liso-pacifico-z10, luz > 0,45) no es océano.
        regional = '--regional' in argv and m['mar_abierto'] > 0.85
        if regional:
            exento = exento | {'liso', 'mancha'}
        m['noche_sin_luces'], m['luz_calida'] = noche_sin_luces(r) if '--noche' in argv else (False, None)
        if m['noche_sin_luces']:
            exento = exento | {'liso', 'mancha'}
        malo = [] if m['espacio'] else [k for k, v in lim.items() if m[k] > v and k not in exento]
        oceano = m['mar_abierto'] > 0.85 and not malo
        # Con mar de carta, nitidez del SUELO solo informativa (el mar es liso a propósito y rebaja la mediana del cuadro).
        # No juzga el borrón (lo juzga nitidez_detalle en los estilos de carta, que ya deja fuera el mar y la tinta plana).
        m['nitidez_suelo'] = nitidez(r, sin_mar_carta=True) if m['mar_carta'] > 0.3 else None
        nit = m['nitidez']
        # Carta: el borrón y las rayas se juzgan con el detalle de lo que no es tinta plana (nitidez(sin_tinta=True)).
        if '--carta' in argv:
            m['nitidez_detalle'] = nitidez(r, sin_tinta=True)
            if m['nitidez_detalle'] is not None:
                nit = m['nitidez_detalle']
        # El mar de carta exime de liso y mancha y, a medias, del borrón (15-11, barrido de los 16 estilos): el hipsométrico de
        # Nueva York y Marsella a z10 era un velo ampliado ×16 (nitidez de detalle 2,7 y 3,6) y salía «BIEN» porque su tierra
        # verdeazulada (146, 179, 179) contaba como mar de carta > 0,3 y la exención se saltaba el borrón entero. El mar de
        # carta no se separa bien de una tierra así, ni de las isobatas suaves (Nuuk atlas z10, tierra nítida: detalle 5,7;
        # z6: 2,5), así que con él el borrón cuenta solo si el detalle cae por debajo de 0,6 × el umbral (3,9 a z10, 1,8 a z6).
        # Calibración: malo-borron-*-hipsometrico-z10 caen; sano-groenlandia-atlas-z6/z10 pasan (prueba_detector_global.py).
        det = m.get('nitidez_detalle')
        borron_carta = bool(exento) and not regional and det is not None and det < 0.6 * min_nitidez
        # Escena clara a escala de continente (17-11, z < 9: --min-nitidez por debajo del de siempre): el desierto real a
        # 2 km por píxel es liso de verdad (Sahara de Tamanrasset a z6: EOX 1,39, Esri 2,73, luz 0,83–0,93) y caía con el
        # umbral de 3; allí cuenta 0,4 × el umbral (1,2): la foto real pasa y la misma ampliada ×2 (EOX 0,67) sigue cayendo.
        umbral_nit = min_nitidez * 0.4 if '--carta' not in argv and min_nitidez < 6.5 and luz_banda(r) >= 0.45 else min_nitidez
        # Campo de cultivo de foto real (29-11): liso a 2 px como la foto de Esri, pero sin la caída de una ampliación.
        # También con --carta: Tierra va como carta en el cazador y a escala de calle es foto (Járkov z17, detalle 5,6); las
        # cartas lisas no son campo (luz > 0,6, motas, o sin la caída de detalle de una foto: malo-borron-*-atlas-*).
        m['campo_foto'] = bool(nit is not None and nit < umbral_nit and campo_foto(r, nit, umbral_nit))
        if not m['espacio'] and not oceano and ((nit < umbral_nit and not exento and not m['campo_foto']) or borron_carta):
            malo.append('borron')
        # Rayas solo cuentan en zonas de poco detalle (el grano rayado sobre un borrón; los campos y calles reales también
        # cargan un eje de la FFT pero con mucho detalle). Con mar de carta (> 0,3, el mismo umbral que exime liso y
        # mancha) no cuentan: con la cámara inclinada la costa y las calles paralelas a ella cargan un eje de la FFT y el
        # mar liso no aporta el otro (14-11: Marsella atlas z17 a 45°, rayas 6,1 con el suelo nítido; un plano impreso
        # real con su costa —Sanborn de Santa Mónica, 1918, Library of Congress— inclinado igual da 107–440).
        if not m['espacio'] and m['rayas'] > max_rayas and nit < 8 and m['mar_carta'] <= 0.3 and not oceano and not m['noche_sin_luces']:
            malo.append('rayas')
        # Trama repetida en cualquier parte del cuadro (mar, tierra, cielo): siempre es un fallo (regla 1).
        if m['trama'] > max_trama:
            malo.append('trama')
        m['bien'] = not malo
        m['fallos'] = malo
        res[r] = m
        if malo:
            fallos += 1
        if '--json' not in argv:
            print(f"{'ESPACIO' if m['espacio'] else 'BIEN' if not malo else 'BACHE'} {Path(r).name}: liso {m['liso']} · mancha {m['mancha']} · borde recto {m['borde_recto']} · pixelado {m['pixelado']} · nitidez {m['nitidez']}{' (detalle ' + str(m['nitidez_detalle']) + ')' if m.get('nitidez_detalle') is not None else ''} · rayas {m['rayas']} · trama {m['trama']}"
                  + (f"  ← {', '.join(malo)}" if malo else ''))
    if '--json' in argv:
        print(json.dumps(res, ensure_ascii=False))
    return 1 if fallos else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
