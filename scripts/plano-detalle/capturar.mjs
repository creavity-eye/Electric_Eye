// Fotogramas del plano de detalle (src/plano-detalle.ts) con el motor del render (render.html → window.eeFoto) en Chromium
// sin interfaz, sobre el mapa del ejemplo Irán–Israel. Arranca su propio Vite (PUERTO_DETALLE, por defecto 5893).
// Uso: node scripts/plano-detalle/capturar.mjs <salida-sin-extensión> '<json: [{elemento, t}]>' [ancho=960]
// Escribe <salida>-<i>.png por fotograma. Con ANTES=1, sin el acabado PBR (comparación antes/después). El elemento es un {tipo:'detalle', …} (desde 2, hasta 9 si no se dice).
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '../..');
const [salida, spec, anchoTxt] = process.argv.slice(2);
const casos = JSON.parse(spec);
const ancho = Number(anchoTxt ?? 960);
const base = JSON.parse(readFileSync(join(RAIZ, 'scripts/catalogo-3d/iran-israel.16x9.json'), 'utf8'));
const puerto = Number(process.env.PUERTO_DETALLE ?? 5893);
const servidor = await createServer({root: RAIZ, configFile: resolve(RAIZ, 'vite.config.ts'), server: {port: puerto, strictPort: true, watch: null, hmr: false}, logLevel: 'error'});
await servidor.listen();
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
try {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  pag.on('pageerror', (e) => console.log(`[página] ${String(e).slice(0, 400)}`));
  pag.on('console', (m) => { if (['error'].includes(m.type())) console.log(`[${m.type()}] ${m.text().slice(0, 300)}`); });
  await pag.goto(`http://127.0.0.1:${puerto}/render.html`, {waitUntil: 'load', timeout: 300000});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 300000});
  if (process.env.ANTES) await pag.evaluate(() => { window.eeSinAcabado = true; });
  // SINLENTE=1: sin la lente de cine (src/lente-cine.ts), para la comparación antes/después (docs/img/salto-visual/).
  if (process.env.SINLENTE) await pag.evaluate(() => { window.eeSinLente = true; });
  let i = 0;
  for (const c of casos) {
    const e = {id: 'det', nombre: 'Detalle', desde: 2, hasta: 9, fundido: 0, en: [35.0, 31.8], ...c.elemento};
    const p = {...base, ancho: ancho, alto: process.env.VERTICAL ? Math.round((ancho * 16) / 9) : Math.round((ancho * 9) / 16), elementos: [...base.elementos, e]};
    await pag.evaluate((x) => { window.eeLenteSin = x; }, c.sin ?? []);
    const t0 = Date.now();
    const url = await pag.evaluate(([p, a, t]) => window.eeFoto(p, a, t), [p, ancho, c.t]);
    const f = `${salida}-${i++}.png`;
    mkdirSync(dirname(f), {recursive: true});
    writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
    if (process.env.DEPURAR) { const u2 = await pag.evaluate(() => window.eeLienzoDetalle?.toDataURL('image/png')); if (u2) writeFileSync(`${salida}-crudo.png`, Buffer.from(u2.split(',')[1], 'base64')); }
    const lente = await pag.evaluate(() => window.eeLenteCine ?? null);
    if (lente) console.log(`  lente: ${JSON.stringify(lente)}`);
    console.log(`✓ ${f} (${c.elemento.modo ?? 'heroe'} ${c.elemento.pieza ?? ''} t=${c.t}) ${Math.round((Date.now() - t0) / 1000)} s`);
  }
} finally {
  await nav.close();
  await servidor.close();
}
