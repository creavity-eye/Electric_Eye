// Cadenas de valor (servidor/cadenas.mjs, src/cadenas.ts, public/cadenas/). Falla si:
//  - un nodo, flujo o cifra de una cadena publicada no tiene fuente {url, titulo, fecha} (regla 24: sin fuente no se pinta);
//  - un flujo apunta a un nodo inexistente;
//  - el validador deja pasar un nodo sin fuente o un flujo roto (caso de prueba a propósito);
//  - un proyecto en un idioma lleva textos del otro (16:9 y 9:16, mapa y esquema);
//  - en la pestaña «Cadenas» (clics reales) «Abrir en el editor» no muestra la cadena en el editor (vista, nombre, eslabones),
//    el esquema no abre o la pestaña en inglés conserva textos en español;
//  - un proyecto de cadena (16:9 o 9:16) tiene avisos de revisar_proyecto;
//  - un fotograma de render de una cadena no sale.
// Uso: node scripts/prueba-cadenas.mjs [puerto]   (necesita `npm run build` antes: sirve dist/ con vite preview). ≤ 6 min.
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {cadenaAProyecto, textosDeIdioma, textosProyecto, validarCadena, fuentesDe} from '../servidor/cadenas.mjs';

const PUERTO = Number(process.argv[2] ?? 5812);
const DIR = '.tmp/cadenas';
mkdirSync(DIR, {recursive: true});
const fallos = [];
const t0 = Date.now();

// ── 1. Datos ────────────────────────────────────────────────────────────────────────────
const ids = JSON.parse(readFileSync('public/cadenas/indice.json', 'utf8')).cadenas;
const cadenas = ids.map((id) => JSON.parse(readFileSync(`public/cadenas/${id}.json`, 'utf8')));
const fuenteOk = (f) => f && /^https?:\/\//.test(f.url ?? '') && f.titulo && /^\d{4}/.test(String(f.fecha ?? ''));
for (const c of cadenas) {
  const nodos = new Set(c.nodos.map((n) => n.id));
  for (const n of c.nodos) {
    if (!fuenteOk(n.fuente)) fallos.push(`${c.id}: el nodo «${n.id}» no tiene fuente`);
    if (n.cifra && !fuenteOk(n.cifra.fuente)) fallos.push(`${c.id}: la cifra de «${n.id}» no tiene fuente`);
  }
  for (const f of c.flujos) {
    if (!nodos.has(f.desde) || !nodos.has(f.hasta)) fallos.push(`${c.id}: el flujo ${f.desde} → ${f.hasta} apunta a un nodo inexistente`);
    if (!fuenteOk(f.fuente)) fallos.push(`${c.id}: el flujo ${f.desde} → ${f.hasta} no tiene fuente`);
  }
  const v = validarCadena(c);
  for (const p of v.problemas) fallos.push(`${c.id}: ${p.es}`);
  // Idiomas: ningún texto del otro idioma en el proyecto (mapa y esquema, 16:9 y 9:16).
  for (const idioma of ['es', 'en']) {
    const otro = textosDeIdioma(c, idioma === 'es' ? 'en' : 'es').filter((s) => !textosDeIdioma(c, idioma).includes(s));
    for (const modo of c.esquema ? ['mapa', 'esquema'] : ['mapa']) for (const formato of ['16:9', '9:16']) {
      const {proyecto} = cadenaAProyecto(c, {formato, idioma, modo});
      if (!proyecto) { fallos.push(`${c.id} ${modo} ${formato} ${idioma}: no sale proyecto`); continue; }
      const todo = textosProyecto(proyecto).join(' ¦ ');
      const palabra = (s) => new RegExp(`(^|[^\\p{L}])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}]|$)`, 'u');
      for (const s of otro) if (palabra(s).test(todo)) fallos.push(`${c.id} ${modo} ${formato} ${idioma}: texto del otro idioma «${s}»`);
      if (proyecto.opciones.idioma !== idioma) fallos.push(`${c.id} ${idioma}: opciones.idioma = ${proyecto.opciones.idioma}`);
      if (modo === 'mapa') {
        const pins = new Set(proyecto.elementos.filter((e) => e.nodo).map((e) => e.nodo)).size;
        if (pins !== v.nodos.length) fallos.push(`${c.id} ${formato}: ${pins} eslabones pintados de ${v.nodos.length}`);
        if (proyecto.elementos.filter((e) => e.flujo).length !== v.flujos.length) fallos.push(`${c.id} ${formato}: faltan flujos`);
      }
    }
  }
}
// Lote 2 (uranio, NVIDIA, cobre): están en el índice, cada etapa tiene eslabones, cada cifra es de fuente primaria con fecha
// y la central nuclear sale con su pictograma de átomo (src/capas.ts).
for (const id of ['uranio', 'cameco', 'nvidia', 'cobre']) {
  const c = cadenas.find((x) => x.id === id);
  if (!c) { fallos.push(`${id}: no está en public/cadenas/indice.json`); continue; }
  const v = validarCadena(c);
  for (const e of c.etapas.map((x) => x.id ?? x)) if (!v.nodos.some((n) => n.etapa === e)) fallos.push(`${id}: la etapa ${e} no tiene eslabones`);
  for (const n of c.nodos) if (n.cifra && !/^\d{4}-\d{2}$|^\d{4}$/.test(n.cifra.fuente.fecha)) fallos.push(`${id}: cifra de ${n.id} sin fecha`);
  if (!existsSync(`public/cadenas/portadas/${id}-16x9.jpg`) || !existsSync(`public/cadenas/portadas/${id}-16x9.en.jpg`)) fallos.push(`${id}: faltan portadas ES/EN`);
}
if (!/'central-nuclear': 'atomo'/.test(readFileSync('src/capas.ts', 'utf8'))) fallos.push('la central nuclear no tiene pictograma de átomo');
// Lote 3 (petróleo, Broadcom, Google, Meta): en el índice, cada etapa con eslabones, cifras con fecha, portadas ES/EN
// y la tabla de verificación (docs/FUENTES-CADENAS-LOTE3.md) cita cada URL de fuente.
{
  const doc = existsSync('docs/FUENTES-CADENAS-LOTE3.md') ? readFileSync('docs/FUENTES-CADENAS-LOTE3.md', 'utf8') : '';
  for (const id of ['petroleo', 'broadcom', 'google', 'meta']) {
    const c = cadenas.find((x) => x.id === id);
    if (!c) { fallos.push(`${id}: no está en public/cadenas/indice.json`); continue; }
    const v = validarCadena(c);
    if (v.problemas.length) fallos.push(`${id}: ${v.problemas.map((p) => p.es).join('; ')}`);
    for (const e of c.etapas.map((x) => x.id ?? x)) if (!v.nodos.some((n) => n.etapa === e)) fallos.push(`${id}: la etapa ${e} no tiene eslabones`);
    for (const n of c.nodos) if (n.cifra && !/^\d{4}-\d{2}$|^\d{4}$/.test(n.cifra.fuente.fecha)) fallos.push(`${id}: cifra de ${n.id} sin fecha`);
    for (const f of fuentesDe(c)) if (!doc.includes(f.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0])) fallos.push(`${id}: ${f.url} no está en la tabla de verificación`);
    for (const fmt of ['16x9', '16x9.en', '9x16']) if (!existsSync(`public/cadenas/portadas/${id}-${fmt}.jpg`)) fallos.push(`${id}: falta portada ${fmt}`);
  }
}
// Pines en su sitio (todas las cadenas): el agrupado que evita solapes no aleja ningún pin más de un ancho de pictograma
// (60 px de CSS) de su lugar real, con el zoom del plano en que aparece.
{
  const {desplazamientos} = await import('./cadenas/desplazamientos.mjs');
  for (const c of cadenas) for (const formato of ['16:9', '9:16']) {
    for (const x of desplazamientos(c, cadenaAProyecto(c, {formato, idioma: 'es'}).proyecto)) {
      if (x.px > 60) fallos.push(`${c.id} ${formato}: el pin de ${x.nodo} sale ${Math.round(x.px)} px lejos de su sitio (${x.t} s)`);
    }
  }
}
// El validador no deja pasar lo que no tiene fuente (cadena rota a propósito).
{
  const c = structuredClone(cadenas[0]);
  delete c.nodos[0].fuente;
  c.flujos.push({desde: 'no-existe', hasta: c.nodos[1].id, tipo: 'barco', que: {es: 'x', en: 'x'}, fuente: c.nodos[1].fuente});
  c.nodos[1].cifra = {valor: 1, etiqueta: {es: 'a', en: 'b'}};
  const v = validarCadena(c);
  if (v.nodos.some((n) => n.id === c.nodos[0].id)) fallos.push('validarCadena deja pasar un nodo sin fuente');
  if (v.flujos.some((f) => f.desde === 'no-existe')) fallos.push('validarCadena deja pasar un flujo a un nodo inexistente');
  if (v.nodos.find((n) => n.id === c.nodos[1].id)?.cifra) fallos.push('validarCadena deja pasar una cifra sin fuente');
  if (v.problemas.length < 3) fallos.push(`validarCadena no avisa de lo que falta (${v.problemas.length} avisos)`);
  const {proyecto} = cadenaAProyecto(c);
  if (proyecto.elementos.some((e) => e.nodo === c.nodos[0].id)) fallos.push('un nodo sin fuente se pinta');
}
// Lote 4 (Microsoft, Starship, Tesla, Optimus): en el índice, cada etapa con eslabones, portadas ES/EN, el cohete con su
// pictograma propio (src/capas.ts) y Optimus solo con fuentes de Tesla (10-K o informes trimestrales en sec.gov).
for (const id of ['microsoft', 'starship', 'tesla', 'optimus']) {
  const c = cadenas.find((x) => x.id === id);
  if (!c) { fallos.push(`${id}: no está en public/cadenas/indice.json`); continue; }
  const v = validarCadena(c);
  for (const e of c.etapas.map((x) => x.id ?? x)) if (!v.nodos.some((n) => n.etapa === e)) fallos.push(`${id}: la etapa ${e} no tiene eslabones`);
  if (!existsSync(`public/cadenas/portadas/${id}-16x9.jpg`) || !existsSync(`public/cadenas/portadas/${id}-16x9.en.jpg`) || !existsSync(`public/cadenas/portadas/${id}-9x16.jpg`)) fallos.push(`${id}: faltan portadas ES/EN`);
  if (id === 'optimus') for (const x of [...c.nodos.flatMap((n) => [n.fuente, n.cifra?.fuente]), ...c.flujos.map((f) => f.fuente)].filter(Boolean)) {
    if (!x.url.startsWith('https://www.sec.gov/Archives/edgar/data/1318605/')) fallos.push(`optimus: fuente que no es de Tesla (${x.url})`);
  }
}
{ const o = cadenas.find((x) => x.id === 'optimus'); if (o && (o.precision !== 'estimado' || !/Estimado/.test(o.subtitulo.es) || !/Estimate/.test(o.subtitulo.en))) fallos.push('optimus: no está marcada «estimado»'); }
if (!/^  cohete: \(c\) =>/m.test(readFileSync('src/capas.ts', 'utf8'))) fallos.push('el cohete no tiene pictograma');
// Revisor del proyecto (servidor/mcp.mjs, revisarProyecto): los proyectos de cadena salen sin avisos (lectura, vida por
// guion, piezas en cuadro, reel), igual que la galería.
{
  const {revisarProyecto} = await import('../servidor/mcp.mjs');
  for (const c of cadenas) for (const formato of ['16:9', '9:16']) for (const idioma of ['es', 'en']) {
    for (const modo of c.esquema ? ['mapa', 'esquema'] : ['mapa']) {
      const r = revisarProyecto(cadenaAProyecto(c, {formato, idioma, modo}).proyecto);
      for (const x of r) fallos.push(`${c.id} ${modo} ${formato} ${idioma}: revisar_proyecto: ${x.slice(0, 200)}`);
    }
  }
}
console.log(`datos: ${cadenas.length} cadenas revisadas (${((Date.now() - t0) / 1000).toFixed(0)} s)`);

// ── 2. Pestaña con clics reales y un fotograma de render ──────────────────────────────
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
let nav;
const cerrar = async (codigo) => {
  try { await nav?.close(); } catch {}
  try { process.kill(-servidor.pid); } catch {}
  process.exit(codigo);
};
process.on('SIGTERM', () => void cerrar(1));
process.on('SIGINT', () => void cerrar(1));
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    if (servidor.exitCode != null) throw new Error(`vite preview no arrancó en ${PUERTO}`);
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const pag = await nav.newPage({viewport: {width: 1440, height: 900}});
  await pag.routeWebSocket(/.*/, () => {});
  const pulsar = async (sel) => {
    await pag.$eval(sel, (b) => b.scrollIntoView({block: 'center'}));
    try { await pag.click(sel, {timeout: 20000}); } catch {
      await pag.click(sel, {force: true, timeout: 60000});
    }
  };
  // A la pestaña Cadenas y esperar a que se vea de verdad (con el editor pintando por software un clic puede tardar).
  const irACadenas = async () => {
    for (let i = 0; i < 3; i++) {
      await pulsar('#pestanas [data-vista=cadenas]');
      if (await pag.waitForFunction(() => document.body.dataset.vista === 'cadenas' && !document.getElementById('cadenas').hidden, null, {timeout: 15000}).then(() => true).catch(() => false)) return;
    }
    throw new Error('la pestaña Cadenas no se abre');
  };
  const abrirApp = async (idioma) => {
    await pag.addInitScript((i) => { try { localStorage.setItem('electric-eye:idioma', i); sessionStorage.clear(); } catch {} }, idioma);
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
    await irACadenas();
    await pag.waitForFunction(() => document.querySelector('#cadenas')?.dataset.listo === '1', null, {timeout: 30000});
  };
  await abrirApp('es');
  const tarjetas = await pag.$$eval('#cad-rejilla [data-cadena]', (ts) => ts.map((t) => t.dataset.cadena));
  if (tarjetas.join() !== ids.join()) fallos.push(`la galería muestra ${tarjetas.join(', ')} y el índice ${ids.join(', ')}`);
  await pag.screenshot({path: `${DIR}/pestana-es.jpg`, type: 'jpeg', quality: 80, timeout: 120000});
  const comprobarAbierta = async (c, formato, idioma, modo) => {
    await pag.waitForFunction(() => document.body.dataset.vista === 'editor', null, {timeout: 15000}).catch(() => {});
    if ((await pag.evaluate(() => document.body.dataset.vista)) !== 'editor') return fallos.push(`${c.id}: «Abrir» no lleva al editor`);
    const p = await pag.evaluate(() => window.eeProyecto());
    const esperado = modo === 'esquema' ? c.esquema.titulo[idioma] : c.titulo[idioma];
    if (p.nombre !== esperado) fallos.push(`${c.id} (${modo}): el editor muestra «${p.nombre}», no «${esperado}»`);
    if (p.opciones?.idioma !== idioma) fallos.push(`${c.id}: el proyecto abierto está en ${p.opciones?.idioma}, no en ${idioma}`);
    const [w, h] = formato === '9x16' ? [1080, 1920] : [1920, 1080];
    if (p.ancho !== w || p.alto !== h) fallos.push(`${c.id}: formato ${p.ancho}×${p.alto}, se pidió ${formato}`);
    if (modo === 'mapa') {
      const n = new Set(p.elementos.filter((e) => e.nodo).map((e) => e.nodo)).size;
      if (n !== validarCadena(c).nodos.length) fallos.push(`${c.id}: el editor tiene ${n} eslabones`);
    } else if (!p.elementos.some((e) => e.tipo === 'esquema')) fallos.push(`${c.id}: el esquema no está en el editor`);
  };
  for (const c of cadenas) {
    await irACadenas();
    await pag.waitForSelector(`#cadenas:not([hidden]) [data-abrir="${c.id}"]`, {state: 'visible', timeout: 30000});
    await pulsar(`#cadenas [data-abrir="${c.id}"]`);
    await comprobarAbierta(c, '16x9', 'es', 'mapa');
  }
  await pag.waitForTimeout(3000);
  await pag.screenshot({path: `${DIR}/editor-es.jpg`, type: 'jpeg', quality: 80, timeout: 120000});
  // 9:16 en inglés (idioma del vídeo) y el esquema.
  await irACadenas();
  await pulsar('#cadenas [data-formato="9x16"]');
  await pulsar('#cadenas [data-idioma="en"]');
  await pulsar(`#cadenas [data-abrir="${cadenas[0].id}"]`);
  await comprobarAbierta(cadenas[0], '9x16', 'en', 'mapa');
  const conEsq = cadenas.find((c) => c.esquema);
  if (conEsq) {
    await irACadenas();
    await pulsar(`#cadenas [data-esquema="${conEsq.id}"]`);
    await comprobarAbierta(conEsq, '9x16', 'en', 'esquema');
  }
  // Pestaña en inglés: ni un texto en español.
  await abrirApp('en');
  const txt = await pag.$eval('#cadenas', (s) => s.innerText);
  for (const es of ['Cadenas de valor', 'Abrir en el editor', 'Esquema', 'eslabones', 'Fuentes (', 'Idioma del vídeo', 'Pedir otra', ...cadenas.map((c) => c.titulo.es)]) {
    if (txt.includes(es)) fallos.push(`pestaña en inglés con texto en español: «${es}»`);
  }
  if (!txt.includes('Open in editor')) fallos.push('pestaña en inglés sin «Open in editor»');
  await pag.screenshot({path: `${DIR}/pestana-en.jpg`, type: 'jpeg', quality: 80, timeout: 120000});
  await pag.waitForTimeout(1500);
  await pag.waitForSelector(`#cadenas:not([hidden]) [data-abrir="${cadenas[1].id}"]`, {state: 'visible', timeout: 30000});
  await pulsar(`#cadenas [data-abrir="${cadenas[1].id}"]`);
  await comprobarAbierta(cadenas[1], '16x9', 'en', 'mapa');
  await pag.close();
  // Un fotograma de render (motor real): la cadena se pinta.
  const rp = await nav.newPage({viewport: {width: 1280, height: 800}});
  await rp.goto(`http://127.0.0.1:${PUERTO}/render.html`);
  await rp.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
  const {proyecto} = cadenaAProyecto(cadenas[2], {formato: '16:9', idioma: 'en'});
  const url = await rp.evaluate(([p]) => window.eeFoto(p, 960, 23), [proyecto]);
  if (!url?.startsWith('data:image/png')) fallos.push('el render no devuelve fotograma');
  else writeFileSync(`${DIR}/render-${cadenas[2].id}-en.png`, Buffer.from(url.split(',')[1], 'base64'));
} catch (e) { fallos.push(String(e?.stack ?? e)); }
console.log(fallos.length ? fallos.join('\n') : `Cadenas: ${ids.length} cadenas con fuente en cada nodo, flujo y cifra; validador estricto; sin mezcla de idiomas; «Abrir» y «Esquema» muestran la cadena en el editor (16:9 ES, 9:16 EN); pestaña en inglés; fotograma de render`);
console.log(`(${((Date.now() - t0) / 1000).toFixed(0)} s) capturas en ${DIR}/`);
await cerrar(fallos.length ? 1 : 0);
