// Cierre de la UX (ux-final, 10-11), con la app real (servidor/iniciar.mjs con el render simulado) a 1440 px, ES y EN:
//   - localizarProyecto (src/proyecto.ts): el Demo cambia de idioma, lo reescrito a mano no se toca y un proyecto guardado
//     sin `traducciones` queda igual;
//   - el proyecto Demo abierto con la interfaz en inglés sale con sus nombres en inglés (lista, pistas, cabecera) y, al
//     volver al español, en español;
//   - inspector de una ruta: «Unidad que viaja» sin texto suelto («Ninguna») bajo la lista y nombres largos en una línea
//     con «…» y el nombre entero en el title;
//   - Exportar vídeo → cola de Renders y la hoja «Renderizar todos» en el idioma de la interfaz, sin mezclar.
// Uso: node scripts/prueba-ux-final.mjs [puerto]   (necesita `npm run build` antes)
import {spawn} from 'node:child_process';
import {existsSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 8862);
const fallos = [];
const TMP = mkdtempSync(join(tmpdir(), 'ux-final-'));
await build({entryPoints: ['src/proyecto.ts'], bundle: true, format: 'esm', platform: 'node', outfile: join(TMP, 'proyecto.mjs'), logLevel: 'error'});
const {localizarProyecto, proyectoDemo} = await import(pathToFileURL(join(TMP, 'proyecto.mjs')).href);

// ── 1. localizarProyecto sin navegador ─────────────────────────────────────────────
{
  const es = proyectoDemo('es'), en = proyectoDemo('en');
  const nombres = (q) => q.elementos.map((e) => e.nombre).join(' | ');
  if (!/Avance en Irak/.test(nombres(es)) || /Advance/.test(nombres(es))) fallos.push(`Demo ES: ${nombres(es)}`);
  if (/Irak|Ficha|Título|Irán|Flota|Objetivo|petroleros/.test(nombres(en)) || en.nombre !== 'Demo — The Gulf') fallos.push(`Demo EN con español: ${en.nombre} · ${nombres(en)}`);
  const titulo = en.elementos.find((e) => e.tipo === 'titulo');
  if (titulo.texto !== 'The Strait of Hormuz') fallos.push(`Título EN: ${titulo.texto}`);
  // Reescrito a mano: no se toca al cambiar de idioma.
  en.elementos[1].nombre = 'Mi país';
  localizarProyecto(en, 'es');
  if (en.elementos[1].nombre !== 'Mi país') fallos.push('localizarProyecto pisó un nombre reescrito a mano');
  if (en.elementos[2].nombre !== 'Avance en Irak' || en.nombre !== 'Demo — El Golfo') fallos.push('localizarProyecto no volvió al español');
  // Proyecto guardado de un usuario (sin traducciones): igual.
  const usuario = JSON.parse(JSON.stringify(es));
  delete usuario.traducciones;
  for (const e of usuario.elementos) delete e.traducciones;
  const antes = JSON.stringify(usuario);
  if (localizarProyecto(usuario, 'en') || JSON.stringify(usuario) !== antes) fallos.push('localizarProyecto cambió un proyecto sin traducciones');
}

// ── 2. La app real ─────────────────────────────────────────────────────────────────
const servidor = spawn(process.execPath, ['servidor/iniciar.mjs'], {stdio: 'ignore', detached: true,
  env: {...process.env, EE_PUERTO: String(PUERTO + 1), EE_PUERTO_WEB: String(PUERTO), EE_SALIDAS: join(TMP, 's'), EE_SALIDAS_LOCAL: join(TMP, 'l'),
    EE_SIN_NAVEGADOR: '1', EE_RENDER_SIMULADO: '60'}});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} rmSync(TMP, {recursive: true, force: true}); process.exit(codigo); };

const ESPANOL = /fotogramas|en cola|puesto|empieza en|quedan|Renderizando|en marcha|Metraje|calculando|Se guarda|Renderizar|Cancelar|Vídeos/;
const INGLES = /frames|queued|position|starts in|left ~|Rendering|running|Footage|estimating|Saved in|Render |Cancel\b|Videos/;
try {
  for (let i = 0; i < 80; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  for (const idioma of ['en', 'es']) {
    const caso = idioma.toUpperCase();
    const pag = await nav.newPage({viewport: {width: 1440, height: 900}});
    pag.on('dialog', (d) => d.accept());
    await pag.goto(`http://127.0.0.1:${PUERTO}/`);
    await pag.click('[data-vista=editor]');
    await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
    const quiere = async (l) => { if (await pag.evaluate(() => document.documentElement.lang) !== l) await pag.evaluate(() => document.getElementById('b-idioma').click()); };
    await quiere(idioma);
    await pag.waitForTimeout(800);
    await pag.evaluate(() => document.getElementById('b-demo').click());
    await pag.waitForFunction(() => document.querySelectorAll('#lista li').length >= 8, null, {timeout: 60000});
    await pag.waitForTimeout(800);
    const lista = () => pag.evaluate(() => [...document.querySelectorAll('#lista li')].map((l) => l.children[1]?.textContent ?? l.textContent).join(' | ')
      + ' || ' + document.getElementById('nombre').value);
    const l1 = await lista();
    if (idioma === 'en' ? /Irak|Ficha|Título|Irán|Flota|Objetivo|petroleros|El Golfo/.test(l1) : /Advance|Counter|Fleet|Target|Tanker|The Gulf/.test(l1)) fallos.push(`${caso}: Demo mezclado: ${l1}`);
    // Cambiar el idioma de la interfaz con el Demo abierto: sus nombres siguen al idioma.
    await quiere(idioma === 'en' ? 'es' : 'en');
    await pag.waitForTimeout(1200);
    const l2 = await lista();
    if (idioma === 'en' ? !/Avance en Irak/.test(l2) : !/Advance into Iraq/.test(l2)) fallos.push(`${caso}→otro idioma: el Demo no cambió: ${l2}`);
    await quiere(idioma);
    await pag.waitForTimeout(1200);

    // Inspector de la ruta: «Unidad que viaja».
    await pag.evaluate(() => [...document.querySelectorAll('#lista li')].find((l) => /petroleros|Tanker/.test(l.textContent))?.click());
    await pag.waitForTimeout(1000);
    const ins = await pag.evaluate(() => {
      const s = document.querySelector('.selector-modelo');
      if (!s) return null;
      const ayuda = s.querySelector('.ayuda');
      const op = [...s.querySelectorAll('option')].find((o) => o.value);
      const cs = op ? getComputedStyle(op) : null;
      return {ayuda: ayuda && !ayuda.hidden ? ayuda.textContent : '', recorte: cs ? `${cs.textOverflow}/${cs.whiteSpace}` : '', title: op?.title ?? ''};
    });
    if (!ins) fallos.push(`${caso}: la ruta no muestra «Unidad que viaja»`);
    else {
      if (/^(Ninguna|None)$/.test(ins.ayuda.trim())) fallos.push(`${caso}: «${ins.ayuda}» suelto bajo la lista de unidades`);
      if (ins.recorte !== 'ellipsis/nowrap' || !ins.title) fallos.push(`${caso}: nombres largos de unidad sin «…» o sin title (${ins.recorte}, «${ins.title}»)`);
    }

    // Exportar vídeo → Renders, en el idioma de la interfaz.
    await pag.click('#b-exportar');
    await pag.waitForTimeout(3000);
    // Pastilla de render en el editor a 1280/1440/1920: la frase entera o la compacta, nunca un texto cortado.
    for (const ancho of [1280, 1440, 1920]) {
      await pag.setViewportSize({width: ancho, height: 900});
      // Espera a que la barra se asiente (fuentes cargadas y pastilla ya compactada si no cabe), con tope de 8 s: con la
      // máquina cargada (puerta completa, carga 6–8) 1,2 s fijos no bastaban y «Exportar» se medía fuera de la barra antes
      // de que la pastilla pasara a su forma corta (14-11; sola pasaba). Si de verdad no cabe, sigue fallando abajo.
      await pag.evaluate(() => document.fonts?.ready);
      await pag.waitForFunction(() => {
        const barra = document.querySelector('.barra')?.getBoundingClientRect();
        const exp = document.getElementById('b-exportar')?.getBoundingClientRect();
        return !barra || !exp || exp.right <= barra.right + 1;
      }, null, {timeout: 8000}).catch(() => {});
      await pag.waitForTimeout(300);
      const pa = await pag.evaluate(() => {
        const p = document.getElementById('render-estado');
        if (!p || p.hidden) return null;
        const largo = p.querySelector('.render-texto'), corto = p.querySelector('.render-corto');
        const visible = (e) => e && getComputedStyle(e).display !== 'none';
        const barra = document.querySelector('.barra')?.getBoundingClientRect();
        const exp = document.getElementById('b-exportar').getBoundingClientRect();
        return {largo: visible(largo) ? largo.textContent : '', cortado: visible(largo) && largo.scrollWidth > largo.clientWidth + 1,
          corto: visible(corto) ? corto.textContent : '', exportarDentro: !barra || exp.right <= barra.right + 1};
      });
      if (!pa) { fallos.push(`${caso} ${ancho} px: no hay pastilla de render en el editor`); continue; }
      if (pa.cortado) fallos.push(`${caso} ${ancho} px: pastilla de render cortada («${pa.largo}»)`);
      if (!pa.largo && !/^(🎬 (\d+ %|⏳)|(✅|⚠️) [\d.?]+ MB)$/.test(pa.corto)) fallos.push(`${caso} ${ancho} px: pastilla compacta sin dato útil («${pa.corto}»)`);
      if (!pa.exportarDentro) fallos.push(`${caso} ${ancho} px: «Exportar» fuera de la barra`);
      console.log(`${caso} ${ancho} px: pastilla «${pa.largo || pa.corto}»`);
    }
    await pag.setViewportSize({width: 1440, height: 900});
    // Exactamente una pestaña con aspecto de activa en cada vista, con el ratón encima de otra (antes el hover
    // imitaba a la activa y, al cambiar el ancho de la barra entre vistas, parecían dos marcadas).
    for (const vista of ['escenarios', 'editor', 'renders']) {
      await pag.click(`[data-vista=${vista}]`);
      await pag.hover('[data-vista=historia]');
      await pag.waitForTimeout(500);
      const marcadas = await pag.evaluate(() => [...document.querySelectorAll('#pestanas [data-vista]')].filter((b) => {
        const cs = getComputedStyle(b);
        return b.getAttribute('aria-selected') === 'true' || !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor);
      }).map((b) => b.dataset.vista));
      if (marcadas.length !== 1 || marcadas[0] !== vista) fallos.push(`${caso} vista ${vista}: pestañas con aspecto de activas: ${marcadas.join(', ')}`);
    }
    await pag.click('[data-vista=renders]');
    await pag.waitForFunction(() => document.querySelector('#renders .ren-fila'), null, {timeout: 30000}).catch(() => fallos.push(`${caso}: Exportar vídeo no llegó a la cola de Renders`));
    await pag.waitForTimeout(2500);
    const ren = await pag.locator('#renders').innerText();
    if (idioma === 'en' ? ESPANOL.test(ren) : INGLES.test(ren)) fallos.push(`${caso}: Renders mezclado: ${ren.replace(/\s+/g, ' ').slice(0, 300)}`);
    // Hoja «Renderizar todos» de la galería de escenarios.
    await pag.click('[data-vista=escenarios]');
    await pag.waitForTimeout(1500);
    await pag.locator('button', {hasText: /Render all|Renderizar todo/}).first().click();
    await pag.waitForTimeout(2500);
    const hoja = await pag.evaluate(() => document.querySelector('.gal-hoja')?.innerText ?? '');
    if (!hoja) fallos.push(`${caso}: la hoja de render no se abrió`);
    else if (idioma === 'en' ? ESPANOL.test(hoja.replace(/Salidas\\Escenarios\\/g, '')) : INGLES.test(hoja)) fallos.push(`${caso}: hoja de render mezclada: ${hoja.replace(/\s+/g, ' ')}`);
    console.log(`${caso}: Demo [${l1.slice(0, 80)}…] · ayuda «${ins?.ayuda ?? '?'}» · ${ins?.recorte} · renders ${ren.split('\n').length} líneas · hoja ${hoja ? 'ok' : 'NO'}`);
    await pag.close();
  }
  await nav.close();
} catch (e) {
  fallos.push(String(e?.stack ?? e));
}
if (fallos.length) {
  console.error('FALLOS:\n- ' + fallos.join('\n- '));
  fin(1);
}
console.log('UX final: Demo bilingüe, inspector de ruta, Exportar → Renders y hoja de render sin mezclar idiomas: OK');
fin(0);
