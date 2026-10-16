// Captura de los monumentos de América y Europa con Chromium sin interfaz.
// Uso: npx vite --port 5813 (en la raíz del repo) y luego: node scripts/monumentos-america-europa/capturar.mjs [vistas...]
// Vistas: catalogo (hoja con las 33 piezas), nueva-york, washington, america, paris-londres, moscu-berlin, roma, europa o solo:<clave>.
// Escribe docs/img/monumentos-america-europa*.jpg e imprime triángulos y medidas por pieza.
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5813';
const vistas = process.argv.slice(2).length ? process.argv.slice(2) : ['catalogo', 'america', 'nueva-york', 'paris-londres', 'moscu-berlin'];
const nombre = (v) => v === 'catalogo' ? 'monumentos-america-europa.jpg' : `monumentos-america-europa-${v.replace(':', '-')}.jpg`;

const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const vista of vistas) {
    const pagina = await navegador.newPage({viewport: {width: 1920, height: 1080}});
    pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${vista}] ${m.type()}: ${m.text()}`); });
    pagina.on('pageerror', (e) => console.log(`[${vista}] pageerror: ${e.message}`));
    const [v, k] = vista.split(':');
    await pagina.goto(`http://localhost:${puerto}/scripts/monumentos-america-europa/index.html?vista=${v}${k ? `&k=${k}` : ''}${process.env.EXTRA ?? ''}`,
      {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
    if (v === 'catalogo' || v === 'solo') console.log(JSON.stringify(await pagina.evaluate(() => window.informe)));
    const ruta = join(process.env.SALIDA ?? join(raiz, 'docs', 'img'), nombre(vista));
    await pagina.screenshot({path: ruta, type: 'jpeg', quality: 88, timeout: 600000});
    console.log(`${vista} → ${ruta}`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
