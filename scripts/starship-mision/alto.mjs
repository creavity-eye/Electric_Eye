// Cámara de seguimiento de Starship por encima de ~110 km (src/mision-starship.ts, src/camara.ts): fotogramas del render
// (render.html → eeFoto) en la órbita y el principio del reingreso, para ver si el suelo se pinta entero.
// Uso: npx vite --port <p> y luego PUERTO=<p> node scripts/starship-mision/alto.mjs [prefijo] [t1,t2,…]
//   → docs/img/<prefijo>-<t>.jpg (por defecto p3d-starship-alto).
import {execFileSync} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const puerto = process.env.PUERTO ?? '5893';
const prefijo = process.argv[2] ?? 'p3d-starship-alto';
const ts = (process.argv[3] ?? '19.5,20.5,21.5,22.4').split(',').map(Number);
const s = (t, objetivo, zoom, rumbo, inc, extra = {}) => ({t, seguir: objetivo, zoom, rumbo, inclinacion: inc, curva: 'lineal', ...extra});
// Un solo plano de seguimiento de 17,8 s al final, como los primeros planos del vídeo (zoom 12,6, inclinación 60°).
// La misión del vídeo (scripts/starship-mision/video.mjs): las fases comprimidas a su segundo de vídeo.
const FASES = [{fase: 'despegue', en: 0.8}, {fase: 'maxq', en: 4.6}, {fase: 'separacion', en: 9}, {fase: 'regreso', en: 17},
  {fase: 'orbita', en: 19}, {fase: 'reingreso', en: 21.6}, {fase: 'amerizaje', en: 24.4}];
const proyecto = {nombre: 'Starship alto', ancho: 1280, alto: 720, fps: 15, duracion: 30, estilo: 'atlas', opciones: {desenfoque: 0},
  elementos: [{id: 'starship', tipo: 'lanzamiento', modelo: 'starship', origen: [-97.157, 25.997], desde: 0, fases: FASES, regreso: 'torre'}],
  camara: [s(0, 'starship', 11, -24, 66), s(17.8, 'starship', 12.4, 40, 60, {corte: true}), s(30, 'starship', 12.4, 40, 60)]};
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
try {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  pag.on('pageerror', (e) => console.log(`[página] ${String(e).slice(0, 300)}`));
  pag.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[consola] ${m.text().slice(0, 200)}`); });
  await pag.goto(`http://127.0.0.1:${puerto}/render.html`, {waitUntil: 'load', timeout: 300000});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 300000});
  for (const t of ts) {
    const d = await pag.evaluate(async ([p, t]) => {
      const m = await import('/src/proyecto.ts');
      return await window.eeFoto(m.normalizar(p), 960, t);
    }, [proyecto, t]);
    const f = `docs/img/${prefijo}-${String(t).replace('.', '_')}.jpg`;
    mkdirSync('.tmp', {recursive: true});
    writeFileSync('.tmp/alto.png', Buffer.from(d.split(',')[1], 'base64'));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', '.tmp/alto.png', '-q:v', '3', f]);
    console.log(`  → ${f}`);
  }
} finally {
  await nav.close();
}
