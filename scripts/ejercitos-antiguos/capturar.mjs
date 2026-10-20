// Captura de los ejércitos de época (src/ejercitos-antiguos.ts) con Chromium sin interfaz.
// Uso: npx vite --port 5823 --strictPort (en la raíz del worktree) y luego: node scripts/ejercitos-antiguos/capturar.mjs [vistas...]
// Vistas: tierra, mar, bandos, estandartes → docs/img/ejercitos-<vista>.jpg; «pieza:clave[:#color]» → docs/img/ejercitos-detalle-<clave>.jpg
// (con PRUEBAS=dir, a esa carpeta). Imprime triángulos y mallas de cada pieza.
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5823';
const vistas = process.argv.slice(2).length ? process.argv.slice(2) : ['tierra', 'mar', 'bandos', 'estandartes'];
const destino = (v) => {
  const dir = process.env.PRUEBAS ?? join(raiz, 'docs', 'img');
  return v.startsWith('pieza:') ? join(dir, `ejercitos-detalle-${v.split(':')[1]}.jpg`) : join(dir, `ejercitos-${v}.jpg`);
};

const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const vista of vistas) {
    const hoja = !vista.startsWith('pieza:');
    const pagina = await navegador.newPage({viewport: {width: hoja ? 2560 : 1920, height: hoja ? 1440 : 1080}});
    pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${vista}] ${m.type()}: ${m.text()}`); });
    pagina.on('pageerror', (e) => console.log(`[${vista}] pageerror: ${e.message}`));
    await pagina.goto(`http://localhost:${puerto}/scripts/ejercitos-antiguos/index.html?vista=${encodeURIComponent(vista)}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
    console.log(JSON.stringify(await pagina.evaluate(() => window.informe)));
    await pagina.screenshot({path: destino(vista), type: 'jpeg', quality: 88});
    console.log(`${vista} → ${destino(vista)}`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
