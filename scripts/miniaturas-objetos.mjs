// Miniaturas de la biblioteca de Objetos: cada objeto 3D dibujado una vez, pequeño, en WebP, para que la biblioteca no
// tenga que montar un WebGL por fila. Sin texto: sirven igual en español y en inglés.
//
// Uso (si no hay un Electric Eye en modo desarrollo en BASE, el script arranca su propio Vite en un puerto libre y lo
// cierra al acabar; tras añadir o cambiar una pieza del catálogo basta con `npm run miniaturas-objetos`):
//   node scripts/miniaturas-objetos.mjs              → solo las que falten o estén desfasadas
//   node scripts/miniaturas-objetos.mjs --todas      → rehace todas
//   node scripts/miniaturas-objetos.mjs tanque f-16  → solo esas claves
//   BASE=http://127.0.0.1:7712 node scripts/miniaturas-objetos.mjs
//
// Dibuja con el mismo código que el respaldo en vivo de la biblioteca (src/miniatura-objeto.ts), a 162 × 108 px (3× la
// casilla de 54 × 36), y guarda public/objetos/miniaturas/<clave>.webp más indice.json con la huella de cada una:
// sha1 de la ficha del catálogo de la pieza + del código de src/miniatura-objeto.ts. Si cambia la ficha o ese código, la
// miniatura se rehace; si cambia solo la geometría de un modelo, usa la clave o --todas. Las que no estén en el índice
// se siguen dibujando en vivo en la biblioteca, así que se puede cortar y seguir otro día.
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(RAIZ, 'public', 'objetos', 'miniaturas');
const INDICE = join(DIR, 'indice.json');
let BASE = process.env.BASE ?? 'http://127.0.0.1:5174';
const [ANCHO, ALTO, CALIDAD] = [162, 108, 0.82];
const args = process.argv.slice(2);
const todas = args.includes('--todas');
const claves = args.filter((a) => !a.startsWith('--'));
const codigo = createHash('sha1').update(readFileSync(join(RAIZ, 'src', 'miniatura-objeto.ts'))).update(`${ANCHO}x${ALTO}@${CALIDAD}`).digest('hex');

const abrirNavegador = async () => {
  const sw = process.platform === 'linux' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [];
  const intentos = [
    ...(process.env.EE_NAVEGADOR ? [{executablePath: process.env.EE_NAVEGADOR}] : []),
    ...(process.platform === 'win32' ? [{channel: 'msedge'}, {channel: 'chrome'}] : [{channel: 'chrome'}]),
    ...['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].filter((p) => existsSync(p)).map((p) => ({executablePath: p})),
  ];
  let ultimo;
  for (const o of intentos) {
    try {
      return await chromium.launch({...o, args: ['--ignore-gpu-blocklist', ...sw]});
    } catch (e) {
      ultimo = e;
    }
  }
  throw new Error(`No encontré Edge ni Chrome (${String(ultimo?.message ?? ultimo).split('\n')[0]})`);
};

// Sin servidor en BASE: uno propio (Vite en modo desarrollo, puerto libre), cerrado al terminar.
let propio = null;
const responde = async (u) => fetch(`${u}/render.html`, {signal: AbortSignal.timeout(3000)}).then((r) => r.ok, () => false);
if (!(await responde(BASE))) {
  const {createServer} = await import('vite');
  propio = await createServer({root: RAIZ, logLevel: 'error', server: {host: '127.0.0.1', port: 7850, strictPort: false, hmr: false, watch: null}});
  await propio.listen();
  BASE = `http://127.0.0.1:${propio.httpServer.address().port}`;
  console.log(`Sin Electric Eye en modo desarrollo: Vite propio en ${BASE}`);
}
const cerrar = async () => {
  await nav?.close().catch(() => {});
  await propio?.close();
};
const indice = existsSync(INDICE) ? JSON.parse(readFileSync(INDICE, 'utf8')) : {piezas: {}};
indice.piezas ??= {};
const nav = await abrirNavegador();
const pag = await nav.newPage({viewport: {width: 400, height: 300}});
pag.on('pageerror', (e) => console.log(`  [página] ${String(e).slice(0, 200)}`));
try {
  // Una página vacía del mismo servidor: los módulos se piden a Vite tal cual (sin abrir el editor entero).
  // Vite may still be transforming right after an edit (the first dynamic import then fails): up to 4 tries.
  for (let intento = 1; ; intento++) {
    try {
      await pag.goto(`${BASE}/render.html`, {waitUntil: 'domcontentloaded'});
      await pag.evaluate(async () => {
        window.__bib = await import('/src/objetos-biblioteca.ts');
        window.__mini = await import('/src/miniatura-objeto.ts');
        // Modelos que llegan en .glb (la ISS de NASA): se esperan antes de dibujar, o saldría su caja provisional.
        await (await import('/src/estaciones-espaciales.ts')).precargarEstaciones();
      });
      break;
    } catch (e) {
      if (intento >= 4) throw e;
      await new Promise((ok) => setTimeout(ok, 2000 * intento));
    }
  }
} catch (e) {
  console.log(`No puedo cargar los módulos de ${BASE} (¿Electric Eye en modo desarrollo?): ${String(e.message).split('\n')[0]}`);
  await cerrar();
  process.exit(1);
}
const todasLas = await pag.evaluate(() => window.__bib.construirBiblioteca([]).filter((o) => o.vistas.d3).map((o) => ({clave: o.clave, ficha: JSON.stringify(o.pieza)})));
const lista = todasLas.filter((o) => !claves.length || claves.includes(o.clave));
const huellaDe = (o) => createHash('sha1').update(o.ficha).update(codigo).digest('hex').slice(0, 16);
const pendientes = lista.filter((o) => todas || claves.length || indice.piezas[o.clave] !== huellaDe(o) || !existsSync(join(DIR, `${o.clave}.webp`)));
console.log(`${todasLas.length} objetos con vista 3D · ${pendientes.length} por dibujar`);
mkdirSync(DIR, {recursive: true});
const guardarIndice = () => writeFileSync(INDICE, `${JSON.stringify({ancho: ANCHO, alto: ALTO, piezas: Object.fromEntries(Object.entries(indice.piezas).sort())}, null, 1)}\n`);
let hechas = 0;
const t0 = Date.now();
for (const o of pendientes) {
  try {
    const url = await pag.evaluate(([c, w, h, q]) => window.__mini.dibujarMiniatura(c, w, h, 'image/webp', q), [o.clave, ANCHO, ALTO, CALIDAD]);
    if (!url.startsWith('data:image/webp')) throw new Error(url ? 'el navegador no sabe hacer WebP' : 'pieza vacía');
    writeFileSync(join(DIR, `${o.clave}.webp`), Buffer.from(url.split(',')[1], 'base64'));
    indice.piezas[o.clave] = huellaDe(o);
    if (++hechas % 25 === 0) guardarIndice();
  } catch (e) {
    delete indice.piezas[o.clave];
    console.log(`  ✗ ${o.clave}: ${String(e.message ?? e).split('\n')[0]}`);
  }
}
// Fuera del índice las que ya no están en el catálogo (sus archivos se quedan: bórralos a mano si quieres).
for (const k of Object.keys(indice.piezas)) if (!todasLas.some((o) => o.clave === k)) delete indice.piezas[k];
guardarIndice();
await cerrar();
const total = Object.keys(indice.piezas).reduce((t, k) => t + (existsSync(join(DIR, `${k}.webp`)) ? statSync(join(DIR, `${k}.webp`)).size : 0), 0);
console.log(`Hechas ${hechas} de ${pendientes.length} en ${Math.round((Date.now() - t0) / 1000)} s · ${Object.keys(indice.piezas).length} en el índice · ${(total / 1024).toFixed(0)} KB`);
