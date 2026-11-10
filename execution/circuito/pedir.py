#!/usr/bin/env python3
"""Circuito de prueba en el PC · lado nube: crea, valida y empuja una petición; espera y trae el resultado.

Uso:
  python3 execution/circuito/pedir.py crear [--plantilla execution/circuito/peticiones/necocli-iss.json]
        [--proyecto <ruta en el repo> | --receta proyecto.json] [--tiempos 5,12,31,61] [--formato 16:9|9:16]
        [--motor navegador] [--motor blender:borrador] [--rama R] [--commit SHA] [--id ID] [--idioma es|en]
        [--no-empujar] [--esperar [MIN]] [--salida DIR] [--repo .]
  python3 execution/circuito/pedir.py estado <id> [--repo .]
  python3 execution/circuito/pedir.py traer <id> [--salida .tmp/circuito/<id>] [--repo .]
  python3 execution/circuito/pedir.py lista [--repo .]
Por defecto el código a probar es el commit actual (HEAD), que debe estar en origin (se avisa si no).
El PC (execution/circuito/ejecutor.py) mira la rama cada 2 min; si no responde en el plazo: directives/circuito-pc.md.
"""
import argparse, datetime as dt, json, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from protocolo import (RAMA_PETICIONES, PREFIJO_RESULTADOS, validar, git, ramas_remotas, commit_con_archivos)  # noqa: E402

AQUI = Path(__file__).resolve().parent


def ahora():
    return dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def construir(a, repo) -> dict:
    p = json.loads(Path(a.plantilla).read_text(encoding='utf-8')) if a.plantilla else {}
    p['version'] = 1
    p.setdefault('motores', [{'tipo': 'navegador', 'ancho': 1920}])
    if a.proyecto:
        p['proyecto'] = {'ruta': a.proyecto}
    if a.receta:
        p['proyecto'] = {'receta': json.loads(Path(a.receta).read_text(encoding='utf-8'))}
    if a.tiempos:
        p['tiempos'] = [float(t) if '.' in t else int(t) for t in a.tiempos.split(',')]
    if a.formato:
        p['formato'] = a.formato
    if a.idioma:
        p['idioma'] = a.idioma
    if a.motor:
        p['motores'] = []
        for m in a.motor:
            tipo, _, perfil = m.partition(':')
            p['motores'].append({'tipo': tipo, **({'perfil': perfil} if perfil else {}), **({'ancho': 1920} if tipo == 'navegador' else {})})
    cod = dict(p.get('codigo') or {})
    if a.rama:
        cod['rama'] = a.rama
    if a.commit:
        cod['commit'] = a.commit
    if not cod.get('commit') and not a.rama:
        cod['commit'] = git(repo, 'rev-parse', 'HEAD')
        cod.setdefault('rama', git(repo, 'rev-parse', '--abbrev-ref', 'HEAD'))
    p['codigo'] = cod
    nombre = (p.get('proyecto', {}).get('ruta') or 'receta').split('/')[-1].split('.')[0]
    p['id'] = a.id_nuevo or f"{dt.datetime.now(dt.timezone.utc).strftime('%Y%m%d-%H%M%S')}-{nombre}".lower()
    p['creada'] = ahora()
    p.setdefault('autor', 'nube')
    p.setdefault('limite_mb', 10)
    return p


def empujar_peticion(repo, p: dict, intentos=5) -> str:
    ruta = f"circuito/peticiones/{p['id']}.json"
    datos = json.dumps(p, ensure_ascii=False, indent=2) + '\n'
    for n in range(intentos):
        padre = ramas_remotas(repo, RAMA_PETICIONES).get(RAMA_PETICIONES)
        if padre:
            git(repo, 'fetch', '-q', 'origin', f'+refs/heads/{RAMA_PETICIONES}:refs/circuito/peticiones')
        sha = commit_con_archivos(repo, {ruta: datos}, f"Circuito: petición {p['id']}", padre=padre, base=padre)
        r = git(repo, 'push', '-q', 'origin', f'{sha}:refs/heads/{RAMA_PETICIONES}', comprobar=False)
        if ramas_remotas(repo, RAMA_PETICIONES).get(RAMA_PETICIONES) == sha:
            return sha
        time.sleep(1 + n)  # otro empujó a la vez: reintentar sobre el nuevo padre
    raise RuntimeError(f'no se pudo empujar la petición tras {intentos} intentos ({r})')


def resultado(repo, id_):
    rama = PREFIJO_RESULTADOS + id_
    sha = ramas_remotas(repo, rama).get(rama)
    if not sha:
        return None, None
    git(repo, 'fetch', '-q', 'origin', f'+refs/heads/{rama}:refs/circuito/resultados/{id_}')
    txt = git(repo, 'show', f'{sha}:circuito/resultados/{id_}/resultado.json')
    return json.loads(txt), sha


def traer(repo, id_, salida: Path):
    res, sha = resultado(repo, id_)
    if not res:
        print(f'{id_}: aún sin resultado')
        return None
    salida.mkdir(parents=True, exist_ok=True)
    pre = f'circuito/resultados/{id_}/'
    for ruta in git(repo, 'ls-tree', '-r', '--name-only', sha).splitlines():
        if ruta.startswith(pre):
            datos = git(repo, 'show', f'{sha}:{ruta}', entrada=b'')
            (salida / ruta[len(pre):]).write_bytes(datos)
    resumen(res)
    print(f'archivos en {salida}')
    return res


def resumen(res):
    g = res.get('gpu') or {}
    print(f"{res['id']}: {res['estado'].upper()} · {res.get('maquina', '?')} · GPU {g.get('nombre', '?')} "
          f"({g.get('vram_total_mb', '?')} MB)")
    for m in res.get('motores', []):
        print(f"  {m['tipo']}{'/' + m['perfil'] if m.get('perfil') else ''}: {m['estado']} · "
              f"{m.get('s_por_fotograma', '?')} s/fotograma · VRAM pico {m.get('vram_pico_mb', '?')} MB"
              + (f" · WebGL {m['renderer_webgl']}" if m.get('renderer_webgl') else '')
              + (f" · ERROR {m['error']}" if m.get('error') else ''))
        for f in m.get('fotogramas', []):
            met = f.get('metricas') or {}
            print(f"    t={f['t']}s {f['archivo']} " + ' '.join(f'{k}={v:.3f}' for k, v in met.items() if isinstance(v, (int, float))))
    for e in res.get('errores', []):
        print(f'  error: {e}')


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter,
                                 allow_abbrev=False)
    ap.add_argument('orden', choices=['crear', 'estado', 'traer', 'lista'])
    ap.add_argument('id', nargs='?')
    ap.add_argument('--repo', default='.')
    ap.add_argument('--id', dest='id_nuevo', help='id de la petición nueva (por defecto fecha-proyecto)')
    ap.add_argument('--plantilla')
    ap.add_argument('--proyecto')
    ap.add_argument('--receta')
    ap.add_argument('--tiempos')
    ap.add_argument('--formato', choices=['16:9', '9:16'])
    ap.add_argument('--idioma', choices=['es', 'en'])
    ap.add_argument('--motor', action='append')
    ap.add_argument('--rama')
    ap.add_argument('--commit')
    ap.add_argument('--no-empujar', action='store_true')
    ap.add_argument('--esperar', nargs='?', const=30.0, type=float, help='minutos (30 por defecto)')
    ap.add_argument('--intervalo', type=float, default=30.0, help='segundos entre consultas al esperar')
    ap.add_argument('--salida')
    a = ap.parse_args(argv)
    repo = Path(a.repo).resolve()

    if a.orden == 'lista':
        for r in sorted(ramas_remotas(repo, PREFIJO_RESULTADOS + '*')):
            print(r.removeprefix(PREFIJO_RESULTADOS))
        return 0
    if a.orden in ('estado', 'traer'):
        if not a.id:
            ap.error('falta el id')
        if a.orden == 'estado':
            res, _ = resultado(repo, a.id)
            if res:
                resumen(res)
            else:
                print(f'{a.id}: pendiente (el PC aún no ha respondido)')
            return 0 if res else 2
        res = traer(repo, a.id, Path(a.salida or repo / '.tmp' / 'circuito' / a.id))
        return 0 if res else 2

    p = construir(a, repo)
    errores = validar(p)
    if errores:
        print('Petición inválida:\n  ' + '\n  '.join(errores), file=sys.stderr)
        return 1
    cod = p['codigo']
    if cod.get('commit'):
        en_origin = git(repo, 'branch', '-r', '--contains', cod['commit'], comprobar=False)
        if not en_origin:
            print(f"AVISO: {cod['commit'][:10]} no está en ninguna rama de origin; empuja la rama antes (el PC no lo verá).",
                  file=sys.stderr)
    if a.no_empujar:
        print(json.dumps(p, ensure_ascii=False, indent=2))
        return 0
    empujar_peticion(repo, p)
    print(f"petición {p['id']} empujada a {RAMA_PETICIONES}")
    if a.esperar is None:
        return 0
    limite = time.time() + a.esperar * 60
    while time.time() < limite:
        res, _ = resultado(repo, p['id'])
        if res:
            return 0 if traer(repo, p['id'], Path(a.salida or repo / '.tmp' / 'circuito' / p['id'])) else 2
        time.sleep(a.intervalo)
    print(f"{p['id']}: sin respuesta en {a.esperar:g} min; ¿PC apagado? Ver directives/circuito-pc.md", file=sys.stderr)
    return 3


if __name__ == '__main__':
    sys.exit(main())
