#!/usr/bin/env python3
"""El juez del MP4 juzga con las cajas del motor y el fotograma exacto de cada segundo (23-11, reel-espacial-cero).

El juez del PC (scripts/pc/juez-revision.ps1 → execution/juez_entrega.py --mp4) daba ESCALA ×3,3 en t32 del reel Necoclí → ISS
(render 1129) que el crítico local no reproducía: el crítico local sabe dónde están los textos y los sujetos 3D
(eeFotosCritico → fotos.json `cajas` y `sujetos`), el juez del MP4 no (el vapor de la captura y las cifras blancas contaban como
«sujeto que crece»). Y `ffmpeg -vf fps=1` no saca el fotograma del segundo i sino el más cercano a i + 0,5 s.
  1. leer_cajas lee las cajas que el render deja en informe.json (servidor/render.mjs, cajasDeLasPiezas).
  2. MALO conocido: los fotogramas reales t11–t14 del 16:9 (crítico local, datos del PC sin GEBCO) SIN cajas dan ESCALA alta,
     como el juez del PC; con las cajas del informe, ninguna.
  3. El juez avisa (SIN-CAJAS, medio) cuando juzga un MP4 sin cajas.
  4. de_mp4 saca el fotograma i·fps (vídeo numerado sintético: 0, 30, 60…) y le pone sus cajas y los cortes del proyecto.
  5. cajasDeLasPiezas (node) une las piezas en orden y sin repetir segundos.
  6. Un acercamiento de cámara a la torre (9:16 t30 → t31) no es ESCALA y la losa de la mesa no es agua (con su malo).
Uso en la puerta: python3 scripts/critico/prueba-juez-cajas.py"""
import json, shutil, subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image

R = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(R / 'execution'))
import juez_entrega as J  # noqa: E402
import critico_video as C  # noqa: E402

CAL = R / 'scripts' / 'critico' / 'calibracion' / 'cajas-mp4'
fallos = []


def ok(cond, msg):
    print(('  bien  ' if cond else '  FALLO ') + msg)
    if not cond:
        fallos.append(msg)


def critico(d):
    """Hallazgos del crítico sobre la carpeta d (sin imprimir su informe)."""
    import contextlib, io
    with contextlib.redirect_stdout(io.StringIO()):
        try:
            C.main(str(d))
        except SystemExit:
            pass
    txt = (d / 'informe.md').read_text(encoding='utf-8')
    return [l for l in txt.splitlines() if '| alta | ESCALA |' in l]


cajas = J.leer_cajas(CAL / 'informe.json')
ok(set(cajas) == {11, 12, 13, 14} and cajas[13]['sujetos'] and cajas[13]['cajas'], f'1. leer_cajas: segundos {sorted(cajas)} con textos y sujetos')
with tempfile.TemporaryDirectory() as tmp:
    for nombre, con in (('sin', False), ('con', True)):
        d = Path(tmp) / nombre
        d.mkdir()
        fotos = []
        for t in (11, 12, 13, 14):
            shutil.copy(CAL / f't{t:03d}.00.png', d / f't{t:03d}.00.png')
            c = cajas[t] if con else {}
            fotos.append({'t': float(t), 'archivo': f't{t:03d}.00.png', 'cajas': c.get('cajas', []), **({'sujetos': c['sujetos']} if c.get('sujetos') else {})})
        (d / 'fotos.json').write_text(json.dumps({'proyecto': 'prueba', 'ancho': 672, 'alto': 378, 'anchoCajas': 1080, 'fps': 1,
                                                  'cortesProyecto': [], 'fotos': fotos}), encoding='utf-8')
        esc = critico(d)
        if con:
            ok(not esc, f'2. con las cajas del motor: sin ESCALA ({esc[:1]})')
        else:
            ok(bool(esc), f'2. MALO conocido sin cajas: ESCALA alta como el juez del PC ({esc[:1]})')

    if shutil.which('ffmpeg') and shutil.which('ffprobe'):
        mp4 = Path(tmp) / 'num.mp4'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=30:duration=4',
                        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', str(mp4)], check=True)
        todos = Path(tmp) / 'todos'
        todos.mkdir()
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(mp4), str(todos / 'a%03d.png')], check=True)
        ref = [np.asarray(Image.open(f).resize((672, 378), Image.BILINEAR), dtype=np.float32) for f in sorted(todos.glob('a*.png'))]
        car = Path(tmp) / 'demp4'
        J.de_mp4(mp4, car, {1: {'cajas': [{'caja': [1, 2, 300, 40], 'texto': 'PASO 1'}], 'sujetos': [{'caja': [10, 10, 50, 90], 'texto': 'cohete', 'tipo': 'vehiculo'}]}},
                 R / 'scripts' / 'cine-graficos' / 'proyectos' / 'necocli-iss.16x9.json')
        meta = json.loads((car / 'fotos.json').read_text(encoding='utf-8'))
        idx = [int(np.argmin([np.abs(np.asarray(Image.open(car / f['archivo']), dtype=np.float32) - b).mean() for b in ref])) for f in meta['fotos']]
        ok(idx == [0, 30, 60, 90], f'4. de_mp4: fotograma exacto de cada segundo (0, 30, 60, 90): {idx} (fps=1 daba 14, 44, 74…)')
        ok(meta['fotos'][1]['cajas'] and meta['fotos'][1].get('sujetos') and not meta['fotos'][0]['cajas'] and meta['cajasMotor'],
           '4. de_mp4: cada segundo con sus cajas y sujetos')
        ok(meta['cortesProyecto'] == [5, 9.5, 13.5, 17.5, 24, 28], f'4. de_mp4: cortes del proyecto {meta["cortesProyecto"]}')
        car2 = Path(tmp) / 'sincajas'
        J.de_mp4(mp4, car2)
        out = subprocess.run([sys.executable, str(R / 'execution' / 'juez_entrega.py'), str(car2), '--salida', str(Path(tmp) / 'j')],
                             capture_output=True, text=True)
        ok('SIN-CAJAS' in out.stdout, '3. el juez avisa SIN-CAJAS al juzgar un MP4 sin las cajas del motor')
    else:
        print('  (sin ffmpeg: 3 y 4 no se comprueban)')

# 6. Acercamiento de cámara (9:16 t29–32, crítico local con datos del PC y cajas del motor): la cámara se acerca a la torre para
#    la captura y torre y propulsor crecen juntos (torre ×3,05 de área, área clara ×3,3): no es ESCALA, y la losa gris azulada
#    de la mesa no es «agua con costura» (MAR recta 18 %). MALO sintético: la torre del t31 con el tamaño del t30 (lo claro crece
#    y la pieza fija no): ESCALA.
ACE = R / 'scripts' / 'critico' / 'calibracion' / 'acercamiento-9x16'
with tempfile.TemporaryDirectory() as tmp:
    for nombre in ('real', 'malo'):
        d = Path(tmp) / nombre
        shutil.copytree(ACE, d)
        meta = json.loads((d / 'fotos.json').read_text(encoding='utf-8'))
        if nombre == 'malo':
            f30 = next(f for f in meta['fotos'] if f['t'] == 30)
            f31 = next(f for f in meta['fotos'] if f['t'] == 31)
            t30 = next(s_ for s_ in f30['sujetos'] if s_['texto'] == 'torre')
            for s_ in f31['sujetos']:
                if s_['texto'] == 'torre':
                    s_['caja'] = t30['caja']
            (d / 'fotos.json').write_text(json.dumps(meta), encoding='utf-8')
        esc = critico(d)
        txt = (d / 'informe.md').read_text(encoding='utf-8')
        if nombre == 'real':
            ok(not esc, f'6. acercamiento de cámara a la torre (9:16 t30 → t31): sin ESCALA ({esc[:1]})')
            ok('| alta | MAR |' not in txt, '6. la losa de la mesa (sujeto 3D) no es agua con costura: sin MAR')
        else:
            ok(bool(esc), f'6. MALO: lo claro crece ×3 y la torre no: ESCALA ({esc[:1]})')

js = """
import {cajasDeLasPiezas} from './servidor/render.mjs';
const r = cajasDeLasPiezas([
  {desde: 300, resultado: {cajas: [{t: 10, cajas: [], sujetos: []}, {t: 11, cajas: [], sujetos: []}]}},
  {desde: 0, resultado: {cajas: [{t: 0, cajas: [], sujetos: []}, {t: 9, cajas: [], sujetos: []}]}},
  {desde: 300, resultado: {cajas: [{t: 10, cajas: [{caja: [0, 0, 1, 1], texto: 'duplicada'}], sujetos: []}]}},
  {desde: 600, resultado: {calidad: {}}}]);
console.log(JSON.stringify(r.map((c) => [c.t, c.cajas.length])));
"""
r = subprocess.run(['node', '--input-type=module', '-e', js], cwd=R, capture_output=True, text=True)
ok(r.stdout.strip() == '[[0,0],[9,0],[10,0],[11,0]]', f'5. cajasDeLasPiezas: {r.stdout.strip() or r.stderr[-300:]}')

print('juez con las cajas del motor: ' + ('BIEN' if not fallos else f'{len(fallos)} fallos'))
sys.exit(1 if fallos else 0)
