// Captura del arsenal de aviones occidentales y aliados con Chromium sin interfaz.
// Uso: npx vite --port 6183 --strictPort (en la raíz del repo) y luego:
//   node scripts/arsenal-aereo/capturar.mjs [nombre=consulta ...]
// Sin argumentos escribe la hoja y los detalles de docs/img/; imprime triángulos y medidas por pieza.
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '6183';
const porDefecto = {
  'arsenal-aereo': 'vista=hoja&w=2400&h=1500',
  'arsenal-aereo-detalle-apache': 'vista=paises&clave=ah-64e&paises=USA,ISR,JPN,EGY,GBR,SAU',
  'arsenal-aereo-detalle-rusia': 'vista=grupo&claves=ka-52,mi-28nm,pantsir-s1,tor-m2',
  'arsenal-aereo-detalle-defensa': 'vista=grupo&claves=tor-m2,buk-m2,pantsir-s1,akash,nasams,iris-t-slm,samp-t,km-sam,davids-sling,bavar-373,khordad-15,sky-bow-3,hq-22&w=2400&h=1500',
  'arsenal-aereo-detalle-drones': 'vista=grupo&claves=bayraktar-tb2,akinci,heron-tp,wing-loong-2',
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
    const pagina = await navegador.newPage({viewport: {width: Number(new URLSearchParams(consulta).get('w') ?? 1920), height: Number(new URLSearchParams(consulta).get('h') ?? 1080)}});
    pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${nombre}] ${m.type()}: ${m.text()}`); });
    pagina.on('pageerror', (e) => console.log(`[${nombre}] pageerror: ${e.message}`));
    await pagina.goto(`http://localhost:${puerto}/scripts/arsenal-aereo/index.html?${consulta}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
    console.log(JSON.stringify(await pagina.evaluate(() => window.informe)));
    await pagina.screenshot({path: join(dir, `${nombre}.jpg`), type: 'jpeg', quality: 88});
    console.log(`→ ${nombre}.jpg`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
