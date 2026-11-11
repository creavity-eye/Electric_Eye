// Catálogo único de piezas 3D: todo lo que el mapa sabe construir, con su nombre en español, su familia, su país de
// origen y sus usuarios, sus medidas reales, el tamaño con que se ve en el mapa, si vuela o navega y los nombres
// con que se la puede pedir (comunes, en español y en inglés). Lo usan:
//   · src/modelos3d.ts — registra cada pieza en CONSTRUCTORES (con la pintura del país, `pais`) y toma de aquí el
//     tamaño, la altura de vuelo y si es naval.
//   · src/main.ts — el selector de modelo del editor (agrupado por familia, con búsqueda).
//   · servidor/catalogo3d.json — la copia para el chat y el MCP, generada desde este archivo por
//     scripts/generar-catalogo3d.mjs (se regenera sola en `npm run build` y al arrancar el MCP si está vieja).
//
// ── Cómo añadir una familia ──────────────────────────────────────────────────────────
// Una línea en FAMILIAS (más abajo), con el adaptador que corresponda al formato del módulo:
//   armas(ARMAS_XXX, 'Etiqueta')                     Record<string, Arma> ({nombre, tipo, origen, paises, metros, crear(pais)})
//   monumentos(MONUMENTOS_XXX, 'Región')             Record<string, {nombre, ciudad, metros, crear, en?, rumbo?}>
//   civiles(XXX, 'Grupo', {nombres, tamanos, ...})   Record<string, () => THREE.Group> o de objetos {nombre, crear, metros?}
// y su import arriba. Nada más: el editor, el render y (tras `npm run build`) el chat la conocen. Opcional: sinónimos
// propios en SINONIMOS (por clave) o en un campo `sinonimos: string[]` de cada pieza; la posición real de un monumento
// sale del registro de la ciudad 3D (src/hitos-registro.ts: añádelo allí si falta) o de su campo `en`. Las claves deben ser únicas en todo el catálogo: si una nueva
// coincide con otra ya registrada, la primera manda y la consola lo avisa (y el generador falla).
// Prioridad de nombres: clave exacta > nombres y sinónimos de piezas de país > los de las genéricas (color del bando).
// Así el F-35 propio (ARMAS_AVIONES_OCCIDENTE, con 'f-35', 'f-35i', 'adir'… en SINONIMOS) gana al caza genérico `avion`.
import type * as THREE from 'three';
import {ARMAS_MISILES} from './armas-misiles';
import {ARMAS_MISILES_PAISES} from './armas-misiles-paises';
import {ARMAS_BLINDADOS} from './armas-blindados';
import {ARMAS_TERRESTRES_PAISES} from './armas-terrestres-paises';
import {ARMAS_BUQUES} from './armas-buques';
import {ARMAS_NAVALES_PAISES} from './armas-navales-paises';
import {ARMAS_AVIONES_ORIENTE} from './armas-aviones-oriente';
import {ARMAS_AVIONES_OCCIDENTE} from './armas-aviones-occidente';
import {animarRotores, ARMAS_AEREO_DEFENSA} from './armas-aereo-defensa';
import {ARMAS_PAISES_HUECOS} from './armas-paises-huecos';
import {ARMAS_HELIS_SUBS} from './armas-helis-subs';
import {ARMAS_APROX_2} from './armas-aprox-2';
import {EJERCITOS_ANTIGUOS} from './ejercitos-antiguos';
import {MONUMENTOS_AA} from './monumentos-asia-africa';
import {MONUMENTOS_AE} from './monumentos-america-europa';
import {MONUMENTOS_MAS_ASIA} from './monumentos-mas-asia';
import {MONUMENTOS_MAS_ORIENTE_AFRICA} from './monumentos-mas-oriente-africa';
import {MONUMENTOS_MAS_EUROPA} from './monumentos-mas-europa';
import {MONUMENTOS_MAS_AMERICA} from './monumentos-mas-america';
import {MONUMENTOS_MAS_FALTAN} from './monumentos-mas-faltan';
import {ALTURA_CIVIL_CIUDAD, CIVILES_CIUDAD, NOMBRES_CIVIL_CIUDAD, TAMANO_CIVIL_CIUDAD} from './modelos-civiles-ciudad';
import {animarEnergia, ENERGIA, MARINAS_ENERGIA, NOMBRES_ENERGIA, TAMANO_RELATIVO_ENERGIA} from './modelos-civiles-energia';
import {CIVILES_TRANSPORTE, MEDIDAS_CIVIL, NOMBRES_CIVIL, TAMANO_RELATIVO_CIVIL} from './modelos-civiles-transporte';
import {NUEVOS, TAMANO_NUEVOS} from './modelos-nuevos';
import {FERROCARRILES_HISTORICOS} from './ferrocarriles-historicos';
import {OBJETOS_TECNICOS} from './objetos-tecnicos';
import {REALES, TAMANO_RELATIVO} from './modelos-reales';
import {claveHito, HITOS} from './hitos-registro';
import {KIT_URBANO} from './kit-urbano';
import {ESTACIONES, type Puerto} from './estaciones-espaciales';
import {CIUDADES_EN, describirPieza3d, GRUPOS_EN, NOMBRES_EN} from './catalogo3d-en';
import {PIEZAS_INFRA} from './espacio-infra/cohetes3d';
import {NOTAS_EN} from './notas-en';
import {aplicarAcabadoPBR} from './acabado-pbr';
// Familias que están terminando otros equipos: descomentar el import y su línea en FAMILIAS.

export type TipoArma = 'avion' | 'helicoptero' | 'blindado' | 'buque' | 'submarino' | 'misil' | 'defensa' | 'lanzador' | 'dron';
export type Familia = 'militar' | 'civil' | 'monumento';

export type Pieza3d = {
  clave: string;
  nombre: string;
  /** Nombre en inglés (src/catalogo3d-en.json, revisado); se rellena al construir el catálogo. */
  nombre_en?: string;
  /** Descripción corta en español y en inglés (src/catalogo3d-en.ts, describirPieza3d). */
  descripcion?: string;
  descripcion_en?: string;
  /** Cohetes: diámetro del cuerpo (m); `metros` es la caja total (cofia, aletas, aceleradores, patas). */
  diametro?: number;
  /** Grupo y ciudad en inglés. */
  grupo_en?: string;
  ciudad_en?: string;
  familia: Familia;
  /** Militar: el tipo de arma. Civil y monumentos: el grupo de su módulo ('energia', 'transporte'…). */
  tipo: string;
  /** Rótulo del grupo en el selector del editor ('Aviones de combate', 'Energía', 'Asia y Oriente Medio'…). */
  grupo: string;
  /** País que la fabrica (ISO-3), si aplica. */
  origen?: string;
  /** Países que la usan (ISO-3). Vacío = genérica o civil. */
  paises: string[];
  /** [largo, ancho, alto] reales en metros, si se conocen. */
  metros?: [number, number, number];
  /** Tamaño relativo en el mapa (1 ≈ unos 70 px de largo; caza 0,62, destructor 1,1, portaaviones 1,45). */
  tam: number;
  vuela: boolean;
  naval: boolean;
  /** Altura de vuelo en largos de la pieza (0 = en tierra o en el agua). */
  altura: number;
  /** true si `crear(pais)` cambia la pintura según el país (arsenal por país). */
  pintura: boolean;
  /** Genérica con el color del bando (src/modelos-reales.ts): pierde ante una pieza de país con el mismo sinónimo. */
  generica?: boolean;
  /** Ejércitos de época (src/ejercitos-antiguos.ts): `crear(_, color)` tiñe túnicas, escudos, velas y paños con el bando. */
  bando?: boolean;
  /** Antigüedad, Edad Media o Edad Moderna (piezas de época). */
  epoca?: string;
  /** Ferrocarriles históricos (src/ferrocarriles-historicos.ts): años en que la pieza existió así; fuera de ellos no se usa. */
  periodo?: [number, number];
  /** De dónde salen medidas y colores (y su referencia visual). */
  fuente?: string;
  /** `fuente` in English (same numbers, names and citations). */
  fuente_en?: string;
  /** Monumentos: posición real [lon, lat], ciudad y rumbo de su eje. */
  en?: [number, number];
  ciudad?: string;
  rumbo?: number;
  /** Licencia del modelo cuando no es propio (p. ej. el de NASA de la ISS), en español y en inglés. */
  licencia?: string;
  licencia_en?: string;
  /** Estaciones espaciales: puertos de acoplamiento reales (posición en el marco de la pieza, m) y órbita de referencia. */
  puertos?: Puerto[];
  orbita?: {inclinacionGrados: number; altitudKm: [number, number]; fuente: string; fuente_en: string};
  /** Aclaración que el chat debe conocer (p. ej. «Haj Qasem usa el modelo del Fateh-110»). */
  nota?: string;
  /** `nota` in English (src/notas-en.ts). */
  nota_en?: string;
  sinonimos: string[];
  crear: (pais?: string, color?: string) => THREE.Group;
  /** Animación propia (rotores, balizas…) en el instante t (s). */
  animar?: (o: THREE.Object3D, t: number) => void;
};

// ── Tamaño en el mapa a partir de las medidas reales ─────────────────────────────────
// Las piezas se ven con un tamaño en pantalla (unos 70 px × tam), no a escala de mundo: un caza de 16 m sería un
// punto junto a un país. La escala real se conserva comprimida (potencia < 1) y anclada en las piezas de siempre:
// un portaaviones queda mayor que un destructor, este que un caza, y un monumento crece con su altura.
const acotar = (x: number, a: number, b: number) => Math.round(Math.min(b, Math.max(a, x)) * 100) / 100;
const TAM_TIPO: Record<string, [ref: number, tam: number, exp: number, min: number, max: number]> = {
  avion: [15.7, 0.62, 0.5, 0.45, 1.25], // F-35 de modelos-reales: 0,62
  helicoptero: [17.7, 0.7, 0.5, 0.45, 0.9],
  dron: [11, 0.5, 0.4, 0.35, 0.8],
  blindado: [9.8, 0.8, 0.4, 0.55, 1.0], // Abrams: 0,8
  lanzador: [10, 0.8, 0.4, 0.55, 1.25],
  defensa: [10, 0.8, 0.4, 0.55, 1.15],
  buque: [155, 1.1, 0.45, 0.45, 1.55], // Arleigh Burke: 1,1; Nimitz (333 m): 1,45; drones navales (5–6 m): 0,45
  submarino: [115, 0.95, 0.45, 0.7, 1.2], // Virginia: 0,95
  misil: [5.6, 0.5, 0.35, 0.4, 0.9], // Tomahawk: 0,5
  monumento: [300, 1.3, 0.35, 0.7, 2.2],
  civil: [20, 0.8, 0.3, 0.3, 1.9], // mínimo 0,3: con 0,45 un hidrante (0,9 m) salía como una bicicleta (1,9 m)
  // Ejércitos de época: una formación (fragmento de 10–30 m de frente) se ve como un carro; un caballero suelto no existe.
  infanteria: [12, 0.85, 0.35, 0.65, 1.15],
  caballeria: [9, 0.85, 0.35, 0.6, 1.1],
  maquina: [5, 0.7, 0.35, 0.5, 1.0],
  fortificacion: [60, 1.2, 0.35, 0.8, 1.5],
  estandarte: [3.3, 0.55, 0.3, 0.4, 0.7],
};
/**
 * Tamaño relativo de una pieza por su tipo y sus metros. Se escala la dimensión con que el modelo está normalizado
 * (largo 1): el largo en armas y buques; la mayor en monumentos y piezas civiles (una farola o una torre se normalizan
 * por su altura). En lo que vuela, la mayor en planta: un ala volante (B-2, 21 m de largo y 52 de envergadura) o un dron
 * de ala larga se medían por su largo y salían más anchos en pantalla que un destructor o que un caza (prueba del
 * catálogo, docs/diagnosticos/qa-catalogo.md); ahora su envergadura sigue la escala y el largo queda en proporción.
 */
export const tamPorMetros = (tipo: string, metros?: [number, number, number]) => {
  const [ref, base, exp, min, max] = TAM_TIPO[tipo] ?? TAM_TIPO.civil;
  if (!metros) return base;
  if (tipo === 'monumento' || !TAM_TIPO[tipo] || tipo === 'civil' || tipo === 'estandarte') return acotar(base * Math.pow(Math.max(0.1, Math.max(...metros)) / ref, exp), min, max);
  // Lo que vuela y las formaciones de época, por su mayor medida en planta (una falange es más ancha que honda).
  const planta = ['avion', 'dron', 'helicoptero', 'infanteria', 'caballeria', 'fortificacion', 'maquina'].includes(tipo)
    ? Math.max(metros[0], metros[1]) : metros[0];
  const t = acotar(base * Math.pow(Math.max(0.1, planta) / ref, exp), min, max);
  return Math.round((t * metros[0]) / planta * 100) / 100;
};

/** Altura de vuelo (en largos) por tipo: la de las piezas genéricas de src/modelos3d.ts. */
const ALTURA_TIPO: Record<string, number> = {avion: 0.75, helicoptero: 0.4, dron: 0.45, misil: 0.55};

const GRUPO_ARMA: Record<string, string> = {
  avion: 'Aviones', helicoptero: 'Helicópteros', dron: 'Drones', blindado: 'Blindados y carros', buque: 'Buques',
  submarino: 'Submarinos', misil: 'Misiles', defensa: 'Defensa antiaérea', lanzador: 'Lanzadores de misiles',
};

/** Ejércitos de época (src/ejercitos-antiguos.ts): grupo por época; los estandartes, aparte. Se tiñen con el bando. */
const epoca = (lista: typeof EJERCITOS_ANTIGUOS): Pieza3d[] => Object.entries(lista).map(([clave, a]): Pieza3d => ({
  clave, nombre: a.nombre, familia: 'militar', tipo: a.tipo, grupo: a.tipo === 'estandarte' ? 'Estandartes de época' : `Ejércitos de época: ${a.epoca}`,
  origen: a.origen, paises: [], metros: a.metros, tam: tamPorMetros(a.tipo, a.metros), vuela: false, naval: a.tipo === 'buque',
  altura: 0, pintura: false, bando: true, epoca: a.epoca, nota: a.nota, sinonimos: a.sinonimos,
  crear: (_pais, color) => a.crear(undefined, color)}));

// ── Adaptadores (uno por formato de módulo) ──────────────────────────────────────────

type Arma = {nombre: string; tipo: string; origen: string; paises: string[]; metros: [number, number, number];
  crear: (pais?: string) => THREE.Group; sinonimos?: string[]; animar?: (o: THREE.Object3D, t: number) => void; pintura?: false};

/** Arsenal por país (API Arma): la pintura sale de `crear(pais)`. */
const armas = (lista: Record<string, Arma>, _etiqueta: string): Pieza3d[] => Object.entries(lista).map(([clave, a]): Pieza3d => {
  const vuela = a.tipo === 'avion' || a.tipo === 'helicoptero' || a.tipo === 'misil' || a.tipo === 'dron';
  return {clave, nombre: a.nombre, familia: 'militar', tipo: a.tipo, grupo: GRUPO_ARMA[a.tipo] ?? a.tipo, origen: a.origen,
    paises: a.paises, metros: a.metros, tam: tamPorMetros(a.tipo, a.metros), vuela, naval: a.tipo === 'buque' || a.tipo === 'submarino',
    altura: vuela ? ALTURA_TIPO[a.tipo] ?? 0.55 : 0, pintura: a.pintura ?? true, sinonimos: a.sinonimos ?? [],
    // Acabado de superficie (src/acabado-pbr.ts): paneles, remaches, suciedad, chorreones y luces de navegación reales.
    crear: (pais) => aplicarAcabadoPBR(a.crear(pais ?? a.origen), a), ...(a.animar ? {animar: a.animar} : {})};
});

type Monumento = {nombre: string; ciudad: string; metros: [number, number, number]; crear: () => THREE.Group;
  en?: [number, number]; rumbo?: number; pais?: string; sinonimos?: string[]};

/** Monumentos: escala por su tamaño real y posición real (la del módulo o la del registro de src/hitos-registro.ts). */
const monumentos = (lista: Record<string, Monumento>, region: string): Pieza3d[] => Object.entries(lista).map(([clave, m]): Pieza3d => {
  const k = claveHito(clave);
  const h = k ? HITOS[k] : undefined;
  return {clave, nombre: m.nombre, familia: 'monumento', tipo: 'monumento', grupo: region, paises: [], metros: m.metros,
    origen: m.pais ?? PAIS_CIUDAD[m.ciudad], tam: tamPorMetros('monumento', m.metros), vuela: false, naval: false, altura: 0,
    pintura: false, en: m.en ?? h?.en, rumbo: m.rumbo ?? h?.rumbo ?? 0, ciudad: m.ciudad, sinonimos: m.sinonimos ?? [],
    crear: () => m.crear()};
});

type OpcionesCivil = {
  nombres?: Record<string, string>; tamanos?: Record<string, number>; medidas?: Record<string, [number, number, number]>;
  alturas?: Record<string, number>; marinas?: Set<string>; animar?: (o: THREE.Object3D, t: number) => void; tipo?: string;
};
type Civil = (() => THREE.Group) | {nombre?: string; crear: () => THREE.Group; metros?: [number, number, number]; tam?: number;
  naval?: boolean; altura?: number; sinonimos?: string[]};

/** Piezas civiles: constructores sin país (o {nombre, crear, metros}), con sus tablas de nombres y tamaños. */
const civiles = (lista: Record<string, Civil>, grupo: string, o: OpcionesCivil = {}): Pieza3d[] =>
  Object.entries(lista).map(([clave, c]): Pieza3d => {
    const obj = typeof c === 'function' ? {crear: c} : c;
    const metros = obj.metros ?? o.medidas?.[clave];
    const altura = obj.altura ?? o.alturas?.[clave] ?? 0;
    return {clave, nombre: obj.nombre ?? o.nombres?.[clave] ?? clave, familia: 'civil', tipo: o.tipo ?? grupo.toLowerCase(), grupo,
      paises: [], metros, tam: obj.tam ?? o.tamanos?.[clave] ?? tamPorMetros('civil', metros), vuela: altura > 0,
      naval: obj.naval ?? o.marinas?.has(clave) ?? false, altura, pintura: false, sinonimos: obj.sinonimos ?? [],
      crear: () => obj.crear(), ...(o.animar ? {animar: o.animar} : {})};
  });

/** Ferrocarriles de época: grupo por etapa, periodo y fuente; nombre_en propio. */
const ferro = (): Pieza3d[] => Object.entries(FERROCARRILES_HISTORICOS).map(([clave, f]): Pieza3d => ({
  clave, nombre: f.nombre, nombre_en: f.nombre_en, familia: 'civil', tipo: f.tipo, grupo: f.grupo, origen: f.pais, paises: [f.pais], metros: f.metros,
  tam: tamPorMetros('civil', f.metros), vuela: false, naval: false, altura: 0, pintura: false,
  epoca: f.periodo[1] >= 9999 ? `desde ${f.periodo[0]}` : `${f.periodo[0]}–${f.periodo[1]}`, periodo: f.periodo,
  fuente: `${f.fuente} · Ref.: ${f.referencia.commons} (${f.referencia.licencia})`,
  fuente_en: `${f.fuente_en} · Ref.: ${f.referencia.commons} (${f.referencia.licencia})`, sinonimos: f.sinonimos ?? [], crear: () => f.crear()}));

/** Objetos técnicos (reactor, GPU, humanoide): src/objetos-tecnicos.ts, con su fuente y su foto de referencia. */
const tecnicos = (): Pieza3d[] => Object.entries(OBJETOS_TECNICOS).map(([clave, f]): Pieza3d => ({
  clave, nombre: f.nombre, nombre_en: f.nombre_en, familia: 'civil', tipo: f.tipo, grupo: 'Objetos técnicos', origen: f.pais, paises: [], metros: f.metros,
  tam: tamPorMetros('civil', f.metros), vuela: false, naval: false, altura: 0, pintura: false,
  fuente: `${f.fuente} · Ref.: ${f.referencia.commons} (${f.referencia.licencia}, ${f.referencia.autor})`,
  fuente_en: `${f.fuente_en} · Ref.: ${f.referencia.commons} (${f.referencia.licencia}, ${f.referencia.autor})`, sinonimos: f.sinonimos, crear: () => f.crear()}));

/** Estaciones espaciales (src/estaciones-espaciales.ts): modelo oficial, licencia, puertos y órbita. */
const estaciones = (): Pieza3d[] => Object.entries(ESTACIONES).map(([clave, e]): Pieza3d => ({
  clave, nombre: e.nombre, nombre_en: e.nombre_en, familia: 'civil', tipo: 'estacion', grupo: 'Estaciones espaciales', paises: [], metros: e.metros,
  tam: tamPorMetros('civil', e.metros), vuela: false, naval: false, altura: 0, pintura: false, fuente: e.fuente, fuente_en: e.fuente_en,
  licencia: e.licencia, licencia_en: e.licencia_en, puertos: e.puertos, orbita: e.orbita, sinonimos: e.sinonimos, crear: () => e.crear()}));

// ── Piezas genéricas de siempre (color del bando) ────────────────────────────────────
const GENERICAS: Record<string, {nombre: string; tipo: TipoArma | 'mercante'; origen?: string; metros?: [number, number, number]}> = {
  portaaviones: {nombre: 'Portaaviones (clase Nimitz)', tipo: 'buque', origen: 'USA', metros: [333, 77, 60]},
  destructor: {nombre: 'Destructor (clase Arleigh Burke)', tipo: 'buque', origen: 'USA', metros: [155, 20, 45]},
  barco: {nombre: 'Buque de guerra genérico (destructor)', tipo: 'buque', metros: [155, 20, 45]},
  submarino: {nombre: 'Submarino (clase Virginia)', tipo: 'submarino', origen: 'USA', metros: [115, 10, 10]},
  petrolero: {nombre: 'Petrolero VLCC', tipo: 'mercante', metros: [330, 60, 30]},
  portacontenedores: {nombre: 'Portacontenedores', tipo: 'mercante', metros: [366, 51, 40]},
  granelero: {nombre: 'Granelero (Panamax)', tipo: 'mercante', metros: [228, 32, 30]},
  tanque: {nombre: 'Carro de combate (tipo M1A2 Abrams)', tipo: 'blindado', origen: 'USA', metros: [9.8, 3.7, 2.4]},
  'tanque-sep': {nombre: 'Carro de combate (Abrams sin kit urbano)', tipo: 'blindado', origen: 'USA', metros: [9.8, 3.7, 2.4]},
  avion: {nombre: 'Caza furtivo (tipo F-35)', tipo: 'avion', origen: 'USA', metros: [15.7, 10.7, 4.4]},
  helicoptero: {nombre: 'Helicóptero de ataque (tipo AH-64 Apache)', tipo: 'helicoptero', origen: 'USA', metros: [17.7, 14.6, 4.6]},
  'dron-ala': {nombre: 'Dron MQ-9 Reaper', tipo: 'dron', origen: 'USA', metros: [11, 20, 3.8]},
  shahed: {nombre: 'Dron kamikaze Shahed-136 (Geran-2)', tipo: 'dron', origen: 'IRN', metros: [3.5, 2.5, 0.6]},
  misil: {nombre: 'Misil de crucero genérico (tipo Tomahawk)', tipo: 'misil', metros: [5.6, 2.7, 0.6]},
  dron: {nombre: 'Cuadricóptero (dron pequeño)', tipo: 'dron', metros: [0.9, 0.9, 0.3]},
};
const PAISES_GENERICAS: Record<string, string[]> = {
  portaaviones: ['USA'], destructor: ['USA', 'JPN', 'KOR', 'ESP', 'AUS'], submarino: ['USA'], tanque: ['USA', 'POL', 'AUS', 'SAU', 'EGY', 'IRQ', 'KWT', 'MAR', 'UKR', 'TWN'],
  'tanque-sep': ['USA'], avion: ['USA', 'ISR', 'GBR', 'ITA', 'NLD', 'NOR', 'DNK', 'AUS', 'JPN', 'KOR', 'POL', 'BEL', 'FIN', 'CHE', 'DEU', 'SGP', 'CZE'],
  helicoptero: ['USA', 'ISR', 'GBR', 'NLD', 'JPN', 'KOR', 'TWN', 'EGY', 'SAU', 'ARE', 'QAT', 'IND', 'GRC', 'IDN', 'POL', 'KWT', 'MAR'],
  'dron-ala': ['USA', 'GBR', 'FRA', 'ITA', 'ESP', 'NLD', 'POL', 'IND', 'TWN', 'MAR'], shahed: ['IRN', 'RUS', 'YEM'],
};
const genericas = (): Pieza3d[] => Object.entries(GENERICAS).map(([clave, g]): Pieza3d => {
  const tipo = g.tipo === 'mercante' ? 'buque' : g.tipo;
  const vuela = Boolean(ALTURA_TIPO[tipo]);
  const f = REALES[clave];
  return {clave, nombre: g.nombre, familia: g.tipo === 'mercante' ? 'civil' : 'militar', tipo: g.tipo === 'mercante' ? 'mercante' : tipo,
    grupo: g.tipo === 'mercante' ? 'Barcos mercantes' : 'Genéricas (color del bando)', origen: g.origen, paises: PAISES_GENERICAS[clave] ?? [],
    metros: g.metros, tam: TAMANO_RELATIVO[clave] ?? tamPorMetros(tipo, g.metros), vuela, naval: tipo === 'buque' || tipo === 'submarino',
    altura: clave === 'shahed' ? 0.5 : clave === 'dron-ala' ? 0.6 : ALTURA_TIPO[tipo] ?? 0, pintura: false, generica: true, sinonimos: [],
    crear: (_pais, color) => (g.tipo === 'mercante' ? f({bando: color ?? '#C74227'}) : aplicarAcabadoPBR(f({bando: color ?? '#C74227'}), {tipo, metros: g.metros})),
    // Rotores y hélices (pivotes «rotor» de src/modelos-reales.ts): giran en el mapa como los del arsenal.
    ...(tipo === 'helicoptero' || tipo === 'dron' ? {animar: animarRotores} : {})};
}).filter((p) => REALES[p.clave]);

const NOMBRES_NUEVOS: Record<string, [string, string, string?]> = {
  'cupula-lanzador': ['Cúpula de Hierro (lanzador)', 'defensa', 'ISR'],
  'cupula-radar': ['Cúpula de Hierro (radar EL/M-2084)', 'defensa', 'ISR'],
  tamir: ['Interceptor Tamir (Cúpula de Hierro)', 'misil', 'ISR'],
  starship: ['Starship (nave)', 'espacio', 'USA'],
  'super-heavy': ['Super Heavy (primera etapa)', 'espacio', 'USA'],
  'starship-completo': ['Starship + Super Heavy', 'espacio', 'USA'],
  'torre-lanzamiento': ['Torre de lanzamiento (Mechazilla)', 'espacio', 'USA'],
};
const nuevos = (): Pieza3d[] => Object.entries(NUEVOS).map(([clave, f]): Pieza3d => {
  const [nombre, tipo, origen] = NOMBRES_NUEVOS[clave] ?? [clave, 'espacio'];
  const militar = tipo !== 'espacio';
  return {clave, nombre, familia: militar ? 'militar' : 'civil', tipo, grupo: militar ? GRUPO_ARMA[tipo] : 'Espacio',
    origen, paises: origen === 'ISR' ? ['ISR', 'USA'] : origen ? [origen] : [], tam: TAMANO_NUEVOS[clave] ?? 1,
    vuela: false, naval: false, altura: 0, pintura: false, sinonimos: [], crear: () => (militar ? aplicarAcabadoPBR(f(), {tipo}) : f())};
});

// ── Posición real de los monumentos ─────────────────────────────────────────────────
// La de su módulo (`en`, `rumbo`) o la del registro de la ciudad 3D (src/hitos-registro.ts, el mismo que coloca los
// monumentos sobre los edificios de OSM): una sola fuente de coordenadas. El país, por la ciudad (para buscar «Irán»).
export const PAIS_CIUDAD: Record<string, string> = {
  'Tokio': 'JPN', 'Shanghái': 'CHN', 'Shenzhen': 'CHN', 'Pekín': 'CHN', 'Hong Kong': 'CHN', 'Taipéi': 'TWN', 'Seúl': 'KOR',
  'Pionyang': 'PRK', 'Kuala Lumpur': 'MYS', 'Singapur': 'SGP', 'Dubái': 'ARE', 'Riad': 'SAU', 'Teherán': 'IRN', 'Jerusalén': 'ISR',
  'Estambul': 'TUR', 'El Cairo': 'EGY', 'Agra': 'IND', 'Nueva Delhi': 'IND', 'Sídney': 'AUS', 'París': 'FRA', 'Nueva York': 'USA',
  'Washington': 'USA', 'Chicago': 'USA', 'Seattle': 'USA', 'San Francisco': 'USA', 'Toronto': 'CAN', 'Ciudad de México': 'MEX',
  'Buenos Aires': 'ARG', 'Río de Janeiro': 'BRA', 'Londres': 'GBR', 'Roma': 'ITA', 'Barcelona': 'ESP', 'Madrid': 'ESP',
  'Berlín': 'DEU', 'Bruselas': 'BEL', 'Moscú': 'RUS', 'Arlington (Washington)': 'USA', 'Ciudad del Vaticano': 'VAT',
  'Atenas': 'GRC', 'Pisa': 'ITA',
  // Un icono por ciudad (src/monumentos-mas-*.ts).
  'Ammán': 'JOR', 'Adís Abeba': 'ETH', 'Ciudad del Cabo': 'ZAF', 'Damasco': 'SYR', 'Kabul': 'AFG', 'Kinsasa': 'COD', 'Lagos': 'NGA', 'Ámsterdam': 'NLD',
  'Copenhague': 'DNK', 'Bogotá': 'COL', 'Bangalore': 'IND', 'Daca': 'BGD',
  'Manila': 'PHL', 'Jartum': 'SDN', 'Dakar': 'SEN', 'Miami': 'USA', 'Osaka': 'JPN', 'Cantón': 'CHN', 'Wuhan': 'CHN', 'Yakarta': 'IDN', 'Bangkok': 'THA', 'Hanói': 'VNM', 'Ciudad Ho Chi Minh': 'VNM', 'Bombay': 'IND', 'Delhi': 'IND', 'Calcuta': 'IND', 'Karachi': 'PAK', 'Islamabad': 'PAK', 'Bagdad': 'IRQ', 'Abu Dabi': 'ARE', 'Doha': 'QAT', 'Kuwait': 'KWT', 'Tel Aviv': 'ISR', 'Beirut': 'LBN', 'Ankara': 'TUR', 'Bakú': 'AZE', 'Taskent': 'UZB', 'San Petersburgo': 'RUS',
  'Kiev': 'UKR', 'Minsk': 'BLR', 'Varsovia': 'POL', 'Praga': 'CZE', 'Viena': 'AUT', 'Budapest': 'HUN', 'Bucarest': 'ROU', 'Belgrado': 'SRB', 'Dublín': 'IRL', 'Ginebra': 'CHE', 'Lisboa': 'PRT', 'Estocolmo': 'SWE', 'Helsinki': 'FIN', 'Johannesburgo': 'ZAF', 'Nairobi': 'KEN', 'Casablanca': 'MAR', 'Argel': 'DZA', 'Los Ángeles': 'USA', 'Houston': 'USA', 'Vancouver': 'CAN', 'La Habana': 'CUB', 'Lima': 'PER', 'Caracas': 'VEN', 'Santiago de Chile': 'CHL', 'São Paulo': 'BRA', 'Brasilia': 'BRA', 'Melbourne': 'AUS', 'Auckland': 'NZL',
};

/**
 * Nombres de siempre de las piezas genéricas (fichas «unidad», rutas con móvil, tráfico), con prioridad sobre el índice
 * del catálogo. Un valor vacío quiere decir «sin modelo 3D» (soldado: se queda la ficha). Lo usan src/modelos3d.ts y el
 * servidor (servidor/catalogo3d.json).
 */
export const SINONIMOS_LEGADO: Record<string, string> = {
  soldado: '', infante: '', tanques: 'tanque', blindado: 'tanque', flota: 'barco', buque: 'barco', armada: 'barco',
  portaaviones: 'portaaviones', destructor: 'destructor', granelero: 'granelero', mercante: 'granelero', fragata: 'barco', avion: 'avion', caza: 'avion', aviacion: 'avion',
  misiles: 'misil', drones: 'dron', cuadricoptero: 'dron', bayraktar: 'bayraktar-tb2', reaper: 'mq-9',
  kamikaze: 'shahed', geran: 'shahed', 'shahed-136': 'shahed', submarinos: 'submarino', helicoptero: 'helicoptero',
  tanquero: 'petrolero', petroleros: 'petrolero', carguero: 'granelero', graneleros: 'granelero',
  contenedores: 'portacontenedores', portacontenedores: 'portacontenedores',
  // Piezas nuevas (src/modelos-nuevos.ts).
  'cupula de hierro': 'cupula-lanzador', 'iron dome': 'cupula-lanzador', 'cupula': 'cupula-lanzador', lanzador: 'cupula-lanzador',
  'el/m-2084': 'cupula-radar', 'elm-2084': 'cupula-radar', 'radar cupula': 'cupula-radar', interceptor: 'tamir',
  'cohete starship': 'starship-completo', 'starship completo': 'starship-completo', 'super heavy': 'super-heavy', superheavy: 'super-heavy',
  'torre de lanzamiento': 'torre-lanzamiento', mechazilla: 'torre-lanzamiento',
  '🚢': 'barco', '⛴️': 'barco', '🛳️': 'barco', '✈️': 'avion', '✈': 'avion', '🛩️': 'avion', '🚀': 'misil', '🚁': 'helicoptero',
};

// ── Sinónimos (nombres comunes, en español y en inglés) ──────────────────────────────
// Por clave. Además, cada pieza responde a su clave y a su nombre (con y sin lo que va entre paréntesis).
export const SINONIMOS: Record<string, string[]> = {
  // Misiles y defensa
  's-400': ['s400', 'triumf', 'sa-21', 'growler'], 's-300': ['s300', 's-300ps', 's-300pmu', 's-300pmu2', 'sa-10', 'grumble', 'favorit', '5p85s'], 'radar-92n6': ['92n6', 'grave stone', 'radar s-400'],
  'hq-9': ['hq9', 'hongqi-9'], patriot: ['pac-3', 'pac3', 'mim-104', 'patriot pac-3'], 'radar-patriot': ['an/mpq-65', 'mpq-65', 'radar patriot'],
  thaad: ['terminal high altitude'], 'arrow-3': ['arrow', 'arrow 3', 'hetz', 'hetz 3', 'flecha 3', 'jetz'],
  iskander: ['iskander-m', 'ss-26', 'stone'], 'df-41': ['dongfeng-41', 'dongfeng 41', 'css-20'],
  'hwasong-17-tel': ['lanzador hwasong'], 'shahab-3-tel': ['shahab', 'shahab-3', 'shahab 3', 'ghadr', 'emad', 'lanzador shahab'],
  'fateh-110-tel': ['lanzador fateh'], himars: ['m142', 'm-142'], tomahawk: ['bgm-109', 'tlam'],
  kalibr: ['3m-14', 'calibr', 'kalibr-nk', 'ss-n-30'], kinzhal: ['kh-47m2', 'kh-47', 'daga'], 'df-21d': ['df-21', 'dongfeng-21', 'asesino de portaaviones', 'carrier killer'],
  'fateh-110': ['fateh', 'haj qasem', 'zolfaghar', 'zulfiqar misil', 'misil iraní', 'misil balistico irani'],
  'kheibar-shekan': ['kheibar', 'kheibar shekan', 'khaibar shekan', 'kheybar', 'kheybar shekan', 'khaibar', 'jeibar', 'jeibar shekan', 'خیبرشکن', 'خیبر شکن'],
  'kheibar-shekan-tel': ['lanzador kheibar', 'lanzador kheibar shekan'],
  'hwasong-17': ['hwasong', 'icbm norcoreano', 'misil intercontinental norcoreano'],
  'hwasong-18': ['hwasong-18', 'hwasong 18', 'hs-18', 'icbm solido norcoreano', '화성-18', '화성18'],
  'hwasong-18-tel': ['lanzador hwasong-18', 'lanzador hwasong 18'],
  'df-26': ['dongfeng-26', 'dongfeng 26', 'df26', 'css-18', 'guam killer', 'asesino de guam'],
  'df-26-tel': ['lanzador df-26', 'lanzador dongfeng-26'], brahmos: ['brah mos'], taurus: ['kepd 350', 'kepd-350'],
  // Misiles emblemáticos por país (src/armas-misiles-paises.ts): español, inglés y alfabeto original.
  'shaheen-3': ['shaheen iii', 'shaheen 3', 'shaheen', 'hatf-6', 'hatf vi', 'misil pakistani', 'شاہین-3', 'شاہین'],
  'shaheen-3-tel': ['lanzador shaheen', 'lanzador shaheen-3', 'shaheen launcher'],
  babur: ['hatf-7', 'hatf vii', 'babur-1a', 'babur cruise missile', 'بابر'],
  'agni-5': ['agni v', 'agni 5', 'agni', 'misil indio', 'icbm indio', 'अग्नि-5', 'अग्नि'],
  'agni-5-tel': ['lanzador agni', 'lanzador agni-5', 'agni launcher'],
  'prithvi-2': ['prithvi ii', 'prithvi 2', 'prithvi', 'पृथ्वी', 'पृथ्वी-2'],
  neptune: ['r-360', 'r360', 'neptuno', 'neptune missile', 'misil ucraniano', 'нептун', 'р-360'],
  'neptune-lanzador': ['uspu-360', 'rk-360mc', 'lanzador neptune', 'neptune launcher'],
  'hsiung-feng-3': ['hf-3', 'hf-iii', 'hsiung feng iii', 'hsiung feng', 'xiong feng', 'misil taiwanes', '雄風三型', '雄風三'],
  'hsiung-feng-3-lanzador': ['lanzador hsiung feng', 'lanzador hf-3', 'hf-3 launcher'],
  'storm-shadow': ['scalp', 'scalp eg', 'scalp-eg', 'apache scalp', 'black shaheen', 'misil britanico'],
  otomat: ['otomat mk2', 'teseo', 'teseo mk2', 'teseo mk2/a', 'otomat'], mansup: ['mansup', 'mansup-er', 'misil antibuque brasileño'],
  exocet: ['mm40', 'mm40 block 3', 'am39', 'sm39', 'misil frances'],
  nsm: ['naval strike missile', 'jsm', 'rgm-184', 'misil noruego'],
  'hyunmoo-5': ['hyunmoo', 'hyunmoo 5', 'hyunmoo v', 'misil surcoreano', '현무-5', '현무'],
  'hyunmoo-5-tel': ['lanzador hyunmoo', 'lanzador hyunmoo-5'],
  'type-12-mejorado': ['type 12', 'tipo 12', 'type 12 improved', 'type 12 ssm', 'misil japones', '12式地対艦誘導弾能力向上型', '12式地対艦誘導弾'],
  tayfun: ['tayfun block-1', 'tayfun block 4', 'misil turco', 'typhoon misil turco'],
  'tayfun-tel': ['lanzador tayfun', 'tayfun launcher'],
  sejjil: ['sajjil', 'sejil', 'ashura', 'سجیل', 'سجيل'],
  emad: ['emad-1', 'عماد'],
  'fattah-1': ['fattah', 'fatah-1', 'hipersonico irani', 'misil hipersonico irani', 'فتاح', 'فتاح-۱'],
  'khorramshahr-4': ['khorramshahr', 'khorramshahr 4', 'kheibar khorramshahr', 'khaibar khorramshahr', 'خرمشهر', 'خرمشهر-۴'],
  paveh: ['pave', 'paveh cruise missile', 'misil de crucero irani', 'پاوه'],
  'jericho-3': ['jericho iii', 'jericho 3', 'jericho', 'misil israeli', 'icbm israeli', 'יריחו 3', 'יריחו'],
  yars: ['rs-24', 'rs24', 'ss-29', 'topol', 'topol-m', 'ярс', 'рс-24'],
  'yars-tel': ['lanzador yars', 'mzkt-79221', 'yars launcher', 'lanzador topol'],
  sarmat: ['rs-28', 'rs28', 'satan 2', 'satan-2', 'satan ii', 'сармат', 'рс-28'],
  zircon: ['3m22', 'tsirkon', 'zirkon', 'circon', 'циркон', '3м22'],
  'kh-101': ['kh101', 'x-101', 'kh-102', 'х-101'],
  'minuteman-3': ['minuteman', 'minuteman iii', 'lgm-30', 'lgm-30g', 'icbm estadounidense'],
  'minuteman-3-silo': ['silo', 'silo nuclear', 'silo de misiles', 'missile silo', 'launch facility', 'silo minuteman'],
  sentinel: ['lgm-35', 'lgm-35a', 'gbsd', 'sentinel icbm'],
  'dark-eagle': ['lrhw', 'long range hypersonic weapon', 'hipersonico estadounidense', 'c-hgb'],
  'dark-eagle-tel': ['lanzador dark eagle', 'lanzador lrhw', 'dark eagle launcher'],
  atacms: ['mgm-140', 'army tactical missile system'],
  prsm: ['precision strike missile', 'pr sm'],
  'jassm-er': ['jassm', 'agm-158', 'agm-158b', 'jassm er'],
  harpoon: ['agm-84', 'rgm-84', 'ugm-84', 'arpon', 'harpoon block ii'],
  'sm-6': ['rim-174', 'standard missile 6', 'standard sm-6', 'eram'],
  'df-17': ['dongfeng-17', 'dongfeng 17', 'df17', 'df-zf', 'planeador hipersonico chino', '东风-17', '東風-17'],
  'df-17-tel': ['lanzador df-17', 'lanzador dongfeng-17'],
  'df-5c': ['dongfeng-5c', 'dongfeng 5c', 'df-5', 'df5', 'css-4', '东风-5C', '东风-5'],
  'yj-21': ['yingji-21', 'ying ji 21', 'yj21', 'eagle strike 21', '鹰击-21', '鷹擊-21'],
  'kn-23': ['kn23', 'hwasong-11', 'hwasong-11ga', 'iskander norcoreano', '화성-11', '화성-11가', '화성포-11가'],
  'kn-23-tel': ['lanzador kn-23', 'lanzador hwasong-11'],
  // Blindados
  'leopard-2a7': ['leopard', 'leopard 2', 'leopard-2', 'leo 2'], 't-90m': ['t-90', 't90', 'proryv'], 't-14': ['armata', 't14'],
  't-72b3': ['t-72', 't72'], 'type-99a': ['type 99', 'tipo 99', 'ztz-99', 'ztz99'], k2: ['black panther', 'k2 black panther', 'pantera negra', 'k2pl', 'k2 pl', 'k2 polaco', 'polish k2'],
  'merkava-4': ['merkava', 'merkava iv', 'merkava mk4', 'merkava mk iv', 'merkava trophy', 'merkava 4m', 'merkava mk4m', 'windbreaker'], leclerc: ['char leclerc'], 'challenger-3': ['challenger', 'challenger iii', 'cr3'], 'challenger-2': ['challenger 2', 'challenger ii', 'cr2'],
  'leopard-2a6': ['leopard 2a6', 'leopard-2a6', '2a6', 'leopard 2a6m', 'leopard 2a6 hel'], 'strv-122': ['strv 122', 'strv122', 'stridsvagn 122', 'stridsvagn'],
  'kh-35': ['kh-35', 'kh35', 'uran', 'kh-35 uran', '3m24', 'harpoonski'], 'rbs-15': ['rbs 15', 'rbs15', 'rbs-15 mk3'],
  't-64bv': ['t-64', 't64', 't-64b', 't-64bv', 't64bv', 't-64bm', 'bulat'], 'type-96a': ['type 96', 'type 96a', 'tipo 96', 'ztz-96', 'ztz-96a', 'ztz96'],
  'type-10': ['tipo 10'], k1a1: ['k1', 'k1a1', 'k1a2', 'k1 88', 'type 88 coreano', 'k1 88-tank'], 'leopard-1a5': ['leopard 1', 'leopard 1a5', 'leopard 1a5br', 'leo 1', 'leopard-1'], 'leopard-2a4': ['leopard 2a4', 'leopard 2a4 tlf', '2a4'], m60t: ['m60t', 'sabra', 'm60 sabra', 'm60', 'm60a3'], 't-90s': ['t-90s', 't90s', 'bhishma', 't-90 bhishma', 't-90sa', 't-90s vietnamita'],
  // Segunda tanda de aproximaciones del arsenal (src/armas-aprox-2.ts)
  'rbs-70': ['rbs 70', 'rbs70', 'rbs-70 ng', 'rbs 70 ng', 'rbs70 ng', 'bolide', 'robot 70'], starstreak: ['starstreak', 'starstreak hvm', 'starstreak lml', 'skyshield', 'oerlikon skyshield', 'forceshield'],
  'agosta-90b': ['agosta', 'agosta 90b', 'agosta-90b', 'clase khalid', 'khalid', 'pns khalid', 'pns hamza', 'clase agosta'], 'hai-lung': ['hai lung', 'clase hai lung', 'hai hu', 'zwaardvis', 'zwaardvis mod', 'submarino taiwanes'], 'gepard-1a2': ['flakpanzer gepard', 'gepard 1a2', 'gepard antiaereo', 'gepard spaag'], altay: ['altay tank'], 'arjun-mk1a': ['arjun'], 'chonma-216': ['chonma', 'chonma-ho', 'pokpung-ho'],
  'zulfiqar-3': ['zulfiqar', 'tanque irani', 'zolfaghar tanque'], 'm2-bradley': ['bradley', 'm2a3'], 'bmp-3': ['bmp', 'bmp3'],
  boxer: ['boxer 8x8'], 'k9-thunder': ['k9', 'k-9', 'obus k9', 'k9 vajra', 'k9 vajra-t', 'vajra', 'k9a1', 'k9pl'],
  't-55': ['t-54', 't54', 't55', 't-54b', 't-55a', 't-54/t-55', 'type 59 vietnamita', 'tanque vietnamita'],
  skyshield: ['oerlikon skyshield', 'skyshield 35', 'skyshield 35 mm', 'oerlikon 35', 'revolver 35/1000', 'ahead 35 mm', 'antiaereo indonesio'],
  // Buques
  'type-055': ['renhai', 'tipo 055', 'destructor chino'], 'type-052d': ['luyang iii', 'luyang', 'tipo 052d'],
  gorshkov: ['almirante gorshkov', 'admiral gorshkov', 'fragata rusa'], fremm: ['bergamini', 'aquitaine', 'fragata fremm'],
  maya: ['clase maya', 'maya class'], sejong: ['sejong el grande', 'kdx-iii', 'kdx3'], hobart: ['clase hobart'],
  'saar-6': ["sa'ar 6", 'saar 6', 'magen', 'corbeta israeli'], jamaran: ['moudge', 'iris jamaran', 'fragata irani'],
  fujian: ['type 003', 'tipo 003', 'portaaviones chino'], kuznetsov: ['almirante kuznetsov', 'admiral kuznetsov', 'portaaviones ruso'],
  'queen-elizabeth': ['hms queen elizabeth', 'portaaviones britanico'], 'charles-de-gaulle': ['cdg', 'portaaviones frances'],
  vikrant: ['ins vikrant', 'portaaviones indio'], kaga: ['js kaga', 'ddh-184', 'kaga f-35b'], anadolu: ['tcg anadolu'],
  borei: ['borey', 'dolgoruki', 'submarino ruso'], 'type-094': ['jin', 'clase jin', 'tipo 094'], astute: ['clase astute'],
  sinpo: ['clase sinpo', 'gorae'], kilo: ['kilo 636', 'varshavyanka', 'improved kilo'],
  // Arsenal naval por país (src/armas-navales-paises.ts)
  'arleigh-burke-iii': ['arleigh burke', 'burke', 'ddg-51', 'flight iii', 'flight 3', 'jack h. lucas', 'ddg-125', 'destructor estadounidense'],
  ford: ['gerald ford', 'gerald r. ford', 'uss gerald r. ford', 'cvn-78', 'clase ford', 'ford class', 'portaaviones estadounidense'],
  ohio: ['clase ohio', 'ohio class', 'ssbn ohio', 'trident', 'submarino nuclear estadounidense'], columbia: ['clase columbia', 'columbia class', 'ssbn-826'],
  visakhapatnam: ['kolkata', 'clase kolkata', 'proyecto 15b', 'project 15b', 'p-15b', 'destructor indio'],
  arihant: ['ins arihant', 'clase arihant', 'ssbn indio', 'submarino nuclear indio'],
  tughril: ['pns tughril', 'type 054a/p', '054a/p', 'tipo 054a', 'type 054a', 'jiangkai ii', 'fragata pakistani'],
  tamandare: ['tamandaré', 'meko a-100', 'clase tamandare', 'fragata brasileña'], riachuelo: ['scorpene', 'scorpène', 'kalvari', 's-br', 'submarino brasileño'],
  'juan-carlos-i': ['juan carlos i', 'juan carlos', 'l-61', 'l61', 'lhd español', 'buque de proyeccion estrategica'],
  'alvaro-de-bazan': ['alvaro de bazan', 'f-100', 'f100', 'f-101', 'fragata española'], 's-80': ['s80', 'isaac peral', 's-81', 's81', 'submarino español'],
  cavour: ['portaaviones cavour', 'c 550', 'portaaviones italiano'], 'canberra-lhd': ['canberra', 'hmas canberra', 'clase canberra', 'l02'],
  collins: ['clase collins', 'hmas collins', 'submarino australiano'], visby: ['corbeta visby', 'k31', 'corbeta sueca'],
  gotland: ['clase gotland', 'hswms gotland', 'submarino sueco'], 'hai-kun': ['haikun', 'hai kun', 'narwhal', 'submarino taiwanes'],
  'tuo-chiang': ['tuo jiang', 'pgg-618', 'corbeta taiwanesa'],
  'gamal-abdel-nasser': ['clase mistral', 'mistral lhd', 'buque mistral', 'anwar el sadat', 'dixmude', 'tonnerre', 'portahelicopteros egipcio'],
  'al-riyadh': ['clase al riyadh', 'f3000s', 'la fayette saudi', 'fragata saudi'], baynunah: ['clase baynunah', 'baynunah class', 'corbeta emirati', 'corbeta baynunah'],
  'choe-hyon': ['choe hyon', 'clase choe hyon', 'kang kon', 'destructor norcoreano', 'choe hyon class'], 'milgem-ada': ['milgem', 'clase ada', 'tcg heybeliada', 'ada class', 'corbeta turca'],
  halifax: ['hmcs halifax', 'clase halifax', 'fragata canadiense'], 'gepard-39': ['gepard 3.9', 'gepard', 'dinh tien hoang', 'fragata vietnamita'],
  martadinata: ['raden eddy martadinata', 'sigma 10514', 'fragata indonesia'], 'chakri-naruebet': ['chakri naruebet', 'htms chakri naruebet', 'portaaviones tailandes'],
  'meko-a200': ['meko a-200', 'meko a200', 'erradii', 'meko a-200an', 'fragata argelina'], taigei: ['clase taigei', 'js taigei', 'submarino japones'],
  'kss-iii': ['kss-3', 'dosan ahn changho', 'jangbogo-iii', 'submarino surcoreano'], dolphin: ['clase dolphin', 'submarino israeli', 'dolphin 2'],
  'submarino-ghadir': ['ghadir', 'clase ghadir', 'minisubmarino irani', 'submarino irani'],
  'enjambre-irgc': ['lanchas rapidas', 'lanchas irgc', 'fast attack craft', 'fast boats', 'swarm boats', 'enjambre', 'zolfaghar', 'peykaap', 'lanchas del cgri'],
  'magura-v5': ['magura', 'magura v5', 'dron naval', 'naval drone', 'usv ucraniano', 'dron marino'],
  // Aviones
  'su-57': ['su57', 'felon', 'pak fa'], 'su-35': ['su35', 'flanker-e', 'su-35s'], 'su-30': ['su30', 'su-30mki', 'su-30sm', 'flanker'],
  'mig-29': ['mig29', 'fulcrum'], 'tu-160': ['tu160', 'blackjack', 'cisne blanco', 'white swan'], 'j-20': ['j20', 'mighty dragon'], 'j-16': ['j16', 'shenyang j-16', 'zhongjian'],
  'j-10c': ['j-10', 'j10', 'vigorous dragon'], 'j-35': ['j35', 'fc-31'], 'h-6k': ['h-6', 'h6', 'badger'], 'jf-17': ['jf17', 'fc-1', 'jf-17 thunder'],
  tejas: ['hal tejas', 'lca tejas'], 'f-14-irn': ['f-14', 'f14', 'tomcat', 'f-14 irani', 'tomcat irani'],
  'f-15': ['f15', 'eagle', 'strike eagle', 'f-15e', 'f-15ex', 'f-15i', "f-15i ra'am", 'raam', 'f-15sa', 'f-15k'], 'f-15j': ['f15j', 'f-15dj', 'f-15j kai', 'eagle japones', 'f-15 japones'],
  'f-16': ['f16', 'viper', 'fighting falcon', 'f-16v', 'halcon'], 'f-16i': ['sufa', 'f-16 sufa', 'f16i'],
  'fa-18': ['f/a-18e', 'f/a-18f', 'f-18e', 'f-18f', 'super hornet', 'ea-18g'], 'cf-188': ['cf-188', 'cf188', 'cf-18', 'hornet', 'f/a-18', 'f-18', 'f18', 'f/a-18a', 'f/a-18c', 'ef-18', 'ef-18m', 'c.15', 'f/a-18 hornet', 'hornet clasico'],
  'f-16-block60': ['f-16 block 60', 'block 60', 'f-16e', 'f-16f', 'desert falcon', 'f-16e/f'], 'f-22': ['f22', 'raptor'], rafale: ['dassault rafale'],
  typhoon: ['eurofighter', 'eurofighter typhoon', 'ef-2000'], gripen: ['jas 39', 'jas-39', 'gripen e'], 'gripen-c': ['gripen c', 'gripen d', 'gripen c/d', 'jas 39c', 'jas 39d', 'jas-39c'], 'kf-21': ['kf21', 'boramae'],
  kaan: ['tf kaan', 'tf-x', 'caza turco'], 'f-2': ['mitsubishi f-2', 'f2'], 'b-2': ['b2', 'spirit', 'bombardero furtivo'],
  'f-35': ['f-35', 'f35', 'f-35a', 'f-35i', 'adir', 'f-35 adir', 'f-35i adir', 'lightning ii', 'lightning 2', 'jsf'],
  'b-21': ['b21', 'raider'], 'kc-46': ['kc46', 'pegasus', 'avion cisterna', 'tanker aircraft'], 'e-7': ['e7', 'wedgetail', 'awacs'],
  // Helicópteros, drones y defensa antiaérea (src/armas-aereo-defensa.ts)
  'ah-64e': ['apache', 'ah-64', 'ah64', 'apache guardian', 'ah-64e guardian', 'אפאצ\'י', 'アパッチ', '아파치'],
  'ka-52': ['ka52', 'alligator', 'aligator', 'hokum', 'hokum-b', 'Ка-52', 'аллигатор'],
  'mi-28nm': ['mi-28', 'mi28', 'mi-28n', 'havoc', 'cazador nocturno', 'night hunter', 'Ми-28', 'Ми-28НМ', 'ночной охотник'],
  'mi-17': ['mi-8', 'mi8', 'mi17', 'mi-171', 'mi-171sh', 'hip', 'Ми-8', 'Ми-17', 'Ми-171'],
  'z-10': ['z10', 'zhi-10', 'thunderbolt', '直-10', '直10'], 'z-20': ['z20', 'zhi-20', '直-20', '直20', 'black hawk chino'],
  'uh-60': ['uh60', 'black hawk', 'blackhawk', 'halcon negro', 's-70', 'uh-60m', 'mh-60', 'yanshuf', 't-70'],
  'ch-47': ['ch47', 'chinook', 'ch-47f', 'mh-47'], t129: ['t-129', 'atak', 't129 atak'],
  tiger: ['tigre', 'eurocopter tiger', 'tigre had', 'tiger had', 'tiger uht', 'tiger arh', 'ec665'],
  'lch-prachand': ['lch', 'prachand', 'light combat helicopter', 'प्रचंड'],
  'bayraktar-tb2': ['tb2', 'bayraktar', 'bayraktar tb-2', 'байрактар'], akinci: ['akıncı', 'bayraktar akinci', 'bayraktar akıncı'],
  'wing-loong-2': ['wing loong', 'wing loong ii', 'wing loong 2', 'pterodactyl', 'gj-2', '翼龙', '翼龙-2', '翼龍'],
  'mq-9': ['mq-9', 'mq9', 'mq-9a', 'reaper', 'mq-9 reaper', 'mq-9a reaper', 'sky guardian', 'mq-9b'],
  'rq-4b': ['rq-4', 'rq4', 'rq-4b', 'global hawk', 'globalhawk', 'グローバルホーク', '글로벌호크'],
  'heron-1': ['heron', 'heron 1', 'heron i', 'iai heron', 'machatz', 'machatz-1', 'הרון'],
  'wing-loong-1': ['wing loong 1', 'wing loong i', 'gj-1', 'pterodactyl i', '翼龙-1', '翼龙1'],
  'ch-5': ['ch5', 'caihong-5', 'caihong 5', 'rainbow 5', '彩虹-5', '彩虹5'],
  'ch-4': ['ch4', 'caihong-4', 'caihong 4', 'rainbow 4', '彩虹-4', '彩虹4'],
  'mohajer-6': ['mohajer', 'mohajer 6', 'mohajer6', 'مهاجر ۶', 'مهاجر-۶', 'مهاجر 6'],
  'orlan-10': ['orlan', 'orlan10', 'Орлан-10', 'орлан'], lancet: ['lancet-3', 'lancet 3', 'zala lancet', 'Ланцет', 'ланцет-3', 'municion merodeadora rusa'],
  'heron-tp': ['eitan', 'heron tp', 'איתן'], 'hermes-900': ['hermes', 'hermes 900', 'kochav', 'כוכב', 'הרמס 900'],
  'switchblade-600': ['switchblade', 'switchblade 600', 'loitering munition', 'municion merodeadora'],
  'sea-baby': ['sea baby', 'seababy', 'dron naval', 'naval drone', 'dron naval ucraniano', 'magura', 'Морський малюк'],
  's-300vm': ['s-300v', 's300v', 's-300vm', 's300vm', 's-300v4', 'antey-2500', 'antey 2500', 'sa-12', 'sa-23', 'gladiator', 'giant', '9a83', '9a83m', '9a82', 'С-300В'],
  'pongae-5': ['pongae', 'pongae 5', 'pon\'gae-5', 'kn-06', 'kn06', 'kn 06', 'sam norcoreano'], siper: ['siper blok 1', 'siper block 1', 'siper sam', 'hisar-u'],
  'pantsir-s1': ['pantsir', 'pantsir s1', 'pantsir-s', 'sa-22', 'greyhound', 'Панцирь', 'Панцирь-С1'],
  'tor-m2': ['tor', 'tor m2', 'tor-m1', 'sa-15', 'gauntlet', 'Тор', 'Тор-М2'],
  'buk-m2': ['buk', 'buk-m3', 'buk m2', 'buk-m1', 'sa-11', 'sa-17', 'grizzly', 'Бук', 'Бук-М2', 'Бук-М3'],
  nasams: ['nasams 2', 'nasams-3', 'national advanced surface-to-air missile system'],
  'iris-t-slm': ['iris-t', 'iris t', 'iris-t sl', 'iris t slm'], 'samp-t': ['samp/t', 'sampt', 'mamba', 'aster 30', 'samp t'],
  'davids-sling': ["david's sling", 'davids sling', 'honda de david', 'stunner', 'kela david', 'קלע דוד'],
  'bavar-373': ['bavar', 'bavar 373', 'باور ۳۷۳', 'باور-۳۷۳', 'باور 373'], 'khordad-15': ['khordad', 'khordad 15', '3rd khordad', 'خرداد ۱۵', 'خرداد-۱۵', 'خرداد 15'],
  'km-sam': ['cheongung', 'm-sam', 'km sam', 'chunkung', 'cheolmae', '천궁', '천궁-2'],
  'sky-bow-3': ['sky bow', 'tien kung', 'tien kung iii', 'tk-3', 'tk-iii', 'tiangong', '天弓', '天弓三型'],
  akash: ['akash ng', 'आकाश'], 'hq-22': ['hq22', 'hongqi-22', 'fk-3', '红旗-22', '紅旗-22'],
  // Sistemas propios de los países con menos cobertura (src/armas-paises-huecos.ts)
  ajax: ['ajax scout', 'scout sv', 'ascod 2 britanico', 'blindado britanico'], puma: ['spz puma', 'schützenpanzer puma', 'puma ifv', 'vci aleman'],
  'pzh-2000': ['pzh2000', 'panzerhaubitze 2000', 'panzerhaubitze', 'obus aleman'], k21: ['k-21', 'k21 kifv', 'vci surcoreano', 'k21 보병전투차'],
  borsuk: ['ciężki bwp borsuk', 'bwp borsuk', 'tejon', 'vci polaco'], 'bionix-2': ['bionix', 'bionix ii', 'bionix 2', 'vci singapurense'],
  'hunter-afv': ['hunter armoured fighting vehicle', 'hunter singapur', 'hunter ifv'], 'ramses-ii': ['ramses 2', 'ramsis ii', 'ramses', 't-54 egipcio', 'tanque egipcio'],
  'type-16-mcv': ['type 16', 'tipo 16', 'mcv', 'maneuver combat vehicle', '16式機動戦闘車'], freccia: ['vbm freccia', 'vbm', 'freccia 8x8'],
  vbci: ['véhicule blindé de combat d infanterie', 'vbci 8x8', 'vci frances'], griffon: ['vbmr', 'vbmr griffon', 'grifon', 'scorpion griffon'],
  bushmaster: ['bushmaster pmv', 'protected mobility vehicle', 'mrap australiano'], hawkei: ['hawkei pmv-l', 'pmv-l', 'thales hawkei'],
  fahd: ['fahd 4x4', 'fahd 240', 'fahd 280', 'apc egipcio', 'فهد'], caesar: ['cesar', 'césar', 'caesar 6x6', 'caesar mk ii', 'obus frances'],
  'sky-sabre': ['sky sabre', 'land ceptor', 'camm', 'ilauncher', 'sea ceptor terrestre', 'antiaereo britanico'],
  poprad: ['piorun', 'poprad piorun', 'manpads polaco', 'antiaereo polaco'],
  'type-45': ['type 45', 'tipo 45', 'clase daring', 'daring', 'hms daring', 'd32', 'destructor britanico'],
  'type-26': ['type 26', 'tipo 26', 'clase city', 'city class', 'hms glasgow', 'fragata britanica'],
  hunter: ['clase hunter', 'hunter class', 'hmas hunter', 'fragata australiana'],
  horizon: ['clase horizon', 'forbin', 'chevalier paul', 'andrea doria', 'fragata horizon', 'fdah', 'fragata francesa'],
  f125: ['f-125', 'clase baden-württemberg', 'baden-wurttemberg', 'baden württemberg', 'fragata alemana'],
  mogami: ['clase mogami', 'ffm', '30ffm', 'fragata japonesa', 'もがみ型護衛艦'], izumo: ['js izumo', 'ddh-183', 'clase izumo', 'portahelicopteros japones', 'いずも'],
  trieste: ['its trieste', 'l9890', 'lhd trieste', 'portaaviones italiano anfibio'], formidable: ['clase formidable', 'rss formidable', 'fragata singapurense'],
  'kcr-60': ['kcr-60m', 'kcr 60', 'clase sampari', 'sampari', 'lancha lanzamisiles indonesia'],
  molniya: ['proyecto 12418', 'project 12418', 'tarantul v', 'clase molniya', 'corbeta vietnamita', 'молния'],
  suffren: ['clase suffren', 'barracuda', 'clase barracuda', 'sna suffren', 'submarino nuclear frances'],
  'type-212a': ['type 212', 'tipo 212', 'u212a', 'clase todaro', 'submarino aleman'],
  'invincible-218sg': ['type 218sg', 'tipo 218sg', '218sg', 'clase invincible', 'rss invincible', 'submarino singapurense'],
  'm-346': ['m346', 'm-346 master', 'lavi', 't-346a', 'aermacchi m-346'], 'fa-50': ['fa50', 'fa-50pl', 't-50', 't50', 'golden eagle', 'fighting eagle'],
  'kc-390': ['kc390', 'c-390', 'c390', 'millennium', 'embraer c-390', 'transporte brasileño'], 'a-29': ['a29', 'super tucano', 'emb 314', 'emb-314', 'tucano'],
  'mq-28': ['mq28', 'ghost bat', 'loyal wingman', 'ala leal', 'airpower teaming system', 'ats'],
  'a129-mangusta': ['a129', 'a-129', 'mangusta', 'aw129', 'aw129d', 'aw249', 'aw-249', 'fenice', 'helicoptero italiano'],
  watchkeeper: ['watchkeeper wk450', 'wk450', 'dron britanico'],
  // Helicópteros y submarinos que faltaban al arsenal por país (src/armas-helis-subs.ts)
  'ah-64d': ['ah-64d', 'ah64d', 'apache longbow', 'longbow', 'longbow apache', 'saraf', 'ah-64dj', 'ah-64d longbow', 'שרף'],
  'ah-1j': ['ah-1', 'ah1', 'ah-1j', 'ah-1s', 'ah-1f', 'ah-1j seacobra', 'seacobra', 'cobra', 'huey cobra', 'cobra iraní', 'کبری'],
  'mi-24d': ['mi-24', 'mi24', 'mi-24d', 'mi-24v', 'mi-35', 'hind', 'hind-d', 'hind d', 'Ми-24', 'Ми-24Д'],
  'as565-panther': ['as565', 'as 565', 'panther', 'as565 panther', 'hm-1 pantera', 'pantera', 'dauphin militar', 'eurocopter panther'],
  'type-209': ['type 209', 'tipo 209', '209/1400', 'type 209/1400', '209/1400mod', 'clase nagapasa', 'nagapasa', 'chang bogo', 'submarino egipcio'],
  'type-214': ['type 214', 'tipo 214', 'clase papanikolis', 'papanikolis', 'clase reis', 'tcg pirireis', 'son won-il', 'submarino griego', 'submarino turco'],
  victoria: ['clase victoria', 'victoria class', 'upholder', 'clase upholder', 'hmcs victoria', 'submarino canadiense'],
  // Genéricas (pierden ante una pieza de país con el mismo nombre)
  portaaviones: ['nimitz', 'gerald ford', 'ford', 'carrier', 'aircraft carrier'], destructor: ['arleigh burke', 'burke', 'ddg-51', 'destroyer'],
  barco: ['buque', 'buque de guerra', 'warship', 'fragata'], submarino: ['virginia', 'clase virginia', 'submarine'],
  petrolero: ['tanker', 'vlcc', 'tanquero'], portacontenedores: ['container ship', 'contenedores'], granelero: ['bulk carrier', 'carguero', 'mercante'],
  tanque: ['carro', 'tank'], avion: ['caza furtivo', 'caza', 'fighter'],
  helicoptero: ['apache', 'ah-64', 'ah-64 apache', 'helicopter'], 'dron-ala': ['predator', 'mq-1'],
  shahed: ['shahed-136', 'shahed 136', 'geran', 'geran-2', 'dron kamikaze', 'kamikaze', 'dron iraní'], misil: ['cruise missile', 'misil de crucero', 'missile'],
  dron: ['cuadricoptero', 'quadcopter', 'fpv', 'drone'],
  // Nuevas
  'cupula-lanzador': ['cupula de hierro', 'iron dome', 'cupula', 'kipat barzel'], 'cupula-radar': ['el/m-2084', 'elm-2084', 'radar cupula'],
  tamir: ['interceptor', 'tamir interceptor'], 'starship-completo': ['cohete starship', 'spacex'], 'super-heavy': ['superheavy', 'booster'],
  'torre-lanzamiento': ['mechazilla', 'torre starbase'],
  // Monumentos
  'tokyo-tower': ['torre de tokio'], 'tokyo-skytree': ['skytree'], 'palacio-imperial-tokio': ['palacio imperial', 'imperial palace', 'nijubashi'],
  'perla-oriental': ['oriental pearl', 'perla oriental'], 'ping-an': ['ping an finance centre'], 'cctv-pekin': ['cctv', 'cctv headquarters'],
  'ciudad-prohibida-tiananmen': ['tiananmen', 'ciudad prohibida', 'forbidden city'], 'bank-of-china': ['banco de china'],
  ryugyong: ['ryugyong hotel', 'hotel ryugyong'], petronas: ['petronas towers', 'torres petronas'], 'burj-khalifa': ['burj', 'khalifa'],
  'kingdom-centre': ['kingdom tower', 'kingdom center'], 'torre-azadi': ['azadi', 'azadi tower'], 'torre-milad': ['milad', 'milad tower'],
  'cupula-de-la-roca': ['dome of the rock', 'qubbat al-sakhra', 'explanada de las mezquitas'], 'santa-sofia': ['hagia sophia', 'ayasofya', 'hagia sofia'],
  'piramides-giza': ['piramides', 'giza', 'gran piramide', 'pyramids', 'keops', 'pyramids of giza'], 'taj-mahal': ['taj'],
  'puerta-de-la-india': ['india gate'], 'opera-sidney': ['sydney opera house', 'opera de sidney'], 'puente-bahia-sidney': ['harbour bridge', 'sydney harbour bridge'],
};

/** Aclaraciones para el chat (lo que no es exactamente lo que se pide). */
const NOTAS: Record<string, string> = {
  'fateh-110': 'Haj Qasem y Zolfaghar usan este modelo (misiles iraníes de combustible sólido de la familia Fateh); Kheibar Shekan tiene pieza propia.',
  avion: 'Caza genérico (proporciones de un F-35A) para cuando no importa el modelo; el F-35 con pintura por país es la pieza f-35.',
  'f-14-irn': 'F-14 Tomcat de la fuerza aérea iraní (los únicos en servicio).',
  'a129-mangusta': 'AW249 Fenice (el sucesor, en entrega desde 2025) usa este modelo del A129/AW129 Mangusta hasta tener pieza propia.',
  poprad: 'Piorun es el misil (también portátil); la pieza es el vehículo Poprad con cuatro Piorun.',
  izumo: 'Izumo como portahelicópteros (proa trapezoidal); el Kaga, ya convertido para F-35B, es la pieza kaga.',
};

// ── Registro de familias: UNA LÍNEA POR FAMILIA ──────────────────────────────────────
/** Infraestructura espacial (src/espacio-infra/cohetes3d.ts): cohetes a escala real con fuente, plataforma y torre. */
const infraEspacial = (): Pieza3d[] => Object.entries(PIEZAS_INFRA()).map(([clave, c]): Pieza3d => ({
  clave, nombre: c.nombre, nombre_en: c.nombre_en, familia: 'civil', tipo: 'espacio', grupo: 'Espacio: cohetes y plataformas',
  origen: c.origen, paises: c.origen ? [c.origen] : [], metros: c.metros, tam: tamPorMetros('civil', c.metros), vuela: false, naval: false,
  altura: 0, pintura: false, ...(c.diametro ? {diametro: c.diametro} : {}), fuente: c.fuente, fuente_en: c.fuente_en, sinonimos: c.sinonimos, crear: () => c.crear()}));

const FAMILIAS = (): Pieza3d[][] => [
  armas(ARMAS_MISILES, 'Misiles y defensa antiaérea'),
  armas(ARMAS_MISILES_PAISES, 'Misiles emblemáticos por país'),
  armas(ARMAS_BLINDADOS, 'Blindados'),
  armas(ARMAS_TERRESTRES_PAISES, 'Armas terrestres por país'),
  armas(ARMAS_BUQUES, 'Buques y submarinos'),
  armas(ARMAS_NAVALES_PAISES, 'Buques y submarinos por país'),
  armas(ARMAS_AVIONES_ORIENTE, 'Aviones de Rusia, China y Asia'),
  armas(ARMAS_AVIONES_OCCIDENTE, 'Aviones de EE. UU., Europa y aliados'),
  armas(ARMAS_AEREO_DEFENSA, 'Helicópteros, drones y defensa antiaérea'),
  armas(ARMAS_PAISES_HUECOS, 'Sistemas propios de los países con menos cobertura'),
  armas(ARMAS_HELIS_SUBS, 'Helicópteros y submarinos que faltaban'),
  armas(ARMAS_APROX_2, 'Aproximaciones del arsenal que faltaban (2)'),
  epoca(EJERCITOS_ANTIGUOS),
  monumentos(MONUMENTOS_AA, 'Monumentos de Asia, Oriente Medio, África y Oceanía'),
  monumentos(MONUMENTOS_AE, 'Monumentos de América y Europa'),
  monumentos(MONUMENTOS_MAS_ASIA, 'Un icono por ciudad: Asia'),
  monumentos(MONUMENTOS_MAS_ORIENTE_AFRICA, 'Un icono por ciudad: Oriente Medio y África'),
  monumentos(MONUMENTOS_MAS_EUROPA, 'Un icono por ciudad: Europa'),
  monumentos(MONUMENTOS_MAS_AMERICA, 'Un icono por ciudad: América y Oceanía'),
  monumentos(MONUMENTOS_MAS_FALTAN, 'Un icono por ciudad: las que faltaban'),
  civiles(CIVILES_CIUDAD, 'Ciudad, tecnología y espacio', {nombres: NOMBRES_CIVIL_CIUDAD, tamanos: TAMANO_CIVIL_CIUDAD, alturas: ALTURA_CIVIL_CIUDAD, tipo: 'ciudad'}),
  civiles(ENERGIA, 'Energía e infraestructura', {nombres: NOMBRES_ENERGIA, tamanos: TAMANO_RELATIVO_ENERGIA, marinas: MARINAS_ENERGIA, animar: animarEnergia, tipo: 'energia'}),
  civiles(CIVILES_TRANSPORTE, 'Transporte', {nombres: NOMBRES_CIVIL, tamanos: TAMANO_RELATIVO_CIVIL, medidas: MEDIDAS_CIVIL, tipo: 'transporte'}),
  // Kit urbano: sus metros son [ancho x, fondo y, alto z]; aquí van como [largo, ancho, alto] (largo = el mayor en planta).
  civiles(Object.fromEntries(Object.entries(KIT_URBANO).map(([k, f]) => [k, {nombre: f.nombre, crear: () => f.crear(),
    metros: [Math.max(f.metros[0], f.metros[1]), Math.min(f.metros[0], f.metros[1]), f.metros[2]] as [number, number, number]}])), 'Kit urbano', {tipo: 'urbano'}),
  ferro(),
  tecnicos(),
  estaciones(),
  nuevos(),
  infraEspacial(),
  genericas(),
];

// ── Índice ───────────────────────────────────────────────────────────────────────────

/**
 * Forma canónica de un nombre: sin acentos, minúsculas y solo letras y cifras («F-35I» = «f35i» = «F 35 I»). Las letras
 * de otras escrituras se conservan (persa «خیبرشکن», coreano «화성-18»): antes quedaban en nada y chocaban entre sí.
 */
export const normalizarNombre = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Nombres que se derivan del rótulo: el nombre entero y lo que va antes del paréntesis. */
const derivados = (nombre: string) => {
  const sin = nombre.replace(/\s*\(.*?\)\s*/g, ' ').trim();
  return [nombre, sin];
};

let piezas: Pieza3d[] | null = null;
let porClave: Map<string, Pieza3d> | null = null;
let indice: Map<string, string> | null = null;
/** Claves repetidas entre familias (la primera manda); el generador del servidor falla si hay alguna. */
export const claveRepetidas: string[] = [];


/**
 * Medidas [largo, ancho, alto] (m) de las piezas que no traían ficha: sin ellas no se podían poner a escala real en el
 * mapa (docs/ESCALA-REAL.md). Fuente de cada una (la misma en docs/ESCALA-REAL.md §3):
 *  · Starship/Super Heavy: SpaceX (Starship Block 2: propulsor 71 m, nave 52,1 m, pila 123,1 m, Ø 9 m). Torre de
 *    integración de Starbase ≈ 146 m (Wikipedia, «SpaceX Starbase»); la planta (torre + mesa + rampa), medida en el modelo
 *    (estimada, ±15 %).
 *  · Tamir: 3 m × 0,16 m (Rafael / Wikipedia, «Iron Dome»). Lanzador y radar de la Cúpula: estimados sobre fotografías
 *    (±15 %; Rafael/IAI no publican medidas), como dice su constructor (src/modelos-nuevos.ts).
 *  · Civiles (ciudad, energía): las medidas reales de la instalación de referencia con que se construyó cada modelo en
 *    metros (comentario de su constructor en src/modelos-civiles-*.ts: Vestas V150, metanero Moss de 288 m, Falcon 9…);
 *    las genéricas (skyline, hospital, campus, mina, aeropuerto, constelación) son «plausibles», no de un sitio concreto
 *    (estimadas ±25 %). La constelación es ilustrativa: en órbita los satélites van a decenas de km.
 */
export const MEDIDAS_SIN_FICHA: Record<string, [number, number, number]> = {
  skyline: [303.8, 220, 623.1], 'edificio-residencial': [80, 36, 53.1], hospital: [230, 170, 62.8], 'centro-datos': [400, 250, 36.3],
  'fabrica-chips': [420, 301, 53.2], gigafabrica: [1160, 520, 36.3], 'campus-tecnologico': [752.3, 660, 21.3],
  'satelite-internet': [13.1, 2.8, 0.4], 'satelite-gps': [19.2, 4.3, 3.3], constelacion: [73.8, 40.1, 3.4],
  'estacion-terrena': [70, 50, 17.1], cohete: [34, 34, 76.7], 'cohete-aterrizado': [48, 48, 51.8], silos: [110, 80, 50.5],
  tractor: [6.2, 3.1, 3.7], cosechadora: [11.4, 10.7, 4.5], mina: [2137.7, 1580.5, 279], 'camion-minero': [15.5, 10, 7.8],
  aeropuerto: [420, 290, 93.5], represa: [800, 600, 249.2], 'central-nuclear': [425, 365, 270.5], 'central-termica': [445, 365, 266.6],
  aerogenerador: [130.2, 40.1, 194.8], 'aerogenerador-marino': [191, 33.7, 271.7], 'parque-eolico-marino': [788.9, 284.5, 206.8],
  'planta-solar': [405, 305, 13.5], refineria: [477.6, 385, 116.3], 'plataforma-petrolera': [126.9, 101.2, 105.1],
  'terminal-gnl': [470, 432, 60.6], metanero: [288, 49, 52.4], 'tanques-esfericos': [145, 105, 21], oleoducto: [160, 14, 5.6],
  gasoducto: [160.2, 155, 39.5], 'torre-alta-tension': [260.1, 34, 53.4], 'puente-atirantado': [1020, 56, 196.9],
  'super-heavy': [9, 9, 72.3], starship: [9, 9, 52.1], 'starship-completo': [9, 9, 124.4], 'torre-lanzamiento': [90, 65.4, 146],
  'cupula-lanzador': [9.5, 8.1, 1.3], 'cupula-radar': [8.8, 7.6, 5.9], tamir: [3, 0.16, 0.16],
};

const construir = () => {
  piezas = [];
  porClave = new Map();
  for (const fam of FAMILIAS()) {
    for (const p of fam) {
      if (porClave.has(p.clave)) {
        claveRepetidas.push(p.clave);
        console.warn(`[catálogo 3D] clave repetida «${p.clave}»: se queda la primera (${porClave.get(p.clave)!.nombre}).`);
        continue;
      }
      p.sinonimos = [...new Set([...p.sinonimos, ...(SINONIMOS[p.clave] ?? [])])];
      if (!p.metros && MEDIDAS_SIN_FICHA[p.clave]) p.metros = MEDIDAS_SIN_FICHA[p.clave];
      if (NOTAS[p.clave]) p.nota = NOTAS[p.clave];
      if (p.nota && NOTAS_EN[p.clave]) p.nota_en = NOTAS_EN[p.clave];
      p.nombre_en = NOMBRES_EN[p.clave] ?? p.nombre_en ?? p.nombre;
      p.grupo_en = GRUPOS_EN[p.grupo] ?? p.grupo;
      if (p.ciudad) p.ciudad_en = CIUDADES_EN[p.ciudad] ?? p.ciudad;
      p.descripcion = describirPieza3d(p, false);
      p.descripcion_en = describirPieza3d(p, true);
      piezas.push(p);
      porClave.set(p.clave, p);
    }
  }
  // Prioridad: clave exacta > nombres y sinónimos de piezas de país > los de las genéricas.
  indice = new Map();
  const poner = (s: string, clave: string) => {
    const n = normalizarNombre(s);
    if (n && !indice!.has(n)) indice!.set(n, clave);
  };
  for (const p of piezas) poner(p.clave, p.clave);
  for (const generica of [false, true]) {
    for (const p of piezas) {
      if (Boolean(p.generica) !== generica) continue;
      for (const s of [...derivados(p.nombre), ...p.sinonimos]) poner(s, p.clave);
    }
  }
  // El nombre en inglés, el último: «Eiffel Tower», «Iron Dome (launcher)» encuentran su pieza sin pisar ningún sinónimo.
  for (const p of piezas) if (p.nombre_en && p.nombre_en !== p.nombre) for (const s of derivados(p.nombre_en)) poner(s, p.clave);
};

/** Todas las piezas del catálogo. */
export const catalogo3d = (): Pieza3d[] => {
  if (!piezas) construir();
  return piezas!;
};

/** Pieza por su clave exacta. */
export const piezaPorClave = (clave: string | undefined | null): Pieza3d | undefined => {
  if (!clave) return undefined;
  if (!porClave) construir();
  return porClave!.get(clave);
};

/** Clave de la pieza para un nombre cualquiera (clave, nombre, sinónimo en español o inglés), o null. */
export const resolverPieza = (nombre: string | undefined | null): string | null => {
  if (!nombre) return null;
  if (!indice) construir();
  if (porClave!.has(nombre)) return nombre;
  return indice!.get(normalizarNombre(nombre)) ?? null;
};

/** Índice de nombres normalizados → clave (para el servidor). */
export const indiceNombres = (): Record<string, string> => {
  if (!indice) construir();
  return Object.fromEntries(indice!);
};

// ── Países (para buscar «Irán», «Israel», «Russia»…) ─────────────────────────────────
export const NOMBRES_PAIS: Record<string, string[]> = {
  USA: ['Estados Unidos', 'EE. UU.', 'EEUU', 'United States', 'USA', 'US', 'americano', 'estadounidense'],
  RUS: ['Rusia', 'Russia', 'ruso', 'rusa'], CHN: ['China', 'chino', 'china popular'], IRN: ['Irán', 'Iran', 'iraní', 'persa'],
  ISR: ['Israel', 'israelí', 'israeli'], PRK: ['Corea del Norte', 'North Korea', 'norcoreano'], KOR: ['Corea del Sur', 'South Korea', 'surcoreano'],
  IND: ['India', 'indio'], PAK: ['Pakistán', 'Pakistan', 'pakistaní'], TUR: ['Turquía', 'Turkey', 'Türkiye', 'turco'],
  GBR: ['Reino Unido', 'United Kingdom', 'UK', 'británico', 'Gran Bretaña'], FRA: ['Francia', 'France', 'francés'],
  DEU: ['Alemania', 'Germany', 'alemán'], JPN: ['Japón', 'Japan', 'japonés'], UKR: ['Ucrania', 'Ukraine', 'ucraniano'],
  SAU: ['Arabia Saudí', 'Arabia Saudita', 'Saudi Arabia', 'saudí'], ARE: ['Emiratos Árabes Unidos', 'EAU', 'UAE', 'emiratí'],
  EGY: ['Egipto', 'Egypt', 'egipcio'], SYR: ['Siria', 'Syria', 'sirio'], IRQ: ['Irak', 'Iraq', 'iraquí'], YEM: ['Yemen', 'hutíes', 'houthis'],
  LBN: ['Líbano', 'Lebanon', 'Hezbolá'], QAT: ['Catar', 'Qatar'], KWT: ['Kuwait'], BHR: ['Baréin', 'Bahrain'], JOR: ['Jordania', 'Jordan'],
  POL: ['Polonia', 'Poland', 'polaco'], ESP: ['España', 'Spain', 'español'], ITA: ['Italia', 'Italy', 'italiano'],
  NLD: ['Países Bajos', 'Holanda', 'Netherlands'], GRC: ['Grecia', 'Greece'], TWN: ['Taiwán', 'Taiwan', 'taiwanés'],
  AUS: ['Australia', 'australiano'], CAN: ['Canadá', 'Canada'], VNM: ['Vietnam'], IDN: ['Indonesia'], MYS: ['Malasia', 'Malaysia'],
  SGP: ['Singapur', 'Singapore'], PHL: ['Filipinas', 'Philippines'], BLR: ['Bielorrusia', 'Belarus'], DZA: ['Argelia', 'Algeria'],
  MAR: ['Marruecos', 'Morocco'], SWE: ['Suecia', 'Sweden'], FIN: ['Finlandia', 'Finland'], NOR: ['Noruega', 'Norway'], DNK: ['Dinamarca', 'Denmark'],
  ROU: ['Rumanía', 'Romania'], HUN: ['Hungría', 'Hungary'], EST: ['Estonia'], LTU: ['Lituania', 'Lithuania'], LVA: ['Letonia', 'Latvia'],
  ARM: ['Armenia'], AZE: ['Azerbaiyán', 'Azerbaijan'], KAZ: ['Kazajistán', 'Kazakhstan'], TKM: ['Turkmenistán'], UZB: ['Uzbekistán'],
  VEN: ['Venezuela'], MMR: ['Myanmar', 'Birmania'], NGA: ['Nigeria'], SRB: ['Serbia'], PER: ['Perú', 'Peru'], CYP: ['Chipre', 'Cyprus'],
  HRV: ['Croacia', 'Croatia'], BEL: ['Bélgica', 'Belgium'], CHE: ['Suiza', 'Switzerland'], CZE: ['Chequia', 'República Checa'],
  THA: ['Tailandia', 'Thailand', 'tailandés'], BRA: ['Brasil', 'Brazil', 'brasileño'], ARG: ['Argentina'], ETH: ['Etiopía', 'Ethiopia'],
  BGD: ['Bangladés', 'Bangladesh'], AUT: ['Austria'], SVK: ['Eslovaquia', 'Slovakia'], GEO: ['Georgia'],
};
let indicePais: Map<string, string> | null = null;
/** ISO-3 de un país por su código o su nombre (español o inglés), o null. */
export const resolverPais = (s: string | undefined | null): string | null => {
  if (!s) return null;
  if (/^[A-Za-z]{3}$/.test(s.trim()) && NOMBRES_PAIS[s.trim().toUpperCase()]) return s.trim().toUpperCase();
  if (!indicePais) {
    indicePais = new Map();
    for (const [iso, ns] of Object.entries(NOMBRES_PAIS)) for (const n of [iso, ...ns]) indicePais.set(normalizarNombre(n), iso);
  }
  return indicePais.get(normalizarNombre(s)) ?? (/^[A-Za-z]{3}$/.test(s.trim()) ? s.trim().toUpperCase() : null);
};

// ── Búsqueda ─────────────────────────────────────────────────────────────────────────
export type FiltroPiezas = {texto?: string; pais?: string; tipo?: string; familia?: Familia};

/**
 * Busca piezas por texto libre (nombre, sinónimo, tipo o país: «F-35», «Irán», «misil iraní», «portaaviones chino»),
 * y/o por país (usuario u origen), tipo y familia. Ordena por relevancia: la clave o el sinónimo exactos primero.
 */
export const buscarPiezas = (f: FiltroPiezas = {}): Pieza3d[] => {
  const todas = catalogo3d();
  const iso = f.pais ? resolverPais(f.pais) : null;
  const tipo = f.tipo ? normalizarNombre(f.tipo) : null;
  let lista = todas.filter((p) => (!f.familia || p.familia === f.familia)
    && (!iso || p.paises.includes(iso) || p.origen === iso)
    && (!tipo || normalizarNombre(p.tipo) === tipo || normalizarNombre(p.grupo).includes(tipo)));
  const q = (f.texto ?? '').trim();
  if (!q) return lista;
  const exacta = resolverPieza(q);
  const palabras = q.split(/[\s,;]+/).map(normalizarNombre).filter(Boolean);
  const puntos = new Map<Pieza3d, number>();
  for (const p of lista) {
    const textos = [p.clave, p.nombre, p.nombre_en ?? '', p.tipo, p.grupo, p.grupo_en ?? '', ...p.sinonimos, ...(p.ciudad ? [p.ciudad] : []),
      ...[...new Set([...(p.origen ? [p.origen] : []), ...p.paises])].flatMap((i) => [i, ...(NOMBRES_PAIS[i] ?? [])])].map(normalizarNombre);
    // Todas las palabras deben aparecer (salvo en la pieza que el texto nombra entero).
    let s = p.clave === exacta ? 100 : 0;
    let todas = true;
    for (const w of palabras) {
      const m = textos.some((t) => t === w) ? 10 : textos.some((t) => t.startsWith(w)) ? 6 : w.length >= 5 && textos.some((t) => t.includes(w)) ? 3 : 0;
      if (!m) {
        todas = false;
        break;
      }
      s += m;
    }
    if (!todas && p.clave !== exacta) continue;
    if (s > 0) puntos.set(p, s + (p.generica ? 0 : 1));
  }
  lista = [...puntos.keys()].sort((a, b) => puntos.get(b)! - puntos.get(a)!);
  return lista;
};

/** Ficha plana (sin constructor) para el servidor y la depuración. */
export const fichaPlana = (p: Pieza3d) => ({
  clave: p.clave, nombre: p.nombre, ...(p.nombre_en ? {nombre_en: p.nombre_en} : {}), familia: p.familia, tipo: p.tipo, grupo: p.grupo,
  ...(p.grupo_en ? {grupo_en: p.grupo_en} : {}), ...(p.descripcion ? {descripcion: p.descripcion, descripcion_en: p.descripcion_en} : {}),
  ...(p.origen ? {origen: p.origen} : {}), paises: p.paises, ...(p.metros ? {metros: p.metros} : {}), ...(p.diametro ? {diametro: p.diametro} : {}), tam: p.tam,
  vuela: p.vuela, naval: p.naval, altura: p.altura, pintura: p.pintura, ...(p.generica ? {generica: true} : {}),
  ...(p.bando ? {bando: true} : {}), ...(p.epoca ? {epoca: p.epoca} : {}), ...(p.periodo ? {periodo: p.periodo, fuente: p.fuente, ...(p.fuente_en ? {fuente_en: p.fuente_en} : {})} : {}),
  ...(p.en ? {en: p.en} : {}), ...(p.ciudad ? {ciudad: p.ciudad, ciudad_en: p.ciudad_en} : {}), ...(p.rumbo ? {rumbo: p.rumbo} : {}),
  ...(p.nota ? {nota: p.nota, ...(p.nota_en ? {nota_en: p.nota_en} : {})} : {}),
  ...(p.licencia ? {fuente: p.fuente, fuente_en: p.fuente_en, licencia: p.licencia, licencia_en: p.licencia_en} : {}),
  ...(p.puertos ? {puertos: p.puertos, orbita: p.orbita} : {}), sinonimos: p.sinonimos,
});
