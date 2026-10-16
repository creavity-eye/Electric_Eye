// Fotogramas del ejemplo «Irán–Israel» (scripts/catalogo-3d/iran-israel.16x9.json) con el motor del render
// (render.html → window.eeFoto) en Chromium sin interfaz: uno por plano, compuestos en una hoja de 2 × 2 en
// docs/img/catalogo-3d-iran-israel.jpg. Arranca su propio Vite (puerto 5878, o PUERTO_FOTO) y lo cierra al terminar.
// Uso: node scripts/catalogo-3d/foto-iran-israel.mjs [segundos…]   (por defecto 3.2 10.5 16.5 22.5)
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '../..');
const puerto = Number(process.env.PUERTO_FOTO ?? 5878);
const tiempos = process.argv.slice(2).map(Number).filter(Number.isFinite);
const T = tiempos.length ? tiempos : [3.2, 10.5, 16.5, 22.5];
const ROTULOS = ['1 · Kheibar y Shahed desde Irán', '2 · Lanzadores iraníes (Fateh-110, Shahab-3)',
  '3 · Israel: Cúpula de Hierro, Arrow 3, Merkava, Cúpula de la Roca', '4 · F-35I responden; corbeta Sa\'ar 6'];
const p0 = JSON.parse(readFileSync(join(AQUI, 'iran-israel.16x9.json'), 'utf8'));
const p = {...p0, ancho: 960, alto: 540};

const servidor = await createServer({root: RAIZ, configFile: resolve(RAIZ, 'vite.config.ts'), server: {port: puerto, strictPort: true},
  logLevel: 'error'});
await servidor.listen();
const nav = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  pag.on('pageerror', (e) => console.log(`[página] ${String(e).slice(0, 300)}`));
  pag.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(`[${m.type()}] ${m.text().slice(0, 300)}`); });
  await pag.goto(`http://127.0.0.1:${puerto}/render.html`, {waitUntil: 'load', timeout: 300000});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 300000});
  const fotos = [];
  for (const t of T) {
    const t0 = Date.now();
    fotos.push(await pag.evaluate(([p, t]) => window.eeFoto(p, 960, t), [p, t]));
    const tmp = join(RAIZ, '.tmp', `iran-israel-${t}.png`);
    mkdirSync(dirname(tmp), {recursive: true});
    writeFileSync(tmp, Buffer.from(fotos.at(-1).split(',')[1], 'base64'));
    console.log(`  ✓ ${t} s en ${Math.round((Date.now() - t0) / 1000)} s → .tmp/iran-israel-${t}.png`);
  }
  // Hoja 2 × 2 a 1920 × 1080 con el rótulo de cada plano.
  const hoja = await pag.evaluate(async ([fotos, rotulos]) => {
    const c = document.createElement('canvas');
    c.width = 1920;
    c.height = 1080;
    const g = c.getContext('2d');
    g.fillStyle = '#111';
    g.fillRect(0, 0, 1920, 1080);
    for (const [i, url] of fotos.entries()) {
      const img = new Image();
      img.src = url;
      await img.decode();
      const x = (i % 2) * 960;
      const y = Math.floor(i / 2) * 540;
      g.drawImage(img, x, y, 960, 540);
      g.font = '600 20px sans-serif';
      const w = g.measureText(rotulos[i] ?? '').width;
      g.fillStyle = 'rgba(20,20,20,0.72)';
      g.fillRect(x + 12, y + 12, w + 20, 32);
      g.fillStyle = '#fff';
      g.fillText(rotulos[i] ?? '', x + 22, y + 35);
    }
    return c.toDataURL('image/jpeg', 0.88);
  }, [fotos, ROTULOS]);
  const salida = join(RAIZ, 'docs', 'img', 'catalogo-3d-iran-israel.jpg');
  writeFileSync(salida, Buffer.from(hoja.split(',')[1], 'base64'));
  console.log(`→ ${salida}`);
} finally {
  await nav.close();
  await servidor.close();
}
