// Interfaz en inglés (encargo F, parte 1; src/i18n.ts). Con clics reales a 1280 y 1920 px: pulsa «EN» (en la barra o
// dentro de «⋯ Más»), comprueba que en la barra superior y en el menú «⋯ Más» (abierto) no queda ningún texto visible,
// «title», «placeholder» ni «aria-label» en español; que el idioma sigue tras recargar (localStorage) y que «ES» devuelve
// los textos originales sin recargar. Parte 2: con «EN», las plantillas y sugerencias del chat salen en inglés, las
// tarjetas de la galería con título y tesis en inglés, un escenario se abre como proyecto en inglés (opciones.idioma
// 'en' y sus títulos en inglés) y el inspector de cada uno de sus elementos no deja textos en español (salvo los nombres
// del catálogo 3D y las descripciones de capas, que son datos). Uso: node scripts/prueba-idioma.mjs [puerto]
// (necesita `npm run build` antes)
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5798);
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
// Español: letras propias o palabras que no existen en inglés. Nombres propios de la marca quedan fuera.
const ESPAÑOL = /[áéíóúñ¿¡]|\b(de|del|la|las|el|los|con|para|por|que|sin|una?|y|en|más|nuevo|abrir|guardar|trabajos|capturar|borrador|exportar|vídeo|época|hoy|zona|segura|horizontal|formato|cuadrado)\b/i;
try {
  for (let i = 0; i < 60; i++) {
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
    if (!en.includes('Save') || !en.includes('Export video')) fallos.push(`${ancho}px: faltan «Save» o «Export video» en inglés`);
    await abrir();
    const tras = await textos();
    if (!tras.includes('Save')) fallos.push(`${ancho}px: el inglés no sigue tras recargar (localStorage)`);
    await pulsar('#b-idioma');
    const vuelta = await textos();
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
    const plantillasEs = plantillas.filter(([t, v]) => ESPAÑOL.test(t.replace(/\b[A-Z]\b/g, '')) || // X, Y, Z: huecos de la plantilla
      /\b(de|del|la|las|el|los|con|para|por|que|sin|una?|y)\b/.test(v.replace(/[«(][^»)]*[»)]/g, '').replace(/Bab el-Mandeb/g, '')));
    if (plantillasEs.length) fallos.push(`parte 2: plantillas en español → ${plantillasEs.slice(0, 3).map(([t]) => t).join(' | ')}`);
    await pag.click('#pest-claude');
    await pag.waitForTimeout(300);
    await pag.$eval('.chat-sugerencias button[data-texto-en]', (b) => b.click());
    const pedido = await pag.$eval('#chat-texto', (t) => t.value);
    if (!/^Taiwan reel/.test(pedido)) fallos.push(`parte 2: la sugerencia del chat no rellena el pedido en inglés («${pedido.slice(0, 40)}»)`);
    // Escenario de la galería abierto en inglés, e inspector de cada elemento.
    // Dos escenarios con elementos distintos: 01 (mundo 2026: capas, rutas, fichas) y 03 (China contra EE. UU.: gráfico).
    let n = 0;
    const inspector = new Set();
    for (const indice of [0, 2]) {
      await pag.click('[data-vista=escenarios]');
      await pag.waitForTimeout(500);
      await pag.$$('.gal-tarjeta .gal-mini').then((m) => m[indice].click());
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
  await nav.close();
  if (fallos.length) { console.log('FALLOS:\n- ' + fallos.join('\n- ')); fin(1); }
  console.log('Interfaz en inglés: barra y menú «⋯ Más» sin textos en español; idioma recordado y reversible; chat, galería, escenario e inspector en inglés.');
  fin(0);
} catch (e) {
  console.error(e);
  fin(1);
}
