// Pruebas de la revisión de textos frente a planos (docs/REELS-CINE.md §6.4, puntos 3 a 5; servidor/lectura.mjs →
// revisarPlanosTexto) y de la plantilla de reel de 90 s (servidor/plantilla-reel.mjs). Uso: node scripts/prueba-lectura-planos.mjs
import assert from 'node:assert/strict';
import {revisarLectura, revisarPlanosTexto, topePalabrasPlano, tramosDePlanos} from '../servidor/lectura.mjs';
import {BLOQUES_90, bloquesPara, plantillaReel} from '../servidor/plantilla-reel.mjs';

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
  assert.deepEqual(problemas(P([{...r, hasta: 6.0}])), [], 'si el corte lo hace persistir lo que tarda en leerse');
  assert.deepEqual(problemas(P([{...r, desde: 8.5, hasta: 9}])), ['final'], 'al final del vídeo no persiste');
});
prueba('leyenda y fecha no cuentan', () => {
  assert.deepEqual(problemas(P([{tipo: 'leyenda', entradas: [{texto: 'Irán'}]}, {tipo: 'fecha', texto: '2026', desde: 2.5}])), []);
});

const GUION = {pasos: {
  gancho: {lugar: 'Estrecho de Ormuz', titulo: '¿Puede Irán cerrar Ormuz?'},
  contexto: [{lugar: 'Irán', rotulos: [{texto: 'Irán'}]}, {lugar: 'Estrecho de Ormuz', cartela: {texto: '≈ 20 % del petróleo mundial', fuente: 'EIA, 2024'}}],
  desarrollo: [{lugar: 'Bandar Abbas', titulo: 'La base de la flota', cartela: {texto: '≈ 39 km de anchura', fuente: 'medido'}}],
  giro: [{lugar: 'Golfo Pérsico', aviso: {texto: 'Nunca lo ha cerrado del todo', fuente: 'EIA'}}],
  consecuencia: [{lugar: 'Estrecho de Ormuz'}],
  cierre: [{cierre: 'Ormuz fija el precio'}, {cta: 'Síguenos para más'}],
}};
prueba('plantilla: bloques de 90 s sin huecos', () => {
  assert.equal(BLOQUES_90[0].desde, 0);
  assert.equal(BLOQUES_90.at(-1).hasta, 90);
  for (let i = 1; i < BLOQUES_90.length; i++) assert.equal(BLOQUES_90[i].desde, BLOQUES_90[i - 1].hasta);
  const b60 = bloquesPara(60);
  assert.equal(b60.at(-1).hasta, 60);
  assert.equal(b60[0].hasta, 3);
});
prueba('plantilla: planos que suman 90 s, de 2,5–4,5 s, con gancho y cierre', () => {
  const r = plantillaReel(GUION);
  const suma = r.planos.reduce((a, x) => a + x.duracion, 0);
  assert.ok(Math.abs(suma - 90) < 1e-6, `suma ${suma}`);
  for (const x of r.planos) assert.ok(x.duracion >= 2.5 && x.duracion <= 4.5, `plano ${x.n} de ${x.duracion} s`);
  assert.equal(r.planos[0].tipo, 'zoom_in');
  assert.equal(r.planos.filter((x) => x.tipo === 'orbita').length, 1, 'una órbita por reel');
  assert.equal(r.planos.at(-1).lugar, 'Estrecho de Ormuz', 'el cierre vuelve al encuadre del gancho');
  assert.deepEqual(r.avisos, []);
  assert.deepEqual(r.revision, []);
});
prueba('plantilla: textos que se leen (mismo revisor)', () => {
  const r = plantillaReel(GUION);
  const t = r.elementos.find((e) => e.texto.startsWith('¿Puede'));
  assert.equal(t.desde, 0.2, 'título del gancho en t = 0,2 s');
  const p = {duracion: 90, camara: r.planos.map((x, i) => ({t: x.desde, centro: [0, 0], zoom: 4, ...(i ? {corte: true} : {})})), elementos: r.elementos};
  assert.deepEqual([...revisarLectura(p), ...revisarPlanosTexto(p)], []);
  const c = r.elementos.find((e) => e.tipo === 'cifra' && e.valor === 20);
  assert.ok(c && c.sufijo === ' %' && c.prefijo === '≈ ' && c.etiqueta.includes('(EIA)'), 'cartela con cifra → cifra con la fuente corta');
  assert.ok(r.fuentes.includes('EIA'), 'las fuentes van a la línea de fuente');
});
prueba('plantilla: avisa de lo que no cumple', () => {
  const r = plantillaReel({pasos: {gancho: {lugar: 'Kiev', titulo: 'Uno dos tres cuatro cinco seis siete ocho nueve diez'},
    contexto: {lugar: 'Kiev', cartela: {texto: '≈ 600 000 soldados'}}}});
  assert.ok(r.avisos.some((x) => /≤ 8/.test(x)), 'título largo');
  assert.ok(r.avisos.some((x) => /sin fuente/.test(x)), 'cartela sin fuente');
  assert.ok(r.revision.length > 0, 'el título de 10 palabras no se lee en el gancho');
});

console.log(`\n${n} pruebas bien`);
