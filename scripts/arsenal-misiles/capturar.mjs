// Captura del arsenal de misiles, lanzadores y defensa antiaérea con Chromium sin interfaz.
// Uso: npx vite --port 5805 --strictPort (en la raíz del worktree) y luego: node scripts/arsenal-misiles/capturar.mjs [vistas...]
// Escribe docs/img/arsenal-misiles.jpg y docs/img/arsenal-misiles-detalle-*.jpg, e imprime triángulos y medidas.
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5805';
const todas = ['catalogo', 's400', 'patriot', 'hwasong', 'iran']; // 'paises' (HIMARS con la pintura de cada usuario) solo a petición
const vistas = process.argv.slice(2).length ? process.argv.slice(2) : todas;
const salida = (v) => (v === 'catalogo' ? 'arsenal-misiles.jpg' : `arsenal-misiles-detalle-${v}.jpg`);

const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const vista of vistas) {
    const pagina = await navegador.newPage({viewport: {width: 1920, height: 1080}});
    pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${vista}] ${m.type()}: ${m.text()}`); });
    pagina.on('pageerror', (e) => console.log(`[${vista}] pageerror: ${e.message}`));
    await pagina.goto(`http://localhost:${puerto}/scripts/arsenal-misiles/index.html?vista=${vista}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
    if (vista === 'catalogo') console.log(JSON.stringify(await pagina.evaluate(() => window.informe)));
    await pagina.screenshot({path: join(raiz, 'docs', 'img', salida(vista)), type: 'jpeg', quality: 88});
    console.log(`${vista} → docs/img/${salida(vista)}`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
