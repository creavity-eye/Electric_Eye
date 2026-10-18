// Comprobación automática del modo reel (docs/REELS-ESPECIFICACION.md §8, puntos 1–7): renderiza fotogramas de los
// reels de la galería con el motor real (dist/render.html, window.eeFoto) y lee las cajas de texto que el overlay y el
// motor de rótulos han pintado (window.eeTextosReel, src/reel.ts, en px de un cuadro de 1080×1920). Falla si:
//   - un texto sale de la caja segura (x 120–960, y 290–1248) o invade la banda de botones (x > 888 con y > 840),
//   - dos textos se solapan (texto cortado o tapado),
//   - un rótulo baja de 40 px, la leyenda de 34 o la fuente de 30,
//   - hay más de 4 textos de mapa a la vez,
//   - la leyenda no está exactamente en (120, 1060, 760×140) o se mueve entre fotogramas.
// La única excepción documentada: la fuente, si necesita una segunda línea, puede bajar hasta y 1290.
// Uso: node scripts/comprobar-reel.mjs [puerto]   (necesita `npm run build` antes: sirve dist/ con vite preview)
import {spawn} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5790);
const CASOS = {iran: [6.6, 17.6, 28.6, 39.6], taiwan: [6.3, 16.8, 27.3, 37.8], 'ormuz-flota': [6, 16.4, 26.7, 36.9], 'ucrania-2026': [5, 13, 21, 31.5]};
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
// Se mata el grupo entero (npx + vite): matar solo npx dejaba vite vivo en el puerto, sirviendo un dist/ viejo en la
// siguiente pasada (y --strictPort hacía fallar al nuevo), con lo que la comprobación esperaba hasta agotar el tiempo.
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
try {
  for (let i = 0; i < 60; i++) {
    const ok = await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false);
    if (ok) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function' && typeof window.eeTextosReel === 'function', null, {timeout: 180000});
  const fallos = [];
  const choca = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  for (const [esc, ts] of Object.entries(CASOS)) {
    const ruta = `public/escenarios/${esc}.9x16.json`;
    if (!existsSync(ruta)) continue;
    const p = JSON.parse(readFileSync(ruta, 'utf8'));
    let leyenda = null;
    for (const t of ts) {
      const cajas = await pag.evaluate(async ([p, t]) => { await window.eeFoto(p, 304, t); return window.eeTextosReel(); }, [p, t]);
      const donde = `${esc} t=${t}`;
      for (const c of cajas) {
        const [x0, y0, x1, y1] = c.caja;
        const abajo = c.tipo === 'fuente' ? 1290 : 1248;
        if (x0 < 119.5 || x1 > 960.5 || y0 < 289.5 || y1 > abajo + 0.5) fallos.push(`${donde}: «${c.texto}» (${c.tipo}) fuera de la caja segura [${c.caja}]`);
        if (c.tipo !== 'leyenda' && c.tipo !== 'fuente' && x1 > 888.5 && y1 > 840) fallos.push(`${donde}: «${c.texto}» invade la banda de botones`);
        const minimo = {rotulo: 40, cartela: 40, leyenda: 34, fuente: 30, fecha: 40, titulo: 40}[c.tipo] ?? 30;
        if (c.px < minimo - 0.5) fallos.push(`${donde}: «${c.texto}» a ${c.px.toFixed(1)} px (< ${minimo})`);
      }
      for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
        if (choca(cajas[i].caja, cajas[j].caja)) fallos.push(`${donde}: «${cajas[i].texto}» y «${cajas[j].texto}» se solapan`);
      }
      const mapa = cajas.filter((c) => c.tipo === 'rotulo' || c.tipo === 'cartela').length;
      if (mapa > 4) fallos.push(`${donde}: ${mapa} textos de mapa a la vez (> 4)`);
      const ley = cajas.find((c) => c.tipo === 'leyenda');
      if (ley) {
        const k = ley.caja.map((v) => Math.round(v)).join(',');
        if (k !== '120,1060,880,1200') fallos.push(`${donde}: la leyenda está en [${k}], no en 120,1060,880,1200`);
        if (leyenda && leyenda !== k) fallos.push(`${donde}: la leyenda se ha movido (${leyenda} → ${k})`);
        leyenda = k;
      }
      console.log(`${donde}: ${cajas.length} textos (${mapa} de mapa)`);
    }
  }
  await nav.close();
  console.log(fallos.length ? `\n${fallos.length} fallos:\n  ${fallos.join('\n  ')}` : '\nreel sin textos cortados, solapados ni leyenda movida');
  fin(fallos.length ? 1 : 0);
} catch (e) {
  console.log(String(e));
  fin(1);
}
