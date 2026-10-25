// Interfaz en inglés (encargo F, parte 1; src/i18n.ts). Con clics reales a 1280 y 1920 px: pulsa «EN» (en la barra o
// dentro de «⋯ Más»), comprueba que en la barra superior y en el menú «⋯ Más» (abierto) no queda ningún texto visible,
// «title», «placeholder» ni «aria-label» en español; que el idioma sigue tras recargar (localStorage) y que «ES» devuelve
// los textos originales sin recargar. Uso: node scripts/prueba-idioma.mjs [puerto]   (necesita `npm run build` antes)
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
  await nav.close();
  if (fallos.length) { console.log('FALLOS:\n- ' + fallos.join('\n- ')); fin(1); }
  console.log('Interfaz en inglés: barra y menú «⋯ Más» sin textos en español; idioma recordado y reversible.');
  fin(0);
} catch (e) {
  console.error(e);
  fin(1);
}
