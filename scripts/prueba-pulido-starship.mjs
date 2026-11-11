#!/usr/bin/env node
// Pulido del reel «De Necoclí a la ISS» (crítico del 11-11 sobre el render del PC 00-critico-despues-13). Sin navegador:
//  1. Suelo: el dosel procedimental (respaldo sin imagen alta) responde al sol real (copas con cara iluminada y sombra
//     proyectada) y no es un patrón repetido ni un ruido de valor sobre ejes («camuflaje»).
//  2. Nube del encendido a escala real: baja y extendida (sistema de agua), no una bola que tapa pila y torre.
//  3. Ningún rótulo con guía apunta al vehículo de la misión (la guía «Plataforma hipotética» señalaba el penacho).
//  4. Plano de apertura cinematográfico: cámara baja (≥ 70°), mirando hacia el pueblo de Necoclí y la costa.
//  5. Mesa de lanzamiento: hormigón con textura (quemaduras, juntas, señalización), no baldosas planas.
// Uso: node scripts/prueba-pulido-starship.mjs
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import * as CT from '../servidor/cobertura-teselas.mjs';
const {pintarFoto} = CT;
const dosel = CT.dosel ?? (() => NaN);

const raiz = fileURLToPath(new URL('..', import.meta.url));
let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };

// ── 1. Dosel ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  // Tesela sintética z17 toda bosque (clase 1) en Necoclí: no depende de la red ni de la caché de WorldCover.
  const SS = 512, z = 17, n = 2 ** z;
  const x = Math.floor(((-76.787 + 180) / 360) * n), y = Math.floor(((1 - Math.asinh(Math.tan((8.445 * Math.PI) / 180)) / Math.PI) / 2) * n);
  const bosque = new Uint8Array(SS * SS).fill(1);
  const lum = (rgba) => { const L = new Float32Array(256 * 256); for (let q = 0; q < L.length; q++) { const a = rgba[q * 4 + 3] / 255; L[q] = (rgba[q * 4 + 1] - 128) * a; } return L; };
  const este = lum(pintarFoto(bosque, z, x, y, {g: 0.55, sol: {az: 90, el: 20}}));
  const oeste = lum(pintarFoto(bosque, z, x, y, {g: 0.55, sol: {az: 270, el: 20}}));
  const corr = (A, B) => { let ma = 0, mb = 0; for (let q = 0; q < A.length; q++) { ma += A[q]; mb += B[q]; } ma /= A.length; mb /= B.length;
    let sab = 0, saa = 0, sbb = 0; for (let q = 0; q < A.length; q++) { const a = A[q] - ma, b = B[q] - mb; sab += a * b; saa += a * a; sbb += b * b; } return sab / Math.sqrt(saa * sbb + 1e-9); };
  const c = corr(este, oeste);
  ok(c < 0.6, `dosel: la luz depende del sol (correlación sol al este / al oeste ${c.toFixed(2)} < 0,6)`);
  // Sin repetición: autocorrelación lejos del origen (desfases de 24–120 px) sin picos.
  let pico = -1;
  for (let d = 24; d <= 120; d += 4) for (const [dx, dy] of [[d, 0], [0, d], [d, d]]) {
    const A = [], B = [];
    for (let j = 0; j + dy < 256; j += 2) for (let i = 0; i + dx < 256; i += 2) { A.push(este[j * 256 + i]); B.push(este[(j + dy) * 256 + i + dx]); }
    pico = Math.max(pico, corr(A, B));
  }
  ok(pico < 0.3, `dosel: sin patrón repetido (autocorrelación máx. a 24–120 px = ${pico.toFixed(2)} < 0,3)`);
  // Copas con volumen: contraste local alto (no un velo de ruido suave).
  let m = 0, v = 0; for (const a of este) m += a; m /= este.length; for (const a of este) v += (a - m) ** 2;
  const sd = Math.sqrt(v / este.length);
  ok(sd > 18, `dosel: copas con volumen (desviación de luz ${sd.toFixed(1)} > 18)`);
  ok(Math.abs(dosel(10, 10) - dosel(10, 10)) === 0, 'dosel: determinista');
}

// ── 2. Nube del encendido ───────────────────────────────────────────────────────────────────────────────────────
const dir = (mkdirSync(join(raiz, '.tmp'), {recursive: true}), mkdtempSync(join(raiz, '.tmp', 'prueba-pulido-')));
try {
  const entrada = join(dir, 'e.ts');
  writeFileSync(entrada, `import * as THREE from 'three';\nimport {lanzamientoStarship, LANZAMIENTO} from '${raiz}src/efectos-ataque.ts';\nexport {THREE, lanzamientoStarship, LANZAMIENTO};`);
  const salida = join(dir, 'p.mjs');
  await build({entryPoints: [entrada], bundle: true, format: 'esm', platform: 'neutral', outfile: salida, logLevel: 'silent',
    mainFields: ['module', 'main'], loader: {'.glsl': 'text', '.png': 'empty', '.jpg': 'empty', '.svg': 'empty', '.css': 'empty'}});
  const ctx = new Proxy({}, {get: (o, k) => k in o ? o[k] : k === 'createImageData' ? (w, h) => ({data: new Uint8ClampedArray(w * h * 4), width: w, height: h})
    : k === 'getImageData' ? (x, y, w, h) => ({data: new Uint8ClampedArray(w * h * 4), width: w, height: h})
    : k === 'measureText' ? () => ({width: 10}) : k.startsWith?.('create') ? () => ({addColorStop() {}}) : () => {}, set: (o, k, v) => (o[k] = v, true)});
  const lienzo = () => ({width: 0, height: 0, style: {}, getContext: () => ctx, addEventListener() {}});
  globalThis.document = {createElement: lienzo, createElementNS: lienzo};
  globalThis.window ??= globalThis;
  globalThis.OffscreenCanvas ??= class { constructor(w, h) { Object.assign(this, lienzo(), {width: w, height: h}); } };
  const m = await import(salida);
  const ef = m.lanzamientoStarship({en: new m.THREE.Vector3(), escala: 1, inicio: 0, rumbo: 90});
  ef.actualizar(m.LANZAMIENTO.despegue + 1.8); // ≈ t=4 del reel
  const zs = [], rs = [], tops = [];
  ef.grupo.traverse((o) => {
    if (!o.isPoints || o.geometry.attributes.position.count < 100) return;
    const P = o.geometry.attributes.position, C = o.geometry.attributes.aColor, T = o.geometry.attributes.aTam;
    for (let i = 0; i < P.count; i++) if (C.getW(i) > 0.05) { zs.push(P.getZ(i)); tops.push(P.getZ(i) + T.getX(i) / 2); rs.push(Math.hypot(P.getX(i), P.getY(i))); }
  });
  const p90 = (a) => a.sort((u, v) => u - v)[Math.floor(a.length * 0.9)] ?? 0;
  const z90 = p90(zs), r90 = p90(rs);
  ok(zs.length > 50, `nube: hay bocanadas al despegar (${zs.length})`);
  ok(z90 < 20, `nube: baja (p90 de altura de los centros ${z90.toFixed(0)} m < 20 m)`);
  const t90 = p90(tops);
  ok(t90 < 45, `nube: su techo deja ver la pila de 121 m y la torre (p90 del techo ${t90.toFixed(0)} m < 45 m)`);
  ok(r90 > 6 * z90, `nube: se extiende en horizontal (p90 radio ${r90.toFixed(0)} m > 6 × altura)`);
} finally { rmSync(dir, {recursive: true, force: true}); }

// ── 3 y 4. Proyecto ─────────────────────────────────────────────────────────────────────────────────────────────
for (const f of ['16x9', '9x16']) {
  const p = JSON.parse(readFileSync(join(raiz, 'scripts', 'cine-graficos', 'proyectos', `necocli-iss.${f}.json`), 'utf8'));
  const mision = p.elementos.find((e) => e.modo === 'lanzamiento' || e.tipo === 'ataque');
  const malas = p.elementos.filter((e) => e.guia && mision && e.ancla === mision.id);
  ok(!malas.length, `${f}: ninguna guía apunta al vehículo en vuelo (${malas.map((e) => e.nombre).join(', ') || 'ninguna'})`);
  const c0 = p.camara[0];
  ok(c0.inclinacion >= 70, `${f}: apertura con cámara baja (inclinación ${c0.inclinacion}° ≥ 70°)`);
  // Necoclí (8,426 N, 76,784 O; OSM) desde la plataforma: la cámara mira hacia el pueblo y la costa.
  const [lo, la] = mision?.origen ?? c0.centro;
  const rumboPueblo = (Math.atan2((-76.784 - lo) * Math.cos((la * Math.PI) / 180), 8.426 - la) * 180) / Math.PI;
  const dif = Math.abs((((c0.rumbo - rumboPueblo) % 360) + 540) % 360 - 180);
  ok(dif < 35, `${f}: la apertura mira al pueblo de Necoclí (rumbo ${c0.rumbo}°, pueblo a ${rumboPueblo.toFixed(0)}°, Δ ${dif.toFixed(0)}° < 35°)`);
}
console.log(fallos ? `\n${fallos} fallos` : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
