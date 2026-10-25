// Vídeo de demostración de la misión de Starship (src/mision-starship.ts) con el motor del render (exportarVideo de
// src/exportar.ts), en Chromium sin interfaz (swiftshader, sin tarjeta gráfica): 30 s a 1280 × 720 y 15 fps, con las
// fases comprimidas a su segundo de vídeo y siete planos, cuatro de ellos con la cámara de seguimiento (la cámara va con
// el vehículo a su altitud y el mapa queda debajo). Escribe docs/video/starship-mision.mp4 y un GIF ligero para el
// README (docs/img/starship-mision.gif, recorte fluido ≤ 1,5 MB). Arranca su propio Vite (puerto 5895, o
// PUERTO_VIDEO). Uso: node scripts/starship-mision/video.mjs [--fotogramas]  (con --fotogramas, sólo las miniaturas)
import {execFileSync} from 'node:child_process';
import {mkdirSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '../..');
const puerto = Number(process.env.PUERTO_VIDEO ?? 5895);
const STARBASE = [-97.157, 25.997];

// Fases en su segundo de vídeo (desde el encendido en 0): la misión de 64 s cabe en 30.
const FASES = [{fase: 'despegue', en: 0.8}, {fase: 'maxq', en: 4.6}, {fase: 'separacion', en: 9}, {fase: 'regreso', en: 17},
  {fase: 'orbita', en: 19}, {fase: 'reingreso', en: 21.6}, {fase: 'amerizaje', en: 24.4}];
// Planos (corte en cada uno): seguimiento de la pila en el despegue, Max-Q a escala de mapa, separación en caliente,
// regreso y captura del propulsor, la traza sobre el Atlántico, reingreso con plasma y amerizaje.
const s = (t, objetivo, zoom, rumbo, inc, extra = {}) => ({t, seguir: objetivo, zoom, rumbo, inclinacion: inc, curva: 'lineal', ...extra});
export const CAMARA = [
  s(0, 'starship', 11.0, -24, 66), s(4.3, 'starship', 11.2, -20, 66),
  s(4.3, 'starship', 8.9, -8, 56, {corte: true}), s(7.6, 'starship', 9.0, -5, 56),
  s(7.6, 'starship', 11.7, -32, 62, {corte: true}), s(12.2, 'starship', 11.8, -26, 62),
  s(12.2, 'propulsor', 11.2, -40, 62, {corte: true}), s(17.8, 'propulsor', 11.45, -34, 64),
  {t: 17.8, centro: [-82, 23.5], zoom: 3.6, rumbo: 0, inclinacion: 42, curva: 'lineal', corte: true},
  {t: 22.2, centro: [-79.5, 22.9], zoom: 3.8, rumbo: 3.5, inclinacion: 42, curva: 'lineal'},
  // El reingreso empieza por debajo de ~110 km: más arriba el suelo queda tan lejos que MapLibre no lo pinta entero.
  s(22.2, 'starship', 12.6, 40, 60, {corte: true}), s(25.2, 'starship', 12.7, 36, 60),
  s(25.2, 'starship', 12.0, 12, 58, {corte: true}), s(30, 'starship', 11.8, 16, 58),
];
export const PROYECTO = {nombre: 'Misión Starship', ancho: 1280, alto: 720, fps: 15, duracion: 30, estilo: 'atlas',
  opciones: {desenfoque: 0}, camara: CAMARA,
  elementos: [{id: 'starship', tipo: 'lanzamiento', modelo: 'starship', origen: STARBASE, desde: 0, fases: FASES, regreso: 'torre'}]};

const tmp = join(RAIZ, '.tmp');
mkdirSync(tmp, {recursive: true});
const servidor = await createServer({root: RAIZ, configFile: resolve(RAIZ, 'vite.config.ts'),
  server: {port: puerto, strictPort: true, hmr: false}, logLevel: 'error'});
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
  if (process.argv.includes('--fotogramas')) {
    // Miniaturas sueltas (render.html → eeFoto) a .tmp/video-<t>.png, para revisar los planos sin hacer el vídeo.
    await pag.goto(`http://127.0.0.1:${puerto}/render.html`, {waitUntil: 'load', timeout: 300000});
    await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 300000});
    const ts = (process.argv.find((a) => /^[\d.,]+$/.test(a)) ?? '2,6,10,15,19,23,28').split(',').map(Number);
    for (const t of ts) {
      const d = await pag.evaluate(async ([p, t]) => {
        const m = await import('/src/proyecto.ts');
        return window.eeFoto(m.normalizar(p), 960, t);
      }, [PROYECTO, t]);
      writeFileSync(join(tmp, `video-${t}.png`), Buffer.from(d.split(',')[1], 'base64'));
      console.log(`  .tmp/video-${t}.png`);
    }
    process.exit(0);
  }
  await pag.goto(`http://127.0.0.1:${puerto}/scripts/catalogo-3d/video.html`, {waitUntil: 'load', timeout: 300000});
  await pag.waitForFunction(() => window.eeListo, null, {timeout: 300000});
  const t0 = Date.now();
  const r = await pag.evaluate(async ([p]) => {
    const m = await import('/src/proyecto.ts');
    return window.eeVideo(m.normalizar(p), 1280);
  }, [PROYECTO]);
  bruto = join(tmp, `starship-mision${r.extension.startsWith('.') ? r.extension : `.${r.extension}`}`);
  writeFileSync(bruto, Buffer.from(r.url.split(',')[1], 'base64'));
  console.log(`  ✓ ${r.codec} en ${Math.round((Date.now() - t0) / 1000)} s → ${relative(RAIZ, bruto)}`);
} finally {
  await nav.close();
  await servidor.close();
}

// *.mp4 está en .gitignore: el MP4 va en docs/video/ y se añade con git add -f.
const mp4 = join(RAIZ, 'docs', 'video', 'starship-mision.mp4');
mkdirSync(dirname(mp4), {recursive: true});
const gif = join(RAIZ, 'docs', 'img', 'starship-mision.gif');
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', bruto, '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart', '-an', mp4], {stdio: 'inherit'});
// GIF: los 12 primeros s (despegue → separación en caliente) a ≥ 8 fps y ≤ 1,5 MB, no la misión entera a 3 fps.
for (const [ancho, fps] of [[440, 10], [400, 10], [400, 8], [360, 8]]) {
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-t', '12', '-i', bruto, '-vf',
    `fps=${fps},scale=${ancho}:-1:flags=lanczos,hqdn3d=3:3:5:5,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];` +
    '[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', gif], {stdio: 'inherit'});
  console.log(`  GIF ${ancho} px · ${fps} fps: ${(statSync(gif).size / 1e6).toFixed(2)} MB`);
  if (statSync(gif).size <= 1.5e6) break;
}
for (const x of [mp4, gif]) console.log(`${relative(RAIZ, x)}: ${(statSync(x).size / 1e6).toFixed(2)} MB`);
