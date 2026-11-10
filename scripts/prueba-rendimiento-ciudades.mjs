#!/usr/bin/env node
// Rendimiento con el catálogo grande de ciudades (≈2000, 09-11): la pestaña Ciudades, su buscador, el desplegable de
// ciudades del editor y una ciudad nueva (del lote de Latinoamérica) abierta en 3D. Sin IA: mide en Chromium y falla
// con el número exacto si algo pasa del límite.
//   1. pestaña Ciudades: tiempo hasta la primera tanda de tarjetas (el resto llega en segundo plano) < 2500 ms
//   2. buscador: mediana de tres búsquedas hasta que la rejilla se repinta < 1500 ms (sola, ~40–250 ms; en la puerta,
//      con dos carriles de Chromium a la vez, 800 ms: el límite atrapa regresiones como los 3–6 s de antes)
//   3. cambio de idioma de la interfaz (repinta galería y desplegable del editor, con todas las ciudades) < 1500 ms
//   4. Rosario (Wikidata) en 3D: el lienzo del mapa no queda vacío ni da errores de página
// Uso: node scripts/prueba-rendimiento-ciudades.mjs [puerto]
import {existsSync, readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 8650);
const BASE = `http://127.0.0.1:${PUERTO}`;
const LIM = {pestana: 2500, buscar: 1500, idioma: 1500};
const total = JSON.parse(readFileSync(join(RAIZ, 'public/data/ciudades.json'), 'utf8'));
const N = (Array.isArray(total) ? total : total.ciudades ?? []).length;

let vite = null, nav = null;
const fallos = [];
const ok = (m) => console.log(`ok    ${m}`);
const mal = (m) => { fallos.push(m); console.log(`MAL   ${m}`); };
try {
  const {createServer} = await import('vite');
  vite = await createServer({root: RAIZ, configFile: join(RAIZ, 'vite.config.ts'), logLevel: 'error', optimizeDeps: {esbuildOptions: {target: 'es2022'}},
    server: {host: '127.0.0.1', port: PUERTO, strictPort: true, hmr: false, watch: null}});
  await vite.listen();
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {args: sw});
  const pag = await nav.newPage({viewport: {width: 1440, height: 900}});
  const errores = [];
  pag.on('pageerror', (e) => errores.push(e.message));
  await pag.goto(`${BASE}/`, {waitUntil: 'load'});
  await pag.waitForSelector('[data-vista="ciudades"]', {timeout: 120000});
  // Calentar: que el catálogo esté en caché del navegador, para medir la página y no la red de Vite.
  await pag.evaluate(() => fetch('/data/ciudades.json').then((r) => r.text()));

  // 1. Pestaña Ciudades.
  const t1 = await pag.evaluate(async (n) => {
    const t0 = performance.now();
    document.querySelector('[data-vista="ciudades"]').click();
    for (;;) {
      await new Promise((r) => requestAnimationFrame(r));
      const k = document.querySelectorAll('#ciudades .ciu-tarjeta').length;
      if (k >= Math.min(n, 24)) break;
      if (performance.now() - t0 > 20000) return {ms: -1, k};
    }
    await new Promise((r) => requestAnimationFrame(r));
    return {ms: Math.round(performance.now() - t0), k: document.querySelectorAll('#ciudades .ciu-tarjeta').length};
  }, N);
  if (t1.ms < 0) mal(`pestaña Ciudades: solo ${t1.k} de ${N} tarjetas en 20 s`);
  else (t1.ms <= LIM.pestana ? ok : mal)(`pestaña Ciudades: ${t1.k} tarjetas en ${t1.ms} ms (límite ${LIM.pestana})`);
  // Las demás llegan por tandas en segundo plano: todas deben acabar en la rejilla.
  const todas = await pag.evaluate(async (n) => {
    const cuenta = () => document.querySelectorAll('#ciudades .ciu-tarjeta').length;
    for (let i = 0; i < 300 && cuenta() < n; i++) await new Promise((r) => setTimeout(r, 100));
    return cuenta();
  }, N);
  (todas === N ? ok : mal)(`en segundo plano llegan todas: ${todas} de ${N} tarjetas`);

  // 2. Buscador (con el mapa de fondo ya en reposo: en SwiftShader las teselas del arranque compiten por el hilo).
  await pag.waitForTimeout(4000);
  // Mediana de tres búsquedas distintas (con la puerta en dos carriles una sola medida es ruido).
  const t2 = await pag.evaluate(async () => {
    const b = document.querySelector('#ciudades .ciu-buscar');
    const medir = async (q) => {
      const t0 = performance.now();
      b.value = q;
      b.dispatchEvent(new Event('input', {bubbles: true}));
      await new Promise((r) => requestAnimationFrame(r));
      return performance.now() - t0;
    };
    const ms = [];
    for (const q of ['lim', 'mad', 'ros']) {
      ms.push(await medir(q));
      await new Promise((r) => setTimeout(r, 300));
    }
    const nombres = [...document.querySelectorAll('#ciudades .ciu-tarjeta h3')].map((h) => h.textContent);
    b.value = '';
    b.dispatchEvent(new Event('input', {bubbles: true}));
    return {ms: Math.round(ms.sort((x, y) => x - y)[1]), nombres};
  });
  if (!t2.nombres.includes('Rosario')) mal(`buscador: «ros» no encuentra Rosario (${t2.nombres.slice(0, 5).join(', ')})`);
  (t2.ms <= LIM.buscar ? ok : mal)(`buscador (mediana de 3; «ros» da ${t2.nombres.length}): ${t2.ms} ms (límite ${LIM.buscar})`);

  // 3. Desplegable de ciudades del editor (se rellena entero al cambiar el idioma de la interfaz).
  const t3 = await pag.evaluate(async () => {
    const sel = document.getElementById('ciudad-sel');
    const t0 = performance.now();
    window.dispatchEvent(new Event('ee-idioma'));
    await new Promise((r) => requestAnimationFrame(r));
    return {ms: Math.round(performance.now() - t0), n: sel ? sel.querySelectorAll('option').length : -1};
  });
  if (t3.n < N) mal(`desplegable del editor: ${t3.n} opciones, faltan ciudades (catálogo: ${N})`);
  (t3.ms <= LIM.idioma ? ok : mal)(`cambio de idioma (galería + desplegable de ${t3.n} opciones): ${t3.ms} ms (límite ${LIM.idioma})`);

  // 4. Rosario en 3D desde su tarjeta.
  await pag.evaluate(() => {
    const b = document.querySelector('#ciudades .ciu-buscar');
    b.value = 'Rosario';
    b.dispatchEvent(new Event('input', {bubbles: true}));
  });
  const tarjeta = pag.locator('#ciudades .ciu-tarjeta', {has: pag.locator('h3', {hasText: /^Rosario$/})}).first();
  await tarjeta.locator('.ciu-mini').click();
  await pag.waitForTimeout(15000);
  // Captura de pantalla real del mapa (el lienzo WebGL no se puede leer con drawImage sin preserveDrawingBuffer).
  const caja = await pag.locator('.maplibregl-canvas').first().boundingBox().catch(() => null);
  let lleno = -1;
  if (caja) {
    const png = await pag.screenshot({clip: caja, type: 'png'});
    lleno = await pag.evaluate(async (b64) => {
      const im = new Image();
      im.src = `data:image/png;base64,${b64}`;
      await im.decode();
      const o = document.createElement('canvas');
      o.width = 64; o.height = 40;
      const g = o.getContext('2d');
      g.drawImage(im, 0, 0, 64, 40);
      const d = g.getImageData(0, 0, 64, 40).data;
      const vistos = new Set();
      for (let i = 0; i < d.length; i += 4) vistos.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4));
      return vistos.size;
    }, png.toString('base64'));
  }
  if (lleno < 0) mal('Rosario 3D: no hay lienzo del mapa');
  else (lleno >= 12 ? ok : mal)(`Rosario 3D: el mapa pinta (${lleno} tonos distintos)`);
  const propios = errores.filter((e) => !/ResizeObserver|AbortError|Failed to fetch|NetworkError/i.test(e));
  if (propios.length) mal(`errores de página: ${propios.slice(0, 3).join(' | ')}`);
} catch (e) {
  mal(`la prueba se cayó: ${e.message}`);
} finally {
  await nav?.close().catch(() => {});
  await vite?.close().catch(() => {});
}
console.log(fallos.length ? `\nRENDIMIENTO DE CIUDADES: ${fallos.length} fallo(s)` : '\nRENDIMIENTO DE CIUDADES: TODO BIEN');
process.exit(fallos.length ? 1 : 0);
