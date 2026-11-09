import type {LonLat} from './proyecto';

/**
 * Catálogo de ~100 ciudades del mundo (public/data/ciudades.json, generado por scripts/ciudades-2d/generar-catalogo.mjs
 * a partir de scripts/ciudades-2d/datos.mjs): encuadre recomendado para el plano de ciudad (src/ciudad2d.ts), hitos con
 * su clave de modelo 3D, ríos y puentes principales, y población. Cada ciudad se abre de dos formas:
 *   · plano 2D (opción `ciudad`, src/ciudad2d.ts): calles, ríos, parques y nombres de OSM con los colores del atlas;
 *   · 3D (opción `ciudad3d`, src/ciudad3d.ts + src/hitos3d.ts): edificios de OSM con su altura y los monumentos con
 *     modelo; el plano 2D va debajo para la transición y los nombres de calles.
 *
 * Coordenadas [lon, lat] WGS84. Cada hito y puente lleva `inc_m`: incertidumbre estimada de su punto en metros (60 m
 * en los monumentos conocidos; más donde el dato es menos seguro; menos en los contrastados con OSM/Wikidata, que llevan
 * `verificacion`). En el PC, con las teselas reales, src/hitos-ajuste.ts los ajusta además a su sitio de OSM. La población es la de Natural Earth (POP_MAX,
 * aglomeración urbana) con su año aproximado y su margen.
 */
export type HitoCiudad = {
  /** Clave del modelo 3D del hito (kebab-case: 'torre-eiffel', 'empire-state', 'capitolio', 'tokyo-skytree'…). */
  modelo: string;
  nombre: string;
  /** Nombre en inglés (lote de Latinoamérica: etiqueta inglesa de Wikidata). */
  nombre_en?: string;
  /** QID de Wikidata del lugar (lote de Latinoamérica). */
  wikidata?: string;
  en: LonLat;
  /** Altura real en metros (hasta la punta), si se conoce. */
  altura_m?: number;
  /** Incertidumbre del punto en metros. */
  inc_m: number;
  /** Clave del registro de monumentos 3D (src/hitos3d.ts) si el hito está en él: allí sale con modelo. */
  clave3d?: string;
  /**
   * Contraste con OSM/Wikidata en WGS84 (scripts/ciudades-2d/referencias/; informe en
   * docs/diagnosticos/coordenadas-ciudades.md): confirmado, convertido de GCJ-02, sustituido por la referencia o
   * referencia dudosa (sin tocar). distancia_m: del punto final a la referencia.
   */
  verificacion?: {estado: 'confirmado' | 'gcj02' | 'sustituido' | 'referencia-dudosa'; fuente: string; distancia_m: number};
};
export type PuntoCiudad = {nombre: string; en: LonLat; inc_m?: number};
export type PoblacionCiudad = {
  valor: number;
  ambito: string;
  fuente: string;
  periodo: string;
  /** Año de referencia aproximado de la estimación. */
  anio: number;
  /** Margen relativo (0,25 = ±25 %): la cifra depende de dónde se ponga el límite de la aglomeración. */
  margen: number;
  incierta: boolean;
};
export type Ciudad = {
  id: string;
  nombre: string;
  nombre_en: string;
  /** ISO-3 del país. */
  pais: string;
  /** Nombre del país en español y continente (galería de ciudades, src/galeria-ciudades.ts). */
  pais_nombre?: string;
  continente?: string;
  /** Paleta de la ciudad 3D (AspectoCiudad de src/ciudad3d.ts: paris, europa, mediterranea, norteamerica, asia…). */
  aspecto?: string;
  centro: LonLat;
  zoom: number;
  rumbo: number;
  inclinacion: number;
  hitos: HitoCiudad[];
  rios: PuntoCiudad[];
  puentes: PuntoCiudad[];
  poblacion: PoblacionCiudad | null;
  natural_earth?: {nombre: string; en: LonLat; distancia_km: number} | null;
  /** Encuadre a escala de calle para la ciudad 3D (zoom 15, 60°), sobre su monumento principal si lo hay. */
  encuadre3d?: {centro: LonLat; zoom: number; rumbo: number; inclinacion: number; foco: string | null};
  /**
   * Nivel de la ficha: «completa» (plano 2D, 3D y 3D de noche) o «plano» (solo plano 2D y rótulo a escala urbana; su 3D
   * propio llega en la segunda fase). Las de Asia, África y Europa sacadas de Natural Earth (scripts/ciudades-2d/mundo.mjs)
   * llevan `origen: 'natural-earth'` y no traen monumentos; `capital` marca las capitales nacionales.
   */
  nivel?: 'completa' | 'plano';
  /** natural-earth: mundo.mjs; wikidata: lote de Latinoamérica (scripts/ciudades-latam/). */
  origen?: 'natural-earth' | 'wikidata';
  capital?: boolean;
  /** Capital de una división de primer nivel (departamento, estado, provincia): lote de Latinoamérica. */
  capital_regional?: boolean;
  /** División de primer nivel de la que es capital (en español). */
  division?: string | null;
  /** Nombre del país en inglés (las de Natural Earth; las demás lo toman de PAISES_EN, src/ciudades-en.ts). */
  pais_nombre_en?: string;
  /** Aviso sobre la fiabilidad de las coordenadas (China continental: posible GCJ-02). */
  aviso_coordenadas?: string;
};
export type ModoCiudad = '2d' | '3d';
export type CatalogoCiudades = {version: number; descripcion: string; coordenadas: string; fuentes: Record<string, string>; ciudades: Ciudad[]};

export const URL_CATALOGO_CIUDADES = 'data/ciudades.json';

let carga: Promise<Ciudad[]> | null = null;
/** Carga el catálogo una vez (se guarda la promesa; si falla, se olvida y la próxima llamada lo reintenta). */
export const cargarCiudades = (url = URL_CATALOGO_CIUDADES) => {
  carga ??= fetch(url)
    .then((r) => {
      if (!r.ok) throw new Error(`No pude cargar ${url} (${r.status})`);
      return r.json() as Promise<CatalogoCiudades>;
    })
    .then((d) => d.ciudades)
    .catch((e) => {
      carga = null;
      throw e;
    });
  return carga;
};

const limpiar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Ciudad del catálogo por id, nombre en español o en inglés ("Nueva York", "New York", "nueva-york"). Primero la
 * coincidencia exacta, luego la que empieza igual y luego la que contiene la consulta.
 */
export const buscarCiudad = (ciudades: Ciudad[], q: string): Ciudad | null => {
  const c = limpiar(q);
  if (!c) return null;
  const claves = (x: Ciudad) => [x.id, x.nombre, x.nombre_en].map(limpiar);
  return ciudades.find((x) => claves(x).includes(c))
    ?? ciudades.find((x) => claves(x).some((k) => k.startsWith(c)))
    ?? (c.length >= 3 ? ciudades.find((x) => claves(x).some((k) => k.includes(c))) : undefined)
    ?? null;
};

/**
 * Toma de cámara del encuadre recomendado: en 2D la de la ciudad (el plano está entero a partir de zoom 11); en 3D la
 * de escala de calle (los edificios de OSM empiezan en z13).
 */
export const vistaCiudad = (c: Ciudad, modo: ModoCiudad = '2d') => {
  const e = modo === '3d' ? c.encuadre3d ?? {centro: c.centro, zoom: 15, rumbo: c.rumbo, inclinacion: 60} : c;
  return {centro: e.centro, zoom: e.zoom, rumbo: e.rumbo, inclinacion: e.inclinacion};
};

// «plano de París», «mapa de Tokio en 3D», «Nueva York 3D», «Tokio en tres dimensiones», «vuela a Roma»…
const PIDE_3D = /\b(?:en\s+)?(?:3\s*d|tres\s+dimensiones|con\s+edificios)\b/g;
const PIDE_2D = /\b(?:en\s+)?(?:2\s*d|dos\s+dimensiones)\b/g;
// «Tokio en 3D de noche», «Nueva York por la noche»: ventanas encendidas (la noche solo existe en 3D: la pide).
const PIDE_NOCHE = /\b(?:(?:de|por\s+la|at|by)\s+)?(?:noche|night|nocturn[oa])\b/g;
const ENCABEZADO = /^(?:(?:muestra(?:me)?|ensena(?:me)?|pon(?:me)?|abre|quiero|ve|ir|vuela|show|open|go)\s+)?(?:(?:a|al|to)\s+)?(?:(?:el|la|un|una|the|a)\s+)?(?:(?:plano|mapa|callejero|vista|map|plan|city\s+map)\s+(?:de(?:l)?|of)\s+)?(?:(?:la\s+)?ciudad\s+de\s+)?/;
const RELLENO = /\b(?:el|la|los|las|un|una|del?|en|plano|mapa|ciudad|vista|callejero|calles|a|al|of|map|city|in|the)\b/g;
/**
 * Lee un pedido en lenguaje natural («plano de París», «Tokio en 3D») y devuelve la ciudad del catálogo y el modo
 * (3D si lo pide, si no 2D), o null si no nombra ninguna ciudad del catálogo. Primero prueba el nombre tal cual queda
 * tras quitar el encabezado («plano de», «mapa de la ciudad de»…), para no romper «Ciudad de México» o «Los Ángeles»;
 * si no, quitando también las palabras de relleno.
 */
export const pedidoCiudad = (ciudades: Ciudad[], texto: string): {ciudad: Ciudad; modo: ModoCiudad; noche?: boolean} | null => {
  const t = limpiar(texto);
  const noche = new RegExp(PIDE_NOCHE.source).test(t);
  const modo: ModoCiudad = new RegExp(PIDE_3D.source).test(t) || (noche && !new RegExp(PIDE_2D.source).test(t)) ? '3d' : '2d';
  const sinModo = t.replace(PIDE_3D, ' ').replace(PIDE_2D, ' ').replace(PIDE_NOCHE, ' ').replace(/\s+/g, ' ').trim();
  const extra = noche ? {noche: true} : {};
  for (const q of [sinModo, sinModo.replace(ENCABEZADO, ''), sinModo.replace(RELLENO, ' ').replace(/\s+/g, ' ').trim()]) {
    const exacta = q ? ciudades.find((x) => [x.id, x.nombre, x.nombre_en].map(limpiar).includes(q)) : undefined;
    if (exacta) return {ciudad: exacta, modo, ...extra};
  }
  const q = sinModo.replace(ENCABEZADO, '');
  const ciudad = (q ? buscarCiudad(ciudades, q) : null) ?? buscarCiudad(ciudades, sinModo.replace(RELLENO, ' ').replace(/\s+/g, ' ').trim());
  return ciudad ? {ciudad, modo, ...extra} : null;
};

/** «≈ 35,7 millones (aglomeración, ~2015, ±25 %)» para una cartela o un informe. */
export const textoPoblacion = (p: PoblacionCiudad | null, idioma: 'es' | 'en' = 'es') => {
  if (!p) return '';
  const m = p.valor / 1e6;
  const n = m >= 1 ? `${m.toFixed(m >= 10 ? 1 : 2)} ${idioma === 'es' ? 'millones' : 'million'}` : p.valor.toLocaleString(idioma === 'es' ? 'es-ES' : 'en-US');
  const cifra = idioma === 'es' ? n.replace('.', ',') : n;
  return idioma === 'es'
    ? `≈ ${cifra} (aglomeración, ~${p.anio}, ±${Math.round(p.margen * 100)} %)`
    : `≈ ${cifra} (urban area, ~${p.anio}, ±${Math.round(p.margen * 100)}%)`;
};
