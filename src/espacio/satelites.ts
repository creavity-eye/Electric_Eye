// Satélites reales: elementos TLE de CelesTrak (celestrak.org, Dr. T.S. Kelso) propagados con SGP4 (satellite.js, MIT).
// Sin Three.js ni DOM: lo usan la escena (escena.ts), las pruebas (scripts/prueba-espacio-capas.mjs) y el servidor.
//
// Marcos: SGP4 da la posición en TEME (inercial «de la fecha»). Para que casen con la Tierra pintada se pasan a ECEF con
// el GMST (eciToEcf) y de ahí al marco EQJ de la escena con los ejes de la Tierra de esa misma fecha (efemerides.ts:
// ef.tierra). Las órbitas (anillos) se muestrean en TEME y se convierten con la matriz del cuadro actual: el anillo pasa
// siempre por su satélite, sin derivar con el giro de la Tierra (realineación GMST).
import {gstime, propagate, twoline2satrec, type SatRec} from 'satellite.js';
import type {Orientacion, V3} from './efemerides';
import type {Texto} from './datos';

export type IdGrupo = 'estaciones' | 'starlink' | 'oneweb' | 'gps' | 'galileo' | 'glonass' | 'beidou' | 'geo' | 'meteo' | 'ciencia';
export type ClaseSat = 'tripuladas' | 'banda-ancha' | 'navegacion' | 'geo' | 'meteo' | 'ciencia';

export type GrupoSat = {
  id: IdGrupo; celestrak: string; color: string; clase: ClaseSat; nombre: Texto;
  /** Dibujar la órbita de cada satélite (solo en grupos pequeños). */
  anillos: boolean;
  /** Tamaño del punto (px a 1080 p). */
  punto: number;
};

export const FUENTE_TLE = 'CelesTrak (celestrak.org), Dr. T.S. Kelso';
export const CLASES: Record<ClaseSat, Texto> = {
  tripuladas: {es: 'Estaciones tripuladas', en: 'Crewed stations'},
  'banda-ancha': {es: 'Internet por satélite', en: 'Satellite internet'},
  navegacion: {es: 'Navegación (GNSS)', en: 'Navigation (GNSS)'},
  geo: {es: 'Geoestacionarios', en: 'Geostationary'},
  meteo: {es: 'Meteorología', en: 'Weather'},
  ciencia: {es: 'Ciencia', en: 'Science'},
};

export const GRUPOS: Record<IdGrupo, GrupoSat> = {
  estaciones: {id: 'estaciones', celestrak: 'stations', color: '#FDE047', clase: 'tripuladas', nombre: {es: 'Estaciones espaciales', en: 'Space stations'}, anillos: true, punto: 6},
  starlink: {id: 'starlink', celestrak: 'starlink', color: '#E2E8F0', clase: 'banda-ancha', nombre: {es: 'Starlink', en: 'Starlink'}, anillos: false, punto: 2.4},
  oneweb: {id: 'oneweb', celestrak: 'oneweb', color: '#F472B6', clase: 'banda-ancha', nombre: {es: 'OneWeb', en: 'OneWeb'}, anillos: false, punto: 3},
  gps: {id: 'gps', celestrak: 'gps-ops', color: '#4ADE80', clase: 'navegacion', nombre: {es: 'GPS (EE. UU.)', en: 'GPS (US)'}, anillos: true, punto: 5},
  galileo: {id: 'galileo', celestrak: 'galileo', color: '#60A5FA', clase: 'navegacion', nombre: {es: 'Galileo (UE)', en: 'Galileo (EU)'}, anillos: true, punto: 5},
  glonass: {id: 'glonass', celestrak: 'glo-ops', color: '#F87171', clase: 'navegacion', nombre: {es: 'GLONASS (Rusia)', en: 'GLONASS (Russia)'}, anillos: true, punto: 5},
  beidou: {id: 'beidou', celestrak: 'beidou', color: '#FB923C', clase: 'navegacion', nombre: {es: 'BeiDou (China)', en: 'BeiDou (China)'}, anillos: true, punto: 5},
  geo: {id: 'geo', celestrak: 'geo', color: '#C084FC', clase: 'geo', nombre: {es: 'Geoestacionarios', en: 'Geostationary'}, anillos: false, punto: 3.6},
  meteo: {id: 'meteo', celestrak: 'weather', color: '#2DD4BF', clase: 'meteo', nombre: {es: 'Meteorológicos', en: 'Weather'}, anillos: false, punto: 4},
  ciencia: {id: 'ciencia', celestrak: 'science', color: '#A3E635', clase: 'ciencia', nombre: {es: 'Científicos', en: 'Science'}, anillos: false, punto: 4},
};
export const IDS_GRUPO = Object.keys(GRUPOS) as IdGrupo[];

/** Satélites con nombre propio en pantalla (NORAD → nombre). */
export const DESTACADOS: Record<number, Texto> = {
  25544: {es: 'ISS', en: 'ISS'},
  48274: {es: 'Tiangong', en: 'Tiangong'},
  20580: {es: 'Hubble', en: 'Hubble'},
};

export type Sat = {nombre: string; norad: number; rec: SatRec; periodoMin: number};
export type DatosGrupo = {grupo: IdGrupo; descargado: string; fuente: string; sats: Sat[]};

/** Lee un texto TLE de 3 líneas por satélite. Descarta los que SGP4 no inicializa. */
export const leerTLE = (texto: string): Sat[] => {
  const L = texto.replace(/\r/g, '').split('\n').filter((l) => l.trim());
  const r: Sat[] = [];
  for (let i = 0; i + 2 < L.length + 0; i++) {
    if (!L[i + 1]?.startsWith('1 ') || !L[i + 2]?.startsWith('2 ')) continue;
    const rec = twoline2satrec(L[i + 1], L[i + 2]);
    if (rec.error || !rec.no) { i += 2; continue; }
    r.push({nombre: L[i].trim(), norad: Number(rec.satnum), rec, periodoMin: (2 * Math.PI) / rec.no});
    i += 2;
  }
  return r;
};

// ── Carga (navegador): API del servidor (fresca, caché 6 h) o copia fechada en public/espacio/tle ───────────────

const cargados = new Map<IdGrupo, DatosGrupo>();
const pedidos = new Map<IdGrupo, Promise<DatosGrupo | null>>();
const avisos = new Set<() => void>();
export const alCargarSatelites = (f: () => void) => avisos.add(f);
export const grupoCargado = (g: IdGrupo) => cargados.get(g) ?? null;
export const ponerGrupo = (d: DatosGrupo) => cargados.set(d.grupo, d);

export const cargarGrupo = (g: IdGrupo): Promise<DatosGrupo | null> => {
  const ya = cargados.get(g);
  if (ya) return Promise.resolve(ya);
  let p = pedidos.get(g);
  if (p) return p;
  type Resp = {descargado: string; fuente?: string; tle: string};
  const pedir = (url: string) => fetch(url).then((r) => (r.ok ? (r.json() as Promise<Resp>) : Promise.reject(new Error(String(r.status)))));
  p = pedir(`/api/espacio/tle?grupo=${g}`).catch(() => pedir(`/espacio/tle/${g}.json`))
    .then((j) => {
      const d: DatosGrupo = {grupo: g, descargado: j.descargado, fuente: j.fuente ?? FUENTE_TLE, sats: leerTLE(j.tle)};
      cargados.set(g, d);
      for (const f of avisos) f();
      return d;
    })
    .catch((err) => {
      pedidos.delete(g);
      console.warn('Espacio: sin TLE de', g, err);
      return null;
    });
  pedidos.set(g, p);
  return p;
};

// ── Marcos ─────────────────────────────────────────────────────────────────────

/** Matriz 3×3 (filas) TEME → EQJ en el instante ms con los ejes de la Tierra de ese instante. */
export type Mat3 = [number, number, number, number, number, number, number, number, number];
export const matrizTemeAEqj = (ms: number, tierra: Orientacion): Mat3 => {
  const g = gstime(new Date(ms));
  const c = Math.cos(g), s = Math.sin(g);
  // ECEF = Rz(−g)·TEME: ex = (c, −s, 0)ᵀ·…; EQJ = X·ecf.x + Y·ecf.y + Z·ecf.z.
  const {x: X, y: Y, z: Z} = tierra;
  const r: number[] = [];
  for (let k = 0; k < 3; k++) r.push(X[k] * c - Y[k] * s, X[k] * s + Y[k] * c, Z[k]);
  return r as Mat3;
};
export const aplicar = (m: Mat3, v: {x: number; y: number; z: number} | V3): V3 => {
  const x = Array.isArray(v) ? v[0] : v.x, y = Array.isArray(v) ? v[1] : v.y, z = Array.isArray(v) ? v[2] : v.z;
  return [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
};

/** Posición TEME (km) por SGP4, o null si el satélite ya decayó o el TLE no vale en esa fecha. */
export const teme = (s: Sat, ms: number) => {
  const p = propagate(s.rec, new Date(ms));
  const v = p && typeof p.position === 'object' ? p.position : null;
  return v && Number.isFinite(v.x) ? v : null;
};

/** Posiciones EQJ de todo un grupo en un búfer (x, y, z; NaN si no hay). Memoizada por instante. */
const memoPos = new Map<IdGrupo, {ms: number; buf: Float32Array}>();
export const posicionesGrupo = (d: DatosGrupo, ms: number, m: Mat3) => {
  const ya = memoPos.get(d.grupo);
  if (ya && ya.ms === ms && ya.buf.length === d.sats.length * 3) return ya.buf;
  const buf = ya?.buf.length === d.sats.length * 3 ? ya.buf : new Float32Array(d.sats.length * 3);
  d.sats.forEach((s, i) => {
    const v = teme(s, ms);
    if (!v) { buf[i * 3] = buf[i * 3 + 1] = buf[i * 3 + 2] = NaN; return; }
    buf[i * 3] = m[0] * v.x + m[1] * v.y + m[2] * v.z;
    buf[i * 3 + 1] = m[3] * v.x + m[4] * v.y + m[5] * v.z;
    buf[i * 3 + 2] = m[6] * v.x + m[7] * v.y + m[8] * v.z;
  });
  memoPos.set(d.grupo, {ms, buf});
  return buf;
};

/** Anillo de la órbita (una vuelta, en TEME) a partir de un instante redondeado a 15 min simulados. */
const memoAnillo = new Map<string, {x: number; y: number; z: number}[]>();
export const anilloTeme = (s: Sat, ms: number, n = 120) => {
  const base = Math.floor(ms / 900e3) * 900e3;
  const clave = `${s.norad}:${base}`;
  let a = memoAnillo.get(clave);
  if (!a) {
    if (memoAnillo.size > 2000) memoAnillo.clear();
    const P = s.periodoMin * 60e3;
    a = [];
    for (let k = 0; k <= n; k++) {
      const v = teme(s, base + (P * k) / n);
      if (v) a.push(v);
    }
    memoAnillo.set(clave, a);
  }
  return a;
};
