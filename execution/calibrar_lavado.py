#!/usr/bin/env python3
"""Calibración del LAVADO por género (16-11): escribe scripts/qa/calibracion-lavado.json con

  sanos   referentes REALES del mismo sitio y escala que el barrido global (foto, cartografía profesional, noche), medidos
          con execution/medir_contraste.py (la cuenta de medirFoto); el detector NO debe darlos por lavados, salvo los que
          son una lámina (`lamina: true`: Esri Topo, Liberty y Positron reales en la selva), que SÍ se avisan;
  malos   esos mismos referentes con un velo que les quita la mitad del contraste (la cuenta es exacta: un velo es una
          transformación afín de la luminancia y los percentiles la siguen): el detector SÍ debe avisarlos;
  nuestros los fotogramas del barrido de los 16 estilos del 16-11 que el detector viejo daba por lavados (medidas del propio
          cazador, docs/diagnosticos/2026-11-16-estilos-region.md) y que miden igual o más contraste que su referente real.

Uso: python3 execution/calibrar_lavado.py <dir de referentes .jpg> [--barrido=<json del cazador>] [--salida=…]
Los referentes se descargan con execution/referentes_contraste.py --guardar=<dir> (Positron/Liberty/Dark reales: captura
MapLibre de OpenFreeMap, scripts/qa/referencias-detector/ref-*-real-*).
"""
from __future__ import annotations

import glob
import json
import os
import sys
from pathlib import Path

from PIL import Image

R = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(R / 'execution'))
from medir_contraste import medir  # noqa: E402

# Género de cada fuente y estilo con que se juzga en el detector (foto → satélite, cartografía → atlas, noche → luces).
GENERO = {'eox': 'foto', 'esri': 'foto', 'bluemarble': 'foto', 'natgeo': 'carta', 'topo': 'carta', 'relieve': 'carta',
          'otm': 'carta', 'positron': 'carta', 'liberty': 'carta', 'bright': 'carta', 'dark': 'noche', 'blackmarble': 'noche',
          'iss': 'noche', 'cia2021': 'carta'}
ESTILO = {'foto': 'satelite', 'carta': 'atlas', 'noche': 'luces'}
# Teselas que no son mapa: «Map data not yet available» de Esri a z ≥ 14 en la selva y CARTO sin clave («API KEY REQUIRED»).
DESCARTE = ('esri-selva-congo-z17', 'natgeo-selva-congo-z14', 'natgeo-marsella-z14', 'natgeo-cusco-z14',
            'topo-selva-congo-z17', 'carto-')
# Lámina real: un mapa de cartografía que en ese sitio es un solo tono (p98 − p2 < LAMINA: Esri Topo, Liberty y Positron
# reales en la selva a z10–z17). El detector las avisa: el género se supera con datos (CLAUDE.md 16-11).
LAMINA = 0.10
# Velo: mezcla con el papel (cartografía) o con un gris claro (foto y noche) que quita la mitad del contraste.
VELO = {'carta': (0.5, 1.0), 'foto': (0.5, 0.6), 'noche': (0.5, 0.6)}


def entrada(nombre: str, m: dict, genero: str, origen: str) -> dict:
    return {'nombre': nombre, 'genero': genero, 'estilo': ESTILO[genero], 'origen': origen,
            **{k: round(m[k], 4) for k in ('media', 'rango', 'p2', 'p98', 'agua')}}


def main(argv: list[str]) -> int:
    opt = {a.split('=')[0][2:]: a.split('=', 1)[1] for a in argv if a.startswith('--') and '=' in a}
    dirs = [a for a in argv if not a.startswith('--')]
    # --medidas=<json>: medidas de medirFoto en el propio Chromium (.tmp/contraste/navegador.mjs) por nombre de archivo; si
    # una imagen está, manda sobre la cuenta en Python (el lienzo reduce con su propio filtro).
    nav = json.load(open(opt['medidas'])) if 'medidas' in opt else {}
    sanos, malos = [], []
    for d in dirs:
        for f in sorted(glob.glob(os.path.join(d, '*.jpg')) + glob.glob(os.path.join(d, '*.png'))):
            n = Path(f).stem.removeprefix('real-').removeprefix('ref-')
            fuente = n.split('-')[0]
            if fuente not in GENERO or any(n.startswith(x) for x in DESCARTE):
                continue
            g = GENERO[fuente]
            m = nav.get(Path(f).name) or medir(Image.open(f))
            e = entrada(n, m, g, f'{Path(f).name}')
            e['medida'] = 'navegador' if Path(f).name in nav else 'python'
            e['lamina'] = g == 'carta' and m['rango'] < LAMINA
            sanos.append(e)
            k, v = VELO[g]
            # El velo mueve los percentiles con la misma afinidad: p' = (1 − k)·p + k·v.
            mv = {'media': (1 - k) * m['media'] + k * v, 'rango': (1 - k) * m['rango'], 'p2': (1 - k) * m['p2'] + k * v,
                  'p98': (1 - k) * m['p98'] + k * v, 'agua': m['agua']}
            # Solo cuenta como malo si el velo deja el cuadro por debajo del contraste de los reales más planos del género
            # (un velo sobre una foto de 0,9 deja 0,45: más que muchas fotos reales; eso no lo puede decir una medida absoluta).
            if not e['lamina'] and mv['rango'] < (0.2 if g != 'carta' else 0.12):
                malos.append(entrada(f'{n}-velo50', mv, g, f'{Path(f).name} con velo del 50 %'))
    nuestros = []
    if 'barrido' in opt:
        d = json.load(open(opt['barrido']))
        for c in d['resultados']:
            for h in c['hallazgos']:
                if h['codigo'] != 'LAVADO' or 'contraste' not in h['detalle']:
                    continue
                med = next(x for x in c['medidas'] if x['t'] == h['t'])
                nuestros.append({'nombre': f"{c['id'].removeprefix('global-')}-z{med['zoom']}", 'estilo': c['estilo'],
                                 'media': round(med['media'], 4), 'rango': round(med['rango'], 4), 'agua': round(med['agua'], 4)})
    salida = Path(opt.get('salida', R / 'scripts/qa/calibracion-lavado.json'))
    salida.write_text(json.dumps({'nota': __doc__.split('\n\n')[0], 'sanos': sanos, 'malos': malos, 'nuestros': nuestros},
                                 ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'{len(sanos)} sanos ({sum(s["lamina"] for s in sanos)} láminas), {len(malos)} malos, {len(nuestros)} nuestros → {salida}')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
