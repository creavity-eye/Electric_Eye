// Vídeo corto del ejemplo «Irán–Israel» (scripts/catalogo-3d/iran-israel.16x9.json) con el motor del render, en
// Chromium sin interfaz (swiftshader, sin tarjeta gráfica): el proyecto de 24 s comprimido a 15 s (los cuatro planos),
// a 1280 × 720 y 15 fps. Escribe docs/video/catalogo-3d-iran-israel.mp4 y un GIF ligero para el README
// (docs/img/catalogo-3d-iran-israel.gif, el más ancho que quepa en 6 MB). Arranca su propio Vite (puerto 5894, o PUERTO_VIDEO).
// Uso: node scripts/catalogo-3d/video-iran-israel.mjs
import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '../..');
const puerto = Number(process.env.PUERTO_VIDEO ?? 5894);
const DURACION = 15;
const p0 = JSON.parse(readFileSync(join(AQUI, 'iran-israel.16x9.json'), 'utf8'));
const f = DURACION / p0.duracion;
// Comprime el tiempo: claves de cámara, entradas y salidas, duración de los ataques y revelado de las rutas.
const escala = (v) => (typeof v === 'number' ? +(v * f).toFixed(3) : v);
const p = {...p0, ancho: 1280, alto: 720, fps: 15, duracion: DURACION,
  camara: p0.camara.map((k) => ({...k, t: escala(k.t)})),
  elementos: p0.elementos.map((e) => ({...e, desde: escala(e.desde), hasta: escala(e.hasta),
    ...(e.duracion != null ? {duracion: escala(e.duracion)} : {}), ...(e.trazo != null ? {trazo: escala(e.trazo)} : {})}))};

const tmp = join(RAIZ, '.tmp');
mkdirSync(tmp, {recursive: true});
const servidor = await createServer({root: RAIZ, configFile: resolve(RAIZ, 'vite.config.ts'), server: {port: puerto, strictPort: true},
  logLevel: 'error'});
await servidor.listen();
const nav = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
let bruto;
try {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  pag.on('pageerror', (e) => console.log(`[página] ${String(e).slice(0, 300)}`));
  pag.on('console', (m) => { if (m.text().startsWith('[video]') || m.type() === 'error') console.log(m.text().slice(0, 200)); });
  await pag.goto(`http://127.0.0.1:${puerto}/scripts/catalogo-3d/video.html`, {waitUntil: 'load', timeout: 300000});
  await pag.waitForFunction(() => window.eeListo, null, {timeout: 300000});
  const t0 = Date.now();
  const r = await pag.evaluate(([p]) => window.eeVideo(p, 1280), [p]);
  bruto = join(tmp, `iran-israel${r.extension.startsWith('.') ? r.extension : `.${r.extension}`}`);
  writeFileSync(bruto, Buffer.from(r.url.split(',')[1], 'base64'));
  console.log(`  ✓ ${r.codec} en ${Math.round((Date.now() - t0) / 1000)} s → ${relative(RAIZ, bruto)}`);
} finally {
  await nav.close();
  await servidor.close();
}

// *.mp4 está en .gitignore: el MP4 va en docs/video/ y se añade con git add -f.
const mp4 = join(RAIZ, 'docs', 'video', 'catalogo-3d-iran-israel.mp4');
mkdirSync(dirname(mp4), {recursive: true});
const gif = join(RAIZ, 'docs', 'img', 'catalogo-3d-iran-israel.gif');
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', bruto, '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart', '-an', mp4], {stdio: 'inherit'});
// GIF: el más ancho que quepa en 6 MB (el relieve del atlas comprime mal; un leve antirruido ayuda).
for (const [ancho, fps] of [[720, 10], [640, 10], [640, 8], [600, 8], [560, 8], [480, 8]]) {
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', bruto, '-vf',
    `fps=${fps},scale=${ancho}:-1:flags=lanczos,hqdn3d=4:3:6:6,split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];` +
    '[b][p]paletteuse=dither=none:diff_mode=rectangle', gif], {stdio: 'inherit'});
  console.log(`  GIF ${ancho} px · ${fps} fps: ${(statSync(gif).size / 1e6).toFixed(2)} MB`);
  if (statSync(gif).size <= 6e6) break;
}
for (const x of [mp4, gif]) console.log(`${relative(RAIZ, x)}: ${(statSync(x).size / 1e6).toFixed(2)} MB`);
