// Capturas y vídeo de muestra de la llegada a órbita y el acoplamiento (CONCEPTO): plantilla «carga-estacion» (Starship
// desde Necoclí → estación genérica). Usa el motor real (render.html → eeFoto): el mismo fotograma que la vista previa
// y el vídeo.
// Uso: npx vite --port 5891 --strictPort (desde la raíz) y luego:
//   node scripts/starship-mision/espacio.mjs fotos [es|en] [h|v] [estacion|deposito|iss]   → docs/img/espacio-acople-<id>-<es|en>-<h|v>.jpg
//   node scripts/starship-mision/espacio.mjs video [es|en] [estacion|deposito|iss]          → docs/video/espacio-acople-<id>-<es|en>.mp4
import {execFileSync} from 'node:child_process';
import {mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const BASE = process.env.BASE ?? 'http://127.0.0.1:5891';
const [modo = 'fotos', idioma = 'es', arg3, arg4] = process.argv.slice(2);
const formato = modo === 'fotos' ? (arg3 === 'v' ? 'v' : 'h') : 'h';
const objetivo = ['deposito', 'iss'].includes(modo === 'fotos' ? arg4 : arg3) ? (modo === 'fotos' ? arg4 : arg3) : 'estacion';
const en = idioma === 'en';
const [W, H] = formato === 'v' ? [1080, 1920] : [1920, 1080];
const proyecto = {
  nombre: en ? 'Cargo from Necoclí to the station' : 'Carga de Necoclí a la estación', ancho: W, alto: H, fps: 30, duracion: 66,
  estilo: 'atlas', opciones: {desenfoque: 0, idioma}, camara: [{t: 0, centro: [-76.79, 8.445], zoom: 9, rumbo: 0, inclinacion: 45}],
  fuente: en ? 'Typical profile: SpaceX, NASA (ISS rendezvous; HLS) and IDSS · hypothetical site'
    : 'Perfil típico: SpaceX, NASA (encuentro con la ISS; HLS) e IDSS · sitio hipotético',
  elementos: [{tipo: 'lanzamiento', modelo: 'starship', origen: [-76.79, 8.445], destino: [-75.4, 8.4], desde: 0.5, regreso: 'torre',
    fases: ['despegue', 'maxq', 'separacion', 'regreso', 'orbita'], duracion: 65.5, hitos: false,
    orbita: {objetivo, carga: objetivo === 'deposito' ? undefined : en ? 'Cargo from Necoclí' : 'Carga desde Necoclí', duracion: 30}}],
};
// Segundos de cada fase (SECO a 35,5 s + 0,5 de «desde»; tramo de 30 s): inserción, faseo, aproximación, alineación,
// atraque y acoplados.
const TIEMPOS = [38, 42.6, 48.5, 53.2, 57.6, 63.5];

const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
pag.on('pageerror', (e) => console.log('error:', e.message));
pag.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${m.type()}]`, m.text().slice(0, 1500)); });
await pag.goto(`${BASE}/render.html`, {waitUntil: 'load'});
await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
const foto = (t, ancho) => pag.evaluate(async ([pr, t, ancho]) => {
  const m = await import('/src/proyecto.ts');
  return window.eeFoto(m.normalizar(pr), ancho, t);
}, [proyecto, t, ancho]);

if (modo === 'fotos') {
  const imgs = [];
  for (const t of TIEMPOS) {
    const t0 = Date.now();
    imgs.push(await foto(t, W / 2));
    console.log(`t=${t}`, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  // Hoja: 3 × 2 en 16:9, 3 × 2 en 9:16 (cada panel a media resolución).
  const hoja = await pag.evaluate(async ([imgs, W, H]) => {
    const cols = 3;
    const filas = 2;
    const w = W / 2;
    const h = H / 2;
    const cv = document.createElement('canvas');
    cv.width = cols * w + (cols + 1) * 12;
    cv.height = filas * h + (filas + 1) * 12;
    const c = cv.getContext('2d');
    c.fillStyle = '#1E2124';
    c.fillRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < imgs.length; i++) {
      const im = new Image();
      im.src = imgs[i];
      await im.decode();
      c.drawImage(im, 12 + (i % cols) * (w + 12), 12 + Math.floor(i / cols) * (h + 12), w, h);
    }
    return cv.toDataURL('image/jpeg', 0.86);
  }, [imgs, W, H]);
  mkdirSync('docs/img', {recursive: true});
  const ruta = `docs/img/espacio-acople-${objetivo}-${idioma}-${formato}.jpg`;
  writeFileSync(ruta, Buffer.from(hoja.split(',')[1], 'base64'));
  console.log(ruta);
} else {
  // Vídeo corto: del despegue al acoplamiento en ~22 s (lanzamiento a cámara rápida y tramo espacial a 1×, 8 fps).
  const dir = join('.tmp', `video-espacio-${idioma}`);
  rmSync(dir, {recursive: true, force: true});
  mkdirSync(dir, {recursive: true});
  const ts = [];
  for (const t of [4, 20, 33]) ts.push(t);
  for (let t = 35.2; t <= 65.6; t += 0.5) ts.push(+t.toFixed(3));
  let i = 0;
  for (const t of ts) {
    const d = await foto(t, 960);
    writeFileSync(join(dir, `f${String(i++).padStart(4, '0')}.png`), Buffer.from(d.split(',')[1], 'base64'));
    if (i % 20 === 0) console.log(`${i}/${ts.length}`);
  }
  mkdirSync('docs/video', {recursive: true});
  const ruta = `docs/video/espacio-acople-${objetivo}-${idioma}.mp4`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '4', '-i', join(dir, 'f%04d.png'), '-vf', 'scale=1280:-2',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-movflags', '+faststart', ruta]);
  rmSync(dir, {recursive: true, force: true});
  console.log(ruta);
}
await nav.close();
