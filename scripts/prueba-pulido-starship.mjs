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

// ── 1. Dosel (general: varios sitios y biomas, no solo Necoclí) ─────────────────────────────────────────────────
const SITIOS = [['Necoclí (selva/potrero)', -76.787, 8.445, 1], ['Amazonas (selva)', -60.0, -3.1, 1], ['Laponia (taiga)', 26.7, 67.4, 1],
  ['Sundarbans (manglar)', 89.2, 21.9, 9], ['Cabo Cañaveral (costa)', -80.6, 28.6, 1]];
const corr = (A, B) => { let ma = 0, mb = 0; for (let q = 0; q < A.length; q++) { ma += A[q]; mb += B[q]; } ma /= A.length; mb /= B.length;
  let sab = 0, saa = 0, sbb = 0; for (let q = 0; q < A.length; q++) { const a = A[q] - ma, b = B[q] - mb; sab += a * b; saa += a * a; sbb += b * b; } return sab / Math.sqrt(saa * sbb + 1e-9); };
const lum = (rgba) => { const L = new Float32Array(256 * 256); for (let q = 0; q < L.length; q++) { const a = rgba[q * 4 + 3] / 255; L[q] = (rgba[q * 4 + 1] - 128) * a; } return L; };
const SS = 512;
const tesela = (lon, lat, z) => { const n = 2 ** z; return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n)]; };
for (const [nom, lon, lat, clase] of SITIOS) {
  const z = 17, [x, y] = tesela(lon, lat, z);
  const bosque = new Uint8Array(SS * SS).fill(clase); // tesela sintética: no depende de la red ni de la caché de WorldCover
  const este = lum(pintarFoto(bosque, z, x, y, {g: 0.55, sol: {az: 90, el: 20}}));
  const oeste = lum(pintarFoto(bosque, z, x, y, {g: 0.55, sol: {az: 270, el: 20}}));
  const c = corr(este, oeste);
  ok(c < 0.6, `${nom}: la luz del dosel depende del sol (correlación sol E/O ${c.toFixed(2)} < 0,6)`);
  let pico = -1;
  for (let d = 24; d <= 120; d += 8) for (const [dx, dy] of [[d, 0], [0, d], [d, d]]) {
    const A = [], B = [];
    for (let j = 0; j + dy < 256; j += 2) for (let i = 0; i + dx < 256; i += 2) { A.push(este[j * 256 + i]); B.push(este[(j + dy) * 256 + i + dx]); }
    pico = Math.max(pico, corr(A, B));
  }
  ok(pico < 0.3, `${nom}: sin patrón repetido (autocorrelación máx. 24–120 px = ${pico.toFixed(2)} < 0,3)`);
  let m = 0, v = 0; for (const a of este) m += a; m /= este.length; for (const a of este) v += (a - m) ** 2;
  const sd = Math.sqrt(v / este.length);
  // Umbral (13-11): el 18 se fijó con el dosel a plena alfa (desviación 21,3 en Necoclí). Desde el «quemado» (54c4e4edf,
  // 12-11) las copas van al 70 % en los estilos de foto porque a plena alfa el paso-banda junto a la torre era 0,075
  // frente a 0,032–0,043 de los bosques aéreos de AI Telly: la medida pondera por la alfa, así que bajó exactamente ×0,70
  // (21,3 → 14,9) sin que la forma de las copas cambiara (correlación E/O y rugosidad fina iguales). El volumen exige
  // ≥ 18 × 0,70 = 12,6 y el techo 18 vigila que no vuelvan las escamas amarillas de plena alfa.
  ok(sd > 12.6 && sd < 18, `${nom}: copas con volumen sin escamas (desviación de luz ${sd.toFixed(1)} en 12,6–18; plena alfa daba 21,3)`);
}
// Biomas sin árboles (desierto, nieve, ciudad): sin copas (el dosel no invade otras clases).
for (const [nom, clase, lon, lat] of [['Sáhara (desierto)', 6, 5.0, 25.0], ['Groenlandia (nieve)', 7, -40.0, 72.0], ['Madrid (ciudad)', 5, -3.7, 40.4]]) {
  const [x, y] = tesela(lon, lat, 17);
  const a = lum(pintarFoto(new Uint8Array(SS * SS).fill(clase), 17, x, y, {g: 0.55, sol: {az: 90, el: 20}}));
  const b = lum(pintarFoto(new Uint8Array(SS * SS).fill(clase), 17, x, y, {g: 0.55, sol: {az: 270, el: 20}}));
  ok(corr(a, b) > 0.99 || a.every((q) => q === 0), `${nom}: sin dosel de copas`);
}
ok(Math.abs(dosel(10, 10) - dosel(10, 10)) === 0, 'dosel: determinista');
// Copas en coliflor (racimos de hojas de 1–2 m), no cúpulas lisas: variación a 0,5 m relativa a la desviación total.
// Cúpulas lisas daban 0,14 (se leían como guijarros desde el dron, QA 12-11); racimos ≥ 0,22.
{
  let s1 = 0, n = 0, m = 0, m2 = 0;
  for (let j = 0; j < 300; j++) for (let i = 0; i < 300; i++) {
    const X = 1000 + i * 0.5, Y = 2000 + j * 0.5, a = dosel(X, Y, {az: 250, el: 20}), b = dosel(X + 0.5, Y, {az: 250, el: 20});
    s1 += Math.abs(b - a); m += a; m2 += a * a; n++;
  }
  const r = s1 / n / Math.sqrt(m2 / n - (m / n) ** 2);
  ok(r >= 0.22, `dosel: copas con racimos de hojas, no cúpulas lisas (rugosidad fina ${r.toFixed(2)} ≥ 0,22)`);
}
// Ciudad: tejados poco saturados y variados encima de la foto (cualquier pueblo o ciudad), no manchas de un color.
{
  const [x, y] = tesela(-76.784, 8.426, 16);
  const t = pintarFoto(new Uint8Array(SS * SS).fill(5), 16, x, y, {g: 0.55});
  let sat = 0, n = 0; const tonos = new Set();
  for (let o = 0; o < t.length; o += 4) { if (t[o + 3] < 60) continue; const mx = Math.max(t[o], t[o + 1], t[o + 2]), mn = Math.min(t[o], t[o + 1], t[o + 2]); sat += (mx - mn) / Math.max(1, mx); n++; tonos.add(Math.round(t[o] / 24) * 100 + Math.round(t[o + 2] / 24)); }
  ok(n > 30000 && sat / n < 0.25 && tonos.size >= 12, `ciudad: tejados opacos variados y poco saturados (cubre ${n} px, saturación ${(sat / Math.max(1, n)).toFixed(2)}, ${tonos.size} tonos)`);
}

// ── 2. Nube del encendido ───────────────────────────────────────────────────────────────────────────────────────
const dir = (mkdirSync(join(raiz, '.tmp'), {recursive: true}), mkdtempSync(join(raiz, '.tmp', 'prueba-pulido-')));
try {
  const entrada = join(dir, 'e.ts');
  writeFileSync(entrada, `import * as THREE from 'three';\nimport {misionStarship, planMision, factorNubeSuelo} from '${raiz}src/mision-starship.ts';\nimport {torreLanzamiento} from '${raiz}src/modelos-nuevos.ts';\nimport {escenaCielo} from '${raiz}src/entorno-cielo.ts';\nexport {THREE, misionStarship, planMision, factorNubeSuelo, torreLanzamiento, escenaCielo};`);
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
  const m = await import(salida);
  // Plataforma completa (cualquier sitio): torres pararrayos y granja de tanques con varios depósitos.
  {
    const torre = m.torreLanzamiento();
    torre.updateMatrixWorld(true);
    let mastiles = 0, depositos = 0;
    torre.traverse((o) => { if (!o.isMesh) return; const b = new m.THREE.Box3().setFromObject(o), t = b.getSize(new m.THREE.Vector3());
      if (t.z > 170 && t.x < 4 && t.y < 4) mastiles++; if (t.x > 6 && t.x < 9 && t.y > 6 && t.y < 9 && t.z > 15 && t.z < 30) depositos++; });
    ok(mastiles === 0, `plataforma: sin postes gigantes que dominen el plano (${mastiles})`);
    ok(depositos >= 8, `plataforma: granja de tanques verticales (${depositos} ≥ 8)`);
    // Sin marco ni tablas fuera de la losa (talud y caminos salían como un borde pardo y una tabla suelta, render 11-11):
    // nada macizo más allá de 80 m del eje salvo el delantal plano y los postes finos.
    let fuera = 0;
    torre.traverse((o) => { if (!o.isMesh || !o.visible || o.material?.transparent) return; const b = new m.THREE.Box3().setFromObject(o), t = b.getSize(new m.THREE.Vector3());
      if (Math.max(Math.abs(b.min.x), Math.abs(b.max.x), Math.abs(b.min.y), Math.abs(b.max.y)) > 82 && Math.min(t.x, t.y) > 0.5) fuera++; });
    ok(fuera === 0, `plataforma: nada macizo fuera de la losa (${fuera})`);
    // Celosía fina: barras delgadas (Ø ≤ 0,3 m) de la torre en número de trama densa, no cuatro cruces por tramo.
    let finas = 0;
    torre.traverse((o) => { if (!o.isMesh || !o.geometry) return; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; if (b.max.x - b.min.x <= 0.3 && Math.abs(b.max.y - b.min.y - 1) < 1e-3 && o.scale.y > 3) finas++; });
    ok(finas >= 250, `torre: celosía fina (${finas} barras delgadas ≥ 250)`);
  }
  // Reflejos: cúpula de cielo con el sol donde toca (cualquier hora y lugar) y enganchada a la capa de las piezas.
  {
    const e = m.escenaCielo(90, 30), d = e.userData.dirSol;
    ok(d && d.x > 0.8 && Math.abs(d.y) < 0.05 && Math.abs(d.z - 0.5) < 0.01, `entorno: sol al este a 30° en la cúpula (${d?.toArray().map((v) => v.toFixed(2))})`);
    ok(/escena\.environment = (entornoCielo|entornoFisico)\(/.test(readFileSync(join(raiz, 'src', 'capa-ataques.ts'), 'utf8')), 'entorno: la capa de las piezas 3D usa el cielo como mapa de entorno');
  }
  // La misión real del mapa (src/mision-starship.ts, la que pinta capa-ataques), no el efecto antiguo.
  const ef = m.misionStarship({en: new m.THREE.Vector3(), escala: 1, inicio: 0, regreso: 'torre'});
  ef.actualizar(m.planMision().en.despegue + 1.8); // ≈ t=4 del reel
  const zs = [], rs = [], tops = [];
  ef.grupo.traverse((o) => {
    const P = o.geometry?.attributes?.aCentro, C = o.geometry?.attributes?.aColor, T = o.geometry?.attributes?.aTRV;
    if (!P || P.count < 400 || o.parent?.type === undefined) return;
    for (let i = 0; i < P.count; i++) if (C.getW(i) > 0.05) { zs.push(P.getZ(i)); tops.push(P.getZ(i) + T.getX(i) / 2); rs.push(Math.hypot(P.getX(i), P.getY(i))); }
  });
  const p90 = (a) => a.sort((u, v) => u - v)[Math.floor(a.length * 0.9)] ?? 0;
  const z90 = p90(zs), r90 = p90(rs);
  ok(zs.length > 50, `nube: hay bocanadas al despegar (${zs.length})`);
  ok(z90 < 20, `nube: baja (p90 de altura de los centros ${z90.toFixed(0)} m < 20 m)`);
  const t90 = p90(tops);
  ok(t90 < 45, `nube: su techo deja ver la pila de 121 m y la torre (p90 del techo ${t90.toFixed(0)} m < 45 m)`);
  ok(r90 > 6 * z90, `nube: se extiende en horizontal (p90 radio ${r90.toFixed(0)} m > 6 × altura)`);
  // La nube es del suelo: con la pila agrandada para leerse en vuelo (×60 a 15 km) no crece con ella (QA 12-11: tortita
  // crema de ~40 km sobre el golfo a t=10–20 s); en la mesa sigue el factor compartido de la pila.
  ok(typeof m.factorNubeSuelo === 'function' && m.factorNubeSuelo(1, 60, 15000) <= 1.001 && m.factorNubeSuelo(2.5, 2.5, 20) === 2.5
    && m.factorNubeSuelo(1, 3, 0) === 3, 'nube: factor de la plataforma en vuelo, el de la pila sobre la mesa');
  const fuenteM = readFileSync(join(raiz, 'src', 'mision-starship.ts'), 'utf8');
  ok(/vCob = clamp\(r \/ max\(rMin/.test(fuenteM) && /mix\(0\.16, 1\.0, vCob\)/.test(fuenteM), 'estela: ensanchada al mínimo en píxeles, con el alfa de su ancho real (sin tubo blanco opaco)');
  ok(/pxReal > 3 \?/.test(fuenteM), 'nube: de lejos se apaga en vez de mantener bocanadas de 13 px');
} finally { rmSync(dir, {recursive: true, force: true}); }

// ── 3 y 4. Proyecto ─────────────────────────────────────────────────────────────────────────────────────────────
for (const f of ['16x9', '9x16']) {
  const p = JSON.parse(readFileSync(join(raiz, 'scripts', 'cine-graficos', 'proyectos', `necocli-iss.${f}.json`), 'utf8'));
  const mision = p.elementos.find((e) => e.modo === 'lanzamiento' || e.tipo === 'ataque');
  const malas = p.elementos.filter((e) => e.guia && mision && e.ancla === mision.id);
  ok(!malas.length, `${f}: ninguna guía apunta al vehículo en vuelo (${malas.map((e) => e.nombre).join(', ') || 'ninguna'})`);
  const c0 = p.camara[0];
  ok(c0.rasante && c0.inclinacion >= 75, `${f}: apertura rasante (inclinación ${c0.inclinacion}° ≥ 75°, plano rasante)`);
  ok(!c0.rasante || p.estilo === 'hiperreal', `${f}: el plano rasante solo con un estilo con cielo y bruma (${p.estilo})`);
  // Necoclí (8,426 N, 76,784 O; OSM) desde la plataforma: la cámara mira hacia el pueblo y la costa.
  const [lo, la] = mision?.origen ?? c0.centro;
  const rumboPueblo = (Math.atan2((-76.784 - lo) * Math.cos((la * Math.PI) / 180), 8.426 - la) * 180) / Math.PI;
  const dif = Math.abs((((c0.rumbo - rumboPueblo) % 360) + 540) % 360 - 180);
  ok(dif < 35, `${f}: la apertura mira al pueblo de Necoclí (rumbo ${c0.rumbo}°, pueblo a ${rumboPueblo.toFixed(0)}°, Δ ${dif.toFixed(0)}° < 35°)`);
}
// ── Cámara rasante por plano (general: cualquier proyecto) ────────────────────────────────────────────────────────
{
  const d3 = mkdtempSync(join(raiz, '.tmp', 'prueba-pulido-c-')); const s3 = join(d3, 'c.mjs');
  await build({entryPoints: [join(raiz, 'src', 'camara.ts')], bundle: true, format: 'esm', platform: 'neutral', outfile: s3, logLevel: 'silent', mainFields: ['module', 'main']});
  const C = await import(s3); rmSync(d3, {recursive: true, force: true});
  const kf = (extra) => [{id: 'a', t: 0, centro: [0, 0], zoom: 15, rumbo: 0, inclinacion: 80, curva: 'lineal', vuelo: false, ...extra}];
  const con = C.vistaEn(kf({rasante: true}), 0, 960)?.inclinacion, sin = C.vistaEn(kf({}), 0, 960)?.inclinacion;
  ok(con >= 78 && sin <= C.INCLINACION_MAXIMA + 1e-6, `cámara: rasante solo por plano (con ${con?.toFixed(1)}°, sin ${sin?.toFixed(1)}°)`);
}
{
  // Relleno de cielo frío en la capa de las piezas 3D: azul > rojo (el acero se lee gris en sombra a hora dorada).
  const m2 = /HemisphereLight\('#([0-9A-F]{6})'/i.exec(readFileSync(join(raiz, 'src', 'capa-ataques.ts'), 'utf8'));
  const [r, , b] = m2 ? [0, 2, 4].map((q) => parseInt(m2[1].slice(q, q + 2), 16)) : [255, 0, 0];
  ok(b > r + 20, `luz: relleno de cielo frío en las piezas 3D (R ${r}, B ${b})`);
}
// ── 5. Mesa: hormigón con textura (cualquier plataforma de Starship) ─────────────────────────────────────────────────
{
  let H = null;
  try { const d2 = mkdtempSync(join(raiz, '.tmp', 'prueba-pulido-h-')); const s2 = join(d2, 'h.mjs');
    await build({entryPoints: [join(raiz, 'src', 'hormigon-plataforma.ts')], bundle: true, format: 'esm', platform: 'neutral', outfile: s2, logLevel: 'silent'});
    H = await import(s2); rmSync(d2, {recursive: true, force: true}); } catch { H = null; }
  ok(Boolean(H?.pintarHormigonPlataforma), 'mesa: hay hormigón procedimental (src/hormigon-plataforma.ts)');
  if (H?.pintarHormigonPlataforma) {
    const N = 512, t = H.pintarHormigonPlataforma(N);
    const L = (i, j) => { const o = (j * N + i) * 4; return 0.3 * t[o] + 0.59 * t[o + 1] + 0.11 * t[o + 2]; };
    // Baldosas = cada paño de 5 m con un tono plano: la variación DENTRO de un paño debe ser comparable a la de entre paños.
    let dentro = 0, cuenta = 0;
    for (let j = 40; j < N - 40; j += 3) for (let i = 40; i < N - 41; i += 3) { dentro += Math.abs(L(i, j) - L(i + 1, j)); cuenta++; }
    ok(dentro / cuenta > 2.5, `mesa: árido y manchas, no baldosas planas (variación entre píxeles vecinos ${(dentro / cuenta).toFixed(1)} > 2,5)`);
    let amarillo = 0, oscuro = 0;
    for (let o = 0; o < t.length; o += 4) { if (t[o] > t[o + 2] + 60 && t[o + 1] > t[o + 2] + 40) amarillo++; if (t[o] + t[o + 1] + t[o + 2] < 300) oscuro++; }
    ok(amarillo > N * N * 0.002, `mesa: señalización amarilla (${amarillo} px)`);
    ok(oscuro > N * N * 0.005, `mesa: quemaduras de escape (${oscuro} px)`);
  }
}
console.log(fallos ? `\n${fallos} fallos` : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
