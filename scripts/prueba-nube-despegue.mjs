#!/usr/bin/env node
// Nube del despegue de Starship con la luz de las fotos del IFT-5 (encargo three-nube-despegue, 23-12; regla 10: juez
// absoluto). En main la nube del reel Necoclí → ISS (t3–6) era una alfombra crema homogénea: luz p95 − p5 0,25–0,29 y
// p95 0,80 (nada casi blanco), un 2 % de sombra gris; en las fotos del IFT-5 (referencias/llamas/encendido-ift5.jpg,
// despegue-nube-ift5.jpg, despegue-columna-ift5.jpg, Jurvetson CC BY 2.0; contornos marcados a mano en
// referencias/llamas/nube-despegue.json) la nube junto a la mesa está ENCENDIDA por la llama (amarillo-naranja casi blanco)
// y lejos y en sombra se oscurece a gris pardo (p95 − p5 0,30–0,70, p95 0,93–1,0, 23–26 % bajo Y' 0,45 en la nube del
// suelo). Ahora la luz de la nube sale de src/luz-nube.ts (sombra propia hacia el sol, cielo y la llama como fuente con
// la nube de por medio), en la nube del Starship, en la de los demás cohetes y en el aterrizaje.
//  0. src/luz-nube.ts en node: la nube de por medio apaga la llama y el sol (con y sin muro), la caída con la distancia,
//     el color relativo deja igual una bocanada al sol sin nada encima y sin sol no toca el color.
//  1. Referentes reales: execution/medir_nube.py dentro de los rangos que usa la prueba.
//  2. Banco (scripts/humo-suave-banco, toma=nube, t 3 / 4,5 / 6 s del vídeo): la nube de ahora en el rango del real y la
//     de main (malo conocido, servida con LLAMAS_ANTES) fuera.
//  3. Fotogramas sin partículas: idénticos byte a byte a main.
//  4. Coste: el banco de llamas en el despegue cuesta ≤ ×1,10 el de main.
// Uso: node scripts/prueba-nube-despegue.mjs [--puerto=5221] [--antes=main] [--salida=.tmp/prueba-nube-despegue]
import {spawn, spawnSync} from 'node:child_process';
import {mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const op = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const PUERTO = +op('puerto', 5221);
const ANTES = op('antes', 'main');
const SAL = resolve(RAIZ, op('salida', '.tmp/prueba-nube-despegue'));
const TIEMPOS = '3,4.5,6';
/**
 * Rangos del real (parte 1). Sobre los tres fotogramas del banco: rango medio (p95 − p5 de la luz), p95 máximo (lo casi
 * blanco junto a la llama), fracción incandescente máxima (Y' ≥ 0,7, R/B ≥ 1,35, saturación ≥ 0,25), sombra media
 * (Y' < 0,45) y R/B y saturación medios.
 */
const RANGO_MIN = 0.4;
const P95_MIN = 0.9;
const INCAND_MIN = 0.15;
const OSCURO = [0.08, 0.35];
const RB = [1.05, 1.8];
const SAT = [0.15, 0.45];
let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };
const f2 = (x) => (+x).toFixed(3);

// ── 0. Luz de la nube en node ─────────────────────────────────────────────────────────────────────────────────────
{
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', `
import * as THREE from 'three';
import {iluminarNube, COL_SOL, COL_CIELO} from './src/luz-nube.ts';
const b = (x, y, z, r = 10, a = 0.9) => ({p: new THREE.Vector3(x, y, z), r, a, c: new THREE.Color(0.9, 0.9, 0.9)});
const fuente = {a: new THREE.Vector3(0, 0, 5), b: new THREE.Vector3(0, 0, 5), color: new THREE.Color(1, 0.5, 0.16), potencia: 50, d0: 20};
const sol = new THREE.Vector3(0, 0, 1);
// Bocanada a 60 m de la llama, sin nada y con un muro de bocanadas en medio.
const sola = iluminarNube([b(60, 0, 5)], {sol, fuentes: [fuente]})[0].brillo.r;
const muro = [b(60, 0, 5)];
for (let y = -40; y <= 40; y += 8) for (let z = 0; z <= 40; z += 8) muro.push(b(30, y, z, 8, 1));
const tapada = iluminarNube(muro, {sol, fuentes: [fuente]})[0].brillo.r;
const lejos = iluminarNube([b(200, 0, 5)], {sol, fuentes: [fuente]})[0].brillo.r;
// Pila vertical: la de arriba ve el sol, la de abajo está a la sombra de las de encima.
const pila = [];
for (let z = 0; z <= 80; z += 6) for (let x = -12; x <= 12; x += 6) pila.push(b(x, 0, z, 8, 1));
const sp = iluminarNube(pila, {sol});
const arriba = sp[pila.length - 3].visSol, abajo = sp[2].visSol;
// Relativa: una bocanada al sol sin nada encima conserva su color; sin sol, el color no cambia.
const una = [b(0, 0, 0)];
iluminarNube(una, {sol, relativa: true});
const sinSol = [b(0, 0, 0)];
iluminarNube(sinSol, {sol: null, fuentes: [fuente]});
console.log(JSON.stringify({sola, tapada, lejos, arriba, abajo, rel: una[0].c.toArray(), sinSol: sinSol[0].c.toArray()}));
`], {cwd: RAIZ, encoding: 'utf8'});
  if (r.status !== 0) ok(false, `luz-nube en node: ${r.stderr.slice(-600)}`);
  else {
    const v = JSON.parse(r.stdout.trim().split('\n').pop());
    ok(v.tapada < v.sola * 0.5, `la nube de por medio apaga la llama: ${f2(v.tapada)} < 0,5 × ${f2(v.sola)}`);
    ok(v.lejos < v.sola * 0.2, `caída con la distancia (60 → 200 m): ${f2(v.lejos)} < 0,2 × ${f2(v.sola)}`);
    ok(v.arriba > 0.3 && v.abajo < v.arriba * 0.3, `sombra propia hacia el sol: arriba ${f2(v.arriba)} > 0,3, abajo ${f2(v.abajo)} < 0,3 × arriba`);
    ok(v.rel.every((x) => Math.abs(x - 0.9) < 0.03), `relativa: una bocanada al sol sin nube encima conserva su color (${v.rel.map(f2).join(', ')})`);
    ok(v.sinSol.every((x) => Math.abs(x - 0.9) < 1e-9), 'sin sol: el color no se toca (solo la luz de las fuentes)');
  }
}

// ── 1. Referentes reales ────────────────────────────────────────────────────────────────────────────────────────
const MEDIR = (lista) => {
  const r = spawnSync('python3', ['-c', `
import sys, json; sys.path.insert(0, 'execution')
import medir_nube as M
out = []
for img, sin, llama in json.loads(sys.argv[1]):
    out.append(M.medir_par(img, sin, tuple(llama)))
print(json.dumps(out))`, JSON.stringify(lista)], {cwd: RAIZ, encoding: 'utf8', maxBuffer: 64 << 20});
  if (r.status !== 0) throw new Error(r.stderr.slice(-800));
  return JSON.parse(r.stdout.trim().split('\n').pop());
};
{
  const r = spawnSync('python3', ['execution/medir_nube.py', '--referentes'], {cwd: RAIZ, encoding: 'utf8'});
  const v = JSON.parse(r.stdout);
  const n = Object.values(v);
  for (const [k, x] of Object.entries(v)) console.log(`      real ${k}: rango ${f2(x.rango)} · p95 ${f2(x.luz_p95)} · incandescente ${f2(x.incand)} · sombra ${f2(x.oscuro)} · R/B ${f2(x.rb)} · sat ${f2(x.sat)}`);
  ok(n.every((x) => x.rango >= 0.29) && Math.max(...n.map((x) => x.rango)) >= RANGO_MIN, `real: rango 0,30–0,70, alguno ≥ ${RANGO_MIN}`);
  ok(n.every((x) => x.luz_p95 >= P95_MIN), `real: p95 ≥ ${P95_MIN} en los tres`);
  ok(n.every((x) => x.incand >= INCAND_MIN), `real: incandescente ≥ ${INCAND_MIN} en los tres`);
  ok(['encendido', 'despegue-nube'].every((k) => v[k].oscuro >= OSCURO[0] && v[k].oscuro <= OSCURO[1]),
    `real: sombra de la nube del suelo dentro de ${OSCURO.join('–')} (la columna de vapor no lleva sombra: no cuenta)`);
  ok(n.every((x) => x.rb >= RB[0] && x.rb <= RB[1] && x.sat >= SAT[0] && x.sat <= SAT[1]), `real: R/B ${RB.join('–')} y saturación ${SAT.join('–')}`);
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
      return await pag.evaluate(() => ({fotos: window.fotos, fotosSin: window.fotosSin, extra: window.extra, ms: window.ms}));
    } finally { await pag.close(); }
  };
  const guardar = (nombre, url) => {
    const f = join(SAL, nombre);
    writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
    return f;
  };
  // 2–3. Nube del despegue a t 3 / 4,5 / 6 s del vídeo; la máscara sale del mismo fotograma sin partículas.
  const m = {};
  const sin = {};
  for (const v of ['antes', 'ahora']) {
    const x = await pintar(URL[v], `/scripts/humo-suave-banco/index.html?toma=nube&w=960&h=540&tiempos=${TIEMPOS}`, 960, 540);
    if (!x.fotosSin?.length || !x.extra?.length) throw new Error(`${v}: el banco no dio fotogramas sin partículas (tiempos)`);
    sin[v] = x.fotosSin;
    m[v] = MEDIR(x.fotos.map((u, i) => [guardar(`nube-${v}-${i}.png`, u), guardar(`nube-${v}-${i}-sin.png`, x.fotosSin[i]),
      x.extra[i].llama]));
  }
  ok(sin.antes.every((f, i) => f === sin.ahora[i]), 'sin partículas: fotogramas idénticos byte a byte a main');
  const juzgar = (v) => {
    const r = m[v];
    const media = (k) => r.reduce((s, x) => s + x[k], 0) / r.length;
    const max = (k) => Math.max(...r.map((x) => x[k]));
    const c = {
      rango: [media('rango'), media('rango') >= RANGO_MIN, `rango medio ${f2(media('rango'))} ≥ ${RANGO_MIN}`],
      p95: [max('luz_p95'), max('luz_p95') >= P95_MIN, `p95 máx ${f2(max('luz_p95'))} ≥ ${P95_MIN}`],
      incand: [max('incand'), max('incand') >= INCAND_MIN, `incandescente máx ${f2(max('incand'))} ≥ ${INCAND_MIN}`],
      oscuro: [media('oscuro'), media('oscuro') >= OSCURO[0] && media('oscuro') <= OSCURO[1], `sombra media ${f2(media('oscuro'))} en ${OSCURO.join('–')}`],
      rb: [media('rb'), media('rb') >= RB[0] && media('rb') <= RB[1], `R/B medio ${f2(media('rb'))} en ${RB.join('–')}`],
      sat: [media('sat'), media('sat') >= SAT[0] && media('sat') <= SAT[1], `saturación media ${f2(media('sat'))} en ${SAT.join('–')}`],
    };
    for (const [i, x] of r.entries()) console.log(`      ${v} t${TIEMPOS.split(',')[i]}: rango ${f2(x.rango)} · p5 ${f2(x.luz_p5)} · p95 ${f2(x.luz_p95)} · incandescente ${f2(x.incand)} · sombra ${f2(x.oscuro)} · R/B ${f2(x.rb)} · sat ${f2(x.sat)}`);
    return c;
  };
  const ahora = juzgar('ahora');
  for (const [, [, bien, txt]] of Object.entries(ahora)) ok(bien, `ahora: ${txt}`);
  const antes = juzgar('antes');
  const fuera = Object.entries(antes).filter(([, [, bien]]) => !bien).map(([k]) => k);
  ok(fuera.includes('rango') && fuera.includes('p95') && fuera.includes('oscuro'),
    `main (malo conocido) se sale del real: ${fuera.join(', ') || 'nada'} (${['rango', 'p95', 'oscuro'].map((k) => antes[k][2]).join('; ')})`);
  writeFileSync(join(SAL, 'medidas.json'), JSON.stringify({tiempos: TIEMPOS, antes: m.antes, ahora: m.ahora}, null, 1));
  // 4. Coste del banco de llamas en el despegue (tres rondas alternas en el mismo navegador; la mejor de cada versión).
  if (!args.includes('--sin-coste')) {
    const ms = {antes: [], ahora: []};
    for (let ronda = 0; ronda < 3; ronda++) {
      for (const v of ronda % 2 ? ['ahora', 'antes'] : ['antes', 'ahora']) {
        const x = await pintar(URL[v], '/scripts/llamas-banco/index.html?toma=despegue&n=8&w=560&h=560', 560, 560);
        ms[v].push(x.ms);
        if (ronda === 0) guardar(`coste-despegue-${v}.png`, x.fotos[x.fotos.length - 1]);
      }
    }
    const a = Math.min(...ms.antes), b = Math.min(...ms.ahora);
    ok(b <= a * 1.1, `coste del despegue en el banco de llamas: ${b.toFixed(0)} ms frente a ${a.toFixed(0)} ms de main (×${(b / a).toFixed(3)} ≤ ×1,10)`);
  }
} catch (x) {
  ok(false, `banco: ${x.message}`);
} finally {
  await nav?.close();
  for (const s of srvs) { try { process.kill(-s.pid); } catch {} }
}
console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
