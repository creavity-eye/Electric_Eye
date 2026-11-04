// Datos del espacio: constantes físicas, órbitas del catálogo y mecánica orbital (elementos → posición, Hohmann).
// Sin dependencias del navegador ni de Three.js: lo usan la escena (src/espacio/escena.ts), las pruebas
// (scripts/prueba-espacio-base.mjs) y otras ramas (lanzamiento, estaciones) a través de src/espacio/index.ts.
// Cada número lleva su fuente; las fuentes completas están en docs/ESPACIO.md.

// ── Constantes (NASA NSSDCA Planetary Fact Sheets, consultadas el 04-11-2026; Sol: IAU 2015 B3) ─────────────────

/** Radio medio volumétrico de la Tierra (km). NASA Earth Fact Sheet: 6371,000. */
export const RADIO_TIERRA = 6371.0;
/** Radio ecuatorial de la Tierra (km), el de referencia para «altitud sobre la superficie». NASA Earth Fact Sheet: 6378,137. */
export const RADIO_TIERRA_ECUATORIAL = 6378.137;
/** Radio medio de la Luna (km). NASA Moon Fact Sheet: 1737,4. */
export const RADIO_LUNA = 1737.4;
/** Radio medio de Marte (km). NASA Mars Fact Sheet: 3389,5. */
export const RADIO_MARTE = 3389.5;
/** Radio nominal del Sol (km). Resolución IAU 2015 B3: 695 700. */
export const RADIO_SOL = 695700;
/** Parámetro gravitatorio de la Tierra (km³/s²). IERS Conventions 2010 / WGS 84: 398 600,4418 (NASA: 0,39860·10⁶). */
export const MU_TIERRA = 398600.4418;
/** Parámetro gravitatorio del Sol (km³/s²). IAU 2009/2015: 1,32712440018·10¹¹. */
export const MU_SOL = 1.32712440018e11;
/** Unidad astronómica (km). IAU 2012 B2: 149 597 870,7. */
export const UA = 149597870.7;
/** Semieje mayor de la órbita de la Luna (km). NASA Moon Fact Sheet: 0,3844·10⁶. */
export const SEMIEJE_LUNA = 384400;
/** Semieje mayor de Marte (UA). NASA Mars Fact Sheet (J2000): 1,52366231. */
export const SEMIEJE_MARTE_UA = 1.52366231;

// ── Textos ES/EN ───────────────────────────────────────────────────────────────

export type Idioma = 'es' | 'en';
export type Texto = {es: string; en: string};
export const tx = (t: Texto, idioma: Idioma) => (idioma === 'en' ? t.en : t.es);

/** Cifra con el separador de miles del idioma (es: espacio fino «35 786»; en: coma «35,786»). */
export const cifra = (n: number, idioma: Idioma, decimales = 0) => {
  const s = n.toLocaleString(idioma === 'en' ? 'en-US' : 'es-ES', {minimumFractionDigits: decimales, maximumFractionDigits: decimales, useGrouping: true});
  // es-ES no agrupa los números de 4 cifras (2000) y usa punto: la norma (RAE, SI) pide espacio fino.
  return idioma === 'en' ? s : n.toFixed(decimales).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
};

export const NOMBRES_CUERPO: Record<'tierra' | 'luna' | 'marte' | 'sol', Texto> = {
  tierra: {es: 'Tierra', en: 'Earth'},
  luna: {es: 'Luna', en: 'Moon'},
  marte: {es: 'Marte', en: 'Mars'},
  sol: {es: 'Sol', en: 'Sun'},
};

// ── Elementos orbitales → posición ─────────────────────────────────────────────

/**
 * Elementos keplerianos clásicos. Ángulos en grados; distancias en km. El plano de referencia es el ecuador de la
 * Tierra (marco EQJ, J2000) para órbitas terrestres y la eclíptica J2000 para órbitas solares (`centro: 'sol'`).
 */
export type ElementosOrbitales = {
  centro?: 'tierra' | 'sol';
  /** Semieje mayor (km). Alternativa: `altitud` (km sobre el radio ecuatorial) para órbitas circulares. */
  a?: number;
  altitud?: number;
  /** Excentricidad (0 circular). */
  e?: number;
  /** Inclinación (°). */
  i?: number;
  /** Longitud del nodo ascendente (°). */
  raan?: number;
  /** Argumento del perigeo (°). */
  argPerigeo?: number;
  /** Anomalía media en la época (°). */
  anomaliaMedia?: number;
  /** Época de los elementos (ms Unix). Sin ella, la fecha de la escena. */
  epoca?: number;
};

export const muDe = (el: ElementosOrbitales) => (el.centro === 'sol' ? MU_SOL : MU_TIERRA);
export const semieje = (el: ElementosOrbitales) => el.a ?? RADIO_TIERRA_ECUATORIAL + (el.altitud ?? 400);
/** Periodo orbital (s): 2π·√(a³/μ). */
export const periodo = (el: ElementosOrbitales) => 2 * Math.PI * Math.sqrt(semieje(el) ** 3 / muDe(el));

const RAD = Math.PI / 180;

/** Resuelve la ecuación de Kepler M = E − e·sin E (Newton; e < 1). */
export const anomaliaExcentrica = (M: number, e: number) => {
  let E = e < 0.8 ? M : Math.PI;
  for (let k = 0; k < 30; k++) {
    const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-12) break;
  }
  return E;
};

/** Matriz perifocal → marco de referencia (columnas P y Q) para i, Ω, ω. */
const ejesPerifocales = (el: ElementosOrbitales) => {
  const i = (el.i ?? 0) * RAD, O = (el.raan ?? 0) * RAD, w = (el.argPerigeo ?? 0) * RAD;
  const cO = Math.cos(O), sO = Math.sin(O), ci = Math.cos(i), si = Math.sin(i), cw = Math.cos(w), sw = Math.sin(w);
  const P: [number, number, number] = [cO * cw - sO * sw * ci, sO * cw + cO * sw * ci, sw * si];
  const Q: [number, number, number] = [-cO * sw - sO * cw * ci, -sO * sw + cO * cw * ci, cw * si];
  return {P, Q};
};

/** Posición (km, respecto al centro) en la anomalía excéntrica E. */
export const posicionEnAnomalia = (el: ElementosOrbitales, E: number): [number, number, number] => {
  const a = semieje(el), e = el.e ?? 0;
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const {P, Q} = ejesPerifocales(el);
  return [P[0] * x + Q[0] * y, P[1] * x + Q[1] * y, P[2] * x + Q[2] * y];
};

/**
 * Posición de un objeto en órbita en el instante `ms` (ms Unix), en km respecto al centro (Tierra: marco EQJ; Sol:
 * eclíptica J2000). Propagación kepleriana pura (sin J2 ni rozamiento): sirve para ilustrar, no para seguir un satélite
 * real (para eso, TLE + SGP4).
 */
export const posicionOrbital = (el: ElementosOrbitales, ms: number, epocaPorDefecto = ms): [number, number, number] => {
  const n = (2 * Math.PI) / periodo(el);
  const dt = (ms - (el.epoca ?? epocaPorDefecto)) / 1000;
  const M = ((el.anomaliaMedia ?? 0) * RAD + n * dt) % (2 * Math.PI);
  return posicionEnAnomalia(el, anomaliaExcentrica(M, el.e ?? 0));
};

/** Puntos de la elipse completa (o del arco E0→E1), para dibujar la órbita. */
export const trazaOrbita = (el: ElementosOrbitales, n = 256, E0 = 0, E1 = 2 * Math.PI) =>
  Array.from({length: n + 1}, (_, k) => posicionEnAnomalia(el, E0 + ((E1 - E0) * k) / n));

/**
 * Transferencia de Hohmann entre dos órbitas circulares coplanarias de radios r1 < r2 (km) alrededor de μ:
 * semieje, excentricidad, tiempo de vuelo (s, media elipse) e impulsos (km/s). Vallado, «Fundamentals of
 * Astrodynamics and Applications», 4.ª ed., alg. 36.
 */
export const hohmann = (r1: number, r2: number, mu: number) => {
  const a = (r1 + r2) / 2;
  const v1 = Math.sqrt(mu / r1), v2 = Math.sqrt(mu / r2);
  const vp = Math.sqrt(mu * (2 / r1 - 1 / a)), va = Math.sqrt(mu * (2 / r2 - 1 / a));
  return {a, e: (r2 - r1) / (r2 + r1), tiempo: Math.PI * Math.sqrt(a ** 3 / mu), dv1: vp - v1, dv2: v2 - va};
};

// ── Catálogo de órbitas ────────────────────────────────────────────────────────

export type IdOrbita = 'leo' | 'iss' | 'geo' | 'transferencia-luna' | 'transferencia-marte';
export const IDS_ORBITA: IdOrbita[] = ['leo', 'iss', 'geo', 'transferencia-luna', 'transferencia-marte'];

export type OrbitaCatalogo = {
  id: IdOrbita;
  nombre: Texto;
  /** Rótulo corto para el mapa (con la altura). */
  rotulo: Texto;
  color: string;
  /** Elementos (los de las transferencias se completan con la fecha: dependen de dónde están la Luna y la Tierra). */
  elementos: ElementosOrbitales;
  /** Trayectoria típica (Hohmann ideal), no la de una misión concreta. */
  tipica?: boolean;
  fuente: string;
};

/** Altura de aparcamiento de las transferencias (km): la de la mayoría de inyecciones translunares (Apolo: ~185 km). */
export const ALTURA_APARCAMIENTO = 185;
const H_LUNA = hohmann(RADIO_TIERRA_ECUATORIAL + ALTURA_APARCAMIENTO, SEMIEJE_LUNA, MU_TIERRA);
const H_MARTE = hohmann(UA, SEMIEJE_MARTE_UA * UA, MU_SOL);
/** Días de vuelo de las transferencias de Hohmann (≈ 5,0 d a la Luna, ≈ 259 d a Marte). */
export const DIAS_TRANSFERENCIA_LUNA = H_LUNA.tiempo / 86400;
export const DIAS_TRANSFERENCIA_MARTE = H_MARTE.tiempo / 86400;

export const ORBITAS: Record<IdOrbita, OrbitaCatalogo> = {
  leo: {
    id: 'leo', color: '#7DD3FC',
    nombre: {es: 'Órbita baja (LEO)', en: 'Low Earth orbit (LEO)'},
    rotulo: {es: 'Órbita baja · por debajo de 2000 km', en: 'Low Earth orbit · below 2,000 km'},
    // Una LEO genérica a 550 km y 53° (la altura y la inclinación de la primera capa de Starlink, FCC SAT-MOD-20200417-00037).
    elementos: {altitud: 550, i: 53, raan: 20},
    fuente: 'ESA, «Types of orbits» (LEO por debajo de 2000 km); ejemplo a 550 km y 53°: FCC SAT-MOD-20200417-00037',
  },
  iss: {
    id: 'iss', color: '#FBBF24',
    nombre: {es: 'Estación Espacial Internacional', en: 'International Space Station'},
    rotulo: {es: 'ISS · ~400 km · 51,6°', en: 'ISS · ~400 km · 51.6°'},
    elementos: {altitud: 400, i: 51.6, raan: 130},
    fuente: 'NASA, «International Space Station» (reference): altitud 370–460 km, inclinación 51,6°; NASA Earth Observatory, «Catalog of Earth Satellite Orbits»: 51,6397°',
  },
  geo: {
    id: 'geo', color: '#C084FC',
    nombre: {es: 'Órbita geoestacionaria (GEO)', en: 'Geostationary orbit (GEO)'},
    rotulo: {es: 'Geoestacionaria · 35 786 km', en: 'Geostationary · 35,786 km'},
    elementos: {a: 42164, i: 0},
    fuente: 'ESA, «Types of orbits»: 35 786 km; NASA Earth Observatory: 42 164 km desde el centro de la Tierra',
  },
  'transferencia-luna': {
    id: 'transferencia-luna', color: '#E5E7EB', tipica: true,
    nombre: {es: 'Transferencia a la Luna', en: 'Transfer to the Moon'},
    rotulo: {es: 'A la Luna · trayectoria típica · ~5 días', en: 'To the Moon · typical trajectory · ~5 days'},
    elementos: {a: H_LUNA.a, e: H_LUNA.e},
    fuente: 'Hohmann ideal desde 185 km hasta 384 400 km (Vallado, alg. 36); sin la gravedad de la Luna. Apolo tardó ~3 días',
  },
  'transferencia-marte': {
    id: 'transferencia-marte', color: '#FB923C', tipica: true, elementos: {centro: 'sol', a: H_MARTE.a, e: H_MARTE.e},
    nombre: {es: 'Transferencia a Marte', en: 'Transfer to Mars'},
    rotulo: {es: 'A Marte · Hohmann, trayectoria típica · ~259 días', en: 'To Mars · Hohmann, typical trajectory · ~259 days'},
    fuente: 'Hohmann ideal entre 1 UA y 1,524 UA (Vallado, alg. 36; NASA Mars Fact Sheet); no es la ventana de lanzamiento real de esa fecha',
  },
};

// ── Paradas de la cámara ───────────────────────────────────────────────────────

/** Planos del viaje: del mapa al globo, a las órbitas, al sistema Tierra-Luna y al de Tierra-Marte. */
export type ParadaEspacio = 'mapa' | 'globo' | 'orbitas' | 'luna' | 'marte';
export const PARADAS: ParadaEspacio[] = ['mapa', 'globo', 'orbitas', 'luna', 'marte'];
export const NOMBRES_PARADA: Record<ParadaEspacio, Texto> = {
  mapa: {es: 'Mapa (punto de partida)', en: 'Map (starting point)'},
  globo: {es: 'Globo terrestre', en: 'Globe'},
  orbitas: {es: 'Órbitas de la Tierra', en: 'Earth orbits'},
  luna: {es: 'Tierra y Luna', en: 'Earth and Moon'},
  marte: {es: 'Tierra y Marte', en: 'Earth and Mars'},
};
