// Prueba (qa-catalogo-2) de los escenarios de la galería en 16:9 y 9:16 con el motor del render (render.html → window.eeFoto,
// el mismo de las miniaturas y del vídeo): un fotograma por formato en el momento del índice, a media resolución.
// Salida: docs/img/qa-catalogo-2-escenarios-<id>.jpg (16:9 y 9:16 lado a lado) y .tmp/qa-catalogo/escenarios.json
// (avisos de revisarProyecto y errores de consola de cada formato).
// Uso: BASE=http://127.0.0.1:5951 node scripts/qa-catalogo/escenarios.mjs [id…]
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';
import {RAIZ} from './comun.mjs';

const {revisarProyecto} = await import(join(RAIZ, 'servidor', 'mcp.mjs'));
const BASE = process.env.BASE ?? 'http://127.0.0.1:5951';
const indice = JSON.parse(readFileSync(join(RAIZ, 'public', 'escenarios', 'indice.json'), 'utf8'));
const lista = Array.isArray(indice) ? indice : indice.escenarios;
const pedidos = process.argv.slice(2);
const ids = pedidos.length ? pedidos : ['taiwan', 'bloqueo-taiwan', 'ormuz-flota', 'frente-ucrania', 'corea-fuego', 'mar-china-meridional'];
mkdirSync(join(RAIZ, '.tmp', 'qa-catalogo'), {recursive: true});
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
pag.setDefaultTimeout(1800000);
const errores = [];
pag.on('pageerror', (e) => errores.push(String(e).slice(0, 300)));
pag.on('console', (m) => {
  if (m.type() === 'error' && !/Failed to load resource|127\.0\.0\.1:5699|marca-propia/.test(m.text())) errores.push(m.text().slice(0, 300));
});
await pag.goto(`${BASE}/render.html`, {waitUntil: 'load'});
await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 120000});
const resultados = [];
for (const id of ids) {
  const e = lista.find((x) => x.id === id);
  const fotos = {};
  for (const formato of ['16x9', '9x16']) {
    const p0 = JSON.parse(readFileSync(join(RAIZ, 'public', 'escenarios', `${id}.${formato}.json`), 'utf8'));
    const avisos = revisarProyecto(p0).filter(Boolean);
    const antes = errores.length;
    const p = {...p0, ancho: Math.round(p0.ancho / 2), alto: Math.round(p0.alto / 2)};
    const t = Math.min(Number(e?.momento ?? p.duracion * 0.4) || 0, p.duracion);
    const t0 = Date.now();
    fotos[formato] = await pag.evaluate(([p, t, anchoCss]) => window.eeFoto(p, anchoCss, t), [p, t, (540 * p.ancho) / p.alto]);
    resultados.push({id, formato, t, avisos, consola: errores.slice(antes)});
    console.log(id, formato, `${Math.round((Date.now() - t0) / 1000)} s`, 'avisos', avisos.length, 'consola', errores.length - antes);
  }
  const hoja = await pag.evaluate(async (f) => {
    const [a, b] = await Promise.all([f['16x9'], f['9x16']].map(async (u) => { const i = new Image(); i.src = u; await i.decode(); return i; }));
    const h = 540;
    const c = document.createElement('canvas');
    const [wa, wb] = [Math.round(a.width * h / a.height), Math.round(b.width * h / b.height)];
    c.width = wa + wb + 8;
    c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#111'; g.fillRect(0, 0, c.width, h);
    g.drawImage(a, 0, 0, wa, h);
    g.drawImage(b, wa + 8, 0, wb, h);
    return c.toDataURL('image/jpeg', 0.86).split(',')[1];
  }, fotos);
  writeFileSync(join(RAIZ, 'docs', 'img', `qa-catalogo-2-escenarios-${id}.jpg`), Buffer.from(hoja, 'base64'));
  writeFileSync(join(RAIZ, '.tmp', 'qa-catalogo', 'escenarios.json'), JSON.stringify(resultados, null, 1));
}
await nav.close();
