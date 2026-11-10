// Circuito de prueba en el PC · fotogramas con el motor real del navegador y GPU REAL (sin SwiftShader).
// Uso: node render_navegador.mjs --raiz <árbol del commit> --proyecto p.json --tiempos 5,12,31 --formato 16:9
//        [--idioma es] [--puerto 5391] [--salida dir] [--ancho 1920]
// Arranca Vite del árbol en su puerto (nunca 5174), abre render.html en Chrome/Edge instalado (canal) con aceleración,
// llama a window.eeFotosCine y guarda nav-NN.png + navegador.json {archivos, renderer, s_total}.
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const raiz = resolve(arg('raiz', '.'));
const puerto = Number(arg('puerto', 5391));
if (puerto === 5174) throw new Error('el puerto 5174 es del servidor principal');
const salida = resolve(arg('salida', '.'));
const tiempos = arg('tiempos', '0').split(',').map(Number);
const formato = arg('formato', '16:9');
const idioma = arg('idioma', 'es');
const anchoMax = Number(arg('ancho', 1920));
mkdirSync(salida, {recursive: true});

const {chromium} = createRequire(join(raiz, 'package.json'))('playwright-core');
const p = JSON.parse(readFileSync(arg('proyecto'), 'utf8'));
// Idioma: como localizarProyecto (src/proyecto.ts) y scripts/cine-graficos/capturas.mjs.
p.opciones = {...p.opciones, idioma};
for (const e of p.elementos ?? []) for (const [k, v] of Object.entries(e.traducciones?.[idioma] ?? {})) e[k] = v;
const vertical = formato === '9:16';
p.ancho = vertical ? Math.round(anchoMax * 9 / 16) : anchoMax;
p.alto = vertical ? anchoMax : Math.round(anchoMax * 9 / 16);

const vite = spawn(process.execPath, [join(raiz, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(puerto),
  '--strictPort', '--host', '127.0.0.1'], {cwd: raiz, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32'});
const cerrar = () => {
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(vite.pid), '/T', '/F'], {stdio: 'ignore'});
    else process.kill(-vite.pid, 'SIGTERM');
  } catch { /* ya cerrado */ }
};
process.on('exit', cerrar);
await new Promise((ok, mal) => {
  const t = setTimeout(() => mal(new Error('Vite no arranca en 120 s')), 120000);
  const ver = (d) => { if (/Local:|ready in/.test(String(d))) { clearTimeout(t); ok(); } };
  vite.stdout.on('data', ver);
  vite.stderr.on('data', (d) => { process.stderr.write(d); ver(d); });
  vite.on('exit', (c) => mal(new Error(`Vite salió con ${c}`)));
});

// GPU real: Chrome o Edge instalados (D3D11 en Windows). Nunca --use-angle=swiftshader.
const args = ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-zero-copy',
  ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : ['--use-angle=gl'])];
let nav = null;
for (const canal of ['chrome', 'msedge', 'chromium']) {
  try { nav = await chromium.launch({channel: canal, headless: true, args}); console.log(`navegador: ${canal}`); break; } catch (e) { console.log(`sin ${canal}: ${String(e.message).split('\n')[0]}`); }
}
if (!nav) throw new Error('No encuentro Chrome ni Edge instalados');
const t0 = Date.now();
try {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  pag.on('console', (m) => { if (m.type() === 'error') console.log('[consola]', m.text().slice(0, 300)); });
  await pag.goto(`http://127.0.0.1:${puerto}/render.html`, {waitUntil: 'load'});
  const renderer = await pag.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl ? String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : 'sin WebGL';
  });
  console.log(`WebGL: ${renderer}`);
  await pag.waitForFunction(() => typeof window.eeFotosCine === 'function', null, {timeout: 180000});
  const fotos = await pag.evaluate(async ([q, ts]) => window.eeFotosCine(q, q.ancho / 1.7778, ts, true), [p, tiempos]);
  const archivos = [];
  for (const [i, f] of fotos.entries()) {
    if (!f.url) throw new Error(`fotograma t=${f.t} vacío`);
    const n = `nav-${String(i).padStart(2, '0')}.jpg`;
    writeFileSync(join(salida, n), Buffer.from(f.url.split(',')[1], 'base64'));
    archivos.push(n);
  }
  const s = (Date.now() - t0) / 1000;
  writeFileSync(join(salida, 'navegador.json'), JSON.stringify({archivos, renderer, s_total: s}, null, 1));
  console.log(`${archivos.length} fotogramas en ${s.toFixed(1)} s`);
} finally {
  await nav.close();
  cerrar();
}
if (!existsSync(join(salida, 'navegador.json'))) process.exit(1);
process.exit(0);
