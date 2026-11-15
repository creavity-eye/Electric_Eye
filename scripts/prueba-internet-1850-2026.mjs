// Internet 1850–2026 (Editor → Capas temáticas, grupo «internet-1850-2026»): telégrafo submarino, ARPANET y fibra.
// 1) Datos: cada rasgo con año entero 1850–2026, `fin` posterior al año, nombre, fuente https y precisión ES/EN; FUENTES.md cita cada capa.
// 2) Editor con clics reales: cabecera (año, deslizador, marcas 1858/1902/1969/1988/2026, ▶, huecos), «Añadir las 5 capas»,
//    cada marca deja en el mapa SOLO lo que estaba en servicio ese año (año ≤ a y sin `fin` ≤ a), teclado, JSON, ▶.
// 3) Render 1969 (y con hoja: 1858/1902/1969/1988/2026) en ES/EN con el año pintado; panel inglés sin español.
// Uso: node scripts/prueba-internet-1850-2026.mjs [puerto] [hoja.jpg]   (necesita `npm run build`)
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5861);
const HOJA = process.argv[3];
const DIR = '.tmp/internet-1850-2026';
mkdirSync(DIR, {recursive: true});
const fallos = [];
const GRUPO = 'internet-1850-2026';
const MARCAS = [1858, 1902, 1969, 1988, 2026];

// ── 1. Datos ──
const cat = JSON.parse(readFileSync('public/data/tematicas/catalogo.json', 'utf8')).filter((c) => c.grupo === GRUPO);
const fuentes = readFileSync('docs/internet/FUENTES.md', 'utf8');
if (cat.length !== 5) fallos.push(`${cat.length} capas en ${GRUPO}, deberían ser 5`);
const datos = {};
for (const c of cat) {
  for (const k of ['nombre', 'nombre_en', 'fuente', 'fuente_en', 'licencia', 'licencia_en', 'url', 'notas', 'notas_en']) if (!c[k]) fallos.push(`${c.id}: falta «${k}»`);
  if (c.campos?.anio !== 'anio' || c.campos?.fin !== 'fin') fallos.push(`${c.id}: campos anio/fin`);
  if (!fuentes.includes(c.id)) fallos.push(`${c.id}: no aparece en docs/internet/FUENTES.md`);
  const fc = JSON.parse(readFileSync(`public/${c.archivo}`, 'utf8'));
  datos[c.id] = fc.features;
  const [a0, a1] = c.nombre.match(/(\d{4})–(\d{4})/).slice(1).map(Number);
  for (const [i, f] of fc.features.entries()) {
    const q = f.properties;
    if (!Number.isInteger(q.anio) || q.anio < a0 || q.anio > a1) fallos.push(`${c.id}[${i}]: año ${q.anio} fuera de ${a0}–${a1}`);
    if (q.fin != null && !(q.fin > q.anio)) fallos.push(`${c.id}[${i}]: fin ${q.fin} ≤ año ${q.anio}`);
    for (const k of ['nombre', 'fuente', 'url', 'precision', 'precision_en']) if (!q[k]) fallos.push(`${c.id}[${i}]: falta «${k}»`);
    if (!/^https:\/\//.test(q.url ?? '')) fallos.push(`${c.id}[${i}]: url no https`);
    const pts = f.geometry.type === 'Point' ? [f.geometry.coordinates] : f.geometry.type === 'LineString' ? f.geometry.coordinates : f.geometry.coordinates.flat();
    for (const [x, y] of pts) if (!(Math.abs(x) <= 180 && Math.abs(y) <= 90)) { fallos.push(`${c.id}[${i}]: coordenada ${x},${y}`); break; }
  }
}
const vivos = (id, a) => (datos[id] ?? []).filter((f) => f.properties.anio <= a && !(f.properties.fin != null && f.properties.fin <= a)).map((f) => f.properties.nombre);
// Comprobaciones de hechos (no deben cambiar sin fuente): 4 nodos en 1969, el cable de 1858 solo en 1858, TAT-8 1988–2002.
if (vivos('inet-arpanet', 1969).length !== 4) fallos.push(`ARPANET 1969: ${vivos('inet-arpanet', 1969).length} nodos, deberían ser 4`);
if (!vivos('inet-telegrafo', 1858).some((n) => /Terranova/.test(n)) || vivos('inet-telegrafo', 1859).some((n) => /Terranova/.test(n))) fallos.push('cable de 1858: no aparece en 1858 o sigue en 1859');
if (!vivos('inet-fibra', 1988).includes('TAT-8') || vivos('inet-fibra', 2026).includes('TAT-8')) fallos.push('TAT-8: debe verse en 1988 y no en 2026');
// Parte B: mapas BBN 1974–1977 y fibra fuera del Atlántico.
if (!vivos('inet-arpanet', 1977).includes('TEXAS') || vivos('inet-arpanet', 1976).includes('TEXAS')) fallos.push('ARPANET: TEXAS debe aparecer en 1977 (fig. 15) y no antes');
if (!vivos('inet-arpanet', 1974).includes('CASE') || vivos('inet-arpanet', 1975).includes('CASE')) fallos.push('ARPANET: CASE debe verse en 1974 y no en 1975');
if (!vivos('inet-fibra', 2024).includes('SEA-ME-WE 3') || vivos('inet-fibra', 2025).includes('SEA-ME-WE 3')) fallos.push('SEA-ME-WE 3: retirado en dic. 2024');
if (vivos('inet-fibra', 1996).join() === vivos('inet-fibra', 1995).join() || !vivos('inet-fibra', 1996).includes('TPC-5CN')) fallos.push('TPC-5CN: debe entrar en 1996');
if (vivos('inet-fibra', 2024).includes('2Africa') || !vivos('inet-fibra', 2025).includes('2Africa')) fallos.push('2Africa: debe entrar en 2025');
// Enlaces ARPANET (BBN figs. 5–8): 4 en dic. 1969; 17 en dic. 1970 (SRI–UTAH, CASE–CARNEGIE, UTAH–MIT); 21 en sep. 1971
// (UTAH–ILLINOIS, MITRE–CARNEGIE; ya no SRI–STANFORD ni UTAH–MIT); nada desde 1972 (mapas no leídos con certeza).
const enl = (a) => vivos('inet-arpanet-enlaces', a);
if (enl(1969).length !== 4 || !enl(1969).includes('SRI–UTAH')) fallos.push(`enlaces ARPANET 1969: ${enl(1969).join(', ')}`);
if (enl(1970).length !== 17 || !['SRI–UTAH', 'UTAH–MIT', 'RAND–BBN', 'CASE–CARNEGIE', 'CARNEGIE–HARVARD', 'MIT–LINCOLN'].every((n) => enl(1970).includes(n))) fallos.push(`enlaces ARPANET 1970: ${enl(1970).join(', ')}`);
if (enl(1971).length !== 21 || !['UTAH–ILLINOIS', 'ILLINOIS–MIT', 'SRI–AMES', 'MITRE–CARNEGIE', 'HARVARD–BURROUGHS'].every((n) => enl(1971).includes(n)) || ['SRI–STANFORD', 'UTAH–MIT', 'CARNEGIE–HARVARD'].some((n) => enl(1971).includes(n))) fallos.push(`enlaces ARPANET 1971: ${enl(1971).join(', ')}`);
// Mapas lógicos: 30 dic. 1972 (RFC 432), ene. 1974 (RFC 616), mar. 1977 (Rumsey). Huecos 1973, 1975, 1976 y desde 1978.
if (enl(1972).length !== 37 || !['USC-ISI–TINKER', 'BELVOIR–ABERDEEN', 'AMES–HAWAII', 'NOAA–AFGWC', 'MIT–BBN'].every((n) => enl(1972).includes(n)) || enl(1972).includes('UTAH–ILLINOIS')) fallos.push(`enlaces ARPANET 1972: ${enl(1972).join(', ')}`);
if (enl(1974).length !== 46 || !['SAAC–NORSAR', 'NORSAR–LONDON (UCL)', 'USC-ISI–RML', 'MOFFETT–LBL', 'HARVARD–RUTGERS'].every((n) => enl(1974).includes(n)) || enl(1974).includes('USC-ISI–TINKER')) fallos.push(`enlaces ARPANET 1974: ${enl(1974).join(', ')}`);
if (enl(1977).length !== 61 || !['TEXAS–KIRTLAND', 'SCOTT–HARVARD', 'CCA–DCEC', 'EGLIN–PENTAGON', 'NELC–RAND'].every((n) => enl(1977).includes(n)) || enl(1977).some((n) => /NUC|ETAC|CASE/.test(n))) fallos.push(`enlaces ARPANET 1977: ${enl(1977).join(', ')}`);
for (const a of [1973, 1975, 1976, 1978, 1990]) if (enl(a).length) fallos.push(`enlaces ARPANET ${a}: debería ser hueco (${enl(a).length})`);
if (!vivos('inet-arpanet', 1972).includes('HAWAII') || vivos('inet-arpanet', 1971).includes('HAWAII')) fallos.push('ARPANET: HAWAII debe aparecer en 1972 (RFC 432)');
for (const f of datos['inet-arpanet-enlaces'] ?? []) for (const n of f.properties.nombre.split('–')) if (!(datos['inet-arpanet'] ?? []).some((x) => x.properties.nombre === n)) fallos.push(`enlace ${f.properties.nombre}: nodo ${n} inexistente`);
console.log(`datos: ${cat.map((c) => `${c.id} ${datos[c.id]?.length}`).join(', ')}`);

// ── 2 y 3. Editor y render ──
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const salir = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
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
    await pag.waitForSelector('#inet-bloque', {timeout: 60000});
  };
  const enMapa = () => pag.evaluate(async () => {
    const p = window.eeProyecto(), m = window.eeMapa();
    const r = {};
    for (const e of p.elementos.filter((x) => x.tipo === 'capa' && x.capa.startsWith('inet-'))) {
      const d = await m.getSource(`tm-${e.id}`)?.getData?.();
      r[e.capa] = [...new Set((d?.features ?? []).filter((f) => f.properties?.anio != null).map((f) => f.properties.nombre))].sort();
    }
    return r;
  });
  // Los puntos se aclaran por solapes según el zoom: en ARPANET basta con que lo pintado esté en servicio (y no falte entero).
  const vale = (c, v, a) => c.tipo === 'puntos' ? v.every((x) => vivos(c.id, a).includes(x)) && (v.length > 0) === (vivos(c.id, a).length > 0)
    : v.join() === vivos(c.id, a).sort().join();
  const comprobar = async (a, como) => {
    let r = {};
    for (let i = 0; i < 60; i++) {
      r = await enMapa();
      if (cat.every((c) => vale(c, r[c.id] ?? [], a))) return;
      await pag.waitForTimeout(500);
    }
    for (const c of cat) if (!vale(c, r[c.id] ?? [], a)) fallos.push(`${como}: ${c.id} enseña [${(r[c.id] ?? []).join(', ')}], debería [${vivos(c.id, a).sort().join(', ')}]`);
  };

  await abrir('es');
  const cab = await pag.evaluate(() => {
    const b = document.querySelector('#inet-bloque');
    const vis = (s) => { const x = b.querySelector(s); if (!x) return false; const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    return {grupo: [...document.querySelectorAll('h4.grupo-capas')].map((h) => h.textContent), anio: b.querySelector('#inet-anio-valor')?.textContent,
      marcas: [...b.querySelectorAll('.ferro-marca')].map((x) => x.textContent).join(), play: vis('#inet-play'), deslizador: vis('#inet-anio'),
      huecos: b.querySelector('.ferro-huecos')?.open, nHuecos: b.querySelectorAll('.ferro-huecos li').length, ferro: Boolean(document.querySelector('#ferro-bloque'))};
  });
  if (!cab.grupo.includes('Internet 1850–2026')) fallos.push(`falta el grupo «Internet 1850–2026» (${cab.grupo.join(', ')})`);
  if (cab.anio !== '2026') fallos.push(`año inicial «${cab.anio}»`);
  if (cab.marcas !== MARCAS.join()) fallos.push(`marcas «${cab.marcas}»`);
  if (!cab.play || !cab.deslizador) fallos.push('deslizador o ▶ no visibles');
  if (!cab.huecos || cab.nHuecos < 6) fallos.push(`huecos cerrados o cortos (${cab.nHuecos})`);
  if (!cab.ferro) fallos.push('el bloque de ferrocarriles desapareció');

  await pulsar('#inet-todas');
  await pag.waitForSelector('#inet-bloque', {state: 'attached', timeout: 90000});
  const n = (await proyecto()).elementos.filter((e) => e.tipo === 'capa' && e.capa.startsWith('inet-')).length;
  if (n !== 5) fallos.push(`«Añadir las capas» añadió ${n} de 5`);
  for (const a of MARCAS) {
    await pag.evaluate((a) => document.querySelector(`#inet-marca-${a}`).click(), a);
    await pag.waitForSelector('#inet-bloque', {state: 'attached', timeout: 90000});
    if ((await proyecto()).anioInternet?.anio !== a) fallos.push(`marca ${a} → anioInternet ${JSON.stringify((await proyecto()).anioInternet)}`);
    await comprobar(a, `marca ${a}`);
  }
  // El año de internet no toca el de los ferrocarriles.
  if ((await proyecto()).anioFerro) fallos.push('mover el año de internet cambió anioFerro');
  await pag.focus('#inet-anio');
  await pag.keyboard.press('Home');
  await pag.waitForTimeout(200);
  if ((await proyecto()).anioInternet?.anio !== 1850) fallos.push(`Inicio → ${(await proyecto()).anioInternet?.anio}`);
  await comprobar(1850, 'Inicio (1850)');
  await pag.keyboard.press('ArrowRight');
  await pag.waitForTimeout(200);
  if ((await pag.$eval('#inet-anio', (r) => r.getAttribute('aria-valuetext'))) !== 'Año 1851') fallos.push('flecha derecha: aria-valuetext');
  await pag.evaluate(() => document.querySelector('#inet-marca-1969').click());
  await pag.waitForSelector('#inet-bloque', {state: 'attached', timeout: 90000});
  await pag.$eval('#inet-bloque', (b) => b.scrollIntoView({block: 'start'}));
  await pag.waitForTimeout(1500);
  await pag.screenshot({path: `${DIR}/editor-1969-es.jpg`, type: 'jpeg', quality: 80});
  capturas.push([`${DIR}/editor-1969-es.jpg`, 'Editor · 1969 (ES)']);
  await pulsar('#inet-play');
  await pag.waitForSelector('#inet-bloque', {state: 'attached', timeout: 90000});
  const ai = (await proyecto()).anioInternet;
  if (!(ai?.fin === 2026 && ai.t1 > (ai.t0 ?? 0))) fallos.push(`▶ no programa el avance (${JSON.stringify(ai)})`);
  const base = await proyecto();
  await pag.close();

  let rp;
  const nuevaRender = async () => {
    await rp?.close();
    rp = await ctx.newPage();
    await rp.setViewportSize({width: 1280, height: 800});
    await rp.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
    await rp.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
  };
  await nuevaRender();
  for (const [k, esperado] of [[0, ai?.anio], [1, 2026]]) {
    const t = Math.min(base.duracion - 0.01, (ai?.t0 ?? 0) + ((ai?.t1 ?? base.duracion) - (ai?.t0 ?? 0)) * k);
    await rp.evaluate(([p, t]) => window.eeFoto(p, 640, t), [base, t]);
    const a = await rp.evaluate(() => window.eeAnioInternet?.());
    if (Math.abs(a - esperado) > 1) fallos.push(`vídeo: t=${t.toFixed(1)} s año ${a}, debería ser ${esperado}`);
  }
  // Encuadre por año: lo que había (Canal/Atlántico, Pacífico, EE. UU., Atlántico, mundo).
  const vista = {1858: [[-25, 50], 2.6], 1902: [[-170, 5], 1.35], 1969: [[-98, 39], 3.3], 1970: [[-98, 39], 3.3], 1971: [[-98, 39], 3.3], 1972: [[-98, 39], 3.3], 1974: [[-98, 39], 3.3], 1977: [[-98, 39], 3.3], 1988: [[-40, 42], 2.4], 2026: [[-30, 20], 1.5]};
  let hechos = 0;
  // Enlaces ARPANET leídos (1970–1972, 1974, 1977): un render ES por año añadido.
  for (const idioma of ['es', 'en']) for (const a of [...(HOJA ? MARCAS : [1969]), ...(idioma === 'es' ? [1970, 1971, 1972, 1974, 1977] : [])]) {
    if (hechos++ % 2 === 1) await nuevaRender();
    const [centro, zoom] = vista[a];
    const p = {...structuredClone(base), anioInternet: {anio: a}, camara: [{id: 'k0', t: 0, centro, zoom, rumbo: 0, inclinacion: 0, curva: 'suave', vuelo: false}],
      opciones: {...base.opciones, idioma}, elementos: base.elementos.map((e) => (e.tipo === 'capa' && e.capa.startsWith('inet-') ? {...e, desde: -1, revela: 0, fundido: 0} : e))};
    const url = await rp.evaluate(([p]) => window.eeFoto(p, 960, 1), [p]);
    const ruta = `${DIR}/${a}-${idioma}.png`;
    writeFileSync(ruta, Buffer.from(url.split(',')[1], 'base64'));
    capturas.push([ruta, `${a} · render (${idioma.toUpperCase()})`]);
    if ((await rp.evaluate(() => window.eeAnioInternet?.())) !== a) fallos.push(`render ${a} ${idioma}: año pintado ${await rp.evaluate(() => window.eeAnioInternet?.())}`);
  }
  await rp.close();

  await abrir('en');
  await pag.waitForTimeout(800);
  const en = await pag.evaluate(() => document.querySelector('#inet-bloque').innerText + '\n' + [...document.querySelectorAll('.capa-catalogo')]
    .filter((l) => l.querySelector('input') && /inet-|Internet|ARPANET|telegraph|fibre/i.test(l.innerText)).map((l) => l.innerText).join('\n'));
  const es = en.match(/\b(Año|Red en servicio|Avanzar|Añadir|No se dibuja|sin fuente|Telégrafo|nodos|Fibra|trazado|cables?\s+del)\b/);
  if (es) fallos.push(`inglés: queda español («${es[0]}»)`);
  await pag.$eval('#inet-bloque', (b) => b.scrollIntoView({block: 'start'}));
  await pag.waitForTimeout(500);
  await pag.screenshot({path: `${DIR}/editor-en.jpg`, type: 'jpeg', quality: 80});
  capturas.push([`${DIR}/editor-en.jpg`, 'Editor · panel (EN)']);

  if (HOJA) {
    const imgs = capturas.map(([r, t]) => [`data:image/${r.endsWith('.png') ? 'png' : 'jpeg'};base64,${readFileSync(r).toString('base64')}`, t]);
    const hp = await nav.newPage({viewport: {width: 1200, height: 800}});
    const url = await hp.evaluate(async (imgs) => {
      const ims = await Promise.all(imgs.map(([s]) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = s; })));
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
console.log(fallos.length ? fallos.join('\n') : 'Internet 1850–2026: datos fechados y citados; marcas, teclado y ▶ filtran las 4 capas (con retiradas); render y panel ES/EN');
console.log(`capturas: ${capturas.map(([r]) => r).join(', ')}`);
salir(fallos.length ? 1 : 0);
