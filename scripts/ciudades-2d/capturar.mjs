// Capturas del plano de ciudad con Chromium sin interfaz y teselas SINTÉTICAS (este servidor no llega a OpenFreeMap).
// Uso: npx vite --port 5811 --strictPort (raíz del repo) y luego: node scripts/ciudades-2d/capturar.mjs [vistas...]
// Escribe docs/img/ciudades-2d-*.jpg y docs/img/ciudades-mapa-mundo.jpg; imprime los rasgos pintados por capa.
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
import {teselaSintetica, TILEJSON_SINTETICO, RESUMEN_SINTETICO} from './teselas-sinteticas.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5811';
const BASE = `http://localhost:${puerto}`;
// Vistas del banco: [archivo, query].
const VISTAS = {
  transicion: ['ciudades-2d-transicion.jpg', 'estilo=atlas&vista=2.34,48.858,10.75,-15,55'],
  plano: ['ciudades-2d-plano.jpg', 'estilo=atlas&vista=2.33,48.857,12.6,-15,55'],
  barrio: ['ciudades-2d-barrio.jpg', 'estilo=atlas&vista=2.33,48.8585,14.4,-20,55'],
  detalle: ['ciudades-2d-detalle.jpg', 'estilo=atlas&vista=2.3405,48.8572,16.2,-25,50'],
  noche: ['ciudades-2d-noche.jpg', 'estilo=noche&vista=2.33,48.8585,14.2,-20,55'],
  documental: ['ciudades-2d-documental.jpg', 'estilo=documental&vista=2.33,48.8585,14.2,-20,55'],
  mundo: ['ciudades-mapa-mundo.jpg', 'estilo=atlas&mundo=1'],
  // Plano 2D + ciudad 3D a la vez: a z12 manda el plano (la 3D aún no tiene edificios); a z15,5, edificios 3D encima
  // del trazado y los nombres de calles del plano por encima de todo.
  'convive-plano': ['ciudades-2d-3d-z12.jpg', 'estilo=atlas&c3d=1&vista=2.33,48.857,12.2,-15,55'],
  'convive-calle': ['ciudades-2d-3d-z15.jpg', 'estilo=atlas&c3d=1&vista=2.333,48.8585,15.5,-25,60'],
};
const pedidas = process.argv.slice(2).filter((a) => a !== 'editor');
const vistas = pedidas.length ? pedidas : Object.keys(VISTAS);
const conEditor = process.argv.length <= 2 || process.argv.includes('editor');

const cache = new Map();
const servirTeselas = async (contexto) => {
  await contexto.route('https://tiles.openfreemap.org/**', async (ruta) => {
    const u = new URL(ruta.request().url());
    if (u.pathname === '/planet') {
      return ruta.fulfill({status: 200, contentType: 'application/json', headers: {'Access-Control-Allow-Origin': '*'},
        body: JSON.stringify(TILEJSON_SINTETICO('https://tiles.openfreemap.org/sint'))});
    }
    const m = /^\/sint\/(\d+)\/(\d+)\/(\d+)\.pbf$/.exec(u.pathname);
    if (!m) return ruta.fulfill({status: 404, body: ''});
    const k = m.slice(1).join('/');
    if (!cache.has(k)) cache.set(k, Buffer.from(teselaSintetica(+m[1], +m[2], +m[3])));
    return ruta.fulfill({status: 200, contentType: 'application/x-protobuf', headers: {'Access-Control-Allow-Origin': '*'}, body: cache.get(k)});
  });
};

console.log('rasgos sintéticos:', JSON.stringify(RESUMEN_SINTETICO));
const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const v of vistas) {
    const [archivo, query] = VISTAS[v];
    const contexto = await navegador.newContext({viewport: {width: 1920, height: 1080}});
    await servirTeselas(contexto);
    const pagina = await contexto.newPage();
    pagina.on('console', (m) => { if (m.type() === 'error') console.log(`[${v}] ${m.text()}`); });
    pagina.on('pageerror', (e) => console.log(`[${v}] pageerror: ${e.message}`));
    await pagina.goto(`${BASE}/scripts/ciudades-2d/index.html?${query}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 240000, polling: 500});
    console.log(v, JSON.stringify(await pagina.evaluate(() => window.informe)));
    await pagina.screenshot({path: join(raiz, 'docs', 'img', archivo), type: 'jpeg', quality: 86});
    console.log(`  → docs/img/${archivo}`);
    await contexto.close();
  }
  if (conEditor) {
    // El editor de verdad: elegir «París» en el selector de ciudad enciende el plano y vuela al encuadre.
    const contexto = await navegador.newContext({viewport: {width: 1920, height: 1080}});
    await servirTeselas(contexto);
    const pagina = await contexto.newPage();
    pagina.on('pageerror', (e) => console.log(`[editor] pageerror: ${e.message}`));
    await pagina.goto(`${BASE}/index.html`, {waitUntil: 'load', timeout: 600000});
    await pagina.waitForFunction(() => document.querySelectorAll('#ciudad-sel option').length > 50, null, {timeout: 120000});
    const n = await pagina.locator('#ciudad-sel option').count();
    await pagina.click('[data-vista="editor"]');
    await pagina.waitForTimeout(4000);
    await pagina.selectOption('#ciudad-sel', 'paris');
    // Espera a que el editor termine de cargar el estilo y las teselas del vuelo.
    await pagina.waitForFunction(() => document.getElementById('cargando')?.classList.contains('fuera'), null,
      {timeout: 240000, polling: 1000}).catch(() => console.log('[editor] sigue «cargando»'));
    await pagina.waitForTimeout(20000);
    const info = await pagina.evaluate(() => ({
      info: document.getElementById('ciudad-info')?.textContent,
      opcion: [...document.querySelectorAll('#opciones label')].find((l) => l.textContent?.includes('Plano de ciudad'))?.querySelector('input')?.checked,
    }));
    console.log('editor', JSON.stringify({opciones: n - 1, ...info}));
    await pagina.screenshot({path: join(raiz, 'docs', 'img', 'ciudades-2d-editor.jpg'), type: 'jpeg', quality: 84});
    console.log('  → docs/img/ciudades-2d-editor.jpg');
    // «París en 3D» escrito en el buscador: Intro abre la ciudad en 3D (ciudad3d encendida, vuelo a zoom 15).
    await pagina.fill('#buscar', 'París en 3D');
    await pagina.press('#buscar', 'Enter');
    await pagina.waitForTimeout(3000);
    await pagina.waitForFunction(() => document.getElementById('cargando')?.classList.contains('fuera'), null,
      {timeout: 240000, polling: 1000}).catch(() => console.log('[editor] sigue «cargando»'));
    await pagina.waitForTimeout(20000);
    const info3d = await pagina.evaluate(() => ({
      boton3d: document.getElementById('ciudad-3d')?.classList.contains('activo'),
      ciudad3d: [...document.querySelectorAll('#opciones label')].find((l) => l.textContent?.includes('Ciudad 3D'))?.querySelector('input')?.checked,
      plano: [...document.querySelectorAll('#opciones label')].find((l) => l.textContent?.includes('Plano de ciudad'))?.querySelector('input')?.checked,
      info: document.getElementById('ciudad-info')?.textContent,
    }));
    console.log('editor 3d', JSON.stringify(info3d));
    await pagina.screenshot({path: join(raiz, 'docs', 'img', 'ciudades-2d-editor-3d.jpg'), type: 'jpeg', quality: 84});
    console.log('  → docs/img/ciudades-2d-editor-3d.jpg');
    await contexto.close();
  }
} finally {
  await navegador.close();
}
