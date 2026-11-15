// Cables submarinos (TeleGeography, CC BY-NC-SA 3.0, uso NO comercial aprobado por el usuario el 08-11-2026).
// 1) Datos: ≥ 690 cables y ≥ 1800 amarres con nombre, color, año 1989–2030, países ISO-3 y regiones válidas; hechos de
//    control (MAREA 2018 España–EE. UU., 2Africa 2024, Grace Hopper); README/LICENSE con la licencia y «no comercial»;
//    catálogo con el crédito literal; docs/CABLES-SUBMARINOS.md y ATRIBUCIONES.
// 2) Idioma: textos nuevos ES/EN sin mezclar (scripts/firmas-idioma.mjs): catálogo, diccionario, colección y avisos.
// 3) Servidor: búsqueda, pedidos del chat sin API, aplicarColeccion + ajustarCables (año, amarres, color, resaltado, crédito).
// 4) Navegador (se cierra enseguida): «+ Añadir» real en Capas de datos, filtros en el mapa (año 2000, África, resaltado),
//    leyenda y fuente ES/EN, y render 16:9 (capturas en .tmp/cables-submarinos/).
// Uso: node scripts/prueba-cables-submarinos.mjs [puerto]   (necesita `npm run build`)
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {buscarColecciones, coleccion, pedidoDeCapa} from '../servidor/capas-datos.mjs';
import {buscarCables, etiquetaAmarre, REGIONES} from '../servidor/cables-submarinos.mjs';
import {FIRMA_EN, FIRMA_ES, PROPIOS} from './firmas-idioma.mjs';

const PUERTO = Number(process.argv[2] ?? 5873);
const DIR = '.tmp/cables-submarinos';
mkdirSync(DIR, {recursive: true});
const fallos = [];
const t0 = Date.now();
const reloj = (m) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)} s] ${m}`);
const CREDITO = '© TeleGeography — submarinecablemap.com';

// ── 1. Datos ──
const cables = JSON.parse(readFileSync('public/datos/cables-submarinos/cables.geojson', 'utf8')).features;
const amarres = JSON.parse(readFileSync('public/datos/cables-submarinos/amarres.geojson', 'utf8')).features;
if (cables.length < 690) fallos.push(`${cables.length} trazados de cable (< 690)`);
if (amarres.length < 1800) fallos.push(`${amarres.length} amarres (< 1800)`);
const regiones = new Set(Object.keys(REGIONES));
let conAnio = 0;
for (const [i, f] of cables.entries()) {
  const q = f.properties;
  if (!q.nombre || !/^#[0-9a-f]{6}$/i.test(q.color ?? '') || !/^#[0-9a-f]{6}$/i.test(q.colorProp ?? '')) fallos.push(`cable ${i}: nombre o color`);
  if (q.anio != null) {
    conAnio++;
    if (!Number.isInteger(q.anio) || q.anio < 1989 || q.anio > 2030) fallos.push(`${q.nombre}: año ${q.anio}`);
  }
  for (const p of (q.paises || '').split(',').filter(Boolean)) if (!/^[A-Z]{3}$/.test(p)) fallos.push(`${q.nombre}: país ${p}`);
  for (const r of (q.regiones || '').split(',').filter(Boolean)) if (!regiones.has(r)) fallos.push(`${q.nombre}: región ${r}`);
  if (f.geometry.type !== 'MultiLineString') fallos.push(`${q.nombre}: geometría ${f.geometry.type}`);
  for (const l of f.geometry.coordinates) for (const [x, y] of l) if (!(Math.abs(x) <= 180 && Math.abs(y) <= 90)) { fallos.push(`${q.nombre}: coord ${x},${y}`); break; }
}
if (conAnio / cables.length < 0.97) fallos.push(`solo ${conAnio} de ${cables.length} con año`);
for (const f of amarres) if (!f.properties.nombre || !(f.properties.cables >= 1) || f.geometry.type !== 'Point') { fallos.push(`amarre ${f.properties.id}`); break; }
const uno = (n) => cables.find((f) => f.properties.nombre === n)?.properties;
const marea = uno('MAREA');
if (!marea || marea.anio !== 2018 || !/ESP/.test(marea.paises) || !/USA/.test(marea.paises) || !/Microsoft/.test(marea.propietarios)) fallos.push(`MAREA: ${JSON.stringify(marea)?.slice(0, 200)}`);
if (uno('2Africa')?.anio !== 2024 || !/africa/.test(uno('2Africa')?.regiones ?? '')) fallos.push('2Africa: año 2024 y región África');
if (!uno('Grace Hopper') || !/Google/.test(uno('Grace Hopper').propietarios)) fallos.push('Grace Hopper (Google)');
const readme = readFileSync('public/datos/cables-submarinos/README.md', 'utf8');
const licencia = readFileSync('public/datos/cables-submarinos/LICENSE', 'utf8');
for (const [txt, n] of [[readme, 'README'], [licencia, 'LICENSE']]) {
  if (!txt.includes('CC BY-NC-SA 3.0') || !txt.includes(CREDITO)) fallos.push(`${n}: sin licencia o atribución`);
  if (!/NO COMERCIAL|no comercial/i.test(txt) || !/NON-COMMERCIAL/i.test(txt)) fallos.push(`${n}: sin aviso «no comercial» ES/EN`);
}
const cat = JSON.parse(readFileSync('public/data/tematicas/catalogo.json', 'utf8')).filter((c) => c.grupo === 'cables-submarinos');
if (cat.map((c) => c.id).sort().join() !== 'cables-tg,cables-tg-amarres') fallos.push(`catálogo: ${cat.map((c) => c.id)}`);
for (const c of cat) {
  if (!c.notas.includes(`Crédito: «${CREDITO} (CC BY-NC-SA 3.0)»`)) fallos.push(`${c.id}: crédito literal`);
  if (!/no comercial/i.test(c.licencia) || !/non-commercial/i.test(c.licencia_en)) fallos.push(`${c.id}: licencia sin «no comercial»`);
}
if (!existsSync('docs/CABLES-SUBMARINOS.md') || !readFileSync('docs/CABLES-SUBMARINOS.md', 'utf8').includes('CC BY-NC-SA 3.0')) fallos.push('docs/CABLES-SUBMARINOS.md');
if (!/TeleGeography.*uso aprobado por el usuario el 08-11-2026/.test(readFileSync('public/ATRIBUCIONES.md', 'utf8'))) fallos.push('ATRIBUCIONES sin la línea de TeleGeography');
reloj(`datos: ${cables.length} trazados (${conAnio} con año), ${amarres.length} amarres`);

// ── 2. Idioma (textos nuevos, sin mezclar) ──
const limpio = (s) => PROPIOS.reduce((t, re) => t.replace(re, ' '), String(s));
const sinEs = (s, d) => { const m = FIRMA_ES.exec(limpio(s)); if (m) fallos.push(`EN con español «${m[0]}»: ${d}`); };
const sinEn = (s, d) => { const m = FIRMA_EN.exec(limpio(s)); if (m) fallos.push(`ES con inglés «${m[0]}»: ${d}`); };
for (const c of cat) {
  for (const k of ['nombre_en', 'notas_en', 'licencia_en', 'fuente_en']) sinEs(c[k], `${c.id}.${k}`);
  for (const k of ['nombre', 'notas', 'licencia']) sinEn(c[k], `${c.id}.${k}`);
}
const col = coleccion('cables-submarinos');
sinEs(`${col.en} ${col.resumen.en} ${col.noComercial.en}`, 'colección (EN)');
sinEn(`${col.es} ${col.resumen.es} ${col.noComercial.es}`, 'colección (ES)');
for (const r of Object.values(REGIONES)) { sinEs(r[1], `región ${r[1]}`); sinEn(r[0], `región ${r[0]}`); }
const i18n = readFileSync('src/i18n.ts', 'utf8');
for (const es of ['Color por', 'Color de cada cable', 'Año de entrada en servicio', 'Propietario', 'En servicio hasta (año, 0 = todos)',
  'Amarre: países (ISO-3) o regiones', 'Resaltar cables (nombres, separados por comas)', 'Cables submarinos',
  '© TeleGeography — submarinecablemap.com · CC BY-NC-SA 3.0 · Uso no comercial']) {
  const m = new RegExp(`'${es.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}': '([^']+)'`).exec(i18n);
  if (!m) fallos.push(`i18n: falta «${es}»`);
  else sinEs(m[1], `i18n «${es}»`);
}

// ── 3. Servidor ──
if (buscarCables({texto: 'Google'}).total < 10) fallos.push(`buscar «Google»: ${buscarCables({texto: 'Google'}).total}`);
if (!buscarCables({amarres: ['ESP'], hasta: 2018}).cables.some((c) => c.nombre === 'MAREA')) fallos.push('buscar ESP ≤ 2018 sin MAREA');
if (buscarCables({amarres: ['ESP'], hasta: 2017}).cables.some((c) => c.nombre === 'MAREA')) fallos.push('MAREA aparece en 2017');
if (etiquetaAmarre('Africa') !== 'africa' || etiquetaAmarre('Oriente Medio') !== 'oriente-medio' || etiquetaAmarre('esp') !== 'esp') fallos.push('etiquetaAmarre');
for (const [q, id] of [['añade los cables submarinos', 'cables-submarinos'], ['show submarine cables', 'cables-submarinos'], ['pon el mapa de cables', 'cables-submarinos'],
  ['quita los cables submarinos', 'cables-submarinos'], ['añade internet de 1990', 'internet']]) {
  if (pedidoDeCapa(q)?.coleccion !== id) fallos.push(`chat «${q}» → ${JSON.stringify(pedidoDeCapa(q))}`);
}
for (const q of ['internet', 'cables', 'telegraph']) if (buscarColecciones(q)[0]?.id !== 'internet') fallos.push(`buscar «${q}» ya no da internet primero`);
if (buscarColecciones('submarine cables')[0]?.id !== 'cables-submarinos') fallos.push('buscar «submarine cables»');
// MCP en un proceso aparte (importar servidor/mcp.mjs abre su transporte stdio; hay que salir con process.exit).
const hijo = spawnSync(process.execPath, ['--input-type=module', '-e', `
  const {aplicarColeccion} = await import(${JSON.stringify(new URL('../servidor/mcp.mjs', import.meta.url).href)});
  const {ajustarCables} = await import(${JSON.stringify(new URL('../servidor/cables-submarinos.mjs', import.meta.url).href)});
  const pm = {duracion: 10, fuente: '', opciones: {ciudades: true}, elementos: [], camara: []};
  const r = [];
  const foto = (x) => r.push({x, ciudades: pm.opciones.ciudades, capas: pm.elementos.filter((e) => e.tipo === 'capa').map((e) => ({capa: e.capa, filtro: e.filtro, estilo: e.estilo, color: e.color})), fuente: pm.fuente});
  await aplicarColeccion(pm, {coleccion: 'cables-submarinos'});
  foto(ajustarCables(pm, {anio: 2005, amarres: ['Africa', 'ESP'], colorPor: 'anio', resaltar: ['SAT-3/WASC', 'No Existe 123']}));
  foto(ajustarCables(pm, {puntos: false, resaltar: []}));
  await aplicarColeccion(pm, {coleccion: 'cables-submarinos', quitar: true}); foto();
  console.log('@@' + JSON.stringify(r));
  process.exit(0);
`], {encoding: 'utf8', input: '', timeout: 120000});
const [m1, m2, m3] = JSON.parse(/@@(.*)/.exec(hijo.stdout ?? '')?.[1] ?? '[{},{},{}]');
const lin = m1?.capas?.find((c) => c.capa === 'cables-tg');
if (m1?.capas?.length !== 2) fallos.push(`MCP: ${m1?.capas?.length} capas (${hijo.stderr?.slice(-300)})`);
if (lin?.filtro?.hasta !== 2005 || lin?.filtro?.amarres?.join() !== 'africa,esp' || lin?.estilo?.colorPor !== 'anio') fallos.push(`MCP ajustes: ${JSON.stringify(lin)}`);
if (lin?.estilo?.resaltar?.join() !== 'SAT-3/WASC') fallos.push(`MCP resaltar: ${JSON.stringify(lin?.estilo)}`);
if (!m1?.x?.avisos?.some((a) => /No Existe 123/.test(a))) fallos.push('MCP: sin aviso del cable inexistente');
if (!(m1?.x?.cablesVisibles > 5)) fallos.push(`MCP: ${m1?.x?.cablesVisibles} cables visibles en África/ESP 2005`);
if (m1?.ciudades !== false) fallos.push('MCP: capitales encendidas');
if (!m1?.fuente?.includes(CREDITO)) fallos.push(`MCP: crédito «${m1?.fuente}»`);
if (m2?.capas?.length !== 1 || m2?.capas?.[0]?.estilo?.resaltar) fallos.push('MCP: puntos:false o resaltar:[] no se aplican');
if (m3?.capas?.length || m3?.fuente) fallos.push(`MCP quitar: ${JSON.stringify(m3)}`);
reloj('servidor e idioma');

// ── 4. Navegador: «+ Añadir», filtros en el mapa, leyenda ES/EN y render 16:9 ──
const vivos = (f) => new Set(cables.filter((x) => f(x.properties)).map((x) => x.properties.nombre));
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
let nav;
const salir = async (codigo) => {
  try { await nav?.close(); } catch {}
  try { process.kill(-servidor.pid); } catch {}
  process.exit(codigo);
};
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const ctx = await nav.newContext({viewport: {width: 1440, height: 900}});
  const abrir = async (idioma) => {
    const pag = await ctx.newPage();
    await pag.routeWebSocket(/.*/, () => {});
    await pag.addInitScript((i) => { try { localStorage.setItem('electric-eye:idioma', i); } catch {} }, idioma);
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
    if (await pag.$('[data-vista=editor]')) await pag.click('[data-vista=editor]');
    await pag.waitForSelector('#cd-cables-submarinos-boton', {timeout: 90000});
    return pag;
  };
  const pag = await abrir('es');
  const tarjetaNC = await pag.$eval('#cd-cables-submarinos', (a) => a.textContent);
  if (!/CC BY-NC-SA 3\.0/.test(tarjetaNC) || !/no comercial/i.test(tarjetaNC)) fallos.push(`tarjeta sin aviso NC: «${tarjetaNC}»`);
  await pag.$eval('#cd-cables-submarinos-boton', (b) => b.scrollIntoView({block: 'center'}));
  await pag.click('#cd-cables-submarinos-boton');
  await pag.waitForFunction(() => window.eeProyecto().elementos.filter((e) => e.tipo === 'capa' && e.capa.startsWith('cables-tg')).length === 2, null, {timeout: 60000});
  const p0 = await pag.evaluate(() => window.eeProyecto());
  if (p0.opciones.ciudades !== false) fallos.push('editor: los puntos de ciudades/capitales siguen encendidos');
  if (!p0.fuente.includes(CREDITO)) fallos.push(`editor: crédito en la fuente «${p0.fuente}»`);
  // Lo que hay en la fuente del mapa de la capa de cables (nombres únicos), esperando a que llegue.
  const enMapa = (capa) => pag.evaluate(async (capa) => {
    const p = window.eeProyecto(), m = window.eeMapa();
    const e = p.elementos.find((x) => x.tipo === 'capa' && x.capa === capa);
    const d = await m.getSource(`tm-${e.id}`)?.getData?.();
    return [...new Set((d?.features ?? []).map((f) => f.properties.nombre))];
  }, capa);
  const comprobar = async (como, esperado) => {
    let v = [];
    for (let i = 0; i < 60; i++) {
      v = await enMapa('cables-tg');
      if (v.length === esperado.size && v.every((n) => esperado.has(n))) return;
      await pag.waitForTimeout(500);
    }
    fallos.push(`${como}: el mapa enseña ${v.length} cables, deberían ser ${esperado.size}`);
  };
  await comprobar('todos', vivos(() => true));
  await pag.evaluate(() => {
    const p = structuredClone(window.eeProyecto());
    const e = p.elementos.find((x) => x.tipo === 'capa' && x.capa === 'cables-tg');
    e.filtro = {...(e.filtro ?? {}), hasta: 2000};
    window.mm.cargarProyecto(p);
  });
  await comprobar('año 2000', vivos((q) => q.anio != null && q.anio <= 2000));
  await pag.evaluate(() => {
    const p = structuredClone(window.eeProyecto());
    const e = p.elementos.find((x) => x.tipo === 'capa' && x.capa === 'cables-tg');
    e.filtro = {amarres: ['africa']};
    e.estilo = {...(e.estilo ?? {}), resaltar: ['2Africa']};
    window.mm.cargarProyecto(p);
  });
  await comprobar('África', vivos((q) => / africa /.test(` ${q.amarre} `)));
  const pintura = await pag.evaluate(() => {
    const p = window.eeProyecto(), m = window.eeMapa();
    const e = p.elementos.find((x) => x.tipo === 'capa' && x.capa === 'cables-tg');
    return {color: m.getPaintProperty(`tm-${e.id}-linea`, 'line-color'), op: m.getPaintProperty(`tm-${e.id}-linea`, 'line-opacity'),
      orden: m.getLayoutProperty(`tm-${e.id}-linea`, 'line-sort-key')};
  });
  if (JSON.stringify(pintura.color)?.indexOf('"color"') < 0) fallos.push(`color por cable: ${JSON.stringify(pintura.color)}`);
  if (!JSON.stringify(pintura.op).includes('2africa')) fallos.push(`resaltado: opacidad ${JSON.stringify(pintura.op)}`);
  if (!JSON.stringify(pintura.orden).includes('2africa')) fallos.push(`resaltado: orden ${JSON.stringify(pintura.orden)}`);
  const textosEs = await pag.evaluate(() => window.eeTextosCapas());
  const leyEs = textosEs.leyendas.flat().filter(Boolean).join(' · ');
  if (!/2Africa · 2024/.test(leyEs) || !/Resto de cables/.test(leyEs)) fallos.push(`leyenda ES: «${leyEs}»`);
  sinEn(leyEs, 'leyenda ES');
  await pag.waitForTimeout(1500);
  await pag.screenshot({path: `${DIR}/editor-es.jpg`, type: 'jpeg', quality: 80});
  const base = await pag.evaluate(() => structuredClone(window.eeProyecto()));
  await pag.close();
  reloj('editor ES');

  // Panel e inspector en inglés: tarjeta y textos de capa sin español.
  const pe = await abrir('en');
  const tarjetaEn = await pe.$eval('#cd-cables-submarinos', (a) => a.innerText);
  sinEs(tarjetaEn, 'tarjeta EN');
  await pe.evaluate((p) => window.mm.cargarProyecto({...p, opciones: {...p.opciones, idioma: 'en'}}), base);
  await pe.waitForFunction(() => window.eeTextosCapas().leyendas.flat().some((x) => /Other cables/.test(x ?? '')), null, {timeout: 60000}).catch(() => {});
  const tEn = await pe.evaluate(() => window.eeTextosCapas());
  const leyEn = tEn.leyendas.flat().filter(Boolean).join(' · ');
  if (!/Other cables/.test(leyEn)) fallos.push(`leyenda EN: «${leyEn}»`);
  sinEs(leyEn, 'leyenda EN');
  if (!tEn.fuente.includes(CREDITO)) fallos.push(`fuente EN sin crédito: «${tEn.fuente}»`);
  await pe.close();
  reloj('editor EN');

  // Render 16:9 (1280 × 720): mundo con colores por cable, Atlántico por año y África con 2Africa resaltado, ES y EN.
  const rp = await ctx.newPage();
  await rp.setViewportSize({width: 1280, height: 800});
  await rp.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await rp.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
  const casos = [
    ['mundo-es', 'es', [10, 20], 1.25, {}, {}],
    ['anio-en', 'en', [-35, 38], 2.1, {}, {colorPor: 'anio'}],
    ['africa-es', 'es', [20, 2], 2.15, {amarres: ['africa']}, {resaltar: ['2Africa']}],
  ];
  for (const [nombre, idioma, centro, zoom, filtro, estilo] of casos) {
    const p = {...structuredClone(base), ancho: 1920, alto: 1080, camara: [{id: 'k0', t: 0, centro, zoom, rumbo: 0, inclinacion: 0, curva: 'suave', vuelo: false}],
      opciones: {...base.opciones, idioma}, elementos: base.elementos.map((e) => (e.tipo === 'capa' && e.capa.startsWith('cables-tg')
        ? {...e, desde: -1, revela: 0, fundido: 0, filtro: {...(e.capa === 'cables-tg-amarres' ? {maximo: 600} : {}), ...filtro},
          estilo: e.capa === 'cables-tg' ? estilo : e.estilo} : e))};
    const url = await rp.evaluate(([p]) => window.eeFoto(p, 1280, 1), [p]);
    const ruta = `${DIR}/${nombre}.png`;
    writeFileSync(ruta, Buffer.from(url.split(',')[1], 'base64'));
    if (url.length < 200_000) fallos.push(`render ${nombre}: imagen sospechosamente pequeña (${url.length} B)`);
  }
  await rp.close();
  reloj('render 16:9');
} catch (e) {
  fallos.push(`navegador: ${e.message}`);
}
console.log(fallos.length ? `FALLOS (${fallos.length}):\n- ${fallos.slice(0, 40).join('\n- ')}` : 'Cables submarinos: TODO BIEN');
await salir(fallos.length ? 1 : 0);
