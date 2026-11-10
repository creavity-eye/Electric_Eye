// Red de seguridad del idioma (todas las opciones, ES y EN). Con la interfaz en un idioma, NINGÚN texto que se ve puede
// estar en el otro: recorre con clics reales las 7 pestañas (Escenarios, Ciudades, Historia, Cadenas, Objetos, Editor,
// Renders), los menús y diálogos del editor («⋯ More», exportar, plantillas, chat, Trabajos, confirmaciones), crea con
// las herramientas un elemento de CADA tipo (país, frente, ficha, pieza 3D, primer plano, 3D, ruta, pin, texto, zona,
// título, líder, capas, rutas comerciales) y lee su inspector; luego monta el proyecto en el motor de render
// (render.html, eeFotos) con el vídeo en ese idioma y lee lo que se pinta en el fotograma (fillText/strokeText del
// overlay y rótulos de MapLibre con su text-field: países, ciudades, mares, leyendas, pistas, fuente).
// Mira nodos de texto visibles, «title», «aria-label», «placeholder», «alt», valores de campos, opciones de cada
// desplegable, textos de CSS (::before/::after) y los mensajes de confirm/alert. Además, una revisión estática: cada
// confirm/alert del código pasa por el traductor, y cada texto fijo de la interfaz en español tiene su inglés.
// Firmas de cada idioma y nombres propios: scripts/firmas-idioma.mjs. Falla con la lista exacta de textos y su sitio.
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-idioma-total.mjs [puerto]   (necesita `npm run build`; URL=http://… usa un servidor ya abierto)
import {spawn} from 'node:child_process';
import {existsSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {firmaEspanol, firmaIngles} from './firmas-idioma.mjs';
import {revisarEstatico} from './idioma-estatico.mjs';

const PUERTO = Number(process.argv.slice(2).find((x) => /^\d+$/.test(x)) ?? 5796);
const URL_BASE = process.env.URL ?? `http://127.0.0.1:${PUERTO}`;
// Un solo idioma (--solo=en | --solo=es, o SOLO_IDIOMA): la puerta corre los dos por separado (~9 min cada uno).
const SOLO = process.argv.find((x) => x.startsWith('--solo='))?.slice(7) ?? process.env.SOLO_IDIOMA;
// CAPTURAS=1: guarda una captura de cada pestaña y del editor con elementos en docs/img/idioma-<es|en>-<vista>.jpg.
const CAPTURAS = Boolean(process.env.CAPTURAS);
const servidor = process.env.URL ? null
  : spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
let nav = null;
const fin = (codigo) => { try { if (servidor) process.kill(-servidor.pid); } catch {} process.exit(codigo); };
for (const sen of ['SIGTERM', 'SIGINT']) process.on(sen, () => {
  setTimeout(() => fin(1), 3000).unref();
  void (nav?.close() ?? Promise.resolve()).catch(() => {}).finally(() => fin(1));
});

// ── Recolector (en la página): todo lo que el usuario puede leer dentro de una raíz ────────────────────────────
const RECOGER = () => {
  window.eeRecoger = (selector = 'body', {todo = false} = {}) => {
    const out = [];
    const sitio = (e) => {
      const partes = [];
      for (let x = e; x && x !== document.body && partes.length < 3; x = x.parentElement) {
        if (x.id) { partes.unshift('#' + x.id); break; }
        partes.unshift(x.tagName.toLowerCase() + (x.classList[0] ? '.' + x.classList[0] : ''));
      }
      return partes.join(' > ');
    };
    const visible = (e) => todo || (e.checkVisibility?.({checkOpacity: true, checkVisibilityCSS: true}) ?? true) &&
      (e.getClientRects().length > 0 || e.tagName === 'OPTION' || e.tagName === 'OPTGROUP');
    // Nombres propios solo de su bloque (data-propio-local="Kansas City|El Salvador", p. ej. una tarjeta de ciudad): se
    // quitan de los textos de ese bloque y no de los demás (con ~2000 ciudades, «David» o «Jammu» como propios globales
    // borraban palabras de textos ajenos y la prueba fallaba en falso).
    const local = (e, v) => {
      // Un nombre propio ya marcado entero (data-propio: un monumento) se deja como está para que la lista global lo quite.
      if (e?.closest('[data-propio]')) return v.trim();
      for (let x = e?.closest('[data-propio-local]'); x; x = x.parentElement?.closest('[data-propio-local]')) {
        for (const q of x.dataset.propioLocal.split('|').filter(Boolean).sort((a, b) => b.length - a.length)) v = v.split(q).join(' ');
      }
      return v.trim();
    };
    for (const raiz of document.querySelectorAll(selector)) {
      if (!visible(raiz)) continue;
      const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        const p = n.parentElement;
        const v = n.nodeValue.trim();
        if (!v || !p || p.closest('script,style,textarea') || !visible(p)) continue;
        const vl = local(p, v);
        if (vl) out.push({texto: vl, sitio: sitio(p)});
      }
      for (const e of [raiz, ...raiz.querySelectorAll('*')]) {
        if (e.closest('script,style') || !visible(e)) continue;
        for (const a of ['title', 'placeholder', 'aria-label', 'alt']) {
          const v = e.getAttribute(a)?.trim();
          const vl = v && local(e, v);
          if (vl) out.push({texto: vl, sitio: `${sitio(e)} [${a}]`});
        }
        if (e.tagName === 'OPTGROUP' && e.label) out.push({texto: e.label, sitio: `${sitio(e)} [label]`});
        if (e.tagName === 'INPUT' && /^(text|search|)$/.test(e.type) && e.value.trim()) out.push({texto: e.value.trim(), sitio: `${sitio(e)} [valor]`});
        if (e.tagName === 'INPUT' && /^(button|submit)$/.test(e.type) && e.value.trim()) out.push({texto: e.value.trim(), sitio: `${sitio(e)} [valor]`});
        for (const pseudo of ['::before', '::after']) {
          const c = getComputedStyle(e, pseudo).content;
          if (c && c !== 'none' && c !== 'normal' && /^["']/.test(c)) {
            const v = c.slice(1, -1).trim();
            if (/[a-záéíóúñ]{2}/i.test(v)) out.push({texto: v, sitio: `${sitio(e)} ${pseudo}`});
          }
        }
      }
    }
    // Nombres propios marcados por quien los pinta (data-propio="Teatro Colón"): se quitan de cualquier texto donde salgan
    // (el resto del texto se revisa igual: «(main battle tank)» tras «Al-Khalid»).
    const propios = [...new Set([...document.querySelectorAll('[data-propio]')].map((e) => e.dataset.propio || e.textContent.trim()).filter(Boolean))];
    return {textos: out, propios};
  };
  // Todo lo que se pinta en un lienzo 2D (overlay de la vista previa y del render).
  window.__textos = new Set();
  for (const proto of [CanvasRenderingContext2D.prototype, OffscreenCanvasRenderingContext2D.prototype]) {
    for (const m of ['fillText', 'strokeText']) {
      const orig = proto[m];
      proto[m] = function (texto, ...resto) {
        const v = String(texto).trim();
        if (v && window.__textos.size < 5000) window.__textos.add(v);
        return orig.call(this, texto, ...resto);
      };
    }
  }
  // Rótulos del mapa (países, ciudades, mares, capas): lo que MapLibre pinta con su text-field.
  window.eeRotulos = (map) => {
    const out = [];
    const campos = (x, acc = []) => { if (Array.isArray(x)) { if (x[0] === 'get' && typeof x[1] === 'string') acc.push(x[1]); x.forEach((y) => campos(y, acc)); } return acc; };
    for (const l of map.getStyle().layers) {
      if (l.type !== 'symbol' || map.getLayoutProperty(l.id, 'visibility') === 'none') continue;
      const tf = map.getLayoutProperty(l.id, 'text-field');
      if (!tf) continue;
      const cs = typeof tf === 'string' ? [tf.replace(/[{}]/g, '')] : campos(tf);
      let fs = [];
      try { fs = map.queryRenderedFeatures({layers: [l.id]}); } catch { /* sin teselas */ }
      for (const f of fs) {
        const c = cs.find((k) => f.properties?.[k] != null && String(f.properties[k]).trim());
        if (c) out.push({texto: String(f.properties[c]), sitio: `mapa ${l.id}`});
        else if (typeof tf === 'string' && tf.trim() && !tf.includes('{')) out.push({texto: tf, sitio: `mapa ${l.id}`});
      }
    }
    return out;
  };
  // Mensajes de confirm/alert/prompt: se guardan y se responde «no» (nada se borra).
  window.eeMensajes = [];
  window.confirm = (m) => { window.eeMensajes.push(String(m)); return false; };
  window.alert = (m) => { window.eeMensajes.push(String(m)); };
  window.prompt = (m) => { window.eeMensajes.push(String(m)); return null; };
};

const hallazgos = new Map(); // idioma → Map(texto → sitios)
const sinPropios = (t, propios) => propios.reduce((s, x) => s.split(x).join(' '), t);
const anotar = (idioma, zona, lista, propios = []) => {
  propios = [...propios].sort((a, b) => b.length - a.length);
  const firma = idioma === 'en' ? firmaEspanol : firmaIngles;
  const m = hallazgos.get(idioma) ?? new Map();
  hallazgos.set(idioma, m);
  let k = 0;
  for (const {texto, sitio} of lista) {
    const f = firma(sinPropios(texto, propios));
    if (!f) continue;
    const clave = texto.slice(0, 160);
    const s = m.get(clave) ?? {firma: f, sitios: new Set()};
    s.sitios.add(`${zona}: ${sitio}`);
    m.set(clave, s);
    k++;
  }
  return k;
};
const revisados = {es: 0, en: 0};
const faltas = []; // lo que la prueba no pudo hacer (una herramienta que no está, un elemento que no se creó)

const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

async function recorrerIdioma(idioma) {
  const ctx = await nav.newContext({viewport: {width: 1600, height: 1000}});
  await ctx.addInitScript((i) => { try { localStorage.setItem('electric-eye:idioma', i); } catch { /* */ } }, idioma);
  await ctx.addInitScript(RECOGER);
  const pag = await ctx.newPage();
  pag.setDefaultTimeout(180000);
  await pag.routeWebSocket(/.*/, () => {});
  const leer = async (zona, selector = 'body', op) => {
    const {textos: xs, propios} = await pag.evaluate(([s, o]) => window.eeRecoger(s, o), [selector, op ?? {}]);
    revisados[idioma] += xs.length;
    const k = anotar(idioma, zona, xs, propios);
    console.log(`  ${idioma.toUpperCase()} ${zona}: ${xs.length} textos, ${k} en el otro idioma`);
    return xs;
  };
  await pag.goto(`${URL_BASE}/?puente=5699`);
  await pag.waitForSelector('.gal-tarjeta h3', {timeout: 120000});
  await pag.waitForTimeout(1000);
  // ── Pestañas ──
  for (const v of ['escenarios', 'ciudades', 'historia', 'cadenas', 'anatomia', 'renders', 'editor']) {
    await pag.click(`[data-vista=${v}]`);
    await pag.waitForTimeout(v === 'editor' ? 4000 : 2500);
    await leer(`pestaña ${v}`);
    if (CAPTURAS) await pag.screenshot({path: `docs/img/idioma-${idioma}-${v}.jpg`, type: 'jpeg', quality: 70});
    // Ficha de un escenario de la galería (detalle con datos, idiomas, avisos y botones).
    if (v === 'escenarios') {
      await pag.click('.gal-tarjeta').catch(() => {});
      await pag.waitForTimeout(1200);
      await leer('ficha de un escenario', '.gal-detalle');
      await pag.keyboard.press('Escape');
    }
    // Objetos: abrir el primero (panel de la pieza, controles y ficha).
    if (v === 'anatomia') {
      await pag.click('.od-item').catch(() => {});
      await pag.waitForTimeout(3000);
      await leer('objeto abierto', 'body');
    }
  }
  // ── Editor: menús, diálogos y avisos ──
  await pag.click('#b-mas').catch(() => {});
  await pag.waitForTimeout(400);
  await leer('menú «⋯ Más»', '#menu-mas');
  if (CAPTURAS) await pag.screenshot({path: `docs/img/idioma-${idioma}-menu-mas.jpg`, type: 'jpeg', quality: 70});
  await pag.evaluate(() => { const m = document.getElementById('menu-mas'); if (m) m.hidden = true; });
  // Idioma del vídeo = idioma de la prueba (lo que el usuario elige; que siga a la interfaz lo cubre prueba-capas-datos).
  await pag.evaluate((i) => { const s = document.getElementById('idioma-video'); if (s && s.value !== i) { s.value = i; s.dispatchEvent(new Event('change')); } }, idioma);
  await pag.waitForTimeout(2500);
  // Plantillas y chat.
  await pag.click('#pest-claude');
  await pag.waitForTimeout(500);
  await leer('chat', '#chat');
  await leer('plantillas del chat', '#chat-plantillas', {todo: true});
  await pag.click('#pest-inspector');
  // Trabajos y confirmaciones (se responde «no»).
  await pag.evaluate(() => document.getElementById('b-trabajos')?.click());
  await pag.waitForTimeout(800);
  await leer('Trabajos', '#trabajos');
  await pag.evaluate(() => document.getElementById('trabajos-cerrar')?.click());
  await leer('ventana de exportación (oculta)', '#modal', {todo: true});
  // ── Un elemento de cada tipo, creado con su herramienta ──
  const mapa = await pag.$('#mapa').then((x) => x.boundingBox());
  const punto = (fx, fy) => [mapa.x + mapa.width * fx, mapa.y + mapa.height * fy];
  const herramienta = async (nombre) => {
    const ok = await pag.$$eval('#herramientas button', (bs, n) => { const b = bs.find((x) => x.lastChild?.textContent?.trim() === n); b?.click(); return Boolean(b); }, nombre);
    if (!ok) faltas.push(`${idioma.toUpperCase()}: no encuentro la herramienta «${nombre}»`);
    await pag.waitForTimeout(300);
  };
  const clicMapa = async (fx, fy) => { const [x, y] = punto(fx, fy); await pag.mouse.click(x, y); await pag.waitForTimeout(700); };
  const T = (es, en) => (idioma === 'en' ? en : es);
  // Centro del mapa (20° E, 25° N, zoom 1,6): Libia/Chad; varios puntos para no pisar lo anterior.
  // País y frente: hace falta un país bajo el clic (y el estilo cargado): se prueba en varios puntos hasta que entra.
  const conPais = async (nombre, tipo, puntos) => {
    for (const [fx, fy] of puntos) {
      await herramienta(nombre);
      await clicMapa(fx, fy);
      if (await pag.evaluate((t) => window.eeProyecto().elementos.some((e) => e.tipo === t), tipo)) return;
      await pag.waitForTimeout(2500);
    }
  };
  await conPais(T('País', 'Country'), 'pais', [[0.5, 0.5], [0.55, 0.45], [0.6, 0.4], [0.45, 0.4], [0.7, 0.35], [0.5, 0.5], [0.4, 0.45]]);
  await conPais(T('Frente', 'Front'), 'territorio', [[0.58, 0.48], [0.62, 0.42], [0.66, 0.38], [0.52, 0.38], [0.75, 0.33]]);
  await herramienta(T('Ficha', 'Token')); await clicMapa(0.45, 0.45);
  await herramienta(T('Pieza 3D', '3D piece')); await clicMapa(0.47, 0.55);
  await herramienta(T('Detalle', 'Close-up')); await clicMapa(0.52, 0.42);
  await herramienta('3D'); await clicMapa(0.54, 0.58);
  await herramienta(T('Pin', 'Pin')); await clicMapa(0.42, 0.52);
  await herramienta(T('Texto', 'Text')); await clicMapa(0.6, 0.45);
  await herramienta(T('Zona', 'Zone')); await clicMapa(0.4, 0.6);
  await herramienta(T('Ruta', 'Route')); await clicMapa(0.35, 0.4); await clicMapa(0.62, 0.62); await pag.keyboard.press('Enter'); await pag.waitForTimeout(500);
  await herramienta(T('Título', 'Title'));
  await pag.waitForTimeout(500);
  await herramienta(T('Personaje', 'Leader'));
  await pag.fill('#buscar-personaje', 'Churchill').catch(() => {});
  await pag.waitForTimeout(2500);
  await leer('buscador de personajes', '#inspector');
  await pag.click('.personaje-resultado').catch(() => {});
  await pag.waitForTimeout(2500);
  await herramienta(T('Capas', 'Layers'));
  await pag.waitForTimeout(1500);
  await leer('catálogo de capas', '#inspector');
  await pag.evaluate(() => document.querySelector('#inspector .capa-catalogo input[type=checkbox]:not(:checked)')?.click());
  await pag.waitForTimeout(2000);
  await pag.evaluate(() => document.getElementById('b-rutas')?.click());
  await pag.waitForTimeout(2500);
  await herramienta(T('Navegar', 'Navigate'));
  const tipos = await pag.evaluate(() => window.eeProyecto().elementos.map((e) => e.tipo + (typeof e.estilo === 'string' ? `/${e.estilo}` : '')));
  console.log(`  ${idioma.toUpperCase()} elementos creados: ${tipos.join(', ')}`);
  // Cada herramienta tiene que haber creado su elemento (si no, su inspector y su vídeo quedarían sin revisar).
  for (const t of ['pais', 'territorio', 'pin/ficha', 'detalle', 'columna', 'pin/pulso', 'texto', 'zona', 'ruta', 'titulo', 'personaje', 'capa']) {
    if (!tipos.some((x) => x.startsWith(t))) faltas.push(`${idioma.toUpperCase()}: no se creó ningún elemento «${t}»`);
  }
  const k = await pag.$$eval('#lista li:not(.vacio)', (x) => x.length);
  for (let j = 0; j < k; j++) {
    await pag.$$eval('#lista li:not(.vacio)', (x, j) => x[j].click(), j);
    await pag.waitForTimeout(400);
    const tipo = await pag.evaluate(() => document.getElementById('insp-titulo')?.textContent ?? '');
    await leer(`inspector ${j + 1} (${tipo})`, '#panel-inspector');
    if (CAPTURAS && /Leader|Personaje|Route|Ruta|Front|Frente/.test(tipo)) {
      await pag.screenshot({path: `docs/img/idioma-${idioma}-editor-${tipo.toLowerCase().replace(/\W+/g, '-')}.jpg`, type: 'jpeg', quality: 70});
    }
  }
  await leer('lista de elementos y pistas', '#lista, #pistas, .linea, #hud');
  await leer('editor completo', 'body');
  // Vista previa: lo que el overlay pinta en el lienzo, recorriendo la línea de tiempo.
  await pag.evaluate(() => window.__textos.clear());
  const regla = await pag.$('#regla').then((x) => x?.boundingBox());
  for (const f of [0.05, 0.2, 0.4, 0.6, 0.8]) {
    if (regla) await pag.mouse.click(regla.x + regla.width * f, regla.y + regla.height / 2);
    await pag.waitForTimeout(900);
  }
  const lienzo = await pag.evaluate(() => [...window.__textos]);
  revisados[idioma] += lienzo.length;
  console.log(`  ${idioma.toUpperCase()} vista previa (lienzo): ${lienzo.length} textos, ${anotar(idioma, 'vista previa (lienzo)', lienzo.map((t) => ({texto: t, sitio: 'overlay'})))} en el otro idioma`);
  ctx.__proyecto = await pag.evaluate(() => JSON.parse(JSON.stringify(window.eeProyecto())));
  // Exportar sin servidor de render: el aviso de error y la ventana de exportación.
  await pag.evaluate(() => document.getElementById('b-exportar')?.click());
  await pag.waitForTimeout(4000);
  await leer('exportar (sin servidor)', '#aviso, #modal');
  await pag.evaluate(() => { for (const id of ['modal', 'trabajos']) { const m = document.getElementById(id); if (m) m.hidden = true; } });
  const mensajes = await pag.evaluate(() => { document.getElementById('b-nuevo')?.click(); return new Promise((r) => setTimeout(() => r(window.eeMensajes), 1500)); });
  anotar(idioma, 'confirm/alert', mensajes.map((m) => ({texto: m, sitio: 'diálogo'})));
  await ctx.close();
  return ctx.__proyecto;
}

// ── Vídeo: el proyecto con un elemento de cada tipo, en el motor de render, con el vídeo en ese idioma ──
async function fotogramas(idioma, proyecto) {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  pag.setDefaultTimeout(600000);
  await pag.routeWebSocket(/.*/, () => {});
  await pag.addInitScript(RECOGER);
  await pag.goto(`${URL_BASE}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});
  // El mapa del render se lee con eeMapaFotograma (lo llama eeFotos tras pintar cada fotograma, si existe).
  await pag.evaluate(() => { window.__mapa = []; window.eeMapaFotograma = (map) => { window.__mapa.push(...window.eeRotulos(map)); }; });
  const tiempos = [0.5, 2, 4, 6].filter((x) => x < proyecto.duracion);
  const fotos = await pag.evaluate(([pp, ts]) => window.eeFotos(pp, 960, ts, false), [proyecto, tiempos]);
  const ultima = fotos?.filter((f) => f?.url).at(-1);
  if (CAPTURAS && ultima) writeFileSync(`docs/img/idioma-${idioma}-video.jpg`, Buffer.from(ultima.url.split(',')[1], 'base64'));
  const {lienzo, mapa} = await pag.evaluate(() => ({lienzo: [...window.__textos], mapa: window.__mapa}));
  const lista = [...lienzo.map((t) => ({texto: t, sitio: 'fotograma (overlay)'})), ...mapa];
  const unicos = [...new Map(lista.map((x) => [x.texto + x.sitio, x])).values()];
  revisados[idioma] += unicos.length;
  console.log(`  ${idioma.toUpperCase()} vídeo: ${lienzo.length} textos del overlay y ${new Set(mapa.map((m) => m.texto)).size} rótulos del mapa, ${anotar(idioma, 'vídeo', unicos)} en el otro idioma`);
  await pag.close();
}

try {
  if (servidor) for (let i = 0; i < 60; i++) {
    if (await fetch(`${URL_BASE}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  // Revisión estática primero (segundos): textos fijos de interfaz sin inglés.
  const estaticos = SOLO === 'es' ? [] : revisarEstatico(); // una vez (con el pase EN)
  for (const {texto, sitio} of estaticos) faltas.push(`código sin inglés: ${sitio} «${texto.slice(0, 120)}»`);
  console.log(`Revisión estática: ${estaticos.length} textos fijos de interfaz sin inglés`);
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  for (const idioma of SOLO ? [SOLO] : ['en', 'es']) {
    const proyecto = await recorrerIdioma(idioma);
    await fotogramas(idioma, proyecto);
  }
  await nav.close();
  let total = 0;
  for (const [idioma, m] of hallazgos) {
    if (!m.size) continue;
    console.log(`\n── ${idioma.toUpperCase()}: ${m.size} textos en el otro idioma ──`);
    for (const [t, {firma, sitios}] of m) { total++; console.log(`«${t}» [${firma}] ← ${[...sitios].slice(0, 3).join(' | ')}`); }
  }
  if (faltas.length) console.log(`\n── La prueba no pudo revisarlo todo ──\n- ${faltas.join('\n- ')}`);
  console.log(`\nRevisados: ${revisados.es} textos en ES, ${revisados.en} en EN; ${total} culpables.`);
  if (total || faltas.length) fin(1);
  console.log('Idioma total: ningún texto en el otro idioma (ES y EN).');
  fin(0);
} catch (e) {
  console.error(e);
  fin(1);
}
