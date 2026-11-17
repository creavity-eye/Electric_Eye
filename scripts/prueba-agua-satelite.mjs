// Agua viva del estilo Satélite a escala de calle (17-11, encargo verificar-z17; hallazgo de la segunda tanda: Nuuk z17 en
// satélite era la foto EOX de 10 m ampliada ×16 en todo el mar del puerto, borrón 3,35 y borde recto 0,43 con los bloques del
// mosaico). La foto real del mismo encuadre (Bing aéreo, inclinada 45° como la cámara: Esri no tiene foto de calle en Nuuk)
// es un mar azul noche casi liso con oleaje fino (nitidez 7,6). Arreglo general (src/estilos.ts, src/agua-viva.ts):
//  1) sin navegador: el satélite carga la batimetría de GEBCO solo como DATO (capa que no pinta) y le pasa a la capa de agua
//     viva «soloCalle»; el peso del agua sale de los metros por píxel (pesoAguaCalle): 0 a escala de región en TODOS los
//     sitios del barrido (el color del mar de la foto no cambia) y 1 a escala de calle;
//  2) con navegador (salvo --sin-navegador): Nuuk en satélite por el cazador (dist/, `npm run build` antes): a z17 sin
//     borrón ni borde recto, con el mar oscuro como el de la foto real; a z10 el mar es el de la foto (sin agua viva).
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
if (!/fijarAgua\([^;]*p\.estilo === 'satelite'\)\)/s.test(capasSrc)) mal('src/capas.ts no pide el agua «solo a escala de calle» para el satélite');
if (!/'mar-atlas-continuo', ID_GEBCO_DATOS\]/.test(readFileSync(join(RAIZ, 'src/agua-viva.ts'), 'utf8'))) mal('fijarAgua no reconoce la capa de datos de GEBCO como base del agua');

// Peso del agua por metros por píxel: a escala de región (z10 del barrido = zoom 11 de MapLibre a 1080 de alto, y menos)
// 0 en todos los sitios del barrido; a escala de calle (z17 = 18) 1.
const {SITIOS_GLOBALES} = await import('./qa/global.mjs');
const mPx = (lat, z) => (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** z);
if (typeof agua.pesoAguaCalle !== 'function') mal('src/agua-viva.ts no exporta pesoAguaCalle (peso del agua por metros por píxel)');
else for (const [id, , , , lat] of SITIOS_GLOBALES) {
  for (const z of [7, 11, 12]) if (agua.pesoAguaCalle(mPx(lat, z)) > 0) mal(`${id}: agua viva a zoom ${z} (${mPx(lat, z).toFixed(1)} m/px): cambia el mar de la foto a escala de región`);
  if (agua.pesoAguaCalle(mPx(lat, 18)) < 1) mal(`${id}: sin el agua entera a escala de calle (zoom 18, ${mPx(lat, 18).toFixed(2)} m/px)`);
}
if (agua.AGUA_SOLO_CALLE) console.log(`Estructura: GEBCO como dato en el satélite, agua viva solo de ${agua.AGUA_SOLO_CALLE[0]} a ${agua.AGUA_SOLO_CALLE[1]} m/px ` +
  `(Nuuk: zoom 11 ${mPx(64.175, 11).toFixed(1)} m/px → 0; zoom 18 ${mPx(64.175, 18).toFixed(2)} m/px → 1)`);

// ── 2) Nuuk en el navegador ────────────────────────────────────────────────────────────────────────────────────────
if (!args.includes('--sin-navegador')) {
  const dir = join(tmp, 'f');
  rmSync(dir, {recursive: true, force: true});
  const r = spawnSync('node', [join(RAIZ, 'scripts/qa/cazar.mjs'), '--global', '--sin-hojas', `--informe=.tmp/prueba-agua-satelite/qa`,
    `--fotogramas=${dir}`, ...(DIST ? [`--dist=${DIST}`] : [])], {cwd: RAIZ, encoding: 'utf8', timeout: 1200000,
    env: {...process.env, EE_GLOBAL_T: '4,10', EE_GLOBAL_ESTILOS: 'satelite', EE_GLOBAL_SITIOS: 'groenlandia'}});
  const f10 = join(dir, 'global-groenlandia-satelite-t4.jpg'), f17 = join(dir, 'global-groenlandia-satelite-t10.jpg');
  if (!existsSync(f10) || !existsSync(f17)) mal(`el cazador no dio los fotogramas de Nuuk:\n${(r.stdout ?? '') + (r.stderr ?? '')}`.slice(0, 2000));
  else {
    const det = JSON.parse(spawnSync('python3', [join(RAIZ, 'execution/detector_bache.py'), f17, '--json'], {encoding: 'utf8'}).stdout)[f17];
    // Mar del cuadro: la mitad de abajo (cerca de la cámara) y lo oscuro y azul (la tierra de Nuuk es roca clara y verde).
    const mar = JSON.parse(execFileSync('python3', ['-c', `
import json,sys
import numpy as np
from PIL import Image
out={}
for f in sys.argv[1:]:
    a=np.asarray(Image.open(f).convert('RGB').resize((960,540)),dtype=float)/255
    l=a@[0.2126,0.7152,0.0722]
    m=(a[...,2]>=a[...,0])&(l<0.25)
    m[:270]=False
    out[f]={'frac':float(m[270:].mean()),'luz':float(l[m].mean()) if m.any() else None,'rb':float(a[...,0][m].mean()/max(a[...,2][m].mean(),1e-3)) if m.any() else None}
print(json.dumps(out))`, f17], {encoding: 'utf8'}))[f17];
    console.log(`Nuuk z17 satélite: nitidez ${det.nitidez} · borde recto ${det.borde_recto} · liso ${det.liso} · trama ${det.trama} · ` +
      `mar ${(100 * mar.frac).toFixed(0)} % de la mitad de abajo, luz ${mar.luz?.toFixed(3)} R/B ${mar.rb?.toFixed(2)} ` +
      '(Bing real del mismo encuadre: nitidez 7,6 · borde recto 0 · mar luz 0,05 R/B 0,10; antes: nitidez 3,35 · borde recto 0,43)');
    if (det.nitidez < 6.5) mal(`Nuuk z17: borrón en el mar (nitidez ${det.nitidez} < 6,5)`);
    if (det.borde_recto > 0.3) mal(`Nuuk z17: borde recto ${det.borde_recto} (bloques del mosaico de la foto)`);
    if (det.trama > 0.3) mal(`Nuuk z17: trama ${det.trama}`);
    if (mar.luz != null && (mar.luz < 0.04 || mar.luz > 0.2)) mal(`Nuuk z17: el mar sale con luz ${mar.luz.toFixed(3)} (real 0,05)`);
  }
}
console.log(fallos ? `${fallos} FALLOS` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
