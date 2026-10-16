// Captura del catálogo civil (ciudad, tecnología, espacio, campo, minería) con Chromium sin interfaz.
// Uso: npx vite --port 5795 (en la raíz del repo) y luego: node scripts/catalogo-civil-ciudad/capturar.mjs [vistas...]
// Escribe docs/img/civil-ciudad.jpg y docs/img/civil-ciudad-detalle-*.jpg, e imprime triángulos y medidas por pieza.
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5795';
const vistas = process.argv.slice(2).length ? process.argv.slice(2) : ['catalogo', 'ciudad', 'noche', 'espacio', 'vehiculos'];
const salida = {catalogo: 'civil-ciudad.jpg', ciudad: 'civil-ciudad-detalle-ciudad.jpg', noche: 'civil-ciudad-detalle-noche.jpg',
  espacio: 'civil-ciudad-detalle-espacio.jpg', vehiculos: 'civil-ciudad-detalle-vehiculos.jpg'};

const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const vista of vistas) {
    const pagina = await navegador.newPage({viewport: {width: 1920, height: 1080}});
    pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${vista}] ${m.type()}: ${m.text()}`); });
    pagina.on('pageerror', (e) => console.log(`[${vista}] pageerror: ${e.message}`));
    await pagina.goto(`http://localhost:${puerto}/scripts/catalogo-civil-ciudad/index.html?vista=${vista}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
    if (vista === 'catalogo') console.log(JSON.stringify(await pagina.evaluate(() => window.informe), null, 1));
    await pagina.screenshot({path: join(raiz, 'docs', 'img', salida[vista]), type: 'jpeg', quality: 88});
    console.log(`${vista} → docs/img/${salida[vista]}`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
