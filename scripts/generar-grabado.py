#!/usr/bin/env python3
"""Relieve grabado de Electric Eye: relieve/grabado/{z}/{x}/{y}.webp (niveles 0–6), tinta sepia transparente.

Estilo «Grabado / papel antiguo» (src/estilos.ts): sin datos nuevos, del mismo modelo de elevación que el relieve fijo
(Terrarium de Mapzen/Joerd, AWS Terrain Tiles). Cada nivel se calcula de la elevación de SU nivel, así el trazo
mide lo mismo en pantalla a cualquier zoom, como en una lámina impresa a esa escala.

Cómo se dibuja (referente: «Lago Titicaca», R. E. Baluarte sobre Raimondi, 1893, 1:500 000, Library of Congress
gdcwdl.wdl_15667, dominio público; y los atlas grabados del XIX, Lehmann y sus herederos):
  · Normales (hachures): trazos finos que BAJAN POR LA LÍNEA DE MÁXIMA PENDIENTE, curvándose con ella, más gruesos cuanto
    más empinada y más en sombra (luz del noroeste).
  · Filas: los trazos van de una curva de nivel a la siguiente (largo = distancia entre curvas: cortos en lo empinado,
    largos en lo suave) y cada fila se graba aparte: sus trazos NO siguen alineados con los de la fila de arriba.
  · Separación regular a ojo, nunca con periodo fijo: la mano del grabador la varía un poco y las líneas ondulan.
  · Llanuras sin tinta: el papel queda limpio.
Antes (hasta el 16-11) la tinta eran 8 rejillas rectas de periodo fijo en coordenadas globales: la misma raya seguía
alineada de fila en fila y se repetía como un sello (Cusco z6: trama 0,35; el grabado real de 1893 a la misma escala de
dibujo, 0,12–0,27), y los trazos medían ~4 px (comas). Ahora cada trazo nace en una curva de nivel (donde la corta una raya
de una rejilla deformada con ruido suave y desfasada por curva: separación regular a ojo, sin periodo) y se traza cuesta
abajo por la línea de máxima pendiente generalizada hasta la curva siguiente o hasta chocar con otro trazo; otras pasadas
en curvas intermedias rellenan donde las líneas se abren (scripts/prueba-grabado-trazos.py).

Vaguadas y densidad (16-11, pulido): donde las líneas de bajada convergen (eje de la vaguada) el buril se levanta y el
trazo acaba, como en el grabado de 1893, que deja el fondo del valle en blanco o con el río; antes los trazos de las dos
laderas giraban al llegar al eje y seguían por él (nervadura oscura con las líneas en espiga, tinta del eje / ladera
0,68–0,82 → 0,23–0,34). Y la tinta llega a las laderas suaves y las líneas vecinas no se cortan entre sí al converger
apenas: densidad y tono medidos contra el referente con execution/medir_grabado.py (tinta 0,21 → 0,32; real 0,35).

Crestas y cimas (21-12, encargo grabado-crestas): el grabado de 1893 deja la arista de cada cresta como una costura de
papel y la cima de cada pico aislado en blanco, con los trazos de alrededor saliendo en rayos (un cono); los nuestros
eran espinas de helecho (las líneas de las dos laderas subían hasta tocarse en el eje) y el pico, una mancha más. Ahora:
  · Crestas: donde las líneas de bajada DIVERGEN (divergencia del campo a σ 8 px > 1/RADIO_CRESTA) la línea que sube se
    para y no se siembra: queda la costura en blanco, el simétrico de las vaguadas.
  · Cimas (`cimas`, `conos`): un pico que domina todo su anillo (14 px) con ≥ GRADOS_CIMA de pendiente exagerada hacia lo
    más alto del anillo tiene un disco blanco de RADIO_CIMA px y, hasta RADIO_CONO px, la dirección de las líneas pasa a
    ser la radial (meseta suave: rayos rectos); los rayos se siembran en el borde del disco cada SEP_RAYO px con una fase
    global (hash de la cima en el mundo) antes de las rondas, sin filtro de zona, y un poco más finos (ANCHO_RAYO).
Medido con execution/medir_grabado.py en Cusco / Chamonix a z7 (real: Baluarte, 18 conos marcados a mano): cima 1,20 /
0,97 → 0,06 / 0,06 (real 0,09), rayos 0,03 / 0,00 → 0,53 / 0,45 (real 0,21), tinta de la cresta / ladera 0,59 / 0,75 →
0,08 / 0,12, con la separación (4,75), los fundidos (≤ 0,15), el largo (≥ 22), el tono y la costura como estaban
(SEP 2,85 → 2,8 y LARGO_MIN 10 → 12 para no perder separación con el papel que dejan las costuras).

Tamaño en git (16-11): relieve/grabado pesa ~55 MB (z6: ~43 MB, 1509 teselas) y cada vez que cambia el generador se
vuelve a subir entero. Servirlo desde el servidor o generarlo a demanda NO es sencillo hoy: el generador es Python con
numpy/scipy (filtros gaussianos, map_coordinates, unique por filas) y en el PC del usuario no hay Python (instalar.ps1 solo
pone Node); habría que portarlo a Node con pruebas de equivalencia (las semillas y los choques dependen del orden y del
redondeo: una tesela portada saldría parecida, no igual) o bajar z6 de un paquete aparte (Git LFS o un adjunto de una
versión publicada, con descarga y caché en $EE_DATOS_GRANDES como las teselas GEBCO). Propuesta: z0–5 (~12 MB) siguen en
git; z6 pasa a un paquete descargable bajo demanda por servidor/iniciar.mjs → $EE_DATOS_GRANDES/grabado, con respaldo a
z5 ampliada si no hay red. Lo decide el usuario (hospedaje del paquete).

Elevación: $EE_DATOS_GRANDES/terrarium/{z}/{x}/{y}.png (la caché compartida del servidor); si falta, se baja de AWS.
Uso: python3 scripts/generar-grabado.py [--destino=carpeta] [--niveles=5,6] [--parte=i/n] [z x y]   (sin z x y: niveles 0–6)
"""
import math
import os
import sys
import time
import urllib.request

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter, uniform_filter

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
OPC = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--') and '=' in a)
DG = os.environ.get('EE_DATOS_GRANDES') or '/tmp/claude-0/datos-grandes'
ORIGEN = OPC.get('dem') or os.path.join(DG, 'terrarium')
URL_DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
DESTINO = OPC.get('destino') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'relieve', 'grabado')
TINTA = (74, 48, 28)
# Hasta z6 (16-11): con solo z0–5, a z7 (el «z6» de un vídeo a 1080) la tesela z5 salía ampliada ×4 y los trazos eran
# comas gordas de 9 px repetidas como un sello. Con z6, a z7 la tesela va ×2 como en el resto de niveles.
ZMAX = 6
NREF = 6  # nivel de elevación de referencia de la exageración y del paso entre curvas (el de las teselas z5)
SOLO = [int(a) for a in ARGS]  # pruebas: z x y
PARTE, PARTES = (int(v) for v in OPC.get('parte', '0/1').split('/'))  # --parte=i/n: reparto entre procesos
NIVELES = [int(v) for v in OPC['niveles'].split(',')] if 'niveles' in OPC else None
PERIODO = float(OPC.get('periodo', 4.6))  # separación media de los trazos (px de la tesela de 512)
TRAZA = 36  # largo máximo de un trazo (px de la tesela de 512)
# Margen del bloque: los trazos que cruzan el borde de la tesela (y los que los cortan al chocar) salen igual en las dos.
MARGEN = 2 * TRAZA + 16
# Metros entre curvas al nivel NREF (más alejado, más): con 600 los trazos medían ~4 px (puntos, no normales); con 1800,
# 10–30 px; con 2600 (16-11) menos cortes de fila a media ladera, como en el referente (largo ≈ 2–4 veces la separación).
PASO_M = float(OPC.get('paso-m', 2600))
# Generalización de la dirección de los trazos (σ en px): con 2 px seguían cada arruga del modelo de 1,2 km y las vaguadas
# salían como helechos; con 8, líneas largas y paralelas que se curvan con la ladera, como el buril (con 4–6 la coherencia
# de los trazos bajaba de 0,45 a 0,22–0,30: medido el 16-11).
SIGMA_DIR = float(OPC.get('sigma-dir', 14 if OPC.get('modo', 'jl') == 'jl' else 8))
# Densidad y tono medidos contra el grabado de Baluarte (1893) en el fotograma emulado a z7 (16-11, prueba-grabado-trazos):
# tinta media en el relieve 0,21 → 0,32 (real 0,35), p75 del tono 0,31 → 0,45 (real 0,47), papel en huecos de 12 px
# 18 % → 11 % (real 8 %). Lo que los dejaba claros: la ladera no llevaba tinta hasta 3° (a 1 km por píxel media cordillera
# es más suave), el trazo se cortaba al ver tinta 1,2 px delante (las líneas vecinas que convergen apenas) y el relleno solo
# entraba con < 8 % de tinta cerca.
RADIO_VAGUADA = float(OPC.get('radio-vaguada', 3.5))  # px: radio de curvatura de las curvas de nivel bajo el que se corta
MIRA = float(OPC.get('mira', 0.6))  # px por delante del propio sello en los que una tinta ajena corta el trazo
GRADOS_0 = float(OPC.get('grados0', 1))  # pendiente (exagerada) desde la que la ladera lleva tinta
LIBRE = float(OPC.get('libre', 0.16))  # tinta cerca bajo la que una pasada de relleno mete otra línea
GANANCIA_GROSOR = float(OPC.get('grosor', 1.5))
UMBRAL_GROSOR = float(OPC.get('umbral-grosor', 0.19))
HUECO = 0.06  # hueco fino al final de cada fila (fracción del intervalo entre curvas)
# Líneas igualmente espaciadas (17-11; Jobard y Lefer, «Creating evenly-spaced streamlines of arbitrary density», 1997):
# frente al Baluarte de 1893 (execution/medir_grabado.py en el fotograma emulado a z7) nuestras líneas iban a 5,8–6,3 px de
# su vecina (real 4,75) y a 9,5–11,7 px de media contando el papel suelto (real 7,4): las filas entre curvas de nivel
# sembraban donde la curva cortaba una rejilla, y donde las líneas de bajada se abren (espolones) o se juntan (vaguadas) la
# separación dejaba de ser la del grabador. Ahora cada línea nace a SEP px de las ya grabadas, se traza por la línea de máxima
# pendiente cuesta abajo y cuesta arriba, y se corta al acercarse a otra a menos de SEP_TEST (donde convergen): separación
# pareja en toda la ladera, como el buril. --modo=filas vuelve al trazado anterior.
MODO = OPC.get('modo', 'jl')
# Líneas más largas, más finas y con punta (29-11, encargo mapas-z17-grabado): con las de arriba la separación iba a 5,0 px
# (real 4,75), las líneas medían 16,5–17 px siguiéndolas por su dirección (real 23; execution/medir_grabado.py `largo`) y
# un 16 % de los cruces eran trazos fundidos de > 4,5 px (real 14 %): cada línea se cortaba al acercarse a otra a 0,65·SEP
# (en las laderas que convergen quedaban guiones) y, si solo se las dejaba acercarse más, sus 2,4 px de ancho se fundían en
# manchas (fundidos 0,20). El grabador hace las dos cosas a la vez: deja que las líneas se junten (sep-test 0,35) y las
# adelgaza donde se juntan (el ancho no pasa de CUBRE × el espacio local entre líneas, que sale de la densidad de líneas
# alrededor) y en sus puntas (AFILADO: el buril entra y sale fino). Cusco/Chamonix: separación 5,0/5,0 → 4,75/4,75, largo
# 17/16,5 → 23,5/22,5 (medio 22,3/23,5 → 29,5/30,3; real 33,5), fundidos 0,158/0,165 → 0,13/0,13, con la tinta, el tono y el
# papel suelto como estaban (0,36/0,30, 0,46/0,46, 6/16 %). Probado y descartado: solo bajar sep-test (largo 22 pero
# fundidos 0,20), solo afilar (tono 0,43: las puntas finas no llegan a tinta) y más aguada (no mueve el tono: va debajo).
SEP = float(OPC.get('sep', 2.8))  # separación al sembrar (px de la tesela de 512)
SEP_TEST = float(OPC.get('sep-test', 0.35))  # fracción de SEP a la que una línea que se acerca a otra se corta
LARGO = float(OPC.get('largo', 40))  # largo máximo de cada mitad de la línea (px)
RONDAS = int(OPC.get('rondas', 30))
AGUADA_JL = float(OPC.get('aguada', 0.55))  # aguada de sombra bajo los trazos en modo jl
ANCHO_MAX = float(OPC.get('ancho-max', 2.2))  # px: el trazo más grueso (entre líneas a SEP debe quedar papel)
LARGO_MIN = float(OPC.get('largo-min', 12))  # px: línea más corta que se graba
ANCHO_JL = float(OPC.get('ancho-jl', 1.0))  # factor del ancho del trazo en modo jl
AFILADO = float(OPC.get('afilado', 5))  # px: largo de la punta afilada en cada extremo de la línea (0: sin afilar)
AFILADO_MIN = float(OPC.get('afilado-min', 0.5))  # fracción del ancho en la misma punta
CUBRE = float(OPC.get('cubre', 0.55))  # fracción máxima del espacio local entre líneas que cubre la tinta (0: sin tope)
# Crestas y cimas en blanco (21-12): RADIO_CRESTA px, radio de curvatura de las curvas de nivel (divergencia de la bajada
# > +1/RADIO_CRESTA) sobre el que el buril se levanta al subir (0: sin levantar). Ver `cresta` en grabar().
RADIO_CRESTA = float(OPC.get('radio-cresta', 3))
RADIO_CIMA = float(OPC.get('radio-cima', 6.5))  # px: cima en blanco de cada pico (0: sin conos)
RADIO_CONO = float(OPC.get('radio-cono', 26))  # px: hasta dónde los trazos salen radiales de la cima
SEP_RAYO = float(OPC.get('sep-rayo', 1.7))  # px entre los rayos al salir de la cima
ANCHO_RAYO = float(OPC.get('ancho-rayo', 0.75))  # factor del ancho de los rayos (los del cono real son finos)
GRADOS_CIMA = float(OPC.get('grados-cima', 1.5))  # pendiente (exagerada) de la cima a lo más alto de su anillo: pico aislado
DIAG = {} if os.environ.get('EE_GRABADO_DIAG') else None


def elevacion(z, x, y, reintento=True):
    n = 2 ** z
    x %= n
    if y < 0 or y >= n:
        return np.zeros((256, 256), np.float32)
    ruta = os.path.join(ORIGEN, str(z), str(x), f'{y}.png')
    if not os.path.exists(ruta):
        os.makedirs(os.path.dirname(ruta), exist_ok=True)
        err = None
        for espera in (0, 2, 6, 15):
            time.sleep(espera)
            try:
                with urllib.request.urlopen(URL_DEM.format(z=z, x=x, y=y), timeout=60) as r:
                    datos = r.read()
                with open(ruta + '.part', 'wb') as f:
                    f.write(datos)
                os.replace(ruta + '.part', ruta)
                break
            except Exception as e:  # red: se reintenta
                err = e
        else:
            raise RuntimeError(f'sin elevación {z}/{x}/{y}: {err}')
    try:
        a = np.asarray(Image.open(ruta).convert('RGB'), np.float32)
    except Exception:  # archivo de la caché a medias (otra descarga cortada): se borra y se baja otra vez
        if not reintento:
            raise
        os.remove(ruta)
        return elevacion(z, x, y, False)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def _hash(ix, iy, semilla):
    h = (np.asarray(ix).astype(np.int64) * 374761393 + np.asarray(iy).astype(np.int64) * 668265263 + semilla * 2147483647) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return (h ^ (h >> 16)).astype(np.float64) / 0xFFFFFFFF


def ruido(xg, yg, escala, semilla):
    """Ruido de valor suave (−1..1) en coordenadas GLOBALES de píxel: casa entre teselas y no tiene periodo."""
    u, v = xg / escala, yg / escala
    i0, j0 = np.floor(u), np.floor(v)
    fu, fv = u - i0, v - j0
    fu, fv = fu * fu * (3 - 2 * fu), fv * fv * (3 - 2 * fv)
    a = _hash(i0, j0, semilla); b = _hash(i0 + 1, j0, semilla)
    c = _hash(i0, j0 + 1, semilla); d = _hash(i0 + 1, j0 + 1, semilla)
    return (a + (b - a) * fu + (c - a) * fv + (a - b - c + d) * fu * fv) * 2 - 1


def semillas(A, gA, B, gB, clave):
    """Cruces de las curvas de nivel (A entero) con las rayas de la rejilla deformada (B entero), al subpíxel: el inicio de
    cada trazo. Solo dependen de valores globales (elevación y coordenadas del mundo): teselas vecinas sacan las mismas.
    gA, gB: gradientes (fila, columna) de A y B. Devuelve (fila, columna) de cada semilla y su curva (A redondeado)."""
    nA = np.hypot(*gA) + 1e-9
    nB = np.hypot(*gB) + 1e-9
    dA = (A - np.round(A)) / nA  # distancia (px) a la curva de nivel más cercana
    dB = (B - np.round(B)) / nB  # y a la raya más cercana
    cand = (np.abs(dA) < 0.75) & (np.abs(dB) < 0.75) & clave
    iy, ix = np.nonzero(cand)
    if not len(iy):
        return np.zeros((0,)), np.zeros((0,)), np.zeros((0,))
    # Paso de Newton hacia el cruce (las dos direcciones son casi perpendiculares).
    fy = iy - dA[iy, ix] * gA[0][iy, ix] / nA[iy, ix] - dB[iy, ix] * gB[0][iy, ix] / nB[iy, ix]
    fx = ix - dA[iy, ix] * gA[1][iy, ix] / nA[iy, ix] - dB[iy, ix] * gB[1][iy, ix] / nB[iy, ix]
    # Un cruce = (curva, raya, zona de 8 px): varios píxeles del mismo cruce se funden en su media.
    k = np.stack([np.round(A[iy, ix]), np.round(B[iy, ix]), np.floor(fy / 8), np.floor(fx / 8)], 1)
    _, inv = np.unique(k, axis=0, return_inverse=True)
    inv = inv.ravel()
    cnt = np.bincount(inv)
    sy = np.bincount(inv, fy) / cnt
    sx = np.bincount(inv, fx) / cnt
    sa = np.bincount(inv, np.round(A[iy, ix])) / cnt
    return sy, sx, sa


def trazos(A, dy, dx, ancho, sy, sx, sa, pasos, paso_px=0.5, ss=2, hueco=0.06, lienzo=None, vaguada=None):
    """Traza cada semilla cuesta ABAJO por la línea de máxima pendiente (dy, dx: dirección unitaria de bajada) hasta la
    curva de nivel siguiente (A = curva − 1, menos un hueco fino) o `pasos` medios píxeles, y pinta el trazo con su ancho
    (px) en el lienzo ×ss (se crea o se sigue uno dado) con antialias. Donde la ladera es demasiado suave para tinta (ancho 0) el buril se levanta y sigue
    la misma línea; y un trazo que va a chocar con otro ya grabado (dos líneas que convergen en una vaguada) se corta,
    como hace el grabador: si no, las vaguadas salían como ramas de árbol. Devuelve el lienzo ×ss."""
    h, w = A.shape
    if lienzo is None:
        lienzo = np.zeros((h * ss, w * ss), np.float32)
    py, px = sy.astype(np.float64), sx.astype(np.float64)
    fin = sa - 1 + hueco
    vivo = np.ones(len(py), bool)
    r = int(math.ceil(ss * 2.4))
    off = [(oy, ox) for oy in range(-r, r + 1) for ox in range(-r, r + 1)]
    for _ in range(pasos):
        idx = np.flatnonzero(vivo)
        if not len(idx):
            break
        cy, cx = py[idx], px[idx]
        en = (cy >= 1) & (cy < h - 2) & (cx >= 1) & (cx < w - 2)
        a = map_coordinates(A, [cy, cx], order=1, mode='nearest')
        rad = map_coordinates(ancho, [cy, cx], order=1, mode='nearest') * ss / 2
        ddy = map_coordinates(dy, [cy, cx], order=1, mode='nearest')
        ddx = map_coordinates(dx, [cy, cx], order=1, mode='nearest')
        # Choque: tinta ajena justo delante (más allá del propio sello).
        mira = rad / ss + MIRA
        fy = np.clip((cy + ddy * mira) * ss + (ss - 1) / 2, 0, h * ss - 1).round().astype(np.int64)
        fx = np.clip((cx + ddx * mira) * ss + (ss - 1) / 2, 0, w * ss - 1).round().astype(np.int64)
        choca = lienzo[fy, fx] > 0.5
        sigue = en & (a > fin[idx]) & ~choca & ~((ddy == 0) & (ddx == 0))
        if vaguada is not None:
            sigue &= map_coordinates(vaguada, [cy, cx], order=1, mode='nearest') < 0.5
        dib = sigue & (rad > 0.15 * ss)
        # Sello antialias de radio rad en el lienzo ×ss.
        Y, X = cy[dib] * ss + (ss - 1) / 2, cx[dib] * ss + (ss - 1) / 2
        R = rad[dib]
        Yi, Xi = np.round(Y).astype(np.int64), np.round(X).astype(np.int64)
        for oy, ox in off:
            yy, xx = Yi + oy, Xi + ox
            cob = np.clip(R + 0.5 - np.hypot(yy - Y, xx - X), 0, 1)
            ok = (cob > 0) & (yy >= 0) & (yy < h * ss) & (xx >= 0) & (xx < w * ss)
            np.maximum.at(lienzo, (yy[ok], xx[ok]), cob[ok])
        py[idx] = cy + ddy * paso_px
        px[idx] = cx + ddx * paso_px
        vivo[idx[~sigue]] = False
    return lienzo


def equiespaciados(by, bx, ancho, vaguada, permitido, gx0, gy0, ss=2, cresta=None, rayos=None):
    """Líneas igualmente espaciadas sobre el campo de bajada (by, bx unitario): Jobard–Lefer con semillas globales.

    Las candidatas salen de una rejilla GLOBAL con desplazamiento por hash (gx0, gy0: coordenadas globales del píxel 0,0
    del bloque) y cada una tiene su ronda y su prioridad globales: dos teselas vecinas procesan las mismas candidatas en
    el mismo orden en su zona común (sin costura). En cada ronda se aceptan las candidatas a ≥ SEP de toda línea ya grabada
    (y entre sí, por prioridad), y cada una se traza a la vez cuesta abajo y cuesta arriba con una zona de choque de radio
    SEP_TEST·SEP: la mitad que va a entrar en la zona de otra se corta (líneas que se juntan, o la que sigue el mismo
    camino: un corte de fila), la que baja también en el eje de la vaguada, y las dos donde la ladera no lleva tinta o
    pasado LARGO. Al cerrar la ronda, las líneas de menos de LARGO_MIN se descartan (devuelven su zona de choque): las
    candidatas que caían entre el final de una línea y el principio de otra hacían rayitas sueltas (guiones)."""
    h, w = ancho.shape
    H, W = h * ss, w * ss
    tinta = np.zeros((H, W), np.float32)
    hechas_y, hechas_x, hechas_r = [], [], []  # choque: id de la línea dueña de cada píxel de su zona (0: libre)
    siguiente_id = 1
    dtest = SEP * SEP_TEST
    c = SEP * 0.6  # celda de la rejilla de candidatas
    i0, i1 = int(math.floor(gx0 / c)) - 1, int(math.ceil((gx0 + w) / c)) + 1
    j0, j1 = int(math.floor(gy0 / c)) - 1, int(math.ceil((gy0 + h) / c)) + 1
    I, J = np.meshgrid(np.arange(i0, i1), np.arange(j0, j1))
    I, J = I.ravel(), J.ravel()
    cx = (I + _hash(I, J, 41)) * c - gx0
    cy = (J + _hash(I, J, 43)) * c - gy0
    prio = _hash(I, J, 47)
    ronda = np.minimum(RONDAS - 1, (_hash(I, J, 53) * RONDAS).astype(int))
    dentro = (cx >= 2) & (cx < w - 3) & (cy >= 2) & (cy < h - 3)
    cx, cy, prio, ronda = cx[dentro], cy[dentro], prio[dentro], ronda[dentro]
    perm = permitido.astype(np.float32)
    ok = map_coordinates(perm, [cy, cx], order=0) > 0.5
    cx, cy, prio, ronda = cx[ok], cy[ok], prio[ok], ronda[ok]
    if rayos is not None and len(rayos[0]):
        # Rayos de los conos: ronda −1, antes que ninguna otra y sin la distancia SEP entre ellos (salen juntos de la cima).
        cy = np.concatenate([rayos[0], cy])
        cx = np.concatenate([rayos[1], cx])
        prio = np.concatenate([np.ones(len(rayos[0])), prio])
        ronda = np.concatenate([np.full(len(rayos[0]), -1), ronda])
    r_t = int(math.ceil(ss * 2.4 * max(1.0, ANCHO_JL)))
    off_t = [(oy, ox) for oy in range(-r_t, r_t + 1) for ox in range(-r_t, r_t + 1)]
    r_c = int(math.ceil(dtest * ss))
    off_c = [(oy, ox) for oy in range(-r_c, r_c + 1) for ox in range(-r_c, r_c + 1) if oy * oy + ox * ox <= (dtest * ss) ** 2]

    # Asignación (no ufunc.at, ×10 más lenta): cada píxel guarda la última línea que lo selló.
    # Raster con borde (P px) para sellar con índices planos sin recortar.
    P = r_c + 2
    choque_p = np.zeros((H + 2 * P, W + 2 * P), np.int32)
    choque = choque_p[P:-P, P:-P]
    plano_c = np.array([oy * (W + 2 * P) + ox for oy, ox in off_c], np.int64)

    def sellar_choque(Yi, Xi, v):
        if not len(Yi):
            return
        base = (np.clip(Yi, 0, H - 1) + P) * (W + 2 * P) + np.clip(Xi, 0, W - 1) + P
        choque_p.ravel()[(base[None, :] + plano_c[:, None]).ravel()] = np.broadcast_to(v, (len(plano_c), len(Yi))).ravel()
    r_z = int(math.ceil(SEP))
    off_z = [(oy, ox) for oy in range(-r_z, r_z + 1) for ox in range(-r_z, r_z + 1) if oy * oy + ox * ox < SEP * SEP]
    zona_p = np.zeros((h + 2 * r_z, w + 2 * r_z), bool)
    zona = zona_p[r_z:-r_z, r_z:-r_z]
    plano_z = np.array([oy * (w + 2 * r_z) + ox for oy, ox in off_z], np.int64)

    pasos = int(LARGO / 0.5)
    for r in range(-1, RONDAS):
        sel = np.flatnonzero(ronda == r)
        if not len(sel):
            continue
        if r < 0:
            acept = sel
        else:
            acept = None
        sel = sel[~zona[np.clip(np.round(cy[sel]).astype(np.int64), 0, h - 1), np.clip(np.round(cx[sel]).astype(np.int64), 0, w - 1)]]
        # Entre las de la misma ronda, por prioridad: ninguna a menos de SEP de otra aceptada antes.
        sel = sel[np.argsort(-prio[sel])]
        celdas, acept = {}, ([] if acept is None else list(acept))
        for k in (sel if r >= 0 else ()):
            qx, qy = cx[k], cy[k]
            kx, ky = int(qx // SEP), int(qy // SEP)
            if any((ox - qx) ** 2 + (oy - qy) ** 2 < SEP * SEP
                   for ddy in (-1, 0, 1) for ddx in (-1, 0, 1) for (ox, oy) in celdas.get((kx + ddx, ky + ddy), ())):
                continue
            celdas.setdefault((kx, ky), []).append((qx, qy))
            acept.append(k)
        if not acept:
            continue
        acept = np.array(acept)
        n = len(acept)
        ids = siguiente_id + np.arange(n)
        siguiente_id += n
        py = np.concatenate([cy[acept], cy[acept]]).astype(np.float64)
        px = np.concatenate([cx[acept], cx[acept]]).astype(np.float64)
        sentido = np.concatenate([np.ones(n), -np.ones(n)])
        vivo = np.ones(2 * n, bool)
        prev_y, prev_x = np.zeros(2 * n), np.zeros(2 * n)
        reg_l, reg_y, reg_x, reg_r, reg_p = [], [], [], [], []
        for paso in range(pasos):
            idx = np.flatnonzero(vivo)
            if not len(idx):
                break
            yy, xx = py[idx], px[idx]
            en = (yy >= 1) & (yy < h - 2) & (xx >= 1) & (xx < w - 2)
            ddy = map_coordinates(by, [yy, xx], order=1, mode='nearest') * sentido[idx]
            ddx = map_coordinates(bx, [yy, xx], order=1, mode='nearest') * sentido[idx]
            nrm = np.hypot(ddy, ddx)
            ddy, ddx = ddy / np.maximum(nrm, 1e-9), ddx / np.maximum(nrm, 1e-9)
            gira = (paso > 0) & ((ddy * prev_y[idx] + ddx * prev_x[idx]) < 0.5)
            rad = map_coordinates(ancho, [yy, xx], order=1, mode='nearest') * ss / 2
            delante = dtest + 0.75
            fy = np.clip((yy + ddy * delante) * ss + (ss - 1) / 2, 0, H - 1).round().astype(np.int64)
            fx = np.clip((xx + ddx * delante) * ss + (ss - 1) / 2, 0, W - 1).round().astype(np.int64)
            dueño = choque[fy, fx]
            choca = (dueño > 0) & (dueño != ids[idx % n])
            sigue = en & ~choca & (nrm > 1e-6) & ~gira & (rad > 0.15 * ss)
            fino = ~(rad > 0.15 * ss)
            nope = ~(map_coordinates(perm, [yy, xx], order=0) > 0.5)
            enva = (sentido[idx] > 0) & (map_coordinates(vaguada, [yy, xx], order=1, mode='nearest') >= 0.5)
            sigue &= ~nope & ~enva
            encr = np.zeros_like(sigue)
            if cresta is not None:
                encr = (sentido[idx] < 0) & (map_coordinates(cresta, [yy, xx], order=1, mode='nearest') >= 0.5)
                sigue &= ~encr
            Y, X = yy[sigue] * ss + (ss - 1) / 2, xx[sigue] * ss + (ss - 1) / 2
            Yi, Xi = np.round(Y).astype(np.int64), np.round(X).astype(np.int64)
            sellar_choque(Yi, Xi, ids[idx[sigue] % n])
            reg_l.append(idx[sigue] % n); reg_y.append(Y); reg_x.append(X); reg_r.append(np.minimum(rad[sigue] * ANCHO_JL * (ANCHO_RAYO if r < 0 else 1), ANCHO_MAX * ss / 2))
            reg_p.append(sentido[idx[sigue]] * paso * 0.5)
            if DIAG is not None:
                resto = en & ~choca & ~gira
                for nom, cond in (('borde', ~en), ('choque', en & choca), ('gira', en & ~choca & gira), ('fino', resto & fino),
                                  ('vaguada', resto & ~fino & enva), ('cresta', resto & ~fino & ~enva & encr),
                                  ('permitido', resto & ~fino & ~enva & ~encr & nope),
                                  ('largo', sigue if paso == pasos - 1 else np.zeros_like(sigue))):
                    DIAG[nom] = DIAG.get(nom, 0) + int(np.count_nonzero(cond))
            prev_y[idx], prev_x[idx] = ddy, ddx
            py[idx] = yy + ddy * 0.5
            px[idx] = xx + ddx * 0.5
            vivo[idx[~sigue]] = False
        if not reg_l:
            continue
        lid, Y, X, R, Pz = (np.concatenate(v) for v in (reg_l, reg_y, reg_x, reg_r, reg_p))
        largo = np.bincount(lid, minlength=n) * 0.5
        if AFILADO > 0:
            pmin, pmax = np.full(n, np.inf), np.full(n, -np.inf)
            np.minimum.at(pmin, lid, Pz)
            np.maximum.at(pmax, lid, Pz)
            punta = np.minimum(Pz - pmin[lid], pmax[lid] - Pz)
            R = R * (AFILADO_MIN + (1 - AFILADO_MIN) * np.clip(punta / AFILADO, 0, 1) ** 0.7)
        queda = largo[lid] >= LARGO_MIN
        Yi, Xi = np.round(Y).astype(np.int64), np.round(X).astype(np.int64)
        # Las descartadas devuelven su zona de choque; las que quedan la vuelven a sellar (la descartada pudo pisarla).
        sellar_choque(Yi[~queda], Xi[~queda], 0)
        sellar_choque(Yi[queda], Xi[queda], ids[lid[queda]])
        Y, X, R = Y[queda], X[queda], R[queda]
        hechas_y.append(Y); hechas_x.append(X); hechas_r.append(R)
        cy1 = np.round((Y - (ss - 1) / 2) / ss).astype(np.int64)
        cx1 = np.round((X - (ss - 1) / 2) / ss).astype(np.int64)
        base = (np.clip(cy1, 0, h - 1) + r_z) * (w + 2 * r_z) + np.clip(cx1, 0, w - 1) + r_z
        zona_p.ravel()[(base[None, :] + plano_z[:, None]).ravel()] = True
        if DIAG is not None:
            DIAG['lineas'] = DIAG.get('lineas', 0) + int((largo >= LARGO_MIN).sum())
            DIAG['descartadas'] = DIAG.get('descartadas', 0) + int(((largo > 0) & (largo < LARGO_MIN)).sum())
    # La tinta de todas las líneas que quedan, de una vez (sello antialias de su ancho en el lienzo ×ss).
    if hechas_y:
        Y, X, R = (np.concatenate(v) for v in (hechas_y, hechas_x, hechas_r))
        Yi, Xi = np.round(Y).astype(np.int64), np.round(X).astype(np.int64)
        if CUBRE > 0:
            dens = np.zeros((H, W), np.float32)
            ok_c = (Yi >= 0) & (Yi < H) & (Xi >= 0) & (Xi < W)
            np.add.at(dens, (Yi[ok_c], Xi[ok_c]), 1.0)
            dens = gaussian_filter(dens, 2.5 * ss)
            esp = 1.0 / np.maximum(map_coordinates(dens, [Y, X], order=1, mode='nearest'), 1e-3)
            R = np.minimum(R, CUBRE * esp / 2)
        for oy, ox in off_t:
            y2, x2 = Yi + oy, Xi + ox
            cob = np.clip(R + 0.5 - np.hypot(y2 - Y, x2 - X), 0, 1)
            m = (cob > 0) & (y2 >= 0) & (y2 < H) & (x2 >= 0) & (x2 < W)
            np.maximum.at(tinta, (y2[m], x2[m]), cob[m])
    return tinta


def cimas(e, px, exag, tierra):
    """Picos aislados del modelo de elevación (fila, columna): máximo local en un disco de 14 px que domina TODO su anillo
    (10–14 px) con una pendiente exagerada de ≥ GRADOS_CIMA hacia su punto más alto (una cima de cresta, con la cresta
    que sigue alta en un sentido, no cuenta). Solo dependen de la elevación (global): las teselas vecinas sacan los mismos."""
    es = gaussian_filter(e, 2.0)
    r = 14
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
    rr = np.hypot(yy, xx)
    alto_anillo = maximum_filter(es, footprint=(rr >= 0.7 * r) & (rr <= r), mode='nearest')
    pico = (es >= maximum_filter(es, footprint=rr <= r, mode='nearest')) & (tierra > 0.5)
    pico &= (es - alto_anillo) * exag / (r * px) > math.tan(math.radians(GRADOS_CIMA))
    pico[:r] = pico[-r:] = False
    pico[:, :r] = pico[:, -r:] = False
    return np.nonzero(pico)


def conos(e, gx, gy, px, exag, tierra, bx, by, cresta, gx0, gy0):
    """Picos como en el grabado de 1893: la cima queda en papel (disco de RADIO_CIMA px, el buril se levanta al llegar) y
    los trazos salen RADIALES de ella hasta RADIO_CONO px (la dirección de bajada generalizada a σ 14 no tiene fuente en un
    pico que no domina su entorno a esa escala: las líneas pasaban de largo o convergían en él con tinta en la cima)."""
    iy, ix = cimas(e, px, exag, tierra)
    if not len(iy):
        return bx, by, cresta, (np.zeros(0), np.zeros(0))
    h, w = e.shape
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    dmin = np.full((h, w), np.inf, np.float32)
    ry = np.zeros((h, w), np.float32)
    rx = np.zeros((h, w), np.float32)
    for cy, cx in zip(iy, ix):  # la cima más cercana manda (centro al subpíxel: media de la cima a σ 2)
        dy, dx = Y - cy, X - cx
        d = np.hypot(dy, dx)
        m = d < dmin
        dmin[m] = d[m]
        ry[m] = dy[m] / np.maximum(d[m], 1e-3)
        rx[m] = dx[m] / np.maximum(d[m], 1e-3)
    wgt = np.clip((RADIO_CONO - dmin) / (0.45 * RADIO_CONO), 0, 1)
    wgt = wgt * wgt * (3 - 2 * wgt)  # rayos rectos hasta el 55 % del cono y después se funden con la ladera
    nbx, nby = (1 - wgt) * bx + wgt * rx, (1 - wgt) * by + wgt * ry
    n = np.hypot(nbx, nby)
    nbx = np.where(n > 1e-4, nbx / np.maximum(n, 1e-9), 0).astype(np.float32)
    nby = np.where(n > 1e-4, nby / np.maximum(n, 1e-9), 0).astype(np.float32)
    cima = np.clip(RADIO_CIMA - dmin + 0.5, 0, 1).astype(np.float32)
    # Rayos: semillas en el borde de la cima, a SEP_RAYO px, con un giro por pico que sale de su posición en el mundo.
    ry_, rx_ = [], []
    rb = RADIO_CIMA + 0.75
    nr = max(6, int(round(2 * math.pi * rb / SEP_RAYO)))
    for cy, cx in zip(iy, ix):
        fase = float(_hash(cx + gx0, cy + gy0, 61)) * 2 * math.pi / nr
        a = fase + np.arange(nr) * 2 * math.pi / nr
        ry_.append(cy + rb * np.sin(a))
        rx_.append(cx + rb * np.cos(a))
    return nbx, nby, np.maximum(cresta, cima), (np.concatenate(ry_), np.concatenate(rx_))


def grabar(z, x, y):
    # Tesela de 512 px (se muestra a 256 px CSS: trazo fino, como el buril) hecha con la elevación del nivel z+1.
    m = MARGEN
    L = z + 1
    bloque = np.block([[elevacion(L, 2 * x + dx, 2 * y + dy) for dx in (-1, 0, 1, 2)] for dy in (-1, 0, 1, 2)])
    e = bloque[256 - m:768 + m, 256 - m:768 + m]
    if e.max() <= 30:
        return None
    z, x, y = L, 2 * x, 2 * y
    n = 2 ** z
    e = gaussian_filter(e, 1.4)
    filas = (y * 256 - m + np.arange(512 + 2 * m) + 0.5) / (256 * n)
    lat = np.arctan(np.sinh(np.pi * (1 - 2 * filas)))
    px = (40075016.686 / (256 * n)) * np.cos(lat)[:, None]
    # Exageración que crece al alejarse: a escala de continente las cordilleras también tienen que leerse.
    exag = 3.0 * 1.75 ** (NREF - z)
    gy, gx = np.gradient(e)
    gx = gx * exag / px
    gy = gy * exag / px
    pend = np.arctan(np.hypot(gx, gy))
    # Orientación de los trazos con la pendiente suavizada: sin ella los trazos se enroscan como gusanos.
    orient = np.arctan2(gaussian_filter(gy, 5), gaussian_filter(gx, 5))  # sentido de subida
    # Luz del noroeste (arriba a la izquierda en pantalla: y crece hacia abajo).
    lx, ly = -math.cos(math.radians(45)), -math.sin(math.radians(45))
    nx, ny = -np.sin(pend) * np.cos(orient), -np.sin(pend) * np.sin(orient)
    luz = np.cos(pend) * math.cos(math.radians(50)) + (nx * lx + ny * ly) * math.sin(math.radians(50))
    sombra = np.clip(1 - luz / math.cos(math.radians(50)), 0, 1.6) / 1.6
    grados = np.degrees(pend)
    empinado = np.clip((grados - GRADOS_0) / 22, 0, 1)
    tierra = np.clip(e / 15, 0, 1)
    # Grosor del trazo (fracción del periodo): pendiente y sombra.
    grosor = (0.18 + 0.62 * empinado ** 0.7 * (0.3 + 0.7 * sombra)) * GANANCIA_GROSOR * (empinado > 0.03) * tierra
    # Filas entre curvas de nivel (cada `paso` metros): los trazos de una fila van de una curva a la siguiente.
    paso = PASO_M * 2 ** ((NREF - z) * 0.55)
    # Trazos (referente: Baluarte 1893): cada uno nace donde una curva de nivel corta una raya de la rejilla de rayas a lo
    # largo de la pendiente (8 orientaciones, la más cercana a la local), deformada con ruido suave (la mano del grabador:
    # la separación varía ±~20 %) y con su desfase por curva (las filas no se alinean); y BAJA por la línea de máxima
    # pendiente hasta la curva siguiente, curvándose con el terreno. Antes la tinta era la propia rejilla: rayas rectas de
    # periodo fijo, alineadas de fila en fila (un sello: trama 0,30 a su escala; el grabado real, 0,12–0,27).
    A = e / paso
    gAy, gAx = np.gradient(A)
    gxg = x * 256 - m + np.arange(e.shape[1], dtype=np.float64)[None, :] + np.zeros_like(e)
    gyg = y * 256 - m + np.arange(e.shape[0], dtype=np.float64)[:, None] + np.zeros_like(e)
    amp = 0.32 * PERIODO
    jj = gxg + amp * (ruido(gxg, gyg, 52, 11) + 0.5 * ruido(gxg, gyg, 19, 12))
    ii = gyg + amp * (ruido(gxg, gyg, 52, 21) + 0.5 * ruido(gxg, gyg, 19, 22))
    k = np.round(np.mod(orient, math.pi) / (math.pi / 8)) % 8
    th = k * math.pi / 8
    desfase = _hash(np.round(A), np.zeros_like(A), 7) * PERIODO
    B = (-jj * np.sin(th) + ii * np.cos(th)) / PERIODO + desfase / PERIODO
    # Gradiente de B sin los saltos donde cambia la orientación elegida (cada píxel con su rejilla).
    jy, jx = np.gradient(jj)
    iy_, ix_ = np.gradient(ii)
    gBy = (-jy * np.sin(th) + iy_ * np.cos(th)) / PERIODO
    gBx = (-jx * np.sin(th) + ix_ * np.cos(th)) / PERIODO
    # Donde cambia la orientación (o el desfase de la curva) B salta: una semilla solo vale si su vecindad usa la misma raya.
    limpio = np.ones_like(A, bool)
    for sh in ((0, 1), (1, 0), (0, -1), (-1, 0)):
        limpio &= np.roll(k, sh, (0, 1)) == k
    borde = 12  # las semillas del filo del bloque se calculan con elevación recortada: fuera
    clave = limpio & (empinado > 0.03) & (tierra > 0.5)
    clave[:borde] = clave[-borde:] = False
    clave[:, :borde] = clave[:, -borde:] = False
    tgx, tgy = gaussian_filter(gx, SIGMA_DIR), gaussian_filter(gy, SIGMA_DIR)
    mod = np.hypot(tgx, tgy)
    bx = np.where(mod > 1e-4, -tgx / np.maximum(mod, 1e-9), 0).astype(np.float32)
    by = np.where(mod > 1e-4, -tgy / np.maximum(mod, 1e-9), 0).astype(np.float32)
    ancho = (grosor * PERIODO * (grosor > UMBRAL_GROSOR)).astype(np.float32)
    # Vaguadas: donde las líneas de bajada convergen (divergencia de la dirección < −1/RADIO_VAGUADA px) el buril se levanta y
    # el trazo acaba, como en el grabado de 1893 (el fondo del valle queda en blanco o lo ocupa el río). Antes los trazos de
    # las dos laderas giraban al llegar al eje y seguían por él: una nervadura oscura con las líneas en espiga (helecho).
    # La vaguada se mide siempre con la dirección a σ 8 px (con la de las líneas igualmente espaciadas, a σ 14, el eje se
    # ensancha y se suaviza: la divergencia no llegaba al umbral y las líneas volvían a entrar en él).
    if SIGMA_DIR != 8:
        vx, vy = gaussian_filter(gx, 8), gaussian_filter(gy, 8)
        vm = np.hypot(vx, vy)
        vbx = np.where(vm > 1e-4, -vx / np.maximum(vm, 1e-9), 0)
        vby = np.where(vm > 1e-4, -vy / np.maximum(vm, 1e-9), 0)
    else:
        vbx, vby = bx, by
    div = np.gradient(vbx, axis=1) + np.gradient(vby, axis=0)
    vaguada = np.clip((-div * RADIO_VAGUADA - 1) / 0.5 + 0.5, 0, 1).astype(np.float32)
    cresta = (np.clip((div * RADIO_CRESTA - 1) / 0.5 + 0.5, 0, 1).astype(np.float32) if RADIO_CRESTA > 0
              else np.zeros_like(vaguada))
    if MODO == 'jl' and RADIO_CIMA > 0:
        bx, by, cresta, rayos = conos(e, gx, gy, px, exag, tierra, bx, by, cresta, x * 256 - m, y * 256 - m)
    else:
        rayos = None
    # Primero los trazos que nacen en las curvas de nivel; después, en curvas intermedias, los que rellenan donde las
    # líneas se abren (en los espolones divergen y quedaba papel): solo donde no hay tinta cerca, como el grabador que
    # mete una línea más entre dos que se separan.
    ss = 2
    lienzo = None
    if MODO == 'jl':
        permitido = (ancho > 0.15) & (tierra > 0.5) & (vaguada < 0.5) & (cresta < 0.5)
        lienzo = equiespaciados(by, bx, ancho, vaguada, permitido, x * 256 - m, y * 256 - m, ss=ss,
                                cresta=cresta if RADIO_CRESTA > 0 or RADIO_CIMA > 0 else None, rayos=rayos)
    for i, o in enumerate((0.0, 0.5, 0.25, 0.75) if MODO != 'jl' else ()):
        Ao = A - o
        Bo = B + _hash(np.round(Ao), np.zeros_like(Ao), 31 + i)
        sy, sx, sa = semillas(Ao, (gAy, gAx), Bo, (gBy, gBx), clave)
        if lienzo is not None and len(sy):
            cerca = uniform_filter(lienzo.reshape(e.shape[0], ss, e.shape[1], ss).mean((1, 3)), int(PERIODO * 1.2))
            libre = map_coordinates(cerca, [sy, sx], order=1) < LIBRE
            sy, sx, sa = sy[libre], sx[libre], sa[libre]
        lienzo = trazos(Ao.astype(np.float32), by, bx, ancho, sy, sx, sa, pasos=2 * TRAZA, hueco=HUECO, ss=ss, lienzo=lienzo,
                        vaguada=vaguada)
    tinta = lienzo.reshape(e.shape[0], ss, e.shape[1], ss).mean((1, 3))
    # Aguada de sombra muy ligera bajo los trazos: da cuerpo a la montaña sin tapar el papel.
    aguada = (AGUADA_JL if MODO == 'jl' else 0.55) * sombra ** 1.5 * np.clip((grados - 2) / 16, 0, 1) * tierra
    if MODO == 'jl':
        aguada = aguada * (1 - cresta)  # el filo y la cima quedan en papel también bajo la aguada
    tinta = np.maximum(tinta, aguada)
    if DIAG is not None:
        DIAG['bloque'] = tinta
    tinta = tinta[m:-m, m:-m]
    if tinta.max() < 0.08:
        return None
    a = (tinta * 235).astype(np.uint8)
    rgba = np.dstack([np.full((512, 512), c, np.uint8) for c in TINTA] + [a])
    return rgba


def guardar(rgba, ruta):
    """WebP sin pérdida con el alfa en 16 niveles (17-11): las líneas igualmente espaciadas son más finas y densas y la tesela
    con pérdida (calidad 70) pesaba el doble (relieve/grabado 63 → 126 MB); con el color fijo y 16 niveles de alfa pesa
    −45 % y la tinta, el tono, la separación y la trama medidos en el fotograma no cambian (±0,005)."""
    a = rgba.copy()
    a[..., :3] = TINTA  # color fijo (una tesela ya guardada con pérdida trae ruido en el color)
    a[..., 3] = (np.round(a[..., 3].astype(np.float32) / 255 * 15) * (255 / 15)).astype(np.uint8)
    Image.fromarray(a, 'RGBA').save(ruta, 'WEBP', lossless=True, method=6)


def main():
    total = 0
    zs = [SOLO[0]] if SOLO else NIVELES or range(ZMAX + 1)
    for z in zs:
        n = 2 ** z
        teselas = [(SOLO[1], SOLO[2])] if SOLO else [(x, y) for x in range(n) for y in range(n) if (x + y) % PARTES == PARTE]
        hechas = 0
        for x, y in teselas:
            # Sin tierra en su nivel (océano abierto): ni se piden las 16 teselas de elevación del nivel siguiente.
            ruta = os.path.join(DESTINO, str(z), str(x), f'{y}.webp')
            if not SOLO and not os.path.exists(ruta) and elevacion(z, x, y).max() <= 0:
                continue
            t = grabar(z, x, y)
            if t is None:
                if os.path.exists(ruta):
                    os.remove(ruta)
                continue
            os.makedirs(os.path.dirname(ruta), exist_ok=True)
            guardar(t, ruta)
            total += os.path.getsize(ruta)
            hechas += 1
        print(f'z{z}: {hechas} teselas, {total / 1e6:.1f} MB', flush=True)


if __name__ == '__main__':
    main()
