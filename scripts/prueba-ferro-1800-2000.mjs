// Ferrocarriles 1800–2000 (Editor → Capas temáticas, grupo «ferrocarriles-1800-2000»).
// 1) Datos: cada capa del grupo existe, cada rasgo tiene año entero 1800–2000, nombre ES/EN, fuente, URL y licencia, y
//    geometría de líneas con coordenadas válidas; la capa no se sale de los años de su nombre; FUENTES.md la cita.
// 2) Editor con clics reales: cabecera visible (año grande, deslizador, marcas 1830/1870/1914/1945/2000, ▶, huecos),
//    «Añadir las N capas», marca 1830 → solo lo abierto hasta 1830 en TODAS las capas, teclado (Inicio/Fin/flechas),
//    año en el JSON del proyecto, ▶ → el año avanza en el vídeo (fotogramas de render a 0 %, 50 % y 100 %).
// 3) Inglés: panel sin español y leyenda «Railways in <año>».
// Uso: node scripts/prueba-ferro-1800-2000.mjs [puerto] [hoja.jpg]   (necesita `npm run build`: sirve dist/ con vite preview)
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5831);
const T0 = Date.now();
const reloj = (q) => console.log(`[${((Date.now() - T0) / 1000).toFixed(0)} s] ${q}`);
const HOJA = process.argv[3];
const DIR = '.tmp/ferro-1800-2000';
mkdirSync(DIR, {recursive: true});
const fallos = [];
const GRUPO = 'ferrocarriles-1800-2000';

// ── 1. Datos ───────────────────────────────────────────────────────────────────────────────────────────────────
const cat = JSON.parse(readFileSync('public/data/tematicas/catalogo.json', 'utf8')).filter((c) => c.grupo === GRUPO);
const fuentes = readFileSync('docs/ferrocarriles/FUENTES.md', 'utf8');
if (cat.length < 4) fallos.push(`solo ${cat.length} capas en el grupo ${GRUPO}`);
const datos = {};
for (const c of cat) {
  for (const k of ['nombre', 'nombre_en', 'fuente', 'fuente_en', 'licencia', 'licencia_en', 'url', 'notas', 'notas_en']) if (!c[k]) fallos.push(`${c.id}: falta «${k}» en el catálogo`);
  if (c.campos?.anio !== 'anio') fallos.push(`${c.id}: sin campos.anio (el año no la filtraría)`);
  if (!fuentes.includes(c.id)) fallos.push(`${c.id}: no aparece en docs/ferrocarriles/FUENTES.md`);
  const ruta = `public/${c.archivo}`;
  if (!existsSync(ruta)) { fallos.push(`${c.id}: falta ${ruta}`); continue; }
  const fc = JSON.parse(readFileSync(ruta, 'utf8'));
  datos[c.id] = fc.features;
  if (!fc.features?.length) fallos.push(`${c.id}: sin rasgos`);
  const [a0, a1] = (c.nombre.match(/(\d{4})(?:–(\d{4}))?/) ?? []).slice(1).map(Number);
  for (const [i, f] of (fc.features ?? []).entries()) {
    const q = f.properties ?? {};
    if (!Number.isInteger(q.anio) || q.anio < 1800 || q.anio > 2000) fallos.push(`${c.id}[${i}]: año «${q.anio}» fuera de 1800–2000`);
    if (a0 && (q.anio < a0 || q.anio > (a1 || a0))) fallos.push(`${c.id}[${i}]: año ${q.anio} fuera de ${a0}–${a1 || a0} (nombre de la capa)`);
    for (const k of ['nombre', 'nombre_en', 'fuente', 'url_fuente', 'licencia', 'precision', 'precision_en']) if (!q[k]) fallos.push(`${c.id}[${i}]: falta «${k}»`);
    if (q.url_fuente && !/^https:\/\//.test(q.url_fuente)) fallos.push(`${c.id}[${i}]: url_fuente no es https`);
    if (!['LineString', 'MultiLineString'].includes(f.geometry?.type)) { fallos.push(`${c.id}[${i}]: geometría ${f.geometry?.type}`); continue; }
    const lineas = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const l of lineas) for (const [x, y] of l) if (!(Math.abs(x) <= 180 && Math.abs(y) <= 90)) { fallos.push(`${c.id}[${i}]: coordenada inválida ${x},${y}`); break; }
  }
}
// Tandas 2 y 3 de capas abiertas (§11 bis/ter): países, años de líneas famosas, sin metros; Transiberiano solo por tramos.
if (!datos['ferro-canada']?.length) fallos.push('falta ferro-canada (U. de Toronto)');
for (const k of ['Rusia', 'India', 'Argentina', 'Brasil', 'Sudáfrica', 'Chile']) if (!datos['ferro-abierta-mundo']?.some((f) => f.properties.pais === k)) fallos.push(`ferro-abierta-mundo: sin líneas de ${k}`);
const anioDe = (id, q) => datos[id]?.find((f) => f.properties.wikidata === q)?.properties.anio;
for (const [id, q, a] of [['ferro-abierta-mundo', 'Q803184', 1851], ['ferro-abierta-mundo', 'Q5061366', 1853], ['ferro-abierta-mundo', 'Q1274493', 1858],
  ['ferro-abierta-mundo', 'Q8961474', 1856], ['ferro-abierta-mundo', 'Q2962328', 1913]])
  if (anioDe(id, q) !== a) fallos.push(`${id}: ${q} debería abrir en ${a} (da ${anioDe(id, q)})`);
for (const c of cat.filter((x) => x.subgrupo === 'abiertas')) for (const f of datos[c.id] ?? [])
  if (/\bmetro\b|\btram(way)?\b|tranv[ií]a|funic/i.test(`${f.properties.nombre} ${f.properties.nombre_en}`)) fallos.push(`${c.id}: «${f.properties.nombre}» no es ferrocarril de línea`);
// Transiberiano (§11 ter): solo por tramos, cada uno con su año de la tabla de ru.wikipedia; nunca la línea entera con un año
// (Wikidata Q58767 da 1903 para 9 000 km construidos de 1891 a 1916).
const transsib = (datos['ferro-abierta-mundo'] ?? []).filter((f) => f.properties.wikidata === 'Q58767' || /trans-siberian|transiber/i.test(`${f.properties.nombre} ${f.properties.nombre_en}`));
for (const f of transsib) {
  const q = f.properties;
  if (!q.tramo || !/^Transiberiano: .+–.+$/.test(q.nombre) || !/^Trans-Siberian: .+–.+$/.test(q.nombre_en)) fallos.push(`Transiberiano sin tramo: «${q.nombre}»`);
  if (!/ru\.wikipedia\.org/.test(q.url_fuente) || !/relación 4224465/.test(q.fuente)) fallos.push(`Transiberiano ${q.tramo}: fuente «${q.fuente}»`);
  if (!(q.anio >= 1891 && q.anio <= 1916 && q.anio_permanente >= q.anio)) fallos.push(`Transiberiano ${q.tramo}: años ${q.anio}/${q.anio_permanente}`);
}
if (transsib.length && new Set(transsib.map((f) => f.properties.anio)).size < 5) fallos.push('Transiberiano: los tramos no llevan años distintos');
for (const [tramo, a] of [['omsk-ob', 1895], ['kras-irk', 1897], ['graf-vlad', 1894], ['uri-boch', 1913]])
  if (transsib.length && transsib.find((f) => f.properties.tramo === tramo)?.properties.anio !== a) fallos.push(`Transiberiano ${tramo}: debería abrir en ${a}`);
// Tanda 4 «huecos» (§11 quater): países nuevos, tramos con su año y nada de líneas largas con un solo año engañoso.
for (const k of ['Reino Unido', 'China', 'Australia', 'Turquía', 'Irán', 'Tailandia']) if (!datos['ferro-abierta-mundo']?.some((f) => f.properties.pais === k)) fallos.push(`ferro-abierta-mundo: sin líneas de ${k}`);
const tramo = (id, t) => datos[id]?.find((f) => f.properties.tramo === t)?.properties;
for (const [id, t, a] of [['ferro-abierta-francia', 'sel-1', 1830], ['ferro-abierta-francia', 'sel-2', 1832], ['ferro-abierta-francia', 'sel-3', 1832],
  ['ferro-abierta-mundo', 'tsarskoye', 1837], ['ferro-alta-velocidad', 'lgv-1981', 1981], ['ferro-alta-velocidad', 'lgv-1983', 1983]])
  if (tramo(id, t)?.anio !== a) fallos.push(`${id}: tramo ${t} debería abrir en ${a} (da ${tramo(id, t)?.anio})`);
if (anioDe('ferro-abierta-japon', 'Q99250') !== 1988) fallos.push('Seikan (Q99250) debería abrir en 1988');
for (const q of ['Q803148', 'Q802972', 'Q802974', 'Q639128', 'Q559037', 'Q314958']) for (const c of cat) if (anioDe(c.id, q) != null) fallos.push(`${c.id}: ${q} es una línea construida durante décadas: no se dibuja con un solo año`);
for (const c of cat) for (const f of datos[c.id] ?? []) if (/wikidata\.org/.test(f.properties.url_fuente ?? '') && !/Wikidata Q\d+/.test(f.properties.fuente)) fallos.push(`${c.id}: «${f.properties.nombre}» sin Q de Wikidata en la fuente`);
// Años distintos abiertos hasta a (el mapa parte cada rasgo en piezas: se comparan los años, no el número de rasgos).
// Los rasgos con `fin` (Canadá: año de abandono) se quitan desde ese año.
const hastaN = (id, a) => new Set((datos[id] ?? []).filter((f) => f.properties.anio <= a && !(f.properties.fin != null && f.properties.fin <= a)).map((f) => f.properties.anio)).size;
console.log(`datos: ${cat.map((c) => `${c.id} ${datos[c.id]?.length ?? 0}`).join(', ')}`);

// ── 2 y 3. Editor y render ─────────────────────────────────────────────────────────────────────────────────────
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
const capturas = [];
let nav;
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const ctx = await nav.newContext({viewport: {width: 1440, height: 900}});
  let pag = await ctx.newPage();
  await pag.routeWebSocket(/.*/, () => {});
  const pulsar = async (sel) => {
    await pag.$eval(sel, (b) => b.scrollIntoView({block: 'center'}));
    try { await pag.click(sel, {timeout: 4000}); } catch { await pag.click(sel, {force: true, timeout: 120000}); }
  };
  const proyecto = () => pag.evaluate(() => window.eeProyecto());
  const abrir = async (idioma) => {
    if (pag.isClosed()) { pag = await ctx.newPage(); await pag.routeWebSocket(/.*/, () => {}); }
    await ctx.addInitScript((i) => { try { localStorage.setItem('electric-eye:idioma', i); } catch {} }, idioma);
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
    if (await pag.$('[data-vista=editor]')) await pulsar('[data-vista=editor]');
    await pag.waitForFunction(() => [...document.querySelectorAll('#herramientas button')].some((b) => /Capas|Layers/.test(b.textContent)), null, {timeout: 60000});
    await pag.evaluate(() => [...document.querySelectorAll('#herramientas button')].find((b) => /Capas|Layers/.test(b.textContent)).click());
    await pag.waitForSelector('#ferro-bloque', {timeout: 60000});
  };
  // Rasgos que tiene de verdad la fuente del mapa de cada capa del grupo.
  const enMapa = () => pag.evaluate(async (grupo) => {
    const p = window.eeProyecto(), m = window.eeMapa();
    const r = {};
    for (const e of p.elementos.filter((x) => x.tipo === 'capa' && x.capa.startsWith('ferro-'))) {
      const d = await m.getSource(`tm-${e.id}`)?.getData?.();
      r[e.capa] = (d?.features ?? []).filter((f) => f.properties?.anio != null).map((f) => f.properties.anio);
    }
    return r;
  }, GRUPO);
  const esperarAnio = async (a) => {
    for (let i = 0; i < 60; i++) {
      const r = await enMapa();
      if (Object.keys(r).length === cat.length && cat.every((c) => new Set(r[c.id] ?? []).size === hastaN(c.id, a))) return r;
      await pag.waitForTimeout(500);
    }
    return enMapa();
  };
  const comprobarAnio = (r, a, como) => {
    for (const c of cat) {
      const v = r[c.id] ?? [];
      if (v.some((x) => x > a)) fallos.push(`${como}: ${c.id} enseña rasgos posteriores a ${a}`);
      if (new Set(v).size !== hastaN(c.id, a)) fallos.push(`${como}: ${c.id} enseña ${new Set(v).size} años de apertura distintos, deberían ser ${hastaN(c.id, a)}`);
    }
  };

  await abrir('es');
  reloj('editor abierto');
  // Cabecera: todo a la vista.
  const cab = await pag.evaluate(() => {
    const b = document.querySelector('#ferro-bloque');
    const vis = (s) => { const x = b.querySelector(s); if (!x) return false; const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    return {
      grupo: [...document.querySelectorAll('h4.grupo-capas')].map((h) => h.textContent),
      anio: b.querySelector('#ferro-anio-valor')?.textContent, tam: parseFloat(getComputedStyle(b.querySelector('#ferro-anio-valor')).fontSize),
      marcas: [...b.querySelectorAll('.ferro-marca')].map((x) => x.textContent), play: vis('#ferro-play'), deslizador: vis('#ferro-anio'),
      etiqueta: document.querySelector('label[for=ferro-anio]')?.textContent,
      huecos: b.querySelector('.ferro-huecos')?.open, nHuecos: b.querySelectorAll('.ferro-huecos li').length,
      muestras: document.querySelectorAll('.capa-catalogo .ferro-muestra').length,
    };
  });
  if (!cab.grupo.includes('Ferrocarriles 1800–2000')) fallos.push(`falta el grupo «Ferrocarriles 1800–2000» (${cab.grupo.join(', ')})`);
  if (cab.anio !== '2000') fallos.push(`año inicial «${cab.anio}», no 2000`);
  if (!(cab.tam >= 28)) fallos.push(`el año no es grande (${cab.tam}px)`);
  if (cab.marcas.join() !== '1830,1870,1914,1945,2000') fallos.push(`marcas de época «${cab.marcas.join()}»`);
  if (!cab.play || !cab.deslizador || !cab.etiqueta) fallos.push('deslizador, etiqueta o ▶ no visibles');
  if (!cab.huecos || cab.nHuecos < 4) fallos.push(`lista de huecos cerrada o corta (${cab.nHuecos})`);
  // Otros grupos con año (Internet 1850–2026) usan las mismas muestras: al menos una por capa de ferrocarril.
  if (cab.muestras < cat.length) fallos.push(`${cab.muestras} muestras de color para ${cat.length} capas`);

  await pulsar('#ferro-todas');
  await pag.waitForSelector('#ferro-bloque', {state: 'attached', timeout: 90000});
  const nCapas = (await proyecto()).elementos.filter((e) => e.tipo === 'capa' && e.capa.startsWith('ferro-')).length;
  if (nCapas !== cat.length) fallos.push(`«Añadir las capas» añadió ${nCapas} de ${cat.length}`);

  // Marca 1830 (clic).
  await pag.evaluate(() => [...document.querySelectorAll('.ferro-marca')].find((b) => b.textContent === '1830').click());
  await pag.waitForSelector('#ferro-bloque', {state: 'attached', timeout: 90000});
  if ((await proyecto()).anioFerro?.anio !== 1830) fallos.push(`marca 1830 → anioFerro ${JSON.stringify((await proyecto()).anioFerro)}`);
  comprobarAnio(await esperarAnio(1830), 1830, 'marca 1830');
  await pag.waitForTimeout(1500);
  await pag.screenshot({path: `${DIR}/editor-1830-es.jpg`, type: 'jpeg', quality: 80, timeout: 120000});
  capturas.push([`${DIR}/editor-1830-es.jpg`, 'Editor · 1830 (ES)']);

  // Teclado: Fin → 2000, flecha izquierda → 1999, Inicio → 1800.
  await pag.focus('#ferro-anio');
  await pag.keyboard.press('End');
  await pag.waitForTimeout(200);
  if ((await proyecto()).anioFerro?.anio !== 2000) fallos.push(`tecla Fin → ${(await proyecto()).anioFerro?.anio}`);
  await pag.focus('#ferro-anio');
  await pag.keyboard.press('ArrowLeft');
  await pag.waitForTimeout(200);
  const vt = await pag.$eval('#ferro-anio', (r) => r.getAttribute('aria-valuetext'));
  if ((await proyecto()).anioFerro?.anio !== 1999 || vt !== 'Año 1999') fallos.push(`flecha izquierda → ${(await proyecto()).anioFerro?.anio}, aria-valuetext «${vt}»`);
  await pag.focus('#ferro-anio');
  await pag.keyboard.press('Home');
  await pag.waitForTimeout(200);
  if ((await proyecto()).anioFerro?.anio !== 1800) fallos.push(`tecla Inicio → ${(await proyecto()).anioFerro?.anio}`);
  comprobarAnio(await esperarAnio(1800), 1800, 'Inicio (1800)');
  // Marca 1914 y año en el JSON del proyecto.
  await pag.evaluate(() => [...document.querySelectorAll('.ferro-marca')].find((b) => b.textContent === '1914').click());
  await pag.waitForSelector('#ferro-bloque', {state: 'attached', timeout: 90000});
  comprobarAnio(await esperarAnio(1914), 1914, 'marca 1914');
  const json = JSON.parse(JSON.stringify(await proyecto()));
  if (json.anioFerro?.anio !== 1914) fallos.push('el año no queda en el JSON del proyecto');

  // ▶: el año avanza en el vídeo.
  await pulsar('#ferro-play');
  await pag.waitForSelector('#ferro-bloque', {state: 'attached', timeout: 90000});
  const af = (await proyecto()).anioFerro;
  if (!(af?.fin === 2000 && af.t1 > (af.t0 ?? 0))) fallos.push(`▶ no programa el avance del año (${JSON.stringify(af)})`);
  if ((await pag.$eval('#ferro-play', (b) => b.getAttribute('aria-pressed'))) !== 'true') fallos.push('▶ sin aria-pressed=true');
  const base = await proyecto();
  // El editor con 10 capas y la página de render a la vez agotaban la memoria de swiftshader: se cierra el editor.
  await pag.close();
  reloj('editor comprobado');

  // Fotogramas de render: avance (0 %, 50 %, 100 %) y años fijos 1830/1870/1914/1950/2000 en ES y EN.
  let rp = await ctx.newPage();
  await rp.setViewportSize({width: 1280, height: 800});
  await rp.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await rp.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
  const t0 = af?.t0 ?? 0, t1 = af?.t1 ?? base.duracion;
  for (const [k, esperado] of [[0, af?.anio], [0.5, Math.round(af?.anio + (2000 - af?.anio) * 0.5)], [1, 2000]]) {
    const t = Math.min(base.duracion - 0.01, t0 + (t1 - t0) * k);
    await rp.evaluate(([p, t]) => window.eeFoto(p, 640, t), [base, t]);
    const a = await rp.evaluate(() => window.eeAnioFerro?.());
    if (Math.abs(a - esperado) > 1) fallos.push(`vídeo: en t=${t.toFixed(1)} s el año es ${a}, debería ser ${esperado}`);
  }
  // Encuadre del Atlántico Norte: Gran Bretaña y EE. UU. a la vez.
  const camara = [{id: 'k0', t: 0, centro: [-40, 42], zoom: 2.15, rumbo: 0, inclinacion: 0, curva: 'suave', vuelo: false}];
  // Una página de render nueva cada 3 fotogramas: con swiftshader, muchos mapas seguidos en la misma página la tumbaban.
  let hechos = 0;
  // Con hoja (revisión visual): los 5 años en ES y EN. En la puerta, solo 1914 en los dos idiomas (cada fotograma tarda).
  for (const idioma of ['es', 'en']) for (const a of HOJA ? [1830, 1870, 1914, 1950, 2000] : [1914]) {
    if (hechos++ % 2 === 0) {
      await rp.close();
      rp = await ctx.newPage();
      await rp.setViewportSize({width: 1280, height: 800});
      await rp.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
      await rp.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
    }
    const p = {...structuredClone(base), anioFerro: {anio: a}, camara, opciones: {...base.opciones, idioma},
      elementos: base.elementos.map((e) => (e.tipo === 'capa' && e.capa.startsWith('ferro-') ? {...e, desde: -1, revela: 0, fundido: 0} : e))};
    const url = await rp.evaluate(([p]) => window.eeFoto(p, 960, 1), [p]);
    const ruta = `${DIR}/${a}-${idioma}.png`;
    writeFileSync(ruta, Buffer.from(url.split(',')[1], 'base64'));
    capturas.push([ruta, `${a} · render (${idioma.toUpperCase()})`]);
    reloj(`render ${a} ${idioma}`);
    if ((await rp.evaluate(() => window.eeAnioFerro?.())) !== a) fallos.push(`render ${a} ${idioma}: año pintado ${await rp.evaluate(() => window.eeAnioFerro?.())}`);
  }
  await rp.close();

  // Inglés: panel sin español.
  await abrir('en');
  await pag.waitForTimeout(800);
  const en = await pag.evaluate(() => ({
    grupo: [...document.querySelectorAll('h4.grupo-capas')].map((h) => h.textContent),
    texto: document.querySelector('#ferro-bloque').innerText + '\n' + [...document.querySelectorAll('.capa-catalogo')].filter((l) => l.querySelector('.ferro-muestra')).map((l) => l.innerText).join('\n'),
    vt: document.querySelector('#ferro-anio').getAttribute('aria-valuetext'),
  }));
  if (!en.grupo.includes('Railways 1800–2000')) fallos.push(`inglés: falta el grupo «Railways 1800–2000» (${en.grupo.join(', ')})`);
  const es = en.texto.match(/\b(Año|Red abierta|Avanzar|Parar|Añadir|No se dibuja|sin fuente|Gran Bretaña|EE\. UU\.|Alta velocidad|líneas|fecha|Solo|Europa|Rusia|después)\b/);
  if (es) fallos.push(`inglés: queda español en el panel («${es[0]}»)`);
  if (!/^Year \d{4}$/.test(en.vt ?? '')) fallos.push(`inglés: aria-valuetext «${en.vt}»`);
  await pag.$eval('#ferro-bloque', (b) => b.scrollIntoView({block: 'start'}));
  await pag.waitForTimeout(500);
  await pag.screenshot({path: `${DIR}/editor-en.jpg`, type: 'jpeg', quality: 80, timeout: 120000});
  capturas.push([`${DIR}/editor-en.jpg`, 'Editor · panel (EN)']);

  if (HOJA) {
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
      return c.toDataURL('image/jpeg', 0.8);
    }, imgs);
    writeFileSync(HOJA, Buffer.from(url.split(',')[1], 'base64'));
    await hp.close();
  }
} catch (e) { fallos.push(String(e?.stack ?? e)); }
try { await nav?.close(); } catch {}
console.log(fallos.length ? fallos.join('\n') : 'Ferrocarriles 1800–2000: datos fechados y citados; deslizador, marcas y teclado filtran todas las capas; año en el JSON; ▶ avanza el año en el vídeo; panel y render ES/EN');
console.log(`capturas: ${capturas.map(([r]) => r).join(', ')}`);
fin(fallos.length ? 1 : 0);
