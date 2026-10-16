// Saca las hojas del banco de pruebas de piezas 3D nuevas a docs/img/ (JPEG).
// Uso: con `npx vite --port 5792` en marcha en la raíz, `node scripts/nuevas-3d/capturar.mjs [hoja…]`.
import {chromium} from 'playwright-core';

const BASE = process.env.BASE ?? 'http://localhost:5792/scripts/nuevas-3d/';
const HOJAS = {catalogo: '3d-nuevas', starship: 'starship-lanzamiento', cupula: 'cupula-de-hierro', ataques: 'ataques-efectos'};
const pedidas = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(HOJAS);

const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
for (const hoja of pedidas) {
  const pag = await navegador.newPage({viewport: {width: 1400, height: 900}});
  pag.on('console', (m) => console.log(`[${hoja}] ${m.text()}`));
  pag.on('pageerror', (e) => console.log(`[${hoja}] ERROR ${e.message}`));
  const t0 = Date.now();
  await pag.goto(`${BASE}?hoja=${hoja}`, {waitUntil: 'commit', timeout: 120000});
  await pag.waitForFunction(() => window.listo || window.error, null, {timeout: 300000});
  const error = await pag.evaluate(() => window.error);
  if (error) {
    console.log(`[${hoja}] FALLO ${error}`);
    continue;
  }
  const datos = await pag.evaluate(() => document.getElementById('salida').toDataURL('image/jpeg', 0.9));
  const {writeFileSync} = await import('node:fs');
  writeFileSync(`docs/img/${HOJAS[hoja]}.jpg`, Buffer.from(datos.split(',')[1], 'base64'));
  console.log(`[${hoja}] docs/img/${HOJAS[hoja]}.jpg (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  await pag.close();
}
await navegador.close();
