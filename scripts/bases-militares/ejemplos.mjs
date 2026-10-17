// Imágenes de ejemplo de las capas de bases militares (Golfo, mar de China, Europa del Este).
//
// Uso (con el editor sirviendo este worktree, p. ej.  EE_SIN_NAVEGADOR=1 EE_PUERTO_WEB=5641 EE_PUERTO=5642 node servidor/iniciar.mjs):
//   BASE=http://127.0.0.1:5641 node scripts/bases-militares/ejemplos.mjs [id ...]
// Saca un fotograma de cada ejemplo con el mismo motor que el render (render.html → window.eeFoto) y lo guarda en
// docs/img/bases-militares-<id>.jpg. Los proyectos de los ejemplos se guardan además en docs/img/bases-<id>.json.
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = process.env.BASE ?? 'http://127.0.0.1:5641';
const base = JSON.parse(readFileSync(join(RAIZ, 'public/escenarios/bloqueo-taiwan.16x9.json'), 'utf8'));

let n = 0;
const capa = (capa, nombre, extra = {}) => ({id: `c${++n}`, desde: 0, hasta: null, oculto: false, tipo: 'capa', nombre, capa, color: '', opacidad: 1,
  estilo: {}, revela: 0, direccion: 90, credito: '', fundido: 0, ...extra});
const titulo = (texto, subtitulo) => ({id: `t${++n}`, desde: 0, hasta: null, oculto: false, tipo: 'titulo', nombre: 'Título', texto, subtitulo,
  posicion: 'arriba', fundido: 0});

const EJEMPLOS = {
  'golfo': {
    camara: {centro: [51.5, 26.2], zoom: 5.2}, fuente: 'Bases militares: Wikidata (CC0)',
    elementos: [titulo('Bases de EE. UU. en el Golfo', 'Instalaciones que Wikidata atribuye a las fuerzas estadounidenses'),
      capa('bases-militares', 'Bases de EE. UU.', {filtro: {caja: [44, 21, 60, 32], operadores: ['USA'], minimo: 1}, estilo: {rotulos: 7}})],
  },
  'mar-de-china': {
    camara: {centro: [117, 16], zoom: 3.9}, fuente: 'Bases militares: Wikidata (CC0)',
    elementos: [{...titulo('Bases en torno al mar de China Meridional', 'Selección por relevancia, no un censo'), posicion: 'abajo'},
      capa('bases-militares', 'Bases militares', {filtro: {caja: [100, 0, 135, 35], minimo: 2}, estilo: {rotulos: 9}})],
  },
  'europa-del-este': {
    camara: {centro: [28, 51.5], zoom: 4.3}, fuente: 'Bases militares: Wikidata (CC0)',
    elementos: [{...titulo('Bases militares de Europa del Este', 'Aéreas, navales, de misiles y terrestres'), posicion: 'abajo'},
      capa('bases-militares', 'Bases militares', {filtro: {caja: [14, 43, 45, 60], minimo: 2}, estilo: {rotulos: 10}})],
  },
};

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(EJEMPLOS);
const proyecto = (id, e) => ({...base, id: `bases-militares-${id}`, nombre: e.titulo ?? id, ancho: 1280, alto: 720, duracion: 6, fuente: e.fuente,
  opciones: {...base.opciones, ocultarRotulos: [], relieve: true, terreno3d: false, globo: false, desenfoque: 0, vineta: 0.3, ciudades: false},
  camara: [{id: 'k0', t: 0, ...e.camara, rumbo: 0, inclinacion: 0, curva: 'lineal', vuelo: false}], elementos: e.elementos});

const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const nav = await chromium.launch({...(exe ? {executablePath: exe} : {channel: 'chrome'}), args: sw});
const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
pag.on('pageerror', (e) => console.log(`  [página] ${String(e).slice(0, 200)}`));
// Sin red a los teselas de elevación de internet (en este entorno se atascan y dejan la página sin datos): el relieve sale del propio proyecto.
await pag.route(/elevation-tiles-prod/, (r) => r.abort());
pag.on('console', (m) => m.type() === 'error' && !/ERR_FAILED|ERR_BLOCKED/.test(m.text()) && console.log(`  [consola] ${m.text().slice(0, 200)}`));
await pag.goto(`${BASE}/render.html`, {waitUntil: 'load'});
await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 120000});
mkdirSync(join(RAIZ, 'docs/img'), {recursive: true});
for (const id of ids) {
  const p = proyecto(id, EJEMPLOS[id]);
  writeFileSync(join(RAIZ, `docs/img/bases-militares-${id}.json`), JSON.stringify(p, null, 1));
  const t0 = Date.now();
  // Página nueva por ejemplo (con la misma, la segunda foto sale en blanco). Primero una foto pequeña para que se descarguen las capas
  // (su leyenda se mide un fotograma después); luego la buena.
  await pag.goto(`${BASE}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 120000});
  const foto = (p, t) => pag.evaluate(([p, t, ancho]) => window.eeFoto(p, ancho, t), [p, t, (540 * p.ancho) / p.alto]);
  await foto({...p, ancho: 320, alto: 180}, 5);
  const png = await foto(p, 5);
  // eeFoto devuelve un PNG: se pasa a JPEG en el propio navegador.
  const url = await pag.evaluate(async (u) => {
    const img = new Image();
    img.src = u;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/jpeg', 0.88);
  }, png);
  writeFileSync(join(RAIZ, `docs/img/bases-militares-${id}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  console.log(`  ✓ ${id} · ${Math.round((Date.now() - t0) / 1000)} s`);
}
await nav.close();
