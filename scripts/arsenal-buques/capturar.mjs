// Captura del arsenal naval con Chromium sin interfaz.
// Uso: npx vite --port 5804 --strictPort (en la raíz del worktree) y luego: node scripts/arsenal-buques/capturar.mjs [vistas...]
// Escribe docs/img/arsenal-buques.jpg y docs/img/arsenal-buques-detalle-*.jpg, e imprime triángulos y medidas por pieza.
// Vistas sueltas: «pieza:clave:PAIS» (p. ej. pieza:fremm:ITA) → escribe en la carpeta de PRUEBAS (o /tmp).
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5804';
const vistas = process.argv.slice(2).length ? process.argv.slice(2) : ['catalogo', 'type-055', 'kuznetsov', 'queen-elizabeth', 'sejong'];
const destino = (v) => v === 'catalogo' ? join(raiz, 'docs', 'img', 'arsenal-buques.jpg')
  : v.startsWith('pieza:') ? join(process.env.PRUEBAS ?? '/tmp', `${v.replaceAll(':', '-')}.jpg`)
  : join(raiz, 'docs', 'img', `arsenal-buques-detalle-${v}.jpg`);

const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const vista of vistas) {
    const pagina = await navegador.newPage({viewport: {width: 1920, height: 1080}});
    pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${vista}] ${m.type()}: ${m.text()}`); });
    pagina.on('pageerror', (e) => console.log(`[${vista}] pageerror: ${e.message}`));
    await pagina.goto(`http://localhost:${puerto}/scripts/arsenal-buques/index.html?vista=${encodeURIComponent(vista)}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
    if (vista === 'catalogo' || process.env.INFORME) console.log(JSON.stringify(await pagina.evaluate(() => window.informe)));
    await pagina.screenshot({path: destino(vista), type: 'jpeg', quality: 88});
    console.log(`${vista} → ${destino(vista)}`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
