// Uso: node --max-old-space-size=6000 scripts/preparar-oceano.mjs  (tras preparar-datos.py y preparar-batimetria.py)
// Mar con la MISMA costa que los países: mundo menos la unión de public/data/paises.geojson, y las terrazas de
// profundidad (≥200 m) recortadas a ese mar. Así el mar que se pinta encima del relieve no muerde la tierra ni deja
// huecos junto al borde del país.
//      node scripts/preparar-oceano.mjs --suavizar  (solo suaviza las terrazas ya preparadas, sin rehacer el mar)
//      node scripts/preparar-oceano.mjs --escalones (solo quita los escalones rectos de las terrazas ya preparadas)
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
/**
 * Escalones: la batimetría de Natural Earth trae tramos exactamente norte-sur o este-oeste (bordes de su rejilla de origen,
 * p. ej. el talud junto al delta del Misisipi en -89,945°, 28,3–28,5° N) que no son costa ni borde de celda: de lejos se veían como un escalón con
 * forma de tesela (Starship a 156 km). Se quitan los dos vértices de cada tramo así (casi recto, desvío ≤ 2 %) de ≥ 0,2° (~20 km) y el contorno pasa en
 * diagonal entre sus vecinos. Los tramos sobre la rejilla de 5° (bordes de celda) se respetan.
 */
const ESCALON = 0.2;
/** Giro (grados) en b del camino a → b → c. */
const giro = (a, b, c) => {
  const g = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
  return Math.abs(((g + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) * (180 / Math.PI);
};
const sinEscalones = (anillo) => {
  const n = anillo.length - 1;
  if (n < 6) return anillo;
  const quitar = new Set();
  for (let i = 0; i < n; i++) {
    const a = anillo[i], b = anillo[(i + 1) % n];
    const dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]), largo = Math.max(dx, dy);
    // Casi norte-sur o este-oeste (desvío ≤ 2 %), largo, fuera de la rejilla y de los bordes del mundo (±85,06°), y con
    // giro brusco (≥ 60°) en sus dos extremos: un peldaño, no un tramo recto natural de la curva.
    const p = anillo[(i - 1 + n) % n], q = anillo[(i + 2) % n];
    const recto = largo >= ESCALON && Math.min(dx, dy) <= 0.02 * largo && Math.abs(a[1]) < 85 && Math.abs(b[1]) < 85 &&
      !(dx === 0 && a[0] % PASO === 0) && !(dy === 0 && a[1] % PASO === 0) &&
      giro(p, a, b) >= 60 && giro(a, b, q) >= 60 &&
      // Junto al antimeridiano el tramo es el cierre del anillo en ±180°: quitarlo tiraba diagonales a través del talud
      // (Aleutianas, 179,92° 51,44° N; revisión de los 61 en docs/diagnosticos/batimetria-escalones.md).
      Math.abs(a[0]) < 179.5 && Math.abs(b[0]) < 179.5;
    if (recto) for (const j of [i, (i + 1) % n]) if (!enRejilla(anillo[j])) quitar.add(j);
  }
  if (!quitar.size || n - quitar.size < 4) return anillo;
  const out = anillo.slice(0, n).filter((_, i) => !quitar.has(i));
  out.push(out[0]);
  // Un monte submarino pequeño con techo recto perdía media forma (49,25° N -174°; 58,39° N -28°): si quitar el peldaño
  // cambia el área del anillo más de un 10 %, el peldaño es parte del rasgo y se deja.
  const area = (r) => Math.abs(r.slice(0, -1).reduce((s, p, i) => s + p[0] * r[i + 1][1] - r[i + 1][0] * p[1], 0)) / 2;
  if (Math.abs(area(out) - area(anillo)) > 0.1 * area(anillo)) return anillo;
  return out;
};
const escalones = {n: 0};
const sinEscalonesMp = (mp) => mp.map((pol) => pol.map((a) => {
  const r = sinEscalones(a);
  escalones.n += a.length - r.length;
  return r;
}));
const suavizar = (mp) => sinEscalonesMp(mp).map((pol) => pol.map((a) => chaikin(a)));
if (process.argv.includes('--escalones')) {
  // Solo quita los escalones de las terrazas ya preparadas (sin volver a suavizarlas).
  const t = JSON.parse(readFileSync(raiz + 'terrazas.geojson', 'utf8'));
  for (const f of t.features) f.geometry.coordinates = partirEnRejilla(sinEscalonesMp(f.geometry.coordinates));
  writeFileSync(raiz + 'terrazas.geojson', JSON.stringify(t));
  console.log(`terrazas sin escalones: ${escalones.n} vértices quitados`);
  process.exit(0);
}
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
