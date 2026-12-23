#!/usr/bin/env python3
"""Género del estilo de mapa de un vídeo, para que el crítico y el juez de entrega apliquen a cada uno su vara (22-12).

El juez se construyó para el reel fotográfico Necoclí → ISS (estilo «hiperreal») y juzgaba un mapa de atlas sobre papel
crema con las medidas de una foto aérea: la tierra «demasiado clara» frente a AI Telly (lum 0,70–0,75 frente a 0,24–0,62),
el papel crema como «casco de pueblo liso» (PUEBLO-CREMA) y, como «el cohete», el relleno naranja de Irán y el papel
(SUJETO). Cada género tiene su referente medido:
  foto   hiperreal, satélite, tierra: AI Telly, la NASA desde la ISS, Sentinel-2/ortofotos del sitio (lo de siempre).
  carta  atlas, documental, minimal, geopolítico, grabado…: la cartografía real medida por el mismo camino que el cazador
         (scripts/qa/calibracion-lavado.json, «sanos» de género carta: OpenFreeMap, National Geographic, Esri Topo,
         OpenTopoMap… capturados en la geometría del barrido; execution/medir_contraste.py).
  noche  luces, noche, noche-dramática: fotos de la ISS de noche (execution/medir_noche.py, teselas y fotogramas).
Los conjuntos son los de scripts/qa/detectores.mjs (IMAGEN, NOCHE) y src/estilos.ts (ESTILOS_IMAGEN_ALTA); la prueba
scripts/qa/prueba-juez-entrega.py (12) comprueba que no se separan; como en detectores.mjs, todo estilo que no es de foto
ni de noche es carta. Sin estilo (carpetas sueltas, un MP4 sin proyecto) el género es «foto»: la vara más estricta y la de
siempre, nada se relaja por no saberlo. La noche aún no tiene rango propio de vídeo en el juez: se juzga con la de foto."""
import json
from pathlib import Path

R = Path(__file__).resolve().parents[1]
FOTO = frozenset({'hiperreal', 'satelite', 'tierra'})
NOCHE = frozenset({'luces', 'noche', 'noche-dramatica'})


def genero(estilo):
    """'foto' | 'carta' | 'noche' de un id de estilo (sin estilo → 'foto'; uno que no es de foto ni de noche → 'carta')."""
    if not estilo or estilo in FOTO:
        return 'foto'
    return 'noche' if estilo in NOCHE else 'carta'


def estilo_de(meta, base=None):
    """Estilo de un fotos.json (clave `estilo`, la escribe scripts/qa/critico-video.mjs) o del proyecto al que apunta."""
    if meta.get('estilo'):
        return meta['estilo']
    ruta = str(meta.get('proyecto') or '')
    if not ruta.endswith('.json'):
        return None
    for cand in (Path(ruta), R / ruta, Path(base or '.') / ruta):
        try:
            return json.loads(cand.read_text(encoding='utf-8')).get('estilo')
        except (OSError, ValueError):
            continue
    return None


def genero_de(meta, base=None):
    return genero(estilo_de(meta, base))


def bandas_carta():
    """Referente medido de la cartografía real (calibracion-lavado.json, sanos de género carta que no son una lámina lisa):
    media de luminancia y p98 − p2 por el camino del cazador. Como con AI Telly (p25–p75 de cada tramo y el rango que los
    cubre), aquí el p25–p75 de cada proveedor (Positron, Liberty, Bright, National Geographic, Esri Topo y relieve,
    OpenTopoMap, CIA) y el rango que los cubre."""
    import numpy as np
    j = json.loads((R / 'scripts/qa/calibracion-lavado.json').read_text(encoding='utf-8'))
    sanos = [x for x in j['sanos'] if x.get('genero') == 'carta' and not x.get('lamina')]
    por = {}
    for x in sanos:
        por.setdefault(x['nombre'].split('-')[0], []).append(x)
    out = {}
    for k in ('media', 'rango'):
        lo = min(float(np.percentile([x[k] for x in v], 25)) for v in por.values())
        hi = max(float(np.percentile([x[k] for x in v], 75)) for v in por.values())
        out[k] = (lo, hi)
    return out, len(sanos), sorted(por)


def umbral_lavado_carta():
    """rangoCarta de scripts/qa/detectores.mjs (LAVADO de la cartografía: entre las láminas reales < 0,10 y el mapa real
    más plano con contenido, 0,13–0,14), leído del archivo para que no se separen."""
    import re
    js = (R / 'scripts/qa/detectores.mjs').read_text(encoding='utf-8')
    return float(re.search(r'rangoCarta:\s*([\d.]+)', js).group(1))
