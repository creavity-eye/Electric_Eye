// Teselas REALES para el banco de la ciudad 3D: el ejemplo de Florencia del repositorio de PMTiles (Protomaps,
// datos © OpenStreetMap contributors, ODbL), que sí se puede bajar desde aquí (raw.githubusercontent.com). Trae el
// centro histórico de verdad (Duomo, Arno, Ponte Vecchio, cada edificio con su altura de OSM) con el esquema de
// Protomaps; aquí se pasa al de OpenMapTiles, el de OpenFreeMap (layers building, transportation, water, waterway,
// landcover, landuse; campos class, subclass, brunnel, render_height…), y se escribe .tmp/florencia.json para el banco
// (scripts/ciudades-3d/main.ts, ?ciudad=florencia).
// Uso: node scripts/ciudades-3d/florencia.mjs
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {VectorTile} from '@mapbox/vector-tile';
import polygonClipping from 'polygon-clipping';
import * as pbfMod from 'pbf';
const Pbf = pbfMod.default ?? pbfMod.PbfReader;

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const tmp = join(raiz, '.tmp');
mkdirSync(tmp, {recursive: true});
const archivo = join(tmp, 'firenze.pmtiles');
const URL_PM = 'https://raw.githubusercontent.com/protomaps/PMTiles/main/spec/v3/protomaps(vector)ODbL_firenze.pmtiles';
if (!existsSync(archivo)) {
  const r = await fetch(URL_PM);
  if (!r.ok) throw new Error(`No pude bajar ${URL_PM}: ${r.status}`);
  writeFileSync(archivo, Buffer.from(await r.arrayBuffer()));
}
const b = readFileSync(archivo);

// ── PMTiles v3 (lector mínimo: cabecera, directorio raíz sin hojas, gzip) ───────────
const u64 = (o) => Number(b.readBigUInt64LE(o));
if (b.toString('latin1', 0, 7) !== 'PMTiles' || b[7] !== 3) throw new Error('no es PMTiles v3');
const H = {rootOff: u64(8), rootLen: u64(16), dataOff: u64(56), leafLen: u64(48)};
if (H.leafLen) throw new Error('este lector no sigue directorios hoja');
const leerVarint = (buf, p) => {
  let v = 0, s = 1, x;
  do { x = buf[p.i++]; v += (x & 0x7f) * s; s *= 128; } while (x & 0x80);
  return v;
};
const dir = gunzipSync(b.subarray(H.rootOff, H.rootOff + H.rootLen));
const p = {i: 0};
const n = leerVarint(dir, p);
const e = Array.from({length: n}, () => ({}));
let id = 0;
for (const x of e) { id += leerVarint(dir, p); x.id = id; }
for (const x of e) x.run = leerVarint(dir, p);
for (const x of e) x.len = leerVarint(dir, p);
for (let k = 0; k < n; k++) {
  const v = leerVarint(dir, p);
  e[k].off = v === 0 && k > 0 ? e[k - 1].off + e[k - 1].len : v - 1;
}
// Id de Hilbert → z/x/y.
const zxy = (t) => {
  let acc = 0, z = 0;
  for (; z < 32; z++) {
    const c = 4 ** z;
    if (acc + c > t) break;
    acc += c;
  }
  const nn = 2 ** z;
  let pos = t - acc, x = 0, y = 0;
  for (let s = 1; s < nn; s *= 2) {
    const rx = 1 & (pos / 2), ry = 1 & (pos ^ rx);
    if (ry === 0) {
      if (rx === 1) { x = s - 1 - x; y = s - 1 - y; }
      [x, y] = [y, x];
    }
    x += s * rx; y += s * ry;
    pos = Math.floor(pos / 4);
  }
  return [z, x, y];
};
const teselas = e.map((x) => ({...x, zxy: zxy(x.id)}));
const zmax = Math.max(...teselas.map((t) => t.zxy[0]));
const usadas = teselas.filter((t) => t.zxy[0] === zmax);

// ── Protomaps → OpenMapTiles ────────────────────────────────────────────────────────
const salida = {building: [], transportation: [], water: [], waterway: [], landcover: [], landuse: [], park: [], poi: []};
const CLASE_VIA = {motorway: 'motorway', trunk: 'trunk', primary: 'primary', secondary: 'secondary', tertiary: 'tertiary',
  residential: 'minor', unclassified: 'minor', living_street: 'minor', road: 'minor', service: 'service', track: 'track',
  pedestrian: 'path', footway: 'path', path: 'path', cycleway: 'path', steps: 'path', bridleway: 'path', busway: 'busway'};
const LANDUSE = {residential: 'residential', commercial: 'commercial', retail: 'retail', industrial: 'industrial', railway: 'railway',
  cemetery: 'cemetery', hospital: 'hospital', school: 'school', university: 'university', college: 'college', stadium: 'stadium',
  pitch: 'pitch', playground: 'playground', military: 'military', parking: 'parking'};
const VERDE = {park: 'park', garden: 'garden', grass: 'grass', meadow: 'meadow', recreation_ground: 'recreation_ground',
  village_green: 'village_green', wood: 'wood', forest: 'forest', scrub: 'scrub', golf_course: 'golf_course', allotments: 'allotments'};
let nId = 1;
const cuenta = {};
for (const t of usadas) {
  let d = b.subarray(H.dataOff + t.off, H.dataOff + t.off + t.len);
  if (d[0] === 0x1f) d = gunzipSync(d);
  const vt = new VectorTile(new Pbf(d));
  const [z, x, y] = t.zxy;
  const lon = (k) => (k / 2 ** z) * 360 - 180;
  const lat = (k) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * k) / 2 ** z))) * 180) / Math.PI;
  const caja = [[[lon(x), lat(y + 1)], [lon(x + 1), lat(y + 1)], [lon(x + 1), lat(y)], [lon(x), lat(y)], [lon(x), lat(y + 1)]]];
  for (const [nombre, capa] of Object.entries(vt.layers)) {
    for (let i = 0; i < capa.length; i++) {
      const f = capa.feature(i);
      const g = f.toGeoJSON(x, y, z);
      const pr = f.properties;
      const kind = pr['pmap:kind'];
      const detalle = pr['pmap:kind_detail'];
      const nivel = Number(pr['pmap:level'] ?? 0);
      const brunnel = nivel > 0 ? 'bridge' : nivel < 0 ? 'tunnel' : undefined;
      const pon = (capaOmt, props) => {
        // Los polígonos se recortan a la tesela (las MVT traen un borde de más: sin recorte, cada edificio del borde
        // saldría dos veces, uno encima del otro).
        let geometry = g.geometry;
        if (/Polygon/.test(geometry.type)) {
          const m = polygonClipping.intersection(geometry.coordinates, caja);
          if (!m.length) return;
          geometry = m.length === 1 ? {type: 'Polygon', coordinates: m[0]} : {type: 'MultiPolygon', coordinates: m};
        }
        salida[capaOmt].push({type: 'Feature', id: nId++, properties: props, geometry});
        cuenta[capaOmt] = (cuenta[capaOmt] ?? 0) + 1;
      };
      const poligonal = /Polygon/.test(g.geometry.type);
      if (nombre === 'pois' && g.geometry.type === 'Point') {
        // Puntos de interés (capa poi de OpenMapTiles: class restaurant, cafe, bar, fast_food, bus, shop…). Solo los de
        // dentro de la tesela (el borde de más los repetiría).
        const [lo, la] = g.geometry.coordinates;
        const POI = {bus_stop: 'bus', pub: 'bar', clothes: 'shop', shoes: 'shop', jewelry: 'shop', convenience: 'shop', bakery: 'bakery'};
        if (lo >= lon(x) && lo < lon(x + 1) && la <= lat(y) && la > lat(y + 1)) pon('poi', {class: POI[kind] ?? kind, subclass: kind});
      } else if (nombre === 'buildings' && poligonal) {
        pon('building', {render_height: Number(pr.height ?? 0) || 8, render_min_height: Number(pr.min_height ?? 0)});
      } else if (nombre === 'roads') {
        const base = String(detalle ?? '').replace(/_link$/, '');
        const clase = CLASE_VIA[base] ?? (kind === 'major_road' ? 'primary' : kind === 'medium_road' ? 'tertiary' : kind === 'path' ? 'path' : 'minor');
        if (poligonal) pon('transportation', {class: 'path', subclass: 'pedestrian'});
        else pon('transportation', {class: clase, ...(brunnel ? {brunnel} : {}), ...(/_link$/.test(detalle ?? '') ? {ramp: 1} : {})});
      } else if (nombre === 'transit' && !poligonal) {
        pon('transportation', {class: pr.railway === 'rail' ? 'rail' : 'transit', subclass: pr.railway, ...(brunnel ? {brunnel} : {})});
      } else if (nombre === 'water' && poligonal) {
        if (kind === 'swimming_pool') pon('water', {class: 'swimming_pool'});
        else pon('water', {class: pr.water === 'river' || detalle === 'river' ? 'river' : 'lake'});
      } else if (nombre === 'physical_line' && pr.waterway) {
        pon('waterway', {class: pr.waterway});
      } else if ((nombre === 'landuse' || nombre === 'natural') && poligonal) {
        const v = kind === 'pedestrian' ? null : pr.leisure ?? pr.landuse ?? pr.natural ?? pr.amenity ?? kind;
        if (kind === 'pedestrian' || pr.highway === 'pedestrian') pon('transportation', {class: 'path', subclass: 'pedestrian'});
        else if (VERDE[v]) pon('landcover', {class: ['wood', 'forest'].includes(v) ? 'wood' : 'grass', subclass: VERDE[v]});
        else if (LANDUSE[v]) pon('landuse', {class: LANDUSE[v]});
      }
    }
  }
}
// Las teselas z15 cortan los polígonos de área (el Arno, los parques) en su borde: con cada trozo por separado, el muelle
// y el borde del césped salían también a lo largo de esos cortes (líneas rectas cruzando el río). En las teselas reales de
// OpenFreeMap el río es un solo polígono: aquí se vuelven a unir los trozos con las mismas propiedades.
for (const capa of ['water', 'landcover', 'landuse', 'park', 'transportation']) {
  const grupos = new Map();
  const resto = [];
  for (const f of salida[capa]) {
    if (!/Polygon/.test(f.geometry.type)) {
      resto.push(f);
      continue;
    }
    const k = JSON.stringify(f.properties);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(f);
  }
  const unidas = [];
  for (const fs of grupos.values()) {
    const geoms = fs.map((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates));
    let u;
    try {
      u = polygonClipping.union(...geoms);
    } catch {
      unidas.push(...fs);
      continue;
    }
    for (const pol of u) unidas.push({type: 'Feature', id: nId++, properties: fs[0].properties, geometry: {type: 'Polygon', coordinates: pol}});
  }
  salida[capa] = [...resto, ...unidas];
  cuenta[capa] = salida[capa].length;
}
writeFileSync(join(tmp, 'florencia.json'), JSON.stringify({zoom: zmax, teselas: usadas.length, capas: salida}));
console.log(`Florencia: ${usadas.length} teselas z${zmax} →`, cuenta, '→ .tmp/florencia.json');
