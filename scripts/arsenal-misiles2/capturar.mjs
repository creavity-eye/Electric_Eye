// Captura de los misiles emblemáticos por país con Chromium sin interfaz.
// Uso: npx vite --port 5829 --strictPort (en la raíz del worktree) y luego: node scripts/arsenal-misiles2/capturar.mjs [vistas...]
// Escribe docs/img/arsenal-misiles-paises.jpg y docs/img/arsenal-misiles-paises-detalle-*.jpg, e imprime triángulos y medidas.
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5829';
const todas = ['catalogo', 'tel', 'silo', 'iran']; // 'paises' (Neptune con la pintura de cada usuario) solo a petición
const vistas = process.argv.slice(2).length ? process.argv.slice(2) : todas;
// «revision=a,b,c» captura de cerca esas piezas en .tmp/revision.jpg (para revisarlas, no se publica).
const salida = (v) => (v.startsWith('revision') ? '../../.tmp/revision.jpg' : v === 'catalogo' ? 'arsenal-misiles-paises.jpg' : `arsenal-misiles-paises-detalle-${v}.jpg`);

const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const vista of vistas) {
    const pagina = await navegador.newPage({viewport: vista === 'catalogo' ? {width: 2560, height: 1440} : {width: 1920, height: 1080}});
    pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${vista}] ${m.type()}: ${m.text()}`); });
    pagina.on('pageerror', (e) => console.log(`[${vista}] pageerror: ${e.message}`));
    await pagina.goto(`http://localhost:${puerto}/scripts/arsenal-misiles2/index.html?vista=${vista.replace('=', '&claves=')}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
    if (vista === 'catalogo') console.log(JSON.stringify(await pagina.evaluate(() => window.informe)));
    await pagina.screenshot({path: join(raiz, 'docs', 'img', salida(vista)), type: 'jpeg', quality: 88});
    console.log(`${vista} → docs/img/${salida(vista)}`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
