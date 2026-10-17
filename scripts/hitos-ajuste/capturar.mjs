// Ejecuta el banco del auto-ajuste de hitos en Chromium sin interfaz (SwiftShader) y comprueba su informe.
// Uso: npx vite --port 5823 (en la raíz del worktree) y luego: PUERTO=5823 node scripts/hitos-ajuste/capturar.mjs
// Escribe docs/img/hitos-ajuste-banco.jpg. Sale con código 1 si alguna comprobación falla.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = process.env.PUERTO ?? '5823';
const navegador = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  const pagina = await navegador.newPage({viewport: {width: 1600, height: 1000}});
  pagina.on('console', (m) => {
    if ((m.type() === 'error' || m.type() === 'warning') && !/elevation-tiles|terrarium|Failed to load resource/.test(m.text())) {
      console.log(`${m.type()}: ${m.text()}`);
    }
  });
  pagina.on('pageerror', (e) => console.log(`pageerror: ${e.message}`));
  await pagina.goto(`http://localhost:${puerto}/scripts/hitos-ajuste/index.html`, {waitUntil: 'commit', timeout: 600000});
  await pagina.waitForFunction(() => window.listo === true, null, {timeout: 600000, polling: 500});
  const inf = await pagina.evaluate(() => window.informe);
  console.log(JSON.stringify(inf, null, 1));
  await pagina.screenshot({path: join(raiz, 'docs', 'img', 'hitos-ajuste-banco.jpg'), type: 'jpeg', quality: 85});
  console.log('→ docs/img/hitos-ajuste-banco.jpg');
  assert.ok(inf.ajustados.some((a) => a.id === 'banco:perla-oriente' && Math.abs(a.metros - 500) <= 3), 'la Perla no se ajustó al poi');
  assert.ok(inf.perla_a_poi_m < 1, `Perla a ${inf.perla_a_poi_m} m del poi`);
  assert.equal(inf.lejos_movido, false, 'el hito con el homónimo a 5 km se movió');
  assert.equal(inf.sin_poi_movido, false, 'el hito sin poi se movió');
  assert.ok(inf.edificio_a_huella_m < 3, 'el rascacielos no se ajustó a su huella');
  assert.ok(inf.zona_sigue_al_hito, 'la huella oculta no siguió al hito');
  for (const [id, n] of Object.entries(inf.saltos)) assert.ok(n <= 1, `${id} cambió ${n} veces de posición`);
  assert.ok(inf.cache.includes('banco:perla-oriente'), 'el ajuste no quedó en la caché');
  console.log('Banco del auto-ajuste: todas las comprobaciones superadas.');
} finally {
  await navegador.close();
}
