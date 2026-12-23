// Cortes de los reels 9:16 de la galería (23-12, crítico: bloqueo-taiwan t6/t29 y ormuz-flota t2/t17 con planos de
// < 1,5 s que la cámara no tenía). Cada uno nacía de un cambio grande del cuadro pegado a un corte:
//   1. t6 de bloqueo-taiwan: China (hasta 6,0, el corte) seguía entera en el primer fotograma del plano de Fujian, y en
//      t17 de ormuz-flota Irán (desde 17, el corte) faltaba en el primero del suyo: visibilidadConCortes daba el
//      fotograma del corte al plano viejo. Ahora es del nuevo (el de la versión anterior, malo conocido, falla).
//   2. t2 de ormuz-flota: los 6 Estados del Golfo entraban de 1,4 a 3,0, justo antes del corte de 3 s. El generador
//      (scripts/escenarios/generar.mjs, servidor/rellenos-corte.mjs) hace entrar con el corte los rellenos de los últimos
//      1,6 s de un plano si no trae avisos de cámara: las fichas 9:16 están al día (las de main, malo conocido, no).
//   3. t1,25 de ormuz-flota y t29,25 de bloqueo-taiwan: el mar del atlas cambiaba de golpe al temático en el primer
//      fotograma de la capa de rutas (0,35 de diferencia de histograma frente a 0,02 de sus vecinos): ahora pasa con
//      una mezcla de escalones (geo.ts mezclaEscalones) en ≥ 1,5 s (tematicas.ts haloPaises).
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-cortes-galeria.mjs
import {execFileSync} from 'node:child_process';
import {readdirSync, readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mezclaEscalones, visibilidadConCortes} from '../src/geo.ts';
import {rellenosConElCorte, rellenosPegados} from '../servidor/rellenos-corte.mjs';
import {avisosReel} from '../servidor/planos-cine.mjs';
import {conZonaEpoca} from '../servidor/zona-epoca.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const fallos = [];
const ok = (c, m) => { if (!c) fallos.push(m); };

// 1. El fotograma del corte es del plano nuevo.
// Malo conocido: la versión de main hasta el 22-12 (copiada tal cual).
const viejaConCortes = (t, desde, hasta, fundido, cortes) => {
  const enCorte = (x) => cortes.some((c) => Math.abs(c - x) < 0.15);
  if (t < desde) return 0;
  const entra = enCorte(desde) ? 1 : Math.min(1, (t - desde) / Math.max(1e-4, fundido));
  if (hasta == null) return entra;
  const f = Math.max(1e-4, fundido);
  const sale = enCorte(hasta) ? (t <= hasta ? 1 : 0) : Math.min(1, Math.max(0, (hasta + f - t) / f));
  return Math.min(entra, sale);
};
const cortesT = [3, 6, 8.75], cortesO = [14.25, 17, 19.75];
for (const [nombre, fn, bien] of [['nueva', visibilidadConCortes, true], ['de main', viejaConCortes, false]]) {
  const china = fn(6, 1.7, 6, 0.6, cortesT); // bloqueo-taiwan: China sale en el corte de 6 s
  const iran = fn(17, 17, null, 0.6, cortesO); // ormuz-flota: Irán entra en el corte de 17 s
  const acierta = china === 0 && iran === 1;
  ok(acierta === bien, `visibilidadConCortes ${nombre}: China en t6 ${china} (debe 0), Irán en t17 ${iran} (debe 1)`);
}
// ucrania-1945 t6: la URSS que sale en el corte de 6 s y vuelve a 6,4 entra con el corte (src/capas.ts y src/epocas.ts, vida del país).
const capas = readFileSync(join(RAIZ, 'src/capas.ts'), 'utf8');
ok(/e\.desde - x > 0\.15 && e\.desde - x <= 0\.5/.test(capas) && /e\.desde - x > 0\.15 && e\.desde - x <= 0\.5/.test(readFileSync(join(RAIZ, 'src/epocas.ts'), 'utf8')) && visibilidadConCortes(6, 6, 11.2, 0.6, [3, 6, 9]) === 1, 'el mismo país que vuelve tras el corte ya no entra con él (src/capas.ts)');
ok(visibilidadConCortes(5.99, 1.7, 6, 0.6, cortesT) === 1, 'China ya no se ve en el último fotograma de su plano');
ok(visibilidadConCortes(16.99, 17, null, 0.6, cortesO) === 0, 'Irán se ve antes de su corte');
ok(Math.abs(visibilidadConCortes(2, 1.7, null, 0.6, cortesT) - 0.5) < 1e-9, 'el fundido normal fuera de un corte cambió');
ok(visibilidadConCortes(4, 3.0, 3.5, 0.6, cortesT) > 0 && visibilidadConCortes(4.2, 3.0, 3.5, 0.6, cortesT) === 0, 'la salida con fundido fuera de un corte cambió');

// 2. Ningún relleno entra en los últimos 1,6 s de un plano de un reel 9:16 de la galería, salvo los que, movidos, dejarían
// un aviso de cámara nuevo (servidor/rellenos-corte.mjs; hoy segunda-guerra-mundial t2,5 y corea-fuego t3, en su plano de
// apertura): aplicar la regla a las fichas no cambia nada (están al día) y a las de main, sí.
const etiquetas = JSON.parse(readFileSync(join(RAIZ, 'public/data/paises-etiquetas.geojson'), 'utf8')).features;
const PUNTO = new Map(etiquetas.map((f) => [f.properties.iso, f.geometry.coordinates]));
const lugar = conZonaEpoca((iso) => PUNTO.get(iso));
const avisos = (q) => avisosReel(q, {lugarPais: lugar});
const dir = join(RAIZ, 'public/escenarios');
let n = 0;
const exentos = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith('.9x16.json'))) {
  const r = rellenosConElCorte(JSON.parse(readFileSync(join(dir, f), 'utf8')), {avisos});
  n++;
  ok(r.movidos === 0, `${f}: ${r.movidos} rellenos entran pegados a un corte (node scripts/escenarios/rellenos-corte.mjs)`);
  if (r.quedan.length) exentos.push(`${f.replace('.9x16.json', '')} t${r.quedan.map((g) => g.corte).join('/')}`);
}
ok(n >= 20, `solo ${n} reels 9:16 en la galería`);
ok(exentos.length <= 2, `más rellenos pegados a un corte por avisos de cámara: ${exentos}`);
// Malo conocido: las fichas de main antes del arreglo (git, commit 1b9f34c25).
for (const id of ['ormuz-flota', 'bloqueo-taiwan']) {
  let p = null;
  try { p = JSON.parse(execFileSync('git', ['show', `1b9f34c25:public/escenarios/${id}.9x16.json`], {cwd: RAIZ, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']})); } catch { /* sin historia (copia sin .git) */ }
  if (p) ok(rellenosPegados(p).length > 0 && rellenosConElCorte(p, {avisos}).movidos > 0, `el malo conocido ${id} (main) ya no deja rellenos pegados al corte`);
}
const gen = readFileSync(join(RAIZ, 'scripts/escenarios/generar.mjs'), 'utf8');
ok(/rellenosConElCorte\(p, \{avisos/.test(gen), 'el generador ya no mueve los rellenos pegados a un corte');

// 3. El mar temático entra con una mezcla, no de golpe.
const A = ['#C3D2CD', 200, '#ABCBCC', 1000, '#9DC3C7'], B = ['#C3D2CD', 200, '#B3CCCC', 2000, '#A9C6C8'];
ok(JSON.stringify(mezclaEscalones(A, B, 0)) === JSON.stringify(A) && JSON.stringify(mezclaEscalones(A, B, 1)) === JSON.stringify(B), 'la mezcla de escalones no respeta sus extremos');
const medio = mezclaEscalones(A, B, 0.5);
ok(JSON.stringify(medio) === JSON.stringify(['#c3d2cd', 200, '#afcccc', 1000, '#a8c8ca', 2000, '#a3c5c8']), `la mezcla a 0,5 no es la media por tramos (${JSON.stringify(medio)})`);
const tem = readFileSync(join(RAIZ, 'src/tematicas.ts'), 'utf8');
ok(/colorTerrazas\(k\)/.test(tem) && /cortesMar/.test(tem) && /Math\.max\(1\.5, e\.fundido\)/.test(tem), 'el mar del atlas vuelve a cambiar de golpe al entrar una capa (tematicas.ts haloPaises)');

console.log(fallos.length ? `${fallos.length} fallos:\n  ${fallos.join('\n  ')}` : `Cortes de la galería: ${n} reels 9:16 sin rellenos pegados a un corte (exentos por la cámara: ${exentos.join(', ') || 'ninguno'}), fotograma del corte del plano nuevo, mar con fundido`);
process.exit(fallos.length ? 1 : 0);
