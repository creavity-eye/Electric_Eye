// Fotografía la hoja de catálogo 3D (scripts/catalogo-3d/index.html) con Chromium sin interfaz.
// Uso: node scripts/catalogo-3d/capturar.mjs <salida.png> [consulta]   p. ej. "detalle=tanque&az=230&el=24"
// Arranca su propio servidor de Vite (puerto 5791) y lo cierra al terminar. Escribe los triángulos en <salida>.json.
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';

const [salida = 'catalogo-3d.png', consulta = ''] = process.argv.slice(2);
const raiz = resolve(import.meta.dirname, '../..');
const puerto = Number(process.env.PUERTO_CATALOGO ?? 5791);
const servidor = await createServer({root: raiz, configFile: resolve(raiz, 'vite.config.ts'), server: {port: puerto, strictPort: true},
  logLevel: 'error'});
await servidor.listen();
const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  const pagina = await navegador.newPage({viewport: {width: 2400, height: 1100}});
  pagina.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && console.log('[pagina]', m.text()));
  pagina.on('pageerror', (e) => console.log('[pagina] error', e.message));
  await pagina.goto(`http://localhost:${puerto}/scripts/catalogo-3d/index.html?${consulta}`, {timeout: 180000});
  await pagina.waitForFunction(() => window.__catalogo?.listo, null, {timeout: 180000});
  const info = await pagina.evaluate(() => window.__catalogo);
  await pagina.setViewportSize({width: info.W, height: info.H});
  await pagina.locator('#hoja').screenshot({path: salida});
  writeFileSync(salida.replace(/\.\w+$/, '.json'), JSON.stringify(info.resultado, null, 2));
  console.log(JSON.stringify(info.resultado));
} finally {
  await navegador.close();
  await servidor.close();
}
