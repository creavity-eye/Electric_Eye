// 9:16 de las batallas a partir de su proyecto 16:9 ya revisado (scripts/plantillas/proyectos/batalla-historica-<id>.16x9.json):
// abrir_proyecto → cambiar_formato 9:16 → verticalBatalla (servidor/batallas.mjs) → recortar_vidas → revisar_proyecto →
// guarda el .9x16.json. Es lo mismo que hace scripts/plantillas/prueba.mjs tras el 16:9, sin rehacer el montaje ni la hoja
// (con la máquina cargada y sin tarjeta gráfica, el montaje + hoja de cada formato pasa de 20 min).
// Uso: npx vite --port 6971 --strictPort y luego PUERTO=6971 node scripts/plantillas/vertical-batallas.mjs id …
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {chromium} from 'playwright-core';
import {RAIZ} from '../qa-catalogo/comun.mjs';
import {buscarBatalla, idProyecto, verticalBatalla} from '../../servidor/batallas.mjs';

const PUENTE = process.env.EE_PUERTO ?? '6975';
const WEB = process.env.PUERTO ?? '6971';
const cliente = new Client({name: 'qa-vertical-batallas', version: '1.0.0'});
await cliente.connect(new StdioClientTransport({command: process.execPath, args: [join(RAIZ, 'servidor', 'mcp.mjs')],
  env: {...process.env, EE_PUERTO: PUENTE, EE_PUERTO_WEB: WEB}, stderr: 'inherit'}));
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const llamar = async (name, args = {}) => {
  const t0 = Date.now();
  const r = await cliente.callTool({name, arguments: args}, undefined, {timeout: 1800000});
  const t = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  if (r.isError) throw new Error(`${name}: ${t}`);
  console.log(`    ${name} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  let j = null;
  try { j = JSON.parse(t); } catch { /* texto */ }
  return {r, t, j};
};
let mal = 0;
try {
  const pag = await (await nav.newContext({viewport: {width: 1920, height: 1080}})).newPage();
  pag.on('console', (m) => { if (m.type() === 'error') console.log(`    consola: ${m.text().slice(0, 200)}`); });
  await pag.goto(`http://127.0.0.1:${WEB}/index.html?puente=${PUENTE}`, {waitUntil: 'load', timeout: 300000});
  await pag.click('[data-vista="editor"]', {timeout: 600000});
  for (let i = 0; ; i++) {
    try { await cliente.callTool({name: 'ver_estado', arguments: {}}); break; } catch (e) { if (i > 300) throw e; await pag.waitForTimeout(2000); }
  }
  for (const id of process.argv.slice(2)) {
    const b = buscarBatalla(id);
    const base = join(RAIZ, 'scripts', 'plantillas', 'proyectos', idProyecto(b));
    console.log(`${id}:`);
    await llamar('abrir_proyecto', {ruta: `${base}.16x9.json`});
    if (process.env.SOLO_REVISAR) { // solo revisa los dos proyectos ya guardados
      for (const f of ['16x9', '9x16']) {
        if (f === '9x16') await llamar('abrir_proyecto', {ruta: `${base}.9x16.json`});
        const {j} = await llamar('revisar_proyecto');
        const ok = j.resultado === 'Sin fallos.' && j.direccion?.total >= 9;
        if (!ok) mal++;
        console.log(`  ${ok ? 'ok ' : 'MAL'} ${id} ${f} · ${ok ? 'sin fallos' : JSON.stringify(j.fallos)} · nota ${j.direccion?.total}`);
      }
      continue;
    }
    await llamar('cambiar_formato', {formato: '9:16'});
    await verticalBatalla(b, llamar, () => pag.evaluate(() => window.mm.p));
    await llamar('recortar_vidas', {protagonistas: b.bandos.map((x) => x.bando)});
    const {j} = await llamar('revisar_proyecto');
    const p = await pag.evaluate(() => window.mm.p);
    const ok = j.resultado === 'Sin fallos.' && j.direccion?.total >= 9;
    if (!ok) mal++;
    writeFileSync(`${base}.9x16.json`, JSON.stringify(p, null, 1));
    console.log(`  ${ok ? 'ok ' : 'MAL'} ${id} 9x16 · ${j.resultado === 'Sin fallos.' ? 'sin fallos' : JSON.stringify(j.fallos)} · nota ${j.direccion?.total}`);
  }
} catch (e) {
  console.log(`  MAL ${e.message}`);
  mal++;
}
await nav.close();
await cliente.close();
process.exit(mal ? 1 : 0);
