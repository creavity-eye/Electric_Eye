// Teselas REALES de OpenFreeMap (las mismas que pide el editor, esquema OpenMapTiles, © OpenStreetMap contributors, ODbL)
// y el relieve Terrarium (Mapzen/AWS Terrain Tiles) alrededor de una ciudad, para el banco de la ciudad 3D sin red en el
// navegador: se dejan en .tmp/osm/<lugar>/{z}/{x}/{y}.pbf y .tmp/dem/{z}/{x}/{y}.png (no se suben). El banco las lee con
// ?ciudad=osm&lugar=<lugar> (scripts/ciudades-3d/main.ts). Bajadas con curl (pasa por el proxy del entorno).
// Uso: node scripts/ciudades-3d/bajar-osm.mjs kiev [telaviv …]   (radio por defecto 3,5 km; RADIO=5000 para más)
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, statSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
/** Centros (lon, lat) de las pruebas de combate, los mismos del banco (LUGARES en scripts/ciudades-3d/main.ts). */
const CENTROS = {kiev: [30.5234, 50.4501], telaviv: [34.7818, 32.0853], teheran: [51.3890, 35.6892]};
const RADIO = Number(process.env.RADIO ?? 3500);

const tjson = JSON.parse(execFileSync('curl', ['-sS', '-m', '30', 'https://tiles.openfreemap.org/planet'], {encoding: 'utf8'}));
const plantilla = tjson.tiles[0];
const teselas = (lon, lat, r, z) => {
  const n = 2 ** z;
  const dLon = r / (111320 * Math.cos((lat * Math.PI) / 180)), dLat = r / 110540;
  const tx = (lo) => Math.floor(((lo + 180) / 360) * n);
  const ty = (la) => Math.floor(((1 - Math.log(Math.tan((la * Math.PI) / 180) + 1 / Math.cos((la * Math.PI) / 180)) / Math.PI) / 2) * n);
  const r2 = [];
  for (let x = tx(lon - dLon); x <= tx(lon + dLon); x++) for (let y = ty(lat + dLat); y <= ty(lat - dLat); y++) r2.push([z, x, y]);
  return r2;
};
const bajar = (url, destino) => {
  if (existsSync(destino) && statSync(destino).size > 0) return false;
  mkdirSync(dirname(destino), {recursive: true});
  execFileSync('curl', ['-sS', '-f', '--compressed', '-m', '60', '--retry', '3', '-o', destino, url]);
  return true;
};

for (const lugar of process.argv.slice(2)) {
  const c = CENTROS[lugar];
  if (!c) throw new Error(`Lugar desconocido: ${lugar} (${Object.keys(CENTROS).join(', ')})`);
  let nv = 0, nd = 0;
  // Vectoriales: z14 (el máximo de la fuente) en el radio, y z8–z13 algo más amplias (lo lejano con la cámara inclinada).
  for (let z = 8; z <= 14; z++) {
    for (const [zz, x, y] of teselas(c[0], c[1], z === 14 ? RADIO : RADIO * 2, z)) {
      if (bajar(plantilla.replace('{z}', zz).replace('{x}', x).replace('{y}', y), join(raiz, '.tmp', 'osm', lugar, `${zz}/${x}/${y}.pbf`))) nv++;
    }
  }
  // Relieve: z0–z13 (dem-3d llega a z13).
  for (let z = 0; z <= 13; z++) {
    for (const [zz, x, y] of teselas(c[0], c[1], RADIO * 2, z)) {
      if (bajar(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${zz}/${x}/${y}.png`, join(raiz, '.tmp', 'dem', `${zz}/${x}/${y}.png`))) nd++;
    }
  }
  console.log(`${lugar}: ${nv} teselas vectoriales y ${nd} de relieve nuevas (${tjson.tiles[0].split('/')[4]})`);
}
