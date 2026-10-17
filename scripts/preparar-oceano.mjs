// Uso: node --max-old-space-size=6000 scripts/preparar-oceano.mjs  (tras preparar-datos.py y preparar-batimetria.py)
// Mar con la MISMA costa que los países: mundo menos la unión de public/data/paises.geojson, y las terrazas de
// profundidad (≥200 m) recortadas a ese mar. Así el mar que se pinta encima del relieve no muerde la tierra ni deja
// huecos junto al borde del país.
//      node scripts/preparar-oceano.mjs --suavizar  (solo suaviza las terrazas ya preparadas, sin rehacer el mar)
// Al final, el mar y las terrazas se parten en celdas de 5° (scripts/rejilla-poligonos.mjs): como un solo polígono del
// tamaño del mundo con miles de agujeros, MapLibre lo triangulaba mal a zoom bajo (un triángulo de mar claro encima de
// Brasil a zoom 2).
import {readFileSync, writeFileSync} from 'node:fs';
import pc from 'polygon-clipping';
import {partirEnRejilla, PASO} from './rejilla-poligonos.mjs';
const raiz = new URL('../public/data/', import.meta.url).pathname;

/**
 * Suavizado de Chaikin (una pasada) solo en los tramos largos de las curvas de profundidad (≥ 0,1°, ~11 km): la
 * batimetría de Natural Earth tiene vértices cada ~20 km y, de cerca, las terrazas parecían polígonos de aristas rectas.
 * La costa (tramos cortos, los de los países) no se toca: un vértice solo se redondea si sus dos tramos son largos.
 */
const LARGO = 0.1;
// Vértice sobre una línea de la rejilla (borde de celda): no se toca, o las celdas vecinas dejarían una rendija.
const enRejilla = ([x, y]) => x % PASO === 0 || y % PASO === 0;
const chaikin = (anillo) => {
  const n = anillo.length - 1; // cerrado: el último repite el primero
  if (n < 4) return anillo;
  const d = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = anillo[(i - 1 + n) % n];
    const p = anillo[i];
    const sig = anillo[(i + 1) % n];
    if (d(prev, p) >= LARGO && d(p, sig) >= LARGO && !enRejilla(p)) {
      out.push([p[0] * 0.75 + prev[0] * 0.25, p[1] * 0.75 + prev[1] * 0.25], [p[0] * 0.75 + sig[0] * 0.25, p[1] * 0.75 + sig[1] * 0.25]);
    } else out.push(p);
  }
  out.push(out[0]);
  return out;
};
const suavizar = (mp) => mp.map((pol) => pol.map((a) => chaikin(a)));
if (process.argv.includes('--suavizar')) {
  const t = JSON.parse(readFileSync(raiz + 'terrazas.geojson', 'utf8'));
  for (const f of t.features) f.geometry.coordinates = partirEnRejilla(suavizar(f.geometry.coordinates));
  writeFileSync(raiz + 'terrazas.geojson', JSON.stringify(t));
  console.log('terrazas suavizadas');
  process.exit(0);
}
const paises = JSON.parse(readFileSync(raiz + 'paises.geojson', 'utf8'));
const geoms = paises.features.map((f) => f.geometry).filter(Boolean)
  .map((g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates));
console.time('union');
// Unión por bloques para no reventar la memoria.
let tierra = [];
for (let i = 0; i < geoms.length; i += 20) tierra = pc.union(tierra, ...geoms.slice(i, i + 20));
console.timeEnd('union');
const mundo = [[[[-180, -85.06], [180, -85.06], [180, 85.06], [-180, 85.06], [-180, -85.06]]]];
console.time('mar');
const mar = pc.difference(mundo, tierra);
console.timeEnd('mar');
writeFileSync(raiz + 'oceano.geojson', JSON.stringify({type: 'FeatureCollection', features: [
  {type: 'Feature', properties: {}, geometry: {type: 'MultiPolygon', coordinates: partirEnRejilla(mar)}}]}));
const bat = JSON.parse(readFileSync(raiz + 'batimetria.geojson', 'utf8'));
const salida = [];
for (const f of bat.features) {
  const prof = f.properties.prof;
  if (prof < 200) continue;
  const g = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  console.time('nivel ' + prof);
  const recorte = pc.intersection(g, mar);
  console.timeEnd('nivel ' + prof);
  salida.push({type: 'Feature', properties: {prof}, geometry: {type: 'MultiPolygon', coordinates: partirEnRejilla(suavizar(recorte))}});
}
writeFileSync(raiz + 'terrazas.geojson', JSON.stringify({type: 'FeatureCollection', features: salida}));
console.log('listo');
