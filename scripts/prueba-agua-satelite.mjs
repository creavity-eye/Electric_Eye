// Agua viva del estilo Satélite a escala de calle (17-11, encargo verificar-z17; hallazgo de la segunda tanda: Nuuk z17 en
// satélite era la foto EOX de 10 m ampliada ×16 en todo el mar del puerto, borrón 3,35 y borde recto 0,43 con los bloques del
// mosaico). La foto real del mismo encuadre (Bing aéreo, inclinada 45° como la cámara: Esri no tiene foto de calle en Nuuk)
// es un mar azul noche casi liso con oleaje fino (nitidez 7,6). Arreglo general (src/estilos.ts, src/agua-viva.ts):
//  1) sin navegador: el satélite carga la batimetría de GEBCO solo como DATO (capa que no pinta) y le pasa a la capa de agua
//     viva «soloCalle»; el peso del agua sale de los metros por píxel (pesoAguaCalle): 0 a escala de región en TODOS los
//     sitios del barrido (el color del mar de la foto no cambia) y 1 a escala de calle;
//  2) con navegador (salvo --sin-navegador): Nuuk en satélite por el cazador (dist/, `npm run build` antes): a z17 el mar
//     tiene oleaje (no la foto ampliada), sin bloques ni turquesa, con la luz del mar real.
// Uso: node scripts/prueba-agua-satelite.mjs [--sin-navegador] [--dist=carpeta]
import {execFileSync, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const DIST = args.find((a) => a.startsWith('--dist='))?.slice(7);
let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
const tmp = join(RAIZ, '.tmp', 'prueba-agua-satelite');
mkdirSync(tmp, {recursive: true});

// ── 1) Estructura ──────────────────────────────────────────────────────────────────────────────────────────────────
const entrada = join(tmp, 'entrada.ts'), salida = join(tmp, 'estilos.mjs');
writeFileSync(entrada, `export {construirEstilo} from '${join(RAIZ, 'src/estilos.ts')}';\n` +
  `export * as agua from '${join(RAIZ, 'src/agua-viva.ts')}';\n`);
execFileSync(join(RAIZ, 'node_modules/.bin/esbuild'), [entrada, '--bundle', '--format=esm', '--platform=node', `--outfile=${salida}`,
  '--external:three', '--external:maplibre-gl', '--log-level=error', '--define:__COMPILACION__="prueba"']);
writeFileSync(salida, readFileSync(salida, 'utf8').replace(/import\.meta\.glob\(/g, '((..._a) => ({}))('));
globalThis.location = new URL('http://127.0.0.1/render.html');
globalThis.document = {baseURI: 'http://127.0.0.1/render.html'};
const fetchReal = globalThis.fetch;
globalThis.fetch = async () => ({ok: false, json: async () => ({})});
const {construirEstilo, agua} = await import(salida);
globalThis.fetch = fetchReal;
const e = await construirEstilo('satelite', {idioma: 'es', relieve: true, globo: false, ciudad: true});
const datos = e.layers.find((l) => l.id === agua.ID_GEBCO_DATOS);
if (!e.sources[agua.FUENTE_GEBCO]) mal('el satélite no carga la batimetría de GEBCO (el agua viva no tiene profundidad)');
if (!datos) mal(`el satélite no lleva la capa de datos «${agua.ID_GEBCO_DATOS}» (sin ella fijarAgua no pone el agua)`);
else {
  if (datos.paint?.['color-relief-opacity'] !== 0) mal('la capa de datos de GEBCO pinta en el satélite (cambiaría el color del mar de la foto)');
  const iSat = e.layers.findIndex((l) => l.id === 'satelite'), iDat = e.layers.indexOf(datos);
  if (iDat < iSat) mal('la capa de datos (y con ella el agua viva) va debajo de la foto');
}
// Ningún otro estilo de foto cambia por esto: el hiperreal sigue con su mar propio.
const hip = await construirEstilo('hiperreal', {idioma: 'es', relieve: true, globo: false, ciudad: true});
if (hip.layers.some((l) => l.id === agua.ID_GEBCO_DATOS)) mal('el hiperreal lleva también la capa de datos (ya tiene mar-profundidad)');
const capasSrc = readFileSync(join(RAIZ, 'src/capas.ts'), 'utf8');
if (!/fijarAgua\([^;]*p\.estilo === 'satelite' \|\| p\.estilo === 'tierra'/s.test(capasSrc)) mal('src/capas.ts no pide el agua «solo a escala de calle» para el satélite');
if (!/'mar-atlas-continuo', ID_GEBCO_DATOS[,\]]/.test(readFileSync(join(RAIZ, 'src/agua-viva.ts'), 'utf8'))) mal('fijarAgua no reconoce la capa de datos de GEBCO como base del agua');

// Peso del agua por metros por píxel: a escala de región (z10 del barrido = zoom 11 de MapLibre a 1080 de alto, y menos)
// 0 en todos los sitios del barrido; a escala de calle (z17 = 18) 1.
const {SITIOS_GLOBALES} = await import('./qa/global.mjs');
const mPx = (lat, z) => (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** z);
if (typeof agua.pesoAguaCalle !== 'function') mal('src/agua-viva.ts no exporta pesoAguaCalle (peso del agua por metros por píxel)');
else for (const [id, , , , lat] of SITIOS_GLOBALES) {
  for (const z of [7, 11, 12]) if (agua.pesoAguaCalle(mPx(lat, z)) > 0) mal(`${id}: agua viva a zoom ${z} (${mPx(lat, z).toFixed(1)} m/px): cambia el mar de la foto a escala de región`);
  if (agua.pesoAguaCalle(mPx(lat, 18)) < 1) mal(`${id}: sin el agua entera a escala de calle (zoom 18, ${mPx(lat, 18).toFixed(2)} m/px)`);
}
// Hiperreal al norte de 60° (17-11, noche-ambar-nuuk): a escala de calle el agua es la de la foto, sin la subida de cine ni
// el fondo de las calas del Mediterráneo dibujado con la profundidad de GEBCO (que dice «somero» en todo el puerto de Nuuk:
// salía un Caribe turquesa). Marsella, Urabá y todo lo que queda al sur de 58° no cambian a ningún zoom.
if (typeof agua.pesoAguaFiel !== 'function') mal('src/agua-viva.ts no exporta pesoAguaFiel (agua fiel a la foto sin fondo fiable)');
else {
  for (const [id, , , , lat] of SITIOS_GLOBALES) for (const z of [7, 11, 15, 18]) {
    const f = agua.pesoAguaFiel(false, lat, mPx(lat, z));
    if (Math.abs(lat) < 58 && f !== 0) mal(`${id}: el hiperreal pierde su agua de siempre a zoom ${z} (fiel ${f.toFixed(2)})`);
    if (agua.pesoAguaFiel(true, lat, mPx(lat, z)) !== 1) mal(`${id}: el satélite deja de ser fiel a la foto a zoom ${z}`);
  }
  if (agua.pesoAguaFiel(false, 64.175, mPx(64.175, 18)) < 1) mal('Nuuk z17 hiperreal: el agua sigue con la subida de cine y el fondo inventado');
  if (agua.pesoAguaFiel(false, 64.175, mPx(64.175, 11)) > 0) mal('Nuuk z10 hiperreal: cambia el agua a escala de región');
}
// Agua fiel sin el aire de la columna (23-11, encargo jarkov-nuuk-real): la foto de Sentinel-2 lleva sobre el agua la luz de
// Rayleigh de toda la atmósfera y una foto aérea no (mediana EOX − aérea en 9 sitios: 8, 15, 24). El aire que se quita va en la
// proporción del cielo de Rayleigh (∝ λ⁻⁴: R/B ≈ 0,30, G/B ≈ 0,59 a 665/560/490 nm) y solo la parte que queda sobre la cámara.
{
  const A = agua.ATM_SATELITE;
  if (!Array.isArray(A) || typeof agua.aireBajoCamara !== 'function') mal('src/agua-viva.ts no exporta ATM_SATELITE / aireBajoCamara');
  else {
    if (!(A[0] / A[2] > 0.2 && A[0] / A[2] < 0.45 && A[1] / A[2] > 0.5 && A[1] / A[2] < 0.75)) mal(`el aire quitado no es de Rayleigh (R/B ${(A[0] / A[2]).toFixed(2)}, G/B ${(A[1] / A[2]).toFixed(2)})`);
    const glsl = /const vec3 ATM_SATELITE = vec3\(([^)]*)\)/.exec(readFileSync(join(RAIZ, 'src/agua-viva.ts'), 'utf8'))?.[1]?.split(',').map(Number);
    if (!glsl || glsl.some((v, i) => Math.abs(v - A[i]) > 1e-6)) mal(`el sombreador y ATM_SATELITE no coinciden (${glsl})`);
    if (agua.aireBajoCamara(300) > 0.05 || agua.aireBajoCamara(8500) < 0.6 || agua.aireBajoCamara(4e5) < 0.999) mal('aireBajoCamara no es 1 − e^(−h/8,5 km)');
    // Nuuk: el color del agua de la foto (public/data/agua-color.jpg) menos el aire, frente a Bing aéreo (1, 14, 23).
    const reg = JSON.parse(execFileSync('python3', ['-c', `
import json, math, sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); W, H = im.size
x = (-51.722 + 180) / 360; y = (1 - math.asinh(math.tan(math.radians(64.175))) / math.pi) / 2
print(json.dumps(im.getpixel((int(x * W), int(y * H)))))`, join(RAIZ, 'public/data/agua-color.jpg')], {encoding: 'utf8'}));
    const fiel = reg.map((v, i) => Math.max(v - 255 * A[i], 0.15 * v));
    const d = Math.hypot(...fiel.map((v, i) => v - [1, 14, 23][i]));
    console.log(`Agua de Nuuk sin el aire de la columna: (${reg}) → (${fiel.map((v) => v.toFixed(0))}) · Bing aéreo (1, 14, 23) · distancia ${d.toFixed(1)}`);
    if (d > 8) mal(`Nuuk: el agua fiel queda a ${d.toFixed(1)} niveles de la foto aérea`);
  }
}
// Tierra (23-11): a escala de calle es foto; su mar era el azul de atlas del plano (Nuuk z17: luz 0,26 frente a 0,05).
if (!/p\.estilo === 'satelite' \|\| p\.estilo === 'tierra', p\.estilo === 'tierra'\)\)/.test(capasSrc)) mal('src/capas.ts no da a Tierra el agua fiel a escala de calle (encima del plano)');
if (!/ID_GEBCO_TIERRA\]/.test(readFileSync(join(RAIZ, 'src/agua-viva.ts'), 'utf8'))) mal('fijarAgua no reconoce el GEBCO de Tierra como base del agua');
{
  const tie = await construirEstilo('tierra', {idioma: 'es', relieve: true, globo: false, ciudad: true});
  if (!tie.layers.some((l) => l.id === agua.ID_GEBCO_TIERRA)) mal(`Tierra sin la capa «${agua.ID_GEBCO_TIERRA}» (el agua viva no tendría profundidad)`);
}
if (agua.AGUA_SOLO_CALLE) console.log(`Estructura: GEBCO como dato en el satélite, agua viva solo de ${agua.AGUA_SOLO_CALLE[0]} a ${agua.AGUA_SOLO_CALLE[1]} m/px ` +
  `(Nuuk: zoom 11 ${mPx(64.175, 11).toFixed(1)} m/px → 0; zoom 18 ${mPx(64.175, 18).toFixed(2)} m/px → 1)`);

// ── 2) Nuuk en el navegador ────────────────────────────────────────────────────────────────────────────────────────
if (!args.includes('--sin-navegador')) {
  const dir = join(tmp, 'f'); // el cazador une --fotogramas a la raíz: se le pasa relativa
  rmSync(dir, {recursive: true, force: true});
  const r = spawnSync('node', [join(RAIZ, 'scripts/qa/cazar.mjs'), '--global', '--sin-hojas', `--informe=.tmp/prueba-agua-satelite/qa`,
    '--fotogramas=.tmp/prueba-agua-satelite/f', ...(DIST ? [`--dist=${DIST}`] : [])], {cwd: RAIZ, encoding: 'utf8', timeout: 1200000,
    env: {...process.env, EE_GLOBAL_T: '10', EE_GLOBAL_ESTILOS: 'satelite,hiperreal,tierra', EE_GLOBAL_SITIOS: 'groenlandia,marsella'}});
  for (const estilo of ['satelite', 'hiperreal', 'tierra']) {
  const f17 = join(dir, `global-groenlandia-${estilo}-t10.jpg`);
  if (!existsSync(f17)) mal(`el cazador no dio los fotogramas de Nuuk:\n${(r.stdout ?? '') + (r.stderr ?? '')}`.slice(0, 2000));
  else {
    const det = JSON.parse(spawnSync('python3', [join(RAIZ, 'execution/detector_bache.py'), f17, '--json'], {encoding: 'utf8'}).stdout)[f17];
    // Mar del cuadro (lo oscuro y azul de la banda central; la tierra de Nuuk es roca clara y verde): luz, G/B y detalle de
    // media escala (paso alto de 9 px, mediana en niveles de 0–255: el oleaje). Medido en la foto real del mismo encuadre
    // (Bing aéreo inclinado 45°): luz 0,05, G/B 0,61, detalle 1,39. Antes (main): la foto EOX ampliada ×16, detalle 0,29 y
    // en efcdd8356 borde recto 0,43; con el fondo visible de las calas del Mediterráneo, un Caribe turquesa (G/B ~1).
    const mar = JSON.parse(execFileSync('python3', ['-c', `
import json,sys
import numpy as np
from PIL import Image
from numpy.lib.stride_tricks import sliding_window_view as sw
a=np.asarray(Image.open(sys.argv[1]).convert('RGB').resize((960,540)),dtype=float)
l=a@[0.2126,0.7152,0.0722]
m=(a[...,2]>=a[...,0])&(l<64)
m[:200]=False; m[460:]=False; m[:, :200]=False; m[:, 760:]=False
p=np.pad(l,4,mode='edge'); hp=np.abs(l-sw(p,(9,9)).mean((-1,-2)))
print(json.dumps({'frac':float(m.mean()),'luz':float(l[m].mean()/255) if m.any() else None,
  'gb':float(a[...,1][m].mean()/max(a[...,2][m].mean(),1e-3)) if m.any() else None,'fino':float(np.median(hp[m])) if m.any() else None}))`, f17], {encoding: 'utf8'}));
    console.log(`Nuuk z17 ${estilo}: borde recto ${det.borde_recto} · trama ${det.trama} · nitidez ${det.nitidez} · liso ${det.liso} · ` +
      `mar ${(100 * mar.frac).toFixed(0)} % de la banda central, luz ${mar.luz?.toFixed(3)} G/B ${mar.gb?.toFixed(2)} detalle ${mar.fino?.toFixed(2)} ` +
      '(real: borde 0 · luz 0,05 · G/B 0,61 · detalle 1,39; main: detalle 0,29)');
    // El borrón y el liso del detector no se exigen aquí: la foto real del puerto ES lisa (liso 0,69) y su nitidez 7,6 sale
    // del ruido del sensor; lo que se exige es lo que la foto ampliada no tiene: oleaje (detalle ≥ 0,4) y sin bloques.
    if (mar.frac < 0.15) mal(`Nuuk z17 ${estilo}: casi no hay mar azul oscuro en el cuadro (${(100 * mar.frac).toFixed(0)} %): ¿turquesa o sin agua?`);
    if (det.borde_recto > 0.3) mal(`Nuuk z17 ${estilo}: borde recto ${det.borde_recto} (bloques del mosaico de la foto)`);
    if (det.trama > 0.3) mal(`Nuuk z17 ${estilo}: trama ${det.trama}`);
    // Luz: la de la foto aérea (0,05). Con el aire de la columna de la foto de Sentinel-2 el satélite y el hiperreal salían a
    // 0,10–0,11 y Tierra, con el azul de atlas del plano, a 0,26 (23-11).
    if (mar.luz != null && (mar.luz < 0.03 || mar.luz > 0.085)) mal(`Nuuk z17 ${estilo}: el mar sale con luz ${mar.luz.toFixed(3)} (real 0,05)`);
    if (mar.gb != null && mar.gb > 0.8) mal(`Nuuk z17 ${estilo}: mar turquesa (G/B ${mar.gb.toFixed(2)}; real 0,61)`);
    // En el hiperreal el agua es siempre la del sombreador (nunca la foto ampliada): basta con que no sea más lisa que ella
    // (0,29); su oleaje fino sobre el azul noche da 0,39 (17-11), el turquesa de antes 0,67 con las manchas del fondo.
    // Relativo a la luz del mar (23-11): al quitar el aire de la columna el mar real es la mitad de claro (luz 0,11 → 0,056) y el
    // mismo oleaje da la mitad de niveles; lo que se exige es su contraste RELATIVO. La foto EOX ampliada de main daba 0,29
    // niveles sobre luz ~0,10 (1,1 %); el oleaje del satélite y del hiperreal, 0,27 sobre 0,056 (1,9 %). Tierra (sin película)
    // lo enseña más flojo (1,0 %): se le exige no ser una lámina (su mar de antes, el azul liso del plano: 0,08 sobre 0,27, 0,1 %).
    // Franja de la orilla (29-11): agua gris azulada clara (B > R, luz 0,18–0,7) en la mitad izquierda del cuadro, donde va la
    // orilla rocosa. En Bing aéreo del mismo encuadre el agua oscura llega a las rocas: 0,2 %. En Tierra, la rampa de la costa
    // (2–45 m) dejaba ver bajo el agua su foto graduada al Blue Marble: una franja de ~40 m en escalones, el 6 % del cuadro.
    const banda = JSON.parse(execFileSync('python3', ['-c', `
import sys, numpy as np
from PIL import Image
a=np.asarray(Image.open(sys.argv[1]).convert('RGB').resize((960,540)),dtype=float)
l=a@[0.2126,0.7152,0.0722]/255
m=(a[...,2]>a[...,0]+6)&(l>0.18)&(l<0.7)
m[:, 480:]=False; m[:60]=False
print(float(m.mean()))`, f17], {encoding: 'utf8'}));
    console.log(`Nuuk z17 ${estilo}: franja clara de la orilla ${(100 * banda).toFixed(1)} % del cuadro (Bing 0,2 %; Tierra antes 6,3 %)`);
    if (estilo === 'tierra' && banda > 0.02) mal(`Nuuk z17 tierra: franja gris azulada junto a la orilla (${(100 * banda).toFixed(1)} % del cuadro > 2 %)`);
    const rel = mar.fino != null && mar.luz ? mar.fino / (mar.luz * 255) : null;
    const minRel = estilo === 'tierra' ? 0.007 : 0.015;
    if (rel != null && rel < minRel) mal(`Nuuk z17 ${estilo}: el mar no tiene oleaje (detalle ${mar.fino.toFixed(2)} = ${(100 * rel).toFixed(2)} % de su luz < ${(100 * minRel).toFixed(1)} %)`);
  }
  }
  // Puerto de Marsella en Tierra a z17 (29-11, juez absoluto del coordinador): el agua de dársena con el tono de la foto del
  // sitio. Con el color regional (el Mediterráneo abierto, agua-color.jpg a ~10 km) el Vieux-Port salía azul noche (5, 7, 19;
  // G/B 0,37); Esri del mismo encuadre: verde casi negro (en el agua oscura, sin pantalanes ni barcos: 3, 13, 10; G/B 1,30, luz
  // 0,035). Antes del agua fiel (23-11), gris azulado y claro (12, 21, 26; G/B 0,81, luz 0,076) con una franja clara en el muelle.
  const fm = join(dir, 'global-marsella-tierra-t10.jpg');
  if (!existsSync(fm)) mal('el cazador no dio el fotograma de Marsella en Tierra');
  else {
    const p = JSON.parse(execFileSync('python3', ['-c', `
import json,sys
import numpy as np
from PIL import Image
a=np.asarray(Image.open(sys.argv[1]).convert('RGB').resize((960,540)),dtype=float)
r=a[300:540,250:900].reshape(-1,3); w=r[r.sum(1)<180]  # agua oscura (fuera pantalanes, barcos y muelles claros)
m=np.median(w,0)
print(json.dumps({'frac':len(w)/len(r),'rgb':[float(v) for v in m],'gb':float(m[1]/max(m[2],1)),'luz':float(np.median(w.mean(1))/255)}))`, fm], {encoding: 'utf8'}));
    console.log(`Marsella z17 tierra, puerto: (${p.rgb.map((v) => v.toFixed(0)).join(', ')}) · G/B ${p.gb.toFixed(2)} · luz ${p.luz.toFixed(3)} (Esri, misma medida: 3, 13, 10 · 1,30 · 0,035)`);
    if (p.gb < 0.95) mal(`Marsella z17 tierra: el agua del puerto no tiene el tono de la foto (G/B ${p.gb.toFixed(2)}; Esri 1,30)`);
    if (p.luz > 0.065) mal(`Marsella z17 tierra: el agua del puerto sale clara (luz ${p.luz.toFixed(3)}; Esri 0,035)`);
  }
}
console.log(fallos ? `${fallos} FALLOS` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
