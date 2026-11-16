#!/usr/bin/env python3
"""Referentes reales (Wikimedia Commons, licencia libre) de cada ciudad, de día y de noche, para juzgar las láminas de
ciudades 3D lado a lado contra una foto real (regla 10). Descarga a docs/img/brutal/referentes/<id>-<momento>.jpg (960 px)
y anota título, autor, licencia y URL en referentes.json.
Uso: python3 execution/referentes_ciudades.py [--solo bogota,kiev]
"""
import hashlib, json, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SAL = RAIZ / 'docs/img/brutal/referentes'
UA = {'User-Agent': 'ElectricEyeReferentes/1.0 (referentes de ciudades; contacto en el repositorio)'}
# Título exacto de Commons («File:…», elegido a mano mirando la foto) o texto de búsqueda (se toma el primer resultado).
BUSQUEDAS = {
    # «Aerial View of New York City - Empire State.jpg» es NOCTURNA (12-11): de día, la vista aérea del Empire State.
    ('nueva-york', 'dia'): 'File:Empire State Building (aerial view).jpg',
    ('nueva-york', 'noche'): 'File:New York City at night HDR.jpg',
    ('bogota', 'dia'): 'File:Pictures from Bogota Day Aerial.jpg',
    ('bogota', 'noche'): 'File:Bogota city skyline at night seen from the Monseratte sanctuary.png',
    ('dubai', 'dia'): 'File:Dubai from the air EY.jpg',
    ('dubai', 'noche'): 'File:Night view of Dubai from the Burj Khalifa, April 2012 (31004629).jpg',
    ('kiev', 'dia'): 'File:Aerial view kyiv.jpg',  # Podil y el Dniéper desde la colina (Openverse, 12-11)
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
            if getattr(e, "code", 0) == 429 and "--sin-api" in sys.argv: raise
            time.sleep(45 * (n + 1))


def directo(titulo):
    """Miniatura de 960 px sin pasar por la API (cuando la API responde 429): la ruta de upload.wikimedia.org sale del
    md5 del nombre del archivo. Solo para títulos exactos («File:…»); la licencia queda por confirmar en la página."""
    n = titulo[5:].replace(' ', '_')
    h = hashlib.md5(n.encode()).hexdigest()
    q = urllib.parse.quote(n)
    return (f'https://upload.wikimedia.org/wikipedia/commons/thumb/{h[0]}/{h[:2]}/{q}/960px-{q}',
            f'https://commons.wikimedia.org/wiki/{q}')


def main():
    solo = sys.argv[sys.argv.index('--solo') + 1].split(',') if '--solo' in sys.argv else None
    SAL.mkdir(parents=True, exist_ok=True)
    reg_p = SAL / 'referentes.json'
    reg = json.loads(reg_p.read_text(encoding='utf-8')) if reg_p.exists() else {}
    for (id_, mom), q in BUSQUEDAS.items():
        if solo and id_ not in solo:
            continue
        if '--faltan' in sys.argv and (SAL / f'{id_}-{mom}.jpg').exists() and f'{id_}-{mom}' in reg and reg[f'{id_}-{mom}']['titulo'] == q:
            continue
        base = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=960'
        api = (base + '&titles=' + urllib.parse.quote(q) if q.startswith('File:') else
               base + '&generator=search&gsrnamespace=6&gsrlimit=1&gsrsearch=' + urllib.parse.quote(q + ' filetype:bitmap'))
        try:
            d = json.loads(pedir(api) if '--sin-api' not in sys.argv else b'{}')
        except urllib.error.HTTPError as e:
            if e.code != 429 or not q.startswith('File:'):
                raise
            d = {}
        if not d.get('query') and q.startswith('File:'):
            miniatura, pagina = directo(q)
            (SAL / f'{id_}-{mom}.jpg').write_bytes(pedir(miniatura))
            if reg.get(f'{id_}-{mom}', {}).get('titulo') != q:  # se conserva la licencia ya anotada por la API
                reg[f'{id_}-{mom}'] = {'titulo': q, 'url': pagina, 'licencia': 'licencia libre de Commons (ver página)', 'autor': ''}
            print(f'✓ {id_} {mom}: {q} (directo, sin API)')
            reg_p.write_text(json.dumps(reg, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
            continue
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
        reg_p.write_text(json.dumps(reg, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        time.sleep(20)  # Commons responde 429 si se piden seguidas


if __name__ == '__main__':
    main()
