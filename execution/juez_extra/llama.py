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
"""
import json
import sys
import warnings
from pathlib import Path

import numpy as np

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
        m = M.medir(a)
        if not m.get('llama'):
            continue
        b = m.get('borde') or {}
        # Sólo lo que parece una llama: alargada y cálida (no una nube iluminada ni el texto de un rótulo).
        if b.get('aspecto', 0) < 2.2 or m['largo_px'] < 18 or m['calido_cola'] < 0.03:
            continue
        if m['nucleo_blanco'] < 0.02:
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
