// Interfaz en inglés (encargo F, parte 1; src/i18n.ts). Con clics reales a 1280 y 1920 px: pulsa «EN» (en la barra o
// dentro de «⋯ Más»), comprueba que en la barra superior y en el menú «⋯ Más» (abierto) no queda ningún texto visible,
// «title», «placeholder» ni «aria-label» en español; que el idioma sigue tras recargar (localStorage) y que «ES» devuelve
// los textos originales sin recargar. Parte 2: con «EN», las plantillas y sugerencias del chat salen en inglés, las
// tarjetas de la galería con título y tesis en inglés, un escenario se abre como proyecto en inglés (opciones.idioma
// 'en' y sus títulos en inglés) y el inspector de cada uno de sus elementos no deja textos en español (salvo los nombres
// del catálogo 3D y las descripciones de capas, que son datos). Parte 3: con «EN», el desplegable de modelos 3D (grupos,
// nombres, ciudades) y la ficha de una pieza salen en inglés, la búsqueda encuentra por el nombre inglés y «ES» lo
// devuelve al español sin recargar. Uso: node scripts/prueba-idioma.mjs [puerto]
// (necesita `npm run build` antes)
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {ESPAÑOL} from './espanol.mjs';
import {limpiarPropios} from './firmas-idioma.mjs';

const PUERTO = Number(process.argv[2] ?? 5798);
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const fallos = [];
  for (const ancho of [1280, 1920]) {
    const ctx = await nav.newContext({viewport: {width: ancho, height: 900}});
    const pag = await ctx.newPage();
    pag.setDefaultTimeout(180000); // máquina cargada (varias pruebas a la vez, sin tarjeta gráfica)
    await pag.routeWebSocket(/.*/, () => {});
    const abrir = async () => {
      await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
      await pag.click('[data-vista=editor]');
      await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
      await pag.waitForTimeout(1500);
    };
    const pulsar = async (sel) => {
      if (await pag.$eval(sel, (e) => !!e.closest('#menu-mas'))) await pag.click('#b-mas');
      await pag.waitForTimeout(200);
      const b = await pag.$(sel);
      const r = await b.boundingBox();
      await pag.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
      await pag.mouse.down(); await pag.waitForTimeout(150); await pag.mouse.up();
      await pag.waitForTimeout(400);
    };
    // Todos los textos de la barra y del menú «⋯ Más» (abierto si existe): nodos de texto, opciones y atributos.
    const textos = () => pag.evaluate(async () => {
      const mas = document.getElementById('b-mas');
      if (mas && !mas.hidden) { mas.click(); await new Promise((r) => setTimeout(r, 200)); }
      const out = [];
      for (const raiz of document.querySelectorAll('.barra, #menu-mas')) {
        const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = w.nextNode())) { const t = n.nodeValue.trim(); if (t && !n.parentElement.closest('#nombre')) out.push(t); }
        for (const e of [raiz, ...raiz.querySelectorAll('*')]) for (const a of ['title', 'placeholder', 'aria-label']) { const v = e.getAttribute(a); if (v) out.push(v); }
      }
      document.getElementById('menu-mas').hidden = true;
      return out;
    });
    await abrir();
    const antes = await textos();
    if (!antes.includes('Guardar')) fallos.push(`${ancho}px: la barra no empieza en español`);
    await pulsar('#b-idioma');
    const en = await textos();
    const malos = [...new Set(en.filter((t) => ESPAÑOL.test(t)))];
    if (malos.length) fallos.push(`${ancho}px: textos en español con la interfaz en inglés → ${malos.map((m) => `«${m.slice(0, 80)}»`).join(', ')}`);
    // Pastilla del render (tooltip del control de calidad y de la tarjeta gráfica): con todos los avisos posibles.
    const textosRender = () => pag.evaluate(() => {
      const {textoCalidad, textoTarjeta} = window.eeTextosRender;
      const c = {saltos: [{t: 3.2}, {t: 7.5}], hervor: {mediana: 0.4, p90: 1.2}, reflejo: [{t: 4.1, r: 0.9, eje: 1}]};
      return [textoCalidad(c), textoCalidad({saltos: []}), textoTarjeta({tarjeta: 'ANGLE (X)', gpu: false, codificador: 'hardware'}),
        textoTarjeta({tarjeta: 'X', gpu: true})];
    });
    const renderEn = await textosRender();
    const renderMalos = renderEn.filter((t) => ESPAÑOL.test(t) || /calidad|salto|tarjeta|reflejo/i.test(t));
    if (renderMalos.length) fallos.push(`${ancho}px: pastilla de render en español con «EN» → ${renderMalos.map((m) => `«${m.slice(0, 80)}»`).join(', ')}`);
    if (!en.includes('Save') || !en.includes('Export video')) fallos.push(`${ancho}px: faltan «Save» o «Export video» en inglés`);
    await abrir();
    const tras = await textos();
    if (!tras.includes('Save')) fallos.push(`${ancho}px: el inglés no sigue tras recargar (localStorage)`);
    await pulsar('#b-idioma');
    const vuelta = await textos();
    if (!(await textosRender())[0].startsWith('Control de calidad')) fallos.push(`${ancho}px: «ES» no devuelve la pastilla de render al español`);
    if (!vuelta.includes('Guardar') || vuelta.includes('Save')) fallos.push(`${ancho}px: «ES» no devuelve los textos en español`);
    console.log(`${ancho}px: ${en.length} textos en inglés revisados, ${malos.length} en español`);
    await ctx.close();
  }
  // ── Parte 2: chat, galería, escenario e inspector en inglés ───────────────────────────────────
  {
    const ctx = await nav.newContext({viewport: {width: 1600, height: 1000}});
    await ctx.addInitScript(() => { try { localStorage.setItem('electric-eye:idioma', 'en'); } catch { /* */ } });
    const pag = await ctx.newPage();
    pag.setDefaultTimeout(180000); // máquina cargada (varias pruebas a la vez, sin tarjeta gráfica)
    await pag.routeWebSocket(/.*/, () => {});
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.waitForSelector('.gal-tarjeta h3', {timeout: 120000});
    await pag.waitForTimeout(800);
    if ((await pag.evaluate(() => document.documentElement.lang)) !== 'en') fallos.push('parte 2: la página no arrancó en inglés');
    // Galería: título y tesis en inglés.
    const tarjetas = await pag.$$eval('.gal-tarjeta', (xs) => xs.map((x) => `${x.querySelector('h3')?.textContent} · ${x.querySelector('.gal-tesis')?.textContent}`));
    const tarjetasEs = tarjetas.filter((t) => ESPAÑOL.test(t));
    if (!tarjetas.some((t) => t.startsWith('The world in 2026'))) fallos.push('parte 2: la galería no muestra «The world in 2026»');
    if (tarjetasEs.length) fallos.push(`parte 2: tarjetas de la galería en español → ${tarjetasEs.slice(0, 3).join(' | ')}`);
    // Chat: plantillas y sugerencias en inglés.
    await pag.click('[data-vista=editor]');
    await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
    await pag.waitForTimeout(1500);
    const plantillas = await pag.$$eval('#chat-plantillas option', (os) => os.slice(1).map((o) => [o.textContent, o.value]));
    if (!plantillas.some(([t]) => t === 'Attack by X on Y · 16:9')) fallos.push('parte 2: el desplegable de plantillas no está en inglés');
    // En el pedido, solo palabras (los nombres propios llevan tildes: Cúcuta, Lwów, Brasília; «Bab el-Mandeb» es un nombre).
    const plantillasEs = plantillas.filter(([t, v]) => ESPAÑOL.test(limpiarPropios(t).replace(/\b[A-Z]\b/g, '')) /* topónimos con tilde (Necoclí): firmas-idioma.mjs */ || // X, Y, Z: huecos de la plantilla
      /\b(de|del|la|las|el|los|con|para|por|que|sin|una?|y)\b/.test(v.replace(/[«(][^»)]*[»)]/g, '').replace(/Bab el-Mandeb/g, '')));
    if (plantillasEs.length) fallos.push(`parte 2: plantillas en español → ${plantillasEs.slice(0, 3).map(([t]) => t).join(' | ')}`);
    await pag.click('#pest-claude');
    await pag.waitForTimeout(300);
    await pag.$eval('.chat-sugerencias button[data-texto-en]', (b) => b.click());
    const pedido = await pag.$eval('#chat-texto', (t) => t.value);
    if (!/^15-second reel in 9:16 about Taiwan/.test(pedido)) fallos.push(`parte 2: la sugerencia del chat no rellena el pedido en inglés («${pedido.slice(0, 40)}»)`);
    // Escenario de la galería abierto en inglés, e inspector de cada elemento.
    // Dos escenarios con elementos distintos: 01 (mundo 2026: capas, rutas, fichas) y 03 (China contra EE. UU.: gráfico).
    let n = 0;
    const inspector = new Set();
    for (const indice of [0, 2]) {
      await pag.click('[data-vista=escenarios]');
      await pag.waitForTimeout(500);
      // La tarjeta abre su ficha (galería temática); «Open in the editor» lo carga.
      await pag.click(`.gal-tarjeta[data-id="${indice === 0 ? 'mundo-2026' : 'china-vs-eeuu'}"]`);
      await pag.click('.gal-detalle [data-accion=abrir]');
      await pag.waitForTimeout(4000);
      const pr = await pag.evaluate(() => window.eeProyecto());
      if (pr.opciones.idioma !== 'en') fallos.push(`parte 2: el escenario ${indice + 1} abierto en inglés no tiene opciones.idioma «en»`);
      const titulos = pr.elementos.filter((e) => e.tipo === 'titulo').flatMap((e) => [e.texto, e.subtitulo].filter(Boolean));
      const titulosEs = titulos.filter((t) => ESPAÑOL.test(t.replace(/Bab el-Mandeb/g, ''))); // nombre propio
      if (!titulos.length || titulosEs.length) fallos.push(`parte 2: títulos del escenario ${indice + 1} en español → ${titulosEs.join(' | ') || '(sin títulos)'}`);
      const k = await pag.$$eval('#lista li:not(.vacio)', (x) => x.length);
      n += k;
      for (let j = 0; j < k; j++) {
        await pag.$$eval('#lista li:not(.vacio)', (x, j) => x[j].click(), j);
        await pag.waitForTimeout(150);
        const ts = await pag.evaluate(() => {
          const out = [];
          const raiz = document.getElementById('inspector');
          const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
          let x;
          while ((x = w.nextNode())) {
            const v = x.nodeValue.trim();
            const sel = x.parentElement.closest('select');
            // Datos, no interfaz: nombres del catálogo 3D (desplegables largos) y descripciones de capas temáticas.
            if (!v || x.parentElement.closest('textarea,[data-no-traducir]') || (sel && sel.options.length > 40) || v.length > 220) continue;
            // Piezas del catálogo («Gepard 1A2 (antiaéreo autopropulsado) — DEU», «… — ARE — Dubái»): datos, parte 3.
            if (x.parentElement.closest('option') && / — [A-Z]{3}\b/.test(v)) continue;
            // Ficha de la pieza: el nombre es del catálogo; se revisa lo de después («· 155 × 20 × 45 m · origin USA…»).
            const ficha = v.match(/^.+? · ([\d.]+(?: × [\d.]+)* m.*)$/);
            out.push(ficha ? ficha[1] : v);
          }
          // El «title» de cada pieza del catálogo repite su nombre (datos, parte 3).
          for (const e of raiz.querySelectorAll('*:not(option)')) for (const a of ['title', 'placeholder', 'aria-label']) { const v = e.getAttribute(a); if (v && v.length <= 220) out.push(v); }
          return out;
        });
        for (const t of ts) if (ESPAÑOL.test(t)) inspector.add(t);
      }
    }
    if (inspector.size) fallos.push(`parte 2: inspector con textos en español → ${[...inspector].slice(0, 12).map((m) => `«${m.slice(0, 70)}»`).join(', ')}`);
    console.log(`parte 2: ${tarjetas.length} tarjetas, ${plantillas.length} plantillas, ${n} elementos de dos escenarios revisados en el inspector, ${inspector.size} textos en español`);
    await ctx.close();
  }
  // ── Parte 3: datos del catálogo en inglés (desplegable de modelos y ficha de una pieza) ──────────────
  {
    const ctx = await nav.newContext({viewport: {width: 1600, height: 1000}});
    await ctx.addInitScript(() => { try { localStorage.setItem('electric-eye:idioma', 'en'); } catch { /* */ } });
    const pag = await ctx.newPage();
    pag.setDefaultTimeout(180000);
    await pag.routeWebSocket(/.*/, () => {});
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.click('[data-vista=editor]');
    await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
    await pag.waitForTimeout(1500);
    // Herramienta «3D piece» y clic en el mapa: entra una pieza y el inspector enseña el selector de modelos.
    await pag.$$eval('#herramientas button', (bs) => bs.find((b) => b.textContent.includes('✈')).click());
    const m = await pag.$('#mapa').then((x) => x.boundingBox());
    await pag.mouse.click(m.x + m.width / 2, m.y + m.height / 2);
    await pag.waitForSelector('.lista-modelos', {timeout: 60000});
    // Español en datos: palabras del catálogo que tienen traducción (los nombres propios y topónimos pueden llevar tilde).
    const DATOS_ES = /\b(de|del|la|las|el|los|con|para|por|sin|y|misil|lanzador|carro|caza|buque|submarino|dron|helicóptero|fragata|corbeta|portaaviones|torre|puente|palacio|mezquita|catedral|monumento|clase|militar|monumentos|blindados|aviones|buques|defensa|genéricas)\b/i;
    const PROPIOS = /Álvaro de Bazán|Juan Carlos|Arc de Triomphe|Torre (Latinoamericana|Colpatria)|Gran Torre Santiago|Parque Central|Charles de Gaulle|Jet d'Eau|Cristo Rei|Ciudad de|Rio de Janeiro|São Paulo|Bab el-Mandeb|Al-Kadhimiya|Notre-Dame|Los Angeles|EL\/M/g;
    const lista = await pag.$$eval('.lista-modelos optgroup', (gs) => gs.map((g) => [g.label, ...[...g.querySelectorAll('option')].map((o) => `${o.textContent} | ${o.title}`)]).flat());
    const listaEs = [...new Set(lista.filter((t) => DATOS_ES.test(t.replace(PROPIOS, ''))))];
    if (lista.length < 600) fallos.push(`parte 3: el desplegable de modelos tiene ${lista.length} entradas`);
    if (!lista.includes('Military · Missiles') || !lista.some((t) => t.startsWith('Eiffel Tower — Paris'))) fallos.push('parte 3: el desplegable de modelos no está en inglés (grupo «Military · Missiles» o «Eiffel Tower — Paris»)');
    if (listaEs.length) fallos.push(`parte 3: desplegable de modelos con español → ${listaEs.slice(0, 8).map((x) => `«${x.slice(0, 80)}»`).join(', ')}`);
    // Ficha de una pieza: Leopard 2A7 y la Torre Eiffel.
    const ficha = async (clave) => {
      await pag.selectOption('.lista-modelos', clave);
      await pag.waitForTimeout(400);
      return pag.$eval('.selector-modelo .ayuda', (e) => e.textContent);
    };
    const leo = await ficha('leopard-2a7');
    if (!/^Leopard 2A7 \(main battle tank\) · Main battle tank from Germany; .*m \(length × width × height\)/.test(leo)) fallos.push(`parte 3: ficha del Leopard 2A7 en inglés → «${leo}»`);
    const eiffel = await ficha('torre-eiffel');
    if (!/^Eiffel Tower · Landmark in Paris \(France\), placed at its real location; [\d.]+ m tall\./.test(eiffel)) fallos.push(`parte 3: ficha de la Torre Eiffel en inglés → «${eiffel}»`);
    for (const t of [leo, eiffel]) if (DATOS_ES.test(t)) fallos.push(`parte 3: ficha con español → «${t}»`);
    // Búsqueda por nombre en inglés y vuelta a «ES» en caliente: la ficha y el desplegable pasan a español.
    await pag.fill('.selector-modelo input[type=search]', 'Iron Dome');
    await pag.waitForTimeout(300);
    const busca = await pag.$$eval('.lista-modelos option', (os) => os.map((o) => o.value));
    if (!busca.includes('cupula-lanzador') && !busca.some((v) => v.startsWith('cupula'))) fallos.push(`parte 3: buscar «Iron Dome» no encuentra la Cúpula de Hierro (${busca.slice(0, 4).join(', ')})`);
    await pag.click('#b-mas').catch(() => {});
    await pag.$eval('#b-idioma', (b) => b.click());
    await pag.waitForTimeout(600);
    const es = await pag.$eval('.selector-modelo .ayuda', (e) => e.textContent);
    if (!es.startsWith('Torre Eiffel')) fallos.push(`parte 3: con «ES» la ficha no vuelve al español → «${es}»`);
    console.log(`parte 3: ${lista.length} entradas del desplegable de modelos y 2 fichas revisadas, ${listaEs.length} en español`);
    await ctx.close();
  }
  await nav.close();
  if (fallos.length) { console.log('FALLOS:\n- ' + fallos.join('\n- ')); fin(1); }
  console.log('Interfaz en inglés: barra y menú «⋯ Más» sin textos en español; idioma recordado y reversible; chat, galería, escenario e inspector en inglés.');
  fin(0);
} catch (e) {
  console.error(e);
  fin(1);
}
