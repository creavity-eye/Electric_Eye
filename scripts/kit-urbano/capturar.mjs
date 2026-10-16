// Captura del kit urbano con Chromium sin interfaz.
// Uso: npx vite --port 5815 (en la raíz del repo) y luego: node scripts/kit-urbano/capturar.mjs [vistas...]
// Vistas: viviendas interiores calles mobiliario agua equipamientos trafico escena-calle casa-corte, o
// resumen (la hoja docs/img/kit-urbano.jpg), medidas (solo imprime metros y triángulos de cada ficha), o pieza:<clave>[:<variante>] (sale en docs/img/kit-urbano-pieza-<clave>.jpg, para iterar). Imprime medidas y triángulos.
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5815';
const todas = ['viviendas', 'interiores', 'calles', 'mobiliario', 'agua', 'equipamientos', 'trafico', 'escena-calle', 'casa-corte', 'resumen'];
const vistas = process.argv.slice(2).length ? process.argv.slice(2) : todas;

const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const vista of vistas) {
    const [ancho, alto] = vista === 'resumen' ? [2560, 1600] : [1920, 1080];
    const pagina = await navegador.newPage({viewport: {width: ancho, height: alto}});
    pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${vista}] ${m.type()}: ${m.text()}`); });
    pagina.on('pageerror', (e) => console.log(`[${vista}] pageerror: ${e.message}`));
    await pagina.goto(`http://localhost:${puerto}/scripts/kit-urbano/index.html?vista=${encodeURIComponent(vista)}&w=${ancho}&h=${alto}${process.env.EXTRA ?? ''}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
    console.log(JSON.stringify(await pagina.evaluate(() => window.informe)));
    if (vista === 'medidas') { await pagina.close(); continue; }
    const nombre = vista.startsWith('pieza:') ? `kit-urbano-pieza-${vista.split(':').slice(1).join('-')}.jpg` : vista === 'resumen' ? 'kit-urbano.jpg' : `kit-urbano-${vista}.jpg`;
    await pagina.screenshot({path: join(raiz, 'docs', 'img', nombre), type: 'jpeg', quality: 88, timeout: 600000});
    console.log(`${vista} → docs/img/${nombre}`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
