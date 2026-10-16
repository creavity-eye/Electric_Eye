// Captura del arsenal de aviones occidentales y aliados con Chromium sin interfaz.
// Uso: npx vite --port 5801 --strictPort (en la raíz del repo) y luego:
//   node scripts/arsenal-aviones-occidente/capturar.mjs [nombre=consulta ...]
// Sin argumentos escribe la hoja y los detalles de docs/img/; imprime triángulos y medidas por pieza.
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5801';
const porDefecto = {
  'arsenal-aviones-occidente': 'vista=hoja',
  'arsenal-aviones-occidente-detalle-f15': 'vista=detalle&clave=f-15&paises=USA,ISR,JPN',
  'arsenal-aviones-occidente-detalle-rafale': 'vista=detalle&clave=rafale&paises=FRA,IND,EGY',
  'arsenal-aviones-occidente-detalle-f16': 'vista=detalle&clave=f-16&paises=USA,TUR,GRC',
  'arsenal-aviones-occidente-detalle-typhoon': 'vista=detalle&clave=typhoon&paises=GBR,DEU,SAU',
};
const args = process.argv.slice(2);
const trabajos = args.length ? Object.fromEntries(args.map((a) => a.split(/=(.*)/s).slice(0, 2))) : porDefecto;
const dir = process.env.SALIDA ?? join(raiz, 'docs', 'img');

const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const [nombre, consulta] of Object.entries(trabajos)) {
    const pagina = await navegador.newPage({viewport: {width: 1920, height: 1080}});
    pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${nombre}] ${m.type()}: ${m.text()}`); });
    pagina.on('pageerror', (e) => console.log(`[${nombre}] pageerror: ${e.message}`));
    await pagina.goto(`http://localhost:${puerto}/scripts/arsenal-aviones-occidente/index.html?${consulta}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
    console.log(JSON.stringify(await pagina.evaluate(() => window.informe)));
    await pagina.screenshot({path: join(dir, `${nombre}.jpg`), type: 'jpeg', quality: 88});
    console.log(`→ ${nombre}.jpg`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
