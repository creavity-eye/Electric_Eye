#!/usr/bin/env python3
"""Calibración del detector de baches (barrido global 11-11): los fotogramas malo-* de scripts/qa/referencias-detector
(borrón de z17 sin relevo, lámina lisa, mar liso) deben salir BACHE y los sano-* BIEN. Antes de añadir nitidez y rayas
los tres malos salían «BIEN». Los malo-trama-* (relleno repetido del mar, 12-11) deben caer por «trama».

Cada fotograma se juzga con las MISMAS opciones que le da el cazador (scripts/qa/cazar.mjs):
  - zoom < 12 en el nombre (-z6, -z10) → --regional (océano de foto a escala regional, 14-11);
  - estilo de carta en el nombre (-atlas) → --carta.
Referentes reales (14-11): sano-oceano-real-eox-z6 (Sentinel-2 cloudless de EOX, s2maps.eu, CC BY 4.0, con datos
Copernicus Sentinel modificados 2016: el Pacífico junto a −140°, −10°; el océano real a escala regional es un azul liso)
debe pasar; malo-liso-pacifico-z10 (mar claro y plano de carta en un estilo de foto)
sigue cayendo aun con --regional. ref-* son medidas que justifican reglas: el Sentinel-2 L2A real del mismo mar a 10 m/px
(S2C_7LFK_20260909, Copernicus, datos abiertos)
tiene textura a escala de bloque (liso < 0,5: el Pacífico a z17 no puede ser liso) y un plano impreso real con su costa
(Sanborn de Santa Mónica, 1918, Library of Congress) inclinado 45° da rayas ≫ 5 (por eso con mar de carta no cuentan).
Borrón de carta (14-11): sano-sanborn-ny1920-atlas-z17 (Sanborn de Nueva York, 1920, hojas 5 y 10, Library of Congress,
dominio público, inclinado 45° con execution/inclinar_referente.py) pasa; malo-borron-sanborn-x2-atlas-z17 (el de Santa
Mónica ampliado ×2) cae; y los atlas del barrido antes del arreglo (lente de país a z17, relieve y grano ampliados a z14)
caen como malo-borron-*-atlas-*, con sus sano-* de después.
Estilos de imagen a z10 (15-11): malo-borron-{nueva-york,marsella}-hipsometrico-z10 (Natural Earth II ampliado ×16, detalle
2,7–3,6, que el mar de carta eximía del borrón) caen; sano-groenlandia-atlas-z6/z10 (tierra nítida con isobatas suaves)
pasan. Referentes reales a la escala del barrido: sano-real-eox-{nueva-york,marsella}-z10 (EOX Sentinel-2 cloudless 2016,
CC BY 4.0, teselas z11 inclinadas 25° con execution/inclinar_referente.py: detalle 35–36) y sano-real-dufour-grabado-z10
(Dufourkarte, hoja XVIII Brig–Airolo, 1854, swisstopo vía Wikimedia Commons, 1:100 000 llevada a ~73 m/px en planta:
detalle 36; un grabado real no es un borrón ni una trama, trama 0,09).
Escala de continente (16-11, encargo estilos-z6): sano-real-baluarte-grabado-z6 («Lago Titicaca», R. E. Baluarte sobre Raimondi,
1893, 1:500 000, Library of Congress gdcwdl.wdl_15667, sin restricciones conocidas; recorte a escala de dibujo, normales
a ~6 px: trama 0,27, el máximo de 6 recortes medidos 0,12–0,27) pasa y malo-trama-cusco-grabado-z6 (rejillas de periodo
fijo ampliadas ×4, trama 0,35) cae; malo-liso-selva-congo-coberturas-z6 (verde plano sin relieve) cae y su arreglo
sano-selva-congo-coberturas-z6 pasa; sano-real-eox-nueva-york-satelite-z6 (EOX, CC BY 4.0) y el fotograma del estilo
satélite pasan con --frente-mar (borde de la plataforma continental) y malo-borde-gris-nueva-york-satelite-z6 (un hueco
gris recto en el mar) cae aun con él.
Foto clara (17-11, encargo foto-noche): con la exposición de Satélite arreglada el Sahara de Tamanrasset sale con la luz de la
foto real (0,6–0,7) y el borrón, normalizado por la luz, penalizaba la escena clara: sano-real-eox-sahara-satelite-z10/z6
(EOX, CC BY 4.0) y nuestros sano-sahara-satelite-z10/z6 caían. En foto la normalización solo sube las escenas oscuras y a
escala de continente una escena clara cuenta 0,4 × el umbral; malo-borron-eox-sahara-x2-satelite-z10/z6 (la misma foto
ampliada ×2) siguen cayendo. Y las rayas se miden sin los rótulos: sano-selva-congo-satelite-z10 (selva oscura y lisa con la
cartela del pin en el centro) daba rayas 9,3 por la cartela; malo-rayas-selva-congo-satelite-z10 (el mismo con rayas
horizontales de ±3 niveles y 12 px) sigue cayendo; solo se quitan bloques CLAROS y macizos (sano-nueva-york-documental-z10,
un mapa oscuro con carreteras finas, daba rayas 15 si se quitaban también las líneas).
Foto a escala de calle (17-11, encargo noche-encendido): ¿el borrón de Satélite y Tierra en Járkov a z14–17 es el detector o la
foto? La foto real de esa escala NO es borrosa: sano-real-esri-jarkov-satelite-z14/z17 (Esri World Imagery, solo como
referente de medida, inclinada 45° como la cámara del barrido: detalle 13,2 y 8,8) pasan; la foto EOX de 10 m ampliada ×2 y
×16 (malo-borron-eox-jarkov-x2-satelite-z14, -x16-…-z17: 2,2 y 0,6) cae. No se calibra el detector: se arregla el suelo."""
import re, subprocess, sys, json
from pathlib import Path
R = Path(__file__).resolve().parent.parent
D = R / 'scripts/qa/referencias-detector'
DET = [sys.executable, str(R / 'execution/detector_bache.py')]


def opciones(nombre):
    z = re.search(r'-z(\d+)', nombre)
    op = []
    noche = '-noche' in nombre or '-luces' in nombre
    if z and int(z.group(1)) < 12:
        op.append('--regional')
    # Planos de continente (z < 9): el cazador pasa además --min-nitidez=3 y --max-rayas=9.
    if z and int(z.group(1)) < 9:
        op += ['--min-nitidez=3', '--max-rayas=9']
    # Estilos de carta (todos menos hiperreal y satélite, como el cazador): atlas y los estilos gráficos del barrido de 16.
    if re.search(r'-(atlas|hipsometrico|grabado|coberturas|realista|documental|tierra|geopolitico|calles)-', nombre) or noche:
        op.append('--carta')
    if noche:
        op.append('--noche')
    # Género minimalista (15-11): Positron real de OpenFreeMap (© OpenMapTiles © OpenStreetMap, ODbL) a z10 inclinado 25°
    # pasa (3,1–7,5) y el mismo ampliado ×2 cae (1,2–1,6); nuestro «minimal» de Marsella con la red troncal, 3,05.
    if '-minimal' in nombre:
        op += ['--carta', '--min-nitidez=2']
    # Satélite a escala de región (16-11): el mosaico del proveedor tal cual; el borde de la plataforma continental entre dos
    # mares de foto no es un corte (--frente-mar, como el cazador).
    if '-satelite-' in nombre and z and int(z.group(1)) < 12:
        op.append('--frente-mar')
    return op


def medir(f, op):
    return json.loads(subprocess.run(DET + [str(f), '--json', *op], capture_output=True, text=True).stdout)[str(f)]


mal = 0
for f in sorted(D.glob('*.jpg')):
    if f.name.startswith('ref-'):
        continue
    op = opciones(f.name)
    m = medir(f, op)
    esperado = not f.name.startswith('malo-')
    ok = m['bien'] == esperado
    # Trama repetida (12-11, mar de baldosas ee-mar-oleaje): los malo-trama-* deben caer POR trama, y ningún sano tenerla.
    if f.name.startswith('malo-trama-'):
        ok = ok and m['trama'] > 0.3
    if esperado:
        ok = ok and m['trama'] <= 0.3
    # El mar claro y plano pintado en un estilo de foto no es océano: cae también sin la exención regional.
    if not esperado and f.name.startswith('malo-liso-') and '--regional' in op:
        ok = ok and not medir(f, [o for o in op if o != '--regional'])['bien']
    mal += not ok
    print(f"{'BIEN' if ok else 'MAL '} {f.name} {' '.join(op)}: {'BIEN' if m['bien'] else 'BACHE ' + ','.join(m.get('fallos', []))} "
          f"(esperado {'BIEN' if esperado else 'BACHE'})")

s2 = medir(D / 'ref-oceano-real-s2-10m.jpg', [])
ok = s2['liso'] < 0.5
mal += not ok
print(f"{'BIEN' if ok else 'MAL '} ref-oceano-real-s2-10m: liso {s2['liso']} (océano real a 10 m/px con textura de bloque: < 0,5)")
sb = medir(D / 'ref-plano-impreso-sanborn-incl45.jpg', ['--carta'])
ok = sb['rayas'] > 5
mal += not ok
print(f"{'BIEN' if ok else 'MAL '} ref-plano-impreso-sanborn-incl45: rayas {sb['rayas']} (plano impreso real inclinado: > 5)")
# Borrón de carta (14-11, atlas z17 del barrido completo): el plano impreso real es tinta plana con bordes nítidos y la
# mediana del cuadro lo daba por borrón (1,65). nitidez_detalle mide fuera de la tinta plana: el real pasa (≥ 6,5) y entero
# BIEN; el mismo plano ampliado ×2 (malo-borron-sanborn-x2-atlas-z17) cae, y la mediana sola sigue dándolo por borroso.
ok = sb['bien'] and (sb.get('nitidez_detalle') or 0) >= 6.5 and sb['nitidez'] < 6.5
mal += not ok
print(f"{'BIEN' if ok else 'MAL '} ref-plano-impreso-sanborn-incl45 --carta: {'BIEN' if sb['bien'] else 'BACHE ' + ','.join(sb['fallos'])} "
      f"(nitidez {sb['nitidez']}, detalle {sb.get('nitidez_detalle')}: el plano impreso real no es un borrón)")
# Noche (15-11, encargo estilos-noche-z10): lo que no tiene luces es oscuro y casi liso DE VERDAD. La tierra a la luz de la
# luna llena de la foto de la ISS ISS023-E-29061 (referencias/noche) tiene la desviación por bloques bajo el umbral de
# «plano» y luminancia < 0,1; por eso existe --noche. Y la selva de noche (sano-noche-selva-congo-z10) caía sin él: si
# alguien quita la exención, esta prueba lo dice.
sys.path.insert(0, str(R / 'execution'))
from medir_noche import medir as medir_noche  # noqa: E402
luna = medir_noche(D / 'ref-noche-tierra-luna-iss023.jpg')
ok = luna['media'] < 0.1 and luna['celdas_planas'] > 0.5
mal += not ok
print(f"{'BIEN' if ok else 'MAL '} ref-noche-tierra-luna-iss023: media {luna['media']} · celdas planas {luna['celdas_planas']} "
      "(tierra real a la luz de la luna: oscura y casi lisa)")
selva = medir(D / 'sano-noche-selva-congo-z10.jpg', [o for o in opciones('sano-noche-selva-congo-z10') if o != '--noche'])
ok = not selva['bien']
mal += not ok
print(f"{'BIEN' if ok else 'MAL '} sano-noche-selva-congo-z10 sin --noche: {'BIEN' if selva['bien'] else 'BACHE ' + ','.join(selva['fallos'])} "
      "(esperado BACHE: la exención de noche es la que la deja pasar)")
# «calles» y «minimal» fuera de la ciudad (16-11, encargo estilos-graficos-selva): Liberty y Positron REALES de OpenFreeMap
# (© OpenMapTiles © OpenStreetMap, ODbL) en la selva del Congo (23,6° E, 0,2° N), capturados con MapLibre a 960×540 con la
# inclinación del barrido, son una lámina de un solo color a z10–14 (liso ≥ 0,7). El detector los da por bache y es lo que
# queremos: no se calibró con ellos para aceptar láminas (CLAUDE.md, regla 1), el arte los supera con datos a su escala
# (sombreado de 30 m, WorldCover, red de OSM). Si alguien relaja liso o mancha hasta dejarlos pasar, esta prueba lo dice. Los
# malos conocidos del barrido del 16-11 (malo-borron-*selva-congo-{calles,minimal}-*: relieve de z7 ampliado, retazos de la luz
# del relieve tapada por el margen de tierra, papel sin datos) siguen cayendo arriba.
for ref in sorted(D.glob('ref-*-real-selva-congo-*.jpg')):
    m = medir(ref, opciones(ref.name.replace('ref-', 'x-')) + ['--carta'])
    ok = not m['bien'] and m['liso'] >= 0.7
    mal += not ok
    print(f"{'BIEN' if ok else 'MAL '} {ref.name}: liso {m['liso']} · {'BIEN' if m['bien'] else 'BACHE ' + ','.join(m['fallos'])} "
          "(lámina real del género: esperado BACHE)")
# Satélite a escala de región (16-11, encargo estilos-z6): el borde recto de Nueva York a z6 es el de la plataforma
# continental del propio mosaico de EOX (la isóbata de 200 m va pegada a él); --frente-mar es lo que lo deja pasar y solo lo
# lleva el estilo satélite. Sin él (un mar pintado por nosotros) el mismo borde sigue cayendo.
for nombre in ('sano-real-eox-nueva-york-satelite-z6', 'sano-nueva-york-satelite-z6'):
    sat = medir(D / f'{nombre}.jpg', [o for o in opciones(nombre) if o != '--frente-mar'])
    ok = 'borde_recto' in sat['fallos']
    mal += not ok
    print(f"{'BIEN' if ok else 'MAL '} {nombre} sin --frente-mar: {'BIEN' if sat['bien'] else 'BACHE ' + ','.join(sat['fallos'])} "
          "(esperado BACHE borde_recto: la exención es solo del mosaico del proveedor)")
print('TODO BIEN: detector calibrado' if not mal else f'{mal} fotogramas mal clasificados')
sys.exit(1 if mal else 0)
