// Escenas de comparación de la escala real (docs/ESCALA-REAL.md §5): borrador 720p, 16:9 y 9:16, en sitios reales con
// la ciudad 3D de OSM (muelles, calles, pistas). Escribe docs/img/escala-real-<escena>-<formato>.jpg.
// Uso: node scripts/escala/escenas.mjs [puerto] [escena…]   (usa dist/; hace falta `npm run build` antes)
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, writeFileSync, rmSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUERTO = Number(process.argv[2] ?? 8601);
const SOLO = process.argv.slice(3);
const unidad = (id, icono, en, rumbo, color = '#2E5C8A') => ({id, tipo: 'pin', nombre: icono, en, texto: '', color, estilo: 'ficha',
  etiqueta: 'ninguna', forma: 'unidad', icono, rumbo, desde: 0, hasta: null, fundido: 0});
// Coordenadas: muelles de la Estación Naval de Norfolk, plataforma OLP-A de Starbase, rue de Rivoli (París) y pista
// 03L/21R de Nellis (OSM). Rumbos alineados con el muelle, la calle y la pista.
const ESCENAS = {
  portaaviones: {centro: [-76.3307, 36.9605], zoom: 15.6, zoom916: 15.2, inclinacion: 50, rumbo: -20,
    el: [unidad('a', 'ford', [-76.3307, 36.9605], 344), unidad('b', 'f-35', [-76.3297, 36.9592], 344)]},
  starship: {centro: [-97.1572, 25.9969], zoom: 17.3, zoom916: 16.9, inclinacion: 62, rumbo: 30,
    el: [unidad('t', 'torre-lanzamiento', [-97.15739, 25.99694], 0), unidad('s', 'starship-completo', [-97.1569, 25.9966], 0)]},
  tanque: {centro: [2.3376, 48.8607], zoom: 18.6, zoom916: 18.2, inclinacion: 55, rumbo: 30,
    el: [unidad('m', 'm1-abrams', [2.3376, 48.8607], 300)]},
  avion: {centro: [-115.0342, 36.2363], zoom: 17.6, zoom916: 17.2, inclinacion: 55, rumbo: 0,
    el: [unidad('f', 'f-35', [-115.0342, 36.2363], 30)]},
};
const proyecto = (e, ancho, alto) => ({version: 1, id: 'escala-escena', nombre: 'Escala real', ancho, alto, fps: 30, duracion: 3, estilo: 'atlas',
  esquema: 2, opciones: {relieve: true, modelos3d: true, ciudades: false, mares: true, idioma: 'es', etiquetasPaises: false, ciudad3d: true, ciudad: true},
  camara: [{id: 'a', t: 0, centro: e.centro, zoom: ancho > alto ? e.zoom : e.zoom916, rumbo: e.rumbo, inclinacion: e.inclinacion, curva: 'suave'}],
  elementos: e.el});

const srv = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {cwd: RAIZ, stdio: 'ignore', detached: true});
let nav;
try {
  for (let i = 0; i < 120 && !(await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
  const exe = ['/opt/pw-browsers/chromium', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find((p) => existsSync(p));
  nav = await chromium.launch({executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  const pag = await nav.newPage({viewport: {width: 1400, height: 1400}});
  pag.on('pageerror', (e) => console.log(`  [página] ${String(e).slice(0, 200)}`));
  await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 240000});
  mkdirSync(join(RAIZ, 'docs', 'img'), {recursive: true});
  mkdirSync(join(RAIZ, '.tmp'), {recursive: true});
  for (const [nombre, e] of Object.entries(ESCENAS)) {
    if (SOLO.length && !SOLO.includes(nombre)) continue;
    for (const [fmt, w, h] of [['16x9', 1280, 720], ['9x16', 720, 1280]]) {
      const t0 = Date.now();
      const r = await pag.evaluate(async ([p, w]) => {
        const url = await window.eeFoto(p, w, 2);
        return {url, piezas: window.eeEscalaPiezas()};
      }, [proyecto(e, w, h), w]);
      const png = join(RAIZ, '.tmp', `escena-${nombre}-${fmt}.png`);
      writeFileSync(png, Buffer.from(r.url.split(',')[1], 'base64'));
      const jpg = join(RAIZ, 'docs', 'img', `escala-real-${nombre}-${fmt}.jpg`);
      spawnSync('python3', ['-I', '-c', 'import sys; from PIL import Image; Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2], quality=84)', png, jpg]);
      rmSync(png);
      console.log(`${nombre} ${fmt} (${((Date.now() - t0) / 1000).toFixed(0)} s): ` +
        r.piezas.map((m) => `${m.modelo} ${m.mapa.map((v) => v.toFixed(1)).join('×')} m (ficha ${m.ficha.join('×')})${m.marcador ? ' [marcador]' : ''}`).join('; '));
    }
  }
} finally {
  await nav?.close().catch(() => {});
  try { process.kill(-srv.pid); } catch {}
}
