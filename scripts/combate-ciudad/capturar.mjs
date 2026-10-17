// Capturas y GIF del combate en la ciudad 3D (src/efectos-combate.ts, src/dano-ciudad.ts) con Chromium sin GPU (SwiftShader),
// sobre el banco de la ciudad 3D (scripts/ciudades-3d, datos sintéticos de Midtown trasladados a Kiev, Tel Aviv o Teherán).
// Uso: npx vite --port 5841 --strictPort (desde la raíz) y luego:
//   node scripts/combate-ciudad/capturar.mjs "<nombre>|<consulta>|<t1,t2,…>"   → docs/img/combate-ciudad-<nombre>[-tN].jpg
//   node scripts/combate-ciudad/capturar.mjs --gif "<nombre>|<consulta>|<t0>:<t1>:<paso>"  → docs/img/combate-ciudad-<nombre>.gif
// La consulta es la del banco: lugar=kiev|telaviv|teheran, combate=impacto|balistico|crucero|interceptado|cupula|patriot,
// vista=noche, zoom, pitch, bearing, viento, radio, cantidad, duracion, tamano, desde.
import {mkdirSync, readdirSync, rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright-core';

const BASE = process.env.BASE ?? 'http://localhost:5841';
const args = process.argv.slice(2);
const gif = args[0] === '--gif';
const trabajos = gif ? args.slice(1) : args;
mkdirSync('.tmp', {recursive: true});
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
try {
  for (const trabajo of trabajos) {
    const [nombre, consulta, tiempos] = trabajo.split('|');
    const ancho = Number(process.env.ANCHO ?? (gif ? 960 : 1600)), alto = Number(process.env.ALTO ?? (gif ? 540 : 900));
    const pag = await nav.newPage({viewport: {width: ancho, height: alto}});
    pag.on('pageerror', (e) => console.log('error:', e.message));
    pag.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && !/elevation|terrarium|Failed to load/.test(m.text()) &&
      console.log('consola:', m.text().slice(0, 300)));
    const t0 = Date.now();
    await pag.goto(`${BASE}/scripts/ciudades-3d/index.html?rotulo=0&${consulta}`, {waitUntil: 'commit', timeout: 600000});
    await pag.waitForFunction(() => window.listo === true, null, {timeout: 900000, polling: 500});
    console.log(nombre, 'listo', `${((Date.now() - t0) / 1000).toFixed(1)} s`);
    let ts;
    if (gif) {
      const [a, b, paso] = tiempos.split(':').map(Number);
      ts = [];
      for (let t = a; t <= b + 1e-9; t += paso) ts.push(Math.round(t * 1000) / 1000);
    } else ts = tiempos ? tiempos.split(',').map(Number) : [null];
    const dir = `.tmp/gif-${nombre}`;
    if (gif) {
      rmSync(dir, {recursive: true, force: true});
      mkdirSync(dir, {recursive: true});
    }
    let k = 0;
    for (const t of ts) {
      if (t !== null) await pag.evaluate((x) => window.avanzar(x), t);
      await pag.waitForTimeout(300);
      if (gif) await pag.screenshot({path: `${dir}/f${String(k++).padStart(4, '0')}.png`, type: 'png'});
      else {
        const f = `docs/img/combate-ciudad-${nombre}${t === null ? '' : `-t${String(t).replace('.', '_')}`}.jpg`;
        await pag.screenshot({path: f, type: 'jpeg', quality: 88});
        console.log('  →', f);
      }
    }
    if (gif) {
      const salida = `docs/img/combate-ciudad-${nombre}.gif`;
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(process.env.FPS ?? 10), '-i', `${dir}/f%04d.png`,
        '-vf', 'split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=bayer:bayer_scale=3', '-loop', '0', salida]);
      console.log('  →', salida, `${readdirSync(dir).length} fotogramas`);
    }
    console.log('  info:', JSON.stringify(await pag.evaluate(() => window.combate?.()) ?? null).slice(0, 400));
    await pag.close();
  }
} finally {
  await nav.close();
}
