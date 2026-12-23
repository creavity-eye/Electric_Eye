#!/usr/bin/env python3
"""Juez de entrega (13-11, «el evaluador más duro que los autores»): una ficha con VETO para TODO vídeo de Electric Eye antes
de darlo por entregado. Reúne en una tabla:
  1. Los hallazgos del crítico de vídeo (execution/critico_video.py: CORTE, VACIO, ESCALA, ENCUADRE, TEXTO, COLOR, QUEMADO,
     MAR, SUJETO), sin tocar sus umbrales.
  2. Las métricas de imagen por registro (tierra / espacio) frente a los referentes MEDIDOS: AI Telly «us-space-force»
     (referencias/videos/us-space-force/medidas.json, p25–p75 de sus tramos) y los 551 fotogramas de AI Telly
     (saturación mediana 0,26). Se leen del archivo en cada ejecución: si el referente cambia, cambia el juez.
  3. Lo que el crítico no mira y el auditor vio a ojo en el reel Necoclí → ISS (13-11):
       TEXTO-SALTO  un título fijo que cambia de sitio de un segundo a otro (PASO 5 de y 46 → 154 en t43→44, «Carga entregada»
                    en t64→65): el espectador ve el título saltar.
       NEGRO / CONGELADO  fotogramas negros (fuera del primero y el último) o idénticos ≥ 2 s seguidos.
       RITMO        tramo de ≥ 9 s en que la imagen apenas cambia (diferencia media < 0,012 entre segundos) y no entra ningún
                    texto nuevo (regla 11 de directives/estilo-cine-realista.md: ≥ 1 cambio visual cada 6 s; plano continuo
                    con un rótulo cada ≤ 17 s). Medio.
  4. Con --mp4: códec, perfil de píxel, resolución, fps, duración, bitrate (frente al recomendado por YouTube para subir y al
     máster de src/formatos.ts, 0,35 bpp entre 20 y 100 Mbps), audio, «faststart», y fotogramas duplicados/congelados/negros
     a la cadencia real (los reels viejos a 10 fps interpolados se veían a saltos).
  5. Umbrales de otros agentes: cada execution/juez_extra/*.py recibe la carpeta y devuelve JSON
     {"hallazgos": [{"gravedad": "alta"|"media", "tipo": "LLAMA", "t": 12.0, "texto": "…"}]}; el juez los suma.
Veredicto: RECHAZADO si hay algún hallazgo «alta»; APROBADO si no. Escribe <salida>/ficha.md y <salida>/hoja.jpg.
Uso:
  python3 execution/juez_entrega.py <carpeta-de-fotogramas> [--mp4 video.mp4] [--salida dir] [--proyecto p.json]
  python3 execution/juez_entrega.py --mp4 video.mp4 [--salida dir] [--cajas informe.json]   (1 fotograma por segundo del MP4;
     --cajas: las cajas del motor que el render guarda en informe.json, para juzgar ESCALA/TEXTO/QUEMADO como el crítico local)
  python3 execution/juez_entrega.py --sonda sonda.json [--proyecto p.json]  (especificación del MP4 renderizado en el PC)
Sale con 1 si RECHAZADO, 0 si APROBADO, 2 si no puede juzgar."""
import json, re, subprocess, sys, shutil, glob, io, contextlib
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

R = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(R / 'execution'))
import critico_video  # noqa: E402
from medir_estilo_video import medir as medir_estilo  # noqa: E402
from medir_contraste import medir as medir_contraste  # noqa: E402
from genero_estilo import bandas_carta, estilo_de, genero, genero_de, umbral_lavado_carta  # noqa: E402

# Registros (tramos del referente medido que cuentan para cada uno).
TRAMOS = {
    'tierra': ['base_hora_dorada', 'paso4_ocaso', 'desierto_tanque', 'buque_dia', 'ascenso_atmosfera'],
    'espacio': ['espacio_orbita', 'espacio_kill_vehicle'],
}
METRICAS = ('lum', 'contraste', 'rb', 'sat')
NASA = {'rb': (0.55, 0.78), 'sat': (0.32, 0.54)}
HOLGURA = 0.10        # fuera de [p25, p75] del referente es «media»; fuera por más del 10 % del ancho del rango, «alta»
QUEMADO_FRAC = 0.02   # mediana de la fracción del cuadro con luminancia > 0,97 (luces reventadas)
VELO_CONTRASTE = 0.25  # p95−p5 de la luminancia: menos es un cuadro lavado (velo)
SALTO_TEXTO = 50      # px (en el ancho de referencia de las cajas, 1080): un título quieto que salta más que esto
QUIETO = 6            # px: «quieto» antes y después del salto
CONGELADO_S = 2       # s de fotogramas idénticos seguidos (a 1 fps) que ya son congelado
DUP_RES = (320, 180)  # resolución (gris) a la que se comparan fotogramas consecutivos del MP4
DUP_DIF = 0.03        # niveles: por debajo, el fotograma es una copia del anterior (no movimiento lento real)
MUERTO_S = 9          # s sin cambio visual ni texto nuevo
MUERTO_DIF = 0.012    # diferencia media 0–1 entre segundos por debajo de la cual «no cambia nada»
# Bitrate recomendado por YouTube para subir (SDR, https://support.google.com/youtube/answer/1722171): Mbps a ≤30 / >30 fps.
YT = [(2160, 35, 53), (1440, 16, 24), (1080, 8, 12), (720, 5, 7.5), (0, 2.5, 4)]


def bandas():
    med = json.loads((R / 'referencias/videos/us-space-force/medidas.json').read_text(encoding='utf-8'))['tramos']
    out = {}
    for reg, tramos in TRAMOS.items():
        out[reg] = {m: (min(med[t][m][0] for t in tramos if t in med), max(med[t][m][2] for t in tramos if t in med))
                    for m in METRICAS}
    # Fotos reales de la NASA desde la ISS (docs/img/noche-espacio/referentes-nasa.jpg, 4 paneles con la Tierra, medidos con
    # medir_estilo_video.medir el 13-11): R/B 0,55–0,78, saturación 0,32–0,54. El rango del espacio admite los dos referentes.
    lo, hi = out['espacio']['rb']
    out['espacio']['rb'] = (min(lo, NASA['rb'][0]), max(hi, NASA['rb'][1]))
    lo, hi = out['espacio']['sat']
    out['espacio']['sat'] = (min(lo, NASA['sat'][0]), max(hi, NASA['sat'][1]))
    return out


def registro(m):
    return 'espacio' if (m['sombra'] > 0.45 and m['lum'] < 0.3) else 'tierra'


def leer_cajas(ruta):
    """Cajas del motor por segundo entero (23-11): informe.json del render (`cajas`, servidor/render.mjs) o la lista sola.
    Devuelve {t: {'cajas': [...], 'sujetos': [...]}} o {} si no hay."""
    if not ruta or not Path(ruta).exists():
        return {}
    j = json.loads(Path(ruta).read_text(encoding='utf-8-sig'))
    lista = j.get('cajas', []) if isinstance(j, dict) else j
    out = {}
    for c in lista or []:
        try:
            out[round(float(c['t']))] = {'cajas': [x for x in c.get('cajas', []) if x.get('caja') and str(x.get('texto', '')).strip()],
                                         'sujetos': [dict(x, tipo='vehiculo') for x in c.get('sujetos', []) if x.get('caja')]}
        except (KeyError, TypeError, ValueError):
            continue
    return out


def cortes_de(proyecto):
    """Cortes del montaje del proyecto (tomas con «corte»), como los pasa scripts/qa/critico-video.mjs: sin ellos el juez del
    MP4 medía como salto de escala dentro de un plano lo que es un cambio de plano."""
    try:
        p = json.loads(Path(proyecto).read_text(encoding='utf-8'))
        return [k['t'] for k in p.get('camara', []) if k.get('corte') and k.get('t', 0) > 0]
    except (OSError, TypeError, ValueError, KeyError):
        return []


def de_mp4(mp4, carpeta, cajas=None, proyecto=None):
    """Saca 1 fotograma por segundo (a 672 de ancho) y escribe fotos.json para el crítico. Con `cajas` (leer_cajas: las del
    motor que guarda el render en informe.json) cada fotograma lleva sus textos y sujetos 3D, como en el crítico local: sin
    ellas el vapor de la captura del reel Necoclí → ISS (t32) contaba como un sujeto que crece ×3,3 (juez del PC, 1129)."""
    carpeta.mkdir(parents=True, exist_ok=True)
    info = sonda(mp4)
    v = info['video']
    # Estilo del proyecto (22-12, execution/genero_estilo.py): una carta se juzga a la resolución de entrega (su sujeto es
    # un trazo fino; execution/critico_video.py TRAZO_ANCHO_MIN); la foto, a 672 como siempre.
    estilo = estilo_de({'proyecto': str(proyecto)}) if proyecto else None
    ancho = int(v['width']) // 2 * 2 if genero(estilo) == 'carta' else 672
    alto = int(round(v['height'] * ancho / v['width'] / 2) * 2)
    # El fotograma EXACTO de cada segundo entero (23-11): `-vf fps=1` toma el más cercano a i + 0,5 s (medido con un vídeo
    # numerado a 30 fps: los fotogramas 14, 44, 74…), así que el «t = 32» del juez del PC era el instante 32,47 del vídeo y no
    # casaba con el crítico local ni con las cajas del motor (guardadas en el fotograma i·fps). Se eligen por número de fotograma.
    n, d = (v.get('r_frame_rate') or v.get('avg_frame_rate') or '30/1').split('/')
    por_s = max(1, round(float(n) / max(float(d), 1e-9)))
    vf = f"select='not(mod(n\\,{por_s}))',scale={ancho}:{alto}"
    base = ['ffmpeg', '-v', 'error', '-y', '-i', str(mp4), '-vf', vf]
    r = subprocess.run(base + ['-fps_mode', 'vfr', str(carpeta / 'f%04d.png')])
    if r.returncode:  # ffmpeg < 5.1 (sin -fps_mode)
        subprocess.run(base + ['-vsync', 'vfr', str(carpeta / 'f%04d.png')], check=True)
    fotos = []
    for i, p in enumerate(sorted(carpeta.glob('f*.png'))):
        n = carpeta / f't{i:03d}.00.png'
        p.rename(n)
        c = (cajas or {}).get(i, {})
        fotos.append({'t': float(i), 'archivo': n.name, 'cajas': c.get('cajas', []), **({'sujetos': c['sujetos']} if c.get('sujetos') else {})})
    (carpeta / 'fotos.json').write_text(json.dumps({'proyecto': str(mp4), 'estilo': estilo, 'ancho': ancho, 'alto': alto, 'anchoCajas': 1080,
                                                    'fps': 1, 'cortesProyecto': cortes_de(proyecto), 'fotos': fotos,
                                                    'cajasMotor': bool(cajas)}), encoding='utf-8')


def sonda(mp4=None, j=None):
    """ffprobe del MP4 (o el JSON de `ffprobe -show_format -show_streams -of json` que sube el PC del usuario)."""
    if j is None:
        j = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_format', '-show_streams', '-of', 'json', str(mp4)],
                                      capture_output=True, text=True, check=True).stdout)
    v = next((s for s in j['streams'] if s['codec_type'] == 'video'), None)
    a = next((s for s in j['streams'] if s['codec_type'] == 'audio'), None)
    return {'video': v, 'audio': a, 'formato': j['format']}


# Techo de calidad del H.264 (29-11, juez del PC «6,5 Mbps < 8»): con el QP mediano en o bajo este valor no hay bloques ni
# bandas a la vista (x264 es «visualmente sin pérdidas» hacia CRF 18; el codificador del render, OpenH264 del navegador, topa
# en QP 12 aunque se le pidan 60 Mbps): una tasa menor que la de YouTube es entonces la de la imagen, no falta de bits.
# Igual que QP_TECHO de servidor/h264-qp.mjs.
QP_TECHO = 18


def qp_mp4(mp4):
    """QP por fotograma de un MP4 H.264 con `ffmpeg -debug pict` (cabecera de la primera porción de cada fotograma):
    {'mediana', 'p90', 'leidos'} o None. El PC sin ffmpeg lo da la sonda (scripts/qa/sonda-mp4.mjs, qp_mediana)."""
    try:
        r = subprocess.run(['ffmpeg', '-hide_banner', '-threads', '1', '-debug', 'pict', '-i', str(mp4), '-f', 'null', '-'],
                           capture_output=True, text=True, errors='replace', timeout=900)
    except (OSError, subprocess.TimeoutExpired):
        return None
    q = sorted(int(m) for m in re.findall(r'slice:1 F mb:0 [IPB].*?qp:(\d+)', r.stderr))
    if not q:
        return None
    return {'mediana': q[len(q) // 2], 'p90': q[min(len(q) - 1, int(0.9 * len(q)))], 'leidos': len(q)}


def juzgar_mp4(mp4, proyecto=None, info=None):
    """Especificación de la entrega + duplicados/congelados/negros a la cadencia real. Devuelve (filas, hallazgos).
    Con info (sonda del PC del usuario) y sin mp4 solo se juzga la especificación."""
    info = info or sonda(mp4)
    v, a, f = info['video'], info['audio'], info['formato']
    hz = []
    if v is None:
        return [('Vídeo', '—', 'pista de vídeo', 'NO')], [('alta', 'MP4', 0.0, 'el archivo no tiene pista de vídeo')]
    num, den = map(int, v['r_frame_rate'].split('/'))
    fps = num / den
    w, h = int(v['width']), int(v['height'])
    dur = float(f.get('duration', v.get('duration', 0)))
    br_total = float(f.get('bit_rate', 0))
    br = float(v.get('bit_rate') or br_total) / 1e6
    corto = min(w, h)
    rec = next((r for r in YT if corto >= r[0]), YT[-1])
    rec_mbps = rec[1] if fps <= 30.5 else rec[2]
    maestro = min(100e6, max(20e6, w * h * fps * 0.35)) / 1e6
    filas = []
    def fila(nombre, valor, objetivo, ok):
        filas.append((nombre, valor, objetivo, 'sí' if ok else 'NO'))
        return ok
    if not fila('Códec', f"{v['codec_name']} ({v.get('profile', '?')})", 'h264 o hevc', v['codec_name'] in ('h264', 'hevc')):
        hz.append(('alta', 'MP4', 0.0, f"códec {v['codec_name']}: muchos reproductores y redes no lo aceptan (h264/hevc)"))
    if 'pix_fmt' not in v:
        filas.append(('Píxel', 'no medido (sonda sin ffprobe)', 'yuv420p', '—'))
    elif not fila('Píxel', v.get('pix_fmt', '?'), 'yuv420p', v.get('pix_fmt') in ('yuv420p', 'yuvj420p')):
        hz.append(('alta', 'MP4', 0.0, f"formato de píxel {v.get('pix_fmt')}: QuickTime, iPhone y redes piden yuv420p"))
    pw = ph = None
    if proyecto:
        p = json.loads(Path(proyecto).read_text(encoding='utf-8'))
        pw, ph = int(p['ancho']), int(p['alto'])
    obj_res = f'{pw}×{ph}' if pw else 'lado corto ≥ 1080'
    ok_res = (w, h) == (pw, ph) or (w, h) == (2 * pw, 2 * ph) if pw else corto >= 1080
    if not fila('Resolución', f'{w}×{h}', obj_res, ok_res):
        hz.append(('alta', 'MP4', 0.0, f'resolución {w}×{h} (objetivo {obj_res}): se ve blanda en el teléfono y en YouTube'))
    obj_fps = p['fps'] if proyecto else 24
    if not fila('Fotogramas/s', f'{fps:.2f}', f'{"=" if proyecto else "≥"} {obj_fps}', abs(fps - obj_fps) < 0.05 if proyecto else fps >= 23.9):
        hz.append(('alta', 'MP4', 0.0, f'{fps:.2f} fps (objetivo {obj_fps}): movimiento a saltos'))
    if proyecto:
        if not fila('Duración', f'{dur:.2f} s', f"{p['duracion']} s ± 0,5", abs(dur - p['duracion']) <= 0.5):
            hz.append(('alta', 'MP4', 0.0, f"dura {dur:.2f} s y el proyecto {p['duracion']} s: render cortado o con relleno"))
    else:
        fila('Duración', f'{dur:.2f} s', '—', True)
    # QP (29-11): la tasa sola no dice si faltan bits. De la sonda del PC (qp_mediana) o de ffmpeg con el MP4.
    qp = None
    if v.get('qp_mediana') is not None:
        qp = {'mediana': float(v['qp_mediana']), 'p90': float(v.get('qp_p90', v['qp_mediana'])), 'leidos': int(v.get('qp_leidos', 0))}
    elif mp4 is not None and v.get('codec_name') == 'h264':
        qp = qp_mp4(mp4)
    techo = qp is not None and qp['mediana'] <= QP_TECHO
    if qp is not None:
        fila('QP de H.264 (mediana · p90)', f"{qp['mediana']:g} · {qp['p90']:g}", f'≤ {QP_TECHO} (techo de calidad)', techo)
    else:
        filas.append(('QP de H.264', 'no medido', f'≤ {QP_TECHO}', '—'))
    texto_br = f'{br:.1f} Mbps' + (f" (QP {qp['mediana']:g}: techo de calidad, la imagen no pide más)" if techo and br < rec_mbps else '')
    if not fila('Bitrate de vídeo', texto_br, f'≥ {rec_mbps:g} (YouTube) · máster {maestro:.0f} · o QP ≤ {QP_TECHO}', br >= rec_mbps or techo):
        hz.append(('alta', 'MP4', 0.0, f'bitrate {br:.1f} Mbps < {rec_mbps:g} Mbps que YouTube recomienda para {corto}p a {fps:.0f} fps'
                   + (f" con QP mediano {qp['mediana']:g} > {QP_TECHO}" if qp else ' (QP sin medir)')
                   + ': bloques y bandas en degradados (máster de Electric Eye: 0,35 bpp = ' f'{maestro:.0f} Mbps)'))
    elif br < 0.8 * maestro and not techo:
        hz.append(('media', 'MP4', 0.0, f'bitrate {br:.1f} Mbps por debajo del máster ({maestro:.0f} Mbps, src/formatos.ts)'
                   + (f" y QP mediano {qp['mediana']:g} > {QP_TECHO}" if qp else '')))
    fila('Audio', f"{a['codec_name']} {int(a.get('sample_rate', 0)) // 1000} kHz" if a else 'sin audio', 'pista de audio (fase 2: voz y música)', a is not None)
    if a is None:
        hz.append(('media', 'AUDIO', 0.0, 'sin pista de audio: AI Telly y US Space Force llevan música y efectos en todo el vídeo'))
    mb = float(f.get('size', 0)) / 1e6
    if mp4 is None:
        fila('Tamaño', f'{mb:.1f} MB', '—', True)
        if 'faststart' in f:
            fila('Arranque rápido (faststart)', 'sí' if f['faststart'] else 'no', 'moov al principio', f['faststart'])
            if not f['faststart']:
                hz.append(('media', 'MP4', 0.0, 'moov al final: en la web no empieza hasta descargarlo entero (-movflags +faststart)'))
        filas.append(('Repetidos, congelados, negros, faststart', 'no medido (solo la sonda)', 'juez con el MP4 en el PC', '—'))
        return filas, hz
    with open(mp4, 'rb') as fh:
        cab = fh.read(1 << 16)
    moov, mdat = cab.find(b'moov'), cab.find(b'mdat')
    rapido = moov >= 0 and (mdat < 0 or moov < mdat)
    fila('Arranque rápido (faststart)', 'sí' if rapido else 'no', 'moov al principio', rapido)
    if not rapido:
        hz.append(('media', 'MP4', 0.0, 'moov al final: en la web no empieza a reproducirse hasta descargarlo entero (-movflags +faststart)'))
    fila('Tamaño', f'{mb:.1f} MB', '—', True)
    # Cadencia real: duplicado = fotograma IDÉNTICO al anterior (diferencia media < DUP_DIF niveles a 320×180 en gris).
    # 17-11, render del PC 1129 (Necoclí → ISS): a 64×36 con 0,15 niveles el juez daba DUPLICADOS 23 % y CONGELADO 2 s en
    # la aproximación orbital, donde la Tierra pasa a su velocidad real (0,4 px por fotograma a 1080: 4 px/s en la hoja de
    # 666 px, medido por correlación de fase) y a 64×36 eso son 0,013 px. Un fotograma repetido por el codificador es una
    # copia exacta (≤ 0,01 niveles); 0,1 px por fotograma de movimiento real ya da ≥ 0,035 (calibración en
    # scripts/qa/prueba-juez-entrega.py: deriva lenta sin repetidos y la misma a 10 fps estirada a 30).
    crudo = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(mp4), '-vf', f'scale={DUP_RES[0]}:{DUP_RES[1]},format=gray',
                            '-f', 'rawvideo', '-'], capture_output=True, check=True).stdout
    fr8 = np.frombuffer(crudo, np.uint8).reshape(-1, DUP_RES[1], DUP_RES[0])
    fr = fr8[:, ::5, ::5].astype(np.float32)  # 64×36 para los negros (como siempre)
    if len(fr8) > 2:
        d = np.array([np.abs(fr8[i + 1].astype(np.int16) - fr8[i]).mean() for i in range(len(fr8) - 1)])
        dup = d < DUP_DIF
        frac = float(dup.mean())
        racha, mejor, t_mejor = 0, 0, 0
        for i, x in enumerate(dup):
            racha = racha + 1 if x else 0
            if racha > mejor:
                mejor, t_mejor = racha, (i + 1) / fps
        fila('Fotogramas repetidos', f'{frac * 100:.0f} %', '≤ 10 %', frac <= 0.10)
        if frac > 0.10:
            hz.append(('alta', 'DUPLICADOS', 0.0, f'{frac * 100:.0f} % de fotogramas repetidos: render a menos fps estirado (se ve a saltos)'))
        fila('Mayor congelado', f'{mejor / fps:.2f} s', '≤ 1 s', mejor / fps <= 1.0)
        if mejor / fps > 1.0:
            hz.append(('alta', 'CONGELADO', round(t_mejor - mejor / fps, 2), f'imagen congelada {mejor / fps:.1f} s seguidos'))
        neg = fr.mean(axis=(1, 2)) < 6
        neg[:2] = neg[-2:] = False
        if neg.sum() > fps * 0.2:
            t0 = float(np.argmax(neg)) / fps
            hz.append(('alta', 'NEGRO', round(t0, 2), f'{int(neg.sum())} fotogramas negros en medio del vídeo'))
        fila('Fotogramas negros (en medio)', str(int(neg.sum())), f'≤ {fps * 0.2:.0f}', neg.sum() <= fps * 0.2)
    return filas, hz


def leer_critico(carpeta):
    """Ejecuta el crítico (sin tocarlo) y devuelve sus hallazgos."""
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        critico_video.main(str(carpeta))
    hz = []
    for lin in (Path(carpeta) / 'informe.md').read_text(encoding='utf-8').splitlines():
        m = re.match(r'\| ([\d.]+) \| (alta|media) \| ([\w-]+) \| (.*) \|$', lin)
        if m:
            hz.append((m.group(2), m.group(3), float(m.group(1)), m.group(4)))
    cab = (Path(carpeta) / 'informe.md').read_text(encoding='utf-8').splitlines()[2]
    return hz, cab


def juzgar_carpeta(carpeta):
    d = Path(carpeta)
    meta = json.loads((d / 'fotos.json').read_text(encoding='utf-8'))
    fotos = meta['fotos']
    hz, cab = leer_critico(d)
    # Cada género con su vara (22-12, execution/genero_estilo.py): AI Telly, las luces reventadas y el velo son medidas de
    # FOTO (un atlas sobre papel crema daba «tierra clara» frente a AI Telly y «velo» con el contraste de una carta impresa
    # real). Sin estilo conocido, foto: la vara de siempre.
    gen = genero_de(meta, d)
    meta['_genero'], meta['_estilo'], meta['_sin_juzgar'] = gen, estilo_de(meta, d), []
    bd = bandas()
    porreg = {'tierra': [], 'espacio': []}
    peq, quem, carta = [], [], []
    for f in fotos:
        im = Image.open(d / f['archivo']).convert('RGB')
        peq.append(np.asarray(im.convert('L').resize((96, 54)), dtype=np.float32) / 255)
        if gen == 'carta':
            carta.append(medir_contraste(im))
            continue
        m = medir_estilo(im.resize((640, int(round(640 * im.height / im.width)))))
        reg = registro(m)
        porreg[reg].append(m)
        quem.append(m['quemado'])
    filas = []
    if gen == 'carta':
        porreg = {}
    if gen == 'noche':
        meta['_avisos'] = ['noche: el juez no tiene aún un rango propio de vídeo nocturno (medir_noche.py mide teselas y '
                           'fotogramas sueltos contra la ISS); se juzga con la vara de foto, la más estricta']
    if gen == 'carta':
        bc, nref, provs = bandas_carta()
        lav = umbral_lavado_carta()
        for k in ('media', 'rango'):
            val = float(np.median([c[k] for c in carta]))
            lo, hi = bc[k]
            anc = hi - lo
            fuera = 0 if lo <= val <= hi else (lo - val if val < lo else val - hi)
            est = 'sí' if fuera == 0 else ('NO' if fuera > HOLGURA * anc else 'casi')
            nombre = 'luz media' if k == 'media' else 'contraste p98−p2'
            filas.append((f'carta · {nombre}', f'{val:.3f}', f'{lo:.2f}–{hi:.2f}', est, len(carta)))
            if est == 'NO':
                hz.append(('alta', 'REFERENTE', 0.0, f'carta: {nombre} mediano {val:.3f} fuera del rango de la cartografía real medida '
                           f'{lo:.2f}–{hi:.2f} ({nref} mapas de {", ".join(provs)})'))
            elif est == 'casi':
                hz.append(('media', 'REFERENTE', 0.0, f'carta: {nombre} mediano {val:.3f} en el borde del rango de la cartografía real {lo:.2f}–{hi:.2f}'))
        for i, (f, c) in enumerate(zip(fotos, carta)):
            if 0 < i < len(fotos) - 1 and c['rango'] < lav:
                hz.append(('alta', 'LAVADO', f['t'], f'carta lavada: p98−p2 {c["rango"]:.2f} < {lav} (la cartografía real más plana '
                           'con contenido da 0,13–0,14; scripts/qa/detectores.mjs rangoCarta)'))
        meta['_sin_juzgar'] += ['luces reventadas (el papel blanco de una carta es tinta plana, no una luz quemada)',
                                'VELO de foto (p95−p5 < 0,25: la cartografía real da desde 0,13; en su lugar, LAVADO de carta)',
                                'saturación frente a Caspian Report (solo 3 fotogramas medidos con otra herramienta: '
                                'referencias/caspian-report-ficha.md, no hay rango)',
                                'COLOR, QUEMADO y MAR del crítico, PUEBLO-CREMA y MAR-GRIS/MAR-TRAMA de juez_extra (medidas de foto aérea)',
                                'SUJETO por luz del crítico: en carta, ΔE a lo largo del trazo que anota el motor (SUJETO-CARTA)']
    for reg, ms in porreg.items():
        if len(ms) < 3:
            continue
        for k in METRICAS:
            val = float(np.median([m[k] for m in ms]))
            lo, hi = bd[reg][k]
            anc = hi - lo
            fuera = 0 if lo <= val <= hi else (lo - val if val < lo else val - hi)
            est = 'sí' if fuera == 0 else ('NO' if fuera > HOLGURA * anc else 'casi')
            filas.append((f'{reg} · {k}', f'{val:.3f}', f'{lo:.2f}–{hi:.2f}', est, len(ms)))
            if est == 'NO':
                hz.append(('alta', 'REFERENTE', 0.0, f'{reg}: {k} mediano {val:.3f} fuera del rango medido de AI Telly {lo:.2f}–{hi:.2f} '
                           f'({len(ms)} fotogramas)'))
            elif est == 'casi':
                hz.append(('media', 'REFERENTE', 0.0, f'{reg}: {k} mediano {val:.3f} en el borde del rango de AI Telly {lo:.2f}–{hi:.2f}'))
    if gen != 'carta':
        qm = float(np.median(quem))
        filas.append(('luces reventadas (lum > 0,97)', f'{qm * 100:.1f} %', f'≤ {QUEMADO_FRAC * 100:.0f} %', 'sí' if qm <= QUEMADO_FRAC else 'NO', len(quem)))
        if qm > QUEMADO_FRAC:
            hz.append(('alta', 'QUEMADO', 0.0, f'mediana de luces reventadas {qm * 100:.1f} % del cuadro (> {QUEMADO_FRAC * 100:.0f} %)'))
    # Negro y congelado a 1 fps.
    difs = [1.0] + [float(np.abs(peq[i] - peq[i - 1]).mean()) for i in range(1, len(peq))]
    racha = 0
    for i, f in enumerate(fotos):
        racha = racha + 1 if difs[i] < 0.002 else 0
        if racha + 1 == int(CONGELADO_S * meta['fps']) + 1:
            hz.append(('alta', 'CONGELADO', f['t'], f'imagen idéntica {CONGELADO_S} s seguidos'))
        if 0 < i < len(fotos) - 1 and peq[i].mean() < 0.03 and peq[i].std() < 0.02:
            hz.append(('alta', 'NEGRO', f['t'], 'fotograma negro en medio del vídeo'))
        # Velo: cuadro lavado sin contraste que no es negro (el relevo mapa → 3D de Necoclí → ISS salió así en t39:
        # p95−p5 0,18 frente a ≥ 0,38 en el resto; los referentes reales no bajan de ~0,3).
        if gen != 'carta' and 0 < i < len(fotos) - 1 and peq[i].mean() >= 0.03:
            ct = float(np.percentile(peq[i], 95) - np.percentile(peq[i], 5))
            if ct < VELO_CONTRASTE:
                hz.append(('alta', 'VELO', f['t'], f'cuadro lavado sin contraste (p95−p5 {ct:.2f} < {VELO_CONTRASTE}): velo gris/rosado, '
                           'no pasa por imagen real'))
    # Ritmo: tramo largo sin cambio visual ni texto nuevo.
    # Un contador que cambia («Distancia: 41 km» → «20 km») no es un texto nuevo: se comparan sin cifras.
    textos = [set(re.sub(r'[\d.,]+', '#', c['texto']) for c in f.get('cajas', [])) for f in fotos]
    ini = 0
    for i in range(1, len(fotos) + 1):
        corta = i == len(fotos) or difs[i] >= MUERTO_DIF or (textos[i] - textos[i - 1])
        if corta:
            largo = (fotos[i - 1]['t'] - fotos[ini]['t'])
            if largo >= MUERTO_S:
                hz.append(('media', 'RITMO', fotos[ini]['t'], f'{largo:.0f} s ({fotos[ini]["t"]:.0f}–{fotos[i - 1]["t"]:.0f}) sin cambio '
                           f'visual (dif. < {MUERTO_DIF}) ni texto nuevo: plano muerto (regla 11: ≥ 1 cambio cada 6 s)'))
            ini = i
    # Títulos quietos que saltan de sitio.
    k = 1080 / meta.get('anchoCajas', 1080)
    pos = {}
    for i, f in enumerate(fotos):
        for c in f.get('cajas', []):
            if c.get('tipo') == 'placa':  # las placas de telemetría siguen a su vehículo: moverse es lo correcto
                continue
            x0, y0, x1, y1 = c['caja']
            pos.setdefault(c['texto'], {})[i] = ((x0 + x1) / 2 * k, (y0 + y1) / 2 * k)
    for txt, serie in pos.items():
        idx = sorted(serie)
        for j in range(1, len(idx)):
            i0, i1 = idx[j - 1], idx[j]
            if i1 != i0 + 1:
                continue
            salto = float(np.hypot(*np.subtract(serie[i1], serie[i0])))
            antes = float(np.hypot(*np.subtract(serie[i0], serie[idx[j - 2]]))) if j >= 2 and idx[j - 2] == i0 - 1 else 0.0
            despues = float(np.hypot(*np.subtract(serie[idx[j + 1]], serie[i1]))) if j + 1 < len(idx) and idx[j + 1] == i1 + 1 else 0.0
            if salto > SALTO_TEXTO and antes <= QUIETO and despues <= QUIETO:
                hz.append(('alta', 'TEXTO-SALTO', fotos[i1]['t'], f'«{txt}» salta {salto:.0f} px de un segundo a otro estando quieto: el título '
                           'debe quedarse donde entra'))
    # Umbrales de otros agentes.
    hz += hallazgos_extra(d)
    return hz, filas, cab, meta


def hallazgos_extra(d, carpeta_extras=None):
    """Hallazgos de cada execution/juez_extra/*.py sobre la carpeta d. Un complemento que se cae no es un «sin hallazgos»
    (21-12: tierra_orbital.py se caía en el 16:9 del reel Necoclí → ISS con «argmax of an empty sequence» y el juez aprobaba
    sin haber mirado la Tierra orbital, porque la salida vacía se leía como «{}»): sin su JSON, hallazgo ALTO."""
    hz = []
    for extra in sorted(Path(carpeta_extras or (R / 'execution/juez_extra')).glob('*.py')):
        r = subprocess.run([sys.executable, str(extra), str(d)], capture_output=True, text=True)
        try:
            if r.returncode != 0 or not r.stdout.strip():
                raise json.JSONDecodeError('sin salida', r.stdout or '', 0)
            for x in json.loads(r.stdout).get('hallazgos', []):
                hz.append((x.get('gravedad', 'media'), x.get('tipo', extra.stem.upper()), float(x.get('t', 0)), x.get('texto', '')))
        except json.JSONDecodeError:
            hz.append(('alta', 'EXTRA', 0.0, f'{extra.name} no devolvió JSON (código {r.returncode}: {r.stderr.strip()[-160:]})'))
    return hz


def hoja(carpeta, meta, hz, salida):
    d = Path(carpeta)
    fotos = meta['fotos']
    W = 240
    H = round(W * meta['alto'] / meta['ancho'])
    cols = 8 if meta['ancho'] >= meta['alto'] else 12
    filas = (len(fotos) + cols - 1) // cols
    im = Image.new('RGB', (W * cols, (H + 14) * filas), (20, 20, 22))
    dr = ImageDraw.Draw(im)
    marca = {}
    for g, k, t, _ in hz:
        if t > 0 or k not in ('REFERENTE', 'MP4', 'AUDIO', 'COLOR', 'QUEMADO'):
            marca.setdefault(round(t), set()).add((g, k))
    for i, f in enumerate(fotos):
        x, y = (i % cols) * W, (i // cols) * (H + 14)
        im.paste(Image.open(d / f['archivo']).convert('RGB').resize((W, H)), (x, y))
        ms = marca.get(round(f['t']), set())
        if any(g == 'alta' for g, _ in ms):
            dr.rectangle([x, y, x + W - 1, y + H - 1], outline=(230, 40, 40), width=3)
        elif ms:
            dr.rectangle([x, y, x + W - 1, y + H - 1], outline=(240, 180, 0), width=2)
        dr.text((x + 4, y + H + 1), f"{f['t']:.0f}s {' '.join(sorted(k for _, k in ms))}", fill=(255, 120, 120) if ms else (200, 200, 200))
    im.save(salida / 'hoja.jpg', quality=85)


def hojas_grandes(carpeta, meta, salida, por_fila=3, por_hoja=9):
    """Hojas para mirar con Read como director de fotografía: 3 por fila a 672 px, con el segundo en cada fotograma."""
    d = Path(carpeta)
    fotos = meta['fotos']
    for k in range(0, len(fotos), por_hoja):
        grupo = fotos[k:k + por_hoja]
        ims = [Image.open(d / f['archivo']).convert('RGB') for f in grupo]
        w, h = ims[0].size
        filas = (len(ims) + por_fila - 1) // por_fila
        hoja = Image.new('RGB', (por_fila * w, filas * (h + 16)), (15, 15, 15))
        dr = ImageDraw.Draw(hoja)
        for i, (f, im) in enumerate(zip(grupo, ims)):
            x, y = (i % por_fila) * w, (i // por_fila) * (h + 16)
            hoja.paste(im, (x, y + 16))
            dr.text((x + 4, y + 2), f"t = {f['t']:.0f} s", fill=(255, 255, 0))
        hoja.save(salida / f'mirar-{k // por_hoja:02d}.jpg', quality=88)


def main(argv):
    op = lambda k: argv[argv.index(k) + 1] if k in argv else None
    mp4, proyecto, sonda_js = op('--mp4'), op('--proyecto'), op('--sonda')
    pos = [a for i, a in enumerate(argv) if not a.startswith('--') and (i == 0 or not argv[i - 1].startswith('--'))]
    carpeta = Path(pos[0]) if pos else None
    salida = Path(op('--salida') or (carpeta / 'juez' if carpeta else Path('.tmp/juez')))
    salida.mkdir(parents=True, exist_ok=True)
    if carpeta is None and sonda_js:
        filas_mp4, hz = juzgar_mp4(None, proyecto, sonda(j=json.loads(Path(sonda_js).read_text(encoding='utf-8-sig'))))
        altos = [h for h in hz if h[0] == 'alta']
        lin = [f'# Juez de entrega · sonda {Path(sonda_js).name}', '', '**' + ('APROBADO' if not altos else 'RECHAZADO') + '** (solo la '
               'especificación del MP4 del PC; la imagen se juzga con la hoja)', '', '| Medida | Valor | Objetivo | Cumple |', '|---|---|---|---|']
        lin += [f'| {a} | {b} | {c} | {e} |' for a, b, c, e in filas_mp4] + [''] + [f'- [{g}] {k}: {t}' for g, k, _, t in hz]
        (salida / 'ficha.md').write_text('\n'.join(lin) + '\n', encoding='utf-8')
        print('\n'.join(lin))
        return 1 if altos else 0
    if carpeta is None:
        if not mp4:
            print(__doc__)
            return 2
        carpeta = salida / 'fotogramas'
        shutil.rmtree(carpeta, ignore_errors=True)
        de_mp4(mp4, carpeta, leer_cajas(op('--cajas')), proyecto)
    if not (carpeta / 'fotos.json').exists():
        print(f'juez: falta {carpeta}/fotos.json (carpeta de scripts/qa/critico-video.mjs)')
        return 2
    hz, filas, cab, meta = juzgar_carpeta(carpeta)
    if meta.get('cajasMotor') is False:
        hz.append(('media', 'SIN-CAJAS', 0.0, 'el MP4 se juzga sin las cajas del motor (textos y sujetos 3D): ESCALA, TEXTO y QUEMADO '
                   'pueden dar falsos altos (vapor, placas); pasa --cajas <Revisión>/informe.json de un render con cajas'))
    filas_mp4 = []
    if mp4:
        filas_mp4, h2 = juzgar_mp4(mp4, proyecto or (meta['proyecto'] if str(meta['proyecto']).endswith('.json') and Path(meta['proyecto']).exists() else None))
        hz += h2
    altos = [h for h in hz if h[0] == 'alta']
    veredicto = 'APROBADO' if not altos else 'RECHAZADO'
    tipos = sorted({k for g, k, _, _ in altos})
    lin = [f'# Juez de entrega · {Path(str(meta["proyecto"])).name}', '',
           f'**{veredicto}**' + (f': {len(altos)} hallazgos altos ({", ".join(tipos)})' if altos else ' (sin hallazgos altos)') +
           f' · {len(hz) - len(altos)} medios', '', f'Crítico: {cab}', '']
    if filas_mp4:
        lin += ['## Entrega (MP4)', '', '| Medida | Valor | Objetivo | Cumple |', '|---|---|---|---|']
        lin += [f'| {a} | {b} | {c} | {e} |' for a, b, c, e in filas_mp4] + ['']
    gen = meta.get('_genero', 'foto')
    titulo = {'foto': 'AI Telly · us-space-force, p25–p75',
              'carta': 'cartografía real de scripts/qa/calibracion-lavado.json, p25–p75 de cada proveedor',
              'noche': 'AI Telly · us-space-force, p25–p75 (vara de foto: la noche no tiene rango propio)'}[gen]
    lin += [f'Estilo del mapa: `{meta.get("_estilo") or "desconocido"}` → género **{gen}** (execution/genero_estilo.py).', '']
    lin += [f'## Imagen frente a los referentes medidos ({titulo})', '',
            '| Registro · medida | Mediana | Referente | Cumple | Fotogramas |', '|---|---|---|---|---|']
    lin += [f'| {a} | {b} | {c} | {e} | {n} |' for a, b, c, e, n in filas] + ['']
    lin += [f'Aviso: {x}' for x in meta.get('_avisos', [])] + ([''] if meta.get('_avisos') else [])
    if meta.get('_sin_juzgar'):
        lin += ['Sin juzgar en este género (no hay referente medido o la medida es de otro género):', '']
        lin += [f'- {x}' for x in meta['_sin_juzgar']] + ['']
    lin += ['## Hallazgos', '', '| t (s) | Gravedad | Tipo | Hallazgo |', '|---|---|---|---|']
    lin += [f'| {t:.1f} | {g} | {k} | {txt} |' for g, k, t, txt in sorted(hz, key=lambda h: (h[0] != 'alta', h[2]))]
    lin += ['', f'Hoja de fotogramas: `{salida / "hoja.jpg"}` (rojo = alto, ámbar = medio); para mirar con Read: `{salida}/mirar-NN.jpg` (9 por hoja).',
            '', 'Recuerda: un APROBADO del juez no basta (regla 10). Mira la hoja con Read contra el referente real.']
    (salida / 'ficha.md').write_text('\n'.join(lin) + '\n', encoding='utf-8')
    hoja(carpeta, meta, hz, salida)
    hojas_grandes(carpeta, meta, salida)
    print('\n'.join(lin[:3]))
    for g, k, t, txt in sorted(hz, key=lambda h: (h[0] != 'alta', h[2]))[:30]:
        print(f'  [{g}] {k} t={t:.1f}: {txt}')
    print(f'Ficha: {salida / "ficha.md"} · hoja: {salida / "hoja.jpg"}')
    print(f'Juez de entrega: {veredicto}')
    return 0 if veredicto == 'APROBADO' else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
