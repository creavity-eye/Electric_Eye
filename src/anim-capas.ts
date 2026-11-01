// Capas animadas: entrada de una capa temática de líneas o puntos al estilo de los mapas de Johnny Harris o Caspian
// Report. El trazo se dibuja solo de su origen a su destino (trim path), la red crece de pocas piezas a muchas (por año
// de apertura, por largo, por barrido o todas a la vez), cada trazo se enciende (halo y tinta clara) mientras avanza y
// se asienta luego en su estilo normal, y los puntos (estaciones, amarres, nodos) entran con un salto y una onda.
// Módulo puro, sin navegador: lo usan src/tematicas.ts (mapa y render: la vista previa es el vídeo), el editor y las
// pruebas en Node. Todo depende solo del segundo t del proyecto: el fotograma N sale igual en la vista previa y al exportar.

export type PresetAnim = 'trazo' | 'crecimiento' | 'encendido' | 'pulso';
export type CurvaAnim = 'lineal' | 'suave' | 'entrada' | 'salida';
/** anio: por año de apertura · largo: los ejes largos primero · trazado: todo a la vez, cada trazo de origen a destino ·
 * barrido: de un lado a otro del mapa (dirección de la capa). */
export type OrdenAnim = 'anio' | 'largo' | 'trazado' | 'barrido';

export type AnimCapa = {
  preset: PresetAnim;
  /** Segundos desde que entra la capa (su `desde`) hasta que empieza la animación. */
  inicio: number;
  /** Segundos que dura la animación entera. */
  duracion: number;
  curva: CurvaAnim;
  orden: OrdenAnim;
  /** 0 = todas las piezas a la vez durante toda la animación; 1 = cada una casi de golpe, una tras otra. */
  escalonado: number;
  /** Halo y tinta clara mientras se dibuja (luego se asienta). */
  brillo: boolean;
  /** Color del encendido ('' = el de la capa aclarado). */
  colorBrillo?: string;
  /** Orden por año: años que recorre la animación (por defecto, los de los datos o los del grupo). */
  anioDesde?: number;
  anioHasta?: number;
};

export const PRESETS_ANIM: Record<PresetAnim, Omit<AnimCapa, 'preset' | 'inicio'>> = {
  trazo: {duracion: 3, curva: 'suave', orden: 'trazado', escalonado: 0, brillo: false},
  crecimiento: {duracion: 8, curva: 'lineal', orden: 'anio', escalonado: 0.9, brillo: true},
  encendido: {duracion: 4, curva: 'salida', orden: 'largo', escalonado: 0.6, brillo: true},
  pulso: {duracion: 3, curva: 'salida', orden: 'barrido', escalonado: 0.8, brillo: true},
};

export const NOMBRE_PRESET: Record<PresetAnim, {es: string; en: string}> = {
  trazo: {es: 'Trazo', en: 'Stroke'},
  crecimiento: {es: 'Crecimiento por año', en: 'Growth by year'},
  encendido: {es: 'Encendido', en: 'Ignition'},
  pulso: {es: 'Pulso de nodos', en: 'Node pulse'},
};
export const NOMBRE_CURVA: Record<CurvaAnim, {es: string; en: string}> = {
  lineal: {es: 'Lineal', en: 'Linear'}, suave: {es: 'Suave', en: 'Smooth'},
  entrada: {es: 'Acelera', en: 'Speeds up'}, salida: {es: 'Frena', en: 'Slows down'},
};
export const NOMBRE_ORDEN: Record<OrdenAnim, {es: string; en: string}> = {
  anio: {es: 'Por año de apertura', en: 'By opening year'}, largo: {es: 'Por largo (ejes primero)', en: 'By length (trunks first)'},
  trazado: {es: 'A lo largo del trazado', en: 'Along the path'}, barrido: {es: 'Barrido geográfico', en: 'Geographic sweep'},
};

const PRESETS = Object.keys(PRESETS_ANIM) as PresetAnim[];
const CURVAS = Object.keys(NOMBRE_CURVA) as CurvaAnim[];
const ORDENES = Object.keys(NOMBRE_ORDEN) as OrdenAnim[];
const num = (x: unknown, def: number) => (typeof x === 'number' && Number.isFinite(x) ? x : def);

/** Animación completa a partir de un preset y los campos que se den (proyecto guardado, MCP, editor). null = sin animación. */
export const normalizarAnim = (a: unknown): AnimCapa | null => {
  if (!a || typeof a !== 'object') return null;
  const x = a as Partial<AnimCapa>;
  const preset = PRESETS.includes(x.preset as PresetAnim) ? x.preset as PresetAnim : 'trazo';
  const base = PRESETS_ANIM[preset];
  const r: AnimCapa = {
    preset,
    inicio: Math.max(0, num(x.inicio, 0)),
    duracion: Math.max(0.1, num(x.duracion, base.duracion)),
    curva: CURVAS.includes(x.curva as CurvaAnim) ? x.curva as CurvaAnim : base.curva,
    orden: ORDENES.includes(x.orden as OrdenAnim) ? x.orden as OrdenAnim : base.orden,
    escalonado: Math.min(1, Math.max(0, num(x.escalonado, base.escalonado))),
    brillo: typeof x.brillo === 'boolean' ? x.brillo : base.brillo,
  };
  if (typeof x.colorBrillo === 'string' && /^#[0-9a-f]{6}$/i.test(x.colorBrillo)) r.colorBrillo = x.colorBrillo;
  if (Number.isFinite(x.anioDesde)) r.anioDesde = Math.round(x.anioDesde!);
  if (Number.isFinite(x.anioHasta)) r.anioHasta = Math.round(x.anioHasta!);
  return r;
};

export const curvar = (x: number, c: CurvaAnim) => {
  const v = Math.min(1, Math.max(0, x));
  if (c === 'lineal') return v;
  if (c === 'entrada') return v * v * v;
  if (c === 'salida') return 1 - Math.pow(1 - v, 3);
  return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
};

/** Progreso global (0–1, ya curvado) en el segundo t de una capa que entra en `desde`. */
export const progresoGlobal = (a: AnimCapa, desde: number, t: number) => curvar((t - desde - a.inicio) / a.duracion, a.curva);

/** Ventana de cada pieza (fracción del total que tarda en dibujarse). */
export const ventanaDe = (a: Pick<AnimCapa, 'escalonado'>) => Math.max(0.03, 1 - a.escalonado);

/** Entrada [a0, a1] de una pieza con puesto r (0 = primera, 1 = última). */
export const tramoPieza = (r: number, w: number): [number, number] => {
  const a0 = Math.min(1, Math.max(0, r)) * (1 - w);
  return [+a0.toFixed(5), +(a0 + w).toFixed(5)];
};

/** Progreso de una pieza (0–1) con el progreso global P. */
export const progresoPieza = (P: number, a0: number, a1: number) => (P >= a1 ? 1 : P <= a0 ? 0 : (P - a0) / Math.max(1e-6, a1 - a0));

/** Encendido que le queda a una pieza ya dibujada (1 al acabar, 0 tras `cola` de progreso). */
export const brilloPieza = (P: number, a1: number, cola: number) => (P < a1 ? 1 : Math.max(0, 1 - (P - a1) / Math.max(1e-6, cola)));

/** Salto de un punto al aparecer: 0 → 1,25 → 1 (rebase), con su progreso. */
export const saltoPunto = (pf: number) => (pf <= 0 ? 0 : pf >= 1 ? 1 : pf < 0.6 ? (pf / 0.6) * 1.25 : 1.25 - ((pf - 0.6) / 0.4) * 0.25);

/** Año que «enseña» la animación por años en el progreso P (la pieza del año Y acaba de dibujarse cuando sale Y). */
export const anioAnim = (P: number, w: number, y0: number, y1: number) =>
  Math.round(y0 + (y1 - y0) * Math.min(1, Math.max(0, (P - w) / Math.max(1e-6, 1 - w))));

/**
 * Puestos (0–1) de las piezas según el orden. `anios`: año de cada pieza (NaN si no tiene); `largos`: km (o valor en
 * puntos); `barrido`: proyección sobre la dirección de la capa (0–1).
 */
export const puestos = (a: AnimCapa, anios: number[], largos: number[], barrido: number[]): {r: number[]; y0: number; y1: number} => {
  const n = largos.length;
  const validos = anios.filter(Number.isFinite);
  const y0 = a.anioDesde ?? (validos.length ? Math.min(...validos) : 0);
  const y1 = a.anioHasta ?? (validos.length ? Math.max(...validos) : 1);
  if (a.orden === 'anio' && validos.length) {
    return {r: anios.map((y) => (Number.isFinite(y) && y1 > y0 ? Math.min(1, Math.max(0, (y - y0) / (y1 - y0))) : 0)), y0, y1};
  }
  if (a.orden === 'largo') {
    const ord = [...Array(n).keys()].sort((i, j) => largos[j] - largos[i] || i - j);
    const r = new Array<number>(n);
    ord.forEach((i, k) => (r[i] = n > 1 ? k / (n - 1) : 0));
    return {r, y0, y1};
  }
  if (a.orden === 'barrido') return {r: barrido.map((k) => Math.min(1, Math.max(0, k))), y0, y1};
  return {r: new Array<number>(n).fill(0), y0, y1};
};

/** Progreso en que una pieza retirada en el año `fin` deja de verse (el año que enseña la animación llega a `fin`). */
export const pRetiro = (fin: number, w: number, y0: number, y1: number) =>
  y1 > y0 ? w + (1 - w) * (fin - y0) / (y1 - y0) : Infinity;
