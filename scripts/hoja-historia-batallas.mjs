// Hoja de capturas de las batallas de la pestaña Historia (docs/img/historia-batallas.jpg): para cada batalla de
// public/batallas/batallas.json, en español y en inglés, el editor justo después de pulsar «Abrir» (lo que ve el usuario)
// y un fotograma de render (render.html, window.eeFoto) del despliegue (11,5 s) y de la maniobra (16,5 s).
// Uso: npm run build && node scripts/hoja-historia-batallas.mjs [puerto]   (Python 3 con Pillow para componer la hoja)
// IDS=lepanto,gettysburg SALIDA=docs/img/batallas-b2.jpg: solo esas batallas, en otra hoja. EXTRA=stalingrado añade las
// filas de la batalla por prompt que deja scripts/prueba-batalla-prompt.mjs (.tmp/hoja-historia/stalingrado-<idioma>-16x9).
import {execFileSync, spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5801);
const DIR = '.tmp/hoja-historia';
mkdirSync(DIR, {recursive: true});
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (c) => { try { process.kill(-servidor.pid); } catch {} process.exit(c); };
const IDS = process.env.IDS ? process.env.IDS.split(',') : null;
const SALIDA = process.env.SALIDA ?? 'docs/img/historia-batallas.jpg';
const batallas = JSON.parse(readFileSync('public/batallas/batallas.json', 'utf8')).batallas.filter((b) => !IDS || IDS.includes(b.id));
try {
  for (let i = 0; i < 60; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((p) => existsSync(p));
  const nav = await chromium.launch({executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  const filas = [];
  for (const idioma of ['es', 'en']) {
    // Español a 1280 px y inglés a 1920 px: los dos anchos con los que el usuario vio «Abrir» sin nada.
    const ctx = await nav.newContext({viewport: idioma === 'es' ? {width: 1280, height: 800} : {width: 1920, height: 1080}});
    await ctx.addInitScript((i) => { try { localStorage.setItem('electric-eye:idioma', i); } catch { /* */ } }, idioma);
    const pag = await ctx.newPage();
    pag.setDefaultTimeout(180000);
    await pag.routeWebSocket(/.*/, () => {});
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
    const render = await ctx.newPage();
    await render.routeWebSocket(/.*/, () => {});
    await render.goto(`http://127.0.0.1:${PUERTO}/render.html`);
    await render.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
    for (const b of batallas) {
      // Reanudable: con la máquina cargada Chromium puede caerse a 1920 px; lo ya capturado se aprovecha.
      const hechas = [`${DIR}/${b.id}-${idioma}-editor.png`, `${DIR}/${b.id}-${idioma}-11.5.png`, `${DIR}/${b.id}-${idioma}-16.5.png`];
      if (process.env.REANUDAR && hechas.every((f) => existsSync(f))) {
        filas.push({etiqueta: `${b.ficha[idioma].nombre} · ${idioma.toUpperCase()}`, imagenes: hechas});
        continue;
      }
      await pag.click('[data-vista=historia]');
      await pag.waitForSelector(`[data-abrir=${b.id}]`);
      await pag.$eval(`[data-abrir=${b.id}]`, (x) => x.scrollIntoView({block: 'center'}));
      await pag.click(`[data-abrir=${b.id}]`, {force: true});
      const nombre = b.ficha[idioma].nombre;
      await pag.waitForFunction((n) => window.eeProyecto?.().nombre === n && document.body.dataset.vista === 'editor', nombre, {polling: 250});
      // El atlas y las piezas: se espera a que el mapa quede quieto (idle) y un poco más para los modelos 3D.
      await pag.evaluate(() => new Promise((ok) => { const m = window.mm.map; if (m.loaded()) ok(); else m.once('idle', ok); setTimeout(ok, 60000); }));
      await pag.waitForTimeout(2500);
      const editor = `${DIR}/${b.id}-${idioma}-editor.png`;
      await pag.screenshot({path: editor});
      const p = await pag.evaluate(() => window.eeProyecto());
      const fotos = [];
      for (const t of [11.5, 16.5]) {
        const url = await render.evaluate(([p, t]) => window.eeFoto(p, 640, t), [p, t]);
        const f = `${DIR}/${b.id}-${idioma}-${t}.png`;
        writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
        fotos.push(f);
      }
      filas.push({etiqueta: `${nombre} · ${idioma.toUpperCase()}`, imagenes: [editor, ...fotos]});
      console.log(`${b.id} ${idioma}: editor y 2 fotogramas`);
    }
    for (const id of process.env.EXTRA ? process.env.EXTRA.split(',') : []) {
      const pre = `${DIR}/${id}-${idioma}-16x9`;
      const p = JSON.parse(readFileSync(`${pre}.json`, 'utf8'));
      const fotos = [];
      for (const t of [11.5, 16.5]) {
        const url = await render.evaluate(([p, t]) => window.eeFoto(p, 640, t), [p, t]);
        writeFileSync(`${pre}-${t}.png`, Buffer.from(url.split(',')[1], 'base64'));
        fotos.push(`${pre}-${t}.png`);
      }
      filas.push({etiqueta: `${p.nombre} (por prompt, MCP) · ${idioma.toUpperCase()}`, imagenes: [`${pre}-editor.png`, ...fotos]});
      console.log(`${id} ${idioma}: editor y 2 fotogramas`);
    }
    await ctx.close();
  }
  await nav.close();
  writeFileSync(`${DIR}/filas.json`, JSON.stringify(filas));
  execFileSync('python3', ['-c', `
import json
from PIL import Image, ImageDraw
filas = json.load(open('${DIR}/filas.json'))
W, H = 560, 315
hoja = Image.new('RGB', (2 * (3 * W + 20), (len(filas) // 2) * (H + 34) + 10), (245, 240, 230))
d = ImageDraw.Draw(hoja)
for i, f in enumerate(filas):
    col, fila = (0 if i < len(filas) // 2 else 1), i % (len(filas) // 2)
    x0, y0 = col * (3 * W + 20) + 5, fila * (H + 34) + 5
    d.text((x0, y0), f['etiqueta'] + '   (editor tras «Abrir» · render 11,5 s · render 16,5 s)', fill=(40, 30, 20))
    for j, ruta in enumerate(f['imagenes']):
        im = Image.open(ruta).convert('RGB')
        im.thumbnail((W - 6, H))
        hoja.paste(im, (x0 + j * W, y0 + 22))
hoja.save('${SALIDA}', quality=80, optimize=True)
print('${SALIDA}', hoja.size)
`], {stdio: 'inherit'});
  fin(0);
} catch (e) {
  console.error(e);
  fin(1);
}
