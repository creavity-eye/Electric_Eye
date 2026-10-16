// Prueba de punta a punta de la herramienta MCP `ciudad`: arranca el conector (servidor/mcp.mjs) con su puente en otro
// puerto, abre el editor en Chromium (con las teselas SINTÉTICAS de teselas-sinteticas.mjs) y llama a la herramienta.
// Comprueba: la herramienta existe; una ciudad fuera del catálogo da un error útil; ciudad({nombre: 'París'}) enciende
// el plano, añade «© OpenStreetMap» a la fuente, monta el plano de establecimiento y devuelve hitos con sus claves;
// revisar_proyecto no marca la atribución; y una captura del editor tras la llamada (docs/img/ciudades-2d-mcp.jpg).
// Uso: npx vite --port 5811 --strictPort (raíz del repo) y luego: node scripts/ciudades-2d/prueba-mcp.mjs
import assert from 'node:assert/strict';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {chromium} from 'playwright-core';
import {teselaSintetica, TILEJSON_SINTETICO} from './teselas-sinteticas.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUENTE = process.env.EE_PUERTO ?? '5812';
const WEB = process.env.PUERTO ?? '5811';

const cliente = new Client({name: 'prueba-ciudades', version: '1.0.0'});
await cliente.connect(new StdioClientTransport({command: process.execPath, args: [join(raiz, 'servidor', 'mcp.mjs')],
  env: {...process.env, EE_PUERTO: PUENTE, EE_PUERTO_WEB: WEB}, stderr: 'inherit'}));

const navegador = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const texto = (r) => r.content.map((c) => c.text).join('\n');
let fallos = 0;
const caso = async (nombre, fn) => {
  try {
    await fn();
    console.log(`  ok   ${nombre}`);
  } catch (e) {
    fallos++;
    console.log(`  MAL  ${nombre}: ${e.message}`);
  }
};
try {
  const contexto = await navegador.newContext({viewport: {width: 1920, height: 1080}});
  await contexto.route('https://tiles.openfreemap.org/**', async (ruta) => {
    const u = new URL(ruta.request().url());
    if (u.pathname === '/planet') {
      return ruta.fulfill({status: 200, contentType: 'application/json', headers: {'Access-Control-Allow-Origin': '*'},
        body: JSON.stringify(TILEJSON_SINTETICO('https://tiles.openfreemap.org/sint'))});
    }
    const m = /^\/sint\/(\d+)\/(\d+)\/(\d+)\.pbf$/.exec(u.pathname);
    return m ? ruta.fulfill({status: 200, contentType: 'application/x-protobuf', headers: {'Access-Control-Allow-Origin': '*'},
      body: Buffer.from(teselaSintetica(+m[1], +m[2], +m[3]))}) : ruta.fulfill({status: 404, body: ''});
  });
  const pagina = await contexto.newPage();
  pagina.on('pageerror', (e) => console.log(`[editor] pageerror: ${e.message}`));
  await pagina.goto(`http://localhost:${WEB}/index.html?puente=${PUENTE}`, {waitUntil: 'load', timeout: 300000});
  await pagina.click('[data-vista="editor"]');
  // El editor se conecta al puente por WebSocket: se espera a que ver_estado responda.
  for (let i = 0; ; i++) {
    try {
      await cliente.callTool({name: 'ver_estado', arguments: {}});
      break;
    } catch (e) {
      if (i > 60) throw e;
      await pagina.waitForTimeout(2000);
    }
  }

  await caso('la herramienta ciudad está registrada', async () => {
    const {tools} = await cliente.listTools();
    const t = tools.find((x) => x.name === 'ciudad');
    assert.ok(t, 'no está');
    assert.deepEqual(Object.keys(t.inputSchema.properties).sort(), ['camara', 'desde', 'duracion', 'estilo', 'nombre']);
  });
  await caso('ciudad fuera del catálogo: error con sugerencias', async () => {
    const r = await cliente.callTool({name: 'ciudad', arguments: {nombre: 'Atlántida'}});
    assert.ok(r.isError, 'debía fallar');
    assert.match(texto(r), /no está en el catálogo/);
  });
  let res;
  await caso('ciudad({nombre: "París", estilo: "atlas"})', async () => {
    await cliente.callTool({name: 'escribir_plan', arguments: {plan: 'Prueba: París en el plano de ciudad, un plano de 6 s.'}});
    await cliente.callTool({name: 'nuevo_proyecto', arguments: {nombre: 'Prueba ciudad', duracion: 6}});
    const r = await cliente.callTool({name: 'ciudad', arguments: {nombre: 'paris', estilo: 'atlas'}});
    assert.ok(!r.isError, texto(r));
    res = JSON.parse(texto(r));
    assert.equal(res.ciudad, 'París');
    assert.match(res.plano_de_ciudad, /encendido/);
    assert.match(res.fuente, /© OpenStreetMap/);
    assert.ok(res.hitos.some((h) => h.modelo === 'torre-eiffel' && h.en[0] === 2.2945), 'falta la torre Eiffel');
    assert.ok(res.planos?.length >= 1, 'sin planos');
    assert.match(res.poblacion, /~2015, ±25 %/);
    const estado = JSON.parse(texto(await cliente.callTool({name: 'ver_estado', arguments: {}})));
    assert.equal(estado.opciones.ciudad, true);
    assert.ok(Math.abs(estado.camara[0].centro[0] - 2.34) < 0.01, 'la cámara no está en París');
  });
  await caso('revisar_proyecto no pide la atribución de OSM (ya está)', async () => {
    const r = texto(await cliente.callTool({name: 'revisar_proyecto', arguments: {}}));
    assert.doesNotMatch(r, /OpenStreetMap/);
  });
  await caso('Washington: hito "capitolio" y Nueva York: "empire-state"', async () => {
    const w = JSON.parse(texto(await cliente.callTool({name: 'ciudad', arguments: {nombre: 'Washington', camara: 'ninguna'}})));
    assert.ok(w.hitos.some((h) => h.modelo === 'capitolio'));
    const n = JSON.parse(texto(await cliente.callTool({name: 'ciudad', arguments: {nombre: 'New York', camara: 'ninguna'}})));
    assert.ok(n.hitos.some((h) => h.modelo === 'empire-state'));
    // Se vuelve a París para la captura.
    await cliente.callTool({name: 'ciudad', arguments: {nombre: 'París'}});
  });
  // Vista del editor tras la herramienta (cámara en la primera toma, plano de ciudad con teselas sintéticas).
  await pagina.waitForTimeout(25000);
  await pagina.screenshot({path: join(raiz, 'docs', 'img', 'ciudades-2d-mcp.jpg'), type: 'jpeg', quality: 84});
  console.log('  → docs/img/ciudades-2d-mcp.jpg');
} finally {
  await navegador.close();
  await cliente.close();
}
console.log(fallos ? `${fallos} fallos` : 'todo bien');
process.exit(fallos ? 1 : 0);
