// Antes/después de la lente de cine del mapa (src/lente-mapa.ts) por estilo, con el motor del render (render.html → eeFoto).
// Uso: node scripts/salto-visual/capturar-estilos.mjs <carpeta> estilo1,estilo2,… [ancho=960] [t=4]
// Escribe <carpeta>/<estilo>-antes.png (window.eeSinLente) y <estilo>-despues.png. Puerto: PUERTO (8922). VERTICAL=1 → 9:16.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const [dir, lista, anchoTxt, tTxt] = process.argv.slice(2);
const ancho = Number(anchoTxt ?? 960), t = Number(tTxt ?? 4);
const alto = process.env.VERTICAL ? Math.round((ancho * 16) / 9) : Math.round((ancho * 9) / 16);
const base = JSON.parse(readFileSync(join(RAIZ, 'scripts/catalogo-3d/iran-israel.16x9.json'), 'utf8'));
const puerto = Number(process.env.PUERTO ?? 8922);
const srv = await createServer({root: RAIZ, configFile: resolve(RAIZ, 'vite.config.ts'), server: {port: puerto, strictPort: true, watch: null, hmr: false}, logLevel: 'error'});
await srv.listen();
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
try {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  pag.on('pageerror', (e) => console.log(`[página] ${String(e).slice(0, 300)}`));
  await pag.goto(`http://127.0.0.1:${puerto}/render.html`, {waitUntil: 'load', timeout: 300000});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 300000});
  mkdirSync(dir, {recursive: true});
  for (const estilo of lista.split(',')) for (const fase of ['antes', 'despues']) {
    await pag.evaluate((sin) => { window.eeSinLente = sin; }, fase === 'antes');
    const p = {...base, estilo, ancho, alto};
    const url = await pag.evaluate(([p, a, t]) => window.eeFoto(p, a, t), [p, ancho, t]);
    writeFileSync(`${dir}/${estilo}-${fase}.png`, Buffer.from(url.split(',')[1], 'base64'));
    console.log(`✓ ${estilo} ${fase}`);
  }
} finally {
  await nav.close();
  await srv.close();
}
