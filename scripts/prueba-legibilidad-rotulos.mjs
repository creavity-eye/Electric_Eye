// Legibilidad sobre cualquier fondo (src/estilos.ts): ninguna capa de texto del mapa sin halo (ancho 0 o halo
// transparente), porque sobre relieve, satélite o una flecha de ataque el rótulo desaparece; y las cartelas de la
// leyenda (src/overlay.ts) dan contraste WCAG ≥ 7:1 sobre fondo blanco y negro. Estática, sin navegador.
import {readFileSync} from 'node:fs';
const est = readFileSync(new URL('../src/estilos.ts', import.meta.url), 'utf8');
const fallos = [];
for (const m of est.matchAll(/paint: \{'text-color'[^}]*\}/g)) {
  const t = m[0];
  if (/'text-halo-width': 0[,}]/.test(t)) fallos.push(`texto sin halo: ${t.slice(0, 90)}`);
  if (/'text-halo-color': 'rgba\(0,0,0,0\)'/.test(t)) fallos.push(`halo transparente: ${t.slice(0, 90)}`);
}
const ov = readFileSync(new URL('../src/overlay.ts', import.meta.url), 'utf8');
// Desde el 12-11 la leyenda toma su placa y su letra de src/lenguaje-grafico.ts (una tinta para todas las placas).
const LG = await import(new URL('../src/lenguaje-grafico.ts', import.meta.url).href);
const alfaPapel = Number(ov.match(/PAPEL_LEYENDA = LG\.tinta\(([\d.]+)\)/)?.[1]);
if (!(alfaPapel > 0) || !/TINTA_LEYENDA = LG\.CREMA;/.test(ov)) throw new Error('la leyenda ya no usa LG.tinta()/LG.CREMA: actualizar la prueba');
const rgba = [LG.TINTA.r, LG.TINTA.g, LG.TINTA.b, alfaPapel];
const tinta = LG.CREMA.slice(1).match(/../g).map((h) => parseInt(h, 16));
const lum = (c) => c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
for (const fondo of [[255, 255, 255], [0, 0, 0]]) {
  const mezcla = rgba.slice(0, 3).map((v, i) => v * rgba[3] + fondo[i] * (1 - rgba[3]));
  const [a, b] = [lum(tinta), lum(mezcla)].sort((x, y) => y - x);
  const k = (a + 0.05) / (b + 0.05);
  if (k < 7) fallos.push(`leyenda: contraste ${k.toFixed(1)}:1 sobre ${fondo.join(',')}`);
}
for (const f of fallos) console.log(`  ✗ ${f}`);
console.log(fallos.length ? `FALLA: ${fallos.length}` : 'Legibilidad de rótulos: OK');
process.exit(fallos.length ? 1 : 0);
