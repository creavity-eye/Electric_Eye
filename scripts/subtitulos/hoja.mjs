// Hoja de los subtítulos quemados (K): un fotograma 16:9 (plantilla «ataque», con un título abajo para ver que suben) y
// dos 9:16 (reel de Irán, narración de 2 líneas, y el mismo con la leyenda viva en pantalla), pintados con el motor del
// render (window.eeFoto). Salida: docs/img/subtitulos-hoja.jpg. Vite propio dentro del proceso (puerto PUERTO, 5391 por
// defecto; nunca el 5174) y un solo Chromium; los dos se cierran al terminar.
// Uso: node scripts/subtitulos/hoja.mjs
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';
import {subtitularProyecto} from '../../servidor/subtitulos.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUERTO = Number(process.env.PUERTO ?? 5391);
const leer = (f) => JSON.parse(readFileSync(join(RAIZ, f), 'utf8'));

const NARR = 'Irán pierde a sus aliados uno a uno mientras Israel golpea las defensas antiaéreas del país en doce días.';
const iran = leer('scripts/reel-maestro/proyectos/iran.9x16.json');
const r9 = subtitularProyecto({...iran, narracion: [{desde: 6, hasta: 12, texto: NARR}, ...iran.narracion.filter((x) => x.desde >= 12)]}, {quemar: true}).proyecto;
const ataque = leer('scripts/plantillas/proyectos/ataque.16x9.json');
const a16 = subtitularProyecto({...ataque, opciones: {...ataque.opciones, idioma: 'en'}, narracion: [
  {desde: 3.5, hasta: 9, texto: 'Iran launches a salvo of Shahed drones towards Israel, more than a thousand kilometres away.'}]}, {quemar: true}).proyecto;
const a16b = subtitularProyecto({...ataque, elementos: [...ataque.elementos, {id: 'tab', tipo: 'titulo', texto: 'Cúpula de Hierro',
  subtitulo: 'Intercepta a 4–70 km', posicion: 'abajo', desde: 9, hasta: 12, fundido: 0.3, oculto: false}],
narracion: [{desde: 9, hasta: 12, texto: 'La defensa israelí intercepta casi todos los drones antes de llegar.'}]}, {quemar: true}).proyecto;
const tomas = [
  [a16, 6, '16:9 · inglés · abajo en el centro, sobre la fuente'],
  [a16b, 10.5, '16:9 · título abajo en pantalla → el subtítulo sube'],
  [r9, 8, '9:16 · franja libre bajo la leyenda, sobre la interfaz'],
  [r9, 19.5, '9:16 · una línea'],
];

const vite = await createServer({root: RAIZ, logLevel: 'error', server: {port: PUERTO, strictPort: true, host: '127.0.0.1'}});
await vite.listen();
const sw = process.platform === 'linux' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [];
const ejecutable = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const nav = await chromium.launch({...(ejecutable ? {executablePath: ejecutable} : {}), args: ['--ignore-gpu-blocklist', ...sw]});
try {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  pag.on('pageerror', (e) => console.log(`  [página] ${String(e).slice(0, 200)}`));
  await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
  const url = await pag.evaluate(async (tomas) => {
    const imgs = [];
    for (const [p, t] of tomas) {
      const img = new Image();
      img.src = await window.eeFoto(p, p.ancho > p.alto ? 960 : 540, t);
      await img.decode();
      imgs.push(img);
    }
    // 16:9 arriba (dos de 880×495) y 9:16 abajo (dos de 360×640).
    const M = 14, CAB = 56, ROT = 30, W = 880, H = 495, V = 360, VH = 640;
    const c = document.createElement('canvas');
    c.width = 2 * W + 3 * M;
    c.height = CAB + 2 * (ROT + M) + H + VH;
    const g = c.getContext('2d');
    g.fillStyle = '#16181C';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#EEE';
    g.font = '600 28px sans-serif';
    g.fillText('Subtítulos quemados (K) · ≤ 42 caracteres, ≤ 2 líneas, zona segura respetada', M, 38);
    const pon = (img, x, y, w, h, rot) => {
      g.fillStyle = '#BBB';
      g.font = '600 18px sans-serif';
      g.fillText(rot, x, y + 21);
      g.drawImage(img, x, y + ROT, w, h);
    };
    pon(imgs[0], M, CAB, W, H, tomas[0][2] + ` (t = ${tomas[0][1]} s)`);
    pon(imgs[1], 2 * M + W, CAB, W, H, tomas[1][2] + ` (t = ${tomas[1][1]} s)`);
    const y2 = CAB + ROT + H + M;
    pon(imgs[2], M, y2, V, VH, tomas[2][2]);
    pon(imgs[3], 2 * M + V + 200, y2, V, VH, tomas[3][2]);
    return c.toDataURL('image/jpeg', 0.88);
  }, tomas);
  const salida = join(RAIZ, 'docs', 'img', 'subtitulos-hoja.jpg');
  mkdirSync(dirname(salida), {recursive: true});
  writeFileSync(salida, Buffer.from(url.split(',')[1], 'base64'));
  console.log('✓ ' + salida);
} finally {
  await nav.close();
  await vite.close();
}
