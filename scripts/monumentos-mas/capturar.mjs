// Captura de los monumentos de Asia, Oriente Medio, África y Oceanía con Chromium sin interfaz.
// Uso: npx vite --port 5814 (en la raíz del repo) y luego: node scripts/monumentos-mas/capturar.mjs [vistas...]
// Una vista puede ser «catalogo», «escala», «china», «japon», «oriente», «patrimonio», «oceania» o «pieza:<clave>[:az:el:zoom]».
// Escribe docs/img/monumentos-mas*.jpg (las piezas sueltas, en la carpeta de pruebas) e imprime el informe.
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5861';
const vistas = process.argv.slice(2).length ? process.argv.slice(2) : ['asia', 'oriente-africa', 'europa', 'america'];
const destino = process.env.DESTINO ?? join(raiz, 'docs', 'img');

const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const v of vistas) {
    const [vista, clave, az, el, zoom] = v.split(':');
    const q = new URLSearchParams({vista});
    if (clave) { q.set('clave', clave); q.set('claves', clave); }
    if (az) q.set('az', az);
    if (el) q.set('el', el);
    if (zoom) q.set('zoom', zoom);
    const hoja = vista === 'catalogo' || ['asia', 'oriente-africa', 'europa', 'america', 'faltan'].includes(vista);
    const [ancho, alto] = hoja ? [2400, 1350] : [1920, 1080];
    q.set('w', String(ancho));
    q.set('h', String(alto));
    const pagina = await navegador.newPage({viewport: {width: ancho, height: alto}});
    pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${v}] ${m.type()}: ${m.text()}`); });
    pagina.on('pageerror', (e) => console.log(`[${v}] pageerror: ${e.message}`));
    await pagina.goto(`http://localhost:${puerto}/scripts/monumentos-mas/index.html?${q}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
    const informe = await pagina.evaluate(() => window.informe);
    const errores = await pagina.evaluate(() => window.errores);
    if (errores.length) console.log(`ERRORES en ${v}: ${errores.join(' | ')}`);
    // Acumula el informe de todas las vistas en .tmp/informe-mas.json (medidas y origen de cada pieza).
    mkdirSync(join(raiz, '.tmp'), {recursive: true});
    const acumulado = (() => { try { return JSON.parse(readFileSync(join(raiz, '.tmp', 'informe-mas.json'), 'utf8')); } catch { return {}; } })();
    writeFileSync(join(raiz, '.tmp', 'informe-mas.json'), JSON.stringify({...acumulado, ...informe}, null, 1));
    for (const [k, i] of Object.entries(informe)) console.log(`${k.padEnd(28)} ${String(i.triangulos).padStart(7)} tri ${String(i.mallas).padStart(3)} mallas ${String(i.ms).padStart(5)} ms  medido ${i.metros.join(' × ')}  declarado ${i.declarados.join(' × ')}`);
    const nombre = vista === 'catalogo' ? 'monumentos-mas.jpg' : vista === 'lista' ? `lista-${clave.split(',')[0]}.jpg` : vista === 'pieza' ? `pieza-${clave}${az ? '-' + az : ''}.jpg` : `monumentos-mas-${vista}.jpg`;
    await pagina.screenshot({path: join(destino, nombre), type: 'jpeg', quality: 88});
    console.log(`${v} → ${join(destino, nombre)}`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
