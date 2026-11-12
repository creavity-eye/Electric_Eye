// Idioma y cifras del tramo espacial (revisión del reel Necoclí → ISS en inglés, 12-11):
//  1) «Carga desde Necoclí» (la plantilla carga-estacion la escribe en español) sale «Cargo from Necoclí» en inglés;
//  2) la línea de fuente del perfil típico y «sitio hipotético» se pasan al idioma del vídeo, en los dos sentidos;
//  3) la cifra con doble unidad que crece no enseña decimales que su valor final no tiene («17,327.7 mph»).
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-idioma-orbita.mjs
import {FUENTE_ACOPLE, textoOrbitaEnIdioma} from '../src/orbita-acople.ts';
import {readFileSync} from 'node:fs';

let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
const ES = /[áéíóúñ]|\b(desde|de la|perfil|vuelos|prueba|encuentro|acoplamiento|sitio|hipotético|carga)\b/i;
const EN = /\b(from|typical|profile|flights|rendezvous|docking|site|hypothetical|cargo)\b/i;
const fuente = `${FUENTE_ACOPLE.es} · sitio hipotético`;
const en = textoOrbitaEnIdioma(fuente, true);
if (ES.test(en.replace(/Necoclí/g, ''))) mal(`fuente en inglés con español: «${en}»`);
if (textoOrbitaEnIdioma(en, false) !== fuente) mal(`la fuente no vuelve al español: «${textoOrbitaEnIdioma(en, false)}»`);
if (textoOrbitaEnIdioma('Carga desde Necoclí', true) !== 'Cargo from Necoclí') mal(`carga: «${textoOrbitaEnIdioma('Carga desde Necoclí', true)}»`);
if (textoOrbitaEnIdioma('Cargo from Necoclí', false) !== 'Carga desde Necoclí') mal('carga: no vuelve al español');
if (EN.test(textoOrbitaEnIdioma(fuente, false))) mal('fuente en español con inglés');
if (textoOrbitaEnIdioma(`${FUENTE_ACOPLE.es} · sitio hipotético ajustado`, true) !== `${FUENTE_ACOPLE.en} · hypothetical site, adjusted`) mal('«sitio hipotético ajustado» sin traducir');
// Enganches en el código: la vista espacial traduce la carga y el overlay la fuente.
const ve = readFileSync(new URL('../src/vista-espacial.ts', import.meta.url), 'utf8');
const ov = readFileSync(new URL('../src/overlay.ts', import.meta.url), 'utf8');
if (!/carga: e\.orbita\.carga \? textoOrbitaEnIdioma\(e\.orbita\.carga, en\)/.test(ve)) mal('el HUD pinta la carga sin pasarla al idioma del vídeo');
if (!/conOrbita\(p\)\) p = \{\.\.\.p, fuente: textoOrbitaEnIdioma\(p\.fuente/.test(ov)) mal('la línea de fuente de la misión orbital no pasa al idioma del vídeo');
// 3) Decimales de la cifra que crece: los del valor final.
const cg = readFileSync(new URL('../src/cine-graficos.ts', import.meta.url), 'utf8');
if (!/export const decimalesCifra/.test(cg) || !/const dec = decimalesCifra\(e\.valor, e\.unidad!, idiomaVideo, e\.decimales, e\.valorOtro\);/.test(ov)) {
  mal('la cifra que crece calcula sus decimales con el valor intermedio («17,327.7 mph»)');
}
if (fallos) { console.error(`prueba-idioma-orbita: ${fallos} fallo(s)`); process.exit(1); }
console.log('Idioma del tramo espacial: carga, fuente y sitio hipotético en el idioma del vídeo; cifras sin decimales de más');
