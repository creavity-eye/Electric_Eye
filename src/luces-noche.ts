import type {ExpressionSpecification, LayerSpecification} from 'maplibre-gl';

/**
 * Noche a escala de región y de ciudad (estilos luces, noche-dramatica y noche; barrido de los 16 estilos, 15-11).
 *
 * 1. El Black Marble (NASA, VIIRS 2016) mide ~500 m por píxel: el nivel 8 de GIBS cae 1:1 en un cuadro a z6 (960 CSS ×2).
 *    Ampliado ×16 a z10 era una mancha amarilla con el centro de Nueva York QUEMADO a blanco (77 % del cuadro > 0,95;
 *    execution/medir_noche.py sobre el propio Black Marble ampliado). Se funde a 0 entre z7 y z8,8 y la luz sale de los
 *    datos de OpenStreetMap (OpenMapTiles de OpenFreeMap): el tejido urbano (usos residencial, comercial, industrial) con
 *    el brillo medio de la trama de calles que no se resuelve, y las calles encendidas, cada clase cuando la trae la
 *    tesela (autopistas desde z4, secundarias z9, terciarias z11, calles z13).
 *    Calibrado con fotos de la ISS de la misma ciudad (referencias/noche/FUENTES.md): Nueva York ISS035-E-8056 (2013,
 *    sodio: R/B de lo encendido 1,79), ISS053-E-239527 (2017, LED: 1,22) e ISS064-E-16772 (2020: 1,06); el Black Marble
 *    2016 de la misma ciudad da 1,43. El color de las luces sigue al del Black Marble (R/B ≈ 1,4) para que el relevo no
 *    cambie de tono; lo encendido es el 8–17 % del cuadro con detalle fino de calle (|Laplaciano| 14–37).
 * 2. Luna: el suelo de noche no es una lámina. La foto real del suelo (EOX Sentinel-2 cloudless) en gris y a la luz de la
 *    luna (ISS023-E-29061, luna llena sobre los Alpes: tierra a 0,12 de luminancia, sin color, con su relieve) da el
 *    detalle real del suelo que el relieve fijo (z ≤ 7) y una tinta plana no tienen a escala de región. Entra desde z5 con
 *    la ganancia del suelo del propio Black Marble (Congo 0,044, Andes 0,07) y sube a la de la luna llena a z9.
 */

/** Estilos de noche: llevan luna (foto del suelo a la luz de la luna). */
export const ESTILOS_NOCHE = ['luces', 'noche', 'noche-dramatica'] as const;
/** Estilos con luces de ciudad (el Black Marble de lejos, OSM de cerca). 'noche' (Warm Black) no lleva luces. */
export const ESTILOS_LUCES = ['luces', 'noche-dramatica'] as const;
export const esNoche = (id: string) => (ESTILOS_NOCHE as readonly string[]).includes(id);
export const conLuces = (id: string) => (ESTILOS_LUCES as readonly string[]).includes(id);

/**
 * Black Marble: entero hasta BM_PLENO (×2 de su dato); desde ahí deja de ser la imagen y pasa a ser solo la ENVOLVENTE de
 * la luz (cuánta luz hay en cada medio kilómetro: Manhattan más que Queens, el puerto más que el monte): opacidad
 * ENVOLVENTE y brillo comprimido a BRILLO_ENVOLVENTE (el centro de la ciudad, saturado en el dato, ya no quema a blanco)
 * hasta que las calles se resuelven (z13,5). El detalle lo ponen las calles de OSM encima.
 */
export const BM_PLENO = 7;
export const BM_FIN = 9;
export const ENVOLVENTE = 0.32;
export const BRILLO_ENVOLVENTE = 0.5;
/** Luces de OSM: entran desde LUCES_INI y están enteras en LUCES_PLENO (se cruzan con el Black Marble). */
export const LUCES_INI = 7;
export const LUCES_PLENO = 9;

const e = (x: unknown) => x as ExpressionSpecification;

/**
 * Opacidad del Black Marble con el zoom: la imagen mientras su dato alcanza; después, la envolvente, DEBAJO de las calles.
 * Probado encima (modulando las calles con la luz medida, 15-11): la ciudad quedaba tras un velo pardo, una niebla.
 */
// Con la luz urbana de datos (capaLuzUrbana, entera desde z8,8) la envolvente baja a CON_LUZ_URBANA de su valor: ya no
// hace falta para decir dónde está la ciudad y, entera, levantaba todo Nueva York a un beige lechoso (media del cuadro
// 0,33 a z10 frente a 0,14–0,25 de las fotos de la ISS; 16-11).
export const CON_LUZ_URBANA = 0.35;
export const opacidadBlackMarble = (op = 1) => e(['interpolate', ['linear'], ['zoom'], BM_PLENO, op, BM_FIN, +(ENVOLVENTE * op * CON_LUZ_URBANA).toFixed(4),
  12, +(ENVOLVENTE * op * 0.75 * CON_LUZ_URBANA).toFixed(4), 13.5, 0]);
/** Brillo máximo del Black Marble: entero mientras es la imagen, comprimido cuando es la envolvente. */
export const brilloBlackMarble = () => e(['interpolate', ['linear'], ['zoom'], BM_PLENO, 1, BM_FIN, BRILLO_ENVOLVENTE]);
/** Los círculos de ciudad de Natural Earth (luces sin red): solo de lejos. */
export const opacidadCiudadesNE = (op = 1) => e(['interpolate', ['linear'], ['zoom'], BM_PLENO, op, 8.8, 0]);

/**
 * Color de la luz de la calle (sRGB). R/B 1,40 y G/B 1,22: el tono medio de lo encendido en el Black Marble de Nueva
 * York y Marsella (1,30–1,43 / 1,14–1,24), entre el sodio de 2013 y el LED de 2017–2020 de las fotos de la ISS.
 */
export const LUZ_CALLE = '#F4D5AE';
/** Halo: más cálido, el sodio de la foto de la ISS de 2013 (R/B 1,8): la luz dispersa alrededor de las calles. */
export const LUZ_HALO = '#FFC48C';
/** Tejido urbano: el brillo medio de una trama de calles encendidas que no se resuelve (manzanas oscuras entre calles). */
export const LUZ_TEJIDO = '#D9A66A';

/**
 * Luz urbana a escala de región (servidor/luces-teselas.mjs): a z9–z12 la tesela de OpenMapTiles no trae las calles de
 * barrio (llegan a z12) y lo encendido era el 1–2 % del cuadro frente al 9–17 % de las fotos de la ISS. El servidor lee las
 * calles de dos niveles más abajo, acumula por área la fracción alumbrada de cada píxel (pasillo de cada clase × su brillo)
 * y la modula con el Black Marble (qué calles están encendidas de verdad: las carreteras rurales no). Ráster de 512 px con
 * la luz en el alfa; entra con el relevo del Black Marble y cede a las calles vectoriales cuando llegan las de barrio.
 */
export const FUENTE_LUZ_URBANA = 'luz-urbana';
/**
 * Tamaño declarado de la tesela de luz urbana (las imágenes son de 512): con 256, a zoom z se ve la tesela z+1, la del cuadro
 * de 1920 de la prueba y la que el vídeo a 1080 (pixelRatio 2) pinta 1:1 (scripts/prueba-luz-urbana.mjs 10).
 */
export const TESELA_LUZ_URBANA = 256;
export const RUTA_LUZ_URBANA = 'luz-urbana/{z}/{x}/{y}.png';
/**
 * Ruta de la luz urbana de cada estilo (servidor/luces-teselas.mjs, VARIANTES): «luces» lleva la mezcla de sodio y LED
 * expuesta como la foto de la ISS de 2020; «noche dramática», el alumbrado de sodio de 2013 (ISS035-E-8056: ámbar en el
 * 81 % de lo encendido, R/B 1,78) con su exposición más larga.
 */
export const rutaLuzUrbana = (id: string) => id === 'noche-dramatica' ? 'luz-urbana/sodio/{z}/{x}/{y}.png' : RUTA_LUZ_URBANA;
/** [zoom, opacidad] de la luz urbana: entra con el relevo del Black Marble, llena desde z8,8, cede a las calles a z12,5–13,5. */
export const RAMPA_LUZ_URBANA: [number, number][] = [[LUCES_INI + 0.5, 0], [8.8, 1], [12.3, 1], [13.5, 0]];
/**
 * Siempre entera, en todos los estilos de luces (17-11): la tesela ya es la foto expuesta (luz y velo de la cámara sobre la
 * ciudad; servidor/luces-teselas.mjs). Al 85 % en «noche dramática» dejaba pasar el 15 % del hormigón a la luz de la luna bajo
 * el velo y topaba las luces en 0,85: en el fotograma, ámbar 40 % y R/B 1,53 frente a 57 % y 1,64 con la tesela entera.
 */
export const capaLuzUrbana = (): LayerSpecification => ({
  id: 'luces-urbanas', type: 'raster', source: FUENTE_LUZ_URBANA, minzoom: LUCES_INI + 0.5, maxzoom: 13.6,
  paint: {'raster-fade-duration': 0, 'raster-resampling': 'linear',
    'raster-opacity': e(['interpolate', ['linear'], ['zoom'], ...RAMPA_LUZ_URBANA.flat()])},
} as LayerSpecification);

/** Usos del suelo que de noche están encendidos (OpenMapTiles, capa landuse). */
const USOS_LUZ = ['residential', 'commercial', 'retail', 'industrial', 'neighbourhood', 'railway', 'hospital', 'university', 'college'];

type ClaseLuz = {id: string; clases: string[]; min: number; nucleo: [number, number][]; brillo: number};
/**
 * Calles encendidas por clase: ancho del núcleo (zoom → px) y brillo relativo. Una autopista lleva más luminarias y más
 * tráfico (en las fotos de la ISS, las arterias son las rayas más blancas); las calles de barrio, finas y tenues. Ninguna a
 * pleno: fuera de las ciudades casi ninguna carretera está alumbrada (en las fotos de la ISS las autopistas entre ciudades
 * apenas se ven) y la tesela no dice si una carretera es urbana; la ciudad la marca el tejido encendido y la envolvente.
 */
const CLASES_LUZ: ClaseLuz[] = [
  {id: 'calle', clases: ['minor', 'service'], min: 12.5, nucleo: [[12.5, 0.4], [14, 0.9], [16, 2.4], [18, 7]], brillo: 0.5},
  {id: 'terciaria', clases: ['tertiary'], min: 10.5, nucleo: [[10.5, 0.4], [12, 0.8], [14, 1.6], [16, 4], [18, 11]], brillo: 0.55},
  {id: 'secundaria', clases: ['secondary'], min: 8.5, nucleo: [[8.5, 0.35], [10, 0.6], [12, 1.1], [14, 2.2], [16, 5], [18, 14]], brillo: 0.6},
  {id: 'principal', clases: ['primary', 'trunk'], min: 7, nucleo: [[7, 0.35], [9, 0.6], [11, 1], [13, 2], [15, 4.5], [17, 11], [18, 18]], brillo: 0.72},
  {id: 'autopista', clases: ['motorway'], min: 6, nucleo: [[6, 0.35], [9, 0.75], [11, 1.2], [13, 2.4], [15, 5.5], [17, 13], [18, 22]], brillo: 0.85},
];

const ancho = (pares: [number, number][], k = 1) => e(['interpolate', ['exponential', 1.6], ['zoom'], ...pares.flatMap(([z, w]) => [z, w * k])]);
/** Entra con el relevo del Black Marble (o desde el zoom en que la tesela trae la clase) y se queda. */
const entrada = (desde: number, max: number) => {
  const a = Math.max(desde, LUCES_INI);
  return e(['interpolate', ['linear'], ['zoom'], a, 0, Math.max(a + 0.8, LUCES_PLENO), max]);
};

/**
 * Opacidad del halo de una clase: como `entrada`, pero mientras la luz urbana de región está entera (hasta z12,3) el halo va
 * al 40 % (la difusión ya va en el ráster) y sube al pleno a z13,5. Paradas siempre crecientes (MapLibre rechaza el estilo
 * entero si no lo son: las clases que entran después de z12,3 llevan la entrada normal).
 */
export const haloCalle = (desde: number, max: number, k = 0.4) => {
  const a = Math.max(desde, LUCES_INI), b = Math.max(a + 0.8, LUCES_PLENO);
  if (b >= 12.3) return entrada(desde, max);
  return e(['interpolate', ['linear'], ['zoom'], a, 0, b, +(max * k).toFixed(4), 12.3, +(max * k).toFixed(4), 13.5, max]);
};

/**
 * Peso de las líneas vectoriales de las calles mientras la luz urbana de región está entera (z ≤ 12,3), sobre su pleno de
 * cerca. Las farolas ya van en el ráster como grano de puntos (servidor/luces-teselas.mjs, 17-11); una línea continua encima
 * (antes al 50 % el núcleo y al 40 % el halo) volvía la ciudad un plano de calles en crema: coherencia de lo encendido 0,68
 * frente a 0,39–0,49 de las fotos de la ISS de Nueva York (execution/medir_noche.py).
 */
export const NUCLEO_REGION = 0.04;
export const HALO_REGION = 0.04;

/**
 * Capas de las luces de ciudad (S: la fuente vectorial de la ciudad, FUENTE_CIUDAD de src/ciudad3d.ts). Van encima del suelo y del plano de
 * ciudad y debajo de las anotaciones (velo de foco, rutas, pines) y de los rótulos.
 * `fuerza`: 1 en 'luces' (todo el estilo es la luz); algo menos en 'noche-dramatica', que lleva más luna (solo en el tejido y las
 * calles vectoriales: la luz urbana de región es la foto expuesta y va siempre entera).
 */
export const capasLucesCiudad = (S: string, fuerza = 1): LayerSpecification[] => {
  const sinTunel = e(['!=', ['get', 'brunnel'], 'tunnel']);
  const capas: LayerSpecification[] = [
    // La luz urbana va SIEMPRE entera (17-11, noche-ambar-nuuk): su tesela ya es la exposición calibrada con la foto de la
    // ISS de su estilo, velo negro incluido (suelo·(1 − velo)·(1 − luz) + color·luz como UNA capa de alfa A,
    // servidor/luces-teselas.mjs). Al 85 % en noche dramática la luz bajaba ×0,85 y el suelo de la luna asomaba por el velo:
    // en el navegador el sodio salía crema (lo encendido R/B 1,50 y ámbar 35 % sin la cartela, frente a 1,67 / 62 % de la
    // misma tesela compuesta entera; ISS035-E-8056: 1,78 / 65 %). La «fuerza» del estilo queda para las líneas de cerca.
    capaLuzUrbana(),
    // Tejido urbano encendido: a z8–12 la trama de calles cae por debajo del píxel y se ve como un brillo medio; de cerca
    // (z ≥ 13, calles resueltas) se apaga: entre calles hay manzanas oscuras (Central Park negro en las fotos de la ISS).
    {id: 'luces-tejido', type: 'fill', source: S, 'source-layer': 'landuse', minzoom: LUCES_INI,
      filter: e(['in', ['get', 'class'], ['literal', USOS_LUZ]]),
      paint: {'fill-color': LUZ_TEJIDO, 'fill-antialias': true,
        // A z9–12 el tejido lo pone la luz urbana de datos (las calles de barrio de verdad, por área); aquí queda un fondo
        // tenue para los usos sin calles en la tesela fina.
        'fill-opacity': e(['interpolate', ['linear'], ['zoom'], LUCES_INI, 0, LUCES_PLENO, 0.3 * fuerza * CON_LUZ_URBANA * 0.4,
          11.5, 0.22 * fuerza * CON_LUZ_URBANA * 0.4, 13.5, 0])}},
  ];
  for (const c of CLASES_LUZ) {
    const filtro = e(['all', ['in', ['get', 'class'], ['literal', c.clases]], sinTunel, ['==', ['geometry-type'], 'LineString']]);
    // Halo: la luz que la calle echa a su alrededor (aceras, fachadas, aire húmedo), ancha y difusa.
    capas.push({id: `luces-halo-${c.id}`, type: 'line', source: S, 'source-layer': 'transportation', minzoom: Math.max(c.min, LUCES_INI) - 0.01,
      filter: filtro, layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': LUZ_HALO, 'line-width': ancho(c.nucleo, 2.6), 'line-blur': ancho(c.nucleo, 2),
        // El halo de lejos ya va en la luz urbana (difusión de ~150 m): las líneas lo ponen solo de cerca.
        'line-opacity': haloCalle(c.min, 0.2 * c.brillo * fuerza, HALO_REGION)}});
    // Núcleo: la fila de luminarias, fina y casi blanca.
    capas.push({id: `luces-calle-${c.id}`, type: 'line', source: S, 'source-layer': 'transportation', minzoom: Math.max(c.min, LUCES_INI) - 0.01,
      filter: filtro, layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': LUZ_CALLE, 'line-width': ancho(c.nucleo), 'line-blur': ancho(c.nucleo, 0.4),
        // De lejos la fila de luminarias también va en la luz urbana (por área): la línea entera encima la volvía un plano de
        // carreteras (rayas anchas sobre gris) en vez del brillo continuo de las fotos de la ISS.
        'line-opacity': haloCalle(c.min, Math.min(1, 0.95 * c.brillo * fuerza), NUCLEO_REGION)}});
  }
  return capas;
};

/** Ganancia de la luna por estilo: [zoom, brillo máximo de la foto] (MapLibre raster-brightness-max). */
const LUNA: Record<string, {ganancia: [number, number][]; saturacion: number; contraste: number}> = {
  // Luces: el suelo del Black Marble (Congo 0,044, Andes 0,07) hasta su relevo; de cerca, luna llena (0,12 en los Alpes).
  luces: {ganancia: [[5, 0.3], [7, 0.32], [9, 0.42]], saturacion: -0.85, contraste: 0.2},
  // Noche dramática: su relieve gris azulado hace de luna hasta z7 (relieve fijo); la foto lo releva.
  'noche-dramatica': {ganancia: [[5, 0.4], [9, 0.52]], saturacion: -0.8, contraste: 0.22},
  // Noche (Warm Black): la luna bajo su tinta cálida; el grano de la cobertura manda desde z14.
  noche: {ganancia: [[5, 0.42], [9, 0.6]], saturacion: -0.85, contraste: 0.2},
};

/** Valor de una rampa [zoom, valor] en z (lineal, constante fuera). */
const enZoom = (r: [number, number][], z: number) => {
  if (z <= r[0][0]) return r[0][1];
  for (let i = 1; i < r.length; i++) if (z <= r[i][0]) return r[i - 1][1] + (r[i][1] - r[i - 1][1]) * (z - r[i - 1][0]) / (r[i][0] - r[i - 1][0]);
  return r[r.length - 1][1];
};
/** Producto de dos rampas por zoom como una sola (MapLibre solo admite ['zoom'] en la interpolación de primer nivel). */
export const productoRampas = (a: [number, number][], b: [number, number][]): [number, number][] =>
  [...new Set([...a, ...b].map(([z]) => z))].sort((x, y) => x - y).map((z) => [z, +(enZoom(a, z) * enZoom(b, z)).toFixed(4)]);
const rampa = (r: [number, number][]) => e(['interpolate', ['linear'], ['zoom'], ...r.flat()]);

/**
 * Suelo a la luz de la luna (foto EOX del estilo Hiperreal en gris, apagada a la ganancia de la luna). `op`: opacidad
 * por zoom que decide el estilo (de lejos manda su propia tierra o el Black Marble, que ya trae el suelo). La base mundial
 * (z ≤ 5) cede a la de detalle entre z5,5 y z6,2, como en el estilo Hiperreal.
 */
export const capasLuna = (id: string, op: [number, number][]): LayerSpecification[] => {
  const l = LUNA[id];
  if (!l) return [];
  const paint = {'raster-fade-duration': 0, 'raster-resampling': 'linear', 'raster-saturation': l.saturacion,
    'raster-contrast': l.contraste, 'raster-brightness-min': 0, 'raster-brightness-max': rampa(l.ganancia)} as const;
  const relevo: [number, number][] = [[5.5, 0], [6.2, 1]];
  const base: [number, number][] = [[5.5, 1], [6.2, 0]];
  return [
    {id: 'luna-suelo-base', type: 'raster', source: 'img-hiperreal-base', maxzoom: 6.3,
      paint: {...paint, 'raster-opacity': rampa(productoRampas(op, base))}} as LayerSpecification,
    {id: 'luna-suelo', type: 'raster', source: 'img-hiperreal', minzoom: 5.5,
      paint: {...paint, 'raster-opacity': rampa(productoRampas(op, relevo))}} as LayerSpecification,
  ];
};
