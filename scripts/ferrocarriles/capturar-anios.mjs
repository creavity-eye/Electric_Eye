// Fotogramas del mapa de ferrocarriles por año (revisión visual de la tanda «huecos», FUENTES §11 quater).
// Años 1835, 1846 (Europa), 1860, 1900, 1950 y 2026 (el grupo llega a 2000: 2026 se pinta como 2000) en ES/EN, 16:9 y 9:16.
// Uso: npm run build && node scripts/ferrocarriles/capturar-anios.mjs [puerto≥8000] [carpeta]
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 8731);
const DIR = process.argv[3] ?? '.tmp/ferro-huecos';
mkdirSync(DIR, {recursive: true});
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (c) => { try { process.kill(-servidor.pid); } catch {} process.exit(c); };
let nav;
try {
  for (let i = 0; i < 60 && !(await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((p) => existsSync(p));
  nav = await chromium.launch({executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  const ctx = await nav.newContext({viewport: {width: 1440, height: 900}});
  const pag = await ctx.newPage();
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
  await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
  if (await pag.$('[data-vista=editor]')) await pag.click('[data-vista=editor]');
  await pag.waitForFunction(() => [...document.querySelectorAll('#herramientas button')].some((b) => /Capas|Layers/.test(b.textContent)), null, {timeout: 60000});
  await pag.evaluate(() => [...document.querySelectorAll('#herramientas button')].find((b) => /Capas|Layers/.test(b.textContent)).click());
  await pag.waitForSelector('#ferro-todas', {timeout: 60000});
  await pag.$eval('#ferro-todas', (b) => b.click());
  await pag.waitForTimeout(3000);
  const base = await pag.evaluate(() => window.eeProyecto());
  await pag.close();
  const MUNDO = {centro: [15, 25], zoom: 1.25}, EUROPA = {centro: [4.5, 47.6], zoom: 4.0};
  let hechos = 0, rp;
  for (const [ancho, alto, tag] of [[1920, 1080, '16x9'], [1080, 1920, '9x16']]) for (const idioma of ['es', 'en']) for (const a of [1835, 1846, 1860, 1900, 1950, 2026]) {
    if (hechos++ % 2 === 0) {
      await rp?.close();
      rp = await ctx.newPage();
      await rp.setViewportSize({width: 1280, height: 1280});
      await rp.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
      await rp.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
    }
    const v = a <= 1846 ? EUROPA : tag === '9x16' ? {centro: [72, 30], zoom: 1.9} : MUNDO;
    const zoom = tag === '9x16' ? v.zoom - 0.6 : v.zoom;
    const p = {...structuredClone(base), ancho, alto, anioFerro: {anio: Math.min(a, 2000)}, opciones: {...base.opciones, idioma},
      camara: [{id: 'k0', t: 0, centro: v.centro, zoom, rumbo: 0, inclinacion: 0, curva: 'suave', vuelo: false}],
      elementos: base.elementos.map((e) => (e.tipo === 'capa' && e.capa.startsWith('ferro-') ? {...e, desde: -1, revela: 0, fundido: 0} : e))};
    const url = await rp.evaluate(([p]) => window.eeFoto(p, 960, 1), [p]);
    const ruta = `${DIR}/${a}-${idioma}-${tag}.png`;
    writeFileSync(ruta, Buffer.from(url.split(',')[1], 'base64'));
    console.log(ruta);
  }
} catch (e) { console.log(String(e?.stack ?? e)); try { await nav?.close(); } catch {} fin(1); }
try { await nav?.close(); } catch {}
fin(0);
