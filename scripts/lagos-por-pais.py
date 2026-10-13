#!/usr/bin/env python3
"""Añade a public/data/lagos.geojson el país (iso) en el que cae cada lago.

En el atlas, un lago dentro de un país resaltado toma el color del país multiplicado por el tinte del agua
(×0,81/0,92/0,97), como en la referencia: #B69061 dentro del naranja. Para eso el lago tiene que saber de qué país es.
Un lago es de un país si al menos el 90 % de sus vértices caen dentro de él; los fronterizos (Hawizeh, Victoria…)
se quedan sin iso y conservan el color del agua.
Uso: python3 scripts/lagos-por-pais.py  (lee public/data/paises.geojson; sin dependencias)
"""
import json
import os

DATOS = os.path.join(os.path.dirname(__file__), '..', 'public', 'data')


def poligonos(g):
    return g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]


def caja(anillo):
    xs = [p[0] for p in anillo]
    ys = [p[1] for p in anillo]
    return min(xs), min(ys), max(xs), max(ys)


def dentro_anillo(x, y, anillo):
    # Rayo hacia +x: cuenta cruces con las aristas.
    c = False
    j = len(anillo) - 1
    for i in range(len(anillo)):
        xi, yi = anillo[i]
        xj, yj = anillo[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def main():
    paises = []
    for f in json.load(open(os.path.join(DATOS, 'paises.geojson')))['features']:
        iso = f['properties'].get('iso')
        if not iso or not f['geometry']:
            continue
        for p in poligonos(f['geometry']):
            paises.append((iso, caja(p[0]), p))
    ruta = os.path.join(DATOS, 'lagos.geojson')
    lagos = json.load(open(ruta))
    con = 0
    for f in lagos['features']:
        votos = {}
        puntos = [pt for p in poligonos(f['geometry']) for pt in p[0]]
        paso = max(1, len(puntos) // 60)  # basta una muestra de vértices
        muestra = puntos[::paso]
        for x, y in muestra:
            for iso, (x0, y0, x1, y1), p in paises:
                if x0 <= x <= x1 and y0 <= y <= y1 and dentro_anillo(x, y, p[0]) \
                        and not any(dentro_anillo(x, y, h) for h in p[1:]):
                    votos[iso] = votos.get(iso, 0) + 1
                    break
        iso, n = max(votos.items(), key=lambda kv: kv[1]) if votos else (None, 0)
        f['properties'].pop('iso', None)
        if iso and n >= 0.9 * len(muestra):
            f['properties']['iso'] = iso
            con += 1
    json.dump(lagos, open(ruta, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'{con} de {len(lagos["features"])} lagos con país →', ruta)


if __name__ == '__main__':
    main()
