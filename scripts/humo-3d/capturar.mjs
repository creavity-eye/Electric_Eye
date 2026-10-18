// Captura del banco del humo (scripts/humo-3d) con Chromium sin GPU. Uso: npx vite --port <p> y luego
//   PUERTO=<p> node scripts/humo-3d/capturar.mjs "<nombre>|<consulta>" …   → docs/img/<nombre>.jpg
import {chromium} from 'playwright-core';

const puerto = process.env.PUERTO ?? '5893';
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
try {
  for (const trabajo of process.argv.slice(2)) {
    const [nombre, consulta] = trabajo.split('|');
    const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
    pag.on('pageerror', (e) => console.log('error:', e.message));
    await pag.goto(`http://localhost:${puerto}/scripts/humo-3d/index.html?${consulta ?? ''}`, {timeout: 300000});
    await pag.waitForFunction(() => window.listo === true, null, {timeout: 300000});
    await pag.screenshot({path: `docs/img/${nombre}.jpg`, type: 'jpeg', quality: 88});
    console.log('  →', `docs/img/${nombre}.jpg`);
    await pag.close();
  }
} finally {
  await nav.close();
}
