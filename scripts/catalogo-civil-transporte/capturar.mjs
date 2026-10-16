// Captura la hoja de contactos y los primeros planos del catálogo civil de transporte (Chromium sin GPU, SwiftShader).
// Uso: npx vite --port 5794 --strictPort (desde la raíz) y luego: node scripts/catalogo-civil-transporte/capturar.mjs [filtro]
// También se pueden pasar tomas sueltas: "consulta=salida.jpg" (p. ej. "?pieza=crucero=/tmp/c.jpg").
import {chromium} from 'playwright-core';

const BASE = process.env.BASE ?? 'http://localhost:5794/scripts/catalogo-civil-transporte/index.html';
let TOMAS = [
  {salida: 'docs/img/civil-transporte.jpg', q: ''},
  {salida: 'docs/img/civil-transporte-detalle-carretera.jpg', q: '?detalle=carretera'},
  {salida: 'docs/img/civil-transporte-detalle-puerto.jpg', q: '?detalle=puerto'},
  {salida: 'docs/img/civil-transporte-detalle-aire.jpg', q: '?detalle=aire'},
];
const args = process.argv.slice(2);
if (args.some((a) => a.includes('='))) {
  TOMAS = args.map((a) => {
    const i = a.lastIndexOf('=');
    return {q: a.slice(0, i), salida: a.slice(i + 1)};
  });
} else if (args[0]) TOMAS = TOMAS.filter((t) => t.salida.includes(args[0]));
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
for (const t of TOMAS) {
  const pag = await nav.newPage({viewport: {width: 800, height: 600}});
  pag.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && console.log('consola:', m.text()));
  pag.on('pageerror', (e) => console.log('error:', e.message));
  await pag.goto(BASE + t.q, {waitUntil: 'commit', timeout: 120000});
  await pag.waitForFunction(() => window.listo === true, null, {timeout: 900000});
  const tri = await pag.evaluate(() => window.triangulos);
  await pag.locator('#hoja').screenshot({path: t.salida, type: 'jpeg', quality: 88});
  console.log(t.salida, Object.keys(tri).length ? JSON.stringify(tri) : '');
  await pag.close();
}
await nav.close();
