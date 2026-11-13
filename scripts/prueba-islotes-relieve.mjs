// Prueba (13-11, «mar cerca»): un islote que falta en el mar de OSM sale como tierra si el relieve real lo dice
// (servidor/costa-teselas.mjs → islotesDeRelieve), y el relieve que se derrama al pie de un acantilado NO mueve la orilla
// de OSM (solo cuenta a más de LEJOS_OSM_M de su tierra). Con red: el islote Maïre (Marsella) es tierra en su tesela z14.
import {islotesDeRelieve, LEJOS_OSM_M, COTA_ISLOTE, teselaCosta, decodificarDistancia} from '../servidor/costa-teselas.mjs';
import {leerPng} from '../servidor/gebco-teselas.mjs';

let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };
const L = 300, mpx = 3.5;
const mar = new Uint8Array(L * L).fill(1);
for (let i = 0; i < L * L; i++) if (i % L < 40) mar[i] = 0;                 // costa de OSM: tierra en las 40 primeras columnas
const cota = (i) => {
  const x = i % L, y = Math.floor(i / L);
  if (Math.hypot(x - 200, y - 150) < 30) return 120;                          // islote sin OSM a ~160 px (560 m) de la costa
  if (x < 50) return 40;                                                      // relieve derramado 10 px (35 m) sobre el mar
  return -20;
};
const n = islotesDeRelieve(mar, L, mpx, cota);
ok(mar[150 * L + 200] === 0 && n > 2000, `islote del relieve a tierra (${n} px, cota > ${COTA_ISLOTE} m)`);
ok(mar[150 * L + 45] === 1, `el acantilado no mueve la orilla de OSM (< ${LEJOS_OSM_M} m de su tierra)`);
ok(mar[20 * L + 280] === 1, 'el mar abierto sigue siendo mar');

if (process.argv.includes('--red')) {
  const z = 14, N = 2 ** z, lon = 5.3355, lat = 43.2095;                     // islote Maïre (IGN: 141 m)
  const X = (lon + 180) / 360 * N, Y = (1 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / Math.PI) / 2 * N;
  const png = await teselaCosta(z, Math.floor(X), Math.floor(Y));
  if (!png) ok(false, 'tesela de costa de Maïre: sin datos (¿red?)');
  else {
    const p = leerPng(png), px = Math.floor((X % 1) * 512), py = Math.floor((Y % 1) * 512);
    ok(decodificarDistancia(p.rgb[(py * 512 + px) * 3]) < 0, 'islote Maïre: tierra en la tesela de costa z14');
  }
}
console.log(fallos ? `${fallos} fallo(s)` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
