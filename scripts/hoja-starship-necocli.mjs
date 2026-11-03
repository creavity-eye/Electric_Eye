// «Crea un vídeo del Starship saliendo desde Necoclí, Antioquia», de punta a punta por el conector MCP (como lo haría el
// chat, sin gastar API): la receta de la plantilla «starship» (public/plantillas-chat.json) con las herramientas reales.
// Comprueba que ningún plano pase de 2 niveles de zoom del suelo (src/planos-zoom.ts) y que en inglés no quede texto
// en español; guarda las hojas de fotogramas (borrador, sin render final) en docs/img/starship-necocli-*.jpg.
// Uso: vite en 8501 (raíz del worktree) y luego: PUERTO=8501 node scripts/hoja-starship-necocli.mjs [es|en] [16:9|9:16]
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {chromium} from 'playwright-core';
import {RAIZ} from './qa-catalogo/comun.mjs';

const PUENTE = process.env.EE_PUERTO ?? '8502';
const WEB = process.env.PUERTO ?? '8501';
const idioma = process.argv[2] === 'en' ? 'en' : 'es';
const formato = process.argv[3] === '9:16' ? '9:16' : '16:9';
const sufijo = `${idioma}-${formato === '9:16' ? 'v' : 'h'}`;
const cliente = new Client({name: 'qa-starship-necocli', version: '1.0.0'});
await cliente.connect(new StdioClientTransport({command: process.execPath, args: [join(RAIZ, 'servidor', 'mcp.mjs')],
  env: {...process.env, EE_PUERTO: PUENTE, EE_PUERTO_WEB: WEB, EE_TOPE_HOJAS: '999', EE_TOPE_VISTAS: '999'}, stderr: 'inherit'}));
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const textoDe = (r) => r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
const llamar = async (name, args = {}) => {
  const r = await cliente.callTool({name, arguments: args}, undefined, {timeout: 1800000});
  if (r.isError) throw new Error(`${name}: ${textoDe(r)}`);
  return r;
};
let codigo = 0;
try {
  // Borrador: 1280×720 (720p).
  const pag = await (await nav.newContext({viewport: {width: 1280, height: 720}})).newPage();
  const consola = [];
  pag.on('console', (m) => consola.push(m.text()));
  await pag.goto(`http://127.0.0.1:${WEB}/index.html?puente=${PUENTE}`, {waitUntil: 'load', timeout: 300000});
  await pag.click('[data-vista="editor"]', {timeout: 600000});
  for (let i = 0; ; i++) {
    try { await cliente.callTool({name: 'ver_estado', arguments: {}}); break; } catch (e) { if (i > 300) throw e; await pag.waitForTimeout(2000); }
  }
  const en = idioma === 'en';
  // Necoclí (Antioquia), en la costa este del golfo de Urabá: 8,426 N, 76,784 O (OpenStreetMap). Plataforma hipotética
  // en la costa, al norte del pueblo; salida hacia el Caribe (rumbo ~20°, como un lanzamiento costero hacia el mar).
  const PAD = [-76.79, 8.445];
  const RUMBO_A = [-75.2, 13.0];
  await llamar('escribir_plan', {plan: en
    ? 'Starship from Necoclí (66 s, hypothetical): 1. Liftoff close-up: the stack and its tower fill half the frame. 2. Max-Q over the Gulf of Urabá. 3. Hot staging up close. 4. Super Heavy back to the tower. 5. Ship to orbit over the Caribbean. 6. Reentry and splashdown.'
    : 'Starship desde Necoclí (66 s, hipotético): 1. Despegue en primer plano: la pila y su torre llenan media pantalla. 2. Max-Q sobre el golfo de Urabá. 3. Separación en caliente de cerca. 4. Super Heavy vuelve a la torre. 5. La nave a órbita sobre el Caribe. 6. Reingreso y amerizaje.'});
  await llamar('nuevo_proyecto', {nombre: en ? 'Starship from Necoclí' : 'Starship desde Necoclí', formato: '16:9', duracion: 66, idioma,
    fuente: en ? 'SpaceX (Starship: 121 m, 9 m, 33 Raptor); hypothetical launch site' : 'SpaceX (Starship: 121 m, 9 m, 33 Raptor); plataforma hipotética'});
  await llamar('anadir_elementos', {elementos: [
    {tipo: 'lanzamiento', modelo: 'starship', origen: PAD, destino: RUMBO_A, regreso: 'torre', desde: 0.5},
    {tipo: 'titulo', texto: 'STARSHIP', subtitulo: en ? 'From Necoclí, Antioquia' : 'Desde Necoclí, Antioquia', desde: 0.3},
  ]});
  // Receta de la plantilla «starship»: despegue en primer plano con la cámara de seguimiento; Max-Q en mapa; separación,
  // regreso del propulsor (el plano 7 del caso real) y reingreso de cerca; un corte al Caribe para la órbita.
  await llamar('planos_de_camara', {planos: [
    {tipo: 'seguir_vehiculo', objetivo: 'starship', desde: 0, duracion: 7, zoom: 12.3, inclinacion: 45, rumbo: -20},
    {tipo: 'establecer', centro: [-76.75, 8.5], zoom: 8.2, desde: 7, duracion: 6},
    {tipo: 'seguir_vehiculo', objetivo: 'starship', desde: 13, duracion: 6, zoom: 11.9, inclinacion: 60, rumbo: 40},
    {tipo: 'seguir_vehiculo', objetivo: 'propulsor', desde: 19, duracion: 6, zoom: 11.8, inclinacion: 58, rumbo: 70},
    {tipo: 'seguir_vehiculo', objetivo: 'propulsor', desde: 25, duracion: 6, zoom: 11.8, inclinacion: 58, rumbo: 90},
    {tipo: 'establecer', centro: [-72, 16], zoom: 4.6, desde: 31, duracion: 12},
    {tipo: 'seguir_vehiculo', objetivo: 'starship', desde: 43, duracion: 8, zoom: 11.6, inclinacion: 60, rumbo: -20},
    {tipo: 'establecer', centro: [-40, 10], zoom: 3.8, desde: 51, duracion: 15},
  ]});
  const rev = textoDe(await llamar('revisar_proyecto'));
  writeFileSync(join(RAIZ, '.tmp', `starship-revision-${sufijo}.txt`), rev);
  if (formato === '9:16') await llamar('cambiar_formato', {formato: '9:16'});
  // Planos amplios en el editor (lo que veía el usuario al exportar).
  const amplios = await pag.evaluate(async () => {
    const m = await import('/src/planos-zoom.ts');
    const w = window;
    return m.planosAmplios(w.mm.p, w.mm.anchoMarco()).map((x) => `${x.plano}: ${x.zMin.toFixed(1)}→${x.zMax.toFixed(1)}`);
  });
  console.log('planos amplios:', amplios.length ? amplios : 'ninguno');
  if (amplios.length) codigo = 1;
  console.log(consola.filter((x) => /planos\]/.test(x)).join('\n'));
  const tiempos = (process.env.TIEMPOS ?? '1.2,3.5,6,10,16,22,28,38,47').split(',').map(Number);
  const r = await llamar('hoja_de_contactos', {tiempos});
  const img = r.content.find((c) => c.type === 'image');
  const ruta = join(RAIZ, 'docs', 'img', `starship-necocli-${sufijo}.jpg`);
  writeFileSync(ruta, Buffer.from(img.data, 'base64'));
  console.log('hoja:', ruta);
  // Primer plano del despegue a tamaño de vídeo: el cohete tiene que verse como pieza destacada, no como un palito.
  if (process.env.DETALLE) {
    const v = await llamar('vista_previa', {tiempos: process.env.DETALLE.split(',').map(Number), maxAncho: 1280});
    const iv = v.content.find((c) => c.type === 'image');
    writeFileSync(join(RAIZ, 'docs', 'img', `starship-necocli-${sufijo}-detalle.jpg`), Buffer.from(iv.data, 'base64'));
  }
  if (en) {
    const p = await pag.evaluate(() => window.mm.p);
    const {textosEnEspanol} = await import('../servidor/textos-en.mjs');
    // Los nombres propios (Necoclí) llevan tilde y no son español: fuera antes de mirar.
    const quedan = textosEnEspanol(JSON.parse(JSON.stringify(p).replace(/Necoclí/g, 'Necocli')));
    console.log('textos en español:', quedan.length ? quedan : 'ninguno');
    if (quedan.length) codigo = 1;
  }
} catch (e) {
  console.error(e);
  codigo = 1;
} finally {
  await nav.close();
  await cliente.close();
}
process.exit(codigo);
