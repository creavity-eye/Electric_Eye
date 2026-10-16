// Captura del arsenal aéreo oriental con Chromium sin interfaz.
// Uso: npx vite --port 5802 --strictPort (en la raíz del worktree) y luego:
//   node scripts/arsenal-aviones-oriente/capturar.mjs [vistas...]   (por defecto: catalogo su57 j20 mig29 tu160)
//   node scripts/arsenal-aviones-oriente/capturar.mjs "pieza&clave=j-20&pais=CHN"   (prueba suelta → salida /tmp)
// Escribe docs/img/arsenal-aviones-oriente.jpg y docs/img/arsenal-aviones-oriente-detalle-*.jpg, e imprime triángulos y
// medidas por pieza.
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5802';
const vistas = process.argv.slice(2).length ? process.argv.slice(2) : ['catalogo', 'su57', 'j20', 'mig29', 'tu160'];
const salida = (v) => v === 'catalogo' ? join(raiz, 'docs', 'img', 'arsenal-aviones-oriente.jpg')
  : v.startsWith('pieza') ? join(process.env.SALIDA ?? '/tmp', `${v.replace(/[^a-z0-9-]+/gi, '_')}.jpg`)
    : join(raiz, 'docs', 'img', `arsenal-aviones-oriente-detalle-${v}.jpg`);

const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const vista of vistas) {
    const pagina = await navegador.newPage({viewport: {width: 1920, height: 1080}});
    pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${vista}] ${m.type()}: ${m.text()}`); });
    pagina.on('pageerror', (e) => console.log(`[${vista}] pageerror: ${e.message}`));
    await pagina.goto(`http://localhost:${puerto}/scripts/arsenal-aviones-oriente/index.html?vista=${vista}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
    if (vista === 'catalogo') console.log(JSON.stringify(await pagina.evaluate(() => window.informe)));
    await pagina.screenshot({path: salida(vista), type: 'jpeg', quality: 88});
    console.log(`${vista} → ${salida(vista)}`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
