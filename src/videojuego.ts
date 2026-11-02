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

/**
 * Texturas de juego por clase (H, tanda PBR): mapa procedural, tileable y determinista de TEXTURA_JUEGO_N² texeles RGBA
 * (sin descargar texturas de terceros). R = rugosidad (128 = sin cambio; el shader la lleva a ×0,7…×1,3), G = suciedad
 * (polvo y barro abajo en los de tierra, sal y óxido a chorretones en los buques), B = ruido de desgaste para los bordes
 * gastados, A = altura para el relieve (128 = plano; abolladuras suaves de baja frecuencia y filas de remaches, que el
 * shader convierte en normales por derivadas de pantalla). Se genera una vez por clase y se comparte entre todas las piezas de esa clase (src/modelos3d.ts).
 */
export const TEXTURA_JUEGO_N = 128;
type ParamTextura = {semilla: number; suciedad: number; estira: number; rugosidad: number; abolladuras: number; remaches: number};
export const PARAM_TEXTURA: Record<Exclude<ClaseJuego, null>, ParamTextura> = {
  carro: {semilla: 31, suciedad: 0.85, estira: 1, rugosidad: 0.9, abolladuras: 0.5, remaches: 0.5},
  ruedas: {semilla: 37, suciedad: 0.7, estira: 1, rugosidad: 0.8, abolladuras: 0.4, remaches: 0.4},
  avion: {semilla: 41, suciedad: 0.3, estira: 2.5, rugosidad: 0.5, abolladuras: 0.15, remaches: 0.6},
  dron: {semilla: 43, suciedad: 0.35, estira: 1, rugosidad: 0.5, abolladuras: 0.15, remaches: 0.45},
  helicoptero: {semilla: 47, suciedad: 0.5, estira: 1.5, rugosidad: 0.7, abolladuras: 0.25, remaches: 0.5},
  buque: {semilla: 53, suciedad: 0.65, estira: 4, rugosidad: 0.8, abolladuras: 0.35, remaches: 0.35},
};
/** Ruido de valor periódico (periodo p celdas): tileable en los dos ejes. */
const ruidoPer = (x: number, y: number, px: number, py: number, s: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const mx = (k: number) => ((k % px) + px) % px, my = (k: number) => ((k % py) + py) % py;
  const a = hash(mx(xi), my(yi), s), b = hash(mx(xi + 1), my(yi), s), c = hash(mx(xi), my(yi + 1), s), d = hash(mx(xi + 1), my(yi + 1), s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
};
const fbmPer = (u: number, v: number, base: number, s: number, ex = 1) => {
  let t = 0, w = 0, amp = 1;
  for (let o = 0, p = base; o < 4; o++, p *= 2, amp *= 0.5) { t += ruidoPer(u * p * ex, v * p, p * ex, p, s + o) * amp; w += amp; }
  return t / w;
};
export const texturaJuego = (clase: Exclude<ClaseJuego, null>, n = TEXTURA_JUEGO_N) => {
  const P = PARAM_TEXTURA[clase], d = new Uint8Array(n * n * 4), rugs = new Float32Array(n * n);
  // Rugosidad centrada en su media: la textura varía la del material, no la sube ni la baja en conjunto.
  let rm = 0;
  for (let k = 0; k < n * n; k++) rm += (rugs[k] = fbmPer((k % n) / n, Math.floor(k / n) / n, 4, P.semilla));
  rm /= n * n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n;
    const rug = rugs[y * n + x] - rm + 0.5;
    // Suciedad: manchas grandes; en buques y aviones, estiradas en vertical (chorretones de sal, óxido o aceite):
    // más celdas en u que en v, siempre un número entero para que siga siendo tileable.
    const est = Math.max(1, Math.round(P.estira));
    const suc = fbmPer(u, v, 3, P.semilla + 10, est) * 0.7 + fbmPer(u, v, 16, P.semilla + 20) * 0.3;
    const sucio = Math.max(0, Math.min(1, (suc - (1 - P.suciedad) * 0.6) * 1.8));
    const des = fbmPer(u, v, 8, P.semilla + 30);
    // Relieve: abolladuras (ruido de 2 celdas, suave) y remaches (cuadrícula de REMACHES_N por mosaico, una fila de cada
    // cuatro: costuras de chapa). Los remaches miden ~2 texeles de radio; el shader los apaga en piezas pequeñas.
    const abo = (fbmPer(u, v, 2, P.semilla + 40) - 0.5) * 2;
    const cx = u * REMACHES_N, cy = v * REMACHES_N, fy = Math.floor(cy);
    const dr = Math.hypot(cx - Math.floor(cx) - 0.5, cy - fy - 0.5) * (n / REMACHES_N);
    const rem = fy % 4 === 0 ? Math.max(0, Math.min(1, (2.2 - dr) / 1.4)) : 0;
    const alt = 0.5 + abo * 0.35 * P.abolladuras + rem * rem * (3 - 2 * rem) * 0.45 * P.remaches;
    const i = (y * n + x) * 4;
    d[i] = Math.round(Math.max(0, Math.min(1, 0.5 + (rug - 0.5) * 2 * P.rugosidad)) * 255);
    d[i + 1] = Math.round(sucio * 255);
    d[i + 2] = Math.round(des * 255);
    d[i + 3] = Math.round(Math.max(0, Math.min(1, alt)) * 255);
  }
  return d;
};
const REMACHES_N = 16;
/**
 * Nitidez del detalle de juego según el tamaño en pantalla (tanda PBR 2): px = píxeles que ocupa un mosaico de la
 * textura. Por debajo de NITIDEZ_JUEGO.desde el detalle (suciedad, desgaste, variación de rugosidad y relieve) se apaga
 * del todo (una pieza lejana sale de color liso con un velo uniforme de suciedad, no como camuflaje); por encima de
 * NITIDEZ_JUEGO.hasta, entero. El shader (src/modelos3d.ts, materialCel) hace lo mismo con fwidth de las coordenadas.
 */
export const NITIDEZ_JUEGO = {desde: 14, hasta: 56};
export const nitidezJuego = (px: number) => {
  const t = Math.max(0, Math.min(1, (px - NITIDEZ_JUEGO.desde) / (NITIDEZ_JUEGO.hasta - NITIDEZ_JUEGO.desde)));
  return t * t * (3 - 2 * t);
};
/**
 * Bordes gastados (tanda PBR): por vértice, cuánto se aparta la normal dura de la media del punto (normalesSuavizadas):
 * 0 en superficies lisas, ~0,4 en una arista de 90° (sube con el ángulo), recortado a 0..1 con ganancia ×2. El shader lo
 * cruza con el ruido de desgaste para aclarar solo parte de las aristas (pintura saltada), no toda la silueta.
 */
export const bordesJuego = (pos: ArrayLike<number>, nor: ArrayLike<number>, n: number) => {
  const sv = normalesSuavizadas(pos, nor, n), b = new Float32Array(n);
  for (let v = 0; v < n; v++) {
    const l = Math.hypot(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]) || 1;
    const d = (nor[v * 3] * sv[v * 3] + nor[v * 3 + 1] * sv[v * 3 + 1] + nor[v * 3 + 2] * sv[v * 3 + 2]) / l;
    b[v] = Math.max(0, Math.min(1, (1 - d) * 2));
  }
  return b;
};

/**
 * Posiciones de una malla en coordenadas de la pieza (tanda final): `m` es la matriz 4×4 (column-major, como
 * THREE.Matrix4.elements) de la malla a la raíz del modelo. El triplanar y la altura de la suciedad leen este atributo
 * (`posJuego`): la escala de la textura ya no depende de la malla que estrena cada material, y todas las partes de la
 * pieza comparten la misma rejilla de mosaicos y la misma cota.
 */
export const posicionesPieza = (pos: ArrayLike<number>, n: number, m: ArrayLike<number>) => {
  const o = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    o[v * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
    o[v * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    o[v * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  }
  return o;
};
/**
 * Suciedad según la altura real dentro de la pieza (tanda final): h = 0 en la cota más baja de la pieza, 1 en la más
 * alta. Abajo (orugas, faldones, línea de flotación) la suciedad entera; arriba (torre, superestructura), a
 * SUCIEDAD_ALTURA.arriba. El shader (materialCel) hace lo mismo y lo multiplica por el término de orientación.
 */
export const SUCIEDAD_ALTURA = {arriba: 0.3, hasta: 0.65};
export const suciedadAltura = (h: number) => {
  const t = Math.max(0, Math.min(1, h / SUCIEDAD_ALTURA.hasta));
  const s = t * t * (3 - 2 * t);
  return 1 + (SUCIEDAD_ALTURA.arriba - 1) * s;
};

// ══ Multitudes de época (modo videojuego, puntos 3 y 4 de docs/noche/tareas/modo-videojuego.md) ══════════════════
// Cada formación de época (falange, cohorte, arqueros, caballería…) lleva detrás su masa de hombres: cientos de figuras
// low-poly instanciadas (src/multitud.ts) con el mismo paso real entre hombres que su pieza. La pieza del catálogo es la
// primera fila, de detalle; la multitud, el resto de la unidad. Aquí, sin dependencias, qué se siembra y cómo se mueve.

/** Tope de figuras de multitud en pantalla (todas las formaciones juntas): presupuesto medido en la hoja de multitudes. */
export const MAX_MULTITUD = 2400;
/** Tope por formación (si hay pocas formaciones, cada una no pasa de aquí). */
export const MAX_POR_FORMACION = 260;
export type KitMultitud = 'lanza' | 'arco' | 'fusil' | 'jinete';

/** Equipo de la multitud según la pieza de época (null: no lleva multitud — carros, elefantes, máquinas, buques…). */
export const kitMultitud = (clave: string, tipo: string | undefined): KitMultitud | null => {
  if (tipo === 'caballeria') return /carro|elefante/.test(clave) ? null : 'jinete';
  if (tipo !== 'infanteria') return null;
  if (/arquer|ballester/.test(clave)) return 'arco';
  if (/mosquet|napoleon|de-linea|fusil/.test(clave)) return 'fusil';
  return 'lanza';
};

/** Paso real entre hombres [lateral, fondo] en metros por equipo (orden cerrado de infantería; caballería en línea). */
export const PASO_MULTITUD: Record<KitMultitud, [number, number]> = {lanza: [0.9, 1.0], arco: [1.2, 1.4], fusil: [0.6, 1.0], jinete: [1.6, 3.2]};

/** Filas de fondo máximas por equipo. */
export const FONDO_MULTITUD: Record<KitMultitud, number> = {lanza: 8, arco: 6, fusil: 4, jinete: 4};

export type PlanMultitud = {x: number; y: number; fase: number}[];

/**
 * Plan de la multitud de una formación, en unidades de la pieza (largo de la pieza = 1 en y, frente hacia +y, centro en
 * el origen): un bloque detrás de la pieza (su primera fila) con el paso real del equipo. `largoM` es el largo real de
 * la pieza en metros (metros[0]); `cupo`, figuras disponibles. Determinista (semilla por formación), sin azar global.
 */
export const planMultitud = (kit: KitMultitud, largoM: number, anchoM: number, cupo: number, semilla = 1): PlanMultitud => {
  const [px, py] = PASO_MULTITUD[kit];
  const u = 1 / Math.max(0.1, largoM); // unidades de pieza por metro
  const n = Math.max(0, Math.min(MAX_POR_FORMACION, Math.floor(cupo)));
  if (!n) return [];
  // Frente algo más ancho que la pieza (la unidad real era más ancha que su fragmento); el fondo, lo que salga.
  // Frente un 30 % más ancho que la pieza y fondo real de la época (8 filas de falange, 4 de mosqueteros y de
  // caballería): bloques separados que no se funden con la formación vecina (hoja de Azincourt, revisión de diseño).
  const frente = Math.max(4, Math.round((anchoM * 1.3) / px));
  const fondo = Math.min(FONDO_MULTITUD[kit], Math.ceil(n / frente));
  let s = (semilla * 9301 + 49297) % 233280;
  const azar = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const r: PlanMultitud = [];
  for (let f = 0; f < fondo; f++) {
    for (let c = 0; c < frente && r.length < Math.min(n, frente * fondo); c++) {
      const x = (c - (frente - 1) / 2) * px + (azar() - 0.5) * 0.12 * px;
      const y = -(largoM / 2 + py * 0.6 + f * py) + (azar() - 0.5) * 0.12 * py;
      r.push({x: x * u, y: y * u, fase: azar() * Math.PI * 2});
    }
  }
  return r;
};

/** Reparte el presupuesto MAX_MULTITUD entre n formaciones (igual para todas, con su tope). */
export const cupoMultitud = (formaciones: number) => (formaciones > 0 ? Math.min(MAX_POR_FORMACION, Math.floor(MAX_MULTITUD / formaciones)) : 0);

export type EstadoMultitud = 'quieta' | 'marcha' | 'carga';
/** Estado de la masa: quieta (velocidad 0), marcha, o carga si se mueve y tiene un enemigo a menos de 3 largos de pieza. */
export const estadoMultitud = (velocidad = 0, enemigoLargos = Infinity): EstadoMultitud =>
  velocidad < 0.05 ? 'quieta' : enemigoLargos < 3 ? 'carga' : 'marcha';

/** Ritmo por estado: pasos por segundo, alza del paso (m), inclinación adelante (rad) y desorden extra (m). */
export const RITMO_MULTITUD: Record<EstadoMultitud, {hz: number; alza: number; inclina: number; desorden: number}> = {
  quieta: {hz: 0.35, alza: 0.015, inclina: 0, desorden: 0},
  marcha: {hz: 1.8, alza: 0.06, inclina: 0.06, desorden: 0.05},
  carga: {hz: 3.0, alza: 0.12, inclina: 0.22, desorden: 0.25},
};

/** Pose de una figura en el instante t: alza (m), balanceo lateral (rad) e inclinación (rad). Quieta: respira. */
export const poseMultitud = (t: number, estado: EstadoMultitud, fase: number, jinete = false) => {
  const r = RITMO_MULTITUD[estado];
  const hz = r.hz * (jinete && estado !== 'quieta' ? 0.8 : 1);
  const a = t * hz * Math.PI * 2 + fase;
  return {alza: Math.abs(Math.sin(a)) * r.alza * (jinete ? 2 : 1), balanceo: Math.sin(a) * (estado === 'quieta' ? 0.015 : 0.05),
    inclina: r.inclina, desorden: r.desorden};
};

/** Arco de una flecha: u de 0 (sale) a 1 (cae); distancia d y flecha (alto máximo) h en las mismas unidades. Devuelve
 * avance, altura y ángulo de la tangente (rad, positivo hacia arriba). Parábola: alto máximo a mitad de camino. */
export const arcoFlecha = (u: number, d: number, h: number) => {
  const v = Math.max(0, Math.min(1, u));
  return {avance: v * d, alto: 4 * h * v * (1 - v), angulo: Math.atan2(4 * h * (1 - 2 * v), d || 1e-9)};
};

/** Voleas de arqueros: cada PERIODO_VOLEA s sale una; la flecha vuela VUELO_FLECHA s. Fase u de la flecha k (o null). */
export const PERIODO_VOLEA = 2.6;
export const VUELO_FLECHA = 1.5;
export const FLECHAS_VOLEA = 36;
export const faseFlecha = (t: number, k: number, desde = 0) => {
  const edad = t - desde - (k % 7) * 0.04; // la volea no sale de golpe: siete tandas en 0,3 s
  if (edad < 0) return null;
  const u = (edad % PERIODO_VOLEA) / VUELO_FLECHA;
  return u <= 1 ? u : null;
};

/** Polvo: bocanadas tras la última fila de una masa en marcha o carga (nada si está quieta). Vida en s, por bocanada. */
export const VIDA_POLVO = 1.4;
export const POLVO_POR_FORMACION: Record<EstadoMultitud, number> = {quieta: 0, marcha: 10, carga: 20};
/** Radio de una bocanada de polvo en largos de pieza (no en metros: a escala de batalla una nube de 5 m es un píxel).
 * Crece con la edad y se encoge al final (se deshace); en carga, algo mayor. Sutil: ≤ 0,3 largos. */
export const radioPolvo = (edad: number, carga = false) => (0.08 + 0.2 * edad) * (1 - edad * edad) * (carga ? 1.3 : 1);

/** Humo de pólvora (fusilería de línea): una descarga cada PERIODO_FUEGO s por formación de fusiles con enemigo a tiro;
 * cada bocanada vive VIDA_HUMO s delante de la primera fila. Edad (0..1) de la bocanada k, o null si no hay humo. */
export const PERIODO_FUEGO = 3.2;
export const VIDA_HUMO = 2.4;
export const HUMO_POR_DESCARGA = 9;
export const edadHumo = (t: number, k: number) => {
  const e = (t - (k % 5) * 0.06) % PERIODO_FUEGO; // la descarga corre por la fila en 0,25 s
  return e >= 0 && e <= VIDA_HUMO ? e / VIDA_HUMO : null;
};
/** Artillería de época (cañones, obuses, bombardas): echa humo por la boca al disparar. */
export const esArtilleria = (clave: string) => /canon|cañon|obus|bombarda|culebrina|mortero-de-epoca/.test(clave);
/** Disparo de artillería: cada PERIODO_CANON s (desfasado por pieza); edad 0..1 de la bocanada k o null. */
export const PERIODO_CANON = 4.2;
export const edadHumoCanon = (t: number, k: number, semilla = 0) => {
  const e = (((t + semilla * 1.37 - k * 0.08) % PERIODO_CANON) + PERIODO_CANON) % PERIODO_CANON;
  return e <= VIDA_HUMO ? e / VIDA_HUMO : null;
};
/** Radio de la bocanada de humo en largos de pieza: brota deprisa, se ensancha y se queda (blanco grisáceo). */
export const radioHumo = (edad: number) => 0.025 + 0.08 * Math.sqrt(edad);
/** Edad (0..1) de la bocanada k de n en el instante t: escalonadas para que siempre haya alguna naciendo. */
export const edadPolvo = (t: number, k: number, n: number) => (((t / VIDA_POLVO) + k / Math.max(1, n)) % 1 + 1) % 1;

/** Cámara de juego del choque: órbita baja (inclinación 68°, el máximo del render) de `grados` alrededor de un centro entre t0 y t1.
 * Misma regla en servidor/videojuego.mjs (planos_de_camara, tipo orbita_choque); la prueba compara las dos copias. */
export const INCLINACION_CHOQUE = 68; // el editor y el render limitan a 68,3° (INCLINACION_MAXIMA, src/camara.ts)
export const orbitaChoque = (centro: [number, number], zoom: number, t0: number, t1: number, rumbo0 = -30, grados = 60, pasos = 4,
  bajar = 0) =>
  Array.from({length: pasos + 1}, (_, k) => {
    const z = zoom + (0.4 * k) / pasos, rumbo = rumbo0 + (grados * k) / pasos;
    return {t: t0 + ((t1 - t0) * k) / pasos, centro: bajar ? correrCentro(centro, rumbo, bajar, z) : centro, zoom: z,
      rumbo, inclinacion: INCLINACION_CHOQUE, curva: 'lineal', vuelo: false};
  });
/** Corre el centro de la toma `px` (de 540 de alto) hacia lo alto de la pantalla para ese rumbo: lo del centro baja en el
 * cuadro. Las figuras tienen tamaño fijo en pantalla, así que para despejar el panel de cifras hay que bajarlas, no alejarse. */
const correrCentro = ([lng, lat]: [number, number], rumbo: number, px: number, zoom: number): [number, number] => {
  const x = (lng + 180) / 360, y = (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2;
  const d = px / (512 * 2 ** zoom) / Math.cos((INCLINACION_CHOQUE * Math.PI) / 180) * 0.5, a = (rumbo * Math.PI) / 180;
  const nx = x + Math.sin(a) * d, ny = y - Math.cos(a) * d;
  return [Math.round((nx * 360 - 180) * 1e5) / 1e5, Math.round(((Math.atan(Math.sinh(Math.PI * (1 - 2 * ny))) * 180) / Math.PI) * 1e5) / 1e5];
};

/**
 * Encuadre de la órbita del choque: centro (mitad de la caja de las formaciones, en Mercator) y zoom para que TODAS las
 * formaciones quepan en cualquier rumbo de la órbita (se mide el radio, no la caja) con el aspecto del vídeo. El ancho
 * manda en 9:16; en 16:9, el alto (acortado por la inclinación, con margen para la perspectiva del lado cercano).
 * `ocupa`: fracción del medio encuadre que llena el radio. El zoom se queda por debajo del de la órbita al acabar
 * (+0,4) para que el acercamiento final tampoco corte a nadie. Encuadre de referencia: 540 px de alto (src/camara.ts).
 */
export const encuadreChoque = (puntos: [number, number][], ancho = 1920, alto = 1080, ocupa = 0.85, inclinacion = INCLINACION_CHOQUE, reservaArriba = 0.26) => {
  const merc = ([lng, lat]: [number, number]) => [(lng + 180) / 360,
    (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2];
  const ms = puntos.map(merc);
  const xs = ms.map((m) => m[0]), ys = ms.map((m) => m[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const radio = Math.max(1e-7, ...ms.map(([x, y]) => Math.hypot(x - cx, y - cy)));
  const H = 540, W = (H * ancho) / alto;
  const medioAlto = H / 2 / Math.max(0.3, 2 * Math.cos((inclinacion * Math.PI) / 180));
  // Reel 9:16: el sujeto se pinta en y = 760 de 1920 y arriba va el panel de cifras (hasta ~26 % del alto): lo que queda
  // por encima del centro no puede subir hasta el panel (con margen por la altura de las figuras y la perspectiva). Y
  // a lo ancho, más margen: el radio se mide entre centros de formación, no entre sus bordes.
  const vertical = ancho < alto;
  const arriba = vertical ? ((760 / 1920 - reservaArriba) * H) / (Math.cos((inclinacion * Math.PI) / 180) + 0.35) : Infinity;
  // Margen lateral ≥ 6 %: al radio entre centros se suma media unidad (70 px × escala del formato, src/multitud.ts).
  const mediaUnidad = 35 * (vertical ? 0.7 : 1);
  const px = Math.max(20, Math.min(ocupa * Math.min(0.94 * W / 2, medioAlto) - mediaUnidad, arriba - mediaUnidad));
  const zoom = Math.log2(px / (radio * 512)) - 0.4;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * cy))) * 180) / Math.PI;
  const r5 = (v: number) => Math.round(v * 1e5) / 1e5;
  return {bajar: vertical ? 70 : 0, centro: [r5(cx * 360 - 180), r5(lat)] as [number, number], zoom: Math.round(Math.min(16, Math.max(9.5, zoom)) * 100) / 100};
};

/** Estilo videojuego en vertical (9:16): unidades y multitudes al 70 % de su tamaño en pantalla. Miden ~70 px de largo
 * en cualquier formato y en un cuadro de 304 px de ancho de referencia una batalla llenaba el ancho (Azincourt tocaba
 * los bordes). En 16:9 y cuadrado, 1. */
export const escalaUnidadesJuego = (ancho: number, alto: number) => (ancho < alto * 0.8 ? 0.7 : 1);
