"""Genera glifos SDF (.pbf) para MapLibre a partir de tipografías TTF o WOFF (OFL).

Mismo formato que node-fontnik: 24 px, margen 3 px, radio 8, corte 0.25.
Uso: python3 scripts/generar-glifos.py <carpeta con los .ttf/.woff> [carpeta de salida]
Solo se generan las pilas cuyos archivos estén en la carpeta (se puede pasar una familia cada vez).
Requiere: pip install freetype-py scipy numpy

Tinos (la serifa tipo Times de los rótulos del atlas, OFL) viene de npm partida por alfabetos en WOFF:
  npm pack @fontsource/tinos@5.3.0 && tar xzf fontsource-tinos-5.3.0.tgz
  python3 scripts/generar-glifos.py package/files

Los juegos de letra (Source Serif 4, Inter, Space Grotesk) son variables: el tercer campo fija los ejes.
"""
import os
import sys

import freetype
import numpy as np
from scipy.ndimage import distance_transform_edt

TAM, MARGEN, RADIO, CORTE = 24, 3, 8, 0.25
RANGOS = [(0, 255), (256, 511), (512, 767), (768, 1023), (7680, 7935), (8192, 8447), (8704, 8959)]
# Operadores matemáticos (≈, −, ≤): solo si la fuente trae «≈». Si no (Tinos de Fontsource), se deja sin archivo y
# MapLibre dibuja esos caracteres en local con la letra del sistema, en vez de dejarlos en blanco.
CON_GLIFO = {(8704, 8959): 0x2248}

# (nombre de la pila, archivos en orden de preferencia, peso del eje wght o None si no es variable).
# Con varios archivos, cada carácter sale del primero que lo tenga (Fontsource reparte la fuente por alfabetos).
TINOS = ['latin', 'latin-ext', 'vietnamese', 'greek', 'cyrillic']
FUENTES = [
    ('Cinzel Bold', ['Cinzel.ttf'], 700),
    ('EB Garamond Medium', ['Garamond.ttf'], 500),
    ('EB Garamond Italic', ['GaramondItalic.ttf'], 500),
    # Times abierta de los mapas tipo CaspianReport: negrita para países y negrita cursiva para ciudades.
    ('Tinos Bold', [f'tinos-{a}-700-normal.woff' for a in TINOS], None),
    ('Tinos Bold Italic', [f'tinos-{a}-700-italic.woff' for a in TINOS], None),
    # Juegos de letra de los rótulos de la pieza (opciones.tipografia, src/estilos.ts), de Google Fonts (OFL):
    # https://raw.githubusercontent.com/google/fonts/main/ofl/<familia>/<archivo>.
    # editorial: Source Serif 4 (óptico de texto, 20 pt), seminegrita y su cursiva.
    ('Source Serif 4 SemiBold', ['SourceSerif4[opsz,wght].ttf'], {'wght': 600, 'opsz': 20}),
    ('Source Serif 4 SemiBold Italic', ['SourceSerif4-Italic[opsz,wght].ttf'], {'wght': 600, 'opsz': 20}),
    # moderna: Inter (la de las leyendas), seminegrita y su cursiva.
    ('Inter SemiBold', ['Inter[opsz,wght].ttf'], {'wght': 600, 'opsz': 24}),
    ('Inter SemiBold Italic', ['Inter-Italic[opsz,wght].ttf'], {'wght': 600, 'opsz': 24}),
    # tecnologia: Space Grotesk, sin cursiva: la variante «cursiva» (mares, estrechos) va en Medium.
    ('Space Grotesk SemiBold', ['SpaceGrotesk[wght].ttf'], 600),
    ('Space Grotesk Medium', ['SpaceGrotesk[wght].ttf'], 500),
]


def varint(n):
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        out.append(b | (0x80 if n else 0))
        if not n:
            return bytes(out)


def campo(num, tipo, valor):
    clave = varint((num << 3) | tipo)
    if tipo == 0:
        return clave + varint(valor)
    return clave + varint(len(valor)) + valor


def zz(n):
    return (n << 1) ^ (n >> 31)


SOBRE = 4  # sobremuestreo: el campo se calcula a 4× y se reduce, para bordes suaves al ampliar


def alfa_de(cara, cp, escala):
    cara.set_char_size(TAM * escala * 64)
    cara.load_char(chr(cp), freetype.FT_LOAD_RENDER | freetype.FT_LOAD_TARGET_NORMAL)
    g = cara.glyph
    w, h = g.bitmap.width, g.bitmap.rows
    a = np.zeros((h, w), np.float32)
    if w and h:
        a = np.array(g.bitmap.buffer, dtype=np.float32).reshape(h, g.bitmap.pitch)[:, :w] / 255.0
    return a, g.bitmap_left, g.bitmap_top, w, h, int(round(g.advance.x / 64 / escala))


def glifo(cara, cp):
    if cara.get_char_index(cp) == 0:
        return None
    # Métricas a 24 px (las que usa MapLibre para colocar el glifo).
    _, left, top, w, h, avance = alfa_de(cara, cp, 1)
    datos = campo(1, 0, cp)
    if w and h:
        alta, left4, top4, w4, h4, _ = alfa_de(cara, cp, SOBRE)
        S = SOBRE
        W, H = (w + 2 * MARGEN) * S, (h + 2 * MARGEN) * S
        lienzo = np.zeros((H, W), np.float32)
        ox = left4 - left * S + MARGEN * S
        oy = top * S - top4 + MARGEN * S
        x0, y0 = max(0, ox), max(0, oy)
        x1, y1 = min(W, ox + w4), min(H, oy + h4)
        if x1 > x0 and y1 > y0:
            lienzo[y0:y1, x0:x1] = alta[y0 - oy:y1 - oy, x0 - ox:x1 - ox]
        dentro = lienzo >= 0.5
        d = (distance_transform_edt(~dentro) - distance_transform_edt(dentro)) / S
        # Promedio por bloques S×S → rejilla de 24 px.
        d = d.reshape(H // S, S, W // S, S).mean(axis=(1, 3))
        v = np.clip(np.round(255 - 255 * (d / RADIO + CORTE)), 0, 255).astype(np.uint8)
        datos += campo(2, 2, v.tobytes())
    datos += campo(3, 0, w) + campo(4, 0, h)
    datos += campo(5, 0, zz(left)) + campo(6, 0, zz(top - 26)) + campo(7, 0, avance)
    return datos


def main(origen, destino):
    for nombre, archivos, peso in FUENTES:
        rutas = [os.path.join(origen, a) for a in archivos if os.path.exists(os.path.join(origen, a))]
        if not rutas:
            print(nombre, 'sin archivos en', origen, '(se deja como está)')
            continue
        caras = [freetype.Face(r) for r in rutas]
        if peso is not None:
            # Fuentes variables: peso (eje wght) o un dict {eje: valor} (p. ej. {'wght': 600, 'opsz': 20}); los ejes que
            # no se nombran quedan en su valor por defecto.
            ejes = peso if isinstance(peso, dict) else {'wght': peso}
            for cara in caras:
                try:
                    info = cara.get_variation_info()
                    cara.set_var_design_coords(tuple(ejes.get(e.tag, e.default) for e in info.axes))
                except Exception:
                    pass
        carpeta = os.path.join(destino, nombre)
        os.makedirs(carpeta, exist_ok=True)
        for a, b in RANGOS:
            if (a, b) in CON_GLIFO and not any(c.get_char_index(CON_GLIFO[(a, b)]) for c in caras):
                continue
            gl = b''.join(campo(3, 2, x) for cp in range(a, b + 1)
                          if (x := next((g for c in caras if (g := glifo(c, cp))), None)))
            pila = campo(1, 2, nombre.encode()) + campo(2, 2, f'{a}-{b}'.encode()) + gl
            with open(os.path.join(carpeta, f'{a}-{b}.pbf'), 'wb') as f:
                f.write(campo(1, 2, pila))
        print(nombre, 'ok')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'public/fonts')
