#!/usr/bin/env node
// Cobertura del suelo en estilos gráficos a escala de calle: sin «cuadraditos» cian/azul ni mosaico «Minecraft».
// Caso real (12-11, docs/img/estaciones-iss-mapa.jpg, atlas en Boca Chica/Starbase a z18–19): el suelo desnudo (clase 6)
// salía salpicado de píxeles cian y azul violeta. Causa raíz: la trama multiplica el color (×1,14 a z ≥ 15) y en suelos
// claros pasaba de 255; `Uint8Array` no satura, DA LA VUELTA (276 → 20): el rojo y el verde caían a casi 0. Y la rejilla
// de 10 m de WorldCover, sobreescalada de z17 a z19, se leía en bloques de bordes rectos.
// Comprueba, en varios biomas (marisma de Boca Chica, marisma de Doñana, desierto, polo, selva, ciudad) y para TODOS los
// estilos gráficos (su tierra real de src/estilos.ts, su k/p/paleta de src/cobertura-suelo.ts), a z15 y z17:
//   1. ningún píxel de tierra «salta»: cian/azul saturado (azul ≫ rojo) donde la clase no es agua (< 0,05 %);
//   2. el color nunca se aleja del de su clase más de lo que permite la trama (sin vueltas de 8 bits);
//   3. a z17 los bordes entre clases (salvo lo construido, cuyos tejados sí son rectángulos) no son una rejilla: fracción
//      de borde en tramos rectos horizontales/verticales ≥ 8 px por debajo de 45 % (antes 82–98 %; después ≤ 34 %);
//   4. el GRANO de los estilos gráficos (capa `cobertura-grano`, /cobertura/f/…?g=2.2&gr=1) no teje malla: las medias por
//      columna y por fila (paso alto) no varían más de 0,2 σ, con cada clase sola en la tesela (antes 0,50 en la marisma:
//      textura aerial_mud_1 con trazos rectos + su copia girada 90°; después ≤ 0,13).
// Necesita las teselas de WorldCover (red o caché en $EE_DATOS_GRANDES/worldcover). Uso: node scripts/prueba-cobertura-saturados.mjs
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {clasesTesela, pintarFoto, pintarGrafico} from '../servidor/cobertura-teselas.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const fallos = [];
// Ajustes gráficos y tierra de cada estilo, leídos de las fuentes (sin duplicar números aquí).
const fuenteCob = readFileSync(join(RAIZ, 'src/cobertura-suelo.ts'), 'utf8');
const fuenteEst = readFileSync(join(RAIZ, 'src/estilos.ts'), 'utf8');
const estilos = [];
// La paleta, de la línea entera (16-11: «calles» y «minimal» llevan las suyas, pal: 'calles' y 'positron'; antes solo se leía 'atlas').
for (const m of fuenteCob.matchAll(/^\s+(\w+): \{modo: 'g', k: ([\d.]+), p: ([\d.]+)([^}]*)\}/gm)) {
  m[4] = /pal: '(\w+)'/.exec(m[4])?.[1];
  const t = new RegExp(`^  ${m[1]}: \\{\\n[^}]*?tierra: '#([0-9A-Fa-f]{6})'`, 'm').exec(fuenteEst);
  if (!t) { fallos.push(`no encuentro la tierra del estilo ${m[1]}`); continue; }
  estilos.push({id: m[1], k: +m[2], p: +m[3], pal: m[4] ?? 'carto', base: [0, 2, 4].map((i) => parseInt(t[1].slice(i, i + 2), 16))});
}
if (estilos.length < 6) fallos.push(`solo ${estilos.length} estilos gráficos leídos de src/cobertura-suelo.ts`);

const SITIOS = [
  ['Boca Chica (marisma y llanura mareal)', -97.157, 25.997],
  ['Doñana (marisma)', -6.37, 36.98],
  ['Erg Chebbi (desierto)', -4.0, 31.15],
  ['Groenlandia (hielo)', -38.0, 72.0],
  ['Amazonía (selva)', -62.0, -3.5],
  ['Marsella (ciudad)', 5.38, 43.3],
];
const SS = 512;
const tesela = (lon, lat, z) => {
  const n = 2 ** z;
  return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n)];
};
/** Fracción de píxeles de borde (salto de luminancia > 10) que forman tramos rectos de ≥ 8 px en fila o columna. */
const rejilla = (rgba, clases) => {
  const cerca5 = (i, j) => {
    for (let b = -4; b <= 4; b += 2) for (let a = -4; a <= 4; a += 2) {
      const ii = Math.max(0, Math.min(255, i + a)), jj = Math.max(0, Math.min(255, j + b));
      if (clases[2 * jj * SS + 2 * ii] === 5) return true;
    }
    return false;
  };
  // Luminancia suavizada 3×3 (el grano de la trama no cuenta como borde; el cambio de clase sí).
  const lum = new Float32Array(256 * 256).fill(-1);
  for (let j = 1; j < 255; j++) for (let i = 1; i < 255; i++) {
    let s = 0, n = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const o = ((j + b) * 256 + i + a) * 4;
      // Lo construido (clase 5) y su contorno de 4 px no cuentan: sus tejados son rectángulos de verdad (variedad:
      // prueba-tejados-region) y su borde con el suelo vecino también lo es.
      if (rgba[o + 3] && !cerca5(i + a, j + b)) { s += 0.3 * rgba[o] + 0.59 * rgba[o + 1] + 0.11 * rgba[o + 2]; n++; }
    }
    if (n === 9) lum[j * 256 + i] = s / 9;
  }
  const L = (i, j) => (i < 256 && j < 256 ? lum[j * 256 + i] : -1);
  let borde = 0, recto = 0;
  const tramo = (fn) => { // recorre líneas: fn(t, s) → ¿hay borde en (t, s)?
    for (let s = 0; s < 255; s++) {
      let run = 0;
      for (let t = 0; t <= 256; t++) {
        const b = t < 256 && fn(t, s);
        if (b) { run++; borde++; } else { if (run >= 8) recto += run; run = 0; }
      }
    }
  };
  const salto = (a, b) => a >= 0 && b >= 0 && Math.abs(a - b) > 4;
  tramo((i, j) => salto(L(i, j), L(i, j + 1))); // bordes horizontales (tramos a lo largo de x)
  tramo((j, i) => salto(L(i, j), L(i + 1, j))); // bordes verticales
  return borde ? recto / borde : 0;
};

for (const [nombre, lon, lat] of SITIOS) {
  for (const z of [15, 17]) {
    const [x, y] = tesela(lon, lat, z);
    const clases = await clasesTesela(z, x, y);
    if (!clases) { fallos.push(`${nombre} z${z}: sin datos de WorldCover (¿red o caché?)`); continue; }
    for (const e of estilos) {
      const rgba = pintarGrafico(clases, z, x, y, {base: e.base, k: e.k, p: e.p, pal: e.pal});
      let tierra = 0, saltan = 0, vuelta = 0;
      for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
        const o = (j * 256 + i) * 4;
        if (rgba[o + 3] < 255) continue; // solo píxeles enteramente de tierra (sin agua ni sin dato en el bloque 2×2)
        const c = clases[2 * j * SS + 2 * i];
        tierra++;
        const [r, g, b] = [rgba[o], rgba[o + 1], rgba[o + 2]];
        // Cian/azul saturado: azul muy por encima del rojo y croma alta. Ninguna paleta de tierra lo tiene.
        if (b - r > 60 && Math.max(r, g, b) - Math.min(r, g, b) > 70) saltan++;
        // Vuelta de 8 bits: un canal casi negro en un estilo de tierra clara (la paleta más oscura de clase supera 40).
        if (e.base.reduce((s, v) => s + v, 0) > 450 && c !== 9 && Math.min(r, g, b) < 25) vuelta++;
      }
      const fs = tierra ? saltan / tierra : 0, fv = tierra ? vuelta / tierra : 0;
      if (fs > 0.0005) fallos.push(`${nombre} z${z} ${e.id}: ${(100 * fs).toFixed(2)} % de píxeles cian/azul saturados sobre tierra`);
      if (fv > 0.0005) fallos.push(`${nombre} z${z} ${e.id}: ${(100 * fv).toFixed(2)} % de píxeles con un canal desbordado`);
      if (z === 17 && e.id === 'atlas') {
        // Rejilla medida en el mapa de clases puro (paleta entera, sin mezcla con la tierra): solo cuentan los bordes de clase.
        const fr = rejilla(pintarGrafico(clases, z, x, y, {base: e.base, k: 1, p: 0, pal: e.pal}), clases);
        console.log(`  ${nombre} z17 atlas: bordes en tramos rectos ${(100 * fr).toFixed(1)} %, cian/azul ${(100 * fs).toFixed(3)} %`);
        if (fr > 0.45) fallos.push(`${nombre} z17 atlas: mosaico en rejilla (${(100 * fr).toFixed(1)} % del borde en tramos rectos ≥ 8 px; ≤ 45 %)`);
      }
    }
  }
}
// 4. Malla del grano: luminancia sobre la crema del atlas, medias por columna/fila con paso alto (ventana de 9 px).
const malla = (rgba) => {
  const L = new Float32Array(256 * 256);
  for (let q = 0; q < L.length; q++) { const o = q * 4, a = rgba[o + 3] / 255; L[q] = (0.3 * rgba[o] + 0.59 * rgba[o + 1] + 0.11 * rgba[o + 2]) * a + 225 * (1 - a); }
  let m = 0; for (const v of L) m += v; m /= L.length;
  let sd = 0; for (const v of L) sd += (v - m) ** 2; sd = Math.sqrt(sd / L.length) || 1;
  return Math.max(...[0, 1].map((eje) => {
    const c = Array.from({length: 256}, (_, k) => { let t = 0; for (let r = 0; r < 256; r++) t += eje ? L[k * 256 + r] : L[r * 256 + k]; return t / 256; });
    const hp = c.slice(8, -8).map((v, k) => v - c.slice(k + 4, k + 13).reduce((a, b) => a + b, 0) / 9);
    return Math.sqrt(hp.reduce((a, b) => a + b * b, 0) / hp.length) / sd;
  }));
};
// Cada clase con textura, sola en la tesela (Boca Chica z17): la malla de una textura no se diluye entre otras clases.
// También z15 y z18 (14-11, atlas nítido): el grano entra entero a z14 (teselas z15) y a z17 se sirve en z18 (sin ampliar
// ×2); el cultivo (clase 4) lleva ahora la textura aérea del suelo y las copas se dibujan desde 8 m por píxel.
for (const zt of [15, 17, 18]) {
  const [xb, yb] = tesela(SITIOS[0][1], SITIOS[0][2], zt);
  for (const c of [1, 2, 3, 4, 6, 8, 10]) {
    const v = malla(pintarFoto(new Uint8Array(SS * SS).fill(c), zt, xb, yb, {g: 2.2, grafico: true}));
    console.log(`  grano gráfico, clase ${c} sola a z${zt}: malla ${v.toFixed(2)} σ`);
    if (v > 0.2) fallos.push(`clase ${c} z${zt}: el grano de los estilos gráficos teje una malla (${v.toFixed(2)} σ > 0,2)`);
  }
}
for (const f of fallos) console.log('✗ ' + f);
console.log(fallos.length ? `\n${fallos.length} FALLOS` : `\nCobertura gráfica sin cian/azul ni rejilla (${estilos.length} estilos × ${SITIOS.length} sitios × z15/z17): todo bien.`);
process.exit(fallos.length ? 1 : 0);
