#!/usr/bin/env node
// Coste del render con la MISMA imagen (16-11, pulido final; regla «lo que no se ve no se calcula»). Sin navegador.
// La llama del despegue (1419 ms sola, 1805 con carga; límite 1500 en scripts/prueba-llama-natural.mjs) y el agua hiperreal
// (×2,05 la tierra con carga; límite ×2 en scripts/prueba-agua-viva.mjs) estaban al límite. Se bajan saltando trabajo
// cuyo resultado ya se sabe, nunca aproximándolo. Esta prueba exige que esos saltos estén y que sean EXACTOS:
//  1. Bocanadas (DENS_GLSL, src/efectos-ataque.ts): eeDensHasta devuelve 0 sin calcular el resto solo donde la densidad
//     real no llega al umbral de descarte del que llama; en cualquier otro punto devuelve la densidad de siempre. Se
//     comprueba con el ruido portado a float32 en 400 000 muestras (cota nunca violada, valor idéntico) y que las
//     bocanadas (src/mision-starship.ts) y particulas() usen el umbral de su propio descarte.
//  2. Llama (src/llama-incandescente.ts): el descarte temprano usa la cota del borde con los ruidos en [0, 1) y solo
//     descarta donde el cuerpo da 0 (sin alfa ni color: nada que mezclar); comprobado con el mismo port.
//  3. Agua (src/agua-viva.ts): las 8 lecturas del relieve, las vetas, la pluma, el fondo y los «slicks» solo se saltan
//     donde su peso es 0 (o su mezcla no cambia un bit en float32), y el descarte sin cobertura repite la expresión de
//     «abierto».
// Con el código anterior falla (no había cotas ni saltos).
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (f) => readFileSync(join(RAIZ, f), 'utf8');
let fallos = 0;
const ok = (c, m) => { console.log(`${c ? '✓' : '✗'} ${m}`); if (!c) fallos++; };
const f32 = Math.fround;
const fract = (x) => f32(x - Math.floor(x));
const mix = (a, b, t) => f32(a * (1 - t) + b * t);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ── Port del ruido de las bocanadas (RUIDO_GLSL) en float32 ──
const eeH3 = (x, y, z) => {
  let a = fract(f32(x * 0.3183099 + 0.1)) * 17, b = fract(f32(y * 0.3183099 + 0.1)) * 17, c = fract(f32(z * 0.3183099 + 0.1)) * 17;
  a = f32(a); b = f32(b); c = f32(c);
  return fract(f32(f32(a * b * c) * f32(a + b + c)));
};
const eeVn = (x, y, z) => {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const h = (dx, dy, dz) => eeH3(ix + dx, iy + dy, iz + dz);
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), fx), mix(h(0, 1, 0), h(1, 1, 0), fx), fy),
    mix(mix(h(0, 0, 1), h(1, 0, 1), fx), mix(h(0, 1, 1), h(1, 1, 1), fx), fy), fz);
};
const eeFbm = (x, y, z) => {
  let s = 0, a = 0.5;
  for (let k = 0; k < 4; k++) { s += a * eeVn(x, y, z); x = x * 2.03 + 1.7; y = y * 2.03 + 9.2; z = z * 2.03 + 3.1; a *= 0.5; }
  return f32(s / 0.9375);
};
/** La densidad de siempre (src/efectos-ataque.ts y src/mision-starship.ts hasta el 16-11). */
const eeDens = (qx, qy, z) => {
  const wx = (eeVn(qx * 1.2, qy * 1.2, z) - 0.5) * 0.45, wy = (eeVn(qx * 1.2 + 5.2, qy * 1.2 + 5.2, z + 1.3) - 0.5) * 0.45;
  let n = eeFbm((qx + wx) * 1.35, (qy + wy) * 1.35, z);
  const b = 1 - Math.abs(2 * eeFbm((qx - wx) * 2.6, (qy - wy) * 2.6, z + 4) - 1);
  n = mix(n, b, 0.35);
  return clamp((1 - (qx * qx + qy * qy)) * 1.5 + (n - 0.5) * 1.6 - 0.3, 0, 1);
};
/** Lo que hace eeDensHasta (la misma lógica que DENS_GLSL). */
const eeDensHasta = (qx, qy, z, umbral) => {
  const base = (1 - (qx * qx + qy * qy)) * 1.5 - 0.3;
  if (base + 0.8 < umbral - 1e-4) return [0, 'radio'];
  const wx = (eeVn(qx * 1.2, qy * 1.2, z) - 0.5) * 0.45, wy = (eeVn(qx * 1.2 + 5.2, qy * 1.2 + 5.2, z + 1.3) - 0.5) * 0.45;
  let n = eeFbm((qx + wx) * 1.35, (qy + wy) * 1.35, z);
  if (base + (0.65 * n - 0.15) * 1.6 < umbral - 1e-4) return [0, 'fbm'];
  const b = 1 - Math.abs(2 * eeFbm((qx - wx) * 2.6, (qy - wy) * 2.6, z + 4) - 1);
  n = mix(n, b, 0.35);
  return [clamp((1 - (qx * qx + qy * qy)) * 1.5 + (n - 0.5) * 1.6 - 0.3, 0, 1), 'entera'];
};

// 1. Bocanadas.
{
  const ea = leer('src/efectos-ataque.ts'), ms = leer('src/mision-starship.ts');
  const dens = ea.slice(ea.indexOf('export const DENS_GLSL'), ea.indexOf('`;', ea.indexOf('export const DENS_GLSL')));
  ok(/if \(base \+ 0\.8 < umbral - 1e-4\) return 0\.0;/.test(dens) && /if \(base \+ \(0\.65 \* n - 0\.15\) \* 1\.6 < umbral - 1e-4\) return 0\.0;/.test(dens),
    'DENS_GLSL: cota por el radio y cota tras la primera fBm (las que comprueba el port)');
  ok(/float eeDens\(vec2 q, float z\) \{ return eeDensHasta\(q, z, 0\.0\); \}/.test(dens), 'eeDens = eeDensHasta con umbral 0 (solo salta lo que da 0)');
  ok(!/float eeDens\(vec2 q, float z\) \{\n/.test(ea) && !/float eeDens\(vec2 q, float z\) \{\n/.test(ms), 'ninguna copia vieja de eeDens sin cotas');
  ok(/eeDensHasta\(q, z, 0\.003 \/ max\(vC\.a, 1e-6\)\);\s*float av = vC\.a \* d;\s*if \(av < 0\.003\) discard;/.test(ms),
    'bocanadas: el umbral de eeDensHasta es el de su descarte (av = a·d < 0,003)');
  ok(/eeDensHasta\(q, z, 0\.002\);\s*if \(d <= 0\.002\) discard;/.test(ea), 'particulas(): el umbral de eeDensHasta es el de su descarte (d ≤ 0,002)');
  let viola = 0, distinto = 0, saltos = {radio: 0, fbm: 0, entera: 0}, n = 0;
  let semilla = 12345;
  const azar = () => ((semilla = (semilla * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < 400000; i++) {
    const qx = azar() * 2.8 - 1.4, qy = azar() * 2.8 - 1.4, z = azar() * 60;
    const umbral = i % 3 === 0 ? 0 : i % 3 === 1 ? 0.002 : 0.003 / (0.003 + azar());
    const real = eeDens(qx, qy, z);
    const [v, como] = eeDensHasta(qx, qy, z, umbral);
    saltos[como]++; n++;
    if (como !== 'entera' && real > 0 && real >= umbral) viola++; // el que llama habría descartado o recibido 0
    if (como === 'entera' && v !== real) distinto++;
  }
  ok(viola === 0, `cota exacta: ningún salto donde la densidad real llega al umbral (${viola} de ${n})`);
  ok(distinto === 0, `donde no salta, el mismo valor bit a bit (${distinto} distintos)`);
  ok(saltos.radio + saltos.fbm > 0.2 * n, `se salta trabajo: ${(100 * saltos.radio / n).toFixed(1)} % sin ruido y ${(100 * saltos.fbm / n).toFixed(1)} % con 6 de 10 ruidos`);
}

// 2. Llama.
{
  const ll = leer('src/llama-incandescente.ts');
  ok(/if \(uOp == 0\.0 \|\| vF \+ 0\.685 \* rug < 0\.18 - 1e-4\) discard;/.test(ll), 'llama: descarte sin ruido con la cota del borde (vF + 0,685·rug)');
  ok(/if \(vF \+ \(n - 0\.5\) \* 1\.15 \* rug \+ 0\.11 \* rug < 0\.18 - 1e-4\) discard;/.test(ll), 'llama: descarte tras la turbulencia con el grano fino acotado');
  ok(/float borde = vF \+ \(n - 0\.5\) \* 1\.15 \* rug \+ \(nf - 0\.5\) \* 0\.22 \* rug;\s*float cuerpo = smoothstep\(0\.18, 0\.5, borde\);/.test(ll),
    'llama: el cuerpo sigue siendo smoothstep(0,18, 0,5, borde) (la cota vale para esa fórmula)');
  ok(/MEZCLA_LUZ = \{blending: THREE\.CustomBlending, blendSrc: THREE\.OneFactor, blendDst: THREE\.OneMinusSrcAlphaFactor/.test(leer('src/efectos-ataque.ts')),
    'llama: mezcla premultiplicada (color 0 y alfa 0 no cambian el destino: descartar es lo mismo)');
  // La cota: con n, nf ∈ [0, 1), borde ≤ la cota; si la cota < 0,18 el cuerpo es 0.
  let viola = 0;
  for (let i = 0; i < 200000; i++) {
    const vF = Math.random(), rug = Math.random() * 1.2, n = Math.random(), nf = Math.random();
    const borde = vF + (n - 0.5) * 1.15 * rug + (nf - 0.5) * 0.22 * rug;
    const cuerpo = clamp((borde - 0.18) / 0.32, 0, 1);
    if ((vF + 0.685 * rug < 0.18 - 1e-4 || vF + (n - 0.5) * 1.15 * rug + 0.11 * rug < 0.18 - 1e-4) && cuerpo > 0) viola++;
  }
  ok(viola === 0, `llama: nunca se descarta un píxel con cuerpo (${viola})`);
}

// 3. Agua.
{
  const av = leer('src/agua-viva.ts');
  ok(/if \(prof < 18\.0 && u_modoCosta < 0\.5\) \{/.test(av), 'agua: las 8 lecturas del relieve solo con < 18 m de fondo y fuera del pase de costa');
  ok(/lejosOrilla = max\(lejosOrilla, lejosTierra \* smoothstep\(1\.0, 3\.0, prof\)\);/.test(av) && /float lejosOrilla = smoothstep\(8\.0, 18\.0, prof\);/.test(av),
    'agua: con ≥ 18 m, lejosOrilla ya es 1 (smoothstep(8, 18)) y lejosTierra no cambia nada');
  ok(/float veta = pVeta > 0\.0 && u_hayColor < 0\.5 \? fbm/.test(av), 'agua: vetas solo con peso y sin color por región');
  ok(/float pluma = prof < 45\.0 \?/.test(av), 'agua: pluma solo con < 45 m (1 − smoothstep(15, 45) = 0 más hondo)');
  ok(/float slick = verSlick > 0\.0 \?/.test(av), 'agua: «slicks» solo donde se ven (z ≥ 9,5)');
  // (17-11) Satélite e hiperreal al norte de 60° (u_fiel): sin fondo inventado; esa guarda se suma a la de la luz.
ok(/if \((?:u_fiel < 0\.999 && )?max\(max\(T\.r, T\.g\), T\.b\) > 1e-12\) \{/.test(av), 'agua: el fondo solo si llega su luz (T > 1e-12)');
  // T < 1e-12 no cambia un bit del cuerpo en float32 (mix = x·(1 − t) + y·t, cuerpo ≥ 1e-3, fondo ≤ 1).
  let cambia = 0;
  for (let i = 0; i < 100000; i++) {
    const x = f32(1e-3 + Math.random()), y = f32(Math.random()), t = f32(Math.random() * 1e-12);
    if (f32(f32(x * f32(1 - t)) + f32(y * t)) !== x || f32(x + f32(t * f32(y - x))) !== x) cambia++;
  }
  ok(cambia === 0, `agua: con T < 1e-12 la mezcla del fondo deja el cuerpo igual en float32 (${cambia} cambios)`);
  const abiertoP = av.match(/float abiertoP = ([\s\S]*?);\n/)?.[1].replace(/\s+/g, ' ');
  const abierto = av.match(/float abierto = ([\s\S]*?);/)?.[1].replace(/\s*\/\/[^\n]*/g, '').replace(/\s+/g, ' ').replace(' * regional', '');
  ok(abiertoP && abierto && abiertoP.replace(' * cerca', '') === abierto, 'agua: el descarte sin cobertura repite la expresión de «abierto» (× cerca, y cob en el pase de costa)');
}

console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTODO BIEN: los saltos de coste son exactos');
process.exit(fallos ? 1 : 0);
