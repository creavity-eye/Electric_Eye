// Sin vectores gruesos de OSM sobre la foto a escala de calle (17-11, barrido Járkov z17 en «tierra»): encima de la foto
// salían una cinta azul lisa de tramos rectos (plano-agua: un estanque de OSM, water class=pond de 44 vértices en ~1,2 km) y una raya blanca recta
// (plano-calle-servicio: un camino de tierra, service/driveway surface=unpaved) que no coincidían con lo que enseña la foto.
// A escala de calle (z ≥ 15) los cauces y las pistas de tierra los pone la foto; las calles de la ciudad siguen siendo plano.
// Comprueba, sin navegador, en los estilos de foto (tierra, satélite, hiperreal) construidos con ciudad:
//  1) ninguna capa del agua de OSM (water: estanque, río-área; waterway: arroyo) se ve a z ≥ 15 (opacidad 0 o fuera de zoom);
//  2) ninguna capa de transporte visible a z17 dibuja una pista (track) ni un camino sin asfaltar (surface=unpaved);
//  3) las calles asfaltadas de la ciudad siguen dibujándose en «tierra» (no se tira el plano entero);
//  4) control: en el atlas (estilo gráfico) el arroyo y el camino de tierra siguen (la prueba distingue).
// Uso: node scripts/prueba-vectores-foto-calle.mjs
import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createPropertyExpression, featureFilter} from '@maplibre/maplibre-gl-style-spec';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
const tmp = join(RAIZ, '.tmp', 'prueba-vectores-foto-calle');
mkdirSync(tmp, {recursive: true});
const entrada = join(tmp, 'entrada.ts'), salida = join(tmp, 'estilos.mjs');
writeFileSync(entrada, `export {construirEstilo} from '${join(RAIZ, 'src/estilos.ts')}';\n`);
execFileSync(join(RAIZ, 'node_modules/.bin/esbuild'), [entrada, '--bundle', '--format=esm', '--platform=node', `--outfile=${salida}`,
  '--external:three', '--external:maplibre-gl', '--log-level=error', '--define:__COMPILACION__="prueba"']);
writeFileSync(salida, readFileSync(salida, 'utf8').replace(/import\.meta\.glob\(/g, '((..._a) => ({}))('));
globalThis.location = new URL('http://127.0.0.1/render.html');
globalThis.document = {baseURI: 'http://127.0.0.1/render.html'};
globalThis.fetch = async () => ({ok: false, json: async () => ({})});
const {construirEstilo} = await import(salida);

const ESPEC_OP = {type: 'number', 'property-type': 'data-driven', expression: {interpolated: true, parameters: ['zoom', 'feature']}};
/** Opacidad de la capa a zoom z para el rasgo f (1 si no la fija). */
const opacidad = (l, z, f) => {
  const v = l.paint?.[l.type === 'line' ? 'line-opacity' : 'fill-opacity'];
  if (v == null) return 1;
  const ex = createPropertyExpression(v, `layers.${l.id}.paint`, ESPEC_OP);
  if (ex.result !== 'success') throw new Error(`${l.id}: ${JSON.stringify(ex.value)}`);
  return ex.value.evaluate({zoom: z}, f);
};
const visible = (l, z) => l.layout?.visibility !== 'none' && (l.minzoom ?? 0) <= z && (l.maxzoom ?? 24) > z;
/** ¿La capa dibuja el rasgo (tipo de geometría y propiedades) a zoom z? */
const dibuja = (l, z, props, tipo = 2) => {
  if (!visible(l, z)) return false;
  const f = {type: tipo, properties: props, geometry: []};
  if (l.filter && !featureFilter(l.filter, `layers.${l.id}.filter`).filter({zoom: z}, f)) return false;
  return opacidad(l, z, f) > 0.02;
};
const ARROYO = {class: 'stream', intermittent: 0};
const CAMINO_TIERRA = {class: 'service', service: 'driveway', surface: 'unpaved'};
const PISTA = {class: 'track'};
const CALLE = {class: 'minor'};
const capasDe = (e, sl, tipos = ['line']) => e.layers.filter((l) => l.source === 'ee-ciudad' && l['source-layer'] === sl && tipos.includes(l.type));
const ESTANQUE = {class: 'pond', intermittent: 0};

for (const id of ['tierra', 'satelite', 'hiperreal', 'atlas']) {
  const e = await construirEstilo(id, {idioma: 'es', relieve: true, globo: false, ciudad: true, rios: true});
  const agua = capasDe(e, 'waterway'), via = capasDe(e, 'transportation');
  const estanques = capasDe(e, 'water', ['fill', 'line']);
  const arroyo = (z) => [...agua.filter((l) => dibuja(l, z, ARROYO)), ...estanques.filter((l) => dibuja(l, z, ESTANQUE, 3))].map((l) => l.id);
  const tierraZ = (z) => via.filter((l) => dibuja(l, z, CAMINO_TIERRA) || dibuja(l, z, PISTA)).map((l) => l.id);
  const calle = via.filter((l) => dibuja(l, 17, CALLE)).map((l) => l.id);
  console.log(`${id}: agua de OSM z15/z17 [${arroyo(15)}]/[${arroyo(17)}] · camino de tierra z17 [${tierraZ(17)}] · calle z17 [${calle}]`);
  if (id === 'atlas') {
    if (!arroyo(17).some((x) => x === 'plano-agua') || !arroyo(17).some((x) => x === 'plano-cauces') || !tierraZ(17).length)
      mal('control: el atlas ya no dibuja el estanque, el arroyo o el camino de tierra (la prueba no distingue)');
    continue;
  }
  for (const z of [15, 16, 17, 18]) if (arroyo(z).length) mal(`${id} z${z}: agua de OSM (estanque o arroyo) encima de la foto (${arroyo(z)})`);
  // A escala de región sí: en «tierra» el agua de OSM sigue a z12 (no se tira el agua del plano entera).
  if (id === 'tierra' && !arroyo(12).includes('plano-agua')) mal('tierra z12: sin el agua de OSM a escala de región');
  if (tierraZ(17).length) mal(`${id} z17: pistas y caminos de tierra de OSM encima de la foto (${tierraZ(17)})`);
  if (id === 'tierra' && !calle.length) mal('tierra z17: sin calles de ciudad (el plano no debe desaparecer)');
}
console.log(fallos ? `${fallos} FALLOS` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
