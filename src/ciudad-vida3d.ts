// Vida de calle y suelo de la ciudad 3D (src/ciudad3d.ts), solo a escala de calle (≥ z14,5–15): lo que hace que una
// maqueta parezca una ciudad viva y no cajas sobre un fondo liso. Cuatro capas Three.js (custom layers de MapLibre) que
// comparten datos y un solo WebGLRenderer, intercaladas entre las capas nativas de la ciudad:
//   · suelo  (sobre los usos del suelo y los parques): tono y textura por landuse/landcover (residencial con jardines,
//     comercial, industrial con losas, césped segado, bosque, cultivos, arena, humedal), plazas enlosadas y un fondo
//     moteado que nunca deja el suelo liso alrededor de la ciudad;
//   · agua   (sobre el agua): reflejo del cielo con fresnel y de los edificios de verdad (trazado de rayos sobre un mapa de
//     alturas de los edificios), ondas animadas deterministas, destellos del sol y, de noche, las ventanas y las farolas
//     reflejadas en estelas;
//   · calzada (sobre las calles): asfalto con grano, rodadas y parches, marcas de carril por clase de vía, pasos de cebra
//     y líneas de detención en los cruces (calculados en las intersecciones del grafo de calles) y, de noche, la luz de
//     las farolas en el suelo;
//   · vida   (encima de los edificios y los árboles, con su profundidad): coches, taxis y autobuses del kit urbano por
//     carril y sentido, aparcados en las calles con sitio, farolas, traviesas y carriles, pretiles de los muelles, barcos
//     (bateaux-mouches, péniches, lanchas) con su estela, peatones en plazas y aceras, sombras de contacto y, de noche,
//     faros, pilotos, luminarias encendidas y halos.
// Todo sale de las teselas de OpenMapTiles (transportation, water, waterway, landuse, landcover, park, building, poi) y se
// procesa por tesela (con caché: una tesela no se vuelve a leer si no cambia). Las posiciones salen de hashes de las
// coordenadas del mundo y el movimiento es una función pura del tiempo del vídeo: el mismo fotograma da siempre la misma
// imagen (vista previa = render, sin parpadeos), y solo se replanta al llegar teselas o salir la cámara de la zona.
// Datos © OpenStreetMap contributors · OpenMapTiles · OpenFreeMap.
import type {CustomLayerInterface, Map as MapLibre, MapGeoJSONFeature} from 'maplibre-gl';
import {MercatorCoordinate} from 'maplibre-gl';
import * as THREE from 'three';
import {solCiudad} from './sol-ciudad';
import {FUENTE_CIUDAD, PREFIJO_CIUDAD} from './ciudad3d';
import * as P from './ciudad-vida-piezas';
import {cochesDe, enTramo, estadoSemaforo, hash, planificarTrafico, type Carril, type Semaforo, type Tramo} from './ciudad-trafico';
import {alturaPuente, geometriaPuentes, unirPuentes, type Puente} from './ciudad-puentes';
import {ponerPuentesCiudad} from './ciudad-edificios3d';
import {RejillaTerreno, versionTerreno} from './terreno-ciudad';
import {OPTIMIZAR_3D} from './optimizar3d';
import {hastaElFinal, reloj, toca} from './trozos';
import {enRendimiento} from './fluidez';
import {situarCamara} from './camara-capa3d';

// ── Configuración ───────────────────────────────────────────────────────────────────────────────────────────────

export type ConfigVida = {
  activo: boolean;
  noche: boolean;
  /** Aspecto de la ciudad (AspectoCiudad de src/ciudad3d.ts): farolas de París, palmeras, barcos… */
  aspecto: string;
  /** Tierra y agua del estilo (para que el suelo case con el atlas). */
  tierra?: string;
  agua?: string;
  /** Coches, autobuses y barcos (y que se muevan con el tiempo del vídeo). */
  trafico: boolean;
  movimiento: boolean;
  peatones: boolean;
};
const POR_DEFECTO: ConfigVida = {activo: false, noche: false, aspecto: 'europa', trafico: true, movimiento: true, peatones: true};
let config: ConfigVida = POR_DEFECTO;
const vidas = new Set<Vida>();
/** Cifras del último replantado y del último fotograma (banco de pruebas e informe de rendimiento). */
export const estadoVida = {plantados: 0, msPlantar: 0, msFotograma: 0, teselas: 0, tramos: 0, coches: 0, aparcados: 0, autobuses: 0,
  taxis: 0, cochesCerca: 0, terrazas: 0, farolas: 0, carriles: 0, semaforos: 0, conFundido: 0, conSemaforo: 0, puentes: 0, tiposPuente: '', edificiosCercaPuentes: 0, tiempos: {} as Record<string, number>, peatones: 0, barcos: 0, traviesas: 0, pretiles: 0, triSuelo: 0, triAgua: 0, triCalzada: 0, enSombra: 0,
  trozos: 0, msTrozoMax: 0, trozoMaxEn: '', msPlantarReloj: 0};
/** Lo fija construirEstilo con la ciudad 3D (src/estilos.ts). */
export const configurarVida = (c: Partial<ConfigVida>) => {
  config = {...POR_DEFECTO, ...c};
  for (const v of vidas) v.reconfigurar();
};

/** Zoom al que empieza cada cosa (con su fundido de entrada). */
const Z = {suelo: 13.8, calzada: 14.4, marcas: 14.9, trafico: 14.7, farolas: 15.0, vias: 15.2, peatones: 15.9, barcos: 14.0};
const RADIO = 3200; // zona plantada: lo visible, hasta RADIO m del centro
/** Farolas más lejos que esto (m) de la cámara: con la geometría lejana (src/ciudad-vida-piezas.ts, geoFarolaLejos). */
const FAROLA_LEJOS = 700;
const RADIO_FONDO = 9000; // el fondo moteado llega más lejos (el horizonte a 60° de inclinación)
const T_RUIDO = 4096; // periodo (m) del ruido de las texturas: el mismo dibujo con cualquier origen

// ── Utilidades ──────────────────────────────────────────────────────────────────────────────────────────────────

const hex = (s: string) => new THREE.Color(s);
const mezcla = (a: string, b: string, k: number) => '#' + hex(a).lerp(hex(b), k).getHexString();
const suave = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Marco local: origen en la esquina de la tesela z14 del centro; metros = Mercator / escala del origen; y al norte. */
type Marco = {ox: number; oy: number; s: number; ruido: [number, number]};
const marcoEn = (lng: number, lat: number): Marco => {
  const m = MercatorCoordinate.fromLngLat({lng, lat});
  const n = 2 ** 14;
  const ox = Math.floor(m.x * n) / n;
  const oy = Math.floor(m.y * n) / n;
  const s = new MercatorCoordinate(ox, oy, 0).meterInMercatorCoordinateUnits();
  const md = (v: number) => ((v % T_RUIDO) + T_RUIDO) % T_RUIDO;
  return {ox, oy, s, ruido: [md(ox / s), md(-oy / s)]};
};
const local = (o: Marco, mx: number, my: number): [number, number] => [(mx - o.ox) / o.s, -(my - o.oy) / o.s];
/** Clave de nudo en el mundo (≈ 0,6 m en el ecuador): igual en teselas vecinas y con cualquier origen. */
const claveMerc = (mx: number, my: number) => Math.round(mx * 2 ** 26) * 134217728 + Math.round(my * 2 ** 26);

// ── Lectura de teselas (con caché) ──────────────────────────────────────────────────────────────────────────────

type Linea = {cls: string; sub: string; oneway: number; puente: boolean; pts: Float64Array};
type Malla = {codigo: number; v: Float64Array; i: Uint32Array};
type Agua = {cls: string; v: Float64Array; i: Uint32Array; anillos: Float64Array[]};
type Edificio = {anillos: Float64Array[]; h: number; tono: number};
type Punto = {cls: string; x: number; y: number};
type Tesela = {
  clave: string; z: number; x: number; y: number;
  vias: Linea[]; tren: Linea[]; cauces: Linea[]; sendas: Linea[];
  suelo: Malla[]; plazas: Malla[]; agua: Agua[]; edificios: Edificio[]; pois: Punto[];
};

/** Clases del suelo (código del sombreador). */
const SUELO = {fondo: 0, residencial: 1, comercial: 2, industrial: 3, cesped: 4, bosque: 5, cultivo: 6, arena: 7, plaza: 8,
  humedal: 9, dotacional: 10, cementerio: 11, deporte: 12} as const;
const USO: Record<string, number> = {
  residential: 1, quarter: 1, neighbourhood: 1, suburb: 1, commercial: 2, retail: 2, parking: 2, bus_station: 2,
  industrial: 3, railway: 3, garages: 3, quarry: 3, military: 3, school: 10, university: 10, college: 10, hospital: 10,
  kindergarten: 10, library: 10, cemetery: 11, stadium: 12, pitch: 12, playground: 4, track: 12, theme_park: 4, zoo: 4,
};
const CUBIERTA: Record<string, number> = {grass: 4, wood: 5, farmland: 6, sand: 7, wetland: 9, rock: 7, ice: 7};
const VIAS = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'busway']);
const RANGO: Record<string, number> = {service: 0, minor: 1, busway: 2, tertiary: 3, secondary: 4, primary: 5, trunk: 6, motorway: 7};
/** Ancho de calzada (m) por clase: el de src/ciudad3d.ts (ANCHO_VIA), para que la calzada cubra justo la línea de MapLibre. */
const ANCHO: Record<string, number> = {motorway: 24, trunk: 20, primary: 17, secondary: 14, tertiary: 12, minor: 9, busway: 9, service: 5};

const anillos = (f: MapGeoJSONFeature): number[][][][] => {
  const g = f.geometry;
  return g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
};
const lineas = (f: MapGeoJSONFeature): number[][][] => {
  const g = f.geometry;
  return g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
};
const merc = (lng: number, lat: number): [number, number] => {
  const m = MercatorCoordinate.fromLngLat({lng, lat});
  return [m.x, m.y];
};

/** Recorta una polilínea (Mercator) a la caja de la tesela: sin el borde de más de las MVT, nada sale dos veces. */
const recortar = (pts: [number, number][], [x0, y0, x1, y1]: number[]) => {
  const salida: [number, number][][] = [];
  let actual: [number, number][] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    let t0 = 0, t1 = 1;
    const dx = bx - ax, dy = by - ay;
    let fuera = false;
    for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) {
      if (p === 0) {
        if (q < 0) fuera = true;
      } else {
        const r = q / p;
        if (p < 0) t0 = Math.max(t0, r);
        else t1 = Math.min(t1, r);
      }
    }
    if (fuera || t0 > t1) {
      if (actual.length > 1) salida.push(actual);
      actual = [];
      continue;
    }
    const a: [number, number] = [ax + dx * t0, ay + dy * t0], b: [number, number] = [ax + dx * t1, ay + dy * t1];
    if (!actual.length) actual.push(a);
    actual.push(b);
    if (t1 < 1) {
      salida.push(actual);
      actual = [];
    }
  }
  if (actual.length > 1) salida.push(actual);
  return salida;
};

/** Triangula un polígono (anillos en Mercator) en coordenadas de tesela, para que earcut trabaje con números grandes. */
const triangular = (rs: number[][][], z: number, tx: number, ty: number): {v: Float64Array; i: Uint32Array} | null => {
  const n = 2 ** z * 4096;
  const a = (r: number[][]) => {
    const pts = r.map(([lng, lat]) => {
      const [mx, my] = merc(lng, lat);
      return new THREE.Vector2(mx * n - tx * 4096, my * n - ty * 4096);
    });
    if (pts.length > 1 && pts[0].equals(pts[pts.length - 1])) pts.pop();
    return pts;
  };
  const contorno = a(rs[0]);
  if (contorno.length < 3) return null;
  const huecos = rs.slice(1).map(a).filter((h) => h.length >= 3);
  let caras: number[][];
  try {
    caras = THREE.ShapeUtils.triangulateShape(contorno, huecos);
  } catch {
    return null;
  }
  const todos = contorno.concat(...huecos);
  const v = new Float64Array(todos.length * 2);
  todos.forEach((p, k) => {
    v[k * 2] = (p.x + tx * 4096) / n;
    v[k * 2 + 1] = (p.y + ty * 4096) / n;
  });
  return {v, i: new Uint32Array(caras.flat())};
};
const anilloMerc = (r: number[][]) => {
  const out = new Float64Array(r.length * 2);
  r.forEach(([lng, lat], k) => {
    const [mx, my] = merc(lng, lat);
    out[k * 2] = mx;
    out[k * 2 + 1] = my;
  });
  return out;
};

function* procesar(z: number, x: number, y: number, capas: Record<string, MapGeoJSONFeature[]>): Generator<void, Tesela> {
  const n = 2 ** z;
  const caja = [x / n, y / n, (x + 1) / n, (y + 1) / n];
  const t: Tesela = {clave: `${z}/${x}/${y}`, z, x, y, vias: [], tren: [], cauces: [], sendas: [], suelo: [], plazas: [], agua: [],
    edificios: [], pois: []};
  const ponerLinea = (lista: Linea[], f: MapGeoJSONFeature, cls: string) => {
    const p = f.properties ?? {};
    for (const l of lineas(f)) {
      for (const tramo of recortar(l.map(([lng, lat]) => merc(lng, lat)), caja)) {
        lista.push({cls, sub: String(p.subclass ?? ''), oneway: Number(p.oneway ?? 0) || 0, puente: p.brunnel === 'bridge',
          pts: Float64Array.from(tramo.flat())});
      }
    }
  };
  for (const f of capas.transportation ?? []) {
    if (toca()) yield;
    const p = f.properties ?? {};
    if (p.brunnel === 'tunnel' || p.indoor) continue;
    const cls = String(p.class ?? '');
    const poligono = /Polygon/.test(f.geometry.type);
    if (poligono) {
      // Plazas y calles peatonales de área: enlosado.
      if (['path', 'minor', 'service', 'track'].includes(cls)) {
        for (const rs of anillos(f)) {
          const m = triangular(rs, z, x, y);
          if (m) t.plazas.push({codigo: SUELO.plaza, ...m});
        }
      }
      continue;
    }
    if (VIAS.has(cls)) ponerLinea(t.vias, f, cls);
    else if (cls === 'rail' || cls === 'transit') ponerLinea(t.tren, f, cls);
    else if (cls === 'path' || cls === 'track') ponerLinea(t.sendas, f, cls);
  }
  for (const f of capas.waterway ?? []) {
    if (toca()) yield;
    const p = f.properties ?? {};
    if (p.brunnel === 'tunnel') continue;
    const cls = String(p.class ?? '');
    if (cls === 'river' || cls === 'canal') ponerLinea(t.cauces, f, cls);
  }
  for (const f of capas.water ?? []) {
    if (toca()) yield;
    const p = f.properties ?? {};
    if (p.brunnel === 'tunnel') continue;
    for (const rs of anillos(f)) {
      const m = triangular(rs, z, x, y);
      if (m) t.agua.push({cls: String(p.class ?? 'lake'), ...m, anillos: rs.map(anilloMerc)});
    }
  }
  const suelo = (f: MapGeoJSONFeature, codigo: number | undefined) => {
    if (codigo === undefined) return;
    for (const rs of anillos(f)) {
      const m = triangular(rs, z, x, y);
      if (m) t.suelo.push({codigo, ...m});
    }
  };
  for (const f of capas.landuse ?? []) {
    if (toca()) yield;
    suelo(f, USO[String(f.properties?.class ?? '')]);
  }
  for (const f of capas.landcover ?? []) {
    if (toca()) yield;
    const p = f.properties ?? {};
    const sub = String(p.subclass ?? '');
    suelo(f, sub === 'beach' ? SUELO.arena : CUBIERTA[String(p.class ?? '')]);
  }
  for (const f of capas.park ?? []) {
    if (toca()) yield;
    const cls = String(f.properties?.class ?? '');
    if (!['national_park', 'nature_reserve', 'protected_area', 'aboriginal_lands'].includes(cls)) suelo(f, SUELO.cesped);
  }
  for (const f of capas.building ?? []) {
    if (toca()) yield;
    const p = f.properties ?? {};
    if (p.hide_3d === true) continue;
    const h = Number(p.render_height ?? 8) || 8;
    for (const rs of anillos(f)) t.edificios.push({anillos: rs.map(anilloMerc), h, tono: hash(Number(f.id ?? 0), Math.round(h * 10), 5)});
  }
  for (const f of capas.poi ?? []) {
    if (toca()) yield;
    if (f.geometry.type !== 'Point') continue;
    const [mx, my] = merc(f.geometry.coordinates[0], f.geometry.coordinates[1]);
    t.pois.push({cls: String(f.properties?.class ?? ''), x: mx, y: my});
  }
  // Orden de pintado del suelo: usos, cubiertas, parques (los parterres encima del parque que los contiene).
  t.suelo.sort((a, b) => ORDEN_SUELO[a.codigo] - ORDEN_SUELO[b.codigo]);
  return t;
}
const ORDEN_SUELO = [0, 1, 1, 1, 6, 5, 3, 4, 9, 4, 1, 2, 7];

const CAPAS_LEIDAS = ['transportation', 'water', 'waterway', 'landuse', 'landcover', 'park', 'building', 'poi'];
const cache = new Map<string, {firma: string; t: Tesela}>();

/** Quita las teselas de reserva (la madre que se pinta mientras cargan sus hijas): queda la más detallada. */
const sinMadres = <T extends {z: number; x: number; y: number}>(ts: T[]) => {
  const claves = new Set(ts.map((t) => `${t.z}/${t.x}/${t.y}`));
  return ts.filter((g) => {
    for (let dz = 1; dz <= 3; dz++) {
      const m = 2 ** dz;
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) if (claves.has(`${g.z + dz}/${g.x * m + i}/${g.y * m + j}`)) return false;
    }
    return true;
  });
};

type TeselaML = {tileID?: {canonical: {z: number; x: number; y: number}}; hasData?: () => boolean; latestFeatureIndex?: object;
  querySourceFeatures: (r: MapGeoJSONFeature[], p: {sourceLayer: string}) => void};
const porIndice = new WeakMap<object, Tesela>();

/**
 * Teselas de la ciudad en uso, procesadas, con caché por tesela. Por el gestor de teselas de MapLibre (interno, pero
 * estable desde la 5): cada tesela se lee solo cuando llegan sus datos (su índice de rasgos cambia) y nunca más. Si ese
 * camino falla, por querySourceFeatures, que da cada rasgo con su tesela (`tile`): se agrupan por tesela y solo se
 * procesan las nuevas (la firma, el número de rasgos por capa, detecta una recarga).
 */
/** Teselas de la ciudad ya procesadas (por trozos: cede entre tesela y tesela si se acaba el presupuesto). */
function* leerTeselasG(map: MapLibre): Generator<void, Tesela[]> {
  try {
    const st = (map as unknown as {style?: {tileManagers?: Record<string, {getRenderableIds: () => string[]; getTileByID: (id: string) => TeselaML}>}}).style;
    const tm = st?.tileManagers?.[FUENTE_CIUDAD];
    if (tm?.getRenderableIds && tm.getTileByID) {
      const vistos = new Map<string, {t: TeselaML; z: number; x: number; y: number}>();
      for (const id of tm.getRenderableIds()) {
        const t = tm.getTileByID(id);
        const c = t?.tileID?.canonical;
        if (!c || !t.hasData?.() || !t.latestFeatureIndex) continue;
        vistos.set(`${c.z}/${c.x}/${c.y}`, {t, z: c.z, x: c.x, y: c.y});
      }
      const lista: Tesela[] = [];
      for (const {t, z, x, y} of sinMadres([...vistos.values()])) {
        let e = porIndice.get(t.latestFeatureIndex!);
        if (!e) {
          if (toca()) yield;
          const capas: Record<string, MapGeoJSONFeature[]> = {};
          for (const capa of CAPAS_LEIDAS) {
            const r: MapGeoJSONFeature[] = [];
            t.querySourceFeatures(r, {sourceLayer: capa});
            capas[capa] = r;
            if (toca()) yield;
          }
          e = yield* procesar(z, x, y, capas);
          porIndice.set(t.latestFeatureIndex!, e);
        }
        lista.push(e);
      }
      return lista;
    }
  } catch {
    /* sin acceso al gestor de teselas: por la vía pública */
  }
  const grupos = new Map<string, {z: number; x: number; y: number; capas: Record<string, MapGeoJSONFeature[]>}>();
  for (const capa of CAPAS_LEIDAS) {
    let fs: MapGeoJSONFeature[] = [];
    try {
      fs = map.querySourceFeatures(FUENTE_CIUDAD, {sourceLayer: capa}) as unknown as MapGeoJSONFeature[];
    } catch {
      /* fuente sin cargar */
    }
    for (const f of fs) {
      const c = (f as unknown as {tile?: {z: number; x: number; y: number}}).tile;
      if (!c) continue;
      const k = `${c.z}/${c.x}/${c.y}`;
      let g = grupos.get(k);
      if (!g) grupos.set(k, g = {z: c.z, x: c.x, y: c.y, capas: {}});
      (g.capas[capa] ??= []).push(f);
    }
  }
  return sinMadres([...grupos.values()]).map((g) => {
    const k = `${g.z}/${g.x}/${g.y}`;
    const firma = CAPAS_LEIDAS.map((c) => g.capas[c]?.length ?? 0).join(',');
    let e = cache.get(k);
    if (!e || e.firma !== firma) {
      e = {firma, t: hastaElFinal(procesar(g.z, g.x, g.y, g.capas))};
      cache.set(k, e);
      if (cache.size > 600) cache.delete(cache.keys().next().value!);
    }
    return e.t;
  });
}
const leerTeselas = (map: MapLibre) => hastaElFinal(leerTeselasG(map));

// ── Grafo de calles ─────────────────────────────────────────────────────────────────────────────────────────────

const semianchoDe = (cls: string, kLat: number) => ((ANCHO[cls] ?? 8) / 2) * kLat;

const hacerTramo = (cls: string, sub: string, sentido: number, puente: boolean, xs: number[], ys: number[], kLat: number,
  ini: number, fin: number): Tramo | null => {
  const n = xs.length;
  if (n < 2) return null;
  const s = new Float64Array(n);
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
  const L = s[n - 1];
  if (L < 0.5) return null;
  const nx = new Float64Array(n), ny = new Float64Array(n), mi = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    // Normal izquierda de cada tramo contiguo y su media (inglete limitado a 2).
    const seg = (p: number, q: number) => {
      const dx = xs[q] - xs[p], dy = ys[q] - ys[p];
      const l = Math.hypot(dx, dy) || 1;
      return [-dy / l, dx / l];
    };
    const n1 = seg(a, a === i ? b : i), n2 = seg(b === i ? a : i, b);
    let mx = n1[0] + n2[0], my = n1[1] + n2[1];
    const l = Math.hypot(mx, my) || 1;
    mx /= l;
    my /= l;
    nx[i] = mx;
    ny[i] = my;
    mi[i] = Math.min(2, 1 / Math.max(0.5, mx * n1[0] + my * n1[1]));
  }
  const [cx, cy] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const rad = Math.max(...xs.map((x, i) => Math.hypot(x - cx, ys[i] - cy)));
  return {cls, sub, sentido, puente, x: Float64Array.from(xs), y: Float64Array.from(ys), s, L, nx, ny, mi,
    w: semianchoDe(cls, kLat), ini, fin, a0: 0, a1: 0, semilla: hash(ini % 2147483647, fin % 2147483647, RANGO[cls] ?? 9), cx, cy, rad};
};

/**
 * Grafo de calles de las teselas z14: nudos por posición en el mundo; los tramos se cortan en los cruces (grado ≥ 3),
 * en los cambios de clase y en el borde de la tesela (así un tramo no cambia al cargar la tesela vecina y el tráfico que
 * lleva no salta). En cada extremo con cruce queda la distancia del paso de cebra (el semiancho de la calle que cruza más
 * un metro), donde también se paran las marcas, los coches y las farolas.
 */
function* grafo(teselas: Tesela[], o: Marco, kLat: number): Generator<void, Tramo[]> {
  const grado = new Map<number, Set<number>>();
  type Pieza = {t: Linea; claves: number[]; xs: number[]; ys: number[]};
  const piezas: Pieza[] = [];
  for (const te of teselas) {
    if (toca()) yield;
    for (const l of te.vias) {
      const claves: number[] = [], xs: number[] = [], ys: number[] = [];
      for (let k = 0; k < l.pts.length; k += 2) {
        const c = claveMerc(l.pts[k], l.pts[k + 1]);
        if (claves.length && claves[claves.length - 1] === c) continue;
        const [lx, ly] = local(o, l.pts[k], l.pts[k + 1]);
        claves.push(c);
        xs.push(lx);
        ys.push(ly);
      }
      if (claves.length >= 2) piezas.push({t: l, claves, xs, ys});
    }
  }
  // Cruces sin vértice común: la simplificación de las teselas quita los vértices alineados (el cruce de una avenida
  // recta) y algunas calles acaban en otra sin compartir nudo. Se buscan los cortes y las «T» y se parte allí.
  {
    const CEL = 40;
    const celdas = new Map<number, [number, number][]>();
    const clave = (i: number, j: number) => i * 100003 + j;
    piezas.forEach((p, pi) => {
      for (let k = 0; k + 1 < p.xs.length; k++) {
        const [i0, i1] = [Math.floor(Math.min(p.xs[k], p.xs[k + 1]) / CEL), Math.floor(Math.max(p.xs[k], p.xs[k + 1]) / CEL)];
        const [j0, j1] = [Math.floor(Math.min(p.ys[k], p.ys[k + 1]) / CEL), Math.floor(Math.max(p.ys[k], p.ys[k + 1]) / CEL)];
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
          const c = clave(i, j);
          const l = celdas.get(c);
          if (l) l.push([pi, k]);
          else celdas.set(c, [[pi, k]]);
        }
      }
    });
    const cortes = new Map<string, {t: number; x: number; y: number; c: number}[]>();
    const aClave = (x: number, y: number) => claveMerc(o.ox + x * o.s, o.oy - y * o.s);
    const anotar = (pi: number, k: number, t: number, x: number, y: number, c = aClave(x, y)) => {
      const id = `${pi}:${k}`;
      const l = cortes.get(id) ?? [];
      if (!l.some((e) => Math.hypot(e.x - x, e.y - y) < 0.5)) l.push({t, x, y, c});
      cortes.set(id, l);
    };
    const vistos = new Set<string>();
    for (const l of celdas.values()) {
      if (toca()) yield;
      for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) {
        const [pa, ka] = l[a], [pb, kb] = l[b];
        if (pa === pb) continue;
        const A = piezas[pa], B = piezas[pb];
        if (A.t.puente !== B.t.puente) continue;
        const id = pa < pb ? `${pa}:${ka}|${pb}:${kb}` : `${pb}:${kb}|${pa}:${ka}`;
        if (vistos.has(id)) continue;
        vistos.add(id);
        const [ax, ay, bx, by] = [A.xs[ka], A.ys[ka], A.xs[ka + 1], A.ys[ka + 1]];
        const [cx, cy, dx, dy] = [B.xs[kb], B.ys[kb], B.xs[kb + 1], B.ys[kb + 1]];
        const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
        const den = rx * sy - ry * sx;
        const la = Math.hypot(rx, ry), lb = Math.hypot(sx, sy);
        if (Math.abs(den) > 1e-9) {
          const t = ((cx - ax) * sy - (cy - ay) * sx) / den;
          const u = ((cx - ax) * ry - (cy - ay) * rx) / den;
          // Corte propio (no en los extremos de ninguno: eso ya es un nudo común).
          const ta = 0.6 / la, tb = 0.6 / lb;
          if (t > ta && t < 1 - ta && u > tb && u < 1 - tb) {
            const x = ax + rx * t, y = ay + ry * t;
            anotar(pa, ka, t, x, y);
            anotar(pb, kb, u, x, y);
            continue;
          }
        }
        // «T»: un extremo de pieza a menos de 1,5 m del interior de un tramo de la otra.
        const t1 = (P: Pieza, k: number, Q: Pieza, kq: number, qi: number) => {
          if (k !== 0 && k !== P.xs.length - 1) return;
          const [px, py] = [P.xs[k], P.ys[k]];
          const [qx0, qy0, qx1, qy1] = [Q.xs[kq], Q.ys[kq], Q.xs[kq + 1], Q.ys[kq + 1]];
          const vx = qx1 - qx0, vy = qy1 - qy0;
          const L2 = vx * vx + vy * vy;
          if (L2 < 1e-6) return;
          const t = ((px - qx0) * vx + (py - qy0) * vy) / L2;
          const L = Math.sqrt(L2);
          if (t <= 0.6 / L || t >= 1 - 0.6 / L) return;
          if (Math.hypot(qx0 + vx * t - px, qy0 + vy * t - py) > 1.5) return;
          anotar(qi, kq, t, px, py, P.claves[k]);
        };
        t1(A, ka, B, kb, pb);
        t1(A, ka + 1, B, kb, pb);
        t1(B, kb, A, ka, pa);
        t1(B, kb + 1, A, ka, pa);
      }
    }
    // Insertar los cortes (con la clave del nudo: la del extremo en una «T», la del punto de corte en un cruce).
    for (const l of cortes.values()) l.sort((a, b) => a.t - b.t);
    for (let pi = 0; pi < piezas.length; pi++) {
      if (toca()) yield;
      const p = piezas[pi];
      const xs: number[] = [], ys: number[] = [], claves: number[] = [];
      for (let k = 0; k < p.xs.length; k++) {
        xs.push(p.xs[k]);
        ys.push(p.ys[k]);
        claves.push(p.claves[k]);
        for (const e of cortes.get(`${pi}:${k}`) ?? []) {
          xs.push(e.x);
          ys.push(e.y);
          claves.push(e.c);
        }
      }
      p.xs = xs;
      p.ys = ys;
      p.claves = claves;
    }
  }
  for (const p of piezas) {
    if (toca()) yield;
    if (p.t.cls === 'service') continue; // los accesos de servicio no hacen cruce con paso de cebra
    for (let k = 0; k + 1 < p.claves.length; k++) {
      for (const [a, b] of [[p.claves[k], p.claves[k + 1]], [p.claves[k + 1], p.claves[k]]]) {
        if (a === b) continue;
        let s = grado.get(a);
        if (!s) grado.set(a, s = new Set());
        s.add(b);
      }
    }
  }
  const esCruce = (c: number) => (grado.get(c)?.size ?? 0) >= 3;
  const tramos: Tramo[] = [];
  for (const p of piezas) {
    if (toca()) yield;
    let i0 = 0;
    for (let k = 1; k < p.claves.length; k++) {
      if (k === p.claves.length - 1 || esCruce(p.claves[k])) {
        const t = hacerTramo(p.t.cls, p.t.sub, p.t.oneway, p.t.puente, p.xs.slice(i0, k + 1), p.ys.slice(i0, k + 1), kLat,
          p.claves[i0], p.claves[k]);
        if (t) tramos.push(t);
        i0 = k;
      }
    }
  }
  // Semiancho de las calles que llegan a cada cruce (las dos mayores).
  const anchos = new Map<number, number[]>();
  for (const t of tramos) {
    if (t.cls === 'service') continue;
    for (const c of [t.ini, t.fin]) {
      if (!esCruce(c)) continue;
      const l = anchos.get(c) ?? [];
      l.push(t.w);
      anchos.set(c, l);
    }
  }
  const otro = (c: number, w: number) => {
    const l = (anchos.get(c) ?? []).slice().sort((a, b) => b - a);
    const i = l.indexOf(w);
    if (i >= 0) l.splice(i, 1);
    return l[0] ?? 0;
  };
  for (const t of tramos) {
    if (t.cls === 'service' || t.puente) continue;
    if (esCruce(t.ini)) t.a0 = otro(t.ini, t.w) + 1.2;
    if (esCruce(t.fin)) t.a1 = otro(t.fin, t.w) + 1.2;
  }
  return tramos;
}

/** Tramos simples (sin cruces) de una lista de líneas: vías de tren, sendas y cauces. */
const tramosDe = (teselas: Tesela[], que: 'tren' | 'sendas' | 'cauces', o: Marco) => {
  const out: Tramo[] = [];
  for (const te of teselas) {
    for (const l of te[que]) {
      const xs: number[] = [], ys: number[] = [];
      for (let k = 0; k < l.pts.length; k += 2) {
        const [x, y] = local(o, l.pts[k], l.pts[k + 1]);
        if (xs.length && Math.hypot(x - xs[xs.length - 1], y - ys[ys.length - 1]) < 0.05) continue;
        xs.push(x);
        ys.push(y);
      }
      const t = hacerTramo(l.cls, l.sub, l.oneway, l.puente, xs, ys, 1, claveMerc(l.pts[0], l.pts[1]),
        claveMerc(l.pts[l.pts.length - 2], l.pts[l.pts.length - 1]));
      if (t) out.push(t);
    }
  }
  return out;
};

// ── Carriles ────────────────────────────────────────────────────────────────────────────────────────────────────

/** Carriles por sentido (o en total si es de sentido único) y su separación de marcas. */
const carrilesDe = (t: Tramo) => {
  const n0: Record<string, number> = {motorway: 3, trunk: 2, primary: 2, secondary: 2, tertiary: 1, minor: 1, busway: 1, service: 1};
  const conCordon = ['minor', 'tertiary', 'secondary'].includes(t.cls);
  if (t.sentido !== 0) {
    // Sentido único: carriles centrados y, si cabe, cordón de aparcamiento a los dos lados.
    const aparcar = conCordon && 2 * t.w >= 7.2;
    const libre = aparcar ? 2 * t.w - 4.2 : 2 * t.w;
    const n = Math.max(1, Math.min(n0[t.cls] ?? 1, Math.floor(libre / 3.1)));
    return {n, lw: Math.min(3.5, libre / n), aparcar};
  }
  const aparcar = conCordon && t.w >= 4.8;
  const libre = aparcar ? t.w - 2.1 : t.w;
  const n = Math.max(1, Math.min(n0[t.cls] ?? 1, Math.floor(libre / 3.0)));
  return {n, lw: Math.min(3.5, libre / n), aparcar};
};
/** Tipo de marcas: 0 ninguna, 1 eje discontinuo, 2 carriles + eje continuo, 3 autovía (carriles y bordes). */
const marcasDe = (cls: string) => (cls === 'motorway' || cls === 'trunk' ? 3 : cls === 'primary' || cls === 'secondary' ? 2 :
  cls === 'tertiary' ? 1 : 0);

/** ¿Se circula por la izquierda aquí? (Reino Unido e Irlanda, Japón, India y vecinos, Australia, Sudáfrica, Indonesia…) */
const porLaIzquierda = (lng: number, lat: number) => {
  const en = (a: number, b: number, c: number, d: number) => lng >= a && lng <= c && lat >= b && lat <= d;
  return en(-10.7, 49.8, 1.9, 60.9) || en(129, 30, 146, 45.6) || en(68, 6, 92.5, 35.5) || en(112, -44, 154, -10) ||
    en(166, -47.5, 179, -34) || en(16, -35, 33, -22) || en(95, -11, 141, 6) || en(97.3, 5.5, 105.7, 20.5) ||
    en(113.8, 22.1, 114.5, 22.6) || en(103.6, 1.15, 104.1, 1.5);
};
/** Color de cada puesto del pelotón (se conserva de un carril al siguiente): sobre todo blancos, grises y negros. */
const COLOR_PUESTO = ['#D9DADB', '#2B2E33', '#F1F1EE', '#4A5866', '#9AA0A6'].map((c) => new THREE.Color(c));
const AMARILLO_TAXI = new THREE.Color('#F2BE1A');
/** Foco del semáforo: rojo, ámbar, verde (índice = estadoSemaforo). */
const COLOR_FOCO = ['#FF2A1F', '#FFB21A', '#2AF08A'].map((c) => new THREE.Color(c));
/** ¿Nueva York? (taxis amarillos) ¿Londres? (autobuses rojos de dos pisos). */
const enNuevaYork = (lng: number, lat: number) => lng > -74.3 && lng < -73.65 && lat > 40.48 && lat < 40.95;
const enLondres = (lng: number, lat: number) => lng > -0.55 && lng < 0.3 && lat > 51.28 && lat < 51.7;

// ── Sombreadores ────────────────────────────────────────────────────────────────────────────────────────────────

const GLSL_RUIDO = /* glsl */ `
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 q, float per) {
  vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f);
  float a = h21(mod(i, per)), b = h21(mod(i + vec2(1., 0.), per)), c = h21(mod(i + vec2(0., 1.), per)), d = h21(mod(i + 1., per));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
// Ruido periódico (${T_RUIDO} m) en metros del mundo: el mismo dibujo sea cual sea el origen local.
float rn(vec2 m, float celda) { return vn(m / celda, ${T_RUIDO.toFixed(1)} / celda); }
float fbm(vec2 m, float celda) { float a = 0., s = .5; for (int i = 0; i < 4; i++) { a += s * rn(m, celda); celda *= .5; s *= .5; } return a / .9375; }
`;

const VERT_PLANO = /* glsl */ `
attribute float aCodigo;
uniform vec2 uRuido;
varying vec2 vL; varying vec2 vW; varying float vCodigo;
void main() {
  vL = position.xy; vW = position.xy + uRuido; vCodigo = aCodigo;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

/** Fundido en el borde de la zona plantada (allí sigue la capa nativa de MapLibre, con su bruma). */
const GLSL_ZONA = /* glsl */ `
uniform vec4 uZona; uniform float uOpacidad;
float alfaZona(vec2 p) { float d = max(abs(p.x - uZona.x), abs(p.y - uZona.y)); return uOpacidad * (1. - smoothstep(uZona.z - uZona.w, uZona.z, d)); }
`;

const FRAG_SUELO = /* glsl */ `
uniform vec3 uCol[13]; uniform vec3 uJardin; uniform float uNoche;
varying vec2 vL; varying vec2 vW; varying float vCodigo;
${GLSL_RUIDO}
${GLSL_ZONA}
void main() {
  int c = int(vCodigo + .5);
  vec3 col = uCol[c];
  float n1 = fbm(vW, 96.), g = h21(floor(vW * 3.)), n2 = rn(vW, 7.);
  // El grano fino se apaga con la distancia (sin centelleo ni moaré): fwidth da cuántos metros mide un píxel.
  float px = length(fwidth(vW));
  float fino = 1. - smoothstep(.6, 3., px);
  if (c == 0 || c == 1 || c == 10) {
    // Tierra de ciudad y barrios, como una ortofoto suavizada: parcelas de 25–60 m con su tono (patios, solares, huertos),
    // manchas grandes de jardines y arbolado, y el grano del suelo de cerca.
    vec2 q = vW / vec2(38., 27.); q.x += step(1., mod(floor(q.y), 2.)) * .5;
    float parcela = h21(floor(q));
    float verde = smoothstep(.5, .78, fbm(vW + 31.7, 180.)) * .6 + step(.82, parcela) * .35;
    col = mix(col, uJardin, verde * (c == 0 ? .42 : .3));
    col *= .965 + .05 * (parcela - .5) + .05 * (n1 - .5);
    float matas = smoothstep(.58, .8, rn(vW + 7.3, 6.)) * verde;
    col = mix(col, uJardin * .78, matas * .35 * fino);
    col *= 1. + .03 * (g - .5) * fino;
  } else if (c == 2) {
    vec2 lo = fract(vW / 6.); float junta = step(.96, max(lo.x, lo.y));
    col *= (.95 + .08 * n1 + .03 * h21(floor(vW / 6.))) * (1. - junta * .05);
  } else if (c == 3) {
    vec2 lo = fract(vW / 8.); float junta = step(.965, max(lo.x, lo.y));
    col *= (.92 + .12 * n1 + .05 * (h21(floor(vW / 8.)) - .5)) * (1. - junta * .08);
    col = mix(col, col * .8, smoothstep(.7, .9, fbm(vW + 5., 30.)) * .5); // manchas de aceite y humedad
  } else if (c == 4 || c == 12 || c == 11) {
    // Césped: bandas de siega (8 m), matas y calvas.
    float banda = step(.5, fract(dot(vW, vec2(.7071, .7071)) / 16.));
    col *= .96 + .04 * banda * (c == 4 ? 1. : .5) * fino + .1 * (n1 - .5) + .05 * (n2 - .5);
    if (c == 11) col = mix(col, vec3(.72, .71, .68), step(.86, h21(floor(vW / vec2(2.2, 3.2)))) * .6); // lápidas
  } else if (c == 5) {
    // Bosque: dosel de copas (manchas de 4–6 m con luz arriba a la izquierda).
    float copa = rn(vW, 4.5), copa2 = rn(vW + 2.1, 2.3);
    col *= .78 + .32 * copa + .12 * copa2 + .1 * (n1 - .5);
  } else if (c == 6) {
    // Cultivos: parcelas de 60–150 m con su tono y surcos.
    vec2 cel = floor(vW / vec2(110., 75.));
    float k = h21(cel);
    vec3 tonos = k < .33 ? vec3(.80, .76, .55) : k < .66 ? vec3(.66, .72, .48) : vec3(.70, .62, .48);
    col = mix(col, tonos, .55) * (.95 + .05 * step(.5, fract((k > .5 ? vW.x : vW.y) / 3.)) + .06 * (n1 - .5));
  } else if (c == 7) {
    col *= .95 + .06 * n1 + .04 * sin(vW.x * .9 + 3. * n2) + .03 * (g - .5);
  } else if (c == 8) {
    // Enlosado: losas de 1,2 × 0,8 m a matajuntas, con tono por losa y juntas oscuras.
    vec2 q = vW / vec2(1.2, .8); q.x += step(1., mod(floor(q.y), 2.)) * .5;
    vec2 f = fract(q); float junta = 1. - step(.06, f.x) * step(.08, f.y);
    col *= (.95 + .07 * h21(floor(q)) + .05 * (n1 - .5)) * (1. - junta * .1);
  } else if (c == 9) {
    col *= .9 + .15 * n1;
  }
  gl_FragColor = vec4(col * (1. - .55 * uNoche), alfaZona(vL));
}`;

const FRAG_AGUA = /* glsl */ `
uniform sampler2D uAlturas; uniform vec4 uRaster; uniform vec3 uCam; uniform float uT; uniform vec3 uSol;
uniform vec3 uCieloH; uniform vec3 uCieloZ; uniform vec3 uFondo; uniform vec3 uFachadaA; uniform vec3 uFachadaB; uniform float uNoche;
varying vec2 vL; varying vec2 vW; varying float vCodigo;
${GLSL_RUIDO}
${GLSL_ZONA}
// Oleaje: cuatro trenes de ondas de 2–9 m y un ruido lento que los rompe; todo función del tiempo del vídeo.
float olas(vec2 p, float t) {
  float a = sin(dot(p, vec2(.82, .57)) * .85 + t * 1.5) * .5;
  a += sin(dot(p, vec2(-.43, .9)) * 1.6 + t * 2.1) * .3;
  a += sin(dot(p, vec2(.97, -.24)) * 2.9 - t * 2.7) * .17;
  a += sin(dot(p, vec2(.2, .98)) * 4.3 + t * 3.4) * .09;
  a += (vn(p * .22 + vec2(t * .21, t * .13), 1e5) - .5) * 1.1;
  return a;
}
vec3 cielo(vec3 r) { float k = pow(clamp(r.z, 0., 1.), .55); return mix(uCieloH, uCieloZ, k); }
void main() {
  vec3 P = vec3(vL, 0.);
  vec3 V = normalize(P - uCam);
  float dist = length(P - uCam);
  float e = .35, k = .09 / (1. + dist / 350.);
  float h0 = olas(vL, uT);
  vec3 N = normalize(vec3(-(olas(vL + vec2(e, 0.), uT) - h0) / e * k, -(olas(vL + vec2(0., e), uT) - h0) / e * k, 1.));
  if (vCodigo > 1.5) N = normalize(mix(N, vec3(0., 0., 1.), .7)); // piscinas y estanques: casi lisos
  vec3 R = reflect(V, N); R.z = max(R.z, .015);
  vec3 refl = cielo(R);
  // Reflejo de los edificios: el rayo reflejado recorre el mapa de alturas (24 pasos crecientes, hasta ~400 m).
  float s = 1.2; float luces = 0.;
  for (int i = 0; i < 26; i++) {
    vec3 Q = P + R * s;
    vec2 uv = (Q.xy - uRaster.xy) * uRaster.w;
    if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) break;
    vec4 a = texture2D(uAlturas, uv);
    float hb = a.r * 255.;
    if (uNoche > .5 && Q.z > 6.6 && Q.z < 8.4) luces = max(luces, a.b * a.b);
    if (Q.z < hb) {
      vec3 f = mix(uFachadaA, uFachadaB, a.g) * (.55 + .45 * clamp(Q.z / max(hb, 1.), 0., 1.));
      if (uNoche > .5) {
        vec2 v = vec2(floor((Q.x + Q.y) / 2.4), floor(Q.z / 3.1));
        float on = step(.55, h21(v + a.g * 91.)) * step(.35, fract(Q.z / 3.1));
        f = mix(vec3(.03, .035, .05), vec3(1., .72, .4) * (.6 + .4 * h21(v * 1.7)), on * .9);
      }
      refl = mix(refl, f * 1.05, .95);
      break;
    }
    s *= 1.2;
  }
  float fres = .03 + .97 * pow(1. - max(dot(-V, N), 0.), 5.);
  // Tinte del agua: manchas lentas de fondo (algas, sedimento, profundidad) que quitan el aspecto de plástico.
  vec3 fondo = uFondo * (.9 + .2 * fbm(vW + 7.1, 60.));
  vec3 col = mix(fondo, refl, clamp(.42 + fres * 1.2, 0., .95));
  // De noche, la farola reflejada: una estela que el oleaje rompe (sale de la misma marcha del rayo).
  col += uNoche > .5 ? vec3(1., .66, .32) * luces * (.2 + fres) * .8 : vec3(1., .97, .9) * pow(max(dot(R, uSol), 0.), 220.) * 1.6;
  // Espuma y brillos finos entre las olas.
  col += vec3(.06) * smoothstep(.55, .9, h0 * .5 + .5) * (1. - uNoche) * (1. / (1. + dist / 600.));
  gl_FragColor = vec4(col, alfaZona(vL));
}`;

const VERT_CALZADA = /* glsl */ `
attribute vec2 aUV; attribute vec4 aDatos; attribute vec4 aClase; attribute float aCarril;
uniform vec2 uRuido;
varying vec2 vL; varying vec2 vW; varying vec2 vUV; varying vec4 vDatos; varying vec4 vClase; varying float vCarril;
void main() {
  vL = position.xy; vW = position.xy + uRuido; vUV = aUV; vDatos = aDatos; vClase = aClase; vCarril = aCarril;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

const FRAG_CALZADA = /* glsl */ `
uniform vec3 uAsfalto[8]; uniform vec3 uPintura; uniform float uNoche; uniform float uMarcas; uniform float uMano;
varying vec2 vL; varying vec2 vW; varying vec2 vUV; varying vec4 vDatos; varying vec4 vClase; varying float vCarril;
${GLSL_RUIDO}
${GLSL_ZONA}
float banda(float x, float c, float a) { return 1. - smoothstep(a * .5 - .04, a * .5 + .04, abs(x - c)); }
void main() {
  float u = vUV.x, v = vUV.y;
  float w = vDatos.x, L = vDatos.y, a0 = vDatos.z, a1 = vDatos.w;
  int cls = int(vClase.x + .5); float sentido = vClase.y; float n = vClase.z; float tipo = vClase.w;
  vec3 col = uAsfalto[cls];
  // Asfalto: manchas grandes, grano, rodadas más oscuras, parches y la cuneta junto al bordillo.
  float n1 = fbm(vW, 24.), g = h21(floor(vW * 6.));
  col *= .93 + .1 * n1 + .05 * (g - .5);
  bool tramo = v >= 0.;
  float lw = vCarril;
  if (tramo) {
    vec2 cel = floor(vec2((u + 50.) / 2.6, v / 6.5));
    float parche = step(.93, h21(cel + vClase.x * 13.));
    col *= 1. - parche * (h21(cel * 1.3) - .4) * .12;
    float carril = sentido != 0. ? (u + n * lw * .5) / lw : abs(u) / lw;
    float fc = fract(carril);
    float rodada = smoothstep(.12, .0, abs(fc - .27)) + smoothstep(.12, .0, abs(fc - .73));
    col *= 1. - rodada * .06 * (1. - uNoche);
  }
  col *= 1. - smoothstep(w - .6, w, abs(u)) * .1;
  float m = 0.;
  if (tramo && uMarcas > 0.) {
    bool libre = v > a0 + 6.5 && v < L - a1 - 6.5;
    float trazo = step(fract((v + vDatos.y * .37) / 10.5), .38);
    if (libre && tipo > .5) {
      if (sentido == 0.) {
        float eje = tipo > 1.5 ? max(banda(u, -.13, .12), banda(u, .13, .12)) : banda(u, 0., .13) * trazo;
        m = max(m, eje);
        for (int k = 1; k < 4; k++) { if (float(k) >= n) break; m = max(m, max(banda(u, float(k) * lw, .13), banda(u, -float(k) * lw, .13)) * trazo); }
      } else {
        for (int k = 1; k < 5; k++) { if (float(k) >= n) break; m = max(m, banda(u, (float(k) - n * .5) * lw, .13) * trazo); }
      }
      if (tipo > 2.5) m = max(m, max(banda(u, w - .45, .18), banda(u, -w + .45, .18)));
    }
    // Pasos de cebra (bandas de 0,5 m cada metro, a lo ancho de la calzada) y líneas de detención.
    float cebra = 0.;
    if (a0 > 0. && v > a0 && v < a0 + 3.6) cebra = 1.;
    if (a1 > 0. && v < L - a1 && v > L - a1 - 3.6) cebra = 1.;
    m = max(m, cebra * step(fract((u + 40.) / 1.05), .5) * step(abs(u), w - .35));
    float sd = sentido * uMano;
    if (a1 > 0. && sd >= 0. && abs(v - (L - a1 - 5.)) < .22 && (sentido != 0. ? abs(u) < w - .3 : u * uMano < 0. && abs(u) < w - .3)) m = 1.;
    if (a0 > 0. && sd <= 0. && abs(v - (a0 + 5.)) < .22 && (sentido != 0. ? abs(u) < w - .3 : u * uMano > 0. && abs(u) < w - .3)) m = 1.;
    // Desgaste de la pintura.
    m *= (.72 + .28 * rn(vW, 1.7)) * uMarcas;
  }
  col = mix(col, uPintura * (1. - .62 * uNoche), m * .92);
  if (uNoche > .5 && tramo) {
    // Luz de las farolas en la calzada (las mismas posiciones que las farolas de la capa de vida).
    float paso = vClase.x >= 3. ? 30. : 36.;
    float k = floor((v - a0 - 9. + paso * .5) / paso);
    float lv = a0 + 9. + k * paso;
    float lado = vClase.x >= 3. ? (mod(k, 2.) < .5 ? 1. : -1.) : 1.;
    if (k >= 0. && lv < L - a1 - 4.) {
      vec2 d = vec2(u - lado * (w - .75), v - lv);
      col += vec3(1., .62, .26) * exp(-dot(d, d) / 60.) * .55;
    }
  }
  gl_FragColor = vec4(col, alfaZona(vL));
}`;

/** Halos (faros, pilotos, luminarias): puntos de tamaño en metros, aditivos. */
const VERT_HALO = /* glsl */ `
attribute vec3 aColor; attribute float aTam;
uniform float uAlto;
varying vec3 vC;
void main() {
  vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  vec4 c2 = projectionMatrix * modelViewMatrix * vec4(position + vec3(0., 0., aTam), 1.);
  float px = length(c2.xy / c2.w - c.xy / c.w) * uAlto;
  gl_PointSize = clamp(px, aTam > 0. ? 2. : 0., 90.);
  gl_Position = c; vC = aColor;
}`;
const FRAG_HALO = /* glsl */ `
varying vec3 vC;
void main() { vec2 d = gl_PointCoord - .5; float r = length(d) * 2.; float a = (exp(-r * r * 5.) * .85 + .15 * exp(-r * r * 30.)) * (1. - r);
  if (r > 1.) discard; gl_FragColor = vec4(vC * a, a); }`;

/** Textura de lienzo (mancha de sombra, estela, charco de luz). */
const lienzo = (n: number, dibujar: (g: CanvasRenderingContext2D) => void) => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  dibujar(cv.getContext('2d')!);
  return new THREE.CanvasTexture(cv);
};

// ── Renderer compartido ─────────────────────────────────────────────────────────────────────────────────────────

const renderers = new WeakMap<object, THREE.WebGLRenderer>();
const rendererDe = (map: MapLibre, gl: WebGLRenderingContext | WebGL2RenderingContext) => {
  let r = renderers.get(gl);
  if (!r) {
    r = new THREE.WebGLRenderer({canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true});
    r.autoClear = false;
    renderers.set(gl, r);
  }
  return r;
};

type OpcionesRender = {defaultProjectionData: {mainMatrix: ArrayLike<number>}};

/** Una capa Three.js de la vida de la ciudad: dibuja su escena con la cámara de MapLibre en el marco local. */
class CapaVida implements CustomLayerInterface {
  type = 'custom' as const;
  renderingMode: '2d' | '3d';
  escena = new THREE.Scene();
  raiz = new THREE.Group();
  camara = new THREE.Camera();
  private total = new THREE.Matrix4();
  private map: MapLibre | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  /** Con relieve 3D (capas planas): se pintan en las teselas del terreno, que MapLibre extiende sobre él. */
  renderToTerrainTile?: (gl: WebGL2RenderingContext, o: {tileID: {canonical: {z: number; x: number; y: number}; wrap?: number}; width: number; height: number}) => void;
  private destinoTesela: THREE.WebGLRenderTarget | null = null;
  constructor(public id: string, private vida: Vida, private nombre: 'suelo' | 'agua' | 'calzada' | 'vida') {
    this.renderingMode = nombre === 'vida' ? '3d' : '2d';
    this.escena.add(this.raiz);
    this.escena.matrixWorldAutoUpdate = true;
    if (nombre !== 'vida') {
      this.renderToTerrainTile = (gl, o) => this.enTesela(gl, o);
      // MapLibre vuelve a pintar las teselas del terreno cuando cambia este número (replantado, tiempo del vídeo, zoom).
      Object.defineProperty(this, 'terrainTileRevision', {get: () => this.vida.revision, enumerable: true});
    }
  }
  onAdd(map: MapLibre, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = rendererDe(map, gl);
    this.vida.alAñadir(map);
  }
  onRemove() {
    this.vida.alQuitar(this);
  }
  /** Lo común de cada fotograma (replantar si toca, lo que se mueve), antes de pintar nada, en la capa del suelo. */
  prerender(_gl: WebGLRenderingContext | WebGL2RenderingContext, o: OpcionesRender) {
    if (this.nombre !== 'suelo' || !this.map || !config.activo) return;
    this.vida.matriz.fromArray(Array.from(o.defaultProjectionData.mainMatrix));
    this.vida.comun();
  }
  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, o: OpcionesRender) {
    if (!this.map || !this.renderer || !config.activo) return;
    this.vida.matriz.fromArray(Array.from(o.defaultProjectionData.mainMatrix));
    if (!this.vida.preparar(this.nombre, this.raiz)) return;
    const m = this.vida.marco;
    if (!m) return;
    // La y local va al norte y la de Mercator al sur: el giro va en la escala de la raíz (preparar), no en la proyección,
    // para que Three.js sepa que el modelo está espejado y no descarte las caras de delante.
    // Cámara real (src/camara-capa3d.ts): el ojo del sombreador en su sitio (la luz de los coches, farolas y barcos), no en el
    // origen local del marco con la vista en la identidad.
    situarCamara(this.camara, this.total.fromArray(Array.from(o.defaultProjectionData.mainMatrix))
      .multiply(new THREE.Matrix4().makeTranslation(m.ox, m.oy, 0)), `vida-${this.nombre}`);
    this.renderer.resetState();
    this.renderer.render(this.escena, this.camara);
    this.renderer.resetState();
  }
  /**
   * Pinta la capa en una tesela del terreno: proyección ortogonal de la tesela (recorte (−1, −1) en su esquina suroeste y
   * (1, 1) en la noreste) sobre el framebuffer que MapLibre tiene puesto (se le da a Three.js como destino).
   */
  private enTesela(gl: WebGL2RenderingContext, o: {tileID: {canonical: {z: number; x: number; y: number}; wrap?: number}; width: number; height: number}) {
    if (!this.map || !this.renderer || !config.activo) return;
    if (!this.vida.preparar(this.nombre, this.raiz)) return;
    const m = this.vida.marco;
    if (!m) return;
    const {z, x, y} = o.tileID.canonical;
    const n = 2 ** z;
    const x0 = x / n + (o.tileID.wrap ?? 0), y0 = y / n;
    // clip x = 2 (mx − x0) n − 1; clip y = 1 − 2 (my − y0) n; profundidad 0 (sin prueba de profundidad).
    // Ortogonal y cenital: aquí no hay ojo. La vista vuelve a la identidad (si no, se quedaba la traslación al ojo que puso
    // render() en otro fotograma y la tesela salía desplazada) y toda la matriz va en la proyección.
    this.camara.matrixWorld.identity();
    this.camara.matrixWorldInverse.identity();
    this.camara.position.set(0, 0, 0);
    this.camara.projectionMatrix.set(
      2 * n, 0, 0, -2 * x0 * n - 1,
      0, -2 * n, 0, 1 + 2 * y0 * n,
      0, 0, 0, 0,
      0, 0, 0, 1,
    ).multiply(new THREE.Matrix4().makeTranslation(m.ox, m.oy, 0));
    const fb = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    // Destino «prestado»: el framebuffer de la tesela de MapLibre (no se crea ni se borra nunca desde aquí).
    this.destinoTesela ??= new THREE.WebGLRenderTarget(1, 1, {depthBuffer: false});
    const rt = this.destinoTesela;
    rt.width = o.width;
    rt.height = o.height;
    rt.viewport.set(0, 0, o.width, o.height);
    rt.scissor.set(0, 0, o.width, o.height);
    const r = this.renderer;
    (r.properties.get(rt) as {__webglFramebuffer?: WebGLFramebuffer | null}).__webglFramebuffer = fb;
    r.resetState();
    r.setRenderTarget(rt);
    r.render(this.escena, this.camara);
    r.setRenderTarget(null);
    r.resetState();
  }
}

// ── La vida de una ciudad (una por mapa) ────────────────────────────────────────────────────────────────────────

type Movil = {t: Tramo; u: number; dir: number; s0: number; v: number; lo: number; hi: number; tipo: 0 | 1 | 2; color: THREE.Color};
type Barco = {t: Tramo; u: number; dir: number; s0: number; v: number; lo: number; hi: number; tipo: 0 | 1 | 2; amarrado: boolean};
type Peaton = {x: number; y: number; dx: number; dy: number; amp: number; v: number; fase: number; t?: Tramo; u?: number; lo?: number; hi?: number;
  ropa?: THREE.Color; piel?: THREE.Color; zPuente?: number};

/** Lo que queda de la luz de un móvil a la sombra de un edificio: sin sol directo, la del cielo (azulada). */
const TINTE_SOMBRA = new THREE.Color(0.5, 0.55, 0.68);
const BLANCO = new THREE.Color(1, 1, 1);
const MAX = {coches: 9000, taxis: 2500, buses: 260, farolas: 7000, peatones: 7000, traviesas: 60000, carriles: 24000, pretiles: 24000,
  barcos: 220, halos: 48000, sombras: 12000, haces: 9000, sombrillas: 4000, semaforos: 3000};

class Vida {
  marco: Marco | null = null;
  /** Matriz de vista y proyección de MapLibre del fotograma (Mercator): de ella sale la posición de la cámara. */
  matriz = new THREE.Matrix4();
  private matrizInv = new THREE.Matrix4();
  // Uniformes compartidos (antes que las mallas: sus materiales los usan al crearse).
  private uZona = {value: new THREE.Vector4(0, 0, 1e5, 1)};
  private uRuido = {value: new THREE.Vector2()};
  private uNoche = {value: 0};
  private map: MapLibre | null = null;
  private capas: CapaVida[] = [];
  private zona: [number, number, number, number] | null = null; // x0, y0, x1, y1 (m locales)
  private sucio = true;
  private ultimo = 0;
  private espera: ReturnType<typeof setTimeout> | null = null;
  private quitarEventos: (() => void) | null = null;
  private tiempo = 0;
  private tiempoPuesto = NaN;
  private camPuesta: [number, number, number] = [0, 0, -1e9];
  /** Lo de este replantado. */
  private tramos: Tramo[] = [];
  private moviles: Movil[] = [];
  private barcos: Barco[] = [];
  private peatones: Peaton[] = [];
  // Mallas
  private sueloMalla = new THREE.Mesh(new THREE.BufferGeometry(), this.matSuelo());
  private aguaMalla = new THREE.Mesh(new THREE.BufferGeometry(), this.matAgua());
  private calzadaMalla = new THREE.Mesh(new THREE.BufferGeometry(), this.matCalzada());
  private lambert = () => new THREE.MeshLambertMaterial({color: '#FFFFFF', vertexColors: true});
  /**
   * Los vehículos llevan un alfa por instancia (aAlfa) que se aplica por tramas (Bayer 4×4, como el relevo de los
   * edificios): donde un nudo no cuadra, el coche aparece o se va fundiéndose, sin cambiar de tamaño.
   */
  private lambertFundido = () => {
    const m = this.lambert();
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAlfa;\nvarying float vAlfa;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlfa = aAlfa;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vAlfa;
float bayerV(vec2 p) {
  ivec2 i = ivec2(mod(floor(p), 4.0));
  const float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  return (m[i.x + i.y * 4] + 0.5) / 16.0;
}`).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vAlfa < 0.999 && bayerV(gl_FragCoord.xy) > vAlfa) discard;');
    };
    m.customProgramCacheKey = () => 'ee-vida-fundido-v1';
    return m;
  };
  /** Malla instanciada de vehículos con su alfa por instancia (la geometría, propia: el atributo va en ella). */
  private vehiculos = (g: THREE.BufferGeometry, n: number) => {
    const geo = g.clone();
    geo.setAttribute('aAlfa', new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1), 1));
    return new THREE.InstancedMesh(geo, this.lambertFundido(), n);
  };
  /** Color por instancia desde el principio (blanco: el de la pieza), para poder sombrearla sin recompilar. */
  private conColor(m: THREE.InstancedMesh) {
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3).fill(1), 3);
    return m;
  }
  private coches = this.vehiculos(P.geoCoche(), MAX.coches);
  private taxis = this.vehiculos(P.geoTaxi(), MAX.taxis);
  private buses = this.conColor(new THREE.InstancedMesh(P.geoAutobus('urbano'), this.lambert(), MAX.buses));
  // De lejos (más de ~320 m de la cámara), las mismas piezas en pocas cajas.
  private cochesLejos = this.vehiculos(P.geoCocheLejos(), MAX.coches);
  private taxisLejos = this.vehiculos(P.geoCocheLejos(), MAX.taxis);
  private postes = new THREE.InstancedMesh(P.geoSemaforo(), this.lambert(), MAX.semaforos);
  /** El foco encendido de cada semáforo (rojo, ámbar o verde según la fase del cruce). */
  private focos = new THREE.InstancedMesh(P.geoFoco(), new THREE.MeshBasicMaterial({color: '#FFFFFF', toneMapped: false}), MAX.semaforos);
  private busesLejos = this.conColor(new THREE.InstancedMesh(P.geoAutobusLejos(), this.lambert(), MAX.buses));
  private farolas = new THREE.InstancedMesh(P.geoFarola(false), this.lambert(), MAX.farolas);
  /** Farolas a más de FAROLA_LEJOS m de la cámara, con su geometría lejana (repartirFarolas). */
  private farolasLejos = new THREE.InstancedMesh(P.geoFarolaLejos(false), this.farolas.material, MAX.farolas);
  /** Matrices de todas las farolas plantadas y la cámara con que se repartieron entre cerca y lejos. */
  private farolasM = new Float32Array(0);
  private farolasCam: number[] | null = null;
  private luminarias = new THREE.InstancedMesh(P.geoLuminaria(), new THREE.MeshBasicMaterial({color: '#B9B6AE', vertexColors: true}), MAX.farolas);
  private cuerpos = new THREE.InstancedMesh(P.geoPeaton(), this.lambert(), MAX.peatones);
  private cabezas = new THREE.InstancedMesh(P.geoCabeza(), this.lambert(), MAX.peatones);
  private traviesas = new THREE.InstancedMesh(P.geoTraviesa(), this.lambert(), MAX.traviesas);
  private carriles = new THREE.InstancedMesh(P.geoCarril(), this.lambert(), MAX.carriles);
  private pretiles = new THREE.InstancedMesh(P.geoPretil(), this.lambert(), MAX.pretiles);
  private sombrillas = new THREE.InstancedMesh(P.geoSombrilla(), this.lambert(), MAX.sombrillas);
  private mouches = new THREE.InstancedMesh(P.geoBateauMouche(), this.lambert(), MAX.barcos);
  private peniches = new THREE.InstancedMesh(P.geoPeniche(), this.lambert(), MAX.barcos);
  private lanchas = new THREE.InstancedMesh(P.geoLancha(), this.lambert(), MAX.barcos);
  private estelas: THREE.InstancedMesh;
  private sombras: THREE.InstancedMesh;
  private haces: THREE.InstancedMesh;
  private halos: THREE.Points;
  private halosPos = new Float32Array(MAX.halos * 3);
  private halosCol = new Float32Array(MAX.halos * 3);
  private halosTam = new Float32Array(MAX.halos);
  private nHalosFijos = 0;
  private sol = new THREE.DirectionalLight('#FFF1DC', 2.1);
  private cielo = new THREE.HemisphereLight('#EEF3FF', '#6B604F', 1.3);
  private grupoVida = new THREE.Group();
  private alturas: THREE.DataTexture | null = null;
  /**
   * Alturas de todos los edificios de la zona (m, una celda de ~3 m), para la sombra de los edificios sobre coches,
   * autobuses y peatones: si al ir hacia el sol algún edificio pasa por encima del rayo, el móvil va en sombra (como las
   * copas de los árboles, src/arboles3d.ts). Las mallas de la vida no reciben el mapa de sombras de la capa de los
   * edificios (otra escena); este trazado sobre la rejilla cuesta unas decenas de lecturas por móvil.
   */
  private sombraEdif: {h: Uint8Array; x0: number; y0: number; esc: number; n: number} | null = null;
  private paris = false;
  private nuevaYork = false;
  private versionTerreno = -1;
  /** Alturas del relieve en la zona plantada (todo a 0 sin relieve 3D). */
  private terreno = new RejillaTerreno(null, {ox: 0, oy: 0, s: 1}, 0, 0, 1, 1, 1);
  /** Puentes en volumen (src/ciudad-puentes.ts) y el puente de cada tramo que va por uno. */
  private puentes: Puente[] = [];
  private puenteDe = new Map<Tramo, {p: Puente; s0: number; mismo: boolean}>();
  /** Altura del tablero en (x, y) metros locales si hay un puente debajo (null si no). */
  private sobrePuente: (x: number, y: number) => number | null = () => null;
  /** Carriles y semáforos del tráfico (src/ciudad-trafico.ts). */
  private plan: {carriles: Carril[]; semaforos: Semaforo[]} = {carriles: [], semaforos: []};
  private izquierda = false;

  constructor() {
    const sombra = lienzo(64, (g) => {
      const gr = g.createRadialGradient(32, 32, 6, 32, 32, 32);
      gr.addColorStop(0, 'rgba(0,0,0,0.75)');
      gr.addColorStop(0.6, 'rgba(0,0,0,0.45)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    });
    this.sombras = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({map: sombra, color: '#241D16', transparent: true, opacity: 0.6, depthWrite: false}), MAX.sombras);
    this.sombras.renderOrder = -2;
    const estela = lienzo(128, (g) => {
      // V de espuma que se abre detrás del barco (el barco en lo alto del lienzo).
      for (let i = 0; i < 160; i++) {
        const t = i / 160;
        const y = 4 + t * 120;
        const a = 0.55 * (1 - t);
        for (const s of [-1, 1]) {
          g.fillStyle = `rgba(255,255,255,${a * 0.5})`;
          g.beginPath();
          g.arc(64 + s * (4 + t * 50), y, 1.5 + t * 3, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = `rgba(255,255,255,${a * 0.35})`;
        g.fillRect(58 - t * 4, y, 12 + t * 8, 1.2);
      }
    });
    this.estelas = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({map: estela, transparent: true, depthWrite: false, opacity: 0.85}), MAX.barcos);
    this.estelas.renderOrder = -1;
    const haz = lienzo(64, (g) => {
      const gr = g.createRadialGradient(32, 6, 2, 32, 20, 40);
      gr.addColorStop(0, 'rgba(255,240,210,0.9)');
      gr.addColorStop(0.5, 'rgba(255,230,190,0.35)');
      gr.addColorStop(1, 'rgba(255,220,170,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    });
    this.haces = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({map: haz, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55}), MAX.haces);
    const gh = new THREE.BufferGeometry();
    gh.setAttribute('position', new THREE.BufferAttribute(this.halosPos, 3));
    gh.setAttribute('aColor', new THREE.BufferAttribute(this.halosCol, 3));
    gh.setAttribute('aTam', new THREE.BufferAttribute(this.halosTam, 1));
    this.halos = new THREE.Points(gh, new THREE.ShaderMaterial({vertexShader: VERT_HALO, fragmentShader: FRAG_HALO,
      uniforms: {uAlto: {value: 540}}, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}));
    for (const m of [this.coches, this.taxis, this.buses, this.cochesLejos, this.taxisLejos, this.busesLejos, this.farolas, this.farolasLejos, this.luminarias, this.cuerpos, this.cabezas,
      this.traviesas, this.carriles, this.pretiles, this.sombrillas, this.mouches, this.peniches, this.lanchas, this.estelas, this.sombras, this.haces,
      this.postes, this.focos]) {
      m.count = 0;
      m.frustumCulled = false;
      this.grupoVida.add(m);
    }
    this.halos.frustumCulled = false;
    this.grupoVida.add(this.halos);
    for (const m of [this.sueloMalla, this.aguaMalla, this.calzadaMalla]) m.frustumCulled = false;
    const az = (solCiudad.azimut * Math.PI) / 180;
    const el = (solCiudad.elevacion * Math.PI) / 180;
    this.sol.position.set(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
    this.grupoVida.add(this.sol, this.sol.target, this.cielo);
    this.reconfigurar();
  }

  // ── Materiales ──
  private matSuelo() {
    return new THREE.ShaderMaterial({vertexShader: VERT_PLANO, fragmentShader: FRAG_SUELO, side: THREE.DoubleSide, transparent: true, depthTest: false,
      depthWrite: false, uniforms: {uCol: {value: Array.from({length: 13}, () => new THREE.Color())}, uJardin: {value: new THREE.Color()},
        uNoche: this.uNoche, uZona: this.uZona, uRuido: this.uRuido, uOpacidad: {value: 1}}});
  }
  private matAgua() {
    return new THREE.ShaderMaterial({vertexShader: VERT_PLANO, fragmentShader: FRAG_AGUA, side: THREE.DoubleSide, transparent: true, depthTest: false,
      depthWrite: false, uniforms: {uAlturas: {value: null}, uRaster: {value: new THREE.Vector4(0, 0, 1, 1)}, uCam: {value: new THREE.Vector3()},
        uT: {value: 0}, uSol: {value: new THREE.Vector3()}, uCieloH: {value: new THREE.Color()}, uCieloZ: {value: new THREE.Color()},
        uFondo: {value: new THREE.Color()}, uFachadaA: {value: new THREE.Color()}, uFachadaB: {value: new THREE.Color()},
        uNoche: this.uNoche, uZona: this.uZona, uRuido: this.uRuido, uOpacidad: {value: 1}}});
  }
  private matCalzada() {
    return new THREE.ShaderMaterial({vertexShader: VERT_CALZADA, fragmentShader: FRAG_CALZADA, side: THREE.DoubleSide, transparent: true, depthTest: false,
      depthWrite: false, uniforms: {uAsfalto: {value: Array.from({length: 8}, () => new THREE.Color())}, uPintura: {value: new THREE.Color('#F4F2EC')},
        uNoche: this.uNoche, uMarcas: {value: 1}, uMano: {value: 1}, uZona: this.uZona, uRuido: this.uRuido, uOpacidad: {value: 1}}});
  }

  reconfigurar() {
    const noche = config.noche;
    this.uNoche.value = noche ? 1 : 0;
    this.paris = config.aspecto === 'paris';
    this.farolas.geometry = P.geoFarola(this.paris);
    this.farolasLejos.geometry = P.geoFarolaLejos(this.paris);
    this.sol.intensity = noche ? 0.18 : 2.1;
    this.cielo.intensity = noche ? 0.3 : 1.3;
    this.cielo.color.set(noche ? '#3A4870' : '#EEF3FF');
    // Suelo: la tierra de ciudad de src/ciudad3d.ts (paletaCiudad) con los tonos de cada uso.
    const tierra = config.tierra && /^#[0-9a-f]{6}$/i.test(config.tierra) ? config.tierra : '#F5E2D1';
    const base = mezcla(tierra, '#D6D2C8', 0.66);
    const s = this.sueloMalla.material as THREE.ShaderMaterial;
    const cols = [mezcla(base, '#CBCBBE', 0.3), base, mezcla(base, '#D2CFCA', 0.35), mezcla(base, '#C4C3C0', 0.5), '#AABD90', '#7F9A62',
      '#CFCB9C', '#E6D7B4', mezcla(base, '#EEE9E0', 0.55), '#A9BD98', mezcla(base, '#E3DCCF', 0.3), '#A8BE8C', '#A3C287'];
    const noct = (c: string) => hex(c).multiplyScalar(noche ? 0.32 : 1);
    (s.uniforms.uCol.value as THREE.Color[]).forEach((c, i) => c.copy(noct(cols[i])));
    (s.uniforms.uJardin.value as THREE.Color).copy(noct('#AFBC92'));
    // Asfalto por clase (service, minor, busway, tertiary, secondary, primary, trunk, motorway): gris medio, más oscuro
    // cuanto más importante; de noche, casi negro (la luz la ponen las farolas).
    const c = this.calzadaMalla.material as THREE.ShaderMaterial;
    const asf = noche ? ['#2A2824', '#272521', '#25231F', '#25231F', '#23211E', '#22201D', '#211F1C', '#201E1B']
      : ['#B3ADA4', '#A8A39B', '#9E9A93', '#A19C94', '#99958E', '#939089', '#8E8B85', '#8A8782'];
    (c.uniforms.uAsfalto.value as THREE.Color[]).forEach((x, i) => x.set(asf[i]));
    // Agua: fondo verdoso del atlas, cielo pálido de día, azul noche de noche.
    const agua = config.agua && /^#[0-9a-f]{6}$/i.test(config.agua) ? config.agua : '#C6D1CB';
    const a = this.aguaMalla.material as THREE.ShaderMaterial;
    a.uniforms.uFondo.value.set(noche ? '#0A1320' : mezcla(agua, '#4C7A86', 0.55));
    a.uniforms.uCieloH.value.set(noche ? '#25334D' : '#E6EDEE');
    a.uniforms.uCieloZ.value.set(noche ? '#070B14' : '#A2C0D3');
    const fach = this.paris ? ['#D8CDB8', '#EFE7D8'] : config.aspecto === 'mediterranea' ? ['#D9B795', '#EBDDC4'] : ['#BFB5A8', '#E3DDD3'];
    a.uniforms.uFachadaA.value.set(fach[0]);
    a.uniforms.uFachadaB.value.set(fach[1]);
    const az = (solCiudad.azimut * Math.PI) / 180;
    const el = (solCiudad.elevacion * Math.PI) / 180;
    this.sol.position.set(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
    a.uniforms.uSol.value.set(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
    (this.luminarias.material as THREE.MeshBasicMaterial).color.set(noche ? '#FFE2B0' : '#A9A79F');
    (this.sombras.material as THREE.MeshBasicMaterial).opacity = noche ? 0.3 : 0.6;
    this.haces.visible = noche;
    this.sucio = true;
    this.map?.triggerRepaint();
  }

  // ── Capas en el mapa ──
  fijar(map: MapLibre, t: number) {
    this.map = map;
    this.tiempo = Number.isFinite(t) ? t : 0;
    if (this.tiempo !== this.tiempoPuesto) map.triggerRepaint();
    if (this.capas.length && this.capas.every((c) => map.getLayer(c.id))) return;
    // MapLibre, al sobreampliar las teselas pasado su zoom máximo, solo conserva las capas de origen que usa alguna capa
    // del estilo: sin una capa sobre `poi` (invisible), los cafés y las tiendas desaparecían a partir de z15.
    const idPoi = `${PREFIJO_CIUDAD}vida-poi`;
    if (!map.getLayer(idPoi)) {
      map.addLayer({id: idPoi, type: 'circle', source: FUENTE_CIUDAD, 'source-layer': 'poi', minzoom: 14,
        paint: {'circle-radius': 0.5, 'circle-opacity': 0, 'circle-stroke-width': 0}});
    }
    const lista = map.getStyle().layers;
    const ids = lista.map((l) => l.id);
    const despues = (de: string[]) => {
      for (const d of de) {
        const i = ids.indexOf(d);
        if (i >= 0) return ids[i + 1];
      }
      return undefined;
    };
    const ultimaCiudad = () => {
      let i = ids.length - 1;
      while (i >= 0 && !ids[i].startsWith(PREFIJO_CIUDAD)) i--;
      return i >= 0 ? ids[i + 1] : undefined;
    };
    if (!this.capas.length) {
      this.capas = (['suelo', 'agua', 'calzada', 'vida'] as const).map((n) => new CapaVida(`${PREFIJO_CIUDAD}vida-${n}`, this, n));
    }
    const [suelo, agua, calzada, vida] = this.capas;
    const poner = (c: CapaVida, antes: string | undefined) => {
      if (map.getLayer(c.id)) return;
      const ok = antes !== undefined && map.getLayer(antes) !== undefined;
      map.addLayer(c, ok ? antes : undefined);
      ids.splice(ok ? ids.indexOf(antes!) : ids.length, 0, c.id);
    };
    poner(suelo, ids.includes(`${PREFIJO_CIUDAD}verde-borde`) ? `${PREFIJO_CIUDAD}verde-borde` : `${PREFIJO_CIUDAD}agua`);
    poner(agua, ids.includes(`${PREFIJO_CIUDAD}muelle-sombra`) ? `${PREFIJO_CIUDAD}muelle-sombra` : despues([`${PREFIJO_CIUDAD}agua-ondas`, `${PREFIJO_CIUDAD}agua`]));
    poner(calzada, despues([`${PREFIJO_CIUDAD}marcas`, `${PREFIJO_CIUDAD}sendas`, `${PREFIJO_CIUDAD}calles`]));
    poner(vida, ultimaCiudad());
  }
  alAñadir(map: MapLibre) {
    this.map = map;
    if (this.quitarEventos) return;
    const alCargar = (e: {sourceId?: string; tile?: unknown}) => {
      if (e.sourceId === FUENTE_CIUDAD && e.tile) this.sucio = true;
    };
    map.on('sourcedata', alCargar);
    this.quitarEventos = () => map.off('sourcedata', alCargar);
    this.sucio = true;
  }
  alQuitar(c: CapaVida) {
    if (this.capas.some((x) => x !== c && this.map?.getLayer(x.id))) return;
    this.quitarEventos?.();
    this.quitarEventos = null;
    if (this.espera) clearTimeout(this.espera);
    this.espera = null;
    // Una plantación a medias se abandona: al volver, se replanta entera.
    this.planta = null;
    this.sucio = true;
  }

  /** Pone en `raiz` lo que dibuja cada capa este fotograma (replanta si toca). Falso: nada que dibujar. */
  preparar(nombre: 'suelo' | 'agua' | 'calzada' | 'vida', raiz: THREE.Group) {
    const map = this.map!;
    const z = map.getZoom();
    if (z < Z.barcos - 0.2) return false;
    if (!this.marco || this.oculta) return false;
    const k = this.marco.s;
    if (nombre === 'suelo') {
      if (z < Z.suelo) return false;
      raiz.scale.set(k, -k, k);
      if (raiz.children[0] !== this.sueloMalla) raiz.add(this.sueloMalla);
      (this.sueloMalla.material as THREE.ShaderMaterial).uniforms.uOpacidad.value = suave(Z.suelo, Z.suelo + 0.7, z);
      return true;
    }
    if (nombre === 'agua') {
      if (z < Z.suelo) return false;
      raiz.scale.set(k, -k, k);
      if (raiz.children[0] !== this.aguaMalla) raiz.add(this.aguaMalla);
      const u = (this.aguaMalla.material as THREE.ShaderMaterial).uniforms;
      u.uOpacidad.value = suave(Z.suelo, Z.suelo + 0.7, z);
      u.uT.value = this.tiempo;
      u.uCam.value.fromArray(this.camaraLocal());
      return true;
    }
    if (nombre === 'calzada') {
      if (z < Z.calzada) return false;
      raiz.scale.set(k, -k, k);
      if (raiz.children[0] !== this.calzadaMalla) raiz.add(this.calzadaMalla);
      const u = (this.calzadaMalla.material as THREE.ShaderMaterial).uniforms;
      u.uOpacidad.value = suave(Z.calzada, Z.calzada + 0.6, z);
      u.uMarcas.value = suave(Z.marcas, Z.marcas + 0.6, z);
      u.uMano.value = this.izquierda ? -1 : 1;
      return true;
    }
    // Vida: brota como los edificios (escala vertical) al pasar su zoom.
    const crecer = Math.min(1, Math.max(0.02, (z - Z.trafico) / 0.6));
    raiz.scale.set(k, -k, k * crecer);
    if (raiz.children[0] !== this.grupoVida) raiz.add(this.grupoVida);
    (this.halos.material as THREE.ShaderMaterial).uniforms.uAlto.value = map.getCanvas().height / 2;
    return true;
  }

  /**
   * Prueba del tráfico (banco): posiciones de todos los coches en marcha en t y en t + dt. Cuenta los que no tienen un
   * coche cerca en el instante anterior (saltos: apariciones de golpe), los fundidos y los coches con otro a menos de
   * 1,6 m en un mismo instante (choques o solapes).
   */
  pruebaTrafico(t: number, dt: number) {
    const p = [0, 0, 0, 0];
    const tomar = (tt: number) => {
      const l: number[][] = [];
      for (const c of this.plan.carriles) {
        cochesDe(c, tt, p, (x, y, _dx, _dy, _j, a, cruce) => l.push([x, y, a, cruce ? 1 : 0, c.semaforo ? 1 : 0, c.desaparece || c.aparece ? 1 : 0]));
      }
      return l;
    };
    const A = tomar(t), B = tomar(t + dt);
    const rej = new Map<number, number[][]>();
    const k = (x: number, y: number) => Math.floor(x / 10) * 100003 + Math.floor(y / 10);
    for (const a of A) {
      const kk = k(a[0], a[1]);
      if (!rej.has(kk)) rej.set(kk, []);
      rej.get(kk)!.push(a);
    }
    let quien: number[] | null = null;
    const cerca = (x: number, y: number, r: number, excluir?: number[]) => {
      let mejor = Infinity;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        for (const a of rej.get(Math.floor(x / 10 + i) * 100003 + Math.floor(y / 10) + j) ?? []) {
          if (a === excluir) continue;
          const d = Math.hypot(a[0] - x, a[1] - y);
          if (d < mejor) [mejor, quien] = [d, a];
        }
      }
      return mejor <= r;
    };
    const tipos: Record<string, number> = {};
    let saltos = 0, fundidos = 0, solapes = 0;
    const detalle: string[] = [];
    for (const b of B) {
      if (b[2] < 0.98) fundidos++;
      else if (!cerca(b[0], b[1], 34 * dt + 0.6)) {
        saltos++;
        if (detalle.length < 4) detalle.push(b.map((v) => +v.toFixed(2)).join(','));
      }
    }
    // Solape: dos coches con el centro a menos de 1,6 m (los de carriles vecinos van a 2,5 m o más).
    for (const a of A) {
      if (a[2] > 0.98 && cerca(a[0], a[1], 1.6, a)) {
        solapes++;
        const b = quien as unknown as number[];
        const k = `${a[3] + b[3]}cruce-${a[4] + b[4]}sem-${a[5] + b[5]}fund`;
        tipos[k] = (tipos[k] ?? 0) + 1;
      }
    }
    return {coches: B.length, saltos, fundidos, solapes, tipos, detalle};
  }

  /** Cambia cuando cambia lo que pintan las capas planas (MapLibre repinta entonces las teselas del terreno). */
  revision = 1;
  private claveRevision = '';
  /** Lo común de cada fotograma: replantar si toca y poner lo que se mueve (desde el prerender de la capa del suelo). */
  comun() {
    const map = this.map;
    if (!map) return;
    const z = map.getZoom();
    if (z < Z.barcos - 0.2) return;
    this.revisar();
    // Mientras se planta por trozos, lo que se mueve se queda como estaba (lo nuevo aún no está entero).
    if (!this.planta) this.porFotograma(z);
    const clave = `${estadoVida.plantados}|${this.tiempo}|${config.noche}|${Math.round(Math.min(z, 15.6) * 40)}`;
    if (clave !== this.claveRevision) {
      this.claveRevision = clave;
      this.revision++;
    }
  }

  aguaRej: Rejilla | null = null;
  /** Banco: peatones que caen sobre el agua (y de dónde salen). */
  peatonesEnAgua() {
    const r: string[] = [];
    const p = [0, 0, 0, 0];
    for (const pe of this.peatones) {
      let [x, y] = [pe.x, pe.y];
      if (pe.t) {
        enTramo(pe.t, (pe.lo! + pe.hi!) / 2, pe.u!, p);
        [x, y] = [p[0], p[1]];
      }
      if (this.aguaRej?.dentro(x, y) && !this.sobrePuente(x, y)) {
        r.push(`${pe.t ? `tramo ${pe.t.cls}/${pe.t.sub} puente=${pe.t.puente} enMapa=${this.puenteDe.has(pe.t)}` : `punto amp=${pe.amp} v=${pe.v}`}`);
      }
    }
    return r.slice(0, 12).concat([`total ${r.length}`]);
  }

  /** Datos para depurar (banco de pruebas). */
  informe() {
    const u = (this.aguaMalla.material as THREE.ShaderMaterial).uniforms;
    const img = this.alturas?.image as {data: Uint8Array} | undefined;
    let maxR = 0, n = 0;
    if (img) for (let i = 0; i < img.data.length; i += 4) if (img.data[i] > 0) {
      n++;
      maxR = Math.max(maxR, img.data[i]);
    }
    return {cam: this.camaraLocal(), marco: this.marco, raster: u.uRaster.value.toArray(), maxR, pixeles: n, zona: this.zona,
      matriz: this.matriz.elements.slice()};
  }

  /** Posición de la cámara en metros locales (para el reflejo del agua y el nivel de detalle). */
  private camaraLocal(): [number, number, number] {
    // El ojo es el punto que la matriz de vista y proyección lleva a w = 0: C = M⁻¹ · (0, 0, 1, 0).
    const o = this.marco;
    if (!o) return [0, 0, 1000];
    const c = new THREE.Vector4(0, 0, 1, 0).applyMatrix4(this.matrizInv.copy(this.matriz).invert());
    if (Math.abs(c.w) < 1e-12) return [0, 0, 1000];
    const [x, y, z] = [c.x / c.w, c.y / c.w, c.z / c.w];
    const [lx, ly] = local(o, x, y);
    return [lx, ly, Math.abs(z / o.s)];
  }

  /** ¿Hay que replantar? Al llegar teselas o si la cámara sale de la zona plantada (como los árboles). */
  private revisar() {
    const map = this.map!;
    if (this.planta) {
      this.seguirPlantando();
      return;
    }
    const c = map.getCenter();
    if (this.zona && this.marco) {
      const [cx, cy] = local(this.marco, ...merc(c.lng, c.lat));
      const vz = this.zonaVisible(cx, cy);
      const z = this.zona;
      if (vz[0] < z[0] - 1 || vz[1] < z[1] - 1 || vz[2] > z[2] + 1 || vz[3] > z[3] + 1) this.sucio = true;
    }
    // Llegan teselas del relieve 3D: todo vuelve a su suelo.
    const vt = versionTerreno(map);
    if (vt !== this.versionTerreno) {
      this.versionTerreno = vt;
      this.sucio = true;
    }
    if (!this.sucio) return;
    const ahora = performance.now();
    if (!map.isSourceLoaded(FUENTE_CIUDAD) && ahora - this.ultimo < 450) {
      this.espera ??= setTimeout(() => {
        this.espera = null;
        map.triggerRepaint();
      }, 470);
      return;
    }
    this.sucio = false;
    this.ultimo = ahora;
    this.plantar();
  }

  private zonaVisible(cx: number, cy: number): [number, number, number, number] {
    const map = this.map!;
    const o = this.marco!;
    const b = map.getBounds();
    const [x0, y0] = local(o, ...merc(b.getWest(), b.getSouth()));
    const [x1, y1] = local(o, ...merc(b.getEast(), b.getNorth()));
    return [Math.max(Math.min(x0, x1), cx - RADIO), Math.max(Math.min(y0, y1), cy - RADIO),
      Math.min(Math.max(x0, x1), cx + RADIO), Math.min(Math.max(y0, y1), cy + RADIO)];
  }

  // ── Replantado ──
  /**
   * Plantación por trozos (src/trozos.ts): cada fotograma sigue donde lo dejó el anterior hasta gastar su presupuesto
   * (~16 ms), en vez de parar la página ~1 s al entrar en una ciudad. Mientras dura, el mapa sigue «sucio» (MapLibre no
   * da 'idle' y el render de vídeo no graba ese fotograma; allí además el presupuesto es infinito: todo de una vez) y lo
   * que se mueve no se actualiza; la primera vez (o si cambia el marco) no se dibuja nada hasta que está todo.
   */
  private planta: Generator<void, void> | null = null;
  /** No dibujar las capas de la vida (la primera plantación, o un marco nuevo, aún a medias). */
  private oculta = false;
  private plantaMs = 0;
  private plantaT0 = 0;
  private plantaTrozos = 0;
  private plantaTrozoMax = 0;
  /** Por dónde va la plantación (para saber dónde cae el trozo más largo). */
  private plantaEtapa = '';
  private plantaTrozoMaxEn = '';
  private plantar() {
    this.planta = this.plantar2();
    this.plantaMs = this.plantaTrozos = this.plantaTrozoMax = 0;
    this.plantaEtapa = this.plantaTrozoMaxEn = '';
    this.plantaT0 = performance.now();
    if (!this.marco) this.oculta = true;
    this.seguirPlantando();
  }
  private seguirPlantando() {
    const map = this.map!;
    const a = performance.now();
    reloj.t0 = a;
    const desde = this.plantaEtapa;
    const r = this.planta!.next();
    const d = performance.now() - a;
    this.plantaMs += d;
    this.plantaTrozos++;
    if (d > this.plantaTrozoMax) [this.plantaTrozoMax, this.plantaTrozoMaxEn] = [d, `${desde || 'inicio'} → ${this.plantaEtapa}`];
    if (!r.done) {
      (map as unknown as {_sourcesDirty: boolean})._sourcesDirty = true;
      map.triggerRepaint();
      return;
    }
    this.planta = null;
    this.oculta = false;
    map.triggerRepaint();
    Object.assign(estadoVida, {plantados: estadoVida.plantados + 1, msPlantar: Math.round(this.plantaMs), trozos: this.plantaTrozos,
      msTrozoMax: Math.round(this.plantaTrozoMax), trozoMaxEn: this.plantaTrozoMaxEn, msPlantarReloj: Math.round(performance.now() - this.plantaT0), tramos: this.tramos.length,
      aparcados: this.moviles.filter((m) => m.v === 0).length, farolas: this.farolas.count, peatones: this.peatones.length,
      carriles: this.plan.carriles.length, semaforos: this.plan.semaforos.length,
      conFundido: this.plan.carriles.filter((c) => c.aparece || c.desaparece).length,
      conSemaforo: this.plan.carriles.filter((c) => c.semaforo).length,
      barcos: this.barcos.length, traviesas: this.traviesas.count, pretiles: this.pretiles.count,
      triSuelo: (this.sueloMalla.geometry.getAttribute('position')?.count ?? 0) / 3,
      triAgua: (this.aguaMalla.geometry.getAttribute('position')?.count ?? 0) / 3,
      triCalzada: (this.calzadaMalla.geometry.getAttribute('position')?.count ?? 0) / 3});
  }
  private *plantar2(): Generator<void, void> {
    const map = this.map!;
    const c = map.getCenter();
    if (!this.marco) this.marco = marcoEn(c.lng, c.lat);
    {
      const [cx, cy] = local(this.marco, ...merc(c.lng, c.lat));
      if (Math.abs(cx) > 8000 || Math.abs(cy) > 8000) {
        this.marco = marcoEn(c.lng, c.lat);
        this.oculta = true; // todo cambia de sitio: nada hasta tenerlo entero
      }
    }
    const o = this.marco;
    this.uRuido.value.set(o.ruido[0], o.ruido[1]);
    this.izquierda = porLaIzquierda(c.lng, c.lat);
    const kLat = Math.cos((c.lat * Math.PI) / 180) / Math.cos((40 * Math.PI) / 180);
    const [cx, cy] = local(o, ...merc(c.lng, c.lat));
    const vz = this.zonaVisible(cx, cy);
    const mx = (vz[2] - vz[0]) * 0.18, my = (vz[3] - vz[1]) * 0.18;
    const zona: [number, number, number, number] = [Math.max(vz[0] - mx, cx - RADIO), Math.max(vz[1] - my, cy - RADIO),
      Math.min(vz[2] + mx, cx + RADIO), Math.min(vz[3] + my, cy + RADIO)];
    this.zona = zona;
    const zx = (zona[0] + zona[2]) / 2, zy = (zona[1] + zona[3]) / 2;
    const zr = Math.max(zona[2] - zona[0], zona[3] - zona[1]) / 2;
    const enZona = (x: number, y: number, m = 0) => x >= zona[0] - m && x <= zona[2] + m && y >= zona[1] - m && y <= zona[3] + m;
    // Relieve 3D: rejilla de alturas de la zona (con su margen), leída una vez por replantado.
    {
      const mg = 400, lado = Math.max(zona[2] - zona[0], zona[3] - zona[1]) + 2 * mg;
      this.terreno = new RejillaTerreno(map, o, zona[0] - mg, zona[1] - mg, zona[2] + mg, zona[3] + mg, Math.max(8, lado / 200));
    }

    const tiempos: Record<string, number> = {};
    // Tiempo de trabajo (sin las esperas entre trozos).
    const activo = () => this.plantaMs + performance.now() - reloj.t0;
    let tt = activo();
    const marca = (k: string) => {
      const a = activo();
      tiempos[k] = Math.round(a - tt);
      tt = a;
      this.plantaEtapa = `tras ${k}`;
    };
    const teselas = yield* leerTeselasG(map);
    marca('leer');
    estadoVida.teselas = teselas.length;
    const finas = teselas.filter((t) => t.z >= 14);
    const finasOMax = finas.length ? finas : teselas.filter((t) => t.z >= 13);

    // Suelo: fondo (cuadrado grande alrededor de la zona) y polígonos de usos, cubiertas, parques y plazas.
    {
      const pos: number[] = [], cod: number[] = [];
      const R = Math.max(RADIO_FONDO, zr);
      pos.push(zx - R, zy - R, 0, zx + R, zy - R, 0, zx + R, zy + R, 0, zx - R, zy - R, 0, zx + R, zy + R, 0, zx - R, zy + R, 0);
      for (let i = 0; i < 6; i++) cod.push(0);
      const capasSuelo: Malla[] = [];
      for (const t of teselas) if (t.z >= 12) capasSuelo.push(...t.suelo);
      capasSuelo.sort((a, b) => ORDEN_SUELO[a.codigo] - ORDEN_SUELO[b.codigo]);
      for (const t of teselas) if (t.z >= 13) capasSuelo.push(...t.plazas);
      for (const m of capasSuelo) {
        for (let k = 0; k < m.i.length; k++) {
          const j = m.i[k];
          const [x, y] = local(o, m.v[j * 2], m.v[j * 2 + 1]);
          pos.push(x, y, 0);
          cod.push(m.codigo);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aCodigo', new THREE.Float32BufferAttribute(cod, 1));
      this.sueloMalla.geometry.dispose();
      this.sueloMalla.geometry = g;
    }

    marca('suelo');
    if (toca()) yield;
    // Agua: polígonos (las piscinas y estanques aparte: casi sin oleaje) y anillos para saber qué es agua.
    const aguaRej = new Rejilla(40);
    this.aguaRej = aguaRej;
    {
      const pos: number[] = [], cod: number[] = [];
      for (const t of teselas) {
        if (t.z < 12) continue;
        for (const a of t.agua) {
          const quieta = a.cls === 'swimming_pool' || a.cls === 'pond' ? 2 : 0;
          for (let k = 0; k < a.i.length; k++) {
            const j = a.i[k];
            const [x, y] = local(o, a.v[j * 2], a.v[j * 2 + 1]);
            pos.push(x, y, 0);
            cod.push(quieta);
          }
          if (t.z >= 14 || !finas.length) aguaRej.add(a.anillos.map((r) => anilloLocal(o, r)), a.cls);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aCodigo', new THREE.Float32BufferAttribute(cod, 1));
      this.aguaMalla.geometry.dispose();
      this.aguaMalla.geometry = g;
    }

    marca('aguas');
    if (toca()) yield;
    // Grafo de calles, calzada y lo que va por ella.
    if (toca()) yield;
    const tramos = (yield* grafo(finasOMax, o, kLat)).filter((t) => {
      const [x, y] = [t.x[0], t.y[0]], [x2, y2] = [t.x[t.x.length - 1], t.y[t.y.length - 1]];
      return enZona(x, y, 300) || enZona(x2, y2, 300);
    });
    this.tramos = tramos;
    if (toca()) yield;
    const sendasT = tramosDe(finasOMax, 'sendas', o);
    if (toca()) yield;
    const trenT = tramosDe(finasOMax, 'tren', o);
    marca('grafo');
    if (toca()) yield;
    yield* this.plantarPuentes([...tramos, ...sendasT, ...trenT], finasOMax, o, aguaRej);
    marca('puentes');
    yield* this.calzada(tramos);
    marca('calzada');
    if (toca()) yield;

    // Mapa de alturas de los edificios (reflejos en el agua) y luces de las farolas (sus reflejos de noche).
    const farolas = this.colocarFarolas(tramos, enZona);
    marca('farolas');
    if (toca()) yield;
    yield* this.mapaAlturas(teselas.filter((t) => t.z >= 13), zona, farolas);
    marca('alturas');
    if (toca()) yield;

    // Tráfico, aparcados, peatones, vías, muelles y barcos.
    yield* this.colocarTrafico(tramos, c.lng, c.lat, enZona);
    marca('trafico');
    if (toca()) yield;
    this.colocarVias(trenT, cx, cy);
    marca('vias');
    this.colocarPretiles(finasOMax, o, aguaRej, enZona);
    this.colocarBarcos(tramosDe(finasOMax, 'cauces', o), aguaRej, enZona);
    marca('agua');
    if (toca()) yield;
    yield* this.colocarPeatones(finasOMax, o, tramos, sendasT, cx, cy);
    marca('peatones');
    estadoVida.tiempos = tiempos;
    // La zona del sombreado del suelo, al final (hasta aquí, la del replantado anterior: con lo que aún se ve).
    this.uZona.value.set(zx, zy, zr, Math.min(700, zr * 0.25));
    this.tiempoPuesto = NaN;
  }

  /** Altura del suelo de una vía en el punto s de un tramo (x, y): el tablero si va por un puente, si no el terreno. */
  private alturaVia(t: Tramo, s: number, x: number, y: number) {
    const pi = this.puenteDe.get(t);
    if (pi) return alturaPuente(pi.p, pi.mismo ? pi.s0 + s : pi.s0 + t.L - s);
    return this.terreno.en(x, y);
  }

  /**
   * Puentes en volumen (src/ciudad-puentes.ts): se unen los tramos de puente de calles, sendas y vías, se levantan
   * tablero, pretiles y pilas, y se entregan a la capa de los edificios (que los pinta con su sol y su sombra) junto con
   * la altura del tablero para los edificios que van encima (las tiendas del Ponte Vecchio).
   */
  private *plantarPuentes(todos: Tramo[], teselas: Tesela[], o: Marco, agua: Rejilla): Generator<void, void> {
    this.puentes = [];
    this.puenteDe.clear();
    this.sobrePuente = () => null;
    const conPuente = todos.filter((t) => t.puente);
    const map = this.map!;
    if (!conPuente.length) {
      ponerPuentesCiudad(map, {geometria: new THREE.BufferGeometry(), marco: {ox: o.ox, oy: o.oy, s: o.s}, sobrePuente: () => null});
      return;
    }
    // Edificios cerca de los puentes (para ensanchar el tablero bajo los que van encima).
    let [bx0, by0, bx1, by1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const t of conPuente) {
      bx0 = Math.min(bx0, t.cx - t.rad); by0 = Math.min(by0, t.cy - t.rad); bx1 = Math.max(bx1, t.cx + t.rad); by1 = Math.max(by1, t.cy + t.rad);
    }
    const edificios: {x: number; y: number; r: number; h: number}[] = [];
    for (const te of teselas) {
      if (toca()) yield;
      for (const e of te.edificios) {
        const r0 = e.anillos[0];
        let [sx, sy, n] = [0, 0, 0];
        for (let k = 0; k < r0.length; k += 2) {
          const [x, y] = local(o, r0[k], r0[k + 1]);
          sx += x; sy += y; n++;
        }
        const [cx, cy] = [sx / n, sy / n];
        if (cx < bx0 - 30 || cx > bx1 + 30 || cy < by0 - 30 || cy > by1 + 30) continue;
        let r = 0;
        for (let k = 0; k < r0.length; k += 2) {
          const [x, y] = local(o, r0[k], r0[k + 1]);
          r = Math.max(r, Math.hypot(x - cx, y - cy));
        }
        edificios.push({x: cx, y: cy, r, h: e.h});
      }
    }
    const terreno = (x: number, y: number) => this.terreno.en(x, y);
    this.puentes = yield* unirPuentes(conPuente, {aspecto: config.aspecto, agua: (x, y) => agua.dentro(x, y), edificios, terreno});
    for (const p of this.puentes) for (const [t, i] of p.tramos) this.puenteDe.set(t, {p, ...i});
    const geometria = yield* geometriaPuentes(this.puentes, {agua: (x, y) => agua.dentro(x, y), terreno, noche: config.noche});
    // Rejilla de muestras de los tableros: ¿hay puente bajo un punto? (y a qué altura).
    const CEL = 12;
    const rej = new Map<number, [Puente, number][]>();
    for (const p of this.puentes) {
      for (let i = 0; i < p.x.length; i++) {
        const k = Math.floor(p.x[i] / CEL) * 100003 + Math.floor(p.y[i] / CEL);
        const l = rej.get(k);
        if (l) l.push([p, i]);
        else rej.set(k, [[p, i]]);
      }
    }
    const sobrePuente = (mx: number, my: number) => {
      const [x, y] = local(o, mx, my);
      let mejor: [Puente, number] | null = null, dm = Infinity;
      const [ci, cj] = [Math.floor(x / CEL), Math.floor(y / CEL)];
      for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) {
        for (const [p, i] of rej.get((ci + di) * 100003 + cj + dj) ?? []) {
          const d = Math.hypot(p.x[i] - x, p.y[i] - y);
          if (d < dm) [dm, mejor] = [d, [p, i]];
        }
      }
      if (!mejor) return null;
      const [p, i] = mejor;
      if (dm > p.ancho / 2 + 0.5 || i < 2 || i > p.x.length - 3) return null;
      return alturaPuente(p, p.s[i]);
    };
    ponerPuentesCiudad(map, {geometria, marco: {ox: o.ox, oy: o.oy, s: o.s}, sobrePuente});
    this.sobrePuente = (x, y) => sobrePuente(o.ox + x * o.s, o.oy - y * o.s);
    estadoVida.puentes = this.puentes.length;
    estadoVida.tiposPuente = this.puentes.map((p) => `${p.tipo}:${Math.round(p.L)}m:${Math.round(p.ancho)}${p.conEdificios ? 'E' : ''}`).join(' ');
    estadoVida.edificiosCercaPuentes = edificios.length;
  }

  /** Cinta de calzada por tramo (con inglete en los quiebros) y un disco en cada extremo (cruces y esquinas). */
  private *calzada(tramos: Tramo[]): Generator<void, void> {
    const orden = tramos.filter((t) => !t.puente).sort((a, b) => (RANGO[a.cls] ?? 0) - (RANGO[b.cls] ?? 0));
    const N = 10; // lados de los discos de los extremos
    let total = 0;
    for (const t of orden) total += (t.x.length - 1) * 6 + 2 * N * 3;
    const pos = new Float32Array(total * 3), uv = new Float32Array(total * 2), datos = new Float32Array(total * 4);
    const clase = new Float32Array(total * 4), carril = new Float32Array(total);
    let k = 0;
    let [d0, d1, d2, d3, c0, c1, c2, c3, lw] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const vert = (x: number, y: number, u: number, v: number) => {
      pos[k * 3] = x;
      pos[k * 3 + 1] = y;
      uv[k * 2] = u;
      uv[k * 2 + 1] = v;
      datos.set([d0, d1, d2, d3], k * 4);
      clase.set([c0, c1, c2, c3], k * 4);
      carril[k++] = lw;
    };
    for (const t of orden) {
      if (toca()) yield;
      const car = carrilesDe(t);
      [d0, d1, d2, d3] = [t.w, t.L, t.a0, t.a1];
      [c0, c1, c2, c3] = [RANGO[t.cls] ?? 1, t.sentido > 0 ? 1 : t.sentido < 0 ? -1 : 0, car.n, marcasDe(t.cls)];
      lw = car.lw;
      const n = t.x.length;
      for (let i = 0; i + 1 < n; i++) {
        const j = i + 1;
        const [ai, bi] = [t.w * t.mi[i], t.w * t.mi[j]];
        const [alx, aly, arx, ary] = [t.x[i] + t.nx[i] * ai, t.y[i] + t.ny[i] * ai, t.x[i] - t.nx[i] * ai, t.y[i] - t.ny[i] * ai];
        const [blx, bly, brx, bry] = [t.x[j] + t.nx[j] * bi, t.y[j] + t.ny[j] * bi, t.x[j] - t.nx[j] * bi, t.y[j] - t.ny[j] * bi];
        vert(arx, ary, -t.w, t.s[i]);
        vert(brx, bry, -t.w, t.s[j]);
        vert(blx, bly, t.w, t.s[j]);
        vert(arx, ary, -t.w, t.s[i]);
        vert(blx, bly, t.w, t.s[j]);
        vert(alx, aly, t.w, t.s[i]);
      }
      // Discos en los extremos: tapan la esquina redonda de la línea de MapLibre (v < 0: sin marcas).
      for (const j of [0, n - 1]) {
        for (let q = 0; q < N; q++) {
          const a1 = (q / N) * Math.PI * 2, a2 = ((q + 1) / N) * Math.PI * 2;
          vert(t.x[j], t.y[j], 0, -1);
          vert(t.x[j] + Math.cos(a1) * t.w, t.y[j] + Math.sin(a1) * t.w, t.w, -1);
          vert(t.x[j] + Math.cos(a2) * t.w, t.y[j] + Math.sin(a2) * t.w, t.w, -1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aDatos', new THREE.BufferAttribute(datos, 4));
    g.setAttribute('aClase', new THREE.BufferAttribute(clase, 4));
    g.setAttribute('aCarril', new THREE.BufferAttribute(carril, 1));
    this.calzadaMalla.geometry.dispose();
    this.calzadaMalla.geometry = g;
  }

  /** Farolas a intervalos en la acera, al tresbolillo en las calles principales (las mismas que pinta la calzada). */
  private colocarFarolas(tramos: Tramo[], enZona: (x: number, y: number, m?: number) => boolean) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
    const p = [0, 0, 0, 0];
    const luces: [number, number][] = [];
    let n = 0;
    let nh = 0;
    for (const t of tramos) {
      if (t.puente || t.cls === 'service' || t.cls === 'motorway') continue;
      const rango = RANGO[t.cls] ?? 1;
      const paso = rango >= 3 ? 30 : 36;
      for (let k = 0; ; k++) {
        const lv = t.a0 + 9 + k * paso;
        if (lv > t.L - t.a1 - 4 || n >= MAX.farolas) break;
        const lado = rango >= 3 ? (k % 2 === 0 ? 1 : -1) : 1;
        enTramo(t, lv, lado * (t.w + 0.6), p);
        if (!enZona(p[0], p[1])) continue;
        // La farola mira a la calzada: su brazo (+x) hacia el eje.
        const ang = Math.atan2(p[3], p[2]) + (lado > 0 ? -Math.PI / 2 : Math.PI / 2);
        q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), ang);
        const zs = this.terreno.en(p[0], p[1]);
        m.compose(v.set(p[0], p[1], zs), q, e);
        this.farolas.setMatrixAt(n, m);
        this.luminarias.setMatrixAt(n, m);
        const lx = p[0] + Math.cos(ang) * P.LUZ_FAROLA.x, ly = p[1] + Math.sin(ang) * P.LUZ_FAROLA.x;
        luces.push([lx, ly]);
        if (config.noche && nh < MAX.halos) {
          this.halosPos.set([lx, ly, zs + P.LUZ_FAROLA.z - 0.1], nh * 3);
          this.halosCol.set([1, 0.72, 0.38], nh * 3);
          this.halosTam[nh] = 3.2;
          nh++;
        }
        n++;
      }
    }
    for (const x of [this.farolas, this.luminarias]) {
      x.count = n;
      x.instanceMatrix.needsUpdate = true;
    }
    this.farolasM = new Float32Array(this.farolas.instanceMatrix.array.subarray(0, n * 16));
    this.farolasCam = null;
    this.farolasLejos.count = 0;
    this.nHalosFijos = nh;
    return luces;
  }

  /** Mapa de alturas (R: altura en m, G: tono, B: luz de farola) de la zona, para el agua. */
  private *mapaAlturas(teselas: Tesela[], zona: [number, number, number, number], luces: [number, number][]): Generator<void, void> {
    const o = this.marco!;
    const N = 1024;
    const [x0, y0] = [zona[0] - 300, zona[1] - 300];
    const lado = Math.max(zona[2] - zona[0], zona[3] - zona[1]) + 600;
    const esc = N / lado;
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const g = cv.getContext('2d', {willReadFrequently: true})!;
    // Primero, todos los edificios (la sombra sobre los móviles); luego, sobre el mismo lienzo, solo los reflejables.
    // El lienzo 2D acumula las órdenes y las rasteriza todas al leerlo (getImageData): cada 150 edificios se le obliga a
    // pintarlas leyendo un píxel, para que ese coste también se reparta por trozos.
    let nPintados = 0;
    const pintar = function* (lista: Edificio[], color: (e: Edificio) => string): Generator<void, void> {
      for (const e of lista) {
        if (++nPintados % 150 === 0) g.getImageData(0, 0, 1, 1);
        if (toca()) yield;
        g.fillStyle = color(e);
        g.beginPath();
        for (const r of e.anillos) {
          for (let k = 0; k < r.length; k += 2) {
            const [x, y] = local(o, r[k], r[k + 1]);
            const px = (x - x0) * esc, py = (y - y0) * esc;
            if (k === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
          }
          g.closePath();
        }
        g.fill('evenodd');
      }
    };
    g.fillStyle = '#000';
    g.fillRect(0, 0, N, N);
    yield* pintar(teselas.flatMap((t) => t.edificios).sort((a, b) => a.h - b.h), (e) => `rgb(${Math.min(255, Math.round(e.h))},0,0)`);
    if (toca()) yield;
    const todos = g.getImageData(0, 0, N, N).data;
    const hs = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) hs[i] = todos[i * 4];
    this.sombraEdif = {h: hs, x0, y0, esc, n: N};
    if (toca()) yield;
    g.fillStyle = '#000';
    g.fillRect(0, 0, N, N);
    // Solo cuentan los edificios que se pueden reflejar: a menos de ~160 m del agua (celdas de 80 m marcadas).
    const cerca = new Set<number>();
    const C = 80;
    for (const t of teselas) for (const a of t.agua) {
      if (toca()) yield;
      let [x0a, y0a, x1a, y1a] = [Infinity, Infinity, -Infinity, -Infinity];
      for (let k = 0; k < a.v.length; k += 2) {
        const [x, y] = local(o, a.v[k], a.v[k + 1]);
        [x0a, y0a, x1a, y1a] = [Math.min(x0a, x), Math.min(y0a, y), Math.max(x1a, x), Math.max(y1a, y)];
      }
      if (x1a - x0a > lado * 3) continue; // el mar que lo cubre todo: sin límite útil
      for (let i = Math.floor((x0a - 160) / C); i <= Math.floor((x1a + 160) / C); i++) {
        for (let j = Math.floor((y0a - 160) / C); j <= Math.floor((y1a + 160) / C); j++) cerca.add(i * 100003 + j);
      }
    }
    const orden = teselas.flatMap((t) => t.edificios).filter((e) => {
      const [x, y] = local(o, e.anillos[0][0], e.anillos[0][1]);
      return cerca.has(Math.floor(x / C) * 100003 + Math.floor(y / C));
    }).sort((a, b) => a.h - b.h);
    if (toca()) yield;
    yield* pintar(orden, (e) => `rgb(${Math.min(255, Math.round(e.h))},${Math.round(e.tono * 255)},0)`);
    if (toca()) yield;
    const datos = g.getImageData(0, 0, N, N);
    if (config.noche && luces.length) {
      const cl = document.createElement('canvas');
      cl.width = cl.height = N;
      const gl = cl.getContext('2d', {willReadFrequently: true})!;
      gl.globalCompositeOperation = 'lighter';
      const r = Math.max(2, 6 * esc);
      for (const [x, y] of luces) {
        const px = (x - x0) * esc, py = (y - y0) * esc;
        const gr = gl.createRadialGradient(px, py, 0, px, py, r);
        gr.addColorStop(0, 'rgba(255,255,255,1)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        gl.fillStyle = gr;
        gl.fillRect(px - r, py - r, r * 2, r * 2);
      }
      const l = gl.getImageData(0, 0, N, N).data;
      for (let i = 0; i < N * N; i++) datos.data[i * 4 + 2] = l[i * 4];
    }
    if (toca()) yield;
    // El lienzo va con y hacia abajo en filas; la textura se lee con (x, y) locales: v = (y − y0)/lado, fila = py.
    const tex = new THREE.DataTexture(new Uint8Array(datos.data.buffer.slice(0)), N, N, THREE.RGBAFormat);
    tex.flipY = false;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    this.alturas?.dispose();
    this.alturas = tex;
    const u = (this.aguaMalla.material as THREE.ShaderMaterial).uniforms;
    u.uAlturas.value = tex;
    u.uRaster.value.set(x0, y0, lado, 1 / lado);
  }

  /**
   * Tráfico (src/ciudad-trafico.ts): carriles emparejados de cruce en cruce, pelotones con semáforo y sin cambiar de
   * tamaño; aparcados en cordón donde la calle tiene sitio y autobuses parados en sus paradas.
   */
  private *colocarTrafico(tramos: Tramo[], lng: number, lat: number, enZona: (x: number, y: number, m?: number) => boolean): Generator<void, void> {
    this.moviles = [];
    this.plan = {carriles: [], semaforos: []};
    this.nuevaYork = enNuevaYork(lng, lat);
    const londres = enLondres(lng, lat);
    const mano = this.izquierda ? -1 : 1;
    const VEL: Record<string, number> = {motorway: 24, trunk: 17, primary: 11, secondary: 10, tertiary: 9, minor: 7, busway: 9, service: 4};
    this.buses.geometry = P.geoAutobus(londres ? 'dos-pisos' : 'urbano');
    if (!config.trafico) return;
    const conCoches = tramos.filter((t) => {
      const [mx, my] = [(t.x[0] + t.x[t.x.length - 1]) / 2, (t.y[0] + t.y[t.y.length - 1]) / 2];
      return enZona(mx, my, 400);
    });
    this.plan = yield* planificarTrafico(conCoches, {
      mano,
      rango: (t) => RANGO[t.cls] ?? 1,
      velocidad: (t) => (VEL[t.cls] ?? 8) * (0.88 + 0.24 * hash(Math.floor(t.semilla * 1e9), 3, 3)),
      carriles: (t) => {
        const car = carrilesDe(t);
        const l: [number, number][] = [];
        if (t.sentido !== 0) for (let i = 0; i < car.n; i++) l.push([(i - (car.n - 1) / 2) * car.lw, t.sentido]);
        else for (let i = 0; i < car.n; i++) l.push([-mano * car.lw * (i + 0.5), 1], [mano * car.lw * (i + 0.5), -1]);
        return l;
      },
    });
    // Postes de los semáforos (el foco encendido se pone en cada fotograma).
    {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), eje = new THREE.Vector3(0, 0, 1), uno = new THREE.Vector3(1, 1, 1);
      let n = 0;
      for (const sm of this.plan.semaforos) {
        if (n >= MAX.semaforos) break;
        q.setFromAxisAngle(eje, sm.ang);
        this.postes.setMatrixAt(n++, m.compose(new THREE.Vector3(sm.x, sm.y, this.terreno.en(sm.x, sm.y)), q, uno));
      }
      this.postes.count = n;
      this.postes.instanceMatrix.needsUpdate = true;
      (this.postes.material as THREE.MeshLambertMaterial).color.setScalar(config.noche ? 0.3 : 1);
    }
    // Aparcados en cordón, junto al bordillo, donde la calle tiene sitio (carrilesDe).
    for (const t of conCoches) {
      if (toca()) yield;
      if (t.puente) continue;
      const car = carrilesDe(t);
      if (!car.aparcar) continue;
      const lo = t.a0 > 0 ? t.a0 + 3.8 : 1.5, hi = t.L - (t.a1 > 0 ? t.a1 + 3.8 : 1.5);
      const sem = Math.floor(t.semilla * 1e9);
      for (const lado of [-1, 1]) {
        const u = lado * (t.w - 1.05);
        for (let s = lo + 1; s < hi - 3; s += 5.6) {
          const r = hash(sem, Math.round(s * 10) * lado, 7);
          if (r > 0.72) continue;
          const color = hex(P.COLORES_COCHE[Math.floor(hash(sem, Math.round(s * 10) * lado, 8) * P.COLORES_COCHE.length)]);
          const dir = t.sentido !== 0 ? t.sentido : lado * mano > 0 ? -1 : 1;
          this.moviles.push({t, u, dir, s0: s + 2.6, v: 0, lo: -1e9, hi: 1e9, tipo: this.nuevaYork && r < 0.08 ? 1 : 0, color});
        }
      }
    }
  }

  /** Vías de tren: traviesas cada 0,65 m y dos carriles por tramo (ancho internacional, 1,435 m). */
  private colocarVias(vias: Tramo[], cx: number, cy: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), e = new THREE.Vector3();
    const eje = new THREE.Vector3(0, 0, 1);
    let nt = 0, nc = 0;
    const R = 1600;
    const p = [0, 0, 0, 0];
    for (const t of vias) {
      const tranvia = t.sub === 'tram';
      for (let i = 0; i + 1 < t.x.length; i++) {
        const [ax, ay, bx, by] = [t.x[i], t.y[i], t.x[i + 1], t.y[i + 1]];
        if (Math.max(Math.abs(ax - cx), Math.abs(ay - cy)) > R && Math.max(Math.abs(bx - cx), Math.abs(by - cy)) > R) continue;
        const L = Math.hypot(bx - ax, by - ay);
        const ang = Math.atan2(by - ay, bx - ax) - Math.PI / 2;
        q.setFromAxisAngle(eje, ang);
        const zc = this.alturaVia(t, (t.s[i] + t.s[i + 1]) / 2, (ax + bx) / 2, (ay + by) / 2);
        for (const s of [-0.7175, 0.7175]) {
          if (nc >= MAX.carriles) break;
          const nx = -(by - ay) / L, ny = (bx - ax) / L;
          m.compose(v.set((ax + bx) / 2 + nx * s, (ay + by) / 2 + ny * s, zc + (tranvia ? -0.1 : 0)), q, e.set(1, L, 1));
          this.carriles.setMatrixAt(nc++, m);
        }
      }
      if (tranvia) continue;
      for (let s = 0.3; s < t.L && nt < MAX.traviesas; s += 0.65) {
        enTramo(t, s, 0, p);
        if (Math.max(Math.abs(p[0] - cx), Math.abs(p[1] - cy)) > R) continue;
        q.setFromAxisAngle(eje, Math.atan2(p[3], p[2]) - Math.PI / 2);
        m.compose(v.set(p[0], p[1], this.alturaVia(t, s, p[0], p[1])), q, e.set(1, 1, 1));
        this.traviesas.setMatrixAt(nt++, m);
      }
    }
    this.traviesas.count = nt;
    this.carriles.count = nc;
    this.traviesas.instanceMatrix.needsUpdate = true;
    this.carriles.instanceMatrix.needsUpdate = true;
    const col = config.noche ? 0.25 : 1;
    (this.traviesas.material as THREE.MeshLambertMaterial).color.setRGB(0.66 * col, 0.64 * col, 0.6 * col);
    (this.carriles.material as THREE.MeshLambertMaterial).color.setRGB(0.42 * col, 0.39 * col, 0.36 * col);
  }

  /** Pretil de piedra en las orillas de ríos, canales y dársenas (no en las juntas entre polígonos de agua). */
  private colocarPretiles(teselas: Tesela[], o: Marco, agua: Rejilla, enZona: (x: number, y: number, m?: number) => boolean) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), e = new THREE.Vector3();
    const eje = new THREE.Vector3(0, 0, 1);
    let n = 0;
    for (const t of teselas) {
      const nn = 2 ** t.z;
      const [bx0, by0, bx1, by1] = [t.x / nn, t.y / nn, (t.x + 1) / nn, (t.y + 1) / nn];
      for (const a of t.agua) {
        if (!['river', 'canal', 'dock'].includes(a.cls)) continue;
        for (const r of a.anillos) {
          for (let k = 0; k + 3 < r.length; k += 2) {
            const [mx0, my0, mx1, my1] = [r[k], r[k + 1], r[k + 2], r[k + 3]];
            // Lados en el borde de más de la tesela: no son orilla.
            const fuera = (x: number, y: number) => x < bx0 - 1e-9 || x > bx1 + 1e-9 || y < by0 - 1e-9 || y > by1 + 1e-9;
            if (fuera(mx0, my0) && fuera(mx1, my1)) continue;
            const [ax, ay] = local(o, mx0, my0), [bx, by] = local(o, mx1, my1);
            const L = Math.hypot(bx - ax, by - ay);
            if (L < 0.5 || !enZona(ax, ay)) continue;
            const nx = -(by - ay) / L, ny = (bx - ax) / L;
            const [cx, cy] = [(ax + bx) / 2, (ay + by) / 2];
            const iz = agua.dentro(cx + nx * 2.5, cy + ny * 2.5), de = agua.dentro(cx - nx * 2.5, cy - ny * 2.5);
            if (iz === de) continue; // agua a los dos lados (junta) o a ninguno
            const lado = iz ? -1 : 1; // hacia tierra
            if (n >= MAX.pretiles) break;
            q.setFromAxisAngle(eje, Math.atan2(by - ay, bx - ax) - Math.PI / 2);
            m.compose(v.set(cx + nx * 0.3 * lado, cy + ny * 0.3 * lado, this.terreno.en(cx, cy)), q, e.set(1, L + 0.3, 1));
            this.pretiles.setMatrixAt(n++, m);
          }
        }
      }
    }
    this.pretiles.count = n;
    this.pretiles.instanceMatrix.needsUpdate = true;
    (this.pretiles.material as THREE.MeshLambertMaterial).color.setScalar(config.noche ? 0.3 : 1);
  }

  /** Barcos por el cauce (waterway): bateaux-mouches en París, péniches en los ríos anchos, lanchas; y amarrados. */
  private colocarBarcos(cauces: Tramo[], agua: Rejilla, enZona: (x: number, y: number, m?: number) => boolean) {
    this.barcos = [];
    if (!config.trafico) return;
    const p = [0, 0, 0, 0];
    for (const t of cauces) {
      if (t.L < 60) continue;
      const sem = Math.floor(t.semilla * 1e9);
      // Ancho del cauce: a cada lado del eje, hasta salir del agua (cada 4 m, hasta 250 m).
      let ancho = 1e9;
      const medir = (s: number) => {
        enTramo(t, s, 0, p);
        let [i, d] = [0, 0];
        while (i < 250 && agua.dentro(p[0] - p[3] * (i + 4), p[1] + p[2] * (i + 4))) i += 4;
        while (d < 250 && agua.dentro(p[0] + p[3] * (d + 4), p[1] - p[2] * (d + 4))) d += 4;
        return [i, d];
      };
      const muestras = [0.25, 0.5, 0.75].map((f) => medir(t.L * f));
      for (const [i, d] of muestras) ancho = Math.min(ancho, i + d);
      if (ancho < 24) continue;
      const [mx, my] = [(t.x[0] + t.x[t.x.length - 1]) / 2, (t.y[0] + t.y[t.y.length - 1]) / 2];
      if (!enZona(mx, my, 600)) continue;
      const parisino = this.paris && ancho >= 50;
      // Gabarras solo en los grandes ríos navegables del norte (Sena, Rin, Támesis, Hudson…); en el resto, lanchas.
      const fluvial = ['paris', 'europa', 'norteamerica', 'asia'].includes(config.aspecto) && ancho >= 70;
      for (const dir of [1, -1]) {
        const n = Math.max(0, Math.round((t.L / (fluvial || parisino ? 420 : 900)) * (0.6 + hash(sem, dir, 1))));
        for (let k = 0; k < n; k++) {
          const r = hash(sem, dir * 31 + k, 2);
          const tipo: 0 | 1 | 2 = parisino ? (r < 0.5 ? 0 : r < 0.88 ? 1 : 2) : fluvial ? (r < 0.55 ? 1 : 2) : 2;
          const v = [3.6, 2.8, 5][tipo] * (0.85 + 0.3 * hash(sem, k, 3));
          this.barcos.push({t, u: -dir * (this.izquierda ? -1 : 1) * ancho * 0.18, dir, s0: ((k + hash(sem, k, 4) * 0.5) / Math.max(1, n)) * t.L,
            v: config.movimiento ? v : 0, lo: 10, hi: t.L - 10, tipo, amarrado: false});
        }
      }
      // Amarrados junto al muelle (péniches vivienda, como en los muelles del Sena).
      if (ancho >= 40 && (this.paris || fluvial)) {
        for (let s = 30; s < t.L - 30; s += 46) {
          const r = hash(sem, Math.round(s), 5);
          if (r > (this.paris ? 0.45 : 0.2)) continue;
          const lado = hash(sem, Math.round(s), 6) < 0.5 ? 1 : -1;
          const [i, d] = medir(s);
          const u = lado > 0 ? i - 4.5 : -(d - 4.5);
          if (Math.abs(u) < 10) continue;
          this.barcos.push({t, u, dir: 1, s0: s, v: 0, lo: -1e9, hi: 1e9, tipo: r < 0.1 && this.paris ? 0 : 1, amarrado: true});
        }
      }
    }
  }

  /** Peatones: en plazas (enlosado) y sendas, y en las aceras de las calles principales. */
  private *colocarPeatones(teselas: Tesela[], o: Marco, tramos: Tramo[], sendas: Tramo[], cx: number, cy: number): Generator<void, void> {
    this.peatones = [];
    // Modo rendimiento de la vista previa (src/fluidez.ts): sin peatones.
    if (!config.peatones || enRendimiento(this.map)) return;
    const R = 1000;
    const cerca = (x: number, y: number) => Math.max(Math.abs(x - cx), Math.abs(y - cy)) < R;
    for (const te of teselas) {
      if (toca()) yield;
      for (const pl of te.plazas) {
        // Puntos de una rejilla del mundo de 6 m dentro de cada triángulo de la plaza.
        for (let k = 0; k + 2 < pl.i.length; k += 3) {
          if (toca()) yield;
          const [a, b, c] = [pl.i[k], pl.i[k + 1], pl.i[k + 2]].map((j) => local(o, pl.v[j * 2], pl.v[j * 2 + 1]));
          if (!cerca(a[0], a[1])) continue;
          const x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]);
          const y0 = Math.min(a[1], b[1], c[1]), y1 = Math.max(a[1], b[1], c[1]);
          const [wx, wy] = [o.ruido[0], o.ruido[1]];
          for (let gx = Math.floor((x0 + wx) / 6); gx <= Math.ceil((x1 + wx) / 6); gx++) {
            for (let gy = Math.floor((y0 + wy) / 6); gy <= Math.ceil((y1 + wy) / 6); gy++) {
              if (hash(gx, gy, 41) > 0.22 || this.peatones.length >= MAX.peatones) continue;
              const x = gx * 6 - wx + hash(gx, gy, 42) * 6, y = gy * 6 - wy + hash(gx, gy, 43) * 6;
              if (!enTriangulo(x, y, a, b, c)) continue;
              const ang = hash(gx, gy, 44) * Math.PI * 2;
              const zPuente = this.sobrePuente(x, y) ?? undefined;
              // Un área peatonal que pisa el río (un puente sin su tablero aquí): nadie camina sobre el agua.
              if (zPuente === undefined && this.aguaRej?.dentro(x, y)) continue;
              this.peatones.push({x, y, dx: Math.cos(ang), dy: Math.sin(ang), amp: 3 + hash(gx, gy, 45) * 9, v: hash(gx, gy, 46) < 0.25 ? 0 : 1.2,
                fase: hash(gx, gy, 47) * 40, zPuente});
            }
          }
        }
      }
    }
    // Aceras: de las avenidas, a ~2 m del bordillo, en los dos sentidos; sendas de parques, más ralas.
    for (const [lista, paso, acera] of [[tramos, 14, true], [sendas, 26, false]] as [Tramo[], number, boolean][]) {
      for (const t of lista) {
        if (toca()) yield;
        if (acera && (RANGO[t.cls] ?? 0) < 3) continue;
        // Sendas que cruzan el agua sin ser puente (presas, pasarelas sin tablero en los datos): sin paseantes.
        if (!acera && !this.puenteDe.has(t) && this.aguaRej && [0, 0.5, 1].some((f) => {
          const i = Math.round(f * (t.x.length - 1));
          return this.aguaRej!.dentro(t.x[i], t.y[i]);
        })) continue;
        if (!cerca(t.x[0], t.y[0]) && !cerca(t.x[t.x.length - 1], t.y[t.y.length - 1])) continue;
        const sem = Math.floor(t.semilla * 1e9);
        const lo = t.a0 + 1, hi = t.L - t.a1 - 1;
        if (hi - lo < 10) continue;
        for (const lado of acera ? [-1, 1] : [0]) {
          const n = Math.floor((hi - lo) / paso);
          for (let k = 0; k < n && this.peatones.length < MAX.peatones; k++) {
            const r = hash(sem, k * 7 + lado, 50);
            // En un puente, la acera es la del tablero (entre la calzada y el pretil).
            const u = acera ? lado * (t.puente ? t.w + 0.8 + r * 0.6 : t.w + 1.6 + r * 1.6) : (r - 0.5) * 1.6;
            this.peatones.push({x: 0, y: 0, dx: 0, dy: 0, amp: 0, v: (hash(sem, k, 51) < 0.5 ? 1 : -1) * (1.1 + r * 0.4), fase: lo + ((k + r) / n) * (hi - lo),
              t, u, lo, hi});
          }
        }
      }
    }
    yield* this.colocarTerrazas(teselas, o, tramos, cerca);
    // Ropa y piel por persona (se ponen cada fotograma con su matriz: los lejanos no se dibujan y el índice cambia).
    this.peatones.forEach((pe, i) => {
      const r = hash(Math.round(pe.fase * 100), i, 60);
      pe.ropa = hex(P.COLORES_ROPA[Math.floor(r * P.COLORES_ROPA.length)]).multiplyScalar(config.noche ? 0.3 : 1);
      pe.piel = hex(P.COLORES_PIEL[Math.floor(hash(i, 3, 61) * P.COLORES_PIEL.length)]).multiplyScalar(config.noche ? 0.3 : 1);
    });
  }

  /**
   * Puntos de interés (capa poi): terrazas con sombrillas en la acera delante de cafés, bares y restaurantes, y corrillos
   * de gente delante de las tiendas y en las paradas de autobús. La acera es la de la calle más cercana (a menos de 30 m).
   */
  private *colocarTerrazas(teselas: Tesela[], o: Marco, tramos: Tramo[], cerca: (x: number, y: number) => boolean): Generator<void, void> {
    const CEL = 40;
    const rej = new Map<number, [Tramo, number][]>();
    for (const t of tramos) {
      if (t.puente || t.cls === 'motorway' || t.cls === 'trunk') continue;
      for (let i = 0; i + 1 < t.x.length; i++) {
        const k = Math.floor((t.x[i] + t.x[i + 1]) / 2 / CEL) * 100003 + Math.floor((t.y[i] + t.y[i + 1]) / 2 / CEL);
        const l = rej.get(k) ?? [];
        l.push([t, i]);
        rej.set(k, l);
      }
    }
    const TERRAZA = new Set(['cafe', 'restaurant', 'bar', 'fast_food', 'ice_cream', 'pub', 'biergarten']);
    const GENTE = new Set(['shop', 'bakery', 'bus', 'supermarket', 'convenience', 'museum', 'theatre', 'cinema', 'pharmacy']);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), e = new THREE.Vector3(1, 1, 1);
    const eje = new THREE.Vector3(0, 0, 1);
    const col = new THREE.Color();
    const p = [0, 0, 0, 0];
    let n = 0;
    for (const te of teselas) {
      if (toca()) yield;
      for (const poi of te.pois) {
        const terraza = TERRAZA.has(poi.cls);
        if (!terraza && !GENTE.has(poi.cls)) continue;
        const [x, y] = local(o, poi.x, poi.y);
        if (!cerca(x, y)) continue;
        // La calle más cercana: proyección sobre sus tramos de las celdas vecinas.
        let mejor: {t: Tramo; s: number; lado: number; d: number} | null = null;
        const [ci, cj] = [Math.floor(x / CEL), Math.floor(y / CEL)];
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
          for (const [t, i] of rej.get((ci + di) * 100003 + cj + dj) ?? []) {
            const [ax, ay, bx, by] = [t.x[i], t.y[i], t.x[i + 1], t.y[i + 1]];
            const [vx, vy] = [bx - ax, by - ay];
            const L2 = vx * vx + vy * vy || 1;
            const f = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L2));
            const d = Math.hypot(ax + vx * f - x, ay + vy * f - y) - t.w;
            if (d < 30 && (!mejor || d < mejor.d)) {
              mejor = {t, s: t.s[i] + f * Math.sqrt(L2), lado: (vx * (y - ay) - vy * (x - ax)) > 0 ? 1 : -1, d};
            }
          }
        }
        if (!mejor) continue;
        const {t, s, lado} = mejor;
        const sem = Math.round(poi.x * 1e7) ^ Math.round(poi.y * 1e7);
        if (terraza) {
          const nsom = 2 + Math.floor(hash(sem, 1, 70) * 3);
          const tono = col.set(P.COLORES_LONA[Math.floor(hash(sem, 2, 71) * P.COLORES_LONA.length)]).multiplyScalar(config.noche ? 0.35 : 1);
          for (let k = 0; k < nsom && n < MAX.sombrillas; k++) {
            const sk = s + (k - (nsom - 1) / 2) * 3.1;
            if (sk < t.a0 + 2 || sk > t.L - t.a1 - 2) continue;
            enTramo(t, sk, lado * (t.w + 2.0), p);
            q.setFromAxisAngle(eje, Math.atan2(p[3], p[2]));
            m.compose(v.set(p[0], p[1], this.terreno.en(p[0], p[1])), q, e);
            this.sombrillas.setMatrixAt(n, m);
            this.sombrillas.setColorAt(n++, tono);
            // Clientes sentados (quietos) junto a las mesas.
            if (this.peatones.length < MAX.peatones && hash(sem, k, 72) < 0.7) {
              const [ux, uy] = [p[0] + p[2] * 0.7, p[1] + p[3] * 0.7];
              this.peatones.push({x: ux, y: uy, dx: p[2], dy: p[3], amp: 0, v: 0, fase: hash(sem, k, 73) * 9});
            }
          }
        } else {
          // Parada de autobús en una calle de las grandes: el autobús parado junto al bordillo, en su sentido.
          if (poi.cls === 'bus' && config.trafico && (RANGO[t.cls] ?? 0) >= 3 && !t.puente && s > t.a0 + 8 && s < t.L - t.a1 - 8) {
            const mano = this.izquierda ? -1 : 1;
            const dir = t.sentido !== 0 ? t.sentido : lado * mano > 0 ? -1 : 1;
            this.moviles.push({t, u: lado * (t.w - 1.5), dir, s0: s, v: 0, lo: -1e9, hi: 1e9, tipo: 2, color: hex('#FFFFFF')});
          }
          // Corrillo de 2–5 personas en la acera (quietas o dando unos pasos).
          const ng = 2 + Math.floor(hash(sem, 3, 74) * 4);
          for (let k = 0; k < ng && this.peatones.length < MAX.peatones; k++) {
            enTramo(t, s + (hash(sem, k, 75) - 0.5) * 5, lado * (t.w + 1.2 + hash(sem, k, 76) * 2.2), p);
            const ang = hash(sem, k, 77) * Math.PI * 2;
            this.peatones.push({x: p[0], y: p[1], dx: Math.cos(ang), dy: Math.sin(ang), amp: 1.5, v: hash(sem, k, 78) < 0.5 ? 0 : 0.6,
              fase: hash(sem, k, 79) * 9});
          }
        }
      }
    }
    this.sombrillas.count = n;
    this.sombrillas.instanceMatrix.needsUpdate = true;
    if (this.sombrillas.instanceColor) this.sombrillas.instanceColor.needsUpdate = true;
    estadoVida.terrazas = n;
  }

  /**
   * Farolas de cerca y de lejos (a más de FAROLA_LEJOS m de la cámara, la versión de cajas: allí el poste mide menos de
   * un píxel). Solo con la cámara del fotograma: el mismo plano da siempre lo mismo.
   */
  private repartirFarolas(cam: [number, number, number]) {
    if (this.farolasCam && cam.every((x, i) => x === this.farolasCam![i])) return;
    this.farolasCam = [...cam];
    const M = this.farolasM;
    const n = M.length / 16;
    if (!OPTIMIZAR_3D) {
      this.farolasLejos.count = 0;
      return;
    }
    const cerca = this.farolas.instanceMatrix.array as Float32Array, lejos = this.farolasLejos.instanceMatrix.array as Float32Array;
    let nc = 0, nl = 0;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(M[i * 16 + 12] - cam[0], M[i * 16 + 13] - cam[1], cam[2] - M[i * 16 + 14]);
      if (d > FAROLA_LEJOS) lejos.set(M.subarray(i * 16, i * 16 + 16), 16 * nl++);
      else cerca.set(M.subarray(i * 16, i * 16 + 16), 16 * nc++);
    }
    this.farolas.count = nc;
    this.farolasLejos.count = nl;
    this.farolas.instanceMatrix.needsUpdate = this.farolasLejos.instanceMatrix.needsUpdate = true;
  }

  // ── Cada fotograma: lo que se mueve (función pura del tiempo del vídeo) y el nivel de detalle ──
  private porFotograma(z: number) {
    const ver = (zmin: number) => z >= zmin;
    const trafico = ver(Z.trafico);
    for (const m of [this.coches, this.taxis, this.buses, this.cochesLejos, this.taxisLejos, this.busesLejos, this.sombras]) m.visible = trafico;
    this.haces.visible = trafico && config.noche;
    this.farolas.visible = this.farolasLejos.visible = this.luminarias.visible = ver(Z.farolas);
    this.postes.visible = this.focos.visible = ver(Z.farolas);
    this.traviesas.visible = this.carriles.visible = ver(Z.vias);
    this.cuerpos.visible = this.cabezas.visible = this.sombrillas.visible = ver(Z.peatones);
    const cam = this.camaraLocal();
    if (this.farolas.visible) this.repartirFarolas(cam);
    const camMovida = Math.hypot(cam[0] - this.camPuesta[0], cam[1] - this.camPuesta[1], cam[2] - this.camPuesta[2]) > 25;
    if (this.tiempo === this.tiempoPuesto && !camMovida) return;
    const t0 = performance.now();
    this.tiempoPuesto = this.tiempo;
    this.camPuesta = cam;
    const CERCA = 320, LEJOS = 2600;
    const t = this.tiempo;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), e = new THREE.Vector3(1, 1, 1);
    const eje = new THREE.Vector3(0, 0, 1);
    const p = [0, 0, 0, 0];
    const sombraAz = ((solCiudad.azimut + 180) * Math.PI) / 180;
    const [sdx, sdy] = [Math.sin(sombraAz) * 0.35, Math.cos(sombraAz) * 0.35];
    // Sombra de los edificios sobre los móviles: del techo del móvil hacia el sol, por la rejilla de alturas (pasos de
    // 3 m hasta 90 m); el rayo sube 1/porAltura m por metro. De noche no hay sol.
    const se = config.noche ? null : this.sombraEdif;
    const [solX, solY] = [-Math.sin(sombraAz), -Math.cos(sombraAz)];
    const subida = 1 / solCiudad.porAltura;
    const enSombra = (x: number, y: number, z: number, alto: number) => {
      if (!se) return false;
      for (let d = 2; d < 90; d += 3) {
        const bx = x + solX * d, by = y + solY * d;
        const px = Math.floor((bx - se.x0) * se.esc), py = Math.floor((by - se.y0) * se.esc);
        if (px < 0 || py < 0 || px >= se.n || py >= se.n) return false;
        const h = se.h[py * se.n + px];
        if (h && h + this.terreno.en(bx, by) > z + alto + d * subida) return true;
      }
      return false;
    };
    const somb = new THREE.Color();
    let nSombra = 0;
    let [nc, nt, nb, ns, nh, nhz] = [0, 0, 0, 0, this.nHalosFijos, 0];
    let [lc, lt, lb] = [0, 0, 0];
    const noche = config.noche;
    const halo = (x: number, y: number, zz: number, r: number, g: number, b: number, tam: number) => {
      if (nh >= MAX.halos) return;
      this.halosPos.set([x, y, zz], nh * 3);
      this.halosCol.set([r, g, b], nh * 3);
      this.halosTam[nh++] = tam;
    };
    const sombra = (x: number, y: number, ang: number, w: number, l: number, z = 0) => {
      if (ns >= MAX.sombras) return;
      q.setFromAxisAngle(eje, ang);
      m.compose(v.set(x + sdx, y + sdy, z + 0.06), q, e.set(w, l, 1));
      this.sombras.setMatrixAt(ns++, m);
    };
    // Un vehículo (coche, taxi o autobús) en (x, y) con rumbo (dx, dy): cerca o de lejos, su sombra y sus luces.
    const alfaC = (this.coches.geometry.getAttribute('aAlfa') as THREE.InstancedBufferAttribute).array as Float32Array;
    const alfaT = (this.taxis.geometry.getAttribute('aAlfa') as THREE.InstancedBufferAttribute).array as Float32Array;
    const alfaCL = (this.cochesLejos.geometry.getAttribute('aAlfa') as THREE.InstancedBufferAttribute).array as Float32Array;
    const alfaTL = (this.taxisLejos.geometry.getAttribute('aAlfa') as THREE.InstancedBufferAttribute).array as Float32Array;
    const qPend = new THREE.Quaternion(), ejeX = new THREE.Vector3(1, 0, 0);
    // z: el suelo bajo el vehículo (terreno o tablero); pend: la pendiente en su sentido (cabecea en las rampas).
    const vehiculo = (x: number, y: number, dx: number, dy: number, tipo: number, color: THREE.Color, alfa: number, enMarcha: boolean,
      z = 0, pend = 0) => {
      const d = Math.hypot(x - cam[0], y - cam[1], cam[2] - z);
      if (d > (enMarcha ? LEJOS : 1300)) return;
      const ang = Math.atan2(dy, dx) - Math.PI / 2;
      q.setFromAxisAngle(eje, ang);
      if (pend) q.multiply(qPend.setFromAxisAngle(ejeX, Math.atan(pend)));
      m.compose(v.set(x, y, z), q, e.set(1, 1, 1));
      const largoV = tipo === 2 ? 12 : 4.7;
      const tapado = enSombra(x, y, z, tipo === 2 ? 3 : 1.4);
      if (tapado) nSombra++;
      if (tapado) color = somb.copy(color).multiply(TINTE_SOMBRA);
      const colorBus = tapado ? TINTE_SOMBRA : BLANCO;
      if (d > CERCA) {
        if (tipo === 0 && lc < MAX.coches) {
          this.cochesLejos.setColorAt(lc, color);
          alfaCL[lc] = alfa;
          this.cochesLejos.setMatrixAt(lc++, m);
        } else if (tipo === 1 && lt < MAX.taxis) {
          this.taxisLejos.setColorAt(lt, color);
          alfaTL[lt] = alfa;
          this.taxisLejos.setMatrixAt(lt++, m);
        } else if (tipo === 2 && lb < MAX.buses) {
          this.busesLejos.setColorAt(lb, colorBus);
          this.busesLejos.setMatrixAt(lb++, m);
        }
        else return;
      } else if (tipo === 0 && nc < MAX.coches) {
        this.coches.setColorAt(nc, color);
        alfaC[nc] = alfa;
        this.coches.setMatrixAt(nc++, m);
      } else if (tipo === 1 && nt < MAX.taxis) {
        this.taxis.setColorAt(nt, color);
        alfaT[nt] = alfa;
        this.taxis.setMatrixAt(nt++, m);
      } else if (tipo === 2 && nb < MAX.buses) {
        this.buses.setColorAt(nb, colorBus);
        this.buses.setMatrixAt(nb++, m);
      }
      else return;
      if (alfa > 0.5) sombra(x, y, ang, tipo === 2 ? 3.3 : 2.5, largoV + 0.9, z);
      if (noche && enMarcha && alfa > 0.5) {
        const fx = x + dx * largoV * 0.5, fy = y + dy * largoV * 0.5;
        const nx = -dy, ny = dx;
        const dzf = pend * largoV * 0.5;
        halo(fx + nx * 0.62, fy + ny * 0.62, z + dzf + 0.7, 1, 0.93, 0.78, 0.9);
        halo(fx - nx * 0.62, fy - ny * 0.62, z + dzf + 0.7, 1, 0.93, 0.78, 0.9);
        halo(x - dx * largoV * 0.5, y - dy * largoV * 0.5, z - dzf + 0.8, 0.95, 0.08, 0.05, 1.1);
        if (nhz < MAX.haces) {
          q.setFromAxisAngle(eje, ang);
          m.compose(v.set(fx + dx * 6.5, fy + dy * 6.5, z + pend * (largoV * 0.5 + 6.5) + 0.08), q, e.set(4.2, 13, 1));
          this.haces.setMatrixAt(nhz++, m);
        }
      } else if (noche) {
        halo(x - dx * largoV * 0.5, y - dy * largoV * 0.5, z + 0.8, 0.4, 0.03, 0.02, 0.6);
      }
    };
    // Aparcados (y autobuses en su parada).
    for (const mo of this.moviles) {
      // Lejos de la cámara: fuera sin calcular (a partir de 1,3 km miden 2 px).
      if (Math.hypot(mo.t.cx - cam[0], mo.t.cy - cam[1]) - mo.t.rad > 1300) continue;
      enTramo(mo.t, mo.s0, mo.u, p);
      vehiculo(p[0], p[1], p[2] * mo.dir, p[3] * mo.dir, mo.tipo, mo.color, 1, false, this.alturaVia(mo.t, mo.s0, p[0], p[1]));
    }
    // En marcha: los pelotones de cada carril (src/ciudad-trafico.ts). Color y tipo por puesto en el pelotón (se
    // conservan de un carril al siguiente).
    const tm = config.movimiento ? t : 0;
    const q4 = [0, 0, 0, 0];
    for (const c of this.plan.carriles) {
      if (Math.hypot(c.t.cx - cam[0], c.t.cy - cam[1]) - c.t.rad > LEJOS) continue;
      const enPuente = this.puenteDe.has(c.t) || (c.sig !== null && this.puenteDe.has(c.sig.t));
      const rel = this.terreno.activa;
      cochesDe(c, tm, p, (x, y, dx, dy, j, alfa, cruce, d) => {
        const taxi = this.nuevaYork && (j === 1 || j === 3);
        let z = 0, pend = 0;
        if (enPuente || rel) {
          if (!cruce) {
            const sT = c.sIni + c.dir * d;
            z = this.alturaVia(c.t, sT, x, y);
            pend = (this.alturaVia(c.t, sT + c.dir * 2, x + dx * 2, y + dy * 2) - this.alturaVia(c.t, sT - c.dir * 2, x - dx * 2, y - dy * 2)) / 4;
          } else {
            // Por el cruce: de la altura a la salida de este carril a la de la entrada del siguiente.
            enTramo(c.t, c.sFin, c.u, q4);
            const za = this.alturaVia(c.t, c.sFin, q4[0], q4[1]);
            const zb = c.sig ? (enTramo(c.sig.t, c.sig.sIni, c.sig.u, q4), this.alturaVia(c.sig.t, c.sig.sIni, q4[0], q4[1])) : za;
            z = za + (zb - za) * d;
          }
        }
        vehiculo(x, y, dx, dy, taxi ? 1 : 0, taxi ? AMARILLO_TAXI : COLOR_PUESTO[j % COLOR_PUESTO.length], alfa, true, z, pend);
      });
    }
    // Semáforos: el foco encendido de cada uno (rojo arriba, ámbar, verde abajo), con su halo de noche.
    {
      let nf = 0;
      for (const sm of this.plan.semaforos) {
        if (Math.hypot(sm.x - cam[0], sm.y - cam[1]) > 900 || nf >= MAX.semaforos) continue;
        const est = estadoSemaforo(sm, tm);
        const zf = P.FOCOS_SEMAFORO.z[est] + this.terreno.en(sm.x, sm.y);
        q.setFromAxisAngle(eje, sm.ang);
        m.compose(v.set(sm.x, sm.y, zf), q, e.set(1, 1, 1));
        this.focos.setMatrixAt(nf, m);
        this.focos.setColorAt(nf, COLOR_FOCO[est]);
        // El foco, delante de la cabeza (en el eje y local del poste, que mira a los coches que llegan).
        const [fx, fy] = [sm.x - Math.sin(sm.ang) * P.FOCOS_SEMAFORO.y, sm.y + Math.cos(sm.ang) * P.FOCOS_SEMAFORO.y];
        if (noche) {
          const c = COLOR_FOCO[est];
          halo(fx, fy, zf, c.r, c.g, c.b, 0.9);
        }
        nf++;
      }
      this.focos.count = nf;
      this.focos.instanceMatrix.needsUpdate = true;
      if (this.focos.instanceColor) this.focos.instanceColor.needsUpdate = true;
    }
    // Barcos.
    let [n0, n1, n2, ne] = [0, 0, 0, 0];
    for (const b of this.barcos) {
      let s = b.lo > -1e8 ? b.lo + b.s0 : b.s0;
      let esc = 1;
      if (b.v > 0) {
        const largo = b.hi - b.lo;
        const r = ((((b.s0 + b.dir * b.v * t) % largo) + largo) % largo);
        s = b.lo + r;
        esc = Math.min(1, r / 12, (largo - r) / 12);
        if (esc <= 0.02) continue;
      }
      enTramo(b.t, s, b.u, p);
      const dx = p[2] * b.dir, dy = p[3] * b.dir;
      const ang = Math.atan2(dy, dx) - Math.PI / 2;
      q.setFromAxisAngle(eje, ang);
      // Cabeceo lento (determinista).
      const balanceo = b.amarrado ? 0 : Math.sin(t * 0.9 + b.s0) * 0.015;
      q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), balanceo));
      const zb = this.terreno.en(p[0], p[1]);
      m.compose(v.set(p[0], p[1], zb), q, e.set(esc, esc, esc));
      const malla = [this.mouches, this.peniches, this.lanchas][b.tipo];
      const i = [n0, n1, n2][b.tipo];
      if (i >= MAX.barcos) continue;
      malla.setMatrixAt(i, m);
      if (b.tipo === 0) n0++;
      else if (b.tipo === 1) n1++;
      else n2++;
      const [L, B] = [P.BARCOS.mouche, P.BARCOS.peniche, P.BARCOS.lancha][b.tipo];
      if (b.v > 0 && ne < MAX.barcos) {
        const lw = L * 1.6;
        m.compose(v.set(p[0] - dx * (L * 0.5 + lw * 0.45), p[1] - dy * (L * 0.5 + lw * 0.45), zb + 0.04), q, e.set(B * 3.4 * esc, lw * esc, 1));
        this.estelas.setMatrixAt(ne++, m);
      }
      if (noche) {
        const nx = -dy, ny = dx;
        if (b.tipo === 0) {
          // Cabina iluminada del bateau-mouche: ventanas a los dos costados.
          for (let k = -5; k <= 4; k++) for (const sl of [-1, 1]) halo(p[0] + dx * k * 2.4 + nx * sl * 2.4, p[1] + dy * k * 2.4 + ny * sl * 2.4, zb + 1.7, 1, 0.84, 0.6, 0.9);
        } else halo(p[0] - dx * L * 0.4 + nx * 0.2, p[1] - dy * L * 0.4 + ny * 0.2, zb + 2.6, 1, 0.75, 0.45, 0.9);
      }
    }
    // Peatones (solo si se ven).
    let np = 0;
    for (const pe of this.cuerpos.visible ? this.peatones : []) {
      // Más allá de 700 m de la cámara un peatón mide menos de un píxel: no se calcula.
      const [rx, ry] = pe.t ? [pe.t.cx, pe.t.cy] : [pe.x, pe.y];
      if (Math.hypot(rx - cam[0], ry - cam[1]) - (pe.t ? pe.t.rad : 0) > 700) continue;
      let x: number, y: number, ang: number, zp = 0;
      if (pe.t) {
        const largo = pe.hi! - pe.lo!;
        const r = ((((pe.fase - pe.lo! + pe.v * t) % largo) + largo) % largo);
        enTramo(pe.t, pe.lo! + r, pe.u!, p);
        [x, y] = [p[0], p[1]];
        zp = this.alturaVia(pe.t, pe.lo! + r, x, y);
        ang = Math.atan2(p[3] * Math.sign(pe.v), p[2] * Math.sign(pe.v)) - Math.PI / 2;
      } else {
        // Ida y vuelta (onda triangular) en su dirección.
        const ciclo = (2 * pe.amp) / Math.max(0.01, pe.v);
        const f = pe.v > 0 ? (((pe.fase + t) % ciclo) + ciclo) % ciclo / ciclo : 0.25;
        const tri = f < 0.5 ? f * 2 : 2 - f * 2;
        x = pe.x + pe.dx * (tri - 0.5) * pe.amp;
        y = pe.y + pe.dy * (tri - 0.5) * pe.amp;
        // En una plaza que es el tablero de un puente (área peatonal sobre el río), sobre el tablero.
        zp = pe.zPuente ?? this.terreno.en(x, y);
        ang = Math.atan2(pe.dy * (f < 0.5 ? 1 : -1), pe.dx * (f < 0.5 ? 1 : -1)) - Math.PI / 2;
      }
      q.setFromAxisAngle(eje, ang);
      const paso = pe.v !== 0 ? Math.abs(Math.sin(t * 7 + pe.fase)) * 0.03 : 0;
      m.compose(v.set(x, y, zp + paso), q, e.set(1, 1, 1));
      this.cuerpos.setMatrixAt(np, m);
      this.cabezas.setMatrixAt(np, m);
      if (pe.ropa && pe.piel) {
        const tapado = enSombra(x, y, zp, 1.6);
        this.cuerpos.setColorAt(np, tapado ? somb.copy(pe.ropa).multiply(TINTE_SOMBRA) : pe.ropa);
        this.cabezas.setColorAt(np, tapado ? somb.copy(pe.piel).multiply(TINTE_SOMBRA) : pe.piel);
      }
      np++;
    }
    this.coches.count = nc;
    this.taxis.count = nt;
    this.buses.count = nb;
    this.mouches.count = n0;
    this.peniches.count = n1;
    this.lanchas.count = n2;
    this.estelas.count = ne;
    this.sombras.count = ns;
    this.haces.count = nhz;
    this.cuerpos.count = this.cabezas.count = np;
    this.cochesLejos.count = lc;
    this.taxisLejos.count = lt;
    this.busesLejos.count = lb;
    for (const x of [this.coches, this.taxis, this.buses, this.cochesLejos, this.taxisLejos, this.busesLejos, this.cuerpos, this.cabezas]) {
      if (x.instanceColor) x.instanceColor.needsUpdate = true;
    }
    for (const x of [this.coches, this.taxis, this.cochesLejos, this.taxisLejos]) x.geometry.getAttribute('aAlfa').needsUpdate = true;
    for (const x of [this.coches, this.taxis, this.buses, this.cochesLejos, this.taxisLejos, this.busesLejos, this.mouches, this.peniches, this.lanchas, this.estelas, this.sombras, this.haces,
      this.cuerpos, this.cabezas]) x.instanceMatrix.needsUpdate = true;
    const g = this.halos.geometry;
    g.setDrawRange(0, nh);
    for (const k of ['position', 'aColor', 'aTam']) (g.getAttribute(k) as THREE.BufferAttribute).needsUpdate = true;
    this.halos.visible = noche && nh > 0;
    Object.assign(estadoVida, {msFotograma: +(performance.now() - t0).toFixed(2), enSombra: nSombra, coches: nc + lc, taxis: nt + lt, autobuses: nb + lb,
      cochesCerca: nc + nt + nb});
  }
}

/** Anillo en Mercator → metros locales [x, y][]. */
const anilloLocal = (o: Marco, r: Float64Array) => {
  const out: [number, number][] = [];
  for (let k = 0; k < r.length; k += 2) out.push(local(o, r[k], r[k + 1]));
  return out;
};
const enTriangulo = (x: number, y: number, a: [number, number], b: [number, number], c: [number, number]) => {
  const d1 = (x - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (y - b[1]);
  const d2 = (x - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (y - c[1]);
  const d3 = (x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1]);
  const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
};

/** Rejilla de polígonos (metros locales) para saber rápido si un punto cae dentro (el agua). */
class Rejilla {
  private celdas = new Map<number, {anillos: [number, number][][]; caja: number[]}[]>();
  constructor(private paso: number) {}
  private clave = (i: number, j: number) => i * 100003 + j;
  add(anillos: [number, number][][], _cls: string) {
    if (!anillos.length) return;
    const xs = anillos[0].map((p) => p[0]), ys = anillos[0].map((p) => p[1]);
    const caja = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const p = {anillos, caja};
    for (let i = Math.floor(caja[0] / this.paso); i <= Math.floor(caja[2] / this.paso); i++) {
      for (let j = Math.floor(caja[1] / this.paso); j <= Math.floor(caja[3] / this.paso); j++) {
        const k = this.clave(i, j);
        const l = this.celdas.get(k);
        if (l) l.push(p);
        else this.celdas.set(k, [p]);
      }
    }
  }
  dentro(x: number, y: number) {
    for (const p of this.celdas.get(this.clave(Math.floor(x / this.paso), Math.floor(y / this.paso))) ?? []) {
      const [x0, y0, x1, y1] = p.caja;
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      let c = false;
      for (const r of p.anillos) {
        for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
          const [xi, yi] = r[i], [xj, yj] = r[j];
          if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
        }
      }
      if (c) return true;
    }
    return false;
  }
}

const porMapa = new WeakMap<MapLibre, Vida>();

/**
 * Pone (o mantiene) las capas de vida de la ciudad si el estilo lleva la ciudad 3D, y les pasa el tiempo del vídeo `t`
 * (segundos): el tráfico, los barcos, los peatones y el oleaje son función de él. Barata: se llama en cada fotograma
 * (src/capas.ts, después de los árboles y antes de los monumentos).
 */
export const fijarVida = (map: MapLibre, t = 0) => {
  if (!config.activo || !map.getSource(FUENTE_CIUDAD) || !map.getLayer(`${PREFIJO_CIUDAD}calles`)) return;
  let v = porMapa.get(map);
  if (!v) {
    v = new Vida();
    porMapa.set(map, v);
    vidas.add(v);
  }
  v.fijar(map, t);
};

export const depurarCamara = (map: MapLibre) => porMapa.get(map)?.informe();
/** Para el banco de pruebas: continuidad del tráfico entre t y t + dt (ver Vida.pruebaTrafico). */
export const depurarTrafico = (map: MapLibre, t: number, dt: number) => porMapa.get(map)?.pruebaTrafico(t, dt);
/** Para el banco de pruebas: peatones sobre el agua fuera de los puentes (deben ser 0 o casi). */
export const depurarPeatones = (map: MapLibre) => porMapa.get(map)?.peatonesEnAgua();
/** Para el banco de pruebas (scripts/ciudades-3d): lo que se lee de cada tesela. */
export const depurarVida = (map: MapLibre) => leerTeselas(map).map((t) => ({clave: t.clave, vias: t.vias.length, suelo: t.suelo.length,
  triSuelo: t.suelo.reduce((a, m) => a + m.i.length / 3, 0), agua: t.agua.length, triAgua: t.agua.reduce((a, m) => a + m.i.length / 3, 0),
  plazas: t.plazas.length, edificios: t.edificios.length, cauces: t.cauces.length, pois: t.pois.length}));
