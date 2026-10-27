// Hoja de fotogramas del escenario «El nacimiento del ferrocarril» (16:9 y 9:16, ES/EN) con el motor del render.
// Uso: npx vite --port 5795 --strictPort (raíz) y node scripts/ferrocarriles/fotogramas.mjs [salida.jpg]
// EN: opciones.idioma 'en' y los textos por public/escenarios/textos-en.json (como src/textos-video.ts).
import {readFileSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const BASE = process.env.BASE ?? 'http://localhost:5795';
const salida = process.argv[2] ?? 'docs/img/ferrocarriles-escenario.jpg';
const ID = process.env.ESCENARIO ?? 'ferrocarril-1804-1846';
const TOMAS = JSON.parse(process.env.TOMAS ?? JSON.stringify([
  ['h', 'es', 3], ['h', 'es', 9], ['h', 'es', 15], ['h', 'es', 22], ['h', 'en', 31], ['h', 'en', 38], ['h', 'es', 45], ['h', 'en', 52],
  ['v', 'es', 22], ['v', 'en', 31], ['v', 'es', 38], ['v', 'en', 45],
]));
const tabla = JSON.parse(readFileSync('public/escenarios/textos-en.json', 'utf8'));
const CAMPOS = new Set(['texto', 'subtitulo', 'nombre', 'etiqueta', 'titulo', 'pie', 'conclusion', 'fuente', 'rotulo', 'unidad', 'prefijo', 'sufijo', 'bando']);
const ingles = (o) => {
  if (Array.isArray(o)) return o.map(ingles);
  if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' && CAMPOS.has(k) ? tabla[v] ?? v : ingles(v)]));
  return o;
};
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
pag.on('pageerror', (e) => console.log('error:', String(e).slice(0, 200)));
await pag.goto(`${BASE}/render.html`, {waitUntil: 'load'});
await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
const fotos = [];
for (const [f, idioma, t] of TOMAS) {
  let p = JSON.parse(readFileSync(`public/escenarios/${ID}.${f === 'h' ? '16x9' : '9x16'}.json`, 'utf8'));
  if (idioma === 'en') p = {...ingles(p), opciones: {...p.opciones, idioma: 'en'}};
  p = {...p, ancho: Math.round(p.ancho / 2), alto: Math.round(p.alto / 2)};
  const t0 = Date.now();
  const url = await pag.evaluate(([p, t]) => window.eeFoto(p, (540 * p.ancho) / p.alto, t), [p, t]);
  fotos.push({f, idioma, t, url});
  console.log(`${f} ${idioma} ${t} s · ${Math.round((Date.now() - t0) / 1000)} s`);
}
// Composición: filas de 16:9 (4 por fila, 480 px) y una fila de 9:16 (alto 540).
const datos = await pag.evaluate(async (fotos) => {
  const h = fotos.filter((x) => x.f === 'h');
  const v = fotos.filter((x) => x.f === 'v');
  const W = 1920;
  const fh = Math.ceil(h.length / 4);
  const H = fh * 290 + (v.length ? 560 : 0);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#1E2124';
  g.fillRect(0, 0, W, H);
  g.font = '600 15px sans-serif';
  const poner = async (x, px, py, w, hgt) => {
    const img = new Image();
    img.src = x.url;
    await img.decode();
    g.drawImage(img, px, py, w, hgt);
    g.fillStyle = 'rgba(0,0,0,0.65)';
    g.fillRect(px, py, 120, 22);
    g.fillStyle = '#fff';
    g.fillText(`${x.f === 'h' ? '16:9' : '9:16'} ${x.idioma.toUpperCase()} ${x.t} s`, px + 6, py + 16);
  };
  for (const [i, x] of h.entries()) await poner(x, (i % 4) * 480, Math.floor(i / 4) * 290, 476, 268);
  for (const [i, x] of v.entries()) await poner(x, i * 320, fh * 290, 304, 540);
  return c.toDataURL('image/jpeg', 0.86);
}, fotos);
writeFileSync(salida, Buffer.from(datos.split(',')[1], 'base64'));
console.log(salida);
await nav.close();
