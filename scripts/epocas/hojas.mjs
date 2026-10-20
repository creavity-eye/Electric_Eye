// Hojas de las épocas en el editor real (16:9 y 9:16), por el conector MCP como lo haría el chat: Antigüedad (500 a. C.),
// Roma (117 d. C.; datos de 100), Edad Media (1000), 1500 y 1815, encadenadas con la herramienta epoca. Escribe
// docs/img/epoca-muestra-16x9.jpg y -9x16.jpg (con ESTILO=x, …-16x9-x.jpg) y deja el proyecto en .tmp/epocas-muestra.<formato>.json.
// Uso: npx vite --port 6481 --strictPort (raíz del repo) y luego: PUERTO=6481 EE_PUERTO=6482 node scripts/epocas/hojas.mjs
// No renderiza vídeos (docs/noche/tareas/_comun.md): solo fotogramas.
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {chromium} from 'playwright-core';
import {RAIZ} from '../qa-catalogo/comun.mjs';

const PUENTE = process.env.EE_PUERTO ?? '6482';
const WEB = process.env.PUERTO ?? '6481';
const cliente = new Client({name: 'qa-epocas', version: '1.0.0'});
await cliente.connect(new StdioClientTransport({command: process.execPath, args: [join(RAIZ, 'servidor', 'mcp.mjs')],
  env: {...process.env, EE_PUERTO: PUENTE, EE_PUERTO_WEB: WEB, EE_TOPE_HOJAS: '999', EE_TOPE_VISTAS: '999'}, stderr: 'inherit'}));
const navegador = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const texto = (r) => r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
const llamar = async (name, args = {}) => {
  const r = await cliente.callTool({name, arguments: args}, undefined, {timeout: 1800000});
  const t = texto(r);
  assert.ok(!r.isError, `${name}: ${t}`);
  let j = null;
  try {
    j = JSON.parse(t);
  } catch { /* texto suelto */ }
  if (j?.avisos?.length) console.log(`  avisos de ${name}: ${j.avisos.join(' | ')}`);
  return {r, t, j};
};

// [año, centro, zoom, entidades resaltadas (nombre de la época), rótulo]
const EPOCAS = [
  [-500, [38, 34], 3.0, ['Imperio aqueménida'], 'Persia, la mayor potencia'],
  [117, [16, 40], 3.3, ['Imperio romano'], 'Roma en su apogeo'],
  [1000, [18, 45], 3.2, ['Imperio bizantino', 'Sacro Imperio Romano Germánico'], 'Dos imperios cristianos'],
  [1500, [22, 44], 3.1, ['Imperio otomano'], 'El ascenso otomano'],
  [1815, [14, 49], 3.4, ['Imperio austríaco', 'Prusia'], 'Congreso de Viena'],
];
const PLANO = 5;
const ESTILO = process.env.ESTILO ?? '';
const SUFIJO = ESTILO ? `-${ESTILO}` : '';

try {
  const pagina = await (await navegador.newContext({viewport: {width: 1920, height: 1080}})).newPage();
  await pagina.goto(`http://127.0.0.1:${WEB}/index.html?puente=${PUENTE}`, {waitUntil: 'load', timeout: 300000});
  await pagina.click('[data-vista="editor"]');
  for (let i = 0; ; i++) {
    try {
      await cliente.callTool({name: 'ver_estado', arguments: {}});
      break;
    } catch (e) {
      if (i > 60) throw e;
      await pagina.waitForTimeout(2000);
    }
  }
  await llamar('escribir_plan', {plan: 'Cinco épocas (25 s): 500 a. C., Roma en 117, el año 1000, 1500 y 1815; cada una con su ' +
    'año, sus fronteras y la potencia del momento resaltada.'});
  await llamar('nuevo_proyecto', {nombre: 'Cinco épocas', duracion: EPOCAS.length * PLANO});
  // ESTILO=hipsometrico (u otro): la misma pieza en otro estilo (la época no lo impone; por defecto, el atlas).
  if (ESTILO) await llamar('configurar_estilo', {estilo: ESTILO});
  await llamar('planos_de_camara', {planos: EPOCAS.map(([, centro, zoom], i) =>
    ({tipo: i % 2 ? 'plano_medio' : 'plano_general', desde: i * PLANO, duracion: PLANO, centro, zoom}))});
  for (const [i, [anio, , , paises]] of EPOCAS.entries()) {
    await llamar('epoca', {anio, desde: i * PLANO, hasta: i < EPOCAS.length - 1 ? (i + 1) * PLANO + 0.2 : null,
      paises: paises.map((nombre, k) => ({nombre, color: k ? '#5E7F94' : '#B5653A', bando: nombre}))});
  }
  await llamar('anadir_elementos', {elementos: EPOCAS.map(([, centro], i) => (
    {tipo: 'texto', texto: EPOCAS[i][4], en: [centro[0], centro[1] - 6], desde: i * PLANO + 0.6, hasta: i * PLANO + 4.6}))
    .concat([{tipo: 'titulo', texto: 'Cinco épocas', desde: 0, hasta: 2.8, lectura: 'titulo'}])});
  const tiempos = EPOCAS.map((_, i) => i * PLANO + 3.5);
  mkdirSync(join(RAIZ, '.tmp'), {recursive: true});
  for (const fmt of ['16x9', '9x16']) {
    if (fmt === '9x16') await llamar('cambiar_formato', {formato: '9:16'});
    const {j} = await llamar('revisar_proyecto');
    console.log(`${fmt}: ${j.resultado} · nota ${j.direccion?.total}${j.fallos?.length ? ` · ${JSON.stringify(j.fallos)}` : ''}`);
    writeFileSync(join(RAIZ, '.tmp', `epocas-muestra.${fmt}${SUFIJO}.json`), JSON.stringify(await pagina.evaluate(() => window.mm.p), null, 1));
    const {r} = await llamar('hoja_de_contactos', {tiempos});
    const img = r.content.find((c) => c.type === 'image');
    writeFileSync(join(RAIZ, 'docs', 'img', `epoca-muestra-${fmt}${SUFIJO}.jpg`), Buffer.from(img.data, 'base64'));
  }
} finally {
  await navegador.close();
  await cliente.close();
}
