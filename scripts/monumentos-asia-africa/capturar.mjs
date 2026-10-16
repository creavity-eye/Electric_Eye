// Captura de los monumentos de Asia, Oriente Medio, África y Oceanía con Chromium sin interfaz.
// Uso: npx vite --port 5814 (en la raíz del repo) y luego: node scripts/monumentos-asia-africa/capturar.mjs [vistas...]
// Una vista puede ser «catalogo», «escala», «china», «japon», «oriente», «patrimonio», «oceania» o «pieza:<clave>[:az:el:zoom]».
// Escribe docs/img/monumentos-asia-africa*.jpg (las piezas sueltas, en la carpeta de pruebas) e imprime el informe.
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5814';
const vistas = process.argv.slice(2).length ? process.argv.slice(2) : ['catalogo', 'escala', 'china', 'japon', 'oriente', 'patrimonio', 'oceania'];
const destino = process.env.DESTINO ?? join(raiz, 'docs', 'img');

const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const v of vistas) {
    const [vista, clave, az, el, zoom] = v.split(':');
    const q = new URLSearchParams({vista});
    if (clave) q.set('clave', clave);
    if (az) q.set('az', az);
    if (el) q.set('el', el);
    if (zoom) q.set('zoom', zoom);
    const pagina = await navegador.newPage({viewport: {width: 1920, height: 1080}});
    pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${v}] ${m.type()}: ${m.text()}`); });
    pagina.on('pageerror', (e) => console.log(`[${v}] pageerror: ${e.message}`));
    await pagina.goto(`http://localhost:${puerto}/scripts/monumentos-asia-africa/index.html?${q}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
    const informe = await pagina.evaluate(() => window.informe);
    for (const [k, i] of Object.entries(informe)) console.log(`${k.padEnd(28)} ${String(i.triangulos).padStart(7)} tri ${String(i.mallas).padStart(3)} mallas ${String(i.ms).padStart(5)} ms  medido ${i.metros.join(' × ')}  declarado ${i.declarados.join(' × ')}`);
    const nombre = vista === 'catalogo' ? 'monumentos-asia-africa.jpg' : vista === 'pieza' ? `pieza-${clave}${az ? '-' + az : ''}.jpg` : `monumentos-asia-africa-${vista}.jpg`;
    await pagina.screenshot({path: join(destino, nombre), type: 'jpeg', quality: 88});
    console.log(`${v} → ${join(destino, nombre)}`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
