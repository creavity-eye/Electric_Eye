// Captura la hoja de contactos y los primeros planos del catálogo civil de energía.
// Uso: npx vite --port 5793 (desde la raíz) y luego: node scripts/catalogo-civil-energia/capturar.mjs [solo-esta-salida]
import {chromium} from 'playwright-core';

const BASE = process.env.BASE ?? 'http://localhost:5793/scripts/catalogo-civil-energia/index.html';
const TOMAS = [
  {salida: 'docs/img/civil-energia.jpg', q: ''},
  {salida: 'docs/img/civil-energia-detalle-nuclear.jpg', q: '?pieza=central-nuclear&w=1600&h=1000&az=32&el=26&zoom=0.82&dz=0.06'},
  {salida: 'docs/img/civil-energia-detalle-refineria.jpg', q: '?pieza=refineria&w=1600&h=1000&az=38&el=32&zoom=1.05'},
  {salida: 'docs/img/civil-energia-detalle-plataforma.jpg', q: '?pieza=plataforma-petrolera&w=1600&h=1000&az=20&el=24&zoom=1.0'},
];
const filtro = process.argv[2];
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
for (const t of TOMAS) {
  if (filtro && !t.salida.includes(filtro)) continue;
  const pag = await nav.newPage({viewport: {width: 800, height: 600}});
  pag.on('console', (m) => m.type() === 'error' && console.log('consola:', m.text()));
  pag.on('pageerror', (e) => console.log('error:', e.message));
  await pag.goto(BASE + t.q, {waitUntil: 'commit', timeout: 120000});
  await pag.waitForFunction(() => window.__listo === true, null, {timeout: 600000});
  const tri = await pag.evaluate(() => window.__triangulos);
  await pag.locator('#hoja').screenshot({path: t.salida, type: 'jpeg', quality: 88});
  console.log(t.salida, JSON.stringify(tri));
  await pag.close();
}
await nav.close();
