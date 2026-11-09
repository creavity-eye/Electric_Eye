// Herramientas MCP del viaje al espacio (src/espacio/, docs/ESPACIO.md): `viaje_al_espacio` monta el elemento «espacio»
// (la cámara sale del mapa al globo y sigue a las órbitas, la Luna o Marte, a escala real y con las efemérides de la
// fecha) y `posicion_orbital` / `efemerides_espacio` dan números con fuente para guiones y para otras ramas
// (lanzamiento, estaciones). La escena se pinta en el navegador; aquí solo se arma el elemento y se calculan cifras.
import {Body, GeoMoon, GeoVector} from 'astronomy-engine';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const UA = 149597870.7;
const MU_TIERRA = 398600.4418;
const R_ECUATORIAL = 6378.137;
export const PARADAS = ['mapa', 'globo', 'orbitas', 'luna', 'marte'];
export const ORBITAS = ['leo', 'iss', 'geo', 'transferencia-luna', 'transferencia-marte'];
/** Fuentes que el viaje añade a la línea de fuente del vídeo (cortas; las largas, en docs/ESPACIO.md). */
const FUENTES = {
  es: ['Efemérides: astronomy-engine (VSOP87/IAU), comprobadas con JPL Horizons', 'Texturas: NASA (Blue Marble, LRO, Viking)',
    'Estrellas: Yale Bright Star Catalogue (NASA HEASARC)', 'Órbitas: NASA, ESA', 'Satélites: CelesTrak (celestrak.org), Dr. T.S. Kelso; SGP4 (satellite.js)'],
  en: ['Ephemerides: astronomy-engine (VSOP87/IAU), checked against JPL Horizons', 'Textures: NASA (Blue Marble, LRO, Viking)',
    'Stars: Yale Bright Star Catalogue (NASA HEASARC)', 'Orbits: NASA, ESA', 'Satellites: CelesTrak (celestrak.org), Dr. T.S. Kelso; SGP4 (satellite.js)'],
};
/** Capas de un viaje nuevo: las mismas que CAPAS_NUEVAS de src/espacio/capas.ts (la prueba comprueba que casan). */
export const CAPAS_NUEVAS = {
  diaNoche: {on: true}, nubes: {on: true}, luces: {on: true}, atmosfera: {on: true}, estrellas: {on: true}, luna: {on: true},
  capasOrbitales: {on: true}, vanAllen: {on: false}, 'sat-estaciones': {on: true}, 'sat-starlink': {on: true}, 'sat-oneweb': {on: false},
  'sat-gps': {on: true}, 'sat-galileo': {on: true}, 'sat-glonass': {on: true}, 'sat-beidou': {on: true}, 'sat-geo': {on: true},
  'sat-meteo': {on: false}, 'sat-ciencia': {on: false}, etiquetas: {on: true}, leyenda: {on: true}, reloj: {on: true},
};

// ── TLE de CelesTrak con caché fechada (GET /api/espacio/tle?grupo=…) ─────────────────────────────────────────────
// CelesTrak pide no volver a bajar los GP más de cada ~2 h: caché de 6 h en servidor/datos/tle/; sin conexión se sirve
// la última copia, y si no hay, la fechada del repositorio (public/espacio/tle/).
export const GRUPOS_TLE = {estaciones: 'stations', starlink: 'starlink', oneweb: 'oneweb', gps: 'gps-ops', galileo: 'galileo', glonass: 'glo-ops',
  beidou: 'beidou', geo: 'geo', meteo: 'weather', ciencia: 'science'};
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(RAIZ, 'servidor', 'datos', 'tle');
const TTL = 6 * 3600e3;
const enCurso = new Map();
const bajar = async (celestrak) => {
  for (const proto of ['https', 'http']) {
    try {
      const r = await fetch(`${proto}://celestrak.org/NORAD/elements/gp.php?GROUP=${celestrak}&FORMAT=tle`, {signal: AbortSignal.timeout(60000)});
      const t = (await r.text()).replace(/\r/g, '').trim();
      if (r.ok && /^1 \d/m.test(t)) return t;
    } catch { /* se prueba el siguiente */ }
  }
  return null;
};
export const tleDe = async (grupo) => {
  const c = GRUPOS_TLE[grupo];
  if (!c) return null;
  const archivo = join(CACHE, `${grupo}.json`);
  const leer = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
  const cache = existsSync(archivo) ? leer(archivo) : null;
  if (cache && Date.now() - Date.parse(cache.descargado) < TTL) return cache;
  if (!enCurso.has(grupo)) {
    enCurso.set(grupo, bajar(c).then((tle) => {
      if (!tle) return null;
      const d = {grupo, celestrak: c, descargado: new Date().toISOString(), fuente: 'CelesTrak (celestrak.org), Dr. T.S. Kelso',
        url: `https://celestrak.org/NORAD/elements/gp.php?GROUP=${c}&FORMAT=tle`, tle};
      mkdirSync(CACHE, {recursive: true});
      writeFileSync(archivo, JSON.stringify(d));
      return d;
    }).finally(() => enCurso.delete(grupo)));
  }
  return (await enCurso.get(grupo)) ?? cache ?? leer(join(RAIZ, 'public', 'espacio', 'tle', `${grupo}.json`));
};

const SEG = (v) => Math.hypot(v.x, v.y, v.z) * UA;

/** Posición kepleriana (km, marco ecuatorial J2000 centrado en la Tierra). Misma fórmula que src/espacio/datos.ts. */
export const posicionKepler = (el, ms) => {
  const a = el.a ?? R_ECUATORIAL + (el.altitud ?? 400), e = el.e ?? 0;
  const n = Math.sqrt(MU_TIERRA / a ** 3);
  const M = (((el.anomaliaMedia ?? 0) * Math.PI) / 180 + n * ((ms - (el.epoca ?? ms)) / 1000)) % (2 * Math.PI);
  let E = M;
  for (let k = 0; k < 30; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const r = Math.PI / 180, i = (el.i ?? 0) * r, O = (el.raan ?? 0) * r, w = (el.argPerigeo ?? 0) * r;
  const P = [Math.cos(O) * Math.cos(w) - Math.sin(O) * Math.sin(w) * Math.cos(i), Math.sin(O) * Math.cos(w) + Math.cos(O) * Math.sin(w) * Math.cos(i), Math.sin(w) * Math.sin(i)];
  const Q = [-Math.cos(O) * Math.sin(w) - Math.sin(O) * Math.cos(w) * Math.cos(i), -Math.sin(O) * Math.sin(w) + Math.cos(O) * Math.cos(w) * Math.cos(i), Math.cos(w) * Math.sin(i)];
  const pos = [0, 1, 2].map((k) => P[k] * x + Q[k] * y);
  return {pos, radio: Math.hypot(...pos), altitud: Math.hypot(...pos) - R_ECUATORIAL, periodoMin: (2 * Math.PI) / n / 60};
};

/** Registra las herramientas en el servidor MCP (servidor/mcp.mjs). */
export const registrarEspacio = (servidor, {z, proyectoActual, cargar, texto, anadirCreditos}) => {
  const elementos = z.object({a: z.number().optional(), altitud: z.number().optional(), e: z.number().min(0).max(0.99).optional(),
    i: z.number().optional(), raan: z.number().optional(), argPerigeo: z.number().optional(), anomaliaMedia: z.number().optional(),
    epoca: z.number().optional(), centro: z.enum(['tierra', 'sol']).optional()});

  servidor.registerTool('viaje_al_espacio', {
    title: 'Viaje al espacio',
    description: 'Cuenta la historia en el espacio: la cámara sale del mapa (empalma con la toma de ese segundo), sube al globo y ' +
      'sigue a las órbitas de la Tierra, al sistema Tierra-Luna o a Tierra-Marte, sin cortes. Tierra, Luna, Marte y Sol a escala ' +
      'real de tamaño y distancia en la posición de la fecha (efemérides), estrellas reales, atmósfera y terminador día/noche. ' +
      'Órbitas con altura e inclinación reales: leo (órbita baja), iss (~400 km, 51,6°), geo (35 786 km), transferencia-luna y ' +
      'transferencia-marte (Hohmann, «trayectoria típica»). objetos: satélites propios por elementos orbitales. Leyenda y rótulos ' +
      'en el idioma del vídeo. Añade las fuentes a la línea de fuente. Paradas: mapa, globo, orbitas, luna, marte.',
    inputSchema: {
      fecha: z.string().optional().describe('Fecha y hora UTC ISO 8601 (por defecto, ahora).'),
      viaje: z.array(z.enum(PARADAS)).optional().describe('Paradas en orden (por defecto mapa, globo, orbitas, luna).'),
      orbitas: z.array(z.enum(ORBITAS)).optional(),
      desde: z.number().min(0).optional(), tramo: z.number().min(0.5).optional(), pausa: z.number().min(0).optional(),
      velocidad: z.number().min(0).optional().describe('Segundos simulados por segundo de vídeo (600 = 10 min/s).'),
      origen: z.tuple([z.number(), z.number()]).optional().describe('[lon, lat] de partida (por defecto, el centro de la cámara).'),
      zoomOrigen: z.number().optional(),
      capas: z.record(z.string(), z.union([z.boolean(), z.object({on: z.boolean(), entra: z.number().min(0).optional(), sale: z.number().min(0).optional()})]))
        .optional().describe('Capas (por defecto todas las del viaje nuevo): diaNoche, nubes, luces, atmosfera, estrellas, luna, capasOrbitales ' +
          '(LEO/MEO/GEO), vanAllen, sat-estaciones, sat-starlink, sat-oneweb, sat-gps, sat-galileo, sat-glonass, sat-beidou, sat-geo, sat-meteo, ' +
          'sat-ciencia (satélites reales: TLE de CelesTrak + SGP4), etiquetas, leyenda, reloj. true/false o {on, entra, sale} en s desde el inicio.'),
      objetos: z.array(z.object({id: z.string(), nombre: z.object({es: z.string(), en: z.string()}), color: z.string().optional(), elementos})).optional(),
    },
  }, async (a) => {
    const p = await proyectoActual();
    const ahora = new Date();
    ahora.setUTCMinutes(0, 0, 0);
    const viaje = a.viaje?.length ? a.viaje : ['mapa', 'globo', 'orbitas', 'luna'];
    const tramo = a.tramo ?? 4, pausa = a.pausa ?? 1.5;
    const desde = a.desde ?? 0;
    const dur = viaje.length * pausa + (viaje.length - 1) * tramo;
    const hasta = Math.round((desde + dur + 1) * 100) / 100;
    if (hasta > p.duracion) p.duracion = Math.ceil(hasta);
    const id = `espacio-${Math.random().toString(36).slice(2, 8)}`;
    p.elementos.push({id, tipo: 'espacio', nombre: p.opciones?.idioma === 'en' ? 'Trip to space' : 'Viaje al espacio', desde, hasta, fundido: 0.8,
      fecha: a.fecha && !Number.isNaN(Date.parse(a.fecha)) ? new Date(Date.parse(a.fecha)).toISOString() : ahora.toISOString(), viaje,
      orbitas: a.orbitas ?? ['leo', 'iss', 'geo', 'transferencia-luna'], tramo, pausa, velocidad: a.velocidad ?? 600, rotulos: true, leyenda: true,
      ...(a.origen ? {origen: a.origen} : {}), ...(a.zoomOrigen != null ? {zoomOrigen: a.zoomOrigen} : {}), ...(a.objetos ? {objetos: a.objetos} : {}),
      capas: Object.fromEntries(Object.entries({...CAPAS_NUEVAS, ...(a.capas ?? {})}).map(([k, v]) => [k, typeof v === 'boolean' ? {on: v} : v]))});
    anadirCreditos(p, FUENTES[p.opciones?.idioma === 'en' ? 'en' : 'es']);
    await cargar(p);
    return texto({id, desde, hasta, duracion_viaje: dur, paradas: viaje.map((x, i) => ({parada: x, llega: +(desde + i * (pausa + tramo)).toFixed(2)})),
      fuente: p.fuente, nota: 'Mira el resultado con vista_previa en los segundos de llegada de cada parada.'});
  });

  servidor.registerTool('posicion_orbital', {
    title: 'Posición orbital',
    description: 'Elementos orbitales → posición (km, marco ecuatorial J2000 centrado en la Tierra), altitud y periodo, ' +
      'propagación kepleriana (sin J2 ni rozamiento: ilustrativa). Ej.: ISS {altitud: 400, i: 51.6}; GEO {a: 42164}.',
    inputSchema: {elementos, fecha: z.string().optional()},
  }, async ({elementos: el, fecha}) => {
    const ms = fecha ? Date.parse(fecha) : Date.now();
    const r = posicionKepler(el, ms);
    return texto({posicion_km: r.pos.map((v) => +v.toFixed(1)), radio_km: +r.radio.toFixed(1), altitud_km: +r.altitud.toFixed(1),
      periodo_min: +r.periodoMin.toFixed(2), fuente: 'μ Tierra 398 600,4418 km³/s² (IERS 2010); radio ecuatorial 6378,137 km (NASA)'});
  });

  servidor.registerTool('efemerides_espacio', {
    title: 'Efemérides', description: 'Distancias Tierra–Luna, Tierra–Marte y Tierra–Sol en una fecha (km), con fuente.',
    inputSchema: {fecha: z.string().optional()},
  }, async ({fecha}) => {
    const f = fecha ? new Date(Date.parse(fecha)) : new Date();
    return texto({fecha: f.toISOString(), luna_km: Math.round(SEG(GeoMoon(f))), marte_km: Math.round(SEG(GeoVector(Body.Mars, f, false))),
      sol_km: Math.round(SEG(GeoVector(Body.Sun, f, false))), fuente: 'astronomy-engine 2.1.19 (MIT), comprobado con JPL Horizons (±2 %)'});
  });
};
