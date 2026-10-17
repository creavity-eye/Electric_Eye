// Auto-ajuste de hitos y monumentos contra OpenStreetMap, en tiempo de ejecución y sin intervención.
//
// Las coordenadas del catálogo de ciudades y del registro 3D están contrastadas donde había fuente (ver
// docs/diagnosticos/coordenadas-ciudades.md), pero el resto son de memoria y, en China continental, pueden venir en
// GCJ-02 (300–700 m fuera). Cuando el mapa carga las teselas reales de OpenFreeMap (OpenMapTiles, WGS84), cada hito busca
// su correspondencia en ellas y, si la encuentra sin dudas, se coloca en el sitio de OSM:
//   · capa `poi`: nombre (`name`, `name_en`, `name:latin`, `name_int`…) contra los nombres del hito en varios idiomas
//     (alias de src/hitos-alias.ts, nombres de OSM/Wikidata de src/hitos-precision.ts y el nombre del catálogo), sin
//     tildes ni mayúsculas y con coincidencia parcial;
//   · si no hay poi y el hito es un rascacielos con altura conocida: la huella de `building` de esa altura (±15 %), si es
//     la única así cerca.
// Solo dentro de un radio proporcional a la incertidumbre del punto (inc_m × 1,25, entre 60 y 1000 m): nunca mueve más.
// Si dos candidatos distintos casan igual de bien, no mueve (la coincidencia no es clara). Sin coincidencia, se queda
// la coordenada del catálogo.
//
// Estabilidad: la posición de cada hito se fija la primera vez que se pide en la sesión (caché en memoria) y solo cambia
// una vez, al encontrar su sitio en OSM, en el editor. El resultado se guarda en localStorage (clave con versión y con
// el punto del catálogo: si el catálogo cambia, la entrada no vale). En un render (src/exportar.ts) las posiciones se
// resuelven ANTES del primer fotograma (resolverParaRender descarga y lee las teselas z14 de los hitos que verá la
// cámara) y después se congelan: durante el vídeo no cambia ninguna.
import type {FilterSpecification, Map as MapLibre} from 'maplibre-gl';
import {VectorTile} from '@mapbox/vector-tile';
import {PbfReader} from 'pbf';
import {HITOS} from './hitos-registro';
import {NOMBRES_OSM, PRECISION_REGISTRO} from './hitos-precision';
import {ALIAS_HITOS} from './hitos-alias';
import {cargarCiudades, type Ciudad} from './ciudades';

type LonLat = [number, number];

/** Sube si cambia el criterio de ajuste: invalida las cachés guardadas. */
export const VERSION_AJUSTE = 1;
export const CLAVE_CACHE = `ee-hitos-ajuste-v${VERSION_AJUSTE}`;
/** Fuente de las teselas de la ciudad (la misma que FUENTE_CIUDAD de src/ciudad3d.ts; sin importarlo, para no crear ciclos). */
export const FUENTE_TESELAS = 'ee-ciudad';
export const URL_TESELAS = 'https://tiles.openfreemap.org/planet';
export const RADIO_MIN_M = 60;
export const RADIO_TOPE_M = 1000;
/** Radio de búsqueda: proporcional a la incertidumbre del punto, con tope. */
export const radioBusqueda = (inc_m: number) => Math.min(RADIO_TOPE_M, Math.max(RADIO_MIN_M, Math.round(inc_m * 1.25)));
const ZOOM_TESELA = 14;
const UMBRAL_NOMBRE = 0.7;

export type Ajustable = {id: string; nombre: string; nombres: string[]; base: LonLat; inc_m: number; altura_m?: number};
export type Candidato = {capa: 'poi' | 'building'; en: LonLat; nombres: string[]; clase?: string; subclase?: string; altura?: number};
export type Coincidencia = {en: LonLat; d_m: number; por: string; puntuacion: number};
export type Ajuste = {id: string; nombre: string; base: LonLat; en: LonLat; d_m: number; por: string; origen: 'teselas' | 'cache'};

// ── Geometría y nombres ─────────────────────────────────────────────────────────────
export const metros = (a: LonLat, b: LonLat) => {
  const r = Math.PI / 180;
  const x = (b[0] - a[0]) * r * Math.cos(((a[1] + b[1]) / 2) * r);
  const y = (b[1] - a[1]) * r;
  return Math.hypot(x, y) * 6371008.8;
};
const CJK = /[぀-ヿ㐀-鿿가-힯豈-﫿]/u;
// Letras que la descomposición Unicode no separa de su «tilde».
const LIGADURAS: Record<string, string> = {'œ': 'oe', 'æ': 'ae', 'ß': 'ss', 'ı': 'i', 'ø': 'o', 'đ': 'd', 'ł': 'l', 'ð': 'd', 'þ': 'th'};
const basico = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[œæßıøđłðþ]/g, (c) => LIGADURAS[c]);
/** Sin tildes, minúsculas, sin espacios ni puntuación ni comillas: «Tour Eiffel» → «toureiffel», «東方明珠» igual. */
export const normalizarNombre = (s: string) => basico(s).replace(/[^\p{L}\p{N}]/gu, '');
const palabras = (s: string) => basico(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);

/** Parecido de dos nombres (0–1): igual 1; uno contiene al otro (no muy corto ni muy desigual) 0,85; palabras 0,6–0,8. */
export const parecido = (a: string, b: string) => {
  const x = normalizarNombre(a);
  const y = normalizarNombre(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const [c, l] = x.length <= y.length ? [x, y] : [y, x];
  const minimo = CJK.test(c) ? 2 : 5;
  if (c.length >= minimo && l.includes(c) && c.length / l.length >= 0.4) return 0.85;
  const pa = new Set(palabras(a));
  const pb = new Set(palabras(b));
  if (!pa.size || !pb.size) return 0;
  const comunes = [...pa].filter((w) => pb.has(w)).length;
  const jaccard = comunes / (pa.size + pb.size - comunes);
  return jaccard >= 0.6 ? 0.6 + 0.2 * jaccard : 0;
};
const mejorParecido = (nombresHito: string[], nombresOsm: string[]) => {
  let m = 0;
  let con = '';
  for (const a of nombresHito) {
    for (const b of nombresOsm) {
      const p = parecido(a, b);
      if (p > m) {
        m = p;
        con = b;
      }
    }
  }
  return {p: m, con};
};

/**
 * Elige la correspondencia de un hito entre los candidatos de las teselas, o null si no hay una clara dentro del radio.
 * Pura (sin mapa): la prueban scripts/hitos-ajuste/prueba.mjs y el banco con teselas sintéticas.
 */
export const elegirCoincidencia = (h: Ajustable, candidatos: Candidato[]): Coincidencia | null => {
  const radio = radioBusqueda(h.inc_m);
  const cerca = candidatos.map((c) => ({c, d: metros(h.base, c.en)})).filter((x) => x.d <= radio);
  // 1) poi por nombre.
  const pois = cerca.filter((x) => x.c.capa === 'poi')
    .map((x) => ({...x, ...mejorParecido(h.nombres, x.c.nombres)}))
    .filter((x) => x.p >= UMBRAL_NOMBRE)
    .sort((a, b) => b.p - a.p || a.d - b.d);
  if (pois.length) {
    const top = pois[0];
    // Otro candidato casi igual de bueno y en otro sitio: no está claro cuál es.
    const rival = pois.find((x) => x !== top && x.p >= top.p - 0.05 && metros(x.c.en, top.c.en) > 150);
    if (rival) return null;
    return {en: top.c.en, d_m: Math.round(top.d), por: `poi «${top.con}»`, puntuacion: +top.p.toFixed(2)};
  }
  // 2) Rascacielos: la huella de su altura, si es la única así cerca.
  if (h.altura_m && h.altura_m >= 150) {
    const altos = cerca.filter((x) => x.c.capa === 'building' && x.c.altura && Math.abs(x.c.altura - h.altura_m!) <= 0.15 * h.altura_m!)
      .sort((a, b) => (b.c.altura ?? 0) - (a.c.altura ?? 0));
    if (altos.length) {
      const top = altos[0];
      // Las partes del mismo edificio (building:part) caen juntas; otra torre de esa altura a > 120 m = ambiguo.
      if (altos.some((x) => metros(x.c.en, top.c.en) > 120)) return null;
      return {en: top.c.en, d_m: Math.round(top.d), por: `edificio de ${Math.round(top.c.altura!)} m`, puntuacion: 0.7};
    }
  }
  return null;
};

// ── Candidatos desde rasgos de teselas (GeoJSON en lon/lat) ─────────────────────────
const CAMPOS_NOMBRE = /^(name|name_en|name_de|name_int|name:latin|name:nonlatin|name:[a-z]{2}(-[A-Za-z]+)?)$/;
const centroide = (g: GeoJSON.Geometry): LonLat | null => {
  if (g.type === 'Point') return g.coordinates as LonLat;
  const anillo = g.type === 'Polygon' ? g.coordinates[0] : g.type === 'MultiPolygon' ? g.coordinates[0]?.[0] : null;
  if (!anillo?.length) return null;
  let a = 0, cx = 0, cy = 0;
  const [x0, y0] = anillo[0];
  for (let i = 0; i < anillo.length - 1; i++) {
    const [xa, ya] = [anillo[i][0] - x0, anillo[i][1] - y0];
    const [xb, yb] = [anillo[i + 1][0] - x0, anillo[i + 1][1] - y0];
    const f = xa * yb - xb * ya;
    a += f; cx += (xa + xb) * f; cy += (ya + yb) * f;
  }
  if (Math.abs(a) < 1e-14) return [anillo[0][0], anillo[0][1]];
  return [x0 + cx / (3 * a), y0 + cy / (3 * a)];
};
export const candidatoDe = (capa: 'poi' | 'building', props: Record<string, unknown>, g: GeoJSON.Geometry): Candidato | null => {
  const en = centroide(g);
  if (!en) return null;
  if (capa === 'poi') {
    const nombres = Object.entries(props).filter(([k, v]) => CAMPOS_NOMBRE.test(k) && typeof v === 'string' && v).map(([, v]) => String(v));
    if (!nombres.length) return null;
    return {capa, en, nombres, clase: props.class as string | undefined, subclase: props.subclass as string | undefined};
  }
  const altura = Number(props.render_height ?? props.height);
  return Number.isFinite(altura) && altura > 0 ? {capa, en, nombres: [], altura} : null;
};

// ── Hitos ajustables ────────────────────────────────────────────────────────────────
const nombresDe = (claves: string[], nombre: string) => [...new Set([nombre, ...claves.flatMap((k) => [...(ALIAS_HITOS[k] ?? []), ...(NOMBRES_OSM[k] ?? [])]),
  // La clave misma ('tokyo-skytree', 'burj-khalifa') ya es un nombre en muchos casos.
  ...claves.map((k) => k.replace(/-/g, ' '))])];
/** Monumento del registro 3D como hito ajustable (posición de memoria o verificada, e incertidumbre). */
export const ajustableRegistro = (clave: string): Ajustable | null => {
  const h = HITOS[clave];
  if (!h) return null;
  return {id: clave, nombre: h.nombre, nombres: nombresDe([clave], h.nombre), base: h.en,
    inc_m: PRECISION_REGISTRO[clave]?.inc_m ?? 100, ...(h.alto ? {altura_m: h.alto} : {})};
};
/** Hito del catálogo de ciudades. Si está en el registro 3D, comparte su id (es el mismo sitio). */
export const ajustableCatalogo = (c: Pick<Ciudad, 'id'>, h: Ciudad['hitos'][number]): Ajustable => ({
  id: h.clave3d ?? `${c.id}:${h.modelo}`, nombre: h.nombre, nombres: nombresDe([h.modelo, ...(h.clave3d ? [h.clave3d] : [])], h.nombre),
  base: h.en, inc_m: h.inc_m, ...(h.altura_m ? {altura_m: h.altura_m} : {})});

// ── Estado: posiciones fijas, caché y congelado ─────────────────────────────────────
type Entrada = {base: LonLat; en: LonLat; d_m: number; por: string; nombre: string};
const fijas = new Map<string, LonLat>(); // posición de cada id en esta sesión (no cambia salvo un ajuste en el editor)
const ajustes = new Map<string, Ajuste>();
const sinCoincidencia = new Map<string, {nombre: string; base: LonLat}>();
let congelados = 0; // renders en marcha en esta página (cada uno congela; al acabar descongela)

const mismaBase = (a: LonLat, b: LonLat) => Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7;
const leerCache = (): Record<string, Entrada> => {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_CACHE) ?? '{}') as Record<string, Entrada>;
  } catch {
    return {};
  }
};
const guardarCache = (id: string, e: Entrada) => {
  try {
    const c = leerCache();
    c[id] = e;
    localStorage.setItem(CLAVE_CACHE, JSON.stringify(c));
  } catch { /* sin almacenamiento (privado, cuota): vale la memoria */ }
};

/**
 * Posición de un hito: la fijada en la sesión, si no la de la caché (si su punto de catálogo es el mismo), si no la del
 * catálogo. Se fija al primer uso: un ajuste que llegue después (otra pestaña, otra tesela) no la mueve en un render.
 */
export const posicion = (id: string, base: LonLat): LonLat => {
  const f = fijas.get(id);
  if (f) return f;
  const e = leerCache()[id];
  let en: LonLat = base;
  if (e && mismaBase(e.base, base) && metros(base, e.en) <= RADIO_TOPE_M) {
    en = e.en;
    ajustes.set(id, {id, nombre: e.nombre, base, en, d_m: e.d_m, por: e.por, origen: 'cache'});
  }
  fijas.set(id, en);
  return en;
};
/** Posición de un monumento del registro 3D (src/hitos3d.ts). */
export const posicionHito = (clave: string): LonLat => {
  const h = HITOS[clave];
  return h ? posicion(clave, h.en) : [0, 0];
};
/**
 * Congela (al empezar un render) o descongela (al acabar) las posiciones: mientras haya un render en marcha ningún ajuste
 * nuevo las cambia. Cuenta: dos renders a la vez necesitan dos descongelados.
 */
export const congelarAjustes = (si = true) => {
  congelados = si ? congelados + 1 : Math.max(0, congelados - 1);
};
export const ajustesCongelados = () => congelados > 0;

/** Aplica un ajuste encontrado (si no está congelado y el hito aún no tiene uno). Devuelve si cambió algo. */
const aplicar = (h: Ajustable, c: Coincidencia, mapa?: MapLibre) => {
  if (congelados > 0 || ajustes.get(h.id)?.origen === 'teselas') return false;
  const antes = fijas.get(h.id) ?? h.base;
  fijas.set(h.id, c.en);
  ajustes.set(h.id, {id: h.id, nombre: h.nombre, base: h.base, en: c.en, d_m: c.d_m, por: c.por, origen: 'teselas'});
  sinCoincidencia.delete(h.id);
  guardarCache(h.id, {base: h.base, en: c.en, d_m: c.d_m, por: c.por, nombre: h.nombre});
  if (metros(antes, c.en) > 0.5) for (const m of new Set([...(mapa ? [mapa] : []), ...vigilados])) moverZonaOculta(m, antes, c.en);
  return true;
};

/** Informe para el MCP y el revisor: qué hitos se ajustaron (y cuánto) y cuáles se buscaron sin encontrarlos. */
export const informeAjustes = () => ({
  version: VERSION_AJUSTE,
  congelado: congelados > 0,
  ajustados: [...ajustes.values()].map((a) => ({id: a.id, nombre: a.nombre, catalogo: a.base, osm: a.en, metros: a.d_m, por: a.por, origen: a.origen})),
  sin_coincidencia: [...sinCoincidencia.entries()].map(([id, x]) => ({id, nombre: x.nombre, catalogo: x.base})),
});
/** Solo pruebas: olvida el estado de la sesión (no la caché). */
export const reiniciarAjustes = () => {
  fijas.clear();
  ajustes.clear();
  sinCoincidencia.clear();
  congelados = 0;
};

// ── Huellas ocultas (src/ciudad3d.ts): siguen al monumento ──────────────────────────
// El filtro de los edificios de OSM lleva ['distance', {type: 'Point', coordinates: [lon, lat]}] por monumento: al
// ajustar se cambia ese punto en las capas de la fuente de la ciudad, sin rehacer el estilo.
const moverZonaOculta = (map: MapLibre, de: LonLat, a: LonLat) => {
  const cambiar = (x: unknown): [unknown, boolean] => {
    if (Array.isArray(x)) {
      let alguno = false;
      const r = x.map((y) => {
        const [z, c] = cambiar(y);
        alguno ||= c;
        return z;
      });
      return [r, alguno];
    }
    if (x && typeof x === 'object' && (x as {type?: string}).type === 'Point') {
      const c = (x as {coordinates: LonLat}).coordinates;
      if (mismaBase(c, de)) return [{type: 'Point', coordinates: a}, true];
    }
    return [x, false];
  };
  try {
    for (const l of map.getStyle()?.layers ?? []) {
      if (!('source' in l) || l.source !== FUENTE_TESELAS || !('filter' in l) || !l.filter) continue;
      const [f, c] = cambiar(l.filter);
      if (c) map.setFilter(l.id, f as FilterSpecification);
    }
    map.triggerRepaint();
  } catch (e) {
    console.warn('[hitos-ajuste] no pude mover la huella oculta', e);
  }
};

// ── Modo pasivo (editor): rasgos de las teselas ya cargadas ─────────────────────────
let ciudades: Ciudad[] | null = null;
let pidiendoCiudades = false;
const pedirCiudades = () => {
  if (ciudades || pidiendoCiudades || typeof fetch !== 'function') return;
  pidiendoCiudades = true;
  cargarCiudades().then((c) => (ciudades = c)).catch(() => undefined).finally(() => (pidiendoCiudades = false));
};
const extra = new Map<string, Ajustable>();
/** Añade hitos que vigilar además del registro 3D y del catálogo (los usa el banco de pruebas). */
export const registrarAjustables = (lista: Ajustable[]) => {
  for (const h of lista) extra.set(h.id, h);
};
/** Hitos (registro 3D, catálogo de las ciudades cercanas y extra) cuyo círculo de búsqueda cae dentro de la vista. */
const ajustablesEnVista = (map: MapLibre): Ajustable[] => {
  const b = map.getBounds();
  const dentro = (h: Ajustable) => {
    const r = radioBusqueda(h.inc_m);
    const dLat = r / 111320;
    const dLon = r / (111320 * Math.cos((h.base[1] * Math.PI) / 180));
    return h.base[0] - dLon > b.getWest() && h.base[0] + dLon < b.getEast() && h.base[1] - dLat > b.getSouth() && h.base[1] + dLat < b.getNorth();
  };
  const lista = new Map<string, Ajustable>();
  for (const k of Object.keys(HITOS)) {
    const h = ajustableRegistro(k);
    if (h && dentro(h)) lista.set(h.id, h);
  }
  pedirCiudades();
  const c0 = map.getCenter();
  for (const c of ciudades ?? []) {
    if (metros([c0.lng, c0.lat], c.centro) > 60000) continue;
    for (const hc of c.hitos) {
      const h = ajustableCatalogo(c, hc);
      if (!lista.has(h.id) && dentro(h)) lista.set(h.id, h);
    }
  }
  for (const h of extra.values()) if (!lista.has(h.id) && dentro(h)) lista.set(h.id, h);
  return [...lista.values()];
};
const rasgosEnMapa = (map: MapLibre): Candidato[] => {
  const out: Candidato[] = [];
  for (const capa of ['poi', 'building'] as const) {
    for (const f of map.querySourceFeatures(FUENTE_TESELAS, {sourceLayer: capa})) {
      const c = candidatoDe(capa, f.properties ?? {}, f.geometry);
      if (c) out.push(c);
    }
  }
  return out;
};
/** Revisa los hitos en vista contra las teselas cargadas (lo llama vigilarAjustes en cada 'idle'). */
export const revisarAjustes = (map: MapLibre) => {
  if (congelados > 0 || !map.getSource(FUENTE_TESELAS) || map.getZoom() < 13) return 0;
  const pendientes = ajustablesEnVista(map).filter((h) => ajustes.get(h.id)?.origen !== 'teselas');
  if (!pendientes.length) return 0;
  const cands = rasgosEnMapa(map);
  let n = 0;
  for (const h of pendientes) {
    const c = elegirCoincidencia(h, cands);
    if (c) n += Number(aplicar(h, c, map));
    // Sin coincidencia con las teselas de z14 (las que traen todos los poi): se anota (y se reintenta en otra vista).
    else if (map.getZoom() >= 14 && !ajustes.has(h.id)) sinCoincidencia.set(h.id, {nombre: h.nombre, base: h.base});
  }
  return n;
};
const vigilados = new Set<MapLibre>();
/**
 * Engancha el auto-ajuste a un mapa (una vez por mapa; barato, se puede llamar en cada fotograma). Funciona con la
 * ciudad 3D y con el plano 2D (los dos usan la fuente de teselas de la ciudad).
 */
export const vigilarAjustes = (map: MapLibre) => {
  if (vigilados.has(map)) return;
  vigilados.add(map);
  map.once('remove', () => vigilados.delete(map));
  map.on('idle', () => {
    try {
      if (revisarAjustes(map)) map.triggerRepaint();
    } catch (e) {
      console.warn('[hitos-ajuste]', e);
    }
  });
};

// ── Modo activo (render): teselas z14 descargadas antes del primer fotograma ────────
const teselaDe = (en: LonLat, z: number) => {
  const n = 2 ** z;
  const x = Math.floor(((en[0] + 180) / 360) * n);
  const s = Math.sin((en[1] * Math.PI) / 180);
  const y = Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n);
  return [x, y] as const;
};
/** Teselas z14 que cubren el círculo de búsqueda de un hito. */
export const teselasDe = (h: Ajustable) => {
  const r = radioBusqueda(h.inc_m);
  const dLat = r / 111320;
  const dLon = r / (111320 * Math.cos((h.base[1] * Math.PI) / 180));
  const [x0, y0] = teselaDe([h.base[0] - dLon, h.base[1] + dLat], ZOOM_TESELA);
  const [x1, y1] = teselaDe([h.base[0] + dLon, h.base[1] - dLat], ZOOM_TESELA);
  const out: [number, number, number][] = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push([ZOOM_TESELA, x, y]);
  return out;
};
/** Lee una tesela MVT y devuelve sus candidatos (capas poi y building) en lon/lat. */
export const candidatosDeTesela = (datos: ArrayBuffer | Uint8Array, [z, x, y]: readonly [number, number, number]): Candidato[] => {
  const vt = new VectorTile(new PbfReader(datos instanceof Uint8Array ? datos : new Uint8Array(datos)));
  const out: Candidato[] = [];
  for (const capa of ['poi', 'building'] as const) {
    const l = vt.layers[capa];
    if (!l) continue;
    for (let i = 0; i < l.length; i++) {
      const f = l.feature(i);
      const c = candidatoDe(capa, f.properties, f.toGeoJSON(x, y, z).geometry);
      if (c) out.push(c);
    }
  }
  return out;
};

type Opciones = {url?: string; buscar?: typeof fetch; limiteMs?: number};
let plantilla: Promise<string> | null = null;
const plantillaTeselas = (url: string, buscar: typeof fetch) => plantilla ??= (async () => {
  if (/\{z\}/.test(url)) return url;
  const r = await buscar(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const j = (await r.json()) as {tiles?: string[]};
  if (!j.tiles?.[0]) throw new Error(`${url}: TileJSON sin tiles`);
  return j.tiles[0];
})().catch((e) => {
  plantilla = null;
  throw e;
});
/** Solo pruebas: olvida la plantilla de teselas leída. */
export const olvidarPlantilla = () => {
  plantilla = null;
};

/**
 * Resuelve (descargando sus teselas z14) los hitos que aún no tienen ajuste. Para el render: se llama antes de construir
 * el estilo y del primer fotograma. Nunca falla: sin red o sin coincidencia, cada hito se queda donde estaba.
 */
export const resolverAjustes = async (hitos: Ajustable[], o: Opciones = {}) => {
  const buscar = o.buscar ?? fetch.bind(globalThis);
  const limite = Date.now() + (o.limiteMs ?? 15000);
  const pendientes = hitos.filter((h) => {
    posicion(h.id, h.base); // fija la posición (o la de la caché)
    return !ajustes.has(h.id);
  });
  if (!pendientes.length || congelados > 0) return informeAjustes();
  let url: string;
  try {
    url = await plantillaTeselas(o.url ?? URL_TESELAS, buscar);
  } catch (e) {
    console.warn('[hitos-ajuste] sin plantilla de teselas:', e);
    return informeAjustes();
  }
  const teselas = new Map<string, Promise<Candidato[]>>();
  const leer = (t: [number, number, number]) => {
    const k = t.join('/');
    let p = teselas.get(k);
    if (!p) {
      const u = url.replace('{z}', String(t[0])).replace('{x}', String(t[1])).replace('{y}', String(t[2]));
      const ms = Math.max(1000, limite - Date.now());
      p = Promise.race([
        buscar(u).then(async (r) => (r.ok ? candidatosDeTesela(await r.arrayBuffer(), t) : [])),
        new Promise<Candidato[]>((ok) => setTimeout(() => ok([]), ms)),
      ]).catch(() => [] as Candidato[]);
      teselas.set(k, p);
    }
    return p;
  };
  await Promise.all(pendientes.map(async (h) => {
    const cands = (await Promise.all(teselasDe(h).map(leer))).flat();
    if (!cands.length) return;
    const c = elegirCoincidencia(h, cands);
    if (c) aplicar(h, c);
    else sinCoincidencia.set(h.id, {nombre: h.nombre, base: h.base});
  }));
  return informeAjustes();
};

/**
 * Hitos del registro 3D que verá un render: los que están a menos de 25 km del centro de algún fotograma clave con zoom
 * ≥ 12 (los monumentos salen desde z12,6).
 */
export const hitosDelRecorrido = (camara: {centro: LonLat; zoom: number}[]) => {
  const cerca = camara.filter((k) => k.zoom >= 12);
  return Object.keys(HITOS).filter((k) => cerca.some((c) => metros(c.centro, HITOS[k].en) < 25000))
    .map(ajustableRegistro).filter((h): h is Ajustable => Boolean(h));
};
/**
 * Para src/exportar.ts (antes de construir el estilo): resuelve los monumentos del recorrido y congela las posiciones,
 * que ya no cambian durante el vídeo. Al acabar el render hay que llamar a congelarAjustes(false).
 */
export const prepararAjustesRender = async (camara: {centro: LonLat; zoom: number}[], o: Opciones = {}) => {
  try {
    await resolverAjustes(hitosDelRecorrido(camara), o);
  } catch (e) {
    console.warn('[hitos-ajuste] render sin ajuste nuevo:', e);
  }
  congelarAjustes(true);
  return informeAjustes();
};
