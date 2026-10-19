// Rumbo de los monumentos sin rumbo conocido (rumbo 0 en src/hitos-registro.ts), medido en el contorno real del edificio en
// las teselas de OpenFreeMap (las mismas del editor; © OpenStreetMap contributors, ODbL): el edificio de la capa building que
// contiene el punto del monumento (o el mayor a menos de medio radio), su rectángulo mínimo y, con las medidas del modelo
// (metros [x, y, z] del catálogo), el rumbo del eje +y que lo pone encima del contorno. Solo propone un rumbo si la huella de OSM y
// la del modelo se parecen (área entre ×0,4 y ×2,5 y la misma forma: alargada o casi cuadrada); el sentido de la fachada queda
// incierto ±180° (±90° en plantas casi cuadradas). Sin red no hace nada.
// Uso: node scripts/monumentos-mas/rumbos.mjs [--aplicar]   (con --aplicar escribe los rumbos en src/hitos-registro.ts)
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {VectorTile} from '@mapbox/vector-tile';
import * as pbfMod from 'pbf';

const Pbf = pbfMod.default ?? pbfMod.PbfReader;
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const aplicar = process.argv.includes('--aplicar');
const fRegistro = join(raiz, 'src', 'hitos-registro.ts');
const registro = readFileSync(fRegistro, 'utf8');

// Registro: clave, posición, rumbo y radio (lectura textual: el archivo es TypeScript sin dependencias de ejecución).
const hitos = [...registro.matchAll(/^ {2}'([a-z0-9-]+)': \{nombre: '[^']*', ciudad: '[^']*', en: \[(-?[\d.]+), (-?[\d.]+)\], rumbo: (-?[\d.A-Z_]+), radio: ([\d.]+)/gm)]
  .map((m) => ({clave: m[1], lon: +m[2], lat: +m[3], rumbo: m[4], radio: +m[5]}));
// La nota de cada uno (las cadenas tras «nota:» hasta el final de su entrada).
for (const h of hitos) {
  const ini = registro.search(new RegExp(`^ {2}'${h.clave}': \\{`, 'm'));
  const bloque = registro.slice(ini, ini + /\},?\n/.exec(registro.slice(ini)).index);
  h.nota = [...(bloque.split('nota:')[1] ?? '').matchAll(/'([^']*)'/g)].map((m) => m[1]).join('');
}
// Correcciones de posición contrastadas (src/hitos-precision.ts): el punto que usa el editor.
const precision = readFileSync(join(raiz, 'src', 'hitos-precision.ts'), 'utf8');
for (const h of hitos) {
  const m = precision.match(new RegExp(`'${h.clave}': \\{[^\\n]*"en":\\[(-?[\\d.]+),(-?[\\d.]+)\\]`));
  if (m) [h.lon, h.lat] = [+m[1], +m[2]];
}
// Medidas de los modelos: metros [x, y, z] de cada clave en los módulos de monumentos.
const metros = {};
for (const f of readdirSync(join(raiz, 'src')).filter((f) => /^monumentos-.*\.ts$/.test(f))) {
  for (const m of readFileSync(join(raiz, 'src', f), 'utf8').matchAll(/'([a-z0-9-]+)': \{nombre: '[^']*', ciudad: '[^']*', metros: \[([\d.]+), ([\d.]+), ([\d.]+)\]/g)) {
    metros[m[1]] = [+m[2], +m[3]];
  }
}

const tj = JSON.parse(execFileSync('curl', ['-sS', '-m', '30', 'https://tiles.openfreemap.org/planet'], {encoding: 'utf8'}));
const cache = join(raiz, '.tmp', 'rumbos-teselas');
mkdirSync(cache, {recursive: true});
const tesela = (z, x, y) => {
  const f = join(cache, `${z}-${x}-${y}.pbf`);
  if (!existsSync(f)) execFileSync('curl', ['-sS', '-f', '--compressed', '-m', '60', '--retry', '3', '-o', f, tj.tiles[0].replace('{z}', z).replace('{x}', x).replace('{y}', y)]);
  return new VectorTile(new Pbf(readFileSync(f)));
};

/** Envolvente convexa (monótona de Andrew) de puntos en metros. */
const envolvente = (p) => {
  const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cruz = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const abajo = [], arriba = [];
  for (const q of s) { while (abajo.length >= 2 && cruz(abajo.at(-2), abajo.at(-1), q) <= 0) abajo.pop(); abajo.push(q); }
  for (const q of s.reverse()) { while (arriba.length >= 2 && cruz(arriba.at(-2), arriba.at(-1), q) <= 0) arriba.pop(); arriba.push(q); }
  return abajo.slice(0, -1).concat(arriba.slice(0, -1));
};
/** Rectángulo mínimo: ángulo de su lado largo (radianes desde +x) y medidas. */
const rectanguloMinimo = (p) => {
  const h = envolvente(p);
  let mejor = null;
  for (let i = 0; i < h.length; i++) {
    const [a, b] = [h[i], h[(i + 1) % h.length]];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const c = Math.cos(ang), s = Math.sin(ang);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, y] of h) { const u = x * c + y * s, v = -x * s + y * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const area = (u1 - u0) * (v1 - v0);
    if (!mejor || area < mejor.area) mejor = {area, ang, l1: u1 - u0, l2: v1 - v0};
  }
  if (mejor.l2 > mejor.l1) mejor = {...mejor, ang: mejor.ang + Math.PI / 2, l1: mejor.l2, l2: mejor.l1};
  return mejor;
};
const areaPoligono = (p) => Math.abs(p.reduce((s, [x, y], i) => { const [x2, y2] = p[(i + 1) % p.length]; return s + x * y2 - x2 * y; }, 0)) / 2;
const dentro = (p, x, y) => {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
};

const filas = [];
for (const h of hitos) {
  if (h.rumbo !== '0' || !metros[h.clave]) continue;
  const z = 14, n = 2 ** z;
  const kx = 111320 * Math.cos((h.lat * Math.PI) / 180), ky = 110540;
  const tx = Math.floor(((h.lon + 180) / 360) * n);
  const ty = Math.floor(((1 - Math.log(Math.tan((h.lat * Math.PI) / 180) + 1 / Math.cos((h.lat * Math.PI) / 180)) / Math.PI) / 2) * n);
  const cand = [];
  for (let x = tx - 1; x <= tx + 1; x++) for (let y = ty - 1; y <= ty + 1; y++) {
    let t;
    try { t = tesela(z, x, y); } catch { continue; }
    const L = t.layers.building;
    if (!L) continue;
    for (let i = 0; i < L.length; i++) {
      const f = L.feature(i);
      if ((f.properties.render_min_height ?? 0) > 2) continue;
      const g = f.toGeoJSON(x, y, z).geometry;
      const polis = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      for (const pol of polis) {
        const p = pol[0].slice(0, -1).map(([lo, la]) => [(lo - h.lon) * kx, (la - h.lat) * ky]);
        if (p.length < 3) continue;
        const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cy = p.reduce((s, q) => s + q[1], 0) / p.length;
        const d = dentro(p, 0, 0) ? 0 : Math.hypot(cx, cy);
        if (d > h.radio * 0.5) continue;
        cand.push({p, d, area: areaPoligono(p), id: f.id});
      }
    }
  }
  // Las teselas cortan los edificios por sus bordes: se juntan los trozos del mismo id.
  const porId = new Map();
  for (const c of cand) { const e = porId.get(c.id); if (e) { e.p.push(...c.p); e.area += c.area; e.d = Math.min(e.d, c.d); } else porId.set(c.id, {...c, p: [...c.p]}); }
  const lista = [...porId.values()].sort((a, b) => a.d - b.d || b.area - a.area);
  const [mx, my] = metros[h.clave];
  const fila = {clave: h.clave, modelo: `${mx}×${my}`, osm: null, propuesta: null, motivo: ''};
  if (!lista.length) { fila.motivo = 'sin edificio en OSM'; filas.push(fila); continue; }
  const e = lista.find((c) => c.d === 0) ?? lista.sort((a, b) => b.area - a.area)[0];
  const r = rectanguloMinimo(e.p);
  fila.osm = `${r.l1.toFixed(0)}×${r.l2.toFixed(0)}`;
  const aModelo = mx * my, aOsm = r.l1 * r.l2;
  const alargadoM = Math.max(mx, my) / Math.min(mx, my) > 1.25, alargadoO = r.l1 / r.l2 > 1.25;
  if (aOsm < aModelo * 0.4 || aOsm > aModelo * 2.5) { fila.motivo = `huella distinta (OSM ${aOsm.toFixed(0)} m², modelo ${aModelo.toFixed(0)} m²)`; filas.push(fila); continue; }
  if (alargadoM !== alargadoO) { fila.motivo = 'forma distinta (alargada / cuadrada)'; filas.push(fila); continue; }
  // Rumbo del lado largo de OSM (desde el norte, horario), de 0 a 180.
  const rLargo = (((90 - (r.ang * 180) / Math.PI) % 180) + 180) % 180;
  // El eje largo del modelo es y si my ≥ mx; si es x, el +y queda 90° antes.
  let rumbo = my >= mx ? rLargo : (rLargo + 90) % 180;
  if (!alargadoM) rumbo %= 90;
  // Si la nota ya dice hacia dónde mira (fachada, frente, eje…), el rumbo 0 era intencionado: de los equivalentes (cada 180° o
  // 90°) se toma el más cercano a 0 y solo si no se aparta más de 25° (si no, se informa y se deja).
  const periodo = alargadoM ? 180 : 90;
  const documentado = /mira|frente|fachada|eje|orientad|plano de/i.test(h.nota ?? '');
  if (documentado) {
    const cerca = ((rumbo + periodo / 2) % periodo) - periodo / 2;
    if (Math.abs(cerca) > 25) { fila.motivo = `OSM da ${Math.round(rumbo)}° (cada ${periodo}°) y la nota fija otra orientación: se deja`; filas.push(fila); continue; }
    rumbo = (cerca + 360) % 360;
  }
  fila.propuesta = Math.round(rumbo) % 360;
  fila.motivo = alargadoM ? 'eje largo de OSM; sentido de la fachada ±180°' : 'lados de OSM; planta casi cuadrada, ±90°';
  if (documentado) fila.motivo = `lados de OSM, el más cercano a la orientación de la nota`;
  filas.push(fila);
}
for (const f of filas) console.log(`${f.clave.padEnd(34)} modelo ${f.modelo.padEnd(10)} OSM ${String(f.osm).padEnd(10)} → ${f.propuesta ?? '—'}  ${f.motivo}`);
const conRumbo = filas.filter((f) => f.propuesta !== null && f.propuesta !== 0);
console.log(`${filas.length} monumentos con rumbo 0; ${conRumbo.length} con rumbo medido en OSM`);
if (aplicar) {
  let txt = registro;
  for (const f of conRumbo) {
    const ini = txt.search(new RegExp(`^ {2}'${f.clave}': \\{`, 'm'));
    // Fin del bloque: la primera línea que acaba en «},» desde el principio de la entrada.
    const m = /\},?\n/m.exec(txt.slice(ini));
    const finBloque = ini + m.index;
    let bloque = txt.slice(ini, finBloque);
    bloque = bloque.replace(/rumbo: 0,/, `rumbo: ${f.propuesta},`);
    const extra = `rumbo ${f.propuesta}° del contorno de OSM en OpenFreeMap (scripts/monumentos-mas/rumbos.mjs: ${f.motivo})`;
    if (/nota: /.test(bloque)) {
      bloque = bloque.replace(/;? ?rumbo incierto(?: ±\d+°)?/, '');
      // Al final de la última cadena de la nota.
      const k = bloque.lastIndexOf("'");
      bloque = `${bloque.slice(0, k)}; ${extra}${bloque.slice(k)}`;
    } else bloque += `,\n    nota: '${extra}'`;
    txt = txt.slice(0, ini) + bloque + txt.slice(finBloque);
  }
  writeFileSync(fRegistro, txt);
  console.log(`escrito ${fRegistro}`);
}
