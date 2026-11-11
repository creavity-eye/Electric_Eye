// Prueba del acabado PBR de las piezas militares (src/acabado-pbr.ts): ninguna pieza «plana».
// Mide en el editor real (scripts/acabado-piezas/sonda.ts), por pieza y en proporción de superficie opaca, cuánto lleva
// acabado de superficie (paneles, remaches, suciedad, relieve), cuánto proyecta sombra y cuánto es PBR, con y sin el
// acabado; falla si alguna pieza de aviones, helicópteros, drones, blindados, buques, submarinos, misiles, defensa o
// lanzadores queda por debajo del listón, o si el sombreador no compila (foto real de una pieza de cada tipo).
// Uso: node scripts/prueba-acabado-piezas.mjs [puerto] [--lamina]   (--lamina rehace docs/img/brutal/objetos-acabado.jpg)
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const puerto = process.argv.slice(2).find((a) => /^\d+$/.test(a));
if (puerto) process.env.PUERTO_QA = puerto;
const lamina = process.argv.includes('--lamina');
import {resolve} from 'node:path';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';
const RAIZ = resolve(import.meta.dirname, '..');
// Página mínima (scripts/acabado-piezas/index.html) con la sonda: sin el editor entero, cabe en una máquina cargada.
const abrirEditor = async () => {
  const servidor = await createServer({root: RAIZ, configFile: resolve(RAIZ, 'vite.config.ts'), logLevel: 'error',
    server: {port: Number(process.env.PUERTO_QA ?? 9021), strictPort: false, hmr: false, watch: null}});
  await servidor.listen();
  const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  const pag = await nav.newPage({viewport: {width: 960, height: 540}});
  pag.setDefaultTimeout(600000);
  const errores = [];
  pag.on('pageerror', (e) => errores.push(`pageerror: ${String(e).slice(0, 300)}`));
  pag.on('console', (m) => { if (m.type() === 'error') errores.push(m.text().slice(0, 300)); });
  await pag.goto(`http://127.0.0.1:${servidor.httpServer.address().port}/scripts/acabado-piezas/index.html`);
  return {pag, errores, cerrar: async () => { await nav.close(); await servidor.close(); }};
};
const TIPOS = ['avion', 'helicoptero', 'dron', 'blindado', 'buque', 'submarino', 'misil', 'defensa', 'lanzador'];
// PBR ≥ 80 %: la espuma y la estela de los buques (agua, no casco) no son PBR a propósito.
const LISTON = {acabado: 0.6, pbr: 0.8};
const {pag, cerrar, errores} = await abrirEditor({ancho: 1400, alto: 900});
let fallos = 0;
const mal = (m) => { fallos++; console.log(`  ✗ ${m}`); };
try {
  await pag.waitForFunction(() => window.apListo);
  const claves = await pag.evaluate((t) => window.apClaves(t), TIPOS);
  const filas = [];
  for (const k of claves) filas.push(await pag.evaluate((k) => ({con: window.apMedir(k, true), sin: window.apMedir(k, false)}), k));
  const media = (l, c) => (l.reduce((s, x) => s + x[c], 0) / Math.max(1, l.length)).toFixed(3);
  const con = filas.map((f) => f.con), sin = filas.map((f) => f.sin);
  console.log(`${claves.length} piezas militares · acabado medio ${media(sin, 'acabado')} → ${media(con, 'acabado')} · sombra ${media(con, 'sombra')} · PBR ${media(con, 'pbr')} · nota ${media(sin, 'nota')} → ${media(con, 'nota')}`);
  const peores = [...sin].sort((a, b) => a.nota - b.nota).slice(0, 12);
  console.log('Más planas antes (nota sin acabado → con):', peores.map((p) => `${p.clave} ${p.nota}→${con.find((c) => c.clave === p.clave).nota}`).join(', '));
  for (const c of con) {
    if (c.acabado < LISTON.acabado) mal(`${c.clave} (${c.tipo}): solo ${(c.acabado * 100).toFixed(0)} % de superficie con acabado`);
    if (c.pbr < LISTON.pbr) mal(`${c.clave} (${c.tipo}): solo ${(c.pbr * 100).toFixed(0)} % PBR`);
  }
  mkdirSync(join(RAIZ, '.tmp', 'acabado-piezas'), {recursive: true});
  writeFileSync(join(RAIZ, '.tmp', 'acabado-piezas', 'medidas.json'), JSON.stringify(filas, null, 1));
  // Una foto por tipo: el sombreador compila y la pieza se ve (no negra, no vacía).
  const muestra = {};
  for (const c of con) if (!muestra[c.tipo]) muestra[c.tipo] = c.clave;
  for (const [tipo, k] of Object.entries(muestra)) {
    const r = await pag.evaluate((k) => window.apFoto(k, true, 320, 200), k);
    if (r.error) mal(`${k} (${tipo}): el sombreador no compila: ${r.error}`);
  }
  if (lamina) await hacerLamina(pag);
} finally {
  await cerrar();
}
const reales = errores.filter((e) => !/WebGL|GPU stall|swiftshader|Failed to load resource|favicon/i.test(e));
for (const e of reales) mal(`consola: ${e}`);
console.log(fallos ? `FALLA: ${fallos} problema(s)` : 'Acabado PBR de las piezas militares: OK');
process.exit(fallos ? 1 : 0);

async function hacerLamina(pag) {
  const piezas = process.env.LAMINA?.split(',') ?? ['m1-abrams', 'f-16', 'arleigh-burke-iii', 'ah-64d'];
  const ok = await pag.evaluate(async (piezas) => {
    const disponibles = new Set(window.apClaves([]));
    const ks = piezas.filter((k) => disponibles.has(k));
    const W = 640, H = 400, cab = 34;
    const lienzo = document.createElement('canvas');
    lienzo.width = W * 2; lienzo.height = (H + cab) * ks.length + 40;
    const x = lienzo.getContext('2d');
    x.fillStyle = '#101418'; x.fillRect(0, 0, lienzo.width, lienzo.height);
    x.font = '600 20px "Segoe UI", Arial, sans-serif'; x.fillStyle = '#E8ECEF';
    x.fillText('ANTES (material liso)', 16, 28); x.fillText('DESPUÉS (acabado PBR: paneles, remaches, suciedad, luces)', W + 16, 28);
    for (let i = 0; i < ks.length; i++) {
      for (const [j, con] of [[0, false], [1, true]]) {
        const r = window.apFoto(ks[i], con, W, H, 1.6);
        const img = new Image(); img.src = r.url; await img.decode();
        x.drawImage(img, j * W, 40 + i * (H + cab) + cab);
      }
      x.fillStyle = '#AEB8C0'; x.font = '500 17px "Segoe UI", Arial, sans-serif';
      x.fillText(ks[i], 16, 40 + i * (H + cab) + 24);
    }
    return lienzo.toDataURL('image/jpeg', 0.9);
  }, piezas);
  mkdirSync(join(RAIZ, 'docs', 'img', 'brutal'), {recursive: true});
  writeFileSync(join(RAIZ, 'docs', 'img', 'brutal', process.env.LAMINA_NOMBRE ?? 'objetos-acabado.jpg'), Buffer.from(ok.split(',')[1], 'base64'));
  console.log('Lámina: docs/img/brutal/objetos-acabado.jpg');
}
