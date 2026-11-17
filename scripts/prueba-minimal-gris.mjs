// «Minimal» gris también a escala de calle (17-11, barrido Marsella z17: BACHE por rayas 5,18; Positron real del mismo
// encuadre 3,69, scripts/qa/referencias-detector/sano-positron-real-marsella-minimal-z17.jpg). El suelo era un moteado rosa
// pardo de manchas de tejado de ~12 m en filas: la clase «construido» de la cobertura (pal=positron) mezclaba al 55 % la teja
// de la región (servidor/cobertura-teselas.mjs, pintarGrafico) y los edificios del plano llevaban un 30 % de esa teja
// (src/ciudad2d.ts, colorEdificios2d). Positron pinta landuse_residential rgb(234, 234, 230) liso y building en gris.
// Comprueba, sin navegador:
//  1) la tesela gráfica de Marsella z17 toda «construido» en pal=positron sale gris (croma ≤ 6 niveles) y lisa a 12 m
//     (desviación de bloques ≤ 4 niveles), y la misma en pal=atlas conserva sus tejados (control: la medida distingue);
//  2) el estilo minimal construido pinta los edificios del plano de un solo gris (sin teja) y lo marca para que
//     actualizarTejadosRegion no le vuelva a meter la teja; el atlas sigue con teja (control).
// Uso: node scripts/prueba-minimal-gris.mjs
import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pintarGrafico} from '../servidor/cobertura-teselas.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };

// ── 1) Tesela de la cobertura gráfica ───────────────────────────────────────────────────────────────────────────────
const LON = 5.37, LAT = 43.296, Z = 17, n = 2 ** Z;
const X = Math.floor(((LON + 180) / 360) * n), Y = Math.floor(((1 - Math.asinh(Math.tan((LAT * Math.PI) / 180)) / Math.PI) / 2) * n);
const clases = new Uint8Array(512 * 512).fill(5); // todo «construido» (ESA WorldCover 50)
const medir = (t) => {
  let croma = 0, k = 0;
  const B = 12, nb = 256 / B | 0, medias = [];
  for (let by = 0; by < nb; by++) for (let bx = 0; bx < nb; bx++) {
    let s = 0, c = 0;
    for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) {
      const o = ((by * B + j) * 256 + bx * B + i) * 4;
      if (!t[o + 3]) continue;
      const [r, g, b] = [t[o], t[o + 1], t[o + 2]];
      croma += Math.max(r, g, b) - Math.min(r, g, b); k++;
      s += 0.2126 * r + 0.7152 * g + 0.0722 * b; c++;
    }
    if (c) medias.push(s / c);
  }
  const m = medias.reduce((a, b) => a + b, 0) / medias.length;
  return {croma: croma / Math.max(1, k), bloques: Math.sqrt(medias.reduce((a, b) => a + (b - m) ** 2, 0) / medias.length)};
};
const gris = medir(pintarGrafico(clases, Z, X, Y, {base: [255, 255, 255], k: 1, p: 0.3, pal: 'positron'}));
const atlas = medir(pintarGrafico(clases, Z, X, Y, {base: [245, 226, 209], k: 0.55, p: 0.6, pal: 'atlas'}));
console.log(`Marsella z17, «construido»: positron croma ${gris.croma.toFixed(1)} · bloques de 12 m ${gris.bloques.toFixed(1)} | atlas (control) croma ${atlas.croma.toFixed(1)} · bloques ${atlas.bloques.toFixed(1)}`);
if (gris.croma > 6) mal(`minimal: el suelo urbano no es gris (croma ${gris.croma.toFixed(1)} > 6; Positron: 4)`);
if (gris.bloques > 4) mal(`minimal: el suelo urbano va a manchas de tejado (desviación de bloques de 12 m ${gris.bloques.toFixed(1)} > 4)`);
if (!(atlas.croma > 10 && atlas.bloques > 4)) mal(`control: el atlas ya no lleva tejados (croma ${atlas.croma.toFixed(1)}, bloques ${atlas.bloques.toFixed(1)}): la medida no distingue`);

// ── 2) Edificios del plano ─────────────────────────────────────────────────────────────────────────────────────────
const tmp = join(RAIZ, '.tmp', 'prueba-minimal-gris');
mkdirSync(tmp, {recursive: true});
const entrada = join(tmp, 'entrada.ts'), salida = join(tmp, 'estilos.mjs');
writeFileSync(entrada, `export {construirEstilo} from '${join(RAIZ, 'src/estilos.ts')}';\nexport {actualizarTejadosRegion} from '${join(RAIZ, 'src/ciudad2d.ts')}';\n`);
execFileSync(join(RAIZ, 'node_modules/.bin/esbuild'), [entrada, '--bundle', '--format=esm', '--platform=node', `--outfile=${salida}`,
  '--external:three', '--external:maplibre-gl', '--log-level=error', '--define:__COMPILACION__="prueba"']);
writeFileSync(salida, readFileSync(salida, 'utf8').replace(/import\.meta\.glob\(/g, '((..._a) => ({}))('));
globalThis.location = new URL('http://127.0.0.1/render.html');
globalThis.document = {baseURI: 'http://127.0.0.1/render.html'};
globalThis.fetch = async () => ({ok: false, json: async () => ({})});
const {construirEstilo, actualizarTejadosRegion} = await import(salida);
const hexGris = (c) => { const m = /^#([0-9a-f]{6})$/i.exec(c); if (!m) return null; const v = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)); return Math.max(...v) - Math.min(...v); };
for (const id of ['minimal', 'atlas']) {
  const e = await construirEstilo(id, {idioma: 'es', relieve: true, globo: false, ciudad: true});
  const ed = e.layers.find((l) => l.id === 'plano-edificios');
  if (!ed) { mal(`${id}: sin capa de edificios del plano`); continue; }
  const color = ed.paint['fill-color'];
  // Mapa simulado: lo que actualizarTejadosRegion le pinte al plano.
  const pintado = [];
  const mapa = {getLayer: (k) => (k === 'plano-edificios' ? ed : undefined), setPaintProperty: (k, p, v) => pintado.push([k, p, v])};
  actualizarTejadosRegion(mapa, LON, LAT);
  if (id === 'minimal') {
    const c = typeof color === 'string' ? hexGris(color) : null;
    console.log(`minimal: edificios ${JSON.stringify(color).slice(0, 40)} (croma ${c}) · repintados por región: ${pintado.length}`);
    if (c == null) mal('minimal: los edificios llevan la teja de la región (un color por edificio)');
    else if (c > 8) mal(`minimal: los edificios no son grises (croma ${c})`);
    if (pintado.length) mal('minimal: actualizarTejadosRegion vuelve a meter la teja en los edificios');
  } else {
    console.log(`atlas (control): edificios con teja por edificio ${Array.isArray(color)} · repintados por región: ${pintado.length}`);
    if (!Array.isArray(color) || !pintado.length) mal('control: el atlas perdió la teja de la región en los edificios');
  }
}
console.log(fallos ? `${fallos} FALLOS` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
