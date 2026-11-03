import type {LonLat} from './proyecto';
import {idiomaActual} from './i18n';

export type Lugar = {nombre: string; detalle: string; en: LonLat; zoom: number; iso?: string; tipo: 'pais' | 'ciudad' | 'mar'};
/** En el índice, cada lugar lleva su nombre y su detalle en los dos idiomas; `buscar` devuelve los del idioma pedido. */
type Bilingue = {nombre_en: string; detalle_en: string};

/** Países de Natural Earth (ciudades) que no casan con paises-etiquetas por su nombre inglés: su nombre en español. */
const PAIS_ES_EXTRA: Record<string, string> = {
  'Guinea Bissau': 'Guinea-Bisáu', 'Dominican Republic': 'República Dominicana', 'Equatorial Guinea': 'Guinea Ecuatorial',
  'Congo (Kinshasa)': 'RD del Congo', 'The Gambia': 'Gambia', 'Congo (Brazzaville)': 'Rep. del Congo', Aland: 'Åland',
  'Ivory Coast': 'Costa de Marfil', 'Sao Tome and Principe': 'Santo Tomé y Príncipe', 'Northern Cyprus': 'Chipre del Norte',
  'South Sudan': 'Sudán del Sur', 'Faroe Islands': 'Islas Feroe', 'Central African Republic': 'República Centroafricana',
  'Bosnia and Herzegovina': 'Bosnia y Herzegovina', 'Solomon Islands': 'Islas Salomón', 'Northern Mariana Islands': 'Islas Marianas del Norte',
  'United States Virgin Islands': 'Islas Vírgenes de EE. UU.', 'South Georgia and the Islands': 'Georgias del Sur',
  'Falkland Islands': 'Islas Malvinas', 'Cayman Islands': 'Islas Caimán', 'Turks and Caicos Islands': 'Islas Turcas y Caicos',
  Curacao: 'Curazao', 'Cape Verde': 'Cabo Verde', 'Svalbard and Jan Mayen Islands': 'Svalbard y Jan Mayen',
  'Federated States of Micronesia': 'Micronesia', 'Marshall Islands': 'Islas Marshall', 'Western Sahara': 'Sáhara Occidental',
  'Macau S.A.R': 'Macao', 'Cook Islands': 'Islas Cook', 'Saint Vincent and the Grenadines': 'San Vicente y las Granadinas',
  'Saint Kitts and Nevis': 'San Cristóbal y Nieves', 'French Polynesia': 'Polinesia Francesa', 'The Bahamas': 'Bahamas',
  'Antigua and Barbuda': 'Antigua y Barbuda', 'East Timor': 'Timor Oriental', 'Hong Kong S.A.R.': 'Hong Kong',
  'Necw Zealand': 'Nueva Zelanda', 'Chatham Islands': 'Islas Chatham', Tokelau: 'Tokelau', 'Kermadec Islands': 'Islas Kermadec',
};
const PAIS_EN_ARREGLO: Record<string, string> = {'Necw Zealand': 'New Zealand', 'Macau S.A.R': 'Macau', 'Hong Kong S.A.R.': 'Hong Kong'};
/** Tipos de región de Natural Earth admin-1 (en inglés en los datos) en español; los raros quedan como «Región». */
const TIPO_REGION_ES: Record<string, string> = {
  Province: 'Provincia', Department: 'Departamento', State: 'Estado', Region: 'Región', District: 'Distrito', County: 'Condado',
  Municipality: 'Municipio', 'Metropolitan department': 'Departamento metropolitano', Prefecture: 'Prefectura', Governorate: 'Gobernación',
  'Statistical Region': 'Región estadística', Republic: 'República', Canton: 'Cantón', 'Autonomous Community': 'Comunidad autónoma',
  Parish: 'Parroquia', 'Unitary Authority': 'Autoridad unitaria', Emirate: 'Emirato', Territory: 'Territorio',
  'Autonomous Region': 'Región autónoma', 'Autonomous Province': 'Provincia autónoma', 'Federal District': 'Distrito federal',
  'Union Territory': 'Territorio de la Unión', Division: 'División', City: 'Ciudad', 'Federal City': 'Ciudad federal',
  Departamento: 'Departamento', 'Overseas department': 'Departamento de ultramar', Atoll: 'Atolón',
};

const limpiar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

type Entrada = Lugar & Bilingue & {clave: string; peso: number};
/**
 * Carga del índice, compartida: se guarda la promesa (no el resultado) para que las teclas que llegan mientras se
 * descarga esperen a la misma carga en vez de bajar otra vez los ~3,7 MB. Si falla (sin red), se olvida y la próxima
 * búsqueda lo reintenta.
 */
let carga: Promise<Entrada[]> | null = null;

// Búsqueda sin conexión sobre Natural Earth: países (nombre en español e inglés), ciudades y mares.
export const cargarIndice = () => {
  carga ??= construirIndice().catch((e) => {
    carga = null;
    throw e;
  });
  return carga;
};

const construirIndice = async (): Promise<Entrada[]> => {
  const [paises, ciudades, mares, extra, regiones] = await Promise.all(
    ['data/paises-etiquetas.geojson', 'data/ciudades.geojson', 'data/mares.geojson', 'data/lugares-extra.geojson', 'data/regiones.geojson']
      .map((u) => fetch(u).then((r) => {
        if (!r.ok) throw new Error(`No pude cargar ${u} (${r.status})`);
        return r.json();
      })),
  );
  const out: Entrada[] = [];
  // País por su nombre inglés (las ciudades de Natural Earth lo traen así) y por ISO (regiones) → nombre en español.
  const paisEs = new Map<string, string>(Object.entries(PAIS_ES_EXTRA));
  const paisIso = new Map<string, [string, string]>();
  for (const f of paises.features) {
    const pr = f.properties;
    if (pr.nombre_en && pr.nombre) paisEs.set(pr.nombre_en, pr.nombre);
    if (pr.iso) paisIso.set(pr.iso, [pr.nombre ?? pr.nombre_en, pr.nombre_en ?? pr.nombre]);
    const zoom = pr.rank <= 2 ? 3 : pr.rank <= 4 ? 4.2 : 5.5;
    for (const n of new Set([pr.nombre, pr.nombre_en].filter(Boolean))) {
      out.push({nombre: pr.nombre, nombre_en: pr.nombre_en ?? pr.nombre, detalle: 'País', detalle_en: 'Country', en: f.geometry.coordinates,
        zoom, iso: pr.iso, tipo: 'pais', clave: limpiar(n as string), peso: 0});
    }
  }
  for (const f of ciudades.features) {
    const pr = f.properties;
    const nom = pr.nombre ?? pr.nombre_en ?? pr.nombre_local;
    const pais = pr.pais ? PAIS_EN_ARREGLO[pr.pais] ?? pr.pais : '';
    for (const n of new Set([pr.nombre, pr.nombre_en, pr.nombre_local].filter(Boolean))) {
      out.push({nombre: nom, nombre_en: pr.nombre_en ?? nom, detalle: pais ? paisEs.get(pr.pais) ?? pais : 'Ciudad', detalle_en: pais || 'City',
        en: f.geometry.coordinates, zoom: 8, tipo: 'ciudad', clave: limpiar(n as string), peso: 1 + (pr.rank ?? 10) / 20});
    }
  }
  for (const f of mares.features) {
    const pr = f.properties;
    const n = pr.nombre ?? pr.nombre_en;
    if (!n) continue;
    // Centro aproximado: media de la caja del primer anillo.
    const anillo = (f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates[0][0]) as LonLat[];
    const xs = anillo.map((c) => c[0]);
    const ys = anillo.map((c) => c[1]);
    out.push({nombre: n, nombre_en: pr.nombre_en ?? n, detalle: 'Mar / golfo / estrecho', detalle_en: 'Sea / gulf / strait', en: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2],
      zoom: 5, tipo: 'mar', clave: limpiar(n), peso: 1.2});
  }
  // Estrechos, regiones y zonas en disputa que Natural Earth no trae como punto.
  for (const f of extra.features) {
    const pr = f.properties;
    for (const n of new Set([pr.nombre, pr.nombre_en].filter(Boolean))) {
      out.push({nombre: pr.nombre, nombre_en: pr.nombre_en ?? pr.nombre, detalle: 'Región / estrecho', detalle_en: 'Region / strait', en: f.geometry.coordinates, zoom: pr.zoom ?? 6, tipo: 'mar',
        clave: limpiar(n as string), peso: 0.5});
    }
  }
  // Estados, provincias y departamentos (Natural Earth admin-1).
  for (const f of regiones.features) {
    const pr = f.properties;
    for (const n of new Set([pr.nombre, pr.nombre_en, pr.nombre_local].filter(Boolean))) {
      const [pEs, pEn] = paisIso.get(pr.iso) ?? [paisEs.get(pr.pais) ?? pr.pais ?? '', pr.pais ?? ''];
      out.push({nombre: pr.nombre, nombre_en: pr.nombre_en ?? pr.nombre, detalle: `${TIPO_REGION_ES[pr.tipo] ?? 'Región'} · ${pEs}`,
        detalle_en: `${pr.tipo ?? 'Region'} · ${pEn}`, en: f.geometry.coordinates, zoom: pr.zoom ?? 6,
        tipo: 'mar', clave: limpiar(n as string), peso: 0.8});
    }
  }
  return out;
};

/** El lugar con su nombre y su detalle en el idioma pedido (por defecto, el de la interfaz). */
const enIdioma = (l: Entrada, idioma = idiomaActual()): Lugar => ({nombre: idioma === 'en' ? l.nombre_en : l.nombre,
  detalle: idioma === 'en' ? l.detalle_en : l.detalle, en: l.en, zoom: l.zoom, iso: l.iso, tipo: l.tipo});

export const buscar = async (q: string, max = 8): Promise<Lugar[]> => {
  const c = limpiar(q);
  if (c.length < 2) return [];
  const idx = await cargarIndice();
  const vistos = new Set<string>();
  return idx
    .map((l) => ({l, s: l.clave === c ? 0 : l.clave.startsWith(c) ? 1 : l.clave.includes(c) ? 2 : 99}))
    .filter((x) => x.s < 99)
    .sort((a, b) => a.s + a.l.peso - (b.s + b.l.peso))
    .filter((x) => {
      const k = `${x.l.tipo}:${x.l.nombre}:${x.l.detalle}`;
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    })
    .slice(0, max)
    .map((x) => enIdioma(x.l));
};

/** Ciudad conocida más cercana (para poner nombre por defecto a un pin). */
export const ciudadCercana = async (en: LonLat, maxKm = 40, idioma: 'es' | 'en' = 'es'): Promise<string | null> => {
  const idx = await cargarIndice();
  let mejor: string | null = null;
  let d0 = Infinity;
  for (const l of idx) {
    if (l.tipo !== 'ciudad') continue;
    const dx = (l.en[0] - en[0]) * Math.cos((en[1] * Math.PI) / 180) * 111;
    const dy = (l.en[1] - en[1]) * 111;
    const d = Math.hypot(dx, dy);
    if (d < d0) {
      d0 = d;
      mejor = idioma === 'en' ? l.nombre_en : l.nombre;
    }
  }
  return d0 <= maxKm ? mejor : null;
};
