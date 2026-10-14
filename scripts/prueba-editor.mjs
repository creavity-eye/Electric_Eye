// Prueba del editor de punta a punta en un navegador sin tarjeta gráfica (Chromium con SwiftShader): el recorrido
// básico de un usuario. Busca un lugar, añade país, ficha, ruta y capa temática, pasa a Reel y vuelve, guarda, abre,
// carga la Demo y captura un PNG. Falla si hay errores en la consola o si algo no aparece.
//
// Uso (con el editor servido, p. ej. `npm run build && npx vite preview --port 5602`):
//   BASE=http://127.0.0.1:5602 node scripts/prueba-editor.mjs
// Variables:
//   BASE      dirección del editor (por defecto http://127.0.0.1:5174, el de «Iniciar Electric Eye»).
//   PUENTE    puerto del servidor local con el que hablará la página (por defecto 5699, uno sin servidor: así la prueba
//             no toca los trabajos guardados ni el chat de verdad). Pon 5175 para probar con el servidor real.
//   CHROMIUM  ruta del ejecutable de Chromium (por defecto /opt/pw-browsers/chromium; en Windows, el de Playwright).
//   SALIDA    carpeta para capturas y registro (por defecto una temporal).
import {chromium} from 'playwright-core';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const BASE = (process.env.BASE ?? 'http://127.0.0.1:5174').replace(/\/$/, '');
const PUENTE = process.env.PUENTE ?? '5699';
const SALIDA = process.env.SALIDA ?? mkdtempSync(join(tmpdir(), 'prueba-editor-'));
const LENTO = 240000; // SwiftShader: cargar el atlas o capturar un PNG puede tardar minutos

// Mensajes de consola que se esperan sin servidor local y no son fallos del editor.
const ESPERADOS = [
  new RegExp(`127\\.0\\.0\\.1:${PUENTE}`), // el puente no está (WebSocket y /trabajos rechazados)
  /marca-propia\.png/, // logo propio opcional (solo existe en la carpeta del usuario)
  /\/api\/(render|chat)\//, // render en segundo plano y chat: solo con «Iniciar Electric Eye»
];
// «Failed to load resource» no dice la dirección en el texto: se cruza con las respuestas fallidas registradas.
const fallidas = [];

const errores = [];
const registro = [];
const log = (s) => {
  registro.push(s);
  console.log(s);
};
let fallos = 0;
const ok = (cond, msg) => {
  log(`  ${cond ? 'ok  ' : 'FALLO'} ${msg}`);
  if (!cond) fallos++;
};

const nav = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const ctx = await nav.newContext({viewport: {width: 1440, height: 900}, acceptDownloads: true});
const pag = await ctx.newPage();
pag.setDefaultTimeout(60000);
pag.on('response', (r) => {
  if (r.status() >= 400) fallidas.push(r.url());
});
pag.on('requestfailed', (r) => fallidas.push(r.url()));
const avisosConsola = [];
pag.on('console', (m) => {
  if (m.type() === 'warning') avisosConsola.push(m.text().slice(0, 200));
  if (m.type() !== 'error') return;
  const txt = m.text();
  const url = m.location()?.url ?? '';
  if (ESPERADOS.some((re) => re.test(txt) || re.test(url))) return;
  if (/Failed to load resource/.test(txt) && fallidas.length && ESPERADOS.some((re) => re.test(fallidas[fallidas.length - 1]))) return;
  errores.push(`consola: ${txt.slice(0, 300)}${url ? ` (${url})` : ''}`);
});
pag.on('pageerror', (e) => errores.push(`excepción: ${e.message}`));
// Diálogos (confirm de «Nuevo», de exportar…): se aceptan y se apuntan.
const dialogos = [];
pag.on('dialog', async (d) => {
  dialogos.push(d.message());
  await d.accept();
});

let nFoto = 0;
const foto = async (nombre) => {
  const f = join(SALIDA, `${String(++nFoto).padStart(2, '0')}-${nombre}.png`);
  await pag.screenshot({path: f});
  return f;
};
const estado = () => pag.evaluate(() => {
  const mm = window.mm;
  return {n: mm.p.elementos.length, tipos: mm.p.elementos.map((e) => e.tipo + (e.estilo === 'ficha' ? ':ficha' : '')), t: mm.t,
    ancho: mm.p.ancho, alto: mm.p.alto};
});
const visible = (sel) => pag.locator(sel).isVisible();
/** Espera a que el mapa termine de pintar (idle) y a que se vaya el velo de carga. */
const mapaQuieto = () => pag.waitForFunction(() => {
  const m = window.mm?.map;
  return m && m.isStyleLoaded() && m.loaded() && document.getElementById('cargando')?.classList.contains('fuera');
}, null, {timeout: LENTO, polling: 500});
const centro = async (dx = 0, dy = 0) => {
  const b = await pag.locator('#marco').boundingBox();
  return [b.x + b.width * (0.5 + dx), b.y + b.height * (0.5 + dy)];
};
const herramienta = (nombre) => pag.locator('#herramientas button', {hasText: nombre}).click();
const aviso = () => pag.locator('#aviso').textContent();

try {
  log(`Editor: ${BASE} (puente en ${PUENTE}) · capturas en ${SALIDA}`);
  await pag.goto(`${BASE}/?puente=${PUENTE}`, {waitUntil: 'load'});
  await pag.waitForFunction(() => Boolean(window.mm), null, {timeout: LENTO});

  // La pantalla de inicio es la galería de escenarios (src/galeria.ts): se pasa a la pestaña Editor.
  log('0. Galería');
  ok(await visible('#galeria'), 'la galería de escenarios es la pantalla de inicio');
  await pag.click('#pestanas [data-vista="editor"]');
  ok(await pag.locator('#galeria').isHidden(), 'la pestaña Editor quita la galería de delante');

  log('1. Arranque');
  ok(await visible('#cargando'), 'velo «Cargando el atlas…» mientras carga');
  await mapaQuieto();
  ok(await pag.locator('#cargando.fuera').count() === 1, 'el velo se va al terminar de cargar');
  ok(await visible('#b-png') && await visible('#b-exportar'), '«Capturar PNG» y «Exportar vídeo» visibles');
  ok(await visible('#pest-inspector') && await visible('#pest-claude'), 'pestañas Inspector | Claude en la columna derecha');
  await foto('arranque');

  log('2. Buscar');
  await pag.fill('#buscar', 'Ucrania');
  await pag.locator('#resultados li').first().waitFor();
  ok((await pag.locator('#resultados li').first().textContent()).includes('Ucrania'), 'el primer resultado es Ucrania');
  await pag.locator('#resultados li').first().click();
  await pag.waitForFunction(() => !window.mm.map.isMoving(), null, {timeout: LENTO, polling: 300});
  await mapaQuieto();
  const z = await pag.evaluate(() => window.mm.map.getZoom());
  ok(z > 3, `la cámara vuela a Ucrania (zoom ${z.toFixed(1)})`);

  log('3. País');
  await herramienta('País');
  await pag.waitForFunction(() => {
    const m = window.mm.map;
    const c = m.getCanvas();
    return m.queryRenderedFeatures([c.clientWidth / 2, c.clientHeight / 2], {layers: ['mm-pais-relleno']}).length > 0;
  }, null, {timeout: LENTO, polling: 500});
  await pag.mouse.click(...await centro());
  await pag.waitForFunction(() => window.mm.p.elementos.some((e) => e.tipo === 'pais'), null, {timeout: 20000});
  let s = await estado();
  ok(s.tipos.includes('pais'), 'se añade el país');
  ok(await visible('#panel-inspector') && (await pag.textContent('#insp-titulo')) === 'País', 'el inspector muestra el país');
  ok(s.t > 0, `el cabezal avanza hasta que el país se ve entero (t = ${s.t.toFixed(2)} s)`);
  const pais = await pag.evaluate(() => {
    const e = window.mm.p.elementos.find((x) => x.tipo === 'pais');
    return window.mm.map.getFeatureState({source: 'ne-paises', id: e.iso}) ?? {};
  }).catch(() => ({}));
  log(`     estado del país en el mapa: ${JSON.stringify(pais)}`);

  log('4. Ficha');
  await herramienta('Ficha');
  await pag.mouse.click(...await centro(0.12, 0.08));
  await pag.waitForFunction(() => window.mm.p.elementos.some((e) => e.estilo === 'ficha'), null, {timeout: 20000});
  ok((await pag.textContent('#insp-titulo')) === 'Ficha', 'el inspector la llama «Ficha» (no «Pin»)');
  ok((await pag.locator('#lista li', {hasText: 'Ficha'}).first().textContent()).includes('Ficha'), 'la lista la llama «Ficha»');

  log('5. Ruta');
  await herramienta('Ruta');
  await pag.mouse.click(...await centro(-0.2, 0.1));
  await pag.mouse.click(...await centro(0.05, -0.1));
  await pag.mouse.click(...await centro(0.2, -0.05));
  await pag.keyboard.press('Enter');
  await pag.waitForFunction(() => window.mm.p.elementos.some((e) => e.tipo === 'ruta'), null, {timeout: 20000});
  s = await estado();
  const ruta = await pag.evaluate(() => window.mm.p.elementos.find((e) => e.tipo === 'ruta'));
  ok(ruta.puntos.length === 3, 'ruta de 3 puntos');
  ok(s.t >= ruta.desde + ruta.trazo - 1e-6, `el cabezal queda donde la ruta ya está dibujada (t = ${s.t.toFixed(2)} s)`);
  await mapaQuieto();
  await foto('pais-ficha-ruta');

  log('6. Capa temática');
  await herramienta('Capas');
  await pag.locator('.capa-catalogo').first().waitFor({timeout: 30000});
  ok(await pag.locator('#herramientas button.activo', {hasText: 'Capas'}).count() === 1, '«Capas» queda marcada (no la herramienta anterior)');
  await pag.locator('.capa-catalogo input').first().check();
  await pag.waitForFunction(() => window.mm.p.elementos.some((e) => e.tipo === 'capa'), null, {timeout: 20000});
  ok(true, 'se añade una capa del catálogo');

  log('7. Pestañas');
  await pag.click('#pest-claude');
  ok(await visible('#chat') && !(await visible('#panel-inspector')), 'pestaña Claude: se ve el chat');
  await pag.locator('#lista li').first().click();
  ok(await visible('#panel-inspector') && !(await visible('#chat')), 'al seleccionar un elemento se ve el inspector');
  const pref = await pag.evaluate(() => localStorage.getItem('ee-chat'));
  ok(pref === '1', 'la pestaña elegida a mano se recuerda (ee-chat = 1)');

  log('8. Reel y horizontal');
  const zoomAntes = await pag.evaluate(() => window.mm.p.camara.map((k) => k.zoom));
  await pag.click('#b-reel');
  s = await estado();
  ok(s.alto > s.ancho && await pag.locator('#marco.vertical').count() === 1, 'Reel: 1080×1920 y marco vertical');
  await pag.click('#b-horizontal');
  s = await estado();
  const zoomDespues = await pag.evaluate(() => window.mm.p.camara.map((k) => k.zoom));
  ok(s.ancho > s.alto && JSON.stringify(zoomAntes) === JSON.stringify(zoomDespues), 'Horizontal: vuelve a 1920×1080 con la cámara como estaba');

  log('9. Guardar y abrir');
  const nAntes = (await estado()).n;
  const [descarga] = await Promise.all([pag.waitForEvent('download'), pag.click('#b-guardar')]);
  const ruta1 = join(SALIDA, 'proyecto.mapa.json');
  await descarga.saveAs(ruta1);
  const guardado = JSON.parse(readFileSync(ruta1, 'utf8'));
  ok(guardado.elementos.length === nAntes, `Guardar descarga el proyecto (${guardado.elementos.length} elementos)`);
  await pag.click('#b-demo');
  await pag.waitForFunction(() => window.mm.p.nombre.startsWith('Demo'), null, {timeout: 20000});
  ok((await estado()).n === 9, 'Demo: 9 elementos');
  await pag.setInputFiles('#f-abrir', ruta1);
  await pag.waitForFunction((n) => window.mm.p.elementos.length === n && !window.mm.p.nombre.startsWith('Demo'), nAntes, {timeout: 20000});
  ok(true, 'Abrir recupera el proyecto guardado');
  const malo = join(SALIDA, 'no-es-un-proyecto.json');
  writeFileSync(malo, JSON.stringify({hola: 1}));
  await pag.setInputFiles('#f-abrir', malo);
  await pag.waitForFunction(() => /no es un proyecto válido/.test(document.getElementById('aviso').textContent ?? ''), null, {timeout: 10000});
  ok((await estado()).n === nAntes, 'un JSON que no es un proyecto se rechaza y no se pierde nada');

  log('10. Demo y captura PNG');
  await pag.click('#b-demo');
  await pag.waitForFunction(() => window.mm.p.nombre.startsWith('Demo'), null, {timeout: 20000});
  await mapaQuieto();
  await pag.evaluate(() => window.mm.irA(8));
  await mapaQuieto();
  await foto('demo');
  const [png] = await Promise.all([pag.waitForEvent('download', {timeout: LENTO * 2}), pag.click('#b-png')]);
  const rutaPng = join(SALIDA, 'captura-demo.png');
  await png.saveAs(rutaPng);
  const b = readFileSync(rutaPng);
  const ancho = b.readUInt32BE(16);
  const alto = b.readUInt32BE(20);
  ok(b.subarray(1, 4).toString() === 'PNG' && ancho === 1920 && alto === 1080, `Capturar PNG: ${ancho}×${alto}, ${(b.length / 1e6).toFixed(1)} MB`);
  ok(/PNG .* listo/.test(await aviso()), 'aviso de PNG listo');

  log('11. Nuevo sin servidor');
  await pag.click('#b-nuevo');
  await pag.waitForFunction(() => window.mm.p.elementos.length === 0, null, {timeout: 20000});
  ok(dialogos.some((d) => /No pude guardar/.test(d)), 'sin servidor, «Nuevo» avisa de que no se guarda en Trabajos y ofrece descargarlo');
} catch (e) {
  fallos++;
  log(`FALLO: ${e.message}`);
  await foto('fallo').catch(() => undefined);
} finally {
  await nav.close();
}

if (errores.length) {
  log(`\nErrores de consola (${errores.length}):`);
  for (const e of errores) log(`  ${e}`);
}
if (avisosConsola.length) {
  // Los avisos (warning) no hacen fallar la prueba, pero quedan en el registro.
  registro.push(`\nAvisos de consola (${avisosConsola.length}, no cuentan como fallo):`, ...[...new Set(avisosConsola)].map((a) => `  ${a}`));
}
writeFileSync(join(SALIDA, 'prueba-editor.log'), registro.join('\n') + '\n');
const bien = !fallos && !errores.length;
console.log(`\n${bien ? 'Todo bien' : `${fallos} fallos, ${errores.length} errores de consola`} · registro en ${join(SALIDA, 'prueba-editor.log')}`);
process.exit(bien ? 0 : 1);
