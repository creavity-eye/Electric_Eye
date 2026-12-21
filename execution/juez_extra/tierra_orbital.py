#!/usr/bin/env python3
"""Juez extra (contrato de execution/juez_entrega.py): la Tierra vista desde la órbita frente a las fotos de la NASA.

Auditoría del 13-11 (reel Necoclí → ISS): limbo lavanda (80, 75, 142) frente al cian de la NASA y disco R/B 0,41,
saturación 0,63. Rangos medidos con execution/medir_tierra_orbital.py en scripts/qa/calibracion-juez/nasa (iss-limbo,
canadarm): limbo G/R 1,4–1,85 y B/R 1,75–2,75; disco R/B 0,63–0,80 y saturación 0,20–0,38. Se exige con holgura (el
disco incluye mar abierto sin nubes, más azul que esas fotos): limbo G/R ≥ 1,2 y B/R ≥ 1,6; disco R/B ≥ 0,55 y
saturación ≤ 0,45 en la mediana de los fotogramas con limbo. Uso: tierra_orbital.py <carpeta> → JSON de hallazgos.

MOTAS-LIMBO (21-12, cazado a ojo por el coordinador con el juez en APROBADO): una fila de motas oscuras de 1–2 px a lo
largo del limbo, bajo la banda azul (el descarte del limbo por píxel con antialias; src/espacio/tierra-real.ts). Se cuentan
con motas_limbo (execution/medir_tierra_orbital.py) en cada fotograma de órbita: antes del arreglo, mediana 31 (16:9) y 11
(9:16) por fotograma; después, 0 (las nubes del borde dan como mucho 4 sueltas). Alto con mediana ≥ 3 o algún fotograma ≥ 12.
"""
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from medir_tierra_orbital import medir, motas_limbo  # noqa: E402

MOTAS_MEDIANA, MOTAS_PICO = 3, 12

d = Path(sys.argv[1])
meta = json.loads((d / 'fotos.json').read_text(encoding='utf-8')) if (d / 'fotos.json').exists() else {}
fotos = meta['fotos'] if meta else [{'t': i, 'archivo': p.name} for i, p in enumerate(sorted(d.glob('*.png')))]
ms = []
for f in fotos:
    m = medir(str(d / f['archivo']))
    # Solo fotogramas de órbita (13-11): encima del limbo, el negro del espacio (≥ 8 % del alto y luz media < 0,06). En 9:16 el
    # plano de la plataforma (t = 1: cielo de tierra oscuro sobre la selva) daba un «limbo» lavanda falso (LIMBO alto).
    if m.get('limbo') and m.get('y_limbo', 0) >= 0.08:
        a = np.asarray(Image.open(d / f['archivo']).convert('L'), np.float32) / 255
        # Negro del espacio = la cuarta parte más oscura de lo que hay sobre el limbo (p25 < 0,045), no la media: en las fotos
        # de la NASA la propia estación o el Canadarm ocupan parte de ese cielo (media 0,16–0,18, p25 0,016–0,035) y la media
        # dejaba fuera los referentes de calibración (scripts/qa/prueba-tierra-orbital.py: 0 medidas).
        if float(np.percentile(a[:max(1, int(m['y_limbo'] * a.shape[0] * 0.9))], 25)) < 0.045:
            m['motas'] = motas_limbo(str(d / f['archivo']), f.get('sujetos', []), meta.get('anchoCajas', 1080))[0]
            ms.append((f['t'], m))
hz = []
if len(ms) >= 3:
    med = {k: float(np.median([m[k] for _, m in ms])) for k in ('limbo_gr', 'limbo_br', 'disco_rb', 'disco_sat')}
    if med['limbo_gr'] < 1.2 or med['limbo_br'] < 1.6:
        hz.append({'gravedad': 'alta', 'tipo': 'LIMBO', 't': ms[0][0], 'texto': f"limbo G/R {med['limbo_gr']:.2f}, B/R {med['limbo_br']:.2f} (NASA 1,4–1,85 y 1,75–2,75: cian, no lavanda)"})
    if med['disco_rb'] < 0.55 or med['disco_sat'] > 0.45:
        hz.append({'gravedad': 'alta', 'tipo': 'ORBITA', 't': ms[0][0], 'texto': f"Tierra desde la órbita R/B {med['disco_rb']:.2f}, saturación {med['disco_sat']:.2f} (NASA 0,63–0,80 y 0,20–0,38)"})
if ms:
    motas = [m['motas'] for _, m in ms]
    med_m, pico = float(np.median(motas)), max(motas)
    if med_m >= MOTAS_MEDIANA or pico >= MOTAS_PICO:
        t_pico = ms[int(np.argmax(motas))][0]
        hz.append({'gravedad': 'alta', 'tipo': 'MOTAS-LIMBO', 't': t_pico, 'texto': f"motas oscuras sueltas a lo largo del limbo: mediana {med_m:.0f} "
                   f"por fotograma de órbita, {pico} en t{t_pico:g} (sano ≤ 4 sueltas de nubes): píxeles del borde sin malla ni limbo"})
print(json.dumps({'hallazgos': hz, 'medidas': len(ms), 'motas': [[t, m['motas']] for t, m in ms]}, ensure_ascii=False))
