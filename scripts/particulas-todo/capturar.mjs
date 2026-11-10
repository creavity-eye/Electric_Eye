// Uso: npx vite --port 8941 (raíz) y node scripts/particulas-todo/capturar.mjs <prefijo> caso:t1,t2 …
// → .tmp/particulas-todo/<prefijo>-<caso>-t<t>.png
import {mkdirSync} from 'node:fs';
import {chromium} from 'playwright-core';
const [prefijo, ...trabajos] = process.argv.slice(2);
mkdirSync('.tmp/particulas-todo', {recursive: true});
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
try {
  for (const tr of trabajos) {
    const [caso, ts] = tr.split(':');
    const pag = await nav.newPage({viewport: {width: 960, height: 540}});
    pag.on('pageerror', (e) => console.log('error:', e.message));
    await pag.goto(`${process.env.BASE ?? 'http://localhost:8941'}/scripts/particulas-todo/index.html?caso=${caso}&t=0.01`);
    await pag.waitForFunction(() => window.listo === true, null, {timeout: 120000});
    for (const t of ts.split(',').map(Number)) {
      const t0 = Date.now();
      await pag.evaluate((x) => window.avanzar(x), t);
      const f = `.tmp/particulas-todo/${prefijo}-${caso}-t${t}.png`;
      await pag.screenshot({path: f});
      console.log(f, `${Date.now() - t0} ms`);
    }
    await pag.close();
  }
} finally { await nav.close(); }
