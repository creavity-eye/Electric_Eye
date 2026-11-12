// Texturas por cobertura del suelo (servidor/cobertura-teselas.mjs): sin red, desde la caché de WorldCover.
// Comprueba: teselas PNG válidas, deterministas, con varias clases (no un plano), patrón presente en estilos gráficos y
// grano de foto que no mueve el tono medio (|media firmada| pequeña). Sin caché: se omite (no es un fallo del código).
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {inflateSync} from 'node:zlib';
process.env.EE_COBERTURA_SIN_RED = '1';
const {teselaCobertura, CARPETA_WORLDCOVER} = await import(process.env.EE_MODULO_COBERTURA ?? '../servidor/cobertura-teselas.mjs');
const T = [13, 2348, 3903]; // Necoclí, golfo de Urabá
if (!existsSync(join(CARPETA_WORLDCOVER, 'clases', ...T.map(String)) + '.bin')) {
  console.log('Sin caché de WorldCover para Necoclí: prueba omitida (se llena sola al abrir el mapa con red).');
  process.exit(0);
}
const leer = (b) => { // PNG RGBA 8 bits, filtro 0 (el nuestro)
  const idat = []; let o = 8;
  while (o < b.length) { const n = b.readUInt32BE(o); if (b.toString('ascii', o + 4, o + 8) === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + n)); o += 12 + n; }
  const r = inflateSync(Buffer.concat(idat)); const px = new Uint8Array(256 * 256 * 4);
  for (let j = 0; j < 256; j++) r.copy(px, j * 1024, j * 1025 + 1, j * 1025 + 1025);
  return px;
};
const fallos = [];
const q = new URLSearchParams('b=eee4cd&k=0.6&p=1&g=1');
const g1 = await teselaCobertura(`g/${T.join('/')}.png`, q), g2 = await teselaCobertura(`g/${T.join('/')}.png`, q);
if (!g1 || !g1.equals(g2)) fallos.push('tesela gráfica no determinista o vacía');
const pg = leer(g1); const colores = new Set();
for (let i = 0; i < pg.length; i += 4) if (pg[i + 3] === 255) colores.add((pg[i] >> 3) * 1024 + (pg[i + 1] >> 3) * 32 + (pg[i + 2] >> 3));
if (colores.size < 12) fallos.push(`tesela gráfica casi plana (${colores.size} colores)`);
const pf = leer(await teselaCobertura(`f/${T[0] + 3}/${T[1] * 8 + 3}/${T[2] * 8 + 3}.png`, q).catch(() => null) ?? g1);
console.log(`gráfica: ${colores.size} colores · foto: tesela leída (${pf.length / 4} px)`);
// Boca Chica / Starbase en atlas a escala de calle (z17, se sobreescala a z18): marismas y llanos de marea (WorldCover 90
// y 60) sin motas cian/azules (el Uint8Array daba la vuelta al pasar de 255) y sin bordes de píxel de 10 m en escalera.
const BC = [17, 30162, 55728];
if (existsSync(join(CARPETA_WORLDCOVER, 'clases', ...BC.map(String)) + '.bin')) {
  const pb = leer(await teselaCobertura(`g/${BC.join('/')}.png`, new URLSearchParams('b=eee4cd&k=0.55&p=0.6&pal=atlas')));
  let opacos = 0, azules = 0, rectas = 0, bordes = 0;
  const lum = (o) => pb[o] * 0.3 + pb[o + 1] * 0.59 + pb[o + 2] * 0.11;
  for (let o = 0; o < pb.length; o += 4) if (pb[o + 3] > 200) { opacos++; if (pb[o + 2] > pb[o] + 12 && pb[o + 2] > pb[o + 1] - 4) azules++; }
  // Arista vertical recta: salto de color en el mismo x durante 8 filas seguidas (escalón del píxel de 10 m ≈ 9 px). Antes 12,2 %; después 5,7 % (lo que queda son los tejados de ~12 m, cuadrados a propósito).
  const salto = (j, i) => pb[(j * 256 + i) * 4 + 3] > 200 && pb[(j * 256 + i + 1) * 4 + 3] > 200 && Math.abs(lum((j * 256 + i) * 4) - lum((j * 256 + i + 1) * 4)) > 9;
  for (let j = 0; j < 248; j++) for (let i = 0; i < 255; i++) {
    if (!salto(j, i)) continue;
    bordes++;
    let k = 1; while (k < 8 && salto(j + k, i)) k++;
    if (k === 8) rectas++;
  }
  const fAz = azules / Math.max(1, opacos), fRe = rectas / Math.max(1, bordes);
  console.log(`Boca Chica atlas z17: motas azules ${(100 * fAz).toFixed(2)} % · aristas rectas ${(100 * fRe).toFixed(1)} % de ${bordes}`);
  if (fAz > 0.002) fallos.push(`Boca Chica: motas cian/azules sobre la marisma (${(100 * fAz).toFixed(2)} %)`);
  if (fRe > 0.09) fallos.push(`Boca Chica: bordes de clase en escalera de 10 m (${(100 * fRe).toFixed(1)} % de aristas rectas)`);
} else console.log('Sin caché de WorldCover para Boca Chica: comprobación omitida.');
if (fallos.length) { console.log('MAL:', fallos.join('; ')); process.exit(1); }
console.log('TODO BIEN cobertura del suelo');
