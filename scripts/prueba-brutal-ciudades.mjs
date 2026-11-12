#!/usr/bin/env node
// Ciudades 3D «brutales» (11-11): Bogotá, Nueva York, Dubái y Kiev en 3D de día y de noche con el motor del vídeo
// (render.html). Comprueba que las fachadas no son cajas lisas (textura medida: desviación local del brillo en la zona
// de edificios), que de día hay sombras proyectadas (zonas oscuras coherentes) y que de noche hay ventanas encendidas
// (píxeles cálidos brillantes sobre fondo oscuro). Con --capturas deja láminas en docs/img/brutal/ciudades-<id>[-<sufijo>].jpg.
// Umbrales medidos (11-11, SwiftShader 960×540): día textura 14–22, oscuro 5–7 %; noche cálidos 2,4–8,9 ‰, brillo 30–43.
// Uso: node scripts/prueba-brutal-ciudades.mjs [puerto] [--capturas] [--sufijo=antes] [--solo=bogota,kiev]
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const PUERTO = Number(args.find((a) => /^\d+$/.test(a)) ?? 9041);
const capt = args.includes('--capturas');
const sufijo = args.find((a) => a.startsWith('--sufijo='))?.split('=')[1] ?? '';
const solo = args.find((a) => a.startsWith('--solo='))?.split('=')[1].split(',');
// Por defecto solo Bogotá (la puerta debe tardar < 3 min en 4 CPU); --todas para las cuatro (láminas: mejor en el PC con GPU).
const CIUDADES = (args.includes('--todas') || solo ? ['bogota', 'nueva-york', 'dubai', 'kiev'] : ['bogota']).filter((id) => !solo || solo.includes(id));
const cat = JSON.parse(readFileSync(join(RAIZ, 'public/data/ciudades.json'), 'utf8')).ciudades;
const fallos = [];
const ver = (ok, txt) => { console.log(`${ok ? '✓' : '✗'} ${txt}`); if (!ok) fallos.push(txt); };
const LIMITE_DOMINANTE = 0.25;
const [ANCHO, ALTO] = capt ? [960, 540] : [640, 360];

// Métricas en el navegador sobre la imagen: textura (desviación local 4×4 del brillo, media), fracción oscura
// (sombras) y fracción de píxeles cálidos brillantes (ventanas encendidas).
const medir = async (pag, url) => pag.evaluate(async (url) => {
  const im = new Image(); im.src = url; await im.decode();
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height;
  const L = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) L[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
  let tex = 0, n = 0, osc = 0, calidos = 0, media = 0;
  for (let y = Math.floor(H * 0.3); y < H - 4; y += 4) for (let xx = 0; xx < W - 4; xx += 4) {
    let s = 0, s2 = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const v = L[(y + j) * W + xx + i]; s += v; s2 += v * v; }
    const m = s / 16; tex += Math.sqrt(Math.max(0, s2 / 16 - m * m)); n++;
  }
  for (let i = 0; i < W * H; i++) {
    media += L[i];
    if (L[i] < 60) osc++;
    if (L[i] > 150 && d[i * 4] > d[i * 4 + 2] + 40) calidos++;
  }
  return {textura: tex / n, oscuro: osc / (W * H), calidos: calidos / (W * H), media: media / (W * H)};
}, url);

let vite = null, nav = null;
try {
  const {createServer} = await import('vite');
  vite = await createServer({root: RAIZ, configFile: join(RAIZ, 'vite.config.ts'), logLevel: 'error', optimizeDeps: {esbuildOptions: {target: 'es2022'}},
    server: {host: '127.0.0.1', port: PUERTO, strictPort: true, hmr: false, watch: null}});
  await vite.listen();
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  if (capt) mkdirSync(join(RAIZ, 'docs/img/brutal'), {recursive: true});
  if (!solo || solo.includes('sevilla')) {
    // Sevilla en Hiperreal a z15 (queja 12-11: barrios de un solo color en la foto): tonos de tejado distintos medidos
    // como la fracción del centro del cuadro que ocupa el color cuantizado (8 niveles por canal) más frecuente.
    const p = {version: 1, id: 'bc-sevilla', nombre: 'Sevilla', ancho: ANCHO, alto: ALTO, fps: 30, duracion: 3, estilo: 'hiperreal', esquema: 2,
      opciones: {relieve: true, globo: false, modelos3d: true, ciudades: true, mares: true, etiquetasPaises: true, idioma: 'es', idiomaElegido: true, ciudad: true},
      fuente: '© OpenStreetMap contributors', elementos: [],
      camara: [{id: 'a', t: 0, centro: [-5.9845, 37.392], zoom: 15, rumbo: 0, inclinacion: 45, curva: 'suave', vuelo: false}]};
    const pag = await nav.newPage({viewport: {width: 1100, height: 700}});
    try {
      await pag.routeWebSocket(/.*/, () => {});
      await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load', timeout: 240000});
      await pag.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 240000});
      const url = await pag.evaluate(async (p) => (await window.eeFotos(p, p.ancho, [0.4], true))[0].url, p);
      const tonos = await pag.evaluate(async (url) => {
        const im = new Image(); im.src = url; await im.decode();
        const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
        const x = c.getContext('2d'); x.drawImage(im, 0, 0);
        const d = x.getImageData(c.width * 0.2, c.height * 0.3, c.width * 0.6, c.height * 0.6).data;
        const h = new Map(); const n = d.length / 4;
        for (let i = 0; i < d.length; i += 4) { const k = (d[i] >> 5) * 64 + (d[i + 1] >> 5) * 8 + (d[i + 2] >> 5); h.set(k, (h.get(k) ?? 0) + 1); }
        return Math.max(...h.values()) / n;
      }, url);
      console.log(`· sevilla hiperreal z15: color dominante ${(tonos * 100).toFixed(1)} % del centro`);
      ver(tonos < LIMITE_DOMINANTE, `sevilla hiperreal z15: ningún tono de tejado domina el barrio (${(tonos * 100).toFixed(1)} % < ${LIMITE_DOMINANTE * 100} %)`);
      if (capt) writeFileSync(join(RAIZ, 'docs/img/brutal', `ciudades-sevilla-foto${sufijo ? '-' + sufijo : ''}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    } catch (err) {
      ver(false, `sevilla hiperreal: ${err.message.split('\n')[0]}`);
    } finally {
      await pag.close().catch(() => {});
    }
  }
  for (const id of CIUDADES) {
    const c = cat.find((x) => x.id === id);
    if (!c?.encuadre3d) { ver(false, `${id}: sin encuadre 3D en el catálogo`); continue; }
    const imgs = [];
    for (const noche of args.includes('--noche') ? [true] : args.includes('--dia') ? [false] : [false, true]) {
      const e = c.encuadre3d;
      const p = {version: 1, id: `bc-${id}`, nombre: c.nombre, ancho: ANCHO, alto: ALTO, fps: 30, duracion: 3, estilo: 'atlas', esquema: 2,
        opciones: {relieve: true, globo: false, modelos3d: true, ciudades: true, mares: true, etiquetasPaises: true, idioma: 'es', idiomaElegido: true,
          ciudad: true, ciudad3d: true, ciudadAspecto: c.aspecto, ciudadNoche: noche},
        fuente: '© OpenStreetMap contributors', elementos: [],
        camara: [{id: 'a', t: 0, centro: e.centro, zoom: Math.max(e.zoom, 15.6), rumbo: e.rumbo, inclinacion: Math.max(e.inclinacion, 58), curva: 'suave', vuelo: false}]};
      const pag = await nav.newPage({viewport: {width: 1100, height: 700}});
      const t0 = Date.now();
      try {
        await pag.routeWebSocket(/.*/, () => {});
        await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load', timeout: 240000});
        await pag.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 240000});
        const url = await pag.evaluate(async (p) => (await window.eeFotos(p, p.ancho, [0.4], true))[0].url, p);
        const m = await medir(pag, url);
        const et = `${id} ${noche ? 'noche' : 'día'}`;
        console.log(`· ${et}: textura ${m.textura.toFixed(2)}, oscuro ${(m.oscuro * 100).toFixed(1)} %, cálidos ${(m.calidos * 1000).toFixed(1)} ‰, media ${m.media.toFixed(0)} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
        if (!noche) ver(m.textura > 8, `${et}: fachadas y calles con textura, no cajas lisas (desviación local ${m.textura.toFixed(2)} > 8)`);
        if (!noche) ver(m.oscuro > 0.02 && m.oscuro < 0.4, `${et}: sombras proyectadas presentes sin tapar la escena`);
        if (noche) ver(m.calidos > 0.0015, `${et}: ventanas y calles encendidas (${(m.calidos * 1000).toFixed(1)} ‰ de píxeles cálidos)`);
        if (noche) ver(m.media < 70, `${et}: es de noche (brillo medio ${m.media.toFixed(0)})`);
        imgs.push(url);
        if (capt) writeFileSync(join(RAIZ, '.tmp', `bc-${id}-${noche ? 'noche' : 'dia'}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
      } catch (err) {
        ver(false, `${id} ${noche ? 'noche' : 'día'}: ${err.message.split('\n')[0]}`);
      } finally {
        await pag.close().catch(() => {});
      }
    }
    if (capt && imgs.length === 2) {
      // Lámina (regla 10): nuestro render a la izquierda y el referente real (foto de Commons, execution/referentes_ciudades.py)
      // a la derecha; día arriba, noche abajo. El referente se recorta a 16:9 y lleva su crédito.
      const refs = JSON.parse(existsSync(join(RAIZ, 'docs/img/brutal/referentes/referentes.json'))
        ? readFileSync(join(RAIZ, 'docs/img/brutal/referentes/referentes.json'), 'utf8') : '{}');
      const ref = (m) => {
        const f = join(RAIZ, 'docs/img/brutal/referentes', `${id}-${m}.jpg`);
        return existsSync(f) ? {url: 'data:image/jpeg;base64,' + readFileSync(f).toString('base64'), credito: `${refs[`${id}-${m}`]?.titulo ?? ''} · ${refs[`${id}-${m}`]?.licencia ?? ''}`} : null;
      };
      const pag = await nav.newPage({viewport: {width: 800, height: 600}});
      const url = await pag.evaluate(async ([a, b, ra, rb, t]) => {
        const c = document.createElement('canvas'); c.width = 1920; c.height = 1080;
        const x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, 1920, 1080);
        const poner = async (u, dx, dy) => {
          const im = new Image(); im.src = u; await im.decode();
          const k = Math.max(960 / im.width, 540 / im.height), w = 960 / k, h = 540 / k;
          x.drawImage(im, (im.width - w) / 2, (im.height - h) / 2, w, h, dx, dy, 960, 540);
        };
        const rot = (txt, dx, dy, tam = 22) => { x.font = `bold ${tam}px sans-serif`; const w = x.measureText(txt).width + 20;
          x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(dx, dy, w, tam + 12); x.fillStyle = '#fff'; x.fillText(txt, dx + 10, dy + tam + 3); };
        await poner(a, 0, 0); await poner(b, 0, 540);
        for (const [r, dy] of [[ra, 0], [rb, 540]]) {
          if (r) { await poner(r.url, 960, dy); rot(r.credito.slice(0, 90), 960, dy + 500, 14); } else rot('sin referente real', 1100, dy + 250);
        }
        rot(`${t} · Electric Eye`, 0, 0); rot('referente real (Wikimedia Commons)', 960, 0);
        return c.toDataURL('image/jpeg', 0.86);
      }, [imgs[0], imgs[1], ref('dia'), ref('noche'), `${c.nombre} · día / noche${sufijo ? ' · ' + sufijo : ''}`]);
      writeFileSync(join(RAIZ, 'docs/img/brutal', `ciudades-${id}${sufijo ? '-' + sufijo : ''}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
      await pag.close();
    }
  }
} finally {
  await nav?.close().catch(() => {});
  await vite?.close().catch(() => {});
}
if (fallos.length) { console.log(`\n✗ ${fallos.length} fallo(s)`); process.exit(1); }
console.log('\n✓ Ciudades 3D brutales: textura, sombras y noche en orden');
process.exit(0);
