// Mini prueba de navegador (< 1 min): el indicador «Guardando en: …» tiene su franja y no se cruza con nada visible
// en Escenarios, Historia y Editor, a 1280 y 1920 de ancho.
//   node scripts/prueba-indicador-salidas.mjs [puerto_base] [carpeta_capturas]
// Usa dist/ (npm run build antes). Con carpeta_capturas guarda salidas-indicador-<vista>-<ancho>.jpg.
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const BASE = Number(process.argv[2] ?? 5292);
const CAPTURAS = process.argv[3];
const WEB = BASE, PUENTE = BASE + 1;
const servidor = spawn(process.execPath, ['servidor/iniciar.mjs'], {stdio: 'ignore', detached: true,
  env: {...process.env, EE_SIN_NAVEGADOR: '1', EE_PUERTO: String(PUENTE), EE_PUERTO_WEB: String(WEB)}});
const parar = () => { try { process.kill(-servidor.pid); } catch {} };
let fallos = 0;
try {
  for (let i = 0; i < 60 && !(await fetch(`http://127.0.0.1:${WEB}/`).then((r) => r.ok).catch(() => false)); i++)
    await new Promise((r) => setTimeout(r, 500));
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const nav = await chromium.launch({...(exe ? {executablePath: exe} : {channel: 'chrome'}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  if (CAPTURAS) mkdirSync(CAPTURAS, {recursive: true});
  for (const ancho of [1280, 1920]) {
    const pag = await nav.newPage({viewport: {width: ancho, height: ancho === 1280 ? 720 : 1080}});
    // Estado de Windows con D (texto largo, el caso real); el resto del puente es el de verdad.
    await pag.route('**/salud', (r) => r.fulfill({contentType: 'application/json', headers: {'access-control-allow-origin': '*'},
      body: JSON.stringify({ok: true, salidas: 'D:\\Electric Eye (Carpeta Madre)\\Salidas', estado: {usando: 'D:\\Electric Eye (Carpeta Madre)\\Salidas',
        dNoDisponible: false, texto: 'Guardando en: D:\\Electric Eye (Carpeta Madre)\\Salidas'}})}));
    await pag.goto(`http://127.0.0.1:${WEB}/?puente=${PUENTE}`, {waitUntil: 'load'});
    await pag.waitForFunction(() => document.querySelector('#indicador-salidas .is-texto')?.textContent?.includes('D:'), null, {timeout: 30000});
    for (const vista of ['escenarios', 'historia', 'editor']) {
      // Clic por código: con el mapa por software (sin GPU) Playwright no da por «estable» el botón a 1920.
      await pag.evaluate((v) => document.querySelector(`#pestanas [data-vista="${v}"]`).click(), vista);
      await pag.waitForTimeout(1500);
      const cruces = await pag.evaluate(() => {
        const caja = document.getElementById('indicador-salidas');
        const a = caja.getBoundingClientRect();
        const fuera = [];
        for (const e of document.body.querySelectorAll('*')) {
          if (caja.contains(e) || e.contains(caja)) continue;
          const r = e.getBoundingClientRect();
          if (r.width < 2 || r.height < 2) continue;
          const st = getComputedStyle(e);
          if (st.visibility === 'hidden' || st.display === 'none' || Number(st.opacity) === 0) continue;
          // Recortado por un padre con scroll: lo que cuenta es lo que se ve en pantalla.
          let vis = {l: r.left, t: r.top, r: r.right, b: r.bottom};
          for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
            const sp = getComputedStyle(p);
            if (sp.overflow !== 'visible' || sp.overflowY !== 'visible') {
              const q = p.getBoundingClientRect();
              vis = {l: Math.max(vis.l, q.left), t: Math.max(vis.t, q.top), r: Math.min(vis.r, q.right), b: Math.min(vis.b, q.bottom)};
            }
          }
          if (vis.r - vis.l < 1 || vis.b - vis.t < 1) continue;
          if (vis.l < a.right && vis.r > a.left && vis.t < a.bottom - 0.5 && vis.b > a.top + 0.5)
            fuera.push(`${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : ''}`);
        }
        return [...new Set(fuera)].slice(0, 8);
      });
      const nombre = `${vista} a ${ancho}`;
      if (cruces.length) { fallos++; console.log(`  MAL ${nombre}: se cruza con ${cruces.join(', ')}`); }
      else console.log(`  ok  ${nombre}`);
      // Capturas solo a 1280 (a 1920 el mapa por software tarda demasiado); si una tarda, no es un fallo del indicador.
      if (CAPTURAS && ancho === 1280) await pag.screenshot({path: join(CAPTURAS, `salidas-indicador-${vista}-${ancho}.jpg`), type: 'jpeg', quality: 80, timeout: 60000})
        .catch((e) => console.log(`  (sin captura de ${nombre}: ${e.message.split('\n')[0]})`));
    }
    await pag.close();
  }
  await nav.close();
} catch (e) {
  fallos++;
  console.log(`  MAL ${e.message}`);
} finally {
  parar();
}
console.log(fallos ? `\n${fallos} vista(s) mal.` : '\nIndicador de salidas: no tapa nada.');
process.exit(fallos ? 1 : 0);
