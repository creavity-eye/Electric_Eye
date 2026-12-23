#!/usr/bin/env node
// Humo y polvo suaves contra el suelo, la mesa y las fachadas (plan three-brutal, tarea 2, 23-12; src/particulas-suaves.ts).
// Las bocanadas son cuadros de cara a la cámara: sin suavizar, el suelo o la pared que cruza su plano las corta en una
// recta. En las fotos del despegue del IFT-5 (referencias/llamas/despegue-nube-ift5.jpg, despegue-columna-ift5.jpg y la
// serie serie-ift5-despegue) y en el polvo de los impactos (referencias/humo/FUENTES.md) la base de la nube no tiene borde:
// se ensancha y se aclara sobre el suelo. En el banco (scripts/humo-suave-banco: suelo que escribe profundidad como el
// relieve de MapLibre, la torre y la mesa, una manzana con su fachada), la versión de main («antes», servida con
// LLAMAS_ANTES) y la de ahora en el MISMO navegador:
//  1. Calibración: execution/detector_bache.py (contacto_recto: corte recto y abrupto con la nube encima) da 0,03–0,18 a
//     los referentes reales (despegue del IFT-5, polvo de un mortero y cortina de humo de DVIDS; rango del real ≤ BORDE_MAX).
//  2. La nube del despegue (caja del sujeto «nube del despegue» que anota el motor) y el humo de un impacto contra una
//     fachada: el corte recto del contacto (medido contra el mismo fotograma sin partículas) queda en el rango del real;
//     con main (malo conocido) se sale.
//  3. Fotogramas sin partículas: idénticos byte a byte con y sin el suavizado.
//  4. Coste: el banco de llamas en el despegue (la nube entera en cuadro) cuesta ≤ +5 % que main.
// Uso: node scripts/prueba-humo-suave.mjs [--puerto=5211] [--antes=main] [--salida=.tmp/prueba-humo-suave]
import {spawn, spawnSync} from 'node:child_process';
import {mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const op = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const PUERTO = +op('puerto', 5211);
const ANTES = op('antes', 'main');
const SAL = resolve(RAIZ, op('salida', '.tmp/prueba-humo-suave'));
/** Rango del real (referentes, parte 1) y holgura: el contacto suave no da tramos rectos largos. */
const BORDE_MAX = 0.25;
let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };
const MEDIR = `
import sys, json
sys.path.insert(0, 'execution')
import detector_bache as D
from PIL import Image
r = []
for ruta, solo, masc, caja in json.loads(sys.argv[1]):
    im = Image.open(ruta).convert('RGB')
    x0, y0, x1, y1 = caja[0] * im.width, caja[1] * im.height, caja[2] * im.width, caja[3] * im.height
    mx, my = (x1 - x0) * 0.15, (y1 - y0) * 0.15
    c = (int(max(0, x0 - mx)), int(max(0, y0 - my)), int(min(im.width, x1 + mx)), int(min(im.height, y1 + my)))
    a, b = solo.replace('.png', '-caja.png'), masc.replace('.png', '-caja.png')
    Image.open(solo).convert('RGB').crop(c).save(a)
    Image.open(masc).convert('RGB').crop(c).save(b)
    r.append(D.contacto_recto(a, capa=True, mascara=b, lados=1 if 'nube' in ruta else 4))
print(json.dumps(r))
`;
const medir = (lista) => {
  const r = spawnSync('python3', ['-c', MEDIR, JSON.stringify(lista)], {cwd: RAIZ, encoding: 'utf8', maxBuffer: 64 << 20});
  if (r.status !== 0) throw new Error(r.stderr.slice(-800));
  return JSON.parse(r.stdout.trim().split('\n').pop());
};

// ── 1. Referentes reales ────────────────────────────────────────────────────────────────────────────────────────
const REFS = ['referencias/llamas/despegue-nube-ift5.jpg', 'referencias/llamas/despegue-columna-ift5.jpg',
  ...[1, 6, 12, 18, 24].map((i) => `referencias/llamas/serie-ift5-despegue/f${String(i).padStart(2, '0')}.jpg`),
  // DVIDS (dominio público, referencias/humo/FUENTES.md): el polvo de un disparo y una cortina de humo sobre el suelo.
  'referencias/humo/dvids-mortero-t12.jpg', 'referencias/humo/dvids-vado-t14.jpg', 'referencias/humo/dvids-vado-t18.jpg'];
{
  const r = spawnSync('python3', ['-c', `
import sys, json; sys.path.insert(0, 'execution')
import detector_bache as D
print(json.dumps([D.contacto_recto(f, lados=1) for f in sys.argv[1:]]))`, ...REFS], {cwd: RAIZ, encoding: 'utf8'});
  const v = JSON.parse(r.stdout.trim());
  ok(v.every((x) => x <= BORDE_MAX), `referentes reales (IFT-5 y DVIDS): corte recto ${v.join(' · ')} ≤ ${BORDE_MAX}`);
}

// ── 2–4. Banco: antes (main) y ahora ─────────────────────────────────────────────────────────────────────────────
rmSync(SAL, {recursive: true, force: true});
mkdirSync(SAL, {recursive: true});
const vite = (puerto, env) => spawn('npx', ['vite', '--config', 'scripts/llamas-vite.config.ts', '--port', String(puerto), '--strictPort', '--host', '127.0.0.1'],
  {cwd: RAIZ, stdio: 'ignore', detached: true, env: {...process.env, ...env}});
const srvs = [vite(PUERTO, {LLAMAS_ANTES: ''}), vite(PUERTO + 1, {LLAMAS_ANTES: ANTES})];
const URL = {ahora: `http://127.0.0.1:${PUERTO}`, antes: `http://127.0.0.1:${PUERTO + 1}`};
let nav;
try {
  for (const u of Object.values(URL)) {
    let listo = false;
    for (let i = 0; i < 240 && !listo; i++) {
      listo = await fetch(`${u}/scripts/humo-suave-banco/index.html`).then((x) => x.ok).catch(() => false);
      if (!listo) await new Promise((x) => setTimeout(x, 500));
    }
    if (!listo) throw new Error(`vite no respondió en ${u}`);
  }
  nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  const pintar = async (base, ruta, w, h) => {
    const pag = await nav.newPage({viewport: {width: w, height: h}});
    try {
      await pag.goto(`${base}${ruta}`, {waitUntil: 'commit', timeout: 300000});
      await pag.waitForFunction(() => window.listo === true || window.error, null, {timeout: 900000});
      const err = await pag.evaluate(() => window.error);
      if (err) throw new Error(err.slice(0, 400));
      return await pag.evaluate(() => ({fotos: window.fotos, ms: window.ms, caja: window.caja}));
    } finally { await pag.close(); }
  };
  const guardar = (nombre, url) => {
    const f = join(SAL, nombre);
    writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
    return f;
  };
  // 2–3. Nube del despegue y humo contra la fachada; el mismo fotograma sin partículas (fondo de la medida) es idéntico.
  for (const toma of args.includes('--solo-coste') ? [] : ['nube', 'fachada']) {
    const r = {};
    const fondo = {};
    for (const v of ['antes', 'ahora']) {
      const pag = (extra) => pintar(URL[v], `/scripts/humo-suave-banco/index.html?toma=${toma}&n=2&w=960&h=540${extra}`, 960, 540);
      const b = await pag('&sin=1');
      fondo[v] = b.fotos;
      const x = await pag('');
      const solo = await pag('&solo=1');
      const masc = await pag('&mascara=1');
      ok(!!x.caja, `${toma} (${v}): caja del sujeto anotada ${JSON.stringify(x.caja?.map((c) => +c.toFixed(3)))}`);
      b.fotos.forEach((u, i) => guardar(`${toma}-${v}-${i}-sin.png`, u));
      r[v] = medir(x.fotos.map((u, i) => [guardar(`${toma}-${v}-${i}.png`, u), guardar(`${toma}-${v}-${i}-solo.png`, solo.fotos[i]),
        guardar(`${toma}-${v}-${i}-mascara.png`, masc.fotos[i]), x.caja]));
    }
    ok(fondo.antes.every((f, i) => f === fondo.ahora[i]), `${toma} sin partículas: fotogramas idénticos byte a byte a main`);
    const peor = (a) => Math.max(...a);
    ok(peor(r.ahora) <= BORDE_MAX, `${toma}: corte recto en el contacto ${r.ahora.join(' · ')} ≤ ${BORDE_MAX} (rango del real)`);
    ok(peor(r.antes) > BORDE_MAX, `${toma}: main (malo conocido) se sale: ${r.antes.join(' · ')} > ${BORDE_MAX}`);
  }
  // 4. Coste del banco de llamas en el despegue (dos rondas alternas en el mismo navegador; la mejor de cada versión).
  const ms = {antes: [], ahora: []};
  for (let ronda = 0; ronda < 3; ronda++) {
    for (const v of ronda % 2 ? ["ahora", "antes"] : ["antes", "ahora"]) {
      const x = await pintar(URL[v], '/scripts/llamas-banco/index.html?toma=despegue&n=8&w=560&h=560', 560, 560);
      ms[v].push(x.ms);
      if (ronda === 0) guardar(`coste-despegue-${v}.png`, x.fotos[x.fotos.length - 1]);
    }
  }
  const a = Math.min(...ms.antes), b = Math.min(...ms.ahora);
  ok(b <= a * 1.05, `coste del despegue en el banco de llamas: ${b.toFixed(0)} ms frente a ${a.toFixed(0)} ms de main (×${(b / a).toFixed(3)} ≤ ×1,05)`);
} catch (x) {
  ok(false, `banco: ${x.message}`);
} finally {
  await nav?.close();
  for (const s of srvs) { try { process.kill(-s.pid); } catch {} }
}
console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
