// Hoja de capturas de la pestaña de inicio «Escenarios» (src/galeria.ts): ES/EN, claro/oscuro, 1280/1920, en reposo,
// buscando, filtrada por tema y sin resultados. Comprueba de paso que «railway»/«tren» dan primero el ferrocarril, que
// el recuento dice cuántos hay y para qué, que no hay temas con 0 a la vista y que el estado vacío trae sugerencias.
// Uso: node scripts/hoja-inicio.mjs [puerto] [carpeta de salida] [--sin-comprobar]   (sirve dist/ con vite preview)
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5821);
const SALIDA = process.argv[3] ?? 'docs/img/inicio-escenarios';
const COMPROBAR = !process.argv.includes('--sin-comprobar');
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
  for (const idioma of ['es', 'en']) for (const tema of ['claro', 'oscuro']) for (const ancho of [1280, 1920]) {
    const ctx = await nav.newContext({viewport: {width: ancho, height: ancho === 1920 ? 1080 : 820}});
    await ctx.addInitScript(([l, t]) => {
      try { localStorage.setItem('electric-eye:idioma', l); localStorage.setItem('mapas-multimedia:tema', t); sessionStorage.clear(); } catch { /* */ }
    }, [idioma, tema]);
    const pag = await ctx.newPage();
    await pag.routeWebSocket(/.*/, () => {});
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.waitForSelector('.gal-seccion .gal-tarjeta', {timeout: 120000});
    await pag.waitForTimeout(1500);
    const q = `${idioma}-${tema}-${ancho}`;
    await pag.screenshot({path: join(SALIDA, `${q}-1-reposo.png`)});
    if (COMPROBAR) {
      const ceros = await pag.$$eval('.gal-chip-tema', (xs) => xs.filter((x) => x.offsetParent && /\b0$/.test(x.textContent.trim())).map((x) => x.textContent));
      if (ceros.length) fallos.push(`${q}: temas con 0 a la vista: ${ceros.join(', ')}`);
    }
    await pag.keyboard.press('/');
    await pag.keyboard.type(idioma === 'es' ? 'tren' : 'railway');
    await pag.waitForTimeout(300);
    if (COMPROBAR) {
      const ids = await pag.$$eval('.gal-tarjeta', (xs) => xs.map((x) => x.dataset.id));
      if (!ids[0]?.startsWith('ferrocarril')) fallos.push(`${q}: el primer resultado no es el ferrocarril (${ids.slice(0, 3).join(', ')})`);
      const cuenta = await pag.$eval('.gal-cuenta', (x) => x.textContent);
      if (!/tren|railway/.test(cuenta)) fallos.push(`${q}: el recuento no dice qué se buscó («${cuenta}»)`);
      if (!(await pag.$('.gal-tarjeta mark'))) fallos.push(`${q}: no se resalta lo encontrado`);
    }
    await pag.screenshot({path: join(SALIDA, `${q}-2-busqueda.png`)});
    await pag.keyboard.press('Escape');
    await pag.waitForTimeout(200);
    await pag.click('.gal-mas');
    await pag.locator('.gal-grupo').first().locator('button', {hasText: '1800–1914'}).click();
    await pag.waitForTimeout(300);
    await pag.screenshot({path: join(SALIDA, `${q}-3-filtrada.png`)});
    await pag.click('.gal-limpiar');
    await pag.fill('.gal-buscar', 'xqzwv');
    await pag.waitForTimeout(300);
    if (COMPROBAR) {
      const sug = await pag.$$eval('.gal-vacio button', (xs) => xs.length);
      if (sug < 3) fallos.push(`${q}: el estado vacío no trae sugerencias`);
    }
    await pag.screenshot({path: join(SALIDA, `${q}-4-vacia.png`)});
    if (COMPROBAR && await pag.evaluate(() => document.querySelector('#galeria').scrollWidth > document.querySelector('#galeria').clientWidth + 1)) fallos.push(`${q}: desborde horizontal`);
    console.log(`${q}: capturado`);
    await ctx.close();
  }
  await nav.close();
} catch (e) {
  fallos.push(String(e?.stack ?? e));
}
if (fallos.length) { console.log(`FALLA:\n  - ${fallos.join('\n  - ')}`); fin(1); }
console.log(`Inicio «Escenarios»: todo bien. Capturas en ${SALIDA}`);
fin(0);
