#!/usr/bin/env node
// Prueba del encargo F, parte 3: datos del catálogo y mensajes del servidor en inglés.
//  1. Catálogo 3D: cada pieza tiene nombre_en, grupo_en y descripcion_en sin español (servidor/catalogo3d.json).
//  2. Capas temáticas y escenarios de la galería: nombre_en/notas_en y fuentes_en/avisos_en, con los mismos puntos «·».
//  3. revisar_proyecto en inglés: los fallos y la puntuación de dirección de los escenarios de la galería y de un
//     proyecto hecho a propósito con muchos fallos salen todos traducidos (servidor/mensajes-en.mjs), sin español.
// Uso: node scripts/prueba-mensajes-en.mjs
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (...r) => JSON.parse(readFileSync(join(RAIZ, ...r), 'utf8'));
// Español que no puede quedar: letras propias y palabras frecuentes que no existen en inglés. Lo citado entre «» y los
// nombres propios (topónimos, designaciones) se quitan antes de mirar.
const ESPANOL = /[ñ¿¡]|\b(el|los|las|del|una|que|para|con|sin|pero|está|están|plano|cámara|rótulo|texto|fuente|cifra|ruta|país|países|muévelo|pon|añade|quita|corta|lectura|segundo|hasta|desde)\b/i;
const limpio = (s) => String(s).replace(/«[^»]*»/g, '«»').replace(/"[^"]*"/g, '""')
  // Topónimos y nombres de campos o parámetros (son código: van tal cual).
  .replace(/Los Angeles|el-Mandeb|EL\/M|\{fuente\}|desde\/hasta|\bruta =|\bdesde \(start|\(secundaria\)/g, '').replace(/\b(desde|hasta|fuente|cruza|encadenar|seguir|fijo|vuelo)\b(?=[:")])/g, '');
const fallosEs = [];
const mirar = (donde, s) => { if (ESPANOL.test(limpio(s))) fallosEs.push(`${donde}: ${s}`); };

// 1. Catálogo 3D
const cat = leer('servidor', 'catalogo3d.json');
const PROPIOS = /Arc de Triomphe|Sagrada Família|Torre (Latinoamericana|Colpatria|Reforma|Glòries)|Gran Torre Santiago|Parque Central|Huaca Pucllana|Cristo Rei|Copan|Álvaro de Bazán|Juan Carlos|Isaac Peral|Pizarro|Almirante|de Gaulle|Belém|Casa Batlló/g;
for (const p of cat.piezas) {
  assert.ok(p.nombre_en, `${p.clave}: sin nombre_en`);
  assert.ok(p.grupo_en, `${p.clave}: sin grupo_en`);
  assert.ok(p.descripcion && p.descripcion_en, `${p.clave}: sin descripción`);
  mirar(`pieza ${p.clave}`, `${p.nombre_en.replace(PROPIOS, '')} · ${p.grupo_en} · ${p.descripcion_en}`);
}
assert.equal(cat.piezas.find((p) => p.clave === 'torre-eiffel')?.nombre_en, 'Eiffel Tower');
assert.equal(cat.indice['ironDomelauncher'.toLowerCase()] ?? cat.indice.irondomelauncher, cat.piezas.find((p) => p.nombre_en === 'Iron Dome (launcher)')?.clave,
  'el nombre en inglés no encuentra su pieza en el índice');

// 2. Capas temáticas y escenarios
for (const c of leer('public', 'data', 'tematicas', 'catalogo.json')) {
  assert.ok(c.nombre_en && (!c.notas || c.notas_en), `capa ${c.id}: sin nombre_en o notas_en`);
  mirar(`capa ${c.id}`, `${c.nombre_en} · ${c.notas_en ?? ''}`);
}
const indice = leer('public', 'escenarios', 'indice.json');
for (const e of indice) {
  for (const k of ['fuentes', 'avisos']) {
    if (!e[k]) continue;
    assert.ok(e[`${k}_en`], `escenario ${e.id}: sin ${k}_en`);
    assert.equal(e[`${k}_en`].split(' · ').length, e[k].split(' · ').length, `escenario ${e.id}: ${k}_en no tiene los mismos puntos`);
    mirar(`escenario ${e.id} ${k}`, e[`${k}_en`].replace(/Mémorial de Verdun|Comisión Electoral/g, ''));
  }
}

// 3. revisar_proyecto en inglés
const {revisarProyecto, evaluarDireccion, revisarPlan} = await import(join(RAIZ, 'servidor', 'mcp.mjs'));
const {traducirMensaje, mensajesEnIngles} = await import(join(RAIZ, 'servidor', 'mensajes-en.mjs'));
const sinPatron = new Set();
const comprobar = (donde, m) => {
  const en = traducirMensaje(m);
  if (en === m) sinPatron.add(m.replace(/«[^»]*»/g, '«…»').replace(/\d+([.,]\d+)?/g, 'N').slice(0, 160));
  else mirar(donde, en);
};
const proyectos = readdirSync(join(RAIZ, 'public', 'escenarios')).filter((f) => /\.(16x9|9x16)\.json$/.test(f));
let n = 0;
for (const f of proyectos) {
  const p = leer('public', 'escenarios', f);
  const fallos = revisarProyecto(p);
  for (const m of fallos) { comprobar(f, m); n++; }
  for (const x of evaluarDireccion(p, {fallos}).problemas) { comprobar(f, x.problema); comprobar(f, x.cambio); n += 2; }
}
// Un proyecto con muchos fallos a propósito.
const malo = {ancho: 1920, alto: 1080, fps: 30, duracion: 30, estilo: 'atlas', fuente: '', opciones: {idioma: 'en'},
  camara: [{id: 'k1', t: 0, centro: [50, 30], zoom: 4, rumbo: 0, inclinacion: 55}, {id: 'k2', t: 12, centro: [50, 30], zoom: 4, rumbo: 0, inclinacion: 55, corte: true},
    {id: 'k3', t: 13.5, centro: [52, 30], zoom: 4.2, rumbo: 70, inclinacion: 30, corte: true}, {id: 'k4', t: 30, centro: [52, 30], zoom: 4.2, rumbo: 70, inclinacion: 30}],
  elementos: [
    {id: 'a', tipo: 'columna', nombre: 'Col', en: [50, 30], desde: 0, hasta: 10},
    {id: 'b', tipo: 'grafico', nombre: 'Gráfico', titulo: 'Gasto', barras: [{etiqueta: 'A', valor: 1}], desde: 2, hasta: 8},
    {id: 'c', tipo: 'cifra', nombre: 'Cifra', valor: 3, desde: 2, hasta: 6},
    {id: 'd', tipo: 'texto', texto: 'Un rótulo larguísimo que no cabe en el mapa', en: [50, 30], desde: 1, hasta: 3},
    {id: 'e', tipo: 'pin', nombre: 'Base', texto: 'Base', estilo: 'ficha', forma: 'unidad', icono: 'tanque-inventado', pais: 'iran', en: [10, 10], desde: 0, hasta: 30},
    {id: 'f', tipo: 'zona', nombre: 'Territorio reclamado', estilo: 'area', radioKm: 80, en: [51, 31], color: '#c00', desde: 0, hasta: 30},
    {id: 'g', tipo: 'pais', iso: 'IRN', nombre: 'Irán', color: '#c00', desde: 0, hasta: 30},
    {id: 'h', tipo: 'pais', iso: 'IRQ', nombre: 'Irak', color: '#0c0', desde: 0, hasta: 30},
    {id: 'i', tipo: 'texto', texto: 'IRÁN', en: [53, 32], desde: 0, hasta: 30},
    {id: 'j', tipo: 'ruta', nombre: 'Frontera de 1975', puntos: [[48, 30], [49, 31]], desde: 0, hasta: 30},
    {id: 'k', tipo: 'titulo', texto: 'Título', desde: 14, hasta: 18}, {id: 'l', tipo: 'titulo', texto: 'Otro título', desde: 18, hasta: 22},
  ]};
for (const m of revisarProyecto(malo)) { comprobar('malo', m); n++; }
for (const m of revisarPlan('1. Irán tiene 1.648.195 km² y 89 millones de habitantes', malo)) { comprobar('plan', m); n++; }
for (const x of evaluarDireccion(malo).problemas) { comprobar('malo', x.problema); comprobar('malo', x.cambio); n += 2; }
// La respuesta entera de la herramienta: claves de mensajes traducidas, datos intactos.
const r = mensajesEnIngles({resultado: 'Sin fallos.', direccion: {total: 7, lo_que_mas_baja: ['[cierre] El cierre repite el título del principio → Cierra con la conclusión (qué está en juego), no con el título.']}, texto: 'Sin fallos.'});
assert.equal(r.resultado, 'No issues.');
assert.equal(r.texto, 'Sin fallos.', 'un dato del proyecto no se traduce');
assert.match(r.direccion.lo_que_mas_baja[0], /^\[ending\] The ending repeats the opening title →/);

if (sinPatron.size) console.error(`Mensajes sin traducción (${sinPatron.size}):\n- ${[...sinPatron].join('\n- ')}`);
if (fallosEs.length) console.error(`Con español (${fallosEs.length}):\n- ${fallosEs.slice(0, 40).join('\n- ')}`);
assert.equal(sinPatron.size, 0, 'hay mensajes de revisar_proyecto sin traducción');
assert.equal(fallosEs.length, 0, 'hay textos en inglés con español');
console.log(`OK: ${cat.piezas.length} piezas, ${indice.length} escenarios y ${n} mensajes de revisar_proyecto en inglés.`);
process.exit(0);
