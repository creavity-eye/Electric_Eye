// Prueba corta (< 1 min) de los ferrocarriles históricos. Falla si:
//  · una pieza (src/ferrocarriles-historicos.ts) no tiene fuente, url, periodo válido, nombre_en o referencia visual con
//    licencia y archivo en docs/img/ref-ferrocarriles/;
//  · un tramo de public/data/ferrocarriles/*.geojson no tiene año, fuente de la fecha, url, geometría y licencia (los
//    británicos, además, fecha completa AAAA-MM-DD);
//  · un escenario usa una pieza ferroviaria fuera de su periodo (anacronismo): el año es el `anio` del elemento o, sin él,
//    el de la última {tipo: 'epoca'} anterior a su `desde`; sin año alguno, también falla.
// Uso: node scripts/prueba-ferrocarriles.mjs
import {build} from 'esbuild';
import {existsSync, mkdtempSync, readFileSync, readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const RAIZ = new URL('..', import.meta.url).pathname;
const fallos = [];
const mal = (m) => fallos.push(m);

// 1. Piezas
const dir = mkdtempSync(join(tmpdir(), 'ferro-'));
const salida = join(dir, 'f.mjs');
await build({entryPoints: [join(RAIZ, 'src/ferrocarriles-historicos.ts')], bundle: true, format: 'esm', platform: 'node', outfile: salida,
  logLevel: 'error', nodePaths: [join(RAIZ, 'node_modules')]});
const {FERROCARRILES_HISTORICOS: F} = await import(pathToFileURL(salida).href);
for (const [k, p] of Object.entries(F)) {
  if (!p.fuente || p.fuente.length < 20) mal(`pieza ${k}: sin fuente de medidas`);
  if (!/^https:\/\//.test(p.url_fuente ?? '')) mal(`pieza ${k}: sin url de la fuente`);
  if (!p.nombre_en) mal(`pieza ${k}: sin nombre_en`);
  const [a, b] = p.periodo ?? [];
  if (!(a >= 1750 && b >= a)) mal(`pieza ${k}: periodo inválido ${p.periodo}`);
  const r = p.referencia ?? {};
  if (!r.licencia || /pendiente/i.test(`${r.licencia} ${r.autor}`)) mal(`pieza ${k}: referencia visual sin licencia/autor (${r.commons ?? '—'})`);
  if (!/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(r.commons ?? '')) mal(`pieza ${k}: referencia sin página de Commons`);
  if (!r.archivo || !existsSync(join(RAIZ, r.archivo))) mal(`pieza ${k}: falta el archivo de referencia ${r.archivo}`);
  if (!(p.metros?.length === 3 && p.metros.every((v) => v > 0))) mal(`pieza ${k}: sin medidas`);
}
// La referencia tiene que ser de ESTA pieza: el archivo no lo comparte otra pieza y su nombre (sin extensión) está hecho
// de palabras de la clave («chaldron.jpg» para vagon-chaldron-1825; «locomotion.jpg» no vale para una vía).
const usosRef = new Map();
for (const [k, p] of Object.entries(F)) {
  const base = (p.referencia?.archivo ?? '').split('/').pop().replace(/\.[a-z]+$/i, '');
  usosRef.set(base, [...(usosRef.get(base) ?? []), k]);
  const palabras = base.split('-');
  if (!palabras.every((w) => k.split('-').includes(w))) mal(`pieza ${k}: la referencia «${base}» no es de esta pieza`);
}
for (const [base, ks] of usosRef) if (ks.length > 1) mal(`referencia «${base}» compartida por ${ks.join(', ')}: cada pieza, la suya`);
console.log(`Piezas: ${Object.keys(F).length}`);

// 2. Líneas
const dl = join(RAIZ, 'public/data/ferrocarriles');
let tramos = 0;
for (const f of readdirSync(dl).filter((n) => n.endsWith('.geojson'))) {
  const g = JSON.parse(readFileSync(join(dl, f), 'utf8'));
  for (const [i, r] of g.features.entries()) {
    tramos++;
    const p = r.properties ?? {};
    const id = `${f}#${p.id ?? i} (${p.nombre})`;
    if (!Number.isInteger(p.anio)) mal(`línea ${id}: sin año de apertura`);
    if (!p.fuente_fecha || !/^https:\/\//.test(p.url_fecha ?? '')) mal(`línea ${id}: sin fuente de la fecha`);
    if (!p.fuente_geometria || !/^https:\/\//.test(p.url_geometria ?? '')) mal(`línea ${id}: sin fuente de la geometría`);
    if (!p.licencia) mal(`línea ${id}: sin licencia`);
    if (p.pais === 'GBR' && !/^\d{4}-\d{2}-\d{2}$/.test(p.apertura ?? '')) mal(`línea ${id}: sin fecha de apertura completa`);
    if (!r.geometry?.coordinates?.length) mal(`línea ${id}: sin geometría`);
  }
}
console.log(`Tramos: ${tramos}`);

// 3. Escenarios: ninguna pieza fuera de su época.
const {ESCENARIOS} = await import(pathToFileURL(join(RAIZ, 'scripts/escenarios/escenarios.mjs')).href);
// Control negativo: un Rocket en 1850 y una vía de 1825 sin año tienen que salir como fallo (si no, la prueba no prueba).
const CONTROL = {id: '_control', elementos: [{tipo: 'modelo', modelo: 'loco-rocket-1829', anio: 1850, desde: 1}, {tipo: 'modelo', modelo: 'via-vientre-pez-1825', desde: 1}]};
let usos = 0;
for (const e of [...ESCENARIOS, CONTROL]) {
  const epocas = e.elementos.filter((x) => x.tipo === 'epoca').sort((a, b) => a.desde - b.desde);
  for (const el of e.elementos) {
    if (el.tipo !== 'modelo' || !F[el.modelo]) continue;
    usos++;
    const anio = el.anio ?? epocas.filter((x) => x.desde <= el.desde).at(-1)?.anio;
    const [a, b] = F[el.modelo].periodo;
    if (anio == null) mal(`escenario ${e.id}: ${el.modelo} sin año (pon \`anio\` o una época)`);
    else if (anio < a || anio > b) mal(`escenario ${e.id}: ${el.modelo} (${a}–${b}) en ${anio}: anacronismo`);
  }
}
const control = fallos.filter((f) => f.startsWith('escenario _control'));
if (control.length !== 2) mal(`el control de anacronismos no falla como debe (${control.length} de 2)`);
fallos.splice(0, fallos.length, ...fallos.filter((f) => !f.startsWith('escenario _control')));
console.log(`Usos de piezas ferroviarias en escenarios: ${usos - 2} (control de anacronismo: ${control.length}/2 detectados)`);

if (fallos.length) {
  console.log(`\nFALLOS (${fallos.length}):\n- ${fallos.join('\n- ')}`);
  process.exit(1);
}
console.log('\nFerrocarriles: TODO BIEN');
