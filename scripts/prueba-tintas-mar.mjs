// Tintas del mar por profundidad (src/estilos.ts tintasMar, estilos gráficos: documental, geopolítico, noche, minimal):
// plataforma distinta del mar del estilo, escalones que se oscurecen sin saltos hacia atrás y profundidades de GEBCO
// en orden. Láminas: docs/img/mapas-nivel/mar-<estilo>-{antes,despues}.jpg. Uso: node scripts/prueba-tintas-mar.mjs
import {buildSync} from 'esbuild';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'tintas-'));
const sal = join(dir, 'e.mjs');
buildSync({entryPoints: ['src/tintas-mar.ts'], bundle: true, format: 'esm', platform: 'node', outfile: sal, logLevel: 'silent',
  loader: {'.png': 'empty', '.jpg': 'empty', '.css': 'empty', '.svg': 'empty', '.glsl': 'text'}});
const {tintasMar, TINTAS_MAR} = await import(pathToFileURL(sal).href);
// Mar de cada estilo: PALETAS de src/estilos.ts necesita Vite, así que se lee del fuente.
const fuente = readFileSync(process.env.FUENTE ?? 'src/estilos.ts', 'utf8');
const PALETAS = Object.fromEntries(TINTAS_MAR.map((id) => [id, {oceano: fuente.match(new RegExp(`\\n  '?${id}'?: \\{[\\s\\S]*?oceano: '(#[0-9A-Fa-f]{6})'`))?.[1]}]));
for (const id of TINTAS_MAR) if (!PALETAS[id].oceano) { console.error(`${id}: sin color de mar en PALETAS`); process.exit(1); }
rmSync(dir, {recursive: true, force: true});
const lum = (h) => { const n = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return 0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2]; };
const fallos = [];
for (const id of TINTAS_MAR) {
  const t = tintasMar(PALETAS[id].oceano);
  const cols = t.filter((x) => typeof x === 'string'), prof = t.filter((x) => typeof x === 'number');
  if (cols.length !== 8 || prof.join() !== '200,1000,2000,3000,4000,5000,6000') fallos.push(`${id}: estructura ${t.join(' ')}`);
  if (lum(cols[0]) <= lum(PALETAS[id].oceano)) fallos.push(`${id}: la plataforma no es más clara que el mar`);
  for (let i = 2; i < cols.length; i++) if (lum(cols[i]) > lum(cols[i - 1]) + 0.01) fallos.push(`${id}: escalón ${i} más claro que el anterior`);
  if (lum(cols[0]) - lum(cols[7]) < 12) fallos.push(`${id}: degradado imperceptible (${cols[0]} → ${cols[7]})`);
}
// Rejilla de cuadraditos (lámina de Taiwán, 11-11): ningún estilo puede rellenar con el azulejo de manzanas inventadas.
if (/fill-pattern['"]?\s*:\s*`mm-manzanas/.test(fuente)) fallos.push('estilos.ts: vuelve la trama de manzanas inventadas (rejilla de cuadros)');
// Realista: mar con tonos de foto en color real, no celeste brillante (golfo Pérsico, lámina mar-realista, 11-11).
const rampa = fuente.match(/const RAMPA_ALTITUD[^=]*= \[([\s\S]*?)\n\];/)?.[1] ?? '';
for (const [, m, col] of rampa.matchAll(/\[(-\d+), '(#[0-9A-Fa-f]{6})'\]/g)) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16));
  if (lum(col) > 110 || b - r > 90) fallos.push(`realista ${m} m: ${col} es celeste falso (lum ${lum(col).toFixed(0)}, B−R ${b - r})`);
}
if (!rampa) fallos.push('no encuentro RAMPA_ALTITUD');
if (fallos.length) { console.error(fallos.join('\n')); process.exit(1); }
console.log(`Tintas del mar por profundidad: OK (${TINTAS_MAR.join(', ')})`);
