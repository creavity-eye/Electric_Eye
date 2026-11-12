#!/usr/bin/env node
// Crédito corto del reel (src/overlay.ts, resumirFuente). 12-11: en 9:16 «De Necoclí a la ISS» salía
// «Sources: SpaceX , NASA  and IDSS and others» (una entrada con varias fuentes y paréntesis quitados a medias).
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
const src = readFileSync(new URL('../src/overlay.ts', import.meta.url), 'utf8');
const i = src.indexOf('export const resumirFuente');
const fin = src.indexOf('\n};', i) + 3;
const js = transformSync(src.slice(i, fin).replace('export const', 'const') + '\nexport {resumirFuente};', {loader: 'ts', format: 'esm'}).code;
const {resumirFuente} = await import(`data:text/javascript,${encodeURIComponent(js)}`);
const fallos = [];
const casos = [
  ['Perfil típico: SpaceX (vuelos de prueba de Starship), NASA (encuentro y acoplamiento con la ISS; HLS) e IDSS · sitio hipotético', 'es', 'Fuentes: SpaceX, NASA, IDSS'],
  ['Typical profile: SpaceX (Starship test flights), NASA (ISS rendezvous and docking; HLS) and IDSS · hypothetical site', 'en', 'Sources: SpaceX, NASA, IDSS'],
  ['Natural Earth · OpenStreetMap', 'es', 'Fuentes: Natural Earth, OpenStreetMap'],
];
for (const [f, idioma, esperado] of casos) {
  const t = resumirFuente(f, () => true, idioma);
  if (t !== esperado) fallos.push(`«${t}» ≠ «${esperado}»`);
  if (/\s,|\s{2}/.test(t)) fallos.push(`espacios mal puestos: «${t}»`);
}
const corto = resumirFuente('A · B · C · D', (t) => t.length < 18, 'en');
if (corto !== 'Sources: A and others') fallos.push(`recorte: «${corto}»`);
for (const f of fallos) console.log('MAL:', f);
console.log(fallos.length ? `prueba-resumir-fuente: ${fallos.length} fallo(s)` : 'Crédito corto del reel: TODO BIEN');
process.exit(fallos.length ? 1 : 0);
