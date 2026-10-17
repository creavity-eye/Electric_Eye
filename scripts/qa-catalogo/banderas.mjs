// Prueba de banderas: que en buques, blindados, aviones y demás piezas que no son misiles cada calco de bandera se lea
// derecho (arriba de la imagen hacia arriba en los costados) y no espejado desde la cara que se ve. Las enseñas de tela
// (dos caras) se miden aparte: el paño se ve del derecho por un costado y del revés por el otro, como una bandera real.
// Uso: npx vite --port 5931 --strictPort (raíz) y node scripts/qa-catalogo/banderas.mjs → .tmp/banderas.json + resumen.
import {mkdirSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const puerto = process.env.PUERTO ?? '5931';
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const pag = await nav.newPage();
pag.on('pageerror', (e) => console.log('error:', e.message));
await pag.goto(`http://localhost:${puerto}/scripts/qa-catalogo/banderas.html`, {waitUntil: 'commit', timeout: 600000});
await pag.waitForFunction(() => window.listo === true, null, {timeout: 900000});
const {salida, errores} = await pag.evaluate(() => window.resultado);
await nav.close();
mkdirSync('.tmp', {recursive: true});
writeFileSync('.tmp/banderas.json', JSON.stringify(salida, null, 1));
const malas = salida.filter((m) => !m.doble && (m.derecho < 0.5 || (m.cara === 'vertical' && m.arriba < 0.7)));
const telas = salida.filter((m) => m.doble);
console.log(`calcos de bandera medidos: ${salida.length} (${new Set(salida.map((m) => m.clave)).size} piezas); errores: ${errores.length}`);
for (const e of errores) console.log('  ', e);
console.log(`mal orientados (de lado, boca abajo o espejados): ${malas.length}`);
const porClave = new Map();
for (const m of malas) porClave.set(`${m.clave} · ${m.textura.split('|').slice(0, 2).join('|')} · ${m.cara} arriba ${m.arriba} derecho ${m.derecho} n ${m.normal}`, m);
for (const k of porClave.keys()) console.log('  ', k);
console.log(`enseñas de tela (dos caras): ${telas.length}; con la vaina en el asta: u hacia popa (−y)`);
const telaMal = telas.filter((m) => m.u[1] > -0.7 || m.arriba < 0.7);
for (const k of new Set(telaMal.map((m) => `${m.clave} u ${m.u} arriba ${m.arriba}`))) console.log('  ', k);
console.log(`enseñas con la vaina lejos del asta o de lado: ${telaMal.length}`);
