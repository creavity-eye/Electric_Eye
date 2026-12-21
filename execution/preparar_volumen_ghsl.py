#!/usr/bin/env python3
"""Volumen construido (GHSL, JRC) en losas de 10° para la luz urbana de noche (servidor/luces-teselas.mjs).

Por qué (encargo noche-encendido, 17-11): el Black Marble (NASA VIIRS 2016) está SATURADO en toda el área de Nueva York
(Midtown, Queens, Newark y Long Island dan 255: medido en las teselas de GIBS nivel 8, igual que VIIRS_Night_Lights y
VIIRS_CityLights_2012; la radiancia diaria de GIBS topa en 38 nW/cm²·sr): dice DÓNDE hay ciudad pero no cuánta luz hay
en su núcleo. En las fotos de la ISS de Nueva York la energía media a 1 km del percentil 99 es ×3,2–5,3 la mediana de la
ciudad (Midtown blanco); la nuestra, ×2,9 y sin núcleo. El volumen construido sigue la radiancia nocturna de las ciudades
(oficinas, comercio, ventanas): GHS-BUILT-V 2020 da Midtown 9,0 M m³ por celda, Brooklyn 6,3, Queens 3,3–4,5, los
suburbios 1,4–2,0.

Fuente: GHS-BUILT-V R2023A, época 2020, 30 segundos de arco (~1 km), EPSG:4326. Pesaresi, M., Politis, P. (2023):
GHS-BUILT-V R2023A - GHS built-up volume grids derived from joint assessment of Sentinel-2, Landsat, and global DEM data,
multitemporal (1975-2030). European Commission, Joint Research Centre (JRC). doi:10.2905/7A71FB2A-D9BB-4C2E-8DD1-F6E2D1B79B0A.
Licencia CC BY 4.0 (© Unión Europea, 1995-2026). Cambios: volumen por celda codificado en log2 (8 pasos por octava) y
celdas de menos de UMBRAL m³ a 0 (pueblos: allí el Black Marble no satura y manda él).

Salida: servidor/datos/volumen-ghsl/f{fila}c{col}.png (losas de 1200×1200 celdas de la rejilla de GHSL, gris de 8 bits,
q = round(8·log2(1 + V/4000)), V en m³ por celda) e indice.json (origen, paso, losas presentes, codificación).

--nres (21-12, encargo midtown-chispas): el volumen NO RESIDENCIAL (GHS-BUILT-V NRES R2023A, época 2020, 30″; mismo
autor, licencia y DOI) en servidor/datos/volumen-ghsl-nres, con la misma codificación. Por qué: la luz blanca de los
edificios de ISS035-E-8056 (oficinas, comercio, vestíbulos y letreros de mercurio y halogenuro) está en Midtown y algo en
el Distrito Financiero, el centro de Brooklyn y Long Island City, no en el Upper East Side residencial; el volumen total
casi no los separa (Midtown 11–13 M m³/km², Upper East Side 9,8, Chelsea 8,5), el no residencial sí (Midtown 5,2–6,7,
Distrito Financiero 2,6, Long Island City 3,2, Upper East Side 0,5, Chelsea 0,95).
Uso: python3 execution/preparar_volumen_ghsl.py [--nres] [--tif ruta.tif]
"""
import json, os, sys, urllib.request, zipfile
from pathlib import Path
import numpy as np
from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
URL = ('https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_BUILT_V_GLOBE_R2023A/'
       'GHS_BUILT_V_E2020_GLOBE_R2023A_4326_30ss/V1-0/GHS_BUILT_V_E2020_GLOBE_R2023A_4326_30ss_V1_0.zip')
TIF = 'GHS_BUILT_V_E2020_GLOBE_R2023A_4326_30ss_V1_0.tif'
LOSA = 1200
PASOS_OCTAVA = 8
ESCALA = 4000.0
UMBRAL = 3e5
SALIDA = RAIZ / 'servidor' / 'datos' / 'volumen-ghsl'
# Volumen no residencial (--nres): mismo producto, capa NRES.
URL_NRES = ('https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_BUILT_V_GLOBE_R2023A/'
            'GHS_BUILT_V_NRES_E2020_GLOBE_R2023A_4326_30ss/V1-0/GHS_BUILT_V_NRES_E2020_GLOBE_R2023A_4326_30ss_V1_0.zip')
TIF_NRES = 'GHS_BUILT_V_NRES_E2020_GLOBE_R2023A_4326_30ss_V1_0.tif'
SALIDA_NRES = RAIZ / 'servidor' / 'datos' / 'volumen-ghsl-nres'


def datos_grandes():
    return Path(os.environ.get('EE_DATOS_GRANDES', '/tmp/claude-0/datos-grandes'))


def obtener_tif(argv):
    if '--tif' in argv:
        return Path(argv[argv.index('--tif') + 1])
    nres = '--nres' in argv
    url, nombre = (URL_NRES, TIF_NRES) if nres else (URL, TIF)
    d = datos_grandes() / 'ghsl'
    d.mkdir(parents=True, exist_ok=True)
    tif = d / nombre
    if not tif.exists():
        z = d / ('built_v_nres_2020_30ss.zip' if nres else 'built_v_2020_30ss.zip')
        if not z.exists():
            print('descargando', url, flush=True)
            urllib.request.urlretrieve(url, z)
        with zipfile.ZipFile(z) as f:
            f.extract(nombre, d)
    return tif


def main(argv):
    import tifffile, imagecodecs  # pip install tifffile imagecodecs (LZW)
    tif = obtener_tif(argv)
    t = tifffile.TiffFile(tif)
    p = t.pages[0]
    escala = p.tags['ModelPixelScaleTag'].value
    punto = p.tags['ModelTiepointTag'].value
    lon0, lat0, d = punto[3], punto[4], escala[0]
    alto, ancho = p.shape
    tw, th = p.tilewidth, p.tilelength
    ntc = (ancho + tw - 1) // tw
    fh = t.filehandle

    def bloque(tr, tc):
        i = tr * ntc + tc
        if not p.databytecounts[i]:
            return np.zeros((th, tw), np.uint32)
        fh.seek(p.dataoffsets[i])
        return np.frombuffer(imagecodecs.lzw_decode(fh.read(p.databytecounts[i])), dtype=np.uint32).reshape(th, tw)

    def region(r0, r1, c0, c1):
        out = np.zeros((r1 - r0, c1 - c0), np.float64)
        for tr in range(r0 // th, (r1 - 1) // th + 1):
            for tc in range(c0 // tw, (c1 - 1) // tw + 1):
                a = bloque(tr, tc)
                R0, R1, C0, C1 = max(r0, tr * th), min(r1, tr * th + th), max(c0, tc * tw), min(c1, tc * tw + tw)
                out[R0 - r0:R1 - r0, C0 - c0:C1 - c0] = a[R0 - tr * th:R1 - tr * th, C0 - tc * tw:C1 - tc * tw]
        return out

    nres = '--nres' in argv
    SALIDA_ = SALIDA_NRES if nres else SALIDA
    SALIDA_.mkdir(parents=True, exist_ok=True)
    for f in SALIDA_.glob('*.png'):
        f.unlink()
    losas, total = [], 0
    for j in range((alto + LOSA - 1) // LOSA):
        for i in range((ancho + LOSA - 1) // LOSA):
            r0, c0 = j * LOSA, i * LOSA
            a = region(r0, min(alto, r0 + LOSA), c0, min(ancho, c0 + LOSA))
            if a.max() < UMBRAL:
                continue
            q = np.clip(np.round(PASOS_OCTAVA * np.log2(1 + a / ESCALA)), 0, 255).astype(np.uint8)
            q[a < UMBRAL] = 0
            ruta = SALIDA_ / f'f{j}c{i}.png'
            Image.fromarray(q).save(ruta, 'PNG', optimize=True)
            total += ruta.stat().st_size
            losas.append([j, i])
        print('fila', j, len(losas), f'{total / 1e6:.1f} MB', flush=True)
    indice = {
        'fuente': f"GHS-BUILT-V{' NRES (no residencial)' if nres else ''} R2023A, época 2020, 30 segundos de arco (JRC, CC BY 4.0, doi:10.2905/7A71FB2A-D9BB-4C2E-8DD1-F6E2D1B79B0A)",
        'lon0': lon0, 'lat0': lat0, 'paso': d, 'losa': LOSA, 'ancho': ancho, 'alto': alto,
        'codigo': f'V = {ESCALA:g} * (2^(q/{PASOS_OCTAVA}) - 1) m³ por celda; 0 bajo {UMBRAL:g} m³',
        'pasos_octava': PASOS_OCTAVA, 'escala': ESCALA, 'umbral': UMBRAL, 'losas': losas,
    }
    (SALIDA_ / 'indice.json').write_text(json.dumps(indice, ensure_ascii=False), encoding="utf-8")
    print(len(losas), 'losas,', f'{total / 1e6:.1f} MB')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
