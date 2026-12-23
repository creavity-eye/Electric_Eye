// Capas temáticas: ríos, población, comercio, bosques, clima… del catálogo public/data/tematicas/catalogo.json.
// Cada elemento 'capa' del proyecto tiene su propia fuente y sus capas de MapLibre (tm-<id>-…), metidas debajo de
// rótulos, rutas y fichas y encima del relieve y el mar. Todo se anima con el tiempo del proyecto (determinista):
// el mismo segundo da siempre el mismo fotograma, en el editor y en el vídeo.
import type {ExpressionSpecification, GeoJSONSource, LayerSpecification, FilterSpecification, Map as MapLibre} from 'maplibre-gl';
import polygonClipping, {type MultiPolygon, type Polygon as PolyClip} from 'polygon-clipping';
import {cortesDe, vistaEn} from './camara';
import {colorTerrazas, FUENTE_SERIFA_CURSIVA, FUENTE_TIMES_CURSIVA, haloHistoriaAtlas, opacidadHistoriaAtlas, opacidadPaisAtlas} from './estilos';
import {densificar, vidaEnPlanos, visibilidad, visibilidadConCortes} from './geo';
import {silueta} from './iconos';
import {dibujarBandera, hayBandera} from './banderas';
import {anioAnim, brilloPieza, pRetiro, normalizarAnim, progresoGlobal, progresoPieza, puestos, saltoPunto, tramoPieza, ventanaDe, type AnimCapa} from './anim-capas';
import {COLOR_PLANIFICADO, colorLineasPorPieza, esResaltada, normalizarAmarre, RAMPA_ANIO_CABLES, tieneColorPorPieza} from './cables-submarinos';
import {COLOR_CAPA, type ElemCapa, type FiltroCapa, type FormaCapa, type LonLat, type Proyecto} from './proyecto';

// ── Catálogo ───────────────────────────────────────────────────────────────────────

export type EntradaCatalogo = {
  id: string;
  nombre: string;
  grupo: string;
  tipo: FormaCapa;
  archivo: string;
  /** `anio`: campo con el año de apertura (filtro.hasta deja solo lo abierto hasta ese año; ferrocarriles históricos). */
  campos: {valor?: string; nombre?: string; categoria?: string; anio?: string; fin?: string; color?: string};
  // `fin`: año desde el que el rasgo ya no existe (cable retirado, nodo que deja la red); con filtro.hasta se oculta.
  fuente: string;
  licencia: string;
  url: string;
  notas?: string;
  /** En inglés (encargo F, parte 3): lo que el editor enseña con la interfaz en inglés. */
  nombre_en?: string;
  /** Nombre corto para leyendas compactas (Ferrocarriles 1800–2000): «Canadá», «Resto del mundo». */
  corto?: string;
  corto_en?: string;
  fuente_en?: string;
  licencia_en?: string;
  notas_en?: string;
  /** Trazo discontinuo: datos de menor precisión (Ferrocarriles 1800–2000, fecha por línea sobre la red actual). */
  trazo?: 'discontinuo';
  /** Subgrupo dentro del grupo (Ferrocarriles 1800–2000: 'exactas' o 'abiertas'). */
  subgrupo?: string;
};

/** Grupos del catálogo, en el orden en que salen en el editor. */
export const GRUPOS: [string, string][] = [
  ['agua', 'Agua'], ['poblacion', 'Población'], ['economia', 'Economía'], ['naturaleza', 'Naturaleza'], ['clima', 'Clima'],
  ['conflicto', 'Conflicto'], ['infraestructura', 'Infraestructura'], ['defensa', 'Defensa'],
  ['ferrocarriles-1800-2000', 'Ferrocarriles 1800–2000'], ['internet-1850-2026', 'Internet 1850–2026'],
  ['cables-submarinos', 'Cables submarinos'],
];

// ── Ferrocarriles 1800–2000 (capas superpuestas con un año común) ───────────────────────────────────────────────
/** Grupo del catálogo cuyas capas obedecen al año del proyecto (`p.anioFerro`). */
export const GRUPO_FERRO = 'ferrocarriles-1800-2000';
export const ANIO_FERRO_MIN = 1800;
export const ANIO_FERRO_MAX = 2000;
/** Marcas de época del deslizador. */
export const MARCAS_FERRO = [1830, 1870, 1914, 1945, 2000];
/** Tinta de cada capa del grupo (se distinguen entre sí y del gris de la red actual). */
export const TINTA_FERRO: Record<string, string> = {
  'ferro-gb-troncales': '#8E2A1E', 'ferro-gb-1851': '#C2562F', 'ferro-eeuu': '#1F4E79', 'ferro-galitzia': '#2E7D4F', 'ferro-alta-velocidad': '#6A3D8F',
  'ferro-abierta-japon': '#B5651D', 'ferro-abierta-alemania': '#4A4A4A', 'ferro-abierta-francia': '#2B5DA8', 'ferro-abierta-italia': '#3E8E5E', 'ferro-abierta-espana': '#B8860B',
  'ferro-abierta-mundo': '#0E7C7B', 'ferro-canada': '#A3243B',
  // Internet 1850–2026: cobre (telégrafo), carmín (ARPANET), azul petróleo (fibra).
  // Cables submarinos (TeleGeography): amarres en blanco roto, que se leen sobre el mar y sobre la tierra.
  'cables-tg-amarres': '#F4F1EA',
  'inet-telegrafo': '#7A3A12', 'inet-arpanet': '#B0283B', 'inet-arpanet-enlaces': '#B0283B', 'inet-fibra': '#08506E', 'inet-hitos': '#231E19',
};
/**
 * Regiones y épocas SIN fuente libre, precisa y fechada: no se dibujan (docs/ferrocarriles/FUENTES.md §5).
 * Se enseñan en el panel, debajo de las capas, para que nadie crea que «no había trenes».
 */
export const HUECOS_FERRO: {es: string; en: string}[] = [
  {es: 'Gran Bretaña después de 1851 tramo a tramo: CAMPOP 1807–1994 y las instantáneas 1861/1881 son de acceso restringido; solo hay 40 líneas con el año de su primer tramo (Wikidata + OSM)',
    en: 'Great Britain after 1851 section by section: CAMPOP 1807–1994 and the 1861/1881 snapshots are restricted access; only 40 lines with the year of their first section (Wikidata + OSM)'},
  {es: 'Alemania y Francia 1827–1846 tramo a tramo: el SIG europeo de Lleida es de acceso restringido; solo líneas sueltas (Saint-Étienne–Lyon en 3 tramos, 1830–1832)',
    en: 'Germany and France 1827–1846 section by section: the Lleida European GIS is restricted access; only single lines (Saint-Étienne–Lyon in 3 sections, 1830–1832)'},
  {es: 'Líneas largas con un solo año en Wikidata para décadas de obras (París–Burdeos, París–Brest, Moret–Lyon, Berlín–Breslavia, Stuttgart–Ulm/Wurzburgo, Bagdad, Transmongoliano): no se dibujan',
    en: 'Long lines with one Wikidata year for decades of building (Paris–Bordeaux, Paris–Brest, Moret–Lyon, Berlin–Breslau, Stuttgart–Ulm/Würzburg, Baghdad, Trans-Mongolian): not drawn'},
  {es: 'Líneas pioneras desaparecidas o sin trazado en OSM: Núremberg–Fürth 1835, París–Saint-Germain 1837, Nápoles–Portici 1839, Barcelona–Mataró 1848, Madrid–Aranjuez 1851, Turín–Génova 1853, Brennero 1867',
    en: 'Pioneer lines gone or without an OSM route: Nuremberg–Fürth 1835, Paris–Saint-Germain 1837, Naples–Portici 1839, Barcelona–Mataró 1848, Madrid–Aranjuez 1851, Turin–Genoa 1853, Brenner 1867'},
  {es: 'Resto de Europa (Bélgica, Países Bajos, Austria, Suiza, Escandinavia, Europa del Este…): sin datos todavía', en: 'Rest of Europe (Belgium, Netherlands, Austria, Switzerland, Scandinavia, Eastern Europe…): no data yet'},
  {es: 'EE. UU. de 1917 a 1963: ningún SIG libre fechado', en: 'United States 1917–1963: no free dated GIS'},
  {es: 'Rusia, India, Argentina, Brasil, Chile, China, Australia, Turquía, Irán y Sudeste asiático: solo las líneas que Wikidata fecha y OSM traza; falta la mayoría de la red',
    en: 'Russia, India, Argentina, Brazil, Chile, China, Australia, Turkey, Iran and Southeast Asia: only lines Wikidata dates and OSM maps; most of the network is missing'},
  {es: 'Transiberiano: 12 tramos con su año; faltan Cheliábinsk–Omsk 1894 (trazado de entonces, por Kurgán, fuera del de hoy en OSM) e Irkutsk–Kultuk (la variante actual es de 1949, sin fecha verificada)',
    en: 'Trans-Siberian: 12 sections with their year; missing Chelyabinsk–Omsk 1894 (its route, via Kurgan, is not today\'s OSM route) and Irkutsk–Kultuk (today\'s line is the 1949 variant, date unverified)'},
  {es: 'Egipto (Alejandría–El Cairo 1856) y Filipinas: ninguna línea con fecha y trazado en Wikidata/OSM', en: 'Egypt (Alexandria–Cairo 1856) and the Philippines: no line with a date and route in Wikidata/OSM'},
  {es: 'Resto de América Latina y África: ningún SIG libre fechado con trazado', en: 'Rest of Latin America and Africa: no free dated GIS with routes'},
];
// ── Internet 1850–2026 (mismo patrón: capas con un año común, `p.anioInternet`) ─────────────────────────────────────
export const GRUPO_INTERNET = 'internet-1850-2026';
/** Regiones, épocas y capas SIN fuente libre fechada: no se dibujan (docs/internet/FUENTES.md). */
export const HUECOS_INTERNET: {es: string; en: string}[] = [
  {es: 'Fuera del Atlántico solo 11 cables troncales con amarres de Wikipedia (el mapa completo de hoy está en la capa «Cables submarinos», de uso no comercial)',
    en: 'Outside the Atlantic only 11 trunk cables with Wikipedia landings (today’s full map is in the «Submarine cables» layer, non-commercial use only)'},
  {es: 'Fibra fuera del Atlántico: faltan cientos de cables (p. ej. SEA-ME-WE 6, sin fecha de servicio confirmada); el orden de los tramos entre amarres es esquemático',
    en: 'Fibre outside the Atlantic: hundreds of cables are missing (e.g. SEA-ME-WE 6, no confirmed service date); the order of segments between landings is schematic'},
  {es: 'TAT-9 a TAT-14, CANTAT-3, PTAT-1 y Havfrue: la fuente solo da estado o país, no el punto de amarre', en: 'TAT-9 to TAT-14, CANTAT-3, PTAT-1 and Havfrue: the source gives only state or country, not the landing point'},
  {es: 'Retirada de cables de fibra: solo constan TAT-8 (2002) y SEA-ME-WE 3 (2024); Gemini y Columbus III se omiten (retirados, año sin fuente)',
    en: 'Fibre cable retirements: only TAT-8 (2002) and SEA-ME-WE 3 (2024) are sourced; Gemini and Columbus III are left out (retired, year unsourced)'},
  {es: 'Telégrafo: solo 13 cables troncales; la red de miles de cables (1850–1950) y los cables telefónicos coaxiales (TAT-1 1956…) no se dibujan',
    en: 'Telegraph: only 13 trunk cables; the network of thousands of cables (1850–1950) and coaxial telephone cables (TAT-1 1956…) are not drawn'},
  {es: 'Trazado de todos los cables: esquemático (arco entre amarres); la ruta real por el fondo no tiene fuente libre', en: 'Every cable route is schematic (arc between landings); the real seabed route has no free source'},
  {es: 'ARPANET 1978–1983: sin mapa fechado de fuente libre; los nodos de 1977 siguen dibujados hasta 1990',
    en: 'ARPANET 1978–1983: no dated map from a free source; the 1977 nodes stay drawn until 1990'},
  {es: 'Enlaces ARPANET: sin mapa legible con certeza para 1973, 1975, 1976 ni desde 1978; esos años no se dibujan líneas (sí 1969–1972, 1974 y 1977)',
    en: 'ARPANET links: no map legible with certainty for 1973, 1975, 1976 or from 1978; no lines are drawn in those years (1969–1972, 1974 and 1977 are)'},
  {es: 'Centros de datos y puntos de intercambio (IXP): sin fuente libre con fecha de apertura', en: 'Data centres and internet exchange points (IXPs): no free source with opening dates'},
];

/** Grupos del catálogo cuyas capas obedecen a un año común del proyecto. */
export type GrupoAnio = {
  id: string; campo: 'anioFerro' | 'anioInternet'; min: number; max: number; marcas: number[]; desde: number; huecos: {es: string; en: string}[];
  /** Prefijo de los id del panel (ferro-anio, inet-anio…). */
  prefijo: string; nombre: {es: string; en: string}; etiqueta: {es: string; en: string}; titulo: (anio: number, en: boolean) => string;
};
export const GRUPOS_ANIO: Record<string, GrupoAnio> = {
  [GRUPO_FERRO]: {id: GRUPO_FERRO, campo: 'anioFerro', min: ANIO_FERRO_MIN, max: ANIO_FERRO_MAX, marcas: MARCAS_FERRO, desde: MARCAS_FERRO[0],
    huecos: HUECOS_FERRO, prefijo: 'ferro', nombre: {es: 'Ferrocarriles 1800–2000', en: 'Railways 1800–2000'},
    etiqueta: {es: 'Vías abiertas hasta', en: 'Railways open by'}, titulo: (a, en) => (en ? `Railways in ${a}` : `Ferrocarriles en ${a}`)},
  [GRUPO_INTERNET]: {id: GRUPO_INTERNET, campo: 'anioInternet', min: 1850, max: 2026, marcas: [1858, 1902, 1969, 1988, 2026], desde: 1850,
    huecos: HUECOS_INTERNET, prefijo: 'inet', nombre: {es: 'Internet 1850–2026', en: 'Internet 1850–2026'},
    etiqueta: {es: 'Red en servicio en', en: 'Network in service in'}, titulo: (a, en) => (en ? `Network in ${a}` : `La red en ${a}`)},
};
/** Año que rige las capas del grupo en el instante t: fijo, o avanzando de `anio` a `fin` entre t0 y t1 (vídeo). */
export const anioGrupoEn = (p: Proyecto, t: number, g: GrupoAnio): number => {
  const a = p[g.campo];
  if (!a) return g.max;
  const ini = Math.min(g.max, Math.max(g.min, Math.round(a.anio)));
  if (a.fin == null || a.t1 == null || !(a.t1 > (a.t0 ?? 0))) return ini;
  const fin = Math.min(g.max, Math.max(g.min, Math.round(a.fin)));
  const k = Math.min(1, Math.max(0, (t - (a.t0 ?? 0)) / (a.t1 - (a.t0 ?? 0))));
  return Math.round(ini + (fin - ini) * k);
};
export const anioFerroEn = (p: Proyecto, t: number): number => anioGrupoEn(p, t, GRUPOS_ANIO[GRUPO_FERRO]);
/** Año del último cuadro pintado por grupo (la leyenda lo enseña). */
const anioPintado = new Map<string, number>();
export const anioGrupoActual = (g: string) => anioPintado.get(g) ?? GRUPOS_ANIO[g]?.max ?? ANIO_FERRO_MAX;
export const anioFerroActual = () => anioGrupoActual(GRUPO_FERRO);

const abs = (ruta: string) => new URL(ruta, document.baseURI).href;

let cargaCatalogo: Promise<EntradaCatalogo[]> | null = null;
let catalogo: EntradaCatalogo[] = [];
export const cargarCatalogo = () => {
  cargaCatalogo ??= fetch(abs('data/tematicas/catalogo.json'))
    .then((r) => (r.ok ? r.json() : []))
    .then((d: EntradaCatalogo[]) => (catalogo = Array.isArray(d) ? d : []))
    .catch(() => (catalogo = []));
  return cargaCatalogo;
};
export const entradaDe = (id: string) => catalogo.find((c) => c.id === id);

// Áreas: la tinta sale de lo que cuentan (la población no se pinta de verde bosque).
const TINTA_AREAS: Record<string, string> = {
  poblacion: '#C9873E', economia: '#9C8A3E', clima: '#B4533A', infraestructura: '#5E6B78', agua: '#4F7EA0',
};
// Tinta propia de algunas capas: la carretera no es un río ni el aeropuerto una ciudad.
const TINTA_CAPA: Record<string, string> = {
  // Carretera en pardo claro y ferrocarril en gris carbón con traviesas de papel: juntos se distinguen.
  precipitacion: '#467C53', 'regiones-fisicas': '#6E5636', carreteras: '#A88B6A', ferrocarriles: '#34312E',
  puertos: '#2D4F6C', aeropuertos: '#3A4652',
  // Rutas e infraestructura de energía y datos: cada una de su tinta (el gas ocre, el crudo pardo oscuro).
  gasoductos: '#C98A1B', oleoductos: '#5A3A22', estrechos: '#2D4F6C',
  // Territorios en disputa: rojo apagado, que no se confunde con los bandos (verde y naranja).
  disputados: '#A23B2C',
};
/** Rampa por defecto de cada capa (áreas por clases y calor); si no tiene, la de su tema o la de su tinta. */
const RAMPA_CAPA: Record<string, string> = {temperatura: 'termica', precipitacion: 'lluvia', densidad: 'ambar', cultivos: 'trigo',
  'densidad-zonas': 'poblacion'};
const RAMPA_GRUPO: Record<string, string> = {poblacion: 'ambar'};
/** Capas de infraestructura de transporte terrestre: líneas finas, y en planos generales solo los tramos largos. */
const esViaTerrestre = (c: EntradaCatalogo) => c.grupo === 'infraestructura' && !LINEAS_DE_RED.has(c.id);
/** Oleoductos y gasoductos: líneas con cuerpo (grosor por importancia) y luz que corre por ellas. */
const LINEAS_DE_RED = new Set(['gasoductos', 'oleoductos']);
/** Capas que, sin categoría elegida, enseñan solo las «principales» (todas juntas son una maraña). */
const SOLO_PRINCIPALES = new Set(['carreteras', 'ferrocarriles', 'ferrocarriles-red-actual', 'gasoductos', 'oleoductos']);
/** Capas cuyos puntos se dibujan con su símbolo (ancla, avión) y no con una burbuja. */
const ICONO_CAPA: Record<string, string> = {puertos: 'ancla', aeropuertos: 'avion', 'bases-militares': 'mando'};
/**
 * Bases militares: cada tipo con su silueta y su tinta (el disco), y la banderita del país que la opera en una esquina.
 * Las bases que Wikidata describe solo como «base militar» llevan la estrella de mando.
 */
const TIPOS_BASE: Record<string, {icono: string; color: string; texto: string; en: string}> = {
  aerea: {icono: 'avion', color: '#3F6F94', texto: 'Base aérea', en: 'Air base'},
  naval: {icono: 'ancla', color: '#1F3F63', texto: 'Base naval', en: 'Naval base'},
  misiles: {icono: 'misil', color: '#A23B2C', texto: 'Base de misiles', en: 'Missile base'},
  terrestre: {icono: 'tanque', color: '#5E6B2F', texto: 'Base terrestre', en: 'Ground base'},
  general: {icono: 'mando', color: '#5B5750', texto: 'Base militar', en: 'Military base'},
};
const esBases = (c: EntradaCatalogo) => c.id === 'bases-militares';

/** Color de una capa: el suyo, o la tinta sobria de su capa, de su forma y (en áreas) de su tema. */
export const colorDeCapa = (e: ElemCapa, forma: FormaCapa): string => {
  if (e.color) return e.color;
  if (TINTA_CAPA[e.capa]) return TINTA_CAPA[e.capa];
  if (forma !== 'areas') return COLOR_CAPA[forma];
  const c = entradaDe(e.capa);
  return (c && TINTA_AREAS[c.grupo]) ?? COLOR_CAPA.areas;
};

/**
 * Tinta con la que se pinta la capa en este proyecto: las burbujas sin color propio pasan a azul marino antracita si hay
 * una capa de áreas a la vista (el rojo pardo por defecto se confundía con la clase «Muy densa» de la India).
 */
const BURBUJA_SOBRE_AREAS = '#2F3B4B';
const tintaDe = (e: ElemCapa, c: EntradaCatalogo, forma: FormaCapa, p?: Proyecto) => {
  if (!e.color && TINTA_FERRO[c.id]) return TINTA_FERRO[c.id];
  if (forma === 'puntos' && !e.color && !ICONO_CAPA[c.id] && p?.elementos.some((x) => x.tipo === 'capa' && !x.oculto && x.id !== e.id
    && ((x.como ?? entradaDe(x.capa)?.tipo) === 'areas' || (x.como ?? entradaDe(x.capa)?.tipo) === 'calor'))) return BURBUJA_SOBRE_AREAS;
  return colorDeCapa(e, forma);
};

/** Capa de rótulos de región (nombre y sin valor, como las regiones físicas): se rotula, no se rellena. */
// Las capas de los grupos con año (Internet 1850–2026) llevan nombre pero también leyenda; sus hitos (rótulos de año) no.
const esDeRotulos = (c: EntradaCatalogo) => c.id === 'inet-hitos' || (Boolean(c.campos?.nombre) && !c.campos?.valor && !GRUPOS_ANIO[c.grupo] && !c.campos?.color);

/**
 * Atribución corta para la línea de fuente del vídeo. Si las notas del catálogo dan un crédito literal («…»), ese;
 * si no, la fuente sin el paréntesis y, si no es dominio público ni CC0, su licencia.
 */
export const creditoDe = (c: EntradaCatalogo, idioma: 'es' | 'en' = 'es') => {
  const en = idioma === 'en';
  const licencia = (en ? c.licencia_en : undefined) ?? c.licencia ?? '';
  const literal = en
    ? (/(?:Credit|Attribution)[^«“"]*[«“"]([^»”"]+)[»”"]/.exec(c.notas_en ?? '')?.[1] ?? /(?:Crédito|Atribución):\s*«([^»]+)»/.exec(c.notas ?? '')?.[1])
    : /(?:Crédito|Atribución):\s*«([^»]+)»/.exec(c.notas ?? '')?.[1];
  // Libre solo si nada de la mezcla pide atribución (ferro-abierta-mundo: CC0 de Wikidata, pero CC BY-SA de Wikipedia).
  const libre = /dominio público|cc0|public domain/i.test(c.licencia ?? '') && !/\bBY\b/.test(c.licencia ?? '');
  // El crédito literal lleva la licencia si no la nombra ya (CC BY pide citarla).
  if (literal) return libre || /\bCC\b|licen/i.test(literal) ? literal.trim() : `${literal.trim()}, ${licencia}`;
  const fuente = ((en ? c.fuente_en : undefined) ?? c.fuente).replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  return libre ? fuente : `${fuente}, ${licencia}`;
};

/**
 * Línea de fuente en el idioma del vídeo: cada crédito de capa guardado en español se cambia por el suyo en inglés
 * (el de la capa, o el del catálogo para proyectos guardados antes de `credito_en`).
 */
export const fuenteDeCapasEn = (fuente: string, elementos: readonly {tipo: string; capa?: string; credito?: string; credito_en?: string}[]) => {
  const pares = new Map<string, string>();
  for (const e of elementos) {
    if (e.tipo !== 'capa' || !e.credito) continue;
    const c = e.capa ? entradaDe(e.capa) : undefined;
    const enT = e.credito_en ?? (c ? creditoDe(c, 'en') : undefined);
    if (enT && enT !== e.credito) pares.set(e.credito.trim(), enT.trim());
  }
  // Créditos enteros, el más largo antes (varios llevan « · » dentro: «UKDS ReShare 852991 · NRM/SMG, CC BY 4.0»).
  let r = fuente;
  for (const [es, enT] of [...pares].sort((a, b) => b[0].length - a[0].length)) r = r.split(es).join(enT);
  return r;
};

/**
 * Añade un crédito a la línea de fuente (trozos separados por « · ») si no está ya: tampoco si un trozo que ya está
 * lo cubre («Natural Earth» cubre «Natural Earth 10m populated places»).
 */
export const sumarCredito = (fuente: string, credito: string) => {
  const c = credito.trim();
  if (!c) return fuente;
  const trozos = fuente.split(' · ').map((x) => x.trim()).filter(Boolean);
  if (trozos.some((x) => x.toLowerCase() === c.toLowerCase() || c.toLowerCase().startsWith(x.toLowerCase()))) return fuente;
  return [...trozos, c].join(' · ');
};
/**
 * Quita un crédito de la línea de fuente (solo si está tal cual). Un crédito puede llevar « · » dentro («MLIT · FFE ·
 * Getlink · © OpenStreetMap…»): se quita la secuencia entera de trozos, no solo los que coinciden sueltos.
 */
export const restarCredito = (fuente: string, credito: string) => {
  const trozos = fuente.split(' · ').map((x) => x.trim()).filter(Boolean);
  const pz = credito.split(' · ').map((x) => x.trim()).filter(Boolean);
  if (!pz.length) return trozos.join(' · ');
  for (let i = 0; i + pz.length <= trozos.length; i++) {
    if (pz.every((x, k) => trozos[i + k] === x)) {
      trozos.splice(i, pz.length);
      break;
    }
  }
  return trozos.join(' · ');
};

/** Nombre de cada forma de capa, para el editor. */
export const NOMBRE_FORMA: Record<FormaCapa, string> = {
  lineas: 'Líneas', areas: 'Áreas', puntos: 'Burbujas', flujos: 'Flujos', calor: 'Mapa de calor',
};

// ── Datos ──────────────────────────────────────────────────────────────────────────

type FC = GeoJSON.FeatureCollection;
const datos = new Map<string, Promise<FC | null>>();
const datosListos = new Map<string, FC>();
const cargarDatos = (c: EntradaCatalogo) => {
  let d = datos.get(c.id);
  if (!d) {
    d = fetch(abs(c.archivo)).then((r) => (r.ok ? r.json() : null)).then((j: FC | null) => {
      if (j?.features) datosListos.set(c.id, j);
      return j;
    }).catch(() => null);
    datos.set(c.id, d);
  }
  return d;
};

let avisarListo: (() => void) | null = null;
/** El editor repinta cuando llega una capa que aún se estaba descargando. */
export const alLlegarDatos = (fn: () => void) => (avisarListo = fn);
/**
 * Repinta una sola vez cuando llega una descarga. Antes cada pasada de aplicarTematicas con la capa aún en camino colgaba
 * otro `.then(avisarListo)` de la misma promesa: al llegar, cientos de repintados seguidos, y cada uno colgaba más de las
 * capas que seguían descargando. Con las 11 capas de Ferrocarriles 1800–2000 eran >20 000 pasadas (rótulos de país,
 * ciudades tapadas, colocación de etiquetas en cada una) y el editor se quedaba colgado minutos.
 */
const avisados = new WeakSet<Promise<unknown>>();
const avisarAlLlegar = (pr: Promise<unknown>, si: (v: unknown) => boolean = () => true) => {
  if (avisados.has(pr)) return;
  avisados.add(pr);
  void pr.then((v) => si(v) && avisarListo?.());
};

// Ciudades del atlas (data/ciudades.geojson): un aeropuerto o un puerto con el mismo nombre al lado de una ciudad que el
// atlas ya rotula no se rotula otra vez, y los nombres en inglés de los datos (Baghdad, Muscat) pasan al español.
type CiudadAtlas = {en: LonLat; nombre: string; es: string; ingles: string; local: string; rank: number; capital: boolean};
let ciudadesAtlas: CiudadAtlas[] | null = null;
/** Rótulos de país del atlas (centro y nombre): las bases evitan escribir su nombre encima. */
let paisesAtlas: {en: LonLat; nombre: string; minLabel: number}[] = [];
let cargaCiudades: Promise<unknown> | null = null;
const cargarCiudades = () => {
  if (!cargaCiudades) void fetch(abs('data/paises-etiquetas.geojson')).then((r) => (r.ok ? r.json() : null)).then((j: FC | null) => {
    paisesAtlas = (j?.features ?? []).map((f) => ({en: (f.geometry as GeoJSON.Point).coordinates as LonLat, nombre: String(f.properties?.nombre ?? ''),
      minLabel: Number(f.properties?.min_label ?? 5)}));
  }).catch(() => undefined);
  cargaCiudades ??= fetch(abs('data/ciudades.geojson')).then((r) => (r.ok ? r.json() : null)).then((j: FC | null) => {
    ciudadesAtlas = (j?.features ?? []).filter((f) => f.geometry?.type === 'Point').map((f) => {
      const q = f.properties ?? {};
      return {en: (f.geometry as GeoJSON.Point).coordinates as LonLat, nombre: normalizar(String(q.nombre ?? '')),
        es: String(q.nombre ?? ''), ingles: normalizar(String(q.nombre_en ?? '')), local: normalizar(String(q.nombre_local ?? '')),
        rank: Number(q.rank ?? 9), capital: Number(q.capital ?? 0) === 1};
    });
  }).catch(() => (ciudadesAtlas = []));
  return cargaCiudades;
};
const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Catálogo y datos de todas las capas del proyecto, listos antes de pintar (el render no espera a nada más). */
export const precargarTematicas = async (p: Proyecto) => {
  const capas = p.elementos.filter((e): e is ElemCapa => e.tipo === 'capa');
  if (!capas.length) return;
  await cargarCatalogo();
  await Promise.all([cargarCiudades(),
    ...capas.map((e) => entradaDe(e.capa)).filter((c): c is EntradaCatalogo => Boolean(c)).map(cargarDatos)]);
};

/** Nombre corto de un aeropuerto: sin «Aeropuerto (Internacional) de» ni «Int'l», y sin el apellido tras el guion. */
const nombreCorto = (n: string) => n
  .replace(/^aeropuerto(\s+(internacional|regional|municipal|nacional))?(\s+(de|del))?\s+/i, '')
  .replace(/\s+int'?l\.?$/i, '').split(/\s*[-–\/]\s*/)[0].trim();

/** ¿Se parecen dos nombres normalizados (iguales, o uno contiene al otro)? */
const parecido = (a: string, b: string) => Boolean(a && b) && (a.includes(b) || b.includes(a));

/**
 * ¿Rotula ya el atlas, en este plano, una ciudad a menos de 30 km con ese nombre (o uno que lo contiene, o contenido en
 * él)? Solo cuenta si se ve: el rango 0–1 desde z 2,5 y el 2–3 desde z 5 (como las capas 'ciudades-' del atlas), y con
 * solo rótulos de la historia, solo las capitales. Si no, Bombay o Calcuta se quedaban sin nombre en un plano de la India.
 */
const repiteCiudad = (en: LonLat, nombre: string, plano: Plano | null) => {
  const n = normalizar(nombre);
  if (!n || !ciudadesAtlas) return false;
  const visible = (c: CiudadAtlas) => {
    if (c.rank > 3) return false;
    if (!plano) return true;
    if (plano.sinCiudades) return false;
    if (plano.soloCapitales && !c.capital) return false;
    return plano.zoom >= (c.rank <= 1 ? 2.5 : 5);
  };
  return ciudadesAtlas.some((c) => visible(c) && distKm(c.en, en) < 30 && (parecido(c.nombre, n) || parecido(c.ingles, n)));
};

/** Nombre en español de Natural Earth (Bagdad, Mascate) si hay una ciudad a menos de 30 km que se llame así en inglés. */
const enEspanol = (en: LonLat, nombre: string) => {
  const n = normalizar(nombre);
  if (!n || !ciudadesAtlas) return nombre;
  let mejor: CiudadAtlas | null = null;
  let dmin = 30;
  for (const c of ciudadesAtlas) {
    if (Math.abs(c.en[1] - en[1]) > 0.3) continue;
    const d = distKm(c.en, en);
    if (d < dmin && (c.ingles === n || c.local === n) && c.es && normalizar(c.es) !== n) [mejor, dmin] = [c, d];
  }
  return mejor ? mejor.es : nombre;
};

// ── Preparación: filtro, piezas sueltas, valor normalizado y orden del barrido ────────

type Pieza = GeoJSON.Feature<GeoJSON.Point | GeoJSON.LineString | GeoJSON.Polygon>;
type Trazo = {coords: LonLat[]; acum: number[]; largo: number; v: number; caja: [number, number, number, number]; id?: number; a0?: number; a1?: number;
  /** Progreso en que se retira (cable fuera de servicio); Infinity si no. */
  b?: number};
type Preparada = {forma: FormaCapa; fc: FC; trazos: Trazo[]; clave: string; rotulos: FC; niveles: number; paso: number;
  /** Con animación: años que recorre (orden por año) y n.º de piezas con estado. */
  anim?: {y0: number; y1: number; n: number}};
/** Plano en que entra la capa (zoom y centro a 960 de ancho): decide qué áreas diminutas sobran y qué regiones se rotulan. */
type Plano = {zoom: number; centro: LonLat; soloCapitales?: boolean; sinCiudades?: boolean; atlas?: boolean};

const preparadas = new Map<string, Preparada>();
/** Caja [oeste, sur, este, norte] de cada rasgo (se calcula una vez por rasgo). */
const cajaRasgo = new WeakMap<object, [number, number, number, number]>();
const cajaRasgoDe = (f: GeoJSON.Feature): [number, number, number, number] => {
  let k = cajaRasgo.get(f);
  if (k) return k;
  k = [180, 90, -180, -90];
  const ver = (c: unknown): void => {
    if (!Array.isArray(c)) return;
    if (typeof c[0] === 'number') {
      const [x, y] = c as number[];
      k![0] = Math.min(k![0], x); k![1] = Math.min(k![1], y); k![2] = Math.max(k![2], x); k![3] = Math.max(k![3], y);
    } else for (const h of c) ver(h);
  };
  ver((f.geometry as {coordinates?: unknown} | null)?.coordinates);
  cajaRasgo.set(f, k);
  return k;
};
/** ¿Algún rasgo de la colección cae dentro del encuadre actual del mapa? */
const tocaEncuadre = (fc: FC, map: MapLibre) => {
  const b = map.getBounds();
  const [o, s, e, n] = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  if (e - o >= 360) return fc.features.some((f) => { const k = cajaRasgoDe(f); return k[3] >= s && k[1] <= n; });
  const dentro = (k: number[], d: number) => k[2] + d >= o && k[0] + d <= e && k[3] >= s && k[1] <= n;
  return fc.features.some((f) => { const k = cajaRasgoDe(f); return dentro(k, 0) || dentro(k, 360) || dentro(k, -360); });
};

const KM_GRADO = 111.2;
const distKm = (a: LonLat, b: LonLat) => {
  const k = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  return Math.hypot((b[0] - a[0]) * k, b[1] - a[1]) * KM_GRADO;
};

/** Separa las geometrías múltiples en piezas: cada una entra en el barrido por su cuenta. */
/** Límite de latitud de la rejilla de los datos (el de Mercator): el borde de arriba y de abajo es corte, no costa. */
const LAT_REJILLA = 85.06;
/**
 * Contorno de un polígono como líneas, sin los tramos que caen sobre una línea de la rejilla de paso `paso` (meridianos
 * y paralelos múltiplos de `paso`, y ±85,06°): son los cortes entre celdas. Con paso 0 devuelve los anillos enteros.
 */
const contornoSinCortes = (pol: number[][][], paso: number): number[][][] => {
  const enLinea = (v: number, lat: boolean) => (paso > 0 && Math.abs(v / paso - Math.round(v / paso)) < 1e-9)
    || (lat && paso > 0 && Math.abs(Math.abs(v) - LAT_REJILLA) < 1e-9);
  const out: number[][][] = [];
  for (const anillo of pol) {
    if (!paso) {
      out.push(anillo);
      continue;
    }
    const n = anillo.length - 1; // cerrado: el último repite el primero
    const corte = (i: number) => {
      const a = anillo[i], b = anillo[i + 1];
      return (a[0] === b[0] && enLinea(a[0], false)) || (a[1] === b[1] && enLinea(a[1], true));
    };
    // Empieza justo después de un corte (si lo hay) para no partir en dos un tramo que cruza el inicio del anillo.
    let ini = 0;
    for (let i = 0; i < n; i++) if (corte(i)) {
      ini = (i + 1) % n;
      break;
    }
    let tramo: number[][] = [];
    for (let k = 0; k < n; k++) {
      const i = (ini + k) % n;
      if (corte(i)) {
        if (tramo.length > 1) out.push(tramo);
        tramo = [];
        continue;
      }
      if (!tramo.length) tramo.push(anillo[i]);
      tramo.push(anillo[i + 1]);
    }
    if (tramo.length > 1) out.push(tramo);
  }
  return out;
};

const piezas = (f: GeoJSON.Feature): Pieza[] => {
  const g = f.geometry;
  if (!g) return [];
  const de = (geometry: Pieza['geometry']): Pieza => ({type: 'Feature', properties: f.properties ?? {}, geometry});
  switch (g.type) {
    case 'Point': case 'LineString': case 'Polygon': return [de(g)];
    case 'MultiPoint': return g.coordinates.map((c) => de({type: 'Point', coordinates: c}));
    case 'MultiLineString': return g.coordinates.map((c) => de({type: 'LineString', coordinates: c}));
    case 'MultiPolygon': return g.coordinates.map((c) => de({type: 'Polygon', coordinates: c}));
    default: return [];
  }
};

const vertices = (g: Pieza['geometry']): number[][] =>
  g.type === 'Point' ? [g.coordinates] : g.type === 'LineString' ? g.coordinates : g.coordinates[0] ?? [];

const cajaDe = (vs: number[][]): [number, number, number, number] => {
  let [o, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of vs) {
    if (x < o) o = x;
    if (x > e) e = x;
    if (y < s) s = y;
    if (y > n) n = y;
  }
  return [o, s, e, n];
};

const enAnillo = (x: number, y: number, anillo: number[][]) => {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i];
    const [xj, yj] = anillo[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
};
const enPais = (x: number, y: number, mp: MultiPolygon) =>
  mp.some((pol) => enAnillo(x, y, pol[0]) && !pol.slice(1).some((h) => enAnillo(x, y, h)));

/** Caja de cada país (para mirar primero la caja y solo luego el polígono). */
const cajasPaises = new WeakMap<Map<string, MultiPolygon>, [[number, number, number, number], MultiPolygon][]>();
const cajasDe = (geometrias: Map<string, MultiPolygon>) => {
  let r = cajasPaises.get(geometrias);
  if (!r || r.length !== geometrias.size) {
    r = [...geometrias.values()].map((mp) => [cajaDe(mp.flatMap((pol) => pol[0])), mp]);
    cajasPaises.set(geometrias, r);
  }
  return r;
};

/** Pieza dentro de alguno de los países: algún vértice (hasta 24, repartidos) cae dentro. */
const dentroDePaises = (vs: number[][], paises: MultiPolygon[]) => {
  const paso = Math.max(1, Math.floor(vs.length / 24));
  for (let i = 0; i < vs.length; i += paso) if (paises.some((mp) => enPais(vs[i][0], vs[i][1], mp))) return true;
  return false;
};

const claveDe = (e: ElemCapa, forma: FormaCapa, plano: Plano | null) => JSON.stringify([e.capa, forma, e.filtro ?? {}, e.direccion,
  e.estilo?.rotulos ?? null, e.animacion ? [e.animacion.orden, e.animacion.escalonado, e.animacion.anioDesde, e.animacion.anioHasta] : null, plano && [Math.round(plano.zoom * 2) / 2, Math.round(plano.centro[0]), Math.round(plano.centro[1]),
    Boolean(plano.soloCapitales), Boolean(plano.sinCiudades), Boolean(plano.atlas)]]);

/** Punto donde rotular un polígono: su centroide si cae dentro; si no, el punto interior más cercano a él. */
const puntoRotulo = (anillo: number[][]): LonLat => {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const f = anillo[j][0] * anillo[i][1] - anillo[i][0] * anillo[j][1];
    a += f;
    cx += (anillo[j][0] + anillo[i][0]) * f;
    cy += (anillo[j][1] + anillo[i][1]) * f;
  }
  const [o, s, e, n] = cajaDe(anillo);
  const c: LonLat = Math.abs(a) > 1e-12 ? [cx / (3 * a), cy / (3 * a)] : [(o + e) / 2, (s + n) / 2];
  if (enAnillo(c[0], c[1], anillo)) return c;
  let mejor: LonLat = c;
  let dmin = Infinity;
  for (let i = 1; i < 12; i++) {
    for (let j = 1; j < 12; j++) {
      const x = o + ((e - o) * i) / 12;
      const y = s + ((n - s) * j) / 12;
      const d = Math.hypot(x - c[0], y - c[1]);
      if (d < dmin && enAnillo(x, y, anillo)) [mejor, dmin] = [[x, y], d];
    }
  }
  return mejor;
};

/** El punto de agua más cercano (16 rumbos, hasta 1,5°) a uno en tierra, con 0,04° de margen. Si no hay, el mismo. */
const alMar = (q: number[], enTierra: (x: number, y: number) => boolean): number[] => {
  for (let r = 0.04; r <= 1.5; r += 0.04) {
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8;
      const [x, y] = [q[0] + r * Math.cos(a) / Math.cos((q[1] * Math.PI) / 180), q[1] + r * Math.sin(a)];
      if (!enTierra(x, y)) {
        const m = (r + 0.04) / r;
        const [mx, my] = [q[0] + (x - q[0]) * m, q[1] + (y - q[1]) * m];
        return enTierra(mx, my) ? [x, y] : [mx, my];
      }
    }
  }
  return q;
};

/** Km por píxel (a 960 de ancho) a ese zoom y latitud. */
const kmPorPx = (zoom: number, lat: number) => (40075 * Math.cos((lat * Math.PI) / 180)) / (512 * Math.pow(2, zoom));

/**
 * Nombres de las bases sin pisar los rótulos de país ni de ciudad del atlas, ni otros nombres ni símbolos: cada nombre prueba a la derecha, a la
 * izquierda, arriba y abajo de su símbolo y se queda con el primer sitio libre (propiedad `anc`: ancla del texto); si no hay, se queda sin nombre.
 * Todo en píxeles a 960 de ancho y con medidas aproximadas (con margen). El atlas coloca sus rótulos de país sin colisión, por eso se evitan aquí.
 */
const colocarRotulosBases = (features: {properties: Record<string, unknown>; geometry: GeoJSON.Geometry}[], n: number, plano: Plano) => {
  const z = plano.zoom;
  const ancho = 512 * 2 ** z;
  const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  const px = (en: LonLat): [number, number] => [((en[0] - plano.centro[0]) * ancho) / 360, -((mercY(en[1]) - mercY(plano.centro[1])) * ancho) / (2 * Math.PI)];
  type Caja = [number, number, number, number];
  const choca = (a: Caja, b: Caja) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const fsPais = Math.min(40, Math.max(11, 13 * Math.pow(40 / 13, (z - 4) / 4))) * 0.9;
  const fsCiudad = 13;
  const fsBase = 11 * Math.pow(26 / 11, (z - 3) / 5);
  const caja = (c: [number, number], w: number, h: number): Caja => [c[0] - w / 2, c[1] - h / 2, c[0] + w / 2, c[1] + h / 2];
  const ocupado: Caja[] = [];
  for (const p of paisesAtlas) if (p.minLabel <= z + 0.25) ocupado.push(caja(px(p.en), p.nombre.length * fsPais * 0.78 + 8, fsPais * 1.5));
  for (const c of ciudadesAtlas ?? []) {
    if (c.rank > 3 || plano.sinCiudades || (plano.soloCapitales && !c.capital) || z < (c.rank <= 1 ? 2.5 : 5)) continue;
    const [x, y] = px(c.en);
    ocupado.push([x - 6, y - fsCiudad, x + c.es.length * fsCiudad * 0.55 + 8, y + 4]);
  }
  const R = 14;
  const simbolos = features.map((f) => (f.geometry.type === 'Point' ? px(f.geometry.coordinates as LonLat) : null));
  simbolos.forEach((s) => s && ocupado.push([s[0] - R, s[1] - R, s[0] + R, s[1] + R]));
  const rotuladas = features.map((f, i) => ({f, i})).filter(({f}) => Number(f.properties.puestoRotulo) < n)
    .sort((a, b) => Number(a.f.properties.puestoRotulo) - Number(b.f.properties.puestoRotulo));
  for (const {f, i} of rotuladas) {
    const s = simbolos[i];
    const nombre = String(f.properties.nombre ?? '');
    if (!s || !nombre) continue;
    const w = Math.min(nombre.length * 0.5, 10) * fsBase + 4;
    const h = Math.ceil((nombre.length * 0.5) / 10) * 1.25 * fsBase + 2;
    const propio = ocupado.findIndex((o) => o[0] === s[0] - R && o[1] === s[1] - R);
    const intentos: [string, Caja][] = [
      ['left', [s[0] + R, s[1] - h / 2, s[0] + R + w, s[1] + h / 2]], ['right', [s[0] - R - w, s[1] - h / 2, s[0] - R, s[1] + h / 2]],
      ['bottom', [s[0] - w / 2, s[1] - R - h, s[0] + w / 2, s[1] - R]], ['top', [s[0] - w / 2, s[1] + R, s[0] + w / 2, s[1] + R + h]],
    ];
    const libre = intentos.find(([, b]) => !ocupado.some((o, k) => k !== propio && choca(b, o)));
    if (libre) {
      f.properties.anc = libre[0];
      ocupado.push(libre[1]);
    } else f.properties.puestoRotulo = 1e6;
  }
};

const preparar = (e: ElemCapa, c: EntradaCatalogo, fc: FC, forma: FormaCapa, geometrias: Map<string, MultiPolygon>,
  plano: Plano | null): Preparada | null => {
  const clave = claveDe(e, forma, plano);
  const ya = preparadas.get(e.id);
  if (ya?.clave === clave) return ya;
  const f: FiltroCapa = {...(e.filtro ?? {})};
  // Carreteras y ferrocarriles: solo los principales si no se pide otra cosa (todos juntos son una maraña).
  if (!f.categorias?.length && SOLO_PRINCIPALES.has(c.id)) f.categorias = ['principal'];
  // Bases militares: son casi dos mil. Sin zona ni país, solo las de más peso (importancia ≥ 4); con zona o país, desde la 2.
  if (esBases(c) && f.minimo == null) f.minimo = f.caja || f.paises?.length || f.operadores?.length ? 2 : 4;
  const paises = (f.paises ?? []).map((i) => geometrias.get(i.toUpperCase())).filter((g): g is MultiPolygon => Boolean(g));
  if (f.paises?.length && !paises.length) return null; // las fronteras aún no han llegado: se reintenta
  const cats = f.categorias?.length ? new Set(f.categorias.map(String)) : null;
  // Áreas con filtro de países: se recortan a sus fronteras (un bosque que cruza a Paraguay no se cuela entero).
  let union: MultiPolygon | null = null;
  if (forma === 'areas' && paises.length) {
    try {
      union = paises.length === 1 ? paises[0] : polygonClipping.union(paises[0], ...paises.slice(1));
    } catch {
      union = null;
    }
  }
  const {valor: campoValor, nombre: campoNombre, categoria: campoCat} = c.campos ?? {};
  let lista: {p: Pieza; val: number; caja: [number, number, number, number]; capital: boolean}[] = [];
  for (const orig of fc.features) {
    const props = orig.properties ?? {};
    if (cats && !(campoCat && cats.has(String(props[campoCat])))) continue;
    if (f.operadores?.length && !f.operadores.some((o) => o.toUpperCase() === String(props.operador ?? '').toUpperCase())) continue;
    const val = campoValor != null && Number.isFinite(Number(props[campoValor])) ? Number(props[campoValor]) : 1;
    if (f.minimo != null && val < f.minimo) continue;
    if (f.hasta != null && c.campos?.anio && (props[c.campos.anio] == null || !(Number(props[c.campos.anio]) <= f.hasta))) continue;
    if (f.amarres?.length && !f.amarres.some((a) => ` ${String(props.amarre ?? '')} `.includes(` ${normalizarAmarre(a)} `))) continue;
    if (f.hasta != null && !f.conRetirados && c.campos?.fin && props[c.campos.fin] != null && Number(props[c.campos.fin]) <= f.hasta) continue;
    for (let p of piezas(orig)) {
      // Un flujo de origen a destino (dos puntos) se dibuja como un arco, no como una recta.
      if (forma === 'flujos' && p.geometry.type === 'LineString' && p.geometry.coordinates.length === 2) {
        p = {...p, geometry: {type: 'LineString', coordinates: densificar(p.geometry.coordinates as LonLat[], 'arco')}};
      }
      const vs = vertices(p.geometry);
      if (!vs.length) continue;
      const caja = cajaDe(vs);
      if (f.caja && (caja[2] < f.caja[0] || caja[0] > f.caja[2] || caja[3] < f.caja[1] || caja[1] > f.caja[3])) continue;
      // Calor recortado a una caja: los puntos a menos de 0,5° del borde pesan menos (el corte seco dejaba un borde recto).
      if (f.caja && forma === 'calor' && p.geometry.type === 'Point') {
        const [x, y] = p.geometry.coordinates;
        const d = Math.min(x - f.caja[0], f.caja[2] - x, y - f.caja[1], f.caja[3] - y);
        p = {...p, properties: {...p.properties, atenua: +Math.max(0, Math.min(1, d / 0.5)).toFixed(3)}};
      }
      if (paises.length && !dentroDePaises(vs, paises)) continue;
      const capital = Boolean(campoCat) && /^capital$/i.test(String(props[campoCat!]));
      if (union && p.geometry.type === 'Polygon') {
        let dentro: MultiPolygon = [];
        try {
          dentro = polygonClipping.intersection(p.geometry.coordinates as PolyClip, union);
        } catch {
          dentro = [p.geometry.coordinates as PolyClip];
        }
        for (const pol of dentro) {
          lista.push({p: {...p, geometry: {type: 'Polygon', coordinates: pol}}, val, caja: cajaDe(pol[0]), capital});
        }
        continue;
      }
      lista.push({p, val, caja, capital});
    }
  }
  // Áreas diminutas para el plano: fuera las de menos de ~4 px de lado (8 px las manchas urbanas, que parecían motas).
  const kmPx = plano ? kmPorPx(plano.zoom, plano.centro[1]) : 0;
  if (forma === 'areas' && kmPx > 0) {
    lista = lista.filter(({caja}) => {
      const k = Math.cos((((caja[1] + caja[3]) / 2) * Math.PI) / 180);
      return Math.max((caja[2] - caja[0]) * k, caja[3] - caja[1]) * KM_GRADO >= (c.id === 'areas-urbanas' ? 8 : 4) * kmPx;
    });
  }
  // Burbujas (sin símbolo) a menos de 40 km: una sola, la mayor, con la suma de las dos (Howrah se suma a Calcuta; si no,
  // dos anillos concéntricos y el nombre de la pequeña). Con 25 seguían anidadas Delhi, Ghaziabad y Noida, o Bombay y Thane.
  if (forma === 'puntos' && !ICONO_CAPA[c.id]) {
    const juntas: typeof lista = [];
    for (const x of [...lista].sort((a, b) => b.val - a.val)) {
      if (x.p.geometry.type !== 'Point') {
        juntas.push(x);
        continue;
      }
      const en = x.p.geometry.coordinates as LonLat;
      const otra = juntas.find((y) => y.p.geometry.type === 'Point' && distKm(y.p.geometry.coordinates as LonLat, en) < 40);
      if (otra) otra.val += x.val;
      else juntas.push({...x});
    }
    lista = juntas;
  }
  // Rutas marítimas: los extremos que caen en tierra (el puerto de la costa de Bandar Abbas o Qeshm, a 1:10m) se
  // recortan hasta el último vértice en el agua; si no, la ruta moría sobre la costa.
  if (c.id === 'rutas-maritimas' && geometrias.size) {
    const tierra = cajasDe(geometrias);
    const enTierra = (x: number, y: number) => tierra.some(([cj, mp]) => x >= cj[0] && x <= cj[2] && y >= cj[1] && y <= cj[3] && enPais(x, y, mp));
    lista = lista.flatMap((x) => {
      if (x.p.geometry.type !== 'LineString') return [x];
      const vs = x.p.geometry.coordinates;
      let a = 0;
      let b = vs.length - 1;
      while (a < b && enTierra(vs[a][0], vs[a][1])) a++;
      while (b > a && enTierra(vs[b][0], vs[b][1])) b--;
      if (b - a < 1) return [];
      // En todo el recorrido: los vértices en tierra (y los puntos intermedios de un tramo que la cruza, cada 0,15°) se
      // llevan al agua más cercana con un margen de 0,04°. Si no, la ruta pasaba por encima de Ras al-Hadd.
      const coords: number[][] = [vs[a]];
      for (let i = a + 1; i <= b; i++) {
        const [p0, p1] = [vs[i - 1], vs[i]];
        const n = Math.floor(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / 0.15);
        for (let k = 1; k < n; k++) {
          const q = [p0[0] + ((p1[0] - p0[0]) * k) / n, p0[1] + ((p1[1] - p0[1]) * k) / n];
          if (enTierra(q[0], q[1])) coords.push(alMar(q, enTierra));
        }
        coords.push(enTierra(p1[0], p1[1]) ? alMar(p1, enTierra) : p1);
      }
      return [{...x, p: {...x.p, geometry: {type: 'LineString' as const, coordinates: coords}}, caja: cajaDe(coords)}];
    });
  }
  // Carreteras y ferrocarriles en un plano general: fuera los tramos cortos (menos de 40 px a z<5, 25 px a z<6), que
  // tejían una telaraña sobre Europa. Lo que queda son los ejes largos.
  // Las redes históricas por año (campo `anio`: ferrocarriles 1825–1911) se dibujan enteras: su crecimiento es el dato.
  if (forma === 'lineas' && esViaTerrestre(c) && !c.campos?.anio && plano && plano.zoom < 6) {
    // El ferrocarril viene en tramos más cortos: con el mismo umbral desaparecía casi entero.
    // La red actual de todo el mundo (escenario «de 1825 a hoy», z 2–3): umbral bajo, o no queda ni un eje.
    const minPx = c.id === 'ferrocarriles-red-actual' && plano.zoom < 4 ? 6 : (plano.zoom < 5 ? 40 : 25) * (c.id === 'ferrocarriles' || c.id === 'ferrocarriles-red-actual' ? 0.5 : 1);
    lista = lista.filter(({p}) => {
      const vs = p.geometry.coordinates as number[][];
      let km = 0;
      for (let i = 1; i < vs.length; i++) km += distKm(vs[i - 1] as LonLat, vs[i] as LonLat);
      return km >= minPx * kmPx;
    });
  }
  // Solo las N mayores: en burbujas, 40 si no se dice otra cosa (cientos de burbujas no se leen en un plano).
  const maximo = f.maximo ?? (esBases(c) ? 120 : forma === 'puntos' ? 40 : undefined);
  if (maximo != null && lista.length > maximo) lista = [...lista].sort((a, b) => b.val - a.val).slice(0, Math.max(0, maximo));
  // Valor normalizado (v, 0–1): raíz para las burbujas (área proporcional), logaritmo curvado para el calor, lineal en el resto.
  let min = Infinity;
  let max = -Infinity;
  for (const x of lista) {
    if (x.val < min) min = x.val;
    if (x.val > max) max = x.val;
  }
  // Áreas por clases: cada nivel distinto, un escalón igual de la rampa (temperatura de −99 a 25 °C no se aplasta).
  const niveles = forma === 'areas' ? [...new Set(lista.map((x) => x.val))].sort((a, b) => a - b) : [];
  // Valores ordinales (importancia 1–6): de mínimo a máximo; las cantidades (población), proporcionales desde 0.
  const ordinal = /^(importancia|rango|nivel)$/.test(campoValor ?? '');
  const norm = (x: number) => {
    if (!(max > min)) return 1;
    if (forma === 'areas') return niveles.length > 1 ? niveles.indexOf(x) / (niveles.length - 1) : 1;
    if (forma === 'puntos') return ordinal ? Math.sqrt((x - min) / (max - min)) : Math.sqrt(Math.max(0, x) / Math.max(1e-9, max));
    // Calor: logaritmo con curva (^2,5): lo disperso casi no pesa y los núcleos destacan; lineal, una sola mancha.
    if (forma === 'calor') return Math.pow(Math.log1p(Math.max(0, x)) / Math.log1p(Math.max(1e-9, max)), 2.5);
    return (x - min) / (max - min);
  };
  // Orden del barrido (k, 0–1): proyección del centro de cada pieza sobre la dirección de avance.
  const ux = Math.sin((e.direccion * Math.PI) / 180);
  const uy = Math.cos((e.direccion * Math.PI) / 180);
  const proy = lista.map(({caja}) => {
    const lat = (caja[1] + caja[3]) / 2;
    return ((caja[0] + caja[2]) / 2) * Math.cos((lat * Math.PI) / 180) * ux + lat * uy;
  });
  let pmin = Infinity;
  let pmax = -Infinity;
  for (const x of proy) {
    if (x < pmin) pmin = x;
    if (x > pmax) pmax = x;
  }
  // Tamaño en km² aproximado de cada pieza (desempata el orden: la región mayor se rotula antes).
  const tam = lista.map(({caja}) => (caja[2] - caja[0]) * Math.cos((((caja[1] + caja[3]) / 2) * Math.PI) / 180) * (caja[3] - caja[1]));
  const rango = [...lista.keys()].sort((a, b) => lista[b].val - lista[a].val || tam[b] - tam[a]);
  const puesto = new Array<number>(lista.length);
  rango.forEach((i, r) => (puesto[i] = r));
  const trazos: Trazo[] = [];
  const features = lista.map(({p, val, caja, capital}, i) => {
    const v = norm(val);
    if (p.geometry.type === 'LineString') {
      const coords = p.geometry.coordinates as LonLat[];
      const acum = [0];
      for (let j = 1; j < coords.length; j++) acum.push(acum[j - 1] + distKm(coords[j - 1], coords[j]));
      if (acum[acum.length - 1] > 0) trazos.push({coords, acum, largo: acum[acum.length - 1], v, caja, id: i});
    }
    let nombre = campoNombre ? String(p.properties?.[campoNombre] ?? '') : '';
    if (c.id === 'aeropuertos') nombre = nombreCorto(nombre);
    if (nombre && p.geometry.type === 'Point' && !esBases(c)) nombre = enEspanol(p.geometry.coordinates as LonLat, nombre);
    // Lado en px (a 960) en el plano: las manchas pequeñas van sin borde (con él, parecen motas de suciedad).
    const lado = kmPx > 0 ? Math.sqrt(Math.max(0, tam[i])) * KM_GRADO / kmPx : 999;
    const repetido = forma === 'puntos' && p.geometry.type === 'Point' && nombre && repiteCiudad(p.geometry.coordinates as LonLat, nombre, plano);
    return {type: 'Feature' as const, geometry: p.geometry, properties: {
      v: +v.toFixed(4), k: pmax > pmin ? +((proy[i] - pmin) / (pmax - pmin)).toFixed(4) : 0, puesto: puesto[i], valor: val,
      nombre, capital: capital ? 1 : 0, repetido: repetido ? 1 : 0, lado: Math.round(lado),
      ...(p.properties?.atenua != null ? {atenua: p.properties.atenua} : {}),
      // Año de apertura (capas fechadas): queda en el dato del mapa para comprobar el filtro por año.
      ...(c.campos?.anio && p.properties?.[c.campos.anio] != null ? {anio: Number(p.properties[c.campos.anio])} : {}),
      ...(c.campos?.fin && p.properties?.[c.campos.fin] != null ? {fin: Number(p.properties[c.campos.fin])} : {}),
      ...(Number(p.properties?.rejilla) > 0 ? {rejilla: Number(p.properties!.rejilla)} : {}),
      // Color por pieza (cables submarinos): su color, el del propietario, si está planificado y su id (resaltado).
      ...(c.campos?.color ? {color: p.properties?.[c.campos.color], colorProp: p.properties?.colorProp, planificado: Number(p.properties?.planificado ?? 0),
        id: p.properties?.id} : {}),
      ...(esBases(c) ? {img: imagenBase(String(p.properties?.categoria ?? 'general'), p.properties?.operador as string | undefined)} : {}),
    }};
  });
  // Animación de entrada: cada pieza lleva su id (estado por pieza, sin rehacer teselas en cada fotograma) y su tramo
  // [a0, a1] del progreso global, según el orden (año, largo, barrido o todas a la vez).
  let animInfo: Preparada['anim'];
  const A = normalizarAnim(e.animacion);
  if (A && (forma === 'lineas' || forma === 'flujos' || forma === 'puntos')) {
    const largoDe = new Map(trazos.map((tr) => [tr.id!, tr.largo]));
    const pz = puestos(A, features.map((x) => Number((x.properties as {anio?: number}).anio ?? NaN)),
      features.map((x, i) => largoDe.get(i) ?? x.properties.v), features.map((x) => x.properties.k));
    const w = ventanaDe(A);
    features.forEach((x, i) => {
      const [a0, a1] = tramoPieza(pz.r[i], w);
      Object.assign(x.properties, {a0, a1});
      (x as GeoJSON.Feature).id = i;
    });
    features.forEach((x) => {
      const fin = (x.properties as {fin?: number}).fin;
      Object.assign(x.properties, {b: A.orden === 'anio' && fin != null ? +pRetiro(fin, w, pz.y0, pz.y1).toFixed(5) : 9});
    });
    for (const tr of trazos) {
      const q = features[tr.id!].properties as unknown as {a0: number; a1: number; b: number};
      [tr.a0, tr.a1, tr.b] = [q.a0, q.a1, q.b];
    }
    animInfo = {y0: pz.y0, y1: pz.y1, n: features.length};
  }
  // Puesto entre las que se pueden rotular (sin las que repiten una ciudad del atlas, ni, en el atlas, las capitales,
  // que ya lleva el mapa): «rotulos: 6» son seis nombres. Antes Delhi y Daca gastaban dos y Chennai se quedaba sin él.
  let pr = 0;
  for (const x of [...features].sort((a, b) => a.properties.puesto - b.properties.puesto)) {
    const fuera = x.properties.repetido || (plano?.atlas && x.properties.capital);
    (x.properties as Record<string, number | string>).puestoRotulo = fuera ? 1e6 : pr++;
  }
  if (esBases(c) && plano) colocarRotulosBases(features, Math.max(0, Math.round(e.estilo?.rotulos ?? 0)), plano);
  // Las burbujas grandes debajo de las pequeñas; las áreas de menor a mayor nivel (las anidadas, encima).
  features.sort((a, b) => (forma === 'puntos' ? b.properties.v - a.properties.v : a.properties.v - b.properties.v));
  // Regiones con nombre: un punto de rótulo por región, y el puesto entre las que caen en el plano (no en el mundo).
  const rotulos: GeoJSON.Feature[] = [];
  if (forma === 'areas' && esDeRotulos(c)) {
    const z = plano?.zoom ?? 3;
    const gx = 360 / (512 * Math.pow(2, z));
    const [cx, cy] = plano?.centro ?? [0, 0];
    const cand = features.filter((x) => x.geometry.type === 'Polygon').map((x) => {
      const anillo = (x.geometry as GeoJSON.Polygon).coordinates[0];
      return {x, en: puntoRotulo(anillo), caja: cajaDe(anillo)};
    }).filter(({en, caja}) => {
      if (!plano) return true;
      // Dentro del encuadre (con margen, la cámara inclinada ve más arriba) y ni diminuta ni más grande que el plano.
      const kx = Math.cos((cy * Math.PI) / 180);
      const lado = Math.max((caja[2] - caja[0]) * Math.cos((en[1] * Math.PI) / 180) / kx, caja[3] - caja[1]) / gx;
      return Math.abs(en[0] - cx) < 560 * gx / kx && en[1] - cy < 420 * gx && cy - en[1] < 300 * gx && lado > 18 && lado < 1400;
    }).sort((a, b) => b.x.properties.v - a.x.properties.v || (b.caja[2] - b.caja[0]) * (b.caja[3] - b.caja[1]) - (a.caja[2] - a.caja[0]) * (a.caja[3] - a.caja[1]));
    cand.forEach(({x, en}, r) => {
      x.properties.puesto = r;
      rotulos.push({type: 'Feature', properties: {nombre: x.properties.nombre, puesto: r, k: x.properties.k}, geometry: {type: 'Point', coordinates: en}});
    });
    for (const x of features) if (!cand.some((y) => y.x === x)) x.properties.puesto = 1e6;
  }
  // Paso de la rejilla de los datos (calor): la menor diferencia habitual entre longitudes vecinas, en grados.
  let paso = 0;
  if (forma === 'calor') {
    const xs = [...new Set(lista.slice(0, 4000).filter((x) => x.p.geometry.type === 'Point')
      .map((x) => +(x.p.geometry as GeoJSON.Point).coordinates[0].toFixed(4)))].sort((a, b) => a - b);
    const difs = xs.slice(1).map((x, i) => x - xs[i]).filter((d) => d > 1e-4).sort((a, b) => a - b);
    paso = difs.length ? difs[Math.floor(difs.length * 0.25)] : 0;
  }
  // Áreas: el borde se dibuja con líneas propias, no con el contorno de los polígonos. Las capas de medio mundo vienen
  // partidas en celdas (scripts/rejilla-poligonos.mjs, propiedad `rejilla`) y el contorno del polígono trazaría la
  // rejilla; aquí se quitan los tramos que caen sobre sus líneas (cortes de celda, no borde de verdad).
  const contornos: GeoJSON.Feature[] = forma === 'areas' ? features.flatMap((x) =>
    x.geometry.type === 'Polygon' ? contornoSinCortes((x.geometry as GeoJSON.Polygon).coordinates, Number(x.properties.rejilla) || 0)
      .map((coordinates) => ({type: 'Feature' as const, properties: x.properties, geometry: {type: 'LineString' as const, coordinates}})) : []) : [];
  const r: Preparada = {forma, fc: {type: 'FeatureCollection', features: [...features, ...contornos]}, trazos, clave,
    rotulos: {type: 'FeatureCollection', features: rotulos},
    niveles: niveles.length, paso, anim: animInfo};
  preparadas.set(e.id, r);
  return r;
};

// ── Estética ───────────────────────────────────────────────────────────────────────

/** Rampas sobrias (calor y áreas por clases): de la crema del atlas a una tinta oscura, sin neón. */
export const RAMPAS: Record<string, string[]> = {
  // Arrancan ya separadas de la crema de la tierra (#F5E2D1): un primer tono cercano no se ve.
  arena: ['#DDB47A', '#CF9255', '#B86638', '#8F3F28', '#5A241E'],
  azul: ['#A9C1CF', '#7FA2BA', '#5682A3', '#335C80', '#1B3954'],
  verde: ['#B9CB92', '#93B06C', '#6C8D4E', '#476638', '#2B4324'],
  granate: ['#DDA58E', '#CB7F67', '#B3503E', '#8A2E2B', '#561A1C'],
  // Ámbar limpio para la población: sin el pardo de la arena, que sobre la crema parecía suciedad.
  // Pasos bien separados en luminancia (ΔL ≥ 12 entre clases vecinas): «Densa» y «Muy densa» no pueden ser dos naranjas iguales.
  ambar: ['#F3D9A0', '#EDB65C', '#D98A2E', '#B4621C', '#7E3C10'],
  // Zonas de población en tres clases: arena, ámbar y teja, a ΔL ≈ 16 una de otra.
  poblacion: ['#F2D6A2', '#E0A050', '#B0601F'],
  // Temperatura: del frío en lilas y grises pizarra (sin el celeste del mar: el Tíbet parecía un mar interior) a un rojo
  // ladrillo, con el templado casi crema en medio.
  termica: ['#5B5470', '#857D98', '#B6B0C0', '#DCD7CB', '#EDD49A', '#E8AF68', '#DB8546', '#C05A32', '#8E3324'],
  // Lluvia: del arena del desierto al verde oscuro de la selva (YlGn): con azules, la cuenca del Congo se fundía con el
  // golfo de Guinea.
  lluvia: ['#E9DDB0', '#CBD39A', '#A0C084', '#71A06B', '#467C53', '#285A3E'],
  // Cultivos: paja limpia (el caqui de la tinta de economía, en dos tonos, parecía sucio).
  trigo: ['#E8D592', '#C9A646'],
};

/** Paradas de una rampa repartida de v = 0 a v = 1. */
const paradasRampa = (rampa: string[]) => rampa.flatMap((col, i) => [rampa.length > 1 ? i / (rampa.length - 1) : 1, col]);

/** Rampa de una capa de áreas o de calor: la pedida, la de la capa, la de su tema o, en áreas, la de su propia tinta. */
const rampaDe = (e: ElemCapa, c: EntradaCatalogo, forma: FormaCapa, color: string): string[] => {
  const pedida = e.estilo?.rampa;
  if (pedida && RAMPAS[pedida]) return RAMPAS[pedida];
  // Con un color propio, áreas en tonos de ese color (si no, el color se ignoraría).
  if (forma === 'areas' && e.color) return [aclarar(color, 0.45), aclarar(color, 0.22), color];
  const id = RAMPA_CAPA[c.id] ?? (forma === 'calor' ? RAMPA_GRUPO[c.grupo] : undefined);
  if (id) return RAMPAS[id];
  return forma === 'calor' ? RAMPAS.arena : [aclarar(color, 0.45), aclarar(color, 0.22), color];
};

// Nombres de las clases para la leyenda (las del catálogo vienen en minúsculas y con guiones).
const UNIDAD_CAPA: Record<string, string> = {temperatura: '°C', precipitacion: 'mm/año'};
const NOMBRE_CLASE: Record<string, string> = {
  agricola: 'Agrícola', intensivo: 'Intensivo', bosque: 'Bosque', 'bosque-denso': 'Bosque denso', habitada: 'Habitada',
  densa: 'Densa', 'muy-densa': 'Muy densa',
};
const NOMBRE_CLASE_EN: Record<string, string> = {
  agricola: 'Agricultural', intensivo: 'Intensive', bosque: 'Forest', 'bosque-denso': 'Dense forest', habitada: 'Inhabited',
  densa: 'Dense', 'muy-densa': 'Very dense',
};
/** Leyenda en el idioma del vídeo: unidades y conectores de los tramos («mm/año» → «mm/yr», «a» → «to»). */
const UNIDAD_CAPA_EN: Record<string, string> = {temperatura: '°C', precipitacion: 'mm/yr'};
const humanizar = (s: string, en = false) => {
  if (en && NOMBRE_CLASE_EN[s]) return NOMBRE_CLASE_EN[s];
  if (NOMBRE_CLASE[s]) return NOMBRE_CLASE[s];
  const t = s.replace(/-/g, ' ').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : t;
};
const cifra = (n: number) => (n < 0 ? `−${Math.abs(n)}` : n >= 1000 ? n.toLocaleString('es-ES') : String(n));

/**
 * Fila de la leyenda. 'caja' (por defecto): muestra de color. 'linea': trazo de la capa (con traviesas si 'guion').
 * 'flujo': trazo con flecha sobre un trozo de mar. 'circulo': burbuja de referencia de 'radio' px (a 540 de alto).
 * 'icono': el símbolo de la capa (ancla, avión).
 */
export type FilaLeyenda = {color: string; texto: string; trama?: string; tipo?: 'caja' | 'linea' | 'flujo' | 'circulo' | 'icono';
  ancho?: number; guion?: boolean; radio?: number; icono?: string; borde?: string};
export type Leyenda = {
  titulo: string;
  filas: FilaLeyenda[];
  /** Mapa de calor: barra de degradado de la rampa, de lo bajo a lo alto. */
  degradado?: {colores: string[]; bajo: string; alto: string};
  /** Grupo con año (Ferrocarriles): fila corta (solo el nombre); se pintan juntas en una rejilla compacta (overlay.ts). */
  compacta?: {grupo: string; nota: string};
};
/**
 * Leyenda de una capa de áreas por clases (temperatura, lluvia, densidad…): color y texto de cada clase, de mayor a
 * menor. Con unidad, los tramos («10 a 15 °C»); si no, el nombre de la categoría. Una sola clase (manglares): una fila
 * con el nombre de la capa. Mapa de calor: barra de degradado. Null si no hay nada que explicar.
 */
/** Capas con algo dibujado en el último cuadro (id del elemento → sí/no). */
const enPantalla = new Map<string, boolean>();
export const capaEnPantalla = (id: string) => enPantalla.get(id) !== false;

export const leyendaDe = (e: ElemCapa, p?: Proyecto): Leyenda | null => {
  const c = entradaDe(e.capa);
  const forma = e.como ?? c?.tipo;
  if (!c || !forma || esDeRotulos(c) || e.estilo?.leyenda === false) return null;
  const fc = datosListos.get(c.id);
  if (!fc) return null;
  // Vídeo en inglés (opciones.idioma 'en'): el nombre inglés del catálogo (nombre_en).
  const titulo = (p?.opciones?.idioma === 'en' && c.nombre_en ? c.nombre_en : c.nombre).replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+([,.;:])/g, '$1').trim();
  const ga = GRUPOS_ANIO[c.grupo];
  if (ga) {
    // Año y fuente a la vista: la red de ese año, y de quién es el dato.
    const en = p?.opciones?.idioma === 'en';
    const anio = p ? anioGrupoActual(ga.id) : ga.max;
    // Un solo título «Ferrocarriles en 1870» para todo el grupo: lo lleva la primera capa visible del grupo.
    const primera = p?.elementos.find((x) => x.tipo === 'capa' && !x.oculto && entradaDe(x.capa)?.grupo === ga.id && capaEnPantalla(x.id))?.id === e.id;
    const abierta = c.trazo === 'discontinuo';
    const tituloG = !primera ? '' : ga.titulo(anio, en);
    if (ga.id === GRUPO_INTERNET) {
      // Internet: nombre de la capa y fuente corta; trazado esquemático dicho en la leyenda (no es la ruta real).
      const fuente = (en ? c.fuente_en ?? c.fuente : c.fuente).split(/[,(]/)[0].trim();
      const nom = titulo.replace(/:?\s*(nodos\s+|nodes\s+)?\d{4}(–\d{4})?$/i, '').trim();
      return {titulo: tituloG, filas: [forma === 'puntos'
        ? {tipo: 'circulo', color: tintaDe(e, c, 'puntos', p), radio: 4, texto: `${nom} · ${fuente}${en ? ' · year of first BBN map' : ' · año del primer mapa de BBN'}`}
        : {tipo: 'linea', color: tintaDe(e, c, 'lineas', p), guion: abierta, ancho: 2.8, texto: `${nom} · ${fuente}${en ? ' · schematic route' : ' · trazado esquemático'}`}]};
    }
    // Leyenda compacta: solo el nombre corto (catálogo «corto»); las fuentes y licencias van a la línea de créditos.
    const corto = (en ? c.corto_en ?? c.corto : c.corto) ?? titulo.replace(/:.*$/, '').trim();
    return {titulo: ga.titulo(anio, en), compacta: {grupo: ga.id, nota: en ? 'dashed: line-level date, current route' : 'discontinuo: fecha por línea, trazado actual'},
      filas: [{tipo: 'linea', color: tintaDe(e, c, 'lineas', p), guion: abierta, ancho: 2.8, texto: corto}]};
  }
  if (forma === 'lineas' || forma === 'flujos' || forma === 'puntos') return leyendaTrazos(e, c, forma, titulo, p);
  if (forma === 'calor') {
    const rampa = rampaDe(e, c, 'calor', colorDeCapa(e, 'calor'));
    return {titulo, filas: [], degradado: {colores: rampa.slice(0, 5), bajo: p?.opciones?.idioma === 'en' ? 'Low' : 'Baja', alto: p?.opciones?.idioma === 'en' ? 'High' : 'Alta'}};
  }
  const {valor, categoria} = c.campos ?? {};
  const clases = new Map<number, string>();
  for (const f of fc.features) {
    const v = valor != null ? Number(f.properties?.[valor]) : NaN;
    const cat = categoria ? String(f.properties?.[categoria] ?? '') : '';
    const n = Number.isFinite(v) ? v : clases.size;
    if (!clases.has(n)) clases.set(n, cat);
  }
  const vals = [...clases.keys()].sort((a, b) => a - b);
  if (!vals.length || vals.length > 9) return null;
  const color = colorDeCapa(e, 'areas');
  const rampa = rampaDe(e, c, 'areas', color);
  const paradas = paradasRampa(rampa);
  const colorEn = (v: number) => {
    for (let i = 2; i < paradas.length; i += 2) {
      const [v0, c0, v1, c1] = [paradas[i - 2] as number, paradas[i - 1] as string, paradas[i] as number, paradas[i + 1] as string];
      if (v <= v1) return mezclarHex(c0, c1, v1 > v0 ? (v - v0) / (v1 - v0) : 0);
    }
    return rampa[rampa.length - 1];
  };
  // Con trama (solo en capas de una clase: en las de clases se ignora), la muestra lleva la trama.
  const trama = e.estilo?.trama && vals.length === 1 ? oscurecer(color, 0.08) : undefined;
  if (vals.length === 1) return {titulo: '', filas: [{color: colorEn(1), texto: titulo, trama}]};
  const enL = p?.opciones?.idioma === 'en';
  const unidad = (enL ? UNIDAD_CAPA_EN : UNIDAD_CAPA)[c.id];
  const filas = vals.map((v, i) => {
    const sig = vals[i + 1];
    const texto = unidad
      ? i === 0 ? `< ${cifra(sig)} ${unidad}` : sig == null ? `> ${cifra(v)} ${unidad}` : `${cifra(v)} ${enL ? 'to' : 'a'} ${cifra(sig)} ${unidad}`
      : humanizar(clases.get(v) ?? String(v), enL);
    return {color: colorEn(i / (vals.length - 1)), texto, trama};
  });
  return {titulo, filas: filas.reverse()};
};

/** Cifra corta para la leyenda de burbujas: 12 M, 850 000. */
const cifraCorta = (n: number) => n >= 1e6 ? `${(n / 1e6).toLocaleString('es-ES', {maximumFractionDigits: 1})} M`
  : n.toLocaleString('es-ES');
/** Un valor «redondo» (1, 2 o 5 por potencia de 10) igual o menor que x. */
const redondo = (x: number) => {
  const e = Math.pow(10, Math.floor(Math.log10(Math.max(1e-9, x))));
  return [5, 2, 1].map((k) => k * e).find((v) => v <= x) ?? e;
};
const UNIDAD_BURBUJA: Record<string, string> = {pob: 'hab.'};

/** Leyenda de los cables submarinos: rampa por año, el cable resaltado o una muestra; con el año del filtro si lo hay. */
const leyendaCables = (e: ElemCapa, c: EntradaCatalogo, titulo: string, p?: Proyecto): Leyenda => {
  const en = p?.opciones?.idioma === 'en';
  const hasta = e.filtro?.hasta;
  const tit = hasta != null ? (en ? `${titulo} in service by ${hasta}` : `${titulo} en servicio en ${hasta}`) : titulo;
  const fc = datosListos.get(c.id);
  const resaltar = (e.estilo?.resaltar ?? []).map((x) => String(x).toLowerCase());
  if (resaltar.length && fc) {
    const filas: FilaLeyenda[] = [];
    for (const f of fc.features) {
      const q = f.properties ?? {};
      if (!resaltar.includes(String(q.id).toLowerCase()) && !resaltar.includes(String(q.nombre).toLowerCase())) continue;
      const ya = filas.find((x) => x.texto.startsWith(String(q.nombre)));
      // Un sistema puede venir en varios trazados (uno gris, en obras): la muestra toma el color de los demás.
      if (ya) {
        if (!e.color && ya.color === '#939597' && q.color !== '#939597') ya.color = String(q.color);
        continue;
      }
      const color = e.color || (e.estilo?.colorPor === 'propietario' ? q.colorProp : q.color) || '#2477B3';
      filas.push({tipo: 'linea', color, ancho: 4, texto: q.anio ? `${q.nombre} · ${q.anio}` : String(q.nombre)});
    }
    filas.push({tipo: 'linea', color: '#9AA3AD', ancho: 1.6, texto: en ? 'Other cables' : 'Resto de cables'});
    return {titulo: tit, filas};
  }
  if (!e.color && e.estilo?.colorPor === 'anio') {
    const [r0, r1, r2, r3, r4] = RAMPA_ANIO_CABLES;
    return {titulo: tit, filas: [
      {tipo: 'linea', color: r0[1], ancho: 3, texto: en ? 'Before 1995' : 'Antes de 1995'},
      {tipo: 'linea', color: r1[1], ancho: 3, texto: '1995–2004'}, {tipo: 'linea', color: r2[1], ancho: 3, texto: '2005–2014'},
      {tipo: 'linea', color: r3[1], ancho: 3, texto: '2015–2021'}, {tipo: 'linea', color: r4[1], ancho: 3, texto: en ? '2022 onwards' : 'Desde 2022'},
      {tipo: 'linea', color: COLOR_PLANIFICADO, ancho: 3, texto: en ? 'Planned' : 'Planificado'},
    ]};
  }
  const muestra = e.color || '#2477B3';
  const como = e.color ? '' : e.estilo?.colorPor === 'propietario' ? (en ? ' · colour by owner' : ' · color por propietario') : (en ? ' · colour per cable' : ' · color de cada cable');
  return {titulo: '', filas: [{tipo: 'linea', color: muestra, ancho: 3, texto: `${tit}${como}`}]};
};

/** Leyenda de líneas, flujos y puntos: una muestra del trazo, la ruta con flecha, dos burbujas de referencia o el símbolo. */
const leyendaTrazos = (e: ElemCapa, c: EntradaCatalogo, forma: FormaCapa, titulo: string, p?: Proyecto): Leyenda | null => {
  const color = tintaDe(e, c, forma, p);
  if (forma === 'lineas' && tieneColorPorPieza(c.campos)) return leyendaCables(e, c, titulo, p);
  if (forma === 'lineas') {
    const via = c.id === 'ferrocarriles' || c.id === 'ferrocarriles-red-actual';
    const infra = esViaTerrestre(c);
    return {titulo: '', filas: [{tipo: 'linea', color, texto: titulo, ancho: via ? 2.8 : infra ? 2.4 : 3, guion: via}]};
  }
  if (forma === 'flujos') {
    const base = e.color ? aclarar(color, 0.18) : '#F4EBDD';
    const cats = new Set(datosListos.get(c.id)?.features.map((f) => String(f.properties?.[c.campos?.categoria ?? ''] ?? '')));
    const filas: FilaLeyenda[] = [{tipo: 'flujo', color: base, texto: cats.size > 1 ? (p?.opciones?.idioma === 'en' ? 'Main route' : 'Ruta principal') : titulo, ancho: 4.2}];
    if (cats.size > 1) filas.push({tipo: 'flujo', color: base, texto: p?.opciones?.idioma === 'en' ? 'Secondary route' : 'Ruta secundaria', ancho: 1.6});
    return {titulo: cats.size > 1 ? titulo : '', filas};
  }
  if (esBases(c)) {
    // Un símbolo por tipo de base que haya en la vista (con su tinta, o la pedida).
    const hay = new Set((preparadas.get(e.id)?.fc.features ?? []).map((f) => String(f.properties?.img ?? '').split('|')[1]));
    const filas = Object.entries(TIPOS_BASE).filter(([k]) => hay.has(k)).map(([, t]) => ({tipo: 'icono' as const, color: e.color || t.color, texto: p?.opciones?.idioma === 'en' ? t.en : t.texto, icono: t.icono}));
    return filas.length ? {titulo: '', filas} : null;
  }
  const icono = ICONO_CAPA[c.id];
  if (icono) return {titulo: '', filas: [{tipo: 'icono', color, texto: titulo, icono}]};
  // Burbujas: dos círculos de referencia (un valor redondo cerca del mayor y otro a un cuarto), al radio del mapa.
  const prep = preparadas.get(e.id);
  const campo = c.campos?.valor ?? '';
  if (!prep || /^(importancia|rango|nivel)$/.test(campo)) return {titulo: '', filas: [{tipo: 'circulo', color, texto: titulo, radio: 7}]};
  const max = Math.max(0, ...prep.fc.features.map((f) => Number(f.properties?.valor ?? 0)));
  if (!(max > 0)) return null;
  const R = e.estilo?.radio ?? 28;
  const unidad = UNIDAD_BURBUJA[campo] ? ` ${UNIDAD_BURBUJA[campo]}` : '';
  const grande = redondo(max);
  const chico = redondo(grande / 4);
  const filas = [grande, chico].map((v) => ({tipo: 'circulo' as const, color, borde: oscurecer(color, 0.55),
    radio: R * 0.06 + R * 0.94 * Math.sqrt(v / max), texto: `${cifraCorta(v)}${unidad}`}));
  return {titulo, filas};
};

const mezclar = (hex: string, con: number, k: number) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (con - v) * k));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};
const aclarar = (hex: string, k: number) => mezclar(hex, 255, k);
const mezclarHex = (a: string, b: string, k: number) => {
  const [x, y] = [parseInt(a.slice(1), 16), parseInt(b.slice(1), 16)];
  const c = [16, 8, 0].map((d) => Math.round(((x >> d) & 255) + (((y >> d) & 255) - ((x >> d) & 255)) * k));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};
const oscurecer = (hex: string, k: number) => mezclar(hex, 0, k);
const conAlfa = (hex: string, a: number) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${+a.toFixed(3)})`;
};

const suave = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const azar = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Rayado fino a 45° de una tinta (áreas con trama): 1,4 px de raya cada 12 px (a pixelRatio 2). */
const idTrama = (color: string) => `tm-trama2|${color}`;
const dibujarTrama = (color: string) => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 24;
  const c = cv.getContext('2d')!;
  c.strokeStyle = color;
  c.lineWidth = 2.8;
  for (const d of [-24, 0, 24]) {
    c.beginPath();
    c.moveTo(d, 24);
    c.lineTo(d + 24, 0);
    c.stroke();
  }
  return c.getImageData(0, 0, 24, 24);
};

/** Símbolo de un punto (ancla de puerto, avión de aeropuerto): disco de su tinta con filo de papel y la silueta en crema. */
const idIcono = (icono: string, color: string) => `tm-icono|${icono}|${color}`;
const dibujarIcono = (icono: string, color: string) => {
  const L = 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = L;
  const c = cv.getContext('2d')!;
  c.beginPath();
  c.arc(L / 2, L / 2, L / 2 - 3, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = '#FFF8EE';
  c.stroke();
  const s = silueta(icono);
  if (s) {
    c.save();
    c.translate(L / 2, L / 2);
    c.scale(0.38, 0.38);
    c.translate(-50, -50);
    c.fillStyle = '#FFF8EE';
    c.fill(s);
    c.restore();
  }
  return c.getImageData(0, 0, L, L);
};

/** Id de la imagen de una base: tipo y bandera (la del operador, solo si hay banderita dibujada). */
const imagenBase = (cat: string, operador?: string) => `tm-base|${TIPOS_BASE[cat] ? cat : 'general'}|${operador && hayBandera(operador) ? operador.toUpperCase() : ''}`;
/** Símbolo de una base: disco de la tinta de su tipo (o la pedida) con su silueta, y la banderita en hexágono abajo a la derecha. */
const dibujarBase = (cat: string, iso: string, tinta?: string) => {
  const L = 64;
  const t = TIPOS_BASE[cat] ?? TIPOS_BASE.general;
  const cv = document.createElement('canvas');
  cv.width = cv.height = L;
  const c = cv.getContext('2d')!;
  c.beginPath();
  c.arc(L / 2, L / 2, L / 2 - 3, 0, Math.PI * 2);
  c.fillStyle = tinta || t.color;
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = '#FFF8EE';
  c.stroke();
  const s = silueta(t.icono);
  if (s) {
    c.save();
    c.translate(L / 2, L / 2);
    c.scale(0.38, 0.38);
    c.translate(-50, -50);
    c.fillStyle = '#FFF8EE';
    c.fill(s);
    c.restore();
  }
  if (iso) {
    // Filo de papel (hexágono algo mayor, en crema) y la bandera encima.
    c.save();
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      c[i ? 'lineTo' : 'moveTo'](46 + 12.5 * Math.cos(a), 46 + 12.5 * Math.sin(a));
    }
    c.closePath();
    c.fillStyle = '#FFF8EE';
    c.fill();
    c.restore();
    dibujarBandera(c, iso, 46, 46, 10.5);
  }
  return c.getImageData(0, 0, L, L);
};

// ── Capas de MapLibre de cada elemento ───────────────────────────────────────────────

const VACIA: FC = {type: 'FeatureCollection', features: []};
const UNION = {'line-join': 'round', 'line-cap': 'round'} as const;
// Las áreas llevan en la misma fuente sus polígonos (relleno) y sus contornos como líneas (borde).
const SOLO_POLIGONOS = ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]] as unknown as FilterSpecification;
const SOLO_LINEAS = ['in', ['geometry-type'], ['literal', ['LineString', 'MultiLineString']]] as unknown as FilterSpecification;
/** Ancho por zoom (×0,6 a z2, ×1 a z5, ×1,7 a z9): las líneas engordan algo al acercarse, sin pasarse. */
const porZoom = (base: ExpressionSpecification | number): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], 2, ['*', 0.6, base], 5, base, 9, ['*', 1.7, base]] as ExpressionSpecification;
/** Grupos con año (ferrocarriles, Internet) en vista mundial: más grueso a zoom bajo, para que una línea suelta de China,
 * Australia o Turquía se vea a zoom 1–2 (con porZoom se quedaba en 0,6 × y el guion crema la tapaba). */
const porZoomMundo = (base: number): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], 0.5, base * 1.5, 2, base * 1.2, 5, base, 9, base * 1.7] as ExpressionSpecification;

type Registro = {forma: FormaCapa; capas: string[]};
const registros = new WeakMap<MapLibre, Map<string, Registro>>();
/** Datos ya puestos en la fuente de cada elemento, por mapa (el editor y el render pueden convivir en la página). */
const fijadosDe = new WeakMap<MapLibre, Map<string, string>>();
const fijadosEn = (map: MapLibre) => {
  let f = fijadosDe.get(map);
  if (!f) fijadosDe.set(map, (f = new Map()));
  return f;
};

/**
 * Dónde se meten: áreas y calor bajo el mar del atlas (que les recorta la costa: la temperatura no pinta el
 * Mediterráneo) o, sin él, bajo las fronteras; líneas, flujos y burbujas sobre ellas y bajo todo lo demás.
 */
const anclaDe = (map: MapLibre, forma: FormaCapa) => {
  if ((forma === 'areas' || forma === 'calor') && map.getLayer('mar-encima')) return 'mar-encima';
  if ((forma === 'areas' || forma === 'calor') && map.getLayer('fronteras')) return 'fronteras';
  for (const id of ['mm-foco', 'mm-tramas', 'mm-pais-borde']) if (map.getLayer(id)) return id;
  return undefined;
};

// Capas animadas (src/anim-capas.ts): halo de las piezas recién dibujadas (fuente principal, estado por pieza) y, en una
// fuente propia (-rev), el trozo ya dibujado de las que avanzan: halo, núcleo claro y la chispa de la punta.
const brilloDe = (src: string): LayerSpecification => ({id: `${src}-brillo`, type: 'line', source: src, layout: {...UNION, visibility: 'none'},
  paint: {'line-blur': 5}});
const revDe = (src: string): LayerSpecification[] => [
  {id: `${src}-rev-brillo`, type: 'line', source: `${src}-rev`, filter: ['==', ['geometry-type'], 'LineString'], layout: {...UNION, visibility: 'none'}, paint: {'line-blur': 5}},
  {id: `${src}-rev`, type: 'line', source: `${src}-rev`, filter: ['==', ['geometry-type'], 'LineString'], layout: {...UNION, visibility: 'none'}, paint: {}},
  {id: `${src}-chispa`, type: 'circle', source: `${src}-rev`, filter: ['==', ['geometry-type'], 'Point'], layout: {visibility: 'none'},
    paint: {'circle-pitch-alignment': 'map', 'circle-blur': 0.6}},
];

const capasDe = (id: string, forma: FormaCapa, atlas: boolean): LayerSpecification[] => {
  const src = `tm-${id}`;
  const anim = `tm-${id}-anim`;
  switch (forma) {
    case 'lineas':
      return [
        brilloDe(src),
        {id: `${src}-linea`, type: 'line', source: src, layout: UNION, paint: {}},
        // Ferrocarril: guiones de papel sobre la línea oscura (el signo de vía de los atlas). Solo de cerca (z6+): en un
        // plano general las traviesas partían la vía en trocitos sueltos.
        {id: `${src}-guion`, type: 'line', source: src, minzoom: 6, layout: {'line-join': 'round', 'line-cap': 'butt', visibility: 'none'},
          paint: {'line-dasharray': [2.4, 2.4]}},
        {id: `${src}-anim`, type: 'line', source: anim, filter: ['==', ['geometry-type'], 'LineString'], layout: UNION, paint: {}},
        ...revDe(src),
      ];
    case 'flujos':
      return [
        brilloDe(src),
        {id: `${src}-linea`, type: 'line', source: src, layout: UNION, paint: {}},
        ...revDe(src),
        {id: `${src}-anim`, type: 'line', source: anim, filter: ['==', ['geometry-type'], 'LineString'], layout: UNION, paint: {}},
        {id: `${src}-part`, type: 'circle', source: anim, filter: ['==', ['get', 'tipo'], 'part'],
          paint: {'circle-pitch-alignment': 'map'}},
        {id: `${src}-flecha`, type: 'symbol', source: anim, filter: ['==', ['get', 'tipo'], 'flecha'], layout: {
          'icon-image': 'mm-flecha', 'icon-rotate': ['get', 'rumbo'], 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map',
          'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-size': ['get', 'tam']}, paint: {}},
      ];
    case 'areas':
      // Sin antialias en los rellenos: con él, la costura entre teselas de un relleno translúcido se veía como una raya
      // (hacia los 23° N en la India). El contorno ya lo dibuja la capa del borde.
      return [
        {id: `${src}-relleno`, type: 'fill', source: src, filter: SOLO_POLIGONOS, paint: {'fill-antialias': false}},
        {id: `${src}-trama`, type: 'fill', source: src, filter: SOLO_POLIGONOS, paint: {'fill-antialias': false}},
        // El borde, de las líneas de contorno que añade preparar (sin los cortes de la rejilla de los datos).
        {id: `${src}-borde`, type: 'line', source: src, filter: SOLO_LINEAS, layout: UNION, paint: {}},
        // Nombres de región (regiones físicas): serifa cursiva espaciada, en el punto de rótulo de cada una.
        {id: `${src}-nombre`, type: 'symbol', source: anim, layout: {
          'text-field': ['upcase', ['get', 'nombre']], 'text-font': FUENTE_SERIFA_CURSIVA,
          'text-size': ['interpolate', ['exponential', 1.3], ['zoom'], 3, 15, 8, 34], 'text-letter-spacing': 0.22,
          'text-max-width': 9, 'text-line-height': 1.15, 'symbol-sort-key': ['get', 'puesto'], 'text-padding': 8,
          ...(atlas ? {'text-pitch-alignment': 'map', 'text-rotation-alignment': 'map'} : {})}, paint: {}},
      ];
    case 'puntos':
      return [
        {id: `${src}-pulso`, type: 'circle', source: src, paint: {'circle-pitch-alignment': 'map', 'circle-color': 'rgba(0,0,0,0)'}},
        {id: `${src}-burbuja`, type: 'circle', source: src, layout: {'circle-sort-key': ['-', 1, ['get', 'v']]},
          paint: {'circle-pitch-alignment': 'map'}},
        // Puertos y aeropuertos: su símbolo (ancla, avión) en vez de la burbuja; los que se pisan, fuera.
        // El nombre va en el mismo símbolo, pegado (radial 0,8 em) y obligatorio: o salen los dos o ninguno (antes
        // «Düsseldorf» salía sin su avión y «Bruselas Sur» a 60 px de él). Los que repiten una ciudad del atlas conservan
        // el símbolo y pierden solo el nombre (si no, se iban Heathrow o Charles de Gaulle y quedaban los secundarios).
        {id: `${src}-icono`, type: 'symbol', source: src, layout: {
          'icon-size': ['+', 0.36, ['*', 0.26, ['get', 'v']]], 'icon-padding': 1, 'symbol-sort-key': ['get', 'puesto'],
          'icon-pitch-alignment': 'map', 'icon-rotation-alignment': 'viewport', visibility: 'none',
          'text-field': '', 'text-font': atlas ? FUENTE_TIMES_CURSIVA : FUENTE_SERIFA_CURSIVA,
          'text-size': ['interpolate', ['exponential', 1.33], ['zoom'], 3, 11, 8, 26],
          'text-variable-anchor': ['right', 'left', 'top', 'bottom'], 'text-radial-offset': 0.8, 'text-optional': false,
          'icon-optional': false, 'text-padding': 2,
          ...(atlas ? {'text-pitch-alignment': 'map', 'text-rotation-alignment': 'map'} : {})}, paint: {}},
        {id: `${src}-rotulo`, type: 'symbol', source: src, layout: {
          'text-field': ['get', 'nombre'], 'text-font': atlas ? FUENTE_TIMES_CURSIVA : FUENTE_SERIFA_CURSIVA,
          'text-size': ['interpolate', ['exponential', 1.33], ['zoom'], 3, 12, 8, 30],
          'text-variable-anchor': ['top', 'bottom', 'right', 'left'],
          'text-radial-offset': ['+', 0.55, ['*', 1.1, ['get', 'v']]],
          ...(atlas ? {'text-pitch-alignment': 'map', 'text-rotation-alignment': 'map'} : {}),
          'symbol-sort-key': ['get', 'puesto'], 'text-padding': 3}, paint: {}},
      ];
    case 'calor':
      return [{id: `${src}-calor`, type: 'heatmap', source: src, paint: {}}];
  }
};

const asegurarCapas = (map: MapLibre, e: ElemCapa, forma: FormaCapa, atlas: boolean) => {
  let reg = registros.get(map);
  if (!reg) registros.set(map, (reg = new Map()));
  const r = reg.get(e.id);
  const src = `tm-${e.id}`;
  // Cambio de forma (o estilo recargado, que se lleva las capas): se rehace todo.
  if (r && (r.forma !== forma || !map.getSource(src))) quitar(map, e.id);
  if (reg.get(e.id) && map.getSource(src)) return;
  map.addSource(src, {type: 'geojson', data: VACIA, lineMetrics: forma === 'lineas' || forma === 'flujos', tolerance: 0.3});
  map.addSource(`tm-${e.id}-anim`, {type: 'geojson', data: VACIA, tolerance: 0});
  if (forma === 'lineas' || forma === 'flujos') map.addSource(`tm-${e.id}-rev`, {type: 'geojson', data: VACIA, tolerance: 0});
  const capas = capasDe(e.id, forma, atlas);
  // Territorios en disputa: encima de los rellenos de país (debajo, el verde de India tapaba Arunachal entero).
  const ancla = e.capa === 'disputados' ? ['mm-tramas', 'mm-pais-borde', 'mm-foco'].find((id) => map.getLayer(id)) : anclaDe(map, forma);
  // Los nombres de región van entre los rótulos de la historia y los de los vecinos: se colocan después de los primeros
  // y antes que los segundos (con el resto de la capa, bajo el mar, los vecinos los echaban: solo salía SAHARA).
  for (const c of capas) {
    const nombre = c.id.endsWith('-nombre') && map.getLayer('paises-etiquetas') ? 'paises-etiquetas' : ancla;
    map.addLayer(c, nombre);
  }
  reg.set(e.id, {forma, capas: capas.map((c) => c.id)});
  fijadosEn(map).delete(e.id);
  fijadosEn(map).delete(`${e.id}|anim`);
  fijadosEn(map).delete(`${e.id}|rev`);
  estadosDe(map).delete(e.id);
};

const quitar = (map: MapLibre, id: string) => {
  const reg = registros.get(map);
  const r = reg?.get(id);
  for (const c of r?.capas ?? []) if (map.getLayer(c)) map.removeLayer(c);
  estadosDe(map).delete(id);
  for (const s of [`tm-${id}`, `tm-${id}-anim`, `tm-${id}-rev`]) if (map.getSource(s)) map.removeSource(s);
  reg?.delete(id);
  fijadosEn(map).delete(id);
  fijadosEn(map).delete(`${id}|anim`);
};


const pintar = (map: MapLibre, capa: string, prop: string, valor: unknown) => {
  if (!map.getLayer(capa)) return;
  // MapLibre compara con el valor que ya tiene y no hace nada si es igual.
  map.setPaintProperty(capa, prop as never, valor as never);
};
// Visibilidad decidida en la pasada y aplicada al final, una vez por capa. Antes una misma pasada encendía el guion de
// cada vía (bucle «todas las capas de la entrada visibles») y luego lo apagaba (no es vía ni discontinuo): dos cambios
// de estilo reales por pasada → 'styledata' en el fotograma siguiente → main.ts volvía a aplicar() → otra vez. Con las
// 11 capas de Ferrocarriles 1800–2000 el editor no salía de ese bucle (miles de pasadas, recolocación de rótulos en cada
// fotograma) y la prueba del editor se colgaba.
let visPendiente: Map<string, boolean> | null = null;
const ver = (map: MapLibre, capa: string, si: boolean) => {
  if (visPendiente) {
    visPendiente.set(capa, si);
    return;
  }
  if (!map.getLayer(capa)) return;
  const v = si ? 'visible' : 'none';
  if (map.getLayoutProperty(capa, 'visibility') !== v) map.setLayoutProperty(capa, 'visibility', v);
};

// ── Guiones y partículas que avanzan ─────────────────────────────────────────────────

/** Punto y rumbo a s km del inicio de un trazo. */
const enTrazo = (tr: Trazo, s: number): {en: LonLat; rumbo: number} => {
  const a = tr.acum;
  let lo = 0;
  let hi = a.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (a[m] <= s) lo = m;
    else hi = m;
  }
  const p0 = tr.coords[lo];
  const p1 = tr.coords[hi];
  const f = a[hi] > a[lo] ? (s - a[lo]) / (a[hi] - a[lo]) : 0;
  const k = Math.cos((p0[1] * Math.PI) / 180);
  return {en: [p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f],
    rumbo: (Math.atan2((p1[0] - p0[0]) * k, p1[1] - p0[1]) * 180) / Math.PI};
};
/** Trozo de trazo entre s0 y s1 km. */
const tramo = (tr: Trazo, s0: number, s1: number): LonLat[] => {
  const pts = [enTrazo(tr, s0).en];
  for (let i = 0; i < tr.acum.length; i++) if (tr.acum[i] > s0 && tr.acum[i] < s1) pts.push(tr.coords[i]);
  pts.push(enTrazo(tr, s1).en);
  return pts;
};

/**
 * Guiones (o partículas) a lo largo de los trazos en el segundo t. La separación sale del zoom del plano en que entra
 * la capa (≈ 64 px a 960 de ancho) y es fija en el mapa: al acercarse la cámara los guiones se separan con él, sin
 * saltos. Cada trazo tiene su fase (fija), así no marchan todos a la vez.
 */
const guiones = (map: MapLibre, p: Proyecto, e: ElemCapa, prep: Preparada, t: number, prog: number) => {
  const est = e.estilo ?? {};
  const vista = vistaEn(p.camara, e.desde, 960);
  const zoom = vista?.zoom ?? map.getZoom();
  const lat = vista?.centro[1] ?? map.getCenter().lat;
  const kmPx = (40075 * Math.cos((lat * Math.PI) / 180)) / (512 * Math.pow(2, zoom));
  const S = 64 * kmPx;
  const D = S * (prep.forma === 'flujos' ? 0.34 : 0.22);
  const ritmo = Math.max(0.3, est.ritmo ?? (prep.forma === 'flujos' ? 1.4 : 2.2));
  const avance = ((t - e.desde) / ritmo) * S;
  const part = prep.forma === 'flujos' && est.animacion === 'particulas';
  const flechas = prep.forma === 'flujos' && est.flechas !== false && !part;
  // Solo lo que se ve (con margen): con la cámara inclinada, los límites ya cubren el horizonte.
  const b = map.getBounds();
  const mx = (b.getEast() - b.getWest()) * 0.3;
  const my = (b.getNorth() - b.getSouth()) * 0.3;
  const vista4 = [b.getWest() - mx, b.getSouth() - my, b.getEast() + mx, b.getNorth() + my];
  const out: GeoJSON.Feature[] = [];
  prep.trazos.forEach((tr, i) => {
    const [o, s, este, n] = tr.caja;
    if (este < vista4[0] || o > vista4[2] || n < vista4[1] || s > vista4[3]) return;
    if (tr.largo < S * 0.6) return;
    const hasta = tr.largo * prog;
    const fase = azar(i) * S;
    for (let x = ((avance + fase) % S) - S; x < hasta; x += S) {
      const a = Math.max(0, x);
      const z = Math.min(hasta, x + D);
      if (z - a < D * 0.15) continue;
      if (part) {
        out.push({type: 'Feature', properties: {tipo: 'part', v: tr.v}, geometry: {type: 'Point', coordinates: enTrazo(tr, z).en}});
        continue;
      }
      out.push({type: 'Feature', properties: {tipo: 'guion', v: tr.v}, geometry: {type: 'LineString', coordinates: tramo(tr, a, z)}});
      if (flechas && z === x + D) {
        const cab = enTrazo(tr, z);
        out.push({type: 'Feature', properties: {tipo: 'flecha', v: tr.v, rumbo: cab.rumbo, tam: 0.35 + 0.14 * tr.v},
          geometry: {type: 'Point', coordinates: cab.en}});
      }
    }
  });
  return out;
};

// ── Pintado en el segundo t ──────────────────────────────────────────────────────────

/** Ventana del barrido: cada pieza tarda este tanto (en fracción del total) en aparecer del todo. */
const VENTANA = 0.22;
const alfaBarrido = (prog: number): ExpressionSpecification =>
  ['min', 1, ['max', 0, ['/', ['-', prog * (1 + VENTANA), ['get', 'k']], VENTANA]]] as ExpressionSpecification;

/**
 * Atlas con capas a la vista. Con carreteras o ferrocarriles, los rótulos de país (sin halo en el atlas) llevan un halo
 * del color de la tierra, para que las líneas no les atraviesen las letras. Con una capa de áreas o de calor, halo de
 * papel de 1,2 px y opacidad 0,8: al 0,56 sin halo, ARABIA SAUDITA o YEMEN se perdían sobre el rojo pardo y el Ucayali
 * cruzaba PERÚ. Y con cualquier capa, el mar casi plano (dos tonos): la batimetría saturada competía con la capa.
 */
const haloPaises = (map: MapLibre, p: Proyecto, t: number) => {
  if (p.estilo !== 'atlas') return;
  const vivas = p.elementos.filter((e): e is ElemCapa => e.tipo === 'capa' && !e.oculto && visibilidad(t, e.desde, e.hasta, e.fundido) > 0);
  const lineas = vivas.some((e) => (e.capa === 'carreteras' || e.capa === 'ferrocarriles' || e.capa === 'ferrocarriles-red-actual') && (e.como ?? 'lineas') === 'lineas');
  const areas = vivas.some((e) => {
    const c = entradaDe(e.capa);
    const forma = e.como ?? c?.tipo;
    return Boolean(c) && (forma === 'areas' || forma === 'calor') && !esDeRotulos(c!);
  });
  const tierra = map.getLayer('tierra') ? map.getPaintProperty('tierra', 'fill-color') : null;
  for (const id of ['paises-etiquetas', 'paises-etiquetas-vecinos', 'mm-etiquetas-extra', 'mm-etiquetas-extra-v']) {
    if (!map.getLayer(id)) continue;
    const vecino = id.endsWith('-v') || id.endsWith('vecinos');
    if (typeof tierra === 'string') {
      const claro = areas ? '#F5E9DA' : tierra;
      pintar(map, id, 'text-halo-color', vecino ? claro : haloHistoriaAtlas(claro));
    }
    // Los de la historia nunca sin halo: sobre el relieve de un país resaltado no se leían.
    pintar(map, id, 'text-halo-width', lineas ? 2 : areas ? 1.2 : vecino ? 0 : 1.5);
    const base = areas ? 0.8 : 0.56;
    const op = vecino ? opacidadPaisAtlas(base) : opacidadHistoriaAtlas(base);
    if (JSON.stringify(map.getPaintProperty(id, 'text-opacity')) !== JSON.stringify(op)) pintar(map, id, 'text-opacity', op);
  }
  if (map.getLayer('mar-terrazas')) {
    // El mar es el fondo de todo el cuadro: su cambio al temático se leía como un corte (23-12, bloqueo-taiwan 9:16 t29,
    // la capa de rutas a 0,5 s del corte de 28,5: dos fotogramas seguidos con el 70 % del cuadro distinto). Si la capa
    // entra en los primeros 1,6 s de un plano (o del vídeo), el mar ya es temático desde el corte; si no, cambia en 1,5 s
    // como mínimo (con los 0,6 s de la capa seguía viéndose de golpe), en pasos de 5 %.
    const cortesMar = [0, ...cortesDe(p.camara)];
    const k = Math.round(Math.max(0, ...p.elementos.filter((e): e is ElemCapa => e.tipo === 'capa' && !e.oculto).map((e) => {
      const c = cortesMar.filter((x) => x <= e.desde + 1e-6 && e.desde - x <= 1.6).pop();
      return c != null ? visibilidadConCortes(t, c, e.hasta, Math.max(1.5, e.fundido), cortesMar) : visibilidad(t, e.desde, e.hasta, Math.max(1.5, e.fundido));
    })) * 20) / 20;
    const mar = colorTerrazas(k);
    if (JSON.stringify(map.getPaintProperty('mar-terrazas', 'fill-color')) !== JSON.stringify(mar)) pintar(map, 'mar-terrazas', 'fill-color', mar);
  }
};

// ── Capas animadas: estado por pieza ──────────────────────────────────────────────────

/** Último estado puesto a cada pieza (por mapa y capa): solo se manda a MapLibre lo que cambia. */
const estadosRegistro = new WeakMap<MapLibre, Map<string, {clave: string; v: Map<number, string>}>>();
const estadosDe = (map: MapLibre) => {
  let m = estadosRegistro.get(map);
  if (!m) estadosRegistro.set(map, (m = new Map()));
  return m;
};
const fijarEstado = (map: MapLibre, e: ElemCapa, prep: Preparada, id: number, st: Record<string, number>) => {
  const reg = estadosDe(map);
  let r = reg.get(e.id);
  if (!r || r.clave !== prep.clave) reg.set(e.id, (r = {clave: prep.clave, v: new Map()}));
  const k = JSON.stringify(st);
  if (r.v.get(id) === k) return;
  r.v.set(id, k);
  map.setFeatureState({source: `tm-${e.id}`, id}, st);
};
/** Sin animación (quitada en el editor): se borra el estado que quedara, para que la capa se vea entera. */
const limpiarEstado = (map: MapLibre, e: ElemCapa) => {
  const reg = estadosDe(map);
  if (!reg.has(e.id)) return;
  reg.delete(e.id);
  if (map.getSource(`tm-${e.id}`)) map.removeFeatureState({source: `tm-${e.id}`});
};
/** Progreso de la animación en t (o null si la capa no se anima). Exportado para el editor y las pruebas. */
export const progresoAnimCapa = (e: ElemCapa, t: number): number | null => {
  const A = normalizarAnim(e.animacion);
  return A ? progresoGlobal(A, e.desde, t) : null;
};
const ultimoProgreso = new Map<string, number>();
/** Último progreso pintado por capa (pruebas: window.eeAnimCapas). */
export const progresosPintados = () => Object.fromEntries(ultimoProgreso);

export const aplicarTematicas = (map: MapLibre, p: Proyecto, t: number, geometrias: Map<string, MultiPolygon>) => {
  const vis = (visPendiente = new Map());
  try {
    aplicarTematicasEn(map, p, t, geometrias);
  } finally {
    visPendiente = null;
    for (const [capa, si] of vis) ver(map, capa, si);
  }
};

const aplicarTematicasEn = (map: MapLibre, p: Proyecto, t: number, geometrias: Map<string, MultiPolygon>) => {
  const capas = p.elementos.filter((e): e is ElemCapa => e.tipo === 'capa');
  ultimoProgreso.clear();
  const vivos = new Set(capas.map((e) => e.id));
  for (const id of [...(registros.get(map)?.keys() ?? [])]) if (!vivos.has(id)) quitar(map, id);
  haloPaises(map, p, t);
  if (!capas.length) return;
  if (!catalogo.length) {
    avisarAlLlegar(cargarCatalogo(), () => catalogo.length > 0);
    return;
  }
  const atlas = p.estilo === 'atlas';
  const fijados = fijadosEn(map);
  for (let e of capas) {
    const c = entradaDe(e.capa);
    if (!c) continue;
    const forma = e.como ?? c.tipo;
    const fc = datosListos.get(c.id);
    if (!fc) {
      avisarAlLlegar(cargarDatos(c), Boolean);
      continue;
    }
    asegurarCapas(map, e, forma, atlas);
    const reg = registros.get(map)!.get(e.id)!;
    const op = e.oculto ? 0 : visibilidad(t, ...vidaEnPlanos(e, cortesDe(p.camara)), e.fundido) * e.opacidad;
    for (const l of reg.capas) ver(map, l, op > 0);
    // ¿Se ve algo de la capa en este cuadro? Si no (las rutas quedan fuera del plano de Bonifacio), su leyenda se quita:
    // una leyenda de algo que no está en pantalla confunde. Se mide sobre el cuadro anterior (un fotograma de retraso).
    if (op > 0) {
      const ids = reg.capas.filter((l) => map.getLayer(l));
      enPantalla.set(e.id, ids.length ? map.queryRenderedFeatures({layers: ids}).length > 0 : true);
    }
    if (op <= 0) continue;
    // Puntos con nombre: hace falta saber qué ciudades rotula ya el atlas (para no repetir «Delhi» junto a «Nueva Delhi»).
    if (forma === 'puntos' && c.campos?.nombre && !ciudadesAtlas) {
      avisarAlLlegar(cargarCiudades());
      continue;
    }
    const vista = vistaEn(p.camara, e.desde, 960);
    // Ferrocarriles 1800–2000: el año común del proyecto manda sobre el filtro propio de cada capa.
    const grupoAnio = GRUPOS_ANIO[c.grupo];
    const A = forma === 'areas' || forma === 'calor' ? null : normalizarAnim(e.animacion);
    if (grupoAnio && A?.orden === 'anio') {
      // Crecimiento por año: se prepara la red entera hasta el último año de la animación (una vez) y cada pieza entra
      // por su año con estado por pieza; el año que enseña la leyenda avanza con la animación.
      const conf = p[grupoAnio.campo];
      const y1 = A.anioHasta ?? Math.round(conf?.fin ?? conf?.anio ?? grupoAnio.max);
      e = {...e, filtro: {...e.filtro, hasta: y1, conRetirados: true}};
    } else if (grupoAnio) {
      const a = anioGrupoEn(p, t, grupoAnio);
      anioPintado.set(grupoAnio.id, a);
      e = {...e, filtro: {...e.filtro, hasta: a}};
    }
    const prep = preparar(e, c, fc, forma, geometrias,
      vista ? {zoom: vista.zoom, centro: vista.centro as LonLat, soloCapitales: p.opciones.soloHistoria !== false,
        sinCiudades: p.opciones.ciudades === false, atlas} : null);
    if (!prep) continue;
    // ¿Hay algo de la capa (de ESE año, en Ferrocarriles e Internet) dentro del encuadre? Se mide sobre los datos, no
    // sobre lo ya pintado: con queryRenderedFeatures, tras añadir la colección o mover la cámara, la leyenda del mapa se
    // quedaba con la única red que llegó a pintarse en el cuadro anterior («Railways in 1900 · Great Britain» con 12 a la vista).
    // Igual en toda capa (no solo las de año): medido sobre los datos preparados y el encuadre, la leyenda no depende de
    // que el mapa por software haya terminado de pintar (EE. UU. 1826–1911 se quedaba sin leyenda tras mover la cámara).
    if (prep.fc.features.length) enPantalla.set(e.id, tocaEncuadre(prep.fc, map));
    if (fijados.get(e.id) !== prep.clave) {
      (map.getSource(`tm-${e.id}`) as GeoJSONSource | undefined)?.setData(prep.fc);
      if (forma === 'areas') (map.getSource(`tm-${e.id}-anim`) as GeoJSONSource | undefined)?.setData(prep.rotulos);
      fijados.set(e.id, prep.clave);
    }
    const P = A && prep.anim ? progresoGlobal(A, e.desde, t) : null;
    if (P == null) limpiarEstado(map, e);
    else ultimoProgreso.set(e.id, P);
    if (P != null && A && grupoAnio && A.orden === 'anio') anioPintado.set(grupoAnio.id, anioAnim(P, ventanaDe(A), prep.anim!.y0, prep.anim!.y1));
    const prog = P != null ? 1 : e.revela > 0 ? suave(Math.min(1, Math.max(0, (t - e.desde) / e.revela))) : 1;
    const color = tintaDe(e, c, forma, p);
    const est = e.estilo ?? {};
    const src = `tm-${e.id}`;
    const anim = map.getSource(`${src}-anim`) as GeoJSONSource | undefined;
    switch (forma) {
      case 'lineas':
      case 'flujos': {
        const flujo = forma === 'flujos';
        const infra = esViaTerrestre(c);
        const via = (c.id === 'ferrocarriles' || c.id === 'ferrocarriles-red-actual') && !flujo;
        // Cables submarinos (color por pieza): cientos de líneas finas, cada una con su color; la resaltada, más gruesa.
        const porPieza = !flujo && tieneColorPorPieza(c.campos);
        const resaltada = porPieza ? esResaltada(e) : null;
        const g = est.grosor ?? (flujo ? 3.6 : via ? 1.7 : infra ? 1.3 : porPieza ? 1.15 : 3.4);
        // Ancho por valor con curva (v²): el río o la ruta principal destaca claramente sobre los secundarios.
        // Solo las capas «abiertas» (pocas líneas sueltas por país); las redes densas (EE. UU., Canadá) se harían una mancha.
        const conAnio = Boolean(GRUPOS_ANIO[c.grupo]) && !flujo && c.trazo === 'discontinuo';
        const ancho = conAnio ? porZoomMundo(g * 0.8)
          : porPieza ? porZoom((resaltada ? ['*', g, ['case', resaltada, 2.6, 0.8]] : g) as ExpressionSpecification)
          : porZoom(['+', g * 0.22, ['*', g * 0.78, ['*', ['get', 'v'], ['get', 'v']]]] as ExpressionSpecification);
        // Trazo que crece desde el inicio de cada línea, con el borde de avance difuminado.
        const p1 = Math.min(1, prog);
        // Flujos sobre el mar: tinta crema clara si no se pide color (el azul marino no se leía sobre el verdiazul).
        const crema = flujo && !e.color;
        const base = crema ? '#F4EBDD' : flujo ? aclarar(color, 0.18) : color;
        const opBase = crema ? 0.35 : flujo ? 0.62 : infra && !via ? 0.8 : 0.95;
        const gradiente = p1 >= 1
          ? ['interpolate', ['linear'], ['line-progress'], 0, base, 1, base]
          : ['interpolate', ['linear'], ['line-progress'], 0, base, Math.max(1e-4, p1 - 0.02), base, p1 + 1e-4, conAlfa(base, 0)];
        // Ferrocarriles 1800–2000 ya revelados: color liso. Con miles de tramos, el degradado (una fila de textura por rasgo)
        // superaba el tamaño de textura y la red de EE. UU. de 1914 salía negra.
        const liso = (Boolean(GRUPOS_ANIO[c.grupo]) && p1 >= 1) || P != null || porPieza;
        pintar(map, `${src}-linea`, 'line-gradient', liso ? undefined : gradiente);
        pintar(map, `${src}-linea`, 'line-width', ancho);
        if (P != null && A) {
          animarLineas(map, e, prep, A, P, base, g, op * opBase);
        } else {
          if (liso) pintar(map, `${src}-linea`, 'line-color', porPieza ? colorLineasPorPieza(e, c.campos.color!, base) : base);
          if (porPieza && map.getLayer(`${src}-linea`)) {
            const orden = (resaltada ? ['case', resaltada, 1, 0] : 0) as ExpressionSpecification | number;
            if (JSON.stringify(map.getLayoutProperty(`${src}-linea`, 'line-sort-key') ?? 0) !== JSON.stringify(orden)) map.setLayoutProperty(`${src}-linea`, 'line-sort-key', orden);
          }
          // Cable resaltado: el resto se apaga a un 18 % (se sigue leyendo la red, pero manda el elegido).
          pintar(map, `${src}-linea`, 'line-opacity', resaltada ? ['case', resaltada, op * prog, op * prog * 0.18] : op * opBase * (porPieza ? prog : 1));
          for (const l of ['brillo', 'rev-brillo', 'rev', 'chispa']) ver(map, `${src}-${l}`, false);
          if (fijados.get(`${e.id}|rev`) !== 'vacia') (map.getSource(`${src}-rev`) as GeoJSONSource | undefined)?.setData(VACIA);
          fijados.set(`${e.id}|rev`, 'vacia');
        }
        const fluir = (flujo ? est.fluir !== false : est.fluir ?? LINEAS_DE_RED.has(c.id)) && (P == null || P >= 1);
        const tinta = crema ? '#FFF9EF' : flujo ? oscurecer(color, 0.12) : aclarar(color, 0.55);
        if (via) {
          pintar(map, `${src}-guion`, 'line-color', '#F3EADC');
          pintar(map, `${src}-guion`, 'line-width', porZoom(g * 0.5));
          pintar(map, `${src}-guion`, 'line-opacity', P != null ? ['*', op, ['coalesce', ['feature-state', 'on'], 1]] : op * p1 * p1);
        }
        // Fecha por línea sobre la red actual (Ferrocarriles 1800–2000, fuentes abiertas): trazo discontinuo a todo zoom,
        // para que no se confunda con los datos exactos por tramo.
        const discontinuo = c.trazo === 'discontinuo' && !flujo;
        if (discontinuo) {
          if (map.getLayer(`${src}-guion`) && map.getLayer(`${src}-guion`)!.minzoom !== 0) map.setLayerZoomRange(`${src}-guion`, 0, 24);
          pintar(map, `${src}-guion`, 'line-color', '#F3EADC');
          // Guion crema más fino que la línea: el color de la capa se sigue leyendo a todo zoom.
          pintar(map, `${src}-guion`, 'line-width', conAnio ? porZoomMundo(g * 0.3) : porZoom(g * 0.9));
          pintar(map, `${src}-guion`, 'line-dasharray', [1.6, 1.4]);
          pintar(map, `${src}-guion`, 'line-opacity', P != null ? ['*', op, ['coalesce', ['feature-state', 'on'], 1]] : op * p1 * p1);
        }
        ver(map, `${src}-guion`, via || discontinuo);
        if (fluir) {
          anim?.setData({type: 'FeatureCollection', features: guiones(map, p, e, prep, t, p1)});
          pintar(map, `${src}-anim`, 'line-color', tinta);
          pintar(map, `${src}-anim`, 'line-width', flujo ? porZoom(['+', g * 0.3, ['*', g * 0.9, ['*', ['get', 'v'], ['get', 'v']]]] as ExpressionSpecification)
            : porZoom(['+', g * 0.14, ['*', g * 0.32, ['get', 'v']]] as ExpressionSpecification));
          pintar(map, `${src}-anim`, 'line-opacity', op * (flujo ? 1 : 0.9));
          if (flujo) {
            pintar(map, `${src}-flecha`, 'icon-color', tinta);
            pintar(map, `${src}-flecha`, 'icon-opacity', op);
            pintar(map, `${src}-part`, 'circle-color', tinta);
            pintar(map, `${src}-part`, 'circle-radius', porZoom(['+', g * 0.45, ['*', g * 0.6, ['get', 'v']]] as ExpressionSpecification));
            pintar(map, `${src}-part`, 'circle-stroke-color', '#FFFDF6');
            pintar(map, `${src}-part`, 'circle-stroke-width', 0.8);
            pintar(map, `${src}-part`, 'circle-opacity', op);
            pintar(map, `${src}-part`, 'circle-stroke-opacity', op * 0.9);
          }
        } else if (fijados.get(`${e.id}|anim`) !== 'vacia') {
          anim?.setData(VACIA);
        }
        fijados.set(`${e.id}|anim`, fluir ? 'llena' : 'vacia');
        break;
      }
      case 'areas': {
        const alfa = alfaBarrido(prog);
        // Trama solo en capas de una clase: en las de clases (bosque denso y bosque) daba moiré en perspectiva y las
        // clases no se distinguían.
        const trama = Boolean(est.trama) && prep.niveles <= 1;
        if (esDeRotulos(c)) {
          // Regiones físicas: se nombran, no se rellenan (las manchas grises solapadas no decían nada). Solo las
          // rotuladas llevan un contorno punteado muy suave.
          const n = Math.max(0, Math.round(est.rotulos ?? 10));
          ver(map, `${src}-relleno`, false);
          ver(map, `${src}-trama`, false);
          map.setFilter(`${src}-borde`, ['all', SOLO_LINEAS, ['<', ['get', 'puesto'], n]] as unknown as FilterSpecification);
          map.setFilter(`${src}-nombre`, ['<', ['get', 'puesto'], n]);
          pintar(map, `${src}-borde`, 'line-color', color);
          pintar(map, `${src}-borde`, 'line-width', porZoom(1.2));
          pintar(map, `${src}-borde`, 'line-dasharray', [0.9, 2.2]);
          pintar(map, `${src}-borde`, 'line-opacity', ['*', op * 0.6, alfa]);
          // Sin contorno salvo que se pida: punteado, seguía la costa de Libia y Egipto y parecía una frontera en disputa.
          ver(map, `${src}-borde`, est.borde === true && n > 0);
          pintar(map, `${src}-nombre`, 'text-color', color);
          pintar(map, `${src}-nombre`, 'text-opacity', ['*', op, alfa]);
          pintar(map, `${src}-nombre`, 'text-halo-color', 'rgba(245,226,209,0.55)');
          pintar(map, `${src}-nombre`, 'text-halo-width', 0.8);
          ver(map, `${src}-nombre`, n > 0);
          break;
        }
        ver(map, `${src}-nombre`, false);
        ver(map, `${src}-relleno`, true);
        // Rellenos planos y casi opacos, cada clase su escalón de rampa: el nivel de encima tapa al de debajo (antes,
        // al 50 % cada uno, la opacidad se sumaba y la escala se perdía en una mancha de un solo color).
        const rampa = rampaDe(e, c, forma, color);
        pintar(map, `${src}-relleno`, 'fill-color', rampa.length > 1
          ? ['interpolate', ['linear'], ['get', 'v'], ...paradasRampa(rampa)] : rampa[0]);
        // Al 0,74 el relieve se sigue leyendo debajo (al 0,82 desaparecía y la India vecina conservaba el suyo); los niveles
        // anidados apenas se suman (el de encima ya es más oscuro). Una sola clase (manglar): casi opaca, encima de todo.
        const opRelleno = trama ? 0.3 : prep.niveles <= 1 ? 0.95 : 0.74;
        pintar(map, `${src}-relleno`, 'fill-opacity', ['*', op * opRelleno, alfa]);
        if (trama) {
          const img = idTrama(oscurecer(color, 0.08));
          if (!map.hasImage(img)) map.addImage(img, dibujarTrama(oscurecer(color, 0.08)), {pixelRatio: 2});
          pintar(map, `${src}-trama`, 'fill-pattern', img);
          pintar(map, `${src}-trama`, 'fill-opacity', ['*', op * 0.42, alfa]);
        }
        ver(map, `${src}-trama`, trama);
        pintar(map, `${src}-borde`, 'line-color', oscurecer(color, 0.28));
        pintar(map, `${src}-borde`, 'line-width', porZoom(0.7));
        // Sin borde en las manchas de menos de ~20 px (parecían motas); con trama, el borde solo si se pide.
        pintar(map, `${src}-borde`, 'line-opacity', ['*', op * 0.6, alfa, ['step', ['get', 'lado'], 0, 20, 1]]);
        // Por clases, sin contorno salvo que se pida: con él, las manchas lisas con filo pardo parecían camuflaje.
        const porClases = Boolean(c.campos?.categoria) || prep.niveles > 1;
        ver(map, `${src}-borde`, trama || porClases ? est.borde === true : est.borde !== false);
        break;
      }
      case 'puntos': {
        // Animada: cada punto entra con su salto (estado «esc» por pieza) y una onda («an»), en vez del barrido.
        if (P != null && A) animarPuntos(map, e, prep, A, P);
        const alfa: ExpressionSpecification = P != null ? ['min', 1, ['coalesce', ['feature-state', 'esc'], 1]] : alfaBarrido(prog);
        const icono = ICONO_CAPA[c.id];
        // Nodos de ARPANET: puntos pequeños (todos pesan igual; la burbuja de 28 px tapaba California).
        const R = est.radio ?? (icono ? 12 : c.id === 'inet-arpanet' ? 7 : c.id === 'inet-hitos' ? 4 : 28);
        // Crece desde cero con un leve rebase (1,06) al aparecer, como una gota que se asienta.
        const crece = (P != null ? ['coalesce', ['feature-state', 'esc'], 1] : ['*', alfa, ['-', 1.06, ['*', 0.06, alfa]]]) as ExpressionSpecification;
        const radio = ['*', crece, ['+', R * 0.06, ['*', R * 0.94, ['get', 'v']]]] as ExpressionSpecification;
        pintar(map, `${src}-burbuja`, 'circle-radius', radio);
        pintar(map, `${src}-burbuja`, 'circle-color', color);
        // Tinta plana casi opaca de un solo color y un filo fino oscuro (translúcidas con filo blanco parecían genéricas).
        pintar(map, `${src}-burbuja`, 'circle-opacity', op * 0.92);
        pintar(map, `${src}-burbuja`, 'circle-stroke-color', oscurecer(color, 0.55));
        pintar(map, `${src}-burbuja`, 'circle-stroke-width', 0.8);
        pintar(map, `${src}-burbuja`, 'circle-stroke-opacity', ['*', op, alfa]);
        if (icono) {
          const img = esBases(c) ? 'bases' : idIcono(icono, color);
          if (esBases(c)) {
            // Una imagen por tipo y bandera presentes en la capa (el id lleva los dos).
            for (const f of prep.fc.features) {
              const id = String(f.properties?.img ?? '');
              const [, cat, iso] = id.split('|');
              if (id && !map.hasImage(`${id}|${e.color}`)) map.addImage(`${id}|${e.color}`, dibujarBase(cat, iso, e.color || undefined), {pixelRatio: 2});
            }
          } else if (!map.hasImage(img)) map.addImage(img, dibujarIcono(icono, color), {pixelRatio: 2});
          const imgExpr = esBases(c) ? ['concat', ['get', 'img'], `|${e.color}`] : img;
          if (map.getLayer(`${src}-icono`) && JSON.stringify(map.getLayoutProperty(`${src}-icono`, 'icon-image')) !== JSON.stringify(imgExpr)) {
            map.setLayoutProperty(`${src}-icono`, 'icon-image', imgExpr as ExpressionSpecification);
          }
          pintar(map, `${src}-icono`, 'icon-opacity', ['*', op, alfa]);
          const nr = Math.max(0, Math.round(est.rotulos ?? 0));
          const campo = ['case', ['<', ['get', 'puestoRotulo'], nr], ['get', 'nombre'], ''];
          if (map.getLayer(`${src}-icono`) && JSON.stringify(map.getLayoutProperty(`${src}-icono`, 'text-field')) !== JSON.stringify(campo)) {
            map.setLayoutProperty(`${src}-icono`, 'text-field', campo as ExpressionSpecification);
          }
          // Con nombre (o el de una gran ciudad del atlas), el símbolo entero; los demás, un punto pequeño de su tinta:
          // diez anclas sin nombre alrededor de Ormuz no decían nada.
          const tamIcono = esBases(c) ? ['+', 0.7, ['*', 0.35, ['get', 'v']]]
            : ['case', ['any', ['<', ['get', 'puestoRotulo'], nr], ['==', ['get', 'repetido'], 1]],
              ['+', 0.36, ['*', 0.26, ['get', 'v']]], 0.17];
          if (map.getLayer(`${src}-icono`) && JSON.stringify(map.getLayoutProperty(`${src}-icono`, 'icon-size')) !== JSON.stringify(tamIcono)) {
            map.setLayoutProperty(`${src}-icono`, 'icon-size', tamIcono as ExpressionSpecification);
          }
          if (esBases(c) && map.getLayer(`${src}-icono`) && map.getLayoutProperty(`${src}-icono`, 'text-anchor') === undefined) {
            // Ancla del nombre elegida al preparar (evita los rótulos de país y de ciudad): el atlas no los pone en colisión.
            map.setLayoutProperty(`${src}-icono`, 'text-variable-anchor', undefined);
            map.setLayoutProperty(`${src}-icono`, 'text-radial-offset', undefined);
            map.setLayoutProperty(`${src}-icono`, 'text-anchor', ['coalesce', ['get', 'anc'], 'left'] as ExpressionSpecification);
            map.setLayoutProperty(`${src}-icono`, 'text-offset', ['match', ['coalesce', ['get', 'anc'], 'left'], 'left', ['literal', [0.9, 0]],
              'right', ['literal', [-0.9, 0]], 'bottom', ['literal', [0, -1.1]], ['literal', [0, 1.1]]] as ExpressionSpecification);
          }
          pintar(map, `${src}-icono`, 'text-color', '#231E19');
          pintar(map, `${src}-icono`, 'text-opacity', ['*', op, ['step', alfa, 0, 0.98, 1]]);
          pintar(map, `${src}-icono`, 'text-halo-color', atlas ? 'rgba(245,226,209,0.7)' : 'rgba(255,253,246,0.85)');
          pintar(map, `${src}-icono`, 'text-halo-width', atlas ? 0.8 : 1.2);
        }
        ver(map, `${src}-icono`, Boolean(icono));
        ver(map, `${src}-burbuja`, !icono);
        const ondaAnim = P != null && A != null && A.brillo && !icono && !(est.pulso && P >= 1 && t - e.desde - A.inicio > A.duracion + 1.5);
        if (ondaAnim) {
          const an = ['coalesce', ['feature-state', 'an'], 0] as ExpressionSpecification;
          const radioBase = ['+', R * 0.06, ['*', R * 0.94, ['get', 'v']]] as ExpressionSpecification;
          pintar(map, `${src}-pulso`, 'circle-radius', ['*', radioBase, ['+', 1.1, ['*', 2.2, an]]]);
          pintar(map, `${src}-pulso`, 'circle-stroke-color', A.colorBrillo || mezclarHex(aclarar(color, 0.5), BRILLO, 0.5));
          pintar(map, `${src}-pulso`, 'circle-stroke-width', 1.6);
          pintar(map, `${src}-pulso`, 'circle-stroke-opacity', ['*', op * 0.95, ['case', ['>', an, 0], ['-', 1, an], 0]]);
        } else if (est.pulso && !icono) {
          // Onda fina cada 2,4 s, desfasada por pieza (determinista: depende de t y de su orden). Corta y tenue: con
          // más alcance, dos anillos a la vez parecían una diana.
          const ciclo = ['%', ['+', (t - e.desde) / 2.4, ['*', ['get', 'k'], 7]], 1] as ExpressionSpecification;
          pintar(map, `${src}-pulso`, 'circle-radius', ['*', radio, ['+', 1, ['*', 0.5, ciclo]]]);
          pintar(map, `${src}-pulso`, 'circle-stroke-color', color);
          pintar(map, `${src}-pulso`, 'circle-stroke-width', 0.6);
          pintar(map, `${src}-pulso`, 'circle-stroke-opacity', ['*', op * 0.35, alfa, ['-', 1, ciclo]]);
        }
        ver(map, `${src}-pulso`, (Boolean(est.pulso) || ondaAnim) && !icono);
        // Hitos de Internet 1850–2026: el año de cada cable importante, siempre rotulado (MapLibre evita los solapes).
        const n = Math.max(0, Math.round(est.rotulos ?? (c.id === 'inet-hitos' ? 50 : 0)));
        // En el atlas las capitales ya llevan su rótulo (punto amarillo): no se repite; tampoco el aeropuerto o el
        // puerto que se llama como la ciudad de al lado.
        if (map.getLayer(`${src}-rotulo`)) {
          const base: ExpressionSpecification = ['<', ['get', 'puestoRotulo'], n];
          map.setFilter(`${src}-rotulo`, atlas ? ['all', base, ['==', ['get', 'capital'], 0]] : base);
        }
        pintar(map, `${src}-rotulo`, 'text-color', '#231E19');
        pintar(map, `${src}-rotulo`, 'text-opacity', ['*', op, ['step', alfa, 0, 0.98, 1]]);
        pintar(map, `${src}-rotulo`, 'text-halo-color', atlas ? 'rgba(245,226,209,0.7)' : 'rgba(255,253,246,0.85)');
        pintar(map, `${src}-rotulo`, 'text-halo-width', atlas ? 0.8 : 1.2);
        ver(map, `${src}-rotulo`, n > 0 && !icono);
        break;
      }
      case 'calor': {
        const rampa = rampaDe(e, c, forma, color);
        const R = est.alcance ?? 1;
        pintar(map, `${src}-calor`, 'heatmap-weight', ['*', ['get', 'v'], alfaBarrido(prog), ['coalesce', ['get', 'atenua'], 1]]);
        // Radio ×0,9 e intensidad ×1,4 de lo que había: con más radio era una mancha de aerógrafo desenfocada; con menos
        // se veía la rejilla de los datos (puntos sueltos, a ×0,75 ya asomaba).
        pintar(map, `${src}-calor`, 'heatmap-intensity', ['interpolate', ['linear'], ['zoom'], 2, 1.1, 5, 1.8, 8, 2.8]);
        // Y nunca menos de 1,6 veces el paso de la rejilla en px a ese zoom: con menos, a z≈6 ya se veían las filas de
        // datos (bandas sobre el delta del Nilo).
        const base = (z: number) => (z <= 5 ? 8.1 * Math.pow(27 / 8.1, (z - 2) / 3) : 27 * Math.pow(4, (z - 5) / 3)) * R;
        const rejilla = (z: number) => 1.6 * prep.paso * (512 * Math.pow(2, z)) / 360;
        const paradas = [2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((z) => [z, +Math.max(base(z), rejilla(z)).toFixed(1)]);
        pintar(map, `${src}-calor`, 'heatmap-radius', ['interpolate', ['exponential', 2], ['zoom'], ...paradas]);
        pintar(map, `${src}-calor`, 'heatmap-color', ['interpolate', ['linear'], ['heatmap-density'],
          0, conAlfa(rampa[0], 0), 0.08, conAlfa(rampa[0], 0.35), 0.25, conAlfa(rampa[1], 0.75), 0.5, rampa[2], 0.75, rampa[3], 1, rampa[4]]);
        pintar(map, `${src}-calor`, 'heatmap-opacity', op * 0.85);
        break;
      }
    }
  }
};

/** Tinta del encendido por defecto: ámbar, como el brillo de una línea que se traza en los mapas de documental. */
const BRILLO = '#FFB547';
const q20 = (x: number) => Math.round(x * 20) / 20;

/**
 * Líneas y flujos animados en el progreso P. Las piezas acabadas se ven en la fuente principal (estado on = 1) con su
 * encendido que se apaga (g); las que avanzan se recortan en JS hasta su progreso y van a la fuente -rev con su chispa.
 * Solo se manda a MapLibre el estado que cambia (cuantizado a 0,05): miles de vías cuestan poco por fotograma.
 */
const animarLineas = (map: MapLibre, e: ElemCapa, prep: Preparada, A: AnimCapa, P: number, base: string, g: number, opLinea: number) => {
  const src = `tm-${e.id}`;
  // Encendido saturado (sobre el mar claro del atlas, una tinta pálida no se leía): ámbar con algo del color de la capa.
  const glow = A.colorBrillo || mezclarHex(base, BRILLO, 0.8);
  const cola = Math.min(0.6, 1.4 / A.duracion);
  const rev: GeoJSON.Feature[] = [];
  // Chispa en la punta solo si avanzan pocas a la vez (un cable, rutas): con cientos de vías serían puntos sueltos.
  const enCurso = prep.trazos.filter((tr) => tr.a0 != null && P > tr.a0 && P < tr.a1!).length;
  const chispa = A.brillo && enCurso <= 40;
  for (const tr of prep.trazos) {
    if (tr.id == null || tr.a0 == null || tr.a1 == null) continue;
    const pf = P >= (tr.b ?? 9) ? 0 : progresoPieza(P, tr.a0, tr.a1);
    const brillo = A.brillo && pf >= 1 ? q20(brilloPieza(P, tr.a1, cola)) : 0;
    fijarEstado(map, e, prep, tr.id, {on: pf >= 1 ? 1 : 0, g: brillo});
    if (pf <= 0 || pf >= 1) continue;
    const s1 = tr.largo * pf;
    rev.push({type: 'Feature', properties: {v: tr.v}, geometry: {type: 'LineString', coordinates: tramo(tr, 0, s1)}});
    if (chispa) rev.push({type: 'Feature', properties: {v: tr.v}, geometry: {type: 'Point', coordinates: enTrazo(tr, s1).en}});
  }
  const inner = ['+', g * 0.22, ['*', g * 0.78, ['*', ['get', 'v'], ['get', 'v']]]] as ExpressionSpecification;
  const ancho = porZoom(inner);
  // Halo más fino en redes densas (miles de tramos cortos: con el ancho de un cable salían manchas redondas).
  const denso = prep.trazos.length > 150;
  const anchoBrillo = porZoom((denso ? ['+', 1.2, ['*', 1.8, inner]] : ['+', 2.5, ['*', 3.2, inner]]) as ExpressionSpecification);
  const kBrillo = denso ? 0.4 : 0.6;
  const gEstado = ['coalesce', ['feature-state', 'g'], 0] as ExpressionSpecification;
  pintar(map, `${src}-linea`, 'line-color', A.brillo ? ['interpolate', ['linear'], gEstado, 0, base, 1, glow] : base);
  pintar(map, `${src}-linea`, 'line-opacity', ['*', opLinea, ['coalesce', ['feature-state', 'on'], 1]]);
  pintar(map, `${src}-brillo`, 'line-color', glow);
  pintar(map, `${src}-brillo`, 'line-width', anchoBrillo);
  pintar(map, `${src}-brillo`, 'line-opacity', ['*', opLinea * kBrillo, gEstado, ['coalesce', ['feature-state', 'on'], 0]]);
  pintar(map, `${src}-rev`, 'line-color', A.brillo ? glow : base);
  pintar(map, `${src}-rev`, 'line-width', A.brillo ? porZoom(['*', 1.35, inner] as ExpressionSpecification) : ancho);
  pintar(map, `${src}-rev`, 'line-opacity', opLinea);
  pintar(map, `${src}-rev-brillo`, 'line-color', glow);
  pintar(map, `${src}-rev-brillo`, 'line-width', anchoBrillo);
  pintar(map, `${src}-rev-brillo`, 'line-opacity', opLinea * kBrillo);
  pintar(map, `${src}-chispa`, 'circle-color', '#FFFDF4');
  pintar(map, `${src}-chispa`, 'circle-radius', porZoom(['+', 2.2, ['*', g * 0.9, ['get', 'v']]] as ExpressionSpecification));
  pintar(map, `${src}-chispa`, 'circle-opacity', opLinea);
  ver(map, `${src}-brillo`, A.brillo);
  ver(map, `${src}-rev-brillo`, A.brillo);
  ver(map, `${src}-rev`, true);
  ver(map, `${src}-chispa`, chispa);
  const fij = fijadosEn(map);
  const clave = rev.length ? `${prep.clave}|${P}` : 'vacia';
  if (fij.get(`${e.id}|rev`) !== clave) {
    (map.getSource(`${src}-rev`) as GeoJSONSource | undefined)?.setData(rev.length ? {type: 'FeatureCollection', features: rev} : VACIA);
    fij.set(`${e.id}|rev`, clave);
  }
};

/** Puntos animados: salto al aparecer (esc 0 → 1,25 → 1) y una onda (an 0 → 1) que sale y se apaga. */
const animarPuntos = (map: MapLibre, e: ElemCapa, prep: Preparada, A: AnimCapa, P: number) => {
  const w = ventanaDe(A);
  const cola = Math.min(0.6, 1.2 / A.duracion);
  for (const f of prep.fc.features) {
    if (f.id == null) continue;
    const q = f.properties as {a0: number; a1: number; b?: number};
    const pf = P >= (q.b ?? 9) ? 0 : progresoPieza(P, q.a0, q.a1);
    const edad = (P - q.a0) / (w + cola);
    fijarEstado(map, e, prep, Number(f.id), {esc: q20(saltoPunto(pf)), an: pf > 0 && edad < 1 ? q20(Math.max(0.05, edad)) : 0});
  }
};

/** Olvida las capas temáticas de un mapa (estilo nuevo): se vuelven a crear en el siguiente fotograma. */
export const olvidarTematicas = (map: MapLibre) => {
  registros.delete(map);
  estadosRegistro.delete(map);
  fijadosDe.delete(map);
};
