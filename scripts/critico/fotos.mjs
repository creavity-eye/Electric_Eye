// Fotogramas de un proyecto con el motor real del render (render.html → eeFotosCine) y las cajas de texto de cada uno.
// Uso: node scripts/critico/fotos.mjs <proyecto.json> <salida-dir> <t1,t2,…> [--puerto=9050] [--ancho=960]
// Arranca su propio Vite (si no hay uno en el puerto) y lo cierra. Escribe <salida>/f-<t>.png y <salida>/textos.json.
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const [proy, sal, lista] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const puerto = Number(opt('puerto', 9050));
const ancho = Number(opt('ancho', 960));
const ts = lista.split(',').map(Number);
mkdirSync(sal, {recursive: true});
export const abrirVite = async (puerto) => {
  try { await fetch(`http://127.0.0.1:${puerto}/render.html`); return () => {}; } catch { /* arrancar */ }
  const vite = spawn('npx', ['vite', '--port', String(puerto), '--strictPort', '--host', '127.0.0.1'], {cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'], detached: true});
  await new Promise((ok, mal) => {
    const t = setTimeout(() => mal(new Error('Vite no arranca')), 120000);
    vite.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(t); ok(); } });
  });
  return () => { try { process.kill(-vite.pid, 'SIGTERM'); } catch { /* ya */ } };
};
const cerrar = await abrirVite(puerto);
const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((p) => existsSync(p));
const nav = await chromium.launch({executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
try {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  pag.setDefaultTimeout(1800000);
  pag.on('console', (m) => { if (process.env.EE_LOG) console.log('[pág]', m.text()); });
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`http://127.0.0.1:${puerto}/render.html`, {waitUntil: 'load', timeout: 300000});
  await pag.waitForFunction(() => typeof window.eeFotosCine === 'function', null, {timeout: 300000});
  const p = JSON.parse(readFileSync(resolve(proy), 'utf8'));
  const v = p.ancho >= p.alto;
  const q = {...p, ancho: v ? ancho : Math.round(ancho * 9 / 16), alto: v ? Math.round(ancho * 9 / 16) : ancho};
  const r = await pag.evaluate(async ([q, ts]) => window.eeFotosCine(q, q.ancho, ts, true), [q, ts]);
  const textos = [];
  r.forEach((f, i) => {
    const img = f.imagen ?? f.url ?? f.dataUrl;
    if (img) writeFileSync(join(sal, `f-${ts[i]}.png`), Buffer.from(String(img).split(',')[1], 'base64'));
    textos.push({t: ts[i], ancho: q.ancho, alto: q.alto, ...Object.fromEntries(Object.entries(f).filter(([k]) => !['imagen', 'url', 'dataUrl'].includes(k)))});
  });
  writeFileSync(join(sal, 'textos.json'), JSON.stringify(textos, null, 1));
  console.log('OK', r.length, Object.keys(r[0] ?? {}));
} finally { await nav.close(); cerrar(); }
