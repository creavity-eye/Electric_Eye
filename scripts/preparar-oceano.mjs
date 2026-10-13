// Uso: node --max-old-space-size=6000 scripts/preparar-oceano.mjs  (tras preparar-datos.py y preparar-batimetria.py)
// Mar con la MISMA costa que los países: mundo menos la unión de public/data/paises.geojson, y las terrazas de
// profundidad (≥200 m) recortadas a ese mar. Así el mar que se pinta encima del relieve no muerde la tierra ni deja
// huecos junto al borde del país.
import {readFileSync, writeFileSync} from 'node:fs';
import pc from 'polygon-clipping';
const raiz = new URL('../public/data/', import.meta.url).pathname;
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
const r = (mp) => mp.map((p) => p.map((a) => a.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000])));
writeFileSync(raiz + 'oceano.geojson', JSON.stringify({type: 'FeatureCollection', features: [
  {type: 'Feature', properties: {}, geometry: {type: 'MultiPolygon', coordinates: r(mar)}}]}));
const bat = JSON.parse(readFileSync(raiz + 'batimetria.geojson', 'utf8'));
const salida = [];
for (const f of bat.features) {
  const prof = f.properties.prof;
  if (prof < 200) continue;
  const g = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  console.time('nivel ' + prof);
  const recorte = pc.intersection(g, mar);
  console.timeEnd('nivel ' + prof);
  salida.push({type: 'Feature', properties: {prof}, geometry: {type: 'MultiPolygon', coordinates: r(recorte)}});
}
writeFileSync(raiz + 'terrazas.geojson', JSON.stringify({type: 'FeatureCollection', features: salida}));
console.log('listo');
