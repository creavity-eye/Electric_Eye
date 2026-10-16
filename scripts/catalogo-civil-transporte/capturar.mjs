// Captura del catálogo civil de transporte con Chromium sin interfaz (SwiftShader, sin GPU).
// Requiere el servidor de Vite en marcha: npx vite --port 5794 --strictPort
// Uso: node scripts/catalogo-civil-transporte/capturar.mjs [vista=salida.jpg ...]
import {chromium} from 'playwright-core';
import {execFileSync} from 'node:child_process';

const BASE = process.env.CATALOGO_URL ?? 'http://localhost:5794/scripts/catalogo-civil-transporte/';
const CHROMIUM = process.env.CHROMIUM ?? '/opt/pw-browsers/chromium';
const exe = CHROMIUM;
const trabajos = process.argv.slice(2).length ? process.argv.slice(2) : [
  'general=docs/img/civil-transporte.jpg',
  'carretera=docs/img/civil-transporte-detalle-carretera.jpg',
  'puerto=docs/img/civil-transporte-detalle-puerto.jpg',
];
const navegador = await chromium.launch({executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
for (const t of trabajos) {
  const corte = t.lastIndexOf('=');
  const vista = t.slice(0, corte);
  const salida = t.slice(corte + 1);
  const pagina = await navegador.newPage({viewport: {width: 1920, height: 1080}});
  pagina.on('console', (m) => console.log(`[${vista}]`, m.text()));
  pagina.on('pageerror', (e) => console.log(`[${vista}] ERROR`, e.message));
  await pagina.goto(`${BASE}?vista=${vista}`, {waitUntil: 'commit', timeout: 600000});
  await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
  if (vista === 'general') console.log(JSON.stringify(await pagina.evaluate(() => window.triangulos), null, 1));
  const png = salida.replace(/\.jpg$/, '.png');
  await pagina.screenshot({path: png});
  execFileSync('convert', [png, '-quality', '88', salida]);
  execFileSync('rm', [png]);
  console.log('→', salida);
  await pagina.close();
}
await navegador.close();
