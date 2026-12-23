#!/usr/bin/env node
// Tablas de Bruneton a ras de suelo para el cielo físico de las piezas 3D (src/cielo-fisico.ts, encargo three-cielo-fisico).
// De las tablas precalculadas del globo (public/espacio/atmosfera/, @takram/three-atmosphere 0.19.1, MIT; Float16 RGBA) saca
// lo que ve un observador EN EL SUELO (r = radio inferior, 6360 km), que es lo único que necesita el reflejo de una pieza:
//   · src/cielo-tablas-suelo.ts: fila 0 de la transmitancia (256 valores de mu) y de la irradiancia del cielo (64 de mu_s),
//     RGB en coma flotante: la luz directa y la de relleno se calculan sin esperar a ninguna descarga (síncronas, también en node);
//   · public/espacio/atmosfera/suelo.bin: la capa r = 0 de la dispersión combinada (256 × 128 × RGBA Float16, 256 KB de los
//     8 MB): la cúpula del cielo. En la GPU, la coordenada u_r del suelo cae justo en el centro de esa capa (0,5 / 32), así
//     que leerla sola es exactamente lo que lee el sombreador del globo.
// Determinista: copia bit a bit de las tablas fijas. La prueba (scripts/prueba-cielo-fisico.mjs) comprueba que lo generado
// coincide con las tablas, así que no pueden separarse.
// Uso: node scripts/generar-atmosfera-suelo.mjs [--comprobar]
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const DIR = join(RAIZ, 'public', 'espacio', 'atmosfera');
const comprobar = process.argv.includes('--comprobar');

const media = (b) => new Uint16Array(b.buffer, b.byteOffset, b.byteLength / 2);
/** Float16 → número (exacto). */
export const deMedia = (h) => {
  const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 0x1f, f = h & 0x3ff;
  if (e === 0) return s * f * 2 ** -24;
  if (e === 31) return f ? NaN : s * Infinity;
  return s * (1 + f / 1024) * 2 ** (e - 15);
};

const T = media(readFileSync(join(DIR, 'transmittance.bin'))); // 256 × 64 × 4
const I = media(readFileSync(join(DIR, 'irradiance.bin'))); // 64 × 16 × 4
const S = media(readFileSync(join(DIR, 'scattering.bin'))); // (8·32) × 128 × 32 × 4
const fila = (A, ancho) => Array.from({length: ancho * 3}, (_, i) => deMedia(A[Math.floor(i / 3) * 4 + (i % 3)]));
const tFila = fila(T, 256), iFila = fila(I, 64);
const capa = Buffer.from(S.buffer, S.byteOffset, 256 * 128 * 4 * 2);

const num = (v) => (v === 0 ? '0' : Number(v.toPrecision(6)).toString());
const ts = `// GENERADO por scripts/generar-atmosfera-suelo.mjs: no editar a mano.
// Fila r = suelo (6360 km) de las tablas de Bruneton de @takram/three-atmosphere 0.19.1 (MIT), public/espacio/atmosfera/.
/** Transmitancia hasta el techo de la atmósfera desde el suelo, 256 muestras de la coordenada de mu (RGB). */
export const T_SUELO = new Float32Array([${tFila.map(num).join(',')}]);
/** Irradiancia del cielo sobre una superficie horizontal en el suelo, 64 muestras de mu_s (RGB, W/m²/nm). */
export const I_SUELO = new Float32Array([${iFila.map(num).join(',')}]);
`;
const rutaTs = join(RAIZ, 'src', 'cielo-tablas-suelo.ts'), rutaBin = join(DIR, 'suelo.bin');
if (comprobar) {
  const ok = readFileSync(rutaTs, 'utf8') === ts && Buffer.compare(readFileSync(rutaBin), capa) === 0;
  console.log(ok ? 'ok   tablas del suelo al día' : 'FALLO tablas del suelo distintas de las de Bruneton (node scripts/generar-atmosfera-suelo.mjs)');
  process.exit(ok ? 0 : 1);
}
writeFileSync(rutaTs, ts);
writeFileSync(rutaBin, capa);
console.log(`${rutaTs} (${tFila.length / 3} + ${iFila.length / 3} muestras) y ${rutaBin} (${capa.length} B)`);
