"""Pasa los nombres de las épocas al español, marca las culturas sin estado y anota los vecinos de cada entidad.

    python3 scripts/epocas/limpiar_epocas.py            # sobre public/data/historico/mundo_*.geojson e indice.json

Idempotente. También lo llama scripts/preparar-historico.py al generar (limpiar(fc)).
- Entidad y su rótulo: 'es'/'nombre' traducidos (nombres_epoca.traducir) cuando la fuente los dejaba en inglés.
- 'cultura': 1 → cultura arqueológica o modo de vida sin estado: no se rotula salvo con «Todos los nombres».
- 'vec' (en el rótulo): '|id|id|…|' de las entidades que tocan esta (o a < 0,4°, estrechos incluidos). El mapa limpio
  rotula solo los protagonistas y sus vecinos inmediatos (src/epocas.ts, filtrarRotulos).
"""
import glob, json, os, sys
from shapely.geometry import shape, Point
from shapely.strtree import STRtree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nombres_epoca import traducir, cultura  # noqa: E402

DIST = 0.4  # grados: vecino inmediato (toca o casi, como Inglaterra y Francia)


def limpiar(fc):
    ents = [f for f in fc['features'] if f['properties'].get('tipo') is None]
    for f in ents:
        p = f['properties']
        en = p.get('en') or ''
        if en and p.get('es') == en:
            p['es'] = traducir(en)
        if p.get('sujeto'):
            p['sujeto'] = traducir(p['sujeto'])
        if cultura(en):
            p['cultura'] = 1
        else:
            p.pop('cultura', None)
    geos, ids = [], []
    for f in ents:
        try:
            g = shape(f['geometry'])
        except Exception:
            continue
        if g.is_empty:
            continue
        geos.append(g)
        ids.append(f['properties']['id'])
    arbol = STRtree(geos)
    vecinos = {}
    for i, g in enumerate(geos):
        cerca = arbol.query(g.buffer(DIST).envelope)
        vecinos.setdefault(ids[i], set()).update(ids[j] for j in cerca if j != i and geos[j].distance(g) < DIST)
    por_id = {f['properties']['id']: f['properties'] for f in ents}
    for f in fc['features']:
        p = f['properties']
        if p.get('tipo') != 'rotulo':
            continue
        e = por_id.get(p['id'])
        if e:
            p['nombre'] = e['es']
            if e.get('cultura'):
                p['cultura'] = 1
            else:
                p.pop('cultura', None)
            v = vecinos.get(p['id'], set())
        else:  # rótulo de región (Hispania…): vecino de lo que la contiene o roza
            pt = Point(f['geometry']['coordinates'])
            v = {ids[j] for j in arbol.query(pt.buffer(DIST)) if geos[j].distance(pt) < DIST}
        p['vec'] = '|' + '|'.join(sorted(v)) + '|'
    return fc


if __name__ == '__main__':
    base = 'public/data/historico'
    indice = json.load(open(f'{base}/indice.json'))
    for ruta in sorted(glob.glob(f'{base}/mundo_*.geojson')):
        fc = limpiar(json.load(open(ruta)))
        with open(ruta, 'w') as f:
            json.dump(fc, f, ensure_ascii=False, separators=(',', ':'))
        anio = ruta.split('_')[-1].split('.')[0]
        indice['entidades'][anio] = sorted({f['properties']['es'] for f in fc['features']
                                            if f['properties'].get('tipo') is None and f['properties']['es']})
        print(ruta, sum(1 for f in fc['features'] if f['properties'].get('cultura') and f['properties'].get('tipo') is None))
    with open(f'{base}/indice.json', 'w') as f:
        json.dump(indice, f, ensure_ascii=False, indent=1)
