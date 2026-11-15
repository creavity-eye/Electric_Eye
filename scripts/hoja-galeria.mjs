// Hoja de capturas de la galería temática (src/galeria.ts) a 1280, 1440 y 1920 px, en español y en inglés: inicio,
// búsqueda «ferrocarril»/«railway» y panel de detalle. Comprueba de paso, con teclado real: que la búsqueda encuentra los
// dos escenarios del ferrocarril, que el panel trae «Abrir en el editor» y «Crear vídeo ES / EN», que Esc lo cierra y
// que no hay desbordes horizontales ni cajas de la barra de filtros montadas unas sobre otras.
// Uso: node scripts/hoja-galeria.mjs [puerto] [carpeta de salida]   (necesita el build: sirve dist/ con vite preview)
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5791);
const SALIDA = process.argv[3] ?? 'docs/img/galeria-tematica';
mkdirSync(SALIDA, {recursive: true});
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (c) => { try { process.kill(-servidor.pid); } catch { /* */ } process.exit(c); };
const fallos = [];
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const nav = await chromium.launch(exe ? {executablePath: exe, args: ['--use-angle=swiftshader']} : {channel: 'chrome'});
  for (const idioma of ['es', 'en']) for (const ancho of [1280, 1440, 1920]) {
    const ctx = await nav.newContext({viewport: {width: ancho, height: 900}});
    await ctx.addInitScript((l) => { try { localStorage.setItem('electric-eye:idioma', l); sessionStorage.clear(); } catch { /* */ } }, idioma);
    const pag = await ctx.newPage();
    await pag.routeWebSocket(/.*/, () => {});
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.waitForSelector('.gal-seccion[data-tema="cadenas"] .gal-tarjeta', {timeout: 120000});
    await pag.waitForTimeout(1500);
    const q = `${idioma}-${ancho}`;
    const solapes = await pag.evaluate(() => {
      const malos = [];
      if (document.querySelector('#galeria').scrollWidth > document.querySelector('#galeria').clientWidth + 1) malos.push('desborde horizontal');
      const cajas = [...document.querySelectorAll('.gal-herramientas .gal-campo, .gal-herramientas .gal-cuenta, .gal-herramientas .gal-chip-tema, .gal-cabecera > *')]
        .filter((e) => e.offsetParent).map((e) => [e, e.getBoundingClientRect()]);
      for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
        const [a, r] = cajas[i]; const [b, s] = cajas[j];
        if (r.left < s.right - 1 && s.left < r.right - 1 && r.top < s.bottom - 1 && s.top < r.bottom - 1) malos.push(`${a.textContent.slice(0, 20)} / ${b.textContent.slice(0, 20)}`);
      }
      for (const h of document.querySelectorAll('.gal-tarjeta h3')) if (h.scrollWidth > h.clientWidth + 1) malos.push(`título cortado: ${h.textContent}`);
      return malos;
    });
    if (solapes.length) fallos.push(`${q}: ${solapes.join(', ')}`);
    await pag.screenshot({path: join(SALIDA, `${q}-1-inicio.png`)});
    // Búsqueda con teclado: «/» lleva al buscador.
    await pag.keyboard.press('/');
    await pag.keyboard.type(idioma === 'es' ? 'ferrocarril' : 'railway');
    await pag.waitForTimeout(300);
    const ids = await pag.$$eval('.gal-tarjeta', (xs) => xs.map((x) => x.dataset.id));
    if (!(ids.includes('ferrocarril-1804-1846') && ids.includes('ferrocarril-1825-hoy'))) fallos.push(`${q}: la búsqueda no da los dos del ferrocarril (${ids.join(', ')})`);
    await pag.screenshot({path: join(SALIDA, `${q}-2-busqueda.png`)});
    // Enter → primera tarjeta; Enter → detalle.
    await pag.keyboard.press('Enter');
    await pag.keyboard.press('Enter');
    await pag.waitForSelector('.gal-detalle');
    await pag.waitForTimeout(1200);
    const acciones = await pag.$$eval('.gal-detalle [data-accion]', (xs) => xs.map((x) => x.dataset.accion));
    for (const a of ['abrir', 'video-es', 'video-en']) if (!acciones.includes(a)) fallos.push(`${q}: el detalle no trae «${a}»`);
    const incluye = await pag.$$eval('.gal-incluye li', (xs) => xs.length);
    if (incluye < 2) fallos.push(`${q}: «Qué incluye» vacío`);
    await pag.screenshot({path: join(SALIDA, `${q}-3-detalle.png`)});
    await pag.keyboard.press('Escape');
    await pag.waitForTimeout(200);
    if (await pag.$('.gal-detalle')) fallos.push(`${q}: Esc no cierra el detalle`);
    console.log(`${q}: ${ids.length} resultados, acciones ${acciones.join('/')}, ${incluye} tipos de elemento`);
    await ctx.close();
  }
  await nav.close();
} catch (e) {
  fallos.push(String(e?.stack ?? e));
}
if (fallos.length) { console.log(`FALLA:\n  - ${fallos.join('\n  - ')}`); fin(1); }
console.log(`Galería temática: todo bien. Capturas en ${SALIDA}`);
fin(0);
