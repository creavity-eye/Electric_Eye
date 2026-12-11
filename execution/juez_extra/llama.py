#!/usr/bin/env python3
"""Complemento del juez de entrega (execution/juez_entrega.py): llamas de cohete incandescentes.

Recibe la carpeta del crítico de vídeo (fotos.json + fotogramas) y devuelve JSON
{"hallazgos": [{"gravedad", "tipo": "LLAMA", "t", "texto"}]}.

En los fotogramas con un elemento «lanzamiento» activo busca la llama (execution/medir_llama.py: brillante y cálida o
casi blanca, alargada). En los referentes reales (referencias/llamas/FUENTES.md) el chorro junto a la tobera SATURA a
casi blanco (núcleo 0,09–0,99); una llama sólo naranja-amarilla es la llama «pintada» de antes (13-11: 0,00 en todos
los fotogramas del despegue, la vuelta y el aterrizaje). Con la llama grande en cuadro (≥ 60 px de largo) mide además el
borde: liso como un cono (temblor < 0,025) es hallazgo. A 1 fps no se mide el parpadeo (lo mide la prueba
scripts/prueba-llama-natural.mjs a 30 fps). Gravedad «media»: el juez veta por los altos, esto avisa.

Con las cajas del motor (fotos.json → sujetos, 11-12) la llama se mide DENTRO de la caja de su penacho: buscada en todo el
cuadro, la «llama» del reel Necoclí → ISS eran la barra de arena clara del mar (16:9 t2), la nube del despegue (t4) y el
rastro del ascenso (t17), mientras la llama de verdad sí tenía su núcleo blanco. Un fotograma con sujetos y sin penacho no
tiene llama que juzgar; uno sin sujetos (MP4 sin cajas) se mide entero, como antes.
"""
import json
import sys
import warnings
from pathlib import Path

import numpy as np
from PIL import Image

R = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(R / 'execution'))
warnings.filterwarnings('ignore')
import medir_llama as M  # noqa: E402


def ventanas_lanzamiento(proyecto):
    """Intervalos [desde, hasta] (s de vídeo) de los elementos de lanzamiento del proyecto."""
    try:
        p = json.loads(Path(proyecto).read_text(encoding='utf-8'))
    except Exception:
        return []
    v = []
    for e in p.get('elementos', []):
        if e.get('modo') == 'lanzamiento' or e.get('tipo') == 'lanzamiento':
            d = float(e.get('desde') or 0)
            h = e.get('hasta')
            v.append((d, float(h) if h is not None else d + float(e.get('duracion') or p.get('duracion', 60))))
    return v


def main(carpeta):
    d = Path(carpeta)
    meta = json.loads((d / 'fotos.json').read_text(encoding='utf-8'))
    proyecto = meta.get('proyecto')
    if proyecto and not Path(proyecto).is_absolute():
        proyecto = str(R / proyecto)
    vent = ventanas_lanzamiento(proyecto) if proyecto else []
    hz = []
    sin_nucleo = []
    techo = []
    for f in meta.get('fotos', []):
        t = float(f['t'])
        if not any(a <= t <= b for a, b in vent):
            continue
        ruta = d / f['archivo']
        if not ruta.exists():
            continue
        a = M.cargar(str(ruta))
        sujetos = f.get('sujetos')
        if sujetos is not None:
            # «· arranque» (src/mision-starship.ts): los Raptor arrancando, sin núcleo todavía; no se juzga.
            pen = [c for c in sujetos if 'penacho' in c.get('texto', '') and 'arranque' not in c.get('texto', '')]
            if not pen:
                continue
            k = a.shape[1] / float(meta.get('anchoCajas') or 1080)
            H_, W_ = a.shape[:2]
            peor = None
            for c in pen:
                x0, y0, x1, y1 = [v * k for v in c['caja']]
                # Un penacho cortado por el borde (la nave que sale de cuadro, 16:9 t20 / 9:16 t19) no se juzga: en su caja
                # sólo queda la estela del ascenso, crema y alargada como una llama sin núcleo.
                if x0 <= 1 or y0 <= 1 or x1 >= W_ - 1 or y1 >= H_ - 1:
                    continue
                mx, my = max(6.0, 0.6 * (x1 - x0)), max(6.0, 0.25 * (y1 - y0))
                sub = a[max(0, int(y0 - my)):int(y1 + my) + 1, max(0, int(x0 - mx)):int(x1 + mx) + 1]
                if sub.shape[0] < 8 or sub.shape[1] < 4:
                    continue
                mm = M.medir(sub)
                if mm.get('llama') and (peor is None or mm['nucleo_blanco'] < peor[0]['nucleo_blanco']):
                    peor = (mm, sub)
            if peor is None:
                continue
            m, a = peor
        else:
            m = M.medir(a)
        if not m.get('llama'):
            continue
        # El núcleo junto a la tobera mide 2–3 px a la resolución de entrega; reducido (672 px de ancho: el crítico local y el
        # juez del MP4 en el PC) queda en 1 px y su fracción no llega al 2 % (11-12: 16:9 t19 núcleo 0,01 a 672, sin
        # hallazgo a 1920): a escala reducida basta un píxel casi blanco (luz ≥ 0,9, saturación ≤ 0,25) en la llama. Bajo
        # 600 px de ancho (9:16 del crítico local, 378 px) no se juzga: 9:16 t11 da 0,73 a 378 y núcleo 0,855 a 1080.
        ancho_img = Image.open(ruta).size[0]
        reducido = min(Image.open(ruta).size) < 1000
        nucleo_medible = ancho_img >= 600
        px = a[m['_mask']]
        satp = (px.max(axis=1) - px.min(axis=1)) / np.maximum(px.max(axis=1), 1e-4)
        blanco_max = float(np.max((px @ np.array([0.2126, 0.7152, 0.0722])) * (satp <= 0.25))) if len(px) else 0.0
        con_nucleo = m['nucleo_blanco'] >= 0.02 or (reducido and blanco_max >= 0.9)
        b = m.get('borde') or {}
        # Sólo lo que parece una llama: alargada y cálida (no una nube iluminada ni el texto de un rótulo).
        if b.get('aspecto', 0) < 2.2 or m['largo_px'] < 18 or m['calido_cola'] < 0.03:
            continue
        if nucleo_medible and not con_nucleo:
            sin_nucleo.append(t)
            techo.append(float(np.percentile(a.max(axis=2), 99.99)))
        if m['largo_px'] >= 60 and b.get('temblor', 1) < M.UMBRALES['temblor_min']:
            hz.append({'gravedad': 'media', 'tipo': 'LLAMA', 't': t,
                       'texto': f"llama de borde liso como un cono (temblor {b['temblor']:.3f} < {M.UMBRALES['temblor_min']}; "
                                f"referentes IFT-5 0,03–0,09)"})
    if sin_nucleo:
        hz.append({'gravedad': 'media', 'tipo': 'LLAMA', 't': sin_nucleo[0],
                   'texto': f"llama sin núcleo incandescente casi blanco en {len(sin_nucleo)} fotograma(s) "
                            f"(t = {', '.join(f'{x:g}' for x in sin_nucleo[:6])}): en las fotos reales el chorro satura a blanco "
                            "junto a la tobera"
                            + (f" (el cuadro no pasa de {max(techo) * 255:.0f}/255: la llama no llega a la película como emisión; "
                               "su sombreador debe escribir la marca EMISION_MARCA (alfa 250, src/luz-piezas3d.ts) para que el hombro "
                               "de emisión de src/lente-mapa.ts la lleve a blanco)" if techo and max(techo) < 0.93 else '')})
    return {'hallazgos': hz}


if __name__ == '__main__':
    try:
        print(json.dumps(main(sys.argv[1]), ensure_ascii=False))
    except Exception as e:  # el juez no debe caerse por un complemento
        print(json.dumps({'hallazgos': [{'gravedad': 'media', 'tipo': 'LLAMA', 't': 0, 'texto': f'medidor de llama: {e}'}]}))
