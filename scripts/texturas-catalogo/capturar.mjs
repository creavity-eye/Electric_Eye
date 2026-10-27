// Uso: node scripts/texturas-catalogo/capturar.mjs <salida.png> '<consulta>'  (Vite propio en el puerto 5797)
import {resolve} from 'node:path';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';
const [salida, consulta = ''] = process.argv.slice(2);
const raiz = resolve(import.meta.dirname, '../..');
const servidor = await createServer({root: raiz, configFile: resolve(raiz, 'vite.config.ts'), server: {port: 5797, strictPort: true}, logLevel: 'error'});
await servidor.listen();
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
try {
  const pag = await nav.newPage({viewport: {width: 1900, height: 1000}});
  pag.on('console', (m) => m.type() === 'error' && console.log('[pagina]', m.text().slice(0, 400)));
  pag.on('pageerror', (e) => console.log('[pagina] error', e.message));
  await pag.goto(`http://localhost:5797/scripts/texturas-catalogo/index.html?${consulta}`, {timeout: 300000});
  await pag.waitForFunction(() => window.__tex?.listo, null, {timeout: 300000});
  const info = await pag.evaluate(() => window.__tex);
  await pag.setViewportSize({width: info.W, height: info.H});
  await pag.locator('canvas').screenshot({path: salida});
  console.log(JSON.stringify({ms: info.ms, llamadas: info.llamadas, programas: info.programas, piezas: info.info.map((x) => x.clave).join(',')}));
} finally {
  await nav.close();
  await servidor.close();
}
