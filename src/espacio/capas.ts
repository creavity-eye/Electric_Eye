// Capas de la escena espacial: cada una se enciende, se apaga y se anima en el tiempo (entra/sale, en segundos desde el
// inicio del elemento, con un fundido). Sin Three.js: lo usan el editor, el MCP, la escena y las pruebas.
import type {Texto} from './datos';
import {GRUPOS, IDS_GRUPO, type IdGrupo} from './satelites';

export type IdCapa = 'diaNoche' | 'nubes' | 'luces' | 'atmosfera' | 'estrellas' | 'luna' | 'capasOrbitales' | 'vanAllen'
  | `sat-${IdGrupo}` | 'etiquetas' | 'leyenda' | 'reloj';

/** Estado de una capa: encendida o no y, si se anima, cuándo entra y sale (s desde el inicio del elemento). */
export type CapaEspacio = {on: boolean; entra?: number; sale?: number};

export type FichaCapa = {id: IdCapa; seccion: 'tierra' | 'referencia' | 'satelites' | 'cielo' | 'textos'; nombre: Texto; ayuda: Texto; color?: string};

export const SECCIONES: Record<FichaCapa['seccion'], Texto> = {
  tierra: {es: 'Tierra', en: 'Earth'},
  referencia: {es: 'Órbitas de referencia', en: 'Reference orbits'},
  satelites: {es: 'Satélites reales (CelesTrak · SGP4)', en: 'Real satellites (CelesTrak · SGP4)'},
  cielo: {es: 'Cielo', en: 'Sky'},
  textos: {es: 'Textos', en: 'Text'},
};

export const CAPAS: FichaCapa[] = [
  {id: 'diaNoche', seccion: 'tierra', nombre: {es: 'Día y noche', en: 'Day and night'}, ayuda: {es: 'Terminador con la luz del Sol de la fecha', en: 'Terminator lit by the Sun of the date'}},
  {id: 'nubes', seccion: 'tierra', nombre: {es: 'Nubes (VIIRS)', en: 'Clouds (VIIRS)'}, ayuda: {es: 'Nubes reales de un día, NASA GIBS', en: 'Real clouds of one day, NASA GIBS'}},
  {id: 'luces', seccion: 'tierra', nombre: {es: 'Luces nocturnas', en: 'City lights'}, ayuda: {es: 'Black Marble, NASA', en: 'Black Marble, NASA'}},
  {id: 'atmosfera', seccion: 'tierra', nombre: {es: 'Atmósfera', en: 'Atmosphere'}, ayuda: {es: 'Halo con la sombra de la Tierra', en: 'Glow with the Earth shadow'}},
  {id: 'capasOrbitales', seccion: 'referencia', nombre: {es: 'LEO · MEO · GEO', en: 'LEO · MEO · GEO'}, ayuda: {es: 'Regiones orbitales (ESA)', en: 'Orbital regions (ESA)'}},
  {id: 'vanAllen', seccion: 'referencia', nombre: {es: 'Cinturones de Van Allen', en: 'Van Allen belts'}, ayuda: {es: 'Dipolo inclinado, alturas de la NASA', en: 'Tilted dipole, NASA altitudes'}},
  ...IDS_GRUPO.map((g): FichaCapa => ({id: `sat-${g}`, seccion: 'satelites', nombre: GRUPOS[g].nombre, color: GRUPOS[g].color,
    ayuda: {es: `Grupo «${GRUPOS[g].celestrak}» de CelesTrak`, en: `CelesTrak group “${GRUPOS[g].celestrak}”`}})),
  {id: 'luna', seccion: 'cielo', nombre: {es: 'Luna', en: 'Moon'}, ayuda: {es: 'En su sitio de la fecha', en: 'Where it is on the date'}},
  {id: 'estrellas', seccion: 'cielo', nombre: {es: 'Estrellas', en: 'Stars'}, ayuda: {es: 'Yale Bright Star Catalogue', en: 'Yale Bright Star Catalogue'}},
  {id: 'etiquetas', seccion: 'textos', nombre: {es: 'Etiquetas', en: 'Labels'}, ayuda: {es: 'Nombres de órbitas, cuerpos y satélites', en: 'Names of orbits, bodies and satellites'}},
  {id: 'leyenda', seccion: 'textos', nombre: {es: 'Título y leyenda', en: 'Title and legend'}, ayuda: {es: 'Leyenda viva con los grupos a la vista', en: 'Live legend of visible groups'}},
  {id: 'reloj', seccion: 'textos', nombre: {es: 'Reloj de simulación', en: 'Simulation clock'}, ayuda: {es: 'Fecha y hora UTC simuladas', en: 'Simulated UTC date and time'}},
];
export const IDS_CAPA = CAPAS.map((c) => c.id);

/** Capas de un viaje nuevo (editor, MCP). */
export const CAPAS_NUEVAS: Partial<Record<IdCapa, CapaEspacio>> = {
  diaNoche: {on: true}, nubes: {on: true}, luces: {on: true}, atmosfera: {on: true}, estrellas: {on: true}, luna: {on: true},
  capasOrbitales: {on: true}, vanAllen: {on: false}, 'sat-estaciones': {on: true}, 'sat-starlink': {on: true}, 'sat-oneweb': {on: false},
  'sat-gps': {on: true}, 'sat-galileo': {on: true}, 'sat-glonass': {on: true}, 'sat-beidou': {on: true}, 'sat-geo': {on: true},
  'sat-meteo': {on: false}, 'sat-ciencia': {on: false}, etiquetas: {on: true}, leyenda: {on: true}, reloj: {on: true},
};
/** Elementos guardados antes de las capas: lo que se veía entonces (sin satélites reales ni regiones). */
const LEGADO = new Set<IdCapa>(['diaNoche', 'nubes', 'luces', 'atmosfera', 'estrellas', 'luna', 'etiquetas', 'leyenda']);

export const FUNDIDO_CAPA = 0.6;

/** Peso 0…1 de una capa en el segundo local (desde el inicio del elemento). */
export const pesoCapa = (capas: Partial<Record<IdCapa, CapaEspacio>> | undefined, id: IdCapa, local: number) => {
  const c = capas ? capas[id] : undefined;
  if (!capas) return LEGADO.has(id) ? 1 : 0;
  if (!c?.on) return 0;
  const a = c.entra ?? -Infinity, b = c.sale ?? Infinity;
  const k = Math.min((local - a) / FUNDIDO_CAPA, (b - local) / FUNDIDO_CAPA);
  return Math.max(0, Math.min(1, k));
};

export const normalizarCapas = (v: unknown): Partial<Record<IdCapa, CapaEspacio>> | undefined => {
  if (!v || typeof v !== 'object') return undefined;
  const r: Partial<Record<IdCapa, CapaEspacio>> = {};
  for (const id of IDS_CAPA) {
    const c = (v as Record<string, unknown>)[id];
    if (typeof c === 'boolean') r[id] = {on: c};
    else if (c && typeof c === 'object') {
      const o = c as CapaEspacio;
      const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, x) : undefined);
      r[id] = {on: Boolean(o.on), ...(num(o.entra) != null ? {entra: num(o.entra)} : {}), ...(num(o.sale) != null ? {sale: num(o.sale)} : {})};
    } else r[id] = {on: false};
  }
  return r;
};
