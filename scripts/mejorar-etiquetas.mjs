// Coloca el rótulo de cada país en su "centro visual" (polo de inaccesibilidad, con polylabel, ISC) cuando el punto
// de Natural Earth queda demasiado cerca del borde. Con rótulos grandes y tumbados, como los de la referencia, un punto
// pegado al borde hace que el nombre se salga al país vecino (KUWAIT acababa sobre Irak).
// Uso: node scripts/mejorar-etiquetas.mjs  (después de preparar-datos.py)
import {readFileSync, writeFileSync} from 'node:fs';
import polylabel from 'polylabel';

const raiz = new URL('../public/data/', import.meta.url).pathname;
const paises = JSON.parse(readFileSync(raiz + 'paises.geojson', 'utf8'));
const etiquetas = JSON.parse(readFileSync(raiz + 'paises-etiquetas.geojson', 'utf8'));

const area = (r) => {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return Math.abs(a / 2);
};
const dentro = ([x, y], anillo) => {
  let c = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i];
    const [xj, yj] = anillo[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const distSeg = ([px, py], [ax, ay], [bx, by]) => {
  const dx = bx - ax;
  const dy = by - ay;
  const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
/** Distancia (en grados) del punto al borde del polígono; negativa si está fuera. */
const distBorde = (p, poli) => {
  let d = Infinity;
  for (const anillo of poli) for (let i = 1; i < anillo.length; i++) d = Math.min(d, distSeg(p, anillo[i - 1], anillo[i]));
  const fuera = !dentro(p, poli[0]) || poli.slice(1).some((h) => dentro(p, h));
  return fuera ? -d : d;
};

const porIso = new Map(paises.features.map((f) => [f.properties.iso, f]));
// Dependencias y arrendamientos (TYPE Dependency/Lease de Natural Earth) que no se rotulan como un país vecino: JERSEY
// o ISLA DE MAN a tamaño de país sobre Europa parecían un error.
const DEPENDENCIAS = new Set(['JEY', 'GGY', 'IMN', 'ALA', 'FRO', 'GIB', 'BMU', 'CYM', 'VGB', 'VIR', 'AIA', 'MSR', 'TCA',
  'ABW', 'CUW', 'SXM', 'MAF', 'BLM', 'SPM', 'PYF', 'NCL', 'WLF', 'ASM', 'GUM', 'MNP', 'PRI', 'HKG', 'MAC', 'NFK', 'PCN',
  'SHN', 'FLK', 'SGS', 'IOT', 'ATF', 'HMD', 'NIU', 'COK', 'TKL', 'UMI', 'ATC', 'CLP', 'BRN-X', 'KAS', 'SAH-X']);
let movidos = 0;
for (const e of etiquetas.features) {
  const f = porIso.get(e.properties.iso);
  if (!f?.geometry) continue;
  const polis = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const mayor = polis.reduce((m, p) => (area(p[0]) > area(m[0]) ? p : m));
  const centro = polylabel(mayor, 0.01);
  const actual = distBorde(e.geometry.coordinates, mayor);
  // Se mueve si el punto de Natural Earth está fuera, a menos del 60 % de la holgura máxima posible, o si el país es
  // pequeño (< 20 grados²: Kuwait, Israel, Taiwán…), donde el rótulo grande ocupa casi todo el país y debe ir centrado.
  if (actual < 0.6 * centro.distance || area(mayor[0]) < 20) {
    e.geometry.coordinates = [Math.round(centro[0] * 1000) / 1000, Math.round(centro[1] * 1000) / 1000];
    movidos++;
  }
  // Holgura: diámetro (km) del mayor círculo que cabe en el país (polylabel). El tamaño del rótulo la usa para que
  // ISRAEL no mida lo que EGIPTO ni PALESTINA tape a sus vecinos.
  const km = 111.2 * Math.cos((centro[1] * Math.PI) / 180);
  e.properties.holgura = Math.round(2 * centro.distance * Math.min(111.2, Math.max(km, 30)));
  if (DEPENDENCIAS.has(e.properties.iso)) e.properties.dependencia = 1;
  else delete e.properties.dependencia;
}
writeFileSync(raiz + 'paises-etiquetas.geojson', JSON.stringify(etiquetas));
console.log(`Rótulos recolocados: ${movidos} de ${etiquetas.features.length}`);
