// Hoja de verificación de las cadenas de valor (docs/img/cadenas-valor.jpg) y portadas de la pestaña
// (public/cadenas/portadas/<id>-16x9.jpg y -9x16.jpg). Por cada cadena: el editor tras «Abrir en el editor» y fotogramas
// del render real en ES y EN, 16:9 y 9:16; al final el esquema del chip (16:9 ES y 9:16 EN).
// Uso: con un servidor de la app en marcha (npx vite --port P, o vite preview tras el build):
//   node scripts/cadenas/hoja.mjs P            (~15 min con render por software)
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {cadenaAProyecto, idsEtapas, validarCadena} from '../../servidor/cadenas.mjs';

const PUERTO = Number(process.argv[2] ?? 5873);
const DIR = '.tmp/cadenas-hoja';
mkdirSync(DIR, {recursive: true});
mkdirSync('public/cadenas/portadas', {recursive: true});
// CADENAS=a,b limita la hoja a esas cadenas; HOJA=ruta cambia la salida (por defecto docs/img/cadenas-valor.jpg).
const ids = process.env.CADENAS ? process.env.CADENAS.split(',') : JSON.parse(readFileSync('public/cadenas/indice.json', 'utf8')).cadenas;
const HOJA = process.env.HOJA ?? 'docs/img/cadenas-valor.jpg';
const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const nav = await chromium.launch({executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const capturas = [];
try {
  // Editor: «Abrir en el editor» con clic real.
  const pag = await nav.newPage({viewport: {width: 1440, height: 900}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.addInitScript(() => { try { localStorage.setItem('electric-eye:idioma', 'es'); } catch {} });
  await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
  await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 180000});
  const rp = await nav.newPage({viewport: {width: 1280, height: 1000}});
  await rp.routeWebSocket(/.*/, () => {});
  await rp.goto(`http://127.0.0.1:${PUERTO}/render.html`);
  await rp.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
  const foto = async (p, t, ruta) => {
    const url = await rp.evaluate(([p, a, t]) => window.eeFoto(p, a, t), [p, p.alto > p.ancho ? 540 : 960, t]);
    writeFileSync(ruta, Buffer.from(url.split(',')[1], 'base64'));
    console.log(ruta);
    return ruta;
  };
  for (const id of ids) {
    const c = JSON.parse(readFileSync(`public/cadenas/${id}.json`, 'utf8'));
    await pag.click('#pestanas [data-vista=cadenas]');
    await pag.waitForSelector(`[data-abrir="${id}"]`, {state: 'visible', timeout: 30000});
    await pag.$eval(`[data-abrir="${id}"]`, (b) => b.scrollIntoView({block: 'center'}));
    await pag.click(`#cadenas [data-abrir="${id}"]`, {force: true});
    await pag.waitForFunction(() => document.body.dataset.vista === 'editor', null, {timeout: 20000});
    await pag.waitForFunction(() => document.getElementById('cargando')?.classList.contains('fuera') ?? true, null, {timeout: 60000}).catch(() => {});
    // Que el mapa del editor termine de pintar (teselas y piezas) antes de la captura.
    await pag.evaluate(() => Promise.race([window.eeEditor?.quieto?.(), new Promise((ok) => setTimeout(ok, 60000))]));
    await pag.waitForTimeout(3000);
    const rEd = `${DIR}/${id}-editor.jpg`;
    await pag.screenshot({path: rEd, type: 'jpeg', quality: 80, timeout: 120000});
    capturas.push([rEd, `${c.titulo.es} · editor (Abrir en el editor)`]);
    const n = idsEtapas(c).filter((e) => validarCadena(c).nodos.some((x) => x.etapa === e)).length;
    const es169 = cadenaAProyecto(c, {formato: '16:9', idioma: 'es'}).proyecto;
    const en169 = cadenaAProyecto(c, {formato: '16:9', idioma: 'en'}).proyecto;
    const en916 = cadenaAProyecto(c, {formato: '9:16', idioma: 'en'}).proyecto;
    const es916 = cadenaAProyecto(c, {formato: '9:16', idioma: 'es'}).proyecto;
    const t1 = 5 + 6 * Math.min(1, n - 1) + 4.4;
    const tN = en916.camara.filter((k) => k.corte).map((k) => k.t).filter((t) => t < en916.duracion - 7).pop() + 2.2;
    capturas.push([await foto(es169, t1, `${DIR}/${id}-es-16x9.png`), `${c.titulo.es} · render ES 16:9 (${t1.toFixed(1)} s)`]);
    capturas.push([await foto(en916, tN, `${DIR}/${id}-en-9x16.png`), `${c.titulo.en} · render EN 9:16 (${tN.toFixed(1)} s)`]);
    capturas.push([await foto(en169, en169.duracion - 1.5, `${DIR}/${id}-en-16x9-final.png`), `${c.titulo.en} · render EN 16:9, final`]);
    capturas.push([await foto(es916, es916.duracion - 1.5, `${DIR}/${id}-es-9x16-final.png`), `${c.titulo.es} · render ES 9:16, final`]);
  }
  if (!process.env.CADENAS) {
  const semis = JSON.parse(readFileSync('public/cadenas/semiconductores.json', 'utf8'));
  const e1 = cadenaAProyecto(semis, {formato: '16:9', idioma: 'es', modo: 'esquema'}).proyecto;
  const e2 = cadenaAProyecto(semis, {formato: '9:16', idioma: 'en', modo: 'esquema'}).proyecto;
  capturas.push([await foto(e1, e1.duracion - 2, `${DIR}/esquema-es-16x9.png`), 'Esquema «Cómo se hace un chip» · ES 16:9']);
  capturas.push([await foto(e2, 9, `${DIR}/esquema-en-9x16.png`), 'Esquema «How a chip is made» · EN 9:16 (a mitad)']);
  }
  // Portadas (fotograma final) y hoja.
  const hp = await nav.newPage({viewport: {width: 1200, height: 800}});
  const recorte = async (ruta, ancho) => hp.evaluate(async ([b64, ancho]) => {
    const i = new Image();
    await new Promise((ok) => { i.onload = ok; i.src = `data:image/png;base64,${b64}`; });
    const c = document.createElement('canvas');
    c.width = ancho; c.height = Math.round(ancho * i.naturalHeight / i.naturalWidth);
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  }, [readFileSync(ruta).toString('base64'), ancho]);
  for (const id of ids) {
    writeFileSync(`public/cadenas/portadas/${id}-16x9.jpg`, Buffer.from((await recorte(`${DIR}/${id}-en-16x9-final.png`, 640)).split(',')[1], 'base64'));
    writeFileSync(`public/cadenas/portadas/${id}-9x16.jpg`, Buffer.from((await recorte(`${DIR}/${id}-es-9x16-final.png`, 360)).split(',')[1], 'base64'));
  }
  const imgs = capturas.map(([r, t]) => [`data:image/${r.endsWith('.png') ? 'png' : 'jpeg'};base64,${readFileSync(r).toString('base64')}`, t]);
  const url = await hp.evaluate(async (imgs) => {
    const carga = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = s; });
    const ims = await Promise.all(imgs.map(([s]) => carga(s)));
    // Fila por cadena: editor, 16:9 ES, 9:16 EN, 16:9 EN final, 9:16 ES final (todas a la misma altura).
    const ALTO = 300, pie = 28, sep = 10, COL = 5;
    const anchos = ims.map((i) => Math.round(ALTO * i.naturalWidth / i.naturalHeight));
    const filas = Math.ceil(ims.length / COL);
    const W = Math.max(...Array.from({length: filas}, (_, f) => anchos.slice(f * COL, f * COL + COL).reduce((a, b) => a + b + sep, sep)));
    const c = document.createElement('canvas');
    c.width = W; c.height = filas * (ALTO + pie + sep) + sep;
    const g = c.getContext('2d');
    g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height);
    for (let f = 0; f < filas; f++) {
      let x = sep;
      for (let k = f * COL; k < Math.min(ims.length, f * COL + COL); k++) {
        const y = sep + f * (ALTO + pie + sep);
        g.fillStyle = '#eee'; g.font = '600 15px system-ui, sans-serif';
        g.fillText(imgs[k][1], x + 2, y + 18, anchos[k]);
        g.drawImage(ims[k], x, y + pie, anchos[k], ALTO);
        x += anchos[k] + sep;
      }
    }
    return c.toDataURL('image/jpeg', 0.8);
  }, imgs);
  writeFileSync(HOJA, Buffer.from(url.split(',')[1], 'base64'));
  console.log(HOJA);
} finally {
  await nav.close();
}
