// Ruedas y orugas (src/ruedas3d.ts): informe de lo reconocido en cada pieza de tierra y fotos de lado con dos recorridos.
// Uso: npx vite --port <p> y luego PUERTO=<p> node scripts/ruedas-3d/capturar.mjs [clave …]
//   → docs/img/p3d-ruedas-<clave>.jpg (arriba, recorrido 0; abajo, recorrido 0,04 largos) y el informe en la consola.
import {chromium} from 'playwright-core';
import {execFileSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';

const puerto = process.env.PUERTO ?? '5893';
mkdirSync('.tmp', {recursive: true});
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
try {
  const pag = await nav.newPage({viewport: {width: 1280, height: 720}});
  pag.on('pageerror', (e) => console.log('error:', e.message));
  await pag.goto(`http://localhost:${puerto}/scripts/ruedas-3d/index.html`, {timeout: 600000});
  await pag.waitForFunction(() => window.listo === true, null, {timeout: 600000});
  const inf = await pag.evaluate(() => window.informe());
  const sin = inf.filter((x) => !x.animables);
  console.log(`${inf.length} piezas de tierra; ${inf.length - sin.length} con algo que gira`);
  for (const x of inf) console.log(`  ${x.clave.padEnd(28)} ejes ${x.ejes ?? '-'} ruedas ${x.ruedas ?? '-'} orugas ${x.orugas ?? '-'}`);
  for (const clave of process.argv.slice(2)) {
    for (const [k, d] of [[0, 0], [1, 0.04]]) {
      await pag.evaluate(([c, r]) => window.foto(c, r), [clave, d]);
      await pag.screenshot({path: `.tmp/rueda-${k}.png`});
    }
    const salida = `docs/img/p3d-ruedas-${clave}.jpg`;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', '.tmp/rueda-0.png', '-i', '.tmp/rueda-1.png', '-filter_complex',
      '[0]crop=1280:330:0:300[a];[1]crop=1280:330:0:300[b];[a][b]vstack', '-q:v', '3', salida]);
    console.log('  →', salida);
  }
} finally {
  await nav.close();
}
