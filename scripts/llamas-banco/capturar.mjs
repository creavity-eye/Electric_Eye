// Ráfagas del banco de llamas a PNG: node scripts/llamas-banco/capturar.mjs <puerto> <salida> [tomas] [n] [lado]
// (con flock /tmp/claude-0/chromium.lock). Escribe <salida>/<toma>/fNN.png y <salida>/ms.json (ms medio de render).
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const [puerto = '5181', salida = '.tmp/llamas/banco', tomas = 'despegue,ascenso,separacion,vuelta,aterrizaje', n = '6', lado = '640'] = process.argv.slice(2);
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const ms = {};
try {
  for (const toma of tomas.split(',')) {
    const pag = await nav.newPage({viewport: {width: +lado, height: +lado}});
    pag.on('pageerror', (e) => console.log('error:', e.message));
    await pag.goto(`http://127.0.0.1:${puerto}/scripts/llamas-banco/index.html?toma=${toma}&n=${n}&w=${lado}&h=${lado}`, {waitUntil: 'commit', timeout: 300000});
    await pag.waitForFunction(() => window.listo === true || window.error, null, {timeout: 600000});
    const err = await pag.evaluate(() => window.error);
    if (err) { console.log('FALLO', toma, err); process.exitCode = 1; await pag.close(); continue; }
    const r = await pag.evaluate(() => ({fotos: window.fotos, ms: window.ms}));
    const dir = join(salida, toma);
    mkdirSync(dir, {recursive: true});
    r.fotos.forEach((u, i) => writeFileSync(join(dir, `f${String(i + 1).padStart(2, '0')}.png`), Buffer.from(u.split(',')[1], 'base64')));
    ms[toma] = +r.ms.toFixed(1);
    console.log(toma, `${r.fotos.length} fotogramas, ${ms[toma]} ms/fotograma`);
    await pag.close();
  }
} finally {
  await nav.close();
  mkdirSync(salida, {recursive: true});
  writeFileSync(join(salida, 'ms.json'), JSON.stringify(ms));
}
