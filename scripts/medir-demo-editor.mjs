// Cuánto tarda el editor en responder tras pulsar «Demo» (docs/noche/tareas/c-editor.md), con perfil CDP.
// Sirve dist/ con vite preview (hace falta `npm run build`), abre el editor a 1920×1080 con swiftshader, pulsa Demo y mide:
//   ocupado = ms desde el clic hasta el primer segundo seguido sin tareas largas (> 50 ms) en el hilo principal
//   largas  = suma de tareas largas en ese tramo
// y lista las funciones con más tiempo propio del perfil de CPU.
// Uso: node scripts/medir-demo-editor.mjs [veces=3] [puerto=5823]
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';

const VECES = Number(process.argv[2] ?? 3);
const PUERTO = Number(process.argv[3] ?? 5823);
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (c) => { try { process.kill(-servidor.pid); } catch {} process.exit(c); };
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const res = [];
  for (let v = 0; v < VECES; v++) {
    const ctx = await nav.newContext({viewport: {width: 1920, height: 1080}});
    const pag = await ctx.newPage();
    await pag.routeWebSocket(/.*/, () => {});
    await pag.route(/127\.0\.0\.1:5699\//, (r) => r.fulfill({status: 404, body: ''}));
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.click('[data-vista=editor]');
    await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
    await pag.waitForTimeout(6000);
    const cdp = await ctx.newCDPSession(pag);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', {interval: 1000});
    await pag.evaluate(() => {
      window.__largas = [];
      new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__largas.push([e.startTime, e.duration]))).observe({type: 'longtask'});
    });
    await cdp.send('Profiler.start');
    const t0 = await pag.evaluate(() => { const t = performance.now(); document.getElementById('b-demo').click(); return t; });
    // Espera a 1 s seguido sin tareas largas (máx. 90 s).
    const r = await pag.evaluate(async (t0) => {
      const fin = () => { const l = window.__largas; return l.length ? Math.max(...l.map(([s, d]) => s + d)) : t0; };
      while (performance.now() - t0 < 90000) {
        await new Promise((r) => setTimeout(r, 250));
        if (performance.now() - Math.max(fin(), t0) > 1000) break;
      }
      return {ocupado: Math.round(fin() - t0), largas: Math.round(window.__largas.filter(([s, d]) => s + d > t0).reduce((a, [, d]) => a + d, 0))};
    }, t0);
    const {profile} = await cdp.send('Profiler.stop');
    const dt = (profile.endTime - profile.startTime) / 1000 / profile.samples.length;
    const cuenta = new Map();
    const porId = new Map(profile.nodes.map((n) => [n.id, n]));
    for (const s of profile.samples) cuenta.set(s, (cuenta.get(s) ?? 0) + 1);
    const propio = new Map();
    for (const [id, c] of cuenta) {
      const f = porId.get(id).callFrame;
      const k = `${f.functionName || '(anón)'} ${f.url.split('/').pop()}:${f.lineNumber}`;
      propio.set(k, (propio.get(k) ?? 0) + c * dt);
    }
    const padre = new Map();
    for (const n of profile.nodes) for (const h of n.children ?? []) padre.set(h, n.id);
    if (process.env.PILA) for (const [id, c] of cuenta) {
      const f = porId.get(id).callFrame;
      if (f.functionName !== process.env.PILA || c * dt < 50) continue;
      const pila = [];
      for (let q = padre.get(id); q && pila.length < 8; q = padre.get(q)) { const g = porId.get(q).callFrame; pila.push(`${g.functionName || '?'}:${g.lineNumber}`); }
      console.log(`   pila ${Math.round(c * dt)} ms ${f.functionName} <- ${pila.join(' <- ')}`);
    }
    const top = [...propio].filter(([k]) => !/^\((idle|program|garbage)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 12);
    console.log(`#${v + 1} ocupado ${r.ocupado} ms · largas ${r.largas} ms`);
    for (const [k, ms] of top) console.log(`   ${Math.round(ms).toString().padStart(6)} ms  ${k}`);
    res.push(r);
    await ctx.close();
  }
  const med = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
  console.log(`MEDIANA ocupado ${med(res.map((r) => r.ocupado))} ms · largas ${med(res.map((r) => r.largas))} ms`);
  await nav.close();
  fin(0);
} catch (e) {
  console.error(e);
  fin(1);
}
