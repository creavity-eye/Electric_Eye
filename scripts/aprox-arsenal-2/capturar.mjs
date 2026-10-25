// Fotografía la hoja de la segunda tanda de aproximaciones del arsenal (scripts/aprox-arsenal-2) con Chromium sin interfaz. Arranca su propio
// Vite (puerto 5823, nunca 5174) y lo cierra al terminar. Uso: node scripts/aprox-arsenal-2/capturar.mjs [salida.jpg] [consulta]
import {resolve} from 'node:path';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';

const raiz = resolve(import.meta.dirname, '../..');
const [salida = resolve(raiz, 'docs/img/arsenal-aprox-arsenal-2.jpg'), consulta = ''] = process.argv.slice(2);
const puerto = Number(process.env.PUERTO ?? 5823);
const servidor = await createServer({root: raiz, configFile: resolve(raiz, 'vite.config.ts'), server: {port: puerto, strictPort: true}, logLevel: 'error'});
await servidor.listen();
const navegador = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
try {
  const p = await navegador.newPage({viewport: {width: 2700, height: 1240}});
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`${m.type()}: ${m.text()}`); });
  p.on('pageerror', (e) => console.log(`pageerror: ${e.message}`));
  await p.goto(`http://localhost:${puerto}/scripts/aprox-arsenal-2/index.html?${consulta}`, {waitUntil: 'commit', timeout: 600000});
  await p.waitForFunction(() => window.listo === true, null, {timeout: 600000});
  console.log(JSON.stringify(await p.evaluate(() => window.informe)));
  await p.screenshot({path: salida, type: 'jpeg', quality: 85});
  console.log(`→ ${salida}`);
} finally {
  await navegador.close();
  await servidor.close();
}
