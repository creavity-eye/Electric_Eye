// Ciudades reales en 3D a partir de OpenStreetMap: las teselas vectoriales de OpenFreeMap (esquema OpenMapTiles, el
// mismo planeta que ya usa el estilo «Calles») traen la huella y la altura de cada edificio, las calles con su clase, los
// puentes y túneles, el agua, los parques y los usos del suelo de cualquier ciudad del mundo. Aquí se pintan con capas
// nativas de MapLibre (fill-extrusion, line, fill: baratas, en la GPU) con una paleta sobria de atlas:
//   · edificios extruidos con render_height / render_min_height (los marcados hide_3d no: son contornos cuyo volumen ya
//     dan sus building:part), en tonos de piedra y hormigón cálidos, más fríos cuanto más altos, con degradado vertical
//     (la base oscurece como una oclusión ambiental), un pretil claro en la azotea y sombra proyectada por el mismo sol
//     fijo de las piezas Three.js (sureste, src/estelas.ts);
//   · calles como cintas algo más oscuras que el suelo, con bordillo y una sombra corta que las levanta;
//   · agua con tinte de profundidad (canal más oscuro en el eje de los ríos), parques en verde salvia;
//   · puentes (brunnel=bridge) como tableros elevados: sombra desplazada sobre el agua, bordillo y tablero claro;
//   · variante de noche: fachadas oscuras con ventanas encendidas (patrón generado aquí), calles de sodio.
// Todo entra con fundido por zoom a partir de ~z12–13 y por debajo el atlas sigue igual.
// Esquema de campos: https://github.com/openmaptiles/openmaptiles/tree/master/layers (building, transportation, water,
// waterway, park, landuse, landcover). Datos © OpenStreetMap contributors · OpenMapTiles · OpenFreeMap.
import type {ExpressionSpecification, FilterSpecification, LayerSpecification, LightSpecification, Map as MapLibre,
  VectorSourceSpecification} from 'maplibre-gl';
import {SOL_AZIMUT, SOMBRA_POR_ALTURA} from './estelas';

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

// ── Luz ─────────────────────────────────────────────────────────────────────────────
/**
 * Luz de las extrusiones, la misma que la de las piezas Three.js (src/modelos3d.ts, iluminar): sol fijo en el mundo
 * (ancla 'map') desde el sureste (azimut 135°) y alto (a 29° del cénit: la sombra mide 0,55 veces la altura), luz cálida
 * #FFF1DC. De noche, luna fría y floja: con poca intensidad MapLibre aplana el sombreado y las ventanas siguen brillando.
 */
export const luzCiudad = (noche = false): LightSpecification => ({
  anchor: 'map',
  position: [1.15, SOL_AZIMUT, (Math.atan(SOMBRA_POR_ALTURA) * 180) / Math.PI],
  color: noche ? '#A9B9DA' : '#FFF1DC',
  intensity: noche ? 0.16 : 0.32,
});

// ── Paleta ──────────────────────────────────────────────────────────────────────────
type PaletaCiudad = {
  suelo: string; residencial: string; comercial: string; industrial: string; parque: string; bosque: string;
  agua: string; aguaHonda: string; calle: string; bordillo: string; avenida: string; autopista: string; senda: string;
  via: string; tablero: string; bordeTablero: string; sombra: string; piedra: string[]; alto: string; rascacielos: string;
  azotea: string; ao: string;
};

const mezcla = (a: string, b: string, k: number) => {
  const n = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [n(a), n(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
};

const paletaCiudad = (o: OpcionesCiudad): PaletaCiudad => {
  if (o.noche) {
    return {
      suelo: '#14161C', residencial: '#171A21', comercial: '#191B22', industrial: '#16181D', parque: '#121A16',
      bosque: '#101813', agua: '#0B1320', aguaHonda: '#060B14', calle: '#2B2721', bordillo: '#0E0F12',
      avenida: '#4A3B26', autopista: '#6A4E26', senda: '#23221F', via: '#3A3D46', tablero: '#5A4A33',
      bordeTablero: '#0A0B0D', sombra: '#000000', piedra: ['#272B35', '#2A2E37', '#242832', '#2C2F38', '#262A31'],
      alto: '#222838', rascacielos: '#1D2436', azotea: '#1A1D24', ao: '#000000',
    };
  }
  const suelo = o.tierra && /^#[0-9a-f]{6}$/i.test(o.tierra) ? o.tierra : '#F5E2D1';
  const agua = o.agua && /^#[0-9a-f]{6}$/i.test(o.agua) ? o.agua : '#C6D1CB';
  return {
    // Suelo de ciudad: la crema del atlas apenas agrisada (el asfalto y las aceras), para que no se lea como campo.
    suelo: mezcla(suelo, '#D9D2C8', 0.35),
    residencial: mezcla(suelo, '#D6CCBF', 0.42), comercial: mezcla(suelo, '#D3CBC4', 0.45),
    industrial: mezcla(suelo, '#C9C5BF', 0.5),
    // Verde salvia apagado: se lee como parque sin romper la paleta cálida.
    parque: '#C8D2AE', bosque: '#B5C59A',
    agua: mezcla(agua, '#AFC6C9', 0.5), aguaHonda: '#8FAEB5',
    // Calles: cintas de asfalto cálido algo más oscuras que el suelo, con bordillo más oscuro.
    calle: '#C3B9AD', bordillo: '#A69B8E', avenida: '#BBB0A3', autopista: '#B1A595', senda: '#D8CEC1', via: '#8E867D',
    tablero: '#CFC5B8', bordeTablero: '#82786C', sombra: '#3A2C20',
    // Fachadas: caliza, arenisca, hormigón… (se escoge por edificio) y, al subir, hormigón y vidrio más fríos.
    // Claros: la luz de MapLibre oscurece los muros (un hormigón #BCC3C8 salía gris plomo en las torres).
    piedra: ['#EFE5D6', '#E8DDCC', '#E3DACE', '#ECE0CE', '#E0D8CD'],
    alto: '#E9E4DB', rascacielos: '#DDE4E7', azotea: '#F4EEE4', ao: '#2E241B',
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
  const g = cv.getContext('2d')!;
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

const preparados = new WeakSet<MapLibre>();
/**
 * Pone en el mapa las imágenes de la ciudad (fachadas de noche). Se llama una vez por mapa, al crearlo: cada cambio de
 * estilo borra las imágenes y aquí se vuelven a poner en 'styledata', antes de que las teselas las pidan. No se usa el
 * resolvedor de imágenes que faltan: el mapa solo admite uno y ya es el de src/capas.ts; y con el evento
 * 'styleimagemissing' llegaban tarde (aviso «ee-ventanas-casa could not be loaded» y fachadas sin ventanas).
 */
export const prepararCiudad3d = (map: MapLibre) => {
  if (preparados.has(map)) return;
  preparados.add(map);
  const poner = () => {
    try {
      for (const v of VENTANAS) if (!map.hasImage(v)) map.addImage(v, fachadaNoche(v), {pixelRatio: 2});
    } catch {
      /* estilo aún sin cargar: llegará otro 'styledata' */
    }
  };
  map.on('styledata', poner);
  if (map.isStyleLoaded()) poner();
};

// ── Capas ───────────────────────────────────────────────────────────────────────────
type Capa = Record<string, unknown>;
const fc = FUENTE_CIUDAD;
const id = (s: string) => PREFIJO_CIUDAD + s;

/**
 * Capas de la ciudad 3D, de abajo arriba: suelo, usos del suelo, parques, agua, calles, vías, puentes, sombras y
 * edificios. Van encima del mapa base y debajo de las anotaciones de la pieza (frentes, rutas, rótulos).
 */
export const capasCiudad3d = (o: OpcionesCiudad = {}): LayerSpecification[] => {
  const c = paletaCiudad(o);
  const noche = Boolean(o.noche);
  const capas: Capa[] = [];
  const edificios = filtroEdificios(o);

  // Suelo de ciudad: un fondo que tapa el atlas a partir de z12. La costa de Natural Earth tiene cientos de metros de
  // error a escala de calle; con el suelo tapado, la orilla la dibuja el agua de OSM (que trae también el océano).
  capas.push({id: id('suelo'), type: 'background', minzoom: 11.5,
    paint: {'background-color': c.suelo, 'background-opacity': fundido(11.5, 12.6)}});
  // Usos del suelo: manzanas residenciales, comerciales, industriales… apenas tintadas (el barrio se lee sin ruido).
  capas.push({id: id('usos'), type: 'fill', source: fc, 'source-layer': 'landuse', minzoom: 11.5,
    filter: clase('residential', 'commercial', 'retail', 'industrial', 'railway', 'garages', 'cemetery', 'hospital',
      'school', 'university', 'college', 'stadium', 'pitch', 'playground', 'parking', 'quarter', 'neighbourhood'),
    paint: {
      'fill-color': ['match', ['get', 'class'], ['residential', 'quarter', 'neighbourhood'], c.residencial,
        ['commercial', 'retail', 'parking'], c.comercial, ['industrial', 'railway', 'garages'], c.industrial,
        ['cemetery', 'pitch', 'playground', 'stadium'], c.parque, c.residencial],
      'fill-opacity': fundido(11.5, 12.6, 0.9)}});
  // Parques, jardines, bosques urbanos (park + landcover grass/wood).
  capas.push({id: id('verde'), type: 'fill', source: fc, 'source-layer': 'landcover', minzoom: 11.5,
    filter: clase('grass', 'wood', 'farmland'),
    paint: {'fill-color': ['match', ['get', 'class'], 'wood', c.bosque, c.parque], 'fill-opacity': fundido(11.5, 12.6, 0.85)}});
  capas.push({id: id('parques'), type: 'fill', source: fc, 'source-layer': 'park', minzoom: 11.5,
    filter: ['==', ['geometry-type'], 'Polygon'],
    paint: {'fill-color': c.parque, 'fill-opacity': fundido(11.5, 12.6, 0.95), 'fill-antialias': true}});
  // Agua (ríos, lagos, dársenas, océano), sin los tramos en túnel.
  capas.push({id: id('agua'), type: 'fill', source: fc, 'source-layer': 'water', minzoom: 11.5,
    filter: ['!=', ['get', 'brunnel'], 'tunnel'],
    paint: {'fill-color': c.agua, 'fill-opacity': fundido(11.5, 12.6), 'fill-antialias': true}});
  // Profundidad: el eje de los ríos (waterway) se oscurece con un trazo ancho y difuminado, más honda el agua en el
  // centro del cauce y clara en las orillas. Arroyos y canales estrechos, solo una línea de agua.
  capas.push({id: id('cauce'), type: 'line', source: fc, 'source-layer': 'waterway', minzoom: 11.5,
    filter: ['all', clase('river'), ['!=', ['get', 'brunnel'], 'tunnel']],
    layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': c.aguaHonda, 'line-width': metros(140), 'line-blur': metros(110),
      'line-opacity': fundido(11.5, 12.6, noche ? 0.7 : 0.55)}});
  capas.push({id: id('arroyos'), type: 'line', source: fc, 'source-layer': 'waterway', minzoom: 12,
    filter: ['all', clase('stream', 'canal', 'drain', 'ditch'), ['!=', ['get', 'brunnel'], 'tunnel']],
    layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': c.agua, 'line-width': metrosMin(6, 1), 'line-opacity': fundido(12, 13)}});

  // Calles a nivel (sin túneles ni puentes): sombra corta (cinta levantada), bordillo y calzada.
  const aNivel: E = ['all', clase(...CALLES, 'path'), noTunel, ['!', esPuente]];
  capas.push({id: id('calles-sombra'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12.5,
    filter: ['all', clase(...CALLES), noTunel, ['!', esPuente]],
    layout: {'line-cap': 'butt', 'line-join': 'round'},
    paint: {'line-color': c.sombra, 'line-width': anchoVia(1, 2), 'line-blur': metros(2.5),
      'line-translate': desplazamientoSombra(1.2), 'line-translate-anchor': 'map',
      'line-opacity': fundido(12.5, 13.5, noche ? 0 : 0.14)}});
  capas.push({id: id('calles-bordillo'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12,
    filter: aNivel, layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': c.bordillo, 'line-width': anchoVia(1, 2.5), 'line-opacity': fundido(12, 13, noche ? 0.9 : 0.75)}});
  capas.push({id: id('calles'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12,
    filter: aNivel, layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {
      'line-color': ['match', ['get', 'class'], 'motorway', c.autopista, ['trunk', 'primary'], c.avenida, 'path', c.senda, c.calle],
      'line-width': anchoVia(), 'line-opacity': fundido(12, 13)}});
  if (noche) {
    // Alumbrado: halo de sodio sobre las vías principales (se suma al color de la calle).
    capas.push({id: id('alumbrado'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12,
      filter: ['all', clase('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'), noTunel],
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': '#FFB25A', 'line-width': anchoVia(1.6), 'line-blur': anchoVia(1.2),
        'line-opacity': ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 0.55, ['secondary', 'tertiary'], 0.4, 0.22]}});
  }
  // Vías de tren y metro en superficie: carril oscuro con traviesas.
  const tren: E = ['all', clase('rail', 'transit'), noTunel];
  capas.push({id: id('tren'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12,
    filter: ['all', tren, ['!', esPuente]],
    paint: {'line-color': c.via, 'line-width': metrosMin(3.2, 1.2), 'line-opacity': fundido(12, 13, 0.9)}});
  capas.push({id: id('tren-traviesas'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 14,
    filter: ['all', tren, ['!', esPuente]],
    paint: {'line-color': c.via, 'line-width': metros(5), 'line-dasharray': [0.2, 1.2], 'line-opacity': fundido(14, 15, 0.7)}});

  // Puentes: tableros elevados. Primero su sombra sobre el agua (desplazada como la de algo a ~16 m), luego el canto
  // oscuro y el tablero claro, por encima de ríos, calles y vías.
  capas.push({id: id('puentes-sombra'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12,
    filter: ['all', esPuente, clase(...CALLES, 'rail', 'transit', 'path')],
    layout: {'line-cap': 'butt', 'line-join': 'round'},
    paint: {'line-color': c.sombra, 'line-width': anchoVia(1, 4), 'line-blur': metros(4),
      'line-translate': desplazamientoSombra(16), 'line-translate-anchor': 'map',
      'line-opacity': fundido(12, 13, noche ? 0.5 : 0.4)}});
  capas.push({id: id('puentes-canto'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12,
    filter: ['all', esPuente, clase(...CALLES, 'rail', 'transit', 'path')],
    layout: {'line-cap': 'butt', 'line-join': 'round'},
    paint: {'line-color': c.bordeTablero, 'line-width': anchoVia(1, 5), 'line-opacity': fundido(12, 13)}});
  capas.push({id: id('puentes'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12,
    filter: ['all', esPuente, clase(...CALLES, 'path')],
    layout: {'line-cap': 'butt', 'line-join': 'round'},
    paint: {'line-color': c.tablero, 'line-width': anchoVia(1, 1.5), 'line-opacity': fundido(12, 13)}});
  capas.push({id: id('puentes-tren'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12,
    filter: ['all', esPuente, clase('rail', 'transit')],
    paint: {'line-color': noche ? '#4A4D55' : '#A39A90', 'line-width': metros(7), 'line-opacity': fundido(12, 13)}});
  capas.push({id: id('puentes-carril'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 14,
    filter: ['all', esPuente, clase('rail', 'transit')],
    paint: {'line-color': c.via, 'line-width': metros(5), 'line-dasharray': [0.2, 1.2], 'line-opacity': fundido(14, 15)}});
  if (noche) {
    capas.push({id: id('puentes-luces'), type: 'line', source: fc, 'source-layer': 'transportation', minzoom: 12,
      filter: ['all', esPuente, clase(...CALLES)],
      paint: {'line-color': '#FFD08A', 'line-width': anchoVia(1.3), 'line-blur': anchoVia(0.8), 'line-opacity': 0.5}});
  }

  // Edificios, primero en el suelo: oclusión de contacto (una orla oscura y difusa al pie) y sombra proyectada. La
  // sombra es la huella desplazada hacia el noroeste: por tramos de altura (un desplazamiento por tramo) y en tres pasos
  // por tramo, para que vaya pegada al edificio y se difumine al alejarse, como la de un prisma bajo sol alto.
  capas.push({id: id('contacto'), type: 'line', source: fc, 'source-layer': 'building', minzoom: 14,
    filter: edificios, paint: {'line-color': c.ao, 'line-width': metros(3), 'line-blur': metros(3),
      'line-opacity': fundido(14, 15, noche ? 0.4 : 0.22)}});
  if (!noche) {
    // Hasta 110 m de altura de sombra (60 m de largo) y en pasos de un cuarto: con más largo (torres de 260 m, sombra de
    // 143 m en tres pasos) la huella desplazada se despegaba y salía como un rectángulo suelto sobre el agua.
    const tramos: [number, number, number][] = [[0, 12, 8], [12, 30, 20], [30, 70, 48], [70, 1e4, 110]];
    for (const [a, b, rep] of tramos) {
      for (const k of [0.25, 0.5, 0.75, 1]) {
        capas.push({id: id(`sombra-${a}-${k}`), type: 'fill', source: fc, 'source-layer': 'building', minzoom: 13.5,
          filter: ['all', edificios, ['>=', H, a], ['<', H, b]] as FilterSpecification,
          paint: {'fill-color': c.sombra, 'fill-antialias': false, 'fill-translate': desplazamientoSombra(rep * k),
            'fill-translate-anchor': 'map', 'fill-opacity': fundido(13.5, 14.5, 0.06)}});
      }
    }
  }

  // Volúmenes. Tono por edificio (con el id de OSM y la altura, sin azar: igual en cada fotograma) entre cinco piedras;
  // por encima de 40 m vira a hormigón y a vidrio frío. Los muros se oscurecen hacia el pie (degradado vertical) y la luz
  // es la de las piezas 3D. La altura crece de 0 a la real entre z13 y z14,2 (los edificios «brotan» al acercarse).
  const tono: E = ['%', ['+', ['to-number', ['id'], 0], ['round', ['*', H, 7.3]]], 5];
  const piedra: E = ['match', tono, 0, c.piedra[0], 1, c.piedra[1], 2, c.piedra[2], 3, c.piedra[3], c.piedra[4]];
  const altura: E = ['interpolate', ['linear'], ['zoom'], ZOOM_CIUDAD, 0, ZOOM_CIUDAD + 1.2, H];
  const base: E = ['interpolate', ['linear'], ['zoom'], ZOOM_CIUDAD, 0, ZOOM_CIUDAD + 1.2, H0];
  const volumen: Capa = {id: id('edificios'), type: 'fill-extrusion', source: fc, 'source-layer': 'building',
    minzoom: ZOOM_CIUDAD, filter: edificios,
    paint: {
      'fill-extrusion-height': altura, 'fill-extrusion-base': base,
      'fill-extrusion-opacity': fundido(ZOOM_CIUDAD, ZOOM_CIUDAD + 0.8),
      'fill-extrusion-vertical-gradient': true,
    }};
  if (noche) {
    // Fachadas con ventanas: casas (< 15 m), oficinas y torres (> 60 m), con la variante también por edificio.
    (volumen.paint as Capa)['fill-extrusion-pattern'] = ['step', H,
      ['image', 'ee-ventanas-casa'], 15, ['match', ['%', tono, 2], 0, ['image', 'ee-ventanas-oficina'], ['image', 'ee-ventanas-casa']],
      30, ['image', 'ee-ventanas-oficina'], 60, ['image', 'ee-ventanas-torre']];
  } else {
    (volumen.paint as Capa)['fill-extrusion-color'] = ['interpolate', ['linear'], H,
      0, piedra, 40, piedra, 90, ['match', ['%', tono, 2], 0, c.alto, c.rascacielos], 220, c.rascacielos];
  }
  capas.push(volumen);
  // Azotea: un pretil de 0,8 m encima de cada volumen, más claro (grava, terrazas) de día y oscuro de noche (tapa el
  // patrón de ventanas que MapLibre pondría también en el techo). Desde z13,8, ya opaca a z14,4 (con la opacidad a medias
  // los techos de noche se veían con ventanas). Duplica los volúmenes, por eso no antes.
  capas.push({id: id('azoteas'), type: 'fill-extrusion', source: fc, 'source-layer': 'building', minzoom: 13.8,
    filter: ['all', edificios, ['>', H, 3]] as FilterSpecification,
    paint: {
      'fill-extrusion-color': noche ? c.azotea : ['match', ['%', tono, 3], 0, c.azotea, 1, mezcla(c.azotea, '#D9D3CA', 0.5), '#E7E2DA'],
      'fill-extrusion-height': ['+', H, 0.8], 'fill-extrusion-base': H,
      'fill-extrusion-opacity': fundido(13.8, 14.4), 'fill-extrusion-vertical-gradient': false,
    }});
  return capas as unknown as LayerSpecification[];
};

/** ¿El estilo de este mapa lleva la ciudad 3D? */
export const hayCiudad3d = (map: MapLibre) => Boolean(map.getSource(FUENTE_CIUDAD));
