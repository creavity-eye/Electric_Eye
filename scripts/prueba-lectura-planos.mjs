// Pruebas de la revisión de textos frente a planos (docs/REELS-CINE.md §6.4, puntos 3 a 5; servidor/lectura.mjs →
// revisarPlanosTexto) y de la plantilla de reel de 90 s (servidor/plantilla-reel.mjs). Uso: node scripts/prueba-lectura-planos.mjs
import assert from 'node:assert/strict';
import {revisarPlanosTexto, topePalabrasPlano, tramosDePlanos} from '../servidor/lectura.mjs';

let n = 0;
const prueba = (nombre, f) => { f(); n++; console.log(`ok  ${nombre}`); };
// Tres planos de 3 s: 0–3, 3–6, 6–9.
const cam = [{t: 0, centro: [0, 0], zoom: 4}, {t: 3, centro: [0, 0], zoom: 4, corte: true}, {t: 6, centro: [0, 0], zoom: 4, corte: true}];
const P = (elementos) => ({duracion: 9, camara: cam, elementos});
const problemas = (p) => revisarPlanosTexto(p).map((x) => x.problema).sort();

prueba('tramos de los planos', () => {
  assert.deepEqual(tramosDePlanos(P([])).map((x) => [x.desde, x.hasta]), [[0, 3], [3, 6], [6, 9]]);
  assert.deepEqual(tramosDePlanos({duracion: 5, camara: [{t: 0}, {t: 4}]}).map((x) => [x.desde, x.hasta]), [[0, 5]]);
});
prueba('tope de palabras: 9 en 3 s, 3 por segundo', () => {
  assert.equal(topePalabrasPlano(3), 9);
  assert.equal(topePalabrasPlano(3.5), 10);
  assert.equal(topePalabrasPlano(2), 6);
});
prueba('punto 3: cartela que cruza de plano sin motivo', () => {
  const c = {id: 'c', tipo: 'texto', texto: '≈ 40 km de agua', desde: 0.5, hasta: 4};
  assert.deepEqual(problemas(P([c])), ['cruza']);
  assert.deepEqual(problemas(P([{...c, hasta: 3.5}])), [], 'hasta 0,5 s en el siguiente se tolera');
  assert.deepEqual(problemas(P([{...c, cruza: true}])), [], 'con motivo explícito no avisa');
  assert.deepEqual(problemas(P([{...c, tipo: 'pin', lectura: 'rotulo', texto: 'Teherán'}])), [], 'un rótulo de lugar sigue nombrándolo');
  assert.deepEqual(problemas(P([{...c, desde: 6.2, hasta: 9}])), [], 'el último plano no tiene siguiente');
});
prueba('punto 4: tope de palabras de pantalla por plano', () => {
  const t = {tipo: 'titulo', texto: 'Una dos tres cuatro cinco', desde: 0.2, hasta: 2.9};
  const c = {tipo: 'texto', lectura: 'cartela', texto: 'seis siete ocho nueve', desde: 0.5, hasta: 2.9};
  assert.deepEqual(problemas(P([t, c])), [], '9 palabras en 3 s caben');
  assert.deepEqual(problemas(P([t, {...c, texto: 'seis siete ocho nueve diez'}])), ['palabras']);
  assert.deepEqual(problemas(P([t, {...c, desde: 3.2, hasta: 5.9, texto: 'seis siete ocho nueve diez'}])), [],
    'el texto que entra en otro plano cuenta en ese');
});
prueba('punto 5: nada de texto nuevo en los últimos 0,8 s', () => {
  const r = {tipo: 'texto', texto: 'Estrecho de Ormuz', desde: 2.5, hasta: 3};
  assert.deepEqual(problemas(P([r])), ['final']);
  assert.deepEqual(problemas(P([{...r, desde: 2.1}])), [], 'a 0,9 s del corte sí');
  assert.deepEqual(problemas(P([{...r, hasta: 5.5}])), [], 'si el corte lo hace persistir lo que tarda en leerse');
  assert.deepEqual(problemas(P([{...r, desde: 8.5, hasta: 9}])), ['final'], 'al final del vídeo no persiste');
});
prueba('leyenda y fecha no cuentan', () => {
  assert.deepEqual(problemas(P([{tipo: 'leyenda', entradas: [{texto: 'Irán'}]}, {tipo: 'fecha', texto: '2026', desde: 2.5}])), []);
});

console.log(`\n${n} pruebas bien`);
