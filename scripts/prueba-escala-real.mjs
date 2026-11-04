// Prueba de la escala real de las piezas 3D (docs/ESCALA-REAL.md). En el mapa de verdad (render.html, fotogramas reales
// con la capa 3D), cada pieza del catálogo puesta como unidad mide lo que su ficha:
//   · la medida que manda la escala (el largo; la mayor en piezas sin morro) a ±2 %, y los ejes que se corrigen contra
//     la ficha (envergadura de aviones, manga de buques) también a ±2 %. Se mide la caja del cuerpo de la pieza tal como
//     está en el mapa (escala de su raíz ÷ metros de Mercator en su latitud), a 26° N (Starbase) y a 60° N (Helsinki);
//   · comparaciones de escala: portaaviones Ford (337 m) frente a un F-35 (15,7 m), pila Starship (123,1 m) frente a su
//     torre (146 m) y un carro M1 Abrams (9,77 m), en la misma escena;
//   · lo que a ese zoom no llega a unos píxeles se ve como marcador plano, no agrandado (a zoom 5: todas);
//   · por defecto no hay exageración: el modo «destacado, no a escala» solo con opciones.piezasNoAEscala.
// Uso: node scripts/prueba-escala-real.mjs [puerto]   (usa dist/ si existe; si no, Vite de desarrollo)
import {existsSync, readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright-core';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = Number(process.argv[2] ?? 8601);
const TOL = 0.02;
const piezas = JSON.parse(readFileSync(join(RAIZ, 'servidor', 'catalogo3d.json'), 'utf8')).piezas;
const fallos = [];

let srv = null, vite = null;
if (existsSync(join(RAIZ, 'dist', 'render.html'))) {
  srv = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {cwd: RAIZ, stdio: 'ignore', detached: true});
} else {
  const {createServer} = await import('vite');
  vite = await createServer({root: RAIZ, logLevel: 'error', server: {host: '127.0.0.1', port: PUERTO, strictPort: true, hmr: false, watch: null}});
  await vite.listen();
}
const BASE = `http://127.0.0.1:${PUERTO}`;
const cerrar = async () => {
  await nav?.close().catch(() => {});
  if (srv) try { process.kill(-srv.pid); } catch {}
  await vite?.close();
};
let nav;
const proyecto = (centro, zoom, elementos, opciones = {}) => ({version: 1, id: 'escala', nombre: 'Escala real', ancho: 1280, alto: 720, fps: 30,
  duracion: 2, estilo: 'atlas', esquema: 2, opciones: {relieve: false, modelos3d: true, ciudades: false, mares: true, idioma: 'es',
    etiquetasPaises: false, ...opciones}, camara: [{id: 'a', t: 0, centro, zoom, rumbo: 0, inclinacion: 0, curva: 'suave'}], elementos});
const unidad = (clave, en, i) => ({id: `u${i}`, tipo: 'pin', nombre: clave, en, texto: '', color: '#C74227', estilo: 'ficha', etiqueta: 'ninguna',
  forma: 'unidad', icono: clave, rumbo: 0, desde: 0, hasta: null, fundido: 0});
/** Rejilla de piezas alrededor de (lon, lat) con paso en metros; devuelve los elementos y el zoom que la encuadra. */
const rejilla = (claves, lon, lat, paso) => {
  const n = Math.ceil(Math.sqrt(claves.length));
  const el = claves.map((c, i) => {
    const [x, y] = [(i % n - (n - 1) / 2) * paso, (Math.floor(i / n) - (n - 1) / 2) * paso];
    return unidad(c, [lon + x / (111320 * Math.cos((lat * Math.PI) / 180)), lat + y / 111320], i);
  });
  const mpp = (n * paso) / 560; // la rejilla en ~560 px CSS del fotograma de 640
  const zoom = Math.min(22, Math.log2((78271.517 * Math.cos((lat * Math.PI) / 180)) / mpp));
  return {el, zoom};
};

try {
  for (let i = 0; i < 120 && !(await fetch(`${BASE}/render.html`).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
  const exe = ['/opt/pw-browsers/chromium', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  // Página nueva por fotograma: con decenas de piezas pesadas por tanda, swiftshader se quedaba sin memoria.
  const foto = async (p) => {
    const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
    try {
      await pag.routeWebSocket(/.*/, () => {});
      pag.on('pageerror', (e) => console.log(`  [página] ${String(e).slice(0, 200)}`));
      await pag.goto(`${BASE}/render.html`, {waitUntil: 'load'});
      await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 240000});
      return await pag.evaluate(async (p) => {
        await window.eeFoto(p, 640, 1);
        return window.eeEscalaPiezas();
      }, p);
    } finally {
      await pag.close().catch(() => {});
    }
  };

  // 1. Todo el catálogo, por tandas de tamaño parecido, a 26° N y a 60° N.
  const conModelo = piezas.filter((p) => p.metros).sort((a, b) => Math.max(...a.metros) - Math.max(...b.metros));
  const sinMetros = piezas.filter((p) => !p.metros).map((p) => p.clave);
  if (sinMetros.length) fallos.push(`piezas sin medidas en su ficha (no se pueden poner a escala real): ${sinMetros.join(', ')}`);
  const medidas = new Map();
  const TANDA = 24;
  for (let i = 0, t = 0; i < conModelo.length; i += TANDA, t++) {
    const tanda = conModelo.slice(i, i + TANDA);
    const lat = t % 2 ? 60.17 : 25.997;
    const paso = 1.5 * Math.max(...tanda.map((p) => Math.max(...p.metros)));
    const {el, zoom} = rejilla(tanda.map((p) => p.clave), t % 2 ? 24.94 : -97.157, lat, paso);
    process.stdout.write(`  tanda ${t + 1}: ${tanda[0].clave}…${tanda[tanda.length - 1].clave}\n`);
    for (const m of await foto(proyecto([t % 2 ? 24.94 : -97.157, lat], zoom, el))) medidas.set(m.modelo, m);
  }
  let comprobadas = 0, ejes = 0;
  const reglaEjes = (p) => {
    // Misma política que src/escala-real.ts (ejesComparables y la medida que manda).
    const morro = ['blindado', 'lanzador', 'defensa', 'misil', 'buque', 'submarino', 'avion', 'helicoptero', 'dron', 'locomotora', 'vagon', 'coche', 'mercante'].includes(p.tipo);
    const historica = Boolean(p.epoca) && !p.fuente;
    const ancho = ['avion', 'dron', 'buque', 'mercante'].includes(p.tipo) && p.clave !== 'dron' && !historica
      && !['enjambre-irgc', 'tu-160', 'f-14-irn'].includes(p.clave);
    return {morro, ancho};
  };
  for (const p of conModelo) {
    const m = medidas.get(p.clave);
    if (!m) {
      fallos.push(`${p.clave}: no salió en el mapa a escala real`);
      continue;
    }
    const {morro, ancho} = reglaEjes(p);
    const F = morro ? p.metros : [Math.max(p.metros[0], p.metros[1]), Math.min(p.metros[0], p.metros[1]), p.metros[2]];
    const i0 = morro ? 0 : F.indexOf(Math.max(...F));
    const err = (i) => m.mapa[i] / F[i] - 1;
    comprobadas++;
    if (Math.abs(err(i0)) > TOL) fallos.push(`${p.clave}: ${['largo', 'ancho', 'alto'][i0]} en el mapa ${m.mapa[i0].toFixed(2)} m, ficha ${F[i0]} m (${(err(i0) * 100).toFixed(1)} %)`);
    if (ancho) {
      ejes++;
      if (Math.abs(err(1)) > TOL) fallos.push(`${p.clave}: ancho en el mapa ${m.mapa[1].toFixed(2)} m, ficha ${F[1]} m (${(err(1) * 100).toFixed(1)} %)`);
    }
  }

  // 2. Comparaciones en una misma escena (Starbase): Ford frente a F-35, pila Starship frente a su torre, M1 Abrams.
  const juntos = ['ford', 'f-35', 'starship-completo', 'torre-lanzamiento', 'm1-abrams'];
  const {el} = rejilla(juntos, -97.157, 25.997, 400);
  const escena = new Map((await foto(proyecto([-97.157, 25.997], 16, el))).map((m) => [m.modelo, m]));
  const razon = (a, b, ia, ib, real, nombre) => {
    const A = escena.get(a), B = escena.get(b);
    if (!A || !B) return fallos.push(`comparación ${nombre}: falta ${!A ? a : b} en la escena`);
    const r = A.mapa[ia] / B.mapa[ib];
    if (Math.abs(r / real - 1) > TOL) fallos.push(`comparación ${nombre}: ${r.toFixed(3)} en el mapa, ${real.toFixed(3)} en la realidad`);
    return console.log(`  ${nombre}: ${r.toFixed(3)} (real ${real.toFixed(3)})`);
  };
  razon('ford', 'f-35', 0, 0, 337 / 15.7, 'Ford / F-35 (largo)');
  razon('starship-completo', 'torre-lanzamiento', 2, 2, 123.1 / 146, 'Starship / torre (alto)');
  razon('ford', 'm1-abrams', 0, 0, 337 / 9.77, 'Ford / M1 Abrams (largo)');

  // 3. A zoom 5 nada se agranda: todas las piezas van como marcador y miden lo mismo.
  const lejos = await foto(proyecto([-97.157, 25.997], 5, el));
  if (!lejos.length || lejos.some((m) => !m.marcador)) fallos.push(`a zoom 5 esperaba solo marcadores: ${lejos.filter((m) => !m.marcador).map((m) => m.modelo).join(', ') || 'no hay piezas'}`);
  for (const m of lejos) if (Math.abs(m.mapa[0] / escena.get(m.modelo).mapa[0] - 1) > 1e-6) fallos.push(`${m.modelo}: cambia de tamaño con el zoom`);

  // 4. Modo «destacado, no a escala»: solo si se pide; entonces no hay piezas a escala real.
  const destacado = await foto(proyecto([-97.157, 25.997], 16, el, {piezasNoAEscala: true}));
  if (destacado.length) fallos.push(`con piezasNoAEscala las piezas siguen a escala real (${destacado.length})`);
  console.log(`  ${comprobadas} piezas medidas en el mapa (${ejes} con su ancho), ${medidas.size} en el registro`);
} catch (e) {
  fallos.push(`la prueba no terminó: ${String(e?.message ?? e).split('\n')[0]}`);
}
await cerrar();
if (fallos.length) {
  console.log(`✗ Escala real: ${fallos.length} fallos\n  ${fallos.slice(0, 60).join('\n  ')}`);
  process.exit(1);
}
console.log('✓ Escala real: todas las piezas miden en el mapa lo que su ficha (±2 %) y las comparaciones cuadran');
