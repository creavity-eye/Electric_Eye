// Prueba del desplegable «Plantillas» en el editor real: cada opción rellena el cuadro del chat con su pedido.
// Uso: npx vite --port 6581 --strictPort y luego PUERTO=6581 node scripts/plantillas/desplegable.mjs
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
const L = JSON.parse(readFileSync(new URL('../../public/plantillas-chat.json', import.meta.url), 'utf8'));
const nav = await chromium.launch({executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
const pg = await nav.newPage({viewport: {width: 1600, height: 900}});
await pg.goto(`http://127.0.0.1:${process.env.PUERTO ?? 6581}/index.html`, {waitUntil: 'load', timeout: 300000});
await pg.click('[data-vista="editor"]').catch(() => {});
await pg.waitForFunction(() => document.querySelectorAll('#chat-plantillas option').length > 1, null, {timeout: 120000});
const ops = await pg.$$eval('#chat-plantillas option', (o) => o.map((x) => ({t: x.textContent, v: x.value})).filter((x) => x.v));
let mal = 0;
for (const o of ops) {
  await pg.selectOption('#chat-plantillas', {value: o.v});
  const v = await pg.$eval('#chat-form textarea', (t) => t.value).catch(() => null);
  if (v !== o.v) { mal++; console.log('MAL', o.t); }
}
const esperadas = L.reduce((n, t) => n + 1 + (t.ejemplo_vertical ? 1 : 0) + (t.variantes?.length ?? 0), 0);
console.log(`${ops.length} opciones (esperadas ${esperadas}), ${mal} mal`);
await pg.screenshot({path: new URL('../../.tmp/desplegable.png', import.meta.url).pathname});
await nav.close();
process.exit(mal || ops.length !== esperadas ? 1 : 0);
