// Prueba: la vista previa no depende de que la pestaña del editor esté visible (servidor/vista-oculta.mjs, 11-12-2026).
// Antes, con la pestaña oculta, minimizada o con la pantalla bloqueada, vista_previa se colgaba hasta el límite (120 s,
// 10 min, 180 s) porque el navegador no daba requestAnimationFrame a esa pestaña. Comprueba, sin navegador:
//  1. El editor (src/main.ts) responde PESTANA_OCULTA en 'capturar' y 'hoja' ANTES de esperar nada si la pestaña está oculta.
//  2. El conector (servidor/mcp.mjs) reconoce la marca y pide los fotogramas al navegador oculto (/api/fotos).
//  3. La ruta /api/fotos existe en servidor/iniciar.mjs y usa fotosOcultas de servidor/render.mjs.
//  4. vistaEnNavegadorOculto: segundos correctos, POST real a un servidor de prueba, errores claros.
// Uso: node scripts/prueba-vista-oculta.mjs
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {esPestanaOculta, tiemposDeHoja, tiemposDeOrden, vistaEnNavegadorOculto} from '../servidor/vista-oculta.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (f) => readFileSync(join(RAIZ, f), 'utf8');
const fallos = [];
const comprobar = (ok, que) => {
  console.log(`${ok ? 'ok ' : 'MAL'} ${que}`);
  if (!ok) fallos.push(que);
};

// 1. Editor: la guarda va antes de cualquier await en los dos casos.
const main = leer('src/main.ts');
for (const caso of ['capturar', 'hoja']) {
  const i = main.indexOf(`case '${caso}': {`);
  const cuerpo = i < 0 ? '' : main.slice(i, i + 900);
  const guarda = cuerpo.indexOf('if (document.hidden) throw new Error(MENSAJE_PESTANA_OCULTA)');
  const espera = cuerpo.indexOf('await ');
  comprobar(guarda > 0 && (espera < 0 || guarda < espera), `src/main.ts '${caso}': responde PESTANA_OCULTA antes de esperar`);
}
comprobar(/const MENSAJE_PESTANA_OCULTA = 'PESTANA_OCULTA/.test(main), 'src/main.ts: el mensaje lleva la marca PESTANA_OCULTA');

// 2. Conector.
const mcp = leer('servidor/mcp.mjs');
comprobar(/if \(esPestanaOculta\(e\)\)/.test(mcp) && /vistaEnNavegadorOculto\(/.test(mcp), 'servidor/mcp.mjs: ordenVista cae al navegador oculto');
comprobar((mcp.match(/\.\.\.imagenesVista\(r\)/g) ?? []).length >= 3, 'servidor/mcp.mjs: vista_previa (suelta y en lote) y hoja_de_contactos aceptan varias imágenes');

// 3. Servidor web y render.
const iniciar = leer('servidor/iniciar.mjs');
comprobar(/ruta === '\/api\/fotos'/.test(iniciar) && /fotosOcultas\(/.test(iniciar), "servidor/iniciar.mjs: ruta /api/fotos con fotosOcultas");
const render = leer('servidor/render.mjs');
comprobar(/export const fotosOcultas/.test(render) && /window\.eeFotos\(/.test(render), 'servidor/render.mjs: fotosOcultas usa render.html → eeFotos');
comprobar(/--disable-backgrounding-occluded-windows/.test(render) && /--disable-renderer-backgrounding/.test(render),
  'servidor/render.mjs: el navegador oculto no se frena en segundo plano');

// 4. Lógica pura y POST real.
comprobar(esPestanaOculta(new Error('PESTANA_OCULTA: x')) && !esPestanaOculta(new Error('El editor no respondió en 120 s')),
  'esPestanaOculta distingue la marca de un cuelgue');
comprobar(JSON.stringify(tiemposDeHoja(12, 4)) === JSON.stringify([1.5, 4.5, 7.5, 10.5]), 'tiemposDeHoja igual que el editor');
comprobar(JSON.stringify(tiemposDeOrden('hoja', {tiempos: [3, 7]}, {})) === '[3,7]', 'hoja con tiempos');
comprobar(JSON.stringify(tiemposDeOrden('capturar', {}, {t: 4.2})) === '[4.2]', 'capturar sin t usa el segundo del editor');
comprobar(JSON.stringify(tiemposDeOrden('capturar', {t: 2}, {t: 9})) === '[2]', 'capturar con t');

const PIXEL = 'data:image/jpeg;base64,/9j/4AAQ';
const pedidos = [];
const srv = createServer((req, res) => {
  let cuerpo = '';
  req.on('data', (c) => (cuerpo += c));
  req.on('end', () => {
    const d = JSON.parse(cuerpo);
    pedidos.push(d);
    if (d.proyecto?.nombre === 'roto') return res.writeHead(500, {'Content-Type': 'application/json'}).end(JSON.stringify({error: 'navegador caído'}));
    res.writeHead(200, {'Content-Type': 'application/json'}).end(JSON.stringify({fotos: d.tiempos.map((t) => ({t, url: PIXEL})), tarjeta: 'prueba'}));
  });
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const puertoWeb = srv.address().port;
try {
  const estado = {proyecto: {nombre: 'mapa', duracion: 9}, t: 1, anchoMarco: 900};
  const r = await vistaEnNavegadorOculto({puertoWeb, accion: 'hoja', datos: {tiempos: [3, 7], anchoCelda: 720}, estado, limiteMs: 30000});
  comprobar(r.oculto && r.imagenes.length === 2 && r.tiempos.join() === '3,7', 'hoja dibujada fuera: 2 imágenes, segundos 3 y 7');
  const p = pedidos.at(-1);
  comprobar(p.anchoCss === 900 && p.maxAncho === 720 && p.proyecto.nombre === 'mapa', 'el POST lleva proyecto, ancho del marco y ancho máximo');
  const r2 = await vistaEnNavegadorOculto({puertoWeb, accion: 'hoja', datos: {n: 3}, estado, limiteMs: 30000});
  comprobar(r2.tiempos.join() === '1.5,4.5,7.5', 'hoja_de_contactos sin tiempos reparte n fotogramas');
  let error = '';
  try {
    await vistaEnNavegadorOculto({puertoWeb, accion: 'capturar', datos: {}, estado: {proyecto: {nombre: 'roto'}}, limiteMs: 30000});
  } catch (e) {
    error = e.message;
  }
  comprobar(/navegador caído/.test(error), 'un fallo del navegador oculto llega con su motivo');
  error = '';
  try {
    await vistaEnNavegadorOculto({puertoWeb, accion: 'capturar', datos: {}, estado: {}, limiteMs: 30000});
  } catch (e) {
    error = e.message;
  }
  comprobar(/No pude leer el proyecto/.test(error), 'sin proyecto del editor, error claro');
} finally {
  srv.close();
}

if (fallos.length) {
  console.log(`\nFALLA (${fallos.length}): ${fallos.join(' · ')}`);
  process.exit(1);
}
console.log('\nTODO BIEN');
