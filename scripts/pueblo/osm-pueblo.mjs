#!/usr/bin/env node
// Edificios y calles de OSM (teselas vectoriales OpenFreeMap/OpenMapTiles z14, la misma caché que la costa viva) de una
// caja, en GeoJSON lon/lat. Lo usa execution/medir_pueblo.py para medir tejados y calles en la ortofoto.
// Uso: node scripts/pueblo/osm-pueblo.mjs lon0 lat0 lon1 lat1 salida.geojson
import {writeFileSync} from 'node:fs';
import {rasgosOsm} from '../../servidor/pueblo-teselas.mjs';
const [lon0, lat0, lon1, lat1] = process.argv.slice(2, 6).map(Number);
const fc = {type: 'FeatureCollection', features: []};
const n = 2 ** 14, tx = (lon) => ((lon + 180) / 360) * n, ty = (lat) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
const aLon = (x) => (x / n) * 360 - 180, aLat = (y) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
const vistos = new Set();
for (let x = Math.floor(tx(lon0)); x <= Math.floor(tx(lon1)); x++) for (let y = Math.floor(ty(lat1)); y <= Math.floor(ty(lat0)); y++) {
  const r = await rasgosOsm(x, y);
  if (!r) continue;
  for (const f of r) {
    if (f.capa === 'libre') continue; // espacios libres (solo para el tejido del Sahara central)
    const anillos = f.g.map((a) => a.map(([u, v]) => [aLon(x + u), aLat(y + v)]));
    const k = JSON.stringify(anillos[0][0]) + f.capa + anillos[0].length;
    if (vistos.has(k)) continue; vistos.add(k);
    fc.features.push({type: 'Feature', properties: {capa: f.capa, ...f.p},
      geometry: f.capa === 'building' ? {type: 'Polygon', coordinates: anillos} : {type: 'MultiLineString', coordinates: anillos}});
  }
}
writeFileSync(process.argv[6], JSON.stringify(fc));
console.log(`${fc.features.length} rasgos`);
