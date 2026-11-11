// Lámina de rutas antes/después (docs/img/brutal/objetos-rutas.jpg): plantilla ruta-comercial con el motor real
// (render.html en Vite de desarrollo). «Antes» oculta las capas nuevas (filo, avance, cabeza 3D y su sombra) y enseña la
// punta plana de siempre. Uso: node scripts/lamina-rutas.mjs [puerto] [ancho]
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';
const RAIZ = resolve(import.meta.dirname, '..');
const [puerto = 9022, ancho = 960] = process.argv.slice(2).map(Number);
const srv = await createServer({root: RAIZ, configFile: resolve(RAIZ, 'vite.config.ts'), logLevel: 'error', server: {port: puerto, hmr: false, watch: null}});
await srv.listen();
const nav = await chromium.launch({executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
try {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  pag.setDefaultTimeout(600000);
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`http://127.0.0.1:${srv.httpServer.address().port}/render.html`);
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 600000});
  const p = JSON.parse(readFileSync(resolve(RAIZ, 'scripts/plantillas/proyectos/ruta-comercial.16x9.json'), 'utf8'));
  const url = await pag.evaluate(async ({p, ancho}) => {
    const W = ancho, H = Math.round(ancho * 9 / 16);
    const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2 + 40;
    const x = c.getContext('2d'); x.fillStyle = '#101418'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#E8ECEF'; x.font = '600 20px Arial'; x.fillText('ANTES (trazo plano, punta icono)', 12, 27); x.fillText('DESPUÉS (sombra, filo, brillo de avance, cabeza 3D)', W + 12, 27);
    for (const [fila, t] of [[0, 6], [1, 15]]) for (const [col, antes] of [[0, true], [1, false]]) {
      globalThis.__rutasPlanas = antes;
      const u = await window.eeFoto(p, W, t);
      const img = new Image(); img.src = u; await img.decode();
      x.drawImage(img, col * W, 40 + fila * H, W, H);
    }
    return c.toDataURL('image/jpeg', 0.9);
  }, {p, ancho});
  mkdirSync(resolve(RAIZ, 'docs/img/brutal'), {recursive: true});
  writeFileSync(resolve(RAIZ, 'docs/img/brutal/objetos-rutas.jpg'), Buffer.from(url.split(',')[1], 'base64'));
  console.log('Lámina: docs/img/brutal/objetos-rutas.jpg');
} finally { await nav.close(); await srv.close(); }
