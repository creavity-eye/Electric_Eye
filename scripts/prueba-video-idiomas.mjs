// Vídeo en inglés y en español (personajes y épocas, T3–T4): cada escenario 16:9 de la galería
// (public/escenarios/*.16x9.json) y dos proyectos de prueba (uno con tarjetas de personaje, otro con fronteras de época)
// se montan en el motor de render real (render.html, eeFotos) en ES y en EN (src/textos-video.ts, proyectoEnIngles) y
// se leen TODOS los textos del fotograma: los que pinta el overlay (fillText/strokeText de cualquier lienzo 2D) y los
// rótulos de países y de época que pinta MapLibre (queryRenderedFeatures de sus capas de símbolo, con su text-field).
// En EN no puede quedar nada en español; en ES, nada en inglés suelto (salvo nombres propios: lista NOMBRES_PROPIOS).
// Guarda dos fotogramas de ejemplo: docs/img/video-en.jpg y docs/img/video-es.jpg.
// Uso: node scripts/prueba-video-idiomas.mjs [puerto]   (necesita `npm run build` antes; un solo Chromium)
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {proyectoEnIngles} from '../src/textos-video.ts';
import {aniosEnIngles, cargoEnEspanol, cargoEnIngles, datosTarjeta, nombreEnIngles, urlRetrato} from '../servidor/personajes.mjs';
import {imagenComoDataUrl} from '../servidor/retratos.mjs';

const PUERTO = Number(process.argv.slice(2).find((x) => /^\d+$/.test(x)) ?? 5797);
// Dos tamaños. Rápida (por defecto; la puerta, scripts/noche/verificar.mjs, límite 30 min): 4 escenarios fijos de
// estilos y temas distintos con un fotograma cada uno, Yalta 1945 (personajes), la foto rota y la época 1914, en ES y
// en EN (~8 min). Completa (--completa; `npm run prueba-video-idiomas-completa`, QA nocturno, ~45 min): los 18
// escenarios 16:9 con dos fotogramas, más Roma 117.
const COMPLETA = process.argv.includes('--completa');
const RAPIDOS = ['bloqueo-taiwan', 'frente-ucrania', 'mundo-2026', 'primera-guerra-mundial'];
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
// Si la puerta la corta por tiempo (SIGTERM de spawnSync), no deja vivos ni el Chromium ni el vite preview: un Chromium
// huérfano dibujando mapas por software se come la CPU y hace fallar las pruebas siguientes.
let nav = null;
for (const sen of ['SIGTERM', 'SIGINT']) process.on(sen, () => {
  setTimeout(() => fin(1), 3000).unref(); // si el navegador no cierra a tiempo, igualmente fuera
  void (nav?.close() ?? Promise.resolve()).catch(() => {}).finally(() => fin(1));
});

// Español: palabras que no existen en inglés (y «ción», «ñ», «¿¡»). Inglés suelto en un vídeo en español: palabras que
// no existen en español. Los nombres propios (fuentes de datos, lugares, armas) se quitan antes de mirar.
const ESPAÑOL = /[ñ¿¡]|ción\b|\b(de|del|la|las|el|los|con|para|por|que|sin|y|desde|hasta|fuente|fuentes|foto|imperio|reino|presidente|primer|ministro|mandatos|ocupado|frente|fronteras|aproximadas|más|otras|en)\b/i;
const INGLÉS = /\b(the|and|of|from|since|terms|source|sources|photo|empire|kingdom|republic|president|prime|minister|chancellor|occupied|front line|approximate|borders|more|others|percentage|locking|domain)\b/i;
// El autor de una foto (persona o institución: «National Archives and Records Administration») es nombre propio.
const NOMBRES_PROPIOS = [/(?<=(?:FOTO DE|PHOTO OF) [^:·]+:)[^(·]+/gi, /Natural Earth/g, /historical-basemaps/g, /DeepStateMap/g, /Wikimedia Commons/g, /Wikidata/g, /OpenStreetMap/g,
  /Bab el-Mandeb/g, /Al-Andalus/g, /Al-Ándalus/g, /\bde la Rúa\b/gi, /ESA WorldCover/g, /Made with Natural Earth/g, /OCHA CC BY-IGO/g,
  /Global Fishing Watch/g, /Marine ?Traffic/g, /\bSIPRI\b/g, /\bIISS\b/g, /\bThe Military Balance\b/g, /\bCSIS\b/g, /\bCSBA\b/g,
  /Our World in Data/g, /World Bank/g, /\bUN Comtrade\b/g, /\bIEA\b/g, /Energy Institute/g, /Statistical Review of World Energy/g,
  /\bLOCK\b/g, /Port of [A-Z][a-z]+/g, /Lloyd's List/g, /^AND$/g, /El Salvador/g, /\bLos Ángeles\b/g, /Reuters/g, /The Economist/g, /Britannica/g, /Encyclopaedia Britannica/g];
const limpiar = (t) => NOMBRES_PROPIOS.reduce((s, re) => s.replace(re, ' '), String(t));
// Las capas de símbolo del mapa que se miran: países (actuales y de época), mares y rótulos extra. Las ciudades no
// (nombres propios como «Los Ángeles» / «Las Vegas» en cualquier idioma).
const CAPA_MIRADA = /pais|etiquetas|epoca|mares?\b|mar-/;

// ── Proyectos de prueba: personajes y épocas ─────────────────────────────────────────────────────────
const catalogo = JSON.parse(readFileSync('public/data/personajes.json', 'utf8'));
const persona = (qid) => catalogo.personas.find((p) => p.qid === qid);
const base = JSON.parse(readFileSync('public/escenarios/guerra-fria-1945.16x9.json', 'utf8'));
// Las tarjetas salen del catálogo como al añadirlas (servidor/personajes.mjs: datosTarjeta; la foto, la miniatura de
// Commons con su crédito, servidor/retratos.mjs con caché en disco): cargo y años son los de los datos, no inventados.
const fichas = {};
for (const qid of ['Q855', 'Q8016', 'Q11613']) {
  const p = persona(qid);
  const d = datosTarjeta(p, {anio: 1945});
  let imagen = null;
  // Copia en scripts/fixtures/retratos/ (la puerta corre sin red); si falta, se baja de Commons y se guarda.
  const fijo = `scripts/fixtures/retratos/${qid}.txt`;
  if (existsSync(fijo)) imagen = readFileSync(fijo, 'utf8');
  else {
    try { imagen = await imagenComoDataUrl(urlRetrato(p, 330)); } catch (e) { console.log(`MAL: sin foto de ${p.nombre} (${e.message})`); process.exit(1); }
    mkdirSync('scripts/fixtures/retratos', {recursive: true});
    writeFileSync(fijo, imagen);
  }
  fichas[qid] = {p, d, imagen};
}
const tarjeta = (qid, en, desde, conIngles) => {
  const {p, d, imagen} = fichas[qid];
  return {id: `per-${qid}`, tipo: 'personaje', nombre: p.nombre, persona: d.persona, ...(conIngles ? {personaEn: nombreEnIngles(p)} : {}),
    cargo: d.cargo, anios: d.anios, pais: d.pais, en, qid, imagen, credito: d.credito, lado: 'auto', desde, hasta: null, fundido: 0.4, oculto: false};
};
// Tres líderes en Yalta (1945): uno con el nombre inglés guardado (tarjeta nueva) y dos sin él (tarjetas antiguas: el
// render lo busca en el catálogo por su Q-id). Cada uno en su capital, con su foto y su crédito en la fuente, y Yalta
// marcada: el sitio del que habla el título no puede quedar bajo una tarjeta.
const YALTA = [34.159, 44.495];
// El proyecto tiene año (epoca 1945): los países salen con su nombre de entonces (UNIÓN SOVIÉTICA, no RUSIA).
const personajes = (idioma) => ({...structuredClone(base), id: 'prueba-personajes', nombre: 'Personajes', duracion: 6, epoca: 1945,
  camara: [{id: 'k0', t: 0, centro: [14, 47], zoom: 2.2, rumbo: 0, inclinacion: 20, curva: 'lineal', vuelo: false}],
  fuente: ['Natural Earth', ...Object.values(fichas).map((f) => f.d.credito)].join(' · '),
  opciones: {...base.opciones, idioma},
  elementos: [
    tarjeta('Q855', [37.614, 55.754], 0.2, false),
    tarjeta('Q8016', [-0.119, 51.502], 0.4, false),
    tarjeta('Q11613', [-77.036, 38.895], 0.6, true),
    {id: 'yalta', tipo: 'pin', nombre: 'Yalta', en: YALTA, texto: 'Yalta', color: '#C74227', estilo: 'pulso', etiqueta: 'papel',
      desde: 0, hasta: null, fundido: 0.3, oculto: false},
    {id: 'tit', tipo: 'titulo', nombre: 'Título', texto: 'Yalta, 1945',
      subtitulo: idioma === 'en' ? 'Three leaders divide Europe' : 'Tres líderes se reparten Europa', posicion: 'abajo',
      desde: 0, hasta: null, fundido: 0.4, oculto: false},
  ]});
// Regla de la foto: una tarjeta con crédito y la foto rota no puede salir con silueta (sale el aviso rojo).
const fotoRota = (idioma) => ({...personajes(idioma), id: 'prueba-foto-rota',
  elementos: [{...tarjeta('Q8016', [-0.119, 51.502], 0.2, false), imagen: 'data:image/jpeg;base64,AAAA'}]});

// Años de los personajes, con los datos: «desde» solo para quien sigue en el cargo (vivo y sin sucesor en ese cargo
// después), nunca un fin antes del inicio ni después de la muerte. Truman: 1945–1953.
{
  const malos = [];
  const porCargo = new Map();
  for (const x of catalogo.personas) for (const c of x.cargos) {
    const k = `${c.cargo}|${c.estado}`;
    if (!porCargo.has(k)) porCargo.set(k, []);
    porCargo.get(k).push({...c, qid: x.qid, nombre: x.nombre});
  }
  for (const x of catalogo.personas) for (const c of x.cargos) {
    if (c.desde != null && c.hasta != null && c.desde > c.hasta) malos.push(`${x.nombre}: ${c.cargo} ${c.desde}–${c.hasta}`);
    if (x.muere != null && (c.hasta == null || c.hasta > x.muere)) malos.push(`${x.nombre} (muere en ${x.muere}): ${c.cargo} hasta ${c.hasta ?? 'hoy'}`);
    if (x.nace != null && c.desde != null && c.desde < x.nace) malos.push(`${x.nombre} (nace en ${x.nace}): ${c.cargo} desde ${c.desde}`);
    if (c.hasta == null) {
      const luego = porCargo.get(`${c.cargo}|${c.estado}`).find((o) => o.qid !== x.qid && o.desde != null && o.desde > c.desde);
      if (luego) malos.push(`${x.nombre}: «${c.cargo}» sin fin, pero ${luego.nombre} lo ocupa desde ${luego.desde}`);
    }
  }
  const truman = datosTarjeta(persona('Q11613'), {anio: 1945}).anios;
  if (truman !== '1945–1953') malos.push(`Truman: «${truman}» (fue presidente 1945–1953)`);
  if (malos.length) {
    console.log(`MAL: ${malos.length} años de personajes imposibles:\n  ${malos.join('\n  ')}`);
    process.exit(1);
  }
  console.log('ok  años de los 1354 personajes coherentes (sin «desde» de quien ya no está en el cargo; Truman 1945–1953)');
}
// Épocas: el Imperio romano en 117 (regiones romanas con su nombre: Galia / Gaul, Tracia / Thrace) y 1914 (imperios).
const epocas = (idioma, anio, centro, zoom) => ({...structuredClone(base), id: `prueba-epoca-${anio}`, nombre: `Época ${anio}`, duracion: 6,
  camara: [{id: 'k0', t: 0, centro, zoom, rumbo: 0, inclinacion: 20, curva: 'lineal', vuelo: false}],
  fuente: 'Natural Earth', opciones: {...base.opciones, idioma, soloHistoria: false},
  elementos: [
    {id: 'ep', tipo: 'epoca', nombre: `Época ${anio}`, anio, desde: 0, hasta: null, fundido: 0, oculto: false},
    {id: 'fe', tipo: 'fecha', nombre: 'Fecha', texto: '', desde: 0, hasta: null, fundido: 0, oculto: false},
  ]});

const tabla = JSON.parse(readFileSync('public/escenarios/textos-en.json', 'utf8'));
const casos = [];
for (const f of readdirSync('public/escenarios').filter((x) => x.endsWith('.16x9.json') &&
  (COMPLETA || RAPIDOS.includes(x.replace('.16x9.json', '')))).sort()) {
  const p = JSON.parse(readFileSync(`public/escenarios/${f}`, 'utf8'));
  const tiempos = (COMPLETA ? [0.3, 0.7] : [0.5]).map((k) => +(p.duracion * k).toFixed(2));
  casos.push({nombre: f.replace('.16x9.json', ''), es: {...p, opciones: {...p.opciones, idioma: 'es'}}, en: proyectoEnIngles(p, tabla), tiempos});
}
casos.push({nombre: 'personajes (1945)', es: personajes('es'), en: personajes('en'), tiempos: [2.5], foto: true});
casos.push({nombre: 'foto rota (regla)', es: fotoRota('es'), en: fotoRota('en'), tiempos: [2.5]});
if (COMPLETA) casos.push({nombre: 'época 117 (Roma)', es: epocas('es', 117, [16, 42], 3.4), en: epocas('en', 117, [16, 42], 3.4), tiempos: [1.5]});
casos.push({nombre: 'época 1914 (imperios)', es: epocas('es', 1914, [24, 46], 3.3), en: epocas('en', 1914, [24, 46], 3.3), tiempos: [1.5]});

// SOLO=texto: solo los casos cuyo nombre lo contiene (para repetir uno sin esperar a los demás).
if (process.env.SOLO) casos.splice(0, casos.length, ...casos.filter((c) => c.nombre.includes(process.env.SOLO)));
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  pag.setDefaultTimeout(600000);
  await pag.routeWebSocket(/.*/, () => {});
  // Todos los textos que se pintan en un lienzo 2D (el overlay y sus lienzos auxiliares) y los rótulos del mapa.
  await pag.addInitScript(() => {
    const w = window;
    w.__textos = [];
    w.__mapa = [];
    for (const proto of [CanvasRenderingContext2D.prototype, OffscreenCanvasRenderingContext2D.prototype]) {
      for (const m of ['fillText', 'strokeText']) {
        const orig = proto[m];
        proto[m] = function (texto, ...resto) {
          if (w.__grabar && String(texto).trim()) w.__textos.push(String(texto));
          return orig.call(this, texto, ...resto);
        };
      }
    }
    const campos = (expr) => {
      const out = [];
      const ver = (x) => {
        if (!Array.isArray(x)) return;
        if (x[0] === 'get' && typeof x[1] === 'string') out.push(x[1]);
        x.forEach(ver);
      };
      ver(expr);
      return out;
    };
    w.eeMapaFotograma = (map) => {
      const capas = map.getStyle().layers.filter((l) => l.type === 'symbol' && map.getLayoutProperty(l.id, 'visibility') !== 'none');
      for (const l of capas) {
        const tf = map.getLayoutProperty(l.id, 'text-field');
        if (!tf) continue;
        const cs = typeof tf === 'string' ? [tf.replace(/[{}]/g, '')] : campos(tf);
        let fs = [];
        try { fs = map.queryRenderedFeatures({layers: [l.id]}); } catch { /* capa sin teselas aún */ }
        for (const f of fs) {
          const c = cs.find((k) => f.properties?.[k] != null && String(f.properties[k]).trim());
          if (c) w.__mapa.push({capa: l.id, texto: String(f.properties[c]), visible: Number(f.state?.tapada ?? 0) < 0.5});
        }
      }
    };
  });
  await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});

  const fallos = [];
  let revisados = 0;
  for (const c of casos) {
    for (const idioma of ['es', 'en']) {
      const p = c[idioma];
      await pag.evaluate(() => { window.__textos = []; window.__mapa = []; window.__grabar = true; });
      const t0 = Date.now();
      const r = await pag.evaluate(([pp, ts, img]) => window.eeFotos(pp, 960, ts, img), [p, c.tiempos, Boolean(c.foto)]);
      const {textos, mapa, cajas, nombresEpoca} = await pag.evaluate(() => { window.__grabar = false;
        return {textos: window.__textos, mapa: window.__mapa, cajas: window.eeCajasPersonajes, nombresEpoca: window.eeNombresPoliticos?.() ?? []}; });
      const rotulosTodos = mapa.map((m) => m.texto);
      // Solapes de las tarjetas entre sí y con los lugares (Yalta, las anclas de las demás) en el último cuadro.
      const corta = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
      const solapes = [];
      (cajas?.tarjetas ?? []).forEach((a, i) => {
        (cajas.tarjetas ?? []).forEach((b, j) => { if (j > i && corta(a, b)) solapes.push(`tarjetas ${i + 1} y ${j + 1} se pisan`); });
        for (const l of cajas.lugares ?? []) if (l.id === 'yalta' && corta(a, l.caja)) solapes.push(`la tarjeta ${i + 1} tapa Yalta`);
      });
      if (r[0]) r[0].solapes = solapes;
      const vistos = [...new Set(textos.map((x) => x.trim()))];
      const rotulos = [...new Set(mapa.filter((m) => CAPA_MIRADA.test(m.capa) && !/ciudad|capital/.test(m.capa)).map((m) => m.texto))];
      revisados += vistos.length + rotulos.length;
      const re = idioma === 'en' ? ESPAÑOL : INGLÉS;
      const malos = [...vistos.map((x) => ['overlay', x]), ...rotulos.map((x) => ['mapa', x])].filter(([, x]) => re.test(limpiar(x)));
      console.log(`${malos.length ? 'MAL' : 'ok '} ${c.nombre} ${idioma.toUpperCase()}: ${vistos.length} textos del overlay y ` +
        `${rotulos.length} rótulos del mapa (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
      for (const [d, x] of malos) fallos.push(`${c.nombre} ${idioma.toUpperCase()} (${d}): «${x.slice(0, 120)}»`);
      if (c.foto && r[0]?.url) writeFileSync(`docs/img/video-${idioma}.jpg`, Buffer.from(r[0].url.split(',')[1], 'base64'));
      // Las tarjetas de personaje: lo que tienen que decir en cada idioma.
      if (c.nombre.startsWith('personajes')) {
        const may = (t) => t.charAt(0).toUpperCase() + t.slice(1);
        const esperado = Object.values(fichas).flatMap(({p, d}) => idioma === 'en'
          ? [nombreEnIngles(p).toLocaleUpperCase('en'), cargoEnIngles(d.cargo) ?? d.cargo, aniosEnIngles(d.anios)]
          : [d.persona.toLocaleUpperCase('es'), may(cargoEnEspanol(d.cargo)), d.anios]);
        for (const x of esperado) if (!vistos.includes(x) && !vistos.join(' ').includes(x)) fallos.push(`${c.nombre} ${idioma.toUpperCase()}: falta «${x}» en la tarjeta`);
        for (const x of vistos) if (/FOTO NO|CARGADA|PHOTO NOT|LOADED/.test(x)) fallos.push(`${c.nombre} ${idioma.toUpperCase()}: foto no cargada («${x}»)`);
        if (r[0]?.retratos !== undefined && r[0].retratos < 3) fallos.push(`${c.nombre} ${idioma.toUpperCase()}: ${r[0].retratos} retratos pintados de 3`);
        const credito = vistos.find((x) => /stalin/i.test(x) && /(foto|photo)/i.test(x)) ?? '';
        if (idioma === 'en' && !/Photo of Joseph Stalin/i.test(credito)) fallos.push(`personajes EN: crédito de la foto sin traducir → «${credito}»`);
        const paises = [...vistos, ...rotulosTodos].map((x) => x.toUpperCase());
        const urss = idioma === 'en' ? /SOVIET UNION|USSR/ : /UNIÓN SOVIÉTICA|URSS/;
        if (!paises.some((x) => urss.test(x))) fallos.push(`${c.nombre} ${idioma.toUpperCase()}: falta «${idioma === 'en' ? 'USSR' : 'URSS'}» (el proyecto es de 1945)`);
        if (paises.some((x) => x === 'RUSSIA' || x === 'RUSIA')) fallos.push(`${c.nombre} ${idioma.toUpperCase()}: sale RUSIA/RUSSIA en un proyecto de 1945`);
        // Los estados grandes de Europa en 1945 llevan su nombre (con la colisión de antes solo salían DINAMARCA, TURQUÍA,
        // IRAK y URSS): colocados a mano (src/epocas.ts, nombresPoliticos) sin tapar tarjetas ni título.
        const visiblesMapa = mapa.filter((m) => m.visible && /epoca/.test(m.capa)).map((m) => m.texto.toUpperCase());
        const grandes = idioma === 'en' ? ['UNITED KINGDOM', 'FRANCE', 'GERMANY'] : ['REINO UNIDO', 'FRANCIA', 'ALEMANIA'];
        for (const g of grandes) if (!visiblesMapa.some((x) => [g, {'UNITED KINGDOM': 'U.K.', 'REINO UNIDO': 'R. UNIDO'}[g]].includes(x.replace(/\s+/g, ' ')))) fallos.push(`${c.nombre} ${idioma.toUpperCase()}: falta el nombre «${g}» en el mapa de 1945 (se ven: ${visiblesMapa.join(', ')})`);
        // Cajas de los nombres en px del mapa (960 de ancho); las tarjetas, en px del vídeo.
        const nombres = nombresEpoca, escala = (p.ancho ?? 1920) / 960;
        for (const n of nombres) {
          for (const [i, tj] of (cajas?.tarjetas ?? []).entries()) if (corta(n.caja.map((v) => v * escala), tj)) fallos.push(`${c.nombre} ${idioma.toUpperCase()}: «${n.nombre}» bajo la tarjeta ${i + 1}`);
          for (const m of nombres) if (m !== n && corta(n.caja, m.caja)) fallos.push(`${c.nombre} ${idioma.toUpperCase()}: «${n.nombre}» pisa «${m.nombre}»`);
        }
        console.log(`    nombres del mapa (${idioma.toUpperCase()}): ${visiblesMapa.join(', ')}`);
        if (!vistos.includes('Yalta') && !rotulosTodos.includes('Yalta')) fallos.push(`${c.nombre} ${idioma.toUpperCase()}: Yalta no está marcada`);
        // Ninguna tarjeta tapa Yalta ni otra tarjeta; y de las ciudades del mapa base, solo las de las anclas.
        for (const k of (r[0]?.solapes ?? [])) fallos.push(`${c.nombre} ${idioma.toUpperCase()}: ${k}`);
        const ciudades = [...new Set(mapa.filter((m) => /ciudad/.test(m.capa) && m.visible).map((m) => m.texto))];
        if (ciudades.length > 4) fallos.push(`${c.nombre} ${idioma.toUpperCase()}: ${ciudades.length} ciudades del mapa base sin pedir (${ciudades.slice(0, 8).join(', ')}…)`);
      }
      if (c.nombre.startsWith('foto rota')) {
        const aviso = idioma === 'en' ? ['PHOTO NOT', 'LOADED'] : ['FOTO NO', 'CARGADA'];
        for (const x of aviso) if (!vistos.includes(x)) fallos.push(`foto rota ${idioma.toUpperCase()}: tarjeta con crédito y foto rota sin el aviso «${x}» (¿silueta?)`);
      }
      if (c.nombre.startsWith('época')) {
        const esperado = c.nombre.includes('117')
          ? (idioma === 'en' ? ['Roman Empire', 'AD 117'] : ['Imperio romano', '117 d. C.'])
          : (idioma === 'en' ? ['Ottoman Empire', 'Austro-Hungarian Empire'] : ['Imperio otomano', 'Austria-Hungría']);
        const todo = [...vistos, ...rotulos].map((x) => x.toLowerCase());
        for (const x of esperado) if (!todo.some((y) => y.includes(x.toLowerCase()))) fallos.push(`${c.nombre} ${idioma.toUpperCase()}: falta «${x}»`);
      }
    }
  }
  await nav.close();
  if (fallos.length) {
    console.log(`\n${fallos.length} fallo(s):\n  ${fallos.join('\n  ')}`);
    fin(1);
  }
  console.log(`\nVídeo en inglés y en español: ${casos.length} proyectos × 2 idiomas, ${revisados} textos revisados, ninguno en el idioma equivocado. ` +
    'Fotogramas: docs/img/video-en.jpg, docs/img/video-es.jpg.');
  fin(0);
} catch (e) {
  console.log(`MAL: ${e.stack ?? e.message}`);
  fin(1);
}
