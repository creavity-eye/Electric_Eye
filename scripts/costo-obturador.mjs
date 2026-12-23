#!/usr/bin/env node
// Coste del desenfoque de movimiento real (src/obturador.ts) en un vídeo, en fotogramas renderizados, sin renderizar los
// subfotogramas: dibuja el fotograma central de cada instante (como el render) y lee su plan (window.eePlanesObturador). El
// desplazamiento se mide a la resolución reducida de la prueba y se lleva a la del proyecto (px de salida) antes de contar
// los subfotogramas. Coste = Σ N / fotogramas (1 = sin desenfoque). Decide si `desenfoqueMovimiento` puede ir por defecto
// (plan docs/plan/three-brutal.md, tarea 3: ≤ ×1,6).
// Uso: flock -o /tmp/claude-0/chromium.lock node --experimental-strip-types --no-warnings scripts/costo-obturador.mjs
//      [--proyecto=…] [--paso=1] [--ancho=480] [--json=salida.json] [--base=http://127.0.0.1:PUERTO]
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {N_MAX, subfotogramas} from '../src/obturador.ts';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=') ?? d;
const ARCHIVO = arg('proyecto', join(RAIZ, 'scripts/cine-graficos/proyectos/necocli-iss.16x9.json'));
const PASO = Number(arg('paso', 1));
const ANCHO = Number(arg('ancho', 480));
const leido = JSON.parse(readFileSync(ARCHIVO, 'utf8'));
const p = leido.proyecto ?? leido;
const [anchoReal, altoReal] = [p.ancho, p.alto];
const k = ANCHO / Math.max(p.ancho, p.alto);
p.ancho = Math.round((p.ancho * k) / 2) * 2;
p.alto = Math.round((p.alto * k) / 2) * 2;
const escala = anchoReal / p.ancho;

let vite = null;
let base = arg('base', '');
if (!base) {
  const {createServer} = await import('vite');
  vite = await createServer({root: RAIZ, logLevel: 'error', server: {port: 9500 + Math.floor(Math.random() * 400), strictPort: false, watch: null}});
  await vite.listen();
  base = vite.resolvedUrls.local[0].replace(/\/$/, '');
}
const linux = process.platform === 'linux';
const nav = await chromium.launch({
  ...(process.env.EE_NAVEGADOR ? {executablePath: process.env.EE_NAVEGADOR} : {channel: linux ? 'chromium' : 'msedge'}),
  args: ['--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    ...(linux ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])],
});
try {
  const pag = await nav.newPage();
  pag.on('console', (m) => (m.type() === 'error' || m.type() === 'warning' || /obturador/.test(m.text())) && console.log('  [página]', m.text().slice(0, 160)));
  await pag.goto(`${base}/render.html`, {waitUntil: 'load', timeout: 120000});
  await pag.waitForFunction(() => typeof window.eePlanesObturador === 'function', null, {timeout: 120000});
  const tiempos = [];
  if (arg('tiempos', '')) tiempos.push(...arg('tiempos').split(',').map(Number));
  else for (let t = 0; t < p.duracion - 1e-6; t += PASO) tiempos.push(Math.round(t * 1000) / 1000);
  const a0 = Date.now();
  const planes = await pag.evaluate(([q, ts, w]) => window.eePlanesObturador(q, ts, w), [p, tiempos, Math.min(960, p.ancho)]);
  const filas = planes.map((r) => {
    const px = r.px * escala;
    return {t: r.t, px: Math.round(px * 10) / 10, n: subfotogramas(px), partes: r.partes.map((q) => `${q.nombre} ${Math.round(q.px * escala)}`).join(', ')};
  });
  const coste = filas.reduce((s, f) => s + f.n, 0) / filas.length;
  for (const f of filas) console.log(`t ${f.t.toFixed(1).padStart(5)}  ${String(f.px).padStart(6)} px  N ${String(f.n).padStart(2)}   ${f.partes}`);
  const conN = filas.filter((f) => f.n > 1).length;
  console.log(`\n${filas.length} instantes (cada ${PASO} s) a ${anchoReal}×${altoReal}: coste ×${coste.toFixed(2)} en fotogramas renderizados`
    + ` · ${conN} con N > 1 (${Math.round((100 * conN) / filas.length)} %) · tope N ${N_MAX - 1} · ${((Date.now() - a0) / 1000).toFixed(0)} s`);
  if (arg('json', '')) writeFileSync(arg('json'), JSON.stringify({proyecto: ARCHIVO.replace(RAIZ + '/', ''), paso: PASO, coste, filas}, null, 1));
} finally {
  await nav.close();
  await vite?.close();
}
