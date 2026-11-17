// Ciudades reales en 3D a partir de OpenStreetMap: las teselas vectoriales de OpenFreeMap (esquema OpenMapTiles, el
// mismo planeta que ya usa el estilo «Calles») traen la huella y la altura de cada edificio, las calles con su clase, los
// puentes y túneles, el agua, los parques y los usos del suelo de cualquier ciudad del mundo. Aquí se pintan con capas
// nativas de MapLibre (fill-extrusion, line, fill: baratas, en la GPU), con una paleta por región (AspectoCiudad):
//   · edificios extruidos con render_height / render_min_height (los marcados hide_3d no: son contornos cuyo volumen ya
//     dan sus building:part), apilados en planta baja oscura, fachada, cornisa y cubierta (la mansarda de zinc de París,
//     la teja mediterránea, la azotea de grava), con tono por edificio, degradado vertical, oclusión al pie y sombra
//     proyectada por el mismo sol fijo de las piezas Three.js (sureste, src/estelas.ts), con luz de contraste claro;
//   · calles por jerarquía de ancho y tono (acera clara, bordillo, asfalto, marcas viales de cerca), plazas enlosadas;
//   · agua con tinte de profundidad, rizado y muelles de piedra con su sombra; parques con césped y borde;
//   · puentes (brunnel=bridge) como tableros elevados: sombra desplazada sobre el agua, canto, aceras y calzada;
//   · árboles (src/arboles3d.ts) y monumentos (src/hitos3d.ts), capas Three.js encima;
//   · variante de noche: fachadas oscuras con ventanas encendidas (patrón generado aquí), comercios y calles de sodio.
// Todo entra con fundido por zoom a partir de ~z12–13 y por debajo el atlas sigue igual.
// Esquema de campos: https://github.com/openmaptiles/openmaptiles/tree/master/layers (building, transportation, water,
// waterway, park, landuse, landcover). Datos © OpenStreetMap contributors · OpenMapTiles · OpenFreeMap.
import type {ExpressionSpecification, FilterSpecification, LayerSpecification, LightSpecification, Map as MapLibre,
  VectorSourceSpecification} from 'maplibre-gl';
import {SOL_AZIMUT, SOMBRA_POR_ALTURA} from './estelas';

/**
 * Relevo de los edificios: entre estos zooms las extrusiones de MapLibre se funden y entran los edificios Three.js de
 * src/ciudad-edificios3d.ts (sombras reales, fachadas, cubiertas con forma). El relevo depende solo del zoom: igual en
 * cada fotograma del vídeo.
 */
export const RELEVO_EDIFICIOS: [number, number] = [14.3, 14.7];

/** Fuente vectorial de la ciudad (id en el estilo). */
export const FUENTE_CIUDAD = 'ee-ciudad';
/** TileJSON del planeta de OpenFreeMap (esquema OpenMapTiles, teselas hasta z14 que se sobreamplían). */
export const URL_CIUDAD = 'https://tiles.openfreemap.org/planet';
export const ATRIBUCION_CIUDAD = '© OpenStreetMap contributors · © OpenMapTiles · OpenFreeMap';
/** Zoom al que empiezan los edificios (las teselas de OpenMapTiles los traen desde z13). */
export const ZOOM_CIUDAD = 13;
/** Prefijo de las capas de la ciudad (para encontrarlas o quitarlas). */
export const PREFIJO_CIUDAD = 'ee-ciudad-';

export const fuenteCiudad = (url = URL_CIUDAD): VectorSourceSpecification =>
  ({type: 'vector', url, attribution: ATRIBUCION_CIUDAD});

/** Zona circular donde no se pinta el edificio de OSM (allí va un monumento 3D: sin ella habría dos volúmenes). */
export type ZonaOculta = {en: [number, number]; radio: number};

export type OpcionesCiudad = {
  /** Color del suelo del estilo (la tierra del atlas): la ciudad se asienta sobre él. */
  tierra?: string;
  /** Agua del estilo (lagos y orilla del atlas). */
  agua?: string;
  noche?: boolean;
  /** Huellas de OSM que se ocultan (monumentos 3D en su sitio; src/hitos3d.ts). */
  ocultas?: ZonaOculta[];
  /** Paleta regional de fachadas, tejados y arbolado (AspectoCiudad; por defecto 'europa'). */
  aspecto?: string;
  /**
   * Edificios Three.js a escala de calle (src/ciudad-edificios3d.ts): las extrusiones, su contacto y sus sombras planas
   * se funden en RELEVO_EDIFICIOS y no se pintan por encima.
   */
  edificios3d?: boolean;
  /** Puentes en volumen (src/ciudad-puentes.ts): las líneas de los puentes se funden en RELEVO_EDIFICIOS. */
  puentes3d?: boolean;
};

type E = ExpressionSpecification;

// ── Escala en metros ────────────────────────────────────────────────────────────────
// Anchos y desplazamientos de sombra van en metros del suelo: px = m · 512 · 2^z / (40 075 017 · cos φ). La latitud no
// puede entrar en una expresión de estilo, así que se fija la de referencia (40°: Nueva York, Madrid, Pekín). A 0° los
// anchos salen un 23 % más estrechos de lo real y a 55° (Londres, Moscú) un 33 % más anchos: no se nota en una calle.
const LAT_REF = 40;
const PX_POR_M_Z0 = 512 / (40075017 * Math.cos((LAT_REF * Math.PI) / 180));
/** Expresión de zoom que da `m` metros en píxeles (exponencial de base 2: exacta a cualquier zoom). */
export const metros = (m: number, desde = 10): E => ['interpolate', ['exponential', 2], ['zoom'],
  desde, m * PX_POR_M_Z0 * 2 ** desde, 22, m * PX_POR_M_Z0 * 2 ** 22];
/**
 * Como metros() pero nunca por debajo de `minimo` px (que de lejos no se pierda la línea). MapLibre solo admite ['zoom']
 * en un interpolate de primer nivel (un ['max', 1, …] invalidaba el estilo entero): el primer tramo empieza en el zoom
 * al que `m` metros miden `minimo` px, y por debajo de él interpolate se queda en ese valor.
 */
export const metrosMin = (m: number, minimo: number): E => {
  const z0 = Math.min(21, Math.log2(minimo / (m * PX_POR_M_Z0)));
  return ['interpolate', ['exponential', 2], ['zoom'], z0, minimo, 22, m * PX_POR_M_Z0 * 2 ** 22];
};
/** Desplazamiento [x, y] en px (ancla mapa) de la sombra de algo a `alto` metros, hacia donde cae (noroeste). */
const desplazamientoSombra = (alto: number): E => {
  const az = ((SOL_AZIMUT + 180) * Math.PI) / 180;
  const d = alto * SOMBRA_POR_ALTURA;
  const [dx, dy] = [Math.sin(az) * d, -Math.cos(az) * d]; // y de pantalla hacia el sur
  return ['interpolate', ['exponential', 2], ['zoom'],
    12, ['literal', [dx * PX_POR_M_Z0 * 2 ** 12, dy * PX_POR_M_Z0 * 2 ** 12]],
    22, ['literal', [dx * PX_POR_M_Z0 * 2 ** 22, dy * PX_POR_M_Z0 * 2 ** 22]]] as unknown as E;
};
/** Fundido de entrada por zoom: 0 en `a`, `max` en `b`. */
const fundido = (a: number, b: number, max = 1): E => ['interpolate', ['linear'], ['zoom'], a, 0, b, max];
/** Como fundido(), y con relevo (edificios Three.js) además de salida en RELEVO_EDIFICIOS. */
const fundidoRelevo = (relevo: boolean, a: number, b: number, max = 1): E => {
  if (!relevo) return fundido(a, b, max);
  const [r0, r1] = RELEVO_EDIFICIOS;
  // Entrada como siempre hasta r0 (o hasta b, si acaba antes) y salida a 0 en r1.
  const pasos: number[] = [a, 0];
  if (b < r0) pasos.push(b, max);
  pasos.push(r0, max * Math.min(1, (r0 - a) / (b - a)), r1, 0);
  return ['interpolate', ['linear'], ['zoom'], ...pasos] as E;
};

// ── Luz ─────────────────────────────────────────────────────────────────────────────
/**
 * Luz de las extrusiones, la misma que la de las piezas Three.js (src/modelos3d.ts, iluminar): sol fijo en el mundo
 * (ancla 'map') desde el sureste (azimut 135°) y alto (a 29° del cénit: la sombra mide 0,55 veces la altura), luz cálida
 * #FFF1DC. Intensidad 0,42: MapLibre deja la cara en sombra a (1 − intensidad) de su color y la soleada casi entera, y
 * el techo, de frente al sol, el que más; con 0,32 techos y fachadas salían del mismo tono y la ciudad se leía plana
 * («cajas beige»). De noche, luna fría y floja: con poca intensidad MapLibre aplana el sombreado y las ventanas brillan.
 */
export const luzCiudad = (noche = false): LightSpecification => ({
  anchor: 'map',
  position: [1.15, SOL_AZIMUT, (Math.atan(SOMBRA_POR_ALTURA) * 180) / Math.PI],
  color: noche ? '#A9B9DA' : '#FFF6EA',
  intensity: noche ? 0.16 : 0.42,
});

// ── Aspecto de cada ciudad ──────────────────────────────────────────────────────────
/**
 * Paleta por región (public/data/ciudades.json, campo `aspecto`): lo que hace reconocible una ciudad desde el aire es el
 * color de sus fachadas y tejados. paris: caliza crema y mansardas de zinc gris azulado; europa: piedra, revoco y algo de
 * ladrillo con tejados de pizarra y teja; mediterranea: revoco claro y teja; norteamerica: ladrillo, hormigón y vidrio
 * con azoteas de grava; asia: hormigón blanco y vidrio azulado; arido: arenisca, adobe y encalado con azotea clara;
 * tropical: revocos de colores y cubiertas de chapa y teja.
 */
export type AspectoCiudad = 'paris' | 'europa' | 'mediterranea' | 'norteamerica' | 'asia' | 'arido' | 'tropical';
export const ASPECTOS: AspectoCiudad[] = ['paris', 'europa', 'mediterranea', 'norteamerica', 'asia', 'arido', 'tropical'];

type Aspecto = {
  /** Fachadas (cinco tonos que se reparten por edificio, con mezcla continua entre ellos). */
  muros: [string, string, string, string, string];
  /** Tejados o azoteas (tres tonos). */
  techos: [string, string, string];
  /** Banda de cubierta en lo alto de la fachada (m): la mansarda de zinc de París, el alero de teja. 0: solo azotea. */
  banda: number;
  /** Cornisa oscura bajo la banda (m): el balcón corrido del 5.º piso haussmanniano. */
  cornisa: number;
  /** Planta baja (comercios) más oscura, en edificios de 9 m o más. */
  bajos: string;
  /** Edificios altos (40–90 m) y rascacielos (vidrio, > 90 m). */
  alto: string;
  vidrio: string;
  /** Arbolado: densidad en avenidas (0–1) y en parques, y sus verdes (src/arboles3d.ts). */
  arbolesCalle: number;
  arbolesParque: number;
  verdes: string[];
};

const ASPECTO: Record<AspectoCiudad, Aspecto> = {
  paris: {
    muros: ['#F3EEE5', '#EEE6D8', '#F6F2EA', '#EAE1D1', '#F1EADF'], techos: ['#8C98A3', '#95A0AA', '#86929D'],
    banda: 2.8, cornisa: 0.7, bajos: '#CBBFA9', alto: '#E2DED6', vidrio: '#A7B7C2',
    arbolesCalle: 0.92, arbolesParque: 1, verdes: ['#6F8B55', '#7A9459', '#65824F', '#839C60'],
  },
  europa: {
    muros: ['#E6DDD0', '#DCCDB8', '#CDAE95', '#EAE3D8', '#D6C7B3'], techos: ['#8E9297', '#A2735F', '#7F868D'],
    banda: 2.2, cornisa: 0, bajos: '#B3A794', alto: '#E1DFDA', vidrio: '#A3B4C0',
    arbolesCalle: 0.6, arbolesParque: 1, verdes: ['#67854F', '#72905A', '#5E7C4B', '#7E985C'],
  },
  mediterranea: {
    muros: ['#F1E8D7', '#ECDCC0', '#E9D3B0', '#F4EEE3', '#E4CDAA'], techos: ['#B07C66', '#A6735F', '#BA8D78'],
    banda: 1.4, cornisa: 0, bajos: '#C2B194', alto: '#ECE7DE', vidrio: '#A9BCC4',
    arbolesCalle: 0.45, arbolesParque: 0.9, verdes: ['#748A4E', '#6B8150', '#81955A', '#5F7848'],
  },
  norteamerica: {
    muros: ['#DCD3C6', '#C9A492', '#D9D6CF', '#BE9F8C', '#E4DED4'], techos: ['#ABA7A0', '#B6B2AA', '#9E9A93'],
    banda: 0, cornisa: 0, bajos: '#A99C8C', alto: '#D9DCDD', vidrio: '#99B0C0',
    arbolesCalle: 0.45, arbolesParque: 1, verdes: ['#5F804A', '#6C8B52', '#577743', '#789558'],
  },
  asia: {
    muros: ['#ECEBE7', '#E0DFDA', '#E6E3DA', '#D8DBDC', '#EFECE5'], techos: ['#BBBFC1', '#C8CAC8', '#ABB2B6'],
    banda: 0, cornisa: 0, bajos: '#B4B1AA', alto: '#E1E5E7', vidrio: '#A5BFC9',
    arbolesCalle: 0.5, arbolesParque: 1, verdes: ['#5E844F', '#6A9056', '#557A48', '#77985E'],
  },
  arido: {
    muros: ['#EAD9B9', '#DFC8A1', '#F0E5CF', '#DAC197', '#F3EBDC'], techos: ['#EBDFC7', '#DECFB2', '#F2E9D6'],
    banda: 0, cornisa: 0, bajos: '#BFAA86', alto: '#ECE6DA', vidrio: '#A6BAC0',
    arbolesCalle: 0.3, arbolesParque: 0.7, verdes: ['#7D8C55', '#6F8150', '#8A9760', '#64784C'],
  },
  tropical: {
    muros: ['#F0E5D2', '#E8D2C3', '#DCE2D2', '#EDDCB4', '#E5E5DF'], techos: ['#B9846C', '#ABA69D', '#A0AAAD'],
    banda: 0, cornisa: 0, bajos: '#B5A690', alto: '#E3E5E2', vidrio: '#A2BAC2',
    arbolesCalle: 0.55, arbolesParque: 1, verdes: ['#5A8448', '#669152', '#507A42', '#73995A'],
  },
};
const aspectoDe = (a?: string): Aspecto => ASPECTO[(a && a in ASPECTO ? a : 'europa') as AspectoCiudad];

/** Arbolado del aspecto (lo pasa src/estilos.ts a src/arboles3d.ts). */
export const arbolesDeAspecto = (a?: string) => {
  const x = aspectoDe(a);
  return {calles: x.arbolesCalle, parques: x.arbolesParque, verdes: x.verdes};
};

// ── Paleta ──────────────────────────────────────────────────────────────────────────
type PaletaCiudad = {
  suelo: string; acera: string; plaza: string; residencial: string; comercial: string; industrial: string; parque: string;
  cesped: string; bosque: string; agua: string; aguaHonda: string; muelle: string; calle: string; bordillo: string;
  avenida: string; autopista: string; senda: string; marcas: string; via: string; tablero: string; bordeTablero: string;
  sombra: string; ao: string;
};

const mezcla = (a: string, b: string, k: number) => {
  const n = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [n(a), n(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
};

const paletaCiudad = (o: OpcionesCiudad): PaletaCiudad => {
  if (o.noche) {
    return {
      suelo: '#14161C', acera: '#1B1D23', plaza: '#1D1F25', residencial: '#171A21', comercial: '#191B22', industrial: '#16181D',
      parque: '#121A16', cesped: '#131C16', bosque: '#0F1712', agua: '#0B1320', aguaHonda: '#060B14', muelle: '#22252B',
      calle: '#2B2721', bordillo: '#0E0F12', avenida: '#4A3B26', autopista: '#6A4E26', senda: '#23221F', marcas: '#6B5A3E',
      via: '#3A3D46', tablero: '#5A4A33', bordeTablero: '#0A0B0D', sombra: '#000000', ao: '#000000',
    };
  }
  const tierra = o.tierra && /^#[0-9a-f]{6}$/i.test(o.tierra) ? o.tierra : '#F5E2D1';
  const agua = o.agua && /^#[0-9a-f]{6}$/i.test(o.agua) ? o.agua : '#C6D1CB';
  // Suelo de ciudad: un gris cálido claro (aceras, patios, plazas) con un poco de la crema del atlas, para que encaje
  // con el mapa de alrededor; el asfalto, claramente más oscuro, dibuja la trama de calles por jerarquía.
  const suelo = mezcla(tierra, '#DCD7CE', 0.62);
  return {
    suelo, acera: mezcla(suelo, '#F4F1EB', 0.45), plaza: mezcla(suelo, '#F1ECE3', 0.55),
    residencial: suelo, comercial: mezcla(suelo, '#D6D2CC', 0.25), industrial: mezcla(suelo, '#CDCAC4', 0.4),
    // Verdes de césped y arbolado, apagados pero claramente verdes (con el salvia anterior los parques se perdían).
    parque: '#C1D19F', cesped: '#B5CB8B', bosque: '#A5BC87',
    agua: mezcla(agua, '#8EAFBA', 0.72), aguaHonda: '#6F94A3', muelle: '#D9D0C1',
    // Asfalto: más oscuro cuanto más importante la vía; bordillo de piedra oscura entre la calzada y la acera clara.
    calle: '#BDB6AC', bordillo: '#9C9488', avenida: '#AFA89F', autopista: '#A39C93', senda: '#E9E3D8', marcas: '#F5F2EB',
    via: '#857E76', tablero: '#C8C0B4', bordeTablero: '#7C7368', sombra: '#2F2418', ao: '#2A2119',
  };
};

// ── Filtros ─────────────────────────────────────────────────────────────────────────
const H: E = ['coalesce', ['get', 'render_height'], 6];
const H0: E = ['coalesce', ['get', 'render_min_height'], 0];
const filtroEdificios = (o: OpcionesCiudad): FilterSpecification => {
  const f: unknown[] = ['all', ['!=', ['get', 'hide_3d'], true]];
  // Monumentos 3D: fuera los edificios de OSM a menos de su radio (distancia del polígono al punto, 0 si lo contiene).
  for (const z of o.ocultas ?? []) f.push(['>', ['distance', {type: 'Point', coordinates: z.en}], z.radio]);
  return f as FilterSpecification;
};
const clase = (...c: string[]): E => ['in', ['get', 'class'], ['literal', c]];
const noTunel: E = ['!=', ['get', 'brunnel'], 'tunnel'];
const esPuente: E = ['==', ['get', 'brunnel'], 'bridge'];

/** Ancho de la calzada en metros por clase de vía (medias de calles reales: avenida de Manhattan ≈ 18 m de calzada). */
const ANCHO_VIA: [string[], number][] = [
  [['motorway'], 24], [['trunk'], 20], [['primary'], 17], [['secondary'], 14], [['tertiary'], 12],
  [['minor', 'busway'], 9], [['service', 'track', 'raceway'], 5], [['path'], 3],
];
const anchoVia = (k = 1, extra = 0): E => {
  const m: unknown[] = ['match', ['get', 'class']];
  for (const [cs, a] of ANCHO_VIA) m.push(cs, a * k + extra);
  m.push(8 * k + extra);
  // metros() multiplica por el factor de zoom: aquí el ancho es un dato, así que se escala el resultado.
  return ['interpolate', ['exponential', 2], ['zoom'],
    10, ['*', m as E, PX_POR_M_Z0 * 2 ** 10], 22, ['*', m as E, PX_POR_M_Z0 * 2 ** 22]] as E;
};
const CALLES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'busway', 'track', 'raceway'];

// ── Ventanas de noche ───────────────────────────────────────────────────────────────
/** Imágenes de patrón (fachadas de noche) que se generan al pedirlas el mapa (ver prepararCiudad3d). */
export const VENTANAS = ['ee-ventanas-casa', 'ee-ventanas-oficina', 'ee-ventanas-torre'] as const;

/** Generador pseudoaleatorio con semilla fija: el mismo patrón en la vista previa y en el render. */
const azar = (semilla: number) => () => {
  semilla = (semilla * 1664525 + 1013904223) >>> 0;
  return semilla / 4294967296;
};

/**
 * Fachada de noche: 64×64 px (×2 de densidad), 4 plantas por 6 vanos; muro casi negro azulado, ventanas encendidas en
 * ámbar (viviendas) o blanco frío (oficinas y torres) con brillo variable y unas pocas apagadas.
 */
const fachadaNoche = (tipo: (typeof VENTANAS)[number]) => {
  const n = 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d', {willReadFrequently: true})!; // se lee entero con getImageData (ver capas.ts, lienzoCv)
  const muro = tipo === 'ee-ventanas-casa' ? '#1E1F25' : tipo === 'ee-ventanas-oficina' ? '#1A1E28' : '#151B29';
  g.fillStyle = muro;
  g.fillRect(0, 0, n, n);
  const r = azar(tipo.length * 7919);
  const [plantas, vanos] = tipo === 'ee-ventanas-torre' ? [5, 8] : tipo === 'ee-ventanas-oficina' ? [4, 6] : [4, 4];
  const encendidas = tipo === 'ee-ventanas-casa' ? 0.45 : tipo === 'ee-ventanas-oficina' ? 0.6 : 0.7;
  const ah = n / plantas;
  const av = n / vanos;
  for (let p = 0; p < plantas; p++) {
    for (let v = 0; v < vanos; v++) {
      const x = v * av + av * 0.22;
      const y = p * ah + ah * 0.28;
      const w = av * (tipo === 'ee-ventanas-torre' ? 0.7 : 0.56);
      const h = ah * 0.5;
      if (r() < encendidas) {
        const k = 0.65 + r() * 0.35;
        const calida = tipo === 'ee-ventanas-casa' ? r() < 0.85 : r() < 0.3;
        const [cr, cg, cb] = calida ? [255, 196, 118] : [214, 228, 255];
        g.fillStyle = `rgb(${Math.round(cr * k)},${Math.round(cg * k)},${Math.round(cb * k)})`;
      } else g.fillStyle = '#0D0F15';
      g.fillRect(Math.round(x), Math.round(y), Math.max(2, Math.round(w)), Math.max(2, Math.round(h)));
    }
  }
  return g.getImageData(0, 0, n, n);
};

/**
 * Rizado del agua: 96×96 px (×2 de densidad), fondo transparente con trazos cortos y suaves, claros (cielo reflejado) y
 * algo oscuros (seno de la ola), repartidos con semilla fija. Encima del color del agua al 55 %: textura sin ruido.
 */
const ondasAgua = () => {
  const n = 96;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d', {willReadFrequently: true})!; // se lee entero con getImageData (ver capas.ts, lienzoCv)
  const r = azar(4242);
  g.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const x = r() * n, y = r() * n, l = 4 + r() * 12;
    const claro = r() < 0.62;
    g.strokeStyle = claro ? `rgba(255,255,255,${0.16 + r() * 0.22})` : `rgba(20,45,60,${0.08 + r() * 0.1})`;
    g.lineWidth = 0.8 + r() * 1.1;
    // Trazos repetidos en los bordes: el patrón casa sin costuras.
    for (const [dx, dy] of [[0, 0], [-n, 0], [n, 0], [0, -n], [0, n]]) {
      g.beginPath();
      g.moveTo(x + dx, y + dy);
      g.quadraticCurveTo(x + dx + l / 2, y + dy - 1.2, x + dx + l, y + dy);
      g.stroke();
    }
  }
  return g.getImageData(0, 0, n, n);
};

/**
 * Tejados para el relevo de la foto (src/ciudad2d.ts, plano-foto-edificios): mosaico de parcelas de tonos de cubierta
 * reales (pizarra, zinc, teja, hormigón, grava, chapa) con grano fino. Como patrón en coordenadas del mundo, cada edificio
 * toma una parte distinta: los tejados ya no salen todos del mismo color (las teselas apenas traen datos para un hash).
 */
const tejadosMosaico = () => {
  // Tonos por parcela de 96 px (mayor que un edificio a z15–17) fundidos en suave (rejilla 4×4 que casa en los bordes,
  // interpolación con suavizado): cada edificio toma casi un tono y no hay cortes rectos dentro de un tejado.
  const n = 384, k = 4;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d', {willReadFrequently: true})!;
  const r = azar(5521);
  // Claros y medios (adobe, terraza, chapa, hormigón, teja, pizarra): con tonos oscuros, en un cuadro claro (desierto) el
  // etalonaje los llevaba a NEGRO (revisión del coordinador, Tamanrasset z17).
  const tonos = ['#C9B79C', '#B8A68A', '#D8CDB8', '#A89A86', '#8F4F3A', '#B5AFA4', '#7A746C', '#D2C3AA', '#A86A4E', '#6E6C6A']
    .map((h) => [1, 3, 5].map((o) => parseInt(h.slice(o, o + 2), 16)));
  const rej = Array.from({length: k * k}, () => tonos[Math.floor(r() * tonos.length)]);
  const img = g.createImageData(n, n);
  const suave = (t: number) => { const u = Math.min(1, Math.max(0, (t - 0.35) / 0.3)); return u * u * (3 - 2 * u); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const fx = (x / n) * k, fy = (y / n) * k;
    const i0 = Math.floor(fx), j0 = Math.floor(fy), tx = suave(fx - i0), ty = suave(fy - j0);
    const c = (i: number, j: number) => rej[((j % k) * k) + (i % k)];
    const o = (y * n + x) * 4;
    for (let q = 0; q < 3; q++) {
      const a0 = c(i0, j0)[q] * (1 - tx) + c(i0 + 1, j0)[q] * tx, a1 = c(i0, j0 + 1)[q] * (1 - tx) + c(i0 + 1, j0 + 1)[q] * tx;
      img.data[o + q] = a0 * (1 - ty) + a1 * ty;
    }
    img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const d = g.getImageData(0, 0, n, n);
  for (let k = 0; k < d.data.length; k += 4) {
    const v = (r() - 0.5) * 18;
    d.data[k] += v; d.data[k + 1] += v; d.data[k + 2] += v;
  }
  return d;
};

const preparados = new WeakSet<MapLibre>();
/**
 * Pone en el mapa las imágenes de la ciudad (fachadas de noche). Se llama una vez por mapa, al crearlo: cada cambio de
 * estilo borra las imágenes y aquí se vuelven a poner en 'styledata', antes de que las teselas las pidan. No se usa el
 * resolvedor de imágenes que faltan: el mapa solo admite uno y ya es el de src/capas.ts; y con el evento
 * 'styleimagemissing' llegaban tarde (aviso «ee-ventanas-casa could not be loaded» y fachadas sin ventanas).
 */
const texturas = new Map<string, ImageData>();
const texturaFija = (id: string, crear: () => ImageData) => {
  let d = texturas.get(id);
  if (!d) texturas.set(id, (d = crear()));
  return d;
};
/**
 * Tejados vistos desde el aire (relevo de la foto, src/ciudad2d.ts capasRelevoFoto) para los edificios SIN id en la tesela
 * (Sevilla a z15 salía de un solo color: sin id, el hash daba siempre el mismo tono). Mosaico de 128 px anclado al mapa,
 * en parcelas de 10–22 px con los tonos de tejado reales de la paleta (teja, pizarra, zinc, hormigón, grava), grano fino
 * y un lado algo más claro (faldón al sol): cada edificio cae en otro trozo y sale de otro tono.
 */
// Pesos medidos a ojo sobre ortofotos de ciudades del sur de Europa y Latinoamérica (PNOA de Sevilla, Bogotá): ~45 %
// azoteas claras (cal, hormigón, tela), ~35 % teja árabe, ~20 % chapa, pizarra o grava; contraste bajo entre vecinos.
export const TEJADOS_PALETA: [string, number][] = [['#CFC8BB', 0.17], ['#BDB5A6', 0.14], ['#D9D3C7', 0.09], ['#C3B9A4', 0.05],
  ['#A8644B', 0.13], ['#B67A5D', 0.12], ['#9A5A44', 0.1], ['#8E8A82', 0.08], ['#77736C', 0.06], ['#9F978A', 0.06]];
const tejadosAire = () => {
  const n = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d', {willReadFrequently: true})!;
  const r = azar(9173);
  const tono = () => {
    let x = r();
    for (const [c, w] of TEJADOS_PALETA) if ((x -= w) <= 0) return c;
    return TEJADOS_PALETA[0][0];
  };
  // Hileras de parcelas de fondo variable (como las manzanas: fachadas estrechas y fondos largos), con medianeras finas.
  for (let y = 0; y < n;) {
    const h = Math.min(8 + Math.floor(r() * 12), n - y);
    for (let x = 0; x < n;) {
      const ancho = Math.min(6 + Math.floor(r() * 22), n - x);
      g.fillStyle = tono();
      g.fillRect(x, y, ancho, h);
      g.fillStyle = 'rgba(255,255,255,0.06)';
      g.fillRect(x, y, ancho, Math.ceil(h / 2)); // faldón al sol
      g.fillStyle = 'rgba(40,32,26,0.16)';
      g.fillRect(x, y, 1, h); // medianera
      x += ancho;
    }
    g.fillStyle = 'rgba(40,32,26,0.12)';
    g.fillRect(0, y, n, 1);
    y += h;
  }
  const d = g.getImageData(0, 0, n, n);
  for (let i = 0; i < d.data.length; i += 4) {
    const k = (r() - 0.5) * 12;
    d.data[i] += k; d.data[i + 1] += k; d.data[i + 2] += k;
  }
  return d;
};

export const prepararCiudad3d = (map: MapLibre) => {
  if (preparados.has(map)) return;
  preparados.add(map);
  const poner = () => {
    try {
      // Las texturas son fijas (semilla fija): se dibujan una vez por sesión, no en cada cambio de estilo (styledata).
      for (const v of VENTANAS) if (!map.hasImage(v)) map.addImage(v, texturaFija(v, () => fachadaNoche(v)), {pixelRatio: 2});
      if (!map.hasImage('ee-tejados')) map.addImage('ee-tejados', texturaFija('ee-tejados', tejadosAire), {pixelRatio: 2});
      if (!map.hasImage('ee-agua-ondas')) map.addImage('ee-agua-ondas', texturaFija('ee-agua-ondas', ondasAgua), {pixelRatio: 2});
      if (!map.hasImage('ee-tejados')) map.addImage('ee-tejados', texturaFija('ee-tejados', tejadosMosaico), {pixelRatio: 1});
    } catch {
      /* estilo aún sin cargar: llegará otro 'styledata' */
    }
  };
  map.on('styledata', poner);
  if (map.isStyleLoaded()) poner();
};

/** Fuente de la tierra de Natural Earth (países, local y siempre presente en el estilo: src/estilos.ts fuentesBase). */
export const FUENTE_TIERRA_NE = 'ne-paises';
/** Margen (m) con que la tierra de Natural Earth se ensancha hacia el mar: cubre su error de costa (~cientos de m). */
export const MARGEN_COSTA_M = 900;
/**
 * Suelo de ciudad RECORTADO por el mar (plano 2D y ciudad 3D). Antes era un fondo ('background') opaco de tierra con el
 * mar de OSM encima: donde una tesela de OSM no estaba (aún sin cargar, o la fila lejana con inclinación) quedaba
 * tierra beige sobre el mar con el borde RECTO de la tesela (Necoclí, z11,6 incl. 48°, 10-11). Ahora, de abajo arriba:
 *   1. fondo de agua (el azul del plano): el mar es continuo y del mismo color que el agua de OSM;
 *   2. la tierra real de Natural Earth, ensanchada MARGEN_COSTA_M hacia el mar (su costa yerra cientos de metros);
 *   3. encima (en quien llama) el agua de OSM, que recorta la orilla exacta donde hay teselas.
 * Sin tesela, la costa es la de Natural Earth con su margen: nunca un borde recto ni un bloque de tierra en el mar.
 */
export const sueloRecortado = (pre: string, suelo: string, agua: string, opacidad: E | number,
  minzoom: number): LayerSpecification[] => {
  const m = MARGEN_COSTA_M * 2 * PX_POR_M_Z0 * Math.cos((LAT_REF * Math.PI) / 180);
  // Ancho de la línea en px = 2 · margen en m · px/m (a 0° de latitud: el margen se queda corto, nunca largo, en el resto).
  const ancho: E = ['interpolate', ['exponential', 2], ['zoom'], 0, m, 16, m * 2 ** 16];
  return [
    {id: `${pre}mar`, type: 'background', minzoom, paint: {'background-color': agua, 'background-opacity': opacidad}},
    {id: `${pre}suelo`, type: 'fill', source: FUENTE_TIERRA_NE, minzoom,
      paint: {'fill-color': suelo, 'fill-opacity': opacidad, 'fill-antialias': false}},
    // Antes del margen: lo que se ancla a `…suelo-margen` (cobertura, luna) sigue quedando encima de toda la tierra.
    capaTierraOsm(`${pre}suelo-osm`, suelo, opacidad, Math.max(minzoom, COSTA_TIERRA_Z[0])),
    {id: `${pre}suelo-margen`, type: 'line', source: FUENTE_TIERRA_NE, minzoom,
      layout: {'line-join': 'round', 'line-cap': 'round'},
      paint: {'line-color': suelo, 'line-width': ancho, 'line-opacity': opacidad}},
  ] as LayerSpecification[];
};

/**
 * Tierra de OpenStreetMap bajo el plano (17-11, barrido global, Nuuk atlas z17: «franjas suaves» en el mar). La costa de
 * Natural Earth (1:10 M) yerra más que MARGEN_COSTA_M en fiordos y archipiélagos (y el margen, fijo en píxeles a 40°, mide
 * ~430 m a 64° N): en la tesela z14 5838/4351 de Nuuk el 56 % del suelo es tierra en OSM y el 0,2 % en Natural Earth, así
 * que el fondo de agua del plano pintaba de mar medio Nuuk y la luz del relieve de esa tierra (Copernicus, bien) salía como
 * bloques blandos en «el agua». La tierra real sale de la distancia con signo a la orilla de OSM que ya sirve
 * servidor/costa-teselas.mjs (/costa, la de la costa viva), leída como un modelo de elevación propio (rojo − 128: negativo
 * en tierra) y pintada con color-relief: el filtro lineal de la GPU interpola la distancia y la orilla sale nítida a
 * cualquier zoom. Llega unos metros mar adentro (COSTA_TIERRA_UMBRAL) para que el agua de OSM, encima, recorte la orilla
 * exacta sin una rendija de fondo. Sin tesela de costa (sin red) no pinta nada: queda Natural Earth con su margen, nunca un
 * bloque recto. Las MISMAS teselas que la costa viva (256: mismas URL, caché del navegador y del servidor): ni una tesela
 * más que calcular ni que esperar (la carga de la orilla con la cámara de seguimiento ya va justa: prueba-costa-carga).
 */
export const FUENTE_TIERRA_OSM = 'costa-tierra';
/** Niveles de la distancia a la orilla de OSM (servidor/costa-teselas.mjs, COSTA_Z). */
export const COSTA_TIERRA_Z: [number, number] = [10, 14];
/** «Elevación» (rojo − 128 de la tesela de costa) donde la tierra se apaga: de +6 (≈ 7 m mar adentro) a +10 (≈ 19 m). */
export const COSTA_TIERRA_UMBRAL: [number, number] = [6, 10];
export const fuenteTierraOsm = (url: string) => ({type: 'raster-dem' as const, tiles: [url], tileSize: 256,
  minzoom: COSTA_TIERRA_Z[0], maxzoom: COSTA_TIERRA_Z[1], encoding: 'custom' as const, redFactor: 1, greenFactor: 0,
  blueFactor: 0, baseShift: 128, attribution: ATRIBUCION_CIUDAD});
/** El mismo color con alfa 0 (el borde se funde hacia el color del suelo, no hacia el negro). */
export const sinAlfa = (c: string) => {
  let h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim())?.[1];
  if (h) {
    if (h.length === 3) h = h.replace(/./g, (d) => d + d);
    return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},0)`;
  }
  const n = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(c.trim());
  return n ? `rgba(${n[1]},${n[2]},${n[3]},0)` : 'rgba(0,0,0,0)';
};
export const capaTierraOsm = (id: string, suelo: string, opacidad: E | number, minzoom: number): LayerSpecification => ({
  id, type: 'color-relief', source: FUENTE_TIERRA_OSM, minzoom,
  paint: {
    'color-relief-color': ['interpolate', ['linear'], ['elevation'], -128, suelo, COSTA_TIERRA_UMBRAL[0], suelo,
      COSTA_TIERRA_UMBRAL[1], sinAlfa(suelo)] as E,
    'color-relief-opacity': opacidad,
  },
} as LayerSpecification);

// ── Capas ───────────────────────────────────────────────────────────────────────────
type Capa = Record<string, unknown>;
const fc = FUENTE_CIUDAD;
const id = (s: string) => PREFIJO_CIUDAD + s;
const esLinea: E = ['==', ['geometry-type'], 'LineString'];
const esPoligono: E = ['==', ['geometry-type'], 'Polygon'];

/** Crecimiento de las alturas con el zoom: de 0 en ZOOM_CIUDAD a la real en ZOOM_CIUDAD + 1,2 (los edificios «brotan»). */
const crecer = (x: E | number): E => ['interpolate', ['linear'], ['zoom'], ZOOM_CIUDAD, 0, ZOOM_CIUDAD + 1.2, x] as E;

/**
 * Capas de la ciudad 3D, de abajo arriba: suelo, usos del suelo, plazas, verde, agua (con muelles), calles (acera,
 * bordillo, calzada y marcas), vías, puentes, sombras y edificios. Van encima del mapa base y debajo de las anotaciones
 * de la pieza (frentes, rutas, rótulos). Los árboles (src/arboles3d.ts) y los monumentos (src/hitos3d.ts) son capas
 * Three.js que se añaden justo encima.
 */
export const capasCiudad3d = (o: OpcionesCiudad = {}): LayerSpecification[] => {
  const c = paletaCiudad(o);
  const a = aspectoDe(o.aspecto);
  const noche = Boolean(o.noche);
  const capas: Capa[] = [];
  const edificios = filtroEdificios(o);
  const relevo = Boolean(o.edificios3d);
  const maxRelevo = relevo ? {maxzoom: RELEVO_EDIFICIOS[1]} : {};

  // Suelo de ciudad desde z11,5, recortado por el mar (sueloRecortado): la orilla exacta la dibuja el agua de OSM.
  capas.push(...(sueloRecortado(PREFIJO_CIUDAD, c.suelo, c.agua, fundido(11.5, 12.6), 11.5) as unknown as Capa[]));
  // Usos del suelo: apenas tintados (el barrio se lee sin ruido); cementerios y campos de deporte, en verde.
  capas.push({id: id('usos'), type: 'fill', source: fc, 'source-layer': 'landuse', minzoom: 11.5,
    filter: clase('residential', 'commercial', 'retail', 'industrial', 'railway', 'garages', 'cemetery', 'hospital',
      'school', 'university', 'college', 'stadium', 'pitch', 'playground', 'parking', 'quarter', 'neighbourhood'),
    paint: {
      'fill-color': ['match', ['get', 'class'], ['residential', 'quarter', 'neighbourhood'], c.residencial,
        ['commercial', 'retail', 'parking'], c.comercial, ['industrial', 'railway', 'garages'], c.industrial,
        ['cemetery', 'pitch', 'playground', 'stadium'], c.parque, c.residencial],
      'fill-opacity': fundido(11.5, 12.6, 0.9)}});
  // Plazas y calles peatonales de área (transportation, polígonos de class path): enlosado claro.
  capas.push({id: id('plazas'), type: 'fill', source: fc, 'source-layer': 'transportation', minzoom: 12,
    filter: ['all', esPoligono, clase('path', 'minor', 'service', 'track')],
    paint: {'fill-color': c.plaza, 'fill-opacity': fundido(12, 13, 0.95)}});
  // Verde: parques y jardines (landcover grass, subclass park/garden), césped de parterres, bosques urbanos.
  capas.push({id: id('verde'), type: 'fill', source: fc, 'source-layer': 'landcover', minzoom: 11.5,
    filter: clase('grass', 'wood', 'farmland', 'wetland'),
    paint: {'fill-color': ['match', ['get', 'class'], 'wood', c.bosque,
      'grass', ['match', ['get', 'subclass'], ['grass', 'meadow', 'golf_course', 'flowerbed'], c.cesped, c.parque], c.parque],
    'fill-opacity': fundido(11.5, 12.6, 0.95)}});
  capas.push({id: id('parques'), type: 'fill', source: fc, 'source-layer': 'park', minzoom: 11.5,
    filter: esPoligono, paint: {'fill-color': c.parque, 'fill-opacity': fundido(11.5, 12.6, 0.6), 'fill-antialias': true}});
  // Borde de los parques: una línea algo más oscura los separa de las aceras (como un seto o un bordillo).
  capas.push({id: id('verde-borde'), type: 'line', source: fc, 'source-layer': 'landcover', minzoom: 13.5,
    filter: clase('grass', 'wood'),
    paint: {'line-color': noche ? '#0C120E' : mezcla(c.bosque, '#5E7148', 0.35), 'line-width': metrosMin(1.2, 0.6),
      'line-opacity': fundido(13.5, 14.5, noche ? 0.5 : 0.45)}});

  // Agua (ríos, lagos, dársenas, océano), sin los tramos en túnel.
  const sinTunel: E = ['!=', ['get', 'brunnel'], 'tunnel'];
  // Arroyos, acequias y desagües (waterway): debajo del agua. Encima, el tramo que OSM dibuja hasta el eje del río (la
  // boca de un desagüe del Arno, un arroyo que desemboca) salía como una barra azul clara cruzando el cauce.
  capas.push({id: id('arroyos'), type: 'line', source: fc, 'source-layer': 'waterway', minzoom: 12,
    filter: ['all', clase('stream', 'canal', 'drain', 'ditch'), sinTunel],
    layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': c.agua, 'line-width': metrosMin(6, 1), 'line-opacity': fundido(12, 13)}});
  capas.push({id: id('agua'), type: 'fill', source: fc, 'source-layer': 'water', minzoom: 11.5, filter: sinTunel,
    paint: {'fill-color': c.agua, 'fill-opacity': fundido(11.5, 12.6), 'fill-antialias': true}});
  // Profundidad: el eje de los ríos (waterway) se oscurece con un trazo ancho y difuminado, más honda el agua en el
  // centro del cauce y clara en las orillas.
  capas.push({id: id('cauce'), type: 'line', source: fc, 'source-layer': 'waterway', minzoom: 11.5,
    filter: ['all', clase('river'), sinTunel],
    layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': c.aguaHonda, 'line-width': metros(110), 'line-blur': metros(90),
      'line-opacity': fundido(11.5, 12.6, noche ? 0.7 : 0.6)}});
  // Rizado del agua: un patrón suave de brillos (ee-agua-ondas, generado aquí) que le quita el aspecto de plástico.
  capas.push({id: id('agua-ondas'), type: 'fill', source: fc, 'source-layer': 'water', minzoom: 13, filter: sinTunel,
    paint: {'fill-pattern': 'ee-agua-ondas', 'fill-opacity': fundido(13, 14.5, noche ? 0.25 : 0.55)}});
  // Muelles: la pared del muelle hace sombra sobre el agua (franja oscura difusa) y su coronación de piedra es clara.
  capas.push({id: id('muelle-sombra'), type: 'line', source: fc, 'source-layer': 'water', minzoom: 13, filter: sinTunel,
    paint: {'line-color': noche ? '#000000' : '#1F3540', 'line-width': metros(9), 'line-blur': metros(7),
      'line-opacity': fundido(13, 14, noche ? 0.5 : 0.3)}});
  capas.push({id: id('muelle'), type: 'line', source: fc, 'source-layer': 'water', minzoom: 13,
    filter: ['all', sinTunel, clase('river', 'canal', 'dock', 'lake', 'pond')],
    paint: {'line-color': c.muelle, 'line-width': metrosMin(2.4, 0.8), 'line-opacity': fundido(13, 14, noche ? 0.6 : 0.95)}});

  // Calles a nivel (sin túneles ni puentes), por jerarquía de ancho y de tono: acera clara, bordillo, calzada y, de
  // cerca, la línea discontinua de las avenidas. Las sendas, una cinta clara fina.
  const aNivel: E = ['all', esLinea, noTunel, ['!', esPuente]];
  capas.push({id: id('aceras'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 13,
    filter: ['all', aNivel, clase(...CALLES)], layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': c.acera, 'line-width': anchoVia(1, 7), 'line-opacity': fundido(13, 14, noche ? 0.6 : 1)}});
  capas.push({id: id('calles-bordillo'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12,
    filter: ['all', aNivel, clase(...CALLES)], layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': c.bordillo, 'line-width': anchoVia(1, 1.4), 'line-opacity': fundido(12, 13, noche ? 0.9 : 0.85)}});
  capas.push({id: id('calles'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12,
    filter: ['all', aNivel, clase(...CALLES)], layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {
      'line-color': ['match', ['get', 'class'], 'motorway', c.autopista, ['trunk', 'primary'], c.avenida,
        ['secondary', 'tertiary'], mezcla(c.avenida, c.calle, 0.5), c.calle],
      'line-width': anchoVia(), 'line-opacity': fundido(12, 13)}});
  capas.push({id: id('sendas'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 13.5,
    filter: ['all', aNivel, clase('path')], layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': c.senda, 'line-width': metrosMin(2.6, 0.7), 'line-opacity': fundido(13.5, 14.5, noche ? 0.4 : 0.95)}});
  capas.push({id: id('marcas'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 15.5,
    filter: ['all', aNivel, clase('motorway', 'trunk', 'primary', 'secondary')],
    paint: {'line-color': c.marcas, 'line-width': metrosMin(0.35, 0.6), 'line-dasharray': [6, 9],
      'line-opacity': fundido(15.5, 16.5, noche ? 0.35 : 0.75)}});
  if (noche) {
    // Alumbrado: halo de sodio sobre las vías principales (se suma al color de la calle).
    capas.push({id: id('alumbrado'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12,
      filter: ['all', esLinea, clase('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'), noTunel],
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': '#FFB25A', 'line-width': anchoVia(1.6), 'line-blur': anchoVia(1.2),
        'line-opacity': ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 0.8, ['secondary', 'tertiary'], 0.65, 0.42]}});
    // Núcleo de la calzada: faros, pilotos y el charco de cada farola (en la foto de noche de Manhattan las avenidas
    // son cintas amarillo-anaranjadas casi saturadas, más claras que cualquier fachada).
    capas.push({id: id('alumbrado-nucleo'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 13,
      filter: ['all', esLinea, clase('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'), noTunel],
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': '#FFD58C', 'line-width': anchoVia(0.55), 'line-blur': anchoVia(0.35),
        'line-opacity': ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 0.95, ['secondary', 'tertiary'], 0.7, 0.35]}});
  }
  // Vías de tren y metro en superficie: balasto y carril con traviesas.
  const tren: E = ['all', esLinea, clase('rail', 'transit'), noTunel];
  capas.push({id: id('tren-balasto'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 13,
    filter: ['all', tren, ['!', esPuente]],
    paint: {'line-color': noche ? '#1C1D21' : '#C9C1B5', 'line-width': metrosMin(5.5, 1.2), 'line-opacity': fundido(13, 14, 0.9)}});
  capas.push({id: id('tren'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12,
    filter: ['all', tren, ['!', esPuente]],
    paint: {'line-color': c.via, 'line-width': metrosMin(2.4, 1), 'line-opacity': fundido(12, 13, 0.9)}});
  capas.push({id: id('tren-traviesas'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 14,
    filter: ['all', tren, ['!', esPuente]],
    paint: {'line-color': c.via, 'line-width': metros(4), 'line-dasharray': [0.2, 1.2], 'line-opacity': fundido(14, 15, 0.7)}});

  // Puentes: tableros elevados. Primero su sombra sobre el agua (desplazada como la de algo a ~16 m), luego el canto
  // oscuro y el tablero claro, por encima de ríos, calles y vías.
  const puente: E = ['all', esLinea, esPuente];
  // Con los puentes en volumen, sus líneas se funden a escala de calle como las extrusiones.
  const rp = relevo && Boolean(o.puentes3d);
  const maxP = rp ? {maxzoom: RELEVO_EDIFICIOS[1]} : {};
  const fP = (max: number) => fundidoRelevo(rp, 12, 13, max);
  capas.push({id: id('puentes-sombra'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12, ...maxP,
    filter: ['all', puente, clase(...CALLES, 'rail', 'transit', 'path')],
    layout: {'line-cap': 'butt', 'line-join': 'round'},
    paint: {'line-color': c.sombra, 'line-width': anchoVia(1, 4), 'line-blur': metros(4),
      'line-translate': desplazamientoSombra(14), 'line-translate-anchor': 'map',
      'line-opacity': fP(noche ? 0.5 : 0.42)}});
  capas.push({id: id('puentes-canto'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12, ...maxP,
    filter: ['all', puente, clase(...CALLES, 'rail', 'transit', 'path')],
    layout: {'line-cap': 'butt', 'line-join': 'round'},
    paint: {'line-color': c.bordeTablero, 'line-width': anchoVia(1, 6), 'line-opacity': fP(1)}});
  capas.push({id: id('puentes-acera'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12, ...maxP,
    filter: ['all', puente, clase(...CALLES, 'path')],
    layout: {'line-cap': 'butt', 'line-join': 'round'},
    paint: {'line-color': c.acera, 'line-width': anchoVia(1, 4.5), 'line-opacity': fP(1)}});
  capas.push({id: id('puentes'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12, ...maxP,
    filter: ['all', puente, clase(...CALLES)],
    layout: {'line-cap': 'butt', 'line-join': 'round'},
    paint: {'line-color': mezcla(c.avenida, c.tablero, 0.4), 'line-width': anchoVia(1, 0), 'line-opacity': fP(1)}});
  capas.push({id: id('puentes-tren'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12, ...maxP,
    filter: ['all', puente, clase('rail', 'transit')],
    paint: {'line-color': noche ? '#4A4D55' : '#A39A90', 'line-width': metros(7), 'line-opacity': fP(1)}});
  capas.push({id: id('puentes-carril'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 14, ...maxP,
    filter: ['all', puente, clase('rail', 'transit')],
    paint: {'line-color': c.via, 'line-width': metros(5), 'line-dasharray': [0.2, 1.2], 'line-opacity': rp ? fundidoRelevo(true, 14, 15, 1) : fundido(14, 15)}});
  if (noche) {
    capas.push({id: id('puentes-luces'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12, ...maxP,
      filter: ['all', puente, clase(...CALLES)],
      paint: {'line-color': '#FFD08A', 'line-width': anchoVia(1.3), 'line-blur': anchoVia(0.8), 'line-opacity': fP(0.5)}});
  }

  // Edificios, primero en el suelo: oclusión de contacto (una orla oscura y difusa al pie) y sombra proyectada. La
  // sombra es la huella desplazada hacia el noroeste: por tramos de altura (un desplazamiento por tramo) y en cuatro
  // pasos por tramo, para que vaya pegada al edificio y se difumine al alejarse, como la de un prisma bajo sol alto.
  capas.push({id: id('contacto'), type: 'line', source: fc, 'source-layer': 'building', minzoom: 14, ...maxRelevo,
    filter: edificios, paint: {'line-color': c.ao, 'line-width': metros(4), 'line-blur': metros(4),
      'line-opacity': fundidoRelevo(relevo, 14, 15, noche ? 0.4 : 0.32)}});
  if (!noche) {
    // Hasta 110 m de altura de sombra (60 m de largo): con más largo (torres de 260 m, sombra de 143 m) la huella
    // desplazada se despegaba y salía como un rectángulo suelto sobre el agua.
    const tramos: [number, number, number][] = [[0, 12, 8], [12, 30, 20], [30, 70, 48], [70, 1e4, 110]];
    for (const [h0, h1, rep] of tramos) {
      for (const k of [0.25, 0.5, 0.75, 1]) {
        capas.push({id: id(`sombra-${h0}-${k}`), type: 'fill', source: fc, 'source-layer': 'building', minzoom: 13.5,
          ...maxRelevo, filter: ['all', edificios, ['>=', H, h0], ['<', H, h1]] as FilterSpecification,
          paint: {'fill-color': c.sombra, 'fill-antialias': false, 'fill-translate': desplazamientoSombra(rep * k),
            'fill-translate-anchor': 'map', 'fill-opacity': fundidoRelevo(relevo, 13.5, 14.5, 0.085)}});
      }
    }
  }

  // ── Volúmenes ─────────────────────────────────────────────────────────────────────
  // Cada edificio se apila en franjas que no se solapan (sin caras coplanarias entre capas, que parpadearían):
  //   planta baja (comercios, más oscura) · fachada · cornisa (París) · cubierta (mansarda de zinc, alero de teja o
  //   pretil de azotea), del color de los techos del aspecto, que al estar de frente al sol sale la más clara.
  // Tono por edificio con el id de OSM y la altura (sin azar: igual en cada fotograma), en mezcla continua entre los cinco
  // del aspecto; por encima de 40 m vira a hormigón claro y, pasados 90, a vidrio frío.
  const semillaTono: E = ['%', ['+', ['*', ['to-number', ['id'], 0], 37], ['round', ['*', H, 13.7]]], 100];
  const muro: E = ['interpolate', ['linear'], semillaTono, 0, a.muros[0], 25, a.muros[1], 50, a.muros[2], 75, a.muros[3], 100, a.muros[4]];
  const colorMuro: E = ['interpolate', ['linear'], H, 0, muro, 40, muro, 90,
    ['match', ['%', semillaTono, 2], 0, a.alto, a.vidrio], 220, a.vidrio];
  const techo: E = ['interpolate', ['linear'], ['%', ['*', semillaTono, 7], 100], 0, a.techos[0], 50, a.techos[1], 100, a.techos[2]];
  const conBanda: E = ['all', ['>=', H, 12], ['<', H, 60]];
  const banda: E = a.banda > 0 ? ['case', conBanda, a.banda, 0] : 0 as unknown as E;
  const cornisa: E = a.cornisa > 0 ? ['case', conBanda, a.cornisa, 0] : 0 as unknown as E;
  const conBajos: E = ['all', ['>=', H, 9], ['<', H0, 1]];
  const BAJOS = 4.2;
  const topeBajos: E = ['case', conBajos, ['+', H0, BAJOS], H0];
  const topeMuro: E = ['-', ['-', H, banda], cornisa];
  const topeCornisa: E = ['-', H, banda];
  const topeTecho: E = ['+', H, ['case', ['>', banda, 0], 0, 0.7]];
  const extrusion = (nombre: string, filtro: unknown[], base: E, alto: E, paint: Capa, minzoom = ZOOM_CIUDAD) => capas.push({
    id: id(nombre), type: 'fill-extrusion', source: fc, 'source-layer': 'building', minzoom, ...maxRelevo,
    filter: ['all', edificios, ...filtro] as FilterSpecification,
    paint: {'fill-extrusion-base': crecer(base), 'fill-extrusion-height': crecer(alto),
      'fill-extrusion-opacity': fundidoRelevo(relevo, minzoom, minzoom + 0.8), ...paint}});

  // Planta baja: escaparates y portales (de noche, comercios encendidos).
  extrusion('bajos', [conBajos], H0, topeBajos, {
    'fill-extrusion-color': noche ? ['match', ['%', semillaTono, 3], 0, '#6E5232', 1, '#3B3127', '#58462F'] : a.bajos,
    'fill-extrusion-vertical-gradient': true});
  // Fachada.
  const fachada: Capa = {'fill-extrusion-vertical-gradient': true};
  if (noche) {
    // Fachadas con ventanas: casas (< 15 m), oficinas y torres (> 60 m), con la variante también por edificio.
    fachada['fill-extrusion-pattern'] = ['step', H,
      ['image', 'ee-ventanas-casa'], 15, ['match', ['%', semillaTono, 2], 0, ['image', 'ee-ventanas-oficina'], ['image', 'ee-ventanas-casa']],
      30, ['image', 'ee-ventanas-oficina'], 60, ['image', 'ee-ventanas-torre']];
  } else fachada['fill-extrusion-color'] = colorMuro;
  extrusion('edificios', [], topeBajos, topeMuro, fachada);
  // Cornisa (balcón corrido bajo la mansarda), solo donde la hay.
  if (a.cornisa > 0) {
    extrusion('cornisas', [conBanda], topeMuro, topeCornisa, {
      'fill-extrusion-color': noche ? '#15171C' : mezcla(a.muros[1], '#6F6556', 0.38), 'fill-extrusion-vertical-gradient': false}, 14);
  }
  // Cubierta: mansarda o alero (banda) y azotea; de noche, oscura (tapa el patrón de ventanas que MapLibre pondría en el
  // techo de la fachada).
  extrusion('azoteas', [], topeCornisa, topeTecho, {
    'fill-extrusion-color': noche ? '#1A1D24' : techo, 'fill-extrusion-vertical-gradient': false});
  // Con banda (mansarda, alero), la cara de arriba es otra: el plano del tejado, más claro que el faldón (en París, el
  // zinc al sol sobre la mansarda en sombra). Una lámina de 0,3 m encima.
  if (a.banda > 0 && !noche) {
    extrusion('tejados', [conBanda], H, ['+', H, 0.3], {
      'fill-extrusion-color': ['interpolate', ['linear'], ['%', ['*', semillaTono, 3], 100], 0, mezcla(a.techos[0], '#E6E8EA', 0.42),
        100, mezcla(a.techos[2], '#E2E2DE', 0.36)], 'fill-extrusion-vertical-gradient': false}, 14);
  }
  return capas as unknown as LayerSpecification[];
};

/** ¿El estilo de este mapa lleva la ciudad 3D? */
export const hayCiudad3d = (map: MapLibre) => Boolean(map.getSource(FUENTE_CIUDAD));
