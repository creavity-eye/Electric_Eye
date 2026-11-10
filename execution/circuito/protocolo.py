#!/usr/bin/env python3
"""Circuito de prueba en el PC · protocolo común (nube ↔ PC) y utilidades git sin tocar el árbol de trabajo.

Petición  (rama circuito/peticiones, archivo circuito/peticiones/<id>.json)
  {"version": 1, "id": "20261110-1930-necocli-iss", "creada": "...Z", "autor": "nube",
   "codigo": {"rama": "wip/circuito-pc", "commit": "<sha completo>"},
   "proyecto": {"ruta": "scripts/cine-graficos/proyectos/necocli-iss.16x9.json"}   # o {"receta": {...proyecto...}}
   "tiempos": [5, 12, 31, 61], "formato": "16:9", "idioma": "es",
   "motores": [{"tipo": "navegador", "ancho": 1920},
               {"tipo": "blender", "perfil": "borrador", "codigo": {"rama": "wip/blender-cine"}, "opcional": true}],
   "metricas": ["lum", "contraste", "rb", "sat", "sombra", "quemado", "dof"], "limite_mb": 10}

Resultado (rama circuito/resultados/<id>, carpeta circuito/resultados/<id>/)
  resultado.json  {"id", "estado": "ok"|"parcial"|"error", "inicio", "fin", "maquina", "gpu": {...},
                   "motores": [{"tipo", "estado", "s_por_fotograma", "vram_pico_mb", "renderer_webgl",
                                "fotogramas": [{"t", "archivo", "metricas"}], "error"}], "errores": [...]}
  <motor>-t<SSS.s>.jpg (JPG q85, ≤ 1920 px de lado mayor; el total ≤ limite_mb) y log.txt.
Las ramas de resultados son huérfanas (un commit cada una): pesan poco y se borran sin afectar a nada.
"""
import json, os, re, subprocess, tempfile
from pathlib import Path

RAMA_PETICIONES = 'circuito/peticiones'
PREFIJO_RESULTADOS = 'circuito/resultados/'
MOTORES = {'navegador', 'blender'}
PERFILES_BLENDER = {'borrador', 'final', 'heroe'}
FORMATOS = {'16:9': (1920, 1080), '9:16': (1080, 1920)}
METRICAS = ['lum', 'contraste', 'rb', 'sat', 'sombra', 'quemado', 'rb_luces', 'rb_sombras', 'dof']
ID_RE = re.compile(r'^[a-z0-9][a-z0-9._-]{2,79}$')
SHA_RE = re.compile(r'^[0-9a-f]{7,40}$')


def validar(p: dict) -> list:
    """Lista de errores (vacía = petición válida). Mensajes en español; el PC los copia al resultado."""
    e = []
    if not isinstance(p, dict):
        return ['la petición no es un objeto JSON']
    if p.get('version') != 1:
        e.append('version debe ser 1')
    if not ID_RE.match(str(p.get('id', ''))):
        e.append('id inválido (a-z, 0-9, . _ -; 3–80 caracteres)')
    c = p.get('codigo') or {}
    if not (c.get('commit') or c.get('rama')):
        e.append('codigo necesita commit o rama')
    if c.get('commit') and not SHA_RE.match(c['commit']):
        e.append('codigo.commit no es un sha')
    pr = p.get('proyecto') or {}
    if not (isinstance(pr.get('ruta'), str) or isinstance(pr.get('receta'), dict)):
        e.append('proyecto necesita ruta (en el repo) o receta (proyecto en línea)')
    if isinstance(pr.get('ruta'), str) and ('..' in pr['ruta'] or pr['ruta'].startswith(('/', '\\')) or ':' in pr['ruta']):
        e.append('proyecto.ruta debe ser relativa al repo')
    t = p.get('tiempos')
    if not (isinstance(t, list) and 1 <= len(t) <= 24 and all(isinstance(x, (int, float)) and 0 <= x <= 3600 for x in t)):
        e.append('tiempos: lista de 1 a 24 segundos (0–3600)')
    if p.get('formato') not in FORMATOS:
        e.append('formato debe ser 16:9 o 9:16')
    if p.get('idioma', 'es') not in ('es', 'en'):
        e.append('idioma debe ser es o en')
    m = p.get('motores')
    if not (isinstance(m, list) and m):
        e.append('motores: al menos uno')
    else:
        for x in m:
            if not isinstance(x, dict) or x.get('tipo') not in MOTORES:
                e.append(f'motor desconocido: {x!r}')
            elif x['tipo'] == 'blender' and x.get('perfil', 'borrador') not in PERFILES_BLENDER:
                e.append(f"perfil de blender desconocido: {x.get('perfil')}")
    for k in p.get('metricas', []):
        if k not in METRICAS:
            e.append(f'métrica desconocida: {k}')
    lim = p.get('limite_mb', 10)
    if not (isinstance(lim, (int, float)) and 0.5 <= lim <= 25):
        e.append('limite_mb entre 0,5 y 25')
    return e


def git(repo, *args, entrada=None, env=None, comprobar=True) -> str:
    r = subprocess.run(['git', '-C', str(repo), *args], input=entrada, capture_output=True,
                       env={**os.environ, **(env or {})}, text=isinstance(entrada, str) or entrada is None)
    if comprobar and r.returncode != 0:
        err = r.stderr if isinstance(r.stderr, str) else r.stderr.decode('utf-8', 'replace')
        raise RuntimeError(f"git {' '.join(args)}: {err.strip()}")
    out = r.stdout
    return out.strip() if isinstance(out, str) else out  # bytes: tal cual (imágenes)


def ramas_remotas(repo, patron: str) -> dict:
    """{nombre de rama: sha} en origin (ls-remote: siempre la verdad del servidor, sin estado local)."""
    out = git(repo, 'ls-remote', '--heads', 'origin', patron, comprobar=False) or ''
    res = {}
    for linea in out.splitlines():
        sha, ref = linea.split('\t')
        res[ref.removeprefix('refs/heads/')] = sha
    return res


def commit_con_archivos(repo, archivos: dict, mensaje: str, padre: str | None = None, base: str | None = None) -> str:
    """Crea un commit con {ruta en el árbol: bytes} sin tocar el árbol ni el índice del usuario (índice temporal).
    base: árbol/commit del que partir (se conservan sus archivos); padre: commit padre (None = huérfano)."""
    with tempfile.TemporaryDirectory() as d:
        env = {'GIT_INDEX_FILE': str(Path(d) / 'indice')}
        if base:
            git(repo, 'read-tree', base, env=env)
        for ruta, datos in archivos.items():
            sha = git(repo, 'hash-object', '-w', '--stdin', entrada=datos if isinstance(datos, bytes) else datos.encode('utf-8'))
            sha = sha.decode().strip() if isinstance(sha, bytes) else sha
            git(repo, 'update-index', '--add', '--cacheinfo', f'100644,{sha},{ruta}', env=env)
        arbol = git(repo, 'write-tree', env=env)
    ident = {'GIT_AUTHOR_NAME': 'Circuito Electric Eye', 'GIT_AUTHOR_EMAIL': 'circuito@electric-eye.local',
             'GIT_COMMITTER_NAME': 'Circuito Electric Eye', 'GIT_COMMITTER_EMAIL': 'circuito@electric-eye.local'}
    args = ['commit-tree', arbol, '-m', mensaje] + (['-p', padre] if padre else [])
    return git(repo, *args, env=ident)


def leer_json(texto: str):
    return json.loads(texto)
