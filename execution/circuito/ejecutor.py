#!/usr/bin/env python3
"""Circuito de prueba en el PC · ejecutor (corre en el PC del usuario con GPU; ejecutor.ps1 lo llama cada 2 min).

Por cada petición de la rama circuito/peticiones sin rama circuito/resultados/<id> en origin:
  1. prepara el commit pedido en un worktree propio (<trabajo>/arbol-*; nunca toca el árbol del usuario) y hace
     `npm ci` solo si cambió package-lock.json;
  2. motor «navegador»: render_navegador.mjs (Vite en puerto propio, nunca 5174; Chrome/Edge con GPU real);
     motor «blender»: exportar_escena.py → paquete → blender -b … --perfil <perfil> --tiempos …;
  3. mide cada fotograma (execution/medir_estilo_video.py), VRAM pico (nvidia-smi cada 1 s) y s/fotograma;
  4. empuja JPG q85 + resultado.json + log.txt a la rama huérfana circuito/resultados/<id> (≤ limite_mb).
Un error también se empuja (estado «error» con el log), para que la nube nunca espere a ciegas.

Uso: python ejecutor.py --repo C:\\electric-eye [--trabajo DIR] [--salidas DIR] [--una-vez] [--puerto 5391]
                        [--solo ID] [--render-falso]   (--render-falso: sin GPU ni navegador, para la prueba)
"""
import argparse, datetime as dt, hashlib, io, json, os, platform, shutil, subprocess, sys, threading, time, traceback
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
from protocolo import (RAMA_PETICIONES, PREFIJO_RESULTADOS, FORMATOS, METRICAS, validar, git, ramas_remotas,  # noqa: E402
                       commit_con_archivos)

WIN = os.name == 'nt'
PUERTO_PROHIBIDO = 5174


def ahora():
    return dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


class Registro:
    def __init__(self, archivo: Path | None):
        self.lineas, self.archivo = [], archivo

    def __call__(self, *m):
        linea = f"[{dt.datetime.now().strftime('%H:%M:%S')}] " + ' '.join(str(x) for x in m)
        self.lineas.append(linea)
        print(linea, flush=True)
        if self.archivo:
            try:
                with open(self.archivo, 'a', encoding='utf-8') as f:
                    f.write(linea + '\n')
            except OSError:
                pass

    def texto(self):
        return '\n'.join(self.lineas) + '\n'


# ------------------------------------------------------------------ GPU
def nvidia(*campos):
    exe = shutil.which('nvidia-smi')
    if not exe:
        return None
    try:
        r = subprocess.run([exe, f"--query-gpu={','.join(campos)}", '--format=csv,noheader,nounits'],
                           capture_output=True, text=True, timeout=10)
        return [x.strip() for x in r.stdout.splitlines()[0].split(',')] if r.returncode == 0 and r.stdout.strip() else None
    except Exception:
        return None


def info_gpu():
    v = nvidia('name', 'memory.total', 'driver_version', 'memory.used')
    if not v:
        return {'nombre': None, 'nota': 'nvidia-smi no disponible'}
    return {'nombre': v[0], 'vram_total_mb': int(float(v[1])), 'driver': v[2], 'vram_uso_inicial_mb': int(float(v[3]))}


class MuestreoVram(threading.Thread):
    """VRAM usada (MB) cada segundo; .pico al terminar (None si no hay nvidia-smi)."""
    def __init__(self):
        super().__init__(daemon=True)
        self.pico, self._parar = None, threading.Event()

    def run(self):
        while not self._parar.is_set():
            v = nvidia('memory.used')
            if v:
                self.pico = max(self.pico or 0, int(float(v[0])))
            self._parar.wait(1.0)

    def parar(self):
        self._parar.set()
        self.join(timeout=5)
        return self.pico


# ------------------------------------------------------------------ árboles de código
def resolver_commit(repo, codigo: dict) -> str:
    if codigo.get('commit'):
        try:
            return git(repo, 'rev-parse', '--verify', codigo['commit'] + '^{commit}')
        except RuntimeError:
            git(repo, 'fetch', '-q', 'origin', codigo['commit'], comprobar=False)
            return git(repo, 'rev-parse', '--verify', codigo['commit'] + '^{commit}')
    rama = codigo['rama']
    git(repo, 'fetch', '-q', 'origin', f'+refs/heads/{rama}:refs/circuito/codigo/{rama}')
    return git(repo, 'rev-parse', f'refs/circuito/codigo/{rama}')


def preparar_arbol(repo, trabajo: Path, nombre: str, sha: str, log, instalar=True) -> Path:
    arbol = trabajo / f'arbol-{nombre}'
    if not (arbol / '.git').exists():
        if arbol.exists():
            shutil.rmtree(arbol, ignore_errors=True)
        git(repo, 'worktree', 'prune')
        git(repo, 'worktree', 'add', '-q', '--detach', '--force', str(arbol), sha)
    else:
        git(arbol, 'checkout', '-q', '--detach', '--force', sha)
        git(arbol, 'clean', '-fdq')  # node_modules está en .gitignore: se conserva
    log(f'árbol {nombre} en {sha[:10]}')
    lock = arbol / 'package-lock.json'
    if instalar and lock.exists():
        huella = hashlib.sha256(lock.read_bytes()).hexdigest()
        marca = arbol / 'node_modules' / '.circuito-lock'
        if not (marca.exists() and marca.read_text() == huella):
            log('npm ci (cambió package-lock.json)…')
            npm = shutil.which('npm') or 'npm'
            r = subprocess.run([npm, 'ci', '--no-audit', '--no-fund'], cwd=arbol, capture_output=True, text=True,
                               timeout=1800, shell=False)
            if r.returncode != 0:
                raise RuntimeError('npm ci falló: ' + (r.stderr or r.stdout)[-1500:])
            marca.write_text(huella)
    return arbol


def proyecto_json(arbol: Path, p: dict, ruta_motor: str | None, destino: Path) -> Path:
    if ruta_motor or p['proyecto'].get('ruta'):
        origen = arbol / (ruta_motor or p['proyecto']['ruta'])
        if not origen.exists():
            raise FileNotFoundError(f'no existe {ruta_motor or p["proyecto"]["ruta"]} en el commit pedido')
        datos = json.loads(origen.read_text(encoding='utf-8'))
    else:
        datos = p['proyecto']['receta']
    destino.write_text(json.dumps(datos, ensure_ascii=False), encoding='utf-8')
    return destino


# ------------------------------------------------------------------ motores
def render_falso(dir_: Path, tiempos, formato, motor):
    """Sin GPU: imágenes deterministas por tiempo (solo para scripts/prueba-circuito.py)."""
    from PIL import Image, ImageDraw
    w, h = FORMATOS[formato]
    w, h = w // 4, h // 4
    out = []
    for i, t in enumerate(tiempos):
        im = Image.new('RGB', (w, h), (int(40 + 3 * t) % 255, 90 + 20 * i, 160 if motor == 'navegador' else 60))
        ImageDraw.Draw(im).rectangle([w // 4, h // 4, w // 2, h // 2], fill=(240, 220, 180))
        f = dir_ / f'crudo-{i:02d}.png'
        im.save(f)
        out.append(f)
    return out, ('falso (sin GPU)' if motor == 'navegador' else None)


def motor_navegador(arbol, p, m, dir_, puerto, log, falso):
    if falso:
        return render_falso(dir_, p['tiempos'], p['formato'], 'navegador')
    proy = proyecto_json(arbol, p, m.get('proyecto'), dir_ / 'proyecto.json')
    node = shutil.which('node') or 'node'
    w, h = FORMATOS[p['formato']]
    ancho = int(m.get('ancho', w if w >= h else h))
    cmd = [node, str(AQUI / 'render_navegador.mjs'), '--raiz', str(arbol), '--proyecto', str(proy),
           '--tiempos', ','.join(str(t) for t in p['tiempos']), '--formato', p['formato'], '--idioma', p.get('idioma', 'es'),
           '--puerto', str(puerto), '--salida', str(dir_), '--ancho', str(ancho)]
    log('navegador:', ' '.join(cmd[2:]))
    r = subprocess.run(cmd, cwd=arbol, capture_output=True, text=True, timeout=1800)
    for linea in (r.stdout + r.stderr).splitlines()[-40:]:
        log('  │', linea)
    if r.returncode != 0:
        raise RuntimeError(f'render_navegador.mjs salió con {r.returncode}')
    info = json.loads((dir_ / 'navegador.json').read_text(encoding='utf-8'))
    return [dir_ / f for f in info['archivos']], info.get('renderer')


def buscar_blender():
    if os.environ.get('BLENDER') and Path(os.environ['BLENDER']).exists():
        return os.environ['BLENDER']
    exe = shutil.which('blender') or shutil.which('blender.exe')
    if exe:
        return exe
    for base in [Path(os.environ.get('ProgramFiles', r'C:\Program Files')) / 'Blender Foundation',
                 Path(os.environ.get('ProgramFiles(x86)', r'C:\Program Files (x86)')) / 'Steam' / 'steamapps' / 'common']:
        if base.exists():
            for d in sorted(base.iterdir(), reverse=True):
                if (d / 'blender.exe').exists():
                    return str(d / 'blender.exe')
    return None


def motor_blender(arbol, p, m, dir_, log, falso):
    if falso:
        return render_falso(dir_, p['tiempos'], p['formato'], 'blender')
    exportador = arbol / 'execution' / 'blender' / 'exportar_escena.py'
    if not exportador.exists():
        raise FileNotFoundError('el commit no trae execution/blender/exportar_escena.py (paquete de Blender)')
    bl = buscar_blender()
    if not bl:
        raise FileNotFoundError('no encuentro blender.exe (define BLENDER=ruta)')
    proy = proyecto_json(arbol, p, m.get('proyecto'), dir_ / 'proyecto.json')
    paq, sal = dir_ / 'paquete', dir_ / 'blender'
    ts = ','.join(str(t) for t in p['tiempos'])
    w, h = FORMATOS[p['formato']]
    r = subprocess.run([sys.executable, str(exportador), str(proy), '--salida', str(paq), '--tiempos', ts,
                        '--ancho', str(w), '--alto', str(h)], cwd=arbol, capture_output=True, text=True, timeout=1800)
    for linea in (r.stdout + r.stderr).splitlines()[-20:]:
        log('  │', linea)
    if r.returncode != 0:
        raise RuntimeError('exportar_escena.py falló')
    sal.mkdir(exist_ok=True)
    cmd = [bl, '-b', '--factory-startup', '-noaudio', '-P', str(paq / 'escena_blender.py'), '--', str(paq),
           '--salida', str(sal), '--perfil', m.get('perfil', 'borrador'), '--tiempos', ts]
    log('blender:', bl, m.get('perfil', 'borrador'))
    r = subprocess.run(cmd, cwd=paq, capture_output=True, text=True, timeout=3 * 3600)
    for linea in (r.stdout + r.stderr).splitlines()[-40:]:
        log('  │', linea)
    if r.returncode != 0:
        raise RuntimeError(f'blender salió con {r.returncode}')
    pngs = sorted(sal.glob('f*.png'))
    if len(pngs) != len(p['tiempos']):
        raise RuntimeError(f'blender dio {len(pngs)} fotogramas; se pidieron {len(p["tiempos"])}')
    return pngs, None


# ------------------------------------------------------------------ medidas, compresión y envío
def cargar_medidor(arbol: Path):
    for base in (arbol, AQUI.parent.parent, AQUI.parent):
        f = base / 'execution' / 'medir_estilo_video.py'
        if not f.exists():
            f = base / 'medir_estilo_video.py'
        if f.exists():
            import importlib.util
            spec = importlib.util.spec_from_file_location('medir_estilo_video', f)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            return mod.medir
    return None


def comprimir(imagenes: dict, limite_mb: float) -> dict:
    """{nombre: PIL.Image} → {nombre: bytes JPG}; baja calidad y tamaño hasta caber en el límite."""
    for calidad, lado in ((85, 1920), (80, 1600), (75, 1280), (70, 960), (60, 720)):
        res = {}
        for n, im in imagenes.items():
            im2 = im.copy()
            im2.thumbnail((lado, lado))
            b = io.BytesIO()
            im2.save(b, 'JPEG', quality=calidad, optimize=True, progressive=True)
            res[n] = b.getvalue()
        if sum(len(v) for v in res.values()) <= limite_mb * 0.9 * 1e6:  # margen para json y log
            return res
    return res


def empujar_resultado(repo, id_, archivos: dict, log) -> str:
    pre = f'circuito/resultados/{id_}/'
    sha = commit_con_archivos(repo, {pre + k: v for k, v in archivos.items()}, f'Circuito: resultado {id_}')
    rama = PREFIJO_RESULTADOS + id_
    for n in range(4):
        r = subprocess.run(['git', '-C', str(repo), 'push', '-q', '--force', 'origin', f'{sha}:refs/heads/{rama}'],
                           capture_output=True, text=True)
        if r.returncode == 0:
            log(f'resultado empujado a {rama} ({sha[:10]})')
            return sha
        log('push falló, reintento:', r.stderr.strip()[-300:])
        time.sleep(5 * (n + 1))
    raise RuntimeError('no se pudo empujar el resultado')


def procesar(a, p: dict, log: Registro):
    from PIL import Image
    id_ = p.get('id', 'sin-id')
    res = {'id': id_, 'version': 1, 'estado': 'error', 'inicio': ahora(), 'maquina': platform.node(),
           'sistema': f'{platform.system()} {platform.release()}', 'gpu': info_gpu(), 'motores': [], 'errores': []}
    imagenes = {}
    errores = validar(p)
    if errores:
        res['errores'] = ['petición inválida: ' + e for e in errores]
    else:
        tmp = Path(a.trabajo) / 'tmp' / id_
        shutil.rmtree(tmp, ignore_errors=True)
        tmp.mkdir(parents=True)
        arboles = {}
        for m in p['motores']:
            info = {'tipo': m['tipo'], 'estado': 'error', 'fotogramas': []}
            if m['tipo'] == 'blender':
                info['perfil'] = m.get('perfil', 'borrador')
            res['motores'].append(info)
            try:
                cod = m.get('codigo') or p['codigo']
                clave = json.dumps(cod, sort_keys=True)
                if clave not in arboles:
                    sha = resolver_commit(a.repo, cod)
                    arboles[clave] = (preparar_arbol(a.repo, Path(a.trabajo), f'{len(arboles)}', sha, log,
                                                     instalar=not a.render_falso and m['tipo'] == 'navegador'), sha)
                arbol, sha = arboles[clave]
                info['commit'] = sha
                dir_ = tmp / f"{m['tipo']}-{len(res['motores'])}"
                dir_.mkdir()
                vram = MuestreoVram()
                vram.start()
                t0 = time.time()
                try:
                    if m['tipo'] == 'navegador':
                        archivos, renderer = motor_navegador(arbol, p, m, dir_, a.puerto, log, a.render_falso)
                        info['renderer_webgl'] = renderer
                        if renderer and 'swiftshader' in renderer.lower():
                            res['errores'].append('el navegador usó SwiftShader (sin GPU): revisar drivers/Chrome')
                    else:
                        archivos, _ = motor_blender(arbol, p, m, dir_, log, a.render_falso)
                finally:
                    info['vram_pico_mb'] = vram.parar()
                info['s_total'] = round(time.time() - t0, 1)
                info['s_por_fotograma'] = round(info['s_total'] / max(1, len(archivos)), 2)
                medir = cargar_medidor(arbol)
                pedidas = p.get('metricas') or METRICAS
                etiqueta = m['tipo'] + (f"-{info['perfil']}" if m['tipo'] == 'blender' else '')
                for t, f in zip(p['tiempos'], archivos):
                    im = Image.open(f).convert('RGB')
                    nombre = f'{etiqueta}-t{float(t):06.1f}.jpg'
                    imagenes[nombre] = im
                    met = {}
                    if medir:
                        try:
                            met = {k: round(v, 4) for k, v in medir(im).items() if k in pedidas}
                        except Exception as e:  # una métrica rota no tumba el resultado
                            met = {'error': str(e)}
                    info['fotogramas'].append({'t': t, 'archivo': nombre, 'ancho': im.width, 'alto': im.height, 'metricas': met})
                info['estado'] = 'ok'
                log(f"{etiqueta}: {len(archivos)} fotogramas, {info['s_por_fotograma']} s/fotograma, VRAM pico {info['vram_pico_mb']} MB")
            except Exception as e:
                omitible = m.get('opcional') and isinstance(e, FileNotFoundError)
                info['estado'] = 'omitido' if omitible else 'error'
                info['error'] = str(e)
                log(f"{m['tipo']}: {'OMITIDO' if omitible else 'ERROR'} {e}")
                if not omitible:
                    log(traceback.format_exc())
        estados = [x['estado'] for x in res['motores']]
        res['estado'] = 'ok' if all(s in ('ok', 'omitido') for s in estados) and 'ok' in estados else (
            'parcial' if 'ok' in estados else 'error')
        if not a.conservar:
            shutil.rmtree(tmp, ignore_errors=True)
    res['fin'] = ahora()
    archivos = comprimir(imagenes, float(p.get('limite_mb', 10))) if imagenes else {}
    res['mb'] = round(sum(len(v) for v in archivos.values()) / 1e6, 2)
    archivos['resultado.json'] = json.dumps(res, ensure_ascii=False, indent=2) + '\n'
    archivos['log.txt'] = log.texto()[-200_000:]
    if a.salidas:
        copia = Path(a.salidas) / id_
        copia.mkdir(parents=True, exist_ok=True)
        for k, v in archivos.items():
            (copia / k).write_bytes(v if isinstance(v, bytes) else v.encode('utf-8'))
    empujar_resultado(a.repo, id_, archivos, log)
    return res


def peticiones_pendientes(repo):
    remota = ramas_remotas(repo, RAMA_PETICIONES).get(RAMA_PETICIONES)
    if not remota:
        return []
    git(repo, 'fetch', '-q', 'origin', f'+refs/heads/{RAMA_PETICIONES}:refs/circuito/peticiones')
    hechas = {r.removeprefix(PREFIJO_RESULTADOS) for r in ramas_remotas(repo, PREFIJO_RESULTADOS + '*')}
    pend = []
    for ruta in git(repo, 'ls-tree', '-r', '--name-only', remota, 'circuito/peticiones/').splitlines():
        if not ruta.endswith('.json'):
            continue
        id_arch = Path(ruta).stem
        if id_arch in hechas:
            continue
        try:
            p = json.loads(git(repo, 'show', f'{remota}:{ruta}'))
        except Exception as e:
            p = {'id': id_arch, '_error': f'JSON ilegible: {e}'}
        if p.get('id') != id_arch:
            p = {**p, 'id': id_arch}
        pend.append(p)
    return sorted(pend, key=lambda x: x['id'])


def ciclo(a):
    trabajo = Path(a.trabajo)
    trabajo.mkdir(parents=True, exist_ok=True)
    cerrojo = trabajo / 'circuito.lock'
    if cerrojo.exists() and time.time() - cerrojo.stat().st_mtime < 4 * 3600:
        print('otro ciclo en marcha (circuito.lock); salgo')
        return 0
    cerrojo.write_text(str(os.getpid()))
    try:
        if a.salidas:
            Path(a.salidas).mkdir(parents=True, exist_ok=True)
        hechas = 0
        for p in peticiones_pendientes(a.repo):
            if a.solo and p['id'] != a.solo:
                continue
            log = Registro(Path(a.salidas) / 'ejecutor.log' if a.salidas else None)
            log(f"== petición {p['id']} ==")
            if p.get('_error'):
                p = {'id': p['id']}
            try:
                r = procesar(a, p, log)
                log(f"== {p['id']}: {r['estado']} ==")
            except Exception:
                log(traceback.format_exc())
            hechas += 1
        return hechas
    finally:
        cerrojo.unlink(missing_ok=True)


def main(argv=None):
    base = Path(os.environ.get('LOCALAPPDATA') or Path.home() / '.local' / 'share') / 'ElectricEyeCircuito'
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--repo', required=True, help='clon del repo con push (p. ej. C:\\electric-eye)')
    ap.add_argument('--trabajo', default=str(base))
    ap.add_argument('--salidas', default=None, help='copia local de resultados y ejecutor.log')
    ap.add_argument('--puerto', type=int, default=5391)
    ap.add_argument('--una-vez', action='store_true')
    ap.add_argument('--intervalo', type=float, default=120.0)
    ap.add_argument('--solo')
    ap.add_argument('--render-falso', action='store_true')
    ap.add_argument('--conservar', action='store_true', help='no borrar los temporales (depurar)')
    a = ap.parse_args(argv)
    if a.puerto == PUERTO_PROHIBIDO:
        ap.error('el puerto 5174 es del servidor principal')
    a.repo = str(Path(a.repo).resolve())
    while True:
        try:
            ciclo(a)
        except Exception:
            traceback.print_exc()
        if a.una_vez:
            return 0
        time.sleep(a.intervalo)


if __name__ == '__main__':
    sys.exit(main())
