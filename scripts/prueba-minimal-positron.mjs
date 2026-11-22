// «Minimal» a escala de calle en los grises de Positron (17-11, encargo jarkov-marsella-z17). Verificado en el navegador:
// Marsella minimal z17 daba rayas 5,18 (umbral 5; Positron real del mismo encuadre 3,69) con un mosaico rosado de tejados de
// ~12 m que Positron no tiene: (1) la cobertura gráfica con pal=positron mezclaba la teja de la región al 30–55 % en la clase
// «construido» y (2) los edificios del plano llevaban el 30 % del tejado de la región. Positron real (OpenFreeMap) pinta
// residential rgb(234, 234, 230) y building rgb(234, 234, 229) con filo rgb(219, 219, 218): lisos y grises. Después: rayas 4,0.
// Sin red: la tesela gráfica sobre clases sintéticas y la estructura del estilo.
// Uso: node scripts/prueba-minimal-positron.mjs
import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pintarGrafico} from '../servidor/cobertura-teselas.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };

// ── 1) Casco de la cobertura gráfica: liso en Positron, mosaico de tejados en el atlas ─────────────────────────────────
const LON = 5.37, LAT = 43.2962;
const medir = (pal, z) => {
  const n = 2 ** z, x = Math.floor(((LON + 180) / 360) * n), y = Math.floor(((1 - Math.asinh(Math.tan((LAT * Math.PI) / 180)) / Math.PI) / 2) * n);
  const t = pintarGrafico(new Uint8Array(512 * 512).fill(5), z, x, y, {base: [255, 255, 255], k: 1, p: 0.3, pal});
  let s = 0, s2 = 0, sat = 0, m = 0;
  for (let o = 0; o < t.length; o += 4) {
    const L = 0.299 * t[o] + 0.587 * t[o + 1] + 0.114 * t[o + 2];
    s += L; s2 += L * L; sat += (Math.max(t[o], t[o + 1], t[o + 2]) - Math.min(t[o], t[o + 1], t[o + 2])) / 255; m++;
  }
  return {sd: Math.sqrt(s2 / m - (s / m) ** 2), sat: sat / m};
};
for (const z of [15, 17, 18]) {
  const p = medir('positron', z), a = medir('atlas', z);
  console.log(`z${z} casco: positron desviación ${p.sd.toFixed(2)} · saturación ${p.sat.toFixed(3)} | atlas ${a.sd.toFixed(2)} · ${a.sat.toFixed(3)}`);
  // Con mosaico (main 17-11): desviación 20–23 y saturación 0,08–0,09; liso con el patrón de la clase: 6,5 y 0,016.
  if (p.sd > 10 || p.sat > 0.04) mal(`z${z}: el casco de Positron lleva mosaico de tejados (desviación ${p.sd.toFixed(1)}, saturación ${p.sat.toFixed(3)})`);
  if (a.sd < 6) mal(`z${z}: el atlas perdió su mosaico de tejados (desviación ${a.sd.toFixed(1)}): la prueba no distingue`);
}

// ── 2) Edificios y usos del plano de «minimal» en los grises de Positron ─────────────────────────────────────────────
const tmp = join(RAIZ, '.tmp', 'prueba-minimal-positron');
mkdirSync(tmp, {recursive: true});
const entrada = join(tmp, 'entrada.ts'), salida = join(tmp, 'estilos.mjs');
writeFileSync(entrada, `export {construirEstilo} from '${join(RAIZ, 'src/estilos.ts')}';\nexport {CAPA_EDIFICIOS_2D} from '${join(RAIZ, 'src/ciudad2d.ts')}';\n`);
execFileSync(join(RAIZ, 'node_modules/.bin/esbuild'), [entrada, '--bundle', '--format=esm', '--platform=node', `--outfile=${salida}`,
  '--external:three', '--external:maplibre-gl', '--log-level=error', '--define:__COMPILACION__="prueba"']);
writeFileSync(salida, readFileSync(salida, 'utf8').replace(/import\.meta\.glob\(/g, '((..._a) => ({}))('));
globalThis.location = new URL('http://127.0.0.1/render.html');
globalThis.document = {baseURI: 'http://127.0.0.1/render.html'};
globalThis.fetch = async () => ({ok: false, json: async () => ({})});
const {construirEstilo, CAPA_EDIFICIOS_2D} = await import(salida);
const e = await construirEstilo('minimal', {idioma: 'es', relieve: true, globo: false, ciudades: true, ciudad: true});
const ed = e.layers.find((l) => l.id === CAPA_EDIFICIOS_2D);
if (!ed) mal('minimal: sin edificios del plano (no se puede juzgar)');
else {
  const col = ed.paint?.['fill-color'];
  console.log(`minimal: edificios ${JSON.stringify(col)} · filo ${JSON.stringify(ed.paint?.['fill-outline-color'])} · sin tejados ${ed.metadata?.['ee:sinTejados']}`);
  if (typeof col !== 'string' || col.toUpperCase() !== '#EAEAE5') mal(`minimal: los edificios no van en el gris de Positron (${JSON.stringify(col).slice(0, 80)})`);
  if (!ed.metadata?.['ee:sinTejados']) mal('minimal: actualizarTejadosRegion les volvería a poner la teja de la región');
}
const usos = e.layers.find((l) => l.id === 'plano-usos');
if (!/EAEAE6/i.test(JSON.stringify(usos?.paint?.['fill-color'] ?? ''))) mal('minimal: el construido de OSM no va en el residential de Positron');
// Los demás estilos gráficos conservan su variedad de tejados.
const atlas = await construirEstilo('atlas', {idioma: 'es', relieve: true, globo: false, ciudades: true, ciudad: true});
if (typeof atlas.layers.find((l) => l.id === CAPA_EDIFICIOS_2D)?.paint?.['fill-color'] === 'string') mal('atlas: perdió la variedad de tejados');
console.log(fallos ? `${fallos} FALLOS` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
