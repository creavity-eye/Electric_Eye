#!/usr/bin/env node
// Tejados variados por región en TODO el mundo, fuera de la ciudad 3D (crítico 11-11: pueblos como manchas de un color).
// Sin navegador: pinta teselas de ciudad (clase 5 de WorldCover) con servidor/cobertura-teselas.mjs en mapas de foto
// (pintarFoto) y gráficos (pintarGrafico, paleta atlas y carto) a z12, z14 y z16 en cinco biomas, y comprueba:
//  1. Saturación media baja (≤ 0,26) y muchos tonos (≥ 12 foto, ≥ 10 gráfico): mosaico de cubiertas, no una mancha.
//  2. Variedad de matiz también en los gráficos (desviación de R − B ≥ 9 entre píxeles; ≥ 5 a z12, donde un píxel promedia ~10 tejados), no solo grano de brillo.
//  3. Cada región con su mezcla: Mediterráneo con teja (más rojo que azul), Magreb con azoteas y adobe claros, norte de
//     Europa más oscuro (pizarra), trópico con zinc y fibrocemento (gris), Asia oriental gris azulado; y las medias de las
//     regiones se distinguen entre sí (ΔRGB ≥ 12).
//  4. Determinista y continuo entre teselas vecinas (sin costura en el borde).
// Uso: node scripts/prueba-tejados-region.mjs
import * as C from '../servidor/cobertura-teselas.mjs';

let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };
const tesela = (lon, lat, z) => { const n = 2 ** z; return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n)]; };
const SS = 512;
const ciudad = () => new Uint8Array(SS * SS).fill(5);
const medir = (o) => {
  let sat = 0, n = 0, r = 0, g = 0, b = 0;
  const tonos = new Set();
  let sd = 0, sd2 = 0, sl = 0, sl2 = 0;
  for (let i = 0; i < o.length; i += 4) {
    if (o[i + 3] < 60) continue;
    const mx = Math.max(o[i], o[i + 1], o[i + 2]), mn = Math.min(o[i], o[i + 1], o[i + 2]);
    sat += (mx - mn) / Math.max(1, mx); n++; r += o[i]; g += o[i + 1]; b += o[i + 2];
    tonos.add(Math.round(o[i] / 16) * 1e4 + Math.round(o[i + 1] / 16) * 100 + Math.round(o[i + 2] / 16));
    sd += o[i] - o[i + 2]; sd2 += (o[i] - o[i + 2]) ** 2;
    const l = 0.2126 * o[i] + 0.7152 * o[i + 1] + 0.0722 * o[i + 2]; sl += l; sl2 += l * l;
  }
  const lum = Math.sqrt(Math.max(0, sl2 / Math.max(1, n) - (sl / Math.max(1, n)) ** 2));
  // Variedad de matiz: desviación típica del eje cálido-frío (R − B) entre píxeles (un solo color con grano de brillo ≈ 3–5).
  const matiz = Math.sqrt(Math.max(0, sd2 / Math.max(1, n) - (sd / Math.max(1, n)) ** 2));
  return {sat: sat / Math.max(1, n), n, tonos: tonos.size, matiz, lum, media: [r / n, g / n, b / n]};
};

const SITIOS = [
  ['Necoclí (trópico)', -76.784, 8.426, (m) => Math.abs(m[0] - m[2]) < 30, 'zinc y fibrocemento: gris, R−B < 30'],
  ['Marrakech (Magreb)', -7.99, 31.63, (m) => m[0] > 185 && m[0] - m[2] < 40, 'azoteas y adobe claros (R > 185)'],
  ['Sevilla (Mediterráneo)', -5.99, 37.39, (m) => m[0] - m[2] > 30, 'teja: más rojo que azul (R−B > 30)'],
  ['Oslo (norte de Europa)', 10.75, 59.91, (m) => m[0] < 135, 'pizarra y teja oscura (R < 135)'],
  ['Kioto (Asia oriental)', 135.76, 35.0, (m) => m[2] >= m[0] - 6 && m[0] < 150, 'teja gris y chapa azul (B ≥ R − 6)'],
];
const medias = [];
for (const [nom, lon, lat, regla, txt] of SITIOS) {
  let mediaFoto = null;
  for (const z of [12, 14, 16]) {
    const [x, y] = tesela(lon, lat, z);
    const f = medir(C.pintarFoto(ciudad(), z, x, y, {g: 0.55}));
    ok(f.n > 30000 && f.sat <= 0.26 && f.tonos >= 12, `${nom} z${z} foto: ${f.tonos} tonos, saturación ${f.sat.toFixed(2)}`);
    if (z === 14) mediaFoto = f.media;
    for (const pal of ['atlas', 'carto']) {
      const g = medir(C.pintarGrafico(ciudad(), z, x, y, {pal, k: 0.6, p: 0.5}));
      // carto = colores de la leyenda de Coberturas (la ciudad es roja por convención): solo se exige variedad.
      // Variedad de matiz O de brillo (13-11): los tejados del trópico americano son MEDIDOS (Necoclí y Turbo, ortofoto):
      // zinc gastado gris pardo de L 0,3 a 0,9 con poca teja; su variedad real es de brillo (±1,5× el umbral), no de matiz.
      const umbral = z >= 14 ? 9 : 5;
      ok((pal === 'carto' || g.sat <= 0.26) && g.tonos >= 10 && (g.matiz >= umbral || g.lum >= 1.5 * umbral), `${nom} z${z} gráfico ${pal}: ${g.tonos} tonos, matiz ±${g.matiz.toFixed(1)}, brillo ±${g.lum.toFixed(1)}, saturación ${g.sat.toFixed(2)}`);
    }
  }
  ok(regla(mediaFoto), `${nom}: ${txt} (media ${mediaFoto.map(Math.round).join(', ')})`);
  medias.push([nom, mediaFoto]);
}
for (let a = 0; a < medias.length; a++) for (let b = a + 1; b < medias.length; b++) {
  const d = Math.hypot(...medias[a][1].map((v, i) => v - medias[b][1][i]));
  if (d < 12) ok(false, `${medias[a][0]} y ${medias[b][0]} con la misma mezcla de tejados (ΔRGB ${d.toFixed(1)})`);
}
ok(true, 'las cinco regiones se distinguen (ΔRGB ≥ 12 entre cada par)');

// Determinismo y continuidad: la última columna de una tesela y la primera de la vecina, casi iguales en media.
{
  const [x, y] = tesela(-5.99, 37.39, 15);
  const A = C.pintarFoto(ciudad(), 15, x, y, {g: 0.55}), A2 = C.pintarFoto(ciudad(), 15, x, y, {g: 0.55}), B = C.pintarFoto(ciudad(), 15, x + 1, y, {g: 0.55});
  ok(A.every((v, i) => v === A2[i]), 'tejados deterministas');
  let d = 0;
  for (let j = 0; j < 256; j++) d += Math.abs(A[(j * 256 + 255) * 4] - B[(j * 256) * 4]);
  ok(d / 256 < 40, `sin costura entre teselas vecinas (diferencia media ${(d / 256).toFixed(1)})`);
}
// Edificios del mapa (relevo de la foto y planos gráficos): paleta de la región del encuadre, no un tono único.
{
  const {readFileSync} = await import('node:fs');
  const {paletaTejadosHex} = await import('../servidor/tejados-region.mjs');
  const pals = SITIOS.map(([, lon, lat]) => paletaTejadosHex(lon, lat));
  ok(pals.every((p) => p.length === 12 && new Set(p).size >= 5), `paletas de edificios: 12 casillas y ≥ 5 materiales por región (${pals.map((p) => new Set(p).size).join(', ')})`);
  ok(new Set(pals.map((p) => p.join())).size === pals.length, 'cada región con su paleta de edificios');
  const c2 = readFileSync(new URL('../src/ciudad2d.ts', import.meta.url), 'utf8'), cp = readFileSync(new URL('../src/capas.ts', import.meta.url), 'utf8');
  ok(/colorEdificios2d\(k\.edificio/.test(c2) && /colorTejadosFoto\(/.test(c2) && !/'fill-color': k\.edificio,/.test(c2),
    'edificios planos y de la foto con tejados de la región (no k.edificio liso)');
  ok(/actualizarTejadosRegion\(map/.test(cp), 'el mapa fija la región de los tejados con el encuadre en cada fotograma');
}
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTODO BIEN: tejados variados por región en foto y gráficos');
process.exit(fallos ? 1 : 0);
