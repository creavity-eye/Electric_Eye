// Captura del banco de la ciudad 3D con Chromium sin interfaz (SwiftShader).
// Uso: npx vite --port 5812 (en la raíz del worktree) y luego: node scripts/ciudades-3d/capturar.mjs [vistas...]
// Escribe docs/img/ciudades-3d-<vista>.jpg e imprime el informe (edificios, capas, comprobaciones del ocultado).
// Una vista también puede ser «nombre=consulta»: docs/img/<nombre>.jpg con ?<consulta>, p. ej.
//   ciudad-pro-paris=ciudad=paris&vista=usuario&optica=1   (París sintético en el encuadre del usuario, con la óptica)
//   ciudad-pro-florencia=ciudad=florencia&optica=1          (teselas reales: antes, node scripts/ciudades-3d/florencia.mjs)
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5812';
const vistas = process.argv.slice(2).length ? process.argv.slice(2) : ['dia', 'noche', 'cerca', 'lejos'];

const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const vista of vistas) {
    const pagina = await navegador.newPage({viewport: {width: 1920, height: 1080}});
    pagina.on('console', (m) => {
      if ((m.type() === 'error' || m.type() === 'warning') && !/elevation-tiles|terrarium|Failed to load resource/.test(m.text())) {
        console.log(`[${vista}] ${m.type()}: ${m.text()}`);
      }
    });
    pagina.on('pageerror', (e) => console.log(`[${vista}] pageerror: ${e.message}`));
    pagina.on('response', (r) => { if (r.status() >= 400) console.log(`[${vista}] ${r.status()} ${r.url().slice(0, 120)}`); });
    const t0 = Date.now();
    const [nombre, consulta] = vista.includes('=') ? [vista.slice(0, vista.indexOf('=')), vista.slice(vista.indexOf('=') + 1)]
      : [`ciudades-3d-${vista}`, `vista=${vista}`];
    await pagina.goto(`http://localhost:${puerto}/scripts/ciudades-3d/index.html?${consulta}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000, polling: 500});
    console.log(vista, JSON.stringify(await pagina.evaluate(() => window.informe)), `${((Date.now() - t0) / 1000).toFixed(1)} s`);
    await pagina.screenshot({path: join(raiz, 'docs', 'img', `${nombre}.jpg`), type: 'jpeg', quality: 88, timeout: 600000});
    console.log(`  → docs/img/${nombre}.jpg`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
