// Estilo «videojuego», fase 1 (docs/ROADMAP.md, H): mapa de estrategia en tiempo real con las piezas 3D bajo luz de
// juego. Aquí, la cámara de estrategia; sin dependencias para que la prueba (scripts/prueba-videojuego.mjs) la cargue
// tal cual con node. Mapa: src/estilos.ts (paleta, rampa y relieve 'videojuego'); piezas: src/modelos3d.ts (ACABADOS_3D).

/** Inclinación de la cámara de estrategia (vista de juego de estrategia en tiempo real, entre cenital e isométrica). */
export const INCLINACION_VIDEOJUEGO = 52;
/** Por debajo de esta inclinación una toma se considera «en planta» y pasa a la de estrategia. */
export const INCLINACION_MIN_VIDEOJUEGO = 35;
/** Rumbo de la cámara de estrategia cuando la toma va al norte: ligera diagonal, como en los RTS. */
export const RUMBO_VIDEOJUEGO = -20;

type Toma = {inclinacion?: number; rumbo?: number; seguir?: unknown};

/**
 * Cámara de estrategia: las tomas en planta (o casi) pasan a 52° con rumbo en diagonal; las que ya van inclinadas
 * (35° o más) o siguen a un vehículo se dejan como están (el autor las eligió). Devuelve tomas nuevas.
 */
export const camaraEstrategia = <T extends Toma>(tomas: T[]): T[] => tomas.map((k) => {
  if (k.seguir || (k.inclinacion ?? 0) >= INCLINACION_MIN_VIDEOJUEGO) return {...k};
  return {...k, inclinacion: INCLINACION_VIDEOJUEGO, rumbo: Math.abs(k.rumbo ?? 0) < 1 ? RUMBO_VIDEOJUEGO : k.rumbo};
});

/**
 * Barra de vida de juego con valor real (H fase 2, sexta tanda): relleno de cada uno de los cinco segmentos (0..1; el
 * último encendido puede ir a medias) y color por tramo, verde > 60 %, ámbar > 30 %, rojo por debajo.
 */
export const segmentosVida = (vida = 1) => {
  const v = Math.max(0, Math.min(1, Number.isFinite(vida) ? vida : 1));
  return Array.from({length: 5}, (_, k) => Math.max(0, Math.min(1, v * 5 - k)));
};
export const colorVida = (vida = 1) => (vida > 0.6 ? '#58F27A' : vida > 0.3 ? '#FFC23A' : '#FF4B3A');

/**
 * Materiales de juego por pieza (H fase 2, séptima tanda): sombreado escalonado suave (cel) y contorno de silueta
 * invertida en carros, aviones y buques. CEL_PASOS bandas de luz por unidad de luminancia directa, con un fundido de
 * CEL_BLANDO entre bandas (no la escalera dura de dibujo animado); el contorno crece CONTORNO_GROSOR (fracción del largo
 * de la pieza) a lo largo de las normales y se pinta en CONTORNO_COLOR. El shader de src/modelos3d.ts repite esta cuenta.
 */
export const CEL_PASOS = 3;
export const CEL_BLANDO = 0.18;
export const CONTORNO_GROSOR = 0.016;
export const CONTORNO_COLOR = '#0B0F14';
const suave = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Luminancia escalonada: misma cuenta que el shader (bandas de 1/CEL_PASOS con borde fundido). */
export const escalonCel = (l: number, pasos = CEL_PASOS, blando = CEL_BLANDO) => {
  const f = Math.max(0, l) * pasos;
  return (Math.floor(f) + suave(0.5 - blando, 0.5 + blando, f - Math.floor(f))) / pasos;
};
/** Qué piezas llevan materiales de juego: por ahora carros, aviones y buques (el resto, igual que en estudio). */
export type ClaseJuego = 'carro' | 'ruedas' | 'avion' | 'dron' | 'helicoptero' | 'buque' | null;
export const CLASES_JUEGO: ReadonlyArray<Exclude<ClaseJuego, null>> = ['carro', 'ruedas', 'avion', 'dron', 'helicoptero', 'buque'];

/**
 * Decorado de batalla (H fase 2, octava tanda): árboles y casas low-poly instanciados sobre el relieve, solo con el estilo
 * videojuego y a escala de batalla (zoom ≥ ZOOM_DECORADO). Rejilla anclada al mundo (no «nada» al mover la cámara) de
 * CELDA_DECORADO_PX píxeles; un ruido grueso por manchas decide bosque, pueblo o campo abierto. Nunca más de
 * MAX_DECORADO piezas (si la vista pide más, la rejilla se ensancha ×2); ninguna a menos de HUECO_DECORADO_PX de una
 * unidad o un rótulo, ni en el agua (cota ≤ 1 m). La capa (src/decorado.ts) solo pinta lo que esta función siembra.
 */
export const ZOOM_DECORADO = 9;
export const MAX_DECORADO = 1600;
export const CELDA_DECORADO_PX = 22;
export const HUECO_DECORADO_PX = 46;
export type PiezaDecorado = {lng: number; lat: number; tipo: 'pino' | 'copa' | 'casa'; escala: number; giro: number};
const hash = (a: number, b: number, s: number) => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Ruido de valor suave (0..1) en coordenadas de celda gruesa: manchas de bosque y pueblos. */
const manchas = (x: number, y: number, s: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
};
/** Ruido fractal (3 octavas de `manchas`, 0..1): bordes de mancha irregulares, no círculos repetidos. */
export const fractal = (x: number, y: number, s: number) =>
  (manchas(x, y, s) * 4 + manchas(x * 2.03 + 17.1, y * 2.03 - 5.3, s + 1) * 2 + manchas(x * 4.11 - 9.7, y * 4.11 + 3.1, s + 2)) / 7;
/** Mercator normalizado (0..1) para medir en píxeles de mundo. */
const merc = (lng: number, lat: number) => {
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return [(lng + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
};
const lngLat = (x: number, y: number) => [x * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI];

/**
 * Cobertura real del suelo (décima tanda): núcleos urbanos (Natural Earth urban areas, `areas-urbanas.geojson`) y bosque
 * (rejilla de cobertura, `bosques.geojson`, nivel 0,4 o 0,7), los dos ya en public/data/tematicas. Índice de cajas en
 * celdas de 1° para consultar un punto rápido; `coberturaEn` devuelve si es urbano y el nivel de bosque (0 si no hay).
 */
type Anillos = number[][][];
type PoliCobertura = {caja: [number, number, number, number]; anillos: Anillos; valor: number};
export type IndiceCobertura = {urbano: Map<string, PoliCobertura[]>; bosque: Map<string, PoliCobertura[]>};
/** `densidad` (0-1): llenado de casas del núcleo urbano según su tamaño (km2); un pueblo pequeño sale ralo. */
export type Cobertura = {urbano: boolean; bosque: number; densidad?: number};
/** Densidad de casas de un núcleo urbano por su área (km2 de areas-urbanas.geojson): 10 km² → 0,25; 100 → 0,55; ≥ 450 → 0,9. */
export const densidadUrbana = (km2: unknown) => {
  const a = typeof km2 === 'number' && km2 > 0 ? km2 : 20;
  return Math.max(0.2, Math.min(0.9, 0.25 + 0.3 * Math.log10(a / 10)));
};
type Geo = {features: Array<{geometry: {type: string; coordinates: unknown} | null; properties?: Record<string, unknown> | null}>};
const indexar = (geo: Geo | null | undefined, valor: (p: Record<string, unknown>) => number) => {
  const idx = new Map<string, PoliCobertura[]>();
  for (const f of geo?.features ?? []) {
    const g = f.geometry;
    if (!g) continue;
    const polis = (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) as Anillos[];
    const v = valor(f.properties ?? {});
    for (const anillos of polis) {
      if (!anillos?.[0]?.length) continue;
      let o = 180, s = 90, e = -180, n = -90;
      for (const [x, y] of anillos[0]) { o = Math.min(o, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
      const p: PoliCobertura = {caja: [o, s, e, n], anillos, valor: v};
      for (let i = Math.floor(o); i <= Math.floor(e); i++) for (let j = Math.floor(s); j <= Math.floor(n); j++) {
        const k = `${i},${j}`;
        (idx.get(k) ?? idx.set(k, []).get(k)!).push(p);
      }
    }
  }
  return idx;
};
export const indiceCobertura = (urbano: Geo | null | undefined, bosque: Geo | null | undefined): IndiceCobertura => ({
  urbano: indexar(urbano, (p) => densidadUrbana(p.km2)),
  bosque: indexar(bosque, (p) => (typeof p.nivel === 'number' ? p.nivel : 0.4)),
});
const enAnillo = (r: number[][], x: number, y: number) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
/** Dentro del anillo exterior y fuera de los huecos. */
const dentro = (anillos: Anillos, x: number, y: number) =>
  enAnillo(anillos[0], x, y) && !anillos.slice(1).some((r) => enAnillo(r, x, y));
const maxEn = (idx: Map<string, PoliCobertura[]>, lng: number, lat: number) => {
  let v = 0;
  for (const p of idx.get(`${Math.floor(lng)},${Math.floor(lat)}`) ?? []) {
    const [o, s, e, n] = p.caja;
    if (p.valor > v && lng >= o && lng <= e && lat >= s && lat <= n && dentro(p.anillos, lng, lat)) v = p.valor;
  }
  return v;
};
export const coberturaEn = (idx: IndiceCobertura, lng: number, lat: number): Cobertura => {
  const u = maxEn(idx.urbano, lng, lat);
  return {urbano: u > 0, bosque: maxEn(idx.bosque, lng, lat), densidad: u};
};

export const sembrarDecorado = (vista: {oeste: number; sur: number; este: number; norte: number; zoom: number},
  apartar: ReadonlyArray<readonly [number, number]> = [], cota?: (lng: number, lat: number) => number | null,
  cobertura?: (lng: number, lat: number) => Cobertura): PiezaDecorado[] => {
  if (!(vista.zoom >= ZOOM_DECORADO)) return [];
  const mundo = 512 * Math.pow(2, vista.zoom);
  const [x0, y0] = merc(vista.oeste, vista.norte), [x1, y1] = merc(vista.este, vista.sur);
  // Celda en potencia de 2 de píxeles de mundo a zoom entero: estable entre fotogramas del mismo plano.
  let nivel = Math.floor(vista.zoom);
  let celda = (CELDA_DECORADO_PX * Math.pow(2, vista.zoom - nivel)) / mundo;
  while (((x1 - x0) / celda) * ((y1 - y0) / celda) > MAX_DECORADO * 2.5 && nivel > 0) { celda *= 2; nivel--; }
  const hueco = HUECO_DECORADO_PX / mundo;
  const ap = apartar.map(([lng, lat]) => merc(lng, lat));
  const out: PiezaDecorado[] = [];
  for (let j = Math.floor(y0 / celda); j <= Math.ceil(y1 / celda) && out.length < MAX_DECORADO; j++) {
    for (let i = Math.floor(x0 / celda); i <= Math.ceil(x1 / celda) && out.length < MAX_DECORADO; i++) {
      // Pueblos: ruido fractal con el dominio desplazado (jitter de baja frecuencia) para que no salgan en manchas
      // redondas a intervalos regulares; el umbral se ajusta a la menor varianza del fractal.
      const wx = (manchas(i / 13, j / 13, 41) - 0.5) * 3.2, wy = (manchas(i / 13, j / 13, 43) - 0.5) * 3.2;
      const bosque = fractal(i / 9, j / 9, 11), pueblo = fractal(i / 7 + wx, j / 5.5 + wy, 23);
      const arbol = hash(i, j, 3) < 0.55 ? 'pino' : 'copa';
      let tipo: PiezaDecorado['tipo'] | null, dens: number;
      const x = (i + 0.15 + 0.7 * hash(i, j, 7)) * celda, y = (j + 0.15 + 0.7 * hash(i, j, 9)) * celda;
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      if (cobertura) {
        // Cobertura real: casas solo en núcleos urbanos; árboles donde hay bosque (más densos en bosque denso) y, en
        // campo abierto, solo algún soto disperso donde el ruido es alto (sin casas sueltas salpicando el campo).
        const [lng, lat] = lngLat(x, y), cb = cobertura(lng, lat);
        if (cb.urbano) {
          // Los polígonos de Natural Earth son gruesos (engloban campo entre barrios): el ruido de pueblos abre claros.
          tipo = 'casa'; dens = (cb.densidad ?? 0.9) * Math.max(0.12, Math.min(1, (pueblo - 0.4) / 0.25));
        }
        else if (cb.bosque > 0) { tipo = arbol; dens = 0.25 + cb.bosque * 0.85 + (bosque - 0.5) * 0.6; }
        else { tipo = bosque > 0.64 ? arbol : null; dens = 0.3; }
      } else {
        tipo = pueblo > 0.63 ? 'casa' : bosque > 0.52 ? arbol : null;
        // Densidad: bosque espeso en el centro de la mancha; pueblo, casi lleno; algún árbol suelto se pierde.
        dens = tipo === 'casa' ? 0.85 : 0.35 + (bosque - 0.52) * 2.8;
      }
      if (!tipo || hash(i, j, 5) > dens) continue;
      if (ap.some(([ax, ay]) => Math.hypot(ax - x, ay - y) < hueco)) continue;
      const [lng, lat] = lngLat(x, y);
      if (cota && !((cota(lng, lat) ?? 0) > 1)) continue;
      out.push({lng, lat, tipo, escala: 0.8 + 0.45 * hash(i, j, 13), giro: hash(i, j, 17) * Math.PI * 2});
    }
  }
  return out;
};

/** Normales suavizadas por posición para la copia de contorno (décima tanda; las usa src/modelos3d.ts). */
export const normalesSuavizadas = (pos: ArrayLike<number>, nor: ArrayLike<number>, n: number) => {
  const suma = new Map<string, [number, number, number]>(), claves: string[] = [];
  const q = (v: number) => Math.round(v * 1e4);
  for (let v = 0; v < n; v++) {
    const k = `${q(pos[v * 3])},${q(pos[v * 3 + 1])},${q(pos[v * 3 + 2])}`;
    claves.push(k);
    const a = suma.get(k) ?? suma.set(k, [0, 0, 0]).get(k)!;
    a[0] += nor[v * 3]; a[1] += nor[v * 3 + 1]; a[2] += nor[v * 3 + 2];
  }
  const out = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    const [x, y, z] = suma.get(claves[v])!, l = Math.hypot(x, y, z);
    // Vértices cuyas normales se anulan (láminas de doble cara): se queda la normal dura.
    if (l < 1e-4) { out[v * 3] = nor[v * 3]; out[v * 3 + 1] = nor[v * 3 + 1]; out[v * 3 + 2] = nor[v * 3 + 2]; }
    else { out[v * 3] = x / l; out[v * 3 + 1] = y / l; out[v * 3 + 2] = z / l; }
  }
  return out;
};
