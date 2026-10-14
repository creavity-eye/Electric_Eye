// Miniaturas de la galería de escenarios: un fotograma representativo de cada escenario, en JPG de 480 px de ancho.
//
// Uso (con Electric Eye abierto, o con BASE apuntando a otro servidor del editor):
//   node scripts/miniaturas-escenarios.mjs                 → todas las que falten (horizontales y verticales)
//   node scripts/miniaturas-escenarios.mjs --todas         → rehace todas, aunque ya existan
//   node scripts/miniaturas-escenarios.mjs --solo=h        → solo horizontales (h) o solo verticales (v)
//   node scripts/miniaturas-escenarios.mjs taiwan iran     → solo esos escenarios
//   BASE=http://127.0.0.1:5604 node scripts/miniaturas-escenarios.mjs
//
// Lee public/escenarios/indice.json y, de cada escenario, su proyecto 16:9 y 9:16. Saca el fotograma con el mismo
// motor que el render (render.html → window.eeFoto) en el segundo `momento` del índice (si no lo hay, al 40 % del
// vídeo), lo reduce a 480 px de ancho en el propio navegador y lo guarda en public/escenarios/mini/<id>-<h|v>.jpg.
// Después copia las miniaturas a dist/escenarios/mini/ si existe dist/ (lo que sirve servidor/iniciar.mjs).
//
// Sin tarjeta gráfica es lento (de 1 a 25 min por fotograma; el globo terráqueo es lo más lento): la galería
// muestra un marcador de posición elegante para las que falten, así que se puede cortar y seguir otro día.
import {copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLICO = join(RAIZ, 'public');
const BASE = process.env.BASE ?? 'http://127.0.0.1:5174';
const ANCHO_MINI = 480;
const args = process.argv.slice(2);
const todas = args.includes('--todas');
const solo = args.find((a) => a.startsWith('--solo='))?.slice(7);
const ids = args.filter((a) => !a.startsWith('--'));
const formatos = solo === 'h' || solo === 'v' ? [solo] : ['h', 'v'];

const indice = JSON.parse(readFileSync(join(PUBLICO, 'escenarios', 'indice.json'), 'utf8'));
const lista = Array.isArray(indice) ? indice : indice.escenarios ?? [];
const pendientes = [];
for (const f of formatos) {
  for (const e of lista) {
    if (ids.length && !ids.includes(e.id)) continue;
    const salida = join(PUBLICO, e.miniatura?.[f] ?? `escenarios/mini/${e.id}-${f}.jpg`);
    if (!todas && existsSync(salida)) continue;
    pendientes.push({e, f, salida});
  }
}
if (!pendientes.length) {
  console.log('No falta ninguna miniatura (usa --todas para rehacerlas).');
  process.exit(0);
}

/** Navegador: el que diga EE_NAVEGADOR, o Edge / Chrome del ordenador, o el Chromium de Playwright. */
const abrirNavegador = async () => {
  const sw = process.platform === 'linux' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [];
  const args = ['--ignore-gpu-blocklist', ...sw];
  const intentos = [
    ...(process.env.EE_NAVEGADOR ? [{executablePath: process.env.EE_NAVEGADOR}] : []),
    ...(process.platform === 'win32' ? [{channel: 'msedge'}, {channel: 'chrome'}] : [{channel: 'chrome'}]),
    ...['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].filter((p) => existsSync(p)).map((p) => ({executablePath: p})),
  ];
  let ultimo;
  for (const o of intentos) {
    try {
      return await chromium.launch({...o, args});
    } catch (e) {
      ultimo = e;
    }
  }
  throw new Error(`No encontré Edge ni Chrome (${String(ultimo?.message ?? ultimo).split('\n')[0]})`);
};

const nav = await abrirNavegador();
const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
pag.on('pageerror', (e) => console.log(`  [página] ${String(e).slice(0, 200)}`));
try {
  await pag.goto(`${BASE}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 120000});
} catch (e) {
  console.log(`No puedo abrir ${BASE}/render.html: ¿está Electric Eye abierto? (${String(e.message).split('\n')[0]})`);
  await nav.close();
  process.exit(1);
}

let hechas = 0;
for (const {e, f, salida} of pendientes) {
  const ruta = join(PUBLICO, e.proyectos?.[f] ?? '');
  if (!existsSync(ruta)) {
    console.log(`  ${e.id} (${f}): falta el proyecto ${e.proyectos?.[f]}`);
    continue;
  }
  const p0 = JSON.parse(readFileSync(ruta, 'utf8'));
  // A media resolución (960×540 o 540×960): la miniatura mide 480 px y así tarda la mitad (misma composición: los
  // rótulos y la cámara se miden con el lado corto y el encuadre de 540 px).
  const p = {...p0, ancho: Math.round(p0.ancho / 2), alto: Math.round(p0.alto / 2)};
  const t = Math.min(Number(e.momento ?? p.duracion * 0.4) || 0, p.duracion);
  const t0 = Date.now();
  try {
    // La foto sale a media resolución (960×540 o 540×960); se reduce aquí mismo a JPG de 480 px de ancho.
    // Encuadre de referencia del editor: 540 px CSS de alto (960 de ancho en 16:9, 303,75 en 9:16), como en src/camara.ts.
    const anchoCss = (540 * p.ancho) / p.alto;
    const datos = await pag.evaluate(async ([p, t, ancho, anchoCss]) => {
      const url = await window.eeFoto(p, anchoCss, t);
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = ancho;
      c.height = Math.round((img.height / img.width) * ancho);
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.84);
    }, [p, t, ANCHO_MINI, anchoCss]);
    mkdirSync(dirname(salida), {recursive: true});
    writeFileSync(salida, Buffer.from(datos.split(',')[1], 'base64'));
    hechas++;
    // dist/ es lo que sirve Electric Eye: se copia también allí para no tener que recompilar.
    const enDist = join(RAIZ, 'dist', salida.slice(PUBLICO.length + 1));
    if (existsSync(join(RAIZ, 'dist'))) {
      mkdirSync(dirname(enDist), {recursive: true});
      copyFileSync(salida, enDist);
    }
    console.log(`  ✓ ${e.id} (${f === 'h' ? '16:9' : '9:16'}) en ${t} s · ${Math.round((Date.now() - t0) / 1000)} s`);
  } catch (err) {
    console.log(`  ✗ ${e.id} (${f}): ${String(err.message ?? err).split('\n')[0]}`);
  }
}
await nav.close();
console.log(`Miniaturas hechas: ${hechas} de ${pendientes.length}.`);
