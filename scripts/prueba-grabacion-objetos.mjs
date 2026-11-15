// Grabación de Objetos (src/grabar-lienzo.ts, src/objetos3d.ts, src/anatomy-exact/vista.ts) con clics reales en dist/:
// Rocket en 3D 16:9 y en Ilustración 9:16. Cada vídeo: WebM de 10,0 s con 300 fotogramas, ningún fotograma negro,
// nada cortado (el objeto no toca el marco de la tarjeta) y llenado medio del lado dominante ≥ 50 %. La Ilustración
// además debe grabarse rápido (lienzo en CPU y atlas de piezas: ~6 s aquí con SwiftShader; antes ~6–15 min). Límite 60 s.
// Uso: node scripts/prueba-grabacion-objetos.mjs [puerto]   (necesita `npm run build` antes y ffmpeg/ffprobe)
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 7941);
const DIR = '.tmp/grabacion-objetos';
mkdirSync(DIR, {recursive: true});
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
const fallos = [];
const TRABAJOS = [
  {clave: 'loco-rocket-1829', vista: '3d', formato: '16x9', maxSeg: 600},
  {clave: 'loco-rocket-1829', vista: 'exacta', formato: '9x16', maxSeg: 60},
];

/** Duración, fotogramas, oscuros y llenado (bbox de lo que no es papel, sin las franjas de texto de la tarjeta). */
const medir = (f) => {
  const dur = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).stdout.toString());
  const n = Number(spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames,width,height', '-of', 'csv=p=0', f]).stdout.toString().trim().split(',').pop());
  const [W, H] = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f]).stdout.toString().trim().split(',').map(Number);
  const [w, h] = [Math.round(W / 4), Math.round(H / 4)];
  const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', `fps=3,scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], {maxBuffer: 1 << 30}).stdout;
  const k = Math.min(w, h) / 450;
  const [b, t] = [Math.ceil(16 * k), Math.ceil(48 * k)];
  let oscuros = 0;
  let toca = 0;
  const llen = [];
  for (let o = 0; o + w * h <= raw.length; o += w * h) {
    let suma = 0;
    let [x0, x1, y0, y1] = [w, -1, h, -1];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = raw[o + y * w + x];
      suma += v;
      if (y >= t && y < h - t && x >= b && x < w - b && v < 236) [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
    }
    if (suma / (w * h) < 30) oscuros++;
    if (x1 < 0) continue;
    if (x0 <= b || x1 >= w - b - 1 || y0 <= t || y1 >= h - t - 1) toca++;
    llen.push(Math.max((x1 - x0) / w, (y1 - y0) / h));
  }
  return {dur, n, oscuros, toca, llenado: llen.reduce((a, c) => a + c, 0) / Math.max(1, llen.length)};
};

let nav;
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const pag = await nav.newPage({viewport: {width: 1440, height: 900}, acceptDownloads: true});
  await pag.routeWebSocket(/.*/, () => {});
  pag.on('pageerror', (e) => fallos.push(`error de página: ${e.message}`));
  await pag.goto(`http://127.0.0.1:${PUERTO}/`);
  await pag.click('[data-vista=anatomia]');
  await pag.waitForSelector('.od-item[data-clave]', {timeout: 400000});
  for (const j of TRABAJOS) {
    const id = `${j.clave}-${j.vista}-${j.formato}`;
    await pag.evaluate((c) => document.querySelector(`.od-item[data-clave="${c}"]`).click(), j.clave);
    // Sondeo (hasta 20 s) en vez de una espera fija: la ficha tarda más en montar sus vistas en máquinas cargadas.
    // Que la lista marque ya esta pieza (no valen los botones de la ficha anterior) y su vista exista.
    await pag.waitForFunction(([c, v]) => document.querySelector(`.od-item[data-clave="${c}"]`)?.getAttribute('aria-current') === 'true'
      && !!document.querySelector(`.od-vistas [data-vista="${v}"]`), [j.clave, j.vista], {timeout: 20000, polling: 250})
      .then(() => pag.$eval(`.od-vistas [data-vista="${j.vista}"]`, (b) => b.click()))
      .catch(() => fallos.push(`${id}: sin vista ${j.vista}`));
    // Hasta que la figura está dibujada, Grabar dice por qué espera (aria-disabled): esperar a que se habilite.
    await pag.waitForSelector('.od-acciones .od-grabar:not([aria-disabled="true"])', {timeout: 600000});
    await pag.selectOption('.od-acciones .od-g-estilo select:nth-of-type(2)', j.formato);
    const t0 = Date.now();
    const dl = pag.waitForEvent('download', {timeout: j.maxSeg * 1000 + 120000});
    await pag.click('.od-acciones .od-grabar');
    // El avance tiene que decir cuánto queda (tras unos fotogramas) y el botón ofrecer cancelar.
    await pag.waitForFunction(() => /left|quedan/.test(document.querySelector('.obj-eta')?.textContent ?? ''), null, {timeout: 300000})
      .catch(() => fallos.push(`${id}: la barra no muestra el tiempo restante`));
    const boton = await pag.$eval('.od-acciones .od-grabar', (b) => b.textContent);
    if (!/Cancel/.test(boton)) fallos.push(`${id}: el botón no ofrece cancelar («${boton}»)`);
    const d = await dl;
    const f = `${DIR}/${id}.webm`;
    // Con la puerta en dos carriles Chromium a veces cancela la descarga del blob al guardarla («download.saveAs:
    // canceled»): se copia desde su ruta temporal y, si tampoco está, es fallo.
    await d.saveAs(f).catch(async (e) => {
      const tmp = await d.path().catch(() => null);
      if (!tmp) throw e;
      const {copyFileSync} = await import('node:fs');
      copyFileSync(tmp, f);
      console.log(`  (${id}: saveAs cancelado; copiado desde la descarga temporal)`);
    });
    const seg = (Date.now() - t0) / 1000;
    const m = medir(f);
    console.log(`${id}: ${seg.toFixed(0)} s de grabación · ${m.dur.toFixed(2)} s · ${m.n} fotogramas · oscuros ${m.oscuros} · tocan el borde ${m.toca} · llenado ${(m.llenado * 100).toFixed(0)} %`);
    if (Math.abs(m.dur - 10) > 0.05) fallos.push(`${id}: dura ${m.dur} s`);
    if (m.n !== 300) fallos.push(`${id}: ${m.n} fotogramas`);
    if (m.oscuros) fallos.push(`${id}: ${m.oscuros} fotogramas negros`);
    if (m.toca) fallos.push(`${id}: ${m.toca} fotogramas con el objeto cortado`);
    if (m.llenado < 0.5) fallos.push(`${id}: llenado medio ${(m.llenado * 100).toFixed(0)} % < 50 %`);
    if (seg > j.maxSeg) fallos.push(`${id}: tardó ${seg.toFixed(0)} s (máx. ${j.maxSeg})`);
  }
} catch (e) {
  fallos.push(String(e));
} finally {
  await nav?.close();
}
console.log(fallos.length ? `FALLOS:\n${fallos.join('\n')}` : 'grabación de Objetos: todo bien');
fin(fallos.length ? 1 : 0);
