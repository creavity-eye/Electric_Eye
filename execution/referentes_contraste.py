#!/usr/bin/env python3
"""Referentes REALES del contraste (16-11, LAVADO de los 16 estilos): la foto de satélite de cada sitio del barrido global
(scripts/qa/global.mjs) en la MISMA geometría que el fotograma del cazador (960×540, zoom de MapLibre = zoom del barrido
con teselas de 512 px, inclinación 0° / 25° / 45° a z6 / z10 / z14–17) para medir su p98 − p2 con
execution/medir_contraste.py, el mismo cálculo que el LAVADO de scripts/qa/detectores.mjs.

Fuentes (libres): eox = Sentinel-2 cloudless 2016 de EOX (la foto base de hiperreal/satélite/tierra, CC BY 4.0),
esri = World Imagery de Esri (Maxar/Earthstar; solo referencia de medida, no se distribuye); bing = Bing Maps aéreo
(Microsoft), donde Esri no llega a escala de calle (Nuuk).

Uso: python3 execution/referentes_contraste.py [--fuentes=eox,esri] [--sitios=selva-congo,…] [--zooms=6,10,14,17]
     [--guardar=DIR]   (sin --guardar solo mide; las teselas quedan en .tmp/ref/cache, bórralas al acabar)
"""
from __future__ import annotations

import math
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

R = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(R / 'execution'))
import referentes_mar as rm  # noqa: E402
from medir_contraste import medir  # noqa: E402

ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/{}/MapServer/tile/{{z}}/{{y}}/{{x}}'
# Fuentes de medida (no se distribuyen): foto y cartografía profesional real de cada género, con su zoom máximo.
NUEVAS = {
    'esri': (ESRI.format('World_Imagery'), 'Esri World Imagery (Maxar, Earthstar Geographics)', 19),
    'natgeo': (ESRI.format('NatGeo_World_Map'), 'Esri / National Geographic World Map (atlas)', 16),
    'topo': (ESRI.format('World_Topo_Map'), 'Esri World Topographic Map', 19),
    'relieve': (ESRI.format('World_Shaded_Relief'), 'Esri World Shaded Relief', 13),
    # Bing Maps aéreo (17-11): donde Esri no tiene foto de calle (Nuuk: World Imagery solo llega a z13 y sobre el mar del
    # puerto da «Map data not yet available»), la de Microsoft sí (z14–19). Solo referencia de medida.
    'bing': ('https://ecn.t1.tiles.virtualearth.net/tiles/a{q}.jpeg?g=1', 'Bing Maps aéreo (Microsoft; solo referencia de medida)', 19),
    'otm': ('https://tile.opentopomap.org/{z}/{x}/{y}.png', 'OpenTopoMap (CC BY-SA)', 17),
    'carto-dark': ('https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png', 'CARTO Dark Matter (CC BY 3.0, datos OSM)', 20),
    'carto-light': ('https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png', 'CARTO Positron (CC BY 3.0, datos OSM)', 20),
    'bluemarble': ('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_NextGeneration/default/'
                   'GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg', 'NASA Blue Marble Next Generation (GIBS, dominio público)', 8),
    'blackmarble': ('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/'
                    'GoogleMapsCompatible_Level8/{z}/{y}/{x}.png', 'NASA Black Marble 2016 (GIBS, dominio público)', 8),
}
ZMAX = {'eox': 17}
for k, (url, lic, zmax) in NUEVAS.items():
    rm.FUENTES[k] = (url, lic)
    ZMAX[k] = zmax
# Mismos sitios que scripts/qa/global.mjs (lon, lat).
SITIOS = {'selva-congo': (23.6, 0.2), 'nueva-york': (-73.985, 40.748), 'marsella': (5.37, 43.296), 'cusco': (-71.967, -13.532),
          'tokio-noche': (139.767, 35.681), 'manaos': (-60.025, -3.119), 'sahara-tamanrasset': (5.523, 22.785),
          'groenlandia': (-51.722, 64.175), 'alpes-chamonix': (6.869, 45.923), 'estepa-jarkov': (36.6, 49.7)}
INCLINACION = {6: 0, 10: 25, 14: 45, 17: 45}


def cuadro(fuente: str, lon: float, lat: float, zb: int) -> Image.Image | None:
    """Fotograma de referencia de 960×540 a la escala del cuadro del cazador (zoom del barrido zb)."""
    z = zb + 1  # MapLibre z con teselas de 512 px = z + 1 en teselas de 256
    if z > ZMAX.get(fuente, 18):
        return None
    inc = INCLINACION.get(zb, 0)
    # Con inclinación, la parte de arriba del cuadro ve suelo más lejano: se pide un mosaico 3× mayor.
    n = 6 if inc == 0 else 10
    r = rm.mosaico(fuente, lon, lat, z, n)
    if r is None:
        return None
    im, _ = r
    W, H = im.size
    if inc == 0:
        return im.crop((W // 2 - 480, H // 2 - 270, W // 2 + 480, H // 2 + 270))
    with tempfile.TemporaryDirectory() as d:
        ent, sal = Path(d) / 'e.png', Path(d) / 's.png'
        # inclinar_referente toma la imagen origen con su ancho como 1/escala del cuadro: recortamos 960 px de ancho útil
        # (la escala del centro del cuadro) y dejamos que lea lo lejano del resto del mosaico.
        im.crop((W // 2 - 960, H // 2 - 960, W // 2 + 960, H // 2 + 960)).save(ent)
        subprocess.run([sys.executable, str(R / 'execution/inclinar_referente.py'), str(ent), str(sal), str(inc), '0.5'], check=True)
        return Image.open(sal).convert('RGB')


def main(argv: list[str]) -> int:
    opt = {a.split('=')[0][2:]: a.split('=', 1)[1] for a in argv if a.startswith('--') and '=' in a}
    fuentes = opt.get('fuentes', 'eox,esri').split(',')
    sitios = opt.get('sitios', 'selva-congo,nueva-york,marsella,cusco').split(',')
    zooms = [int(z) for z in opt.get('zooms', '6,10,14,17').split(',')]
    guardar = Path(opt['guardar']) if 'guardar' in opt else None
    if guardar:
        guardar.mkdir(parents=True, exist_ok=True)
    for s in sitios:
        lon, lat = SITIOS[s]
        for zb in zooms:
            for f in fuentes:
                im = cuadro(f, lon, lat, zb)
                if im is None:
                    print(f'{s:12s} z{zb:<2d} {f:5s} sin teselas')
                    continue
                m = medir(im)
                print(f"{s:12s} z{zb:<2d} {f:5s} rango {m['rango']:.3f}  media {m['media']:.3f}  sat {m['sat']:.3f}  agua {m['agua']:.2f}")
                if guardar:
                    im.save(guardar / f'real-{f}-{s}-z{zb}.jpg', quality=90)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
