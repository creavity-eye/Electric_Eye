// Captura de las armas terrestres por país con Chromium sin interfaz.
// Uso: npx vite --port 5947 --strictPort (en la raíz del worktree) y luego:
//   node scripts/arsenal-terrestre/capturar.mjs                 → hoja y detalles en docs/img/
//   node scripts/arsenal-terrestre/capturar.mjs 'vista=uno&pieza=t-90m' salida.jpg   → una vista suelta
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5947';
const img = (n) => join(raiz, 'docs', 'img', n);
const trabajos = process.argv[2] ? [[process.argv[2], process.argv[3] ?? join(raiz, '.tmp', 'prueba.jpg')]] : [
  ['vista=catalogo', img('arsenal-terrestre-paises.jpg')],
  ['vista=detalle&piezas=archer,krab&paises=SWE,POL&giro=-2.25&dist=0.95', img('arsenal-terrestre-paises-detalle-obuses.jpg')],
  ['vista=detalle&piezas=chunmoo,tos-1a&paises=KOR,RUS&giro=-2.25&dist=1.0', img('arsenal-terrestre-paises-detalle-lanzacohetes.jpg')],
  ['vista=detalle&piezas=vt-4,cv90&paises=THA,SWE&giro=-2.0&dist=0.95', img('arsenal-terrestre-paises-detalle-vt4-cv90.jpg')],
];

const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const [q, salida] of trabajos) {
    const pagina = await navegador.newPage({viewport: {width: 1920, height: 1080}});
    pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${q}] ${m.type()}: ${m.text()}`); });
    pagina.on('pageerror', (e) => console.log(`[${q}] pageerror: ${e.message}`));
    await pagina.goto(`http://localhost:${puerto}/scripts/arsenal-terrestre/index.html?${q}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
    console.log(JSON.stringify(await pagina.evaluate(() => window.informe)));
    await pagina.screenshot({path: salida, type: 'jpeg', quality: 88});
    console.log(`→ ${salida}`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
