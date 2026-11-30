// Agua viva del estilo «Hiperreal» (src/agua-viva.ts, docs/MAPA-HIPERREAL.md paso 2), con el motor real (render.html):
// 1) Determinismo: el mismo fotograma da los mismos píxeles dos veces en el mismo mapa y en un mapa nuevo; y el agua
//    se mueve (t y t + 1 s dan imágenes distintas de cerca).
// 2) Rendimiento en SwiftShader: tiempo medio por fotograma del hiperreal frente al estilo 'tierra' (el mar de antes, en
//    terrazas) con la misma cámara: no puede pasar del doble.
// 3) Datos: las teselas GEBCO existen (si no, el estilo cae al mar de la imagen: aviso y la prueba de píxeles se salta).
// Con carpeta de salida guarda capturas antes/después (16:9 y 9:16) de la costa mediterránea, Ormuz y Taiwán, y con
// --clip un clip de 3 s a 30 fps por caso (fotogramas .jpg; ffmpeg los une si está instalado).
// Uso: node scripts/prueba-agua-viva.mjs [puerto] [carpeta] [--clip]   (necesita `npm run build`)
import {spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';
import {rutaDatosGrandes} from '../servidor/datos-grandes.mjs';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const PUERTO = Number(args[0] ?? 7761);
const SALIDA = args[1];
const CLIP = process.argv.includes('--clip');
if (SALIDA) mkdirSync(SALIDA, {recursive: true});
const fallos = [];
const avisos = [];

// La carpeta de los datos grandes por la MISMA búsqueda que el servidor (servidor/datos-grandes.mjs: $EE_DATOS_GRANDES, si no
// <repo>/datos-grandes, si no /tmp/claude-0/datos-grandes). Antes se miraba solo `datos-grandes` relativo al directorio de
// trabajo: en un worktree sin ese enlace (fusión 29) salía «faltan las teselas GEBCO» con ellas en /tmp/claude-0 y servidas
// por el propio vite preview, y se saltaba la comprobación de que el agua se mueve.
const GEBCO = join(rutaDatosGrandes('gebco'), 'gebco', '7', '83', '54.png');
const hayGebco = existsSync(GEBCO);
if (!hayGebco) avisos.push(`faltan las teselas GEBCO (${GEBCO}): python3 scripts/preparar-gebco.py <GEBCO_2025.nc>`);

const toma = (centro, zoom, inclinacion = 0, rumbo = 0) =>
  [{id: 'k0', t: 0, centro, zoom, rumbo, inclinacion, curva: 'suave', vuelo: false}];
const CASOS = [
  {nombre: 'mediterraneo', h: [[15.35, 38.15], 7.2, 45, -10], v: [[15.45, 38.1], 6.9, 45, -10]},
  {nombre: 'ormuz', h: [[56.35, 26.35], 7.4, 40, 20], v: [[56.4, 26.3], 7.0, 40, 20]},
  {nombre: 'taiwan', h: [[119.9, 24.0], 6.6, 40, 0], v: [[120.1, 24.0], 6.2, 40, 0]},
];
const FORMATOS = [['16x9', 1920, 1080, 960], ['9x16', 1080, 1920, 540]];
const hash = (url) => createHash('sha256').update(url).digest('hex').slice(0, 16);
const guardar = (ruta, url) => writeFileSync(ruta, Buffer.from(url.split(',')[1], 'base64'));

const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const salir = (c) => { try { process.kill(-servidor.pid); } catch {} process.exit(c); };
let nav;
try {
  // Hasta 2 min: con la puerta cargada (carga 9 en 4 CPU) `npx vite preview` tardó más de 30 s y el fetch siguiente
  // daba «fetch failed» sin decir por qué (12-11).
  let listo = false;
  for (let i = 0; i < 240 && !listo; i++) {
    listo = await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false);
    if (!listo) await new Promise((r) => setTimeout(r, 500));
  }
  if (!listo) throw new Error(`vite preview no respondió en 2 min en el puerto ${PUERTO}`);
  // Teselas: una de mar responde PNG y una que no existe, 204 (tesela vacía, sin error en el mapa).
  const vacia = await fetch(`http://127.0.0.1:${PUERTO}/gebco/9/0/0.png`);
  if (vacia.status !== 204) fallos.push(`/gebco/ sin tesela debería dar 204 y da ${vacia.status}`);
  if (hayGebco) {
    const r = await fetch(`http://127.0.0.1:${PUERTO}/gebco/7/83/54.png`);
    if (!r.ok || r.headers.get('content-type') !== 'image/png') fallos.push(`/gebco/7/83/54.png no se sirve (${r.status})`);
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const ctx = await nav.newContext({viewport: {width: 1280, height: 800}});
  const ed = await ctx.newPage();
  await ed.routeWebSocket(/.*/, () => {});
  await ed.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
  await ed.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
  const base = await ed.evaluate(() => window.eeProyecto());
  await ed.close();
  const rp = await ctx.newPage();
  const errores = [];
  rp.on('pageerror', (e) => errores.push(String(e)));
  rp.on('console', (m) => { if (m.type() === 'error' && /agua-viva/.test(m.text())) errores.push(m.text()); });
  await rp.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await rp.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});
  const proyecto = (estilo, ancho, alto, cam, idioma = process.env.IDIOMA || 'es') => ({...structuredClone(base), nombre: `agua-${estilo}`, estilo, preset: null,
    ancho, alto, duracion: 6, elementos: [],
    fuente: estilo === 'hiperreal' ? 'Natural Earth · NASA Blue Marble · GEBCO_2025 Grid' : base.fuente,
    opciones: {...base.opciones, idioma, ciudades: false, etiquetasPaises: true}, camara: toma(...cam)});
  const fotos = (p, css, ts) => rp.evaluate(([p, css, ts]) => window.eeFotos(p, css, ts), [p, css, ts]);

  // ── 1. Determinismo ──
  const [, , , css16] = FORMATOS[0];
  const pd = proyecto('hiperreal', 1920, 1080, CASOS[1].h);
  const r1 = await fotos(pd, css16, [2, 2, 3]);
  if (hash(r1[0].url) !== hash(r1[1].url)) fallos.push('el mismo fotograma (t = 2 s) sale distinto dos veces en el mismo mapa');
  const r2 = await fotos(pd, css16, [2]);
  if (hash(r2[0].url) !== hash(r1[0].url)) fallos.push('el mismo fotograma (t = 2 s) sale distinto en un mapa nuevo');
  if (hayGebco && hash(r1[2].url) === hash(r1[0].url)) fallos.push('el agua no se mueve: t = 2 s y t = 3 s dan la misma imagen');
  console.log(`Determinismo: ${hash(r1[0].url).slice(0, 8)} = ${hash(r1[1].url).slice(0, 8)} = ${hash(r2[0].url).slice(0, 8)}; t+1 ${hash(r1[2].url).slice(0, 8)}`);

  // ── 2. Rendimiento (SwiftShader): media de 6 fotogramas seguidos, tras uno de calentamiento ──
  const medir = async (estilo) => {
    const p = proyecto(estilo, 1920, 1080, CASOS[0].h);
    await fotos(p, css16, [0]);
    const ts = Array.from({length: 6}, (_, k) => 1 + k / 30);
    const t0 = Date.now();
    await fotos(p, css16, ts);
    return (Date.now() - t0) / ts.length;
  };
  // Tres rondas alternas (14-11): medido una vez y en bloques seguidos, la carga de la máquina
  // cambiaba entre el bloque de la tierra y el del hiperreal y la razón oscilaba ×1,89–2,12 con el mismo código.
  const rondas = {tierra: [], hiperreal: []};
  for (let r = 0; r < 3; r++) for (const e of r % 2 ? ['hiperreal', 'tierra'] : ['tierra', 'hiperreal']) rondas[e].push(await medir(e));
  // El mínimo de cada estilo, no la mediana (15-11): la carga solo SUMA tiempo y alarga más los fotogramas largos (puerta
  // con 2 pruebas a la vez: tierra ×1,37 y hiperreal ×1,52 frente a la medida sola, razón ×1,75 → ×2,00 con el mismo
  // código); el mínimo de las rondas es la estimación del coste propio del sombreador. El límite ×2 no cambia.
  const antes = Math.min(...rondas.tierra);
  const despues = Math.min(...rondas.hiperreal);
  console.log(`Rendimiento SwiftShader 1920×1080: tierra ${antes.toFixed(0)} ms/fotograma · hiperreal ${despues.toFixed(0)} ms/fotograma (×${(despues / antes).toFixed(2)})`);
  if (despues > antes * 2) fallos.push(`el hiperreal duplica el tiempo por fotograma (${despues.toFixed(0)} frente a ${antes.toFixed(0)} ms)`);

  // ── 3. Capturas y clips ──
  if (SALIDA) {
    for (const caso of CASOS.filter((c) => !process.env.CASO || c.nombre === process.env.CASO)) for (const [fmt, ancho, alto, css] of FORMATOS) {
      const cam = fmt === '9x16' ? caso.v : caso.h;
      for (const [cual, estilo] of [['antes', 'tierra'], ['despues', 'hiperreal']]) {
        const [x] = await fotos(proyecto(estilo, ancho, alto, cam), css, [2]);
        guardar(`${SALIDA}/${caso.nombre}-${fmt}-${cual}${process.env.IDIOMA === 'en' ? '-en' : ''}.jpg`, x.url);
      }
      if (CLIP) {
        const dir = `${SALIDA}/clip-${caso.nombre}-${fmt}`;
        mkdirSync(dir, {recursive: true});
        const ts = Array.from({length: 90}, (_, k) => +(k / 30).toFixed(4));
        for (let i = 0; i < ts.length; i += 15) {
          const r = await fotos(proyecto('hiperreal', ancho, alto, cam), css, ts.slice(i, i + 15));
          r.forEach((x, k) => guardar(`${dir}/${String(i + k).padStart(3, '0')}.jpg`, x.url));
        }
        const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', `${dir}/%03d.jpg`, '-c:v', 'libx264',
          '-pix_fmt', 'yuv420p', '-crf', '18', `${SALIDA}/clip-${caso.nombre}-${fmt}.mp4`]);
        if (ff.status !== 0) avisos.push(`sin ffmpeg: el clip de ${caso.nombre} ${fmt} queda en fotogramas`);
      }
      console.log(`capturas ${caso.nombre} ${fmt}`);
    }
  }
  if (errores.length) fallos.push(`errores en la página: ${errores.slice(0, 3).join(' | ')}`);
} catch (e) {
  fallos.push(`error: ${e?.stack ?? e}`);
} finally {
  await nav?.close();
}
for (const a of avisos) console.log(`aviso: ${a}`);
if (fallos.length) {
  console.log(`FALLOS (${fallos.length}):\n- ${fallos.join('\n- ')}`);
  salir(1);
}
console.log('Agua viva: TODO BIEN');
salir(0);
