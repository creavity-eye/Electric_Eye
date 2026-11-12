// Geometría de los edificios de la ciudad 3D (src/ciudad-edificios3d.ts), tesela a tesela: de las huellas de OSM (capa
// building de OpenMapTiles: render_height, render_min_height, colour) a una malla fusionada con todo lo que hace falta
// para que el sombreado de fachadas (ventanas por planta, comercios, cornisas, persianas, muro cortina) y de cubiertas
// (teja, zinc con buhardillas, grava) se haga en la GPU sin texturas:
//   · muros por arista, con medianeras: la parte de un muro pegada a un vecino no se construye hasta la altura del
//     vecino, y lo que asoma por encima es medianera ciega (sin ventanas), como en las manzanas de verdad;
//   · cubiertas con forma por desplazamiento de la huella hacia dentro (un esqueleto recto truncado: cada arista sube con
//     su faldón y las aristas de medianera quedan verticales, a dos aguas): mansardas de París (faldón empinado y
//     terrasson de zinc), tejados de teja a cuatro o dos aguas (Mediterráneo, Europa), azoteas con pretil, casetones,
//     máquinas y depósitos de agua (Nueva York, Asia), coronación de las torres. Si el desplazamiento no es válido
//     (polígono enrevesado), azotea con pretil;
//   · oclusión ambiental horneada en el color de vértice: pie de fachada y esquinas interiores más oscuros; y un halo de
//     contacto en el suelo alrededor de cada edificio (malla aparte);
//   · toldos en los bajos comerciales y chimeneas en las medianeras de París.
// Sin DOM ni WebGL (solo ShapeUtils de Three.js para triangular): sirve igual en el hilo principal que en un worker.
// Determinista: todo el azar sale del id de OSM del edificio (el mismo en cada tesela que lo trae) con un hash entero.
import {ShapeUtils, Vector2} from 'three';

// ── Tipos ───────────────────────────────────────────────────────────────────────────
export type AspectoEdificios = 'paris' | 'europa' | 'mediterranea' | 'norteamerica' | 'asia' | 'arido' | 'tropical';

/** Un edificio de la tesela: anillos en metros locales (x este, y norte desde la esquina suroeste), el primero exterior. */
export type EntradaEdificio = {id: number; anillos: number[][]; h: number; h0: number; colour?: string};

export type EntradaTesela = {
  edificios: EntradaEdificio[];
  /** Lado de la tesela en metros. */
  tam: number;
  /**
   * 2: detalle completo (cubiertas con forma, medianeras, equipos, chimeneas, toldos, halo); 1: media distancia (las
   * mismas cubiertas y medianeras, sin piezas pequeñas); 0: lejos (muros y cubierta plana).
   */
  detalle: 0 | 1 | 2;
  aspecto: AspectoEdificios;
  /** Zonas ocultas (monumentos 3D) en metros locales de la tesela. */
  ocultas: {x: number; y: number; r: number}[];
  /** Europa del Este: cubiertas de chapa pintada (verde, gris, algo de rojo óxido) en vez de teja (Kiev, Minsk, Moscú). */
  chapaEste?: boolean;
};

/**
 * Malla de una tesela. Por vértice: posición (int16, en unidades de `escala` m), normal (int8), color base (rgb8), u (m a lo largo del muro, float32),
 * alturas (alero y planta baja comercial, en dm, uint16), info = (clase, semilla, altura de planta × 20, vano × 20) y
 * oclusión (uint8). Halo: posición y rgba8 (negro con alfa).
 */
export type SalidaTesela = {
  /** Posiciones enteras en unidades de `escala` metros (0,1 m en las teselas de calle): la mitad de memoria. */
  pos: Int16Array; escala: number;
  nor: Int8Array; col: Uint8Array; u: Float32Array; alt: Uint16Array; info: Uint8Array; ao: Uint8Array;
  idx: Uint32Array; haloPos: Float32Array; haloCol: Uint8Array; haloIdx: Uint32Array;
  edificios: number; triangulos: number; ms: number;
  /** Edificios de OSM no construidos por caer bajo un monumento 3D. */
  ocultos: number;
  /** Cuántos edificios llevan cada cubierta (informe del banco de pruebas). */
  cubiertas: Record<string, number>;
  /**
   * Edificio de cada vértice (de la malla y del halo) y caja de cada edificio [x0, y0, x1, y1] en metros de la tesela:
   * con ellos, src/ciudad-edificios3d.ts sube cada edificio al terreno o al tablero de un puente sin reconstruir nada.
   */
  vEd: Uint32Array; haloEd: Uint32Array; refs: Float32Array;
};

/** Clases de superficie (aInfo.x): el sombreador de src/ciudad-edificios3d.ts las pinta. */
export const CLASE = {
  piedra: 1, estuco: 2, ladrillo: 3, cortina: 4, hormigon: 5, medianera: 6, sillar: 7,
  teja: 10, mansarda: 11, zinc: 12, azotea: 13, pizarra: 14,
  liso: 20, toldo: 21, chimenea: 22, vidrioAzotea: 23,
} as const;

// ── Azar determinista ───────────────────────────────────────────────────────────────
const hash = (a: number, b = 0, c = 0) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

// ── Paletas por región ──────────────────────────────────────────────────────────────
type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const mezclar = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const escalar = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

type Region = {
  /** Fachadas (tonos repartidos por edificio). */
  muros: string[];
  /** Fachadas de las torres (> 60 m). */
  torres: string[];
  /** Cubiertas inclinadas (teja, zinc, pizarra) y azoteas. */
  tejados: string[];
  azoteas: string[];
  /** Clase de fachada de los edificios corrientes y de las torres. */
  fachada: number;
  fachadaTorre: number;
  /** Planta (m), vano (m), planta baja comercial (m) y su probabilidad. */
  planta: number; vano: number; bajos: number; comercios: number;
  /** Cubierta por defecto de los edificios de 7 a 40 m. */
  cubierta: 'mansarda' | 'teja' | 'pizarra' | 'plana' | 'mixta';
  /** Pendiente de los faldones (tangente) y altura máxima de la cubierta. */
  pendiente: number; cumbrera: number;
  /** Toldos (probabilidad por fachada comercial) y sus colores. */
  toldos: number; coloresToldo: string[];
  /** Equipos de azotea (casetones, máquinas) y depósitos de agua sobre patas (Nueva York). */
  equipos: number; depositos: number;
};

const REGIONES: Record<AspectoEdificios, Region> = {
  paris: {
    // Caliza de Lutecia (crema dorada, envejecida) y zinc gris azulado de las mansardas.
    muros: ['#E9DDC5', '#E3D5BA', '#EEE4D0', '#DDCFB3', '#E6D9BF', '#F0E7D6', '#D9CAAE'],
    torres: ['#D7D9DA', '#C9CED2', '#BFC8CE'],
    tejados: ['#7B8691', '#838D97', '#748089', '#8A939C', '#6F7A84'],
    azoteas: ['#8D9296', '#9A9C9C'],
    fachada: CLASE.piedra, fachadaTorre: CLASE.cortina,
    planta: 3.15, vano: 3.3, bajos: 4.4, comercios: 0.72,
    cubierta: 'mansarda', pendiente: 0.42, cumbrera: 5,
    toldos: 0.42, coloresToldo: ['#8E2B2B', '#2F4F3C', '#20304F', '#7A1F2E', '#A5452F', '#3B3B3B'],
    equipos: 0.15, depositos: 0,
  },
  europa: {
    muros: ['#E7DCCB', '#D9C7AE', '#CDAA8E', '#EAE2D3', '#D3C2AC', '#C7B39A', '#E2D3BC'],
    torres: ['#D5D8DA', '#C3CBD0', '#B8C3CA'],
    tejados: ['#6D7378', '#5F666C', '#9C5A42', '#A8654A', '#787E83'],
    azoteas: ['#8F9293', '#A09F9B'],
    fachada: CLASE.piedra, fachadaTorre: CLASE.cortina,
    planta: 3.2, vano: 3.2, bajos: 4.2, comercios: 0.5,
    cubierta: 'mixta', pendiente: 0.62, cumbrera: 6.5,
    toldos: 0.25, coloresToldo: ['#7E2C2C', '#2E4A38', '#2A3550', '#C29A4A', '#6B4F3A'],
    equipos: 0.3, depositos: 0,
  },
  mediterranea: {
    // Estuco ocre, amarillo de Nápoles, salmón y siena; teja árabe de barro cocido.
    muros: ['#E0B472', '#D49E5E', '#E8C68C', '#C98E5A', '#E3C595', '#D6A77A', '#ECD3A0', '#CF8C68', '#DFA97E', '#C2834F',
      '#E6BE7E', '#B97F5A', '#E9DCC3', '#D9B98F'],
    torres: ['#E2DDD3', '#D3D2CC', '#C9CCCB'],
    tejados: ['#A8573A', '#9C4E35', '#B5623F', '#8F4A33', '#B86E4C', '#A35F45', '#94563E', '#AD6A4B'],
    azoteas: ['#B79A82', '#A88D76', '#C2A88F'],
    fachada: CLASE.estuco, fachadaTorre: CLASE.hormigon,
    planta: 3.6, vano: 3.25, bajos: 4.3, comercios: 0.45,
    cubierta: 'teja', pendiente: 0.4, cumbrera: 4.2,
    toldos: 0.18, coloresToldo: ['#D9C9A8', '#2F4A35', '#7C2B25', '#B3824A'],
    equipos: 0.1, depositos: 0,
  },
  norteamerica: {
    // Ladrillo rojo y pardo, piedra arenisca (brownstone) y caliza; muro cortina en las torres.
    muros: ['#8E4A36', '#9C5A43', '#7E4333', '#A8664C', '#BCA88D', '#C9B99D', '#6F4A3C', '#B07A5E'],
    torres: ['#7F9DB8', '#9DAFBC', '#7FA39A', '#A8B4BB', '#BFC5C6', '#A89A84', '#6F8FB0', '#8E9AA0'],
    tejados: ['#6B6A66', '#5C5B58'],
    azoteas: ['#6E6D69', '#5E5D5A', '#7C7973', '#87847E'],
    fachada: CLASE.ladrillo, fachadaTorre: CLASE.cortina,
    planta: 3.3, vano: 2.6, bajos: 4.2, comercios: 0.55,
    cubierta: 'plana', pendiente: 0.5, cumbrera: 5,
    toldos: 0.3, coloresToldo: ['#1F3A2A', '#7A1E1E', '#1D2B4A', '#3A3A3A'],
    equipos: 0.85, depositos: 0.32,
  },
  asia: {
    muros: ['#E2E1DC', '#D4D4CF', '#CFD3D3', '#E8E4DA', '#C4C8C9', '#DAD6CC'],
    torres: ['#7E9EAC', '#6C8E9D', '#8DAAB5', '#9FB4BC', '#5F8090', '#86A79C', '#B4BEC3', '#7C8FA8'],
    tejados: ['#8C8F92', '#9EA1A3'],
    azoteas: ['#A3A6A6', '#B1B3B1', '#959999'],
    fachada: CLASE.hormigon, fachadaTorre: CLASE.cortina,
    planta: 3.2, vano: 3.0, bajos: 4.4, comercios: 0.6,
    cubierta: 'plana', pendiente: 0.4, cumbrera: 4,
    toldos: 0.12, coloresToldo: ['#2F4B6E', '#8A2B2B', '#3B5E3A'],
    equipos: 0.9, depositos: 0,
  },
  arido: {
    muros: ['#E7D3AE', '#DCC49B', '#EFE2C8', '#D6BB8E', '#F2EADB', '#CDB088'],
    // Torres del Golfo (Downtown Dubái, Doha, Riad): vidrio reflectante azul verdoso y plata, no beis (fotos aéreas del Burj Park).
    torres: ['#7E97A3', '#9DAAAE', '#5F7D89', '#B5BCBE', '#86A0A0'],
    tejados: ['#CDBB98', '#D9C9A8'],
    azoteas: ['#DCCDB0', '#CFBF9F', '#E5D9C2'],
    fachada: CLASE.estuco, fachadaTorre: CLASE.cortina,
    planta: 3.2, vano: 3.0, bajos: 4.0, comercios: 0.5,
    cubierta: 'plana', pendiente: 0.35, cumbrera: 3,
    toldos: 0.3, coloresToldo: ['#C29A4A', '#7C2B25', '#2F4A35', '#D9C9A8'],
    equipos: 0.6, depositos: 0,
  },
  tropical: {
    muros: ['#F0E2C8', '#E6CDB9', '#D5E0CB', '#EDD9A9', '#E3E3DA', '#E7C9A6', '#CFE0E0'],
    torres: ['#D8DCDB', '#93AFB6', '#A9BDC2'],
    tejados: ['#B5795E', '#9C9890', '#A86A4F', '#8F9A9C'],
    azoteas: ['#A9A69F', '#B9B5AC'],
    fachada: CLASE.estuco, fachadaTorre: CLASE.cortina,
    planta: 3.1, vano: 3.0, bajos: 4.0, comercios: 0.55,
    cubierta: 'teja', pendiente: 0.45, cumbrera: 4,
    toldos: 0.3, coloresToldo: ['#2E6B5B', '#B5452F', '#D9B342', '#2F4B6E'],
    equipos: 0.4, depositos: 0,
  },
};

// ── Geometría plana ─────────────────────────────────────────────────────────────────
type P2 = [number, number];
const areaAnillo = (r: P2[]) => {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return s / 2;
};
const dentro = (x: number, y: number, r: P2[]) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const distSeg = (x: number, y: number, a: P2, b: P2) => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)) : 0;
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
};
const distAnillos = (x: number, y: number, rs: P2[][]) => {
  let d = Infinity;
  for (const r of rs) for (let i = 0; i < r.length; i++) d = Math.min(d, distSeg(x, y, r[i], r[(i + 1) % r.length]));
  return d;
};

/** Quita repetidos y vértices casi alineados (flecha < 0,12 m). Anillo abierto (sin repetir el primero). */
const limpiar = (r: P2[]): P2[] => {
  let a = r.slice();
  if (a.length > 1 && a[0][0] === a[a.length - 1][0] && a[0][1] === a[a.length - 1][1]) a.pop();
  let cambio = true;
  while (cambio && a.length > 3) {
    cambio = false;
    for (let i = 0; i < a.length && a.length > 3; i++) {
      const p = a[(i + a.length - 1) % a.length], q = a[i], s = a[(i + 1) % a.length];
      const L = Math.hypot(s[0] - p[0], s[1] - p[1]);
      const corto = Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.08;
      const flecha = L > 0 ? Math.abs((s[0] - p[0]) * (q[1] - p[1]) - (s[1] - p[1]) * (q[0] - p[0])) / L : 0;
      if (corto || flecha < 0.12) {
        a.splice(i, 1);
        i--;
        cambio = true;
      }
    }
  }
  return a;
};

/** Recorte de un anillo a la caja [0, tam]² (Sutherland–Hodgman). */
const recortar = (r: P2[], tam: number): P2[] => {
  let s = r;
  const lados: [number, number, number][] = [[0, 0, 1], [0, tam, -1], [1, 0, 1], [1, tam, -1]];
  for (const [eje, v, signo] of lados) {
    if (!s.length) break;
    const sal: P2[] = [];
    const den = (p: P2) => (p[eje] - v) * signo >= 0;
    for (let i = 0; i < s.length; i++) {
      const a = s[i], b = s[(i + 1) % s.length];
      const ia = den(a), ib = den(b);
      if (ia) sal.push(a);
      if (ia !== ib) {
        const t = (v - a[eje]) / (b[eje] - a[eje]);
        sal.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    s = sal;
  }
  return s;
};

/**
 * Desplazamiento hacia dentro (izquierda de cada arista: el exterior va antihorario y los huecos horario) de `d` metros
 * por el peso de cada arista (0: medianera, que no se mueve). Por vértice da uno o dos puntos (dos si las aristas son
 * casi paralelas con pesos distintos: el escalón). null si no es válido: una arista invertida, anillos que se cruzan o
 * un anillo que cambia de sentido (el esqueleto recto ya habría tenido un evento antes de `d`).
 */
type Desplazado = {q: [P2, P2][]};
/** Anillos con sus aristas ya medidas (dirección unitaria), para desplazarlos muchas veces sin recalcular. */
type Preparado = {r: P2[]; ux: Float64Array; uy: Float64Array}[];
const preparar = (anillos: P2[][]): Preparado => anillos.map((r) => {
  const n = r.length;
  const ux = new Float64Array(n), uy = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = r[i], b = r[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.sqrt(dx * dx + dy * dy) || 1;
    ux[i] = dx / l;
    uy[i] = dy / l;
  }
  return {r, ux, uy};
});

const desplazar = (prep: Preparado, pesos: number[][], d: number): Desplazado[] | null => {
  const sal: Desplazado[] = [];
  let nSeg = 0;
  for (let k = 0; k < prep.length; k++) {
    const {r, ux, uy} = prep[k], w = pesos[k], n = r.length;
    const q: [P2, P2][] = new Array(n);
    for (let i = 0; i < n; i++) {
      const p = r[i], ip = (i + n - 1) % n;
      // Aristas previa (→p) y siguiente (p→), normales a la izquierda.
      const u1x = ux[ip], u1y = uy[ip], u2x = ux[i], u2y = uy[i];
      const n1x = -u1y, n1y = u1x, n2x = -u2y, n2y = u2x;
      const d1 = w[ip] * d, d2 = w[i] * d;
      const cruz = u1x * u2y - u1y * u2x;
      if (cruz < 0.12 && cruz > -0.12) {
        // Casi alineadas: con el mismo peso, el punto desplazado por la normal media; si no, un escalón.
        if (Math.abs(d1 - d2) < 1e-9) {
          const mx = n1x + n2x, my = n1y + n2y;
          const ln = Math.sqrt(mx * mx + my * my) || 1;
          const dd = d1 / Math.max(0.5, (mx * n1x + my * n1y) / ln);
          const pp: P2 = [p[0] + (mx / ln) * dd, p[1] + (my / ln) * dd];
          q[i] = [pp, pp];
          nSeg++;
        } else {
          q[i] = [[p[0] + n1x * d1, p[1] + n1y * d1], [p[0] + n2x * d2, p[1] + n2y * d2]];
          nSeg += 2;
        }
        continue;
      }
      // Intersección de las dos rectas desplazadas: p + n1·d1 + u1·s = p + n2·d2 + u2·t.
      const ox = n2x * d2 - n1x * d1, oy = n2y * d2 - n1y * d1;
      const sp = (ox * u2y - oy * u2x) / cruz;
      const dx = n1x * d1 + u1x * sp, dy = n1y * d1 + u1y * sp;
      // Inglete demasiado largo (esquina muy aguda): no vale.
      const lim = Math.max(d1, d2) * 6 + 1e-6;
      if (dx * dx + dy * dy > lim * lim) return null;
      const pp: P2 = [p[0] + dx, p[1] + dy];
      q[i] = [pp, pp];
      nSeg++;
    }
    // Ninguna arista se invierte.
    for (let i = 0; i < n; i++) {
      const a = q[i][1], b = q[(i + 1) % n][0];
      if ((b[0] - a[0]) * ux[i] + (b[1] - a[1]) * uy[i] < -1e-6) return null;
    }
    sal.push({q});
  }
  if (nSeg > 600) return null;
  // Sin cruces entre los anillos desplazados (ni consigo mismos) y con su sentido.
  const sx0 = new Float64Array(nSeg), sy0 = new Float64Array(nSeg), sx1 = new Float64Array(nSeg), sy1 = new Float64Array(nSeg);
  let m = 0;
  for (let k = 0; k < sal.length; k++) {
    const q = sal[k].q;
    const ini = m;
    let A = 0;
    let px = NaN, py = NaN;
    for (let i = 0; i < q.length; i++) {
      for (let h = 0; h < (q[i][0] === q[i][1] ? 1 : 2); h++) {
        const v = q[i][h];
        if (m > ini) {
          sx1[m - 1] = v[0];
          sy1[m - 1] = v[1];
          A += px * v[1] - v[0] * py;
        }
        sx0[m] = v[0];
        sy0[m] = v[1];
        px = v[0];
        py = v[1];
        m++;
      }
    }
    sx1[m - 1] = sx0[ini];
    sy1[m - 1] = sy0[ini];
    A += px * sy0[ini] - sx0[ini] * py;
    A /= 2;
    if (k === 0 ? A <= 0.05 : A >= -0.05) return null;
  }
  const o = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  for (let i = 0; i < m; i++) {
    const ax = sx0[i], ay = sy0[i], bx = sx1[i], by = sy1[i];
    const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), y0 = Math.min(ay, by), y1 = Math.max(ay, by);
    for (let j = i + 2; j < m; j++) {
      const cx = sx0[j], cy = sy0[j], dx = sx1[j], dy = sy1[j];
      if (Math.max(cx, dx) < x0 || Math.min(cx, dx) > x1 || Math.max(cy, dy) < y0 || Math.min(cy, dy) > y1) continue;
      const d1 = o(ax, ay, bx, by, cx, cy), d2 = o(ax, ay, bx, by, dx, dy);
      if (!((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9))) continue;
      const d3 = o(cx, cy, dx, dy, ax, ay), d4 = o(cx, cy, dx, dy, bx, by);
      if ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9)) return null;
    }
  }
  return sal;
};

const triangular = (anillos: P2[][]): number[][] => {
  try {
    const contorno = anillos[0].map(([x, y]) => new Vector2(x, y));
    const huecos = anillos.slice(1).map((r) => r.map(([x, y]) => new Vector2(x, y)));
    return ShapeUtils.triangulateShape(contorno, huecos);
  } catch {
    return [];
  }
};

// ── Acumulador de la malla ──────────────────────────────────────────────────────────
/** Búfer tipado que crece (sin arrays de JS intermedios: menos memoria y menos recolección). */
class Buf<T extends Float32Array | Int8Array | Int16Array | Uint8Array | Uint16Array | Uint32Array> {
  n = 0;
  constructor(public a: T, private crear: (n: number) => T) {}
  reservar(k: number) {
    if (this.n + k <= this.a.length) return;
    const b = this.crear(Math.max(this.a.length * 2, this.n + k));
    b.set(this.a.subarray(0, this.n) as never);
    this.a = b;
  }
  fin() {
    return this.a.slice(0, this.n) as T;
  }
}

class Malla {
  pos = new Buf(new Int16Array(3 << 14), (n) => new Int16Array(n));
  /** Metros → unidades de posición. */
  constructor(public kPos: number) {}
  nor = new Buf(new Int8Array(3 << 14), (n) => new Int8Array(n));
  col = new Buf(new Uint8Array(3 << 14), (n) => new Uint8Array(n));
  u = new Buf(new Float32Array(1 << 14), (n) => new Float32Array(n));
  alt = new Buf(new Uint16Array(2 << 14), (n) => new Uint16Array(n));
  info = new Buf(new Uint8Array(4 << 14), (n) => new Uint8Array(n));
  ao = new Buf(new Uint8Array(1 << 14), (n) => new Uint8Array(n));
  edB = new Buf(new Uint32Array(1 << 14), (n) => new Uint32Array(n));
  /** Edificio al que pertenecen los vértices que se van poniendo. */
  ed = 0;
  idxB = new Buf(new Uint32Array(6 << 14), (n) => new Uint32Array(n));
  nv = 0;
  cap = 1 << 14;
  /** Atributos que se repiten en el siguiente lote de vértices. */
  clase = 0; semilla = 0; planta = 3; vano = 3; alero = 0; bajos = 0;
  color: RGB = [200, 200, 200];
  get nVertices() {
    return this.nv;
  }
  vertice(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, ao = 1, color = this.color) {
    const i = this.nv++;
    if (this.nv > this.cap) {
      // Todos los búferes crecen a la vez (uno por vértice).
      const k = this.nv - this.cap + this.cap;
      this.pos.reservar(k * 3 - this.pos.n); this.nor.reservar(k * 3 - this.nor.n); this.col.reservar(k * 3 - this.col.n);
      this.u.reservar(k - this.u.n); this.alt.reservar(k * 2 - this.alt.n); this.info.reservar(k * 4 - this.info.n);
      this.ao.reservar(k - this.ao.n); this.edB.reservar(k - this.edB.n);
      this.cap = Math.min(this.pos.a.length / 3, this.u.a.length, this.alt.a.length / 2, this.info.a.length / 4, this.ao.a.length,
        this.edB.a.length);
    }
    const p = this.pos.a, o = i * 3;
    const k = this.kPos;
    p[o] = Math.round(x * k); p[o + 1] = Math.round(y * k); p[o + 2] = Math.round(z * k);
    const nn = this.nor.a;
    nn[o] = Math.round(nx * 127); nn[o + 1] = Math.round(ny * 127); nn[o + 2] = Math.round(nz * 127);
    const c = this.col.a;
    c[o] = Math.min(255, Math.max(0, color[0])); c[o + 1] = Math.min(255, Math.max(0, color[1])); c[o + 2] = Math.min(255, Math.max(0, color[2]));
    this.u.a[i] = u;
    this.alt.a[i * 2] = Math.min(65535, Math.max(0, Math.round(this.alero * 10)));
    this.alt.a[i * 2 + 1] = Math.min(65535, Math.max(0, Math.round(this.bajos * 10)));
    const f = this.info.a, q = i * 4;
    f[q] = this.clase; f[q + 1] = this.semilla; f[q + 2] = Math.min(255, Math.round(this.planta * 20)); f[q + 3] = Math.min(255, Math.round(this.vano * 20));
    this.ao.a[i] = Math.round(Math.min(1, Math.max(0, ao)) * 255);
    this.edB.a[i] = this.ed;
    this.pos.n = this.nor.n = this.col.n = this.nv * 3;
    this.u.n = this.ao.n = this.edB.n = this.nv;
    this.alt.n = this.nv * 2;
    this.info.n = this.nv * 4;
    return i;
  }
  tri(a: number, b: number, c: number) {
    this.idxB.reservar(3);
    const x = this.idxB.a, n = this.idxB.n;
    x[n] = a; x[n + 1] = b; x[n + 2] = c;
    this.idxB.n += 3;
  }
  /** Polígono plano convexo o triángulo (en abanico) con su normal. */
  cara(pts: [number, number, number][], us: number[], aos?: number[], color = this.color) {
    if (pts.length < 3) return;
    const [a, b, c] = pts;
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    let nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (pts.length === 4) {
      // Normal de Newell (el cuadrilátero puede tener un vértice repetido).
      nx = ny = nz = 0;
      for (let i = 0; i < 4; i++) {
        const p = pts[i], q = pts[(i + 1) % 4];
        nx += (p[1] - q[1]) * (p[2] + q[2]);
        ny += (p[2] - q[2]) * (p[0] + q[0]);
        nz += (p[0] - q[0]) * (p[1] + q[1]);
      }
    }
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    const i0 = this.nv;
    pts.forEach((p, k) => this.vertice(p[0], p[1], p[2], nx, ny, nz, us[k], aos?.[k] ?? 1, color));
    for (let k = 1; k + 1 < pts.length; k++) this.tri(i0, i0 + k, i0 + k + 1);
  }
  /** Caja orientada: centro (x, y), lado a lo largo de (ux, uy), ancho, fondo, z0–z1. Sin cara de abajo. */
  caja(x: number, y: number, ux: number, uy: number, largo: number, ancho: number, z0: number, z1: number, color: RGB, aoPie = 0.75) {
    const vx = -uy, vy = ux;
    const hl = largo / 2, ha = ancho / 2;
    const esq: P2[] = [[x - ux * hl - vx * ha, y - uy * hl - vy * ha], [x + ux * hl - vx * ha, y + uy * hl - vy * ha],
      [x + ux * hl + vx * ha, y + uy * hl + vy * ha], [x - ux * hl + vx * ha, y - uy * hl + vy * ha]];
    for (let i = 0; i < 4; i++) {
      const a = esq[i], b = esq[(i + 1) % 4];
      this.cara([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], [0, 1, 1, 0], [aoPie, aoPie, 1, 1], color);
    }
    this.cara(esq.map(([px, py]) => [px, py, z1] as [number, number, number]), [0, 0, 0, 0], undefined, color);
  }
  /** Cilindro vertical de `n` lados (depósitos de agua). */
  cilindro(x: number, y: number, r: number, z0: number, z1: number, n: number, color: RGB, tapa = true) {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const p0: P2 = [x + Math.cos(a0) * r, y + Math.sin(a0) * r], p1: P2 = [x + Math.cos(a1) * r, y + Math.sin(a1) * r];
      this.cara([[p0[0], p0[1], z0], [p1[0], p1[1], z0], [p1[0], p1[1], z1], [p0[0], p0[1], z1]], [i, i + 1, i + 1, i],
        [0.8, 0.8, 1, 1], color);
    }
    if (tapa) {
      const anillo = Array.from({length: n}, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        return [x + Math.cos(a) * r, y + Math.sin(a) * r, z1] as [number, number, number];
      });
      this.cara(anillo, anillo.map(() => 0), undefined, color);
    }
  }
}

// ── Aristas compartidas (medianeras) ────────────────────────────────────────────────
/** Tramos [t0, t1] de cada arista tapados por un vecino, con la altura del vecino. */
type Tapado = {t0: number; t1: number; h: number};

/**
 * Para cada arista (índice global: base[e][k] + i), los tramos que tapa un vecino: arista antiparalela a menos de 0,45 m.
 * Rejilla de celdas de 24 m; cada pareja se mira una sola vez, en la celda de la esquina mínima de sus cajas.
 */
const medianeras = (eds: {anillos: P2[][]; h: number; h0: number}[], base: number[][]) => {
  const CELDA = 24;
  let total = 0;
  for (const ed of eds) for (const r of ed.anillos) total += r.length;
  const ax = new Float64Array(total), ay = new Float64Array(total), bx = new Float64Array(total), by = new Float64Array(total);
  const de = new Int32Array(total);
  const caja = new Float64Array(total * 4);
  const rejilla = new Map<number, number[]>();
  const clave = (i: number, j: number) => i * 92821 + j;
  eds.forEach((ed, e) => ed.anillos.forEach((r, k) => {
    for (let i = 0; i < r.length; i++) {
      const g = base[e][k] + i;
      const a = r[i], b = r[(i + 1) % r.length];
      ax[g] = a[0]; ay[g] = a[1]; bx[g] = b[0]; by[g] = b[1]; de[g] = e;
      const x0 = Math.min(a[0], b[0]) - 0.5, x1 = Math.max(a[0], b[0]) + 0.5, y0 = Math.min(a[1], b[1]) - 0.5, y1 = Math.max(a[1], b[1]) + 0.5;
      caja[g * 4] = x0; caja[g * 4 + 1] = y0; caja[g * 4 + 2] = x1; caja[g * 4 + 3] = y1;
      for (let ii = Math.floor(x0 / CELDA); ii <= Math.floor(x1 / CELDA); ii++) {
        for (let jj = Math.floor(y0 / CELDA); jj <= Math.floor(y1 / CELDA); jj++) {
          const c = clave(ii, jj);
          const l = rejilla.get(c);
          if (l) l.push(g);
          else rejilla.set(c, [g]);
        }
      }
    }
  }));
  const tapados: (Tapado[] | undefined)[] = new Array(total);
  const mirar = (x: number, y: number) => {
    const dx = bx[x] - ax[x], dy = by[x] - ay[x];
    const L = Math.hypot(dx, dy);
    if (L < 0.5) return;
    const ux = dx / L, uy = dy / L;
    const ex = bx[y] - ax[y], ey = by[y] - ay[y];
    const Ly = Math.hypot(ex, ey);
    if (Ly < 0.5 || (ex * ux + ey * uy) / Ly > -0.985) return; // antiparalelas
    const da = Math.abs((ax[y] - ax[x]) * uy - (ay[y] - ay[x]) * ux);
    const db = Math.abs((bx[y] - ax[x]) * uy - (by[y] - ay[x]) * ux);
    if (da > 0.45 || db > 0.45) return;
    const ta = ((ax[y] - ax[x]) * ux + (ay[y] - ay[x]) * uy) / L;
    const tb = ((bx[y] - ax[x]) * ux + (by[y] - ay[x]) * uy) / L;
    const t0 = Math.max(0, Math.min(ta, tb)), t1 = Math.min(1, Math.max(ta, tb));
    if (t1 - t0 < 0.4 / L) return;
    const v = eds[de[y]];
    if (v.h0 > 1) return; // pieza volada (building:part sobre otra): no tapa el muro desde el suelo
    (tapados[x] ??= []).push({t0, t1, h: v.h});
  };
  for (const [c, lista] of rejilla) {
    for (let p = 0; p < lista.length; p++) {
      const x = lista[p];
      for (let q = p + 1; q < lista.length; q++) {
        const y = lista[q];
        if (de[x] === de[y]) continue;
        // Cajas que se tocan y esta celda es la de su esquina mínima común (cada pareja, una vez).
        const mx = Math.max(caja[x * 4], caja[y * 4]), my = Math.max(caja[x * 4 + 1], caja[y * 4 + 1]);
        if (mx > Math.min(caja[x * 4 + 2], caja[y * 4 + 2]) || my > Math.min(caja[x * 4 + 3], caja[y * 4 + 3])) continue;
        if (clave(Math.floor(mx / CELDA), Math.floor(my / CELDA)) !== c) continue;
        mirar(x, y);
        mirar(y, x);
      }
    }
  }
  return tapados;
};

// ── Construcción ────────────────────────────────────────────────────────────────────
const NADA: Tapado[] = [];
const colorDe = (lista: string[], s: number) => hex(lista[Math.floor(s * lista.length) % lista.length]);

export const construirTesela = (ent: EntradaTesela): SalidaTesela => {
  const t0 = performance.now();
  const R = REGIONES[ent.aspecto] ?? REGIONES.europa;
  // 0,1 m por unidad hasta teselas de 3,2 km (z13); más grandes, 0,25 m (cabe en int16).
  const escala = ent.tam > 3200 ? 0.25 : 0.1;
  const m = new Malla(1 / escala);
  const halo = {pos: [] as number[], col: [] as number[], idx: [] as number[], ed: [] as number[]};
  const tam = ent.tam;
  const borde = (p: P2) => p[0] < 0.02 || p[1] < 0.02 || p[0] > tam - 0.02 || p[1] > tam - 0.02;
  const enBorde = (a: P2, b: P2) =>
    (Math.abs(a[0]) < 0.02 && Math.abs(b[0]) < 0.02) || (Math.abs(a[1]) < 0.02 && Math.abs(b[1]) < 0.02) ||
    (Math.abs(a[0] - tam) < 0.02 && Math.abs(b[0] - tam) < 0.02) || (Math.abs(a[1] - tam) < 0.02 && Math.abs(b[1] - tam) < 0.02);

  // 1. Huellas limpias, recortadas a la tesela y orientadas (exterior antihorario, huecos horario).
  type Ed = {id: number; anillos: P2[][]; h: number; h0: number; colour?: string; area: number};
  const eds: Ed[] = [];
  let ocultos = 0;
  for (const e of ent.edificios) {
    if (!(e.h > e.h0 + 0.5)) continue;
    const anillos: P2[][] = [];
    for (let k = 0; k < e.anillos.length; k++) {
      const plano = e.anillos[k];
      const r: P2[] = [];
      for (let i = 0; i + 1 < plano.length; i += 2) r.push([plano[i], plano[i + 1]]);
      let c = limpiar(recortar(limpiar(r), tam));
      if (c.length < 3) {
        if (k === 0) break;
        continue;
      }
      const A = areaAnillo(c);
      if (Math.abs(A) < (k === 0 ? 4 : 1)) {
        if (k === 0) break;
        continue;
      }
      if ((k === 0) !== (A > 0)) c = c.reverse();
      anillos.push(c);
    }
    if (!anillos.length) continue;
    // Monumentos 3D: fuera los edificios de OSM dentro de su radio (como el filtro 'distance' de las capas de MapLibre).
    const ext = anillos[0];
    if (ent.ocultas.some((o) => dentro(o.x, o.y, ext) || distAnillos(o.x, o.y, [ext]) <= o.r)) {
      ocultos++;
      continue;
    }
    eds.push({id: e.id, anillos, h: e.h, h0: e.h0, colour: e.colour, area: areaAnillo(ext)});
  }
  // Índice global de cada arista (edificio, anillo, arista).
  const base: number[][] = [];
  {
    let n = 0;
    for (const ed of eds) base.push(ed.anillos.map((r) => (n += r.length) - r.length));
  }
  const tapados = ent.detalle ? medianeras(eds, base) : [];
  const cubiertas: Record<string, number> = {};

  const refs = new Float32Array(eds.length * 4);
  for (let e = 0; e < eds.length; e++) {
    const ed = eds[e];
    const sid = ed.id;
    m.ed = e;
    {
      const ext = ed.anillos[0];
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const [x, y] of ext) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      refs.set([x0, y0, x1, y1], e * 4);
    }
    const H = ed.h, H0 = ed.h0;
    const s = (n: number) => hash(sid, n, 7177);
    const alto = H - H0;
    const torre = H > 60;
    const huella = ed.area;

    // ── Estilo del edificio ──────────────────────────────────────────────────────────
    let clase: number = torre ? R.fachadaTorre : R.fachada;
    // Torres variadas: vidrio de varios tintes, y en Norteamérica también rascacielos de piedra (preguerra) y hormigón.
    if (torre && R.fachadaTorre === CLASE.cortina) {
      const t = s(15);
      if (ent.aspecto === 'norteamerica') clase = t < 0.55 ? CLASE.cortina : t < 0.85 ? CLASE.piedra : CLASE.hormigon;
      else clase = t < (ent.aspecto === 'arido' ? 0.86 : 0.72) ? CLASE.cortina : CLASE.hormigon;
    }
    if (!torre && ent.aspecto === 'norteamerica' && H > 36 && s(1) < 0.45) clase = CLASE.piedra; // edificios de caliza de preguerra
    if (!torre && ent.aspecto === 'europa' && s(1) < 0.35) clase = CLASE.estuco;
    if (!torre && ent.aspecto === 'asia' && H > 30 && s(1) < 0.3) clase = CLASE.cortina;
    if (H > 30 && !torre && (ent.aspecto === 'paris' || ent.aspecto === 'mediterranea') && s(1) < 0.25) clase = CLASE.hormigon;
    const naves = huella > 2500 && H < 16; // naves, mercados, estaciones: sin ventanas de vivienda
    if (naves) clase = CLASE.hormigon;
    // Los balcones corridos de forja son de París; en el resto, sillería con ventanas recercadas.
    if (clase === CLASE.piedra && ent.aspecto !== 'paris') clase = CLASE.sillar;
    let muro = colorDe(torre && clase === CLASE.cortina ? R.torres : R.muros, s(2));
    if (torre && clase === CLASE.hormigon) muro = mezclar(colorDe(R.muros, s(2)), [214, 212, 205], 0.6);
    // Matiz propio de cada edificio (±5 % de brillo, algo de tinte).
    muro = escalar(muro, 0.95 + s(3) * 0.1);
    if (ed.colour && /^#[0-9a-f]{6}$/i.test(ed.colour)) muro = mezclar(muro, hex(ed.colour), 0.45);
    if (clase === CLASE.cortina && !torre) muro = colorDe(R.torres, s(2));
    m.semilla = Math.floor(s(4) * 256);
    const planta = R.planta * (clase === CLASE.cortina ? 1.12 : 1) * (0.94 + s(5) * 0.12);
    const conBajos = H0 < 1 && H >= 9 && !naves && s(6) < R.comercios && clase !== CLASE.cortina;
    const bajos = conBajos ? R.bajos * (0.95 + s(8) * 0.1) : 0;

    // ── Cubierta ─────────────────────────────────────────────────────────────────────
    let tipo: 'mansarda' | 'teja' | 'pizarra' | 'plana' = 'plana';
    if (ent.detalle && !torre && H <= 45 && huella < 6000 && !naves) {
      const c = R.cubierta;
      if (c === 'mansarda') tipo = H >= 12 ? 'mansarda' : H < 9 ? 'plana' : 'teja';
      else if (c === 'teja') tipo = H < 30 || s(9) < 0.6 ? 'teja' : 'plana';
      else if (c === 'pizarra') tipo = 'pizarra';
      else if (c === 'mixta') tipo = H < 28 ? (s(9) < 0.55 ? 'pizarra' : 'teja') : 'plana';
      else if (c === 'plana') tipo = H < 13 && s(9) < 0.5 ? 'teja' : 'plana';
    }
    const nVert = ed.anillos.reduce((a, r) => a + r.length, 0);
    // Cubierta inclinada que se quería (para el tejado de la caja orientada si los faldones por desplazamiento no salen).
    const quiere = tipo;
    if (nVert > 120) tipo = 'plana';
    // Región de tejados: si ni los faldones ni la caja orientada salen, la azotea lleva el color y el dibujo de la teja.
    const tejaPlana = ent.detalle && !torre && !naves && (R.cubierta === 'teja' || R.cubierta === 'mixta') && quiere !== 'plana';
    // Chapa de Kiev o Minsk (ortofotos y fotos aéreas del centro: verde cobre apagado, gris zinc y algún rojo óxido).
    const tejadosEste = ['#5D7766', '#6C8574', '#7A8285', '#686F72', '#879093', '#55705F', '#8A5A48'];
    let colTejado = escalar(colorDe(ent.chapaEste ? tejadosEste : R.tejados, s(10)), 0.84 + s(11) * 0.26);
    // Tejas viejas: algunas cubiertas más pardas y apagadas (líquenes, tejas recuperadas).
    if ((R.cubierta === 'teja' || R.cubierta === 'mixta') && s(16) < 0.22) colTejado = mezclar(colTejado, [118, 96, 80], 0.35);
    const colAzotea = escalar(colorDe(R.azoteas, s(10)), 0.92 + s(11) * 0.14);

    // Pesos por arista: 0 si la arista es medianera (vecino a la altura del alero o más) o borde de tesela.
    const tapadoDe = (k: number, i: number) => tapados[base[e][k] + i] ?? NADA;
    const pesos = ed.anillos.map((r, k) => r.map((a, i) => {
      const b = r[(i + 1) % r.length];
      if (enBorde(a, b)) return 0;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let cubierto = 0;
      for (const t of tapadoDe(k, i)) if (t.h >= H - 6) cubierto += (t.t1 - t.t0) * L;
      return cubierto > 0.5 * L ? 0 : 1;
    }));

    // Desplazamiento de la cubierta.
    const prep = preparar(ed.anillos);
    let alero = H; // altura de los muros (arranque de la cubierta)
    let tope = H; // altura del plano de arriba
    let des: Desplazado[] | null = null;
    let pend = 0;
    const algunaPendiente = pesos.some((w) => w.some((x) => x > 0));
    if (tipo === 'mansarda' && algunaPendiente) {
      // Mansarda haussmanniana: el último piso (y medio) en el faldón de zinc a ~70°, terrasson casi plano arriba.
      const hm = Math.min(alto * 0.3, H >= 18 ? 5.2 : 3.4);
      for (const d of [1.7, 1.2, 0.8]) {
        des = desplazar(prep, pesos, d);
        if (des) {
          alero = H - hm;
          tope = H - 0.35;
          pend = (tope - alero) / d;
          break;
        }
      }
    } else if ((tipo === 'teja' || tipo === 'pizarra') && algunaPendiente) {
      // Faldones hasta la cumbrera: el mayor desplazamiento válido (en un rectángulo, la mitad del lado corto: el
      // tejado a cuatro aguas entero; con medianeras a los lados, a dos aguas).
      pend = tipo === 'pizarra' ? Math.max(R.pendiente, 0.7) : R.pendiente;
      const dMax = Math.min(R.cumbrera / pend, Math.sqrt(Math.abs(huella)));
      let lo = 0, hi = dMax, mejor: Desplazado[] | null = null, dm = 0;
      for (let it = 0; it < 7; it++) {
        const d = it === 0 ? hi : (lo + hi) / 2;
        const r = desplazar(prep, pesos, d);
        if (r) {
          mejor = r;
          dm = d;
          if (it === 0) break;
          lo = d;
        } else hi = d;
      }
      if (mejor && dm > 0.6) {
        des = mejor;
        const sube = dm * pend;
        // El tejado cabe en la altura de OSM (que es la de la cumbrera): el alero baja lo que sube el faldón.
        alero = Math.max(H0 + 2.5, H - sube);
        tope = alero + sube;
      }
    }
    if (!des) tipo = 'plana';
    // Polígono enrevesado (patios, entrantes, muchos vértices, todo medianeras): los faldones por desplazamiento no salen.
    // Tejado sobre la caja orientada de la huella (a dos o cuatro aguas, o a un agua contra un vecino más alto), recortado
    // a la huella, con hastiales donde la cubierta queda por encima del muro. Así no quedan azoteas planas con dibujo de
    // teja en un casco histórico de tejados.
    let caja: TejadoCaja | null = null;
    if (!des && (quiere === 'teja' || quiere === 'pizarra') && ent.detalle && !torre && !naves) {
      const pendC = quiere === 'pizarra' ? Math.max(R.pendiente, 0.7) : R.pendiente;
      caja = tejadoCaja(ed.anillos, pesos, pendC, R.cumbrera);
      if (caja) {
        alero = Math.max(H0 + 2.5, H - caja.sube);
        caja.sube = Math.min(caja.sube, H - alero);
        caja.dR = caja.sube / caja.pend;
        tope = alero + caja.sube;
        tipo = quiere;
        if (caja.sube < 0.4) caja = null;
      }
      if (!caja) tipo = 'plana';
    }

    // ── Muros ────────────────────────────────────────────────────────────────────────
    // Altura del alero de las ventanas: en azotea, por debajo del pretil.
    const pretil = tipo === 'plana' && ent.detalle ? Math.min(1.1, alto * 0.08 + 0.4) : 0;
    const aleroVentanas = tipo === 'plana' ? H - pretil - (torre ? 0 : 0.5) : alero;
    // Plantas encajadas en la altura (la última llega justo al alero).
    const zonaPlantas = aleroVentanas - Math.max(bajos, H0);
    const nPlantas = Math.max(1, Math.round(zonaPlantas / planta));
    m.planta = Math.max(2.4, Math.min(12, zonaPlantas / nPlantas));
    m.alero = aleroVentanas;
    m.bajos = bajos;
    m.color = muro;
    const vanoObjetivo = R.vano * (0.93 + s(12) * 0.14) * (clase === CLASE.cortina ? 0.55 : 1);
    let uAcum = (s(13) * 50) | 0;
    const ao0 = H0 < 1 ? 0.6 : 0.82; // oclusión al pie
    const zAo = Math.min(H0 + 3.2, alero);
    for (let k = 0; k < ed.anillos.length; k++) {
      const r = ed.anillos[k];
      const n = r.length;
      for (let i = 0; i < n; i++) {
        const a = r[i], b = r[(i + 1) % n];
        if (enBorde(a, b)) continue;
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const L = Math.hypot(dx, dy);
        if (L < 0.05) continue;
        const nx = dy / L, ny = -dx / L; // normal hacia fuera
        // Vano encajado en la arista (ventanas centradas).
        const nV = Math.max(1, Math.round(L / vanoObjetivo));
        m.vano = Math.min(12, L / nV);
        const u0 = Math.ceil(uAcum / m.vano) * m.vano;
        uAcum = u0 + L + m.vano * 3;
        // Esquinas interiores (ángulo cóncavo): oclusión en el vértice.
        const giro = (p: P2, q: P2, t: P2) => (q[0] - p[0]) * (t[1] - q[1]) - (q[1] - p[1]) * (t[0] - q[0]);
        const concavoA = giro(r[(i + n - 1) % n], a, b) < -0.05 * L;
        const concavoB = giro(a, b, r[(i + 2) % n]) < -0.05 * L;
        // Cortes: tramos tapados por vecinos y esquinas.
        const cortes = new Set<number>([0, 1]);
        const tap = tapadoDe(k, i);
        for (const t of tap) {
          cortes.add(t.t0);
          cortes.add(t.t1);
        }
        const dEsq = Math.min(0.4, 1.6 / L);
        if (ent.detalle && concavoA) cortes.add(dEsq);
        if (ent.detalle && concavoB) cortes.add(1 - dEsq);
        const ts = [...cortes].filter((t) => t >= 0 && t <= 1).sort((x, y) => x - y);
        for (let j = 0; j + 1 < ts.length; j++) {
          const ta = ts[j], tb = ts[j + 1];
          if (tb - ta < 1e-4) continue;
          const tm = (ta + tb) / 2;
          let hv = H0;
          for (const t of tap) if (t.t0 <= tm && t.t1 >= tm) hv = Math.max(hv, t.h);
          const base = Math.max(H0, hv);
          if (base >= alero - 0.05) continue;
          const medianera = hv > H0;
          m.clase = medianera ? CLASE.medianera : clase;
          const pa: P2 = [a[0] + dx * ta, a[1] + dy * ta], pb: P2 = [a[0] + dx * tb, a[1] + dy * tb];
          const ua = u0 + L * ta, ub = u0 + L * tb;
          const aoEsq = (t: number) => (concavoA && t < 1e-6) || (concavoB && t > 1 - 1e-6) ? 0.68 : 1;
          const fA = aoEsq(ta), fB = aoEsq(tb);
          // Dos franjas: el pie (oclusión de contacto) y el resto.
          const filas = ent.detalle && !medianera && zAo > base + 0.3 && zAo < alero - 0.3 ? [base, zAo, alero] : [base, alero];
          const aoZ = (z: number) => (z <= base + 1e-3 && !medianera ? (base === H0 ? ao0 : 0.85) : 1);
          // Una tira de vértices por fila (el pie oscurecido y el resto comparten la fila intermedia).
          const i0 = m.nv;
          for (const z of filas) {
            m.vertice(pa[0], pa[1], z, nx, ny, 0, ua, aoZ(z) * fA);
            m.vertice(pb[0], pb[1], z, nx, ny, 0, ub, aoZ(z) * fB);
          }
          for (let f = 0; f + 1 < filas.length; f++) {
            const j = i0 + f * 2;
            m.tri(j, j + 1, j + 3);
            m.tri(j, j + 3, j + 2);
          }
        }
        // Toldos sobre los escaparates de las fachadas a la calle (anillo exterior, sin vecino).
        if (ent.detalle > 1 && conBajos && k === 0 && !tap.length && L > 6 && clase !== CLASE.medianera &&
          hash(sid, i, 99) < R.toldos) {
          const vanos = Math.round(L / m.vano);
          const nT = Math.min(vanos, 1 + Math.floor(hash(sid, i, 98) * 3));
          const v0 = Math.floor(hash(sid, i, 97) * (vanos - nT + 1));
          const ta = (v0 * m.vano + 0.15) / L, tb = ((v0 + nT) * m.vano - 0.15) / L;
          const col = hex(R.coloresToldo[Math.floor(hash(sid, i, 96) * R.coloresToldo.length)]);
          const zA = bajos - 0.75, zB = bajos - 1.45, vuelo = 1.5;
          const pa: P2 = [a[0] + dx * ta, a[1] + dy * ta], pb: P2 = [a[0] + dx * tb, a[1] + dy * tb];
          const qa: P2 = [pa[0] + nx * vuelo, pa[1] + ny * vuelo], qb: P2 = [pb[0] + nx * vuelo, pb[1] + ny * vuelo];
          m.clase = CLASE.toldo;
          m.cara([[pa[0], pa[1], zA], [qa[0], qa[1], zB], [qb[0], qb[1], zB], [pb[0], pb[1], zA]],
            [u0 + L * ta, u0 + L * ta, u0 + L * tb, u0 + L * tb], undefined, col);
          // Faldón (cenefa) y costados.
          m.cara([[qa[0], qa[1], zB - 0.32], [qb[0], qb[1], zB - 0.32], [qb[0], qb[1], zB], [qa[0], qa[1], zB]],
            [u0 + L * ta, u0 + L * tb, u0 + L * tb, u0 + L * ta], undefined, escalar(col, 0.92));
          m.cara([[pa[0], pa[1], zA], [pa[0], pa[1], zB], [qa[0], qa[1], zB]], [0, 0, 0], undefined, escalar(col, 0.8));
          m.cara([[pb[0], pb[1], zA], [qb[0], qb[1], zB], [pb[0], pb[1], zB]], [0, 0, 0], undefined, escalar(col, 0.8));
          m.clase = clase;
          m.color = muro;
        }
        // Halo de contacto en el suelo (solo el anillo exterior a ras de suelo y sin vecino). También en el detalle medio:
        // es lo que asienta los edificios lejanos (src/ciudad-edificios3d.ts los pasa a él por distancia).
        if (ent.detalle >= 1 && H0 < 1 && !tap.some((t) => t.t1 - t.t0 > 0.6)) {
          const ancho = Math.min(4.5, 1.6 + alto * 0.12);
          const al = Math.min(0.42, 0.22 + alto * 0.006);
          const i0 = halo.pos.length / 3;
          halo.pos.push(a[0], a[1], 0, b[0], b[1], 0, b[0] + nx * ancho, b[1] + ny * ancho, 0, a[0] + nx * ancho, a[1] + ny * ancho, 0);
          halo.ed.push(e, e, e, e);
          const A8 = Math.round(al * 255);
          halo.col.push(18, 14, 10, A8, 18, 14, 10, A8, 18, 14, 10, 0, 18, 14, 10, 0);
          halo.idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
          // Esquina convexa: abanico hasta la arista siguiente.
          const c = r[(i + 2) % n];
          const ex = c[0] - b[0], ey = c[1] - b[1];
          const Lc = Math.hypot(ex, ey);
          if (Lc > 0.05 && giro(a, b, c) > 0) {
            const nx2 = ey / Lc, ny2 = -ex / Lc;
            const j0 = halo.pos.length / 3;
            halo.pos.push(b[0], b[1], 0, b[0] + nx * ancho, b[1] + ny * ancho, 0, b[0] + nx2 * ancho, b[1] + ny2 * ancho, 0);
            halo.ed.push(e, e, e);
            halo.col.push(18, 14, 10, A8, 18, 14, 10, 0, 18, 14, 10, 0);
            halo.idx.push(j0, j0 + 2, j0 + 1);
          }
        }
      }
    }

    // ── Cubierta ─────────────────────────────────────────────────────────────────────
    m.alero = alero;
    m.bajos = 0;
    {
      const k = caja ? 'caja' : tipo === 'plana' && tejaPlana ? 'tejaPlana' : tipo;
      cubiertas[k] = (cubiertas[k] ?? 0) + 1;
    }
    if (caja) {
      m.color = colTejado;
      emitirTejadoCaja(m, ed.anillos, caja, alero, tipo === 'pizarra' || ent.chapaEste ? CLASE.pizarra : CLASE.teja, colTejado, escalar(muro, 0.97));
    } else if (des && tipo !== 'plana') {
      const claseFaldon = tipo === 'mansarda' ? CLASE.mansarda : tipo === 'pizarra' || ent.chapaEste ? CLASE.pizarra : CLASE.teja;
      m.color = colTejado;
      // Faldones: entre cada arista y su desplazada; las de peso 0 quedan verticales (hastial o medianera).
      let uR = (s(13) * 50) | 0;
      for (let k = 0; k < ed.anillos.length; k++) {
        const r = ed.anillos[k], q = des[k].q, w = pesos[k], n = r.length;
        for (let i = 0; i < n; i++) {
          const a = r[i], b = r[(i + 1) % n];
          const qa = q[i][1], qb = q[(i + 1) % n][0];
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (L < 0.05) continue;
          const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
          const nV = Math.max(1, Math.round(L / vanoObjetivo));
          m.vano = Math.min(12, L / nV);
          const u0 = Math.ceil(uR / m.vano) * m.vano;
          uR = u0 + L + m.vano * 3;
          const uq = (p: P2) => u0 + (p[0] - a[0]) * ux + (p[1] - a[1]) * uy;
          const vertical = w[i] === 0;
          m.clase = vertical ? CLASE.medianera : claseFaldon;
          const col = vertical ? escalar(muro, 0.97) : colTejado;
          if (vertical && enBorde(a, b)) continue;
          m.cara([[a[0], a[1], alero], [b[0], b[1], alero], [qb[0], qb[1], tope], [qa[0], qa[1], tope]],
            [u0, u0 + L, uq(qb), uq(qa)], vertical ? undefined : [0.85, 0.85, 1, 1], col);
          // Escalón entre dos desplazados de un mismo vértice.
          const [qa0, qa1] = q[i];
          if (qa0 !== qa1) {
            m.clase = CLASE.medianera;
            m.cara([[a[0], a[1], alero], [qa1[0], qa1[1], tope], [qa0[0], qa0[1], tope]], [0, 0, 0], undefined, escalar(muro, 0.97));
          }
        }
      }
      // Plano de arriba: terrasson de zinc (mansarda) o la última faja del tejado (cumbrera ancha).
      const tapa = des.map(({q}) => q.flatMap(([a, b]) => (a === b ? [a] : [a, b])));
      const tri = triangular(tapa);
      if (tri.length) {
        m.clase = tipo === 'mansarda' ? CLASE.zinc : claseFaldon;
        m.color = tipo === 'mansarda' ? escalar(colTejado, 1.04) : colTejado;
        const plano = tapa.flat();
        const i0 = m.nv;
        for (const p of plano) m.vertice(p[0], p[1], tope, 0, 0, 1, p[0] + p[1] * 0.5, 1);
        for (const [x, y, z] of tri) m.tri(i0 + x, i0 + y, i0 + z);
      }
      // Chimeneas: en las medianeras (París: las souches con su hilera de cañones de barro), pocas por edificio.
      const maxChim = ent.detalle < 2 ? 0 : tipo === 'mansarda' ? 2 : tipo !== 'pizarra' && s(14) < 0.3 ? 1 : 0;
      if (maxChim) {
        const colChim = mezclar(muro, [190, 175, 150], 0.3);
        let puestas = 0;
        for (let k = 0; k < ed.anillos.length && puestas < maxChim; k++) {
          const r = ed.anillos[k], q = des[k].q, w = pesos[k], n = r.length;
          for (let i = 0; i < n && puestas < maxChim; i++) {
            if (w[i] !== 0 || enBorde(r[i], r[(i + 1) % n])) continue;
            const qa = q[i][1], qb = q[(i + 1) % n][0];
            const L = Math.hypot(qb[0] - qa[0], qb[1] - qa[1]);
            if (L < 4) continue;
            const t = 0.25 + hash(sid, i, 55) * 0.5;
            const ux = (qb[0] - qa[0]) / L, uy = (qb[1] - qa[1]) / L;
            const largo = Math.min(L * 0.5, 1.6 + hash(sid, i, 56) * 2.4);
            const cx = qa[0] + (qb[0] - qa[0]) * t, cy = qa[1] + (qb[1] - qa[1]) * t;
            const alto2 = 1.3 + hash(sid, i, 57) * 1.1;
            // Una sola caja: el sombreador pinta arriba la hilera de cañones de barro (París) por encima de m.alero.
            m.clase = CLASE.chimenea;
            const aleroAntes = m.alero;
            m.alero = tipo === 'mansarda' ? tope + alto2 : tope + alto2 + 5;
            m.caja(cx, cy, ux, uy, largo, 0.75, tope - 0.6, tope + alto2 + (tipo === 'mansarda' ? 0.42 : 0), colChim);
            m.alero = aleroAntes;
            puestas++;
          }
        }
      }
    } else if (ent.detalle) {
      // Azotea: pretil por dentro de las fachadas (no en las medianeras) y el suelo de la azotea a su pie.
      const pesosPretil = pesos.map((w) => w.map((x) => x));
      const p = desplazar(prep, pesosPretil, 0.32);
      m.color = colAzotea;
      // Sin pretil (polígono enrevesado): la azotea a ras del muro.
      const zSuelo = p ? H - pretil : H;
      if (p) {
        for (let k = 0; k < ed.anillos.length; k++) {
          const r = ed.anillos[k], q = p[k].q, w = pesosPretil[k], n = r.length;
          for (let i = 0; i < n; i++) {
            if (w[i] === 0) continue;
            const a = r[i], b = r[(i + 1) % n];
            const qa = q[i][1], qb = q[(i + 1) % n][0];
            // Albardilla (canto de arriba) y cara interior del pretil.
            m.clase = CLASE.liso;
            m.cara([[a[0], a[1], H], [b[0], b[1], H], [qb[0], qb[1], H], [qa[0], qa[1], H]], [0, 0, 0, 0], undefined,
              mezclar(muro, [235, 232, 225], 0.35));
            m.clase = CLASE.liso;
            m.cara([[qa[0], qa[1], H], [qb[0], qb[1], H], [qb[0], qb[1], zSuelo], [qa[0], qa[1], zSuelo]], [0, 0, 0, 0],
              [1, 1, 0.7, 0.7], escalar(muro, 0.9));
          }
        }
      }
      const tapa = p ? p.map(({q}) => q.flatMap(([a, b]) => (a === b ? [a] : [a, b]))) : ed.anillos;
      const tri = triangular(tapa);
      m.clase = tejaPlana ? (ent.chapaEste ? CLASE.pizarra : CLASE.teja) : CLASE.azotea;
      m.color = tejaPlana ? colTejado : colAzotea;
      const plano = tapa.flat();
      const i0 = m.nv;
      for (const q of plano) m.vertice(q[0], q[1], zSuelo, 0, 0, 1, q[0] + q[1] * 0.5, 1);
      for (const [x, y, z] of tri) m.tri(i0 + x, i0 + y, i0 + z);

      // Equipos: casetones de escalera y ascensor, máquinas de clima, depósitos de agua (Nueva York) y la coronación de
      // las torres. Puestos en puntos del suelo de la azotea lejos del pretil.
      const ext = tapa[0];
      const xs = ext.map((q) => q[0]), ys = ext.map((q) => q[1]);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const libre = (x: number, y: number, rad: number) => dentro(x, y, ext) && tapa.slice(1).every((h) => !dentro(x, y, h)) &&
        distAnillos(x, y, tapa) > rad;
      // Eje del edificio: la arista más larga del exterior (los equipos van alineados con él).
      let ejeX = 1, ejeY = 0, Lmax = 0;
      for (let i = 0; i < ext.length; i++) {
        const a = ext[i], b = ext[(i + 1) % ext.length];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L > Lmax) [Lmax, ejeX, ejeY] = [L, (b[0] - a[0]) / L, (b[1] - a[1]) / L];
      }
      const colEquipo: RGB = [196, 198, 196];
      if (torre) {
        // Coronación: cuerpo retranqueado de instalaciones y, en las más altas, un remate más estrecho.
        const d = Math.min(Math.sqrt(Math.abs(huella)) * 0.16, 9);
        const c1 = desplazar(prep.slice(0, 1), [ed.anillos[0].map(() => 1)], d);
        if (c1) {
          const anillo = c1[0].q.flatMap(([a, b]) => (a === b ? [a] : [a, b]));
          const hc = Math.min(9, 3 + H * 0.025);
          prisma(m, anillo, zSuelo, H + hc, clase === CLASE.cortina ? escalar(muro, 0.82) : escalar(muro, 0.92), clase === CLASE.cortina ? CLASE.cortina : CLASE.liso);
          if (H > 150) {
            const c2 = desplazar(preparar([anillo]), [anillo.map(() => 1)], Math.min(Math.sqrt(Math.abs(huella)) * 0.14, 8));
            if (c2) prisma(m, c2[0].q.flatMap(([a, b]) => (a === b ? [a] : [a, b])), H + hc, H + hc + Math.min(14, H * 0.04),
              escalar(muro, 0.75), CLASE.liso);
          }
        }
      }
      const nEquipos = ent.detalle < 2 ? 0 : Math.min(7, Math.floor(Math.abs(huella) / 160 * R.equipos + hash(sid, 1, 41)));
      let puestos = 0;
      for (let q = 0; q < nEquipos * 3 && puestos < nEquipos; q++) {
        const x = x0 + hash(sid, q, 42) * (x1 - x0), y = y0 + hash(sid, q, 43) * (y1 - y0);
        const tipoEq = hash(sid, q, 44);
        if (tipoEq < 0.3) {
          // Casetón de escalera (2,8 × 3,6 m, 2,7 m de alto).
          if (!libre(x, y, 2.6)) continue;
          m.clase = CLASE.liso;
          m.caja(x, y, ejeX, ejeY, 3.6, 2.8, zSuelo, zSuelo + 2.7, escalar(muro, 0.93));
          puestos++;
        } else if (R.depositos > 0 && tipoEq < 0.3 + R.depositos && H > 15 && H < 120) {
          // Depósito de agua de madera sobre patas con su tejadillo cónico (Nueva York).
          if (!libre(x, y, 3)) continue;
          const rad = 1.9 + hash(sid, q, 45) * 0.8;
          const zp = zSuelo + 3.2;
          m.clase = CLASE.liso;
          for (const [ox, oy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            m.caja(x + ox * rad * 0.6, y + oy * rad * 0.6, 1, 0, 0.22, 0.22, zSuelo, zp, [60, 55, 50]);
          }
          m.caja(x, y, 1, 0, rad * 1.5, rad * 1.5, zp - 0.2, zp, [70, 64, 58], 1);
          m.cilindro(x, y, rad, zp, zp + rad * 2.1, 10, [118, 86, 58], false);
          const n = 10;
          for (let j = 0; j < n; j++) {
            const a0 = (j / n) * Math.PI * 2, a1 = ((j + 1) / n) * Math.PI * 2;
            m.cara([[x + Math.cos(a0) * rad * 1.05, y + Math.sin(a0) * rad * 1.05, zp + rad * 2.1],
              [x + Math.cos(a1) * rad * 1.05, y + Math.sin(a1) * rad * 1.05, zp + rad * 2.1], [x, y, zp + rad * 2.1 + rad * 0.75]],
            [0, 0, 0], undefined, [72, 68, 64]);
          }
          puestos++;
        } else {
          // Máquinas de clima.
          if (!libre(x, y, 1.4)) continue;
          m.clase = CLASE.liso;
          const larg = 1.6 + hash(sid, q, 46) * 2.2;
          m.caja(x, y, ejeX, ejeY, larg, 1.2 + hash(sid, q, 47) * 0.6, zSuelo, zSuelo + 1 + hash(sid, q, 48) * 0.6, colEquipo);
          puestos++;
        }
      }
    } else {
      // Lejos: tapa plana a la altura del edificio, con el color de la cubierta de la región.
      const tri = triangular(ed.anillos);
      m.clase = R.cubierta === 'teja' || R.cubierta === 'mixta' ? CLASE.teja : R.cubierta === 'mansarda' ? CLASE.zinc : CLASE.azotea;
      m.color = R.cubierta === 'plana' ? colAzotea : colTejado;
      const plano = ed.anillos.flat();
      const i0 = m.nv;
      for (const q of plano) m.vertice(q[0], q[1], H, 0, 0, 1, q[0] + q[1] * 0.5, 1);
      for (const [x, y, z] of tri) m.tri(i0 + x, i0 + y, i0 + z);
    }
  }

  return {
    pos: m.pos.fin(), escala, nor: m.nor.fin(), col: m.col.fin(), u: m.u.fin(), alt: m.alt.fin(), info: m.info.fin(), ao: m.ao.fin(),
    idx: m.idxB.fin(),
    haloPos: new Float32Array(halo.pos), haloCol: new Uint8Array(halo.col), haloIdx: new Uint32Array(halo.idx),
    edificios: eds.length, triangulos: (m.idxB.n + halo.idx.length) / 3, ms: performance.now() - t0, ocultos, cubiertas,
    vEd: m.edB.fin(), haloEd: new Uint32Array(halo.ed), refs,
  };
};

// ── Tejado de la caja orientada ─────────────────────────────────────────────────────
/**
 * Cubierta de un polígono enrevesado: la caja orientada de la huella (alineada con la dirección dominante de sus
 * fachadas) da los faldones; cada lado de la caja es alero (faldón) o hastial (sin faldón: medianera, como las aristas de
 * peso 0 del desplazamiento). Altura del tejado: z = alero + pend · min(d_lado) hasta la cumbrera (truncada en `sube`).
 * Cada faldón es la región del rectángulo más cercana a su lado (un polígono convexo: semiplanos), así que se recorta la
 * huella triangulada a cada región y sale plano, sin depender de lo enrevesada que sea la huella.
 */
type LadoCaja = {nx: number; ny: number; c: number; tx: number; ty: number};
type TejadoCaja = {lados: LadoCaja[]; rect: P2[]; pend: number; sube: number; dR: number};

const tejadoCaja = (anillos: P2[][], pesos: number[][], pend: number, cumbrera: number): TejadoCaja | null => {
  const ext = anillos[0];
  const n = ext.length;
  // Dirección dominante (módulo 90°): suma de los vectores de ángulo ×4 pesados por longitud.
  let C = 0, S = 0;
  for (let i = 0; i < n; i++) {
    const a = ext[i], b = ext[(i + 1) % n];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const f = Math.atan2(b[1] - a[1], b[0] - a[0]) * 4;
    C += Math.cos(f) * L;
    S += Math.sin(f) * L;
  }
  const th = Math.atan2(S, C) / 4;
  const ux = Math.cos(th), uy = Math.sin(th), vx = -uy, vy = ux;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, y] of ext) {
    const pu = x * ux + y * uy, pv = x * vx + y * vy;
    u0 = Math.min(u0, pu); u1 = Math.max(u1, pu); v0 = Math.min(v0, pv); v1 = Math.max(v1, pv);
  }
  const W = u1 - u0, D = v1 - v0;
  if (W < 2 || D < 2) return null;
  // Lados (normal hacia dentro, d = n·p − c ≥ 0 dentro): 0 abajo (v0), 1 derecha (u1), 2 arriba (v1), 3 izquierda (u0).
  const todos: (LadoCaja & {L: number})[] = [
    {nx: vx, ny: vy, c: v0, tx: ux, ty: uy, L: W},
    {nx: -ux, ny: -uy, c: -u1, tx: vx, ty: vy, L: D},
    {nx: -vx, ny: -vy, c: -v1, tx: -ux, ty: -uy, L: W},
    {nx: ux, ny: uy, c: u0, tx: -vx, ty: -vy, L: D},
  ];
  // ¿Hastial? Lo que de la huella va pegado a ese lado es sobre todo medianera (peso 0).
  const hastial = todos.map((l) => {
    let m0 = 0, m1 = 0;
    for (let i = 0; i < n; i++) {
      const a = ext[i], b = ext[(i + 1) % n];
      const da = a[0] * l.nx + a[1] * l.ny - l.c, db = b[0] * l.nx + b[1] * l.ny - l.c;
      if (da > 1.2 || db > 1.2) continue;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (pesos[0][i] === 0) m0 += L;
      else m1 += L;
    }
    return m0 > m1 && m0 > 0.3 * l.L;
  });
  let idx = [0, 1, 2, 3].filter((i) => !hastial[i]);
  if (!idx.length) idx = W >= D ? [0, 2] : [1, 3]; // todo medianeras: a dos aguas, la cumbrera a lo largo
  const lados = idx.map((i) => todos[i]);
  // Distancia hasta la cumbrera: la mitad del ancho entre lados opuestos con faldón; el ancho entero si el opuesto es
  // hastial (a un agua).
  let dCap = Infinity;
  for (const i of idx) {
    const opuesto = idx.includes((i + 2) % 4);
    const ancho = i % 2 === 0 ? D : W;
    dCap = Math.min(dCap, opuesto ? ancho / 2 : ancho);
  }
  const sube = Math.min(cumbrera, pend * dCap);
  const rect: P2[] = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([pu, pv]) => [pu * ux + pv * vx, pu * uy + pv * vy]);
  return {lados: lados.map(({nx, ny, c, tx, ty}) => ({nx, ny, c, tx, ty})), rect, pend, sube, dR: sube / pend};
};

/** Recorta un polígono convexo (o triángulo) por el semiplano a·x + b·y + c ≥ 0. */
const cortarSemiplano = (pol: P2[], a: number, b: number, c: number): P2[] => {
  const sal: P2[] = [];
  for (let i = 0; i < pol.length; i++) {
    const p = pol[i], q = pol[(i + 1) % pol.length];
    const fp = a * p[0] + b * p[1] + c, fq = a * q[0] + b * q[1] + c;
    if (fp >= 0) sal.push(p);
    if ((fp >= 0) !== (fq >= 0)) {
      const t = fp / (fp - fq);
      sal.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return sal;
};

const emitirTejadoCaja = (m: Malla, anillos: P2[][], t: TejadoCaja, alero: number, claseFaldon: number, color: RGB, colHastial: RGB) => {
  const {lados, pend, dR} = t;
  const d = (l: LadoCaja, p: P2) => p[0] * l.nx + p[1] * l.ny - l.c;
  const altura = (p: P2) => {
    let dm = Infinity;
    for (const l of lados) dm = Math.min(dm, d(l, p));
    return alero + pend * Math.max(0, Math.min(dm, dR));
  };
  // Regiones: un faldón por lado (más cerca de su lado que de los demás, hasta dR) y la meseta de la cumbrera truncada.
  type Region = {semis: [number, number, number][]; lado: LadoCaja | null};
  const regiones: Region[] = lados.map((l) => ({lado: l, semis: [
    ...lados.filter((o) => o !== l).map((o): [number, number, number] => [o.nx - l.nx, o.ny - l.ny, l.c - o.c]),
    [-l.nx, -l.ny, l.c + dR] as [number, number, number],
  ]}));
  regiones.push({lado: null, semis: lados.map((l): [number, number, number] => [l.nx, l.ny, -l.c - dR])});
  const plano = anillos.flat();
  const tri = triangular(anillos);
  m.clase = claseFaldon;
  for (const r of regiones) {
    const l = r.lado;
    // Normal del faldón: gradiente de z = pend · d.
    let nx = 0, ny = 0, nz = 1;
    if (l) {
      const k = Math.hypot(pend, 1);
      [nx, ny, nz] = [-pend * l.nx / k, -pend * l.ny / k, 1 / k];
    }
    for (const [i, j, k] of tri) {
      let pol: P2[] = [plano[i], plano[j], plano[k]];
      for (const [a, b, c] of r.semis) {
        pol = cortarSemiplano(pol, a, b, c);
        if (pol.length < 3) break;
      }
      if (pol.length < 3 || Math.abs(areaAnillo(pol)) < 1e-3) continue;
      const i0 = m.nv;
      for (const p of pol) {
        const dl = l ? d(l, p) : dR;
        const z = alero + pend * Math.max(0, Math.min(dl, dR));
        // u a lo largo del alero (las canales de la teja bajan por el faldón); oclusión suave junto al alero.
        const u = l ? p[0] * l.tx + p[1] * l.ty : p[0] + p[1] * 0.5;
        m.vertice(p[0], p[1], z, nx, ny, nz, u, l ? 0.86 + 0.14 * Math.min(1, dl / 2) : 1, color);
      }
      for (let q = 1; q + 1 < pol.length; q++) m.tri(i0, i0 + q, i0 + q + 1);
    }
  }
  // Hastiales: donde el tejado queda por encima del muro (el alero), un lienzo ciego del muro a la cubierta. Cada arista
  // se parte donde cambia el faldón que tiene encima (z es lineal a trozos a lo largo de ella).
  m.clase = CLASE.medianera;
  for (const r of anillos) {
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.05) continue;
      const nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;
      const ts = [0, 1];
      const da = lados.map((l) => d(l, a)), db = lados.map((l) => d(l, b));
      for (let x = 0; x < lados.length; x++) {
        // d_x(t) = da + (db − da)·t: cruces con dR y con cada otro lado.
        const den = db[x] - da[x];
        if (Math.abs(den) > 1e-9) {
          const tr = (dR - da[x]) / den;
          if (tr > 0 && tr < 1) ts.push(tr);
        }
        for (let y = x + 1; y < lados.length; y++) {
          const dd = (db[x] - da[x]) - (db[y] - da[y]);
          if (Math.abs(dd) < 1e-9) continue;
          const tc = (da[y] - da[x]) / dd;
          if (tc > 0 && tc < 1) ts.push(tc);
        }
      }
      ts.sort((x, y) => x - y);
      for (let k = 0; k + 1 < ts.length; k++) {
        const p: P2 = [a[0] + (b[0] - a[0]) * ts[k], a[1] + (b[1] - a[1]) * ts[k]];
        const q: P2 = [a[0] + (b[0] - a[0]) * ts[k + 1], a[1] + (b[1] - a[1]) * ts[k + 1]];
        const zp = altura(p), zq = altura(q);
        if (Math.max(zp, zq) < alero + 0.03) continue;
        const i0 = m.nv;
        const up = L * ts[k], uq = L * ts[k + 1];
        m.vertice(p[0], p[1], alero, nx, ny, 0, up, 1, colHastial);
        m.vertice(q[0], q[1], alero, nx, ny, 0, uq, 1, colHastial);
        m.vertice(q[0], q[1], zq, nx, ny, 0, uq, 1, colHastial);
        m.vertice(p[0], p[1], zp, nx, ny, 0, up, 1, colHastial);
        m.tri(i0, i0 + 1, i0 + 2);
        m.tri(i0, i0 + 2, i0 + 3);
      }
    }
  }
};

/** Prisma recto de un anillo (antihorario) de z0 a z1 con tapa. */
const prisma = (m: Malla, r: P2[], z0: number, z1: number, color: RGB, clase: number) => {
  m.clase = clase;
  const alero = m.alero;
  m.alero = z1;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.05) continue;
    m.cara([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], [0, L, L, 0], [0.8, 0.8, 1, 1], color);
  }
  const tri = triangular([r]);
  m.clase = CLASE.azotea;
  const i0 = m.nv;
  for (const q of r) m.vertice(q[0], q[1], z1, 0, 0, 1, 0, 1, escalar(color, 0.95));
  for (const [x, y, z] of tri) m.tri(i0 + x, i0 + y, i0 + z);
  m.alero = alero;
};
