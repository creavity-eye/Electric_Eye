#!/usr/bin/env python3
"""Uso sin red del estilo «Hiperreal» (docs/MAPA-HIPERREAL.md): llena de antemano la misma caché que el servidor local
llena bajo demanda (servidor/hiperreal-teselas.mjs): $EE_DATOS_GRANDES/hiperreal/eox/{z}/{x}/{y}.jpg, FUERA del
repositorio (nunca en dist/ ni en git). Fuente: EOX Sentinel-2 cloudless 2016 (s2cloudless_3857, CC BY 4.0: «Sentinel-2
cloudless – https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)»); las versiones
2018–2025 no tienen licencia libre para uso comercial. Se guardan los JPEG tal cual: la gradación va en el estilo
(src/estilos.ts, capas «imagen»), igual con o sin preparar. A lo sumo 4 descargas a la vez, como el servidor.

  python3 scripts/hiperreal/preparar-textura.py mundo                       # z0–5 de todo el mundo (1 365 teselas)
  python3 scripts/hiperreal/preparar-textura.py zona oeste,sur,este,norte 6 9   # detalle de una zona

Natural Earth III (shadedrelief.com) se descartó: su web está tras un muro de Cloudflare que no deja descargarla sin
navegador, y Natural Earth II es de atlas, no fotográfica.
"""
import math
import os
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

if sys.platform.startswith('linux'):
    defecto = '/tmp/claude-0/datos-grandes'
else:
    defecto = str(Path.home() / 'ElectricEye-datos')
CACHE = Path(os.environ.get('EE_DATOS_GRANDES', defecto)) / 'hiperreal' / 'eox'
URL = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'


def bajar(t):
    z, x, y = t
    f = CACHE / str(z) / str(x) / f'{y}.jpg'
    if f.exists():
        return 0
    req = urllib.request.Request(URL.format(z=z, x=x, y=y), headers={'User-Agent': 'ElectricEye (estilo Hiperreal; cache local)'})
    datos = urllib.request.urlopen(req, timeout=60).read()
    if datos[:2] != b'\xff\xd8' and datos[:4] != b'\x89PNG':  # JPEG, o PNG en algunas teselas polares
        return 0
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_suffix('.jpg.tmp')
    tmp.write_bytes(datos)
    tmp.replace(f)
    return 1


def tesela(lon, lat, z):
    n = 2 ** z
    x = int((lon + 180) / 360 * n)
    y = int((1 - math.asinh(math.tan(math.radians(max(-85, min(85, lat))))) / math.pi) / 2 * n)
    return min(max(x, 0), n - 1), min(max(y, 0), n - 1)


def zona(caja, z0, z1):
    oeste, sur, este, norte = caja
    with ThreadPoolExecutor(4) as ex:
        for z in range(z0, z1 + 1):
            xa, ya = tesela(oeste, norte, z)
            xb, yb = tesela(este, sur, z)
            n = sum(ex.map(bajar, [(z, x, y) for x in range(xa, xb + 1) for y in range(ya, yb + 1)]))
            print(f'z{z}: {n} teselas nuevas', flush=True)


if __name__ == '__main__':
    modo = sys.argv[1] if len(sys.argv) > 1 else 'mundo'
    if modo == 'mundo':
        zona([-180, -85, 180, 85], 0, 5)
    else:
        zona([float(v) for v in sys.argv[2].split(',')], int(sys.argv[3]), int(sys.argv[4]))
