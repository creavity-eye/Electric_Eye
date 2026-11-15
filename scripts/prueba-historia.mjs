// Pestaña «Historia» (src/historia.ts) con clics reales a 1280, 1440 y 1920 px: la pestaña se ve en la barra y se abre,
// el año cambia la vista previa de fronteras y «Usar en el proyecto» pone la época, «Abrir» carga Cannas en el editor,
// un personaje del catálogo y un arsenal entran en el proyecto (las piezas de época ya no se añaden sueltas desde aquí). Sin escribir en el chat.
// Uso: node scripts/prueba-historia.mjs [puerto] [captura.jpg]   (necesita `npm run build` antes: sirve dist/ con vite preview)
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {formacionEjercito, revisarFormacion, rumboHacia} from '../servidor/batallas.mjs';

const PUERTO = Number(process.argv[2] ?? 5798);
const CAPTURA = process.argv[3];
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
const fallos = [];
// Ejército por prompt («Roma con 3 legiones al oeste de Cannas y Cartago con caballería en los flancos»): la formación de
// ejercito_de_epoca no apila piezas y cada bando mira al otro. Autocomprobación: el detector SÍ marca un ejército apilado
// (lo que hacían los botones «Añadir» de la pestaña: todo al centro del mapa). La prueba completa por el conector y la
// hoja docs/img/ejercito-prompt.jpg: scripts/hoja-ejercito-prompt.mjs.
{
  const C = [16.1325, 41.306], roma = [C[0] - 0.03, C[1]], cartago = [C[0] + 0.03, C[1]];
  const r = formacionEjercito({centro: roma, rumbo: rumboHacia(roma, cartago), bando: 'Roma', unidades: [{modelo: 'cohorte-romana', cantidad: 3}]});
  const c = formacionEjercito({centro: cartago, rumbo: rumboHacia(cartago, roma), bando: 'Cartago', unidades: [{modelo: 'falange-hoplita', cantidad: 2},
    {modelo: 'caballeria-antigua', posicion: 'ala_izquierda'}, {modelo: 'caballeria-antigua', posicion: 'ala_derecha'}]});
  fallos.push(...revisarFormacion([...r, ...c], {Roma: cartago, Cartago: roma}).map((x) => `ejército por prompt: ${x}`));
  const lat = (e) => e.en[1];
  const cab = c.filter((e) => e.modelo === 'caballeria-antigua').map(lat), cen = c.filter((e) => e.modelo !== 'caballeria-antigua').map(lat);
  if (!(Math.min(...cab) < Math.min(...cen) && Math.max(...cab) > Math.max(...cen))) fallos.push('ejército por prompt: la caballería no está en los dos flancos');
  if (!revisarFormacion(r.map((e) => ({...e, en: C}))).some((x) => /apiladas/.test(x))) fallos.push('el detector no marca un ejército apilado');
}
let nav;
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const pag = await nav.newPage({viewport: {width: 1440, height: 900}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
  await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
  const proyecto = () => pag.evaluate(() => window.eeProyecto());
  // Clic real tras centrar el botón (la capa se desplaza sola). Con el mapa WebGL por software (swiftshader) detrás, la
  // comprobación de «estable» de Playwright a veces no termina: entonces clic en las mismas coordenadas, sin esa espera.
  const pulsar = async (sel) => {
    await pag.$eval(sel, (b) => b.scrollIntoView({block: 'center'}));
    try { await pag.click(sel, {timeout: 4000}); } catch {
      // El primer intento a veces SÍ pulsa (el «Abrir» de una batalla se desactiva y la vista pasa al editor mientras
      // Playwright aún espera): un segundo clic forzado caía sobre un botón oculto. Solo se repite si no hizo efecto.
      if (await pag.$eval(sel, (b) => b.disabled || !b.checkVisibility()).catch(() => true)) return;
      await pag.click(sel, {force: true});
    }
  };

  // La pestaña se ve entera en la barra a 1280/1440/1920 px.
  for (const w of [1280, 1440, 1920]) {
    await pag.setViewportSize({width: w, height: 900});
    const r = await pag.$eval('[data-vista=historia]', (b) => { const c = b.getBoundingClientRect(); return {x: c.x, r: c.right, w: innerWidth, vis: c.width > 0 && getComputedStyle(b).visibility !== 'hidden'}; });
    if (!r.vis || r.x < 0 || r.r > r.w) fallos.push(`${w} px: la pestaña Historia no se ve entera (${JSON.stringify(r)})`);
  }
  await pag.setViewportSize({width: 1440, height: 900});
  await pulsar('[data-vista=historia]');
  await pag.waitForSelector('#historia:not([hidden]) #his-mapa', {timeout: 10000});
  await pag.waitForFunction(() => document.querySelector('#his-mapa')?.dataset.listo === '1', null, {timeout: 30000});

  // Año: el campo cambia la vista previa (instantánea más cercana) y «Usar en el proyecto» la pone en la pieza.
  await pag.fill('#his-anio', '-216');
  await pag.press('#his-anio', 'Enter');
  await pag.waitForFunction(() => document.querySelector('#his-mapa')?.dataset.pintado === '-200', null, {timeout: 30000});
  const txt = await pag.textContent('#his-anio-texto');
  if (!/216 a\. C\..*200 a\. C\./.test(txt ?? '')) fallos.push(`etiqueta del año: «${txt}»`);
  // Encuadre automático: en el 200 a. C. la vista previa se acerca al Mediterráneo y Oriente Próximo, no al mundo entero.
  const vista = () => pag.$eval('#his-mapa', (c) => ({k: Number(c.dataset.zoom), c: (c.dataset.centro ?? '').split(',').map(Number)}));
  const v0 = await vista();
  if (!(v0.k > 3 && v0.c[0] > 5 && v0.c[0] < 45 && v0.c[1] > 25 && v0.c[1] < 45)) fallos.push(`encuadre del 200 a. C. fuera del Mediterráneo (${JSON.stringify(v0)})`);
  // Zoom con la rueda (hacia el cursor) y paneo arrastrando.
  await pag.$eval('#his-mapa', (c) => c.scrollIntoView({block: 'center'}));
  const caja = await pag.$eval('#his-mapa', (c) => { const r = c.getBoundingClientRect(); return {x: r.x + r.width / 2, y: r.y + r.height / 2}; });
  await pag.mouse.move(caja.x, caja.y);
  await pag.mouse.wheel(0, -400);
  await pag.waitForTimeout(300);
  const v1 = await vista();
  if (!(v1.k > v0.k * 1.3)) fallos.push(`la rueda no acerca (${v0.k} → ${v1.k})`);
  await pag.mouse.down();
  await pag.mouse.move(caja.x + 150, caja.y + 60, {steps: 6});
  await pag.mouse.up();
  await pag.waitForTimeout(200);
  const v2 = await vista();
  if (!(v2.c[0] < v1.c[0] - 1 && v2.c[1] > v1.c[1])) fallos.push(`arrastrar no desplaza (${v1.c} → ${v2.c})`);
  await pulsar('#his-mundo');
  if ((await vista()).k !== 1) fallos.push('«Mundo entero» no vuelve a zoom 1');
  await pulsar('#his-encuadrar');
  if (Math.abs((await vista()).k - v0.k) > 0.01) fallos.push('«Encuadrar» no vuelve al encuadre de la época');
  // En 1815 (era global) el encuadre es el mundo entero.
  // El deslizador también mueve el año.
  await pag.$eval('#his-anio-deslizador', (d) => { d.value = '1815'; d.dispatchEvent(new Event('input', {bubbles: true})); });
  await pag.waitForFunction(() => document.querySelector('#his-mapa')?.dataset.anio === '1815' && document.querySelector('#his-mapa')?.dataset.pintado === '1815', null, {timeout: 30000});
  if ((await vista()).k !== 1) fallos.push(`el encuadre de 1815 no es el mundo entero (${JSON.stringify(await vista())})`);
  // Portadas: un solo fotograma por batalla (docs/img/portadas), cargado y con la proporción del formato.
  const portadas = async (f) => pag.$$eval('.his-batalla img', (is) => is.map((i) => ({src: i.getAttribute('src'), w: i.naturalWidth, h: i.naturalHeight})));
  for (const [f, r] of [['16x9', 16 / 9], ['9x16', 9 / 16]]) {
    await pulsar(`[data-formato="${f}"]`);
    await pag.$$eval('.his-batalla img', (is) => is.forEach((i) => { i.loading = 'eager'; i.scrollIntoView(); }));
    await pag.waitForFunction(() => [...document.querySelectorAll('.his-batalla img')].every((i) => i.complete), null, {timeout: 15000});
    const ps = await portadas();
    if (ps.length < 8) fallos.push(`${f}: ${ps.length} portadas (esperadas ≥ 8)`);
    for (const p of ps) {
      if (!p.w || /plantilla-batalla/.test(p.src) || !/portadas|cannas|gaugamela|hastings|waterloo|maraton|zama|azincourt|austerlitz/.test(p.src) || Math.abs(p.w / p.h - r) > 0.03)
        fallos.push(`${f}: portada mala ${JSON.stringify(p)}`);
    }
  }
  await pulsar('[data-formato="16x9"]');
  await pulsar('#his-usar-epoca');
  await pag.waitForTimeout(300);
  if ((await proyecto()).epoca !== 1815) fallos.push(`«Usar en el proyecto» no puso la época 1815 (${(await proyecto()).epoca})`);
  if ((await pag.evaluate(() => document.body.dataset.vista)) !== 'editor') fallos.push('«Usar en el proyecto» no lleva al editor');
  if ((await pag.$eval('#epoca-sel', (s) => s.value)) !== '1815') fallos.push('el desplegable «Época» de la barra no se sincronizó');

  // Batallas: «Abrir» carga el proyecto en el editor. Se espera por condición (vista «editor», nombre y nº de elementos
  // del proyecto; sondeo cada 250 ms: el de por defecto va por requestAnimationFrame, que con el mapa por software se
  // atasca y daba «sin cargar» con el proyecto ya cargado) y, si no llega a tiempo, un solo reintento avisado en la salida; las comprobaciones de abajo no cambian.
  const reintentos = [];
  const abrirBatalla = async (clave, formato, re, minimo) => {
    for (let intento = 1; intento <= 2; intento++) {
      if ((await pag.evaluate(() => document.body.dataset.vista)) !== 'historia') await pulsar('[data-vista=historia]');
      await pag.waitForSelector('#historia:not([hidden]) [data-abrir]', {timeout: 10000});
      if ((await pag.$eval(`[data-formato="${formato}"]`, (b) => b.getAttribute('aria-pressed'))) !== 'true') await pulsar(`[data-formato="${formato}"]`);
      await pag.waitForSelector(`[data-formato="${formato}"][aria-pressed=true]`, {timeout: 10000});
      await pulsar(`[data-abrir=${clave}]`);
      const ok = await pag.waitForFunction(([r, n]) => {
        const p = window.eeProyecto?.();
        return document.body.dataset.vista === 'editor' && p && new RegExp(r, 'i').test(p.nombre) && p.elementos.length >= n;
      }, [re, minimo], {timeout: 15000, polling: 250}).then(() => true, () => false);
      if (ok) return;
      if (intento === 1) {
        const p = await proyecto();
        reintentos.push(`«Abrir» ${clave} ${formato}: sin cargar a los 15 s (${p.nombre}, ${p.elementos.length} elementos, vista ${await pag.evaluate(() => document.body.dataset.vista)}); reintento`);
        console.log(reintentos.at(-1));
      }
    }
  };
  await abrirBatalla('cannas', '16x9', '^Cannas$', 5);
  const pc = await proyecto();
  if (pc.nombre !== 'Cannas' || pc.ancho !== 1920 || pc.elementos.length < 5) fallos.push(`Cannas no se cargó (${pc.nombre}, ${pc.ancho}×${pc.alto}, ${pc.elementos.length} elementos)`);
  if ((await pag.evaluate(() => document.body.dataset.vista)) !== 'editor') fallos.push('«Abrir» no lleva al editor');
  // En 9:16
  await abrirBatalla('waterloo', '9x16', 'waterloo', 5);
  const pw = await proyecto();
  if (!/waterloo/i.test(pw.nombre) || pw.alto <= pw.ancho) fallos.push(`Waterloo 9:16 no se cargó (${pw.nombre}, ${pw.ancho}×${pw.alto})`);
  await pulsar('[data-vista=historia]');
  await pulsar('[data-formato="16x9"]');

  // Personaje: buscar y añadir.
  const antes = (await proyecto()).elementos.filter((e) => e.tipo === 'personaje').length;
  await pag.fill('#his-buscar-personaje', 'Churchill');
  await pag.waitForSelector('.his-ficha .his-anadir', {timeout: 15000});
  await pulsar('.his-ficha .his-anadir');
  await pag.waitForFunction((n) => window.eeProyecto().elementos.filter((e) => e.tipo === 'personaje').length > n, antes, {timeout: 30000});
  const per = (await proyecto()).elementos.filter((e) => e.tipo === 'personaje').at(-1);
  if (!/churchill/i.test(JSON.stringify(per))) fallos.push('el personaje añadido no es Churchill');

  // Sin botones de piezas de época sueltas (salían apiladas en el centro del mapa): los ejércitos se piden al chat.
  await pulsar('[data-vista=historia]');
  if (await pag.$('[data-pieza]')) fallos.push('la pestaña sigue teniendo botones de piezas de época sueltas');

  // Arsenal.
  const opciones = await pag.$$eval('#his-arsenal-pais option', (o) => o.length);
  if (opciones !== 30) fallos.push(`el desplegable de arsenal tiene ${opciones} países (esperados 30)`);
  // selectOption también se quedaba a veces esperando «visible» con el mapa por software: se elige el valor en el DOM.
  await pag.$eval('#his-arsenal-pais', (s) => { s.scrollIntoView({block: 'center'}); s.value = 'FRA'; s.dispatchEvent(new Event('change', {bubbles: true})); });
  await pulsar('#his-colocar-arsenal');
  await pag.waitForTimeout(300);
  if ((await proyecto()).elementos.filter((e) => e.forma === 'unidad' && e.pais === 'FRA').length < 5) fallos.push('el arsenal de Francia no se colocó');

  if (CAPTURA) {
    await pulsar('[data-vista=historia]');
    await pag.$eval('#historia', (c) => (c.scrollTop = 0));
    await pag.fill('#his-anio', '-200');
    await pag.press('#his-anio', 'Enter');
    await pag.waitForFunction(() => document.querySelector('#his-mapa')?.dataset.pintado === '-200', null, {timeout: 30000});
    await pag.setViewportSize({width: 1440, height: 2000});
    await pag.waitForTimeout(1500);
    await pag.screenshot({path: CAPTURA, type: 'jpeg', quality: 82, timeout: 180000});
  }
} catch (e) { fallos.push(String(e?.stack ?? e)); }
try { await nav?.close(); } catch {}
console.log(fallos.length ? fallos.join('\n') : 'pestaña Historia: año y fronteras con encuadre, zoom y paneo, portadas de batalla, Cannas y Waterloo abiertos, personaje y arsenal añadidos');
fin(fallos.length ? 1 : 0);
