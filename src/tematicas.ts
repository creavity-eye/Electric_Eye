// Capas temáticas: ríos, población, comercio, bosques, clima… del catálogo public/data/tematicas/catalogo.json.
// Cada elemento 'capa' del proyecto tiene su propia fuente y sus capas de MapLibre (tm-<id>-…), metidas debajo de
// rótulos, rutas y fichas y encima del relieve y el mar. Todo se anima con el tiempo del proyecto (determinista):
// el mismo segundo da siempre el mismo fotograma, en el editor y en el vídeo.
import type {ExpressionSpecification, GeoJSONSource, LayerSpecification, Map as MapLibre} from 'maplibre-gl';
import polygonClipping, {type MultiPolygon, type Polygon as PolyClip} from 'polygon-clipping';
import {vistaEn} from './camara';
import {FUENTE_SERIFA_CURSIVA, FUENTE_TIMES_CURSIVA} from './estilos';
import {densificar, visibilidad} from './geo';
import {COLOR_CAPA, type ElemCapa, type FiltroCapa, type FormaCapa, type LonLat, type Proyecto} from './proyecto';

// ── Catálogo ───────────────────────────────────────────────────────────────────────

export type EntradaCatalogo = {
  id: string;
  nombre: string;
  grupo: string;
  tipo: FormaCapa;
  archivo: string;
  campos: {valor?: string; nombre?: string; categoria?: string};
  fuente: string;
  licencia: string;
  url: string;
  notas?: string;
};

/** Grupos del catálogo, en el orden en que salen en el editor. */
export const GRUPOS: [string, string][] = [
  ['agua', 'Agua'], ['poblacion', 'Población'], ['economia', 'Economía'], ['naturaleza', 'Naturaleza'], ['clima', 'Clima'],
  ['conflicto', 'Conflicto'], ['infraestructura', 'Infraestructura'],
];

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
const TINTA_CAPA: Record<string, string> = {precipitacion: '#3F7397', 'regiones-fisicas': '#8A7658'};

/** Color de una capa: el suyo, o la tinta sobria de su forma (y, en áreas, de su tema). */
export const colorDeCapa = (e: ElemCapa, forma: FormaCapa): string => {
  if (e.color) return e.color;
  if (forma !== 'areas') return COLOR_CAPA[forma];
  const c = entradaDe(e.capa);
  return TINTA_CAPA[e.capa] ?? (c && TINTA_AREAS[c.grupo]) ?? COLOR_CAPA.areas;
};

/**
 * Atribución corta para la línea de fuente del vídeo. Si las notas del catálogo dan un crédito literal («…»), ese;
 * si no, la fuente sin el paréntesis y, si no es dominio público ni CC0, su licencia.
 */
export const creditoDe = (c: EntradaCatalogo) => {
  const literal = /(?:Crédito|Atribución):\s*«([^»]+)»/.exec(c.notas ?? '')?.[1];
  const libre = /dominio público|cc0|public domain/i.test(c.licencia ?? '');
  // El crédito literal lleva la licencia si no la nombra ya (CC BY pide citarla).
  if (literal) return libre || /\bCC\b|licen/i.test(literal) ? literal.trim() : `${literal.trim()}, ${c.licencia}`;
  const fuente = c.fuente.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  return libre ? fuente : `${fuente}, ${c.licencia}`;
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
/** Quita un crédito de la línea de fuente (solo si está tal cual). */
export const restarCredito = (fuente: string, credito: string) =>
  fuente.split(' · ').map((x) => x.trim()).filter((x) => x && x !== credito.trim()).join(' · ');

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

/** Catálogo y datos de todas las capas del proyecto, listos antes de pintar (el render no espera a nada más). */
export const precargarTematicas = async (p: Proyecto) => {
  const capas = p.elementos.filter((e): e is ElemCapa => e.tipo === 'capa');
  if (!capas.length) return;
  await cargarCatalogo();
  await Promise.all(capas.map((e) => entradaDe(e.capa)).filter((c): c is EntradaCatalogo => Boolean(c)).map(cargarDatos));
};

// ── Preparación: filtro, piezas sueltas, valor normalizado y orden del barrido ────────

type Pieza = GeoJSON.Feature<GeoJSON.Point | GeoJSON.LineString | GeoJSON.Polygon>;
type Trazo = {coords: LonLat[]; acum: number[]; largo: number; v: number; caja: [number, number, number, number]};
type Preparada = {forma: FormaCapa; fc: FC; trazos: Trazo[]; clave: string};

const preparadas = new Map<string, Preparada>();

const KM_GRADO = 111.2;
const distKm = (a: LonLat, b: LonLat) => {
  const k = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  return Math.hypot((b[0] - a[0]) * k, b[1] - a[1]) * KM_GRADO;
};

/** Separa las geometrías múltiples en piezas: cada una entra en el barrido por su cuenta. */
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

/** Pieza dentro de alguno de los países: algún vértice (hasta 24, repartidos) cae dentro. */
const dentroDePaises = (vs: number[][], paises: MultiPolygon[]) => {
  const paso = Math.max(1, Math.floor(vs.length / 24));
  for (let i = 0; i < vs.length; i += paso) if (paises.some((mp) => enPais(vs[i][0], vs[i][1], mp))) return true;
  return false;
};

const claveDe = (e: ElemCapa, forma: FormaCapa) => JSON.stringify([e.capa, forma, e.filtro ?? {}, e.direccion]);

const preparar = (e: ElemCapa, c: EntradaCatalogo, fc: FC, forma: FormaCapa, geometrias: Map<string, MultiPolygon>): Preparada | null => {
  const clave = claveDe(e, forma);
  const ya = preparadas.get(e.id);
  if (ya?.clave === clave) return ya;
  const f: FiltroCapa = e.filtro ?? {};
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
    const val = campoValor != null && Number.isFinite(Number(props[campoValor])) ? Number(props[campoValor]) : 1;
    if (f.minimo != null && val < f.minimo) continue;
    for (let p of piezas(orig)) {
      // Un flujo de origen a destino (dos puntos) se dibuja como un arco, no como una recta.
      if (forma === 'flujos' && p.geometry.type === 'LineString' && p.geometry.coordinates.length === 2) {
        p = {...p, geometry: {type: 'LineString', coordinates: densificar(p.geometry.coordinates as LonLat[], 'arco')}};
      }
      const vs = vertices(p.geometry);
      if (!vs.length) continue;
      const caja = cajaDe(vs);
      if (f.caja && (caja[2] < f.caja[0] || caja[0] > f.caja[2] || caja[3] < f.caja[1] || caja[1] > f.caja[3])) continue;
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
  // Solo las N mayores: en burbujas, 150 si no se dice otra cosa (miles de puntos no se leen en un plano).
  const maximo = f.maximo ?? (forma === 'puntos' ? 150 : undefined);
  if (maximo != null && lista.length > maximo) lista = [...lista].sort((a, b) => b.val - a.val).slice(0, Math.max(0, maximo));
  // Valor normalizado (v, 0–1): raíz para las burbujas (área proporcional), logaritmo curvado para el calor, lineal en el resto.
  let min = Infinity;
  let max = -Infinity;
  for (const x of lista) {
    if (x.val < min) min = x.val;
    if (x.val > max) max = x.val;
  }
  const norm = (x: number) => {
    if (!(max > min)) return 1;
    if (forma === 'puntos') return Math.sqrt(Math.max(0, x) / Math.max(1e-9, max));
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
  const rango = [...lista.keys()].sort((a, b) => lista[b].val - lista[a].val);
  const puesto = new Array<number>(lista.length);
  rango.forEach((i, r) => (puesto[i] = r));
  const trazos: Trazo[] = [];
  const features = lista.map(({p, val, caja, capital}, i) => {
    const v = norm(val);
    if (p.geometry.type === 'LineString') {
      const coords = p.geometry.coordinates as LonLat[];
      const acum = [0];
      for (let j = 1; j < coords.length; j++) acum.push(acum[j - 1] + distKm(coords[j - 1], coords[j]));
      if (acum[acum.length - 1] > 0) trazos.push({coords, acum, largo: acum[acum.length - 1], v, caja});
    }
    return {type: 'Feature' as const, geometry: p.geometry, properties: {
      v: +v.toFixed(4), k: pmax > pmin ? +((proy[i] - pmin) / (pmax - pmin)).toFixed(4) : 0, puesto: puesto[i], valor: val,
      nombre: campoNombre ? String(p.properties?.[campoNombre] ?? '') : '', capital: capital ? 1 : 0,
    }};
  });
  // Las burbujas grandes debajo de las pequeñas; las áreas de menor a mayor nivel (las anidadas, encima).
  features.sort((a, b) => (forma === 'puntos' ? b.properties.v - a.properties.v : a.properties.v - b.properties.v));
  const r: Preparada = {forma, fc: {type: 'FeatureCollection', features}, trazos, clave};
  preparadas.set(e.id, r);
  return r;
};

// ── Estética ───────────────────────────────────────────────────────────────────────

/** Rampas sobrias para el calor: de la crema del atlas a una tinta oscura, sin neón. */
const RAMPAS: Record<string, string[]> = {
  // Arrancan ya separadas de la crema de la tierra (#F5E2D1): un primer tono cercano no se ve.
  arena: ['#DDB47A', '#CF9255', '#B86638', '#8F3F28', '#5A241E'],
  azul: ['#A9C1CF', '#7FA2BA', '#5682A3', '#335C80', '#1B3954'],
  verde: ['#B9CB92', '#93B06C', '#6C8D4E', '#476638', '#2B4324'],
  granate: ['#DDA58E', '#CB7F67', '#B3503E', '#8A2E2B', '#561A1C'],
};

const mezclar = (hex: string, con: number, k: number) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (con - v) * k));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};
const aclarar = (hex: string, k: number) => mezclar(hex, 255, k);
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

/** Rayado fino a 45° de una tinta (áreas con trama): 2 px de raya cada 10 px. */
const idTrama = (color: string) => `tm-trama|${color}`;
const dibujarTrama = (color: string) => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 20;
  const c = cv.getContext('2d')!;
  c.strokeStyle = color;
  c.lineWidth = 2.2;
  for (const d of [-20, 0, 20]) {
    c.beginPath();
    c.moveTo(d, 20);
    c.lineTo(d + 20, 0);
    c.stroke();
  }
  return c.getImageData(0, 0, 20, 20);
};

// ── Capas de MapLibre de cada elemento ───────────────────────────────────────────────

const VACIA: FC = {type: 'FeatureCollection', features: []};
const UNION = {'line-join': 'round', 'line-cap': 'round'} as const;
/** Ancho por zoom (×0,6 a z2, ×1 a z5, ×1,7 a z9): las líneas engordan algo al acercarse, sin pasarse. */
const porZoom = (base: ExpressionSpecification | number): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], 2, ['*', 0.6, base], 5, base, 9, ['*', 1.7, base]] as ExpressionSpecification;

type Registro = {forma: FormaCapa; capas: string[]};
const registros = new WeakMap<MapLibre, Map<string, Registro>>();
/** Datos ya puestos en la fuente de cada elemento, por mapa (el editor y el render pueden convivir en la página). */
const fijadosDe = new WeakMap<MapLibre, Map<string, string>>();
const fijadosEn = (map: MapLibre) => {
  let f = fijadosDe.get(map);
  if (!f) fijadosDe.set(map, (f = new Map()));
  return f;
};

/** Dónde se meten: áreas y calor bajo las fronteras; líneas, flujos y burbujas sobre ellas y bajo todo lo demás. */
const anclaDe = (map: MapLibre, forma: FormaCapa) => {
  if ((forma === 'areas' || forma === 'calor') && map.getLayer('fronteras')) return 'fronteras';
  for (const id of ['mm-foco', 'mm-tramas', 'mm-pais-borde']) if (map.getLayer(id)) return id;
  return undefined;
};

const capasDe = (id: string, forma: FormaCapa, atlas: boolean): LayerSpecification[] => {
  const src = `tm-${id}`;
  const anim = `tm-${id}-anim`;
  switch (forma) {
    case 'lineas':
      return [
        {id: `${src}-linea`, type: 'line', source: src, layout: UNION, paint: {}},
        {id: `${src}-anim`, type: 'line', source: anim, filter: ['==', ['geometry-type'], 'LineString'], layout: UNION, paint: {}},
      ];
    case 'flujos':
      return [
        {id: `${src}-linea`, type: 'line', source: src, layout: UNION, paint: {}},
        {id: `${src}-anim`, type: 'line', source: anim, filter: ['==', ['geometry-type'], 'LineString'], layout: UNION, paint: {}},
        {id: `${src}-part`, type: 'circle', source: anim, filter: ['==', ['get', 'tipo'], 'part'],
          paint: {'circle-pitch-alignment': 'map'}},
        {id: `${src}-flecha`, type: 'symbol', source: anim, filter: ['==', ['get', 'tipo'], 'flecha'], layout: {
          'icon-image': 'mm-flecha', 'icon-rotate': ['get', 'rumbo'], 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map',
          'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-size': ['get', 'tam']}, paint: {}},
      ];
    case 'areas':
      return [
        {id: `${src}-relleno`, type: 'fill', source: src, paint: {'fill-antialias': true}},
        {id: `${src}-trama`, type: 'fill', source: src, paint: {}},
        {id: `${src}-borde`, type: 'line', source: src, layout: UNION, paint: {}},
      ];
    case 'puntos':
      return [
        {id: `${src}-pulso`, type: 'circle', source: src, paint: {'circle-pitch-alignment': 'map', 'circle-color': 'rgba(0,0,0,0)'}},
        {id: `${src}-burbuja`, type: 'circle', source: src, layout: {'circle-sort-key': ['-', 1, ['get', 'v']]},
          paint: {'circle-pitch-alignment': 'map'}},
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
  const capas = capasDe(e.id, forma, atlas);
  const ancla = anclaDe(map, forma);
  for (const c of capas) map.addLayer(c, ancla);
  reg.set(e.id, {forma, capas: capas.map((c) => c.id)});
  fijadosEn(map).delete(e.id);
  fijadosEn(map).delete(`${e.id}|anim`);
};

const quitar = (map: MapLibre, id: string) => {
  const reg = registros.get(map);
  const r = reg?.get(id);
  for (const c of r?.capas ?? []) if (map.getLayer(c)) map.removeLayer(c);
  for (const s of [`tm-${id}`, `tm-${id}-anim`]) if (map.getSource(s)) map.removeSource(s);
  reg?.delete(id);
  fijadosEn(map).delete(id);
  fijadosEn(map).delete(`${id}|anim`);
};


const pintar = (map: MapLibre, capa: string, prop: string, valor: unknown) => {
  if (!map.getLayer(capa)) return;
  // MapLibre compara con el valor que ya tiene y no hace nada si es igual.
  map.setPaintProperty(capa, prop as never, valor as never);
};
const ver = (map: MapLibre, capa: string, si: boolean) => {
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
        out.push({type: 'Feature', properties: {tipo: 'flecha', v: tr.v, rumbo: cab.rumbo, tam: 0.2 + 0.14 * tr.v},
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

export const aplicarTematicas = (map: MapLibre, p: Proyecto, t: number, geometrias: Map<string, MultiPolygon>) => {
  const capas = p.elementos.filter((e): e is ElemCapa => e.tipo === 'capa');
  const vivos = new Set(capas.map((e) => e.id));
  for (const id of [...(registros.get(map)?.keys() ?? [])]) if (!vivos.has(id)) quitar(map, id);
  if (!capas.length) return;
  if (!catalogo.length) {
    void cargarCatalogo().then(() => catalogo.length && avisarListo?.());
    return;
  }
  const atlas = p.estilo === 'atlas';
  const fijados = fijadosEn(map);
  for (const e of capas) {
    const c = entradaDe(e.capa);
    if (!c) continue;
    const forma = e.como ?? c.tipo;
    const fc = datosListos.get(c.id);
    if (!fc) {
      void cargarDatos(c).then((d) => d && avisarListo?.());
      continue;
    }
    asegurarCapas(map, e, forma, atlas);
    const reg = registros.get(map)!.get(e.id)!;
    const op = e.oculto ? 0 : visibilidad(t, e.desde, e.hasta, e.fundido) * e.opacidad;
    for (const l of reg.capas) ver(map, l, op > 0);
    if (op <= 0) continue;
    const prep = preparar(e, c, fc, forma, geometrias);
    if (!prep) continue;
    if (fijados.get(e.id) !== prep.clave) {
      (map.getSource(`tm-${e.id}`) as GeoJSONSource | undefined)?.setData(prep.fc);
      fijados.set(e.id, prep.clave);
    }
    const prog = e.revela > 0 ? suave(Math.min(1, Math.max(0, (t - e.desde) / e.revela))) : 1;
    const color = colorDeCapa(e, forma);
    const est = e.estilo ?? {};
    const src = `tm-${e.id}`;
    const anim = map.getSource(`${src}-anim`) as GeoJSONSource | undefined;
    switch (forma) {
      case 'lineas':
      case 'flujos': {
        const flujo = forma === 'flujos';
        const g = est.grosor ?? (flujo ? 3.6 : 3.4);
        // Ancho por valor con curva (v²): el río o la ruta principal destaca claramente sobre los secundarios.
        const ancho = porZoom(['+', g * 0.22, ['*', g * 0.78, ['*', ['get', 'v'], ['get', 'v']]]] as ExpressionSpecification);
        // Trazo que crece desde el inicio de cada línea, con el borde de avance difuminado.
        const p1 = Math.min(1, prog);
        const base = flujo ? aclarar(color, 0.18) : color;
        const opBase = flujo ? 0.62 : 0.95;
        const gradiente = p1 >= 1
          ? ['interpolate', ['linear'], ['line-progress'], 0, base, 1, base]
          : ['interpolate', ['linear'], ['line-progress'], 0, base, Math.max(1e-4, p1 - 0.02), base, p1 + 1e-4, conAlfa(base, 0)];
        pintar(map, `${src}-linea`, 'line-gradient', gradiente);
        pintar(map, `${src}-linea`, 'line-width', ancho);
        pintar(map, `${src}-linea`, 'line-opacity', op * opBase);
        const fluir = flujo ? est.fluir !== false : Boolean(est.fluir);
        const tinta = flujo ? oscurecer(color, 0.12) : aclarar(color, 0.55);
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
        const trama = Boolean(est.trama);
        // Relleno translúcido (el relieve se sigue viendo); con trama, más suave y el rayado encima.
        pintar(map, `${src}-relleno`, 'fill-color', color);
        pintar(map, `${src}-relleno`, 'fill-opacity', ['*', op * (trama ? 0.22 : 0.5), alfa]);
        if (trama) {
          const img = idTrama(oscurecer(color, 0.08));
          if (!map.hasImage(img)) map.addImage(img, dibujarTrama(oscurecer(color, 0.08)), {pixelRatio: 2});
          pintar(map, `${src}-trama`, 'fill-pattern', img);
          pintar(map, `${src}-trama`, 'fill-opacity', ['*', op * 0.55, alfa]);
        }
        ver(map, `${src}-trama`, trama);
        pintar(map, `${src}-borde`, 'line-color', oscurecer(color, 0.28));
        pintar(map, `${src}-borde`, 'line-width', porZoom(0.7));
        pintar(map, `${src}-borde`, 'line-opacity', ['*', op * 0.7, alfa]);
        ver(map, `${src}-borde`, est.borde !== false);
        break;
      }
      case 'puntos': {
        const alfa = alfaBarrido(prog);
        const R = est.radio ?? 28;
        // Crece desde cero con un leve rebase (1,06) al aparecer, como una gota que se asienta.
        const crece = ['*', alfa, ['-', 1.06, ['*', 0.06, alfa]]] as ExpressionSpecification;
        const radio = ['*', crece, ['+', R * 0.06, ['*', R * 0.94, ['get', 'v']]]] as ExpressionSpecification;
        pintar(map, `${src}-burbuja`, 'circle-radius', radio);
        pintar(map, `${src}-burbuja`, 'circle-color', color);
        // Tinta plana algo translúcida y un filo de papel: las que se solapan se separan sin ensuciar.
        pintar(map, `${src}-burbuja`, 'circle-opacity', op * 0.8);
        pintar(map, `${src}-burbuja`, 'circle-stroke-color', '#FFF8EE');
        pintar(map, `${src}-burbuja`, 'circle-stroke-width', 0.9);
        pintar(map, `${src}-burbuja`, 'circle-stroke-opacity', ['*', op, alfa]);
        if (est.pulso) {
          // Onda cada 2,4 s, desfasada por pieza (determinista: depende de t y de su orden).
          const ciclo = ['%', ['+', (t - e.desde) / 2.4, ['*', ['get', 'k'], 7]], 1] as ExpressionSpecification;
          pintar(map, `${src}-pulso`, 'circle-radius', ['*', radio, ['+', 1, ['*', 0.9, ciclo]]]);
          pintar(map, `${src}-pulso`, 'circle-stroke-color', color);
          pintar(map, `${src}-pulso`, 'circle-stroke-width', 1.2);
          pintar(map, `${src}-pulso`, 'circle-stroke-opacity', ['*', op * 0.7, alfa, ['-', 1, ciclo]]);
        }
        ver(map, `${src}-pulso`, Boolean(est.pulso));
        const n = Math.max(0, Math.round(est.rotulos ?? 0));
        // En el atlas las capitales ya llevan su rótulo (punto amarillo): no se repite.
        if (map.getLayer(`${src}-rotulo`)) {
          map.setFilter(`${src}-rotulo`, atlas ? ['all', ['<', ['get', 'puesto'], n], ['==', ['get', 'capital'], 0]] : ['<', ['get', 'puesto'], n]);
        }
        pintar(map, `${src}-rotulo`, 'text-color', '#231E19');
        pintar(map, `${src}-rotulo`, 'text-opacity', ['*', op, ['step', alfa, 0, 0.98, 1]]);
        pintar(map, `${src}-rotulo`, 'text-halo-color', atlas ? 'rgba(245,226,209,0.7)' : 'rgba(255,253,246,0.85)');
        pintar(map, `${src}-rotulo`, 'text-halo-width', atlas ? 0.8 : 1.2);
        ver(map, `${src}-rotulo`, n > 0);
        break;
      }
      case 'calor': {
        const rampa = RAMPAS[est.rampa ?? 'arena'] ?? RAMPAS.arena;
        const R = est.alcance ?? 1;
        pintar(map, `${src}-calor`, 'heatmap-weight', ['*', ['get', 'v'], alfaBarrido(prog)]);
        pintar(map, `${src}-calor`, 'heatmap-intensity', ['interpolate', ['linear'], ['zoom'], 2, 0.8, 5, 1.3, 8, 2]);
        pintar(map, `${src}-calor`, 'heatmap-radius', ['interpolate', ['exponential', 2], ['zoom'], 2, 9 * R, 5, 30 * R, 8, 120 * R]);
        pintar(map, `${src}-calor`, 'heatmap-color', ['interpolate', ['linear'], ['heatmap-density'],
          0, conAlfa(rampa[0], 0), 0.08, conAlfa(rampa[0], 0.35), 0.25, conAlfa(rampa[1], 0.75), 0.5, rampa[2], 0.75, rampa[3], 1, rampa[4]]);
        pintar(map, `${src}-calor`, 'heatmap-opacity', op * 0.85);
        break;
      }
    }
  }
};

/** Olvida las capas temáticas de un mapa (estilo nuevo): se vuelven a crear en el siguiente fotograma. */
export const olvidarTematicas = (map: MapLibre) => {
  registros.delete(map);
  fijadosDe.delete(map);
};
