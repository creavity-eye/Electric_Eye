import type {ExpressionSpecification, LayerSpecification} from 'maplibre-gl';

/**
 * Plano de ciudad en 2D sobre el atlas: calles por jerarquía (con borde), vías de tren, agua, parques, usos del suelo,
 * huellas de edificios planas, puentes resaltados y nombres de calles, barrios y lugares. Sale de las teselas
 * vectoriales de OpenFreeMap (esquema OpenMapTiles, datos de OpenStreetMap), las mismas que usa el estilo 'calles'.
 *
 * No es un estilo aparte: es una capa que se superpone al estilo activo (atlas, documental…) cuando la opción
 * `ciudad` está encendida y aparece sola al acercarse (zoom ≥ ~10,5, del todo a 11). A escala de país no cambia nada
 * y no descarga nada (MapLibre no pide teselas de una capa por debajo de su minzoom); al bajar a una ciudad, la tierra
 * y el agua de Natural Earth (tosca a esa escala) dan paso a la costa, los ríos y las calles reales de OSM con los
 * mismos colores del atlas. Así una pieza puede volar de un mapa del mundo a una calle sin cambiar de estilo.
 *
 * Convive con la ciudad 3D (src/ciudad3d.ts, opción `ciudad3d`): las dos leen la MISMA fuente vectorial
 * (FUENTE_CIUDAD de ciudad3d.ts: una sola descarga de teselas). Con las dos encendidas, el plano 2D va debajo de las
 * capas 3D (integrarCiudad lo pone antes de la primera 'ee-ciudad-…'): se ve entre z11 y ~z12,5 y el suelo de la
 * ciudad 3D lo tapa con un fundido al acercarse; los nombres de calles, barrios y lugares siguen encima (la 3D no
 * lleva rótulos). Así «Tokio en 3D» vuela del atlas al plano y del plano a los edificios sin saltos.
 * Esquema de campos: https://openmaptiles.org/schema/ (layers/<capa>/<capa>.yaml en GitHub).
 */
import {paletaTejadosHex} from '../servidor/tejados-region.mjs';
import {colorPuebloRegion, haciaSuelo} from './desierto-region';
import {ATRIBUCION_CIUDAD, FUENTE_CIUDAD, PREFIJO_CIUDAD as PREFIJO_3D, sueloRecortado} from './ciudad3d';

export {ATRIBUCION_CIUDAD};
/** Crédito corto para la línea de fuente del vídeo. */
export const CREDITO_CIUDAD = '© OpenStreetMap contributors';
/** Zoom desde el que el plano de ciudad está del todo (empieza a aparecer 0,6 niveles antes). */
export const ZOOM_PLANO = 11;
const ZOOM_CIUDAD = ZOOM_PLANO;
const Z0 = ZOOM_CIUDAD - 0.6;
/** Huellas planas de los edificios (debajo de la ciudad 3D cuando va encendida). */
export const CAPA_EDIFICIOS_2D = 'plano-edificios';
/** Prefijo de todas las capas de este módulo. */
export const PREFIJO_PLANO = 'plano-';

// ── Color ────────────────────────────────────────────────────────────────────────────────────────────────────────
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (v: number[]) => `#${v.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
const mezcla = (a: string, b: string, k: number) => {
  const [x, y] = [rgb(a), rgb(b)];
  return hex(x.map((v, i) => v + (y[i] - v) * k));
};
const por = (a: string, k: number) => hex(rgb(a).map((v) => v * k));
const luminancia = (a: string) => {
  const [r, g, b] = rgb(a);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};
const esHex = (s: string) => /^#[0-9a-f]{6}$/i.test(s);

export type ParamsCiudad = {
  /** Color de la tierra del estilo (hex). */
  tierra: string;
  /** Agua: la orilla del mar del atlas o el color de lagos del estilo (hex). */
  agua: string;
  /** Agua profunda del estilo (fondo del atlas), para dar al agua de ciudad un azul algo más vivo. */
  aguaFondo?: string;
  /** Tinta de los rótulos (hex). */
  tinta: string;
  /**
   * Verdes propios del estilo (parques y bosque de OSM) en vez de los derivados de la tierra. «Minimal» (16-11): los suyos eran
   * verde salvia (bosque 182, 198, 156) en un estilo gris y, sobre la selva del Congo a z14–17, la volvían verde (saturación
   * 0,02 a z10 → 0,05–0,13); Positron real pinta parque y bosque en gris verdoso (230, 233, 229) y (220, 224, 220).
   */
  verdes?: {verde: string; bosque: string};
  /**
   * Grises del casco de «minimal» (17-11, Marsella z17): Positron real (OpenFreeMap) pinta las manzanas residential
   * rgb(234, 234, 230) y los edificios rgb(234, 234, 229) con filo rgb(219, 219, 218), sin tejados de colores: con el 30 % de la
   * teja de la región cada edificio salía rosado y el casco era un mosaico (rayas 5,18 frente a 3,69 de Positron).
   */
  grises?: {urbano: string; edificio: string; edificioBorde: string};
  idioma: 'es' | 'en';
  /** Juegos de letra (pilas de glifos locales de public/fonts). */
  letra: {recta: string[]; media: string[]; cursiva: string[]; serifa: string[]};
  /** Escala de los rótulos (escalaPuntos: 1 en 16:9, menos en vertical). */
  esc?: number;
  /**
   * Estilo de foto (Hiperreal): la imagen de satélite ya trae suelo, agua, parques, calles y tejados. El plano no pinta
   * nada opaco encima (su fondo de tierra tapaba la foto con un gris-beige plano y el agua de OSM con un azul liso: el
   * despegue de Necoclí salía como un mapa vectorial, 10-11); solo pone los nombres de barrios, calles y ríos.
   */
  foto?: boolean;
  /**
   * Reel de lanzamiento (crítico 11-11, Necoclí): la ciudad se ve urbana (usos, calles, edificios) pero sin suelo opaco
   * (el beige plano con cortes rectos de tesela tapaba el terreno real) y sin rótulos de calle (torcidos y repetidos
   * junto a la plataforma). El mapa base (cobertura WorldCover, orilla, relieve) sigue debajo.
   */
  lanzamiento?: boolean;
  /** El estilo lleva cobertura del suelo gráfica (src/cobertura-suelo.ts) debajo del plano. */
  conCobertura?: boolean;
  /**
   * El suelo de debajo es la foto real con su cobertura de foto (estilo «tierra», 17-11): el plano no pone su tierra opaca
   * (fuera de las ciudades era hormigón: la selva del Congo a z14–17 una lámina gris verdosa, luz 0,57 frente a 0,18 de la
   * foto real del sitio, y el Sahara de Tamanrasset un plano gris sin arena) ni sus bosques y prados de OSM.
   * Las ciudades siguen siendo plano (usos urbanos, calles, edificios).
   */
  sobreFoto?: boolean;
  /**
   * Estilo de noche (src/luces-noche.ts): los usos urbanos van opacos, como manzanas oscuras entre calles encendidas, y el
   * grano de la cobertura queda DEBAJO (reubicarCobertura): su textura aérea de «construido» era de noche un cascajo rojizo
   * por toda la ciudad (barrido 15-11, Marsella z17); fuera de la ciudad (selva, monte) sigue el grano.
   */
  noche?: boolean;
  /**
   * Noche con luces de ciudad (luces, noche dramática): a escala de región la luz de las calles la ponen las capas de
   * src/luces-noche.ts; las autopistas y principales del plano, pintadas en crema, eran rayas anchas de «plano de
   * carreteras» encima del brillo de la ciudad (16-11). Allí van como asfalto apagado hasta que llegan las calles de barrio.
   */
  luces?: boolean;
  /** Hay imagen de satélite de alta resolución (z15–19, servidor/imagen-alta.mjs): la foto ya trae los edificios. */
  fotoAlta?: boolean;
  /**
   * Nombres de ciudades, pueblos y aldeas de OSM a escala de región (capasLugaresOsm, desde z7; 16-11). Lo decide el estilo
   * (LUGARES_OSM de src/estilos.ts) y la pieza (ciudades encendidas y sin «solo la historia»).
   */
  lugares?: boolean;
  /** Letra de los lugares de OSM si no es la del plano (el atlas: la Times cursiva negrita de sus ciudades). */
  letraLugares?: {ciudad: string[]; pueblo: string[]};
};

/**
 * Colores del plano a partir de la tierra y el agua del estilo: el mismo beige y el mismo azul del atlas, con las
 * calles en claro sobre manzanas un punto más oscuras (como un plano de atlas impreso). En estilos oscuros (noche,
 * luces) se invierte: calles algo más claras que el suelo.
 */
export const coloresCiudad = (p: ParamsCiudad) => {
  const tierra = esHex(p.tierra) ? p.tierra : '#F5E2D1';
  const agua0 = esHex(p.agua) ? p.agua : '#C6D1CB';
  const oscuro = luminancia(tierra) < 0.4;
  // El agua de la orilla del atlas es casi gris; a escala de ciudad, un poco hacia el fondo para que ríos y puertos
  // se lean azules sin salirse de la gama del atlas.
  const agua = p.aguaFondo && esHex(p.aguaFondo) ? mezcla(agua0, p.aguaFondo, 0.32) : agua0;
  const verde = p.verdes?.verde ?? (oscuro ? mezcla(tierra, '#3E5A3A', 0.5) : mezcla(tierra, '#A9BE8C', 0.5));
  const claro = oscuro ? mezcla(tierra, '#FFFFFF', 0.22) : mezcla(tierra, '#FFFFFF', 0.82);
  return {
    oscuro,
    suelo: tierra,
    urbano: p.grises?.urbano ?? (oscuro ? mezcla(tierra, '#FFFFFF', 0.04) : por(tierra, 0.975)),
    industria: oscuro ? mezcla(tierra, '#FFFFFF', 0.06) : mezcla(por(tierra, 0.95), '#B9B4B0', 0.25),
    verde,
    bosque: p.verdes?.bosque ?? (oscuro ? mezcla(verde, '#000000', 0.15) : mezcla(verde, '#6F8F5E', 0.3)),
    arena: mezcla(tierra, oscuro ? '#6B604A' : '#F3E6B9', 0.5),
    agua,
    orillaAgua: oscuro ? mezcla(agua, '#FFFFFF', 0.1) : por(agua, 0.9),
    edificio: p.grises?.edificio ?? (oscuro ? mezcla(tierra, '#FFFFFF', 0.1) : por(tierra, 0.87)),
    edificioBorde: p.grises?.edificioBorde ?? (oscuro ? mezcla(tierra, '#FFFFFF', 0.18) : por(tierra, 0.74)),
    calle: claro,
    calleBorde: oscuro ? mezcla(tierra, '#000000', 0.3) : por(tierra, 0.64),
    principal: oscuro ? mezcla(tierra, '#E9D9B5', 0.35) : mezcla(claro, '#FFE6B8', 0.55),
    principalBorde: oscuro ? mezcla(tierra, '#000000', 0.35) : por(tierra, 0.6),
    autopista: oscuro ? mezcla(tierra, '#E2A35E', 0.45) : '#F2C48B',
    autopistaBorde: oscuro ? mezcla(tierra, '#000000', 0.4) : '#B98654',
    puenteBorde: oscuro ? '#0A0A08' : '#4A3A2C',
    tren: oscuro ? mezcla(tierra, '#FFFFFF', 0.35) : '#8E8174',
    pista: oscuro ? mezcla(tierra, '#FFFFFF', 0.12) : por(tierra, 0.86),
    camino: oscuro ? mezcla(tierra, '#FFFFFF', 0.2) : por(tierra, 0.72),
    tinta: p.tinta,
    tintaSuave: oscuro ? mezcla(p.tinta, tierra, 0.25) : mezcla(p.tinta, tierra, 0.3),
    tintaAgua: oscuro ? mezcla(agua, '#FFFFFF', 0.55) : por(agua, 0.45),
    tintaVerde: oscuro ? mezcla(verde, '#FFFFFF', 0.55) : por(verde, 0.42),
    halo: oscuro ? por(tierra, 0.8) : mezcla(tierra, '#FFFFFF', 0.35),
  };
};

// ── Expresiones ──────────────────────────────────────────────────────────────────────────────────────────────────
const e = (x: unknown) => x as ExpressionSpecification;
/**
 * Nombre en el idioma del proyecto. Nunca el campo `name` a secas: puede venir en alfabeto cirílico, chino o árabe y
 * los glifos locales (public/fonts) solo cubren el latino, el griego y los signos; `name:latin` es la transcripción
 * que OpenMapTiles da siempre que hay nombre.
 */
// `name_en` de OpenMapTiles cae al `name` local cuando no hay inglés, y en esta compilación `name:latin` viene vacío: en
// Tokio salían rótulos en kanji (barrido global 11-11, «東京駅丸の内北口»). Solo se usa si su primer carácter es latino
// (comparación de cadenas: < U+0370, antes del griego); si no, nada.
const latino = (k: string) => ['case', ['<', ['coalesce', ['get', k], ''], '\u0370'], ['coalesce', ['get', k], ''], ''];
const primero = (a: unknown[], b: unknown[], c: unknown[]) => ['case', ['!=', a, ''], a, ['!=', b, ''], b, c];
/**
 * Rótulos del plano de ciudad: el nombre propio local de OSM (en alfabeto latino), igual en español y en inglés. Con
 * name:es primero, en Nueva York las estaciones salían traducidas («Calle 28», «Calle 34–Estación Penn») junto a las
 * calles sin traducción («West 29th Street»): dos idiomas en el mismo cuadro (revisión 12-11). Los nombres propios de
 * calles, barrios y monumentos se dejan como en el lugar; lo que la pieza escribe va en su idioma.
 */
const nombreLocal = () => e(primero(latino('name:latin'), latino('name_en'), latino('name')));
/** Aparece entre Z0 y ZOOM_CIUDAD (de 0 a `max`). */
const entrada = (max = 1) => e(['interpolate', ['linear'], ['zoom'], Z0, 0, ZOOM_CIUDAD, max]);
/** Ancho de línea en metros reales a partir de z, como en los planos impresos: se dobla en cada nivel de zoom. */
const ancho = (pares: [number, number][]) => e(['interpolate', ['exponential', 1.6], ['zoom'], ...pares.flat()]);
const clase = (...c: string[]) => e(['in', ['get', 'class'], ['literal', c]]);
// Agua intermitente (uadis del Sahara, ramblas): no es un río azul (barrido global 11-11, «Oued Tamanrasset» pintado
// como el Sena a z14). Se pinta como lecho seco.
const intermitente = e(['==', ['to-number', ['coalesce', ['get', 'intermittent'], 0]], 1]);
const sinTunel = e(['all', ['!=', ['get', 'brunnel'], 'tunnel'], ['!', intermitente]]);
const esPuente = e(['==', ['get', 'brunnel'], 'bridge']);
const esTunel = e(['==', ['get', 'brunnel'], 'tunnel']);
const linea = e(['==', ['geometry-type'], 'LineString']);
const poligono = e(['==', ['geometry-type'], 'Polygon']);

const S = FUENTE_CIUDAD;
/**
 * Sobre la foto (estilo «tierra», 17-11; barrido z17 en Járkov): el agua interior y los cauces de OSM iban en el azul de carta
 * (#123A5C) y un camino de tierra de una finca en el blanco de las calles, con su filo: una cinta azul de tramos rectos y una
 * raya blanca encima de la foto que ninguna foto real tiene. La foto real del sitio (Esri, misma geometría) da el arroyo casi
 * negro y verdoso entre la ribera (21, 36, 12) y la pista de tierra un punto más clara que el campo (83, 90, 64 frente a
 * 71, 85, 60). Sobre la foto el agua interior va en ese agua oscura con la orilla fundida, y las vías sin asfaltar como tierra
 * pisada translúcida, sin filo y con su ancho en metros.
 */
export const AGUA_FOTO = '#1E2B24';
export const TIERRA_PISADA = '#A49C82';
/** Colores de los usos del suelo del plano (sus clases de OpenMapTiles), hacia el suelo `ref` a la parte `d`. */
const pinturaUsos = (u: {industria: string; cementerio: string; militar: string; equipamiento: string; urbano: string}, d = 0, ref: ArrayLike<number> | null = null) => e(['match', ['get', 'class'],
  ['industrial', 'railway', 'garages', 'quarry'], haciaSuelo(u.industria, d, ref),
  ['cemetery'], haciaSuelo(u.cementerio, d, ref),
  ['military'], haciaSuelo(u.militar, d, ref),
  ['school', 'university', 'college', 'hospital', 'stadium'], haciaSuelo(u.equipamiento, d, ref),
  haciaSuelo(u.urbano, d, ref)]);
/** Vías sin asfaltar de OSM (OpenMapTiles: surface=unpaved; las pistas «track» lo son casi siempre). */
const sinAsfaltar = e(['any', ['==', ['get', 'surface'], 'unpaved'], ['==', ['get', 'class'], 'track']]);
type Capa = LayerSpecification;

/** Jerarquía de calles: clase, anchos (zoom → px) del relleno, colores. De menos a más importante (orden de pintado). */
const JERARQUIA = (k: ReturnType<typeof coloresCiudad>) => [
  {id: 'servicio', clases: ['service', 'track'], min: 14, w: [[14, 0.6], [16, 2.5], [18, 8]] as [number, number][],
    fill: k.calle, borde: k.calleBorde},
  {id: 'menor', clases: ['minor'], min: 12.5, w: [[12.5, 0.5], [14, 1.8], [16, 6.5], [18, 22]] as [number, number][],
    fill: k.calle, borde: k.calleBorde},
  {id: 'secundaria', clases: ['secondary', 'tertiary'], min: 11, w: [[11, 0.6], [13, 1.6], [15, 4.5], [17, 12], [18, 20]] as [number, number][],
    fill: k.principal, borde: k.principalBorde},
  {id: 'principal', clases: ['primary'], min: 10, w: [[10, 0.8], [12, 1.6], [14, 4], [16, 10], [18, 26]] as [number, number][],
    fill: k.principal, borde: k.principalBorde},
  {id: 'troncal', clases: ['trunk', 'motorway'], min: 9, w: [[9, 0.9], [11, 1.8], [13, 3.6], [15, 8], [17, 18], [18, 30]] as [number, number][],
    fill: k.autopista, borde: k.autopistaBorde},
];

/** Suelo: tierra de OSM, usos del suelo, parques. Va justo encima de la tierra de Natural Earth. */
export const capasCiudadSuelo = (p: ParamsCiudad): Capa[] => {
  const k = coloresCiudad(p);
  const usos = {industria: k.industria, cementerio: mezcla(k.verde, k.urbano, 0.5), militar: mezcla(k.industria, '#C9A9A0', 0.25),
    equipamiento: mezcla(k.urbano, '#E9D3B4', 0.35), urbano: k.urbano};
  return [
    // La tierra de Natural Earth es tosca a escala de calle (su costa yerra cientos de metros): el suelo del plano es esa
    // tierra ensanchada sobre un mar del color del agua de OSM, y la costa exacta la da el agua de OSM (capa 'water').
    // Nunca un fondo de tierra opaco: sin tesela tapaba el mar con un bloque de borde recto (Necoclí, 10-11).
    ...(p.sobreFoto ? [] : sueloRecortado(PREFIJO_PLANO, k.suelo, k.agua, entrada(), Z0)),
    {id: 'plano-usos', type: 'fill', source: S, 'source-layer': 'landuse', minzoom: Z0,
      filter: clase('residential', 'commercial', 'retail', 'industrial', 'railway', 'garages', 'school', 'university',
        'college', 'hospital', 'stadium', 'cemetery', 'military', 'quarry'),
      // Sobre la foto, los colores en metadata: en un desierto van hacia el color del casco de la región (actualizarPlanoDesierto).
      ...(p.sobreFoto ? {metadata: {'ee:usos': usos}} : {}),
      paint: {'fill-color': pinturaUsos(usos), 'fill-opacity': entrada(p.conCobertura && !p.noche ? 0.45 : p.sobreFoto ? 0.3 : 1)}}, // translúcido: deja ver la trama de la cobertura (Marsella z17 lisa)
    // Sobre la foto (17-11, Járkov Tierra z14): opaco, un caserío de OSM era una lámina crema de borde recto encima de la foto
    // y del tejido del pueblo de la cobertura; al 30 % la foto manda y el uso se adivina.
    // Sobre la foto (sobreFoto), los bosques y prados de OSM no van: la foto ya los trae y su velo plano apagaba el dosel de
    // la selva a z14 (nitidez 5,0 frente a 7,6 del estilo satélite en el mismo sitio).
    ...(p.sobreFoto ? [] : [{id: 'plano-cobertura', type: 'fill', source: S, 'source-layer': 'landcover', minzoom: Z0,
      filter: clase('grass', 'wood', 'farmland', 'sand', 'wetland'),
      // Con cobertura WorldCover debajo (textura y patrón reales por clase), los campos, bosques y prados de OSM van
      // translúcidos: opacos eran parcelas de color PLANO de kilómetros (barrido global 11-11, estepa de Járkov a z14–17).
      paint: {'fill-color': e(['match', ['get', 'class'], 'wood', k.bosque, 'sand', k.arena, 'farmland', mezcla(k.suelo, k.verde, 0.35), k.verde]),
        'fill-opacity': entrada(p.conCobertura ? 0.28 : 0.9)}} as Capa]),
    {id: 'plano-parques', type: 'fill', source: S, 'source-layer': 'park', minzoom: Z0,
      paint: {'fill-color': k.verde, 'fill-opacity': entrada(0.85)}},
    {id: 'plano-aeropuertos', type: 'fill', source: S, 'source-layer': 'aeroway', minzoom: Z0, filter: poligono,
      paint: {'fill-color': k.pista, 'fill-opacity': entrada(0.8)}},
  ];
};

/** Agua: mar, ríos, lagos y canales de OSM. Va encima del mar de Natural Earth (que se desvanece). */
export const capasCiudadAgua = (p: ParamsCiudad): Capa[] => {
  const k = coloresCiudad(p);
  // Sobre la foto, el agua interior en el agua oscura de la foto (AGUA_FOTO); el mar sigue siendo el del estilo.
  const aguaInt = p.sobreFoto ? AGUA_FOTO : k.agua;
  const aguaPoligono = p.sobreFoto ? e(['match', ['get', 'class'], 'ocean', k.agua, AGUA_FOTO]) : k.agua;
  return [
    // Ríos anchos y lagos de OSM ANTES de la escala de ciudad: entre z8 y z10,4 la tierra de Natural Earth (que incluye
    // los ríos) y la cobertura (agua = transparente) dejaban el Amazonas y el Negro en BEIGE con dos orillas azules
    // (barrido global 11-11, Manaos atlas z10). Solo interiores: el mar sigue siendo el del estilo.
    {id: 'plano-agua-interior', type: 'fill', source: S, 'source-layer': 'water', minzoom: 7.5,
      filter: e(['all', sinTunel, ['in', ['get', 'class'], ['literal', ['river', 'lake', 'pond']]]]),
      paint: {'fill-color': aguaInt, 'fill-antialias': true,
        'fill-opacity': e(['interpolate', ['linear'], ['zoom'], 7.5, 0, 8.5, 1])}},
    {id: 'plano-agua', type: 'fill', source: S, 'source-layer': 'water', minzoom: Z0,
      filter: e(['all', sinTunel, ['!=', ['get', 'class'], 'swimming_pool']]),
      // Sobre la foto (Tierra), el mar de OSM en el azul del estilo cede a escala de calle (z13 → z15) al agua fiel a la foto
      // (src/agua-viva.ts soloCalle, 23-11): donde el agua viva no llega (junto a la orilla) asomaba en una franja azul clara.
      paint: {'fill-color': aguaPoligono, 'fill-opacity': p.sobreFoto
        ? e(['interpolate', ['linear'], ['zoom'], Z0, 0, ZOOM_CIUDAD, 1, Math.max(13, ZOOM_CIUDAD + 0.1), 1, 15, ['match', ['get', 'class'], 'ocean', 0, 1]])
        : entrada(), 'fill-antialias': true}},
    // Sobre la foto (Tierra, 22-12, encargo sahara-croma) el lecho seco no se pinta: la foto ya lo trae. Con la arena de carta al
    // 75 % el uadi de Tamanrasset (Oued Tamanrasset, agua intermitente de OSM) era una lámina crema lisa a z14–17: saturación
    // 0,19 donde el estilo Satélite da 0,33 y Bing 0,47–0,50 en la misma ventana. Su trazo discontinuo sí queda (es el río).
    ...(p.sobreFoto ? [] : [{id: 'plano-agua-seca', type: 'fill', source: S, 'source-layer': 'water', minzoom: 9, filter: intermitente,
      paint: {'fill-color': k.arena, 'fill-opacity': e(['interpolate', ['linear'], ['zoom'], 9, 0, 10, 0.75]), 'fill-outline-color': k.orillaAgua}} as Capa]),
    {id: 'plano-cauces-secos', type: 'line', source: S, 'source-layer': 'waterway', minzoom: 11, filter: intermitente,
      paint: {'line-color': k.orillaAgua, 'line-opacity': 0.6, 'line-dasharray': [3, 2],
        'line-width': e(['interpolate', ['exponential', 1.5], ['zoom'], 11, 0.6, 16, 2])}},
    // Orilla: un filo un punto más oscuro, como el trazo de costa de un plano impreso.
    // Sobre la foto no hay trazo de carta: la orilla interior se funde con un filo difuso de ~3 m del agua oscura.
    p.sobreFoto
      ? {id: 'plano-agua-orilla', type: 'line', source: S, 'source-layer': 'water', minzoom: 13,
        filter: e(['all', sinTunel, ['!', ['in', ['get', 'class'], ['literal', ['swimming_pool', 'ocean']]]]]),
        paint: {'line-color': AGUA_FOTO, 'line-opacity': 0.7,
          'line-width': e(['interpolate', ['exponential', 2], ['zoom'], 13, 0.5, 17, 8, 20, 64]),
          'line-blur': e(['interpolate', ['exponential', 2], ['zoom'], 13, 0.5, 17, 8, 20, 64])}}
      : {id: 'plano-agua-orilla', type: 'line', source: S, 'source-layer': 'water', minzoom: 13,
        filter: e(['all', sinTunel, ['!=', ['get', 'class'], 'swimming_pool']]),
        paint: {'line-color': k.orillaAgua, 'line-width': ancho([[13, 0.4], [17, 1.2]]), 'line-opacity': 0.8}},
    {id: 'plano-cauces', type: 'line', source: S, 'source-layer': 'waterway', minzoom: Z0, filter: sinTunel,
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': aguaInt, 'line-opacity': entrada(), ...(p.sobreFoto ? {'line-blur': 1} : {}),
        'line-width': e(['interpolate', ['exponential', 1.5], ['zoom'],
          Z0, ['match', ['get', 'class'], 'river', 1.2, 'canal', 0.8, 0.3],
          14, ['match', ['get', 'class'], 'river', 4, 'canal', 2.5, 1],
          18, ['match', ['get', 'class'], 'river', 18, 'canal', 10, 3]])}},
  ];
};

/**
 * Hash determinista por edificio (id de OSM y altura) en 0–11. Antes «id % 8» con el id ×10 de OpenMapTiles: barrios
 * enteros en el mismo tono (Sevilla z15, crítico 11-11: manzanas blancas, naranjas y grises en bloque). Se reduce el id
 * módulo un primo antes de mezclar (los id de 11 cifras perdían bits al multiplicar) y se suma la altura.
 */
export const HASH_EDIFICIO = e(['%', ['+', ['*', ['%', ['floor', ['/', ['to-number', ['coalesce', ['id'], 0]], 10]], 99991], 7919],
  ['*', ['floor', ['coalesce', ['get', 'render_height'], 6]], 131]], 12]);
/** Tejados del relevo de la foto (12 casillas de servidor/tejados-region.mjs, la mezcla de la región del encuadre). */
export const colorTejadosFoto = (paleta: string[]) => e(['match', HASH_EDIFICIO, ...paleta.slice(0, 11).flatMap((c, i) => [i, c]), paleta[11]]);
/**
 * Edificios planos de los estilos gráficos: el color del plano con un 30 % del tejado de la región (variedad de pueblo
 * real, poco saturada); de noche u oscuro, el tono único del plano.
 */
export const colorEdificios2d = (base: string, paleta: string[] | null) =>
  paleta ? e(['match', HASH_EDIFICIO, ...paleta.slice(0, 11).flatMap((c, i) => [i, mezcla(base, c, 0.3)]), mezcla(base, paleta[11], 0.3)]) : base;

/**
 * Trazado: pistas, edificios planos, vías de tren y calles con borde (túneles debajo, puentes encima con su
 * propio filo oscuro). Va encima del relieve y de las fronteras, debajo de las anotaciones de la pieza.
 */
export const capasCiudadTrazado = (p: ParamsCiudad): Capa[] => {
  const k = coloresCiudad(p);
  const J = JERARQUIA(k);
  const capas: Capa[] = [
    // Pantalanes y espigones de OSM (transportation, clase pier: líneas y áreas), encima del agua y del color de las calles,
    // como en Positron y Liberty (17-11, barrido global, Marsella minimal z17: el Vieux-Port era una lámina gris con el muelle
    // recto y nada más —rayas 5,35, un solo eje de la FFT— y Positron real del mismo encuadre dibuja sus pantalanes —3,7—).
    // Ancho en metros (≈ 3 m a z17: base 2), nunca por debajo de 0,5 px.
    {id: 'plano-pantalanes-area', type: 'fill', source: S, 'source-layer': 'transportation', minzoom: 13,
      filter: e(['all', poligono, clase('pier')]), paint: {'fill-color': k.calle, 'fill-opacity': e(['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1])}},
    {id: 'plano-pantalanes', type: 'line', source: S, 'source-layer': 'transportation', minzoom: 13,
      filter: e(['all', linea, clase('pier')]), layout: {'line-cap': 'butt', 'line-join': 'round'},
      paint: {'line-color': k.calle, 'line-opacity': e(['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1]),
        'line-width': e(['interpolate', ['exponential', 2], ['zoom'], 13, 0.5, 14, 0.6, 18, 10, 20, 40])}},
    {id: 'plano-pistas', type: 'line', source: S, 'source-layer': 'aeroway', minzoom: 11, filter: e(['all', linea, clase('runway', 'taxiway')]),
      paint: {'line-color': k.pista, 'line-width': e(['interpolate', ['exponential', 1.6], ['zoom'], 11,
        ['match', ['get', 'class'], 'runway', 2, 0.5], 17, ['match', ['get', 'class'], 'runway', 70, 18]])}},
    {id: CAPA_EDIFICIOS_2D, type: 'fill', source: S, 'source-layer': 'building', minzoom: 13.5, metadata: {'ee:base': k.edificio, 'ee:sinTejados': Boolean(p.grises)},
      paint: {'fill-color': colorEdificios2d(k.edificio, k.oscuro || p.grises ? null : paletaTejadosHex(-5, 40)), 'fill-opacity': e(['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.5, 1]),
        'fill-outline-color': k.edificioBorde}},
  ];
  // Túneles: solo el borde discontinuo y un relleno pálido (se adivinan, no compiten con la calle de arriba).
  for (const c of J) {
    capas.push({id: `plano-tunel-${c.id}`, type: 'line', source: S, 'source-layer': 'transportation', minzoom: Math.max(c.min, 13),
      filter: e(['all', esTunel, clase(...c.clases)]),
      paint: {'line-color': c.borde, 'line-opacity': 0.45, 'line-dasharray': [1.5, 1], 'line-width': ancho(c.w)}});
  }
  // Calles a ras de suelo: primero todos los bordes, luego todos los rellenos (los cruces quedan limpios).
  const suelo = e(['all', ['!', ['in', ['get', 'brunnel'], ['literal', ['bridge', 'tunnel']]]]]);
  // Red troncal desde su propio zoom (15-11, barrido de los 16 estilos: a z10 ningún estilo dibujaba una carretera y en
  // «minimal» Nueva York era tierra pálida vacía, nitidez 2,4; un mapa claro profesional de la misma escala —USGS Topo
  // z10, dominio público— da 19–30 con sus autopistas y troncales). Autopistas desde z9 y principales desde z10, con un
  // fundido de 0,8 niveles; el resto del plano sigue entrando a z10,4–11.
  const mayor = (c: {id: string}) => c.id === 'troncal' || c.id === 'principal';
  // Y con su BORDE desde ese mismo zoom (16-11, encargo cartografia-rotulos): a z10 la autopista crema de 1,3 px sobre el papel
  // crema no se leía (documental y atlas de Nueva York: contraste 0,28 y 0,33 frente a 0,62 de National Geographic real, cuya
  // red troncal es un trazo con filo oscuro; Positron real también la perfila: highway_motorway_casing desde z6). El filo, el
  // de escala de calle; en las noches con luces, apagado como su relleno.
  const opMayor = (c: {min: number}) => (p.luces
    ? e(['interpolate', ['linear'], ['zoom'], c.min, 0, c.min + 0.8, 0.2, 12.3, 0.2, 13.5, 1])
    : e(['interpolate', ['linear'], ['zoom'], c.min, 0, c.min + 0.8, 1]));
  // Sobre la foto, lo que no es asfalto no es una calle blanca con filo: va aparte como tierra pisada (TIERRA_PISADA).
  const conFiltroFoto = (f: ExpressionSpecification) => (p.sobreFoto ? e(['all', f, ['!', sinAsfaltar]]) : f);
  for (const c of J) {
    capas.push({id: `plano-borde-${c.id}`, type: 'line', source: S, 'source-layer': 'transportation', minzoom: mayor(c) ? c.min : Math.max(c.min, 12),
      filter: conFiltroFoto(e(['all', suelo, clase(...c.clases)])), layout: {'line-cap': 'butt', 'line-join': 'round'},
      paint: {'line-color': c.borde, 'line-width': e(['interpolate', ['exponential', 1.6], ['zoom'],
        ...c.w.flatMap(([z, w]) => [z, w * 1.45 + (z >= 14 ? 0.8 : 0.4)])]),
        ...(mayor(c) ? {'line-opacity': opMayor(c)} : {})}});
  }
  for (const c of J) {
    capas.push({id: `plano-calle-${c.id}`, type: 'line', source: S, 'source-layer': 'transportation', minzoom: mayor(c) ? c.min : Math.max(c.min, Z0),
      filter: conFiltroFoto(e(['all', suelo, clase(...c.clases)])), layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': c.fill, 'line-width': ancho(c.w),
        'line-opacity': mayor(c) ? opMayor(c) : entrada()}});
  }
  // Tierra pisada sobre la foto: ~2,5 m de ancho real (base 2), translúcida y sin filo, un punto más clara que el campo.
  if (p.sobreFoto) {
    capas.push({id: 'plano-foto-tierra-pisada', type: 'line', source: S, 'source-layer': 'transportation', minzoom: 13,
      filter: e(['all', suelo, linea, sinAsfaltar, clase(...J.flatMap((c) => c.clases))]), layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': TIERRA_PISADA, 'line-opacity': e(['interpolate', ['linear'], ['zoom'], 13, 0, 14, 0.35]),
        'line-width': e(['interpolate', ['exponential', 2], ['zoom'], 13, 0.4, 17, 6, 20, 48]), 'line-blur': 1}});
  }
  // Caminos y peatonales.
  capas.push({id: 'plano-caminos', type: 'line', source: S, 'source-layer': 'transportation', minzoom: 15,
    filter: e(['all', sinTunel, clase('path')]),
    paint: {'line-color': k.camino, 'line-width': ancho([[15, 0.6], [18, 2]]), 'line-dasharray': [2, 1.2]}});
  // Tren: línea gris con traviesas claras a partir de z14 (como en los planos impresos). Metro en túnel, fuera.
  const tren = e(['all', sinTunel, ['in', ['get', 'class'], ['literal', ['rail', 'transit']]]]);
  capas.push(
    {id: 'plano-tren', type: 'line', source: S, 'source-layer': 'transportation', minzoom: 11, filter: tren,
      paint: {'line-color': k.tren, 'line-opacity': entrada(),
        'line-width': ancho([[11, e(['match', ['get', 'subclass'], 'rail', 0.8, 0.5]) as unknown as number], [15, 2.2], [18, 4]])}},
    {id: 'plano-tren-traviesas', type: 'line', source: S, 'source-layer': 'transportation', minzoom: 14,
      filter: e(['all', tren, ['==', ['get', 'subclass'], 'rail']]),
      paint: {'line-color': k.calle, 'line-width': ancho([[14, 0.8], [18, 2.4]]), 'line-dasharray': [3, 3]}},
  );
  // Puentes: sombra desplazada, filo oscuro marcado y relleno: se leen sobre el agua y sobre otras calles.
  const puenteCalle = e(['all', esPuente, clase(...J.flatMap((c) => c.clases))]);
  const mas = (extra: number, factor: number) => e(['interpolate', ['exponential', 1.6], ['zoom'],
    11, ['+', extra, ['*', factor, ['match', ['get', 'class'], ['motorway', 'trunk'], 1.8, 'primary', 1.6, ['secondary', 'tertiary'], 1.2, 0.8]]],
    14, ['+', extra, ['*', factor, ['match', ['get', 'class'], ['motorway', 'trunk'], 6, 'primary', 5.5, ['secondary', 'tertiary'], 4.5, 2.5]]],
    16, ['+', extra, ['*', factor, ['match', ['get', 'class'], ['motorway', 'trunk'], 14, 'primary', 13, ['secondary', 'tertiary'], 10, 6]]],
    18, ['+', extra, ['*', factor, ['match', ['get', 'class'], ['motorway', 'trunk'], 40, 'primary', 34, ['secondary', 'tertiary'], 28, 18]]]]);
  capas.push(
    {id: 'plano-puente-sombra', type: 'line', source: S, 'source-layer': 'transportation', minzoom: 12, filter: puenteCalle,
      layout: {'line-cap': 'butt', 'line-join': 'round'},
      paint: {'line-color': '#000000', 'line-opacity': k.oscuro ? 0.5 : 0.22, 'line-blur': 2, 'line-width': mas(2, 1.5),
        'line-translate': [1.5, 2.5], 'line-translate-anchor': 'viewport'}},
    {id: 'plano-puente-borde', type: 'line', source: S, 'source-layer': 'transportation', minzoom: 11, filter: puenteCalle,
      layout: {'line-cap': 'butt', 'line-join': 'round'},
      paint: {'line-color': k.puenteBorde, 'line-opacity': entrada(), 'line-width': mas(1.6, 1.35)}},
    {id: 'plano-puente', type: 'line', source: S, 'source-layer': 'transportation', minzoom: 11, filter: puenteCalle,
      layout: {'line-cap': 'butt', 'line-join': 'round'},
      paint: {'line-color': e(['match', ['get', 'class'], ['motorway', 'trunk'], k.autopista, ['primary', 'secondary', 'tertiary'], k.principal, k.calle]),
        'line-opacity': entrada(), 'line-width': mas(0, 1)}},
    // Puentes de tren: el mismo filo oscuro.
    {id: 'plano-puente-tren', type: 'line', source: S, 'source-layer': 'transportation', minzoom: 12,
      filter: e(['all', esPuente, ['in', ['get', 'class'], ['literal', ['rail', 'transit']]]]),
      paint: {'line-color': k.puenteBorde, 'line-width': ancho([[12, 2], [15, 5], [18, 9]])}},
  );
  return capas;
};

/** Zoom en que la foto de satélite del estilo foto (EOX Sentinel-2, 10 m/px) deja de dar detalle propio. */
export const ZOOM_FIN_FOTO = 13.4; // a z14 con inclinación la foto ya se emborrona (después del barrido, Chamonix z14)
/**
 * Relevo de la foto a escala de calle (estilos foto sin imagen de alta resolución): asfalto de las calles y tejados de
 * OSM extruidos con su altura (luz y sombra del mapa), en tonos de tejado reales mezclados (zinc, teja, hormigón, grava)
 * y nunca un color plano único. Entra de ZOOM_FIN_FOTO a +1 sobre la foto que se emborrona.
 */
export const capasRelevoFoto = (p: ParamsCiudad): Capa[] => {
  const J = JERARQUIA(coloresCiudad(p));
  const z0 = ZOOM_FIN_FOTO, z1 = ZOOM_FIN_FOTO + 1;
  const fundido = (max: number) => e(['interpolate', ['linear'], ['zoom'], z0, 0, z1, max]);
  // Asfalto gastado y algo translúcido (ronda 2: en Tamanrasset las calles salían NEGRAS y pesadas sobre la arena; el
  // asfalto real visto desde el aire es gris medio y toma polvo del suelo).
  const asfalto = e(['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], '#6A6762', ['secondary', 'tertiary'], '#77736D', '#837E77']);
  // Pueblo real (13-11, «Necoclí, meseta crema»): las calles y los edificios BAJOS los pinta el tejido urbano de la
  // cobertura (servidor/pueblo-teselas.mjs: ancho real, tierra o asfalto según la región, tejado medido por edificio, faldones
  // y sombra con el sol). Aquí solo quedan las vías asfaltadas grandes y los edificios de más de 12 m (los que de verdad se
  // levantan): el mosaico ee-tejados claro sobre cada casa de 4 m volvía el casco una meseta crema en los planos oblicuos.
  const suelo = e(['all', ['!', ['in', ['get', 'brunnel'], ['literal', ['tunnel']]]], ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary']]],
    ['in', ['get', 'class'], ['literal', J.flatMap((c) => c.clases)]]]);
  const h = e(['coalesce', ['get', 'render_height'], 6]);
  const extruido = {'fill-extrusion-opacity': fundido(0.92),
    'fill-extrusion-height': e(['interpolate', ['linear'], ['zoom'], z0, 0, z1, h]),
    'fill-extrusion-base': e(['interpolate', ['linear'], ['zoom'], z0, 0, z1, ['coalesce', ['get', 'render_min_height'], 0]]),
    'fill-extrusion-vertical-gradient': true};
  return [
    {id: 'plano-foto-calles', type: 'line', source: S, 'source-layer': 'transportation', minzoom: z0, filter: suelo,
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': asfalto, 'line-opacity': fundido(0.62),
        'line-width': e(['interpolate', ['exponential', 1.6], ['zoom'], 14, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 3.5, ['secondary', 'tertiary'], 2.5, 1.4],
          18, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 34, ['secondary', 'tertiary'], 24, 14]])}},
    // Tejados con el mosaico ee-tejados (src/ciudad3d.ts) anclado al mapa, nunca un color por rasgo: a z14–15 las teselas
    // funden los edificios de una manzana o un barrio en un solo polígono (Sevilla z15: 13 rasgos en medio cuadro) y con
    // un tono por rasgo el barrio entero salía de un solo color. Con el mosaico cada parcela cae en otro tono.
    {id: 'plano-foto-edificios', type: 'fill-extrusion', source: S, 'source-layer': 'building', minzoom: z0,
      filter: e(['>', ['coalesce', ['get', 'render_height'], 0], 12]),
      paint: {'fill-extrusion-pattern': 'ee-tejados', ...extruido}},
  ];
};

/**
 * Tejados de la región del encuadre (servidor/tejados-region.mjs) en los edificios de la foto y de los planos gráficos:
 * teja en el Mediterráneo, azoteas y adobe en el Magreb, zinc y fibrocemento en el trópico, pizarra en el norte…
 * Llamar en cada fotograma: solo cambia la pintura cuando el encuadre pasa a otra región (sin coste si no).
 */
let regionTejados = '';
export const actualizarTejadosRegion = (map: import('maplibre-gl').Map, lon: number, lat: number) => {
  const paleta = paletaTejadosHex(lon, lat);
  const clave = paleta.join('');
  const foto = map.getLayer('plano-foto-edificios'), plano = map.getLayer(CAPA_EDIFICIOS_2D);
  if (!foto && !plano) return;
  if (clave === regionTejados && (map as unknown as {__tejados?: string}).__tejados === clave) return;
  regionTejados = clave;
  (map as unknown as {__tejados?: string}).__tejados = clave;
  if (foto) map.setPaintProperty('plano-foto-edificios', 'fill-extrusion-color', colorTejadosFoto(paleta) as never);
  if (plano) {
    const base = (plano as {metadata?: Record<string, unknown>}).metadata?.['ee:base'];
    if ((plano as {metadata?: Record<string, unknown>}).metadata?.['ee:sinTejados']) return;
    if (typeof base === 'string' && !base.startsWith('rgba') && base.startsWith('#')) map.setPaintProperty(CAPA_EDIFICIOS_2D, 'fill-color', colorEdificios2d(base, oscuroHex(base) ? null : paleta) as never);
  }
};
/**
 * Velo de los usos del plano sobre la foto (Tierra) en un desierto (22-12): hacia la cromaticidad del casco de la región
 * (src/desierto-region.ts colorPuebloRegion, la de los tejados medidos) a su misma luz, a la parte `d` (escena de desierto del
 * lugar, cuantizada a 1/20). Llamar en cada fotograma: fuera de un desierto (d = 0) no toca nada y el estilo queda como se construyó.
 * La tierra pisada (#A49C82) y las huellas de los edificios (con el 30 % de los tejados de la región) no se tocan: medido, quitarlas
 * o llevarlas al suelo de la región no movía la arena de Tamanrasset (±0,007 de saturación).
 */
export const actualizarPlanoDesierto = (map: import('maplibre-gl').Map, lon: number, lat: number, d: number) => {
  const usos = map.getLayer('plano-usos') as {metadata?: Record<string, unknown>} | undefined;
  const base = usos?.metadata?.['ee:usos'] as Parameters<typeof pinturaUsos>[0] | undefined;
  if (!base) return;
  const q = Math.round(Math.max(0, Math.min(1, d)) * 20) / 20, ref = q > 0 ? colorPuebloRegion(lon, lat).map(Math.round) : null;
  const pintura = pinturaUsos(base, q, ref);
  // Solo si cambia (lo pintado se compara con lo que toca: un estilo recién montado vuelve a sus colores de base).
  if (JSON.stringify(map.getPaintProperty('plano-usos', 'fill-color')) !== JSON.stringify(pintura)) map.setPaintProperty('plano-usos', 'fill-color', pintura as never);
};
const oscuroHex = (h: string) => { const v = parseInt(h.slice(1, 7), 16); return ((v >> 16) * 0.2126 + ((v >> 8) & 255) * 0.7152 + (v & 255) * 0.0722) < 90; };

/** Rótulos: ríos, parques, calles, barrios y lugares de interés. Van debajo de los rótulos y textos de la pieza. */
/**
 * Lugares de interés que se rotulan: rango alto, con nombre y sin accesos ni andenes (barrido global 11-11, Tokio z17:
 * «Tokyo Station Yaesu South Gate» tres veces y «Marunouchi South Gate» dos: cada puerta de la estación es un POI).
 */
const POI_UTIL = e(['all', ['<=', ['coalesce', ['get', 'rank'], 99], 12], ['has', 'name'],
  ['!', ['in', ['coalesce', ['get', 'subclass'], ''], ['literal', ['entrance', 'subway_entrance', 'train_station_entrance', 'platform', 'stop_position', 'bus_stop', 'halt']]]],
  ['!', ['in', ['coalesce', ['get', 'class'], ''], ['literal', ['entrance', 'bus']]]],
  // Solo hitos (queja 12-11, Nueva York z16: «New York Hair Transplant Center», «One Medical», clínicas y peluquerías por
  // todo el cuadro): monumentos, museos, templos, castillos, estadios, estaciones y universidades; nada de comercios,
  // consultas, colegios ni bares, que en un mapa de ciudad desde el aire no se leen ni orientan.
  // Revisión 12-11: ni universidades, ni teatros, ni estaciones de metro («CUNY Graduate Center», «Academia Estadounidense
  // de Arte Dramático», «34th Street–Herald Square»): solo hitos de rango alto.
  ['<=', ['coalesce', ['get', 'rank'], 99], 3],
  ['in', ['coalesce', ['get', 'class'], ''], ['literal', ['attraction', 'museum', 'castle', 'place_of_worship', 'stadium',
    'monument', 'town_hall', 'zoo']]]]);
/**
 * Lugares de OSM a escala de región (16-11, encargo cartografia-rotulos). Positron real (OpenFreeMap, capturado con el mismo
 * MapLibre en el mismo punto, zoom e inclinación: scripts/qa/referente-openfreemap.mjs) nombra a z10 en Nueva York ~45
 * ciudades, pueblos y aldeas (Paterson, Clifton, Hackensack, Jersey City, Bayonne, Elizabeth…) y en Marsella sus villas
 * (Aubagne, Martigues, La Ciotat…); nuestros estilos solo los ~4 de Natural Earth y el cuadro era un papel sin nombres.
 * Jerarquía tipográfica de Positron (label_city/label_town/label_village): ciudad > pueblo > aldea en tamaño (×1,2 por
 * nivel), negro sobre halo del papel, punto hasta z10 y el nombre encima del punto. Las ciudades que Natural Earth ya
 * rotula (OpenMapTiles les da su scalerank: rank ≤ 10) quedan fuera, nunca dos nombres para un punto; la capa va DEBAJO
 * de las ciudades del mapa base (pierde las colisiones) y bajo un texto, una placa o un panel de la pieza se apaga
 * (feature-state 'tapada', src/capas.ts lugaresTapados). Mismo nombre propio local en ES y EN (nombreLocal), como los
 * barrios: «Jersey City» y no «Ciudad de Jersey» junto a «New Rochelle».
 */
export const CAPA_LUGARES_OSM = 'plano-rotulo-lugar';
/** Zoom desde el que entran ciudades y pueblos (las aldeas, en su capa, desde LUGARES_Z_ALDEA). */
export const LUGARES_Z = 7;
export const LUGARES_Z_ALDEA = 9;
/** Clases de cada capa (también lo usa la prueba): ciudades y pueblos sin rango de Natural Earth (rank > 10), y aldeas. */
const sinRangoNE = ['>', ['to-number', ['coalesce', ['get', 'rank'], 99]], 10];
export const FILTRO_LUGARES = e(['all', ['in', ['get', 'class'], ['literal', ['city', 'town']]], sinRangoNE]);
export const FILTRO_ALDEAS = e(['all', ['==', ['get', 'class'], 'village'], sinRangoNE]);
/** Tamaño (px a 960) de cada clase según el zoom: el de Positron, exponencial 1,2. */
export const TAM_LUGAR: Record<'city' | 'town' | 'village', [number, number][]> = {
  city: [[4, 11], [7, 13], [11, 18]], town: [[7, 12], [11, 14]], village: [[7, 10], [11, 12]]};
/** Tamaño de una clase a un zoom (interpolación exponencial 1,2 entre las paradas de TAM_LUGAR). */
export const tamanoLugar = (cl: keyof typeof TAM_LUGAR, z: number) => {
  const t = TAM_LUGAR[cl];
  if (z <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (z <= t[i][0]) {
    const [z0, a] = t[i - 1], [z1, b] = t[i];
    return a + ((b - a) * (1.2 ** (z - z0) - 1)) / (1.2 ** (z1 - z0) - 1);
  }
  return t.at(-1)![1];
};
export const capasLugaresOsm = (p: ParamsCiudad): Capa[] => {
  const k = coloresCiudad(p);
  const esc = p.esc ?? 1;
  const porClase = (z: number) => e(['match', ['get', 'class'], 'city', tamanoLugar('city', z) * esc, 'town', tamanoLugar('town', z) * esc,
    tamanoLugar('village', z) * esc]);
  const tapada = e(['-', 1, ['to-number', ['coalesce', ['feature-state', 'tapada'], 0]]]);
  const capa = (id: string, minzoom: number, filter: ExpressionSpecification): Capa => ({id, type: 'symbol', source: S, 'source-layer': 'place',
    minzoom, filter,
    layout: {'text-field': nombreLocal(), 'text-font': e(['match', ['get', 'class'], 'city', ['literal', p.letraLugares?.ciudad ?? p.letra.media],
      ['literal', p.letraLugares?.pueblo ?? p.letra.recta]]),
      'text-size': e(['interpolate', ['exponential', 1.2], ['zoom'], 7, porClase(7), 9, porClase(9), 11, porClase(11), 14, porClase(14)]),
      'text-anchor': 'bottom', 'text-offset': [0, -0.15], 'text-max-width': 8, 'text-padding': 3 * esc,
      // Ciudad antes que pueblo; dentro de cada clase, el rango de OpenMapTiles (población).
      'symbol-sort-key': e(['+', ['match', ['get', 'class'], 'city', 0, 'town', 100, 200], ['to-number', ['coalesce', ['get', 'rank'], 99]]]),
      // Punto hasta z10, como Positron (de más cerca el plano ya enseña el pueblo); el disco de capas.ts.
      'icon-image': e(['step', ['zoom'], `mm-punto|${k.tinta}|${k.halo}|4`, 10, '']),
      'icon-size': e(['match', ['get', 'class'], 'city', 3.2 / 15, 2.4 / 15])},
    paint: {'text-color': k.tinta, 'text-halo-color': k.halo, 'text-halo-width': 1.3, 'text-halo-blur': 0.5,
      'text-opacity': tapada, 'icon-opacity': tapada}});
  // Las aldeas, debajo (se colocan después y ceden el sitio a ciudades y pueblos).
  return [capa(`${CAPA_LUGARES_OSM}-aldea`, LUGARES_Z_ALDEA, FILTRO_ALDEAS), capa(CAPA_LUGARES_OSM, LUGARES_Z, FILTRO_LUGARES)];
};
export const capasCiudadRotulos = (p: ParamsCiudad): Capa[] => {
  const k = coloresCiudad(p);
  const esc = p.esc ?? 1;
  const n = nombreLocal();
  const halo = {'text-halo-color': k.halo, 'text-halo-width': 1.4, 'text-halo-blur': 0.4};
  return [
    // Nombres de mares, lagos y bahías: punto en los lagos pequeños, a lo largo de la línea en los grandes.
    ...(['Point', 'LineString'] as const).map((g): Capa => ({id: `plano-rotulo-agua${g === 'Point' ? '' : '-linea'}`, type: 'symbol',
      source: S, 'source-layer': 'water_name', minzoom: 11, filter: e(['==', ['geometry-type'], g]),
      layout: {'text-field': n, 'text-font': p.letra.cursiva, 'text-size': 14 * esc, 'text-letter-spacing': 0.12,
        'text-max-width': 6, 'symbol-placement': g === 'Point' ? 'point' : 'line'},
      paint: {'text-color': k.tintaAgua, ...halo}})),
    {id: 'plano-rotulo-rio', type: 'symbol', source: S, 'source-layer': 'waterway', minzoom: 12,
      filter: clase('river', 'canal'),
      layout: {'text-field': n, 'text-font': p.letra.cursiva, 'symbol-placement': 'line', 'symbol-spacing': 420,
        'text-size': e(['interpolate', ['linear'], ['zoom'], 12, 12 * esc, 16, 16 * esc]), 'text-letter-spacing': 0.15},
      paint: {'text-color': k.tintaAgua, ...halo}},
    {id: 'plano-rotulo-parque', type: 'symbol', source: S, 'source-layer': 'park', minzoom: 13.5,
      filter: e(['all', ['has', 'name'], ['<=', ['coalesce', ['get', 'rank'], 99], 30]]),
      layout: {'text-field': n, 'text-font': p.letra.cursiva, 'text-size': 12 * esc, 'text-max-width': 7,
        'symbol-placement': 'point'},
      paint: {'text-color': k.tintaVerde, ...halo}},
    // Solo las vías principales (revisión 12-11, Nueva York oblicua a z15,6: ~25 nombres de calle tapaban la ciudad; en
    // una vista de ciudad se leen 3–5 avenidas y los hitos), con mucho aire entre rótulos.
    {id: 'plano-rotulo-calle', type: 'symbol', source: S, 'source-layer': 'transportation_name', minzoom: 13,
      filter: clase('motorway', 'trunk', 'primary'),
      layout: {'text-field': n, 'symbol-placement': 'line', 'text-rotation-alignment': 'map', 'text-pitch-alignment': 'viewport',
        'text-font': e(['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], ['literal', p.letra.media], ['literal', p.letra.recta]]),
        'text-size': e(['interpolate', ['linear'], ['zoom'],
          13, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 11 * esc, 10 * esc],
          17, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 15 * esc, 13 * esc]]),
        'symbol-sort-key': e(['match', ['get', 'class'], 'motorway', 0, 'trunk', 1, 'primary', 2, 'secondary', 3, 'tertiary', 4, 5]),
        'symbol-spacing': 900, 'text-max-angle': 30, 'text-padding': 40 * esc},
      paint: {'text-color': k.tintaSuave, ...halo}},
    // Barrios hasta z15 (en la vista de calle sobran: «SAN DIEGO», «LA MACARENA» encima de los edificios 3D).
    {id: 'plano-rotulo-barrio', type: 'symbol', source: S, 'source-layer': 'place', minzoom: 11.5, maxzoom: 15,
      // Sin rótulos administrativos con número («ZONA 3», «Comuna 10», «UPZ 85»): solo barrios con nombre propio.
      filter: e(['all', clase('suburb', 'quarter', 'neighbourhood'),
        ['!', ['any', ...'0123456789'.split('').map((d) => ['in', d, ['coalesce', ['get', 'name'], '']])]]]),
      layout: {'text-field': e(['upcase', n]), 'text-font': p.letra.serifa, 'text-letter-spacing': 0.18, 'text-max-width': 8,
        'text-size': e(['interpolate', ['linear'], ['zoom'], 11.5, ['match', ['get', 'class'], 'suburb', 12 * esc, 10 * esc],
          15, ['match', ['get', 'class'], 'suburb', 16 * esc, 13 * esc]]),
        'symbol-sort-key': e(['match', ['get', 'class'], 'suburb', 0, 'quarter', 1, 2]),
        // Aire entre barrios (barrido global 11-11, Tokio z14: ~40 nombres de barrio en un cuadro, ilegible).
        'text-padding': 14 * esc},
      paint: {'text-color': k.tintaSuave, 'text-opacity': 0.85, ...halo}},
    // Lugares de interés: solo los de rango alto (monumentos, museos, estaciones…), punto y nombre. Sin iconos: el
    // estilo no lleva sprite, y los monumentos con modelo 3D los pone la pieza.
    {id: 'plano-poi-punto', type: 'circle', source: S, 'source-layer': 'poi', minzoom: 14.5,
      filter: POI_UTIL,
      paint: {'circle-radius': 2.6 * esc, 'circle-color': k.tinta, 'circle-stroke-color': k.halo, 'circle-stroke-width': 1,
        'circle-pitch-alignment': 'map'}},
    {id: 'plano-poi', type: 'symbol', source: S, 'source-layer': 'poi', minzoom: 14.5,
      filter: POI_UTIL,
      layout: {'text-field': n, 'text-font': p.letra.media, 'text-size': 11 * esc, 'text-anchor': 'left', 'text-offset': [0.6, 0],
        'text-max-width': 9, 'symbol-sort-key': e(['coalesce', ['get', 'rank'], 99]), 'text-padding': 18 * esc},
      paint: {'text-color': k.tinta, ...halo}},
  ];
};

/** Capas de Natural Earth que a escala de ciudad sobran (costa y ríos toscos): se desvanecen al entrar el plano. */
const BASE_QUE_SE_VA: Record<string, 'fill-opacity' | 'line-opacity' | 'color-relief-opacity'> = {
  'mar-encima': 'fill-opacity', 'mar-terrazas': 'fill-opacity', 'lagos-encima': 'fill-opacity', lagos: 'fill-opacity',
  rios: 'line-opacity', 'rios-mayores': 'line-opacity',
  // Color por altitud del realista (verde → ocre): encima del suelo del plano pintaba la ciudad entera de verde (Madrid, 09-11).
  altitud: 'color-relief-opacity', 'altitud-detalle': 'color-relief-opacity',
};

/**
 * Relieve que a escala de calle se atenúa (factor sobre su valor de zoom ~10): el modelo de elevación a z12–15 sobre
 * un plano de calles sale en manchas pardas que ensucian el trazado; queda un susurro para las colinas.
 */
const RELIEVE_QUE_SE_ATENUA: Record<string, [string, number]> = {
  'relieve-detalle': ['hillshade-exaggeration', 0.25],
  'relieve-nitido': ['hillshade-exaggeration', 0.25],
  relieve: ['raster-opacity', 0.3],
};
/**
 * Sombreado más allá de la resolución de su modelo de elevación (14-11, barrido global completo, Komodo atlas z14: nitidez
 * 2,5 frente a 15 de un plano impreso real): las teselas de relieve no pasan de z12 (~38 m por dato, src/exportar.ts), así
 * que a z14 un dato cubre ~8 px y la sombra de cada cerro es una mancha blanda. Desde z12, ×1/√2 por nivel de ampliación:
 * las laderas siguen leyéndose y el detalle nítido lo pone la cobertura a su resolución. Es [zoom, factor] tras ZOOM_CIUDAD.
 */
export const COLA_RELIEVE: [number, number][] = [[12, 1], [13, 0.71], [14, 0.5], [16, 0.25]];
/** Valor (número o interpolación por zoom) con dos paradas más: igual hasta Z0 y × factor en ZOOM_CIUDAD (y la cola). */
const atenuarHasta = (v: unknown, factor: number, cola: [number, number][] = []): unknown => {
  const tras = (u: number) => cola.flatMap(([z, k]) => [z, u * factor * k]);
  if (typeof v === 'number') return ['interpolate', ['linear'], ['zoom'], Z0, v, ZOOM_CIUDAD, v * factor, ...tras(v)];
  if (Array.isArray(v) && v[0] === 'interpolate' && Array.isArray(v[2]) && v[2][0] === 'zoom') {
    const pares: [number, unknown][] = [];
    for (let i = 3; i + 1 < v.length; i += 2) pares.push([v[i] as number, v[i + 1]]);
    const antes = pares.filter(([z]) => z < Z0);
    const ultimo = (pares.filter(([z]) => z <= Z0).at(-1) ?? pares[0])[1];
    if (typeof ultimo !== 'number') return v;
    return [v[0], v[1], v[2], ...[...antes, [Z0, ultimo], [ZOOM_CIUDAD, ultimo * factor]].flat(), ...tras(ultimo)];
  }
  return v;
};

/** Zoom al que la ciudad 3D empieza a tapar el plano 2D cuando van juntos (sus edificios empiezan en z13). */
export const ZOOM_RELEVO_3D = 12.4;
/**
 * Con la ciudad 3D encendida, su suelo, agua y calles entraban ya a z11,5–12,6 y tapaban el plano 2D casi en cuanto
 * aparece. Aquí sus fundidos de entrada que empiezan antes de ZOOM_RELEVO_3D se retrasan a ese zoom (mínimo 0,8 de
 * recorrido): de z11 a ~12,4 se ve el plano 2D entero y de 12,4 a 13,2 la ciudad 3D lo releva, justo cuando salen sus
 * edificios (z13). Solo toca opacidades del tipo ['interpolate', ['linear'], ['zoom'], a, 0, b, v] y el minzoom.
 */
const relevar3d = (capas: LayerSpecification[]) => {
  for (const l of capas) {
    if (!l.id.startsWith(PREFIJO_3D)) continue;
    const capa = l as {minzoom?: number; paint?: Record<string, unknown>};
    if ((capa.minzoom ?? 0) < ZOOM_RELEVO_3D) capa.minzoom = ZOOM_RELEVO_3D;
    for (const [k, v] of Object.entries(capa.paint ?? {})) {
      if (!k.endsWith('-opacity') || !Array.isArray(v) || v[0] !== 'interpolate' || v.length !== 7) continue;
      const [, , z, a, v0, b, v1] = v as [string, unknown, unknown, number, unknown, number, unknown];
      if (!Array.isArray(z) || z[0] !== 'zoom' || v0 !== 0 || typeof a !== 'number' || a >= ZOOM_RELEVO_3D) continue;
      const a2 = ZOOM_RELEVO_3D;
      capa.paint![k] = [v[0], v[1], z, a2, 0, Math.max(b, a2 + 0.8), v1];
    }
  }
};

/**
 * Mete el plano de ciudad en la lista de capas de construirEstilo, en su sitio:
 *   · suelo (tierra OSM, usos, parques) justo encima de la tierra de Natural Earth, debajo de los países resaltados;
 *   · agua de OSM encima del mar de Natural Earth (que se desvanece);
 *   · trazado (calles, tren, puentes, edificios) debajo de las anotaciones de la pieza;
 *   · rótulos de calle debajo de los rótulos del atlas y de los textos de la pieza.
 * Cambia la lista en su sitio; si falta alguna capa de referencia (otro estilo), pone el grupo en el sitio más
 * parecido.
 */
export const integrarCiudad = (capas: LayerSpecification[], p: ParamsCiudad) => {
  const idx = (id: string) => capas.findIndex((l) => l.id === id);
  if (p.foto) {
    // Más allá de la resolución de la foto (Sentinel-2, 10 m: z14) la ciudad se volvía un borrón sin un solo edificio
    // (barrido global 11-11, Chamonix y Tamanrasset a z17). Relevo: edificios y calles de OSM con aspecto de foto aérea.
    const iFoco = idx('mm-foco');
    if (!p.fotoAlta) capas.splice(iFoco >= 0 ? iFoco : capas.length, 0, ...capasRelevoFoto(p));
    return p.lanzamiento ? capas : integrarRotulos(capas, p);
  }
  if (!p.lanzamiento) for (const l of capas) {
    const prop = BASE_QUE_SE_VA[l.id];
    if (!prop) continue;
    const paint = ((l as {paint?: Record<string, unknown>}).paint ??= {});
    // Si ya se iba antes con el zoom (el mar de Natural Earth de «tierra» cede a la foto a z8–9,5), se respeta (15-11: el
    // valor se reponía a 1 y a z10 volvía el mar de bordes rectos).
    paint[prop] = atenuarHasta(paint[prop] ?? 1, 0);
  }
  for (const l of capas) {
    const r = RELIEVE_QUE_SE_ATENUA[l.id];
    const paint = (l as {paint?: Record<string, unknown>}).paint;
    if (!r || !paint) continue;
    paint[r[0]] = atenuarHasta(paint[r[0]] ?? (r[0] === 'raster-opacity' ? 1 : 0.5), r[1], r[0] === 'hillshade-exaggeration' ? COLA_RELIEVE : []);
    // Ya no se quita del todo a escala de barrio: fuera de la ciudad (islas, estepa, montaña a z17) el mapa quedaba
    // como una lámina beige LISA, sin una sola ladera (barrido global 11-11, Komodo atlas z17: 75 % del cuadro liso).
    // Atenuado (factor de arriba) basta para que no ensucie las calles.
  }
  // Suelo: antes del primer resaltado de país (o de las fronteras).
  const iSuelo = [idx('mm-pais-sombra'), idx('mm-pais-relleno'), idx('fronteras')].filter((i) => i >= 0)[0] ?? 0;
  capas.splice(iSuelo, 0, ...capasCiudadSuelo(p).filter((l) => !(p.lanzamiento && String(l.id).startsWith(PREFIJO_PLANO) &&
    /(mar|suelo|suelo-osm|suelo-margen)$/.test(String(l.id).slice(PREFIJO_PLANO.length)))));
  // Agua: tras el último mar/lago de Natural Earth (o tras el relieve).
  const iAgua = Math.max(...['lagos-encima', 'mar-terrazas', 'mar-encima', 'lagos', 'relieve-detalle', 'relieve-nitido', 'relieve', 'mm-territorio'].map(idx)) + 1;
  capas.splice(iAgua, 0, ...capasCiudadAgua(p));
  // Trazado: justo antes de las anotaciones (velo de foco). Con la ciudad 3D encendida, debajo de su primera capa:
  // las líneas planas no tienen profundidad y, encima, cruzarían por delante de los edificios extruidos.
  const i3d = capas.findIndex((l) => l.id.startsWith(PREFIJO_3D));
  if (i3d >= 0) relevar3d(capas);
  const iFoco = idx('mm-foco');
  const iTrazo = i3d >= 0 ? i3d : iFoco >= 0 ? iFoco : capas.length;
  capas.splice(iTrazo, 0, ...capasCiudadTrazado(p));
  return p.lanzamiento ? capas : integrarRotulos(capas, p);
};
const integrarRotulos = (capas: LayerSpecification[], p: ParamsCiudad) => {
  const idx = (id: string) => capas.findIndex((l) => l.id === id);
  // Rótulos: tras la última anotación (pines), antes de los rótulos del atlas.
  // Y siempre debajo de los nombres de ciudad del mapa base: fuera del atlas iban antes que los pines y los barrios de OSM
  // les ganaban el sitio (Medellín a z12 sin su nombre, 09-11). La ciudad se nombra; sus barrios, alrededor.
  const iRot = idx('mm-pins-punto');
  const iCiudad = capas.findIndex((l) => l.id.startsWith('ciudades-texto-'));
  const iPon = iRot >= 0 ? iRot + 1 : capas.length;
  capas.splice(iCiudad >= 0 ? Math.min(iCiudad, iPon) : iPon, 0, ...(p.lugares ? capasLugaresOsm(p) : []), ...capasCiudadRotulos(p));
  return capas;
};
