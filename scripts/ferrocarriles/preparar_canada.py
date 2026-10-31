#!/usr/bin/env python3
"""Ferrocarriles 1800–2000 · Canadá: «Historical Canadian Railroads» (U. de Toronto, Borealis).

Fuente (verificada en vivo, API de Borealis, versión 2.0 de 2022-06-02):
  Cartography office, Geography Department, University of Toronto, «Historical Canadian Railroads»,
  https://doi.org/10.5683/SP2/UCCFVQ, Borealis. Licencia: CC BY-NC-SA 4.0 (NO COMERCIAL, compartir igual).
  Ficheros: HR_rails_new.zip (id 129365, shapefile HR_rails_NEW, 3050 arcos) y hr_codes.dbf.zip (id 129368,
  nombre de cada compañía).

Qué se hace (solo datos del conjunto, ninguna línea inventada):
  - anio = CNSTRCTD (año de construcción del arco). Se descartan los arcos sin año (0, -98, -99).
  - fin = ABNDND (año de abandono; 0 = sigue en servicio): el mapa lo quita a partir de ese año.
  - nombre = compañía constructora (BLDR_CODE → hr_codes.CMPNY_NAME), tal cual la escribe el conjunto.
  - Se agrupan los arcos de la misma compañía, año de construcción y año de abandono en un solo rasgo.
  - NAD27 Lambert cónica (el .prj del conjunto) → WGS84; simplificación Douglas–Peucker de 150 m; 5 decimales.

Uso: python3 scripts/ferrocarriles/preparar_canada.py <dir con HR_rails_NEW.* y hr_codes.dbf>
"""
import json
import sys
from collections import defaultdict
from pathlib import Path

import shapefile
from pyproj import CRS, Transformer

DOI = 'https://doi.org/10.5683/SP2/UCCFVQ'
LIC = 'CC BY-NC-SA 4.0 (no comercial)'
LIC_EN = 'CC BY-NC-SA 4.0 (non-commercial)'
FUENTE = 'Historical Canadian Railroads, Cartography Office, Dept. of Geography, University of Toronto (Borealis, doi:10.5683/SP2/UCCFVQ)'
SALIDA = Path('public/data/ferrocarriles/1800-2000/canada-1836-1990.geojson')


def dp(pts, tol):
    """Douglas–Peucker iterativo (coordenadas en metros)."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    pila = [(0, len(pts) - 1)]
    while pila:
        a, b = pila.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1
        n2 = dx * dx + dy * dy or 1e-9
        mejor, im = -1.0, -1
        for i in range(a + 1, b):
            x, y = pts[i]
            t = max(0.0, min(1.0, ((x - x1) * dx + (y - y1) * dy) / n2))
            d = (x - x1 - t * dx) ** 2 + (y - y1 - t * dy) ** 2
            if d > mejor:
                mejor, im = d, i
        if im > 0 and mejor > tol * tol:
            keep[im] = True
            pila += [(a, im), (im, b)]
    return [p for p, k in zip(pts, keep) if k]


def main(d: Path):
    crs = CRS.from_wkt((d / 'HR_rails_NEW.prj').read_text())
    tr = Transformer.from_crs(crs, 'EPSG:4326', always_xy=True)
    codigos = shapefile.Reader(str(d / 'hr_codes.dbf'), encoding='latin-1')
    # 0xFF del DBF es un espacio duro (página de códigos 437): «RyÿCo» → «Ry Co».
    nombres = {r['CODE'].strip(): ' '.join(r['CMPNY_NAME'].replace('\xff', ' ').split()) for r in codigos.records()}
    rd = shapefile.Reader(str(d / 'HR_rails_NEW'), encoding='latin-1')
    grupos = defaultdict(list)
    sin_anio = sin_nombre = incoherentes = 0
    for sr in rd.iterShapeRecords():
        r = sr.record
        anio, fin = int(r['CNSTRCTD']), int(r['ABNDND'])
        if not 1800 <= anio <= 2000:
            sin_anio += 1
            continue
        cod = r['BLDR_CODE'].strip()
        nombre = nombres.get(cod)
        if not nombre:
            sin_nombre += 1
            continue
        pts = sr.shape.points
        partes = list(sr.shape.parts) + [len(pts)]
        for a, b in zip(partes, partes[1:]):
            linea = dp(pts[a:b], 150)
            if len(linea) < 2:
                continue
            ll = [[round(x, 5), round(y, 5)] for x, y in (tr.transform(*p) for p in linea)]
            # ABNDND fuera de 1800–2000 (0 = en servicio, 1 = código sin año) → sin abandono; abandono no posterior a la
            # construcción (5 arcos incoherentes en el conjunto) → se descarta el arco.
            fin = fin if 1800 <= fin <= 2000 else 0
            if fin and fin <= anio:
                incoherentes += 1
                continue
            grupos[(nombre, cod, anio, fin)].append(ll)
    rasgos = []
    for (nombre, cod, anio, fin), lineas in sorted(grupos.items(), key=lambda kv: (kv[0][2], kv[0][0])):
        q = {
            'anio': anio,
            'nombre': nombre,
            'nombre_en': nombre,
            'compania_codigo': cod,
            'pais': 'Canadá', 'pais_en': 'Canada',
            'precision': 'año de construcción de cada tramo (CNSTRCTD); se quita el año de abandono (ABNDND)',
            'precision_en': 'construction year of each section (CNSTRCTD); removed in its abandonment year (ABNDND)',
            'fuente': FUENTE,
            'url_fuente': DOI,
            'licencia': LIC,
            'licencia_en': LIC_EN,
        }
        if fin:
            q['fin'] = fin
        geom = {'type': 'LineString', 'coordinates': lineas[0]} if len(lineas) == 1 else {'type': 'MultiLineString', 'coordinates': lineas}
        rasgos.append({'type': 'Feature', 'properties': q, 'geometry': geom})
    SALIDA.write_text(json.dumps({'type': 'FeatureCollection', 'features': rasgos}, ensure_ascii=False, separators=(',', ':')))
    anios = [f['properties']['anio'] for f in rasgos]
    print(f'{len(rasgos)} rasgos ({min(anios)}–{max(anios)}); descartados sin año {sin_anio}, sin compañía {sin_nombre}, abandono ≤ construcción {incoherentes}; {SALIDA.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
