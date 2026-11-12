#!/usr/bin/env python3
"""Referentes reales (Wikimedia Commons, licencia libre) de cada ciudad, de día y de noche, para juzgar las láminas de
ciudades 3D lado a lado contra una foto real (regla 10). Descarga a docs/img/brutal/referentes/<id>-<momento>.jpg (960 px)
y anota título, autor, licencia y URL en referentes.json.
Uso: python3 execution/referentes_ciudades.py [--solo bogota,kiev]
"""
import json, sys, time, urllib.parse, urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SAL = RAIZ / 'docs/img/brutal/referentes'
UA = {'User-Agent': 'ElectricEyeReferentes/1.0 (referentes de ciudades; contacto en el repositorio)'}
# Título exacto de Commons («File:…», elegido a mano mirando la foto) o texto de búsqueda (se toma el primer resultado).
BUSQUEDAS = {
    ('nueva-york', 'dia'): 'File:Aerial View of New York City - Empire State.jpg',
    ('nueva-york', 'noche'): 'File:New York City at night HDR.jpg',
    ('bogota', 'dia'): 'File:Pictures from Bogota Day Aerial.jpg',
    ('bogota', 'noche'): 'File:Bogota city skyline at night seen from the Monseratte sanctuary.png',
    ('dubai', 'dia'): 'File:Dubai from the air EY.jpg',
    ('dubai', 'noche'): 'File:Night view of Dubai from the Burj Khalifa, April 2012 (31004629).jpg',
    ('kiev', 'dia'): 'Kyiv old town aerial view roofs',
    ('kiev', 'noche'): 'Kyiv night cityscape',
}


def pedir(url):
    for n in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return r.read()
        except Exception as e:  # 429 de Commons: esperar y reintentar
            if n == 4:
                raise
            time.sleep(45 * (n + 1))


def main():
    solo = sys.argv[sys.argv.index('--solo') + 1].split(',') if '--solo' in sys.argv else None
    SAL.mkdir(parents=True, exist_ok=True)
    reg_p = SAL / 'referentes.json'
    reg = json.loads(reg_p.read_text()) if reg_p.exists() else {}
    for (id_, mom), q in BUSQUEDAS.items():
        if solo and id_ not in solo:
            continue
        if '--faltan' in sys.argv and (SAL / f'{id_}-{mom}.jpg').exists() and f'{id_}-{mom}' in reg and reg[f'{id_}-{mom}']['titulo'] == q:
            continue
        base = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=960'
        api = (base + '&titles=' + urllib.parse.quote(q) if q.startswith('File:') else
               base + '&generator=search&gsrnamespace=6&gsrlimit=1&gsrsearch=' + urllib.parse.quote(q + ' filetype:bitmap'))
        d = json.loads(pedir(api))
        pags = list(d.get('query', {}).get('pages', {}).values())
        if not pags:
            print(f'✗ {id_} {mom}: sin resultados para «{q}»')
            continue
        p = pags[0]
        ii = p['imageinfo'][0]
        meta = ii.get('extmetadata', {})
        (SAL / f'{id_}-{mom}.jpg').write_bytes(pedir(ii['thumburl']))
        reg[f'{id_}-{mom}'] = {'titulo': p['title'], 'url': ii['descriptionurl'],
                               'licencia': meta.get('LicenseShortName', {}).get('value'),
                               'autor': meta.get('Artist', {}).get('value', '')[:200]}
        print(f"✓ {id_} {mom}: {p['title']} ({reg[f'{id_}-{mom}']['licencia']})")
        reg_p.write_text(json.dumps(reg, ensure_ascii=False, indent=1) + '\n')
        time.sleep(20)  # Commons responde 429 si se piden seguidas


if __name__ == '__main__':
    main()
