// Barra superior del editor (docs/APRENDIZAJES.md, regla 8), con clics reales como un usuario, a 1280, 1440 y 1920 px:
//   - cada desplegable de la barra (formato, zona segura, FPS), esté en la barra o plegado en «⋯ Más», se abre y SIGUE
//     abierto (antes la barra se replegaba cada 1,5 s y lo cerraba al instante: «no se dejan usar», 20-10);
//   - al elegir otra opción, el valor llega al proyecto (ancho×alto, fps, zona segura), que es lo que exporta el render;
//   - con la pastilla del render (renderizando, listo, error largo) «Chat» y «Exportar vídeo» siguen enteros en la barra.
// Uso: node scripts/prueba-barra.mjs [puerto] [repeticiones por ancho, por defecto 3]   (necesita `npm run build` antes: sirve dist/ con vite preview)
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5795);
const REPETICIONES = Number(process.argv[3] ?? 3);
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
const PASTILLAS = {
  renderizando: '<span class="render-barra" style="--p:41%"></span><span class="render-texto">🎬 Renderizando 1234/3000 (41 %) · ⏱ 12:05 · quedan ~20:50</span> <button>✕</button>',
  listo: '<span class="render-texto">✅ Listo · 82.6 MB</span> <button>📂</button> <button>✕</button>',
  error: '<span class="render-texto">⚠️ El render falló: no se pudieron descargar las teselas del mapa base tras 3 intentos</span> <button>✕</button>',
};
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const fallos = [];
  for (const ancho of [1280, 1440, 1920]) {
    const pag = await nav.newPage({viewport: {width: ancho, height: 900}});
    await pag.routeWebSocket(/.*/, () => {});
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.click('[data-vista=editor]');
    await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
    await pag.waitForTimeout(3000);
    for (let rep = 1; rep <= REPETICIONES; rep++) for (const id of ['formato', 'zona-segura', 'fps']) {
      const abrirMenu = async () => {
        if (await pag.$eval(`#${id}`, (e) => !!e.closest('#menu-mas')) && await pag.$eval('#menu-mas', (m) => m.hidden)) {
          await pag.click('#b-mas');
          await pag.waitForTimeout(200);
        }
      };
      // Clic real: abre el desplegable nativo y le da el foco. Si el clic no llegó a darle el foco (la barra se recolocó por
      // el cambio anterior justo entre que Playwright mide y pulsa: carrera de la prueba, no del usuario), se repite.
      let sigue = false;
      for (let intento = 0; intento < 3; intento++) {
        await pag.waitForTimeout(600); // que la barra termine de recolocarse tras el cambio anterior
        await abrirMenu();
        await pag.evaluate((id) => {
          window.__enfocado = false;
          document.getElementById(id).addEventListener('focus', () => (window.__enfocado = true), {once: true});
        }, id);
        await pag.click(`#${id}`);
        await pag.waitForTimeout(3500); // más que la comprobación periódica de la barra (1,5 s)
        const r = await pag.evaluate((id) => ({ahora: document.activeElement?.id === id, alguna: window.__enfocado || document.activeElement?.id === id}), id);
        sigue = r.ahora;
        if (r.alguna) break; // tuvo el foco: lo que diga «ahora» es el resultado
        await pag.keyboard.press('Escape');
      }
      if (!sigue) fallos.push(`${ancho} px, vuelta ${rep}: el desplegable #${id} se cierra solo (pierde el foco)`);
      await pag.keyboard.press('Escape');
      await abrirMenu();
      const opciones = await pag.$$eval(`#${id} option`, (os) => os.map((o) => o.value));
      const antes = await pag.$eval(`#${id}`, (e) => e.value);
      const nuevo = opciones.find((v) => v !== antes);
      await pag.selectOption(`#${id}`, nuevo);
      await pag.waitForTimeout(500);
      const p = await pag.evaluate(() => { const p = window.eeProyecto(); return {ancho: p.ancho, alto: p.alto, fps: p.fps, zona: p.zonaSegura}; });
      const llega = id === 'formato' ? `${p.ancho}x${p.alto}` === nuevo : id === 'fps' ? String(p.fps) === nuevo : p.zona === nuevo;
      if (!llega) fallos.push(`${ancho} px: #${id} = ${nuevo} no llega al proyecto (${JSON.stringify(p)})`);
      console.log(`${ancho} px  #${id} (${rep}): ${sigue ? 'sigue abierto' : 'SE CIERRA'} · ${antes} → ${nuevo} ${llega ? 'aplicado' : 'NO APLICADO'}`);
    }
    for (const [fase, html] of Object.entries(PASTILLAS)) {
      await pag.evaluate((html) => { const e = document.getElementById('render-estado'); e.hidden = false; e.innerHTML = html; }, html);
      await pag.waitForTimeout(2000);
      const r = await pag.evaluate(() => {
        const W = document.querySelector('.barra').clientWidth;
        const entero = (id) => { const e = document.getElementById(id); const q = e.getBoundingClientRect(); return !e.closest('#menu-mas') && q.width > 0 && q.left >= 0 && q.right <= W + 1; };
        return {chat: entero('b-chat'), exportar: entero('b-exportar')};
      });
      if (!r.chat || !r.exportar) fallos.push(`${ancho} px, render ${fase}: ${r.chat ? '' : '«Chat» '}${r.exportar ? '' : '«Exportar vídeo» '}fuera de la barra`);
    }
    await pag.close();
  }
  await nav.close();
  console.log(fallos.length ? `\n${fallos.length} fallos:\n  ${fallos.join('\n  ')}` : '\nbarra: desplegables usables y aplicados; Chat y Exportar siempre visibles');
  fin(fallos.length ? 1 : 0);
} catch (e) {
  console.log(String(e));
  fin(1);
}
