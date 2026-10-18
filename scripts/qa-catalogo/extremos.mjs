// Prueba (qa-catalogo-2) de lo fusionado el 17-10 en el editor real: Brasil y capas sin caras planas (zoom 2, inclinación 58°,
// con y sin globo), rutas/cables/ductos/estrechos y bases militares (los proyectos de ejemplo de docs/img/*.json), y el frente
// de Ucrania. Un fotograma por caso en una hoja docs/img/qa-catalogo-2-extremos.jpg y errores de consola en .tmp/qa-catalogo/extremos.json.
// Uso: BASE=http://127.0.0.1:5951 node scripts/qa-catalogo/extremos.mjs
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';
import {RAIZ} from './comun.mjs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:5951';
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
pag.setDefaultTimeout(1800000);
const errores = [];
pag.on('pageerror', (e) => errores.push(String(e).slice(0, 300)));
pag.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|marca-propia/.test(m.text())) errores.push(m.text().slice(0, 300)); });
await pag.goto(`${BASE}/render.html`, {waitUntil: 'load'});
await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 120000});
const base = (camara, extra = {}, elementos = []) => ({
  version: 1, esquema: 2, id: 'qa2', creado: '2026-10-18T00:00:00.000Z', nombre: 'qa2', ancho: 1920, alto: 1080, fps: 30, duracion: 4, estilo: 'atlas',
  opciones: {relieve: true, terreno3d: false, exageracion: 1.4, globo: false, etiquetasPaises: true, soloHistoria: true, modelos3d: true, ciudades: false,
    rios: false, provincias: false, mares: true, colorearPaises: true, grano: 0, vineta: 0, desenfoque: 0, etalonaje: 0, idioma: 'es', ...extra},
  fuente: '', preset: null, marca: null,
  camara: [{id: 'k0', t: 0, ...camara, curva: 'lineal', vuelo: false}, {id: 'k1', t: 4, ...camara, curva: 'lineal', vuelo: false}], elementos});
const cargar = (f) => JSON.parse(readFileSync(join(RAIZ, 'docs', 'img', f), 'utf8'));
const casos = [
  ['Brasil z2 incl. 58', base({centro: [-45, -10], zoom: 2, rumbo: 0, inclinacion: 58})],
  ['Brasil z2 incl. 58 globo', base({centro: [-45, -10], zoom: 2, rumbo: 0, inclinacion: 58}, {globo: true})],
  ['Atlántico z2 incl. 58 rumbo 40', base({centro: [-30, 0], zoom: 2, rumbo: 40, inclinacion: 58})],
  ['Sudamérica z3 incl. 45', base({centro: [-60, -15], zoom: 3, rumbo: 0, inclinacion: 45})],
  ['Cables del mundo', cargar('rutas-cables-mundo.json'), 2],
  ['Estrechos del mundo', cargar('rutas-estrechos-mundo.json'), 2],
  ['Ductos Eurasia', cargar('rutas-ductos-eurasia.json'), 2],
  ['Ormuz energía', cargar('rutas-ormuz-energia.json'), 2],
  ['Bases del Golfo', cargar('bases-militares-golfo.json'), 2],
  ['Bases mar de China', cargar('bases-militares-mar-de-china.json'), 2],
  ['Bases Europa del Este', cargar('bases-militares-europa-del-este.json'), 2],
  ['Frente de Ucrania', JSON.parse(readFileSync(join(RAIZ, 'public/escenarios/frente-ucrania.16x9.json'), 'utf8')), 9],
];
const fotos = [];
const res = [];
for (const [nombre, proy, t = 1] of casos) {
  const antes = errores.length;
  const p2 = {...proy, ancho: 960, alto: 540};
  const url = await pag.evaluate(([p, t]) => window.eeFoto(p, 960, t), [p2, Math.min(t, proy.duracion)]);
  fotos.push(url.split(',')[1]);
  res.push({nombre, consola: errores.slice(antes)});
  console.log(nombre, 'consola', errores.length - antes);
}
const hoja = await pag.evaluate(async ([fotos, nombres]) => {
  const ims = await Promise.all(fotos.map(async (b) => { const i = new Image(); i.src = `data:image/png;base64,${b}`; await i.decode(); return i; }));
  const [w, h, cols] = [640, 360, 3];
  const c = document.createElement('canvas');
  c.width = w * cols;
  c.height = h * Math.ceil(ims.length / cols);
  const g = c.getContext('2d');
  ims.forEach((im, k) => {
    const [x, y] = [(k % cols) * w, Math.floor(k / cols) * h];
    g.drawImage(im, x, y, w, h);
    g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x, y, 300, 22);
    g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(nombres[k], x + 6, y + 16);
  });
  return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}, [fotos, casos.map((c) => c[0])]);
writeFileSync(join(RAIZ, 'docs', 'img', 'qa-catalogo-2-extremos.jpg'), Buffer.from(hoja, 'base64'));
writeFileSync(join(RAIZ, '.tmp', 'qa-catalogo', 'extremos.json'), JSON.stringify(res, null, 1));
await nav.close();
