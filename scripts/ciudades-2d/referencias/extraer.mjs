// Extrae la fuente de referencia WGS84 de los hitos: scripts/ciudades-2d/referencias/wgs84.json.
//
// Fuente (descargable y verificable, fijada a un commit):
//   github.com/bendyline/molen @ 510ebeb93f989add79b1f538ed23103b052f1787 (MIT; datos con su propia licencia)
//   · content/earth/structures/evidence/osm-features.json — respuesta de Overpass (overpass-api.de) del 2026-09-27
//     con los elementos de OpenStreetMap que llevan etiqueta wikidata=Q…; © OpenStreetMap contributors, ODbL-1.0.
//   · content/earth/structures/evidence/wikidata-details.json — entidades de Wikidata (API, 2026-09-27) con su P625
//     (coordenadas, WGS84); CC0-1.0.
// OSM y Wikidata publican en WGS84 (OSM lo exige; Wikidata P625 con globo Q2 = Tierra, WGS84). Aquí solo se guardan
// los elementos enlazados en correspondencias.mjs, con su punto representativo y sus nombres en varios idiomas (que
// usa también el auto-ajuste en tiempo de ejecución, src/hitos-ajuste.ts).
//
// Uso: node scripts/ciudades-2d/referencias/extraer.mjs [carpeta-local-con-los-dos-json]
//   Sin carpeta descarga los dos archivos de raw.githubusercontent.com (≈30 MB).
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {CORRESPONDENCIAS} from './correspondencias.mjs';

export const COMMIT_MOLEN = '510ebeb93f989add79b1f538ed23103b052f1787';
const BASE = `https://raw.githubusercontent.com/bendyline/molen/${COMMIT_MOLEN}/content/earth/structures/evidence/`;
const AQUI = dirname(fileURLToPath(import.meta.url));

const leer = async (nombre) => {
  const local = process.argv[2];
  if (local) return JSON.parse(readFileSync(join(local, nombre), 'utf8'));
  const r = await fetch(BASE + nombre);
  if (!r.ok) throw new Error(`${BASE + nombre}: ${r.status}`);
  return r.json();
};

// Centroide de área de un anillo cerrado (aprox. plana, suficiente para un edificio) y su área en m².
const centroide = (g) => {
  const r = Math.PI / 180;
  const lat0 = g[0].lat;
  const k = Math.cos(lat0 * r) * 6371000 * r;
  const xy = g.map((p) => [(p.lon - g[0].lon) * k, (p.lat - lat0) * 6371000 * r]);
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < xy.length - 1; i++) {
    const [x0, y0] = xy[i];
    const [x1, y1] = xy[i + 1];
    const f = x0 * y1 - x1 * y0;
    a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
  }
  if (Math.abs(a) < 1e-6) return null;
  cx /= 3 * a; cy /= 3 * a;
  return {en: [+(g[0].lon + cx / k).toFixed(7), +(lat0 + cy / (6371000 * r)).toFixed(7)], area_m2: Math.round(Math.abs(a) / 2)};
};

const NOMBRES = ['name', 'name:en', 'name:es', 'name:zh', 'name:zh-Hans', 'name:zh-Hant', 'name:ja', 'name:ko', 'name:ar', 'name:ru',
  'name:fa', 'name:tr', 'name:latin', 'int_name', 'alt_name', 'official_name'];

const main = async () => {
  const qs = new Set(Object.values(CORRESPONDENCIAS));
  const [osm, wd] = await Promise.all([leer('osm-features.json'), leer('wikidata-details.json')]);
  const salida = {};
  for (const q of [...qs].sort()) {
    const e = wd.entities[q];
    const c = e?.claims?.P625?.[0]?.mainsnak?.datavalue?.value;
    salida[q] = {titulo: e?.title ?? null, wikidata: c ? [+c.longitude.toFixed(7), +c.latitude.toFixed(7)] : null, osm: []};
  }
  for (const el of osm.elements) {
    const q = el.tags?.wikidata;
    if (!salida[q]) continue;
    let pos = null;
    if (el.type === 'node') pos = {en: [el.lon, el.lat]};
    else if (el.type === 'way' && el.geometry?.length > 3 && el.geometry[0].lat === el.geometry.at(-1).lat &&
      el.geometry[0].lon === el.geometry.at(-1).lon) pos = centroide(el.geometry);
    if (!pos && el.bounds) {
      // Relación o vía abierta: centro de la caja, y como «área» la de la caja (da el tamaño del recinto: incertidumbre).
      const b = el.bounds;
      const r = Math.PI / 180;
      const ancho = (b.maxlon - b.minlon) * r * 6371000 * Math.cos(((b.minlat + b.maxlat) / 2) * r);
      const alto = (b.maxlat - b.minlat) * r * 6371000;
      pos = {en: [+((b.minlon + b.maxlon) / 2).toFixed(7), +((b.minlat + b.maxlat) / 2).toFixed(7)], area_m2: Math.round(ancho * alto), caja: true};
    }
    if (!pos) continue;
    const nombres = Object.fromEntries(NOMBRES.filter((k) => el.tags[k]).map((k) => [k, el.tags[k]]));
    const tipo = ['building', 'tourism', 'man_made', 'historic', 'amenity', 'leisure', 'highway', 'railway', 'public_transport']
      .filter((k) => el.tags[k]).map((k) => `${k}=${el.tags[k]}`).join(';');
    salida[q].osm.push({id: `${el.type}/${el.id}`, ...pos, tipo, ...(el.tags.height ? {altura: el.tags.height} : {}), nombres});
  }
  const doc = {
    fuente: `github.com/bendyline/molen@${COMMIT_MOLEN}: content/earth/structures/evidence/osm-features.json (Overpass, ` +
      '2026-09-27, © OpenStreetMap contributors, ODbL-1.0) y content/earth/structures/evidence/wikidata-details.json ' +
      '(Wikidata P625, CC0-1.0)',
    coordenadas: '[lon, lat] WGS84',
    elementos: salida,
  };
  writeFileSync(join(AQUI, 'wgs84.json'), JSON.stringify(doc, null, 1) + '\n');
  const sinNada = Object.entries(salida).filter(([, v]) => !v.wikidata && !v.osm.length).map(([q]) => q);
  console.log(`${Object.keys(salida).length} elementos; con OSM: ${Object.values(salida).filter((v) => v.osm.length).length}; ` +
    `sin coordenadas: ${sinNada.join(', ') || 'ninguno'}`);
};
await main();
