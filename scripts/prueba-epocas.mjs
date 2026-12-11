// Historia → Épocas con clics reales (src/historia.ts): el deslizador llega a 2026, la vista previa pinta el año pedido
// con el año en grande, y «Usar estas fronteras de <año> en el mapa del proyecto» aplica de verdad esas fronteras:
// la pieza queda con esa época, se abre el editor, sale el aviso «Fronteras de <año> aplicadas…», el mapa del editor
// carga las entidades de ese año (2026: «Ucrania ocupada por Rusia», no Rusia) y un fotograma del render las pinta.
// También en inglés: botón y aviso en inglés y nombres de país en inglés en el render (opciones.idioma 'en').
// Uso: node scripts/prueba-epocas.mjs [puerto] [hoja.jpg]   (necesita `npm run build` antes: sirve dist/ con vite preview)
// Capturas sueltas en .tmp/epocas/ (vista previa, editor y fotograma de 1815, 1994 y 2026; 2026 en inglés).
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5811);
const HOJA = process.argv[3];
const DIR = '.tmp/epocas';
mkdirSync(DIR, {recursive: true});
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
const fallos = [];
const capturas = [];
// Entidad que tiene que estar en el mapa del editor tras aplicar cada año (y no estar la que lo contradice).
const ESPERA = {
  1815: {si: 'Imperio otomano'},
  1994: {si: 'Ucrania'},
  2026: {si: 'Ucrania ocupada por Rusia', siEn: 'Russian-occupied Ukraine'},
};
let nav;
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const pag = await nav.newPage({viewport: {width: 1440, height: 900}});
  await pag.routeWebSocket(/.*/, () => {});
  const pulsar = async (sel) => {
    await pag.$eval(sel, (b) => b.scrollIntoView({block: 'center'}));
    try { await pag.click(sel, {timeout: 4000}); } catch { await pag.click(sel, {force: true, timeout: 120000}); }
  };
  // Captura de la sección Épocas por recorte de página (la de elemento espera «estable» y con swiftshader no llega).
  const capturaEpocas = async (ruta) => {
    await pag.$eval('#his-epocas', (s) => s.scrollIntoView({block: 'start'}));
    await pag.waitForTimeout(300);
    const b = await pag.$eval('#his-epocas', (s) => { const r = s.getBoundingClientRect(); return {x: r.x, y: Math.max(0, r.y), width: r.width, height: Math.min(r.height, innerHeight - Math.max(0, r.y))}; });
    await pag.screenshot({path: ruta, type: 'jpeg', quality: 80, clip: b, timeout: 120000});
  };
  // Colores de relleno distintos y saturados (cada uno en ≥ 0,3 % del lienzo): un mapa político del año da muchos.
  const coloresDistintos = async (png) => {
    const hp = await nav.newPage();
    const n = await hp.evaluate(async (b64) => {
      const i = new Image();
      await new Promise((ok) => { i.onload = ok; i.src = `data:image/png;base64,${b64}`; });
      const c = document.createElement('canvas');
      c.width = i.naturalWidth; c.height = i.naturalHeight;
      const g = c.getContext('2d');
      g.drawImage(i, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      const cubos = new Map();
      let total = 0;
      for (let k = 0; k < d.length; k += 16) {
        const r = d[k] / 255, gg = d[k + 1] / 255, b = d[k + 2] / 255;
        const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
        total++;
        if (mx - mn < 0.12 || mx < 0.35) continue;
        let hh = mx === r ? ((gg - b) / (mx - mn)) % 6 : mx === gg ? (b - r) / (mx - mn) + 2 : (r - gg) / (mx - mn) + 4;
        hh = Math.round(((hh * 60 + 360) % 360) / 20);
        // El azul del mar (180–220°) no cuenta.
        if (hh >= 9 && hh <= 11) continue;
        cubos.set(hh, (cubos.get(hh) ?? 0) + 1);
      }
      return [...cubos.values()].filter((v) => v > total * 0.003).length;
    }, png.toString('base64'));
    await hp.close();
    return n;
  };
  const proyecto = () => pag.evaluate(() => window.eeProyecto());
  // Ids de las entidades de época cargadas en las fuentes del mapa del editor.
  const entidadesMapa = () => pag.evaluate(() => {
    const m = window.eeMapa();
    const r = new Set();
    for (const s of Object.keys(m.getStyle()?.sources ?? {}).filter((x) => x.startsWith('mm-epoca-'))) {
      for (const f of m.querySourceFeatures(s)) if (f.properties?.es) r.add(f.properties.es);
    }
    return [...r];
  });

  const abrir = async (idioma) => {
    await pag.addInitScript((i) => { try { localStorage.setItem('electric-eye:idioma', i); } catch {} }, idioma);
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
    await pulsar('[data-vista=historia]');
    await pag.waitForSelector('#historia:not([hidden]) #his-mapa', {timeout: 10000});
    await pag.waitForFunction(() => document.querySelector('#his-mapa')?.dataset.listo === '1', null, {timeout: 30000});
  };
  const elegir = async (a) => {
    await pulsar('[data-vista=historia]');
    // Volver del editor a Historia no es instantáneo (la pestaña se repinta y la lista de batallas llega después): sin
    // esperar a que se vea, el clic en «Usar estas fronteras…» falló una vez con «#his-usar-epoca not visible».
    await pag.waitForSelector('#historia:not([hidden]) #his-usar-epoca', {state: 'visible', timeout: 30000});
    await pag.fill('#his-anio', String(a));
    await pag.press('#his-anio', 'Enter');
    await pag.waitForFunction((x) => document.querySelector('#his-mapa')?.dataset.pintado === String(x), a, {timeout: 30000});
    await pag.waitForTimeout(400);
  };

  await abrir('es');
  // El deslizador llega a 2026 y hay botón rápido de 2026.
  const max = await pag.$eval('#his-anio-deslizador', (d) => Number(d.max));
  if (max !== 2026) fallos.push(`el deslizador acaba en ${max}, no en 2026`);
  const chips = await pag.$$eval('#his-epocas .his-hitos button', (bs) => bs.map((b) => b.textContent));
  for (const c of ['1991', '2008', '2026']) if (!chips.includes(c)) fallos.push(`falta el botón rápido ${c} (${chips.join(', ')})`);
  if (!(await pag.$('#his-leyenda-epoca'))) fallos.push('falta la leyenda de la vista previa');

  for (const a of [1815, 1994, 2026]) {
    await elegir(a);
    const txt = (await pag.textContent('#his-usar-epoca'))?.trim();
    if (txt !== `Usar estas fronteras de ${a} en el mapa del proyecto`) fallos.push(`botón de ${a}: «${txt}»`);
    const ruta = `${DIR}/${a}-vista-previa.jpg`;
    await capturaEpocas(ruta);
    capturas.push([ruta, `${a} · Historia → Épocas`]);
    await pag.waitForSelector('#his-usar-epoca', {state: 'visible', timeout: 30000});
    await pulsar('#his-usar-epoca');
    await pag.waitForFunction(() => document.body.dataset.vista === 'editor', null, {timeout: 10000}).catch(() => {});
    if ((await pag.evaluate(() => document.body.dataset.vista)) !== 'editor') fallos.push(`${a}: el botón no abre el editor`);
    if ((await proyecto()).epoca !== a) fallos.push(`${a}: la pieza no quedó con la época ${a} (${(await proyecto()).epoca})`);
    const aviso = (await pag.textContent('#aviso'))?.trim();
    if (aviso !== `Fronteras de ${a} aplicadas al mapa del proyecto`) fallos.push(`${a}: aviso «${aviso}»`);
    // El mapa del editor tiene las entidades del año.
    // El primer año abre el editor en frío: el mapa entero (estilo, teselas, rótulos) tiene que cargar antes que la época.
    // Medido en un contenedor nuevo con SwiftShader: 1815 a los 36 s, 1994 a 1,4 s y 2026 a 0,5 s. Se espera hasta 90 s
    // (sale en cuanto llega, como el velo de abajo, que admite 45 s más); con 20 s la prueba fallaba con la app bien.
    let ents = [];
    for (let i = 0; i < 180 && !ents.includes(ESPERA[a].si); i++) { await pag.waitForTimeout(500); ents = await entidadesMapa(); }
    if (!ents.includes(ESPERA[a].si)) fallos.push(`${a}: el mapa del editor no tiene «${ESPERA[a].si}» (${ents.length} entidades)`);
    // El velo «Cargando el atlas…» tiene que irse (si se queda pegado encima del mapa, es un fallo de la app).
    const sinVelo = await pag.waitForFunction(() => document.getElementById('cargando')?.classList.contains('fuera') ?? true, null, {timeout: 45000}).then(() => true).catch(() => false);
    if (!sinVelo) fallos.push(`${a}: «Cargando el atlas…» sigue encima del mapa del editor`);
    await pag.waitForTimeout(2500);
    const rEd = `${DIR}/${a}-editor.jpg`;
    await pag.screenshot({path: rEd, type: 'jpeg', quality: 80, timeout: 120000});
    // Las fronteras del año se VEN en el lienzo del editor: estados rellenos de colores distintos (no basta con que las
    // entidades estén cargadas; antes el mapa quedaba igual que sin época).
    const caja = await pag.evaluate(() => { const r = window.eeMapa().getCanvas().getBoundingClientRect(); return {x: r.x, y: r.y, width: r.width, height: r.height}; });
    const png = await pag.screenshot({clip: caja, type: 'png', timeout: 120000});
    const n = await coloresDistintos(png);
    console.log(`${a}: ${n} colores de estado en el lienzo del editor`);
    if (n < 6) fallos.push(`${a}: el editor no muestra las fronteras del año en color (${n} colores de estado en el lienzo)`);
    capturas.push([rEd, `${a} · editor tras pulsar el botón`]);
  }

  // Fotogramas de render (motor real, render.html) de cada año, y 2026 con el vídeo en inglés.
  const base = await proyecto();
  const rp = await nav.newPage({viewport: {width: 1280, height: 800}});
  await rp.addInitScript(() => { window.eePruebaEpocas = true; });
  await rp.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await rp.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
  for (const [a, idioma] of [[1815, 'es'], [1994, 'es'], [2026, 'es'], [2026, 'en']]) {
    // Cámara fija sobre Europa y el mar Negro (zoom 3,3): se leen los nombres y, en 2026, Crimea y lo ocupado de Ucrania.
    const p = {...structuredClone(base), epoca: a, opciones: {...(base.opciones ?? {}), idioma},
      camara: [{id: 'k0', t: 0, centro: [24, 48], zoom: 3.3, rumbo: 0, inclinacion: 0, curva: 'suave', vuelo: false}]};
    const url = await rp.evaluate(([p]) => window.eeFoto(p, 960, 1), [p]);
    const ruta = `${DIR}/${a}-render-${idioma}.png`;
    writeFileSync(ruta, Buffer.from(url.split(',')[1], 'base64'));
    capturas.push([ruta, `${a} · fotograma de render (${idioma.toUpperCase()})`]);
    // Mapa político: cada estado del encuadre con su nombre (en 1815 faltaban FRANCIA, IMPERIO OTOMANO, REINO UNIDO…).
    const nombres = await rp.evaluate(() => window.eeRotulosEpoca?.() ?? []);
    console.log(`${a} ${idioma}: ${nombres.length} nombres visibles en el render`);
    if (nombres.length < 6) fallos.push(`${a} (${idioma}): solo ${nombres.length} nombres de estado en el render (${nombres.join(', ')})`);
    const bajos = nombres.map((n) => n.toLowerCase());
    if (a === 1815 && idioma === 'es') for (const n of ['Francia', 'Imperio otomano', 'Reino Unido', 'Imperio ruso']) if (!bajos.includes(n.toLowerCase())) fallos.push(`1815: falta el nombre ${n} en el render`);
    // Cada nombre dentro de su estado, entero en el cuadro y sin pisar a otro (con aire).
    const cajas = await rp.evaluate(() => window.eeNombresPoliticos?.() ?? []);
    for (const c of cajas) if (!c.dentro) fallos.push(`${a} (${idioma}): «${c.nombre}» se sale de su estado`);
    for (const c of cajas) if (c.caja[0] < 0 || c.caja[1] < 0 || c.caja[2] > 960 || c.caja[3] > 540) fallos.push(`${a} (${idioma}): «${c.nombre}» cortado por el borde`);
    for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
      const [x, y] = [cajas[i].caja, cajas[j].caja];
      if (x[0] < y[2] + 3 && x[2] + 3 > y[0] && x[1] < y[3] + 3 && x[3] + 3 > y[1]) fallos.push(`${a} (${idioma}): «${cajas[i].nombre}» y «${cajas[j].nombre}» se pisan`);
    }
  }
  // Nombres en inglés en el render: los rótulos de época del mapa usan nombre_en.
  const campo = await rp.evaluate(() => {
    const m = window.eeMapa?.();
    return m ? JSON.stringify(m.getLayoutProperty('mm-epoca-0-rotulos-pleno', 'text-field')) : null;
  });
  if (campo && !campo.includes('nombre_en')) fallos.push(`render en inglés sin nombres en inglés (${campo})`);
  await rp.close();

  // Interfaz en inglés: botón y aviso.
  await abrir('en');
  await elegir(2026);
  const txtEn = (await pag.textContent('#his-usar-epoca'))?.trim();
  if (txtEn !== 'Use these 2026 borders in the project map') fallos.push(`botón en inglés: «${txtEn}»`);
  const rEn = `${DIR}/2026-vista-previa-en.jpg`;
  await capturaEpocas(rEn);
  capturas.push([rEn, '2026 · Historia → Eras (EN)']);
  await pulsar('#his-usar-epoca');
  await pag.waitForTimeout(500);
  const avisoEn = (await pag.textContent('#aviso'))?.trim();
  if (avisoEn !== '2026 borders applied to the project map') fallos.push(`aviso en inglés: «${avisoEn}»`);

  // Hoja con todas las capturas (docs/img/epocas-2026.jpg).
  if (HOJA) {
    const {readFileSync} = await import('node:fs');
    const imgs = capturas.map(([r, t]) => [`data:image/${r.endsWith('.png') ? 'png' : 'jpeg'};base64,${readFileSync(r).toString('base64')}`, t]);
    const hp = await nav.newPage({viewport: {width: 1200, height: 800}});
    const url = await hp.evaluate(async (imgs) => {
      const carga = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = s; });
      const ims = await Promise.all(imgs.map(([s]) => carga(s)));
      const W = 640, COL = 2, pie = 30;
      const altos = ims.map((i) => Math.round(W * i.naturalHeight / i.naturalWidth));
      const filas = [];
      for (let k = 0; k < ims.length; k += COL) filas.push(Math.max(...altos.slice(k, k + COL)) + pie);
      const c = document.createElement('canvas');
      c.width = W * COL + 10 * (COL + 1);
      c.height = filas.reduce((a, b) => a + b + 10, 10);
      const g = c.getContext('2d');
      g.fillStyle = '#111';
      g.fillRect(0, 0, c.width, c.height);
      let y = 10;
      for (let k = 0; k < ims.length; k++) {
        const x = 10 + (k % COL) * (W + 10);
        g.drawImage(ims[k], x, y + pie, W, altos[k]);
        g.fillStyle = '#eee';
        g.font = '600 17px system-ui, sans-serif';
        g.fillText(imgs[k][1], x + 4, y + 21);
        if (k % COL === COL - 1 || k === ims.length - 1) y += filas[Math.floor(k / COL)] + 10;
      }
      return c.toDataURL('image/jpeg', 0.78);
    }, imgs);
    writeFileSync(HOJA, Buffer.from(url.split(',')[1], 'base64'));
    await hp.close();
  }
} catch (e) { fallos.push(String(e?.stack ?? e)); }
try { await nav?.close(); } catch {}
console.log(fallos.length ? fallos.join('\n') : 'Épocas: deslizador hasta 2026, botones 1991/2008/2026, vista previa con año y leyenda; 1815, 1994 y 2026 aplicados al editor con aviso y entidades del año; fotogramas de render; interfaz y nombres en inglés');
console.log(`capturas: ${capturas.map(([r]) => r).join(', ')}`);
fin(fallos.length ? 1 : 0);
