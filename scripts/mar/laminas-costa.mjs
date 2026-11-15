// Láminas antes/después de la costa viva (src/costa-viva.ts) a escala de ciudad y despegue: Necoclí, Boca Chica, Ormuz y
// Taiwán, en un estilo foto (hiperreal) y uno gráfico (atlas). «Antes» = opciones.costaViva false. Cada lámina pone
// los dos fotogramas lado a lado y añade un recorte ampliado de la orilla.
// Uso: node scripts/mar/laminas-costa.mjs <puerto> <carpeta-dist> <salida> [--clip]   (dist hecho con `vite build`)
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const [PUERTO = '9003', DIST = 'dist', SALIDA = 'docs/img/brutal'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const CLIP = process.argv.includes('--clip');
mkdirSync(SALIDA, {recursive: true});
const tmp = join(SALIDA, '.tmp-costa');
mkdirSync(tmp, {recursive: true});

const toma = (centro, zoom, inclinacion, rumbo) => [{id: 'k0', t: 0, centro, zoom, rumbo, inclinacion, curva: 'suave', vuelo: false}];
export const CASOS_COSTA = [
  {nombre: 'necocli', cam: [[-76.787, 8.428], 14.2, 50, 20]},
  {nombre: 'boca-chica', cam: [[-97.152, 25.99], 13.6, 45, 90]},
  {nombre: 'ormuz', cam: [[56.29, 27.165], 13.6, 45, 10]},
  {nombre: 'taiwan', cam: [[120.155, 23.0], 13.4, 45, -60]},
  // Vieux Port (Marsella) a escala de calle: agua de dársena oscura como la ortofoto, pantalanes de la foto visibles (12-11).
  {nombre: 'vieux-port', cam: [[5.3705, 43.2945], 16.2, 35, 0]},
];
const ESTILOS = (process.env.ESTILOS ?? 'hiperreal,atlas').split(',');
const guardar = (ruta, url) => writeFileSync(ruta, Buffer.from(url.split(',')[1], 'base64'));

const servidor = spawn('npx', ['vite', 'preview', '--outDir', DIST, '--port', PUERTO, '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
let nav, codigo = 0;
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const ctx = await nav.newContext({viewport: {width: 1280, height: 800}});
  const ed = await ctx.newPage();
  await ed.routeWebSocket(/.*/, () => {});
  await ed.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
  await ed.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
  const base = await ed.evaluate(() => window.eeProyecto());
  await ed.close();
  const rp = await ctx.newPage();
  rp.on('pageerror', (e) => console.log('pageerror', String(e)));
  rp.on('console', (m) => { if (m.type() === 'error' && /costa/.test(m.text())) console.log('consola', m.text()); });
  await rp.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await rp.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});
  const proyecto = (estilo, cam, costa) => ({...structuredClone(base), nombre: `costa-${estilo}`, estilo, preset: null,
    ancho: 1920, alto: 1080, duracion: 6, elementos: [],
    opciones: {...base.opciones, idioma: 'es', ciudades: false, costaViva: costa, ciudadHora: 16.5}, camara: toma(...cam)});
  const fotos = (p, ts) => rp.evaluate(([p, ts]) => window.eeFotos(p, 960, ts), [p, ts]);
  for (const caso of CASOS_COSTA.filter((c) => !process.env.CASO || c.nombre === process.env.CASO)) {
    for (const estilo of ESTILOS) {
      const [a] = await fotos(proyecto(estilo, caso.cam, false), [2]);
      // Dos veces el mismo t: la segunda con todas las teselas de costa ya cargadas.
      await fotos(proyecto(estilo, caso.cam, true), [2]);
      const [d] = await fotos(proyecto(estilo, caso.cam, true), [2]);
      const fa = join(tmp, `${caso.nombre}-${estilo}-a.jpg`), fd = join(tmp, `${caso.nombre}-${estilo}-d.jpg`);
      guardar(fa, a.url);
      guardar(fd, d.url);
      const r = spawnSync('python3', ['scripts/mar/lamina_costa.py', fa, fd, join(SALIDA, `costa-${caso.nombre}-${estilo}.jpg`),
        `${caso.nombre} - ${estilo}`]);
      if (r.status) { console.log(String(r.stderr)); codigo = 1; }
      if (CLIP && estilo === ESTILOS[0]) {
        const dir = join(tmp, `clip-${caso.nombre}`);
        mkdirSync(dir, {recursive: true});
        const ts = Array.from({length: 60}, (_, k) => +(2 + k / 30).toFixed(4));
        for (let i = 0; i < ts.length; i += 15) {
          const rr = await fotos(proyecto(estilo, caso.cam, true), ts.slice(i, i + 15));
          rr.forEach((x, k) => guardar(join(dir, `${String(i + k).padStart(3, '0')}.jpg`), x.url));
        }
      }
      console.log(`lámina ${caso.nombre} ${estilo}`);
    }
  }
} catch (e) {
  console.log(`error: ${e?.stack ?? e}`);
  codigo = 1;
} finally {
  await nav?.close();
  try { process.kill(-servidor.pid); } catch {}
  if (!process.env.GUARDAR_TMP) rmSync(tmp, {recursive: true, force: true});
}
process.exit(codigo);
