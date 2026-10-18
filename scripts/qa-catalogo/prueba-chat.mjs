// Tres pedidos de chat de punta a punta con el conector MCP (servidor/mcp.mjs), como los haría Claude desde el chat:
// plan → proyecto → cámara → elementos → vista previa → revisar_proyecto. Cada pedido tiene que acabar «Sin fallos» y
// sin «avisos» en ninguna herramienta. Guarda la vista previa de cada uno en docs/img/qa-catalogo-chat-*.jpg.
//   1. «ataque de Irán a Israel con Shahed, Kheibar y Cúpula de Hierro»
//   2. «Tokio en 3D de noche» (con las teselas SINTÉTICAS de scripts/ciudades-2d/teselas-sinteticas.mjs: sin red)
//   3. «lanzamiento de Starship con reingreso»
// Uso: npx vite --port 5933 --strictPort (raíz del repo) y luego: node scripts/qa-catalogo/prueba-chat.mjs
import assert from 'node:assert/strict';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {chromium} from 'playwright-core';
import {teselaSintetica, TILEJSON_SINTETICO} from '../ciudades-2d/teselas-sinteticas.mjs';
import {RAIZ} from './comun.mjs';

const PUENTE = process.env.EE_PUERTO ?? '5937';
const teselaDe = (lon, lat, z) => {
  const n = 2 ** z;
  const r = (lat * Math.PI) / 180;
  return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)];
};
const WEB = process.env.PUERTO ?? '5933';

const cliente = new Client({name: 'qa-catalogo-chat', version: '1.0.0'});
await cliente.connect(new StdioClientTransport({command: process.execPath, args: [join(RAIZ, 'servidor', 'mcp.mjs')],
  env: {...process.env, EE_PUERTO: PUENTE, EE_PUERTO_WEB: WEB}, stderr: 'inherit'}));
const navegador = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const texto = (r) => r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
const errores = [];
let fallos = 0;
const resumen = [];

/** Llama a una herramienta; falla si da error o si devuelve «avisos». */
const llamar = async (name, args = {}) => {
  const r = await cliente.callTool({name, arguments: args}, undefined, {timeout: 900000});
  const t = texto(r);
  assert.ok(!r.isError, `${name}: ${t}`);
  let j = null;
  try {
    j = JSON.parse(t);
  } catch {
    // texto suelto
  }
  if (j?.avisos?.length) throw new Error(`${name} devolvió avisos: ${j.avisos.join(' | ')}`);
  return {r, t, j};
};
const vista = async (nombre, tiempos) => {
  const {r} = await llamar('vista_previa', {tiempos, maxAncho: 1280});
  const img = r.content.find((c) => c.type === 'image');
  writeFileSync(join(RAIZ, 'docs', 'img', `qa-catalogo-chat-${nombre}.jpg`), Buffer.from(img.data, 'base64'));
  console.log(`    → docs/img/qa-catalogo-chat-${nombre}.jpg`);
};
const revisar = async () => {
  const {j} = await llamar('revisar_proyecto');
  assert.equal(j.resultado, 'Sin fallos.', `revisar_proyecto: ${JSON.stringify(j.fallos)}`);
  if (j.direccion?.total < 9) console.log('  dirección por debajo de 9:', JSON.stringify(j.direccion).slice(0, 900));
  return j.direccion;
};
// SOLO=texto: repite solo los pedidos cuyo nombre lo contiene y fusiona el resultado en .tmp/qa-catalogo/chat.json.
const caso = async (nombre, fn) => {
  if (process.env.SOLO && !nombre.includes(process.env.SOLO)) return;
  const antes = errores.length;
  try {
    const d = await fn();
    const consola = errores.slice(antes);
    assert.equal(consola.length, 0, `errores de consola: ${consola.join(' | ')}`);
    console.log(`  ok   ${nombre}${d ? ` · dirección ${d.total}` : ''}`);
    resumen.push({pedido: nombre, estado: 'ok', direccion: d?.total});
  } catch (e) {
    fallos++;
    console.log(`  MAL  ${nombre}: ${e.message}`);
    resumen.push({pedido: nombre, estado: 'mal', motivo: e.message});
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
    if (!m) return ruta.fulfill({status: 404, body: ''});
    // La ciudad sintética está sobre París: en Tokio se sirve la tesela de París que ocupa el mismo sitio respecto al
    // centro (edificios, calles y agua bajo la Torre de Tokio), para probar edificios y vida de calle sin red.
    let [z, x, y] = [+m[1], +m[2], +m[3]];
    if (x > teselaDe(100, 0, z)[0]) {
      const [tx, ty] = teselaDe(139.745, 35.6586, z);
      const [px, py] = teselaDe(2.34, 48.858, z);
      [x, y] = [x - tx + px, y - ty + py];
    }
    return ruta.fulfill({status: 200, contentType: 'application/x-protobuf', headers: {'Access-Control-Allow-Origin': '*'},
      body: Buffer.from(teselaSintetica(z, x, y))});
  });
  const pagina = await contexto.newPage();
  pagina.on('pageerror', (e) => errores.push(`pageerror: ${e.message}`));
  pagina.on('console', (m) => {
    if (m.type() !== 'error') return;
    const u = m.location()?.url ?? '';
    if (/\/api\/(render|chat)\/|marca-propia|trabajos|retratos|wikimedia|Failed to load resource/.test(m.text() + u)) return;
    errores.push(m.text().slice(0, 300));
  });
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

  await caso('«ataque de Irán a Israel con Shahed, Kheibar y Cúpula de Hierro»', async () => {
    await llamar('escribir_plan', {plan: 'Irán ataca a Israel (16:9, 15 s).\n1. Región: Kheibar y Shahed salen de Irán hacia Israel.\n' +
      '2. Israel: la Cúpula de Hierro intercepta la salva.\n3. Cierre sobre Tel Aviv con los lanzadores en su sitio.'});
    await llamar('nuevo_proyecto', {nombre: 'Irán ataca a Israel', duracion: 15});
    await llamar('planos_de_camara', {planos: [
      {tipo: 'establecer', desde: 0, duracion: 5, centro: [41.3, 32.6], zoom: 4.8, rumbo: 6},
      {tipo: 'acercar', desde: 5, duracion: 5, centro: [35.0, 31.9], zoom: 7.2, hasta_centro: [34.9, 31.95], zoom_final: 7.5, rumbo: 18},
      {tipo: 'orbita', desde: 10, duracion: 5, centro: [34.85, 32.0], zoom: 7.8, rumbo: 30, velocidad: 0.8},
    ]});
    const {j} = await llamar('anadir_elementos', {elementos: [
      {tipo: 'pais', pais: 'Irán', color: 'adversario', bando: 'Irán', desde: 0.3},
      {tipo: 'pais', pais: 'Israel', color: 'aliado', bando: 'Israel', desde: 0.3},
      {tipo: 'leyenda', desde: 0.6},
      {tipo: 'ataque', modo: 'balistico', origen: [47.07, 34.31], destino: [34.78, 32.08], modelo: 'Kheibar', pais: 'Irán',
        color: 'adversario', desde: 0.8, duracion: 6, nombre: 'Kheibar Shekan'},
      {tipo: 'ruta', puntos: [[47.07, 34.31], [41.0, 33.0], [35.3, 31.9]], movil: 'Shahed', paisMovil: 'Irán', color: 'adversario',
        trazo: 6, desde: 0.5, hasta: 10, nombre: 'Shahed-136'},
      {tipo: 'ataque', modo: 'cupula', origen: [35.6, 31.4], destino: [34.78, 32.08], defensa: [34.7, 31.85], cantidad: 4,
        color: 'adversario', desde: 6, duracion: 4, nombre: 'Salva contra la Cúpula'},
      {tipo: 'modelo', modelo: 'Cúpula de Hierro', pais: 'Israel', en: [34.66, 31.82], rumbo: 60, desde: 5.2, hasta: 15},
      {tipo: 'modelo', modelo: 'radar Cúpula', pais: 'Israel', en: [34.83, 31.7], rumbo: 60, desde: 5.4, hasta: 15},
    ]});
    assert.ok(j.elementos.length >= 8, 'faltan elementos');
    // Lo que pide revisar_proyecto en la primera vuelta (como el chat): una cifra medida y algo que entre con cada corte.
    const {j: km} = await llamar('medir', {puntos: [[47.07, 34.31], [34.78, 32.08]]});
    await llamar('anadir_elementos', {elementos: [
      {tipo: 'texto', en: [41.2, 34.6], texto: `${km.texto} hasta Tel Aviv`, tamano: 18, desde: 1.2, hasta: 5},
      {tipo: 'texto', en: [35.3, 31.35], texto: 'Alcance: 4–70 km', tamano: 18, desde: 10, hasta: 15},
    ]});
    await vista('iran-israel', [3, 8, 12.5]);
    return revisar();
  });

  await caso('«Tokio en 3D de noche»', async () => {
    await llamar('escribir_plan', {plan: 'Tokio en 3D de noche (16:9, 8 s).\n1. Establecer sobre la Torre de Tokio con los edificios ' +
      'de OpenStreetMap en 3D, ventanas encendidas y alumbrado.'});
    await llamar('nuevo_proyecto', {nombre: 'Tokio de noche', duracion: 8});
    // El pedido tal cual: «… de noche» basta para encender las ventanas (sin pasar noche: true).
    const {j} = await llamar('ciudad', {nombre: 'Tokio en 3D de noche', duracion: 8});
    assert.equal(j.modo, '3d');
    await llamar('anadir_elementos', {elementos: [
      {tipo: 'titulo', texto: 'Tokio de noche', subtitulo: j.poblacion ?? 'Edificios de OpenStreetMap', desde: 0.6, hasta: 8}]});
    assert.equal(j.ciudad, 'Tokio');
    const estado = JSON.parse(texto(await cliente.callTool({name: 'ver_estado', arguments: {}})));
    assert.equal(estado.opciones.ciudad3d, true, 'sin ciudad 3D');
    assert.equal(estado.opciones.ciudadNoche, true, 'sin noche');
    // Edificios (src/ciudad-edificios3d.ts) y vida de calle (src/ciudad-vida3d.ts) van encendidos por defecto.
    const op = await pagina.evaluate(() => window.mm.p.opciones);
    assert.notEqual(op.vida3d, false, 'vida de calle apagada');
    assert.notEqual(op.arboles3d, false, 'sin árboles');
    await pagina.waitForTimeout(20000);
    await vista('tokio-noche', [1, 6]);
    return revisar();
  });

  await caso('«lanzamiento de Starship con reingreso»', async () => {
    await llamar('escribir_plan', {plan: 'Lanzamiento de Starship con reingreso (16:9).\n1. Despegue en Starbase y Max-Q.\n' +
      '2. Separación y regreso del Super Heavy a la torre.\n3. Órbita, reingreso con plasma y amerizaje en el Índico.'});
    await llamar('nuevo_proyecto', {nombre: 'Starship: lanzamiento y reingreso', duracion: 66});
    const {j} = await llamar('anadir_elementos', {elementos: [
      {tipo: 'lanzamiento', modelo: 'starship', origen: [-97.157, 25.997], desde: 0.5, regreso: 'torre'},
    ]});
    const p = await pagina.evaluate(() => window.mm.p);
    const m = p.elementos.find((e) => e.id === j.elementos[0].id);
    assert.ok(m?.modo === 'lanzamiento', 'no está la misión');
    assert.ok(m.fases.includes('reingreso'), `sin reingreso: ${JSON.stringify(m.fases)}`);
    // Planos sobre lo que va pasando (como scripts/starship-mision/capturar.mjs): la posición de la nave y del propulsor
    // en cada segundo sale de posicionMision (src/mision-starship.ts).
    const pos = await pagina.evaluate(async () => {
      const m = await import('/src/mision-starship.ts');
      const o = [-97.157, 25.997];
      const en = (s, q) => m.posicionMision(o, 97.6, s - 0.5)[q].slice(0, 2).map((v) => +v.toFixed(3));
      return {maxq: en(10.1, 'nave'), regreso: en(25, 'propulsor'), orbita: en(37.1, 'nave'), reingreso: en(50.5, 'nave'), reingreso2: en(54.5, 'nave'),
        amerizaje: en(60.2, 'nave')};
    });
    await llamar('planos_de_camara', {planos: [
      {tipo: 'establecer', desde: 0, duracion: 5, centro: [-97.157, 25.997], zoom: 9, rumbo: -8, inclinacion: 55},
      {tipo: 'establecer', desde: 5, duracion: 4.5, centro: [-97.157, 25.997], zoom: 8.6, rumbo: 12, inclinacion: 55},
      {tipo: 'establecer', desde: 9.5, duracion: 4, centro: pos.maxq, zoom: 8.4, rumbo: -10, inclinacion: 55},
      {tipo: 'establecer', desde: 13.5, duracion: 4, centro: pos.maxq, zoom: 7.9, rumbo: 14, inclinacion: 50},
      // Separación en caliente a ~67 km con la cámara de seguimiento (src/camara.ts): va con la nave, el mapa debajo.
      {tipo: 'seguir_vehiculo', objetivo: 'starship', desde: 17.5, duracion: 4.5, zoom: 11.6, rumbo: -30, inclinacion: 62},
      {tipo: 'establecer', desde: 22, duracion: 4.5, centro: pos.regreso, zoom: 7.9, rumbo: 10, inclinacion: 45},
      {tipo: 'establecer', desde: 26.5, duracion: 4.5, centro: pos.regreso, zoom: 7.5, rumbo: -20, inclinacion: 45},
      {tipo: 'establecer', desde: 31, duracion: 5.5, centro: [-97.157, 25.997], zoom: 9, rumbo: -8, inclinacion: 55},
      {tipo: 'establecer', desde: 36.5, duracion: 5, centro: pos.orbita, zoom: 6.6, rumbo: -6, inclinacion: 35},
      {tipo: 'establecer', desde: 41.5, duracion: 5.5, centro: pos.orbita, zoom: 6.3, rumbo: 14, inclinacion: 35},
      // Reingreso de cerca: la nave de panza con el plasma, a su altitud, sobre el Índico.
      {tipo: 'seguir_vehiculo', objetivo: 'starship', desde: 47, duracion: 5, zoom: 12.2, rumbo: 40, inclinacion: 60},
      {tipo: 'establecer', desde: 52, duracion: 5, centro: pos.reingreso2, zoom: 6.9, rumbo: 18, inclinacion: 25},
      {tipo: 'establecer', desde: 57, duracion: 4.5, centro: pos.amerizaje, zoom: 8.6, rumbo: 0, inclinacion: 50},
      {tipo: 'establecer', desde: 61.5, duracion: 4.5, centro: pos.amerizaje, zoom: 8.2, rumbo: 16, inclinacion: 50},
    ]});
    await llamar('anadir_elementos', {elementos: [
      {tipo: 'titulo', texto: 'Starship', subtitulo: '≈ 121 m de altura y 33 motores Raptor (SpaceX)', desde: 0.6, hasta: 6},
      {tipo: 'texto', en: [pos.maxq[0], pos.maxq[1] - 0.12], texto: 'Max-Q', tamano: 18, desde: 9.6, hasta: 13.4},
      {tipo: 'texto', en: [-97.157, 25.9], texto: 'Captura en la torre', tamano: 18, desde: 31.1, hasta: 36},
      {tipo: 'texto', en: [pos.orbita[0], pos.orbita[1] - 0.5], texto: 'Rumbo al Índico', tamano: 18, desde: 36.6, hasta: 41.4},
      {tipo: 'texto', en: [pos.reingreso2[0], pos.reingreso2[1] - 0.5], texto: 'Caída de panza', tamano: 18, desde: 52.1, hasta: 56.9},
      {tipo: 'texto', en: [pos.amerizaje[0], pos.amerizaje[1] + 0.35], texto: 'Amerizaje · ≈ 65 min', tamano: 20, desde: 57.2, hasta: 66},
      {tipo: 'texto', en: [-97.157, 25.93], texto: 'Despegue', tamano: 18, desde: 5.1, hasta: 9.4},
      {tipo: 'texto', en: [pos.maxq[0], pos.maxq[1] + 0.12], texto: 'Separación en caliente', tamano: 18, desde: 13.6, hasta: 17.4},
      {tipo: 'texto', en: [pos.regreso[0], pos.regreso[1] + 0.2], texto: 'Encendido de regreso', tamano: 18, desde: 22.1, hasta: 26.4},
      {tipo: 'texto', en: [pos.regreso[0] + 0.3, pos.regreso[1]], texto: 'Rumbo a Starbase', tamano: 18, desde: 26.6, hasta: 30.9},
      {tipo: 'texto', en: [pos.orbita[0], pos.orbita[1] + 0.5], texto: 'Fin de motores (SECO)', tamano: 18, desde: 41.6, hasta: 46.9},
      {tipo: 'texto', en: [pos.amerizaje[0], pos.amerizaje[1] - 0.15], texto: 'Salpicadura', tamano: 18, desde: 61.6, hasta: 66},
    ]});
    await vista('starship', [4.5, 19, 49.5, 61]);
    return revisar();
  });
} finally {
  await navegador.close();
  await cliente.close();
}
const fichero = join(RAIZ, '.tmp', 'qa-catalogo', 'chat.json');
const previo = process.env.SOLO && existsSync(fichero) ? JSON.parse(readFileSync(fichero, 'utf8')).filter((r) => !resumen.some((n) => n.pedido === r.pedido)) : [];
writeFileSync(fichero, JSON.stringify([...previo, ...resumen], null, 1));
console.log(fallos ? `${fallos} pedidos con fallos` : 'los 3 pedidos, sin fallos ni avisos');
process.exit(fallos ? 1 : 0);
