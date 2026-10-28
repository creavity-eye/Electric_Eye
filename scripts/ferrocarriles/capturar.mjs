// Captura la hoja comparativa de ferrocarriles históricos (pieza 3D | referencia citada).
// Uso: npx vite --config vite.hoja.config.mjs --port 5795 --strictPort (raíz) y [PUERTO=5795] node scripts/ferrocarriles/capturar.mjs [salida.jpg] [?solo=a,b&zoom=0.45&foco=0.55]
import {chromium} from 'playwright-core';

const salida = process.argv[2] ?? 'docs/img/ferrocarriles-piezas.jpg';
const consulta = process.argv[3] ?? '';
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const pag = await nav.newPage({viewport: {width: 1000, height: 800}});
pag.on('pageerror', (e) => console.log('error:', e.message));
pag.on('console', (m) => m.type() === 'error' && console.log('consola:', m.text()));
await pag.goto(`http://localhost:${process.env.PUERTO ?? 5795}/scripts/ferrocarriles/hoja/index.html${consulta}`, {waitUntil: 'commit', timeout: 120000});
await pag.waitForFunction(() => window.listo === true, null, {timeout: 900000});
console.log(JSON.stringify(await pag.evaluate(() => window.llamadas)));
await pag.locator('#hoja').screenshot({path: salida, type: 'jpeg', quality: 86});
console.log(salida);
await nav.close();
