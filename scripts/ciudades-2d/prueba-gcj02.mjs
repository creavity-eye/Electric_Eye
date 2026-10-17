// Pruebas del conversor WGS84 ↔ GCJ-02 (scripts/ciudades-2d/gcj02.mjs). Uso: node scripts/ciudades-2d/prueba-gcj02.mjs
// Puntos de referencia: los publicados en la implementación de referencia eviltransform,
// github.com/googollee/eviltransform/blob/03ba58d92dfda57f8a1635f3805483c8fc10bd77/go/transform_test.go
//   {wgsLat, wgsLng, gcjLat, gcjLng}: Shanghái, Shenzhen y Pekín.
import assert from 'node:assert/strict';
import {fueraDeChina, gcjAWgs, metros, wgsAGcj} from './gcj02.mjs';

const REFERENCIA = [
  {lugar: 'Shanghái', wgs: [121.5272106, 31.1774276], gcj: [121.531541859215, 31.17530398364597]},
  {lugar: 'Shenzhen', wgs: [113.912316, 22.543847], gcj: [113.9171764808363, 22.540796131694766]},
  {lugar: 'Pekín', wgs: [116.377817, 39.911954], gcj: [116.38404722455657, 39.91334545536069]},
];
let n = 0;
const prueba = (nombre, f) => {
  f();
  n++;
  console.log(`ok  ${nombre}`);
};

for (const r of REFERENCIA) {
  prueba(`${r.lugar}: WGS84 → GCJ-02 coincide con la referencia a 5 decimales (como TestWtoG)`, () => {
    const g = wgsAGcj(r.wgs);
    assert.equal(g[0].toFixed(5), r.gcj[0].toFixed(5));
    assert.equal(g[1].toFixed(5), r.gcj[1].toFixed(5));
    assert.ok(metros(g, r.gcj) < 0.05, `${metros(g, r.gcj)} m`);
  });
  prueba(`${r.lugar}: GCJ-02 → WGS84 iterativo a < 0,5 m de la referencia (como TestGtoWExact)`, () => {
    const w = gcjAWgs(r.gcj);
    const d = metros(w, r.wgs);
    assert.ok(d < 0.5, `${d} m`);
  });
  prueba(`${r.lugar}: el desplazamiento está en el rango conocido de GCJ-02 (100–800 m)`, () => {
    const d = metros(r.wgs, r.gcj);
    assert.ok(d > 100 && d < 800, `${d} m`);
  });
}
prueba('ida y vuelta en una rejilla de China continental: error < 1 m (máx. medido)', () => {
  let max = 0;
  for (let lon = 75; lon <= 134; lon += 1.7) {
    for (let lat = 18.5; lat <= 53; lat += 1.3) {
      const w = [lon, lat];
      max = Math.max(max, metros(gcjAWgs(wgsAGcj(w)), w));
    }
  }
  assert.ok(max < 1, `${max} m`);
  console.log(`    error máximo de ida y vuelta: ${(max * 100).toFixed(3)} cm`);
});
prueba('fuera de China no se transforma (París, Nueva York)', () => {
  for (const p of [[2.2945, 48.8584], [-73.9857, 40.7484]]) {
    assert.ok(fueraDeChina(p));
    assert.deepEqual(wgsAGcj(p), p);
    assert.deepEqual(gcjAWgs(p), p);
  }
});
prueba('distancia: Shanghái → Pekín (GCJ) = 1 078 164 ± 1 m como en TestDistance (con su radio, 6 378 137 m)', () => {
  const d = metros(REFERENCIA[0].gcj, REFERENCIA[2].gcj, 6378137);
  assert.ok(Math.abs(d - 1078164) < 1, `${d}`);
});
console.log(`${n} pruebas del conversor GCJ-02 superadas.`);
