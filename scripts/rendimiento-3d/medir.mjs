// Medida del coste del 3D: llamadas de dibujo, triángulos y milisegundos por fotograma en tres escenas de referencia y
// en cada pieza del catálogo. Arranca su propio Vite y un navegador (Chromium con SwiftShader en Linux; Edge o Chrome con
// la tarjeta gráfica en Windows y macOS) y escribe .tmp/rendimiento-3d/<etiqueta>.json.
//   · Escenas: Irán–Israel (scripts/catalogo-3d/iran-israel.16x9.json, ~20 piezas, cuatro planos), Florencia a z15 con
//     la ciudad 3D (teselas reales de OSM del banco scripts/ciudades-3d: si falta .tmp/florencia.json lo baja
//     scripts/ciudades-3d/florencia.mjs) y la misión de Starship (despegue de cerca y a escala de mapa). En cada una se
//     repinta el mismo fotograma varias veces (map.redraw() y lectura de un píxel para esperar a la GPU) y se cuentan las
//     llamadas a drawElements/drawArrays de WebGL (todas: MapLibre y las capas Three.js, éstas también aparte).
//   · Piezas: cada pieza del catálogo construida como en el mapa (scripts/rendimiento-3d/sonda.ts).
// Uso (desde la raíz):
//   npm run medir-3d                         → mide todo con la etiqueta «actual»
//   node scripts/rendimiento-3d/medir.mjs [--etiqueta antes] [--solo escenas|piezas] [--fotos]
//   node scripts/rendimiento-3d/medir.mjs --comparar antes despues   → tabla Markdown antes/después
//   npm run medir-3d -- --ab                 → en el mismo ordenador y la misma sesión: sin optimizar (?r3d=0, como
//                                              estaba) y optimizado; escribe «antes-ab» y «despues-ab» y los compara
// Variables: PUERTO_R3D (Vite, 5881), CHROMIUM o EE_NAVEGADOR (ruta del navegador), REPETIR (repintados por plano, 7).
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join, resolve} from 'node:path';
import {chromium} from 'playwright-core';

const RAIZ = resolve(import.meta.dirname, '../..');
const SALIDA = join(RAIZ, '.tmp', 'rendimiento-3d');
mkdirSync(SALIDA, {recursive: true});
const arg = (n, d) => {
  const i = process.argv.indexOf(n);
  return i >= 0 ? process.argv[i + 1] : d;
};
const REPETIR = Number(process.env.REPETIR ?? 7);

// ── Comparar dos medidas ─────────────────────────────────────────────────────────────
const comparar = (a, b) => {
  const A = JSON.parse(readFileSync(join(SALIDA, `${a}.json`), 'utf8'));
  const B = JSON.parse(readFileSync(join(SALIDA, `${b}.json`), 'utf8'));
  const pct = (x, y) => (x ? `${y - x > 0 ? '+' : ''}${Math.round(((y - x) / x) * 100)} %` : '');
  const f = (n) => (typeof n === 'number' ? n.toLocaleString('es-ES') : '—');
  console.log(`Navegador: ${A.tarjeta} → ${B.tarjeta}\n`);
  console.log('| Escena · plano | Llamadas (total) | Llamadas 3D | Triángulos (total) | Triángulos 3D | ms/fotograma |');
  console.log('|---|---|---|---|---|---|');
  for (const e of B.escenas ?? []) {
    const x = (A.escenas ?? []).find((y) => y.nombre === e.nombre);
    if (!x) continue;
    const c = (k) => `${f(x[k])} → ${f(e[k])} (${pct(x[k], e[k])})`;
    console.log(`| ${e.nombre} | ${c('llamadas')} | ${c('llamadas3d')} | ${c('triangulos')} | ${c('triangulos3d')} | ${c('ms')} |`);
  }
  if (A.piezas && B.piezas) {
    const sum = (P, k) => P.reduce((s, p) => s + (p[k] ?? 0), 0);
    const bajoDe = (p) => p.bajo ?? p;
    console.log('\n| Catálogo (todas las piezas) | Antes | Después |');
    console.log('|---|---|---|');
    console.log(`| Piezas medidas | ${A.piezas.length} | ${B.piezas.length} |`);
    console.log(`| Llamadas de dibujo (suma, detalle completo) | ${f(sum(A.piezas, 'llamadas'))} | ${f(sum(B.piezas, 'llamadas'))} |`);
    console.log(`| Triángulos (suma, detalle completo) | ${f(sum(A.piezas, 'triangulos'))} | ${f(sum(B.piezas, 'triangulos'))} |`);
    console.log(`| Triángulos (suma, detalle del mapa) | ${f(sum(A.piezas.map(bajoDe), 'triangulos'))} | ${f(sum(B.piezas.map(bajoDe), 'triangulos'))} |`);
    console.log(`| Llamadas (suma, detalle del mapa) | ${f(sum(A.piezas.map(bajoDe), 'llamadas'))} | ${f(sum(B.piezas.map(bajoDe), 'llamadas'))} |`);
    console.log(`| KB nuevos por cada copia (suma) | ${f(sum(A.piezas, 'kbNuevosCopia'))} | ${f(sum(B.piezas, 'kbNuevosCopia'))} |`);
    const mas = (P, k) => P.filter((p) => (p[k] ?? 0) > 30).length;
    console.log(`| Piezas con más de 30 llamadas | ${mas(A.piezas, 'llamadas')} | ${mas(B.piezas, 'llamadas')} |`);
    const pesadas = [...A.piezas].sort((p, q) => q.triangulos - p.triangulos).slice(0, 15);
    console.log('\n| Pieza | Llamadas antes → después | Triángulos antes → después (completo) | Detalle del mapa (después) |');
    console.log('|---|---|---|---|');
    for (const p of pesadas) {
      const q = B.piezas.find((x) => x.clave === p.clave);
      if (!q) continue;
      const bj = q.bajo ? `${f(q.bajo.llamadas)} llamadas · ${f(q.bajo.triangulos)} tri.` : 'igual';
      console.log(`| ${p.clave} | ${p.llamadas} → ${q.llamadas} | ${f(p.triangulos)} → ${f(q.triangulos)} | ${bj} |`);
    }
    const muchas = [...A.piezas].sort((p, q) => q.llamadas - p.llamadas).slice(0, 10);
    console.log('\n| Pieza (más llamadas antes) | Llamadas antes → después | Mallas antes → después |');
    console.log('|---|---|---|');
    for (const p of muchas) {
      const q = B.piezas.find((x) => x.clave === p.clave);
      if (q) console.log(`| ${p.clave} | ${p.llamadas} → ${q.llamadas} | ${p.mallas} → ${q.mallas} |`);
    }
  }
};
if (process.argv.includes('--comparar')) {
  const [a, b] = process.argv.slice(process.argv.indexOf('--comparar') + 1);
  comparar(a, b);
  process.exit(0);
}

let etiqueta = arg('--etiqueta', 'actual');
/** Parámetro de las páginas: con ?r3d=0 el 3D se construye sin optimizar (src/optimizar3d.ts, OPTIMIZAR_3D). */
let q = '';
const solo = arg('--solo', 'todo');
const fotos = process.argv.includes('--fotos');

// ── Navegador ───────────────────────────────────────────────────────────────────────
const abrirNavegador = async () => {
  const ruta = process.env.EE_NAVEGADOR ?? process.env.CHROMIUM;
  const comunes = ['--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--force_high_performance_gpu'];
  const intentos = [];
  if (ruta) intentos.push({executablePath: ruta, args: comunes});
  if (process.platform === 'win32') {
    // Con ventana fuera de la pantalla: sin ventana, el navegador puede caer al dibujo por software.
    const v = [...comunes, '--window-position=-32000,-32000', '--window-size=1280,800', '--use-angle=d3d11'];
    intentos.push({channel: 'msedge', headless: false, args: v}, {channel: 'chrome', headless: false, args: v});
  } else if (process.platform === 'darwin') {
    intentos.push({channel: 'chrome', headless: false, args: [...comunes, '--use-angle=metal', '--window-position=-32000,-32000']});
  } else {
    const sw = [...comunes, '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
    for (const p of ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome']) {
      if (existsSync(p)) intentos.push({executablePath: p, args: sw});
    }
    intentos.push({channel: 'chrome', args: sw});
  }
  let error;
  for (const o of intentos) {
    try {
      return await chromium.launch({timeout: 60000, ...o});
    } catch (e) {
      error = e;
    }
  }
  throw error ?? new Error('No encuentro navegador (CHROMIUM=/ruta/al/navegador)');
};

// Contador de llamadas de dibujo de WebGL: todas las del lienzo, y aparte las de cada capa a medida (Three.js).
const CONTADOR = () => {
  const c = {llamadas: 0, triangulos: 0, porCapa: {}};
  window.__r3d = c;
  window.__r3dCapa = null;
  const tri = (modo, n, inst = 1) => (modo === 4 ? n / 3 : modo === 5 || modo === 6 ? Math.max(0, n - 2) : 0) * inst;
  const anotar = (t) => {
    c.llamadas++;
    c.triangulos += t;
    const k = window.__r3dCapa;
    if (k) {
      const x = (c.porCapa[k] ??= {llamadas: 0, triangulos: 0});
      x.llamadas++;
      x.triangulos += t;
    }
  };
  for (const P of [window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype].filter(Boolean)) {
    const de = P.drawElements, da = P.drawArrays, dei = P.drawElementsInstanced, dai = P.drawArraysInstanced;
    P.drawElements = function (m, n, ...r) { anotar(tri(m, n)); return de.call(this, m, n, ...r); };
    P.drawArrays = function (m, f, n) { anotar(tri(m, n)); return da.call(this, m, f, n); };
    if (dei) P.drawElementsInstanced = function (m, n, t, o, k) { anotar(tri(m, n, k)); return dei.call(this, m, n, t, o, k); };
    if (dai) P.drawArraysInstanced = function (m, f, n, k) { anotar(tri(m, n, k)); return dai.call(this, m, f, n, k); };
  }
  /** Repinta el mapa `veces` veces y devuelve la mediana (ms) y lo que dibujó el último repintado. */
  window.__r3dMedirMapa = (map, veces) => {
    const capas = map.getLayersOrder().map((id) => map.getLayer(id)).filter((l) => l?.type === 'custom');
    const originales = [];
    for (const l of capas) {
      const impl = l.implementation;
      const r = impl.render;
      originales.push([impl, r]);
      impl.render = function (...a) {
        window.__r3dCapa = l.id;
        try { return r.apply(this, a); } finally { window.__r3dCapa = null; }
      };
    }
    const gl = map.painter?.context?.gl ?? map.getCanvas().getContext('webgl2');
    const px = new Uint8Array(4);
    const ms = [];
    let ultimo = null;
    for (let i = 0; i < veces; i++) {
      c.llamadas = 0;
      c.triangulos = 0;
      c.porCapa = {};
      const t0 = performance.now();
      map.redraw();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      ms.push(performance.now() - t0);
      ultimo = JSON.parse(JSON.stringify(c));
    }
    for (const [impl, r] of originales) impl.render = r;
    // El primer repintado puede compilar sombreadores: fuera.
    const o = ms.slice(1).sort((a, b) => a - b);
    const tres = Object.values(ultimo.porCapa).reduce((s, x) => ({llamadas: s.llamadas + x.llamadas, triangulos: s.triangulos + x.triangulos}),
      {llamadas: 0, triangulos: 0});
    return {ms: +o[Math.floor(o.length / 2)].toFixed(1), msMin: +o[0].toFixed(1), llamadas: ultimo.llamadas,
      triangulos: Math.round(ultimo.triangulos), llamadas3d: tres.llamadas, triangulos3d: Math.round(tres.triangulos),
      porCapa: ultimo.porCapa, ancho: gl.drawingBufferWidth, alto: gl.drawingBufferHeight};
  };
};

// ── Escenas ─────────────────────────────────────────────────────────────────────────
const STARBASE = [-97.157, 25.997];
/** Centro del plano que encuadra la plataforma o el vehículo de la misión (como scripts/starship-mision/capturar.mjs). */
const centroStarship = async (pag, p) => pag.evaluate(async ([p, origen]) => {
  const m = await import('/src/mision-starship.ts');
  const pos = m.posicionMision(origen, 97.6, p.t);
  const [lon, lat, alt] = p.sigue === 'pad' ? [origen[0], origen[1], p.hmira ?? 0] : pos[p.sigue];
  const mpp = (40075016 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** p.z);
  const fp = Math.max(1, Math.min(8, (80 * mpp / 2) / (123 * 35)));
  const h = (alt + (p.sigue === 'pad' ? 0 : (20 + 210) * 35 * fp / 1000)) * 1000;
  const D = 1.5 * 540 * mpp;
  const pr = (p.i * Math.PI) / 180;
  const b = (p.r * Math.PI) / 180;
  const f = h / Math.max(D * Math.cos(pr) - h, 1);
  const avance = (f / (1 + f)) * D * Math.sin(pr);
  return [lon + (Math.sin(b) * avance) / (111320 * Math.cos((lat * Math.PI) / 180)), lat + (Math.cos(b) * avance) / 110570];
}, [p, STARBASE]);

const PLANOS_STARSHIP = [
  {nombre: 'Starship · despegue de cerca', t: 6.2, sigue: 'pad', hmira: 7.5, z: 10.5, r: -25, i: 70},
  {nombre: 'Starship · Max-Q a escala de mapa', t: 9.6, sigue: 'nave', z: 8.6, r: -10, i: 55},
];
const PLANOS_IRAN = [3.2, 10.5, 16.5, 22.5];

const medirEditor = async (nav, base, resultados) => {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  pag.on('pageerror', (e) => console.log(`  [página] ${String(e).slice(0, 300)}`));
  await pag.addInitScript(CONTADOR);
  await pag.goto(`${base}/render.html${q ? `?${q}` : ''}`, {waitUntil: 'load', timeout: 300000});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 300000});
  const foto = async (proyecto, t, nombre) => {
    const t0 = Date.now();
    const png = await pag.evaluate(async ([p, t, veces]) => {
      const m = await import('/src/proyecto.ts');
      window.eeDiagnostico = (map) => { window.__r3dRes = window.__r3dMedirMapa(map, veces); };
      return window.eeFoto(m.normalizar(p), 960, t);
    }, [proyecto, t, REPETIR]);
    const r = await pag.evaluate(() => window.__r3dRes);
    const archivo = join(SALIDA, `${etiqueta}-${nombre.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.png`);
    writeFileSync(archivo, Buffer.from(png.split(',')[1], 'base64'));
    resultados.push({nombre, ...r, archivo});
    console.log(`  ${nombre}: ${r.llamadas} llamadas (${r.llamadas3d} 3D), ${r.triangulos.toLocaleString('es-ES')} tri. ` +
      `(${r.triangulos3d.toLocaleString('es-ES')} 3D), ${r.ms} ms/fotograma · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  };
  const iran = JSON.parse(readFileSync(join(RAIZ, 'scripts/catalogo-3d/iran-israel.16x9.json'), 'utf8'));
  for (const [k, t] of PLANOS_IRAN.entries()) await foto(iran, t, `Irán–Israel · plano ${k + 1} (${t} s)`);
  for (const p of PLANOS_STARSHIP) {
    const c = await centroStarship(pag, p);
    const proyecto = {nombre: 'Misión Starship', ancho: 1920, alto: 1080, fps: 30, duracion: 66, estilo: 'atlas', opciones: {desenfoque: 0},
      camara: [{t: 0, centro: c, zoom: p.z, rumbo: p.r, inclinacion: p.i}],
      elementos: [{tipo: 'lanzamiento', modelo: 'starship', origen: STARBASE, desde: 0}]};
    await foto(proyecto, p.t, p.nombre);
  }
  await pag.close();
};

const medirFlorencia = async (nav, base, resultados) => {
  if (!existsSync(join(RAIZ, '.tmp', 'florencia.json'))) {
    console.log('  (bajando las teselas de Florencia: scripts/ciudades-3d/florencia.mjs)');
    spawnSync(process.execPath, ['scripts/ciudades-3d/florencia.mjs'], {cwd: RAIZ, stdio: 'inherit'});
  }
  for (const [nombre, vista] of [['Florencia z15 · ciudad 3D', 'florencia'], ['Florencia z16,5 · de cerca', 'florencia-cerca']]) {
    const pag = await nav.newPage({viewport: {width: 1920, height: 1080}});
    pag.on('pageerror', (e) => console.log(`  [página] ${String(e).slice(0, 300)}`));
    await pag.addInitScript(CONTADOR);
    const t0 = Date.now();
    await pag.goto(`${base}/scripts/ciudades-3d/index.html?ciudad=florencia&vista=${vista}&rotulo=0${q ? `&${q}` : ''}`, {waitUntil: 'commit', timeout: 600000});
    await pag.waitForFunction(() => window.listo === true, null, {timeout: 900000, polling: 500});
    const r = await pag.evaluate((veces) => {
      const res = window.__r3dMedirMapa(window.mapa, veces);
      return {...res, edificios: window.informe?.edificios3d};
    }, REPETIR);
    const archivo = join(SALIDA, `${etiqueta}-${vista}.png`);
    await pag.screenshot({path: archivo});
    resultados.push({nombre, ...r, archivo});
    console.log(`  ${nombre}: ${r.llamadas} llamadas (${r.llamadas3d} 3D), ${r.triangulos.toLocaleString('es-ES')} tri. ` +
      `(${r.triangulos3d.toLocaleString('es-ES')} 3D; edificios ${r.edificios?.triangulos?.toLocaleString('es-ES')}), ${r.ms} ms/fotograma · ` +
      `${((Date.now() - t0) / 1000).toFixed(0)} s`);
    await pag.close();
  }
};

const medirPiezas = async (nav, base) => {
  const pag = await nav.newPage({viewport: {width: 800, height: 600}});
  pag.on('pageerror', (e) => console.log(`  [página] ${String(e).slice(0, 300)}`));
  await pag.goto(`${base}/scripts/rendimiento-3d/index.html${q ? `?${q}` : ''}`, {waitUntil: 'load', timeout: 300000});
  await pag.waitForFunction(() => window.r3dListo === true, null, {timeout: 300000});
  const claves = await pag.evaluate(() => window.r3dClaves());
  const piezas = [];
  for (const k of claves) piezas.push(await pag.evaluate((k) => window.r3dMedir(k), k));
  const pesadas = [...piezas].sort((a, b) => b.triangulos - a.triangulos).slice(0, 8);
  console.log(`  ${piezas.length} piezas · ${piezas.reduce((s, p) => s + p.llamadas, 0)} llamadas y ` +
    `${piezas.reduce((s, p) => s + p.triangulos, 0).toLocaleString('es-ES')} triángulos en total`);
  for (const p of pesadas) console.log(`    ${p.clave}: ${p.llamadas} llamadas, ${p.triangulos.toLocaleString('es-ES')} tri.` +
    (p.bajo ? ` → lejos ${p.bajo.llamadas} llamadas, ${p.bajo.triangulos.toLocaleString('es-ES')} tri.` : ''));
  if (fotos) {
    // Hoja de primeros planos (detalle completo) y otra al tamaño del mapa (completo | lejano) de las más pesadas.
    const claves12 = pesadas.slice(0, 8).map((p) => p.clave);
    const cerca = await pag.evaluate((c) => window.r3dFotos(c.map((clave) => ({clave})), 480, 320, 4), claves12);
    writeFileSync(join(SALIDA, `${etiqueta}-piezas-cerca.png`), Buffer.from(cerca.split(',')[1], 'base64'));
    const celdas = claves12.flatMap((clave) => [{clave, px: 150}, {clave, px: 150, bajo: true}]);
    const mapa = await pag.evaluate((c) => window.r3dFotos(c, 240, 160, 4), celdas);
    writeFileSync(join(SALIDA, `${etiqueta}-piezas-mapa.png`), Buffer.from(mapa.split(',')[1], 'base64'));
  }
  await pag.close();
  return piezas;
};

// ── Principal ───────────────────────────────────────────────────────────────────────
const {createServer} = await import('vite');
const puerto = Number(process.env.PUERTO_R3D ?? 5881);
const servidor = await createServer({root: RAIZ, configFile: resolve(RAIZ, 'vite.config.ts'), server: {port: puerto, strictPort: true},
  logLevel: 'error'});
await servidor.listen();
const base = `http://127.0.0.1:${puerto}`;
const nav = await abrirNavegador();
const ab = process.argv.includes('--ab');
const pasadas = ab ? [['antes-ab', 'r3d=0'], ['despues-ab', '']] : [[etiqueta, process.argv.includes('--sin-optimizar') ? 'r3d=0' : '']];
try {
  for (const [et, consulta] of pasadas) {
    etiqueta = et;
    q = consulta;
    const salida = {etiqueta, optimizado: !q, fecha: new Date().toISOString(), plataforma: process.platform};
    const p0 = await nav.newPage();
    salida.tarjeta = await p0.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const e = gl?.getExtension('WEBGL_debug_renderer_info');
      return gl ? String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : 'sin WebGL';
    });
    await p0.close();
    console.log(`\n${etiqueta}${q ? ' (sin optimizar, ?r3d=0)' : ''} · navegador: ${salida.tarjeta}`);
    if (solo === 'todo' || solo === 'escenas') {
      salida.escenas = [];
      console.log('Escenas:');
      await medirEditor(nav, base, salida.escenas);
      await medirFlorencia(nav, base, salida.escenas);
    }
    if (solo === 'todo' || solo === 'piezas') {
      console.log('Piezas del catálogo:');
      salida.piezas = await medirPiezas(nav, base);
    }
    // Si ya había una medida con esta etiqueta, se conserva la parte que no se ha vuelto a medir.
    const archivo = join(SALIDA, `${etiqueta}.json`);
    const previo = existsSync(archivo) ? JSON.parse(readFileSync(archivo, 'utf8')) : {};
    writeFileSync(archivo, JSON.stringify({...previo, ...salida}, null, 1));
    console.log(`→ ${archivo}`);
  }
} finally {
  await nav.close();
  await servidor.close();
}
if (ab) {
  console.log('');
  comparar('antes-ab', 'despues-ab');
}
