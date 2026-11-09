#!/usr/bin/env node
// Capturas y comprobación de las ciudades del mundo añadidas desde Natural Earth (scripts/ciudades-2d/mundo.mjs, 09-11).
// Renderiza con render.html (motor del vídeo) cada ciudad de la muestra con su encuadre del catálogo (vistaCiudad) en
// plano 2D (16:9 y 9:16, ES y EN), 3D (16:9 EN) y 3D de noche (9:16 ES), y comprueba que la ciudad está en el catálogo con
// su nivel, nombres ES/EN distintos donde deben, población con fuente y que el plano de OSM se pinta (con internet).
// Uso: node scripts/capturas-ciudades-mundo.mjs [puerto] [--capturas] [--solo=lagos,osaka]
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const PUERTO = Number(args.find((a) => /^\d+$/.test(a)) ?? 8790);
const capt = args.includes('--capturas');
const solo = args.find((a) => a.startsWith('--solo='))?.split('=')[1].split(',');
const MUESTRA = ['lagos', 'el-cairo', 'nairobi', 'estambul', 'varsovia', 'lyon', 'daca', 'yakarta', 'almaty', 'osaka',
  'sidney', 'melbourne', 'auckland', 'toronto', 'chicago', 'riad'].filter((id) => !solo || solo.includes(id));
const cat = JSON.parse(readFileSync(join(RAIZ, 'public/data/ciudades.json'), 'utf8')).ciudades;
const FORMATOS = {'16x9': [1280, 720], '9x16': [720, 1280]};
const MODOS = [['2d', '16x9', 'es'], ['2d', '16x9', 'en'], ['2d', '9x16', 'es'], ['2d', '9x16', 'en'], ['3d', '16x9', 'en'], ['noche', '9x16', 'es']];
const fallos = [];
const ver = (ok, txt) => { console.log(`${ok ? '✓' : '✗'} ${txt}`); if (!ok) fallos.push(txt); };

// Datos del catálogo (sin navegador).
const nuevas = cat.filter((c) => c.origen === 'natural-earth');
ver(nuevas.length > 1000, `ciudades del mundo en el catálogo: ${nuevas.length}`);
ver(new Set(cat.map((c) => c.id)).size === cat.length, 'ids únicos');
ver(nuevas.every((c) => c.poblacion?.fuente && c.poblacion.anio && c.nombre && c.nombre_en && c.pais_nombre && c.pais_nombre_en),
  'toda ciudad nueva con nombres ES/EN, país ES/EN y población con fuente y año');
ver(nuevas.every((c) => (c.nivel === 'completa') === (c.capital || c.poblacion.valor >= 1e6)), 'nivel = completa ⇔ capital o ≥ 1 M');
ver(!nuevas.some((c) => ['MEX', 'BRA', 'ARG', 'COL', 'CUB', 'PER', 'CHL', 'VEN'].includes(c.pais)), 'sin Latinoamérica (la lleva otra rama)');
for (const [id, es, en] of [['daca', 'Daca', 'Dhaka'], ['el-cairo', 'El Cairo', 'Cairo'], ['varsovia', 'Varsovia', 'Warsaw'], ['astana', 'Astaná', 'Astana']]) {
  const c = cat.find((x) => x.id === id);
  ver(c?.nombre === es && c?.nombre_en === en, `${id}: «${c?.nombre}» / «${c?.nombre_en}»`);
}

let vite = null, nav = null;
try {
  const {createServer} = await import('vite');
  vite = await createServer({root: RAIZ, configFile: join(RAIZ, 'vite.config.ts'), logLevel: 'error', optimizeDeps: {esbuildOptions: {target: 'es2022'}},
    server: {host: '127.0.0.1', port: PUERTO, strictPort: true, hmr: false, watch: null}});
  await vite.listen();
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const hayRed = await fetch('https://tiles.openfreemap.org/planet', {signal: AbortSignal.timeout(8000)}).then((r) => r.ok).catch(() => false);
  if (capt) mkdirSync(join(RAIZ, 'docs/img/ciudades-mundo'), {recursive: true});
  for (const id of MUESTRA) {
    const c = cat.find((x) => x.id === id);
    if (!c) { ver(false, `${id}: no está en el catálogo`); continue; }
    for (const [modo, f, idioma] of MODOS) {
      if (modo !== '2d' && c.nivel === 'plano') continue;
      const [ancho, alto] = FORMATOS[f];
      const tres = modo !== '2d';
      const e = tres ? c.encuadre3d : c;
      const p = {version: 1, id: `cm-${id}`, nombre: c.nombre, ancho, alto, fps: 30, duracion: 3, estilo: 'atlas', esquema: 2,
        opciones: {relieve: true, globo: false, modelos3d: true, ciudades: true, mares: true, etiquetasPaises: true, idioma, idiomaElegido: true,
          ciudad: true, ciudad3d: tres, ciudadAspecto: c.aspecto, ciudadNoche: modo === 'noche'},
        fuente: 'Natural Earth · © OpenStreetMap contributors', elementos: [],
        camara: [{id: 'a', t: 0, centro: e.centro, zoom: e.zoom, rumbo: e.rumbo, inclinacion: e.inclinacion, curva: 'suave', vuelo: false}]};
      const pag = await nav.newPage({viewport: {width: 1400, height: 1400}});
      const t0 = Date.now();
      try {
        await pag.routeWebSocket(/.*/, () => {});
        await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load', timeout: 240000});
        await pag.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 240000});
        const r = await pag.evaluate(async (p) => {
          let plano = 0;
          window.eeMapaFotograma = (m) => {
            const capas = m.getStyle().layers.map((l) => l.id).filter((x) => x.startsWith('plano-'));
            plano = m.queryRenderedFeatures({layers: capas}).length;
          };
          const [f] = await window.eeFotos(p, p.ancho, [0.3], true);
          return {url: f.url, plano};
        }, p);
        const et = `${id} ${modo} ${f} ${idioma}`;
        if (hayRed && modo === '2d') ver(r.plano > 50, `${et}: plano de OSM (${r.plano} rasgos, ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
        else console.log(`· ${et}: ${((Date.now() - t0) / 1000).toFixed(0)} s`);
        if (capt) writeFileSync(join(RAIZ, 'docs/img/ciudades-mundo', `${id}-${modo}-${f}-${idioma}.jpg`), Buffer.from(r.url.split(',')[1], 'base64'));
      } catch (err) {
        ver(false, `${id} ${modo} ${f} ${idioma}: ${err.message.split('\n')[0]}`);
      } finally {
        await pag.close().catch(() => {});
      }
    }
  }
} finally {
  await nav?.close().catch(() => {});
  await vite?.close().catch(() => {});
}
if (fallos.length) { console.log(`\n✗ ${fallos.length} fallo(s)`); process.exit(1); }
console.log('\n✓ Ciudades del mundo: catálogo y capturas en orden');
process.exit(0);
