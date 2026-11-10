#!/usr/bin/env python3
"""Prueba del circuito de prueba en el PC sin PC ni GPU ni red: repo «origin» desnudo temporal, un clon «nube» que pide
(execution/circuito/pedir.py) y un clon «pc» que atiende (execution/circuito/ejecutor.py --render-falso).
Comprueba: validación, petición → resultado (JPG, métricas, GPU, log), límite de tamaño, no repetir, error reportado
(commit inexistente y JSON roto), motor opcional omitido, traer/estado, y que el árbol del usuario del PC no se toca.
Uso: python3 scripts/prueba-circuito.py"""
import json, os, subprocess, sys, tempfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
C = RAIZ / 'execution' / 'circuito'
sys.path.insert(0, str(C))
from protocolo import validar, commit_con_archivos  # noqa: E402

fallos = []


def ok(cond, msg):
    print(('OK   ' if cond else 'MAL  ') + msg)
    if not cond:
        fallos.append(msg)


def sh(*a, cwd=None, comprobar=True):
    r = subprocess.run(a, cwd=cwd, capture_output=True, text=True,
                       env={**os.environ, 'GIT_AUTHOR_NAME': 'p', 'GIT_AUTHOR_EMAIL': 'p@p', 'GIT_COMMITTER_NAME': 'p',
                            'GIT_COMMITTER_EMAIL': 'p@p', 'GIT_TERMINAL_PROMPT': '0'})
    if comprobar and r.returncode != 0:
        raise RuntimeError(f'{a}: {r.stdout}{r.stderr}')
    return r


def main():
    with tempfile.TemporaryDirectory() as d:
        d = Path(d)
        origen, nube, pc = d / 'origin.git', d / 'nube', d / 'pc'
        sh('git', 'init', '-q', '--bare', '-b', 'main', str(origen))
        sh('git', 'clone', '-q', str(origen), str(nube))
        (nube / 'proyectos').mkdir()
        (nube / 'proyectos' / 'demo.json').write_text(json.dumps({'nombre': 'demo', 'ancho': 1920, 'alto': 1080}))
        (nube / 'LEEME').write_text('trabajo del usuario\n')
        sh('git', 'add', '-A', cwd=nube)
        sh('git', 'commit', '-qm', 'base', cwd=nube)
        sh('git', 'push', '-q', 'origin', 'HEAD:main', cwd=nube)
        sh('git', 'clone', '-q', str(origen), str(pc))
        (pc / 'LEEME').write_text('cambio sin guardar del usuario\n')  # el ejecutor no debe tocarlo

        # 1) validación
        ok(validar({'version': 1}) != [], 'una petición vacía es inválida')
        base = {'version': 1, 'id': 'prueba-1', 'codigo': {'rama': 'main'}, 'proyecto': {'ruta': 'proyectos/demo.json'},
                'tiempos': [5, 12, 31, 61], 'formato': '16:9', 'motores': [{'tipo': 'navegador'}]}
        ok(validar(base) == [], 'la petición de ejemplo es válida')
        ok(any('relativa' in e for e in validar({**base, 'proyecto': {'ruta': '../x.json'}})), 'rechaza rutas fuera del repo')
        ok(any('formato' in e for e in validar({**base, 'formato': '4:3'})), 'rechaza formatos desconocidos')
        plantilla = json.loads((C / 'peticiones' / 'necocli-iss.json').read_text(encoding='utf-8'))
        ok(validar({**plantilla, 'id': 'necocli-iss', 'codigo': {'rama': 'main'}}) == [], 'la plantilla Necoclí → ISS es válida')
        ok(plantilla['tiempos'] == [5, 12, 31, 61] and plantilla['formato'] == '16:9', 'plantilla: t=5,12,31,61 s y 16:9')

        # 2) la nube pide (dos peticiones válidas + una con commit inexistente)
        py = sys.executable
        pedir = [py, str(C / 'pedir.py')]
        r = sh(*pedir, 'crear', '--repo', str(nube), '--id', 'prueba-1', '--proyecto', 'proyectos/demo.json',
               '--tiempos', '5,12,31,61', '--formato', '16:9', '--motor', 'navegador', '--motor', 'blender:borrador', comprobar=False)
        ok(r.returncode == 0, 'pedir.py crea y empuja la petición' + ('' if r.returncode == 0 else f': {r.stderr}'))
        sh(*pedir, 'crear', '--repo', str(nube), '--id', 'prueba-vertical', '--proyecto', 'proyectos/demo.json',
           '--tiempos', '1,2', '--formato', '9:16', '--motor', 'navegador')
        sh(*pedir, 'crear', '--repo', str(nube), '--id', 'prueba-mala', '--proyecto', 'proyectos/demo.json',
           '--tiempos', '1', '--formato', '16:9', '--commit', 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeef', comprobar=False)
        r = sh(*pedir, 'crear', '--repo', str(nube), '--id', 'X', '--tiempos', '1', comprobar=False)
        ok(r.returncode == 1 and 'inválida' in r.stderr, 'pedir.py rechaza una petición inválida antes de empujar')
        r = sh(*pedir, 'estado', 'prueba-1', '--repo', str(nube), comprobar=False)
        ok(r.returncode == 2 and 'pendiente' in r.stdout, 'estado: pendiente antes de que responda el PC')
        # JSON roto empujado a mano (debe responder con error, no colgarse)
        sh('git', 'fetch', '-q', 'origin', cwd=nube)
        padre = sh('git', 'rev-parse', 'refs/remotes/origin/circuito/peticiones', cwd=nube).stdout.strip()
        sha = commit_con_archivos(nube, {'circuito/peticiones/roto.json': '{no es json'}, 'roto', padre=padre, base=padre)
        sh('git', 'push', '-q', 'origin', f'{sha}:refs/heads/circuito/peticiones', cwd=nube)

        # 3) el PC atiende
        trabajo, salidas = d / 'trabajo', d / 'salidas'
        ej = [py, str(C / 'ejecutor.py'), '--repo', str(pc), '--trabajo', str(trabajo), '--salidas', str(salidas),
              '--una-vez', '--render-falso']
        r = sh(*ej, comprobar=False)
        ok(r.returncode == 0, 'el ejecutor termina el ciclo' + ('' if r.returncode == 0 else f': {r.stderr[-800:]}'))
        r2 = sh(*ej, comprobar=False)
        ok('== petición' not in r2.stdout, 'un segundo ciclo no repite peticiones ya respondidas')
        ok((pc / 'LEEME').read_text() == 'cambio sin guardar del usuario\n', 'el árbol de trabajo del usuario no se toca')
        ok(sh('git', 'rev-parse', '--abbrev-ref', 'HEAD', cwd=pc).stdout.strip() == 'main', 'el PC sigue en su rama')
        ok(not (trabajo / 'circuito.lock').exists(), 'el cerrojo se libera')

        # 4) la nube trae los resultados
        sal = d / 'traido'
        r = sh(*pedir, 'traer', 'prueba-1', '--repo', str(nube), '--salida', str(sal), comprobar=False)
        ok(r.returncode == 0, 'traer prueba-1' + ('' if r.returncode == 0 else f': {r.stdout}{r.stderr}'))
        res = json.loads((sal / 'resultado.json').read_text(encoding='utf-8')) if (sal / 'resultado.json').exists() else {}
        ok(res.get('estado') == 'ok', f"prueba-1 en estado ok ({res.get('estado')}; {res.get('errores')})")
        motores = {m['tipo']: m for m in res.get('motores', [])}
        ok(set(motores) == {'navegador', 'blender'}, 'resultado con los dos motores')
        nav = motores.get('navegador', {})
        ok([f['t'] for f in nav.get('fotogramas', [])] == [5, 12, 31, 61], 'navegador: los 4 tiempos pedidos')
        ok(all((sal / f['archivo']).exists() and (sal / f['archivo']).read_bytes()[:2] == b'\xff\xd8'
               for m in motores.values() for f in m['fotogramas']), 'cada fotograma llega como JPG')
        ok(all('lum' in f['metricas'] and 'contraste' in f['metricas'] for f in nav.get('fotogramas', [])), 'métricas medidas por fotograma')
        ok('s_por_fotograma' in nav and 'vram_pico_mb' in nav, 'tiempos s/fotograma y VRAM pico informados')
        ok('gpu' in res and 'maquina' in res, 'información de GPU y máquina')
        ok((sal / 'log.txt').exists() and 'prueba-1' in (sal / 'log.txt').read_text(encoding='utf-8'), 'log incluido')
        total = sum(f.stat().st_size for f in sal.iterdir())
        ok(total <= 10e6, f'tamaño acotado ({total / 1e6:.2f} MB ≤ 10 MB)')
        ok((salidas / 'prueba-1' / 'resultado.json').exists() and (salidas / 'ejecutor.log').exists(), 'copia local y log en las salidas del PC')

        sal2 = d / 'vertical'
        sh(*pedir, 'traer', 'prueba-vertical', '--repo', str(nube), '--salida', str(sal2))
        rv = json.loads((sal2 / 'resultado.json').read_text(encoding='utf-8'))
        f0 = rv['motores'][0]['fotogramas'][0]
        ok(f0['alto'] > f0['ancho'], '9:16 sale vertical')

        r = sh(*pedir, 'estado', 'prueba-mala', '--repo', str(nube), comprobar=False)
        ok(r.returncode == 0 and 'ERROR' in r.stdout, 'un commit inexistente vuelve como error (no se queda colgado)')
        r = sh(*pedir, 'estado', 'roto', '--repo', str(nube), comprobar=False)
        ok(r.returncode == 0 and 'inválida' in r.stdout, 'un JSON roto vuelve como petición inválida')
        r = sh(*pedir, 'lista', '--repo', str(nube))
        ok(set(r.stdout.split()) == {'prueba-1', 'prueba-vertical', 'prueba-mala', 'roto'}, 'lista de resultados completa')

        # 5) motor opcional sin paquete → omitido (sin --render-falso para blender no hay GPU aquí: se simula la ausencia)
        sys.path.insert(0, str(C))
        import ejecutor
        try:
            ejecutor.motor_blender(pc, base, {'tipo': 'blender'}, d, print, False)
            ok(False, 'sin exportar_escena.py el motor blender avisa')
        except FileNotFoundError:
            ok(True, 'sin exportar_escena.py el motor blender da FileNotFoundError (→ «omitido» si es opcional)')
        import numpy as np
        from PIL import Image
        ruido = {f'n{i}.jpg': Image.fromarray(np.random.default_rng(i).integers(0, 255, (1080, 1920, 3), dtype=np.uint8)) for i in range(6)}
        comp = ejecutor.comprimir(ruido, 2)
        ok(sum(len(v) for v in comp.values()) <= 2e6, f'compresión dentro del límite con fotogramas pesados ({sum(len(v) for v in comp.values()) / 1e6:.2f} MB ≤ 2 MB)')
        try:
            ejecutor.main(['--repo', str(pc), '--puerto', '5174', '--una-vez'])
            ok(False, 'el puerto 5174 está prohibido')
        except SystemExit:
            ok(True, 'el puerto 5174 está prohibido')

    print('TODO BIEN' if not fallos else f'{len(fallos)} FALLOS')
    return 1 if fallos else 0


if __name__ == '__main__':
    sys.exit(main())
