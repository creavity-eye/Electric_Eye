// Ejército de época por prompt, de punta a punta por el conector MCP (como lo haría el chat): «pon a Roma con 3 legiones
// al oeste de Cannas y a Cartago con caballería en los flancos» → dos llamadas a ejercito_de_epoca. Comprueba en el
// proyecto del editor que las piezas salen en formación (separación ≥ 0,7 km entre cualquier par, cada ejército mirando
// al otro, la caballería a los dos lados del centro) y no apiladas, y guarda la hoja docs/img/ejercito-prompt.jpg.
// Uso: npx vite --port 6971 --strictPort (raíz del repo) y luego PUERTO=6971 node scripts/hoja-ejercito-prompt.mjs
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {chromium} from 'playwright-core';
import {RAIZ} from './qa-catalogo/comun.mjs';
import {revisarFormacion} from '../servidor/batallas.mjs';

const PUENTE = process.env.EE_PUERTO ?? '6972';
const WEB = process.env.PUERTO ?? '6971';
const cliente = new Client({name: 'qa-ejercito-prompt', version: '1.0.0'});
await cliente.connect(new StdioClientTransport({command: process.execPath, args: [join(RAIZ, 'servidor', 'mcp.mjs')],
  env: {...process.env, EE_PUERTO: PUENTE, EE_PUERTO_WEB: WEB, EE_TOPE_HOJAS: '999', EE_TOPE_VISTAS: '999'}, stderr: 'inherit'}));
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const llamar = async (name, args = {}) => {
  const r = await cliente.callTool({name, arguments: args}, undefined, {timeout: 1800000});
  const t = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  if (r.isError) throw new Error(`${name}: ${t}`);
  return r;
};
let codigo = 0;
try {
  const pag = await (await nav.newContext({viewport: {width: 1920, height: 1080}})).newPage();
  await pag.goto(`http://127.0.0.1:${WEB}/index.html?puente=${PUENTE}`, {waitUntil: 'load', timeout: 300000});
  await pag.click('[data-vista="editor"]', {timeout: 600000});
  for (let i = 0; ; i++) {
    try { await cliente.callTool({name: 'ver_estado', arguments: {}}); break; } catch (e) { if (i > 300) throw e; await pag.waitForTimeout(2000); }
  }
  const CANNAS = [16.1325, 41.3060];
  await llamar('escribir_plan', {plan: 'Cannas (8 s): Roma con 3 legiones al oeste del campo y Cartago con su infantería y caballería en los flancos, frente a frente; cámara de detalle sobre el campo.'});
  await llamar('nuevo_proyecto', {nombre: 'Cannas: ejércitos por prompt', duracion: 8});
  await llamar('epoca', {anio: -216, fronteras: -200, desde: 0, hasta: null, paises: [], fecha: false});
  await llamar('planos_de_camara', {planos: [{tipo: 'detalle', desde: 0, duracion: 8, centro: [CANNAS[0] + 0.012, CANNAS[1]], zoom: 11.9, rumbo: 90}]});
  // «Roma con 3 legiones al oeste de Cannas» (y vélites delante) mirando a Cartago; «Cartago con caballería en los flancos».
  const roma = [CANNAS[0] - 0.03, CANNAS[1]], cartago = [CANNAS[0] + 0.03, CANNAS[1]];
  await llamar('ejercito_de_epoca', {centro: roma, hacia: cartago, color: '#B3362B', bando: 'Roma',
    unidades: [{modelo: 'cohorte-romana', cantidad: 3, posicion: 'centro'}]});
  await llamar('ejercito_de_epoca', {centro: cartago, hacia: roma, color: '#2E5E9E', bando: 'Cartago',
    unidades: [{modelo: 'falange-hoplita', cantidad: 2, posicion: 'centro'},
      {modelo: 'caballeria-antigua', cantidad: 1, posicion: 'ala_izquierda'}, {modelo: 'caballeria-antigua', cantidad: 1, posicion: 'ala_derecha'}]});
  await llamar('anadir_elementos', {elementos: [
    {tipo: 'texto', texto: 'Roma: 3 legiones', en: [roma[0], roma[1] + 0.03], desde: 0.5, hasta: 8},
    {tipo: 'texto', texto: 'Cartago: alas de caballería', en: [cartago[0], cartago[1] + 0.035], desde: 0.5, hasta: 8}]});
  const p = await pag.evaluate(() => window.mm.p);
  const fallos = revisarFormacion(p.elementos.filter((e) => e.desde === 0 && (e.tipo === 'modelo' || (e.tipo === 'pin' && e.icono))),
    {Roma: cartago, Cartago: roma});
  const r = await llamar('hoja_de_contactos', {tiempos: [2, 6]});
  const img = r.content.find((c) => c.type === 'image');
  writeFileSync(join(RAIZ, 'docs', 'img', 'ejercito-prompt.jpg'), Buffer.from(img.data, 'base64'));
  console.log(fallos.length ? fallos.join('\n') : `ejército por prompt en formación (${p.elementos.length} elementos) · docs/img/ejercito-prompt.jpg`);
  codigo = fallos.length ? 1 : 0;
} catch (e) {
  console.error(e);
  codigo = 1;
}
await nav.close();
await cliente.close();
process.exit(codigo);
