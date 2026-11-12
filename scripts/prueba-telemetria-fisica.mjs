// Telemetría del Starship con física, no a ojo (12-11): la tabla del regreso rotulaba «encendido de aterrizaje» a 9 km y
// 3880 km/h y el propulsor ACELERABA en horizontal tras el apogeo. Esta prueba lee las tablas de src/mision-starship.ts
// y exige: separación a ~69 km (vuelo 5, Wikipedia), sin aceleración horizontal tras el encendido de vuelta, caída no
// más rápida que la caída libre desde el apogeo, encendido de aterrizaje en T+6:30 a 1–4 km y ≤ 1500 km/h (≈ Mach 1) y
// rótulos de fase con los tiempos reales (vuelta T+2:45–3:41, aterrizaje T+6:30).
import {readFileSync} from 'node:fs';
const src = readFileSync(process.argv[2] ?? new URL('../src/mision-starship.ts', import.meta.url), 'utf8');
const tabla = (re) => src.match(re)?.[1].split(',').map(Number);
const T = tabla(/const REG_T = \[([^\]]+)\]/), A = tabla(/REG_ALT = curva\(REG_T, \[([^\]]+)\]/), D = tabla(/REG_DR_TORRE = curva\(REG_T, \[([^\]]+)\]/);
const ASC_T = tabla(/const ASC_T = \[([^\]]+)\]/), ASC_A = tabla(/ASC_ALT = curva\(ASC_T, \[([^\]]+)\]/);
const fallos = [];
const mal = (m) => fallos.push(m);
if (!T || !A || !D || !ASC_T || !ASC_A) mal('no encuentro las tablas del perfil de vuelo');
else {
  const sep = ASC_A[ASC_T.indexOf(161)];
  if (!(sep >= 67 && sep <= 71)) mal(`separación a ${sep} km (vuelo 5: ~69 km)`);
  if (Math.abs(A[0] - sep) > 0.01) mal(`el regreso no empieza a la altura de la separación (${A[0]} frente a ${sep})`);
  const iAp = A.indexOf(Math.max(...A)), tAp = T[iAp], hAp = A[iAp];
  let vHprev = Infinity;
  for (let i = iAp; i < T.length - 1; i++) {
    const dt = T[i + 1] - T[i];
    const vh = Math.abs(D[i + 1] - D[i]) / dt * 3600, vz = (A[i] - A[i + 1]) / dt * 3600;
    if (vh > vHprev + 60) mal(`acelera en horizontal tras el apogeo: ${vh.toFixed(0)} km/h entre T+${T[i]} y T+${T[i + 1]} s (antes ${vHprev.toFixed(0)})`);
    vHprev = vh;
    const libre = 9.81 * (T[i + 1] - tAp) * 3.6; // caída libre sin aire, km/h
    if (vz > libre * 1.05 + 50) mal(`cae más rápido que en caída libre: ${vz.toFixed(0)} km/h a T+${T[i + 1]} s (máx. ${libre.toFixed(0)})`);
    if (T[i] >= 390 && T[i] < 415 && vz > 1500) mal(`durante el encendido de aterrizaje baja a ${vz.toFixed(0)} km/h`);
  }
  const i390 = T.indexOf(390);
  if (i390 < 0) mal('no hay punto en T+390 s (encendido de aterrizaje del vuelo 5)');
  else {
    const v = Math.hypot((A[i390 - 1] - A[i390]), (D[i390 - 1] - D[i390])) / (T[i390] - T[i390 - 1]) * 3600;
    if (!(A[i390] >= 1 && A[i390] <= 4)) mal(`encendido de aterrizaje a ${A[i390]} km (física: 1–4 km)`);
    if (v > 1500) mal(`llega al encendido de aterrizaje a ${v.toFixed(0)} km/h (≈ Mach 1, ≤ 1500)`);
  }
  if (hAp > 100) mal(`apogeo del regreso a ${hAp} km`);
}
const fase = src.match(/const faseB = ([^\n]+)/)?.[1] ?? '';
if (!/T < 165 \? 'GIRO'/.test(fase) || !/T < 221 \? 'ENCENDIDO DE VUELTA'/.test(fase) || !/T < 390 \? 'CAÍDA'/.test(fase))
  mal(`rótulos de fase sin los tiempos del vuelo 5 (vuelta 165–221 s, aterrizaje desde 390 s): ${fase.slice(0, 120)}`);
if (fallos.length) {
  for (const f of fallos) console.error(`MAL: ${f}`);
  console.error(`${fallos.length} fallos`);
  process.exit(1);
}
console.log('Telemetría física del Starship: separación a ~69 km, caída con arrastre, encendido de aterrizaje en T+6:30 a 1–4 km y ≤ Mach 1');
