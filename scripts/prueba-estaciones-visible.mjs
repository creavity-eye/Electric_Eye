#!/usr/bin/env node
// La ISS se VE en el mapa (no solo su caja ni su sombra): render.html real, cámara cenital sobre la estación y la misma
// escena sin ella. En el cuadro central (dentro de la planta de la ISS) la estación debe cambiar los píxeles y con
// textura: una sombra es plana (desviación de luminancia baja), el modelo no. Guarda la captura ISS + Starship en
// docs/img/estaciones-iss-mapa.jpg para revisarla. Uso: node scripts/prueba-estaciones-visible.mjs [puerto]
import {existsSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright-core';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = Number(process.argv[2] ?? 8633);
const BASE = `http://127.0.0.1:${PUERTO}`;
let srv = null, vite = null, nav = null;
if (existsSync(join(RAIZ, 'dist', 'render.html'))) {
  srv = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {cwd: RAIZ, stdio: 'ignore', detached: true});
} else {
  const {createServer} = await import('vite');
  vite = await createServer({root: RAIZ, logLevel: 'error', server: {host: '127.0.0.1', port: PUERTO, strictPort: true, hmr: false, watch: null}});
  await vite.listen();
}
const fallos = [];
const EN = [-97.157, 25.997];
const u = (c, en, i, rumbo = 0) => ({id: `u${i}`, tipo: 'pin', nombre: c, en, texto: '', color: '#C74227', estilo: 'ficha', etiqueta: 'ninguna',
  forma: 'unidad', icono: c, rumbo, desde: 0, hasta: null, fundido: 0});
const proyecto = (camara, elementos) => ({version: 1, id: 'iss', nombre: 'ISS', ancho: 1280, alto: 720, fps: 30, duracion: 2, estilo: 'atlas', esquema: 2,
  opciones: {relieve: false, modelos3d: true, ciudades: false, mares: true, idioma: 'es', etiquetasPaises: false}, camara: [{id: 'a', t: 0, curva: 'suave', ...camara}], elementos});
try {
  for (let i = 0; i < 120 && !(await fetch(`${BASE}/render.html`).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  // `cortarGlb`: la primera descarga del .glb de la ISS se corta (como con la máquina cargada en la puerta del 12-11: 0 %
  // de píxeles del modelo): la ISS debe salir igual, por el reintento de src/estaciones-espaciales.ts.
  const foto = async (p, cortarGlb = false) => {
    const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
    try {
      await pag.routeWebSocket(/.*/, () => {});
      let cortes = 0;
      if (cortarGlb) await pag.route(/\/modelos\/iss\.glb/, (r) => (cortes++ ? r.continue() : r.abort('connectionreset')));
      await pag.goto(`${BASE}/render.html`, {waitUntil: 'load'});
      await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 240000});
      const r = await pag.evaluate(async (p) => {
        const url = await window.eeFoto(p, 1280, 1);
        const img = new Image();
        img.src = url;
        await img.decode();
        const cv = document.createElement('canvas');
        cv.width = img.width;
        cv.height = img.height;
        const c = cv.getContext('2d');
        c.drawImage(img, 0, 0);
        const L = 200, x0 = (img.width - L) / 2, y0 = (img.height - L) / 2;
        const d = c.getImageData(x0, y0, L, L).data;
        return {url, rgb: Array.from(d)};
      }, p);
      if (cortarGlb && !cortes) fallos.push('la prueba no llegó a cortar la descarga del .glb');
      return r;
    } finally {
      await pag.close().catch(() => {});
    }
  };
  // Cenital, zoom que deja la ISS (109 m) en ~600 px: el cuadro central de 200 px cae dentro de la estación.
  const cam = {centro: EN, zoom: 19.3, rumbo: 0, inclinacion: 0};
  const con = await foto(proyecto(cam, [u('iss', EN, 0)]), true);
  const sin = await foto(proyecto(cam, []));
  // Una sombra solo oscurece el fondo (mismo color × k, k ≤ 1); el modelo pone colores propios (blanco de los módulos,
  // dorado de los paneles) o aclara. Se cuentan los píxeles que una sombra no explica.
  let propios = 0;
  const n = con.rgb.length / 4;
  for (let i = 0; i < con.rgb.length; i += 4) {
    const s = [sin.rgb[i], sin.rgb[i + 1], sin.rgb[i + 2]], c = [con.rgb[i], con.rgb[i + 1], con.rgb[i + 2]];
    const k = c.map((x, j) => x / Math.max(1, s[j]));
    if (Math.max(...k) > 1.06 || Math.max(...k) - Math.min(...k) > 0.12) propios++;
  }
  const ok = propios / n > 0.15;
  console.log(`${ok ? '✓' : '✗'} píxeles del modelo (no explicables por una sombra) en el cuadro central: ${(100 * propios / n).toFixed(1)} % (> 15 %)`);
  if (!ok) fallos.push('en el centro solo hay sombra: el modelo de la ISS no se dibuja');
  // Captura de revisión: ISS y la pila Starship (123 m) junto a ella, en oblicua.
  const cap = await foto(proyecto({centro: [EN[0] + 0.0006, EN[1]], zoom: 18.2, rumbo: 20, inclinacion: 55},
    [u('iss', EN, 0, 30), u('starship-completo', [EN[0] + 0.0014, EN[1] + 0.0003], 1)]));
  writeFileSync(join(RAIZ, 'docs/img/estaciones-iss-mapa.jpg'), Buffer.from(cap.url.split(',')[1], 'base64'));
} finally {
  await nav?.close().catch(() => {});
  if (srv) try { process.kill(-srv.pid); } catch { /* ya cerrado */ }
  await vite?.close();
}
console.log(fallos.length ? `\n${fallos.length} FALLOS` : '\nISS visible en el mapa: todo bien.');
process.exit(fallos.length ? 1 : 0);
