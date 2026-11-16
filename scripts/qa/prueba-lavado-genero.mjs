// LAVADO por género (16-11, barrido de los 16 estilos: ~40 avisos de contraste lavado, sobre todo en la selva del Congo y en
// los estilos claros y de noche). Antes de tocar arte o umbral se midió el contraste (p98 − p2, la cuenta de medirFoto) de
// referentes REALES del mismo sitio y escala (execution/referentes_contraste.py, execution/calibrar_lavado.py):
//  · la selva real es oscura y plana en foto (Esri y EOX: 0,03–0,14) y en noche (Black Marble 0,02, luna 0,06);
//  · la cartografía profesional de las mismas ciudades da 0,13–0,95 (National Geographic, Esri Topo y relieve, OpenTopoMap,
//    Positron, Liberty y Bright de OpenFreeMap) y en la selva a z10–z17 es una lámina (Esri Topo, Liberty, Positron: 0,00–0,07).
//  Las medidas son las de medirFoto en el propio Chromium (el lienzo reduce sin prefiltro: con un filtro de área salían hasta
//  0,23 más bajas; execution/medir_contraste.py ya reduce igual que el lienzo).
// Comprueba con scripts/qa/calibracion-lavado.json que el detector (scripts/qa/detectores.mjs, contrasteLavado):
//  1) NO avisa los referentes reales (salvo las láminas, que SÍ: el género se supera con datos, no se acepta la lámina);
//  2) SÍ avisa esos referentes con un velo que les quita la mitad del contraste (malos conocidos);
//  3) NO avisa los fotogramas del barrido del 16-11 que miden igual o más que su referente real (el detector viejo, con
//     0,3 para todo, daba los tres bloques por malos: esta prueba fallaba).
// Uso: node scripts/qa/prueba-lavado-genero.mjs
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {detectarFotograma} from './detectores.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cal = JSON.parse(readFileSync(join(RAIZ, 'scripts/qa/calibracion-lavado.json'), 'utf8'));
let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };

/** ¿Da el detector LAVADO de contraste para estas medidas y este estilo? (zoom 10, sin ciudades ni textos). */
const lavado = (estilo, m) => detectarFotograma({proyecto: {estilo, ancho: 1920, alto: 1080}},
  {t: 0, medidas: {negro: 0, desv: 0.2, sat: 0.3, celdasPlanas: 0, bordes: 0.1, blancos: [], ciudades: [], ...m}, cajas: [], info: {zoom: 10}})
  .some((h) => h.codigo === 'LAVADO' && h.detalle.startsWith('contraste'));

let n = 0;
for (const s of cal.sanos) {
  n++;
  const l = lavado(s.estilo, s);
  if (s.lamina && !l) mal(`lámina real ${s.nombre} (${s.genero}, p98 − p2 ${s.rango}) no se avisa`);
  if (!s.lamina && l) mal(`referente real ${s.nombre} (${s.genero}, p98 − p2 ${s.rango}, media ${s.media}) dado por lavado`);
}
for (const s of cal.malos) {
  n++;
  if (!lavado(s.estilo, s)) mal(`malo conocido ${s.nombre} (${s.genero}, p98 − p2 ${s.rango}, media ${s.media}) NO se avisa`);
}
for (const s of cal.nuestros) {
  n++;
  if (lavado(s.estilo, s)) mal(`fotograma del barrido ${s.nombre} (${s.estilo}, p98 − p2 ${s.rango}, media ${s.media}) sigue dado por lavado`);
}
// Un relleno de país que llena el cuadro (URSS roja a z6,6, 09-11) sigue siendo lavado en cualquier estilo de carta.
if (!lavado('geopolitico', {media: 0.35, rango: 0.05, p2: 0.33, p98: 0.38, agua: 0})) mal('relleno de país plano no se avisa');
n++;
// 4) Figura y fondo del género minimalista: el agua de «minimal» es la de Positron real (rgb(194, 200, 202), luminancia 0,78)
//    o más oscura. Con #DDE3E8 (0,88) el agua de Nueva York y Marsella a z10 salía tan clara o más que la tierra sombreada
//    (−0,01…+0,01 en el fotograma) y la costa no se leía; con la de Positron, +0,05 (Positron real: +0,13–0,17).
{
  const fuente = readFileSync(join(RAIZ, 'src/estilos.ts'), 'utf8');
  const bloque = /\n  minimal: \{([\s\S]*?)\n  \},/.exec(fuente)?.[1] ?? '';
  const lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  for (const k of ['oceano', 'lago']) {
    const c = new RegExp(`${k}: '(#[0-9A-Fa-f]{6})'`).exec(bloque)?.[1];
    n++;
    if (!c || lum(c) > 0.8) mal(`minimal: ${k} ${c} (luminancia ${c ? lum(c).toFixed(2) : '?'}) más claro que el agua de Positron real (0,78)`);
  }
}
const porGenero = (g) => cal.sanos.filter((s) => s.genero === g && !s.lamina).map((s) => s.rango).sort((a, b) => a - b);
for (const g of ['foto', 'carta', 'noche']) {
  const r = porGenero(g);
  console.log(`${g}: ${r.length} referentes reales, p98 − p2 ${r[0]?.toFixed(2)}–${r.at(-1)?.toFixed(2)}`);
}
console.log(`${n} casos (${cal.sanos.length} reales, ${cal.malos.length} malos conocidos, ${cal.nuestros.length} del barrido) · ${fallos ? `${fallos} FALLOS` : 'TODO BIEN'}`);
process.exit(fallos ? 1 : 0);
