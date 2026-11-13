// Telemetría del Starship con física, no a ojo (12-11): la tabla del regreso rotulaba «encendido de aterrizaje» a 9 km y
// 3880 km/h y el propulsor ACELERABA en horizontal tras el apogeo. Esta prueba lee las tablas de src/mision-starship.ts
// y exige: separación a ~69 km (vuelo 5, Wikipedia), sin aceleración horizontal tras el encendido de vuelta, caída no
// más rápida que la caída libre desde el apogeo, encendido de aterrizaje en T+6:30 a 1–4 km y ≤ 1500 km/h (≈ Mach 1) y
// rótulos de fase con los tiempos reales (vuelta T+2:45–3:41, aterrizaje T+6:30).
import {readFileSync} from 'node:fs';
const src = readFileSync(process.argv[2] ?? new URL('../src/mision-starship.ts', import.meta.url), 'utf8');
const tabla = (re) => src.match(re)?.[1].split(',').map(Number);
const T = tabla(/const REG_T = \[([^\]]+)\]/), A = tabla(/REG_ALT = curva\(REG_T, \[([^\]]+)\]/), D = tabla(/REG_DR_TORRE = curva\(REG_T, \[([^\]]+)\]/);
const ASC_T = tabla(/const ASC_T = \[([^\]]+)\]/), ASC_A = tabla(/ASC_ALT(?:_TABLA)? = curva\(ASC_T, \[([^\]]+)\]/);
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
// ── La nave (auditoría del 13-11): «T+00:00 · 60 km/h», «T+00:03 · 50 km/h», 5870 → 4590 km/h tras la separación en
// caliente, «109 m ≈ 397 FT» y «28 000 km/h ≈ 17 500 MPH» junto a «7,67 km/s». Se lee el código real (esbuild, three
// fuera) y los proyectos de muestra.
{
  const {execFileSync} = await import('node:child_process');
  const {mkdirSync, writeFileSync, readdirSync} = await import('node:fs');
  const {dirname, join} = await import('node:path');
  const {fileURLToPath, pathToFileURL} = await import('node:url');
  const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
  const TMP = join(RAIZ, '.tmp', 'prueba-telemetria-fisica');
  mkdirSync(TMP, {recursive: true});
  writeFileSync(join(TMP, 'e.ts'), `export {velocidadNave, altitudNave, HITOS_MISION} from '${join(RAIZ, 'src/mision-starship.ts')}';
export {velocidadOrbital} from '${join(RAIZ, 'src/orbita-acople.ts')}';
export {dobleUnidad} from '${join(RAIZ, 'src/cine-graficos.ts')}';\n`);
  execFileSync(join(RAIZ, 'node_modules/.bin/esbuild'), [join(TMP, 'e.ts'), '--bundle', '--format=esm', '--platform=node',
    `--outfile=${join(TMP, 'm.mjs')}`, '--external:three', '--external:maplibre-gl', '--log-level=error']);
  const M = await import(pathToFileURL(join(TMP, 'm.mjs')).href);
  const {T_SECO, T_SEP} = M.HITOS_MISION;
  if (M.velocidadNave(0) !== 0) mal(`la nave en la mesa va a ${M.velocidadNave(0).toFixed(0)} km/h en T+0`);
  if (!(M.velocidadNave(3) > 5 && M.velocidadNave(3) < 150)) mal(`T+3 s a ${M.velocidadNave(3).toFixed(0)} km/h (física: 20–120)`);
  // Ascenso propulsado (despegue → SECO, con la costa de la separación en caliente): la velocidad nunca baja más de lo
  // que la gravedad puede quitar en 0,25 s sin empuje (9,8 m/s² → 9 km/h).
  let prev = 0, maxBaja = 0;
  for (let T = 0.25; T <= T_SECO; T += 0.25) {
    const v = M.velocidadNave(T);
    maxBaja = Math.max(maxBaja, prev - v);
    prev = v;
  }
  if (maxBaja > 9) mal(`la nave frena ${maxBaja.toFixed(0)} km/h en 0,25 s durante el ascenso (máx. 9: gravedad sin empuje)`);
  const sep = M.velocidadNave(T_SEP), sep40 = M.velocidadNave(T_SEP + 40);
  if (!(sep40 > sep)) mal(`tras la separación la nave no acelera: ${sep.toFixed(0)} → ${sep40.toFixed(0)} km/h`);
  const seco = M.velocidadNave(T_SECO - 0.5);
  if (Math.abs(seco - 26800) > 600) mal(`velocidad en el SECO ${seco.toFixed(0)} km/h (órbita baja: ~26 800)`);
  // Cifras de los proyectos: una velocidad orbital coherente con la del HUD (√(GM/r) a 400 km).
  const vHud = M.velocidadOrbital(400) * 3600;
  const dir = join(RAIZ, 'scripts/cine-graficos/proyectos');
  for (const a of readdirSync(dir).filter((x) => x.endsWith('.json') && !x.includes('.antes'))) {
    const p = JSON.parse(readFileSync(join(dir, a), 'utf8'));
    for (const e of p.elementos ?? []) {
      if (e.tipo !== 'cifra' || e.unidad !== 'km/h' || !/orbital/i.test(`${e.etiqueta} ${e.nombre}`)) continue;
      if (Math.abs(e.valor - vHud) / vHud > 0.005) mal(`${a}: «${e.valor} km/h» frente a ${vHud.toFixed(0)} km/h del HUD (7,67 km/s)`);
      if (e.valorOtro != null && Math.abs(e.valorOtro / 0.621371 - e.valor) / e.valor > 0.01) mal(`${a}: ${e.valorOtro} mph no es ${e.valor} km/h`);
    }
  }
  // La otra unidad de una cifra cuenta con ella (src/overlay.ts, pintarCifra): nunca el valor final junto al que cuenta.
  const ov = readFileSync(join(RAIZ, 'src/overlay.ts'), 'utf8');
  if (!/segundaCifra\(e, e\.valor \* avance\)/.test(ov)) mal('la segunda unidad de la cifra no cuenta con la cifra grande («109 m ≈ 397 FT»)');
  const d = M.dobleUnidad(109, 'm', 'es', 0);
  if (!d || Math.abs(d.secundaria.valor / 3.28084 - 109) > 1) mal(`109 m ≈ ${d?.secundaria.valor} ft`);
}
if (fallos.length) {
  for (const f of fallos) console.error(`MAL: ${f}`);
  console.error(`${fallos.length} fallos`);
  process.exit(1);
}
console.log('Telemetría física del Starship: separación a ~69 km, caída con arrastre, encendido de aterrizaje en T+6:30 a 1–4 km y ≤ Mach 1; nave desde 0 km/h, sin frenar tras separar, ~26 800 km/h en el SECO y una sola velocidad orbital');
