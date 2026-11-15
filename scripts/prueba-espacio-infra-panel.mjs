#!/usr/bin/env node
// Pestaña «Cosmódromos» con clics reales (docs/INFRAESTRUCTURA-ESPACIAL.md). Falla si:
//  - la pestaña no abre o no pinta indicadores, mapa y lista (35 puertos);
//  - buscar «Baikonur», filtrar por Corea del Norte o cambiar a la Guerra Fría no filtran lo que deben;
//  - «Simular lanzamiento» en Kourou no abre en el editor el lanzamiento del Ariane 6 desde ELA-4;
//  - «Ver en Objetos» no abre la pieza del cohete en la pestaña Objetos;
//  - con la interfaz en inglés queda texto en español en la pestaña (y al revés);
//  - a 1280 px o en vertical (430 × 932) hay desplazamiento horizontal de la página.
// Capturas 16:9 y 9:16, ES y EN, en docs/img/espacio-infra/. Uso: node scripts/prueba-espacio-infra-panel.mjs [puerto]
// (necesita `npm run build`: sirve dist/ con vite preview). ≤ 5 min.
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5851);
const DIR = 'docs/img/espacio-infra';
mkdirSync(DIR, {recursive: true});
const fallos = [];
const mal = (m) => fallos.push(m);
const datos = JSON.parse(readFileSync('public/datos/espacio/infraestructura.json', 'utf8'));

const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
let nav;
const cerrar = async (codigo) => {
  try { await nav?.close(); } catch {}
  try { process.kill(-servidor.pid); } catch {}
  process.exit(codigo);
};
process.on('SIGTERM', () => void cerrar(1));
process.on('SIGINT', () => void cerrar(1));

// Español en la interfaz inglesa (y al revés): palabras funcionales y tildes. Nombres propios fuera.
const PROPIOS = /Alcântara|Andøya|Jiuquan|Semnán|Jomeini|Palmajim|Vostochni|Tatíshchevo|Sary Shagán|Tsiklón|Angará|Protón|Jrúnichev|Koroliov|Electric Eye|Españ\w*|ES\b/g;
const ES = /[áéíóúñ¿¡]|\b(de|del|la|las|los|con|sin|plataforma|lanzamiento|cohete|según|Buscar|Todas)\b/;
const EN = /\b(the|and|with|without|launch|pad|rocket|according|Search|All nations)\b/;
const limpiar = (t) => t.replace(/«[^»]*»|"[^"]*"|The Space Devs|Launch Library 2|ll\.thespacedevs\.com|Rocket Lab|Space One|Rocket Factory|Andøya Space|Launch Complex|Launch Area|Launch Pad|Spaceport|Space Force|Space Launch System|node scripts\S+|--actualizar|Natural Earth|Wikidata/g, '').replace(PROPIOS, '');

try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    if (servidor.exitCode != null) throw new Error(`vite preview no arrancó en ${PUERTO}`);
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});

  const abrir = async (idioma, viewport) => {
    const ctx = await nav.newContext({viewport, deviceScaleFactor: 1});
    const pag = await ctx.newPage();
    await pag.routeWebSocket(/.*/, () => {});
    await pag.addInitScript((i) => { try { localStorage.setItem('electric-eye:idioma', i); sessionStorage.clear(); } catch {} }, idioma);
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
    for (let i = 0; i < 3; i++) {
      await pag.click('#pestanas [data-vista=cosmodromos]', {timeout: 30000}).catch(() => pag.click('#pestanas [data-vista=cosmodromos]', {force: true}));
      if (await pag.waitForFunction(() => document.querySelector('#cosmodromos')?.dataset.listo === '1' && !document.getElementById('cosmodromos').hidden, null, {timeout: 20000}).then(() => true).catch(() => false)) break;
    }
    return {ctx, pag};
  };
  const comprobarIdioma = async (pag, idioma, donde) => {
    const txt = limpiar(await pag.$eval('#cosmodromos', (n) => n.innerText));
    const re = idioma === 'en' ? ES : EN;
    const malas = txt.split('\n').filter((l) => re.test(l)).slice(0, 5);
    for (const l of malas) mal(`${donde} ${idioma}: texto del otro idioma «${l.slice(0, 120)}»`);
  };


  /**
   * Clic que espera su efecto (docs/APRENDIZAJES.md, «Clic de prueba que repite sobre un botón ya pulsado»): antes de
   * repetir un clic se mira si el anterior hizo efecto; con la máquina cargada el primero puede llegar y Playwright agotar
   * la espera igual (desplazamiento suave, repintado). Las comprobaciones de después siguen decidiendo.
   */
  const pulsarHasta = async (pag, sel, efecto, ms = 45000) => {
    const fin = Date.now() + ms;
    while (Date.now() < fin) {
      if (await efecto().catch(() => false)) return true;
      await pag.click(sel, {timeout: 5000}).catch(() => {});
      const t = Date.now() + 5000;
      while (Date.now() < t) {
        if (await efecto().catch(() => false)) return true;
        await pag.waitForTimeout(250);
      }
    }
    return efecto().catch(() => false);
  };

  for (const idioma of ['es', 'en']) {
    // ── 16:9 (1600 × 900) ──
    const {ctx, pag} = await abrir(idioma, {width: 1600, height: 900});
    const filas = await pag.$$eval('#cosmodromos .ei-fila', (x) => x.length);
    if (filas !== datos.puertos.length) mal(`${idioma}: la lista tiene ${filas} puertos, no ${datos.puertos.length}`);
    if ((await pag.$$eval('#cosmodromos .ei-kpi', (x) => x.length)) !== 4) mal(`${idioma}: faltan indicadores`);
    if ((await pag.$$eval('#cosmodromos .ei-punto', (x) => x.length)) !== datos.puertos.length) mal(`${idioma}: el mapa no tiene un punto por puerto`);
    if ((await pag.$$eval('#cosmodromos .ei-tabla tbody tr[data-cohete]', (x) => x.length)) < 50) mal(`${idioma}: la tabla de cohetes está corta`);
    // Mapa de atlas: rótulos que no se pisan, grupos con número y enlace con la lista al pasar el ratón.
    const mapa = async (cuando, nombres) => {
      await pag.waitForTimeout(250);
      const r = await pag.$$eval('#cosmodromos .ei-rotulo', (x) => x.map((t) => { const b = t.getBoundingClientRect(); return {t: t.textContent, b: [b.left, b.top, b.right, b.bottom]}; }));
      if (r.length < 6) mal(`${idioma} ${cuando}: solo ${r.length} rótulos en el mapa`);
      for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
        const [a, b] = [r[i].b, r[j].b];
        if (a[0] < b[2] - 1 && a[2] > b[0] + 1 && a[1] < b[3] - 1 && a[3] > b[1] + 1) mal(`${idioma} ${cuando}: «${r[i].t}» pisa «${r[j].t}»`);
      }
      for (const n of nombres) if (!r.some((x) => x.t.includes(n))) mal(`${idioma} ${cuando}: falta el rótulo «${n}»`);
    };
    await mapa('actual', ['Vandenberg', 'Jiuquan', idioma === 'en' ? 'Kourou' : 'Kurú', 'Baikonur']);
    await comprobarIdioma(pag, idioma, '16:9');
    await pag.screenshot({path: `${DIR}/panel-16x9-${idioma}.png`});
    // Buscar
    await pag.fill('#ei-buscar', 'Baikonur');
    await pag.waitForTimeout(600);
    const tras = await pag.$$eval('#cosmodromos .ei-fila', (x) => x.map((b) => b.dataset.id));
    if (tras.join() !== 'baikonur') mal(`${idioma}: buscar «Baikonur» deja ${tras.join(', ')}`);
    await pag.fill('#ei-buscar', '');
    await pag.waitForTimeout(600);
    // Nación
    await pag.selectOption('#ei-pais', 'PRK');
    await pag.waitForTimeout(300);
    const prk = await pag.$$eval('#cosmodromos .ei-fila', (x) => x.map((b) => b.dataset.id).sort());
    if (prk.join() !== 'sohae,tonghae') mal(`${idioma}: Corea del Norte deja ${prk.join(', ')}`);
    await pag.selectOption('#ei-pais', '');
    // Guerra Fría
    await pag.click('#ei-epoca-gf');
    await pag.waitForTimeout(300);
    const gf = await pag.$$eval('#cosmodromos .ei-fila', (x) => x.length);
    if (gf !== datos.guerraFria.length) mal(`${idioma}: la Guerra Fría muestra ${gf} sitios, no ${datos.guerraFria.length}`);
    await mapa('Guerra Fría', ['Baikonur', 'Plesetsk', 'Kapustin Yar', idioma === 'en' ? 'Cape Canaveral' : 'Cabo Cañaveral', 'Vandenberg', 'White Sands']);
    if (!(await pag.$$eval('#cosmodromos .ei-grupo-mapa', (x) => x.length))) mal(`${idioma}: la Guerra Fría no agrupa los sitios amontonados`);
    if ((await pag.$$eval('#cosmodromos .ei-tipo', (x) => x.length)) < 5) mal(`${idioma}: la leyenda de la Guerra Fría no va por tipo`);
    await pag.hover('#cosmodromos .ei-fila[data-id="gf-plesetsk"]');
    if (!(await pag.$('#cosmodromos .ei-punto.hover[data-id="gf-plesetsk"], #cosmodromos .ei-grupo-mapa.hover'))) mal(`${idioma}: pasar por la fila no resalta el sitio en el mapa`);
    await pag.mouse.move(5, 5);
    await pag.screenshot({path: `${DIR}/guerra-fria-mapa-16x9-${idioma}.png`});
    await pag.click('#cosmodromos .ei-grupo-mapa');
    await pag.waitForTimeout(300);
    if (!(await pag.$('#cosmodromos .ei-ver-todo'))) mal(`${idioma}: un clic en un grupo no acerca el mapa`);
    await pag.click('#cosmodromos .ei-ver-todo');
    await pag.click('#cosmodromos .ei-fila[data-id="gf-lc-39a"]');
    await pag.waitForTimeout(300);
    if (!(await pag.$eval('#ei-det-t', (h) => h.textContent)).includes('39A')) mal(`${idioma}: el detalle de LC-39A no sale`);
    await comprobarIdioma(pag, idioma, 'Guerra Fría');
    await pag.screenshot({path: `${DIR}/guerra-fria-16x9-${idioma}.png`});
    await pag.click('#ei-epoca-actual');
    await pag.waitForTimeout(300);
    // Simular lanzamiento en Kourou (ELA-4, Ariane 6)
    const fila = '#cosmodromos tr[data-pad="ll2-67"]';
    if (!(await pulsarHasta(pag, '#cosmodromos .ei-fila[data-id="kourou"]', async () => Boolean(await pag.$(fila))))) mal(`${idioma}: elegir Kourou no muestra ELA-4`);
    if (await pag.$eval(`${fila} select`, (s) => s.value) !== 'ariane-6') mal(`${idioma}: ELA-4 no propone el Ariane 6`);
    if (!(await pulsarHasta(pag, `${fila} [data-accion=simular]`, () => pag.evaluate(() => document.body.dataset.vista === 'editor' && window.eeProyecto?.()?.elementos?.some((e) => e.modo === 'lanzamiento')))))
      mal(`${idioma}: «Simular lanzamiento» no abrió el editor`);
    const p = await pag.evaluate(() => window.eeProyecto());
    const lz = p.elementos.find((e) => e.modo === 'lanzamiento');
    if (!lz || lz.vehiculo !== 'ariane-6' || Math.abs(lz.origen[0] - -52.78684) > 1e-3) mal(`${idioma}: «Simular» no abrió el Ariane 6 desde ELA-4 (${JSON.stringify(lz?.vehiculo)})`);
    if (p.opciones?.idioma !== idioma) mal(`${idioma}: el lanzamiento se abrió en ${p.opciones?.idioma}`);
    await pag.waitForFunction(() => window.mm?.map?.loaded?.() && !/Cargando|Loading/.test(document.body.innerText.slice(0, 20000).match(/(Cargando el atlas|Loading the atlas)/)?.[0] ?? ''), null, {timeout: 90000}).catch(() => {});
    await pag.evaluate(() => window.mm?.irA(3.2));
    await pag.waitForTimeout(12000);
    await pag.screenshot({path: `${DIR}/lanzamiento-ariane6-16x9-${idioma}.png`});
    // Ver en Objetos
    await pag.click('#pestanas [data-vista=cosmodromos]');
    await pag.waitForTimeout(500);
    await pag.$eval('#cosmodromos [data-pieza="cohete-saturn-v"], #cosmodromos [data-pieza="cohete-falcon-9"]', (b) => b.scrollIntoView({block: 'center'}));
    await pag.click('#cosmodromos [data-pieza="cohete-falcon-9"]');
    await pag.waitForFunction(() => document.body.dataset.vista === 'anatomia', null, {timeout: 20000}).catch(() => {});
    const actual = await pag.waitForFunction(() => document.querySelector('#anatomia .od-item[aria-current="true"]')?.getAttribute('data-clave'), null, {timeout: 30000})
      .then((h) => h.jsonValue()).catch(() => null);
    if (actual !== 'cohete-falcon-9') mal(`${idioma}: «Ver en Objetos» abrió ${actual}`);
    await pag.waitForTimeout(4000);
    await pag.screenshot({path: `${DIR}/objetos-falcon9-16x9-${idioma}.png`});
    await ctx.close();

    // ── 9:16 (430 × 932, móvil) y 1280 px: sin desplazamiento horizontal ──
    for (const vp of [{width: 430, height: 932}, {width: 1280, height: 800}]) {
      const v = await abrir(idioma, vp);
      const sobra = await v.pag.evaluate(() => document.getElementById('cosmodromos').scrollWidth - document.getElementById('cosmodromos').clientWidth);
      if (sobra > 2) mal(`${idioma} ${vp.width} px: la pestaña se desplaza en horizontal (${sobra} px)`);
      if (vp.width === 430) {
        await comprobarIdioma(v.pag, idioma, '9:16');
        await v.pag.screenshot({path: `${DIR}/panel-9x16-${idioma}.png`});
      }
      await v.ctx.close();
    }
  }
} catch (e) {
  mal(`error: ${e.stack ?? e}`);
}
if (fallos.length) {
  console.log(`FALLOS (${fallos.length}):\n- ${fallos.join('\n- ')}`);
  await cerrar(1);
}
console.log(`Cosmódromos: TODO BIEN (capturas en ${DIR}/)`);
await cerrar(0);
