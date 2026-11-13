#!/usr/bin/env node
// Plataforma de lanzamiento asentada en el terreno (auditor 13-11, «Necoclí → ISS» t0 y t29–35: losa gris pegada sobre las
// copas de la selva, sin desbroce, sin borde de tierra, sin sombras). Sin navegador, para CUALQUIER sitio:
//  1. Claro desbrozado de área real (entre una plataforma de Starbase y el LC-39A, medidos en Sentinel-2) y borde irregular:
//     sin tramos rectos de plantilla (la losa vieja: 100 % recta) y franja de hierba/matorral que funde con el bosque.
//  2. Grava de color de suelo de foto: ni quemada ni plana, sin baldosas repetidas.
//  3. Sombras de la torre, la mesa y los tanques proyectadas con el sol: largo = altura / tan(elevación) (±15 %), hacia el
//     lado contrario al sol, trama gris de la celosía (no banda negra) y sombra del bosque del borde dentro del claro.
//  4. La misión real (src/mision-starship.ts): claro y sombras en la escena, la pila con su sombra en la mesa, sol REAL del
//     sitio en los estilos de foto, y los árboles 3D apartados del recinto (src/zonas-despejadas.ts).
// Uso: node scripts/prueba-plataforma-terreno.mjs
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const raiz = fileURLToPath(new URL('..', import.meta.url));
let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };

const dir = (mkdirSync(join(raiz, '.tmp'), {recursive: true}), mkdtempSync(join(raiz, '.tmp', 'prueba-plataforma-')));
try {
  const entrada = join(dir, 'e.ts');
  writeFileSync(entrada, `import * as THREE from 'three';
export * from '${raiz}src/claro-plataforma.ts';
export {proyectantesDe, terrenoPlataforma} from '${raiz}src/plataforma-terreno.ts';
export {torreLanzamiento} from '${raiz}src/modelos-nuevos.ts';
export {misionStarship, planMision} from '${raiz}src/mision-starship.ts';
export {fijarSolPiezas} from '${raiz}src/luz-piezas3d.ts';
export {despejado} from '${raiz}src/zonas-despejadas.ts';
export {trazarAcceso, RADIO_ACCESO} from '${raiz}src/accesos-osm.ts';
export {mallaAcceso} from '${raiz}src/plataforma-terreno.ts';
export {THREE};`);
  const salida = join(dir, 'p.mjs');
  await build({entryPoints: [entrada], bundle: true, format: 'esm', platform: 'neutral', outfile: salida, logLevel: 'silent',
    mainFields: ['module', 'main'], loader: {'.glsl': 'text', '.png': 'empty', '.jpg': 'empty', '.svg': 'empty', '.css': 'empty'}});
  const ctx = new Proxy({}, {get: (o, k) => k in o ? o[k] : k === 'createImageData' ? (w, h) => ({data: new Uint8ClampedArray(w * h * 4), width: w, height: h})
    : k === 'getImageData' ? (x, y, w, h) => ({data: new Uint8ClampedArray(w * h * 4), width: w, height: h})
    : k === 'measureText' ? () => ({width: 10}) : k.startsWith?.('create') ? () => ({addColorStop() {}}) : () => {}, set: (o, k, v) => (o[k] = v, true)});
  const lienzo = () => ({width: 0, height: 0, style: {}, getContext: () => ctx, addEventListener() {}});
  globalThis.document = {createElement: lienzo, createElementNS: lienzo, documentElement: {style: {}}, addEventListener() {}};
  globalThis.window ??= globalThis;
  globalThis.OffscreenCanvas ??= class { constructor(w, h) { Object.assign(this, lienzo(), {width: w, height: h}); } };
  globalThis.fetch = async () => ({ok: false, status: 503, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0)}); // sin red en la prueba
  const m = await import(salida);
  const {CLARO} = m;

  // ── 1. Claro: área y borde ─────────────────────────────────────────────────────────────────────────────────────
  const km2 = m.areaClaro(4) / 1e6;
  ok(km2 >= CLARO.refKm2.starbasePorPlataforma && km2 <= CLARO.refKm2.lc39a,
    `claro: ${km2.toFixed(3)} km² entre una plataforma de Starbase (${CLARO.refKm2.starbasePorPlataforma}) y el LC-39A (${CLARO.refKm2.lc39a})`);
  // Borde muestreado por rayos desde el centro (720 rayos); un tramo es «recto» si en 80 m de borde ningún punto se aparta
  // más de 0,5 m de la cuerda. La losa vieja (cuadrado de 150 m sobre el bosque) es recta salvo en las esquinas.
  const bordeDe = (dentro, R, cx = CLARO.cx, cy = CLARO.cy) => {
    const pts = [];
    for (let k = 0; k < 720; k++) {
      const a = (k / 720) * Math.PI * 2;
      let lo = 0, hi = R;
      for (let it = 0; it < 30; it++) { const mid = (lo + hi) / 2; if (dentro(cx + Math.cos(a) * mid, cy + Math.sin(a) * mid)) lo = mid; else hi = mid; }
      pts.push([cx + Math.cos(a) * lo, cy + Math.sin(a) * lo]);
    }
    return pts;
  };
  const rectos = (pts) => {
    let n = 0, tot = 0;
    for (let i = 0; i < pts.length; i++) {
      let L = 0, j = i;
      while (L < 40 && j < i + pts.length) { const a = pts[j % pts.length], b = pts[(j + 1) % pts.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); j++; }
      const A = pts[i], B = pts[j % pts.length], cu = Math.hypot(B[0] - A[0], B[1] - A[1]);
      let dmax = 0;
      for (let q = i + 1; q < j; q++) { const P = pts[q % pts.length]; dmax = Math.max(dmax, Math.abs((B[0] - A[0]) * (A[1] - P[1]) - (A[0] - P[0]) * (B[1] - A[1])) / cu); }
      tot++; if (dmax < 0.5) n++;
    }
    return n / tot;
  };
  const rNuevo = rectos(bordeDe((x, y) => m.distBorde(x, y) > 0, 400));
  const rViejo = rectos(bordeDe((x, y) => Math.max(Math.abs(x), Math.abs(y)) < 75, 400, 0, 0));
  ok(rViejo > 0.6, `referencia: la losa vieja es un borde recto de plantilla (${Math.round(rViejo * 100)} % de tramos rectos)`);
  ok(rNuevo < 0.1, `claro: borde irregular (${Math.round(rNuevo * 100)} % de tramos de 40 m rectos < 10 %)`);

  // ── 2. Calco: colores de suelo, franja verde junto al bosque, transición nítida ───────────────────────────────────
  const N = 768, px = CLARO.lado / N;
  const t0 = performance.now();
  const rgba = m.pintarClaroPlataforma(N);
  const msPintar = performance.now() - t0;
  const grava = [], franja = [], alfaBorde = [];
  for (let j = 0; j < N; j += 2) for (let i = 0; i < N; i += 2) {
    const x = CLARO.cx + (i + 0.5) * px - CLARO.lado / 2, y = CLARO.cy + CLARO.lado / 2 - (j + 0.5) * px;
    const d = m.distBorde(x, y), k = (j * N + i) * 4;
    const L = 0.2126 * rgba[k] + 0.7152 * rgba[k + 1] + 0.0722 * rgba[k + 2];
    if (d > 80 && Math.max(Math.abs(x), Math.abs(y)) > 95) grava.push([L, rgba[k], rgba[k + 1], rgba[k + 2]]);
    else if (d > 1 && d < 9) franja.push([L, rgba[k], rgba[k + 1], rgba[k + 2]]);
    if (Math.abs(d) < 6) alfaBorde.push([d, rgba[k + 3]]);
  }
  const media = (a, c) => a.reduce((s, v) => s + v[c], 0) / a.length;
  const pct = (a, q) => { const v = a.map((x) => x[0]).sort((p, q2) => p - q2); return v[Math.floor(v.length * q)]; };
  const Lg = media(grava, 0), Lf = media(franja, 0);
  ok(Lg > 80 && Lg < 115 && pct(grava, 0.99) < 150, `grava: luminancia media ${Lg.toFixed(0)} (80–115: ~115 tras la película, ×2,2 el dosel) y p99 ${pct(grava, 0.99).toFixed(0)} < 150 (no quemada)`);
  ok(pct(grava, 0.9) - pct(grava, 0.1) > 10, `grava: textura (p90−p10 = ${(pct(grava, 0.9) - pct(grava, 0.1)).toFixed(0)} > 10, no un color plano)`);
  ok(Lf < Lg * 0.8 && media(franja, 2) > media(franja, 1) * 1.04, `franja junto al bosque: verde y oscura (lum ${Lf.toFixed(0)} < 0,8 × grava; G/R ${(media(franja, 2) / media(franja, 1)).toFixed(2)})`);
  const fuera = alfaBorde.filter(([d]) => d < -1.6).every(([, a]) => a === 0), dentro = alfaBorde.filter(([d]) => d > 1.3).every(([, a]) => a === 255);
  ok(fuera && dentro, 'borde de las copas: alfa de 0 a 1 en ~3 m (sin halo ni recorte)');
  // Sin baldosas: dos parches de 90 m de la grava no se parecen (correlación < 0,3).
  const parche = (i0, j0) => { const v = []; for (let j = 0; j < 150; j++) for (let i = 0; i < 150; i++) { const k = ((j0 + j) * N + i0 + i) * 4; v.push(rgba[k + 1]); } return v; };
  const corr = (A, B) => { const ma = A.reduce((s, v) => s + v, 0) / A.length, mb = B.reduce((s, v) => s + v, 0) / B.length; let ab = 0, aa = 0, bb = 0; for (let q = 0; q < A.length; q++) { ab += (A[q] - ma) * (B[q] - mb); aa += (A[q] - ma) ** 2; bb += (B[q] - mb) ** 2; } return ab / Math.sqrt(aa * bb); };
  const cP = corr(parche(40, 300), parche(560, 300));
  ok(Math.abs(cP) < 0.3, `grava: no repetida (correlación entre parches ${cP.toFixed(2)})`);
  console.log(`     (calco ${N}² en ${msPintar.toFixed(0)} ms)`);

  // ── 3. Sombras de la plataforma ─────────────────────────────────────────────────────────────────────────────────
  const torre = m.torreLanzamiento();
  const cuerpos = m.proyectantesDe(torre);
  ok(cuerpos.length > 300, `sombras: ${cuerpos.length} cuerpos proyectantes (torre, mesa, tanques)`);
  const NS = 512, mS = m.LADO_SOMBRA / NS;
  const medir = (az, el, bosque = false) => {
    const t = performance.now();
    const s = m.rasterizarSombras(cuerpos, m.dirSol(az, el), NS, bosque);
    const ms = performance.now() - t;
    // Sombra de la torre (eje en x = 24 m): a lo largo del rayo contrario al sol, el punto más lejano con sombra.
    const [sx, sy] = m.dirSol(az, el);
    const h = Math.hypot(sx, sy), ux = -sx / h, uy = -sy / h;
    let lejos = 0;
    const perfil = [];
    for (let d = 0; d < 900; d += 2) {
      const x = 24 + ux * d, y = uy * d;
      const i = Math.floor(x / mS + NS / 2), j = Math.floor(NS / 2 - y / mS);
      if (i < 0 || j < 0 || i >= NS || j >= NS) break;
      const v = s[j * NS + i];
      if (v > 0.15) lejos = d;
      perfil.push([d, v]);
    }
    return {s, ms, lejos, perfil};
  };
  const oeste = medir(270, 12), este = medir(90, 12), alto = medir(180, 60), conBosque = medir(270, 12, true);
  const esperado = 146 / Math.tan((12 * Math.PI) / 180);
  ok(Math.abs(oeste.lejos - esperado) < esperado * 0.15, `sombras: torre con sol a 12° → ${oeste.lejos} m (esperado ${esperado.toFixed(0)} ± 15 %)`);
  ok(Math.abs(alto.lejos - 146 / Math.tan(Math.PI / 3)) < 25, `sombras: con sol a 60° → ${alto.lejos} m (esperado ${(146 / Math.tan(Math.PI / 3)).toFixed(0)})`);
  let ab = 0, aa = 0, bb = 0;
  for (let q = 0; q < oeste.s.length; q++) { ab += oeste.s[q] * este.s[q]; aa += oeste.s[q] ** 2; bb += este.s[q] ** 2; }
  ok(ab / Math.sqrt(aa * bb) < 0.35, `sombras: dependen del sol (solape sol oeste/este ${(ab / Math.sqrt(aa * bb)).toFixed(2)} < 0,35)`);
  // Lado: con sol al oeste la sombra cae al este (x > 0).
  let cx = 0, w = 0;
  for (let j = 0; j < NS; j++) for (let i = 0; i < NS; i++) { const v = oeste.s[j * NS + i]; cx += v * (i - NS / 2) * mS; w += v; }
  ok(cx / w > 40, `sombras: con sol al oeste caen al este (centro x = ${(cx / w).toFixed(0)} m)`);
  const celosia = oeste.perfil.filter(([d]) => d > 250 && d < 550).map(([, v]) => v);
  const mc = celosia.reduce((s, v) => s + v, 0) / celosia.length;
  ok(mc > 0.12 && mc < 0.9, `sombras: la celosía da trama gris, no banda negra ni nada (media ${mc.toFixed(2)} en 250–550 m)`);
  // Sombra del bosque del borde dentro del claro (sol al oeste: en el borde oeste del claro).
  let bosque = 0;
  for (let y = -60; y <= 60; y += 10) {
    const xb = (() => { let x = CLARO.cx - CLARO.a - 40; while (m.distBorde(x, y) <= 0) x += 1; return x; })();
    const i = Math.floor((xb + 25) / mS + NS / 2), j = Math.floor(NS / 2 - y / mS);
    if (conBosque.s[j * NS + i] > 0.4) bosque++;
  }
  ok(bosque >= 9, `sombras: el bosque del borde sombrea el claro con el sol bajo (${bosque}/13 puntos a 25 m del borde)`);
  console.log(`     (sombras ${NS}² en ${conBosque.ms.toFixed(0)} ms)`);

  // ── 3b. Carretera de acceso a la vía REAL más cercana (nunca inventada en la pieza) ─────────────────────────────────
  {
    // Vía sintética norte-sur a 1,2 km al este (en lon/lat alrededor de un origen) y otra a 6 km (fuera de alcance).
    const o0 = [-76.787, 8.445], kx0 = 111320 * Math.cos((o0[1] * Math.PI) / 180);
    const ll = (x, y) => [o0[0] + x / kx0, o0[1] + y / 110540];
    const vias = [{clase: 'tertiary', puntos: [ll(1200, -2000), ll(1250, 0), ll(1200, 2000)]}, {clase: 'primary', puntos: [ll(-6000, -3000), ll(-6000, 3000)]}];
    const aLocal = (p) => [(p[0] - o0[0]) * kx0, (p[1] - o0[1]) * 110540];
    const puerta = (dx, dy) => { let r = 0; while (m.distBorde(dx * r, dy * r) > 0) r += 2; return [dx * (r - 6), dy * (r - 6)]; };
    const t = m.trazarAcceso(vias, aLocal, puerta);
    ok(Boolean(t), 'acceso: encuentra la vía real más cercana');
    if (t) {
      const [a, b] = [t.puntos[0], t.puntos.at(-1)];
      ok(Math.abs(b[0] - 1250) < 60 && Math.abs(m.distBorde(a[0], a[1]) - 6) < 3, `acceso: de la puerta del claro (${a.map(Math.round)}) a la vía (${b.map(Math.round)})`);
      let giroMax = 0;
      for (let i = 1; i + 1 < t.puntos.length; i++) {
        const [p, q, r] = [t.puntos[i - 1], t.puntos[i], t.puntos[i + 1]];
        const g = Math.abs(Math.atan2(r[1] - q[1], r[0] - q[0]) - Math.atan2(q[1] - p[1], q[0] - p[0]));
        giroMax = Math.max(giroMax, Math.min(g, 2 * Math.PI - g));
      }
      ok(giroMax < 0.12, `acceso: curva suave, sin quiebros (giro máx. ${(giroMax * 180 / Math.PI).toFixed(1)}° cada 6 m)`);
      const ac = m.mallaAcceso(t.puntos), c = ac.geometry.attributes.color;
      ok(ac.userData.suelo && ac.material.transparent && c.itemSize === 4, 'acceso: cinta de suelo de foto con borde de alfa (se funde con el bosque)');
    }
    const cerca = m.trazarAcceso([{clase: 'track', puntos: [ll(-900, 30), ll(-160, 0)]}, ...vias], aLocal, puerta);
    ok(cerca?.existente === true && cerca.puntos.length === 0, 'acceso: si una vía real ya llega al claro, ella es el acceso (no se duplica)');
    ok(m.trazarAcceso([vias[1]], aLocal, puerta) === null, `acceso: sin vía real a menos de ${m.RADIO_ACCESO / 1000} km no se inventa ninguna`);
  }

  // ── 4. La misión real ───────────────────────────────────────────────────────────────────────────────────────────
  m.fijarSolPiezas({azimut: 0, elevacion: 30, calidez: 0.3}, false, {ciudadHoraDorada: true}, true);
  const origen = [-76.787, 8.445];
  const ef = m.misionStarship({en: new m.THREE.Vector3(), escala: 1, inicio: 0, regreso: 'torre', origen, rumbo: 60});
  ef.actualizar(m.planMision().en.despegue - 1);
  let terreno = null, sombrasVis = 0;
  ef.grupo.traverse((x) => { if (x.name === 'terreno-plataforma') terreno = x; });
  ok(Boolean(terreno), 'misión: la plataforma lleva su claro y sus sombras (terreno-plataforma)');
  ef.grupo.traverse((x) => { if (x.isMesh && x.visible && x.material?.map?.image?.data && x.userData.sinSombra) sombrasVis++; });
  ok(sombrasVis >= 2, `misión: sombras visibles en la plataforma (${sombrasVis}: plataforma y pila)`);
  // El tinte de la sombra es sRGB: tomado como lineal salía MÁS CLARO que el dosel (render 13-11: 62 frente a 35).
  const tintes = [];
  ef.grupo.traverse((x) => { if (x.isMesh && x.userData.sinSombra && x.material?.map) tintes.push(x.material.map); });
  ok(tintes.length >= 2 && tintes.every((t) => t.colorSpace === 'srgb' && t.image.data[0] < 30),
    `misión: las sombras oscurecen (tinte sRGB oscuro en ${tintes.length} texturas; lineal salía más claro que la selva)`);
  // Orientación en la escena: la textura de sombras (fila 0 = v = 0 = sur del plano), girada con la torre, cae hacia el lado
  // contrario al sol (hora dorada en Necoclí: sol al oeste-noroeste → sombras al este). Render 13-11: filas sin invertir →
  // la sombra caía hacia el sol.
  {
    const tp = ef.grupo.getObjectByName('terreno-plataforma');
    const sm = tp.children.find((x) => x.userData.sinSombra);
    const {data, width: NN} = sm.material.map.image;
    const torreR = tp.parent.rotation.z, L = m.LADO_SOMBRA;
    let wx = 0, ww = 0;
    for (let r = 0; r < NN; r += 2) for (let i = 0; i < NN; i += 2) {
      const a = data[(r * NN + i) * 4 + 3];
      if (!a) continue;
      const x = ((i + 0.5) / NN - 0.5) * L, y = ((r + 0.5) / NN - 0.5) * L;
      if (Math.hypot(x, y) < 330) continue; // fuera del claro: solo la sombra de la torre (la del bosque del borde va dentro)
      wx += a * (x * Math.cos(torreR) - y * Math.sin(torreR)); ww += a;
    }
    ok(wx / ww > 200, `misión: con el sol de la tarde (oeste) las sombras caen al este en la escena (centro x = ${(wx / ww).toFixed(0)} m)`);
  }
  ok(ef.grupo.getObjectByName('terreno-plataforma').children.some((x) => x.userData.suelo && x.material.map.colorSpace === 'srgb'),
    'misión: el claro es suelo de foto (sRGB, sin marca: la película lo trata como la foto)');
  const kx = 111320 * Math.cos((origen[1] * Math.PI) / 180);
  ok(m.despejado(origen[0], origen[1]) && m.despejado(origen[0] + 150 / kx, origen[1] + 120 / 110540), 'árboles 3D: el recinto está despejado');
  ok(!m.despejado(origen[0] + 1500 / kx, origen[1]), 'árboles 3D: a 1,5 km sí se planta');
  ef.liberar();
  ok(!m.despejado(origen[0], origen[1]), 'árboles 3D: al quitar la misión se libera el claro');
} finally {
  rmSync(dir, {recursive: true, force: true});
}
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTODO BIEN: plataforma asentada en el terreno');
process.exit(fallos ? 1 : 0);
