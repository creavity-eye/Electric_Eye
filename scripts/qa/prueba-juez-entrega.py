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
  7. Tasa y QP (29-11): la sonda real del PC (6,5 Mbps, sin QP) sigue vetada; con QP mediano ≤ 18 (techo de calidad) no;
     con QP 26, sí. El QP de ffmpeg (-debug pict) casa con el de la sonda (servidor/h264-qp.mjs).
  8. MAR-TRAMA (29-11): los cúmulos dispersos del PC en t72/t74 (picos casuales) ya no; el normal map de Urabá, sí.
  11. MOTAS-LIMBO (21-12): los fotogramas de órbita de main (16:9 y 9:16, motas oscuras a lo largo del limbo) se vetan; los
     mismos instantes con el limbo arreglado y las fotos de la NASA, no. Un complemento que se cae da EXTRA alto.
  12. Género del estilo (22-12): los fotogramas del atlas del reel de ataque no dan PUEBLO-CREMA, REFERENTE de AI Telly ni
     SUJETO por luz; los mismos marcados como foto sí, y la meseta crema real de Necoclí sigue cazándose.
  13. SUJETO-CARTA (22-12): el trazo real del misil a 1920 da ΔE ≥ 15; borrado con el color del fondo, < 10.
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

    print('7. Tasa y QP (29-11, juez del PC: «6,5 Mbps < 8» del reel Necoclí → ISS)')
    # La sonda del PC del render del 23-11 16:50 (Media Foundation, sin QP): sigue vetada. Con el QP del techo de calidad
    # (OpenH264 del render: 12 aunque se le pidan 60 Mbps) la misma tasa ya no es falta de bits; con QP 26, sí.
    pc = {'streams': [{'codec_type': 'video', 'codec_name': 'h264', 'width': 1920, 'height': 1080, 'r_frame_rate': '30000/1000',
                       'bit_rate': '6660280'}], 'format': {'duration': '76', 'size': '62101133', 'bit_rate': '6536961', 'faststart': True}}
    filas, hz = J.juzgar_mp4(None, None, J.sonda(j=pc))
    ok(any('bitrate' in h[3] for h in altos(hz, 'MP4')), 'sonda real del PC (6,5 Mbps, QP sin medir): vetada')
    for qp, vetada in ((12, False), (18, False), (26, True)):
        j = json.loads(json.dumps(pc))
        j['streams'][0].update(qp_mediana=qp, qp_p90=qp + 1, qp_leidos=2280)
        filas, hz = J.juzgar_mp4(None, None, J.sonda(j=j))
        ok(bool(any('bitrate' in h[3] for h in altos(hz, 'MP4'))) == vetada,
           f"6,5 Mbps con QP mediano {qp}: {'vetada (faltan bits)' if vetada else 'sin veto (techo de calidad)'}")
    # Con el MP4: el QP sale de ffmpeg (-debug pict) y casa con el de las cabeceras (servidor/h264-qp.mjs, la sonda del PC).
    techo = tmp / 'techo.mp4'
    # Degradado lento (cielo, mar liso): a QP 12 no llega a 1 Mbps.
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'gradients=size=1920x1080:rate=30:speed=0.01:duration=3',
                    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-qp', '12',
                    '-c:a', 'aac', '-movflags', '+faststart', '-shortest', str(techo)], check=True)
    filas, hz = J.juzgar_mp4(techo)
    br = next(f for f in filas if f[0] == 'Bitrate de vídeo')
    # x264 con -qp 12 pone las imágenes B a ~13: el QP mediano sale 12–13.
    ok(not any('bitrate' in h[3] for h in altos(hz, 'MP4')) and any(f'QP {q}:' in br[1] for q in (12, 13)), f'imagen sencilla a QP 12 ({br[1]}): sin veto')
    qpf = J.qp_mp4(lento)
    sal = tmp / 'sonda-lento.json'
    subprocess.run(['node', str(R / 'scripts/qa/sonda-mp4.mjs'), str(lento), str(sal)], check=True)
    qpn = json.loads(sal.read_text())['streams'][0].get('qp_mediana')
    ok(qpf is not None and qpn is not None and abs(qpf['mediana'] - qpn) <= 1 and qpf['mediana'] > J.QP_TECHO,
       f'1080p a 2 Mbps: QP de ffmpeg {qpf and qpf["mediana"]} = QP de la sonda {qpn} (> {J.QP_TECHO}: sigue vetado)')

    print('8. MAR-TRAMA: cúmulos dispersos frente a un dibujo repetido (29-11, juez del PC t72/t74)')
    # El juez del PC daba MAR-TRAMA 0,22 en el campo de cúmulos de la VIIRS real bajo la ISS acoplada (a 672 px; el mismo
    # cuadro a 1920 da ≤ 0,12): picos casuales entre nubes sueltas, con otro desplazamiento en cada tesela. El normal map
    # viejo de Urabá (malo conocido) repite (±33, ±24) en muchas teselas y sigue vetado.
    sys.path.insert(0, str(R / 'execution/juez_extra'))
    import mar as juez_mar  # noqa: E402
    from detector_bache import periodicidad  # noqa: E402
    from medir_mar import medir  # noqa: E402
    cum = shutil.copytree(R / 'scripts/qa/calibracion-juez/mar-trama', tmp / 'cumulos')
    (cum / 'fotos.json').write_text(json.dumps({'fotos': [{'t': 72.0, 'archivo': 'cumulos-pc-1650-t72.jpg'},
                                                         {'t': 74.0, 'archivo': 'cumulos-pc-1650-t74.jpg'},
                                                         {'t': 66.0, 'archivo': 'cumulos-916-local-t66.jpg'}]}))
    hz = juez_mar.main(cum)['hallazgos']
    ok(not [h for h in hz if h['tipo'] == 'MAR-TRAMA'], f"cúmulos del PC en t72/t74 y del 9:16 en t66: sin MAR-TRAMA ({[h['texto'][:50] for h in hz]})")
    m = medir(str(cum / 'cumulos-916-local-t66.jpg'))
    ok(m.get('trama_suelta', 0) >= 0.22, f"9:16 t66 (41 teselas con pico; con «3 que se repitan» casaban por azar): suelta {m.get('trama_suelta')} ≥ 0,22")
    m = medir(str(cum / 'cumulos-pc-1650-t74.jpg'))
    ok(m.get('trama_suelta', 0) >= 0.22 and m.get('trama') == 0, f"t74: la medida suelta (la de antes) daba trama {m.get('trama_suelta')} ≥ 0,22; la coherente {m.get('trama')}")
    malo = tmp / 'malo-mar'
    malo.mkdir()
    shutil.copy(R / 'scripts/critico/calibracion/mar-claro/antes-uraba-z15.jpg', malo / 'a.jpg')
    (malo / 'fotos.json').write_text(json.dumps({'fotos': [{'t': 0.0, 'archivo': 'a.jpg'}]}))
    hz = juez_mar.main(malo)['hallazgos']
    ok(any(h['tipo'] == 'MAR-TRAMA' and h['gravedad'] == 'alta' for h in hz), 'normal map viejo de Urabá z15 (malo conocido): MAR-TRAMA alta')
    for f in sorted((R / 'scripts/qa/referencias-detector').glob('malo-trama-*.jpg')):
        ok(periodicidad(str(f), coherente=True) >= 0.3, f'{f.name}: la medida coherente sigue viendo la trama')

    print('9. MAR-GRIS: sin las cajas de los sujetos 3D (11-12, 9:16 t31–32 del reel Necoclí → ISS)')
    # La losa gris de la mesa de lanzamiento (caja «torre · mesa y losa» de fotos.json → sujetos) contaba como agua gris
    # (sat 0,13–0,15, R/B 0,82); el crítico ya quitaba esas cajas desde el 23-11, el complemento del juez no.
    gris_ = shutil.copytree(R / 'scripts/qa/calibracion-juez/mar-gris', tmp / 'mar-gris')
    hz = juez_mar.main(gris_)['hallazgos']
    ok(not [h for h in hz if h['tipo'] == 'MAR-GRIS'], f"mesa de lanzamiento en 9:16 t31/t32 con sus cajas: sin MAR-GRIS ({[h['texto'][:50] for h in hz]})")
    for n in ('mesa-916-t31.jpg', 'mesa-916-t32.jpg'):
        m = medir(str(gris_ / n))
        ok(m.get('frac', 0) >= 0.15 and m.get('sat', 1) < 0.16 and m.get('rb', 0) > 0.8,
           f'{n} sin cajas (lo de antes): sí daba agua gris (frac {m.get("frac")}, sat {m.get("sat")}, R/B {m.get("rb")})')
    from PIL import ImageEnhance
    ref = Image.open(R / 'scripts/critico/calibracion/mar-referente-s2.jpg').convert('RGB')
    for nombre, im, malo_ in (('Sentinel-2 real', ref, False), ('el mismo desaturado ×0,25 (malo conocido)', ImageEnhance.Color(ref).enhance(0.25), True)):
        dd = tmp / f'gris-{int(malo_)}'
        dd.mkdir()
        im.save(dd / 'a.jpg', quality=92)
        (dd / 'fotos.json').write_text(json.dumps({'fotos': [{'t': 0.0, 'archivo': 'a.jpg', 'sujetos': []}]}))
        hay = any(h['tipo'] == 'MAR-GRIS' for h in juez_mar.main(dd)['hallazgos'])
        ok(hay == malo_, f'{nombre}: MAR-GRIS {"sí" if hay else "no"}')
    # Golfo en oblicuo (9:16 t37): el agua cercana tiene su color (mitad oscura sat 0,25, R/B 0,77) y el mar lejano la bruma
    # de la lejanía; medido sobre toda el agua daba gris (sat 0,159, R/B 0,85). El mismo cuadro desaturado ×0,4 sigue cayendo.
    t37 = gris_ / 'golfo-bruma-916-t37.png'
    m = medir(str(t37))
    ok(m['sat'] < 0.16 and m['rb'] > 0.8 and m['sat_osc'] >= 0.16,
       f"t37: toda el agua gris (sat {m['sat']}, R/B {m['rb']}: lo de antes), la mitad oscura con color (sat {m['sat_osc']})")
    dd = tmp / 'gris-t37'
    dd.mkdir()
    ImageEnhance.Color(Image.open(t37).convert('RGB')).enhance(0.4).save(dd / 'a.png')
    (dd / 'fotos.json').write_text(json.dumps({'fotos': [{'t': 37.0, 'archivo': 'a.png'}]}))
    ok(any(h['tipo'] == 'MAR-GRIS' for h in juez_mar.main(dd)['hallazgos']), 't37 desaturado ×0,4 (malo conocido): MAR-GRIS sí')

    print('10. LLAMA: dentro de la caja del penacho (11-12, reel Necoclí → ISS 16:9)')
    # Buscada en todo el cuadro, la «llama sin núcleo» era la barra de arena del mar (t2), la nube del despegue (t4) y la
    # estela de la nave que sale de cuadro (t19); las llamas de verdad (despegue y encendido de vuelta) sí tienen núcleo.
    import numpy as np
    import llama as juez_llama  # noqa: E402
    ll = shutil.copytree(R / 'scripts/qa/calibracion-juez/llama', tmp / 'llama')
    hz = juez_llama.main(ll)['hallazgos']
    ok(not hz, f"arena t2, nube t4, nave que sale t19, ascenso t10 (672 px) y encendido de vuelta t20 (1920): sin LLAMA ({[h['texto'][:60] for h in hz]})")
    meta_ll = json.loads((ll / 'fotos.json').read_text())
    for arch, t in (('regreso-1920-t20.jpg', 20.0), ('ascenso-672-t10.jpg', 10.0)):
        f = next(x for x in meta_ll['fotos'] if x['archivo'] == arch)
        im = np.asarray(Image.open(ll / arch).convert('RGB')).astype(np.float32)
        k = im.shape[1] / 1080.0
        for c in f['sujetos']:
            if 'penacho' in c['texto']:
                x0, y0, x1, y1 = [int(v * k) for v in c['caja']]
                x0, y0 = max(0, x0 - 8), max(0, y0 - 8)
                sub = im[y0:y1 + 8, x0:x1 + 8]
                Y = sub @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32) / 255
                # Llama «pintada» (13-11): sin núcleo blanco, naranja-amarilla que no pasa de 0,8.
                sub[Y > 0.6] = np.array([235, 165, 70], dtype=np.float32) * np.clip(Y[Y > 0.6], 0, 1)[:, None] / 0.95
        dd = tmp / f'llama-mala-{int(t)}'
        dd.mkdir()
        Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).save(dd / arch, quality=95)
        (dd / 'fotos.json').write_text(json.dumps({**meta_ll, 'fotos': [f]}))
        hz = juez_llama.main(dd)['hallazgos']
        ok(any('núcleo' in h['texto'] for h in hz), f'{arch} con la llama pintada de naranja (malo conocido): LLAMA sin núcleo')

    print('11. MOTAS-LIMBO: motas oscuras a lo largo del limbo de la órbita (21-12, reel Necoclí → ISS t41–75)')
    # El limbo se descartaba por el centro del píxel con antialias: las muestras del borde del poliedro sin malla quedaban
    # negras (una fila de puntos de 1–2 px bajo la banda azul). El juez daba APROBADO: lo cazó el coordinador a ojo.
    sys.path.insert(0, str(R / 'execution'))
    from medir_tierra_orbital import motas_limbo, medir as medir_orb  # noqa: E402
    ML = R / 'scripts/qa/calibracion-juez/motas-limbo'
    orb = R / 'execution/juez_extra/tierra_orbital.py'
    def orbital(carpeta):
        r = subprocess.run([sys.executable, str(orb), str(carpeta)], capture_output=True, text=True)
        return r.returncode, (json.loads(r.stdout) if r.stdout.strip() else {})
    for nombre, malo_ in (('antes', True), ('despues', False)):
        cod, js = orbital(ML / nombre)
        hay = [h for h in js.get('hallazgos', []) if h['tipo'] == 'MOTAS-LIMBO' and h['gravedad'] == 'alta']
        ok(cod == 0 and js.get('medidas', 0) >= 4 and bool(hay) == malo_,
           f"{nombre} ({'main 38951cdba' if malo_ else 'limbo arreglado'}): MOTAS-LIMBO {'sí' if hay else 'no'} · motas {js.get('motas')}")
    for f in sorted((ML / 'despues').glob('*.png')):
        n = motas_limbo(str(f))[0]
        ok(n <= 4, f'despues/{f.name}: {n} motas (≤ 4: las nubes del borde, no una fila)')
    for f in sorted((ML / 'antes').glob('*.png')):
        n = motas_limbo(str(f))[0]
        ok(n >= 6, f'antes/{f.name}: {n} motas (≥ 6)')
    for n_ in ('iss-limbo.jpg', 'canadarm.jpg'):
        n = motas_limbo(str(R / 'scripts/qa/calibracion-juez/nasa' / n_))[0]
        ok(n == 0, f'NASA {n_}: {n} motas')
    # 16:9 t50 de main tumbaba medir() (borde en la última fila): el complemento salía sin JSON y el juez aprobaba.
    try:
        medir_orb(str(ML / 'antes/169-t50.png'))
        ok(True, 'medir_tierra_orbital no se cae con el 16:9 t50 (borde en la última fila)')
    except Exception as e:  # noqa: BLE001
        ok(False, f'medir_tierra_orbital se cae con el 16:9 t50: {e}')
    rota = tmp / 'extras-rotos'
    rota.mkdir()
    (rota / 'roto.py').write_text('import sys\nraise SystemExit("me caigo")\n')
    (rota / 'vacio.py').write_text('pass\n')
    hz = J.hallazgos_extra(ML / 'despues', rota)
    ok(sum(1 for h in hz if h[0] == 'alta' and h[1] == 'EXTRA') == 2, f'complementos que se caen o no dicen nada: EXTRA alto ({hz})')

    print('12. Género del estilo (22-12, reel de ataque en atlas): las medidas de foto no juzgan una carta')
    # El juez rechazaba el atlas por PUEBLO-CREMA (el papel crema), REFERENTE frente a AI Telly (tierra «clara») y SUJETO
    # (la máscara de cohete encontraba el relleno naranja de Irán). Los mismos fotogramas marcados como foto lo siguen dando.
    import re as _re
    from genero_estilo import FOTO, NOCHE, genero, estilo_de, bandas_carta  # noqa: E402
    import critico_video as CV  # noqa: E402
    det = (R / 'scripts/qa/detectores.mjs').read_text(encoding='utf-8')
    conj = lambda nombre: set(_re.findall(r"'([\w-]+)'", _re.search(nombre + r" = new Set\(\[([^\]]*)\]", det).group(1)))
    ok(conj('IMAGEN') == set(FOTO) and conj('NOCHE') == set(NOCHE), f'géneros = scripts/qa/detectores.mjs (IMAGEN {conj("IMAGEN")}, NOCHE {conj("NOCHE")})')
    js = (R / 'scripts/qa/juez-entrega.mjs').read_text(encoding='utf-8')
    lista = set(_re.findall(r"'([\w-]+)'", _re.search(r"const CARTA = !\[([^\]]*)\]", js).group(1)))
    ok(lista == set(FOTO) | set(NOCHE), f'juez-entrega.mjs reconoce las cartas con los mismos géneros ({lista})')
    ok(genero(None) == 'foto' and genero('desconocido-nuevo') == 'carta' and genero('hiperreal') == 'foto' and genero('atlas') == 'carta',
       'sin estilo → foto (la vara estricta); atlas → carta; hiperreal → foto')
    ok(estilo_de({'proyecto': 'scripts/cine-graficos/proyectos/necocli-iss.16x9.json'}) == 'hiperreal'
       and estilo_de({'proyecto': 'scripts/cine-graficos/proyectos/ataque.16x9.json'}) == 'atlas', 'estilo leído del proyecto')
    bc, nref, provs = bandas_carta()
    ok(nref >= 60 and len(provs) >= 6 and bc['media'][0] < 0.7 < bc['media'][1], f'referente de carta medido: {nref} mapas de {provs} · {bc}')
    CA = R / 'scripts/qa/calibracion-juez/carta-ataque'
    cajas672 = json.loads((CA / 'atlas-672.json').read_text(encoding='utf-8'))['cajas']
    def carpeta_carta(dest, estilo):
        dest.mkdir(parents=True, exist_ok=True)
        fotos = []
        for f in sorted(CA.glob('atlas-672-t*.png')):
            shutil.copy(f, dest / f.name)
            fotos.append({'t': float(int(f.stem[-3:])), 'archivo': f.name, 'cajas': cajas672.get(f.stem[-3:], [])})
        (dest / 'fotos.json').write_text(json.dumps({'proyecto': 'prueba', 'estilo': estilo, 'ancho': 672, 'alto': 378, 'anchoCajas': 1080,
                                                     'fps': 1, 'cortesProyecto': [], 'fotos': fotos}))
        return dest
    hz_c, filas_c, _, meta_c = J.juzgar_carpeta(carpeta_carta(tmp / 'carta-atlas', 'atlas'))
    ok(meta_c['_genero'] == 'carta', 'el atlas se juzga como carta')
    for tipo in ('PUEBLO-CREMA', 'REFERENTE', 'SUJETO', 'COLOR', 'QUEMADO', 'MAR', 'VELO'):
        ok(not altos(hz_c, tipo), f'atlas del reel de ataque: sin {tipo} de foto ({[h[3][:60] for h in altos(hz_c, tipo)]})')
    ok(any(f[0].startswith('carta ·') and f[3] == 'sí' for f in filas_c), f'atlas dentro del referente de carta ({filas_c})')
    hz_f, _, _, meta_f = J.juzgar_carpeta(carpeta_carta(tmp / 'carta-como-foto', 'hiperreal'))
    ok(meta_f['_genero'] == 'foto' and bool(altos(hz_f, 'PUEBLO-CREMA')) and bool(altos(hz_f, 'REFERENTE')) and bool(altos(hz_f, 'SUJETO')),
       f'los MISMOS fotogramas marcados como foto: PUEBLO-CREMA, REFERENTE y SUJETO siguen ({sorted(set(h[1] for h in altos(hz_f)))})')
    # La mancha crema real de foto (calibración del pueblo, t27 de main del 13-11) sigue cazándose con el proyecto hiperreal.
    import importlib.util as _iu
    _sp = _iu.spec_from_file_location('juez_pueblo', R / 'execution/juez_extra/pueblo.py')
    juez_pueblo = _iu.module_from_spec(_sp); _sp.loader.exec_module(juez_pueblo)
    pc = tmp / 'pueblo-foto'
    pc.mkdir()
    shutil.copy(R / 'scripts/pueblo/calibracion/crit-antes-t27-16x9.jpg', pc / 't027.00.jpg')
    base_pc = {'ancho': 672, 'alto': 378, 'anchoCajas': 1080, 'fps': 1, 'fotos': [{'t': 27.0, 'archivo': 't027.00.jpg', 'cajas': []}]}
    (pc / 'fotos.json').write_text(json.dumps({**base_pc, 'proyecto': 'scripts/cine-graficos/proyectos/necocli-iss.16x9.json'}))
    ok(any(h['tipo'] == 'PUEBLO-CREMA' for h in juez_pueblo.main(pc)['hallazgos']), 'foto (necocli hiperreal): la meseta crema de t27 sigue dando PUEBLO-CREMA')
    (pc / 'fotos.json').write_text(json.dumps({**base_pc, 'proyecto': 'scripts/cine-graficos/proyectos/ataque.16x9.json'}))
    ok(not juez_pueblo.main(pc)['hallazgos'], 'la misma imagen en un proyecto de atlas: PUEBLO-CREMA no se aplica a una carta')
    # Un tipo con guion del crítico no se pierde al leer su informe (SUJETO-CARTA se caía de la ficha con el patrón \w+).
    inf = tmp / 'informe-guion'
    inf.mkdir()
    (inf / 'informe.md').write_text('# x\n\ncab\n\n| 12.0 | alta | SUJETO-CARTA | trazo |\n')
    _main = CV.main
    CV.main = lambda c: 0
    try:
        hz_g, _ = J.leer_critico(inf)
    finally:
        CV.main = _main
    ok(any(h[1] == 'SUJETO-CARTA' for h in hz_g), f'el juez lee los tipos con guion del informe del crítico ({hz_g})')

    print('13. SUJETO-CARTA: el trazo del misil se separa del fondo (ΔE a lo largo de la traza del motor)')
    datos = json.loads((CA / 'atlas-1920.json').read_text(encoding='utf-8'))
    for t_ in ('010', '012'):
        a = np.asarray(Image.open(CA / f'atlas-1920-t{t_}.jpg').convert('RGB'), dtype=np.float32) / 255
        k = a.shape[1] / 1080
        trs = [s_['traza'] for s_ in datos['sujetos'][t_] if s_.get('traza')]
        otras = lambda j: CV.mascara_trazas([o for i_, o in enumerate(trs) if i_ != j], k, a.shape[0], a.shape[1])
        des = [CV.contraste_traza(a, tr, k, otras=otras(j)) for j, tr in enumerate(trs)]
        # Un trazo con otros a los dos lados (el del medio del abanico de interceptores) no tiene fondo propio: sin juzgar.
        ok(sum(d_ is not None for d_ in des) >= len(des) - 1 and all(d_ is None or d_ >= 15 for d_ in des),
           f't{t_} a 1920: todos los trazos juzgados ΔE ≥ 15 ({[None if d_ is None else round(d_, 1) for d_ in des]})')
        # Malo conocido: el mismo cuadro sin los trazos (y su aura), rellenados desde el fondo de alrededor (cv2.inpaint):
        # un misil del color del terreno. Repintar punto a punto con el color de los lados dejaba la textura del relieve
        # y el aura del trazo vecino (los cuatro van a ~15 px).
        import cv2  # noqa: E402
        masc = np.zeros(a.shape[:2], np.uint8)
        for s_ in datos['sujetos'][t_]:
            P = (np.asarray(s_['traza']) * k).round().astype(np.int32)
            cv2.polylines(masc, [P.reshape(-1, 1, 2)], False, 255, thickness=int(2 * CV.TRAZO_LADO[1] * k))
            x0_, y0_, x1_, y1_ = (np.asarray(s_['caja']) * k).round().astype(int)
            cv2.rectangle(masc, (x0_, y0_), (x1_, y1_), 255, -1)
        b = cv2.inpaint((a * 255).astype(np.uint8), masc, 9, cv2.INPAINT_TELEA).astype(np.float32) / 255
        dm = [CV.contraste_traza(b, tr, k, otras=otras(j)) for j, tr in enumerate(trs)]
        ok(sum(d_ is not None for d_ in dm) >= len(dm) - 1 and all(d_ is None or d_ < CV.CONTRASTE_TRAZO for d_ in dm),
           f't{t_} con los trazos borrados (malo conocido): ΔE < {CV.CONTRASTE_TRAZO} ({[None if d_ is None else round(d_, 1) for d_ in dm]})')
    # En el crítico: el cuadro bueno sin hallazgo, el malo con SUJETO-CARTA; reducido a 672 px, sin juzgar (medio, lo dice).
    for nombre_, img_, malo_ in (('bueno', 'atlas-1920-t010.jpg', False), ('malo', None, True)):
        dd = tmp / f'sujeto-carta-{nombre_}'
        dd.mkdir()
        if malo_:
            Image.fromarray(np.clip(b * 255, 0, 255).astype(np.uint8)).save(dd / 't012.00.png')
        else:
            shutil.copy(CA / img_, dd / 't012.00.png')
        tt = '012' if malo_ else '010'
        (dd / 'fotos.json').write_text(json.dumps({'proyecto': 'prueba', 'estilo': 'atlas', 'ancho': 1920, 'alto': 1080, 'anchoCajas': 1080, 'fps': 1,
            'cortesProyecto': [], 'fotos': [{'t': 12.0, 'archivo': 't012.00.png', 'cajas': datos['cajas'][tt], 'sujetos': datos['sujetos'][tt]}]}))
        with __import__('contextlib').redirect_stdout(__import__('io').StringIO()):
            CV.main(str(dd))
        hay = '| alta | SUJETO-CARTA |' in (dd / 'informe.md').read_text(encoding='utf-8')
        ok(hay == malo_, f'crítico, cuadro {nombre_}: SUJETO-CARTA {"sí" if hay else "no"}')
    dd = tmp / 'sujeto-carta-672'
    dd.mkdir()
    Image.open(CA / 'atlas-1920-t010.jpg').resize((672, 378), Image.LANCZOS).save(dd / 't010.00.png')
    (dd / 'fotos.json').write_text(json.dumps({'proyecto': 'prueba', 'estilo': 'atlas', 'ancho': 672, 'alto': 378, 'anchoCajas': 1080, 'fps': 1,
        'cortesProyecto': [], 'fotos': [{'t': 10.0, 'archivo': 't010.00.png', 'cajas': datos['cajas']['010'], 'sujetos': datos['sujetos']['010']}]}))
    with __import__('contextlib').redirect_stdout(__import__('io').StringIO()):
        CV.main(str(dd))
    inf_ = (dd / 'informe.md').read_text(encoding='utf-8')
    ok('| media | SUJETO-CARTA |' in inf_ and '| alta | SUJETO-CARTA |' not in inf_, 'a 672 px el trazo no se juzga y el crítico lo dice (medio)')

print('Juez de entrega: TODO BIEN' if not fallos else f'Juez de entrega: {len(fallos)} FALLOS')
sys.exit(1 if fallos else 0)
