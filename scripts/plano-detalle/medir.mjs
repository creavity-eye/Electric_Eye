// Coste del plano de detalle (src/plano-detalle.ts): ms por fotograma de pintarDetalle a 960×540 y 1920×1080 en Chromium
// sin interfaz, por modo. Con SwiftShader (sin GPU) es una cota alta: con tarjeta gráfica es del orden de 10–50 veces menos.
// Uso: node scripts/plano-detalle/medir.mjs   (Vite propio en PUERTO_DETALLE, por defecto 5896)
import {resolve} from 'node:path';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';

const RAIZ = resolve(import.meta.dirname, '../..');
const puerto = Number(process.env.PUERTO_DETALLE ?? 5896);
const servidor = await createServer({root: RAIZ, configFile: resolve(RAIZ, 'vite.config.ts'), server: {port: puerto, strictPort: true, watch: null, hmr: false}, logLevel: 'error'});
await servidor.listen();
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
try {
  const pag = await nav.newPage();
  await pag.goto(`http://127.0.0.1:${puerto}/render.html`, {waitUntil: 'load', timeout: 300000});
  const r = await pag.evaluate(async () => {
    const m = await import('/src/plano-detalle.ts');
    const out = {};
    for (const modo of ['heroe', 'holograma', 'rayosx', 'ir']) for (const [w, h] of [[960, 540], [1920, 1080]]) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      const p = {duracion: 10, elementos: [{id: 'd', tipo: 'detalle', pieza: 'f-15', modo, parte: 'motores', desde: 0, hasta: 10, fundido: 0}]};
      m.pintarDetalle(ctx, w, h, p, 5); // construye la escena
      const t0 = performance.now();
      for (let i = 0; i < 4; i++) { m.pintarDetalle(ctx, w, h, p, 5 + i * 0.04); ctx.getImageData(0, 0, 1, 1); }
      out[`${modo} ${w}×${h}`] = Math.round((performance.now() - t0) / 4);
    }
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
} finally {
  await nav.close();
  await servidor.close();
}
