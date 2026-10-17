// Utilidades de la prueba del catálogo 3D: abre el editor real (index.html) en Chromium sin interfaz con un Vite propio
// y separa los mensajes de consola esperados (sin servidor local) de los fallos de verdad.
import {resolve} from 'node:path';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';

export const RAIZ = resolve(import.meta.dirname, '../..');
export const PUENTE = 5699; // puerto sin servidor: la prueba no toca el chat ni los trabajos de verdad

const ESPERADOS = [/127\.0\.0\.1:5699/, /marca-propia\.png/, /\/api\/(render|chat)\//, /ERR_CONNECTION_REFUSED/,
  /WebSocket connection/, /Failed to load resource/];

/** Arranca Vite (o usa BASE si ya hay uno) y abre el editor. Devuelve {pag, cerrar, errores}. */
export const abrirEditor = async ({ancho = 1600, alto = 900, escala = 1} = {}) => {
  let servidor = null;
  let base = process.env.BASE;
  if (!base) {
    const puerto = Number(process.env.PUERTO_QA ?? 5934);
    servidor = await createServer({root: RAIZ, configFile: resolve(RAIZ, 'vite.config.ts'), server: {port: puerto, strictPort: true},
      logLevel: 'error'});
    await servidor.listen();
    base = `http://127.0.0.1:${puerto}`;
  }
  const nav = await chromium.launch({
    executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const pag = await nav.newPage({viewport: {width: ancho, height: alto}, deviceScaleFactor: escala});
  pag.setDefaultTimeout(300000);
  const errores = [];
  pag.on('pageerror', (e) => errores.push(`pageerror: ${String(e.stack ?? e).slice(0, 400)}`));
  pag.on('console', (m) => {
    const txt = m.text();
    if (m.type() !== 'error' && !(m.type() === 'warning' && /NaN|modelos 3D|catálogo|THREE/i.test(txt))) return;
    if (ESPERADOS.some((r) => r.test(txt) || r.test(m.location()?.url ?? ''))) return;
    errores.push(`${m.type()}: ${txt.slice(0, 400)}`);
  });
  await pag.goto(`${base}/?puente=${PUENTE}`, {waitUntil: 'load', timeout: 300000});
  await pag.waitForFunction(() => window.mm?.map?.loaded?.(), null, {timeout: 300000});
  // La pantalla de inicio es la galería de escenarios: se pasa a la pestaña Editor (el mapa a la vista).
  await pag.click('#pestanas [data-vista="editor"]');
  await pag.evaluate(() => import('/scripts/qa-catalogo/sonda.ts'));
  await pag.waitForFunction(() => window.qaListo, null, {timeout: 300000});
  const cerrar = async () => {
    await nav.close();
    if (servidor) await servidor.close();
  };
  return {pag, cerrar, errores, base};
};
