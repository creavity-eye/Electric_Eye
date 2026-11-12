// Revisión fotograma a fotograma del tramo espacial del reel Necoclí → ISS (proyecto cine-graficos necocli-iss):
// renderiza cada PASO s entre DESDE y el final, en 16:9 y 9:16, ES y EN, y guarda cada fotograma, sus textos y el
// estado de la misión (JSON) y una hoja por variante para revisarla con Read contra los referentes reales.
// Uso: node scripts/espacio/revisar-necocli-iss.mjs [--desde=30] [--hasta=66] [--paso=1] [--puerto=8977]
//      [--tiempos=36,40,…] [--formatos=16x9,9x16] [--idiomas=es,en] [--salida=.tmp/necocli-iss]
// (arranca su propio Vite en ese puerto; en máquina compartida, envolver en `flock /tmp/claude-0/chromium.lock`).
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const desde = Number(arg('desde', 30)), hasta = Number(arg('hasta', 66)), paso = Number(arg('paso', 1));
const puerto = Number(arg('puerto', 8977));
const formatos = arg('formatos', '16x9,9x16').split(',');
const idiomas = arg('idiomas', 'es,en').split(',');
const SAL = join(RAIZ, arg('salida', '.tmp/necocli-iss'));
mkdirSync(SAL, {recursive: true});
const leer = (n) => JSON.parse(readFileSync(join(RAIZ, 'scripts', 'cine-graficos', 'proyectos', `${n}.json`), 'utf8'));
const localizar = (p, idioma) => {
  const q = structuredClone(p);
  q.opciones = {...q.opciones, idioma};
  for (const e of q.elementos) for (const [k, v] of Object.entries(e.traducciones?.[idioma] ?? {})) e[k] = v;
  return q;
};
const ts = arg('tiempos', '') ? arg('tiempos', '').split(',').map(Number) : [];
if (!ts.length) for (let t = desde; t <= hasta + 1e-6; t += paso) ts.push(+t.toFixed(2));

const vite = spawn('npx', ['vite', '--port', String(puerto), '--strictPort', '--host', '127.0.0.1'], {cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'], detached: true});
const cerrar = () => { try { process.kill(-vite.pid, 'SIGTERM'); } catch { /* ya cerrado */ } };
process.on('exit', cerrar);
await new Promise((ok, mal) => {
  const t = setTimeout(() => mal(new Error('Vite no arranca')), 90000);
  vite.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(t); ok(); } });
});
const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
try {
  // Una página por variante: con varias seguidas en la misma, SwiftShader perdía el contexto WebGL (mapa congelado).
  for (const f of formatos) for (const idioma of idiomas) {
    const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
    pag.on('pageerror', (e) => console.log('ERROR página:', e.message));
    pag.on('console', (m) => { if (/órbita|espacio|estaciones|GIBS|error|webgl|context/i.test(m.text()) || m.type() === 'error') console.log('consola:', m.text().slice(0, 200)); });
    await pag.routeWebSocket(/.*/, () => {});
    await pag.goto(`http://127.0.0.1:${puerto}/render.html`, {waitUntil: 'load'});
    await pag.waitForFunction(() => typeof window.eeFotosCine === 'function', null, {timeout: 180000});
    const p = localizar(leer(`necocli-iss.${f}`), idioma);
    const q = {...p, ancho: p.ancho > p.alto ? 960 : 540, alto: p.ancho > p.alto ? 540 : 960};
    const t0 = Date.now();
    const fr = await pag.evaluate(async ([q, ts]) => {
      // Cámara del mapa de cada fotograma (para medir saltos de plano en la subida al espacio).
      const vistas = [];
      window.eeMapaFotograma = (m, t) => {
        const c = m.getCenter();
        vistas.push({t, zoom: +m.getZoom().toFixed(3), centro: [+c.lng.toFixed(5), +c.lat.toFixed(5)], rumbo: +m.getBearing().toFixed(2),
          inclinacion: +m.getPitch().toFixed(2), elevacion: Math.round(m.getCenterElevation?.() ?? 0)});
      };
      const r = await window.eeFotosCine(q, q.ancho / 1.7778, ts, true);
      delete window.eeMapaFotograma;
      return r.map((x) => ({...x, mapa: vistas.find((v) => v.t === x.t) ?? null}));
    }, [q, ts]);
    const dir = join(SAL, `${f}-${idioma}`);
    mkdirSync(dir, {recursive: true});
    const meta = [];
    for (const x of fr) {
      if (x.url) writeFileSync(join(dir, `t${String(x.t.toFixed(1)).padStart(4, '0')}.jpg`), Buffer.from(x.url.split(',')[1], 'base64'));
      const {url, ...resto} = x;
      meta.push(resto);
    }
    writeFileSync(join(dir, 'meta.json'), JSON.stringify(meta, null, 1));
    // Hoja de contactos (6 columnas) con la marca de tiempo.
    const hoja = await pag.evaluate(async ([fr, vertical]) => {
      const W = vertical ? 180 : 320, H = vertical ? 320 : 180, cols = vertical ? 8 : 6, filas = Math.ceil(fr.length / cols);
      const c = document.createElement('canvas');
      c.width = cols * W; c.height = filas * H;
      const x = c.getContext('2d');
      x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height);
      for (const [i, f] of fr.entries()) {
        if (!f.url) continue;
        const im = new Image(); im.src = f.url; await im.decode();
        const cx = (i % cols) * W, cy = Math.floor(i / cols) * H;
        x.drawImage(im, cx, cy, W, H);
        x.fillStyle = '#000b'; x.fillRect(cx + 4, cy + 4, 56, 20);
        x.fillStyle = '#fff'; x.font = 'bold 14px sans-serif'; x.fillText(`t=${f.t}`, cx + 8, cy + 19);
      }
      return c.toDataURL('image/jpeg', 0.85);
    }, [fr, f === '9x16']);
    writeFileSync(join(SAL, `hoja-${f}-${idioma}.jpg`), Buffer.from(hoja.split(',')[1], 'base64'));
    await pag.close();
    console.log(`${f} ${idioma}: ${fr.length} fotogramas en ${((Date.now() - t0) / 1000).toFixed(0)} s → ${dir}`);
  }
} finally {
  await nav.close();
  cerrar();
}
process.exit(0);
