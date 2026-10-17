// Captura del arsenal naval por país con Chromium sin interfaz.
// Uso: npx vite --port 5817 --strictPort (en la raíz del worktree) y luego: node scripts/arsenal-naval/capturar.mjs [vistas...]
// Escribe docs/img/arsenal-naval-paises.jpg y docs/img/arsenal-naval-paises-detalle-*.jpg, e imprime triángulos y medidas.
// Vistas sueltas: «pieza:clave:PAIS» (p. ej. pieza:gamal-abdel-nasser:FRA) o «cenital:clave:PAIS» (cubierta desde arriba) o «popa:clave:PAIS» (enseña de cerca) → escribe en la carpeta PRUEBAS (o .tmp/).
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5817';
const vistas = process.argv.slice(2).length ? process.argv.slice(2) : ['catalogo', 'ford', 'arleigh-burke-iii', 'burke-perfil', 'juan-carlos-i', 'submarinos'];
const destino = (v) => v === 'catalogo' ? join(raiz, 'docs', 'img', 'arsenal-naval-paises.jpg')
  : v.startsWith('pieza:') || v.startsWith('cenital:') || v.startsWith('popa:') ? join(process.env.PRUEBAS ?? join(raiz, '.tmp'), `${v.replaceAll(':', '-')}.jpg`)
  : join(raiz, 'docs', 'img', `arsenal-naval-paises-detalle-${v}.jpg`);

const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const vista of vistas) {
    const ancho = vista === 'catalogo' ? 2560 : 1920;
    const alto = vista === 'catalogo' ? 1500 : 1080;
    const pagina = await navegador.newPage({viewport: {width: ancho, height: alto}});
    pagina.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${vista}] ${m.type()}: ${m.text()}`); });
    pagina.on('pageerror', (e) => console.log(`[${vista}] pageerror: ${e.message}`));
    await pagina.goto(`http://localhost:${puerto}/scripts/arsenal-naval/index.html?vista=${encodeURIComponent(vista)}`, {waitUntil: 'commit', timeout: 600000});
    await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000});
    if (vista === 'catalogo' || process.env.INFORME) console.log(JSON.stringify(await pagina.evaluate(() => window.informe)));
    await pagina.screenshot({path: destino(vista), type: 'jpeg', quality: 88});
    console.log(`${vista} → ${destino(vista)}`);
    await pagina.close();
  }
} finally {
  await navegador.close();
}
