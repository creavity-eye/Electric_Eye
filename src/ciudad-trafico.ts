// Tráfico de la vida de calle de la ciudad 3D (src/ciudad-vida3d.ts): coches que siguen por la red de calles de un
// tramo al siguiente sin crecer ni menguar, con giros por curvas en los cruces y semáforos que los paran en rojo.
//
// El problema: el tráfico tiene que ser una función pura del tiempo del vídeo (el mismo fotograma, la misma imagen) y
// cada tramo tiene que poder calcularse solo con lo que tiene cerca (al replantar la zona, lo que ya se veía no puede
// saltar). Si cada carril llevara sus coches por su cuenta, en cada cruce unos desaparecerían y otros aparecerían (antes
// se disimulaba haciéndolos crecer y menguar en 2,5 m). Aquí el tráfico va en pelotones de K coches por ciclo de
// semáforo (CICLO s), con la misma cadencia en todos los carriles:
//   · en cada nudo, los carriles que llegan se emparejan uno a uno con los que salen (recto, girar a la derecha, a la
//     izquierda o, en un fondo de saco, dar la vuelta), con un emparejamiento de coste mínimo; así cada coche que llega
//     tiene un sitio adonde ir y nadie choca al salir;
//   · en los cruces (tres calles o más) hay semáforo: los brazos se reparten en dos ejes que se alternan medio ciclo; el
//     pelotón llega, espera en cola si está en rojo y sale en verde, un coche cada H s; la cola cabe en el carril;
//   · la fase de llegada de un carril (cuándo entra su primer coche) es la de salida del carril que tiene emparejado más
//     lo que tarda en cruzar; la de salida es la del verde de su brazo (o, sin semáforo, la de llegada más el recorrido):
//     todo se decide en el nudo y en el carril de al lado, sin depender de lo lejos que llegue la zona plantada;
//   · donde un nudo no cuadra (más carriles llegan que salen, una calle de sentido único que desemboca en otra), los
//     coches que sobran aparecen o se van con un fundido por tramas, sin cambiar de tamaño.
// Los coches de un pelotón conservan su puesto j de un carril al siguiente: el color y el tipo (taxi) salen de j.
// Datos © OpenStreetMap contributors · OpenMapTiles · OpenFreeMap.
import {toca} from './trozos';

/** Hash entero → [0, 1) (determinista: igual en cada fotograma y en cada equipo). */
export const hash = (a: number, b: number, s = 0) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(s | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Tramo de calle entre cruces (o bordes de tesela), en metros locales. */
export type Tramo = {
  cls: string; sub: string; sentido: number; puente: boolean;
  x: Float64Array; y: Float64Array; s: Float64Array; L: number;
  /** Normales de vértice (inglete) para desplazar a un carril sin saltos en los quiebros. */
  nx: Float64Array; ny: Float64Array; mi: Float64Array;
  w: number; ini: number; fin: number; a0: number; a1: number; semilla: number;
  /** Centro y radio (para descartar de una vez lo que queda lejos de la cámara). */
  cx: number; cy: number; rad: number;
};

/** Punto, rumbo (unitario) del tramo a la distancia `d` y desplazado `u` m a la izquierda, sin saltos en los vértices. */
export const enTramo = (t: Tramo, d: number, u: number, out: number[]) => {
  const s = t.s;
  let lo = 0, hi = s.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (s[m] <= d) lo = m;
    else hi = m;
  }
  const f = (d - s[lo]) / Math.max(1e-6, s[hi] - s[lo]);
  const ax = t.x[lo] + t.nx[lo] * u * t.mi[lo], ay = t.y[lo] + t.ny[lo] * u * t.mi[lo];
  const bx = t.x[hi] + t.nx[hi] * u * t.mi[hi], by = t.y[hi] + t.ny[hi] * u * t.mi[hi];
  const dx = bx - ax, dy = by - ay;
  const l = Math.hypot(dx, dy) || 1;
  out[0] = ax + dx * f;
  out[1] = ay + dy * f;
  out[2] = dx / l;
  out[3] = dy / l;
  return out;
};

// ── Parámetros ──────────────────────────────────────────────────────────────────────────────────────────────────
/** Ciclo de semáforo (s): cada eje tiene verde medio ciclo (con su ámbar al final). */
export const CICLO = 24;
const MEDIO = CICLO / 2;
/** Coches por pelotón (por carril y ciclo) y separación entre ellos al salir en verde (s). */
export const K = 5;
const H = 1.8;
/** Hueco entre coches parados en la cola (m, de frontal a frontal). */
const HUECO = 6.6;
/** El primer coche sale 1 s después de ponerse en verde; el ámbar dura los últimos 2,5 s del medio ciclo. */
const MARGEN = 1;
export const AMBAR = 2.5;
/** Frenada y arrancada (m/s²). */
const FRENO = 2.6;
/** La espera en cola no pasa de esto: el pelotón siguiente llega con la cola ya vacía. */
const ESPERA_MAX = CICLO - K * H - 3;

// ── Carriles ────────────────────────────────────────────────────────────────────────────────────────────────────
type Conector = {x: Float64Array; y: Float64Array; s: Float64Array; L: number; tiempo: number};

export type Carril = {
  t: Tramo; u: number; dir: 1 | -1;
  /** Posición (s del tramo) de entrada y de la línea de detención; recorrido entre ellas. */
  sIni: number; sFin: number; Ld: number;
  /** Velocidad de la clase (m/s) y la de crucero que se queda (para cuadrar con el semáforo). */
  v: number; vc: number;
  /** Nudos de entrada y de salida; carril emparejado a la salida y curva por el cruce hasta él. */
  nIni: number; nFin: number; sig: Carril | null; prev: Carril | null; conector: Conector | null;
  /** Fases (s, módulo CICLO): entrada del primer coche y salida por la línea de detención. */
  fase0: number; fase1: number;
  /** Tiempo de la entrada a la línea de detención y espera en la cola. */
  delta: number; espera: number;
  /** ¿Espera al semáforo de su brazo? */
  semaforo: boolean;
  /** Los coches aparecen al entrar / se van al salir (fundido) donde el nudo no cuadra. */
  aparece: boolean; desaparece: boolean;
  /** Puesto desde la derecha entre los carriles del mismo sentido, rango de la clase y el estado del cálculo de fase. */
  orden: number; rango: number; calc: 0 | 1 | 2;
  semilla: number;
};

/** Semáforo de un brazo de un cruce: poste en la acera de la derecha junto a la línea de detención. */
export type Semaforo = {x: number; y: number; ang: number; verde: number};

/** Estado de un semáforo en el instante t: 2 verde, 1 ámbar, 0 rojo. */
export const estadoSemaforo = (s: Semaforo, t: number) => {
  const f = ((((t - s.verde) % CICLO) + CICLO) % CICLO);
  return f < MEDIO - AMBAR ? 2 : f < MEDIO ? 1 : 0;
};

type Opciones = {
  /** Carriles de un tramo: [u (m a la izquierda del eje), sentido (1: como la geometría)]. */
  carriles: (t: Tramo) => [number, number][];
  velocidad: (t: Tramo) => number;
  rango: (t: Tramo) => number;
  /** +1 se circula por la derecha; −1 por la izquierda. */
  mano: number;
};

const ang = (ax: number, ay: number, bx: number, by: number) => Math.atan2(ax * by - ay * bx, ax * bx + ay * by);

/** Emparejamiento de coste mínimo (húngaro, O(n³)) en una matriz cuadrada; devuelve la columna de cada fila. */
const hungaro = (c: number[][]) => {
  const n = c.length;
  const u = new Float64Array(n + 1), v = new Float64Array(n + 1), p = new Int32Array(n + 1), way = new Int32Array(n + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(n + 1).fill(Infinity);
    const usado = new Uint8Array(n + 1);
    do {
      usado[j0] = 1;
      const i0 = p[j0];
      let delta = Infinity, j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (usado[j]) continue;
        const cij = c[i0 - 1][j - 1];
        const cur = (Number.isFinite(cij) ? cij : 1e6) - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= n; j++) {
        if (usado[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else minv[j] -= delta;
      }
      if (!j1) break; // sin columna libre (no debería pasar con costes finitos)
      j0 = j1;
    } while (p[j0] !== 0);
    if (p[j0] !== 0) continue;
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  const fila = new Int32Array(n).fill(-1);
  for (let j = 1; j <= n; j++) if (p[j]) fila[p[j] - 1] = j - 1;
  return fila;
};

/** Curva por el cruce (Bézier cúbica tangente a los dos carriles), muestreada con su longitud. */
const conector = (ax: number, ay: number, adx: number, ady: number, bx: number, by: number, bdx: number, bdy: number, v: number): Conector => {
  const d = Math.hypot(bx - ax, by - ay);
  const vuelta = adx * bdx + ady * bdy < -0.8;
  const k = vuelta ? Math.max(4, d * 0.9) : Math.max(0.5, d * 0.42);
  const [c1x, c1y, c2x, c2y] = [ax + adx * k, ay + ady * k, bx - bdx * k, by - bdy * k];
  const N = 12;
  const x = new Float64Array(N + 1), y = new Float64Array(N + 1), s = new Float64Array(N + 1);
  for (let i = 0; i <= N; i++) {
    const t = i / N, m = 1 - t;
    x[i] = m * m * m * ax + 3 * m * m * t * c1x + 3 * m * t * t * c2x + t * t * t * bx;
    y[i] = m * m * m * ay + 3 * m * m * t * c1y + 3 * m * t * t * c2y + t * t * t * by;
    if (i) s[i] = s[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
  }
  return {x, y, s, L: s[N], tiempo: s[N] / v};
};

/** Punto y rumbo a la distancia d de un conector. */
const enConector = (c: Conector, d: number, out: number[]) => {
  const s = c.s;
  let i = 1;
  while (i < s.length - 1 && s[i] < d) i++;
  const f = Math.min(1, Math.max(0, (d - s[i - 1]) / Math.max(1e-6, s[i] - s[i - 1])));
  const dx = c.x[i] - c.x[i - 1], dy = c.y[i] - c.y[i - 1];
  const l = Math.hypot(dx, dy) || 1;
  out[0] = c.x[i - 1] + dx * f;
  out[1] = c.y[i - 1] + dy * f;
  out[2] = dx / l;
  out[3] = dy / l;
  return out;
};

const modC = (x: number) => ((x % CICLO) + CICLO) % CICLO;

/**
 * Carriles con su emparejamiento, sus fases y los semáforos de los cruces. Solo depende de los tramos: el mismo
 * resultado en la vista previa y en el render, y lo de un nudo, el mismo mientras sus calles sigan plantadas.
 */
export function* planificarTrafico(tramos: Tramo[], o: Opciones): Generator<void, {carriles: Carril[]; semaforos: Semaforo[]}> {
  const carriles: Carril[] = [];
  const p = [0, 0, 0, 0];
  for (const t of tramos) {
    if (toca()) yield;
    const lo = t.a0 > 0 ? t.a0 + 3.8 : 1.5, hi = t.L - (t.a1 > 0 ? t.a1 + 3.8 : 1.5);
    const [a, b] = hi - lo >= 0.5 ? [lo, hi] : [t.L / 2 - 0.25, t.L / 2 + 0.25];
    const lista = o.carriles(t);
    const v = o.velocidad(t);
    for (const [u, dir] of lista) {
      const d = dir > 0 ? 1 : -1;
      // Puesto desde la derecha (del sentido de la marcha) entre los carriles de este sentido.
      const orden = lista.filter(([u2, d2]) => (d2 > 0 ? 1 : -1) === d && (u2 - u) * d * o.mano < -1e-6).length;
      carriles.push({t, u, dir: d, sIni: d > 0 ? a : b, sFin: d > 0 ? b : a, Ld: b - a, v, vc: v,
        nIni: d > 0 ? t.ini : t.fin, nFin: d > 0 ? t.fin : t.ini, sig: null, prev: null, conector: null,
        fase0: 0, fase1: 0, delta: 0, espera: 0, semaforo: false, aparece: false, desaparece: false, orden,
        rango: o.rango(t), calc: 0, semilla: hash(Math.floor(t.semilla * 1e9), Math.round(u * 10) * d, 31)});
    }
  }
  // Nudos: carriles que llegan y que salen; calles (tramos) que llegan.
  type Nudo = {llegan: Carril[]; salen: Carril[]; tramos: Set<Tramo>};
  const nudos = new Map<number, Nudo>();
  const nudo = (k: number) => {
    let n = nudos.get(k);
    if (!n) nudos.set(k, n = {llegan: [], salen: [], tramos: new Set()});
    return n;
  };
  for (const c of carriles) {
    if (toca()) yield;
    nudo(c.nFin).llegan.push(c);
    nudo(c.nIni).salen.push(c);
    nudo(c.nFin).tramos.add(c.t);
    nudo(c.nIni).tramos.add(c.t);
  }
  const semaforos: Semaforo[] = [];
  const verdeDe = new Map<Carril, number>();
  for (const [clave, n] of nudos) {
    if (toca()) yield; // plantación por trozos (src/trozos.ts)
    const kn = Math.floor(clave / 4096) ^ (clave % 2147483647);
    // Rumbos de llegada y salida.
    const rumbo = (c: Carril, s: number) => {
      enTramo(c.t, s, c.u, p);
      return [p[0], p[1], p[2] * c.dir, p[3] * c.dir];
    };
    const ll = n.llegan.map((c) => rumbo(c, c.sFin)), sa = n.salen.map((c) => rumbo(c, c.sIni));
    const N = Math.max(n.llegan.length, n.salen.length);
    if (N && n.llegan.length && n.salen.length) {
      const costes: number[][] = [];
      for (let i = 0; i < N; i++) {
        const fila: number[] = [];
        for (let j = 0; j < N; j++) {
          if (i >= n.llegan.length || j >= n.salen.length) {
            fila.push(100);
            continue;
          }
          const a = n.llegan[i], b = n.salen[j];
          const [ax, ay, adx, ady] = ll[i], [bx, by, bdx, bdy] = sa[j];
          let coste: number;
          if (Math.hypot(bx - ax, by - ay) > 70) coste = 100;
          else if (a.t === b.t) coste = 9; // dar la vuelta en la misma calle (fondo de saco, borde de la zona)
          else {
            const g = ang(adx, ady, bdx, bdy) * o.mano; // > 0: a la izquierda (por la derecha)
            const ag = Math.abs(g);
            coste = ag < 0.6 ? ag * 0.6 : ag > 2.5 ? 7 : g < 0 ? 1.2 + ag * 0.2 : 3 + ag * 0.2;
          }
          if (coste < 100) {
            coste += 0.35 * Math.abs(a.rango - b.rango) + 0.4 * Math.abs(a.orden - b.orden);
            coste += 0.5 * hash(kn, Math.floor(a.semilla * 1e6), Math.floor(b.semilla * 1e6));
          }
          fila.push(coste);
        }
        costes.push(fila);
      }
      const asig = hungaro(costes);
      for (let i = 0; i < n.llegan.length; i++) {
        const j = asig[i];
        if (j < 0 || j >= n.salen.length || costes[i][j] >= 100) continue;
        const a = n.llegan[i], b = n.salen[j];
        a.sig = b;
        b.prev = a;
        const giro = a.t !== b.t && Math.abs(ang(ll[i][2], ll[i][3], sa[j][2], sa[j][3])) > 0.6;
        const vuelta = a.t === b.t;
        const v = Math.min(a.v, b.v, vuelta ? 4 : giro ? 6.5 : 99);
        a.conector = conector(ll[i][0], ll[i][1], ll[i][2], ll[i][3], sa[j][0], sa[j][1], sa[j][2], sa[j][3], v);
      }
    }
    // Semáforo: en los cruces (tres calles o más, sin contar accesos de servicio).
    const calles = [...n.tramos].filter((t) => t.cls !== 'service');
    if (calles.length < 3) continue;
    const off = hash(kn, 77, 5) * CICLO;
    // Eje principal: el de la calle de más rango; cada brazo, al eje con el que está más alineado.
    const brazos = n.llegan.map((c, i) => [c, -ll[i][2], -ll[i][3]] as [Carril, number, number]);
    let princ: [number, number] = [1, 0], mejor = -1;
    for (const c of [...n.llegan, ...n.salen]) {
      const r = c.rango * 1000 + c.t.L;
      if (r > mejor) {
        mejor = r;
        enTramo(c.t, c.dir > 0 ? c.sIni : c.sFin, 0, p);
        princ = [p[2], p[3]];
      }
    }
    const vistos = new Set<string>();
    for (const [c, dx, dy] of brazos) {
      const ejeB = Math.abs(dx * princ[1] - dy * princ[0]) > Math.SQRT1_2;
      const verde = modC(off + (ejeB ? MEDIO : 0));
      // Solo esperan los carriles donde cabe la cola del pelotón.
      if (c.Ld < (K - 1) * HUECO + 6) continue;
      verdeDe.set(c, verde);
      // Un poste por brazo y sentido, en la acera de la derecha, a la altura de la línea de detención.
      const kb = `${c.t.semilla}|${c.dir}`;
      if (vistos.has(kb)) continue;
      vistos.add(kb);
      enTramo(c.t, c.sFin + c.dir * 1.2, -c.dir * o.mano * (c.t.w + 0.7), p);
      semaforos.push({x: p[0], y: p[1], ang: Math.atan2(p[3] * c.dir, p[2] * c.dir) - Math.PI / 2, verde});
    }
  }
  // Fases. Carril que no empareja a la salida: sus coches se van (fundido); a la entrada: aparecen.
  for (const c of carriles) {
    if (toca()) yield;
    if (!c.sig) c.desaparece = true;
    if (!c.prev) c.aparece = true;
  }
  /** Fase de entrada: la de salida del carril que trae sus coches más lo que tardan en cruzar. */
  const fase0 = (c: Carril, prof: number): number => {
    if (c.calc === 2) return c.fase0;
    if (!c.prev || c.calc === 1 || prof > 24) {
      // Sin carril de origen, o una cadena de carriles sin semáforo que se cierra en un anillo (o muy larga): fase propia,
      // y el que llega deja sus coches con un fundido.
      if (c.prev) {
        c.aparece = true;
        c.prev.desaparece = true;
      }
      c.fase0 = modC(c.semilla * CICLO);
      c.calc = 2;
      return c.fase0;
    }
    c.calc = 1;
    const a = c.prev;
    const f = modC(fase1(a, prof + 1) + (a.conector?.tiempo ?? 0));
    if ((c.calc as number) === 2) return c.fase0; // el anillo se cerró en este carril: se quedó con su fase propia
    c.fase0 = f;
    c.calc = 2;
    return f;
  };
  const fase1 = (c: Carril, prof: number): number => {
    const verde = verdeDe.get(c);
    if (verde !== undefined && !c.desaparece) return modC(verde + MARGEN);
    return modC(fase0(c, prof) + c.Ld / c.v);
  };
  for (const c of carriles) fase0(c, 0);
  for (const c of carriles) {
    if (toca()) yield;
    const verde = verdeDe.get(c);
    const libre = c.Ld / c.v;
    c.vc = c.v;
    c.espera = 0;
    if (verde === undefined || c.desaparece) {
      c.fase1 = modC(c.fase0 + libre);
      c.delta = libre;
      continue;
    }
    // Del verde de su brazo: tiempo hasta la línea (más los ciclos que haga falta) a velocidad de crucero entre la mitad
    // y 1,35 veces la de la clase, y espera en cola de 0 a ESPERA_MAX.
    const f1 = modC(verde + MARGEN);
    const d0 = modC(f1 - c.fase0);
    let hecho = false;
    for (let ci = 0; ci < 4 && !hecho; ci++) {
      const D = d0 + ci * CICLO;
      if (D <= 0.05) continue;
      let vc = c.v, w = D - libre;
      if (w < 0) {
        vc = c.Ld / D;
        w = 0;
        if (vc > c.v * 1.35) continue;
      } else if (w > ESPERA_MAX) {
        const vv = c.Ld / (D - ESPERA_MAX);
        // Más espera no cabe: el pelotón siguiente alcanzaría la cola (que solo se vacía si w ≤ ESPERA_MAX).
        if (vv < c.v * 0.5) continue;
        else {
          vc = vv;
          w = ESPERA_MAX;
        }
      }
      c.vc = vc;
      c.espera = w;
      c.delta = D;
      c.fase1 = f1;
      c.semaforo = true;
      hecho = true;
    }
    if (!hecho) {
      // No cuadra con el semáforo (carril corto con mal desfase): sigue sin esperar.
      c.fase1 = modC(c.fase0 + libre);
      c.delta = libre;
    }
  }
  // Un carril que sigue sin esperar pero que se calculó como si esperara: su siguiente lo heredó con la fase del verde.
  // Se rehace la fase de entrada de los siguientes de los que cambiaron (una pasada basta: solo cambian los que no
  // pudieron esperar, y su siguiente toma su nueva salida; si eso descuadra otro semáforo, ese siguiente sigue sin parar).
  for (const c of carriles) {
    if (toca()) yield;
    const s = c.sig;
    if (!s || c.desaparece || s.aparece) continue;
    const llega = modC(c.fase1 + (c.conector?.tiempo ?? 0));
    if (Math.abs(llega - s.fase0) > 1e-6 && Math.abs(Math.abs(llega - s.fase0) - CICLO) > 1e-6) {
      // Descuadre residual: el siguiente arranca con fundido y el coche de este se va al cruzar.
      s.aparece = true;
      c.desaparece = true;
    }
  }
  return {carriles, semaforos};
}

/**
 * Recorrido del coche j de un pelotón desde que entra al carril (tau = 0) hasta la línea de detención (tau = delta):
 * crucero a vc, frenada hasta su puesto en la cola, espera y arrancada (o solo un frenazo suave si la espera es corta).
 */
const recorrido = (c: Carril, j: number, tau: number) => {
  const v = c.vc, w = c.espera;
  if (w <= 0.02 || v <= 0.01) return Math.min(c.Ld, v * tau);
  const q = Math.max(0.3, c.Ld - j * HUECO);
  let B = FRENO;
  if (v * v / (2 * B) > q) B = v * v / (2 * q);
  const tb = v / B, db = v * v / (2 * B);
  if (w >= tb) {
    const t1 = (q - db) / v;
    if (tau < t1) return v * tau;
    if (tau < t1 + tb) {
      const x = tau - t1;
      return q - db + v * x - B * x * x / 2;
    }
    const t2 = t1 + w;
    if (tau < t2) return q;
    if (tau < t2 + tb) {
      const x = tau - t2;
      return q + B * x * x / 2;
    }
    return Math.min(c.Ld, q + db + v * (tau - t2 - tb));
  }
  // Frenazo suave: baja a u y vuelve a v, centrado en q, perdiendo w segundos.
  const dv = Math.min(v * 0.95, Math.sqrt(w * B * v));
  const ta = dv / B;
  const dd = v * ta - B * ta * ta / 2;
  const t1 = (q - dd) / v;
  if (tau < t1) return v * tau;
  if (tau < t1 + ta) {
    const x = tau - t1;
    return q - dd + v * x - B * x * x / 2;
  }
  const t2 = t1 + ta;
  if (tau < t2 + ta) {
    const x = tau - t2;
    return q + (v - dv) * x + B * x * x / 2;
  }
  return Math.min(c.Ld, q + dd + v * (tau - t2 - ta));
};

/**
 * Coches de un carril en el instante t: llama a `poner(x, y, dx, dy, j, alfa, cruce, d)` por cada uno (alfa < 1: fundido
 * de entrada o salida; d: lo recorrido en el carril desde su entrada o, en el cruce, la fracción de la curva).
 * Incluye el tramo por el cruce hasta el carril siguiente.
 */
export const cochesDe = (c: Carril, t: number, p: number[],
  poner: (x: number, y: number, dx: number, dy: number, j: number, alfa: number, cruce: boolean, sd: number) => void) => {
  const tc = c.conector?.tiempo ?? 0;
  const total = c.delta + tc;
  for (let j = 0; j < K; j++) {
    const base = c.fase0 + j * H;
    const kmax = Math.floor((t - base) / CICLO), kmin = Math.ceil((t - base - total) / CICLO);
    for (let k = kmin; k <= kmax; k++) {
      const tau = t - (base + k * CICLO);
      if (tau < 0 || tau > total) continue;
      let alfa = 1;
      let sd = -1;
      if (tau <= c.delta) {
        sd = recorrido(c, j, tau);
        enTramo(c.t, c.sIni + c.dir * sd, c.u, p);
        p[2] *= c.dir;
        p[3] *= c.dir;
        if (c.aparece) alfa = Math.min(alfa, sd / 7);
        if (c.desaparece && !c.conector) alfa = Math.min(alfa, (c.Ld - sd) / 7);
      } else {
        if (!c.conector) continue;
        const f = (tau - c.delta) / Math.max(1e-6, tc);
        enConector(c.conector, f * c.conector.L, p);
        // El carril siguiente no recoge este coche (nudo que no cuadra): se va por el cruce.
        if (c.desaparece) alfa = Math.min(alfa, 1 - f);
      }
      if (alfa <= 0.02) continue;
      poner(p[0], p[1], p[2], p[3], j, Math.min(1, alfa), sd < 0, sd < 0 ? (tau - c.delta) / Math.max(1e-6, tc) : sd);
    }
  }
};
