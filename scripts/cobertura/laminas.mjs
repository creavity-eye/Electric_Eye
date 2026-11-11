// Láminas antes/después de las texturas por cobertura del suelo (src/cobertura-suelo.ts) por estilo y zona del encargo
// (docs/noche/tareas/mapas-nivel.md): renderiza con el motor real (render.html, window.eeFoto) cada caso con
// `texturasSuelo: false` y `true` y guarda la pareja lado a lado en docs/img/mapas-nivel/texturas-<estilo>-<zona>.jpg.
// Uso: EE_WEB=http://127.0.0.1:8961 node scripts/cobertura/laminas.mjs [estilo,estilo…] [zona,zona…]
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

export const ZONAS = {
  uraba: {centro: [-76.73, 8.47], es: 'Golfo de Urabá', en: 'Gulf of Urabá'},
  bocachica: {centro: [-97.2, 25.99], es: 'Boca Chica', en: 'Boca Chica'},
  taiwan: {centro: [120.9, 24.2], es: 'Taiwán', en: 'Taiwan'},
  ormuz: {centro: [56.25, 26.9], es: 'Ormuz', en: 'Hormuz'},
  donbas: {centro: [37.8, 48.2], es: 'Donbás', en: 'Donbas'},
  alpes: {centro: [7.75, 46.02], es: 'Alpes', en: 'Alps'},
};
const base = process.env.EE_WEB ?? 'http://127.0.0.1:8961';
const estilos = (process.argv[2] ?? 'atlas,documental,geopolitico,realista,videojuego,minimal,noche,hipsometrico,grabado,coberturas,hiperreal,satelite').split(',');
const zonas = (process.argv[3] ?? 'uraba').split(',');
const zoom = Number(process.env.EE_ZOOM ?? 11);
const inc = Number(process.env.EE_INC ?? 0);
const [W, H] = process.env.EE_VERTICAL ? [1080, 1920] : [1920, 1080];
const idioma = process.env.EE_IDIOMA ?? 'es';
const salida = process.env.EE_SALIDA ?? 'docs/img/mapas-nivel';
mkdirSync(salida, {recursive: true});
const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((p) => existsSync(p));
const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
try {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`${base}/render.html`, {waitUntil: 'load', timeout: 600000});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 600000});
  for (const estilo of estilos) for (const zona of zonas) {
    const Z = ZONAS[zona];
    const urls = [];
    for (const tex of [false, true]) {
      const p = {version: 1, esquema: 2, id: `tex-${estilo}-${zona}`, nombre: Z[idioma], creado: '2026-11-11T00:00:00Z', ancho: W, alto: H,
        fps: 30, duracion: 4, estilo, fuente: '', opciones: {idioma, idiomaElegido: true, relieve: true, etiquetasPaises: true, ciudades: true,
          rios: true, mares: true, texturasSuelo: tex},
        camara: [{id: 'a', t: 0, centro: Z.centro, zoom, rumbo: 0, inclinacion: inc, curva: 'suave', vuelo: false}], elementos: []};
      const t0 = Date.now();
      await pag.evaluate(([p]) => window.eeFoto(p, 960, 1), [p]);
      await pag.waitForTimeout(1200);
      const t1 = Date.now();
      urls.push(await pag.evaluate(([p]) => window.eeFoto(p, 960, 1), [p]));
      console.log(estilo, zona, tex ? 'después' : 'antes', `${Date.now() - t1} ms (${t1 - t0} ms en frío)`);
    }
    const lamina = await pag.evaluate(async ([a, b, ra, rb]) => {
      const [i, j] = await Promise.all([a, b].map(async (u) => createImageBitmap(await (await fetch(u)).blob())));
      const c = new OffscreenCanvas(i.width * 2 + 8, i.height + 34);
      const x = c.getContext('2d');
      x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(i, 0, 34); x.drawImage(j, i.width + 8, 34);
      x.fillStyle = '#fff'; x.font = '20px sans-serif'; x.fillText(ra, 10, 24); x.fillText(rb, i.width + 18, 24);
      const r = new FileReader();
      return new Promise(async (ok) => { r.onload = () => ok(r.result); r.readAsDataURL(await c.convertToBlob({type: 'image/jpeg', quality: 0.86})); });
    }, [urls[0], urls[1], `antes · ${estilo} · ${zona} z${zoom}`, `después (WorldCover)`]);
    const f = `${salida}/texturas-${estilo}-${zona}${process.env.EE_SUFIJO ?? ''}.jpg`;
    writeFileSync(f, Buffer.from(lamina.split(',')[1], 'base64'));
    for (const [k, u] of urls.entries()) writeFileSync(`${process.env.EE_CRUDOS ?? '/tmp/claude-0/sc'}/${estilo}-${zona}-${k}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
  }
} finally { await nav.close(); }
