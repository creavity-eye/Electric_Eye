#!/usr/bin/env python3
"""Complemento del juez de entrega (execution/juez_entrega.py): «meseta crema» en los planos de tierra.

Crítico 13-11: el casco de Necoclí salía como una mancha clara, cálida, poco saturada y LISA. En una foto aérea real un
pueblo es lo contrario: tejados oscuros y claros, calles, patios con árboles y sombras (ortofoto de Necoclí y Turbo:
textura de paso alto 0,09, crema 4–5 %; execution/medir_pueblo.py). Aquí se busca, sin georreferencia, la mancha conexa
más grande de bloques «meseta crema» en la mitad baja del cuadro (lo alto de un plano oblicuo es bruma y cielo): claros,
cálidos, no verdes, CASI SIN OSCUROS y con grano (ver mancha_crema). Alta si ocupa ≥ 1,5 % del cuadro; media desde 1,2 % (mesa y penacho de t31 y t7: ≤ 1,05 %). Calibrado con el t27,5 de la
vuelta anterior (meseta crema de Necoclí: alta) y el de esta (pasa); prueba en scripts/prueba-pueblo-real.mjs.

Sujetos fuera (13-11): en el 16:9 de t35,5 el juez dio alta a una mancha en x 0,43–0,60, y 0,55–0,82 que era la MESA de
lanzamiento con el vapor del encendido de aterrizaje del Super Heavy recién capturado (el casco del pueblo estaba arriba a
la derecha con tejados oscuros): hormigón claro y vapor gris crema con grumos pasan por «claro, cálido, sin oscuros y con
grano» igual que la meseta. Sin georreferencia no se distinguen por color, así que el motor exporta la caja en pantalla de
cada vehículo y su infraestructura (src/reel.ts, anotarSujeto: cohete, penacho, torre y mesa, vapor y nube del despegue) y
el crítico la guarda en fotos.json → `sujetos`; aquí los bloques que tocan esas cajas (con un margen del 2 % del ancho en
la torre, la mesa, el penacho y las nubes; sin margen en el vehículo) no cuentan. Un cohete, su mesa o su vapor no son un pueblo; la meseta crema real queda fuera de ellas y sigue dando alta
(calibración en scripts/critico/calibracion/pueblo-*.json).

Uso: python3 execution/juez_extra/pueblo.py <carpeta del crítico>  →  {"hallazgos": [...]}
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from genero_estilo import genero_de  # noqa: E402

UMBRAL_ALTA, UMBRAL_MEDIA = 0.015, 0.012
MARGEN_SUJETO = 0.02  # fracción del ancho alrededor de cada caja de sujeto (el vapor y la sombra rebasan la pieza)


def mancha_crema(im, excluir=()):
    """Fracción del cuadro del mayor grupo conexo de bloques «meseta crema» (mitad baja) y su caja (x0, y0, x1, y1) en 0–1.

    Bloque de 16 px (a 960 px de ancho): claro (L media > 0,55), cálido (R > B), no verde, casi sin oscuros (< 6 % de
    píxeles con L < 0,35: un casco real tiene tejados oscuros, sombras y árboles, ≈ 25–45 % en la ortofoto de Necoclí) y con
    grano (desviación de L > 0,035: el penacho, la mesa de lanzamiento o una nube son lisos y no son pueblo).
    `excluir`: cajas (x0, y0, x1, y1[, k]) en fracciones del cuadro de los sujetos 3D (cohete, torre y mesa, vapor): sus
    bloques no cuentan (con k · MARGEN_SUJETO de margen; k = 1 si no se da).
    """
    im = im.convert('RGB')
    w = 960
    im = im.resize((w, max(1, round(w * im.height / im.width))), Image.BILINEAR)
    a = np.asarray(im).astype(np.float32)
    H, W = a.shape[:2]
    B = 16
    h2, w2 = H // B, W // B
    a = a[:h2 * B, :w2 * B]
    L = (0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    blo = lambda x: x.reshape(h2, B, w2, B).mean((1, 3))
    Lm, Ls = blo(L), np.sqrt(np.maximum(0, blo(L * L) - blo(L) ** 2))
    osc = blo((L < 0.35).astype(np.float32))
    rm, gm, bm = blo(r), blo(g), blo(b)
    m = (Lm > 0.55) & (rm > bm * 1.05) & ~((gm > rm * 1.04) & (gm > bm * 1.08)) & (osc < 0.06) & (Ls > 0.035)
    m[: int(h2 * 0.45)] = False  # bruma y cielo de los planos oblicuos
    if len(excluir):
        mx, my = MARGEN_SUJETO, MARGEN_SUJETO * W / H
        xc, yc = (np.arange(w2) + 0.5) / w2, (np.arange(h2) + 0.5) / h2
        bx, by = 0.5 / w2, 0.5 / h2  # medio bloque: cuenta el bloque que TOCA la caja, no solo el que tiene el centro dentro
        for caja in excluir:
            x0, y0, x1, y1 = caja[:4]
            k = caja[4] if len(caja) > 4 else 1.0  # margen relativo (0 para un vehículo: su caja ya es su silueta)
            fx = (xc + bx > x0 - k * mx) & (xc - bx < x1 + k * mx)
            fy = (yc + by > y0 - k * my) & (yc - by < y1 + k * my)
            m[np.ix_(fy, fx)] = False
    try:
        from scipy import ndimage
        lab, n = ndimage.label(m)
        if not n:
            return 0.0, None
        tam = np.bincount(lab.ravel())[1:]
        k = int(tam.argmax()) + 1
        ys, xs = np.nonzero(lab == k)
        return float(tam.max()) / (h2 * w2), (xs.min() / w2, ys.min() / h2, (xs.max() + 1) / w2, (ys.max() + 1) / h2)
    except ImportError:
        return float(m.mean()), None


def cajas_sujetos(f, meta, tam):
    """Cajas de los sujetos 3D de un fotograma (fotos.json → `sujetos`, px de un cuadro de `anchoCajas` de ancho) en
    fracciones del cuadro."""
    W, H = tam
    ac = float(meta.get('anchoCajas', 1080))
    alto = ac * H / W
    # Margen: entero para la infraestructura y las nubes (el vapor y la sombra rebasan la pieza); ninguno para un vehículo
    # (su caja ya es el cilindro con su radio: con margen, el propulsor que cae sobre el pueblo le restaba casco real).
    infra = ('torre', 'vapor', 'nube', 'penacho')
    return [(c['caja'][0] / ac, c['caja'][1] / alto, c['caja'][2] / ac, c['caja'][3] / alto,
             1.0 if str(c.get('texto', '')).startswith(infra) else 0.0)
            for c in f.get('sujetos', []) if c.get('caja') and len(c['caja']) == 4]


def main(carpeta):
    d = Path(carpeta)
    meta = json.loads((d / 'fotos.json').read_text(encoding='utf-8')) if (d / 'fotos.json').exists() else {'fotos': [{'archivo': p.name, 't': i} for i, p in enumerate(sorted(d.glob('t*.png')))]}
    # Medida de foto aérea (ortofoto, Sentinel-2): en una carta no se aplica (22-12, el papel crema del atlas daba «casco de
    # pueblo liso» y su agua de tinta plana «mar gris»; execution/genero_estilo.py).
    if genero_de(meta or {}, d) == 'carta':
        return {'hallazgos': [], 'sin_juzgar': 'carta'}
    hz = []
    for f in meta.get('fotos', []):
        p = d / f['archivo']
        if not p.exists():
            continue
        im = Image.open(p)
        # Solo planos de tierra de día (en el espacio o de noche no hay pueblo que juzgar).
        if np.asarray(im.convert('L').resize((96, 54))).mean() < 40:
            continue
        frac, caja = mancha_crema(im, cajas_sujetos(f, meta, im.size))
        if frac >= UMBRAL_MEDIA:
            donde = f' en x {caja[0]:.2f}–{caja[2]:.2f}, y {caja[1]:.2f}–{caja[3]:.2f}' if caja else ''
            hz.append({'gravedad': 'alta' if frac >= UMBRAL_ALTA else 'media', 'tipo': 'PUEBLO-CREMA', 't': float(f['t']),
                       'texto': f'mancha crema lisa del {100 * frac:.1f} % del cuadro{donde}: un casco real tiene tejados, calles, '
                                'patios con árboles y sombras (execution/medir_pueblo.py)'})
    return {'hallazgos': hz}


if __name__ == '__main__':
    print(json.dumps(main(sys.argv[1]), ensure_ascii=False))
