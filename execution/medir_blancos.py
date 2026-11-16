#!/usr/bin/env python3
"""Blancos fílmicos (13-11): compara fotogramas del reel antes/después de un cambio de etalonaje que toca las luces.

Para cada fotograma común a las dos carpetas (nombres de scripts/llamas-fotogramas.mjs) y su recorte de la lámina
(filas.json de execution/lamina_llamas.py):
  techo        percentil 99,9 del canal máximo en el recorte de la llama (×255; el cuadro entero lleva rótulos blancos): con el techo de la curva fílmica nada pasaba de ~223–234.
  nucleo       núcleo casi blanco de la llama en el recorte (execution/medir_llama.py; referentes IFT-5 0,61–0,99).
  quemado      índice QUEMADO de la tierra del cuadro entero (execution/critico_video.py; límite 1,42) y saturación mediana.
  tono         G/R y saturación de la tierra (tono_tierra, la medida de scripts/critico/prueba-tono-satelite.py).
  cambio_fuera fracción de píxeles que cambian > 3 niveles FUERA del recorte de la llama dilatado (debe ser ~0: lo que no
               emite no se toca).
Uso: python3 execution/medir_blancos.py <antes> <despues> <filas.json> <formato 16x9|9x16> [--json salida.json]
"""
import json
import sys
import warnings
from pathlib import Path

import numpy as np
from PIL import Image

R = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(R / 'execution'))
warnings.filterwarnings('ignore')
import critico_video as C  # noqa: E402
import medir_llama as M  # noqa: E402


def medir(ruta, recorte):
    im = Image.open(ruta).convert('RGB')
    a = np.asarray(im, np.float32) / 255
    h, w, _ = a.shape
    x0, y0, x1, y1 = recorte
    sub = a[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)]
    ml = M.medir(sub)
    q = C.medir_quemado(im)
    t = C.tono_tierra(im)
    return a, {'techo': round(float(np.percentile(sub.max(axis=2), 99.9)) * 255, 1),
               'nucleo': round(float(ml['nucleo_blanco']), 3) if ml.get('llama') else None,
               'quemado': round(q['indice'], 3) if q else None, 'sat_tierra': round(q['sat'], 3) if q else None,
               'gr_tierra': round(t['gr'], 3) if t else None}


def main(antes, despues, filas_json, formato, salida=None):
    filas = json.loads(Path(filas_json).read_text(encoding='utf-8'))
    res = []
    for f in filas:
        nombre = f"{formato}-t{f['t']:05.2f}.jpg"
        pa, pd = Path(antes) / nombre, Path(despues) / nombre
        if not (pa.exists() and pd.exists()):
            continue
        a, ma = medir(pa, f['recorte'])
        d, md = medir(pd, f['recorte'])
        h, w, _ = a.shape
        x0, y0, x1, y1 = f['recorte']
        fuera = np.ones((h, w), bool)
        mx, my = 0.08, 0.08  # el halo (halation) de la llama sale algo del recorte
        fuera[max(0, int((y0 - my) * h)):int((y1 + my) * h), max(0, int((x0 - mx) * w)):int((x1 + mx) * w)] = False
        cambio = (np.abs(a - d).max(axis=2) > 3 / 255) & fuera
        r = {'t': f['t'], 'titulo': f['titulo'], 'antes': ma, 'despues': md, 'cambio_fuera': round(float(cambio.sum() / fuera.sum()), 4)}
        res.append(r)
        print(f"{formato} t={f['t']:5.2f} {f['titulo']:<26} techo {ma['techo']:5.1f}→{md['techo']:5.1f} · núcleo {ma['nucleo']}→{md['nucleo']}"
              f" · QUEMADO {ma['quemado']}→{md['quemado']} · sat tierra {ma['sat_tierra']}→{md['sat_tierra']}"
              f" · G/R {ma['gr_tierra']}→{md['gr_tierra']} · cambia fuera de la llama {r['cambio_fuera'] * 100:.2f} %")
    if salida:
        Path(salida).write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
    return res


if __name__ == '__main__':
    args = [x for x in sys.argv[1:] if not x.startswith('--json')]
    js = next((x.split('=', 1)[1] for x in sys.argv[1:] if x.startswith('--json=')), None)
    main(*args[:4], salida=js)
