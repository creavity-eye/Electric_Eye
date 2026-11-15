// «Capas de datos» (barra izquierda del Editor, src/capas-datos.ts + servidor/capas-datos.mjs), sin gastar API:
// 1) Pedidos del chat en ES/EN («añade los ferrocarriles de 1900», «show railways in 1870», «quita los trenes»), lo que
//    NO es un pedido de capa (un vídeo) va a Claude, búsqueda «trenes/railways», y cada colección existe en el catálogo.
// 2) MCP: aplicarColeccion (la de anadir_capas_de_datos) pone las 12 capas de ferrocarril con anioFerro 1900 y su
//    crédito, y las quita.
// 3) Editor con clics reales (EN, 1920×1080 y 1280×720): sección «Data layers» arriba y visible sin desplazar, título
//    «Untitled», buscar «railways» → «+ Add» → 12 capas en el proyecto y en la lista, año 1900, leyenda de 12, líneas
//    de 1900 en el mapa (ninguna posterior) y panel sin español.
// 4) Chat (ES): «añade los ferrocarriles de 1870» → hecho en el editor SIN llamar a /api/chat, con el resumen a la vista;
//    «quita los trenes» las quita.
// Uso: node scripts/prueba-capas-datos.mjs [puerto] [--capturas]   (necesita `npm run build`: sirve dist/ con vite preview)
//      --capturas guarda docs/img/capas-datos-*.jpg (ES/EN a 1280/1440/1920 y el flujo buscar → añadir → 1900 → leyenda).
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {buscarColecciones, COLECCIONES, pedidoDeCapa, resumenPedido} from '../servidor/capas-datos.mjs';

const PUERTO = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 5841);
const CAPTURAS = process.argv.includes('--capturas');
const T0 = Date.now();
const reloj = (q) => console.log(`[${((Date.now() - T0) / 1000).toFixed(0)} s] ${q}`);
const fallos = [];
const DIR = '.tmp/capas-datos';
mkdirSync(DIR, {recursive: true});

// ── 1. Pedidos y búsqueda ───────────────────────────────────────────────────────────────────────────────────────
const casos = [
  ['añade los ferrocarriles de 1900', {accion: 'anadir', coleccion: 'ferrocarriles', anio: 1900}],
  ['Añade las rutas de trenes', {accion: 'anadir', coleccion: 'ferrocarriles'}],
  ['add the railways in 1870', {accion: 'anadir', coleccion: 'ferrocarriles', anio: 1870}],
  ['show railroads from 1850 to 1914', {accion: 'anadir', coleccion: 'ferrocarriles', anio: 1850, fin: 1914}],
  ['pon internet de 1960 a 2026', {accion: 'anadir', coleccion: 'internet', anio: 1960, fin: 2026}],
  ['muestra los cables submarinos', {accion: 'anadir', coleccion: 'cables-submarinos'}], ['muestra los telégrafos', {accion: 'anadir', coleccion: 'internet'}],
  ['add trade routes', {accion: 'anadir', coleccion: 'rutas-comerciales'}],
  ['quita los trenes', {accion: 'quitar', coleccion: 'ferrocarriles'}],
  ['remove the railways', {accion: 'quitar', coleccion: 'ferrocarriles'}],
  ['haz un vídeo de los ferrocarriles de 1900 en Europa', null],
  ['make a reel about railways in 1900', null],
  ['añade a Napoleón en Waterloo', null],
];
for (const [m, esperado] of casos) {
  const r = pedidoDeCapa(m);
  if (JSON.stringify(r) !== JSON.stringify(esperado)) fallos.push(`pedido «${m}» → ${JSON.stringify(r)}, esperaba ${JSON.stringify(esperado)}`);
}
for (const q of ['trenes', 'tren', 'railways', 'railway', 'ferrocarril', 'Transiberiano']) if (buscarColecciones(q)[0]?.id !== 'ferrocarriles') fallos.push(`buscar «${q}» no da los ferrocarriles primero`);
for (const q of ['internet', 'cables', 'telegraph']) if (buscarColecciones(q)[0]?.id !== 'internet') fallos.push(`buscar «${q}» no da internet primero`);
const resEs = resumenPedido({accion: 'anadir', coleccion: 'ferrocarriles', anio: 1900}, 12, 'es');
const resEn = resumenPedido({accion: 'anadir', coleccion: 'ferrocarriles', anio: 1900}, 12, 'en');
if (!/Capas de datos/.test(resEs) || !/1900/.test(resEs)) fallos.push(`resumen ES: «${resEs}»`);
if (!/Data layers/.test(resEn) || /\b(Añadido|capas|año)\b/.test(resEn)) fallos.push(`resumen EN con español: «${resEn}»`);
const cat = JSON.parse(readFileSync('public/data/tematicas/catalogo.json', 'utf8'));
for (const c of COLECCIONES) {
  const n = c.grupo ? cat.filter((x) => x.grupo === c.grupo).length : (c.capas ?? []).filter((id) => cat.some((x) => x.id === id)).length;
  if (!n) fallos.push(`colección ${c.id} sin capas en el catálogo`);
}
const nFerro = cat.filter((x) => x.grupo === 'ferrocarriles-1800-2000').length;
reloj(`pedidos y búsqueda: ${casos.length} casos`);

// ── 2. MCP (sin puente: aplicarColeccion es pura) ─────────────────────────────────────────────────────────────────
// En un proceso aparte: importar servidor/mcp.mjs arranca su servidor (stdio, puente) y en este proceso, con el navegador,
// llenaba la memoria de Node (2 GB a los 4 min).
const hijo = spawnSync(process.execPath, ['--input-type=module', '-e', `
  const {aplicarColeccion} = await import(${JSON.stringify(new URL('../servidor/mcp.mjs', import.meta.url).href)});
  const pm = {duracion: 20, fuente: '', opciones: {ciudades: true}, elementos: [], camara: []};
  const r = [];
  const foto = () => r.push({n: pm.elementos.filter((e) => e.tipo === 'capa' && e.capa.startsWith('ferro-')).length, total: pm.elementos.length,
    anio: pm.anioFerro ?? null, fuente: pm.fuente, ciudades: pm.opciones.ciudades});
  foto(await aplicarColeccion(pm, {coleccion: 'ferrocarriles', anio: 1900}));
  await aplicarColeccion(pm, {coleccion: 'ferrocarriles', anio: 1870, fin: 1914}); foto();
  await aplicarColeccion(pm, {coleccion: 'ferrocarriles', quitar: true}); foto();
  console.log('@@' + JSON.stringify(r));
  process.exit(0);
`], {encoding: 'utf8', input: '', timeout: 120000});
const [m1, m2, m3] = JSON.parse(/@@(.*)/.exec(hijo.stdout ?? '')?.[1] ?? '[{},{},{}]');
if (m1.n !== nFerro) fallos.push(`MCP: ${m1.n} capas de ferrocarril de ${nFerro} (${hijo.stderr?.slice(-300) ?? ''})`);
if (m1.anio?.anio !== 1900) fallos.push(`MCP: anioFerro ${JSON.stringify(m1.anio)}`);
if (!m1.fuente) fallos.push('MCP: sin crédito en la línea de fuente');
if (m1.ciudades !== false) fallos.push('MCP: los puntos de ciudades de hoy siguen encendidos');
if (m2.total !== nFerro || m2.anio?.fin !== 1914 || m2.anio?.anio !== 1870) fallos.push(`MCP: repetir duplica o no cambia el año (${m2.total}, ${JSON.stringify(m2.anio)})`);
if (m3.total || m3.anio || m3.fuente) fallos.push(`MCP: quitar deja ${m3.total} capas, año ${JSON.stringify(m3.anio)}, fuente «${m3.fuente}»`);
reloj('MCP comprobado');

// ── 3 y 4. Editor ──────────────────────────────────────────────────────────────────────────────────────────────
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
let nav;
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  let llamadasChat = 0;
  const abrir = async (idioma, ancho, alto) => {
    const ctx = await nav.newContext({viewport: {width: ancho, height: alto}});
    await ctx.addInitScript((i) => { try { localStorage.setItem('electric-eye:idioma', i); localStorage.removeItem('electric-eye:proyecto'); } catch {} }, idioma);
    const pag = await ctx.newPage();
    await pag.routeWebSocket(/.*/, () => {});
    await pag.route('**/api/chat**', (r) => { llamadasChat++; return r.fulfill({status: 500, body: 'no se debe llamar'}); });
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
    if (await pag.$('[data-vista=editor]')) await pag.click('[data-vista=editor]');
    await pag.waitForSelector('#cd-ferrocarriles', {timeout: 60000});
    return pag;
  };
  const ferroEn = (pag) => pag.evaluate(() => window.eeProyecto().elementos.filter((e) => e.tipo === 'capa' && e.capa.startsWith('ferro-')).length);
  // Años de lo que hay de verdad en las fuentes del mapa de las capas de ferrocarril.
  const aniosMapa = (pag) => pag.evaluate(async () => {
    const p = window.eeProyecto(), m = window.eeMapa();
    const r = {};
    for (const e of p.elementos.filter((x) => x.tipo === 'capa' && x.capa.startsWith('ferro-'))) {
      const d = await m.getSource(`tm-${e.id}`)?.getData?.();
      for (const f of d?.features ?? []) if (f.properties?.anio != null) { r.n = (r.n ?? 0) + 1; r.max = Math.max(r.max ?? 0, f.properties.anio); }
    }
    return r;
  });
  const foto = async (pag, nombre) => {
    if (!CAPTURAS) return;
    await pag.waitForSelector('#cargando.fuera', {state: 'attached', timeout: 70000}).catch(() => {});
    mkdirSync('docs/img', {recursive: true});
    await pag.screenshot({path: `docs/img/${nombre}.jpg`, type: 'jpeg', quality: 78, timeout: 120000});
    reloj(`captura docs/img/${nombre}.jpg`);
  };

  // 3. Editor en inglés, 1920×1080: el flujo entero.
  {
    const pag = await abrir('en', 1920, 1080);
    reloj('editor EN abierto');
    const vista = await pag.evaluate(() => {
      const s = document.querySelector('#sec-capas-datos'), r = document.querySelector('#cd-ferrocarriles').getBoundingClientRect();
      return {titulo: s.querySelector('h3').textContent, abajo: r.bottom, alto: innerHeight, nombre: document.querySelector('#nombre').value,
        buscar: document.querySelector('#cd-buscar').placeholder};
    });
    if (vista.titulo !== 'Data layers') fallos.push(`EN: título de la sección «${vista.titulo}»`);
    if (!(vista.abajo <= vista.alto)) fallos.push(`EN 1920: la tarjeta de ferrocarriles no se ve sin desplazar (abajo ${vista.abajo} > ${vista.alto})`);
    if (vista.nombre !== 'Untitled') fallos.push(`EN: el proyecto se llama «${vista.nombre}», no «Untitled»`);
    if (/Buscar|trenes/.test(vista.buscar)) fallos.push(`EN: buscador en español («${vista.buscar}»)`);
    await foto(pag, 'capas-datos-1-panel-en-1920');
    await pag.fill('#cd-buscar', 'railways');
    await pag.waitForTimeout(300);
    const primera = await pag.$eval('.cd-cuerpo .cd-tarjeta', (a) => a.id);
    if (primera !== 'cd-ferrocarriles') fallos.push(`EN: buscar «railways» da primero ${primera}`);
    await foto(pag, 'capas-datos-2-buscar-en-1920');
    await pag.click('#cd-ferrocarriles-boton');
    await pag.waitForFunction(() => window.eeProyecto().anioFerro?.anio === 1900, null, {timeout: 60000});
    const n = await ferroEn(pag);
    if (n !== nFerro) fallos.push(`EN: «+ Add» puso ${n} capas de ${nFerro}`);
    const panel = await pag.evaluate(() => ({
      leyenda: document.querySelectorAll('#cd-ferrocarriles .cd-leyenda li').length, anio: document.querySelector('#cd-ferrocarriles-anio-valor')?.textContent,
      lista: [...document.querySelectorAll('#lista li')].length, texto: document.querySelector('#sec-capas-datos').innerText,
      boton: document.querySelector('#cd-ferrocarriles-boton').textContent,
    }));
    if (panel.leyenda !== nFerro) fallos.push(`EN: leyenda con ${panel.leyenda} entradas de ${nFerro}`);
    if (panel.anio !== '1900') fallos.push(`EN: año del panel «${panel.anio}»`);
    if (panel.lista < nFerro) fallos.push(`EN: la lista de elementos tiene ${panel.lista} (faltan las capas)`);
    if (panel.boton !== 'Remove') fallos.push(`EN: el botón dice «${panel.boton}» tras añadir`);
    const es = panel.texto.match(/\b(Añadir|Quitar|Capas de datos|Vías abiertas|Animar|capas|Gran Bretaña|Alta velocidad|Resto del mundo|Fuentes|Buscar)\b/);
    if (es) fallos.push(`EN: queda español en «Data layers» («${es[0]}»)`);
    let anios = {};
    for (let i = 0; i < 60 && !anios.n; i++) { anios = await aniosMapa(pag); if (!anios.n) await pag.waitForTimeout(500); }
    if (!anios.n) fallos.push('EN: ninguna línea de ferrocarril en el mapa en 1900');
    if (anios.max > 1900) fallos.push(`EN: hay líneas posteriores a 1900 en el mapa (${anios.max})`);
    reloj(`EN: ${anios.n} tramos en el mapa en 1900`);
    // Mapa de 1900 con las líneas a la vista: Europa y el Atlántico Norte.
    await pag.evaluate(() => { window.eeMapa().jumpTo({center: [-20, 46], zoom: 2.4, pitch: 0, bearing: 0}); });
    await pag.waitForTimeout(3500);
    // Leyenda del mapa: resume la colección con TODAS las redes que hay en el encuadre (no solo la primera que se pintó).
    // Atlántico Norte en 1900: hay red de GB, EE. UU., Canadá, Francia, Alemania, Italia, España y Galitzia.
    const esperadas = ['ferro-gb-troncales', 'ferro-eeuu', 'ferro-canada', 'ferro-abierta-francia', 'ferro-abierta-alemania', 'ferro-abierta-espana', 'ferro-abierta-italia'];
    let ley = [];
    for (let i = 0; i < 40; i++) { ley = await pag.evaluate(() => window.eeCapasEnLeyenda()); if (esperadas.every((x) => ley.includes(x))) break; await pag.waitForTimeout(500); }
    const faltanLey = esperadas.filter((x) => !ley.includes(x));
    if (faltanLey.length) fallos.push(`leyenda del mapa en el Atlántico Norte (1900) sin: ${faltanLey.join(', ')} (tiene ${ley.join(', ')})`);
    if (ley.includes('ferro-abierta-japon')) fallos.push('leyenda del mapa: Japón fuera del encuadre y sigue en la leyenda');
    // Al mover la cámara a Japón, la leyenda cambia (se mide en cada parada de la cámara).
    await pag.evaluate(() => { window.eeMapa().jumpTo({center: [137, 37], zoom: 4.5}); });
    let jp = [];
    for (let i = 0; i < 40; i++) { jp = await pag.evaluate(() => window.eeCapasEnLeyenda()); if (jp.includes('ferro-abierta-japon') && !jp.includes('ferro-eeuu')) break; await pag.waitForTimeout(500); }
    if (!jp.includes('ferro-abierta-japon') || jp.includes('ferro-eeuu')) fallos.push(`leyenda tras mover la cámara a Japón: ${jp.join(', ')}`);
    await pag.evaluate(() => { window.eeMapa().jumpTo({center: [-20, 46], zoom: 2.4, pitch: 0, bearing: 0}); });
    await pag.waitForTimeout(3500);
    await foto(pag, 'capas-datos-3-anadido-1900-en-1920');
    await pag.$eval('#cd-ferrocarriles', (a) => a.scrollIntoView({block: 'center'}));
    if (CAPTURAS) {
      const r = await pag.$eval('#sec-capas-datos', (s) => { const b = s.getBoundingClientRect(); return {x: b.x, y: b.y, width: b.width, height: b.height}; });
      await pag.screenshot({path: 'docs/img/capas-datos-4-leyenda-en.jpg', type: 'jpeg', quality: 85, clip: r});
    }
    // Tecla en el deslizador: el año del proyecto cambia.
    await pag.focus('#cd-ferrocarriles-anio');
    await pag.keyboard.press('ArrowRight');
    await pag.waitForTimeout(200);
    if ((await pag.evaluate(() => window.eeProyecto().anioFerro?.anio)) !== 1901) fallos.push('EN: flecha derecha en el deslizador no pasa a 1901');
    await pag.context().close();
  }
  // 1280×720 (pantalla baja) y 1440: la sección se ve sin desplazar.
  for (const [w, h, idioma] of [[1280, 720, 'es'], [1440, 900, 'es'], [1280, 800, 'en']]) {
    const pag = await abrir(idioma, w, h);
    const r = await pag.evaluate(() => ({abajo: document.querySelector('#cd-ferrocarriles .cd-fila').getBoundingClientRect().bottom, alto: innerHeight,
      titulo: document.querySelector('#sec-capas-datos h3').textContent, nombre: document.querySelector('#nombre').value,
      // Nombre y botón de cada tarjeta sin pisarse (a 1280 px el nombre «Ferrocarriles» se metía bajo «+ Añadir»).
      pisan: [...document.querySelectorAll('.cd-tarjeta')].filter((t) => {
        const a = t.querySelector('.cd-texto b').getBoundingClientRect(), b = t.querySelector('.cd-fila > button').getBoundingClientRect();
        const tx = document.createRange(); tx.selectNodeContents(t.querySelector('.cd-texto b')); const c = tx.getBoundingClientRect();
        return c.right > b.left + 1 && c.bottom > b.top && c.top < b.bottom || a.right > t.getBoundingClientRect().right;
      }).map((t) => t.id)}));
    if (!(r.abajo <= r.alto)) fallos.push(`${idioma.toUpperCase()} ${w}×${h}: ferrocarriles fuera de la vista (${r.abajo} > ${r.alto})`);
    if (r.pisan.length) fallos.push(`${idioma.toUpperCase()} ${w}: el nombre pisa el botón en ${r.pisan.join(', ')}`);
    if (idioma === 'es' && (r.titulo !== 'Capas de datos' || r.nombre !== 'Sin título')) fallos.push(`ES ${w}: «${r.titulo}», «${r.nombre}»`);
    await foto(pag, `capas-datos-panel-${idioma}-${w}`);
    await pag.context().close();
  }
  reloj('tamaños comprobados');

  // 4. Chat en español: el atajo hace el pedido sin llamar a Claude.
  {
    const pag = await abrir('es', 1440, 900);
    await pag.click('#pest-claude');
    await pag.fill('#chat-texto', 'añade los ferrocarriles de 1870');
    await pag.click('#chat-enviar');
    await pag.waitForFunction(() => window.eeProyecto().anioFerro?.anio === 1870, null, {timeout: 60000}).catch(() => {});
    const n = await ferroEn(pag);
    if (n !== nFerro) fallos.push(`chat: «añade los ferrocarriles de 1870» puso ${n} capas de ${nFerro}`);
    if ((await pag.evaluate(() => window.eeProyecto().anioFerro?.anio)) !== 1870) fallos.push('chat: el año no quedó en 1870');
    const msg = await pag.evaluate(() => document.querySelector('.chat-msg.claude.local')?.innerText ?? '');
    if (!/Ferrocarriles 1800–2000/.test(msg) || !/1870/.test(msg) || !/Capas de datos/.test(msg) || !/sin llamar a Claude/.test(msg)) fallos.push(`chat: respuesta «${msg}»`);
    if (!(await pag.evaluate(() => document.querySelector('#cd-ferrocarriles')?.classList.contains('activa')))) fallos.push('chat: la tarjeta no queda marcada como añadida');
    await pag.evaluate(() => { window.eeMapa().jumpTo({center: [-20, 46], zoom: 2.4, pitch: 0, bearing: 0}); });
    await pag.waitForTimeout(3000);
    await foto(pag, 'capas-datos-5-chat-es-1440');
    await pag.fill('#chat-texto', 'quita los trenes');
    await pag.click('#chat-enviar');
    await pag.waitForTimeout(800);
    if ((await ferroEn(pag)) !== 0) fallos.push('chat: «quita los trenes» no las quitó');
    if (llamadasChat) fallos.push(`chat: se llamó ${llamadasChat} vez/veces a /api/chat (gasta API)`);
    await pag.context().close();
  }
  reloj('chat comprobado');

  // 5. Interfaz en inglés: cada capa del catálogo, añadida, sale en inglés en la pista, la leyenda y la línea de fuente del
  // vídeo (antes: «FERROCARRILES DE EE. UU. 1826–1911», «… CITA DEL AUTOR» con la interfaz en inglés). Por tandas de 8
  // (todas a la vez agotaban la memoria del mapa por software). Y un proyecto guardado en español sigue a la interfaz.
  {
    const pag = await abrir('en', 1440, 900);
    if ((await pag.evaluate(() => window.eeProyecto().opciones.idioma)) !== 'en') fallos.push('EN: el vídeo de un proyecto nuevo no está en inglés');
    const ES = /\b(de|del|los|las|por|año|años|red|redes|líneas|ríos|ciudades|ferrocarriles|carreteras|aeropuertos|puertos|bosques|cultivos|manglares|oleoductos|gasoductos|cables submarinos|rutas|bases militares|territorios|disputados|densidad|población|temperatura|precipitación|regiones|áreas|urbanas|cita del autor|dominio público|ruta|secundaria|aérea|terrestre|militar|misiles|baja|alta|agrícola|intensivo|bosque|habitada|densa|muy densa|\\d a \\d|abiertas|exactas|Gran Bretaña|EE\. UU\.|Alemania|Francia|Italia|España|Japón|Canadá|Resto del mundo|Alta velocidad|Telégrafo|fibra|hitos)\b/i;
    const ids = cat.map((c) => c.id);
    for (let i = 0; i < ids.length; i += 8) {
      const tanda = ids.slice(i, i + 8);
      for (const id of tanda) await pag.evaluate((x) => window.eeAnadirCapa(x), id);
      let tx = null, antes = -1;
      for (let k = 0; k < 40; k++) {
        tx = await pag.evaluate(() => window.eeTextosCapas());
        const n = tx.leyendas.filter(Boolean).length;
        if (n === antes && k > 4) break;
        antes = n;
        await pag.waitForTimeout(700);
      }
      for (const [j, id] of tanda.entries()) {
        const textos = [tx.pistas[j], ...(tx.leyendas[j] ?? [])];
        for (const s of textos) { const m = String(s ?? '').match(ES); if (m) fallos.push(`EN · ${id}: español «${m[0]}» en «${s}»`); }
      }
      const mf = tx.fuente.match(ES);
      if (mf) fallos.push(`EN · fuente del vídeo (${tanda.join(', ')}): español «${mf[0]}» en «${tx.fuente}»`);
      await pag.evaluate(() => window.eeQuitarCapas());
    }
    reloj(`EN: ${ids.length} capas del catálogo comprobadas`);
    // Cambiar a ES re-traduce las capas ya añadidas (pista y leyenda).
    await pag.evaluate(() => window.eeAnadirCapa('ferrocarriles-eeuu-1826-1911'));
    await pag.evaluate(() => document.querySelector('#b-idioma').click());
    await pag.waitForTimeout(1500);
    const es = await pag.evaluate(() => window.eeTextosCapas());
    if (es.idioma !== 'es' || !/^Ferrocarriles de EE\. UU\./.test(es.pistas[0] ?? '')) fallos.push(`ES tras cambiar: idioma ${es.idioma}, pista «${es.pistas[0]}»`);
    await pag.context().close();
  }
} catch (e) {
  fallos.push(`excepción: ${e?.stack ?? e}`);
} finally {
  await nav?.close().catch(() => {});
}
if (fallos.length) {
  console.log(`FALLA (${fallos.length}):\n- ${fallos.join('\n- ')}`);
  fin(1);
}
console.log('OK: capas de datos (panel, búsqueda, chat sin API y MCP)');
fin(0);
