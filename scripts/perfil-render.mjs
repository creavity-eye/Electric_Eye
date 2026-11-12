#!/usr/bin/env node
// Perfil del render: qué se lleva el tiempo de cada fotograma (src/perfil.ts, ?perfil=1).
// Abre render.html de un servidor de Electric Eye (o de `npx vite`) en un navegador, exporta los fotogramas pedidos con
// el motor real y lista el tiempo por paso: esperar al mapa, dibujo del mapa (gpu.mapa), composición y lente
// (gpu.componerMapa), overlay, control de calidad, hojas de revisión, codificador y cada parte de aplicarElementos (ae.*).
// También cuenta los repintados del mapa por fotograma y lo que quedaba pendiente en cada uno.
//   node scripts/perfil-render.mjs proyecto.json [desdeF] [hastaF] [carpetaCuadros]
// Variables: EE_BASE (http://127.0.0.1:5174), ANCHO (lado largo de salida, p. ej. 640), Q (parámetros extra de la
// página, p. ej. "ss=2", "dibujarSiempre=1" o "precarga=0"), EE_NAVEGADOR (ruta del navegador), RED=latencia_ms,kbps (red lenta). Con carpetaCuadros guarda cada
// fotograma en PNG (para comparar píxel a píxel dos versiones del motor).
import {chromium} from 'playwright-core';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';

const [, , archivo, desdeF = '0', hastaF = '30', dir] = process.argv;
if (!archivo) {
  console.log('Uso: node scripts/perfil-render.mjs proyecto.json [desdeF] [hastaF] [carpetaCuadros]');
  process.exit(1);
}
const leido = JSON.parse(readFileSync(archivo, 'utf8'));
const p = leido.proyecto ?? leido;
if (process.env.ANCHO) {
  const k = Number(process.env.ANCHO) / Math.max(p.ancho, p.alto);
  p.ancho = Math.round((p.ancho * k) / 2) * 2;
  p.alto = Math.round((p.alto * k) / 2) * 2;
}
const linux = process.platform === 'linux';
const nav = await chromium.launch({
  ...(process.env.EE_NAVEGADOR ? {executablePath: process.env.EE_NAVEGADOR} : {channel: linux ? 'chromium' : 'msedge'}),
  args: ['--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    ...(linux ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])],
});
try {
  const pag = await nav.newPage();
  pag.on('console', (m) => m.type() === 'error' && console.log('[página]', m.text().slice(0, 200)));
  const q = new URLSearchParams(`perfil=1&desdeF=${desdeF}&hastaF=${hastaF}${process.env.Q ? `&${process.env.Q}` : ''}`);
  await pag.goto(`${process.env.EE_BASE ?? 'http://127.0.0.1:5174'}/render.html?${q}`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeRender === 'function', null, {timeout: 120000});
  if (dir) {
    mkdirSync(dir, {recursive: true});
    await pag.exposeFunction('eeGuardarCuadro', (i, url) =>
      writeFileSync(`${dir}/f${String(i).padStart(4, '0')}.png`, Buffer.from(url.split(',')[1], 'base64')));
    await pag.evaluate(() => {
      window.eeCuadro = async (c, i) => window.eeGuardarCuadro(i, c.toDataURL('image/png'));
    });
  }
  await pag.waitForFunction(() => typeof window.eePerfilVideo === 'function', null, {timeout: 60000});
  // RED=latencia_ms,kbps: red lenta simulada (tras cargar la página: solo las teselas y datos del render) (p. ej. RED=400,2000 para datos por el móvil).
  if (process.env.RED) {
    const [lat, kbps] = process.env.RED.split(',').map(Number);
    const cdp = await pag.context().newCDPSession(pag);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {offline: false, latency: lat, downloadThroughput: (kbps * 1000) / 8,
      uploadThroughput: (kbps * 1000) / 8});
  }
  const r = await pag.evaluate(([p]) => window.eePerfilVideo(p, 960), [p]);
  const n = Math.max(1, Number(hastaF) - Number(desdeF) - 1);
  console.log(`Total ${(r.total / 1000).toFixed(1)} s · hasta el primer fotograma ${(r.primero / 1000).toFixed(1)} s · ` +
    `${((r.total - r.primero) / n).toFixed(0)} ms por fotograma · ${r.mb.toFixed(2)} MB · ${r.tarjeta}`);
  for (const [k, v] of Object.entries(r.perfil ?? {}).sort((a, b) => b[1].ms - a[1].ms)) {
    console.log(`${k.padEnd(40)} ${String(v.ms).padStart(8)} ms ${String(v.n).padStart(5)} × ${String(v.medio).padStart(8)} ms`);
  }
} finally {
  await nav.close();
}
