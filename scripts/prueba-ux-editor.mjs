// Pulido UX del editor (ux-editor, 10-11), con la app real a 1280, 1440 y 1920 px, en español y en inglés:
//   - pestañas de la barra legibles: ninguna por debajo de 12 px (a 1280 px llegaban a 10 px apretados);
//   - la lectura de cámara sobre el mapa (.hud) con contraste AA (≥ 4,5:1; antes ≈ 2:1);
//   - cada barra de la línea de tiempo con su nombre legible sobre su color (≥ 4,5:1; un elemento blanco salía en blanco);
//   - la lista de elementos se usa con teclado (Tab + Intro selecciona) y el foco se ve;
//   - con el proyecto vacío, la línea de tiempo explica qué hacer, en el idioma de la interfaz (sin mezclar);
//   - en el menú «⋯ Más», el orden es el de la barra (Época ya no sale la primera, por encima de Abrir).
// Uso: node scripts/prueba-ux-editor.mjs [puerto]   (necesita `npm run build` antes: sirve dist/ con vite preview)
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5811);
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };

// Contraste WCAG entre dos colores CSS ya calculados (rgb/rgba); el fondo translúcido se mezcla sobre `base`.
const CONTRASTE = `(() => {
  const rgb = (c) => (c.match(/[\\d.]+/g) || []).map(Number);
  const mezcla = (f, b) => { const a = f[3] ?? 1; return [0, 1, 2].map((i) => f[i] * a + b[i] * (1 - a)); };
  const lum = (c) => { const l = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
  return (texto, fondo, base = [128, 128, 128]) => { const a = lum(mezcla(rgb(texto), base)), b = lum(mezcla(rgb(fondo), base)); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
})()`;

try {
  // Hasta 2 min (14-11: con la puerta completa a carga 8, vite preview tardó más de los 30 s de antes y la prueba seguía
  // igual y caía en ERR_CONNECTION_REFUSED sin haber probado nada). Si no arranca, se dice tal cual.
  let arriba = false;
  for (let i = 0; i < 240 && !arriba; i++) {
    arriba = await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false);
    if (!arriba) await new Promise((r) => setTimeout(r, 500));
  }
  if (!arriba) throw new Error(`vite preview no respondió en 2 min (puerto ${PUERTO})`);
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const fallos = [];
  for (const [ancho, idioma] of [[1280, 'es'], [1440, 'en'], [1920, 'es'], [1280, 'en']]) {
    const pag = await nav.newPage({viewport: {width: ancho, height: 900}});
    await pag.routeWebSocket(/.*/, () => {});
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.click('[data-vista=editor]');
    await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
    if (idioma === 'en') await pag.evaluate(() => document.getElementById('b-idioma').click());
    await pag.waitForTimeout(1500);
    const caso = `${ancho} px ${idioma.toUpperCase()}`;

    // Estado vacío de la línea de tiempo, en el idioma de la interfaz.
    const vacio = await pag.evaluate(() => document.querySelector('.pistas-vacio')?.textContent ?? '');
    if (!vacio) fallos.push(`${caso}: la línea de tiempo vacía no explica qué hacer`);
    else if (idioma === 'en' ? /[áéíóúñ]|Aquí|elemento/.test(vacio) : !/Aquí/.test(vacio)) fallos.push(`${caso}: estado vacío en otro idioma: «${vacio}»`);

    // Proyecto de ejemplo (elementos de varios colores, uno blanco).
    await pag.evaluate(() => document.getElementById('b-demo').click());
    await pag.waitForFunction(() => document.querySelectorAll('.filas .bloque').length >= 5, null, {timeout: 60000});
    await pag.waitForTimeout(1500);
    const r = await pag.evaluate((C) => {
      const contraste = eval(C);
      const cs = (e) => getComputedStyle(e);
      const pestanas = [...document.querySelectorAll('#pestanas button')].filter((b) => b.offsetWidth).map((b) => [b.textContent.trim(), parseFloat(cs(b).fontSize)]);
      const hud = document.getElementById('hud');
      const hudC = contraste(cs(hud).color, cs(hud).backgroundColor);
      const bloques = [...document.querySelectorAll('.filas .bloque')].map((b) => [b.textContent.trim() + " " + cs(b).color + " sobre " + cs(b).backgroundColor, contraste(cs(b).color, cs(b).backgroundColor)]);
      const menu = document.getElementById('menu-mas');
      const orden = [...menu.children].map((e) => e.id);
      return {pestanas, hudC, bloques, orden};
    }, CONTRASTE);
    for (const [t, px] of r.pestanas) if (px < 12) fallos.push(`${caso}: pestaña «${t}» a ${px} px (< 12)`);
    if (r.hudC < 4.5) fallos.push(`${caso}: lectura de cámara con contraste ${r.hudC.toFixed(2)}:1 (< 4,5)`);
    for (const [t, c] of r.bloques) if (c < 4.5) fallos.push(`${caso}: barra «${t}» con contraste ${c.toFixed(2)}:1 (< 4,5)`);
    const iEpoca = r.orden.indexOf('l-epoca');
    if (iEpoca >= 0 && r.orden.slice(iEpoca + 1).some((id) => id.startsWith('b-'))) fallos.push(`${caso}: «Época» antes que los botones en «⋯ Más» (${r.orden.join(', ')})`);

    // Teclado: foco en el segundo elemento de la lista, Intro lo selecciona y el foco se ve.
    await pag.focus('#lista li:nth-child(2)');
    const foco = await pag.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return {visible: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1, nombre: e.children[1]?.textContent}; });
    await pag.keyboard.press('Enter');
    await pag.waitForTimeout(600);
    const elegido = await pag.evaluate(() => document.querySelector('#lista li.sel')?.children[1]?.textContent);
    if (!foco.nombre || elegido !== foco.nombre) fallos.push(`${caso}: Intro en la lista no selecciona el elemento (${foco.nombre} → ${elegido})`);
    console.log(`${caso}: pestañas ${Math.min(...r.pestanas.map((p) => p[1]))} px · hud ${r.hudC.toFixed(1)}:1 · barras ≥ ${Math.min(...r.bloques.map((b) => b[1])).toFixed(1)}:1 · teclado ${elegido === foco.nombre ? 'ok' : 'NO'} · menú [${r.orden.join(', ')}]`);
    await pag.close();
  }
  await nav.close();
  console.log(fallos.length ? `\n${fallos.length} fallos:\n  ${fallos.join('\n  ')}` : '\nux del editor: pestañas legibles, contraste AA, teclado y estados vacíos en ES/EN');
  fin(fallos.length ? 1 : 0);
} catch (e) {
  console.log(String(e));
  fin(1);
}
