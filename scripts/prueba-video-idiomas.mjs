// Vídeo en inglés y en español (personajes y épocas, T3–T4): cada escenario 16:9 de la galería
// (public/escenarios/*.16x9.json) y dos proyectos de prueba (uno con tarjetas de personaje, otro con fronteras de época)
// se montan en el motor de render real (render.html, eeFotos) en ES y en EN (src/textos-video.ts, proyectoEnIngles) y
// se leen TODOS los textos del fotograma: los que pinta el overlay (fillText/strokeText de cualquier lienzo 2D) y los
// rótulos de países y de época que pinta MapLibre (queryRenderedFeatures de sus capas de símbolo, con su text-field).
// En EN no puede quedar nada en español; en ES, nada en inglés suelto (salvo nombres propios: lista NOMBRES_PROPIOS).
// Guarda dos fotogramas de ejemplo: docs/img/video-en.jpg y docs/img/video-es.jpg.
// Uso: node scripts/prueba-video-idiomas.mjs [puerto]   (necesita `npm run build` antes; un solo Chromium)
import {spawn} from 'node:child_process';
import {existsSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {proyectoEnIngles} from '../src/textos-video.ts';

const PUERTO = Number(process.argv[2] ?? 5797);
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };

// Español: palabras que no existen en inglés (y «ción», «ñ», «¿¡»). Inglés suelto en un vídeo en español: palabras que
// no existen en español. Los nombres propios (fuentes de datos, lugares, armas) se quitan antes de mirar.
const ESPAÑOL = /[ñ¿¡]|ción\b|\b(de|del|la|las|el|los|con|para|por|que|sin|y|desde|hasta|fuente|fuentes|foto|imperio|reino|presidente|primer|ministro|mandatos|ocupado|frente|fronteras|aproximadas|más|otras|en)\b/i;
const INGLÉS = /\b(the|and|of|from|since|terms|source|sources|photo|empire|kingdom|republic|president|prime|minister|chancellor|occupied|front line|approximate|borders|more|others|percentage|locking|domain)\b/i;
const NOMBRES_PROPIOS = [/Natural Earth/g, /historical-basemaps/g, /DeepStateMap/g, /Wikimedia Commons/g, /Wikidata/g, /OpenStreetMap/g,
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
const tarjeta = (qid, cargo, anios, pais, en, desde, conIngles) => {
  const p = persona(qid);
  return {id: `per-${qid}`, tipo: 'personaje', nombre: p.nombre, persona: p.nombre, ...(conIngles ? {personaEn: p.nombre_en} : {}),
    cargo, anios, pais, en, qid, lado: 'auto', desde, hasta: null, fundido: 0.4, oculto: false};
};
// Tres líderes de 1945: uno con el nombre inglés guardado (tarjeta nueva) y dos sin él (tarjetas antiguas: el render lo
// busca en el catálogo por su Q-id). Stalin lleva el crédito «Foto de Iósif Stalin: …» en la fuente (como al añadirlo).
const personajes = (idioma) => ({...structuredClone(base), id: 'prueba-personajes', nombre: 'Personajes', duracion: 6,
  camara: [{id: 'k0', t: 0, centro: [14, 47], zoom: 2.2, rumbo: 0, inclinacion: 20, curva: 'lineal', vuelo: false}],
  fuente: 'Natural Earth · Foto de Iósif Stalin: autor en Wikimedia Commons (Public domain), Wikimedia Commons',
  opciones: {...base.opciones, idioma},
  elementos: [
    tarjeta('Q855', 'Secretario general del PCUS', '1922–1952', 'RUS', [37.614, 55.754], 0.2, false),
    tarjeta('Q8016', 'primer ministro del Reino Unido', '1940–1945 y 1951–1955', 'GBR', [-0.119, 51.502], 0.4, false),
    tarjeta('Q11613', 'presidente de los Estados Unidos', 'desde 1945', 'USA', [-20, 45], 0.6, true),
    {id: 'tit', tipo: 'titulo', nombre: 'Título', texto: idioma === 'en' ? 'Yalta, 1945' : 'Yalta, 1945',
      subtitulo: idioma === 'en' ? 'Three leaders divide Europe' : 'Tres líderes se reparten Europa', posicion: 'abajo',
      desde: 0, hasta: null, fundido: 0.4, oculto: false},
  ]});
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
for (const f of readdirSync('public/escenarios').filter((x) => x.endsWith('.16x9.json')).sort()) {
  const p = JSON.parse(readFileSync(`public/escenarios/${f}`, 'utf8'));
  const tiempos = [0.3, 0.7].map((k) => +(p.duracion * k).toFixed(2));
  casos.push({nombre: f.replace('.16x9.json', ''), es: {...p, opciones: {...p.opciones, idioma: 'es'}}, en: proyectoEnIngles(p, tabla), tiempos});
}
casos.push({nombre: 'personajes (1945)', es: personajes('es'), en: personajes('en'), tiempos: [2.5], foto: true});
casos.push({nombre: 'época 117 (Roma)', es: epocas('es', 117, [16, 42], 3.4), en: epocas('en', 117, [16, 42], 3.4), tiempos: [1.5]});
casos.push({nombre: 'época 1914 (imperios)', es: epocas('es', 1914, [24, 46], 3.3), en: epocas('en', 1914, [24, 46], 3.3), tiempos: [1.5]});

// SOLO=texto: solo los casos cuyo nombre lo contiene (para repetir uno sin esperar los 21).
if (process.env.SOLO) casos.splice(0, casos.length, ...casos.filter((c) => c.nombre.includes(process.env.SOLO)));
try {
  for (let i = 0; i < 60; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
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
          if (c) w.__mapa.push({capa: l.id, texto: String(f.properties[c])});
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
      const {textos, mapa} = await pag.evaluate(() => { window.__grabar = false; return {textos: window.__textos, mapa: window.__mapa}; });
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
        const esperado = idioma === 'en'
          ? ['JOSEPH STALIN', 'General Secretary of the CPSU', 'WINSTON CHURCHILL', 'Prime Minister of the United Kingdom', '1940–1945 and 1951–1955',
            'HARRY S. TRUMAN', 'President of the United States', 'since 1945']
          : ['IÓSIF STALIN', 'Secretario general del PCUS', 'WINSTON CHURCHILL', 'Primer ministro del Reino Unido', '1940–1945 y 1951–1955',
            'HARRY S. TRUMAN', 'Presidente de los Estados Unidos', 'desde 1945'];
        for (const x of esperado) if (!vistos.includes(x)) fallos.push(`${c.nombre} ${idioma.toUpperCase()}: falta «${x}» en la tarjeta`);
        const credito = vistos.find((x) => /stalin/i.test(x) && /(foto|photo)/i.test(x)) ?? '';
        if (idioma === 'en' && !/Photo of Joseph Stalin/i.test(credito)) fallos.push(`personajes EN: crédito de la foto sin traducir → «${credito}»`);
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
