// Auditoría de la capa histórica (docs/epocas/CAPA-HISTORICA.md): fotogramas de render (render.html, motor real) del mapa
// político de una época en globo y plano, 16:9 y 9:16, con zoom/inclinación, cambio de año a mitad de vídeo y combinada
// con frente, ficha, ruta y ciudad 3D. Uso: node scripts/epocas/auditar-capa-historica.mjs [puerto] [dir]
// Arranca su propio Vite (dev) en el puerto dado.
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5893);
const DIR = process.argv[3] ?? '.tmp/capa-historica/auditoria';
mkdirSync(DIR, {recursive: true});
const servidor = spawn('npx', ['vite', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (c) => { try { process.kill(-servidor.pid); } catch {} process.exit(c); };
let nav;
try {
  for (let i = 0; i < 120; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const pag = await nav.newPage({viewport: {width: 1440, height: 900}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
  await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 240000});
  const base = await pag.evaluate(() => window.eeProyecto());
  await pag.close();
  const rp = await nav.newPage({viewport: {width: 1280, height: 800}});
  rp.on('pageerror', (e) => console.log('  [error página]', String(e).slice(0, 200)));
  await rp.addInitScript(() => { window.eePruebaEpocas = true; });
  await rp.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await rp.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 240000});
  const cam = (centro, zoom, rumbo = 0, inclinacion = 0, t = 0) => ({id: `k${t}`, t, centro, zoom, rumbo, inclinacion, curva: 'suave', vuelo: false});
  const proyecto = (extra) => {
    const p = structuredClone(base);
    Object.assign(p, {elementos: [], epoca: 1815, duracion: 12}, extra);
    p.opciones = {...p.opciones, politicaEpoca: true, ...(extra.opciones ?? {})};
    return p;
  };
  const casos = [
    ['plano-1815', proyecto({camara: [cam([15, 48], 3.3)], opciones: {globo: false}})],
    ['globo-1815', proyecto({camara: [cam([15, 48], 2.2)], opciones: {globo: true}})],
    ['globo-mundo-1815', proyecto({camara: [cam([20, 30], 0.8)], opciones: {globo: true}})],
    ['plano-inclinado-1815', proyecto({camara: [cam([15, 48], 4, 25, 50)], opciones: {globo: false}})],
    ['globo-inclinado-1945', proyecto({epoca: 1945, camara: [cam([20, 50], 3, -20, 45)], opciones: {globo: true}})],
    ['reel-plano-1815', proyecto({ancho: 1080, alto: 1920, camara: [cam([15, 48], 3)], opciones: {globo: false}})],
    ['reel-globo-1945', proyecto({ancho: 1080, alto: 1920, epoca: 1945, camara: [cam([20, 50], 2.4)], opciones: {globo: true}})],
  ];
  // Cambio de año a mitad de vídeo: base 1914 y elementos época 1920 (4 s) y 1945 (8 s).
  const cambio = proyecto({epoca: 1914, camara: [cam([20, 50], 3.2)], opciones: {globo: false}, elementos: [
    {id: 'e1', tipo: 'epoca', anio: 1920, desde: 4, hasta: 8, fundido: 1, nombre: '1920'},
    {id: 'e2', tipo: 'epoca', anio: 1945, desde: 8, hasta: null, fundido: 1, nombre: '1945'}]});
  for (const t of [2, 4.5, 6, 8.5, 11]) casos.push([`cambio-t${t}`, cambio, t]);
  // Combinada con frente con datos, ficha, ruta y país resaltado.
  casos.push(['combinada-1945', proyecto({epoca: 1945, camara: [cam([18, 50], 3.6)], opciones: {globo: false}, elementos: [
    {id: 'p1', tipo: 'pais', nombre: 'Alemania', iso: 'DEU', color: '#C8553D', opacidad: 0.6, borde: true, desde: 0, hasta: null, fundido: 0.5},
    {id: 'r1', tipo: 'ruta', nombre: 'Ruta', puntos: [[2.35, 48.85], [13.4, 52.5], [37.6, 55.75]], color: '#1F4E79', grosor: 4, discontinua: false, flecha: true, forma: 'recta', trazo: 0, desde: 0, hasta: null, fundido: 0.5},
    {id: 'f1', tipo: 'pin', nombre: 'Berlín', en: [13.4, 52.5], texto: 'Berlín', color: '#C8553D', estilo: 'ficha', etiqueta: 'ninguna', icono: 'tanque', forma: 'unidad', rumbo: 90, tamano: 1, desde: 0, hasta: null, fundido: 0.2}]}), 1]);
  const res = [];
  for (const [nombre, p, t = 1] of casos) {
    const ini = Date.now();
    let url = null, err = null;
    try { url = await rp.evaluate(([p, t]) => window.eeFoto(p, p.alto > p.ancho ? 405 : 960, t), [p, t]); } catch (e) { err = String(e).slice(0, 200); }
    if (url) writeFileSync(`${DIR}/${nombre}.png`, Buffer.from(url.split(',')[1], 'base64'));
    const info = await rp.evaluate(() => {
      const m = window.eeMapa?.();
      const op = (id) => (m?.getLayer(id) ? JSON.stringify(m.getPaintProperty(id, 'fill-opacity')).slice(0, 60) : null);
      return {proy: m?.getProjection?.()?.type, nombres: (window.eeNombresPoliticos?.() ?? []).map((x) => x.nombre),
        relleno0: op('mm-epoca-0-relleno'), relleno1: op('mm-epoca-1-relleno'), anios: null};
    });
    res.push({nombre, t, ms: Date.now() - ini, err, ...info});
    console.log(nombre, t, err ?? '', JSON.stringify(info).slice(0, 400));
  }
  writeFileSync(`${DIR}/resultado.json`, JSON.stringify(res, null, 1));
  await nav.close();
  fin(0);
} catch (e) {
  console.error(e);
  await nav?.close().catch(() => {});
  fin(1);
}
