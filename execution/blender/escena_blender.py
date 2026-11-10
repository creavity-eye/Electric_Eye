"""Render cine (Blender) · constructor de escena (se ejecuta DENTRO de Blender 4.2+ / 5.x o con `import bpy`).

  blender -b -P escena_blender.py -- <paquete> [--muestras 256] [--cpu] [--tiempos 4,12] [--escala 100]
                                     [--salida <carpeta>] [--sin-nubes] [--sin-volumen] [--guardar-blend]

<paquete> es la carpeta que genera execution/blender/exportar_escena.py (escena.json + terreno/).
Construye: terreno 3D real con foto Sentinel-2 y detalle procedimental, océano con color real, oleaje y espuma de costa,
cielo físico (Nishita / dispersión múltiple) con el sol real del lugar y la hora, bruma de altura volumétrica
(perspectiva aérea), cúmulos volumétricos que proyectan sombra, Starship + torre + mesa de lanzamiento con PBR y suciedad,
llama y nube de vapor volumétricas que iluminan el entorno, cámara con lente, foco y motion blur 180°, y etalonaje
(AgX + dos temperaturas + viñeta suave). Salida: <salida>/fNNNNN.png (y escena.blend con --guardar-blend).
"""
import json, math, os, sys, time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

R_TIERRA = 6371008.8


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    o = {'paquete': None, 'muestras': 256, 'cpu': False, 'tiempos': None, 'escala': 100, 'salida': None,
         'nubes': True, 'volumen': True, 'blend': False, 'hilos': 0, 'perfil': 'final', 'informe': None, 'bruma_vol': False, 'solo': False, 'arboles': 120000}
    i = 0
    while i < len(a):
        k = a[i]
        if k == '--muestras': o['muestras'] = int(a[i + 1]); i += 1
        elif k == '--cpu': o['cpu'] = True
        elif k == '--tiempos': o['tiempos'] = [float(t) for t in a[i + 1].split(',')]; i += 1
        elif k == '--escala': o['escala'] = int(a[i + 1]); i += 1
        elif k == '--salida': o['salida'] = a[i + 1]; i += 1
        elif k == '--hilos': o['hilos'] = int(a[i + 1]); i += 1
        elif k == '--perfil': o['perfil'] = a[i + 1]; i += 1
        elif k == '--informe': o['informe'] = a[i + 1]; i += 1
        elif k == '--bruma-volumetrica': o['bruma_vol'] = True
        elif k == '--sin-nubes': o['nubes'] = False
        elif k == '--arboles': o['arboles'] = int(a[i + 1]); i += 1
        elif k == '--sin-volumen': o['volumen'] = False
        elif k == '--guardar-blend': o['blend'] = True
        elif k == '--solo-construir': o['solo'] = True
        elif not k.startswith('--') and o['paquete'] is None: o['paquete'] = k
        i += 1
    if not o['paquete']:
        o['paquete'] = str(Path(__file__).resolve().parent)
    return o


OPC = args()
PAQ = Path(OPC['paquete']).resolve()
E = json.loads((PAQ / 'escena.json').read_text(encoding='utf-8'))
SALIDA = Path(OPC['salida']) if OPC['salida'] else PAQ / 'render'
SALIDA.mkdir(parents=True, exist_ok=True)

# ------------------------------------------------------------------ utilidades de nodos

def mat_nuevo(nombre):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    return m, nt


def nodo(nt, tipo, **kw):
    n = nt.nodes.new(tipo)
    for k, v in kw.items():
        if k.startswith('i_'):
            ent = k[2:].replace('_', ' ')
            n.inputs[ent].default_value = v
        else:
            setattr(n, k, v)
    return n


def un(nt, a, sa, b, sb):
    nt.links.new(a.outputs[sa], b.inputs[sb])


def entrada(n, *nombres):
    for nm in nombres:
        if nm in n.inputs:
            return n.inputs[nm]
    raise KeyError(nombres)


def principled(nt, base=None, metal=0.0, rough=0.5, **extra):
    p = nt.nodes.new('ShaderNodeBsdfPrincipled')
    if base is not None:
        p.inputs['Base Color'].default_value = (*base, 1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    for k, v in extra.items():
        entrada(p, k).default_value = v
    return p


def salida_mat(nt, superficie=None, volumen=None):
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    if superficie is not None:
        nt.links.new(superficie.outputs[0], o.inputs['Surface'])
    if volumen is not None:
        nt.links.new(volumen.outputs[0], o.inputs['Volume'])
    return o


def ruido(nt, escala, detalle=6.0, coord='Object', rug=0.6):
    tc = nt.nodes.new('ShaderNodeTexCoord')
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = escala
    nz.inputs['Detail'].default_value = detalle
    nz.inputs['Roughness'].default_value = rug
    nt.links.new(tc.outputs[coord], nz.inputs['Vector'])
    return nz


def objeto(nombre, malla, mat=None, coleccion=None):
    ob = bpy.data.objects.new(nombre, malla)
    (coleccion or bpy.context.scene.collection).objects.link(ob)
    if mat:
        ob.data.materials.append(mat)
    return ob


def malla_primitiva(op, **kw):
    getattr(bpy.ops.mesh, op)(**kw)
    ob = bpy.context.active_object
    return ob

# ------------------------------------------------------------------ escena, render y GPU

bpy.ops.wm.read_factory_settings(use_empty=True)
esc = bpy.context.scene
esc.render.engine = 'CYCLES'
cy = esc.cycles
cy.samples = OPC['muestras']
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.02
cy.use_denoising = True
try:
    cy.denoiser = 'OPENIMAGEDENOISE'
except Exception:
    pass
cy.max_bounces = 8
cy.volume_bounces = 1
cy.transparent_max_bounces = 16
try:
    cy.volume_max_steps = 256
    cy.volume_step_rate = 4.0
except Exception:
    pass
esc.render.resolution_x = E['ancho']
esc.render.resolution_y = E['alto']
esc.render.resolution_percentage = OPC['escala']
esc.render.fps = E['fps']
esc.render.film_transparent = False
esc.render.image_settings.file_format = 'PNG'
esc.render.image_settings.color_depth = '8'
if OPC['hilos']:
    esc.render.threads_mode = 'FIXED'
    esc.render.threads = OPC['hilos']
# AgX (Blender 4+): la curva fílmica que conserva el color en las altas luces (la llama, el cielo junto al sol)
vs = esc.view_settings
for vt in ('AgX', 'Filmic'):
    try:
        vs.view_transform = vt
        break
    except TypeError:
        continue
for look in ('AgX - Medium High Contrast', 'Medium High Contrast', 'AgX - Base Contrast', 'None'):
    try:
        vs.look = look
        break
    except TypeError:
        continue
vs.exposure = 0.6

dispositivo = 'CPU'
if not OPC['cpu']:
    try:
        pref = bpy.context.preferences.addons['cycles'].preferences
        for tipo in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI', 'METAL'):
            try:
                pref.compute_device_type = tipo
            except TypeError:
                continue
            pref.get_devices()
            gpus = [d for d in pref.devices if d.type == tipo]
            if gpus:
                for d in pref.devices:
                    d.use = d.type == tipo
                cy.device = 'GPU'
                dispositivo = tipo
                if tipo == 'OPTIX':
                    try:
                        cy.denoiser = 'OPTIX'
                    except Exception:
                        pass
                break
    except Exception as err:  # noqa: BLE001
        print('GPU no disponible:', err)
# Perfiles: «final» (por defecto) y «borrador» = EEVEE Next (GPU, rasterizado + trazado de rayos de pantalla: ≤3 s/fotograma
# 1080p en una RTX 4050); «heroe» = Cycles (trazado completo, planos cortos). Mismo cielo, sol, materiales y cámara.
EEVEE = OPC['perfil'] in ('final', 'borrador')
if EEVEE:
    for motor in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE'):
        try:
            esc.render.engine = motor
            break
        except TypeError:
            continue
    ee = esc.eevee
    borr = OPC['perfil'] == 'borrador'
    for k, v in (('taa_render_samples', 16 if borr else 64), ('use_shadows', True), ('shadow_ray_count', 1 if borr else 2),
                 ('shadow_step_count', 6 if borr else 12), ('shadow_resolution_scale', 0.5 if borr else 1.0),
                 ('use_raytracing', not borr), ('ray_tracing_method', 'SCREEN'),
                 ('use_fast_gi', True), ('fast_gi_method', 'GLOBAL_ILLUMINATION'), ('fast_gi_distance', 30.0),
                 ('horizon_quality', 0.5), ('volumetric_tile_size', '16' if borr else '8'), ('volumetric_samples', 32 if borr else 64),
                 ('volumetric_start', 5.0), ('volumetric_end', 160000.0), ('use_volumetric_shadows', not borr),
                 ('volumetric_shadow_samples', 8), ('use_gtao', True), ('gtao_distance', 4.0), ('use_soft_shadows', True),
                 ('motion_blur_steps', 1)):
        if hasattr(ee, k):
            try:
                setattr(ee, k, v)
            except Exception:
                pass
print(f'[render-cine] perfil {OPC["perfil"]} · motor {esc.render.engine}')
print(f'[render-cine] dispositivo: {dispositivo} · muestras {cy.samples} · {E["ancho"]}x{E["alto"]} @ {OPC["escala"]} %')

# ------------------------------------------------------------------ sol y cielo

SOL_EL = math.radians(E['sol']['elevacion'])
SOL_AZ = math.radians(E['sol']['azimut'])
DIR_SOL = Vector((math.sin(SOL_AZ) * math.cos(SOL_EL), math.cos(SOL_AZ) * math.cos(SOL_EL), math.sin(SOL_EL)))


def temperatura_sol(el_deg):
    """Kelvin aparente del disco solar según elevación (masa de aire): 12° ≈ 3900 K, 30° ≈ 5000 K."""
    return max(2200.0, min(5600.0, 2200 + 170 * max(0.0, el_deg) - 2.0 * max(0.0, el_deg) ** 2 + 0.0 * el_deg))


def kelvin_rgb(k):
    t = k / 100
    r = 255 if t <= 66 else 329.698727446 * (t - 60) ** -0.1332047592
    g = 99.4708025861 * math.log(t) - 161.1195681661 if t <= 66 else 288.1221695283 * (t - 60) ** -0.0755148492
    b = 255 if t >= 66 else (0 if t <= 19 else 138.5177312231 * math.log(t - 10) - 305.0447927307)
    return tuple(max(0.0, min(1.0, c / 255)) ** 2.2 for c in (r, g, b))


mundo = bpy.data.worlds.new('Cielo')
esc.world = mundo
mundo.use_nodes = True
wn = mundo.node_tree
for n in list(wn.nodes):
    wn.nodes.remove(n)
cielo = wn.nodes.new('ShaderNodeTexSky')
for tipo in ('MULTIPLE_SCATTERING', 'NISHITA', 'SINGLE_SCATTERING'):
    try:
        cielo.sky_type = tipo
        break
    except TypeError:
        continue
cielo.sun_disc = False  # el disco lo da la lámpara (sombras nítidas y sin ruido)
cielo.sun_elevation = SOL_EL
# El cielo de Blender mide sun_rotation desde +X en sentido antihorario: azimut (desde el norte, horario) → π/2 − az.
cielo.sun_rotation = (math.pi / 2 - SOL_AZ) % (2 * math.pi)
# bruma tropical costera (Caribe): más aerosol que el estándar (4.x: dust_density; 5.x: aerosol_density)
for k, v in (('altitude', 0.0), ('air_density', 1.0), ('dust_density', 3.0), ('aerosol_density', 3.0), ('ozone_density', 1.0)):
    if hasattr(cielo, k):
        setattr(cielo, k, v)
fondo = wn.nodes.new('ShaderNodeBackground')
fondo.inputs['Strength'].default_value = 0.16
wn.links.new(cielo.outputs['Color'], fondo.inputs['Color'])
osal = wn.nodes.new('ShaderNodeOutputWorld')
wn.links.new(fondo.outputs[0], osal.inputs['Surface'])

sol_l = bpy.data.lights.new('Sol', 'SUN')
sol_l.energy = 13.0
if hasattr(sol_l, 'shadow_cascade_max_distance'):
    sol_l.shadow_cascade_max_distance = 4000.0
sol_l.angle = math.radians(0.53)
sol_l.color = kelvin_rgb(temperatura_sol(E['sol']['elevacion']))
sol_o = bpy.data.objects.new('Sol', sol_l)
esc.collection.objects.link(sol_o)
sol_o.rotation_euler = (-DIR_SOL).to_track_quat('-Z', 'Y').to_euler()

# ------------------------------------------------------------------ terreno

def altura_en(parche, h, x, y):
    cx, cy0 = parche['centro']
    r = parche['radio']
    n = h.shape[0]
    u = (x - (cx - r)) / (2 * r) * (n - 1)
    v = ((cy0 + r) - y) / (2 * r) * (n - 1)
    i, j = int(round(min(n - 1, max(0, v)))), int(round(min(n - 1, max(0, u))))
    return float(h[i, j])


def malla_terreno(p):
    h = np.load(PAQ / 'terreno' / f'{p["nombre"]}.npy').astype(np.float64)
    n = h.shape[0]
    r, (cx, cy0) = p['radio'], p['centro']
    xs = np.linspace(cx - r, cx + r, n)
    ys = np.linspace(cy0 + r, cy0 - r, n)
    gx, gy = np.meshgrid(xs, ys)
    z = h.copy()
    z[h <= 0.3] = np.minimum(h[h <= 0.3], -3.0) - 2.0
    z[h > 0.3] = np.maximum(z[h > 0.3], 1.2)  # la tierra siempre por encima de la lámina (sin z-fighting en EEVEE)  # el fondo marino bajo la lámina de agua
    z += -(gx ** 2 + gy ** 2) / (2 * R_TIERRA)
    co = np.stack([gx, gy, z], -1).reshape(-1, 3).astype(np.float32)
    me = bpy.data.meshes.new(p['nombre'])
    me.vertices.add(n * n)
    me.vertices.foreach_set('co', co.ravel())
    ii, jj = np.meshgrid(np.arange(n - 1), np.arange(n - 1))
    a = (jj * n + ii).ravel()
    quads = np.stack([a, a + n, a + n + 1, a + 1], -1).astype(np.int32)
    nq = quads.shape[0]
    me.loops.add(nq * 4)
    me.polygons.add(nq)
    me.loops.foreach_set('vertex_index', quads.ravel())
    me.polygons.foreach_set('loop_start', np.arange(0, nq * 4, 4, dtype=np.int32))
    try:
        me.polygons.foreach_set('loop_total', np.full(nq, 4, np.int32))
    except Exception:
        pass
    uv = me.uv_layers.new(name='UV')
    vi = quads.ravel()
    uvs = np.stack([(vi % n) / (n - 1), 1 - (vi // n) / (n - 1)], -1).astype(np.float32)
    uv.data.foreach_set('uv', uvs.ravel())
    me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.ones(nq, bool))
    me.validate()
    return me, h


def mat_terreno(p, borde_fundido):
    m, nt = mat_nuevo(f'Terreno {p["nombre"]}')
    img = bpy.data.images.load(str(PAQ / 'terreno' / f'{p["nombre"]}.jpg'))
    uvn = nt.nodes.new('ShaderNodeUVMap')
    tx = nodo(nt, 'ShaderNodeTexImage', image=img, interpolation='Cubic', extension='EXTEND')
    un(nt, uvn, 0, tx, 'Vector')
    # Etalonaje de la foto: Sentinel-2 cloudless es un mosaico «sin sombras» (luz cenital media): más contraste local y
    # algo menos de saturación, para que el sol de la escena haga el modelado.
    bc = nodo(nt, 'ShaderNodeGamma', i_Gamma=1.08)  # (Brillo/Contraste es lineal: hundía el bosque a negro)
    un(nt, tx, 'Color', bc, 'Color')
    hs = nodo(nt, 'ShaderNodeHueSaturation', i_Saturation=1.0, i_Value=1.5)
    un(nt, bc, 0, hs, 'Color')
    # Detalle procedimental (macro y micro): variación de color a 40 m y a 3 m, para que de cerca no se vea el píxel de 10 m
    macro = ruido(nt, 1 / 90.0, 8.0)
    micro = ruido(nt, 1 / 3.0, 10.0, rug=0.7)
    mz = nodo(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='OVERLAY')
    entrada(mz, 'Factor', 'Fac').default_value = 0.08
    un(nt, hs, 0, mz, 6)
    un(nt, macro, 'Fac', mz, 7)
    mz2 = nodo(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='OVERLAY')
    entrada(mz2, 'Factor', 'Fac').default_value = 0.14
    un(nt, mz, 2, mz2, 6)
    un(nt, micro, 'Fac', mz2, 7)
    pr = principled(nt, rough=0.9)
    un(nt, mz2, 2, pr, 'Base Color')
    # relieve fino (hierba, surcos, piedras) por ruido + luminancia de la foto
    bump = nodo(nt, 'ShaderNodeBump', i_Strength=0.35, i_Distance=1.0)
    un(nt, micro, 'Fac', bump, 'Height')
    un(nt, bump, 'Normal', pr, 'Normal')
    final = perspectiva_aerea(nt, pr)
    if borde_fundido:
        # el parche de detalle se funde con el amplio en el 8 % del borde
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        un(nt, uvn, 0, sep, 0)
        mins = []
        for comp in ('X', 'Y'):
            a = nodo(nt, 'ShaderNodeMath', operation='MINIMUM')
            b = nodo(nt, 'ShaderNodeMath', operation='SUBTRACT', i_Value=1.0)
            nt.links.new(sep.outputs[comp], b.inputs[1])
            nt.links.new(sep.outputs[comp], a.inputs[0])
            nt.links.new(b.outputs[0], a.inputs[1])
            mins.append(a)
        mm = nodo(nt, 'ShaderNodeMath', operation='MINIMUM')
        un(nt, mins[0], 0, mm, 0)
        un(nt, mins[1], 0, mm, 1)
        mr = nodo(nt, 'ShaderNodeMapRange')
        mr.inputs['From Min'].default_value = 0.0
        mr.inputs['From Max'].default_value = 0.08
        un(nt, mm, 0, mr, 'Value')
        tr = nt.nodes.new('ShaderNodeBsdfTransparent')
        mx = nt.nodes.new('ShaderNodeMixShader')
        un(nt, mr, 'Result', mx, 'Fac')
        un(nt, tr, 0, mx, 1)
        un(nt, final, 0, mx, 2)
        final = mx
    salida_mat(nt, final)
    return m


def perspectiva_aerea(nt, shader, distancia=70000.0, tope=0.75):
    """Perspectiva aérea barata (Cycles y EEVEE): mezcla la superficie con el color de la bruma según la distancia a la
    cámara, 1 − exp(−d/L). Contraste a 5 km ≈ 88 % del de primer plano y ≈ 30 % a 45 km (regla 8 del estilo)."""
    cd = nt.nodes.new('ShaderNodeCameraData')
    k = nodo(nt, 'ShaderNodeMath', operation='MULTIPLY')
    k.inputs[1].default_value = -1.0 / distancia
    un(nt, cd, 'View Distance', k, 0)
    ex = nodo(nt, 'ShaderNodeMath', operation='EXPONENT')
    un(nt, k, 0, ex, 0)
    f = nodo(nt, 'ShaderNodeMath', operation='MULTIPLY_ADD')
    un(nt, ex, 0, f, 0)
    f.inputs[1].default_value = -tope
    f.inputs[2].default_value = tope
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*BRUMA, 1)
    em.inputs['Strength'].default_value = 1.0
    mx = nt.nodes.new('ShaderNodeMixShader')
    un(nt, f, 0, mx, 'Fac')
    un(nt, shader, 0, mx, 1)
    un(nt, em, 0, mx, 2)
    return mx


# color de la bruma: horizonte iluminado por un sol bajo (más cálido hacia el sol) — ajustado a ojo contra el cielo físico
_t = max(0.0, min(1.0, (25 - E['sol']['elevacion']) / 20))
BRUMA = (0.62 + 0.16 * _t, 0.56 + 0.04 * _t, 0.50 - 0.10 * _t)

ALTURAS = {}
for p in E['terreno']:
    me, h = malla_terreno(p)
    detalle = p['nombre'] != 'amplio'
    ob = objeto(f'Terreno {p["nombre"]}', me, mat_terreno(p, detalle))
    if detalle:
        ob.location.z = 0.6 if p['nombre'] == 'detalle' else 0.3
    ALTURAS[p['nombre']] = (p, h)

pd, hd = ALTURAS.get('detalle', ALTURAS['amplio'])
SUELO = max(2.0, altura_en(pd, hd, 0, 0)) + (0.6 if 'detalle' in ALTURAS else 0)

# ------------------------------------------------------------------ vegetación instanciada (bosque tropical real)
# La foto de 10 m no da detalle a 500 m de cámara: donde Sentinel-2 ve bosque (verde oscuro), se plantan copas 3D
# (8–22 m, instancias: memoria ≈ 1 malla) que dan textura, volumen y sombras largas. Fuera del radio, la foto basta.

def bosque(n_max, radio=3500.0, despeje=230.0):
    if 'detalle' not in ALTURAS or n_max <= 0:
        return
    p, h = ALTURAS['detalle']
    img = bpy.data.images.load(str(PAQ / 'terreno' / 'detalle.jpg'))
    w, hh = img.size
    px = np.array(img.pixels[:], np.float32).reshape(hh, w, 4)[::-1, :, :3]  # fila 0 = norte
    bpy.data.images.remove(img)
    rng = np.random.default_rng(11)
    r = p['radio']
    cand = rng.uniform(-radio, radio, (n_max * 4, 2))
    cand = cand[np.hypot(cand[:, 0], cand[:, 1]) < radio]
    cand = cand[np.hypot(cand[:, 0] + 10, cand[:, 1]) > despeje]  # la explanada y la torre, despejadas
    u = ((cand[:, 0] + r) / (2 * r) * (w - 1)).astype(int)
    v = ((r - cand[:, 1]) / (2 * r) * (hh - 1)).astype(int)
    c = px[v, u]
    verde = (c[:, 1] > c[:, 0] * 1.05) & (c[:, 1] > c[:, 2] * 1.1) & (c.sum(1) < 0.9)
    n = h.shape[0]
    hu = ((cand[:, 0] + r) / (2 * r) * (n - 1)).astype(int)
    hv = ((r - cand[:, 1]) / (2 * r) * (n - 1)).astype(int)
    alt = h[hv, hu]
    sel = verde & (alt > 1.5)
    pts = cand[sel][:n_max]
    z = alt[sel][:n_max] + 0.6 - (pts[:, 0] ** 2 + pts[:, 1] ** 2) / (2 * R_TIERRA)
    me = bpy.data.meshes.new('Puntos bosque')
    me.vertices.add(len(pts))
    me.vertices.foreach_set('co', np.c_[pts, z].astype(np.float32).ravel())
    puntos = objeto('Bosque', me)
    # copa: icosfera aplastada e irregular + tronco
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.0)
    copa = bpy.context.active_object
    copa.name = 'Árbol'
    for vv in copa.data.vertices:
        k = 1 + 0.18 * math.sin(vv.co.x * 7.1 + vv.co.y * 3.3) * math.cos(vv.co.z * 5.7)
        vv.co = Vector((vv.co.x * k, vv.co.y * k, vv.co.z * 0.62 * k + 1.15))
    m, nt = mat_nuevo('Copa tropical')
    oi = nt.nodes.new('ShaderNodeObjectInfo')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (0.020, 0.045, 0.012, 1)
    ramp.color_ramp.elements[1].color = (0.075, 0.105, 0.030, 1)
    un(nt, oi, 'Random', ramp, 'Fac')
    hojas = ruido(nt, 1.6, 6.0)
    mz = nodo(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY')
    mz.inputs['Factor'].default_value = 0.5
    un(nt, ramp, 'Color', mz, 6)
    un(nt, hojas, 'Color', mz, 7)
    pr = principled(nt, rough=0.75)
    un(nt, mz, 2, pr, 'Base Color')
    entrada(pr, 'Subsurface Weight').default_value = 0.0
    b = nodo(nt, 'ShaderNodeBump', i_Strength=0.9)
    un(nt, hojas, 'Fac', b, 'Height')
    un(nt, b, 'Normal', pr, 'Normal')
    salida_mat(nt, perspectiva_aerea(nt, pr))
    copa.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    # instancias con escala y giro aleatorios (Geometry Nodes)
    gn = bpy.data.node_groups.new('Plantar', 'GeometryNodeTree')
    gn.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    gn.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    gi = gn.nodes.new('NodeGroupInput')
    go = gn.nodes.new('NodeGroupOutput')
    iop = gn.nodes.new('GeometryNodeInstanceOnPoints')
    oinf = gn.nodes.new('GeometryNodeObjectInfo')
    oinf.inputs['Object'].default_value = copa
    esc_r = gn.nodes.new('FunctionNodeRandomValue')
    esc_r.data_type = 'FLOAT'
    flt = [i for i in esc_r.inputs if i.type == 'VALUE' and i.name in ('Min', 'Max')]
    flt[0].default_value = 4.0   # radio de copa 4–11 m
    flt[1].default_value = 11.0
    sal_f = next(o for o in esc_r.outputs if o.type == 'VALUE')
    rot_r = gn.nodes.new('FunctionNodeRandomValue')
    rot_r.data_type = 'FLOAT_VECTOR'
    next(i for i in rot_r.inputs if i.type == 'VECTOR' and i.name == 'Max').default_value = (0.0, 0.0, 6.283)
    gn.links.new(gi.outputs[0], iop.inputs['Points'])
    gn.links.new(oinf.outputs['Geometry'], iop.inputs['Instance'])
    gn.links.new(sal_f, iop.inputs['Scale'])
    gn.links.new(next(o for o in rot_r.outputs if o.type == 'VECTOR'), iop.inputs['Rotation'])
    gn.links.new(iop.outputs[0], go.inputs[0])
    mod = puntos.modifiers.new('Plantar', 'NODES')
    mod.node_group = gn
    copa.hide_render = True
    copa.location = (0, 0, -5000)
    print(f'[render-cine] bosque: {len(pts)} árboles instanciados')


bosque(OPC['arboles'])

# ------------------------------------------------------------------ océano

pa, ha = ALTURAS['amplio']
m_mar, nt = mat_nuevo('Océano')
tc = nt.nodes.new('ShaderNodeTexCoord')
mp = nodo(nt, 'ShaderNodeMapping')
mp.inputs['Location'].default_value = (0.5, 0.5, 0)
mp.inputs['Scale'].default_value = (1 / (2 * pa['radio']), 1 / (2 * pa['radio']), 1)
un(nt, tc, 'Object', mp, 'Vector')
foto_mar = nodo(nt, 'ShaderNodeTexImage', image=bpy.data.images.load(str(PAQ / 'terreno' / 'amplio.jpg')), extension='EXTEND')
agua = nodo(nt, 'ShaderNodeTexImage', image=bpy.data.images.load(str(PAQ / 'terreno' / 'amplio-agua.png')), extension='CLIP')
agua.image.colorspace_settings.name = 'Non-Color'
un(nt, mp, 0, foto_mar, 'Vector')
un(nt, mp, 0, agua, 'Vector')
sep_agua = nt.nodes.new('ShaderNodeSeparateColor')
un(nt, agua, 'Color', sep_agua, 'Color')
# color del agua: el de Sentinel-2 (sedimentos del Atrato, someros turquesa) oscurecido; mar abierto fuera del parche
hs_mar = nodo(nt, 'ShaderNodeHueSaturation', i_Saturation=1.05, i_Value=0.75)
un(nt, foto_mar, 'Color', hs_mar, 'Color')
mezcla_borde = nodo(nt, 'ShaderNodeMix', data_type='RGBA')
mezcla_borde.inputs[7].default_value = (0.010, 0.035, 0.048, 1)
un(nt, hs_mar, 0, mezcla_borde, 6)
# fuera del parche (alpha de CLIP = 0) → mar profundo
inv = nodo(nt, 'ShaderNodeMath', operation='SUBTRACT', i_Value=1.0)
un(nt, agua, 'Alpha', inv, 1)
un(nt, inv, 0, mezcla_borde, 'Factor')
# oleaje: dos trenes de olas + ruido, en coordenadas de objeto (m)
olas1 = nodo(nt, 'ShaderNodeTexWave', i_Scale=1 / 55.0, i_Distortion=6.0, i_Detail=6.0)
olas1.inputs['Detail Scale'].default_value = 2.0
un(nt, tc, 'Object', olas1, 'Vector')
olas2 = ruido(nt, 1 / 9.0, 8.0)
suma = nodo(nt, 'ShaderNodeMath', operation='ADD')
un(nt, olas1, 'Fac', suma, 0)
un(nt, olas2, 'Fac', suma, 1)
bump_m = nodo(nt, 'ShaderNodeBump', i_Strength=0.25, i_Distance=0.6)
un(nt, suma, 0, bump_m, 'Height')
agua_bsdf = principled(nt, rough=0.045, IOR=1.333)
un(nt, mezcla_borde, 2, agua_bsdf, 'Base Color')
un(nt, bump_m, 'Normal', agua_bsdf, 'Normal')
# espuma de rompiente: banda de costa × ruido
espuma_n = ruido(nt, 1 / 6.0, 4.0)
esp = nodo(nt, 'ShaderNodeMath', operation='MULTIPLY')
un(nt, sep_agua, 'Green', esp, 0)
un(nt, espuma_n, 'Fac', esp, 1)
esp2 = nodo(nt, 'ShaderNodeMapRange')
esp2.inputs['From Min'].default_value = 0.18
esp2.inputs['From Max'].default_value = 0.45
un(nt, esp, 0, esp2, 'Value')
blanco = principled(nt, base=(0.85, 0.87, 0.86), rough=0.75)
mx_e = nt.nodes.new('ShaderNodeMixShader')
un(nt, esp2, 'Result', mx_e, 'Fac')
un(nt, agua_bsdf, 0, mx_e, 1)
un(nt, blanco, 0, mx_e, 2)
salida_mat(nt, perspectiva_aerea(nt, mx_e))

R_MAR = max(pa['radio'] * 2.2, 300000.0)
nmar = 241
xs = np.linspace(-R_MAR, R_MAR, nmar)
gx, gy = np.meshgrid(xs, xs[::-1])
gz = -(gx ** 2 + gy ** 2) / (2 * R_TIERRA) - 0.4
verts = np.stack([gx, gy, gz], -1).reshape(-1, 3)
caras = []
for j in range(nmar - 1):
    for i in range(nmar - 1):
        a = j * nmar + i
        caras.append((a, a + nmar, a + nmar + 1, a + 1))
me_mar = bpy.data.meshes.new('Océano')
me_mar.from_pydata(verts.tolist(), [], caras)
me_mar.polygons.foreach_set('use_smooth', np.ones(len(caras), bool))
objeto('Océano', me_mar, m_mar)

# ------------------------------------------------------------------ atmósfera: bruma de altura + nubes

if OPC['volumen'] and OPC['bruma_vol']:
    m_b, nt = mat_nuevo('Bruma')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sxyz = nt.nodes.new('ShaderNodeSeparateXYZ')
    un(nt, tc, 'Object', sxyz, 0)
    # densidad = d0 · exp(−z / 1400 m): capa límite tropical (perspectiva aérea: 50 % de contraste a ~25 km)
    k = nodo(nt, 'ShaderNodeMath', operation='MULTIPLY', i_Value=-1 / 1400.0)
    nt.links.new(sxyz.outputs['Z'], k.inputs[0])
    k.inputs[1].default_value = -1 / 1400.0
    ex = nodo(nt, 'ShaderNodeMath', operation='POWER')
    ex.inputs[0].default_value = math.e
    un(nt, k, 0, ex, 1)
    d = nodo(nt, 'ShaderNodeMath', operation='MULTIPLY')
    d.inputs[1].default_value = 2.6e-5
    un(nt, ex, 0, d, 0)
    pv = nt.nodes.new('ShaderNodeVolumePrincipled')
    pv.inputs['Color'].default_value = (0.78, 0.86, 1.0, 1)
    pv.inputs['Anisotropy'].default_value = 0.55
    entrada(pv, 'Absorption Color').default_value = (0.92, 0.9, 0.86, 1)
    un(nt, d, 0, pv, 'Density')
    salida_mat(nt, None, pv)
    lado = R_MAR * 0.9
    bpy.ops.mesh.primitive_cube_add(size=1)
    bruma = bpy.context.active_object
    bruma.name = 'Bruma'
    bruma.scale = (2 * lado, 2 * lado, 24000)
    bruma.location = (0, 0, 12000 - 6000)
    bruma.data.materials.append(m_b)
    bruma.visible_shadow = False

if OPC['nubes'] and OPC['volumen']:
    m_n, nt = mat_nuevo('Cúmulo')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    # forma: esfera aplastada (gradiente esférico) erosionada por ruido; base plana (los cúmulos tienen base horizontal)
    grad = nodo(nt, 'ShaderNodeTexGradient', gradient_type='QUADRATIC_SPHERE')
    un(nt, tc, 'Object', grad, 'Vector')
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 2.2
    nz.inputs['Detail'].default_value = 12.0
    nz.inputs['Roughness'].default_value = 0.62
    un(nt, tc, 'Object', nz, 'Vector')
    mul = nodo(nt, 'ShaderNodeMath', operation='MULTIPLY')
    un(nt, grad, 'Fac', mul, 0)
    un(nt, nz, 'Fac', mul, 1)
    mr = nodo(nt, 'ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = 0.20
    mr.inputs['From Max'].default_value = 0.42
    mr.inputs['To Max'].default_value = 0.012
    un(nt, mul, 0, mr, 'Value')
    sxyz = nt.nodes.new('ShaderNodeSeparateXYZ')
    un(nt, tc, 'Object', sxyz, 0)
    base = nodo(nt, 'ShaderNodeMath', operation='GREATER_THAN', i_Value=-0.12)
    nt.links.new(sxyz.outputs['Z'], base.inputs[0])
    base.inputs[1].default_value = -0.12
    mb = nodo(nt, 'ShaderNodeMath', operation='MULTIPLY')
    un(nt, mr, 'Result', mb, 0)
    un(nt, base, 0, mb, 1)
    pv = nt.nodes.new('ShaderNodeVolumePrincipled')
    pv.inputs['Color'].default_value = (1, 1, 1, 1)
    pv.inputs['Anisotropy'].default_value = 0.6
    un(nt, mb, 0, pv, 'Density')
    salida_mat(nt, None, pv)
    rng = np.random.default_rng(7)
    alc = min(pa['radio'], 90000)
    for i in range(46):
        r = alc * math.sqrt(rng.random()) + 4000
        a = rng.random() * 2 * math.pi
        x, y = r * math.cos(a), r * math.sin(a)
        if abs(x) < 3000 and abs(y) < 3000:
            continue
        bpy.ops.mesh.primitive_cube_add(size=2)
        nube = bpy.context.active_object
        nube.name = f'Cúmulo {i}'
        s = 600 + 1300 * rng.random()
        nube.scale = (s * (1 + rng.random()), s * (1 + rng.random()), s * 0.6)
        nube.location = (x, y, 1500 + s * 0.45 - (x * x + y * y) / (2 * R_TIERRA))
        nube.rotation_euler.z = rng.random() * math.pi
        nube.data.materials.append(m_n)

# ------------------------------------------------------------------ materiales PBR con suciedad

def acero_inox(nombre, hollin=0.0, escala=1.0):
    """Acero inoxidable 304L de Starship: anisótropo suave, manchas de soldadura, chorretones y hollín abajo."""
    m, nt = mat_nuevo(nombre)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    pr = principled(nt, base=(0.70, 0.69, 0.67), metal=1.0, rough=0.24)
    # manchas (calor de soldadura, rozaduras): varía rugosidad y tono
    manchas = ruido(nt, 0.09 / escala, 10.0, rug=0.68)
    rr = nodo(nt, 'ShaderNodeMapRange')
    rr.inputs['To Min'].default_value = 0.16
    rr.inputs['To Max'].default_value = 0.42
    un(nt, manchas, 'Fac', rr, 'Value')
    un(nt, rr, 'Result', pr, 'Roughness')
    # anillos de soldadura cada 1,83 m (las «chapas» de 9 m de diámetro × 1,83 m de alto)
    ondas = nodo(nt, 'ShaderNodeTexWave', wave_type='BANDS', bands_direction='Z', i_Scale=1 / 1.83, i_Distortion=0.0)
    ondas.inputs['Detail'].default_value = 0.0
    un(nt, tc, 'Object', ondas, 'Vector')
    anillo = nodo(nt, 'ShaderNodeMapRange')
    anillo.inputs['From Min'].default_value = 0.96
    anillo.inputs['From Max'].default_value = 1.0
    un(nt, ondas, 'Fac', anillo, 'Value')
    col = nodo(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY')
    col.inputs[6].default_value = (0.70, 0.69, 0.67, 1)
    col.inputs[7].default_value = (0.42, 0.36, 0.30, 1)
    un(nt, anillo, 'Result', col, 'Factor')
    # chorretones verticales (escarcha y condensación al cargar metano/oxígeno)
    chor = nt.nodes.new('ShaderNodeTexNoise')
    chor.inputs['Scale'].default_value = 0.35
    chor.inputs['Detail'].default_value = 6.0
    mpch = nodo(nt, 'ShaderNodeMapping')
    mpch.inputs['Scale'].default_value = (6.0, 6.0, 0.08)
    un(nt, tc, 'Object', mpch, 'Vector')
    un(nt, mpch, 0, chor, 'Vector')
    ch = nodo(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='OVERLAY')
    un(nt, col, 2, ch, 6)
    un(nt, chor, 'Fac', ch, 7)
    ch.inputs['Factor'].default_value = 0.35
    final = ch
    if hollin > 0:
        sxyz = nt.nodes.new('ShaderNodeSeparateXYZ')
        un(nt, tc, 'Object', sxyz, 0)
        mrh = nodo(nt, 'ShaderNodeMapRange')
        mrh.inputs['From Min'].default_value = 0.0
        mrh.inputs['From Max'].default_value = 18.0 * escala
        mrh.inputs['To Min'].default_value = hollin
        mrh.inputs['To Max'].default_value = 0.0
        nt.links.new(sxyz.outputs['Z'], mrh.inputs['Value'])
        hm = nodo(nt, 'ShaderNodeMix', data_type='RGBA')
        hm.inputs[7].default_value = (0.05, 0.045, 0.04, 1)
        un(nt, mrh, 'Result', hm, 'Factor')
        un(nt, ch, 2, hm, 6)
        final = hm
    un(nt, final, 2, pr, 'Base Color')
    bmp = nodo(nt, 'ShaderNodeBump', i_Strength=0.08)
    un(nt, manchas, 'Fac', bmp, 'Height')
    un(nt, bmp, 'Normal', pr, 'Normal')
    salida_mat(nt, pr)
    return m


def losetas():
    """Escudo térmico de la nave: losetas hexagonales negras (Voronoi) con juntas claras."""
    m, nt = mat_nuevo('Losetas térmicas')
    vor = nodo(nt, 'ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE', i_Scale=1.1)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    un(nt, tc, 'Object', vor, 'Vector')
    mr = nodo(nt, 'ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = 0.0
    mr.inputs['From Max'].default_value = 0.035
    un(nt, vor, 'Distance', mr, 'Value')
    col = nodo(nt, 'ShaderNodeMix', data_type='RGBA')
    col.inputs[6].default_value = (0.28, 0.27, 0.26, 1)
    col.inputs[7].default_value = (0.025, 0.025, 0.027, 1)
    un(nt, mr, 'Result', col, 'Factor')
    pr = principled(nt, rough=0.62)
    un(nt, col, 2, pr, 'Base Color')
    bmp = nodo(nt, 'ShaderNodeBump', i_Strength=0.4)
    un(nt, mr, 'Result', bmp, 'Height')
    un(nt, bmp, 'Normal', pr, 'Normal')
    salida_mat(nt, pr)
    return m


def hormigon(nombre, oscuro=0.0):
    m, nt = mat_nuevo(nombre)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    nz = ruido(nt, 0.4, 12.0, rug=0.7)
    gr = nodo(nt, 'ShaderNodeTexBrick', i_Scale=0.08)
    gr.inputs['Color1'].default_value = (0.30, 0.29, 0.27, 1)
    gr.inputs['Color2'].default_value = (0.25, 0.245, 0.235, 1)
    gr.inputs['Mortar'].default_value = (0.2, 0.19, 0.18, 1)
    gr.inputs['Mortar Size'].default_value = 0.004
    un(nt, tc, 'Object', gr, 'Vector')
    mz = nodo(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY')
    mz.inputs['Factor'].default_value = 0.6 + oscuro
    un(nt, gr, 'Color', mz, 6)
    un(nt, nz, 'Color', mz, 7)
    pr = principled(nt, rough=0.88)
    un(nt, mz, 2, pr, 'Base Color')
    b = nodo(nt, 'ShaderNodeBump', i_Strength=0.3)
    un(nt, nz, 'Fac', b, 'Height')
    un(nt, b, 'Normal', pr, 'Normal')
    salida_mat(nt, pr)
    return m


def pintura_metal(nombre, color, rug=0.55):
    m, nt = mat_nuevo(nombre)
    pr = principled(nt, base=color, metal=0.3, rough=rug)
    nz = ruido(nt, 0.6, 8.0)
    mz = nodo(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY')
    mz.inputs['Factor'].default_value = 0.5
    mz.inputs[6].default_value = (*color, 1)
    un(nt, nz, 'Color', mz, 7)
    un(nt, mz, 2, pr, 'Base Color')
    salida_mat(nt, pr)
    return m

# ------------------------------------------------------------------ plataforma, torre y Starship (SpaceX: 121 m, 9 m)

def caja(nombre, lx, ly, lz, pos, mat, rot=None, padre=None):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object
    o.name = nombre
    o.scale = (lx, ly, lz)
    o.location = pos
    if rot:
        o.rotation_euler = rot
    o.data.materials.append(mat)
    if padre:
        o.parent = padre
    return o


def cilindro(nombre, r, h, pos, mat, verts=96, padre=None, r2=None):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=(pos[0], pos[1], pos[2] + h / 2))
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h, location=(pos[0], pos[1], pos[2] + h / 2))
    o = bpy.context.active_object
    o.name = nombre
    o.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    if padre:
        o.parent = padre
    return o


LZ = E.get('lanzamiento')
VEHICULO = None
LLAMA = []
if LZ:
    m_horm = hormigon('Hormigón plataforma')
    m_horm2 = hormigon('Hormigón quemado', 0.25)
    m_acero = pintura_metal('Acero estructural', (0.19, 0.19, 0.2), 0.6)
    m_inox = acero_inox('Acero inoxidable', hollin=0.85)
    m_inox_nave = acero_inox('Acero inoxidable nave', hollin=0.0)
    m_los = losetas()
    z0 = SUELO
    # explanada (300 × 260 m) y zanja de llamas
    caja('Explanada', 210, 170, 1.2, (-10, 0, z0 - 0.4), m_horm)
    caja('Foso', 40, 40, 0.6, (0, 0, z0 + 0.1), m_horm2)
    # mesa de lanzamiento (OLM): anillo a 20 m sobre 6 patas
    for k in range(6):
        a = k * math.pi / 3
        caja(f'Pata OLM {k}', 3.2, 3.2, 20, (13 * math.cos(a), 13 * math.sin(a), z0 + 10), m_acero)
    bpy.ops.mesh.primitive_torus_add(major_radius=8.5, minor_radius=2.4, location=(0, 0, z0 + 21))
    anillo = bpy.context.active_object
    anillo.name = 'Mesa OLM'
    anillo.scale.z = 0.8
    anillo.data.materials.append(m_acero)
    # torre «Mechazilla»: 146 m, celosía de 4 columnas con riostras en X cada 9 m, a 28 m de la pila
    tx, ty = -28.0, 0.0
    lado = 12.0
    for sx in (-1, 1):
        for sy in (-1, 1):
            caja('Columna torre', 1.6, 1.6, 146, (tx + sx * lado / 2, ty + sy * lado / 2, z0 + 73), m_acero)
    paso = 9.0
    for k in range(16):
        zc = z0 + 4.5 + k * paso
        for cara, (dx, dy, rx) in enumerate(((0, lado / 2, 0), (0, -lado / 2, 0), (lado / 2, 0, 1), (-lado / 2, 0, 1))):
            diag = math.hypot(lado, paso)
            ang = math.atan2(paso, lado)
            for s in (1, -1):
                if rx:
                    caja('Riostra', 0.6, diag, 0.6, (tx + dx, ty + dy, zc), m_acero, rot=(s * ang, 0, 0))
                else:
                    caja('Riostra', diag, 0.6, 0.6, (tx + dx, ty + dy, zc), m_acero, rot=(0, s * ang, 0))
        caja('Travesaño', lado, lado, 0.5, (tx, ty, zc - paso / 2), m_acero)
    # palillos («chopsticks») a 102 m, abiertos hacia la pila, y brazo de carga (QD) a 68 m
    for s in (1, -1):
        caja('Palillo', 36, 3.0, 4.0, (tx + 20, ty + s * 9.5, z0 + 102), m_acero, rot=(0, 0, -s * 0.22))
    caja('Brazo QD', 22, 3, 3, (tx + 13, ty, z0 + 68), m_acero)
    caja('Grúa', 4, 4, 18, (tx, ty, z0 + 155), m_acero)
    # depósitos de propelente (granja de tanques) al este
    for k in range(6):
        cilindro(f'Tanque {k}', 4.5, 24, (70 + (k % 3) * 12, -60 + (k // 3) * 12, z0), m_inox_nave, 48)
    # Starship: Super Heavy (71 m) + nave (50 m), 9 m de diámetro
    bpy.ops.object.empty_add(location=(0, 0, z0 + 22))
    VEHICULO = bpy.context.active_object
    VEHICULO.name = 'Super Heavy (propulsor)'
    bpy.ops.object.empty_add(location=(0, 0, z0 + 22))
    NAVE = bpy.context.active_object
    NAVE.name = 'Starship (nave)'
    cilindro('Super Heavy', 4.5, 71, (0, 0, 0), m_inox, padre=VEHICULO)
    cilindro('Anillo de separación', 4.55, 1.8, (0, 0, 71), m_acero, padre=VEHICULO)
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        caja('Aleta de rejilla', 0.6, 5.6, 4.2, (5.0 * math.cos(a), 5.0 * math.sin(a), 66), m_acero,
             rot=(0, 0, a), padre=VEHICULO)
    nave = cilindro('Nave', 4.5, 36, (0, 0, 72.8), m_inox_nave, padre=NAVE)
    cilindro('Ojiva', 4.5, 14, (0, 0, 108.8), m_inox_nave, padre=NAVE, r2=1.2)
    # escudo térmico: media envolvente de losetas (lado de barlovento)
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=4.56, depth=48, location=(0, 0, 72.8 + 24))
    esc_t = bpy.context.active_object
    esc_t.name = 'Escudo térmico'
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.object.mode_set(mode='OBJECT')
    for v in esc_t.data.vertices:
        v.select = v.co.x > 0.3
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.delete(type='VERT')
    bpy.ops.object.mode_set(mode='OBJECT')
    esc_t.data.materials.append(m_los)
    bpy.ops.object.shade_smooth()
    esc_t.parent = NAVE
    for k, (zf, lx) in enumerate(((78, 9), (78, 9), (112, 5), (112, 5))):
        s = 1 if k % 2 == 0 else -1
        caja('Aleta', 1.0, lx, 11 if zf < 100 else 7, (-3.5, s * 6.2, zf), m_los, padre=NAVE)
    # 33 Raptor: toberas oscuras en la base
    m_tob = pintura_metal('Tobera', (0.06, 0.055, 0.05), 0.4)
    for k in range(33):
        if k < 3: rr, a = 1.2, k * 2 * math.pi / 3
        elif k < 13: rr, a = 2.6, (k - 3) * 2 * math.pi / 10
        else: rr, a = 3.8, (k - 13) * 2 * math.pi / 20
        cilindro('Raptor', 0.65, 2.0, (rr * math.cos(a), rr * math.sin(a), -2.0), m_tob, 24, padre=VEHICULO, r2=0.35)

    # ---- llama y nube de vapor (volumétricas, emiten luz)
    m_ll, nt = mat_nuevo('Llama metalox')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sxyz = nt.nodes.new('ShaderNodeSeparateXYZ')
    un(nt, tc, 'Generated', sxyz, 0)
    nz = ruido(nt, 4.0, 6.0, coord='Generated')
    pv = nt.nodes.new('ShaderNodeVolumePrincipled')
    pv.inputs['Density'].default_value = 0.02
    entrada(pv, 'Emission Strength').default_value = 0.0
    entrada(pv, 'Blackbody Intensity').default_value = 1.0
    # temperatura: 3200 K en la tobera → 1500 K en la cola (Generated Z: 1 arriba, 0 abajo)
    t = nodo(nt, 'ShaderNodeMapRange')
    t.inputs['To Min'].default_value = 1400
    t.inputs['To Max'].default_value = 3300
    nt.links.new(sxyz.outputs['Z'], t.inputs['Value'])
    un(nt, t, 'Result', pv, 'Temperature')
    dens = nodo(nt, 'ShaderNodeMath', operation='MULTIPLY', i_Value=0.04)
    un(nt, nz, 'Fac', dens, 0)
    dens.inputs[1].default_value = 0.08
    un(nt, dens, 0, pv, 'Density')
    salida_mat(nt, None, pv)
    bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=4.2, radius2=9.0, depth=60, location=(0, 0, -32))
    llama = bpy.context.active_object
    llama.name = 'Llama'
    llama.rotation_euler.x = math.pi
    llama.data.materials.append(m_ll)
    llama.parent = VEHICULO
    LLAMA.append(llama)
    # luz de la llama sobre la plataforma, la torre y el vapor (3000 K)
    luz = bpy.data.lights.new('Luz llama', 'POINT')
    luz.energy = 0
    luz.color = kelvin_rgb(2600)
    luz.shadow_soft_size = 8
    luz_o = bpy.data.objects.new('Luz llama', luz)
    esc.collection.objects.link(luz_o)
    luz_o.parent = VEHICULO
    luz_o.location = (0, 0, -18)
    LLAMA.append(luz_o)
    # vapor del sistema de diluvio + polvo: cubo de ruido con caída esférica, crece con el tiempo de vuelo
    m_v, nt = mat_nuevo('Vapor y humo')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    grad = nodo(nt, 'ShaderNodeTexGradient', gradient_type='QUADRATIC_SPHERE')
    un(nt, tc, 'Object', grad, 'Vector')
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 3.0
    nz.inputs['Detail'].default_value = 10.0
    nz.inputs['Roughness'].default_value = 0.65
    un(nt, tc, 'Object', nz, 'Vector')
    mul = nodo(nt, 'ShaderNodeMath', operation='MULTIPLY')
    un(nt, grad, 'Fac', mul, 0)
    un(nt, nz, 'Fac', mul, 1)
    mr = nodo(nt, 'ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = 0.12
    mr.inputs['From Max'].default_value = 0.38
    mr.inputs['To Max'].default_value = 0.09
    un(nt, mul, 0, mr, 'Value')
    pv = nt.nodes.new('ShaderNodeVolumePrincipled')
    pv.inputs['Color'].default_value = (0.86, 0.84, 0.8, 1)
    pv.inputs['Anisotropy'].default_value = 0.35
    un(nt, mr, 'Result', pv, 'Density')
    salida_mat(nt, None, pv)
    NUBES_VAPOR = []
    for k, (dx, dy) in enumerate(((0, 0), (38, 16), (-30, 32), (20, -40), (-40, -22), (55, -10), (-8, 50))):
        bpy.ops.mesh.primitive_cube_add(size=2, location=(dx, dy, z0 + 15))
        v = bpy.context.active_object
        v.name = f'Vapor {k}'
        v.data.materials.append(m_v)
        v.hide_render = True
        NUBES_VAPOR.append((v, dx, dy))

# ------------------------------------------------------------------ elementos con GLB del catálogo

for el in E.get('elementos', []):
    if el.get('glb') and el.get('pos') and (PAQ / el['glb']).exists():
        try:
            bpy.ops.import_scene.gltf(filepath=str(PAQ / el['glb']))
            for o in bpy.context.selected_objects:
                if o.parent is None:
                    o.location = (el['pos'][0], el['pos'][1], SUELO)
        except Exception as err:  # noqa: BLE001
            print('GLB no importado:', el['glb'], err)

# ------------------------------------------------------------------ cámara

cam_d = bpy.data.cameras.new('Cámara')
cam_d.sensor_fit = 'VERTICAL'
cam_d.sensor_height = 24.0
cam_d.sensor_width = 36.0
cam_d.clip_start = 1.0
cam_d.clip_end = 2.0e6
cam = bpy.data.objects.new('Cámara', cam_d)
esc.collection.objects.link(cam)
esc.camera = cam
esc.render.use_motion_blur = True
esc.render.motion_blur_shutter = 0.5  # 180°


def estado(c):
    """Coloca cámara, vehículo, llama y vapor para la entrada de cámara c (un fotograma)."""
    f = c['fotograma']
    esc.frame_set(f)
    pos, mira = Vector(c['pos']), Vector(c['mira'])
    mira.z += SUELO
    pos.z += SUELO
    # cielo físico a la altitud de la cámara (en vistas altas el cielo se oscurece hacia el espacio)
    try:
        cielo.altitude = float(min(59000.0, max(0.0, pos.z)))
    except Exception:
        pass
    # nunca bajo el terreno: la cámara del navegador puede rozar el suelo
    pos.z = max(pos.z, SUELO + 2.5)
    cam.location = pos
    cam.rotation_euler = (mira - pos).to_track_quat('-Z', 'Y').to_euler()
    cam_d.angle = math.radians(c['fov_v'])
    dist = (mira - pos).length
    # planos de recorte según el plano: el búfer de profundidad de EEVEE no da para 1 m–2000 km a la vez
    cam_d.clip_start = max(1.0, min(2000.0, dist / 120))
    cam_d.clip_end = max(4.0e5, dist * 12)
    cam_d.dof.use_dof = True
    cam_d.dof.focus_distance = dist
    # f/2,8 en detalle (fondo blando), f/8 en general (todo nítido, como el referente)
    cam_d.dof.aperture_fstop = 2.8 if dist < 3000 else 8.0
    cam.keyframe_insert('location', frame=f)
    cam.keyframe_insert('rotation_euler', frame=f)
    if VEHICULO is not None:
        alt = c.get('booster_alt', 0.0)
        tau = c.get('tau', 0.0)
        VEHICULO.location.z = SUELO + 22 + alt
        VEHICULO.keyframe_insert('location', frame=f)
        NAVE.location.z = SUELO + 22 + c.get('nave_alt', alt)
        NAVE.keyframe_insert('location', frame=f)
        encendido = bool(c.get('motor_booster'))
        LLAMA[0].hide_render = not encendido
        LLAMA[1].data.energy = 6.0e6 if encendido else 0.0
        largo = 45 + min(120, alt * 0.3)  # núcleo luminoso de la llama (el resto es gas transparente)
        LLAMA[0].scale = (0.8, 0.8, largo / 60)
        LLAMA[0].location.z = -2 - largo / 2
        for v, dx, dy in NUBES_VAPOR:
            v.hide_render = not (0 < tau < 30)
            s = 25 + 11 * min(tau, 20)
            v.scale = (s * 1.5, s * 1.5, s * 0.6)
            v.location = (dx * (1 + tau / 6), dy * (1 + tau / 6), SUELO + s * 0.4)


# ------------------------------------------------------------------ etalonaje (numpy, igual en Blender 4 y 5)

def etalonar(ruta):
    img = bpy.data.images.load(str(ruta))
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    rgb = px[..., :3]
    lum = (0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2])[..., None]
    # dos temperaturas: altas luces cálidas, sombras algo más frías (directives/estilo-cine-realista.md, regla 2)
    alto = np.clip((lum - 0.35) / 0.5, 0, 1)
    bajo = np.clip((0.3 - lum) / 0.3, 0, 1)
    rgb = rgb * (1 + alto * np.array([0.06, 0.015, -0.07])) * (1 + bajo * np.array([-0.04, 0.0, 0.05]))
    # bloom (halo de las altas luces: llama, reflejos del sol en el agua): umbral, desenfoque por pirámide, suma
    brillo = np.clip(rgb - 0.82, 0, None)
    if brillo.max() > 0:
        acum = np.zeros_like(rgb)
        nivel = brillo
        for paso in range(5):
            hh, ww = nivel.shape[0] // 2 * 2, nivel.shape[1] // 2 * 2
            if hh < 4 or ww < 4:
                break
            nivel = nivel[:hh, :ww].reshape(hh // 2, 2, ww // 2, 2, 3).mean((1, 3))
            rep = 2 ** (paso + 1)
            arriba = np.repeat(np.repeat(nivel, rep, 0), rep, 1)[:h, :w]
            acum[:arriba.shape[0], :arriba.shape[1]] += arriba
        rgb = rgb + 0.35 * acum / 5
    # viñeta suave (−18 % en las esquinas)
    yy, xx = np.mgrid[0:h, 0:w]
    r2 = ((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2
    rgb = rgb * (1 - 0.18 * np.clip(r2 / 2, 0, 1) ** 1.3)[..., None]
    # grano fino de película (σ = 1,2 %)
    rgb = rgb + np.random.default_rng(int(time.time())).normal(0, 0.012, rgb.shape).astype(np.float32) * (0.4 + lum)
    px[..., :3] = np.clip(rgb, 0, 1)
    img.pixels[:] = px.ravel()
    img.filepath_raw = str(ruta)
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)


camaras = E['camaras']
if OPC['tiempos']:
    pedidos = {int(round(t * E['fps'])) for t in OPC['tiempos']}
    camaras = [c for c in camaras if c['fotograma'] in pedidos] or camaras
# primero todas las claves (motion blur entre fotogramas), luego render fotograma a fotograma
for c in camaras:
    estado(c)
if OPC['solo']:
    # comprobación de la puerta: la escena se construye entera sin renderizar
    tipos = {}
    for o in bpy.data.objects:
        tipos[o.type] = tipos.get(o.type, 0) + 1
    print('[render-cine] ESCENA_OK ' + json.dumps({'objetos': tipos, 'camaras': len(camaras), 'motor': esc.render.engine,
          'materiales': len(bpy.data.materials)}))
    sys.exit(0)
if OPC['blend']:
    bpy.ops.wm.save_as_mainfile(filepath=str(PAQ / 'escena.blend'))
esc.render.use_motion_blur = len(camaras) > 1 and all(b['fotograma'] - a['fotograma'] == 1 for a, b in zip(camaras, camaras[1:]))
import subprocess, threading
VRAM = {'pico': 0}


def _vigilar_vram(alto):
    while not alto.is_set():
        try:
            r = subprocess.run(['nvidia-smi', '--query-gpu=memory.used', '--format=csv,noheader,nounits'],
                               capture_output=True, text=True, timeout=5)
            VRAM['pico'] = max(VRAM['pico'], max(int(x) for x in r.stdout.split()))
        except Exception:
            return
        alto.wait(0.5)


tiempos_f = []
for c in camaras:
    estado(c)
    alto = threading.Event()
    hilo = threading.Thread(target=_vigilar_vram, args=(alto,), daemon=True)
    hilo.start()
    t0 = time.time()
    ruta = SALIDA / f"f{c['fotograma']:05d}.png"
    esc.render.filepath = str(ruta)
    bpy.ops.render.render(write_still=True)
    seg = time.time() - t0
    alto.set()
    etalonar(ruta)
    tiempos_f.append(seg)
    print(f"[render-cine] {ruta.name} (t={c['t']:.2f} s) en {seg:.0f} s", flush=True)
if OPC['informe'] and tiempos_f:
    media = sum(tiempos_f) / len(tiempos_f)
    lin = (f"perfil={OPC['perfil']} motor={esc.render.engine} dispositivo={dispositivo} muestras={cy.samples} "
           f"res={E['ancho'] * OPC['escala'] // 100}x{E['alto'] * OPC['escala'] // 100} fotogramas={len(tiempos_f)} "
           f"s/fotograma={media:.1f} (min {min(tiempos_f):.1f}, max {max(tiempos_f):.1f}) VRAM_pico_MiB={VRAM['pico'] or 'n/d'} "
           f"estimado_10s_{E['fps']}fps={media * 10 * E['fps'] / 60:.0f} min estimado_60s={media * 60 * E['fps'] / 3600:.1f} h\n")
    with open(OPC['informe'], 'a', encoding='utf-8') as fh:
        fh.write(lin)
    print('[render-cine] ' + lin.strip())
# MP4 (H.264, CRF 16) con ffmpeg si está instalado y los fotogramas son seguidos (también tramos: se numeran en orden)
import shutil
if shutil.which('ffmpeg') and len(camaras) > 1:
    lista = SALIDA / 'fotogramas.txt'
    lista.write_text(''.join(f"file 'f{c['fotograma']:05d}.png'\nduration {1 / E['fps']:.6f}\n" for c in camaras), encoding='utf-8')
    mp4 = SALIDA / f"{SALIDA.name}.mp4"
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(lista), '-r', str(E['fps']),
                    '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', str(mp4)])
    if mp4.exists():
        print('[render-cine] vídeo:', mp4)
print('[render-cine] listo:', SALIDA)
