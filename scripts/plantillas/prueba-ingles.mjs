// Prueba de una plantilla en inglés (encargo F, parte 2): la plantilla «Attack by X on Y» (public/plantillas-chat.json,
// `ejemplo_en`) montada por el conector MCP como lo haría el chat con la interfaz en inglés: idioma 'en' (nombres del mapa
// con name_en), título, rótulos, leyenda y fuente en inglés, y la distancia con `texto_en` de medir. Comprueba que
// revisar_proyecto da «Sin fallos», que ningún texto de pantalla del proyecto queda en español y hace la hoja
// docs/img/plantilla-en-ataque.jpg (revisarla a ojo: nombres de países en inglés, «Source:», «Iran» / «Israel»).
// Uso: npx vite --port 6481 --strictPort (raíz del repo) y luego: PUERTO=6481 node scripts/plantillas/prueba-ingles.mjs
// No renderiza vídeo: solo fotogramas para la hoja.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {chromium} from 'playwright-core';
import {teselaSintetica, TILEJSON_SINTETICO} from '../ciudades-2d/teselas-sinteticas.mjs';
import {RAIZ} from '../qa-catalogo/comun.mjs';

const PUENTE = process.env.EE_PUERTO ?? '6482';
const WEB = process.env.PUERTO ?? '6481';
const plantilla = JSON.parse(readFileSync(join(RAIZ, 'public', 'plantillas-chat.json'), 'utf8')).find((t) => t.id === 'ataque');
assert.ok(plantilla?.ejemplo_en && plantilla.titulo_en, 'la plantilla «ataque» no tiene su versión en inglés');
console.log(`Pedido (EN): ${plantilla.ejemplo_en}`);

const ESPAÑOL = /[áéíóúñ¿¡]|\b(de|del|la|las|el|los|con|para|por|que|sin|una?|y|en|contra|alcance|fuente)\b/i;
const cliente = new Client({name: 'prueba-plantilla-ingles', version: '1.0.0'});
await cliente.connect(new StdioClientTransport({command: process.execPath, args: [join(RAIZ, 'servidor', 'mcp.mjs')],
  env: {...process.env, EE_PUERTO: PUENTE, EE_PUERTO_WEB: WEB, EE_TOPE_HOJAS: '999', EE_TOPE_VISTAS: '999'}, stderr: 'inherit'}));
const navegador = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const texto = (r) => r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
const llamar = async (name, args = {}) => {
  const r = await cliente.callTool({name, arguments: args}, undefined, {timeout: 1800000});
  const t = texto(r);
  assert.ok(!r.isError, `${name}: ${t}`);
  let j = null;
  try { j = JSON.parse(t); } catch { /* texto suelto */ }
  return {r, t, j};
};
let fallo = false;
try {
  const contexto = await navegador.newContext({viewport: {width: 1920, height: 1080}});
  await contexto.addInitScript(() => { try { localStorage.setItem('electric-eye:idioma', 'en'); } catch { /* */ } });
  // Sin red: las teselas de OpenFreeMap se sirven sintéticas (como scripts/plantillas/prueba.mjs).
  await contexto.route('https://tiles.openfreemap.org/**', async (ruta) => {
    const u = new URL(ruta.request().url());
    if (u.pathname === '/planet') {
      return ruta.fulfill({status: 200, contentType: 'application/json', headers: {'Access-Control-Allow-Origin': '*'},
        body: JSON.stringify(TILEJSON_SINTETICO('https://tiles.openfreemap.org/sint'))});
    }
    const m = /^\/sint\/(\d+)\/(\d+)\/(\d+)\.pbf$/.exec(u.pathname);
    if (!m) return ruta.fulfill({status: 404, body: ''});
    return ruta.fulfill({status: 200, contentType: 'application/x-protobuf', headers: {'Access-Control-Allow-Origin': '*'},
      body: Buffer.from(teselaSintetica(+m[1], +m[2], +m[3]))});
  });
  const pagina = await contexto.newPage();
  await pagina.goto(`http://127.0.0.1:${WEB}/index.html?puente=${PUENTE}`, {waitUntil: 'load', timeout: 300000});
  await pagina.click('[data-vista="editor"]', {timeout: 600000});
  for (let i = 0; ; i++) {
    try { await cliente.callTool({name: 'ver_estado', arguments: {}}); break; } catch (e) { if (i > 300) throw e; await pagina.waitForTimeout(2000); }
  }
  // Lo que haría el chat con la nota de idioma (servidor/chat.mjs, notaDeIdioma): plan, proyecto en inglés y textos en inglés.
  await llamar('escribir_plan', {plan: 'The salvo (15 s): hook over the region with the title; the distance; the missiles leave ' +
    'Iran; Iron Dome intercepts; orbit over Tel Aviv.'});
  await llamar('nuevo_proyecto', {nombre: 'The salvo', duracion: 15});
  await llamar('configurar_estilo', {opciones: {idioma: 'en'}, fuente: 'Natural Earth · Range: Britannica («Iron Dome») · Distance: measured on the map'});
  await llamar('planos_de_camara', {planos: [
    {tipo: 'zoom_in', desde: 0, duracion: 3.5, centro: [41.3, 32.6], zoom: 4.6},
    {tipo: 'plano_general', desde: 3.5, duracion: 3, centro: [41.3, 33.0], zoom: 4.8},
    {tipo: 'plano_medio', desde: 6.5, duracion: 2.5, centro: [46.5, 34.0], zoom: 6.0},
    {tipo: 'detalle', desde: 9, duracion: 2.5, centro: [34.9, 31.95], zoom: 7.0},
    {tipo: 'orbita', desde: 11.5, duracion: 3.5, centro: [35.2, 32.0], zoom: 6.3, rumbo: 35, velocidad: 0.8},
  ]});
  const {j: km} = await llamar('medir', {puntos: [[47.07, 34.31], [34.78, 32.08]]});
  assert.ok(km.texto_en, 'medir no da texto_en');
  await llamar('anadir_elementos', {elementos: [
    {tipo: 'pais', pais: 'Irán', color: 'adversario', bando: 'Iran', desde: 0},
    {tipo: 'pais', pais: 'Israel', color: 'aliado', bando: 'Israel', desde: 0},
    {tipo: 'leyenda', desde: 0.4},
    {tipo: 'titulo', texto: 'The salvo', subtitulo: 'Iran against Israel', desde: 0.2, hasta: 3.5, lectura: 'titulo'},
    {tipo: 'texto', en: [41.2, 34.6], texto: km.texto_en, desde: 3.55, hasta: 6.5},
    {tipo: 'ataque', modo: 'balistico', origen: [47.07, 34.31], destino: [34.78, 32.08], modelo: 'Kheibar', pais: 'Irán',
      color: 'adversario', bando: 'Iran', desde: 0.4, duracion: 9, nombre: 'Kheibar Shekan'},
    {tipo: 'ruta', puntos: [[47.07, 34.31], [41.0, 33.0], [35.3, 31.9]], movil: 'Shahed', paisMovil: 'Irán', color: 'adversario',
      bando: 'Iran', trazo: 6, desde: 6.5, hasta: 11.5, nombre: 'Shahed-136'},
    {tipo: 'texto', en: [47.07, 34.9], texto: 'Shahed-136', desde: 6.55, hasta: 9},
    {tipo: 'ataque', modo: 'cupula', origen: [35.6, 31.4], destino: [34.78, 32.08], defensa: [34.7, 31.85], cantidad: 4,
      color: 'adversario', bando: 'Iran', desde: 9, duracion: 4, nombre: 'Salvo against the Dome'},
    {tipo: 'modelo', modelo: 'Cúpula de Hierro', pais: 'Israel', bando: 'Israel', en: [34.66, 31.82], rumbo: 60, desde: 9.05, hasta: 15, nombre: 'Iron Dome'},
    {tipo: 'modelo', modelo: 'radar Cúpula', pais: 'Israel', bando: 'Israel', en: [34.83, 31.7], rumbo: 60, desde: 9.1, hasta: 15, nombre: 'Iron Dome radar'},
    {tipo: 'texto', en: [35.3, 31.35], texto: 'Iron Dome', desde: 9.15, hasta: 11.5},
    {tipo: 'modelo', modelo: 'arrow-3', pais: 'Israel', bando: 'Israel', en: [34.95, 31.55], rumbo: 60, desde: 11.55, hasta: 15, nombre: 'Arrow 3'},
    // Alcance ≈ 4–70 km de la Cúpula de Hierro: Britannica («Iron Dome») y la prensa desde 2009 (la misma cifra que la prueba
    // en español), con el sistema nombrado: el lanzador de Arrow 3 está en cuadro (scripts/prueba-cifra-atribuida.mjs).
    {tipo: 'titulo', texto: 'Iron Dome: ≈ 4–70 km', desde: 11.6, hasta: 15, lectura: 'cta'},
  ]});
  await llamar('recortar_vidas', {protagonistas: []});
  const {j} = await llamar('revisar_proyecto');
  console.log(`revisar_proyecto: ${j.resultado} · nota ${j.direccion?.total}${j.fallos?.length ? ` · ${JSON.stringify(j.fallos)}` : ''}`);
  const p = await pagina.evaluate(() => window.mm.p);
  assert.equal(p.opciones.idioma, 'en', 'el proyecto no quedó en inglés');
  // Textos de pantalla del proyecto (los que pinta el overlay): ninguno en español.
  const textos = [p.fuente ?? '', ...p.elementos.flatMap((e) => e.tipo === 'texto' || e.tipo === 'titulo' ? [e.texto, e.subtitulo ?? ''] : [])].filter(Boolean);
  const malos = textos.filter((t) => ESPAÑOL.test(t));
  if (malos.length) { fallo = true; console.log(`MAL: textos en español: ${malos.join(' | ')}`); }
  // El overlay en inglés: la línea de fuente y las fechas salen en inglés (src/overlay.ts, src/epocas.ts).
  const enIngles = await pagina.evaluate(() => document.documentElement.lang);
  if (enIngles !== 'en') { fallo = true; console.log(`MAL: la interfaz no está en inglés (lang=${enIngles})`); }
  const {r} = await llamar('hoja_de_contactos', {tiempos: [1.5, 4.5, 7.5, 10, 12.5, 14.5]});
  const img = r.content.find((c) => c.type === 'image');
  writeFileSync(join(RAIZ, 'docs', 'img', 'plantilla-en-ataque.jpg'), Buffer.from(img.data, 'base64'));
  const nota = j.direccion?.total;
  // En un proyecto en inglés el revisor responde en inglés (servidor/mensajes-en.mjs: «Sin fallos.» → «No issues.»).
  const ok = j.resultado === 'Sin fallos.' || j.resultado === 'No issues.';
  if (!ok) fallo = true;
  console.log(`${ok ? 'ok ' : 'MAL'} ataque (EN) · ${ok ? 'sin fallos' : JSON.stringify(j.fallos)} · nota ${nota} · ${km.texto_en} · hoja docs/img/plantilla-en-ataque.jpg`);
} catch (e) {
  fallo = true;
  console.log(`MAL: ${e.message}`);
} finally {
  await navegador.close();
  await cliente.close();
}
console.log(fallo ? '\nLa plantilla en inglés tiene fallos.' : '\nPlantilla en inglés: sin fallos, textos en inglés, hoja escrita.');
process.exit(fallo ? 1 : 0);
