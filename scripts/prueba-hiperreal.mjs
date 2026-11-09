// Estilo Hiperreal (docs/MAPA-HIPERREAL.md, rama mapa-hiperreal-textura): textura real de la Tierra (EOX Sentinel-2
// cloudless 2016 graduada con scripts/hiperreal/hiperreal.cube) servida desde fuera del repositorio
// ($EE_DATOS_GRANDES/hiperreal, scripts/hiperreal/preparar-textura.py). Comprueba con el motor real (dist/render.html):
//   1. DETERMINISMO: el mismo fotograma dos veces da los mismos píxeles (16:9 y 9:16).
//   2. Textura real (si están los datos): la tierra no es un color plano (desviación de los píxeles), y Hiperreal se
//      distingue del atlas en el mismo encuadre.
//   3. Nada de la textura en git ni en dist/ (los datos pesados viven fuera).
//   La prueba corre SIN RED (EE_HIPERREAL_SIN_RED=1): solo la caché; sin caché, solo determinismo.
// Uso: node scripts/prueba-hiperreal.mjs [puerto] [carpeta para guardar antes/después]   (necesita `npm run build`)
import {execFileSync, spawn} from 'node:child_process';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5947);
const GUARDAR = process.argv[3];
const DATOS = join(process.env.EE_DATOS_GRANDES ?? '/tmp/claude-0/datos-grandes', 'hiperreal');
// Sin red: el servidor solo sirve la caché (servidor/hiperreal-teselas.mjs), así la prueba es la misma con o sin conexión.
const hayDatos = existsSync(join(DATOS, 'eox', '0', '0', '0.jpg'));
const proyecto = (estilo, ancho, alto, idioma, centro, zoom) => ({version: 1, id: `hiperreal-${estilo}`, nombre: 'Levante', ancho, alto, fps: 30,
  duracion: 4, estilo, esquema: 2, opciones: {idioma, etiquetasPaises: true, ciudades: true, mares: true},
  camara: [{id: 'a', t: 0, centro, zoom, rumbo: 0, inclinacion: 0, curva: 'suave'}], elementos: []});
// 16:9 en español a zoom bajo (base mundial) y 9:16 en inglés a zoom medio (detalle z6–9 del Levante).
const casos = [['16x9-es', 1920, 1080, 'es', [35, 31], 4.6], ['9x16-en', 1080, 1920, 'en', [35.2, 31.6], 7.4],
  ['ormuz-16x9-en', 1920, 1080, 'en', [56.4, 26.4], 6.6], ['taiwan-9x16-es', 1080, 1920, 'es', [120.6, 24.0], 6.3],
  // Los mismos encuadres en el otro idioma.
  ['16x9-en', 1920, 1080, 'en', [35, 31], 4.6], ['ormuz-16x9-es', 1920, 1080, 'es', [56.4, 26.4], 6.6]];
// Rótulos que tienen que salir: ISO del país (área visible) o nombre del estrecho/capital en el idioma del vídeo. La
// colisión la garantiza el estilo (ni allow-overlap ni ignore-placement en países, capitales y estrechos): si dos
// chocaran, uno no se pintaría y faltaría aquí.
const OBLIGADOS = {
  '16x9': ['ISR', 'LBN', 'SYR', 'JOR', 'EGY', 'SAU', 'IRQ', 'Bagdad|Baghdad', 'Damasco|Damascus', 'Amán|Amman', 'Nicosia', 'Ciudad de Kuwait|Kuwait City'],
  ormuz: ['IRN', 'ARE', 'OMN', 'Estrecho de Ormuz|Strait of Hormuz'],
  taiwan: ['TWN', 'Taipéi|Taipei', 'Estrecho de Taiwán|Taiwan Strait'],
};

const fallos = [];
const git = execFileSync('git', ['ls-files'], {encoding: 'utf8', maxBuffer: 1 << 28}).split('\n');
if (git.some((f) => /^(dist\/)?hiperreal\//.test(f) || /\.(tif|pmtiles)$/i.test(f))) fallos.push('textura hiperreal dentro de git');
if (existsSync('dist/hiperreal')) fallos.push('textura hiperreal copiada a dist/');

const srv = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true,
  env: {...process.env, EE_HIPERREAL_SIN_RED: '1'}});
const fin = (c) => { try { process.kill(-srv.pid); } catch {} process.exit(c); };
try {
  for (let i = 0; i < 60 && !(await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  await pag.routeWebSocket(/.*/, () => {});
  // Sin red de verdad: fuera de este servidor nada responde (el relieve de AWS fallaba a ratos y rompía el determinismo).
  await pag.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  pag.on('console', (m) => m.type() === 'error' && console.log('consola:', m.text().slice(0, 200)));
  pag.on('requestfailed', (r) => console.log('falló:', r.url().slice(0, 120)));
  await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
  // Píxeles del fotograma (para comparar y medir) y la imagen (para guardar).
  const foto = (p) => pag.evaluate(async (p) => {
    const url = await window.eeFoto(p, 640, 2);
    const img = await createImageBitmap(await (await fetch(url)).blob());
    const c = new OffscreenCanvas(img.width, img.height).getContext('2d');
    c.drawImage(img, 0, 0);
    const d = c.getImageData(0, 0, img.width, img.height).data;
    let h = 2166136261;
    let s = 0;
    let s2 = 0;
    for (let i = 0; i < d.length; i += 4) {
      h = Math.imul(h ^ d[i] ^ (d[i + 1] << 8) ^ (d[i + 2] << 16), 16777619) >>> 0;
      const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
      s += l;
      s2 += l * l;
    }
    const n = d.length / 4;
    return {hash: h, desv: Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)), url};
  }, p);
  if (GUARDAR) mkdirSync(GUARDAR, {recursive: true});
  for (const [nombre, w, h, idioma, centro, zoom] of casos) {
    const a = await foto(proyecto('hiperreal', w, h, idioma, centro, zoom));
    const b = await foto(proyecto('hiperreal', w, h, idioma, centro, zoom));
    const rot = await pag.evaluate(() => window.eeRotulosHiperreal?.() ?? []);
    const grupo = nombre.startsWith('ormuz') ? 'ormuz' : nombre.startsWith('taiwan') ? 'taiwan' : nombre.startsWith('16x9') ? '16x9' : null;
    for (const o of OBLIGADOS[grupo] ?? []) {
      const ok = /^[A-Z]{3}$/.test(o) ? rot.some((r) => r.iso === o)
        : rot.some((r) => new RegExp(`^(${o})$`).test(idioma === 'es' ? r.nombre : r.nombre_en));
      if (!ok) fallos.push(`${nombre}: falta el rótulo ${o}`);
    }
    // Ningún rótulo con el punto fuera del cuadro; junto al borde, el nombre va hacia dentro (capa de su zona, «~der-…»
    // = texto a la izquierda del punto): una capa de zona que no corresponde a donde cae el punto sería un nombre cortado.
    for (const r of rot) {
      if (r.x < 0 || r.x > 1 || r.y < 0 || r.y > 1) fallos.push(`${nombre}: ${r.iso ?? r.nombre} fuera del cuadro (${r.x.toFixed(2)}, ${r.y.toFixed(2)})`);
      const z = /~(izq|cen|der)-(arr|med|aba)$/.exec(r.capa);
      if (z && ((r.x > 0.72 && z[1] !== 'der') || (r.x < 0.28 && z[1] !== 'izq') || (r.y > 0.86 && z[2] !== 'aba') || (r.y < 0.12 && z[2] !== 'arr')))
        fallos.push(`${nombre}: ${r.nombre} junto al borde sin girar hacia dentro (${r.capa})`);
    }
    console.log(`  ${nombre} rótulos: ${[...new Set(rot.map((r) => r.iso ?? (idioma === 'es' ? r.nombre : r.nombre_en)))].join(', ')}`);
    if (a.hash !== b.hash) fallos.push(`${nombre}: el mismo fotograma da píxeles distintos (${a.hash} ≠ ${b.hash})`);
    const atlas = await foto(proyecto('atlas', w, h, idioma, centro, zoom));
    console.log(`${nombre}: determinista ${a.hash === b.hash ? 'sí' : 'NO'} · desviación hiperreal ${a.desv.toFixed(1)} · atlas ${atlas.desv.toFixed(1)}`);
    if (hayDatos) {
      if (a.desv < 12) fallos.push(`${nombre}: la tierra sale plana (desviación ${a.desv.toFixed(1)})`);
      if (a.hash === atlas.hash) fallos.push(`${nombre}: hiperreal y atlas dan el mismo fotograma`);
    }
    if (GUARDAR) for (const [k, f] of [['antes-atlas', atlas], ['despues-hiperreal', a]])
      writeFileSync(join(GUARDAR, `hiperreal-${nombre}-${k}.jpg`), Buffer.from(f.url.split(',')[1], 'base64'));
  }
  await nav.close();
} catch (e) {
  fallos.push(String(e?.stack ?? e));
}
if (!hayDatos) console.log(`(sin textura en ${DATOS}: solo determinismo; prepárala con scripts/hiperreal/preparar-textura.py)`);
console.log(fallos.length ? `FALLOS:\n${fallos.join('\n')}` : 'Hiperreal: determinista (sin red), con textura real y fuera de git y de dist/');
fin(fallos.length ? 1 : 0);
