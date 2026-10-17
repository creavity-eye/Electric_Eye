// Puentes de la ciudad 3D como volúmenes (src/ciudad-vida3d.ts los planta; src/ciudad-edificios3d.ts los pinta con su
// sol y su mapa de sombras). Las teselas de OpenMapTiles no traen el polígono del puente, solo las líneas de
// transportation con brunnel=bridge: aquí se unen los trozos de cada puente (de tesela en tesela y entre clases) y, a lo
// largo de esa línea, se levanta:
//   · el tablero con su grosor, de la anchura de la vía (calzada y aceras; vía de tren; pasarela) y, si sobre él hay
//     edificios (el Ponte Vecchio, con sus tiendas), lo bastante ancho para llevarlos;
//   · el perfil: rampas en los estribos y lomo en el centro (aquí el agua y las orillas están a la misma altura, así que
//     el arco se ve porque el tablero sube; la altura del lomo crece con la luz del puente);
//   · los pretiles a los dos lados (de piedra, o barandilla metálica);
//   · las pilas: en el agua, con tajamares aguas arriba y abajo en los de piedra; columnas en los de viga;
//   · el tipo, por reglas (OpenMapTiles no trae bridge:structure): de piedra en arcos en los cascos históricos (Europa,
//     Mediterráneo, París) si la luz no pasa de 260 m; atirantado si es largo (más de 280 m) y de vía principal; de viga
//     metálica en el resto (y los de tren).
// Todo determinista (sale de la geometría). Datos © OpenStreetMap contributors · OpenMapTiles · OpenFreeMap.
import * as THREE from 'three';
import type {Tramo} from './ciudad-trafico';
import {toca} from './trozos';

export type TipoPuente = 'piedra' | 'viga' | 'atirantado';

/** Un puente: su eje (metros locales) remuestreado, su perfil y su anchura. */
export type Puente = {
  x: Float64Array; y: Float64Array; s: Float64Array; L: number;
  /** Altura del tablero (cara de arriba) en cada muestra, sobre el suelo de los estribos. */
  z: Float64Array;
  /** Base: la altura del terreno en cada estribo (0 sin relieve), interpolada a lo largo. */
  base0: number; base1: number;
  ancho: number; calzada: number; tipo: TipoPuente; tren: boolean; cls: string;
  /** Lleva edificios encima (tiendas del Ponte Vecchio): tablero ensanchado bajo ellos. */
  conEdificios: boolean;
  /** Tramos de calle que van por este puente: su posición a lo largo del eje (s0) y si van en el mismo sentido. */
  tramos: Map<Tramo, {s0: number; mismo: boolean}>;
};

const PASO = 2;
const ANCHO_VIA: Record<string, number> = {motorway: 24, trunk: 20, primary: 17, secondary: 14, tertiary: 12, minor: 9, busway: 9, service: 5};

type Clave = (x: number, y: number) => string;
const claveDe: Clave = (x, y) => `${Math.round(x * 2)},${Math.round(y * 2)}`;

/**
 * Une los tramos de puente (de cualquier clase) en puentes: cadenas que siguen por nudos donde solo se tocan dos
 * tramos de puente. Devuelve también, para cada tramo, su puente y dónde empieza en él.
 */
export function* unirPuentes(tramos: Tramo[], opciones: {aspecto: string; agua: (x: number, y: number) => boolean;
  edificios: {x: number; y: number; r: number; h: number}[]; terreno: (x: number, y: number) => number}): Generator<void, Puente[]> {
  const bt = tramos.filter((t) => t.puente && t.L > 1);
  const extremos = new Map<string, {t: Tramo; fin: boolean}[]>();
  const poner = (k: string, v: {t: Tramo; fin: boolean}) => {
    const l = extremos.get(k);
    if (l) l.push(v);
    else extremos.set(k, [v]);
  };
  for (const t of bt) {
    poner(claveDe(t.x[0], t.y[0]), {t, fin: false});
    poner(claveDe(t.x[t.x.length - 1], t.y[t.y.length - 1]), {t, fin: true});
  }
  const usado = new Set<Tramo>();
  const puentes: Puente[] = [];
  // Empezar por los tramos que acaban en un extremo libre (o en un cruce): luego, los anillos que queden.
  const grado = (t: Tramo, fin: boolean) => extremos.get(fin ? claveDe(t.x[t.x.length - 1], t.y[t.y.length - 1]) : claveDe(t.x[0], t.y[0]))?.length ?? 0;
  const orden = [...bt].sort((a, b) => (grado(a, false) === 2 ? 1 : 0) - (grado(b, false) === 2 ? 1 : 0) || b.L - a.L);
  for (const t0 of orden) {
    if (usado.has(t0)) continue;
    // Hacia atrás desde el inicio hasta un extremo que no siga, y de ahí hacia delante.
    let t: Tramo = t0, adelante = true;
    usado.add(t0);
    const vistos = new Set([t0]);
    for (;;) {
      const k: string = adelante ? claveDe(t.x[0], t.y[0]) : claveDe(t.x[t.x.length - 1], t.y[t.y.length - 1]);
      const l: {t: Tramo; fin: boolean}[] = extremos.get(k) ?? [];
      if (l.length !== 2) break;
      const actual: Tramo = t;
      const otro = l.find((e) => e.t !== actual);
      if (!otro || vistos.has(otro.t)) break;
      vistos.add(otro.t);
      t = otro.t;
      adelante = otro.fin; // llegamos a su fin: seguimos hacia su inicio
    }
    // t es el primer tramo; recorrer hacia delante.
    const cadena: {t: Tramo; mismo: boolean}[] = [];
    // Sentido del primer tramo: el extremo libre es su inicio si `adelante` (llegamos buscando hacia su inicio).
    let mismo = adelante;
    const vistos2 = new Set<Tramo>();
    for (;;) {
      cadena.push({t, mismo});
      vistos2.add(t);
      usado.add(t);
      const k: string = mismo ? claveDe(t.x[t.x.length - 1], t.y[t.y.length - 1]) : claveDe(t.x[0], t.y[0]);
      const l: {t: Tramo; fin: boolean}[] = extremos.get(k) ?? [];
      if (l.length !== 2) break;
      const actual: Tramo = t;
      const otro = l.find((e) => e.t !== actual);
      if (!otro || vistos2.has(otro.t)) break;
      t = otro.t;
      mismo = !otro.fin;
    }
    puentes.push(hacerPuente(cadena, opciones));
    if (toca()) yield; // plantación por trozos (src/trozos.ts)
  }
  const fundidos = fusionarParalelos(puentes.filter((p) => p.L >= 6));
  // Restos de pocos metros pegados al estribo de otro puente (el tramo de la vía que OSM marca como puente hasta la
  // esquina): saldrían como una losa suelta junto al estribo; van a ras de suelo.
  const extremo = (p: Puente) => [[p.x[0], p.y[0]], [p.x[p.x.length - 1], p.y[p.y.length - 1]]];
  return fundidos.filter((p) => p.L >= 20 || !fundidos.some((q) => q !== p && q.L >= 20 &&
    extremo(p).some(([x, y]) => extremo(q).some(([a, b]) => Math.hypot(a - x, b - y) < q.ancho / 2 + 4))));
}

/** Muestra más cercana de un puente a (x, y): índice, distancia lateral (con signo, a la izquierda) y s. */
const proyectar = (p: Puente, x: number, y: number) => {
  let im = 0, dm = Infinity;
  for (let i = 0; i < p.x.length; i++) {
    const d = (p.x[i] - x) ** 2 + (p.y[i] - y) ** 2;
    if (d < dm) [dm, im] = [d, i];
  }
  const a = Math.max(0, im - 1), b = Math.min(p.x.length - 1, im + 1);
  const tx = p.x[b] - p.x[a], ty = p.y[b] - p.y[a];
  const l = Math.hypot(tx, ty) || 1;
  const lat = (-(ty / l) * (x - p.x[im]) + (tx / l) * (y - p.y[im]));
  const lon = ((tx / l) * (x - p.x[im]) + (ty / l) * (y - p.y[im]));
  return {i: im, lat, s: Math.min(p.L, Math.max(0, p.s[im] + lon)), tx: tx / l, ty: ty / l};
};

/**
 * Un mismo puente viene a veces en varias líneas paralelas (la calzada y sus aceras, o el Ponte Vecchio con tres
 * sendas): cada una levantaría su tablero y saldrían varios superpuestos. Se queda el más ancho, que se ensancha hasta
 * cubrirlos, y los tramos de los otros pasan a ir por él (con su posición a lo largo).
 */
const fusionarParalelos = (puentes: Puente[]) => {
  const orden = [...puentes].sort((a, b) => b.ancho - a.ancho || b.L - a.L);
  const quedan: Puente[] = [];
  for (const p of orden) {
    let dueño: Puente | null = null;
    for (const q of quedan) {
      let dentro = 0, lat = 0;
      for (let i = 0; i < p.x.length; i += 2) {
        const pr = proyectar(q, p.x[i], p.y[i]);
        if (Math.abs(pr.lat) <= q.ancho / 2 + p.ancho / 2 + 0.5 && pr.s > 0.5 && pr.s < q.L - 0.5) {
          dentro++;
          lat = Math.max(lat, Math.abs(pr.lat) + p.ancho / 2);
        }
      }
      if (dentro >= Math.ceil(p.x.length / 2) * 0.75) {
        dueño = q;
        q.ancho = Math.min(36, Math.max(q.ancho, 2 * lat));
        q.conEdificios ||= p.conEdificios;
        break;
      }
    }
    if (!dueño) {
      quedan.push(p);
      continue;
    }
    for (const [t] of p.tramos) {
      const a = proyectar(dueño, t.x[0], t.y[0]);
      const n = t.x.length;
      const mismo = (t.x[n - 1] - t.x[0]) * a.tx + (t.y[n - 1] - t.y[0]) * a.ty >= 0;
      const s0 = mismo ? a.s : proyectar(dueño, t.x[n - 1], t.y[n - 1]).s;
      dueño.tramos.set(t, {s0, mismo});
    }
  }
  return quedan;
};

const hacerPuente = (cadena: {t: Tramo; mismo: boolean}[], o: {aspecto: string; agua: (x: number, y: number) => boolean;
  edificios: {x: number; y: number; r: number; h: number}[]; terreno: (x: number, y: number) => number}): Puente => {
  const xs: number[] = [], ys: number[] = [];
  const tramos = new Map<Tramo, {s0: number; mismo: boolean}>();
  let acum = 0;
  let cls = 'minor', anchoMax = 0, tren = false;
  for (const {t, mismo} of cadena) {
    const n = t.x.length;
    tramos.set(t, {s0: acum, mismo});
    for (let i = 0; i < n; i++) {
      const k = mismo ? i : n - 1 - i;
      const [x, y] = [t.x[k], t.y[k]];
      if (xs.length && Math.hypot(x - xs[xs.length - 1], y - ys[ys.length - 1]) < 0.05) continue;
      if (xs.length) acum += Math.hypot(x - xs[xs.length - 1], y - ys[ys.length - 1]);
      xs.push(x);
      ys.push(y);
    }
    const a = t.cls === 'rail' || t.cls === 'transit' ? 8 : t.cls === 'path' || t.cls === 'track' ? 5 : (ANCHO_VIA[t.cls] ?? 8) + 4.5;
    if (a > anchoMax) {
      anchoMax = a;
      cls = t.cls;
    }
    if (t.cls === 'rail' || t.cls === 'transit') tren = true;
  }
  // Remuestreo cada PASO m.
  const sOrig = [0];
  for (let i = 1; i < xs.length; i++) sOrig.push(sOrig[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]));
  const L = sOrig[sOrig.length - 1];
  const n = Math.max(2, Math.ceil(L / PASO) + 1);
  const x = new Float64Array(n), y = new Float64Array(n), s = new Float64Array(n), z = new Float64Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const si = (L * i) / (n - 1);
    while (j < sOrig.length - 2 && sOrig[j + 1] < si) j++;
    const f = (si - sOrig[j]) / Math.max(1e-9, sOrig[j + 1] - sOrig[j]);
    x[i] = xs[j] + (xs[j + 1] - xs[j]) * f;
    y[i] = ys[j] + (ys[j + 1] - ys[j]) * f;
    s[i] = si;
  }
  // ¿Sobre el agua? (tipo y pilas)
  let sobreAgua = 0;
  for (let i = 0; i < n; i++) if (o.agua(x[i], y[i])) sobreAgua++;
  const agua = sobreAgua > n * 0.3;
  const historico = ['mediterranea', 'europa', 'paris'].includes(o.aspecto);
  const principal = ['motorway', 'trunk', 'primary'].includes(cls);
  const tipo: TipoPuente = tren ? 'viga' : L > 280 && principal ? 'atirantado' : historico && agua && L <= 260 ? 'piedra' : 'viga';
  // Anchura: la de la vía; si hay edificios encima (tiendas del Ponte Vecchio), hasta cubrirlos.
  let ancho = anchoMax;
  let conEdificios = false;
  for (const e of o.edificios) {
    // Distancia del centro del edificio al eje y si queda dentro del tramo sobre el agua.
    let dmin = Infinity, imin = 0;
    for (let i = 0; i < n; i += 2) {
      const d = Math.hypot(e.x - x[i], e.y - y[i]);
      if (d < dmin) [dmin, imin] = [d, i];
    }
    if (dmin < 16 && imin > 2 && imin < n - 3 && o.agua(e.x, e.y)) {
      ancho = Math.max(ancho, 2 * (dmin + e.r) + 1);
      conEdificios = true;
    }
  }
  ancho = Math.min(ancho, 34);
  // Perfil: rampas en los estribos y lomo; con edificios encima, más tendido (el Ponte Vecchio es casi llano).
  // Lomo: crece con la luz (un puentecillo de 8 m sobre una acequia apenas se levanta).
  const H = tipo === 'atirantado' ? 8 : Math.min(tipo === 'piedra' ? 7 : 6, Math.max(Math.min(2.6, L * 0.065), L * (tipo === 'piedra' ? 0.065 : 0.05)), Math.max(0.4, L * 0.065));
  // Con tiendas encima, llano con rampas cortas en los estribos (las tiendas apoyan en el tablero de punta a punta).
  const r = conEdificios ? Math.min(14, L * 0.18) : Math.min(L * 0.3, 28);
  const suave = (a: number) => (a <= 0 ? 0 : a >= 1 ? 1 : a * a * (3 - 2 * a));
  for (let i = 0; i < n; i++) z[i] = H * suave(s[i] / r) * suave((L - s[i]) / r);
  return {x, y, s, L, z, base0: o.terreno(x[0], y[0]), base1: o.terreno(x[n - 1], y[n - 1]), ancho, calzada: tren ? 0 : anchoMax - 4.5,
    tipo, tren, cls, tramos, conEdificios};
};

/** Altura absoluta del tablero (cara de arriba) a la distancia s del eje del puente. */
export const alturaPuente = (p: Puente, s: number) => {
  const f = Math.min(1, Math.max(0, s / p.L));
  const i = Math.min(p.z.length - 2, Math.floor(f * (p.z.length - 1)));
  const k = f * (p.z.length - 1) - i;
  return p.z[i] + (p.z[i + 1] - p.z[i]) * k + p.base0 + (p.base1 - p.base0) * f;
};

// ── Geometría ───────────────────────────────────────────────────────────────────────────────────────────────────
type RGB = [number, number, number];
const col = (h: string): RGB => {
  const c = new THREE.Color(h);
  return [c.r, c.g, c.b];
};

class Acum {
  pos: number[] = [];
  nor: number[] = [];
  color: number[] = [];
  /** Cuadrilátero (o triángulo con d repetido) con la normal que da su orientación. */
  quad(a: number[], b: number[], c: number[], d: number[], cl: RGB) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    let l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) {
      const wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      nx = uy * wz - uz * wy; ny = uz * wx - ux * wz; nz = ux * wy - uy * wx;
      l = Math.hypot(nx, ny, nz);
      if (l < 1e-9) return;
    }
    nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, c, a, c, d]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(nx, ny, nz);
      this.color.push(cl[0], cl[1], cl[2]);
    }
  }
  /** Caja orientada (centro, eje u, largo, ancho, z0–z1) sin cara de abajo. */
  caja(cx: number, cy: number, ux: number, uy: number, largo: number, ancho: number, z0: number, z1: number, cl: RGB) {
    const vx = -uy, vy = ux, hl = largo / 2, ha = ancho / 2;
    const e = [[-hl, -ha], [hl, -ha], [hl, ha], [-hl, ha]].map(([a, b]) => [cx + ux * a + vx * b, cy + uy * a + vy * b]);
    for (let i = 0; i < 4; i++) {
      const p = e[i], q = e[(i + 1) % 4];
      this.quad([p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1], cl);
    }
    this.quad([e[0][0], e[0][1], z1], [e[1][0], e[1][1], z1], [e[2][0], e[2][1], z1], [e[3][0], e[3][1], z1], cl);
  }
  /** Prisma de planta convexa (antihoraria) de z0 a z1. */
  prisma(pl: number[][], z0: number, z1: number, cl: RGB, clTapa = cl) {
    for (let i = 0; i < pl.length; i++) {
      const p = pl[i], q = pl[(i + 1) % pl.length];
      this.quad([p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1], cl);
    }
    for (let i = 1; i + 1 < pl.length; i++) this.quad([pl[0][0], pl[0][1], z1], [pl[i][0], pl[i][1], z1], [pl[i + 1][0], pl[i + 1][1], z1],
      [pl[i + 1][0], pl[i + 1][1], z1], clTapa);
  }
  geometria() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.computeBoundingSphere();
    return g;
  }
}

/** Colores por tipo (y de noche, más oscuros). */
const PALETA = {
  // Pietraforte florentina: arenisca ocre gris; tablero con losas; pretil algo más claro.
  piedra: {muro: '#CDBD9E', intrados: '#A99A82', pila: '#C2B193', pretil: '#D8CBB1', tablero: '#8F8A83', acera: '#CFC7B8'},
  viga: {muro: '#6F7C84', intrados: '#55606A', pila: '#B8B4AC', pretil: '#3E464C', tablero: '#7F7C78', acera: '#B9B3A9'},
  atirantado: {muro: '#D9D9D4', intrados: '#A9AAA6', pila: '#E2E1DC', pretil: '#5B6268', tablero: '#7F7C78', acera: '#BDB8AE'},
};

/**
 * Malla de todos los puentes (metros locales, z arriba). `agua` dice si un punto está sobre el agua (pilas) y
 * `terreno` la altura del suelo (0 sin relieve).
 */
export function* geometriaPuentes(puentes: Puente[], o: {agua: (x: number, y: number) => boolean; terreno: (x: number, y: number) => number;
  noche: boolean}): Generator<void, THREE.BufferGeometry> {
  const A = new Acum();
  const k = o.noche ? 0.32 : 1;
  for (const p of puentes) {
    if (toca()) yield;
    const P = PALETA[p.tipo];
    const c = (h: string): RGB => col(h).map((v) => v * k) as RGB;
    const [cMuro, cIntra, cPila, cPretil, cTab, cAcera] = [c(P.muro), c(P.intrados), c(P.pila), c(P.pretil), c(P.tablero), c(P.acera)];
    const n = p.x.length;
    const W = p.ancho / 2;
    const e = p.tipo === 'piedra' ? 1.1 : p.tipo === 'atirantado' ? 1.7 : 1.5; // canto del tablero
    // Normales a la izquierda en cada muestra (media de los segmentos vecinos).
    const nx = new Float64Array(n), ny = new Float64Array(n), tx = new Float64Array(n), ty = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      const dx = p.x[b] - p.x[a], dy = p.y[b] - p.y[a];
      const l = Math.hypot(dx, dy) || 1;
      tx[i] = dx / l; ty[i] = dy / l; nx[i] = -dy / l; ny[i] = dx / l;
    }
    const zA = (i: number) => alturaPuente(p, p.s[i]);
    const pt = (i: number, u: number, zz: number) => [p.x[i] + nx[i] * u, p.y[i] + ny[i] * u, zz];
    // Pilas: luces de ~30 m (piedra), ~40 m (viga); en el atirantado, el pilono en el centro y pilas de acceso.
    const luz = p.tipo === 'piedra' ? 30 : 40;
    const nVanos = Math.max(1, Math.round(p.L / luz));
    const pilas: number[] = [];
    for (let v = 1; v < nVanos; v++) pilas.push((p.L * v) / nVanos);
    const iDe = (s: number) => Math.min(n - 1, Math.max(0, Math.round((s / p.L) * (n - 1))));
    // Intradós (la cara de abajo): en piedra, arcos rebajados entre pilas; en viga, plano bajo el canto.
    const intrados = (i: number) => {
      const zt = zA(i), base = o.terreno(p.x[i], p.y[i]);
      if (p.tipo !== 'piedra') return zt - e;
      const s = p.s[i];
      const v = Math.min(nVanos - 1, Math.floor((s / p.L) * nVanos));
      const a = (p.L * v) / nVanos, b = (p.L * (v + 1)) / nVanos;
      const mid = (a + b) / 2, half = (b - a) / 2;
      const media = (p.base0 + p.base1) / 2;
      const zc = alturaPuente(p, mid) - 0.9; // clave del arco
      const zs = media + Math.max(0, (zc - media) * 0.12) - 0.4; // arranque, junto al agua
      const q = Math.min(1, Math.abs(s - mid) / half);
      const za = zs + (zc - zs) * Math.sqrt(Math.max(0, 1 - q * q));
      return Math.max(base - 0.4, Math.min(za, zt - 0.6));
    };
    // Tablero: cara de arriba (aceras y calzada), costados (muro o canto) e intradós.
    const bordes = p.tren || p.calzada <= 0 ? [-W, W] : [-W, -p.calzada / 2, p.calzada / 2, W];
    for (let i = 0; i + 1 < n; i++) {
      const z0 = zA(i), z1 = zA(i + 1);
      for (let b = 0; b + 1 < bordes.length; b++) {
        const u0 = bordes[b], u1 = bordes[b + 1];
        const cl = bordes.length === 4 && b === 1 ? cTab : bordes.length === 4 ? cAcera : cTab;
        A.quad(pt(i, u0, z0 + 0.02), pt(i + 1, u0, z1 + 0.02), pt(i + 1, u1, z1 + 0.02), pt(i, u1, z0 + 0.02), cl);
      }
      const b0 = intrados(i), b1 = intrados(i + 1);
      // Costados (izquierdo mirando a +n, derecho a −n).
      A.quad(pt(i, W, b0), pt(i + 1, W, b1), pt(i + 1, W, z1), pt(i, W, z0), cMuro);
      A.quad(pt(i + 1, -W, b1), pt(i, -W, b0), pt(i, -W, z0), pt(i + 1, -W, z1), cMuro);
      // Intradós, mirando abajo.
      A.quad(pt(i + 1, -W, b1), pt(i + 1, W, b1), pt(i, W, b0), pt(i, -W, b0), cIntra);
      // Pretiles.
      const [ph, pa] = p.tipo === 'piedra' ? [1.0, 0.5] : [1.1, 0.16];
      for (const lado of [-1, 1]) {
        const ue = lado * W, ui = lado * (W - pa);
        const [ua, ub] = lado > 0 ? [ui, ue] : [ue, ui];
        A.quad(pt(i, ua, z0 + ph), pt(i + 1, ua, z1 + ph), pt(i + 1, ub, z1 + ph), pt(i, ub, z0 + ph), cPretil);
        A.quad(pt(i, ue, z0), pt(i + 1, ue, z1), pt(i + 1, ue, z1 + ph), pt(i, ue, z0 + ph), lado > 0 ? cPretil : cPretil);
        A.quad(pt(i + 1, ui, z1), pt(i, ui, z0), pt(i, ui, z0 + ph), pt(i + 1, ui, z1 + ph), cPretil);
      }
    }
    // Testeros: en los extremos, del intradós al tablero (cierra el canto).
    for (const [i, sg] of [[0, -1], [n - 1, 1]] as [number, number][]) {
      const zt = zA(i), zb = intrados(i);
      if (zt - zb < 0.05) continue;
      const a = pt(i, -W * sg, zb), b = pt(i, W * sg, zb), cc = pt(i, W * sg, zt), d = pt(i, -W * sg, zt);
      A.quad(a, b, cc, d, cMuro);
    }
    // Pilas.
    for (const sp of pilas) {
      const i = iDe(sp);
      const [cx, cy] = [p.x[i], p.y[i]];
      const suelo = o.terreno(cx, cy) - 0.6;
      const tope = intrados(i) + 0.05;
      if (tope - suelo < 0.4) continue;
      if (p.tipo === 'piedra') {
        // Pila con tajamares (proa triangular aguas arriba y abajo, a lo ancho del puente).
        const g = 3.6, sal = 3.2;
        const P2 = (a: number, b: number) => [cx + tx[i] * a + nx[i] * b, cy + ty[i] * a + ny[i] * b];
        // Planta: rectángulo + dos triángulos (antihorario).
        const planta = [P2(0, -W - sal), P2(g / 2, -W), P2(g / 2, W), P2(0, W + sal), P2(-g / 2, W), P2(-g / 2, -W)];
        A.prisma(planta, suelo, tope, cPila);
      } else if (p.tipo === 'viga') {
        // Dos o tres columnas redondeadas bajo el tablero, con su cabezal.
        const nc = W > 8 ? 3 : 2;
        for (let q = 0; q < nc; q++) {
          const u = -W * 0.7 + (q * 1.4 * W) / (nc - 1);
          const [px, py] = [cx + nx[i] * u, cy + ny[i] * u];
          const anillo: number[][] = [];
          for (let a = 0; a < 10; a++) anillo.push([px + Math.cos((a / 10) * Math.PI * 2) * 0.9, py + Math.sin((a / 10) * Math.PI * 2) * 0.9]);
          A.prisma(anillo, suelo, tope - 0.8, cPila);
        }
        A.caja(cx, cy, nx[i], ny[i], 2 * W * 0.9, 1.6, tope - 0.9, tope, cPila);
      } else {
        A.caja(cx, cy, nx[i], ny[i], 2 * W * 0.8, 2.2, suelo, tope, cPila);
      }
    }
    // Atirantado: pilono en el centro (dos torres a los lados del tablero) y tirantes en abanico a los dos vanos.
    if (p.tipo === 'atirantado') {
      const ic = iDe(p.L / 2);
      const zt = zA(ic);
      const Hp = Math.max(38, p.L * 0.2);
      const [cx, cy] = [p.x[ic], p.y[ic]];
      const suelo = o.terreno(cx, cy) - 0.6;
      for (const lado of [-1, 1]) {
        const [px, py] = [cx + nx[ic] * lado * (W + 1.2), cy + ny[ic] * lado * (W + 1.2)];
        A.caja(px, py, tx[ic], ty[ic], 3.2, 2.2, suelo, zt + Hp, cPila);
      }
      A.caja(cx, cy, nx[ic], ny[ic], 2 * W + 4.6, 2.2, zt + Hp - 4, zt + Hp - 2.4, cPila);
      const cTir = c('#E9E9E4');
      for (const lado of [-1, 1]) {
        const [ax, ay] = [cx + nx[ic] * lado * (W + 1.2), cy + ny[ic] * lado * (W + 1.2)];
        for (let d = 14; d < p.L / 2 - 8; d += 11) {
          for (const sg of [-1, 1]) {
            const i = iDe(p.L / 2 + sg * d);
            const b = pt(i, lado * (W - 0.4), zA(i) + 0.3);
            const za = zt + Hp - 6 - (d / (p.L / 2)) * (Hp * 0.35);
            // Tirante: una cinta fina de 0,18 m, de lado (visible desde arriba y de lado).
            const dx = b[0] - ax, dy = b[1] - ay;
            const lh = Math.hypot(dx, dy) || 1;
            const wx = (-dy / lh) * 0.09, wy = (dx / lh) * 0.09;
            A.quad([ax - wx, ay - wy, za], [b[0] - wx, b[1] - wy, b[2]], [b[0] + wx, b[1] + wy, b[2]], [ax + wx, ay + wy, za], cTir);
            A.quad([ax + wx, ay + wy, za], [b[0] + wx, b[1] + wy, b[2]], [b[0] - wx, b[1] - wy, b[2]], [ax - wx, ay - wy, za], cTir);
          }
        }
      }
    }
  }
  return A.geometria();
}

