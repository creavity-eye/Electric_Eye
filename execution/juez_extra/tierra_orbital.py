#!/usr/bin/env python3
"""Juez extra (contrato de execution/juez_entrega.py): la Tierra vista desde la órbita frente a las fotos de la NASA.

Auditoría del 13-11 (reel Necoclí → ISS): limbo lavanda (80, 75, 142) frente al cian de la NASA y disco R/B 0,41,
saturación 0,63. Rangos medidos con execution/medir_tierra_orbital.py en scripts/qa/calibracion-juez/nasa (iss-limbo,
canadarm): limbo G/R 1,4–1,85 y B/R 1,75–2,75; disco R/B 0,63–0,80 y saturación 0,20–0,38. Se exige con holgura (el
disco incluye mar abierto sin nubes, más azul que esas fotos): limbo G/R ≥ 1,2 y B/R ≥ 1,6; disco R/B ≥ 0,55 y
saturación ≤ 0,45 en la mediana de los fotogramas con limbo. Uso: tierra_orbital.py <carpeta> → JSON de hallazgos.
"""
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from medir_tierra_orbital import medir  # noqa: E402

d = Path(sys.argv[1])
fotos = json.loads((d / 'fotos.json').read_text(encoding='utf-8'))['fotos'] if (d / 'fotos.json').exists() else [
    {'t': i, 'archivo': p.name} for i, p in enumerate(sorted(d.glob('*.png')))]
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
            ms.append((f['t'], m))
hz = []
if len(ms) >= 3:
    med = {k: float(np.median([m[k] for _, m in ms])) for k in ('limbo_gr', 'limbo_br', 'disco_rb', 'disco_sat')}
    if med['limbo_gr'] < 1.2 or med['limbo_br'] < 1.6:
        hz.append({'gravedad': 'alta', 'tipo': 'LIMBO', 't': ms[0][0], 'texto': f"limbo G/R {med['limbo_gr']:.2f}, B/R {med['limbo_br']:.2f} (NASA 1,4–1,85 y 1,75–2,75: cian, no lavanda)"})
    if med['disco_rb'] < 0.55 or med['disco_sat'] > 0.45:
        hz.append({'gravedad': 'alta', 'tipo': 'ORBITA', 't': ms[0][0], 'texto': f"Tierra desde la órbita R/B {med['disco_rb']:.2f}, saturación {med['disco_sat']:.2f} (NASA 0,63–0,80 y 0,20–0,38)"})
print(json.dumps({'hallazgos': hz, 'medidas': len(ms)}, ensure_ascii=False))
