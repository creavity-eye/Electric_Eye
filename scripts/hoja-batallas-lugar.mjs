// Hoja del lugar de las batallas (docs/img/batallas-lugar.jpg): por batalla, en español y en inglés (16:9, abierta con
// «Abrir» en Historia, como la ve el usuario), el plano de situación (6 s: mapa del año con el pin), el acercamiento
// (8,6 s) y un fotograma del campo (12,5 s: suelo real, ríos, pueblos y colinas con nombre, globo de situación).
// Además mide en el render (window.eeFotos + eeMapaFotograma) cada rótulo de lugar en los planos del campo, en 16:9 y en
// 9:16: si nunca entra en el cuadro o pisa una pieza (< 34 px de su centro), lo marca «visible: false» en
// public/batallas/batallas.json (con --medir) para que scripts/aplicar-lugar-batallas.mjs no lo ponga. Falla si una
// batalla queda sin plano de situación o con menos de 2 rótulos de lugar a la vista.
// Uso: npm run build && node scripts/hoja-batallas-lugar.mjs [puerto] [--medir] [--solo id,id]
import {execFileSync, spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 5812);
const MEDIR = process.argv.includes('--medir');
const SOLO = (process.argv[process.argv.indexOf('--solo') + 1] ?? '').split(',').filter((x) => process.argv.includes('--solo') && x);
const DIR = '.tmp/hoja-lugar';
mkdirSync(DIR, {recursive: true});
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
let nav;
const fin = async (c) => { try { await nav?.close(); } catch {} try { process.kill(-servidor.pid); } catch {} process.exit(c); };
for (const [s, c] of [['SIGTERM', 143], ['SIGINT', 130]]) process.on(s, () => fin(c));
const datos = JSON.parse(readFileSync('public/batallas/batallas.json', 'utf8'));
const batallas = datos.batallas.filter((b) => !SOLO.length || SOLO.includes(b.id));
const fallos = [];
// Tramos del campo (los planos de 2,5 s de 9 a 24 s, servidor/batallas.mjs TRAMOS_LUGAR): dos muestras por tramo.
const TRAMOS = [[9, 11.5], [11.5, 14], [14, 16.5], [16.5, 19], [19, 21.5], [21.5, 24]];
const CAMPO = TRAMOS.flatMap(([a, c]) => [a + 0.6, c - 0.4]);
const PIEZA_PX = 34;

/** Hook de medida: por fotograma, cada rótulo de lugar (en px, dentro o no, pintado o no) y las piezas en pantalla. */
const ganchoMedida = () => {
  window.__medidas = [];
  window.eeMapaFotograma = (m, t) => {
    const p = window.__p;
    const W = m.getContainer().clientWidth, H = m.getContainer().clientHeight;
    const vivo = (e) => !e.oculto && (e.desde ?? 0) <= t && (e.hasta == null || e.hasta > t);
    const piezas = p.elementos.filter((e) => vivo(e) && (e.tipo === 'modelo' || (e.tipo === 'pin' && e.estilo === 'ficha'))).map((e) => m.project(e.en));
    const pintados = new Set(m.queryRenderedFeatures({layers: ['mm-textos']}).filter((f) => f.properties.lugar).map((f) => f.properties.texto));
    const rot = p.elementos.filter((e) => e.tipo === 'texto' && e.lugar && vivo(e) && e.desde >= 9).map((e) => {
      const q = m.project(e.en);
      const dentro = q.x > 30 && q.x < W - 30 && q.y > 40 && q.y < H - 50;
      const cerca = piezas.reduce((d, r) => Math.min(d, Math.hypot(r.x - q.x, r.y - q.y)), 1e9) * (960 / W);
      return {texto: e.texto, x: q.x, y: q.y, dentro, pintado: pintados.has(e.mayusculas ? e.texto.toUpperCase() : e.texto), cerca};
    });
    const pin = p.elementos.find((e) => e.tipo === 'pin' && e.estilo !== 'ficha' && vivo(e));
    window.__medidas.push({t, W, H, rot, pin: pin ? m.project(pin.en) : null, zoom: m.getZoom(),
      suelo: Boolean(m.getLayer('suelo-real')), opSuelo: m.getLayer('suelo-real') ? m.getPaintProperty('suelo-real', 'raster-opacity') : null});
  };
};

try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  if (servidor.exitCode != null) throw new Error(`vite preview no arrancó en ${PUERTO}`);
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((p) => existsSync(p));
  nav = await chromium.launch({executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  const filas = [];
  const vistos = {}; // id → texto → visto sin pisar piezas
  for (const idioma of MEDIR ? ['es'] : ['es', 'en']) {
    const ctx = await nav.newContext({viewport: {width: 1440, height: 900}});
    await ctx.addInitScript((i) => { try { localStorage.setItem('electric-eye:idioma', i); } catch { /* */ } }, idioma);
    const pag = await ctx.newPage();
    pag.setDefaultTimeout(180000);
    await pag.routeWebSocket(/.*/, () => {});
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
    const render = await ctx.newPage();
    await render.routeWebSocket(/.*/, () => {});
    await render.addInitScript(ganchoMedida);
    for (const b of batallas) {
      for (const formato of MEDIR ? ['16x9', '9x16'] : ['16x9']) {
        await pag.click('[data-vista=historia]');
        await pag.waitForSelector(`[data-abrir=${b.id}]`);
        if ((await pag.$eval(`[data-formato="${formato}"]`, (x) => x.getAttribute('aria-pressed'))) !== 'true') await pag.click(`[data-formato="${formato}"]`, {force: true});
        await pag.$eval(`[data-abrir=${b.id}]`, (x) => x.scrollIntoView({block: 'center'}));
        await pag.click(`[data-abrir=${b.id}]`, {force: true});
        const nombre = b.ficha[idioma].nombre;
        await pag.waitForFunction(([n, a]) => window.eeProyecto?.().nombre === n && document.body.dataset.vista === 'editor'
          && (window.eeProyecto().alto > window.eeProyecto().ancho) === a, [nombre, formato === '9x16'], {polling: 250});
        const p = await pag.evaluate(() => window.eeProyecto());
        await render.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
        await render.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});
        const tiempos = MEDIR ? CAMPO : [6, 8.6, 12.5];
        const ancho = formato === '16x9' ? 960 : 540;
        const res = await render.evaluate(async ([p, ts, ancho, img]) => {
          window.__p = p;
          window.__medidas = [];
          const r = await window.eeFotos(p, ancho, ts, img);
          return {urls: r.map((x) => x.url), medidas: window.__medidas};
        }, [p, tiempos, ancho, !MEDIR]);
        const donde = `${b.id} ${formato} ${idioma}`;
        if (!MEDIR) {
          const imgs = res.urls.map((u, k) => {
            const f = `${DIR}/${b.id}-${idioma}-${tiempos[k]}.jpg`;
            writeFileSync(f, Buffer.from(u.split(',')[1], 'base64'));
            return f;
          });
          filas.push({etiqueta: `${nombre} · ${idioma.toUpperCase()}${b.lugar?.aproximada ? (idioma === 'en' ? ' · approximate location' : ' · ubicación aproximada') : ''}`, imagenes: imgs});
          // Plano de situación: a los 6 s, el pin del campo en el cuadro y el mapa a escala de región (zoom < 8).
          const m6 = res.medidas[0];
          if (!m6?.pin || m6.zoom > 8 || m6.pin.x < 0 || m6.pin.x > m6.W || m6.pin.y < 0 || m6.pin.y > m6.H) fallos.push(`${donde}: sin plano de situación a los 6 s (pin ${JSON.stringify(m6?.pin)}, zoom ${m6?.zoom?.toFixed(1)})`);
          const m11 = res.medidas[2];
          const buenos = (m11?.rot ?? []).filter((r) => r.dentro && r.pintado && r.cerca >= PIEZA_PX);
          if (buenos.length < 2) fallos.push(`${donde}: a los 12,5 s solo ${buenos.length} rótulos de lugar a la vista (${JSON.stringify(m11?.rot?.map((r) => [r.texto, r.dentro, r.pintado, Math.round(r.cerca)]))})`);
          if (!m11?.suelo) fallos.push(`${donde}: sin capa de suelo real`);
          console.log(`${donde}: situación ${m6?.pin ? 'sí' : 'no'} (zoom ${m6?.zoom?.toFixed(1)}), rótulos a la vista ${buenos.map((r) => r.texto).join(', ')}`);
        } else {
          // Por tramo: el rótulo vale si en sus dos muestras entra en el cuadro, se pinta y no pisa una pieza.
          vistos[b.id] ??= {};
          for (const [k, m] of res.medidas.entries()) {
            const tramo = Math.floor(k / 2);
            for (const r of m.rot) {
              const v = ((vistos[b.id][r.texto] ??= {})[formato] ??= TRAMOS.map(() => true));
              if (!(r.dentro && r.pintado && r.cerca >= PIEZA_PX)) v[tramo] = false;
            }
          }
          console.log(`${donde}: ${Object.entries(vistos[b.id]).map(([t, v]) => `${t} [${(v[formato] ?? []).map((x) => (x ? 1 : 0)).join('')}]`).join(' · ')}`);
        }
      }
    }
    await ctx.close();
  }
  if (MEDIR) {
    for (const b of datos.batallas) {
      if (!vistos[b.id]) continue;
      for (const r of b.lugar?.rotulos ?? []) {
        const v = vistos[b.id][r.es];
        if (!v) continue; // no estaba puesto: se queda como estaba
        r.tramos = Object.fromEntries(Object.entries(v).map(([f, xs]) => [f, xs.flatMap((x, i) => (x ? [i] : []))]));
        r.visible = Object.values(r.tramos).some((xs) => xs.length > 0);
      }
      console.log(`${b.id}: ${(b.lugar?.rotulos ?? []).map((r) => `${r.es} ${JSON.stringify(r.tramos ?? {})}`).join(' · ')}`);
    }
    writeFileSync('public/batallas/batallas.json', JSON.stringify(datos, null, 1) + '\n');
  } else {
    writeFileSync(`${DIR}/filas.json`, JSON.stringify(filas));
    execFileSync('python3', ['-c', `
import json
from PIL import Image, ImageDraw, ImageFont
filas = json.load(open('${DIR}/filas.json'))
W, H = 480, 270
n = len(filas) // 2
hoja = Image.new('RGB', (2 * (3 * W + 30), n * (H + 30) + 10), (245, 240, 230))
d = ImageDraw.Draw(hoja)
try:
    f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 15)
except OSError:
    f = None
orden = sorted(range(len(filas)), key=lambda i: (filas[i]['etiqueta'].split(' · ')[1] != 'ES', i))
for k, i in enumerate(range(len(filas))):
    fl = filas[i]
    es = ' · ES' in fl['etiqueta']
    col = 0 if es else 1
    fila = [j for j in range(len(filas)) if (' · ES' in filas[j]['etiqueta']) == es].index(i)
    x0, y0 = col * (3 * W + 30) + 5, fila * (H + 30) + 5
    d.text((x0, y0), fl['etiqueta'] + '   (situación 6 s · acercamiento 8,6 s · campo 12,5 s)', fill=(40, 30, 20), font=f)
    for j, ruta in enumerate(fl['imagenes']):
        im = Image.open(ruta).convert('RGB')
        im.thumbnail((W - 6, H))
        hoja.paste(im, (x0 + j * W, y0 + 22))
hoja.save('docs/img/batallas-lugar.jpg', quality=82, optimize=True)
print('docs/img/batallas-lugar.jpg', hoja.size)
`], {stdio: 'inherit'});
  }
} catch (e) { fallos.push(String(e?.stack ?? e)); }
console.log(fallos.length ? `FALLOS:\n- ${fallos.join('\n- ')}` : 'Lugar de las batallas: plano de situación y rótulos de lugar a la vista en todas.');
await fin(fallos.length ? 1 : 0);
