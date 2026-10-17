// Captura de las sistemas propios que faltaban con Chromium sin interfaz.
// Uso: npx vite --port 5961 --strictPort (en la raíz del worktree) y luego:
//   node scripts/arsenal-huecos/capturar.mjs                 → hoja y detalles en docs/img/
//   node scripts/arsenal-huecos/capturar.mjs 'vista=uno&pieza=t-90m' salida.jpg   → una vista suelta
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5961';
const img = (n) => join(raiz, 'docs', 'img', n);
const trabajos = process.argv[2] ? [[process.argv[2], process.argv[3] ?? join(raiz, '.tmp', 'prueba.jpg')]] : [
  ['vista=catalogo', img('arsenal-huecos.jpg')],
  ['vista=detalle&piezas=type-45,type-26&paises=GBR,GBR&giro=-2.0&dist=0.78&sep=1.6', img('arsenal-huecos-detalle-type45-type26.jpg')],
  ['vista=detalle&piezas=pzh-2000,caesar,puma&paises=DEU,FRA,DEU&giro=-2.25&dist=1.05&sep=1.85', img('arsenal-huecos-detalle-artilleria.jpg')],
  ['vista=detalle&piezas=kc-390,a-29,fa-50&paises=BRA,BRA,KOR&giro=-2.4&dist=1.0&sep=2.3&elev=2.6', img('arsenal-huecos-detalle-aviones.jpg')],
  ['vista=detalle&piezas=caesar,sky-sabre,poprad&paises=FRA,GBR,POL&giro=-2.5&dist=1.05&sep=1.85', img('arsenal-huecos-detalle-camiones.jpg')],
  ['vista=detalle&piezas=freccia,vbci,bushmaster&paises=ITA,FRA,AUS&giro=-2.45&dist=1.05&sep=1.85', img('arsenal-huecos-detalle-ruedas.jpg')],
  ['vista=paises&pieza=m1-abrams&paises=SAU,EGY,POL,AUS&giro=-2.45&dist=1.1&sep=1.6', img('arsenal-huecos-detalle-abrams.jpg')],
];

const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const [q, salida] of trabajos) {
    const pagina = await navegador.newPage({viewport: q.includes('catalogo') ? {width: 2560, height: 1560} : {width: 1920, height: 1080}});
    pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${q}] ${m.type()}: ${m.text()}`); });
    pagina.on('pageerror', (e) => console.log(`[${q}] pageerror: ${e.message}`));
    await pagina.goto(`http://localhost:${puerto}/scripts/arsenal-huecos/index.html?${q}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
    console.log(JSON.stringify(await pagina.evaluate(() => window.informe)));
    await pagina.screenshot({path: salida, type: 'jpeg', quality: 88});
    console.log(`→ ${salida}`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
