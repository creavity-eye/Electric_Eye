// Prueba real de las plantillas del chat (public/plantillas-chat.json) en los DOS formatos, por el conector MCP como lo
// haría Claude siguiendo cada receta: plan → proyecto 16:9 → cámara de cine → elementos → revisar_proyecto → hoja de
// fotogramas; luego cambiar_formato 9:16 (reencuadre por foco, zona segura, reglas de cámara del reel) → revisar → hoja.
// Cada formato tiene que acabar «Sin fallos» y con nota de dirección >= 9. Escribe:
//   docs/img/plantilla-<id>-16x9.jpg y -9x16.jpg   (hojas de fotogramas)
//   scripts/plantillas/proyectos/<id>.16x9.json y .9x16.json  (los proyectos; los revisa scripts/noche/verificar.mjs y
//   los juzga scripts/juez-reel.mjs --proyectos=…)
// Uso: npx vite --port 6471 --strictPort (raíz del repo) y luego:
//   PUERTO=6471 node scripts/plantillas/prueba.mjs [id …]     (sin ids, las 11)
// No renderiza vídeos (docs/noche/tareas/_comun.md): solo fotogramas para las hojas.
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {chromium} from 'playwright-core';
import {teselaSintetica, TILEJSON_SINTETICO} from '../ciudades-2d/teselas-sinteticas.mjs';
import {RAIZ} from '../qa-catalogo/comun.mjs';
import {CASOS} from './casos.mjs';

const PUENTE = process.env.EE_PUERTO ?? '6472';
const WEB = process.env.PUERTO ?? '6471';
const SALIDA = join(RAIZ, 'scripts', 'plantillas', 'proyectos');
mkdirSync(SALIDA, {recursive: true});
const pedidos = process.argv.slice(2);
const teselaDe = (lon, lat, z) => {
  const n = 2 ** z;
  const r = (lat * Math.PI) / 180;
  return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)];
};

const cliente = new Client({name: 'qa-plantillas-formatos', version: '1.0.0'});
await cliente.connect(new StdioClientTransport({command: process.execPath, args: [join(RAIZ, 'servidor', 'mcp.mjs')],
  env: {...process.env, EE_PUERTO: PUENTE, EE_PUERTO_WEB: WEB, EE_TOPE_HOJAS: '999', EE_TOPE_VISTAS: '999'}, stderr: 'inherit'}));
const navegador = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const texto = (r) => r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
const resumen = [];
let fallos = 0;

/** Llama a una herramienta; falla si da error. Los «avisos» se enseñan (el chat los corrige; aquí deben ser cero). */
const llamar = async (name, args = {}) => {
  const r = await cliente.callTool({name, arguments: args}, undefined, {timeout: 1800000});
  const t = texto(r);
  assert.ok(!r.isError, `${name}: ${t}`);
  let j = null;
  try {
    j = JSON.parse(t);
  } catch {
    // texto suelto
  }
  if (j?.avisos?.length) console.log(`    avisos de ${name}: ${j.avisos.join(' | ')}`);
  return {r, t, j};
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
    // La ciudad sintética está sobre París: en Tokio se sirve la tesela de París que ocupa el mismo sitio respecto al centro
    // (como scripts/qa-catalogo/prueba-plantillas.mjs), para ver edificios y calles sin red.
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
  await pagina.goto(`http://127.0.0.1:${WEB}/index.html?puente=${PUENTE}`, {waitUntil: 'load', timeout: 300000});
  // Con la máquina cargada (varias pruebas a la vez, sin tarjeta gráfica) el editor tarda más de los 30 s por defecto de
  // Playwright en pintar su pestaña: antes la prueba moría aquí (pulido 9:16, hojas de energía, frente y ranking).
  await pagina.click('[data-vista="editor"]', {timeout: 600000});
  for (let i = 0; ; i++) {
    try {
      await cliente.callTool({name: 'ver_estado', arguments: {}});
      break;
    } catch (e) {
      if (i > 300) throw e;
      await pagina.waitForTimeout(2000);
    }
  }
  const ctx = {llamar, pagina};

  /** Revisa, guarda el proyecto y hace la hoja del formato actual. */
  const formato = async (caso, fmt) => {
    // Paso de revisión del chat: vida por guion y lectura real (recortar_vidas), luego revisar_proyecto.
    await llamar('recortar_vidas', {protagonistas: caso.protagonistas ?? []});
    const {j} = await llamar('revisar_proyecto');
    const p = await pagina.evaluate(() => window.mm.p);
    writeFileSync(join(SALIDA, `${caso.id}.${fmt}.json`), JSON.stringify(p, null, 1));
    // EE_SIN_HOJA=1: solo revisión y proyecto (la hoja con swiftshader puede pasar de 20 min por formato).
    if (process.env.EE_SIN_HOJA) {
      const nota = j.direccion?.total;
      const ok = j.resultado === 'Sin fallos.' && nota >= 9;
      console.log(`  ${ok ? 'ok ' : 'MAL'} ${caso.id} ${fmt} · ${ok ? 'sin fallos' : JSON.stringify(j.fallos)} · nota ${nota} (sin hoja)`);
      return {ok, nota, fallos: j.fallos};
    }
    const tiempos = caso.hoja ?? Array.from({length: 6}, (_, i) => +((p.duracion * (i + 0.5)) / 6).toFixed(1));
    // Sin tarjeta gráfica y con la máquina cargada, el mapa puede tardar más de 60 s en cargar: hasta tres intentos.
    let r;
    for (let i = 0; ; i++) {
      try {
        ({r} = await llamar('hoja_de_contactos', {tiempos}));
        break;
      } catch (e) {
        if (i >= 2) throw e;
        console.log(`    hoja: reintento (${e.message.slice(0, 80)})`);
        if (/no está abierto|no respondió/.test(e.message)) throw e; // el proyecto se pierde al recargar: se repite el caso
      }
    }
    const img = r.content.find((c) => c.type === 'image');
    writeFileSync(join(RAIZ, 'docs', 'img', `plantilla-${caso.id}-${fmt}.jpg`), Buffer.from(img.data, 'base64'));
    const nota = j.direccion?.total;
    const ok = j.resultado === 'Sin fallos.' && nota >= 9;
    console.log(`  ${ok ? 'ok ' : 'MAL'} ${caso.id} ${fmt} · ${j.resultado === 'Sin fallos.' ? 'sin fallos' : JSON.stringify(j.fallos)} · ` +
      `nota ${nota}${ok ? '' : ` · baja: ${JSON.stringify(j.direccion?.lo_que_mas_baja)}`}`);
    return {ok, nota, fallos: j.fallos};
  };

  /** Si la pestaña del editor se cuelga o se cae (sin tarjeta gráfica, un render largo puede tumbarla), se recarga. */
  const reabrir = async () => {
    await pagina.reload({waitUntil: 'load', timeout: 300000}).catch(() => undefined);
    await pagina.click('[data-vista="editor"]', {timeout: 600000}).catch(() => undefined);
    for (let i = 0; i < 90; i++) {
      try {
        await cliente.callTool({name: 'ver_estado', arguments: {}});
        return;
      } catch {
        await pagina.waitForTimeout(2000);
      }
    }
  };
  const caida = (e) => /no está abierto|no respondió|Target crashed|closed/i.test(e.message);

  for (const caso of CASOS.filter((c) => !pedidos.length || pedidos.includes(c.id))) {
    console.log(`\n${caso.id}: ${caso.pedido}`);
    for (let intento = 0; intento < 2; intento++) try {
      await caso.montar(ctx);
      let h, v;
      if (caso.empiezaVertical) {
        // Pieza nacida en 9:16 (los reels de 90 s de scripts/reel-maestro): primero el vertical, luego el horizontal.
        v = await formato(caso, '9x16');
        await llamar('cambiar_formato', {formato: '16:9'});
        h = await formato(caso, '16x9');
      } else {
        h = await formato(caso, '16x9');
        // EE_SOLO_16X9=1: el 9:16 aparte con scripts/plantillas/vertical-batallas.mjs (cambiar_formato aquí puede colgarse
        // más de 15 min con la máquina cargada; docs/APRENDIZAJES.md).
        if (process.env.EE_SOLO_16X9) v = h;
        else {
          await llamar('cambiar_formato', {formato: '9:16'});
          if (caso.vertical) await caso.vertical(ctx);
          v = await formato(caso, '9x16');
        }
      }
      if (!h.ok || !v.ok) fallos++;
      resumen.push({id: caso.id, horizontal: h, vertical: v});
      break;
    } catch (e) {
      if (intento === 0 && caida(e)) {
        console.log(`    el editor se cayó (${e.message.slice(0, 80)}): recargo y repito`);
        await reabrir();
        continue;
      }
      fallos++;
      console.log(`  MAL ${caso.id}: ${e.message}`);
      resumen.push({id: caso.id, error: e.message});
      if (caida(e)) await reabrir();
      break;
    }
  }
} finally {
  await navegador.close();
  await cliente.close();
}
mkdirSync(join(RAIZ, '.tmp'), {recursive: true});
writeFileSync(join(RAIZ, '.tmp', 'plantillas-resumen.json'), JSON.stringify(resumen, null, 1));
console.log(fallos ? `\n${fallos} plantillas con fallos` : '\ntodas las plantillas, sin fallos y con nota >= 9 en 16:9 y 9:16');
process.exit(fallos ? 1 : 0);
