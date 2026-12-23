#!/usr/bin/env node
// Fotogramas sueltos de un proyecto con el motor del vídeo (render.html, exportarVideo con ?desdeF=&hastaF=) en tres modos:
// «sin» (sin desenfoque), «antiguo» (3 vistas fijas en 8 bits: ?obturador=antiguo) y «nuevo» (src/obturador.ts). Guarda
// PNG por modo y fotograma y el plan del obturador (window.eeObturador) en plan.json. Para la lámina
// docs/img/three-movimiento.jpg y para medir FANTASMA sobre lo que de verdad sale.
// Uso: flock -o /tmp/claude-0/chromium.lock node --experimental-strip-types --no-warnings scripts/fotogramas-movimiento.mjs
//      --fotogramas=1410,1411 [--proyecto=…] [--ancho=1280] [--modos=sin,antiguo,nuevo] [--salida=.tmp/movimiento]
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=') ?? d;
const ARCHIVO = arg('proyecto', join(RAIZ, 'scripts/cine-graficos/proyectos/necocli-iss.16x9.json'));
const ANCHO = Number(arg('ancho', 1280));
const SALIDA = resolve(arg('salida', join(RAIZ, '.tmp/movimiento')));
const MODOS = arg('modos', 'sin,antiguo,nuevo').split(',');
const FOTOGRAMAS = arg('fotogramas', '').split(',').filter(Boolean).map(Number);
mkdirSync(SALIDA, {recursive: true});
const leido = JSON.parse(readFileSync(ARCHIVO, 'utf8'));
const base0 = leido.proyecto ?? leido;
const k = ANCHO / Math.max(base0.ancho, base0.alto);

const {createServer} = await import('vite');
const vite = await createServer({root: RAIZ, logLevel: 'error', server: {port: 9900 + Math.floor(Math.random() * 90), strictPort: false, watch: null}});
await vite.listen();
const base = vite.resolvedUrls.local[0].replace(/\/$/, '');
const linux = process.platform === 'linux';
const nav = await chromium.launch({
  ...(process.env.EE_NAVEGADOR ? {executablePath: process.env.EE_NAVEGADOR} : {channel: linux ? 'chromium' : 'msedge'}),
  args: ['--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-accelerated-2d-canvas',
    ...(linux ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])],
});
const planes = {};
try {
  for (const modo of MODOS) {
    for (const f of FOTOGRAMAS) {
      const p = JSON.parse(JSON.stringify(base0));
      p.ancho = Math.round((p.ancho * k) / 2) * 2;
      p.alto = Math.round((p.alto * k) / 2) * 2;
      p.opciones = {...(p.opciones ?? {}), desenfoqueMovimiento: modo !== 'sin'};
      const pag = await nav.newPage();
      pag.on('console', (m) => m.type() === 'error' && console.log(`  [${modo}]`, m.text().slice(0, 160)));
      await pag.exposeFunction('eeGuardarPng', (i, png) => writeFileSync(join(SALIDA, `${modo}-f${String(i).padStart(4, '0')}.png`), Buffer.from(png.split(',')[1], 'base64')));
      const q = new URLSearchParams(`perfil=1&desdeF=${f}&hastaF=${f + 1}${modo === 'antiguo' ? '&obturador=antiguo' : ''}`);
      await pag.goto(`${base}/render.html?${q}`, {waitUntil: 'load', timeout: 120000});
      await pag.waitForFunction(() => typeof window.eePerfilVideo === 'function', null, {timeout: 120000});
      await pag.evaluate(() => { window.eeCuadro = async (c, i) => { await window.eeGuardarPng(i, c.toDataURL('image/png')); }; });
      const a0 = Date.now();
      await pag.evaluate(([q2]) => window.eePerfilVideo(q2, 960), [p]);
      const plan = await pag.evaluate(() => window.eeObturador ?? []);
      if (process.env.EE_DEPURA) console.log('textos tras el vídeo:', await pag.evaluate(() => JSON.stringify([typeof window.eeTextosReel, window.eeTextosReel?.()?.slice(0, 3)])));
      planes[`${modo}-${f}`] = {plan, s: (Date.now() - a0) / 1000};
      console.log(`${modo} f${f}: ${((Date.now() - a0) / 1000).toFixed(0)} s`, JSON.stringify(plan.at(-1) ?? null));
      await pag.close();
    }
  }
  writeFileSync(join(SALIDA, 'plan.json'), JSON.stringify(planes, null, 1));
} finally {
  await nav.close();
  await vite.close();
}
