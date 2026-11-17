#!/usr/bin/env python3
"""Prueba del juez de entrega (execution/juez_entrega.py, 13-11). Calibración con casos conocidos, sin navegador:
  1. MALO real (git): el reel de Taiwán de docs/video (1080×1920 a 0,6 Mbps, renderizado a 10 fps y estirado a 30, sin
     audio) sale RECHAZADO por bitrate y fotogramas repetidos.
  2. MALO real (git): 16 fotogramas del reel Necoclí → ISS de main del 12-11 (antes del arreglo de color; el usuario lo vio
     «quemado») salen RECHAZADO (QUEMADO/COLOR y tierra fuera del rango de AI Telly).
  3. BUENO: un MP4 sintético con la especificación de entrega (1920×1080, 30 fps, h264 yuv420p, 25 Mbps, AAC, faststart,
     sin repetidos) no tiene ningún hallazgo alto de especificación; el mismo a 10 fps estirado a 30 da DUPLICADOS.
  4. Referentes: 16 planos aéreos de AI Telly y 4 fotos de la NASA desde la ISS NO salen fuera de rango (el juez no veta el
     referente real), y las mismas fotos de la NASA con el rojo a la mitad (Tierra «de tinta azul») SÍ.
  5. TEXTO-SALTO: un título quieto que salta 110 px de un segundo a otro se veta (16:9 t43→44 del reel actual); el mismo
     título quieto, o un rótulo que viaja suave con su objeto, no.
Uso en la puerta: python3 scripts/qa/prueba-juez-entrega.py"""
import json, shutil, subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image

R = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(R / 'execution'))
import juez_entrega as J  # noqa: E402

fallos = []
def ok(cond, msg):
    print(('  bien  ' if cond else '  FALLO ') + msg)
    if not cond:
        fallos.append(msg)

def altos(hz, tipo=None):
    return [h for h in hz if h[0] == 'alta' and (tipo is None or h[1] == tipo)]

def carpeta_de(imagenes, dest, cajas=None):
    dest.mkdir(parents=True, exist_ok=True)
    fotos = []
    for i, im in enumerate(imagenes):
        n = f't{i:03d}.00.jpg'
        im.convert('RGB').resize((672, 378)).save(dest / n, quality=92)
        fotos.append({'t': float(i), 'archivo': n, 'cajas': (cajas[i] if cajas else [])})
    w, h = Image.open(dest / fotos[0]['archivo']).size
    (dest / 'fotos.json').write_text(json.dumps({'proyecto': 'prueba', 'ancho': w, 'alto': h, 'anchoCajas': 1080, 'fps': 1,
                                                 'cortesProyecto': [], 'fotos': fotos}))
    return dest

with tempfile.TemporaryDirectory() as tmp:
    tmp = Path(tmp)
    print('1. Reel de Taiwán de docs/video (malo conocido)')
    mp4 = R / 'docs/video/reel-maestro-taiwan.mp4'
    if mp4.exists():
        filas, hz = J.juzgar_mp4(mp4)
        ok(any('bitrate' in h[3] for h in altos(hz, 'MP4')), 'bitrate 0,6 Mbps vetado (YouTube ≥ 8)')
        ok(bool(altos(hz, 'DUPLICADOS')), 'fotogramas repetidos (render a 10 fps estirado) vetados')
        ok(any(h[1] == 'AUDIO' for h in hz), 'sin audio avisado')
        js = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_format', '-show_streams', '-of', 'json', str(mp4)],
                                       capture_output=True, text=True, check=True).stdout)
        filas, hz = J.juzgar_mp4(None, None, J.sonda(j=js))
        ok(any('bitrate' in h[3] for h in altos(hz, 'MP4')), 'con solo la sonda del PC (sonda.json) también veta el bitrate')
        sal = tmp / 'sonda-mb.json'
        subprocess.run(['node', str(R / 'scripts/qa/sonda-mp4.mjs'), str(mp4), str(sal)], check=True)
        filas, hz = J.juzgar_mp4(None, None, J.sonda(j=json.loads(sal.read_text())))
        ok(any('bitrate' in h[3] for h in altos(hz, 'MP4')) and not any('píxel' in h[3] for h in hz),
           'sonda sin ffprobe (mediabunny, la del PC con Windows): veta el bitrate y no inventa el formato de píxel')
    else:
        ok(False, f'falta {mp4}')

    print('2. Necoclí → ISS de main del 12-11 (malo conocido)')
    viejo = shutil.copytree(R / 'scripts/qa/calibracion-juez/viejo-12-11', tmp / 'viejo')
    hz, filas, cab, meta = J.juzgar_carpeta(viejo)
    tipos = {h[1] for h in altos(hz)}
    ok(bool(tipos & {'QUEMADO', 'COLOR'}), f'quemado/color vetado ({", ".join(sorted(tipos))})')
    ok(bool(altos(hz, 'REFERENTE')), 'tierra fuera del rango medido de AI Telly')

    print('3. MP4 sintético con la especificación de entrega')
    bueno = tmp / 'bueno.mp4'
    base = ['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=30:duration=3',
            '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3']
    cod = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-b:v', '25M', '-maxrate', '30M', '-bufsize', '50M',
           '-c:a', 'aac', '-movflags', '+faststart', '-shortest']
    subprocess.run(base + cod + [str(bueno)], check=True)
    filas, hz = J.juzgar_mp4(bueno)
    ok(not altos(hz), f'sin hallazgos altos ({[h[3][:60] for h in altos(hz)]})')
    ok(not any(h[1] in ('AUDIO',) for h in hz), 'con audio no avisa')
    saltos = tmp / 'saltos.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=10:duration=3',
                    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-vf', 'fps=30'] + cod + [str(saltos)], check=True)
    filas, hz = J.juzgar_mp4(saltos)
    ok(bool(altos(hz, 'DUPLICADOS')), '10 fps estirado a 30: DUPLICADOS vetado')
    # 17-11 (render del PC 1129): la Tierra que pasa despacio bajo la órbita (0,1–0,4 px por fotograma a 1080, foto real de
    # la NASA desplazada con interpolación) NO son repetidos ni congelado; la misma deriva a 10 fps estirada a 30, sí. Con
    # la medida vieja (64×36, < 0,15 niveles) la deriva de 0,1 px daba 93 % de repetidos.
    src = Image.open(R / 'scripts/qa/calibracion-juez/nasa/iss-limbo.jpg').convert('RGB').resize((2400, 1350), Image.LANCZOS)
    def deriva(v, sal, paso=1):
        p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '1920x1080', '-r', '30',
                              '-i', '-', '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', str(sal)], stdin=subprocess.PIPE)
        for i in range(90):
            x = 50 + v * (i // paso) * paso
            p.stdin.write(src.transform((1920, 1080), Image.AFFINE, (1, 0, x, 0, 1, 50), Image.BILINEAR).tobytes())
        p.stdin.close(); p.wait()
        return sal
    for v in (0.4, 0.1):
        filas, hz = J.juzgar_mp4(deriva(v, tmp / f'deriva-{v}.mp4'))
        ok(not altos(hz, 'DUPLICADOS') and not altos(hz, 'CONGELADO'),
           f'deriva real de {v} px/fotograma: ni DUPLICADOS ni CONGELADO ({[h[3][:50] for h in altos(hz)]})')
    filas, hz = J.juzgar_mp4(deriva(0.4, tmp / 'deriva-10fps.mp4', 3))
    ok(bool(altos(hz, 'DUPLICADOS')), 'la misma deriva a 10 fps estirada a 30: DUPLICADOS vetado')
    lento = tmp / 'lento.mp4'
    subprocess.run(base + ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-b:v', '2M', '-c:a', 'aac', '-shortest', str(lento)], check=True)
    filas, hz = J.juzgar_mp4(lento)
    ok(any('bitrate' in h[3] for h in altos(hz, 'MP4')), '1080p a 2 Mbps: bitrate vetado')
    ok(any(h[1] == 'MP4' and 'moov' in h[3] for h in hz), 'sin faststart: avisado')

    print('4. Referentes reales: no se vetan; la Tierra «de tinta» sí')
    ai = [R / f'docs/referencias/ai-telly/f_{n:04d}.jpg' for n in (11, 12, 13, 186, 187, 206, 207, 208, 209, 210, 469, 166, 170, 174, 178, 182)]
    ai = [p for p in ai if p.exists()]
    ok(len(ai) >= 12, f'{len(ai)} planos aéreos de AI Telly en docs/referencias/ai-telly')
    d = carpeta_de([Image.open(p) for p in ai], tmp / 'aitelly')
    hz, filas, cab, meta = J.juzgar_carpeta(d)
    ok(not altos(hz, 'REFERENTE'), f'AI Telly aéreo dentro de su propio rango ({[h[3][:70] for h in altos(hz, "REFERENTE")]})')
    nasa = [Image.open(p) for p in sorted((R / 'scripts/qa/calibracion-juez/nasa').glob('*.jpg'))]
    d = carpeta_de(nasa, tmp / 'nasa')
    hz, filas, cab, meta = J.juzgar_carpeta(d)
    esp = [f for f in filas if f[0].startswith('espacio')]
    ok(len(esp) == 4, f'las fotos de la NASA se clasifican como espacio ({len(esp)} medidas)')
    ok(not altos(hz, 'REFERENTE'), f'NASA dentro de rango ({[h[3][:70] for h in altos(hz, "REFERENTE")]})')
    tinta = []
    for im in nasa:
        a = np.asarray(im.convert('RGB'), dtype=np.float32)
        a[..., 0] *= 0.5
        tinta.append(Image.fromarray(a.clip(0, 255).astype(np.uint8)))
    d = carpeta_de(tinta, tmp / 'tinta')
    hz, filas, cab, meta = J.juzgar_carpeta(d)
    ok(any('espacio: rb' in h[3] for h in altos(hz, 'REFERENTE')), 'Tierra de tinta azul (rojo ×0,5) vetada por R/B')

    print('5. Títulos que saltan')
    rng = np.random.default_rng(3)
    fondo = [Image.fromarray((rng.random((378, 672, 3)) * 60 + 60 + i * 25).clip(0, 255).astype(np.uint8)) for i in range(6)]
    def caja(y, x=471, txt='PASO 5 · ENCUENTRO'):
        return {'caja': [x, y, x + 138, y + 80], 'texto': txt}
    salta = [[caja(46)], [caja(46)], [caja(46)], [caja(154)], [caja(154)], [caja(154)]]
    hz, *_ = J.juzgar_carpeta(carpeta_de(fondo, tmp / 'salta', salta))
    ok(bool(altos(hz, 'TEXTO-SALTO')), 'título que salta 108 px estando quieto: vetado')
    quieto = [[caja(46)]] * 6
    hz, *_ = J.juzgar_carpeta(carpeta_de(fondo, tmp / 'quieto', quieto))
    ok(not altos(hz, 'TEXTO-SALTO'), 'título quieto: sin veto')
    viaja = [[caja(46 + 60 * i, txt='ISS · 41 km')] for i in range(6)]
    hz, *_ = J.juzgar_carpeta(carpeta_de(fondo, tmp / 'viaja', viaja))
    ok(not altos(hz, 'TEXTO-SALTO'), 'rótulo que viaja con su objeto (60 px/s seguidos): sin veto')

    print('6. Velo sin contraste (relevo mapa → 3D de Necoclí → ISS, t39: p95−p5 0,18)')
    hz, *_ = J.juzgar_carpeta(carpeta_de(nasa, tmp / 'nasa-velo0'))
    ok(not altos(hz, 'VELO'), 'fotos reales de la NASA: sin velo')
    velo = Image.new('RGB', (672, 378), (178, 150, 140))
    velo = Image.fromarray((np.asarray(velo, dtype=np.float32) + np.random.default_rng(5).normal(0, 6, (378, 672, 3))).clip(0, 255).astype(np.uint8))
    hz, *_ = J.juzgar_carpeta(carpeta_de(nasa[:2] + [velo] + nasa[2:3], tmp / 'nasa-velo1'))
    ok(bool(altos(hz, 'VELO')), 'cuadro lavado rosado entre fotos reales: vetado')

print('Juez de entrega: TODO BIEN' if not fallos else f'Juez de entrega: {len(fallos)} FALLOS')
sys.exit(1 if fallos else 0)
