// Prueba en navegador del tiempo de lectura en el editor (docs/REELS-CINE.md §6; servidor/lectura.mjs): abre un reel con
// un texto demasiado corto, comprueba el aviso del inspector («⚠ … dura menos de lo que tarda en leerse»), pulsa
// «Duración de lectura» y comprueba que el texto pasa a durar lo propuesto y el aviso desaparece. Capturas en SALIDA.
// Uso (con el editor servido, p. ej. `npm run build && npx vite preview --port 5833`):
//   BASE=http://127.0.0.1:5833 SALIDA=.tmp/editor-lectura node scripts/prueba-editor-lectura.mjs
import {chromium} from 'playwright-core';
import {mkdirSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {duracionPropuesta} from '../servidor/lectura.mjs';

const BASE = (process.env.BASE ?? 'http://127.0.0.1:5174').replace(/\/$/, '');
const SALIDA = resolve(process.env.SALIDA ?? '.tmp/editor-lectura');
mkdirSync(SALIDA, {recursive: true});
const LENTO = 240000;
let fallos = 0;
const ok = (c, m) => { console.log(`  ${c ? 'ok  ' : 'FALLO'} ${m}`); if (!c) fallos++; };

const TEXTO = 'Estrecho de Ormuz: paso del petróleo';
const proyecto = {
  version: 1, nombre: 'Prueba de lectura', ancho: 1080, alto: 1920, fps: 30, duracion: 8, estilo: 'atlas',
  camara: [{id: 'k1', t: 0, centro: [56.3, 26.6], zoom: 6, rumbo: 0, inclinacion: 50, curva: 'suave'},
    {id: 'k2', t: 4, centro: [56.3, 26.6], zoom: 6.3, rumbo: 0, inclinacion: 50, curva: 'suave', corte: true}],
  elementos: [{id: 't1', tipo: 'texto', nombre: 'Rótulo corto', en: [56.3, 26.6], texto: TEXTO, tamano: 26, color: '#3E362F',
    mayusculas: true, cursiva: false, espaciado: 0.2, desde: 0.5, hasta: 1.5, fundido: 0.2}],
};
const ruta = join(SALIDA, 'proyecto-lectura.json');
writeFileSync(ruta, JSON.stringify(proyecto));

const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const pag = await (await nav.newContext({viewport: {width: 1440, height: 900}})).newPage();
pag.setDefaultTimeout(60000);
const errores = [];
pag.on('pageerror', (e) => errores.push(e.message));
pag.on('dialog', (d) => d.accept());
try {
  await pag.goto(`${BASE}/?puente=5699`, {waitUntil: 'load'});
  await pag.waitForFunction(() => Boolean(window.mm), null, {timeout: LENTO});
  await pag.locator('[data-vista="editor"]').click().catch(() => {});
  await pag.setInputFiles('#f-abrir', ruta);
  await pag.waitForFunction(() => window.mm.p.nombre === 'Prueba de lectura', null, {timeout: 30000});
  await pag.locator('.pista .etq', {hasText: 'Rótulo corto'}).click();
  const ayuda = pag.locator('#panel-inspector .ayuda', {hasText: 'Lectura'});
  await ayuda.waitFor();
  const antes = await ayuda.textContent();
  console.log(`  inspector: ${antes}`);
  ok(/⚠/.test(antes) && /dura menos de lo que tarda en leerse/.test(antes), 'el inspector avisa de que el texto es corto');
  ok(await ayuda.evaluate((n) => n.classList.contains('aviso-plano')), 'el aviso va resaltado (aviso-plano)');
  await pag.locator('#panel-inspector').screenshot({path: join(SALIDA, 'inspector-antes.png')});
  await pag.screenshot({path: join(SALIDA, 'editor-antes.png')});
  const boton = pag.locator('#panel-inspector button', {hasText: 'Duración de lectura'});
  ok(await boton.isVisible(), 'botón «Duración de lectura» visible');
  await boton.click();
  const esperado = +(0.5 + duracionPropuesta('rotulo', TEXTO)).toFixed(2);
  await pag.waitForFunction((h) => Math.abs((window.mm.p.elementos[0].hasta ?? 0) - h) < 0.051, esperado, {timeout: 10000}).catch(() => {});
  const hasta = await pag.evaluate(() => window.mm.p.elementos[0].hasta);
  ok(Math.abs(hasta - esperado) < 0.051, `«Desaparece» pasa a ${hasta} s (propuesta ${esperado} s)`);
  await pag.waitForFunction(() => !/⚠/.test([...document.querySelectorAll('#panel-inspector .ayuda')].map((n) => n.textContent).join(' ')),
    null, {timeout: 10000}).catch(() => {});
  const despues = await pag.locator('#panel-inspector .ayuda', {hasText: 'Lectura'}).textContent();
  console.log(`  inspector: ${despues}`);
  ok(!/⚠/.test(despues), 'el aviso desaparece');
  ok(!(await pag.locator('#panel-inspector button', {hasText: 'Duración de lectura'}).isVisible()), 'el botón se va al cumplir');
  await pag.locator('#panel-inspector').screenshot({path: join(SALIDA, 'inspector-despues.png')});
  await pag.screenshot({path: join(SALIDA, 'editor-despues.png')});
  ok(!errores.length, `sin excepciones en la página${errores.length ? `: ${errores.join(' | ')}` : ''}`);
} catch (e) {
  fallos++;
  console.log(`FALLO ${e.message}`);
  await pag.screenshot({path: join(SALIDA, 'error.png')}).catch(() => {});
} finally {
  await nav.close();
}
console.log(fallos ? `\n${fallos} fallos` : '\neditor: lectura bien');
process.exit(fallos ? 1 : 0);
