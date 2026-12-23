#!/usr/bin/env python3
"""Mide las fotos de referencia del cielo físico (referencias/cielo/, FUENTES.md): R/B (sRGB 8 bits, como lo mide la prueba
en el fotograma) de la misma pintura al sol y a la sombra, del cielo y del vidrio, en cajas fijas marcadas a mano sobre cada
foto. Da los objetivos de scripts/prueba-cielo-fisico.mjs: la prueba los relee de aquí, no los lleva escritos.

La cara al sol y la cara en sombra se miden en pintura blanca o gris claro; la pintura del VAB no es neutra (al sol de
mediodía da R/B 1,02), así que los objetivos de una pintura neutra se dividen por ese 1,02 (`pintura`).

Uso: python3 execution/medir_cielo_fotos.py [--json]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
DIR = RAIZ / 'referencias' / 'cielo'

# Cajas (x0, y0, x1, y1) en píxeles de cada archivo, marcadas a mano mirando la foto (FUENTES.md describe cada una).
FOTOS = {
    'dorada-vab-2017-02-07.jpg': {
        'sol': {'azimut': 108.9, 'elevacion': 2.8},
        'cajas': {
            'luz': [(770, 520, 860, 640)],                 # cara del VAB con el logotipo, al sol rasante (pintura blanca)
            'sombra': [(326, 756, 345, 785)],              # caja blanca del primer plano: su cara al antisol
            'cenit': [(1100, 0, 1280, 20)],
        }},
    'mediodia-vab-2017-09-27.jpg': {
        'sol': {'azimut': 172.9, 'elevacion': 59.3},
        'cajas': {
            'luz': [(560, 850, 690, 1080)],                # cara sur, blanca, al sol
            'sombra': [(718, 640, 738, 1080), (820, 700, 832, 1050)],  # cara este, paneles blancos: el sol a 83° (rasante)
            'cenit': [(600, 0, 1200, 60)],
        }},
    'mediodia-vab-2020-10-27.jpg': {
        'sol': {'azimut': 158.7, 'elevacion': 45.9},
        'cajas': {
            'luz': [(215, 370, 300, 560)],                 # cara de la bandera, blanca, al sol
            'cenit': [(700, 0, 1270, 40)],
        }},
    'mediodia-sede-2017-03-17.jpg': {
        'sol': {'azimut': 229.7, 'elevacion': 48.6},
        'cajas': {
            'luz': [(260, 330, 920, 345)],                 # antepechos de la fachada, al sol
            'vidrio': [(470, 345, 550, 380), (690, 350, 790, 365), (820, 470, 920, 500)],  # vidrio: refleja el cielo
            'cenit': [(20, 20, 260, 120)],
        }},
    # Revelada (cielo (2, 20, 39), cara al sol R/B 2,1): se mide y se lista, pero no da objetivos.
    'dorada-vab-2022-01-19.jpg': {
        'sol': {'azimut': 111.0, 'elevacion': None},
        'revelada': True,
        'cajas': {
            'luz': [(380, 380, 440, 520)],
            'sombra': [(240, 550, 335, 640)],
            'cenit': [(300, 10, 800, 60)],
        }},
}


def medir():
    out = {}
    for f, d in FOTOS.items():
        a = np.asarray(Image.open(DIR / f).convert('RGB'), dtype=np.float64)
        r = {'sol': d['sol'], 'revelada': d.get('revelada', False)}
        for k, cajas in d['cajas'].items():
            px = np.concatenate([a[y0:y1, x0:x1].reshape(-1, 3) for x0, y0, x1, y1 in cajas])
            m = px.mean(0)
            r[k] = {'rgb': [round(float(v), 1) for v in m], 'rb': round(float(m[0] / m[2]), 3)}
        out[f] = r
    pintura = out['mediodia-vab-2017-09-27.jpg']['luz']['rb']
    obj = {
        'pintura_vab': pintura,
        'dorada': {'elevacion': out['dorada-vab-2017-02-07.jpg']['sol']['elevacion'],
                   'rgb_luz': out['dorada-vab-2017-02-07.jpg']['luz']['rgb'],
                   'rgb_sombra': out['dorada-vab-2017-02-07.jpg']['sombra']['rgb'],
                   'luz': round(out['dorada-vab-2017-02-07.jpg']['luz']['rb'] / pintura, 3),
                   'sombra': out['dorada-vab-2017-02-07.jpg']['sombra']['rb']},
        'mediodia': {'elevacion': out['mediodia-vab-2017-09-27.jpg']['sol']['elevacion'],
                     'luz': round(float(np.mean([out[f]['luz']['rb'] for f in ('mediodia-vab-2017-09-27.jpg', 'mediodia-vab-2020-10-27.jpg', 'mediodia-sede-2017-03-17.jpg')])) / pintura, 3),
                     'sombra': round(out['mediodia-vab-2017-09-27.jpg']['sombra']['rb'] / pintura, 3),
                     'vidrio': out['mediodia-sede-2017-03-17.jpg']['vidrio']['rb']},
    }
    return {'fotos': out, 'objetivos': obj}


if __name__ == '__main__':
    r = medir()
    if '--json' in sys.argv:
        print(json.dumps(r))
    else:
        for f, d in r['fotos'].items():
            print(f, {k: v['rb'] for k, v in d.items() if isinstance(v, dict) and 'rb' in v})
        print('objetivos', r['objetivos'])
