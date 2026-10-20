// Menú «⋯ Más» de la barra (docs/APRENDIZAJES.md, reglas 8 y 14), con clics reales como un usuario (pulsación de 150 ms,
// no el clic instantáneo de Playwright) a 1280, 1440 y 1920 px. Cada acción, esté plegada en el menú o en la barra, debe
// hacer lo suyo de verdad:
//   Nuevo → proyecto vacío (tras guardarlo en «Trabajos») · Guardar → .json descargado y relegible · Abrir → diálogo de
//   archivo y el .json guardado se carga · Trabajos → lista del servidor · Demo → proyecto de ejemplo cargado ·
//   Capturar PNG → PNG descargado y no vacío · Borrador rápido → encargo al servidor con borrador:true · Tema → cambia y
//   sigue tras recargar · Zona segura y FPS → llegan al proyecto y al encargo de render.
// El servidor local (trabajos, render) se simula con page.route: se comprueba lo que el editor le pide, no el render.
// Uso: node scripts/prueba-menu-mas.mjs [puerto]   (necesita `npm run build` antes: sirve dist/ con vite preview)
import {spawn} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5797);
const PUENTE = 5699;
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
const IDS = {nuevo: 'b-nuevo', abrir: 'b-abrir', guardar: 'b-guardar', trabajos: 'b-trabajos', demo: 'b-demo', png: 'b-png',
  borrador: 'b-borrador', tema: 'b-tema', zona: 'zona-segura', fps: 'fps'};
try {
  for (let i = 0; i < 60; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const fallos = [];
  const tabla = [];
  for (const ancho of [1280, 1440, 1920]) {
    const ctx = await nav.newContext({viewport: {width: ancho, height: 900}, acceptDownloads: true});
    const pag = await ctx.newPage();
    const encargos = [];
    let guardadosTrabajos = 0;
    await pag.routeWebSocket(/.*/, () => {});
    await pag.route(new RegExp(`127\\.0\\.0\\.1:${PUENTE}/trabajos`), (r) => {
      if (r.request().method() === 'POST') { guardadosTrabajos++; return r.fulfill({status: 200, json: {ok: true}}); }
      return r.fulfill({status: 200, json: [{id: 'x1', nombre: 'Trabajo de prueba', ancho: 1920, alto: 1080, duracion: 12,
        elementos: 3, actualizado: '2026-10-20T10:00:00Z', carpeta: '/tmp/x1'}]});
    });
    await pag.route(/\/api\/render(\?|$)/, (r) => { encargos.push(JSON.parse(r.request().postData() ?? '{}'));
      return r.fulfill({status: 200, json: {id: 'b1', formato: '720p', estimado: {texto: '1 min'}}}); });
    await pag.route(/\/api\/render\/estimar/, (r) => r.fulfill({status: 404, body: ''}));
    await pag.route(/\/api\/render\/estado/, (r) => r.fulfill({status: 200, json: {fase: 'ninguno'}}));
    pag.on('dialog', (d) => d.accept());
    // Diagnóstico: cada descarga que el editor lanza (enlace con «download» pulsado), con su hora.
    await pag.addInitScript(() => { window.__descargas = []; const c = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { if (this.download) window.__descargas.push(`${this.download}@${Math.round(performance.now())}`); return c.call(this); }; });
    const abrir = async () => {
      await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=${PUENTE}`);
      await pag.click('[data-vista=editor]');
      await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
      await pag.waitForTimeout(2500);
    };
    await abrir();
    const P = () => pag.evaluate(() => { const p = window.eeProyecto(); return {n: p.elementos.length, cam: p.camara.length, nombre: p.nombre, fps: p.fps, zona: p.zonaSegura}; });
    // Pulsación humana: baja, 150 ms, sube (la barra se recoloca a los 30 ms de un pointerdown fuera de un control).
    const pulsar = async (id) => {
      await pag.waitForTimeout(400);
      const enMenu = await pag.$eval(`#${id}`, (e) => !!e.closest('#menu-mas'));
      if (enMenu && await pag.$eval('#menu-mas', (m) => m.hidden)) {
        const b = await pag.$('#b-mas');
        const q = await b.boundingBox();
        await pag.mouse.move(q.x + q.width / 2, q.y + q.height / 2);
        await pag.mouse.down(); await pag.waitForTimeout(150); await pag.mouse.up();
        await pag.waitForTimeout(250);
      }
      // Se mide y se comprueba que el botón sigue bajo el puntero justo antes de pulsar: si la barra se recolocó entre
      // medir y pulsar (carrera de la prueba con un cambio anterior, no del usuario), se vuelve a medir.
      let q = null;
      for (let i = 0; i < 5; i++) {
        q = await (await pag.$(`#${id}`)).boundingBox();
        if (!q || !q.width) return {enMenu, visible: false};
        const x = q.x + q.width / 2, y = q.y + q.height / 2;
        if (await pag.evaluate(([x, y, id]) => !!document.elementFromPoint(x, y)?.closest(`#${id}`), [x, y, id])) break;
        await pag.waitForTimeout(500);
      }
      await pag.evaluate((id) => { window.__clics = []; document.addEventListener('click', (e) => window.__clics.push((e.target.id || e.target.tagName) + (e.target.closest?.(`#${id}`) ? '✓' : '')), {capture: true}); }, id);
      await pag.mouse.move(q.x + q.width / 2, q.y + q.height / 2);
      await pag.mouse.down(); await pag.waitForTimeout(150); await pag.mouse.up();
      const diag = await pag.evaluate(() => window.__clics.join(','));
      if (!diag.includes('✓')) console.log(`  (diagnóstico #${id}: clics=${diag || 'ninguno'})`);
      return {enMenu, visible: true};
    };
    const anotar = (accion, sitio, ok, detalle) => {
      tabla.push({ancho, accion, sitio: !sitio.visible ? 'no visible' : sitio.enMenu ? 'menú' : 'barra', ok, detalle});
      console.log(`${ancho} ${accion}: ${ok ? 'funciona' : 'NO FUNCIONA'} (${sitio.enMenu ? 'menú' : 'barra'}) ${detalle}`);
      if (!ok) fallos.push(`${ancho} px · ${accion} (${sitio.enMenu ? 'menú' : 'barra'}): ${detalle}`);
    };
    // Demo
    let s = await pulsar(IDS.demo); await pag.waitForTimeout(1500);
    let p = await P(); anotar('Demo', s, p.n > 0, `${p.n} elementos, «${p.nombre}»`);
    const nombreDemo = p.nombre;
    // Cargar la demo deja el editor ocupado (mapa, teselas) hasta 15 s con la CPU cargada: el clic siguiente se atiende
    // después. El diagnóstico mostró que la descarga sí salía, pero tarde. Se espera a que la página responda.
    const libre = async () => { for (let i = 0; i < 60; i++) { const t0 = Date.now(); await pag.evaluate(() => new Promise((r) => requestAnimationFrame(() => r()))); if (Date.now() - t0 < 150) return; await pag.waitForTimeout(500); } };
    await libre();
    // Guardar
    let dl = pag.waitForEvent('download', {timeout: 60000}).catch(() => null);
    s = await pulsar(IDS.guardar);
    let d = await dl; let ruta = d && await d.path();
    let guardado = null;
    try { guardado = JSON.parse(readFileSync(ruta, 'utf8')); } catch {}
    if (!d) console.log(`  (diagnóstico Guardar: descargas lanzadas=${await pag.evaluate(() => window.__descargas.join(',') || 'ninguna')}, ahora=${await pag.evaluate(() => Math.round(performance.now()))})`);
    anotar('Guardar', s, !!guardado && guardado.elementos?.length === p.n, d ? `${d.suggestedFilename()} (${guardado?.elementos?.length ?? '?'} elementos)` : 'sin descarga');
    // Nuevo (guarda en Trabajos y pregunta; el diálogo se acepta)
    s = await pulsar(IDS.nuevo); await pag.waitForTimeout(1500);
    p = await P(); anotar('Nuevo', s, p.n === 0 && guardadosTrabajos > 0, `${p.n} elementos tras aceptar; guardado en Trabajos: ${guardadosTrabajos}`);
    // Abrir: diálogo de archivo real con el .json guardado
    const fc = pag.waitForEvent('filechooser', {timeout: 30000}).catch(() => null);
    s = await pulsar(IDS.abrir);
    const ch = await fc;
    if (ch && ruta) { await ch.setFiles({name: 'prueba.mapa.json', mimeType: 'application/json', buffer: readFileSync(ruta)}); await pag.waitForTimeout(1500); }
    p = await P(); anotar('Abrir', s, !!ch && p.n === guardado?.elementos?.length && p.nombre === nombreDemo, ch ? `cargado «${p.nombre}», ${p.n} elementos` : 'no se abrió el diálogo de archivo');
    // Trabajos
    s = await pulsar(IDS.trabajos);
    await pag.waitForFunction(() => document.querySelector('#trabajos-lista .trabajo, #trabajos-lista .vacio'), null, {timeout: 20000}).catch(() => {});
    const tr = await pag.evaluate(() => ({ver: !document.getElementById('trabajos').hidden, filas: document.querySelectorAll('#trabajos-lista .trabajo').length}));
    anotar('Trabajos', s, tr.ver && tr.filas === 1, `panel ${tr.ver ? 'abierto' : 'cerrado'}, ${tr.filas} filas`);
    await pag.evaluate(() => (document.getElementById('trabajos').hidden = true));
    // Zona segura y FPS: al proyecto (y luego al encargo del borrador)
    const elegir = async (clave, id) => {
      const st = await pulsar(id); await pag.waitForTimeout(800);
      const foco = await pag.evaluate((id) => document.activeElement?.id === id, id);
      const ops = await pag.$$eval(`#${id} option`, (os) => os.map((o) => o.value));
      const antes = await pag.$eval(`#${id}`, (e) => e.value);
      const nuevo = ops.find((v) => v !== antes && v !== '24');
      await pag.keyboard.press('Escape');
      if (await pag.$eval(`#${id}`, (e) => !!e.closest('#menu-mas')) && await pag.$eval('#menu-mas', (m) => m.hidden)) await pag.click('#b-mas');
      await pag.selectOption(`#${id}`, nuevo); await pag.waitForTimeout(500);
      const pp = await P();
      const llega = clave === 'fps' ? String(pp.fps) === nuevo : pp.zona === nuevo;
      anotar(clave === 'fps' ? 'FPS' : 'Zona segura', st, foco && llega, `${foco ? 'abierto' : 'SE CIERRA AL PULSAR'} · ${antes} → ${nuevo} ${llega ? 'en el proyecto' : 'NO llega al proyecto'}`);
      return nuevo;
    };
    const zona = await elegir('zona', IDS.zona);
    const fps = await elegir('fps', IDS.fps);
    // Borrador rápido: encargo con borrador:true y el proyecto con la zona y los fps elegidos
    s = await pulsar(IDS.borrador); await pag.waitForTimeout(2500);
    const e = encargos.at(-1);
    anotar('Borrador rápido', s, !!e?.borrador && String(e.proyecto?.fps) === fps && e.proyecto?.zonaSegura === zona,
      e ? `encargo borrador=${e.borrador}, fps ${e.proyecto?.fps}, zona ${e.proyecto?.zonaSegura}` : 'no se encargó nada');
    // Capturar PNG
    dl = pag.waitForEvent('download', {timeout: 180000}).catch(() => null);
    s = await pulsar(IDS.png);
    d = await dl; ruta = d && await d.path();
    const png = ruta ? readFileSync(ruta) : null;
    const esPng = !!png && png.length > 1000 && png.subarray(1, 4).toString() === 'PNG';
    anotar('Capturar PNG', s, esPng, png ? `${d.suggestedFilename()} ${(png.length / 1024).toFixed(0)} KB` : 'sin descarga');
    // Tema: cambia y se recuerda al recargar
    const temaAntes = await pag.evaluate(() => document.documentElement.dataset.tema ?? 'claro');
    s = await pulsar(IDS.tema); await pag.waitForTimeout(300);
    const temaDespues = await pag.evaluate(() => document.documentElement.dataset.tema ?? 'claro');
    await abrir();
    const temaRecargado = await pag.evaluate(() => document.documentElement.dataset.tema ?? 'claro');
    anotar('Tema', s, temaAntes !== temaDespues && temaRecargado === temaDespues, `${temaAntes} → ${temaDespues}, tras recargar ${temaRecargado}`);
    await ctx.close();
  }
  await nav.close();
  for (const f of tabla) console.log(`${String(f.ancho).padEnd(5)} ${f.accion.padEnd(16)} ${f.sitio.padEnd(6)} ${f.ok ? 'funciona   ' : 'NO FUNCIONA'} ${f.detalle}`);
  console.log(fallos.length ? `\n${fallos.length} fallos:\n  ${fallos.join('\n  ')}` : '\nmenú «⋯ Más»: todas las acciones funcionan a 1280/1440/1920 px');
  fin(fallos.length ? 1 : 0);
} catch (e) {
  console.log(String(e?.stack ?? e));
  fin(1);
}
