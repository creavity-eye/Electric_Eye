// Captura del arsenal de blindados con Chromium sin interfaz.
// Uso: npx vite --port 5803 --strictPort (en la raíz del worktree) y luego:
//   node scripts/arsenal-blindados/capturar.mjs                 → hoja y detalles en docs/img/
//   node scripts/arsenal-blindados/capturar.mjs 'vista=uno&pieza=t-90m' salida.jpg   → una vista suelta
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5803';
const img = (n) => join(raiz, 'docs', 'img', n);
const trabajos = process.argv[2] ? [[process.argv[2], process.argv[3] ?? img('arsenal-blindados-prueba.jpg')]] : [
  ['vista=catalogo', img('arsenal-blindados.jpg')],
  ['vista=detalle&piezas=leopard-2a7,k2&paises=DEU,POL&giro=-2.25&dist=0.92', img('arsenal-blindados-detalle-leopard-k2.jpg')],
  ['vista=detalle&piezas=t-90m,type-99a&paises=RUS,CHN&giro=-2.25&dist=0.92', img('arsenal-blindados-detalle-t90m-type99a.jpg')],
  ['vista=detalle&piezas=merkava-4&paises=ISR&giro=-2.0', img('arsenal-blindados-detalle-merkava.jpg')],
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
    await pagina.goto(`http://localhost:${puerto}/scripts/arsenal-blindados/index.html?${q}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
    console.log(JSON.stringify(await pagina.evaluate(() => window.informe)));
    await pagina.screenshot({path: salida, type: 'jpeg', quality: 88});
    console.log(`→ ${salida}`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
