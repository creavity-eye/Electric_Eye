// Pestaña «Historia» y vídeos de batalla en inglés y en español (src/historia.ts, src/historia-en.ts, src/i18n.ts,
// src/textos-video.ts, public/escenarios/textos-en.json). Con clics reales:
// 1) Interfaz en inglés: la pestaña entera (textos, «title», «placeholder», «aria-label», opciones, una ficha de
//    personaje buscada) no deja nada en español; «ES» lo devuelve al español sin recargar y «EN» otra vez al inglés.
// 2) Las batallas de public/batallas/batallas.json en la pestaña (≥ 8, filtro por época y buscador) y «Abrir» de cada
//    una en inglés y en español: entra con opciones.idioma del idioma de la interfaz y SE VE (cabezal en el despliegue,
//    ≥ 4 piezas vivas, atlas cargado, cámara sobre el campo); si no, la prueba falla.
// 3) Las 8 batallas: lo que pinta el vídeo (render.html, window.eeFotos: cajas de texto del overlay y
//    rótulos del mapa, más todo fillText del lienzo) no tiene español en inglés ni inglés suelto en español.
// 4) Lugar (scripts/batallas-lugar.py): las 8 batallas, en 16:9 y 9:16, con QID de Wikidata, suelo real, ≥ 2 rótulos de
//    lugar, globo de situación y plano de situación (pin en el mapa del año a 5–9 s y la cámara que se acerca al campo);
//    y en el vídeo, el pin a 6,5 s y rótulos de lugar pintados por MapLibre en el campo. Falla si alguna no los tiene.
// En la puerta va la versión RÁPIDA y fija (≤ 8 min): 1), «Abrir» de Cannas, Hastings y Zama en EN y ES y el vídeo de
// Hastings (en inglés) y Zama (en español). La COMPLETA (las 8 × 2 y el vídeo de las 8, ~35 min) es `npm run prueba-historia-en-completa`
// (QA nocturno). Cierra Chromium y el servidor en SIGTERM/SIGINT.
// Uso: node scripts/prueba-historia-en.mjs [puerto] [--completa]   (necesita `npm run build` antes: sirve dist/ con vite preview)
import {spawn} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {ESPAÑOL} from './espanol.mjs';

const PUERTO = Number(process.argv[2] ?? 5799);
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
// Rápida (la de la puerta, ≤ 8 min): «Abrir» de 3 batallas fijas en EN y ES y el vídeo de 2. Completa (--completa,
// `npm run prueba-historia-en-completa`, QA nocturno, ~35 min): las 8 batallas abiertas y su vídeo en los dos idiomas.
const COMPLETA = process.argv.includes('--completa');
const ABRIR = COMPLETA ? null : ['cannas', 'hastings', 'zama'];
// Vídeo (lo más caro, ~4 min cada uno): Hastings en inglés y Zama en español; la completa, las 8 en los dos.
const VIDEO = COMPLETA ? null : {en: ['hastings'], es: ['zama']};
const seg = () => `${Math.round((Date.now() - T0) / 1000)} s`;
const T0 = Date.now();
// Inglés suelto en un vídeo en español (palabras que no existen en español).
const INGLES = /\b(the|of|and|from|on|with|field|battlefield|casualties|dead|hours|source|borders|era|legend|title|date|arrive|flees|defeated|approximate)\b/i;
// Nombres propios con letras acentuadas que son iguales en inglés (no son español).
// «NAPOLÉON»: la bandera del águila de 1804 (src/ejercitos-antiguos.ts, «Empereur Napoléon», en francés en los dos idiomas).
const PROPIOS = /Blücher|NAPOLÉON|de Gaulle/g;
const fallos = [];
let nav;
// La puerta corta por tiempo con SIGTERM: navegador y servidor se cierran igual.
for (const [sen, cod] of [['SIGTERM', 143], ['SIGINT', 130]]) process.on(sen, async () => { try { await nav?.close(); } catch {} fin(cod); });
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});

  const contexto = async (idioma) => {
    const ctx = await nav.newContext({viewport: {width: 1440, height: 900}});
    await ctx.addInitScript((i) => { try { localStorage.setItem('electric-eye:idioma', i); } catch { /* */ } }, idioma);
    const pag = await ctx.newPage();
    pag.setDefaultTimeout(180000);
    await pag.routeWebSocket(/.*/, () => {});
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
    return {ctx, pag};
  };
  const pulsar = async (pag, sel) => {
    await pag.$eval(sel, (b) => b.scrollIntoView({block: 'center'}));
    try { await pag.click(sel, {timeout: 4000}); } catch {
      // Si el primer intento ya pulsó (botón desactivado mientras carga, o vista cambiada), no se repite sobre un botón oculto.
      if (await pag.$eval(sel, (b) => b.disabled || !b.checkVisibility()).catch(() => true)) return;
      await pag.click(sel, {force: true});
    }
  };
  const cambiarIdioma = (pag) => pag.$eval('#b-idioma', (b) => b.click()).then(() => pag.waitForTimeout(600));
  // Todo lo visible de la pestaña: nodos de texto, «title», «placeholder», «aria-label» y opciones de los desplegables.
  // El nombre de cada personaje es la etiqueta de Wikidata (nombre propio): fuera.
  const textosPestana = (pag) => pag.evaluate(() => {
    const out = [];
    const raiz = document.getElementById('historia');
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) { const t = n.nodeValue.trim(); if (t && !n.parentElement.closest('.his-ficha b')) out.push(t); }
    const tab = document.querySelector(':not(body)[data-vista=historia]');
    for (const e of [tab, raiz, ...raiz.querySelectorAll('*')]) for (const a of ['title', 'placeholder', 'aria-label', 'alt']) { const v = e.getAttribute(a); if (v) out.push(v); }
    out.push(tab.textContent.trim());
    return out;
  });
  const abrirPestana = async (pag) => {
    await pulsar(pag, '[data-vista=historia]');
    await pag.waitForSelector('#historia:not([hidden]) #his-mapa', {timeout: 30000});
    await pag.waitForFunction(() => document.querySelector('#his-mapa')?.dataset.listo === '1', null, {timeout: 60000});
  };

  // ── 1) Pestaña en inglés, vuelta a español y otra vez inglés ─────────────────────────────────
  {
    const {ctx, pag} = await contexto('en');
    await abrirPestana(pag);
    await pag.fill('#his-buscar-personaje', 'Churchill');
    await pag.waitForSelector('.his-ficha .his-anadir', {timeout: 30000});
    // Un año antes de Cristo con instantánea distinta: etiqueta «216 BC → borders of 200 BC».
    await pag.fill('#his-anio', '-216');
    await pag.press('#his-anio', 'Enter');
    await pag.waitForFunction(() => document.querySelector('#his-mapa')?.dataset.pintado === '-200' && document.querySelector('#his-mapa')?.dataset.listo === '1', null, {timeout: 60000});
    await pag.waitForTimeout(300);
    const en = await textosPestana(pag);
    const malos = [...new Set(en.filter((t) => ESPAÑOL.test(t.replace(PROPIOS, ''))))];
    if (malos.length) fallos.push(`pestaña en inglés con español → ${malos.slice(0, 15).map((m) => `«${m.slice(0, 90)}»`).join(', ')}`);
    for (const debe of ['History', 'Battles', 'Cannae', 'Carthage vs Rome', 'France vs the Seventh Coalition', 'Add to project', 'Place arsenal', '216 BC → borders of 200 BC'])
      if (!en.some((t) => t.includes(debe))) fallos.push(`pestaña en inglés: falta «${debe}»`);
    if (!en.some((t) => /^Prime Minister of the United Kingdom · .*\band\b/.test(t))) fallos.push(`pestaña en inglés: la ficha de Churchill no da el cargo en inglés (${en.filter((t) => / · /.test(t)).slice(0, 3).join(' | ')})`);
    if (!(await pag.$$eval('#his-arsenal-pais option', (os) => os.map((o) => o.textContent))).includes('France (FRA)')) fallos.push('pestaña en inglés: el desplegable de arsenal no dice «France (FRA)»');
    console.log(`1) pestaña en inglés: ${en.length} textos revisados, ${malos.length} en español`);
    await cambiarIdioma(pag);
    const es = await textosPestana(pag);
    for (const debe of ['Historia', 'Batallas', 'Cannas', 'Cartago contra Roma', 'Añadir al proyecto', 'Colocar arsenal', '216 a. C. → fronteras de 200 a. C.'])
      if (!es.some((t) => t.includes(debe))) fallos.push(`«ES» no devuelve la pestaña al español: falta «${debe}»`);
    const sueltos = [...new Set(es.filter((t) => /\b(Battles|Add to project|Place arsenal|Prime Minister|Carthage|borders of)\b/.test(t)))];
    if (sueltos.length) fallos.push(`«ES»: quedan textos en inglés → ${sueltos.slice(0, 8).join(' | ')}`);
    await cambiarIdioma(pag);
    const en2 = await textosPestana(pag);
    const malos2 = [...new Set(en2.filter((t) => ESPAÑOL.test(t.replace(PROPIOS, ''))))];
    if (malos2.length) fallos.push(`«EN» otra vez: español → ${malos2.slice(0, 8).join(' | ')}`);
    console.log(`1) «ES» y vuelta a «EN»: ${es.length} y ${en2.length} textos · ${seg()}`);
    await ctx.close();
  }

  // ── 4a) Lugar de las 8 batallas en sus proyectos revisados (sin navegador: lo que abre «Abrir») ─────────────
  {
    const todas = JSON.parse(readFileSync('public/batallas/batallas.json', 'utf8')).batallas;
    for (const b of todas) {
      const L = b.lugar;
      if (!/^Q\d+$/.test(L?.qid ?? '')) fallos.push(`${b.id}: sin QID de Wikidata en lugar.qid`);
      if (['gaugamela', 'zama'].includes(b.id) && !L?.aproximada) fallos.push(`${b.id}: sitio incierto sin «aproximada»`);
      if (!L?.suelo?.img || !existsSync(`public/${L.suelo.img}`)) fallos.push(`${b.id}: sin imagen de suelo real`);
      for (const f of ['16x9', '9x16']) {
        const ruta = `scripts/plantillas/proyectos/${b.proyecto ?? `batalla-historica-${b.id}`}.${f}.json`;
        if (!existsSync(ruta)) { fallos.push(`${b.id} ${f}: falta el proyecto`); continue; }
        const p = JSON.parse(readFileSync(ruta, 'utf8'));
        const donde = `${b.id} ${f}`;
        const rot = p.elementos.filter((e) => e.tipo === 'texto' && e.lugar && e.desde >= 9);
        if (rot.length < 2) fallos.push(`${donde}: ${rot.length} rótulos de lugar (≥ 2: ríos, costa, pueblos, colinas)`);
        if (!p.opciones?.suelo?.img) fallos.push(`${donde}: sin opciones.suelo (suelo real)`);
        if (!p.elementos.some((e) => e.tipo === 'situacion')) fallos.push(`${donde}: sin globo de situación`);
        const pin = p.elementos.find((e) => e.tipo === 'pin' && e.estilo !== 'ficha' && e.desde >= 5 && e.desde < 9);
        if (!pin || Math.hypot(pin.en[0] - b.campo[0], pin.en[1] - b.campo[1]) > 0.05) fallos.push(`${donde}: el plano de situación no marca el campo con un pin`);
        const k5 = p.camara.find((k) => k.t === 5), kFin = p.camara.filter((k) => k.t > 5 && k.t < 9).sort((a, c) => c.t - a.t)[0];
        if (!k5 || k5.zoom > 6.6) fallos.push(`${donde}: el plano de situación (5 s) no es un mapa de contexto (zoom ${k5?.zoom})`);
        // En 16:9 la cámara se acerca al campo antes del corte; en el reel (un movimiento por plano, §7.5) el acercamiento es el corte.
        if (f === '16x9' && (!kFin || kFin.zoom < 9.5 || Math.hypot(kFin.centro[0] - b.campo[0], kFin.centro[1] - b.campo[1]) > 0.05)) fallos.push(`${donde}: la cámara no se acerca al campo antes de los 9 s`);
        if (L?.aproximada && !(p.elementos.some((e) => e.texto === 'Ubicación aproximada') && /ubicación aproximada/.test(p.fuente))) fallos.push(`${donde}: sitio incierto sin «Ubicación aproximada» en pantalla y créditos`);
      }
    }
    // Inglés de todo lo que añade el lugar: cada rótulo (su «en» de batallas.json o la tabla), «Ubicación aproximada» y la
    // línea de fuente nueva, en public/escenarios/textos-en.json; ningún texto de lugar sin inglés.
    const tabla = JSON.parse(readFileSync('public/escenarios/textos-en.json', 'utf8'));
    for (const b of todas) for (const f of ['16x9', '9x16']) {
      const ruta = `scripts/plantillas/proyectos/${b.proyecto ?? `batalla-historica-${b.id}`}.${f}.json`;
      if (!existsSync(ruta)) continue;
      const p = JSON.parse(readFileSync(ruta, 'utf8'));
      for (const e of p.elementos.filter((x) => x.tipo === 'texto' && x.lugar)) {
        const r = (b.lugar?.rotulos ?? []).find((q) => q.es === e.texto);
        const en = tabla[e.texto] ?? (r && r.en === r.es ? r.es : undefined);
        if (!en) fallos.push(`${b.id} ${f}: «${e.texto}» sin inglés en textos-en.json`);
        // Topónimo igual en los dos idiomas (La Belle Alliance, El Ayaida): no se mira con el detector de español.
        else if (en !== e.texto && ESPAÑOL.test(en)) fallos.push(`${b.id} ${f}: el inglés de «${e.texto}» lleva español («${en}»)`);
      }
      if (!tabla[p.fuente]) fallos.push(`${b.id} ${f}: la línea de fuente no tiene inglés en textos-en.json`);
    }
    console.log(`4a) lugar de ${todas.length} batallas × 2 formatos revisado · ${seg()}`);
  }

  // ── 2) «Abrir» enseña la batalla (las 8, EN y ES) y 3) el vídeo de tres de ellas, sin el otro idioma ─────────
  const datos = JSON.parse(readFileSync('public/batallas/batallas.json', 'utf8')).batallas;
  for (const idioma of ['en', 'es']) {
    const {ctx, pag} = await contexto(idioma);
    await abrirPestana(pag);
    const n = await pag.$$eval('.his-batalla', (xs) => xs.length);
    if (n < 8) fallos.push(`${idioma}: la pestaña muestra ${n} batallas (esperadas ≥ 8)`);
    // Filtro por época y buscador.
    await pulsar(pag, '[data-periodo=medieval]');
    const medievales = await pag.$$eval('.his-batalla', (xs) => xs.map((x) => x.dataset.batalla).sort().join(','));
    if (medievales !== 'azincourt,hastings') fallos.push(`${idioma}: filtro «Edad Media» → ${medievales}`);
    await pulsar(pag, '[data-periodo=""]');
    await pag.fill('#his-buscar-batalla', idioma === 'en' ? 'carthage' : 'cartago');
    const busca = await pag.$$eval('.his-batalla', (xs) => xs.map((x) => x.dataset.batalla).sort().join(','));
    if (busca !== 'cannas,zama') fallos.push(`${idioma}: buscar «cartago/carthage» → ${busca}`);
    await pag.fill('#his-buscar-batalla', '');
    const render = await ctx.newPage();
    // Todo texto pintado en un lienzo 2D (overlay, rótulos, leyenda, créditos), además de las cajas del motor.
    await render.addInitScript(() => {
      window.__pintados = new Set();
      for (const C of [CanvasRenderingContext2D, typeof OffscreenCanvasRenderingContext2D === 'undefined' ? null : OffscreenCanvasRenderingContext2D]) {
        if (!C) continue;
        for (const m of ['fillText', 'strokeText']) {
          const orig = C.prototype[m];
          C.prototype[m] = function (t, ...r) { if (typeof t === 'string' && t.trim().length > 1) window.__pintados.add(t.trim()); return orig.call(this, t, ...r); };
        }
      }
    });
    // Lugar (4b): rótulos de lugar que MapLibre pinta de verdad y el pin del plano de situación, por fotograma.
    await render.addInitScript(() => {
      window.__lugar = [];
      window.eeMapaFotograma = (m, t) => {
        const f = m.queryRenderedFeatures({layers: ['mm-textos']}).filter((x) => x.properties.lugar).map((x) => x.properties.texto);
        const pins = m.getLayer('mm-pins-punto') ? m.queryRenderedFeatures({layers: ['mm-pins-punto']}).length : -1;
        window.__lugar.push({t, rotulos: [...new Set(f)], pins, suelo: Boolean(m.getLayer('suelo-real'))});
      };
    });
    await render.routeWebSocket(/.*/, () => {});
    await render.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
    await render.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});
    for (const b of datos.filter((x) => !ABRIR || ABRIR.includes(x.id))) {
      const formato = b.id === 'waterloo' || b.id === 'zama' ? '9x16' : '16x9';
      const nombre = (idioma === 'en' ? b.ficha.en : b.ficha.es).nombre;
      const donde = `${b.id} ${formato} (${idioma})`;
      if ((await pag.evaluate(() => document.body.dataset.vista)) !== 'historia') await pulsar(pag, '[data-vista=historia]');
      await pag.waitForSelector('#historia:not([hidden]) [data-abrir]', {timeout: 30000});
      if ((await pag.$eval(`[data-formato="${formato}"]`, (x) => x.getAttribute('aria-pressed'))) !== 'true') await pulsar(pag, `[data-formato="${formato}"]`);
      await pag.waitForSelector(`[data-formato="${formato}"][aria-pressed=true]`, {timeout: 10000});
      await pulsar(pag, `[data-abrir=${b.id}]`);
      const ok = await pag.waitForFunction((nm) => {
        const p = window.eeProyecto?.();
        return document.body.dataset.vista === 'editor' && p && p.nombre === nm;
      }, nombre, {timeout: 90000, polling: 250}).then(() => true, () => false);
      const p = await pag.evaluate(() => window.eeProyecto());
      if (!ok) { fallos.push(`${donde}: «Abrir» no cargó la batalla (proyecto «${p.nombre}», vista ${await pag.evaluate(() => document.body.dataset.vista)})`); continue; }
      if ((p.opciones?.idioma ?? 'es') !== idioma) fallos.push(`${donde}: opciones.idioma «${p.opciones?.idioma}»`);
      // Que se VEA: el cabezal en el despliegue, piezas vivas en ese segundo, el atlas cargado y la cámara sobre el campo.
      // Mismo criterio que vis.velo (también opacidad 0): con solo hidden/display la espera agotaba sus 90 s en cada batalla.
      await pag.waitForFunction(() => {
        const v = document.getElementById('cargando');
        return !v || v.hidden || getComputedStyle(v).display === 'none' || getComputedStyle(v).opacity === '0';
      }, null, {timeout: 90000}).catch(() => undefined);
      const vis = await pag.evaluate(() => {
        const {p, t, map} = window.mm;
        const vivos = p.elementos.filter((e) => !e.oculto && (e.desde ?? 0) <= t && (e.hasta == null || e.hasta > t));
        const c = map.getCenter();
        const velo = document.getElementById('cargando');
        return {t, piezas: vivos.filter((e) => e.tipo === 'modelo' || (e.tipo === 'pin' && e.icono)).length, centro: [c.lng, c.lat], zoom: map.getZoom(),
          velo: velo && !velo.hidden && getComputedStyle(velo).display !== 'none' && getComputedStyle(velo).opacity !== '0'};
      });
      if (Math.abs(vis.t - 11.5) > 0.05) fallos.push(`${donde}: el cabezal queda en ${vis.t} s, no en el despliegue (11,5 s)`);
      if (vis.piezas < 4) fallos.push(`${donde}: solo ${vis.piezas} piezas a la vista al abrir`);
      if (Math.hypot(vis.centro[0] - b.campo[0], vis.centro[1] - b.campo[1]) > 0.3 || vis.zoom < 10) fallos.push(`${donde}: la cámara no está sobre el campo (${vis.centro.map((x) => x.toFixed(3))}, zoom ${vis.zoom.toFixed(1)})`);
      if (vis.velo) fallos.push(`${donde}: el atlas sigue «Cargando…»`);
      // Vídeo: todas las batallas (antes solo Cannas, Gaugamela y Waterloo: «Normandos» salía en español en Hastings).
      if (VIDEO && !VIDEO[idioma].includes(b.id)) { console.log(`2) ${donde}: abierta y visible (${vis.piezas} piezas) · ${seg()}`); continue; }
      const tiempos = [1, 2.5, 6.5, 11.5, 16.5, 21.5, 25, 27];
      // Página de render nueva por batalla: con 16 vídeos seguidos se quedaba sin memoria y se cerraba.
      await render.reload({waitUntil: 'load'});
      await render.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});
      const res = await render.evaluate(async ([p, ts]) => {
        window.__pintados.clear();
        window.__lugar = [];
        const r = await window.eeFotos(p, 304, ts, false);
        return {cajas: r.flatMap((x) => (x.cajas ?? []).map((c) => c.texto)), pintados: [...window.__pintados], lugar: window.__lugar};
      }, [p, tiempos]);
      const textos = [...new Set([...res.cajas, ...res.pintados].map((t) => String(t).trim()).filter((t) => t.length > 1))];
      const malos = textos.filter((t) => (idioma === 'en' ? ESPAÑOL.test(t.replace(PROPIOS, '')) : INGLES.test(t.replace(PROPIOS, ''))));
      if (malos.length) fallos.push(`${donde}: vídeo con ${idioma === 'en' ? 'español' : 'inglés'} → ${malos.slice(0, 12).map((m) => `«${m.slice(0, 80)}»`).join(', ')}`);
      if (textos.length < 5) fallos.push(`${donde}: el vídeo solo pintó ${textos.length} textos`);
      // 4b) Lugar en el vídeo: rótulos de lugar pintados en el campo (11,5–21,5 s), en el idioma del vídeo, y suelo real.
      const enCampo = res.lugar.filter((x) => x.t >= 11 && x.t < 24);
      const rotulos = [...new Set(enCampo.flatMap((x) => x.rotulos))];
      if (!rotulos.length) fallos.push(`${donde}: el vídeo no pinta ningún rótulo de lugar en el campo`);
      if (!enCampo.every((x) => x.suelo)) fallos.push(`${donde}: el vídeo no tiene la capa de suelo real`);
      const situacion = res.lugar.find((x) => x.t === 6.5);
      if (!(situacion?.pins > 0)) fallos.push(`${donde}: sin pin del campo en el plano de situación (6,5 s)`);
      const iguales = new Set((b.lugar?.rotulos ?? []).filter((r) => r.es === r.en).map((r) => r.es)); // topónimos (La Belle Alliance)
      const malLugar = rotulos.filter((t) => !iguales.has(t) && (idioma === 'en' ? ESPAÑOL.test(t) : INGLES.test(t)));
      if (malLugar.length) fallos.push(`${donde}: rótulos de lugar en el otro idioma → ${malLugar.join(', ')}`);
      console.log(`3) ${donde}: abierta y visible (${vis.piezas} piezas); lugar: ${[...new Set(res.lugar.flatMap((x) => x.rotulos))].join(', ')}; vídeo: ${tiempos.length} fotogramas, ${textos.length} textos, ${malos.length} en ${idioma === 'en' ? 'español' : 'inglés'} · ${seg()}`);
    }
    await ctx.close();
  }
} catch (e) { fallos.push(String(e?.stack ?? e)); }
try { await nav?.close(); } catch {}
console.log(fallos.length ? `FALLOS:\n- ${fallos.join('\n- ')}` : `Historia en inglés y en español: pestaña sin español en «EN» y reversible; ${COMPLETA ? 'las 8 batallas' : 'Cannas, Hastings y Zama'} se abren y se ven en los dos idiomas; ${COMPLETA ? 'las 8 con el vídeo entero en inglés, y en español sin inglés suelto' : 'vídeo de Hastings entero en inglés y de Zama en español sin inglés suelto'}`);
console.log(`${COMPLETA ? 'completa' : 'rápida'}: ${Math.round((Date.now() - T0) / 1000)} s`);
fin(fallos.length ? 1 : 0);
