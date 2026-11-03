// Prueba de la estimación sin tarjeta gráfica y del límite adaptativo de vista_previa (QA 11-2026):
//  1. Antes de encargar ya se sabe si hay tarjeta (sonda del navegador del render, cacheada): sin ella la cifra son horas,
//     no «≈ 7 min»; aviso_gpu lo dice y la primera sugerencia es el borrador. En español y en inglés.
//  2. vista_previa no se corta a los 180 s con otro render en marcha: el límite crece (×4 con render, ×2 sin tarjeta) y
//     el mensaje dice qué pasa y qué hacer, ES/EN.
// Uso: node scripts/prueba-render-gpu.mjs  (con un Chromium de Playwright también prueba la sonda real).
import assert from 'node:assert/strict';
import {limiteAdaptativo, mensajeVistaCortada, LIMITE_VISTA_MAX_MS} from '../servidor/limite-vista.mjs';

let fallos = 0;
const prueba = async (nombre, fn) => {
  try {
    await fn();
    console.log(`  ✓ ${nombre}`);
  } catch (e) {
    fallos++;
    console.log(`  ✗ ${nombre}: ${e.message}`);
  }
};
const render = await import('../servidor/render.mjs');

// Sonda real (si hay navegador): en Linux el render va siempre por SwiftShader, así que debe dar gpu false.
await prueba('sonda de la tarjeta con el navegador del render', async () => {
  const s = await render.sondearGpu({forzar: true});
  if (!s) return console.log('    (sin navegador: sonda omitida)');
  assert.equal(typeof s.gpu, 'boolean');
  assert.ok(s.tarjeta.length > 0);
  if (process.platform === 'linux') assert.equal(s.gpu, false, `en Linux el render es por software: ${s.tarjeta}`);
  assert.deepEqual(render.tarjetaConocida()?.gpu, s.gpu, 'la sonda queda en caché');
});

const reel = {nombre: 'Prueba', ancho: 1920, alto: 1080, fps: 30, duracion: 60, opciones: {}, camara: [], elementos: []};
process.env.EE_GPU = '0';
await prueba('sin tarjeta: horas desde el principio, aviso y borrador primero (ES)', () => {
  const e = render.estimarRender(reel);
  assert.equal(e.gpu, false);
  assert.ok(e.segundos > 3600, `estima ${e.texto}, debería ser > 1 h`);
  assert.match(e.texto, /h$/);
  assert.match(e.aviso_gpu, /Sin tarjeta gráfica.*borrador/s);
  assert.match(e.sugerencias[0].texto, /borrador/);
  assert.ok(e.largo);
});
await prueba('sin tarjeta: en inglés', () => {
  const e = render.estimarRender({...reel, opciones: {idioma: 'en'}});
  assert.match(e.aviso_gpu, /^No graphics card.*draft/s);
  assert.match(e.base, /approximate|measured/);
  assert.match(e.sugerencias[0].texto, /draft/);
  assert.match(render.estimarRender(reel, {idioma: 'en'}).aviso_gpu, /^No graphics card/, 'el idioma pedido manda');
});
process.env.EE_GPU = '1';
await prueba('con tarjeta: minutos y sin aviso', () => {
  const e = render.estimarRender(reel);
  assert.equal(e.gpu, true);
  assert.equal(e.aviso_gpu, undefined);
  assert.ok(e.segundos < 3600, e.texto);
});
delete process.env.EE_GPU;

await prueba('límite de vista_previa: crece con render en marcha y sin tarjeta, con tope', () => {
  assert.equal(limiteAdaptativo(180000, {ocupado: false, gpu: true}), 180000);
  assert.equal(limiteAdaptativo(180000, {ocupado: true, gpu: true}), 720000);
  assert.equal(limiteAdaptativo(180000, {ocupado: true, gpu: false}), 1440000);
  assert.equal(limiteAdaptativo(1200000, {ocupado: true, gpu: false}), LIMITE_VISTA_MAX_MS);
  assert.ok(LIMITE_VISTA_MAX_MS < 1800000, 'por debajo de MCP_TOOL_TIMEOUT del chat');
});
await prueba('mensaje de vista cortada: qué pasa y qué hacer, ES/EN', () => {
  const c = {ocupado: true, render: 'Ormuz', hecho: 120, total: 900, gpu: false};
  assert.match(mensajeVistaCortada(720000, c, 'es'), /12 min: en este ordenador se está renderizando otro vídeo \(«Ormuz», 120\/900\).*esperar_render/);
  assert.match(mensajeVistaCortada(720000, c, 'en'), /^Preview not ready after 12 min: another video is rendering.*esperar_render/);
  assert.match(mensajeVistaCortada(360000, {ocupado: false, gpu: false}, 'es'), /no tiene tarjeta gráfica/);
});

console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
