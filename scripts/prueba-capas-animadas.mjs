// Capas animadas (src/anim-capas.ts, src/tematicas.ts): entrada de líneas y puntos al estilo documental.
// 1) Lógica pura en Node: presets, curvas, puestos por año/largo, progreso de pieza, salto de punto.
// 2) Render real (render.html, el mismo motor que el editor y el vídeo) de tres casos en 16:9 y 9:16:
//    ferrocarriles 1830–1914 (crecimiento por año), cable telegráfico de 1866 (trazo) y ARPANET 1969–1977 (enlaces por
//    año + pulso de nodos). Comprueba que el progreso es 0 al empezar y 1 al acabar, que el mismo fotograma sale igual
//    dos veces (mismo hash, en el mismo mapa y en uno nuevo) y que a mitad la imagen no es ni la del principio ni la del final.
// Uso: node scripts/prueba-capas-animadas.mjs [puerto] [carpeta-de-fotogramas] [--clip]   (necesita `npm run build`)
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const PUERTO = Number(args[0] ?? 7741);
const SALIDA = args[1];
const CLIP = process.argv.includes('--clip');
if (SALIDA) mkdirSync(SALIDA, {recursive: true});
const fallos = [];

// ── 1. Lógica pura ──
const A = await import('../src/anim-capas.ts');
const n = A.normalizarAnim({preset: 'crecimiento'});
if (n.orden !== 'anio' || !n.brillo || n.duracion !== 8) fallos.push(`preset crecimiento: ${JSON.stringify(n)}`);
if (A.normalizarAnim(null) !== null) fallos.push('normalizarAnim(null) debería ser null');
if (A.normalizarAnim({preset: 'raro', escalonado: 7}).escalonado !== 1) fallos.push('escalonado no se acota a 1');
for (const c of ['lineal', 'suave', 'entrada', 'salida']) if (A.curvar(0, c) !== 0 || A.curvar(1, c) !== 1) fallos.push(`curva ${c}: extremos`);
const pz = A.puestos({orden: 'anio'}, [1830, 1914, 1872], [1, 1, 1], [0, 0, 0]);
if (pz.r[0] !== 0 || pz.r[1] !== 1 || pz.y0 !== 1830) fallos.push(`puestos por año: ${JSON.stringify(pz)}`);
const pl = A.puestos({orden: 'largo'}, [], [5, 50, 20], [0, 0, 0]);
if (pl.r.join() !== '1,0,0.5') fallos.push(`puestos por largo: ${pl.r}`);
const [a0, a1] = A.tramoPieza(1, A.ventanaDe({escalonado: 0.9}));
if (Math.abs(a1 - 1) > 1e-6 || A.progresoPieza(0, a0, a1) !== 0 || A.progresoPieza(1, a0, a1) !== 1) fallos.push('tramoPieza/progresoPieza');
if (A.saltoPunto(0) !== 0 || A.saltoPunto(1) !== 1 || !(A.saltoPunto(0.6) > 1.2)) fallos.push('saltoPunto');
if (A.anioAnim(1, 0.1, 1830, 1914) !== 1914 || A.anioAnim(0, 0.1, 1830, 1914) !== 1830) fallos.push('anioAnim');

// La copia JS de los presets del servidor (herramienta MCP animar_capa) dice lo mismo que src/anim-capas.ts.
const {PRESETS_ANIM_CAPA} = await import('../servidor/mcp.mjs');
if (JSON.stringify(PRESETS_ANIM_CAPA) !== JSON.stringify(A.PRESETS_ANIM)) fallos.push('servidor/mcp.mjs PRESETS_ANIM_CAPA ≠ src/anim-capas.ts PRESETS_ANIM');

// ── 2. Render ──
const INICIO = 0.5;
const DURA = 4;
const anim = (preset, extra = {}) => ({preset, inicio: INICIO, duracion: DURA, ...extra});
const capa = (id, capaId, animacion, extra = {}) => ({id, tipo: 'capa', nombre: capaId, capa: capaId, color: '', opacidad: 1, revela: 0,
  direccion: 90, estilo: {}, desde: 0, hasta: null, fundido: 0, animacion, ...extra});
const toma = (centro, zoom) => [{id: 'k0', t: 0, centro, zoom, rumbo: 0, inclinacion: 0, curva: 'suave', vuelo: false}];
const SOLO = process.env.CASO;
const CASOS = [
  {nombre: 'ferrocarriles-1830-1914', camara: [[6, 50], 4.3], vertical: [[4, 50], 3.4], extra: {anioFerro: {anio: 1914}}, elementos: [
    ...['ferro-gb-troncales', 'ferro-gb-1851', 'ferro-abierta-alemania', 'ferro-abierta-francia'].map((c, i) =>
      capa(`fe${i}`, c, anim('crecimiento', {anioDesde: 1830, anioHasta: 1914}))),
  ]},
  {nombre: 'cable-1866', camara: [[-30, 50], 2.7], vertical: [[-35, 48], 1.5], extra: {anioInternet: {anio: 1866}}, elementos: [
    capa('cb', 'inet-telegrafo', anim('trazo', {brillo: true})),
  ]},
  {nombre: 'arpanet-1969-1977', camara: [[-97, 39], 3.4], vertical: [[-96, 38], 2.1], extra: {anioInternet: {anio: 1977}}, elementos: [
    capa('ae', 'inet-arpanet-enlaces', anim('crecimiento', {anioDesde: 1969, anioHasta: 1977})),
    capa('an', 'inet-arpanet', anim('pulso', {orden: 'anio', anioDesde: 1969, anioHasta: 1977}), {estilo: {rotulos: 0}}),
  ]},
];
const FORMATOS = [['16x9', 1920, 1080, 960], ['9x16', 1080, 1920, 540]];

const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const salir = (c) => { try { process.kill(-servidor.pid); } catch {} process.exit(c); };
let nav;
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const ctx = await nav.newContext({viewport: {width: 1280, height: 800}});
  // Proyecto base: el nuevo del editor (normalizado, con todas sus opciones).
  const ed = await ctx.newPage();
  await ed.routeWebSocket(/.*/, () => {});
  await ed.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
  await ed.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
  const base = await ed.evaluate(() => window.eeProyecto());
  await ed.close();
  const rp = await ctx.newPage();
  await rp.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await rp.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});
  await rp.evaluate(() => { window.eeTextosReel = () => ({...window.eeAnimCapas()}); });
  const hash = (url) => createHash('sha256').update(url).digest('hex').slice(0, 16);
  for (const caso of CASOS.filter((c) => !SOLO || c.nombre.startsWith(SOLO))) for (const [fmt, ancho, alto, css] of FORMATOS) {
    // Sin rótulos de país ni ciudades: se colocan mirando el fotograma anterior (esquivan leyenda y textos, regla 16) y eso
    // no es de la capa; aquí se mide solo la animación.
    const p = {...structuredClone(base), nombre: caso.nombre, ancho, alto, duracion: 6, fuente: base.fuente, ...caso.extra,
      opciones: {...base.opciones, ciudades: false, etiquetasPaises: false},
      camara: toma(...(fmt === '9x16' ? caso.vertical : caso.camara)), elementos: caso.elementos};
    // Como en el vídeo, cada fotograma va precedido del anterior (1/30 s): la leyenda mira el cuadro previo (un fotograma de retraso).
    const MITAD = INICIO + DURA * 0.5;
    const tiempos = [INICIO, MITAD - 1 / 30, MITAD, MITAD, INICIO + DURA, INICIO + DURA + 1];
    const r = await rp.evaluate(([p, css, ts]) => window.eeFotos(p, css, ts), [p, css, tiempos]);
    const [ini, , mitad, mitad2, fin] = r;
    const como = `${caso.nombre} ${fmt}`;
    for (const e of caso.elementos) {
      if (ini.cajas[e.id] !== 0) fallos.push(`${como}: progreso de ${e.id} al empezar = ${ini.cajas[e.id]}`);
      if (fin.cajas[e.id] !== 1) fallos.push(`${como}: progreso de ${e.id} al acabar = ${fin.cajas[e.id]}`);
    }
    if (SALIDA && hash(mitad.url) !== hash(mitad2.url)) for (const [k, x] of [['a', mitad], ['b', mitad2]]) writeFileSync(`${SALIDA}/dif-${caso.nombre}-${fmt}-${k}.jpg`, Buffer.from(x.url.split(',')[1], 'base64'));
    if (hash(mitad.url) !== hash(mitad2.url)) fallos.push(`${como}: el fotograma de la mitad sale distinto dos veces en el mismo mapa`);
    if (hash(mitad.url) === hash(ini.url) || hash(mitad.url) === hash(fin.url)) fallos.push(`${como}: a la mitad la imagen no cambia`);
    // Mapa nuevo: el mismo segundo da la misma imagen (vista previa = vídeo).
    // Mapa nuevo con la misma secuencia hasta la mitad (como el vídeo, que va de cuadro en cuadro: la leyenda de una capa
    // depende de lo pintado antes, regla 2). La parte del mapa no depende de nada previo; el resultado debe ser idéntico.
    const otra = (await rp.evaluate(([p, css, ts]) => window.eeFotos(p, css, ts), [p, css, tiempos.slice(0, 3)])).slice(2);
    if (SALIDA && hash(otra[0].url) !== hash(mitad.url)) writeFileSync(`${SALIDA}/dif-${caso.nombre}-${fmt}-nuevo.jpg`, Buffer.from(otra[0].url.split(',')[1], 'base64'));
    if (hash(otra[0].url) !== hash(mitad.url)) fallos.push(`${como}: la mitad en un mapa nuevo sale distinta`);
    console.log(`${como}: ${r.map((x) => hash(x.url).slice(0, 6)).join(' ')} · progreso ${JSON.stringify(mitad.cajas)}`);
    if (SALIDA) for (const [i, x] of r.entries()) if (i !== 1 && i !== 3) writeFileSync(`${SALIDA}/${caso.nombre}-${fmt}-t${x.t.toFixed(1)}.jpg`, Buffer.from(x.url.split(',')[1], 'base64'));
    if (SALIDA && CLIP) {
      // Clip corto: 8 fps del principio al final (el usuario hace los vídeos finales con su GPU; esto es para mirarlos).
      const ts = Array.from({length: Math.round((DURA + 1.5) * 8)}, (_, k) => +(INICIO - 0.25 + k / 8).toFixed(3));
      const cl = await rp.evaluate(([p, css, ts]) => window.eeFotos(p, css, ts), [p, css, ts]);
      mkdirSync(`${SALIDA}/clip-${caso.nombre}-${fmt}`, {recursive: true});
      cl.forEach((x, k) => writeFileSync(`${SALIDA}/clip-${caso.nombre}-${fmt}/${String(k).padStart(3, '0')}.jpg`, Buffer.from(x.url.split(',')[1], 'base64')));
    }
  }
} catch (e) {
  fallos.push(`error: ${e?.stack ?? e}`);
} finally {
  await nav?.close();
}
if (fallos.length) {
  console.log(`FALLOS (${fallos.length}):\n- ${fallos.join('\n- ')}`);
  salir(1);
}
console.log('Capas animadas: TODO BIEN');
salir(0);
