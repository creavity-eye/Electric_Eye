// Hoja de contactos de la transición mapa → espacio (para revisar a ojo que el empalme no sea burdo).
// Proyecto hiperreal sobre Necoclí (Colombia) con un viaje mapa → globo → órbitas; fotogramas cada 0,4 s alrededor del
// empalme. Uso: node scripts/hoja-transicion-espacio.mjs [puerto] [estilo=hiperreal] [salida=.tmp/transicion]
// (necesita `npm run build`; usa render.html, el mismo motor que el vídeo).
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';

const [puerto = '7896', estilo = 'hiperreal', salida = '.tmp/transicion'] = process.argv.slice(2);
mkdirSync(salida, {recursive: true});
const {chromium} = await import('playwright-core');
const srv = spawn('npx', ['vite', 'preview', '--port', puerto, '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const cerrar = () => { try { process.kill(-srv.pid); } catch {} };
try {
  for (let i = 0; i < 120 && !(await fetch(`http://127.0.0.1:${puerto}/render.html`).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
  const exe = ['/opt/pw-browsers/chromium'].find((p) => existsSync(p));
  const nav = await chromium.launch({executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`http://127.0.0.1:${puerto}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 240000});
  const fecha = '2026-11-08T16:00:00Z';
  const p = {
    version: 1, esquema: 2, id: 'transicion', creado: fecha, nombre: 'Transición', ancho: 1920, alto: 1080, fps: 30, duracion: 16,
    estilo, preset: null, marca: null, fuente: '',
    opciones: {relieve: true, terreno3d: false, globo: false, etiquetasPaises: true, ciudades: true, rios: false, mares: true, grano: 0, vineta: 0,
      desenfoque: 0, etalonaje: 0, idioma: 'es', idiomaElegido: true, ocultarRotulos: []},
    camara: [{id: 'a', t: 0, centro: [-76.79, 8.51], zoom: 5.2, rumbo: 0, inclinacion: 0, curva: 'suave', vuelo: false}],
    elementos: [{id: 'esp', tipo: 'espacio', nombre: 'Espacio', desde: 2, hasta: 16, fundido: 0.8, fecha, viaje: ['mapa', 'globo', 'orbitas'],
      orbitas: ['leo', 'iss', 'geo'], tramo: 4, pausa: 1.5, velocidad: 60, rotulos: true, leyenda: true, origen: [-76.79, 8.51]}],
  };
  const ts = [1.6, 2.0, 2.4, 2.8, 3.2, 3.6, 4.0, 4.8, 5.6, 6.4, 7.2, 8.0];
  const urls = [];
  for (const t of ts) {
    await pag.evaluate(([p, t]) => window.eeFoto(p, 960, t), [p, t]);
    await pag.waitForTimeout(800);
    urls.push(await pag.evaluate(([p, t]) => window.eeFoto(p, 960, t), [p, t]));
  }
  // Hoja 4×3 con la marca de tiempo.
  const hoja = await pag.evaluate(async ([urls, ts]) => {
    const ims = await Promise.all(urls.map(async (u) => { const im = new Image(); im.src = u; await im.decode(); return im; }));
    const w = ims[0].width, h = ims[0].height, c = document.createElement('canvas');
    c.width = w * 4; c.height = h * 3;
    const x = c.getContext('2d');
    ims.forEach((im, i) => {
      x.drawImage(im, (i % 4) * w, Math.floor(i / 4) * h);
      x.fillStyle = '#000a'; x.fillRect((i % 4) * w + 8, Math.floor(i / 4) * h + 8, 90, 30);
      x.fillStyle = '#fff'; x.font = 'bold 20px sans-serif'; x.fillText(`t=${ts[i]}`, (i % 4) * w + 16, Math.floor(i / 4) * h + 30);
    });
    return c.toDataURL('image/jpeg', 0.85);
  }, [urls, ts]);
  writeFileSync(`${salida}/hoja-${estilo}.jpg`, Buffer.from(hoja.split(',')[1], 'base64'));
  urls.forEach((u, i) => writeFileSync(`${salida}/t${ts[i]}-${estilo}.png`, Buffer.from(u.split(',')[1], 'base64')));
  console.log(`hoja: ${salida}/hoja-${estilo}.jpg`);
  await nav.close();
} finally { cerrar(); }
