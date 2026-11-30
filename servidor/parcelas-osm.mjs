// Parcelas de cultivo de OpenStreetMap para el suelo a escala de calle (23-11, encargo jarkov-nuuk-real).
//
// El campo de Járkov a z14–17 se pintaba con una retícula INVENTADA (servidor/cobertura-teselas.mjs, surcos: parcelas de
// 150–450 × 400–1200 m con una orientación al azar por «comarca» de 3,2 km, lindes rectas y un tinte de cultivo, rastrojo
// o labrado por parcela). Sobre la foto real eso contradecía la foto: a z14 rectángulos norte–sur sobre campos que en la
// foto de Esri y en la de EOX van en diagonal, y a z17 lindes rectas que no existen. OSM ya trae los campos: en la estepa
// de Járkov los polígonos `landuse=farmland` (OpenMapTiles: landcover/farmland) y los bosquetes de linde (wood) casan con las
// lindes de la foto de Esri (lámina docs/img/jarkov-nuuk-real.jpg), y los caminos de servicio (track) van por ellas.
//
// Por tesela de salida (z ≥ 14, dentro de UNA tesela z14 de OpenMapTiles, con su búfer):
//   id       parcela de cada píxel (índice + 1 del polígono de farmland que lo contiene; 0 = ninguna)
//   th       dirección de las hileras de cada parcela (rad, en coordenadas de tesela: x al este, y al sur), la de sus lados
//            más largos (media circular de 4θ de sus aristas REALES para la familia de ejes y, de los dos ejes, el que suma
//            más longitud). Las aristas de recorte de la tesela vectorial (sobre su borde o fuera) no cuentan: no son lindes.
//   ventana  la familia de ejes de TODAS las lindes reales de la tesela z12 que la contiene (4 × 4 teselas z14, ~6 km): una
//            orientación por ventana FIJA del mundo, igual a todos los zooms (aprendizaje del 22-11, nunca la tesela de salida).
//            Un campo cortado por el borde de una tesela z14 llega en dos trozos con aristas distintas: con un ángulo propio
//            por trozo las hileras (ruido en coordenadas giradas alrededor del origen del mundo, a ~10⁷ m) cambiaban de fase
//            en la junta. Por eso el campo cuya familia cae a ≤ 15° de la de su ventana toma EXACTAMENTE la de la ventana (el
//            mismo ángulo a los dos lados de la junta: hileras continuas); solo un campo de otra orientación lleva la suya.
//   borde    distancia (m) de cada píxel a la linde real más cercana (aristas reales de farmland y wood) y `pista`, a la
//            pista de tierra (transportation/track) más cercana; Infinity más allá de MAX_M.
import {PbfReader as Pbf} from 'pbf';
import {VectorTile} from '@mapbox/vector-tile';
import {pbfDe} from './costa-teselas.mjs';

/** Distancia máxima (m) que se calcula a una linde o pista: más allá el campo no la ve. */
export const MAX_M = 14;
const memo = new Map();

const C = 40075016.686;
const latDeY = (yf) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * yf))) * 180) / Math.PI;

/** ¿Arista de recorte? Las dos puntas sobre (o fuera de) el mismo borde de la tesela vectorial. */
const esRecorte = (a, b, E) => (a[0] <= 0 && b[0] <= 0) || (a[0] >= E && b[0] >= E) || (a[1] <= 0 && b[1] <= 0) || (a[1] >= E && b[1] >= E);

/** Dirección de las hileras de un conjunto de aristas [ax, ay, bx, by]: {th, fuerza, largo} o null. */
export const direccionHileras = (aristas) => {
  let c4 = 0, s4 = 0, largo = 0;
  for (const [ax, ay, bx, by] of aristas) {
    const L = Math.hypot(bx - ax, by - ay), t = Math.atan2(by - ay, bx - ax);
    c4 += L * Math.cos(4 * t); s4 += L * Math.sin(4 * t); largo += L;
  }
  if (!(largo > 0)) return null;
  const t0 = Math.atan2(s4, c4) / 4;
  // De los dos ejes de la familia, el de los lados más largos (las hileras van a lo largo del campo).
  let l0 = 0, l1 = 0;
  for (const [ax, ay, bx, by] of aristas) {
    const L = Math.hypot(bx - ax, by - ay), t = Math.atan2(by - ay, bx - ax);
    const d = Math.abs(Math.cos(t - t0));
    if (d > Math.SQRT1_2) l0 += L; else l1 += L;
  }
  return {th: l0 >= l1 ? t0 : t0 + Math.PI / 2, fuerza: Math.hypot(c4, s4) / largo, largo};
};

/** Rasgos de la tesela z14: polígonos de farmland (anillos), aristas reales de lindes y pistas, en unidades de la tesela. */
const rasgosZ14 = async (x, y) => {
  const k = `${x}/${y}`;
  if (memo.has(k)) return memo.get(k);
  const p = (async () => {
    const b = await pbfDe(14, x, y).catch(() => null);
    if (b === null) return null;
    const r = {E: 4096, campos: [], lindes: [], pistas: []};
    if (!b.length) return r;
    const vt = new VectorTile(new Pbf(b));
    const lc = vt.layers.landcover;
    if (lc) {
      r.E = lc.extent;
      for (let i = 0; i < lc.length; i++) {
        const f = lc.feature(i), cl = f.properties.class;
        if (f.type !== 3 || (cl !== 'farmland' && cl !== 'wood')) continue;
        const anillos = f.loadGeometry().map((a) => a.map((q) => [q.x, q.y]));
        const aristas = [];
        for (const a of anillos) for (let q = 1; q < a.length; q++) if (!esRecorte(a[q - 1], a[q], lc.extent)) aristas.push([a[q - 1][0], a[q - 1][1], a[q][0], a[q][1]]);
        r.lindes.push(...aristas);
        if (cl === 'farmland') r.campos.push({anillos, aristas, dir: direccionHileras(aristas)});
      }
    }
    const tr = vt.layers.transportation;
    if (tr) {
      const s = r.E / tr.extent;
      for (let i = 0; i < tr.length; i++) {
        const f = tr.feature(i);
        if (f.type !== 2 || f.properties.class !== 'track' || f.properties.brunnel === 'tunnel') continue;
        for (const l of f.loadGeometry()) for (let q = 1; q < l.length; q++) r.pistas.push([l[q - 1].x * s, l[q - 1].y * s, l[q].x * s, l[q].y * s]);
      }
    }
    return r;
  })();
  memo.set(k, p);
  if (memo.size > 64) memo.delete(memo.keys().next().value);
  const r = await p;
  if (r === null) memo.delete(k); // un fallo no se guarda para siempre (aprendizaje 12-11)
  return r;
};

/** Familia de ejes (mod 90°) de las lindes reales de la tesela z12 (x12, y12): {t0, l0, l1} o null (l0/l1: largo por eje). */
const memoRegion = new Map();
const familiaRegion = (x12, y12) => {
  const k = `${x12}/${y12}`;
  if (!memoRegion.has(k)) {
    const p = (async () => {
      const aristas = [];
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const r = await rasgosZ14(x12 * 4 + i, y12 * 4 + j);
        if (!r) continue;
        const s = 1 / r.E;
        for (const [ax, ay, bx, by] of [...r.lindes, ...r.pistas]) aristas.push([(i + ax * s), (j + ay * s), (i + bx * s), (j + by * s)]);
      }
      const d = direccionHileras(aristas);
      return d && d.fuerza > 0.15 ? d : null;
    })();
    memoRegion.set(k, p);
    if (memoRegion.size > 32) memoRegion.delete(memoRegion.keys().next().value);
  }
  return memoRegion.get(k);
};
/** Ángulo de ejes más cercano de la familia t0 (mod 90°) a t, o null si se aparta más de `tol`. */
const encajar = (t, t0, tol) => {
  const d = ((t - t0) % (Math.PI / 2) + Math.PI * 2.5) % (Math.PI / 2);
  const e = Math.min(d, Math.PI / 2 - d);
  if (e > tol) return null;
  // El eje de la familia más próximo a t (t0 + m·90°).
  const m = Math.round((t - t0) / (Math.PI / 2));
  return t0 + m * Math.PI / 2;
};

/** Distancia al segmento (en unidades) del punto (px, py). */
const distSeg = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};

/**
 * Parcelas de la tesela de salida (z, x, y), z ≥ 14 (null si z < 14 o sin datos de OSM). Rejilla de 256 × 256 píxeles.
 * {id: Uint16Array, th: Float32Array (por parcela, índice id − 1; NaN sin dirección), ventana: rad | null,
 *  borde: Float32Array (m), pista: Float32Array (m), n: nº de parcelas}
 */
export const parcelasTesela = async (z, x, y) => {
  if (z < 14) return null;
  const k = 2 ** (z - 14), x14 = Math.floor(x / k), y14 = Math.floor(y / k);
  const r = await rasgosZ14(x14, y14);
  if (!r) return null;
  const E = r.E, paso = E / k / 256; // unidades de la tesela z14 por píxel de salida
  const u0 = (x - x14 * k) * E / k, v0 = (y - y14 * k) * E / k; // esquina de la tesela de salida en unidades z14
  const lat = latDeY((y + 0.5) / 2 ** z);
  const mU = (C * Math.cos((lat * Math.PI) / 180)) / (2 ** 14 * E); // metros por unidad
  const N = 256, id = new Uint16Array(N * N);
  const th = new Float32Array(r.campos.length).fill(NaN);
  const reg = await familiaRegion(Math.floor(x14 / 4), Math.floor(y14 / 4));
  const TOL = (15 * Math.PI) / 180;
  const u1 = u0 + N * paso, v1 = v0 + N * paso;
  r.campos.forEach((c, ic) => {
    // Dirección propia solo si el campo es un polígono de lados claros (fuerza de 4θ ≥ 0,4); un multipolígono irregular
    // (varios campos fundidos, orilla de un río) no dice nada de sus hileras: toma la de su ventana.
    if (c.dir && c.dir.largo * mU > 60 && (c.dir.fuerza >= 0.4 || !reg)) th[ic] = (reg && encajar(c.dir.th, reg.th, TOL)) ?? c.dir.th;
    else if (reg) th[ic] = reg.th;
    // Caja del polígono: fuera de la tesela, ni se mira.
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const a of c.anillos) for (const [px, py] of a) { bx0 = Math.min(bx0, px); bx1 = Math.max(bx1, px); by0 = Math.min(by0, py); by1 = Math.max(by1, py); }
    if (bx1 < u0 || bx0 > u1 || by1 < v0 || by0 > v1) return;
    // Relleno par-impar por filas (los anillos de un multipolígono, exteriores y huecos, a la vez).
    const xs = [];
    for (let j = Math.max(0, Math.floor((by0 - v0) / paso)); j < Math.min(N, Math.ceil((by1 - v0) / paso) + 1); j++) {
      const vy = v0 + (j + 0.5) * paso;
      xs.length = 0;
      for (const a of c.anillos) for (let q = 0, w = a.length - 1; q < a.length; w = q++) {
        const [ax, ay] = a[w], [bx, by] = a[q];
        if ((ay > vy) !== (by > vy)) xs.push(ax + ((vy - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((p, q) => p - q);
      for (let q = 0; q + 1 < xs.length; q += 2) {
        const i0 = Math.max(0, Math.ceil((xs[q] - u0) / paso - 0.5)), i1 = Math.min(N - 1, Math.floor((xs[q + 1] - u0) / paso - 0.5));
        for (let i = i0; i <= i1; i++) id[j * N + i] = ic + 1;
      }
    }
  });
  const campo = (segs) => {
    const d = new Float32Array(N * N).fill(Infinity);
    const R = MAX_M / mU; // en unidades
    for (const [ax, ay, bx, by] of segs) {
      if (Math.max(ax, bx) < u0 - R || Math.min(ax, bx) > u1 + R || Math.max(ay, by) < v0 - R || Math.min(ay, by) > v1 + R) continue;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - u0) / paso)), i1 = Math.min(N - 1, Math.ceil((Math.max(ax, bx) + R - u0) / paso));
      const j0 = Math.max(0, Math.floor((Math.min(ay, by) - R - v0) / paso)), j1 = Math.min(N - 1, Math.ceil((Math.max(ay, by) + R - v0) / paso));
      for (let j = j0; j <= j1; j++) {
        const py = v0 + (j + 0.5) * paso;
        for (let i = i0; i <= i1; i++) {
          const m = distSeg(u0 + (i + 0.5) * paso, py, ax, ay, bx, by) * mU;
          if (m < d[j * N + i]) d[j * N + i] = m;
        }
      }
    }
    return d;
  };
  return {id, th, ventana: reg ? reg.th : null,
    borde: campo(r.lindes), pista: campo(r.pistas), n: r.campos.length};
};
