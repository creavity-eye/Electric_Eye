// «Necoclí to the ISS» (16:9, EN por defecto) de punta a punta por el conector MCP, con el plan de cámara que escribió
// el chat en el vídeo de la queja (10-11): despegue en primer plano y luego la nave hasta el SECO, sin planos del
// propulsor. Guarda hojas de fotogramas en docs/img/espacio-real/<nombre>-*.jpg: el regreso del Super Heavy, la subida
// al espacio (transición) y la Tierra vista desde la ISS a 1280 px. Borrador (sin GPU): el render final es del usuario.
// Uso: vite en 8880 (raíz del worktree) y luego: PUERTO=8880 EE_PUERTO=8881 node scripts/espacio-real/hoja.mjs <nombre> [es|en]
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {chromium} from 'playwright-core';
import {RAIZ} from '../qa-catalogo/comun.mjs';

const PUENTE = process.env.EE_PUERTO ?? '8881';
const WEB = process.env.PUERTO ?? '8880';
const nombre = process.argv[2] ?? 'despues';
const idioma = process.argv[3] === 'es' ? 'es' : 'en';
const en = idioma === 'en';
const RAIZ_MCP = process.env.RAIZ_MCP ?? RAIZ;
const SALIDA = join(RAIZ, 'docs', 'img', 'espacio-real');
mkdirSync(SALIDA, {recursive: true});
const cliente = new Client({name: 'qa-espacio-real', version: '1.0.0'});
await cliente.connect(new StdioClientTransport({command: process.execPath, args: [join(RAIZ_MCP, 'servidor', 'mcp.mjs')],
  env: {...process.env, EE_PUERTO: PUENTE, EE_PUERTO_WEB: WEB, EE_TOPE_HOJAS: '999', EE_TOPE_VISTAS: '999'}, stderr: 'inherit'}));
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const textoDe = (r) => r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
const llamar = async (name, args = {}) => {
  const r = await cliente.callTool({name, arguments: args}, undefined, {timeout: 1800000});
  if (r.isError) throw new Error(`${name}: ${textoDe(r)}`);
  return r;
};
const guardar = (r, archivo) => {
  const img = r.content.find((c) => c.type === 'image');
  writeFileSync(join(SALIDA, archivo), Buffer.from(img.data, 'base64'));
  console.log('hoja:', join(SALIDA, archivo));
};
let codigo = 0;
try {
  const pag = await (await nav.newContext({viewport: {width: 1280, height: 720}})).newPage();
  await pag.goto(`http://127.0.0.1:${WEB}/index.html?puente=${PUENTE}`, {waitUntil: 'load', timeout: 300000});
  await pag.click('[data-vista="editor"]', {timeout: 600000});
  for (let i = 0; ; i++) {
    const r = await cliente.callTool({name: 'ver_estado', arguments: {}}).catch(() => null);
    if (r && !r.isError) break;
    if (i > 300) throw new Error('el editor no abre');
    await pag.waitForTimeout(2000);
  }
  const PAD = [-76.79, 8.445];
  await llamar('escribir_plan', {plan: en
    ? 'Necoclí to the ISS (66 s): 1. Liftoff close-up. 2. Ascent following the ship. 3. Hot staging. 4. Ship climbs to orbit. 5. Rendezvous and docking at Harmony IDA-2.'
    : 'De Necoclí a la ISS (66 s): 1. Despegue en primer plano. 2. Ascenso con la nave. 3. Separación en caliente. 4. La nave sube a órbita. 5. Encuentro y acoplamiento en IDA-2 de Harmony.'});
  await llamar('nuevo_proyecto', {nombre: 'Necoclí to the ISS', formato: '16:9', duracion: 66, idioma, ...(process.env.ESTILO ? {estilo: process.env.ESTILO} : {}),
    fuente: en ? 'Typical profile: SpaceX (Starship test flights), NASA (ISS rendezvous and docking; HLS) and IDSS · hypothetical site'
      : 'Perfil típico: SpaceX (vuelos de prueba de Starship), NASA (encuentro y acoplamiento con la ISS; HLS) e IDSS · sitio hipotético'});
  await llamar('anadir_elementos', {elementos: [
    {tipo: 'lanzamiento', modelo: 'starship', origen: PAD, regreso: 'torre', desde: 0.5,
      orbita: {objetivo: 'iss', carga: en ? 'Cargo from Necoclí' : 'Carga desde Necoclí', duracion: 30}},
    {tipo: 'titulo', texto: en ? 'FROM NECOCLÍ TO THE ISS' : 'DE NECOCLÍ A LA ISS', desde: 0.3}]});
  // El plan de la queja: la nave de principio a fin (sin el propulsor).
  await llamar('planos_de_camara', {planos: [
    {tipo: 'seguir_vehiculo', objetivo: 'starship', desde: 0, duracion: 7, zoom: 12.3, inclinacion: 45, rumbo: -20},
    {tipo: 'seguir_vehiculo', objetivo: 'starship', desde: 7, duracion: 6, zoom: 11.9, inclinacion: 55, rumbo: 10},
    {tipo: 'seguir_vehiculo', objetivo: 'starship', desde: 13, duracion: 6, zoom: 11.9, inclinacion: 60, rumbo: 40},
    {tipo: 'seguir_vehiculo', objetivo: 'starship', desde: 19, duracion: 8, zoom: 11.6, inclinacion: 60, rumbo: 70},
    {tipo: 'seguir_vehiculo', objetivo: 'starship', desde: 27, duracion: 9, zoom: 11.4, inclinacion: 55, rumbo: 90},
  ]});
  if (process.env.FORMATO === '9:16') await llamar('cambiar_formato', {formato: '9:16'});
  const cam = await pag.evaluate(() => window.mm.p.camara.map((k) => `${k.t}${k.corte ? '|' : ''}:${k.seguir ?? `${k.zoom}`}`).join(' '));
  console.log('cámara:', cam);
  const grupos = (process.env.GRUPOS ?? 'regreso,subida,tierra').split(',');
  if (grupos.includes('regreso')) guardar(await llamar('hoja_de_contactos', {tiempos: (process.env.REGRESO ?? '12,18,20,23,27.5,29,30.5,32,33.4').split(',').map(Number)}), `${nombre}-regreso-${idioma}${process.env.FORMATO === '9:16' ? '-v' : ''}.jpg`);
  if (grupos.includes('subida')) guardar(await llamar('hoja_de_contactos', {tiempos: (process.env.SUBIDA ?? '33.6,34.2,34.8,35.2,35.5,35.8,36.2,36.8,38').split(',').map(Number)}), `${nombre}-subida-${idioma}${process.env.FORMATO === '9:16' ? '-v' : ''}.jpg`);
  if (grupos.includes('tierra')) guardar(await llamar('vista_previa', {tiempos: [44, 61], maxAncho: 1280}), `${nombre}-tierra-${idioma}${process.env.FORMATO === '9:16' ? '-v' : ''}.jpg`);
} catch (e) {
  console.error(e);
  codigo = 1;
} finally {
  await nav.close();
  await cliente.close();
}
process.exit(codigo);
