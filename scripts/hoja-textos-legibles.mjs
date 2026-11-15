// Hoja antes/después de los dos casos de textos pisados (27-10): las cadenas del iPhone y de los chips en inglés, 16:9.
// «Antes» se genera con el cadenas.mjs de otra copia del repo (la de main) y «después» con este. Fotogramas del render
// (render.html, window.eeFotos) en el título de apertura y la primera etapa. Salida: docs/img/textos-legibles.jpg.
// Uso: npm run build && node scripts/hoja-textos-legibles.mjs <ruta del repo «antes»> [puerto]
import {spawn, execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright-core';
import {cadenaAProyecto} from '../servidor/cadenas.mjs';

const antesDir = resolve(process.argv[2] ?? '.');
const PUERTO = Number(process.argv[3] ?? 7319);
const {cadenaAProyecto: cadenaAntes} = await import(resolve(antesDir, 'servidor/cadenas.mjs'));
const DIR = '.tmp/hoja-textos';
mkdirSync(DIR, {recursive: true});
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
let nav;
const fin = (c) => { try { process.kill(-servidor.pid); } catch {} process.exit(c); };
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((p) => existsSync(p));
  nav = await chromium.launch({executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  const pag = await nav.newPage({viewport: {width: 1440, height: 900}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});
  const filas = [];
  for (const id of ['iphone', 'semiconductores']) {
    const c = JSON.parse(readFileSync(`public/cadenas/${id}.json`, 'utf8'));
    for (const [cuando, fn] of [['antes', cadenaAntes], ['despues', cadenaAProyecto]]) {
      const p = fn(c, {formato: '16:9', idioma: 'en'}).proyecto;
      const ts = [1.5, 3.5, 6.5, 8.5];
      const urls = await pag.evaluate(async ([p, ts]) => (await window.eeFotos(p, 960, ts, true)).map((x) => x.url), [p, ts]);
      filas.push({etiqueta: `${id} EN 16:9 · ${cuando === 'antes' ? 'before' : 'after'}`, imagenes: urls.map((u, k) => {
        const f = `${DIR}/${id}-${cuando}-${ts[k]}.jpg`;
        writeFileSync(f, Buffer.from(u.split(',')[1], 'base64'));
        return f;
      }), ts});
      console.log(`${id} ${cuando}: ${urls.length} fotogramas`);
    }
  }
  writeFileSync(`${DIR}/filas.json`, JSON.stringify(filas));
  execFileSync('python3', ['-c', `
import json
from PIL import Image, ImageDraw
filas = json.load(open('${DIR}/filas.json'))
W, H = 480, 270
hoja = Image.new('RGB', (4 * W + 50, len(filas) * (H + 34) + 10), (245, 240, 230))
d = ImageDraw.Draw(hoja)
for i, f in enumerate(filas):
    y0 = 10 + i * (H + 34)
    d.text((10, y0 + 4), f['etiqueta'] + '   (t = ' + ', '.join(str(t) for t in f['ts']) + ' s)', fill=(20, 20, 20))
    for j, im in enumerate(f['imagenes']):
        hoja.paste(Image.open(im).convert('RGB').resize((W, H)), (10 + j * (W + 10), y0 + 22))
hoja.save('docs/img/textos-legibles.jpg', quality=82, optimize=True)
print('docs/img/textos-legibles.jpg', hoja.size)
`], {stdio: 'inherit'});
  await nav.close();
  fin(0);
} catch (e) {
  console.error(e);
  try { await nav?.close(); } catch {}
  fin(1);
}
