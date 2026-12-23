// Épocas y frentes con datos: el mapa con las fronteras de otro año, la transición entre dos años, el territorio ocupado
// por fechas con su línea de frente, el rótulo de fecha, la leyenda de bandos y el etalonaje de archivo.
//
// Datos (public/data/historico, scripts/preparar-historico.py):
//   - mundo_<año>.geojson: fronteras de historical-basemaps (A. Ourednik, GPL-3.0) recortadas a la tierra de Natural Earth,
//     con nombre en español, fronteras solo en tierra (tipo 'frontera') y un punto de rótulo por entidad (tipo 'rotulo').
//   - ocupado-serie / frente-2026-10-17: DeepStateMap vía cyterat/deepstate-map-data (GPL-3.0), scripts/frente-ucrania/preparar.py.
//   - ucrania-dejure: Ucrania con Crimea (Natural Earth, dominio público).
// Ganchos (pequeños y marcados «Épocas» en cada archivo): capas.ts llama a factorModerno y aplicarEpocas, overlay.ts a
// pintarEpocas y conCreditosEpocas, exportar.ts y main.ts a precargarEpocas.

import polygonClipping, {type MultiPolygon} from 'polygon-clipping';
import polylabel from 'polylabel';
import type {ExpressionSpecification, FilterSpecification, GeoJSONSource, LayerSpecification, Map as MapLibre} from 'maplibre-gl';
import {pintarEncima, relevoDe, visibilidad, visibilidadConCortes} from './geo';
import {cortesDe} from './camara';
import {esFormatoMovil, LETRA_MOVIL} from './formatos';
import {anotarTexto, distanciaColor, type EntradaReel, mismaFamilia} from './reel';
import {BANDOS, filtroSinOcultos, paletaDe} from './estilos';
import type {ElemFrente, ElemPais, ElemTerritorio, Elemento, LonLat, OpcionesEstilo, Proyecto} from './proyecto';

type FC = GeoJSON.FeatureCollection;

/**
 * Años con fronteras (public/data/historico/indice.json). Los a. C. van en negativo (-500 = 500 a. C.; no hay año 0).
 * 3000 a. C. – 1900: historical-basemaps tal cual (scripts/epocas_antiguas.py); 1956 = 1960 con Vietnam partido.
 * 2000 – 2026: Natural Earth con los cambios reales de cada año (scripts/preparar-epocas-recientes.py).
 */
export const ANIOS_EPOCA = [-5000, -4000, -3000, -2000, -1500, -1000, -700, -500, -400, -323, -300, -200, -100, -1, 100, 200, 300, 400,
  500, 600, 700, 800, 900, 1000, 1100, 1200, 1279, 1300, 1400, 1492, 1500, 1530, 1600, 1650, 1700, 1715, 1783, 1800, 1815,
  1878, 1880, 1900, 1914, 1920, 1930, 1938, 1945, 1956, 1960, 1994, 2000, 2008, 2011, 2014, 2026];
/**
 * Año con datos para un año pedido: el más cercano (Roma en 117 → 100; 1939 → 1938). A igual distancia, el anterior (el
 * mapa vigente). Fuera del rango, el extremo.
 */
export const anioConDatos = (a: number) => {
  let mejor = ANIOS_EPOCA[0];
  for (const x of ANIOS_EPOCA) if (Math.abs(x - a) < Math.abs(mejor - a)) mejor = x;
  return mejor;
};
/** Año para leer: «500 a. C.», «117 d. C.», «1815». */
/** Año para pantalla; en un proyecto en inglés (opciones.idioma 'en'), «500 BC» / «AD 100». */
export const textoAnio = (a: number, idioma: 'es' | 'en' = 'es') => idioma === 'en'
  ? (a < 0 ? `${-a} BC` : a < 1000 ? `AD ${a}` : String(a))
  : (a < 0 ? `${-a} a. C.` : a < 1000 ? `${a} d. C.` : String(a));
/** Antes de este año no se pintan las ciudades de hoy (aplicarEpocas). */
const ANIO_SIN_CIUDADES = 1500;

/** Créditos cortos para la línea de fuente (la atribución completa, en public/ATRIBUCIONES.md). */
export const CREDITO_EPOCA = 'Fronteras aproximadas: historical-basemaps (GPL-3.0) y Natural Earth';
export const CREDITO_FRENTE = 'Frente: DeepStateMap (17-10-2026)';
/** Serie de fuentes libres (Perelik oficial de Ucrania + OCHA, CC BY-IGO): scripts/frente-ucrania/preparar-oficial.py. */
export const CREDITO_FRENTE_OFICIAL = 'Frente: Min. Desarrollo de Ucrania (Perelik) y OCHA CC BY-IGO (16-07-2026)';
/** Los mismos créditos en un proyecto en inglés. */
const CREDITOS_EN: Record<string, string> = {
  [CREDITO_EPOCA]: 'Approximate borders: historical-basemaps (GPL-3.0) and Natural Earth',
  [CREDITO_FRENTE]: 'Front line: DeepStateMap (17-10-2026)',
  [CREDITO_FRENTE_OFICIAL]: 'Front line: Ukraine Min. of Development (Perelik) and OCHA CC BY-IGO (16-07-2026)',
};

/** Líneas de frente publicadas (las de las demás fechas salen del borde del territorio). */
const LINEAS_FRENTE: Record<string, Record<string, string>> = {'ocupado-serie': {'2026-10-17': 'frente-2026-10-17'}};

// ── Datos ──────────────────────────────────────────────────────────────────────────────

const abs = (ruta: string) => new URL(ruta, document.baseURI).href;
const cargas = new Map<string, Promise<FC | null>>();
const listos = new Map<string, FC>();
let avisarListo: (() => void) | null = null;
/** El editor repinta cuando llega un archivo de época que aún se descargaba. */
export const alLlegarEpocas = (fn: () => void) => (avisarListo = fn);

const cargar = (nombre: string) => {
  let c = cargas.get(nombre);
  if (!c) {
    c = fetch(abs(`data/historico/${nombre}.geojson`)).then((r) => (r.ok ? r.json() : null)).then((j: FC | null) => {
      if (j?.features) {
        // Algunos países llevan dos puntos de rótulo (la URSS y Rusia: uno en Europa y otro en Siberia). Comparten id y
        // estado, así que salían los dos a la vez («RUSIA» dos veces): se numeran ('dup') y capas.ts elige uno por plano.
        const vistos = new Map<string, number>();
        // Nombre inglés del rótulo (mapa en inglés): los años de 2000 en adelante lo traen; los demás, el de su entidad.
        const enDe = new Map(j.features.filter((f) => !f.properties?.tipo).map((f) => [String(f.properties?.id), String(f.properties?.en ?? '')]));
        for (const f of j.features) {
          // Sin nombre inglés en los datos: el estándar de nombreEpocaEn (id de historical-basemaps, regiones romanas…).
          if (f.properties?.tipo === 'rotulo' && !f.properties.nombre_en) f.properties.nombre_en = enDe.get(String(f.properties.id)) ||
            nombreEpocaEn(String(f.properties.id ?? ''), String(f.properties.nombre ?? ''), Number(nombre.replace('mundo_', '')));
          if (f.properties?.tipo !== 'rotulo') continue;
          const id = String(f.properties.id ?? '');
          const n = vistos.get(id) ?? 0;
          vistos.set(id, n + 1);
          f.properties.dup = n;
        }
        listos.set(nombre, j);
        avisarListo?.();
      }
      return j;
    }).catch(() => null).then((j) => {
      // Un fallo (red cargada, 5xx) no se queda guardado: la próxima petición lo vuelve a intentar. Antes la promesa
      // fallida quedaba en caché y la época no salía nunca en ese render (fronteras de hoy o vacías).
      if (!j?.features) cargas.delete(nombre);
      return j;
    });
    cargas.set(nombre, c);
  }
  return c;
};
const archivoAnio = (a: number) => `mundo_${anioConDatos(a)}`;

/**
 * Regiones romanas y andalusíes que scripts/preparar-historico.py añade con id «region:<nombre español>»: su nombre
 * inglés estándar (el de la Wikipedia inglesa y el Barrington Atlas: Gaul, Thrace, Pannonia, Mauretania…).
 */
const REGIONES_EN: Record<string, string> = {
  'Al-Ándalus': 'Al-Andalus', 'Asia Menor': 'Asia Minor', Britania: 'Britannia', Dacia: 'Dacia', Egipto: 'Egypt',
  Galia: 'Gaul', Germania: 'Germania', Hispania: 'Hispania', Italia: 'Italia', Mauritania: 'Mauretania',
  Mesopotamia: 'Mesopotamia', Panonia: 'Pannonia', Siria: 'Syria', Tracia: 'Thrace', 'África': 'Africa',
};
/**
 * Nombre inglés del rótulo de una entidad de época: el id ES el nombre de historical-basemaps, que está en inglés
 * («Holy Roman Empire», «Achaemenid Empire», «Ottoman Empire»); las regiones, por la tabla; la inicial, en mayúscula
 * («minor states» → «Minor states»), salvo los nombres indígenas que la llevan en minúscula a propósito (con paréntesis).
 */
export const nombreEpocaEn = (id: string, es: string, anio = NaN) => {
  if (id.startsWith('region:')) return REGIONES_EN[id.slice(7)] ?? es;
  // historical-basemaps llama «Manchu Empire» a China hasta 1914: el nombre inglés corriente es «Qing Empire», y desde
  // 1912 es la República de China (el español ya dice «China»).
  if (id === 'Manchu Empire') return anio >= 1912 ? 'China' : 'Qing Empire';
  if (!id || id.startsWith('_')) return es;
  return /^[a-z]/.test(id) && !/\(/.test(id) ? id[0].toUpperCase() + id.slice(1) : id;
};
/** Fronteras del año con datos más cercano a `a` (la misma caché que el editor): para la vista previa de la pestaña Historia. */
export const geojsonEpoca = (a: number) => cargar(archivoAnio(a));
/** Año de las fronteras de un elemento época: el pedido en «fronteras» o el más cercano a su año. */
const fronterasDe = (e: {anio: number; fronteras?: number}) => anioConDatos(e.fronteras ?? e.anio);

const usaEpoca = (p: Proyecto) => Boolean(p.epoca) || p.elementos.some((e) => e.tipo === 'epoca' ||
  ((e.tipo === 'pais' || e.tipo === 'territorio') && e.epoca));

/** Archivos que necesita el proyecto. */
const archivosDe = (p: Proyecto) => {
  const s = new Set<string>();
  if (p.epoca) s.add(archivoAnio(p.epoca));
  for (const e of p.elementos) {
    if (e.tipo === 'epoca') s.add(`mundo_${fronterasDe(e)}`);
    if ((e.tipo === 'pais' || e.tipo === 'territorio') && e.epoca) s.add(archivoAnio(e.epoca));
    if (e.tipo === 'pais' && e.dejure && e.iso === 'UKR') s.add('ucrania-dejure');
    if (e.tipo === 'frente') {
      s.add(e.datos);
      if (e.pais === 'UKR') s.add('ucrania-dejure');
      for (const l of Object.values(LINEAS_FRENTE[e.datos] ?? {})) s.add(l);
    }
  }
  return s;
};

/** Todo lo que el proyecto necesita, listo antes de pintar (el render no espera a nada más). */
export const precargarEpocas = async (p: Proyecto) => {
  const conIso = p.elementos.some((e) => (e.tipo === 'pais' || e.tipo === 'territorio') && /^[A-Z]{3}$/.test(e.iso));
  await Promise.all([...[...archivosDe(p)].map(cargar), usaEpoca(p) && conIso ? cargarNombresIso() : null]);
  // Hasta tres reintentos de lo que no llegó (con espera creciente): el render no pinta un año sin sus fronteras.
  for (let i = 1; i <= 3; i++) {
    const faltan = [...archivosDe(p)].filter((f) => !listos.has(f));
    if (!faltan.length) break;
    await new Promise((ok) => setTimeout(ok, 500 * i));
    await Promise.all(faltan.map(cargar));
  }
};

/**
 * ¿Están pintables las fronteras de las épocas del segundo t? Cada año que se ve (epocasEn) tiene su archivo descargado,
 * su hueco con ese año y la fuente de MapLibre procesada. El render espera a esto (exportar.ts, esperarListo) en vez de
 * a un tiempo fijo: bajo carga, a los 30 s salían fronteras de otro año o ninguna (épocas, 20-10).
 */
export const epocasListas = (map: MapLibre, p: Proyecto, t: number) => {
  if (!usaEpoca(p)) return true;
  const est = estados.get(map);
  // El año que manda (el de más peso): es el que da fronteras y nombres; su fuente la procesa MapLibre (map.loaded()).
  const c = epocasEn(p, t)[0];
  if (!c) return true;
  return listos.has(`mundo_${c.anio}`) && (est?.anios.indexOf(c.anio) ?? -1) >= 0;
};

const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

type Entidad = {id: string; es: string; en: string; sujeto: string; grupo: string; parte: string; geo: MultiPolygon};
type Indice = {entidades: Map<string, Entidad>; porClave: Map<string, string[]>};
const indices = new Map<number, Indice>();
const indiceDe = (anio: number): Indice | null => {
  const a = anioConDatos(anio);
  const hecho = indices.get(a);
  if (hecho) return hecho;
  const fc = listos.get(`mundo_${a}`);
  if (!fc) return null;
  const entidades = new Map<string, Entidad>();
  const porClave = new Map<string, string[]>();
  const poner = (k: string, id: string) => {
    if (!k) return;
    const n = normal(k);
    porClave.set(n, [...(porClave.get(n) ?? []), id]);
  };
  for (const f of fc.features) {
    const q = f.properties ?? {};
    if (q.tipo || !f.geometry) continue;
    const g = f.geometry;
    const geo = (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) as MultiPolygon;
    const ent: Entidad = {id: String(q.id), es: String(q.es ?? ''), en: String(q.en ?? ''), sujeto: String(q.sujeto ?? ''),
      grupo: String(q.grupo ?? ''), parte: String(q.parte ?? ''), geo};
    entidades.set(ent.id, ent);
  }
  // Por orden de preferencia: nombre propio (español o inglés), después grupo ('Alemania (zonas de ocupación)'), después
  // el estado del que es parte ('URSS' incluye la RSS de Ucrania).
  for (const e of entidades.values()) {
    poner(e.es, e.id);
    if (normal(e.en) !== normal(e.es)) poner(e.en, e.id);
  }
  const sumar = (k: string, id: string) => porClave.set(normal(k), [...new Set([...(porClave.get(normal(k)) ?? []), id])]);
  for (const e of entidades.values()) if (e.grupo) sumar(e.grupo, e.id);
  for (const e of entidades.values()) {
    if (e.parte) {
      const padre = entidades.get(e.parte);
      if (padre) for (const k of [padre.es, padre.en]) sumar(k, e.id);
    }
  }
  const ind = {entidades, porClave};
  indices.set(a, ind);
  return ind;
};

/** Nombres de Natural Earth por ISO (data/paises-etiquetas.geojson): 'DEU' → Alemania / Germany. */
let nombresIso: Map<string, string[]> | null = null;
let cargaNombres: Promise<unknown> | null = null;
const cargarNombresIso = () => {
  cargaNombres ??= fetch(abs('data/paises-etiquetas.geojson')).then((r) => r.json()).then((d: FC) => {
    nombresIso = new Map(d.features.map((f) => [String(f.properties?.iso), [String(f.properties?.nombre ?? ''),
      String(f.properties?.nombre_en ?? '')]]));
    avisarListo?.();
  }).catch(() => (nombresIso = new Map()));
  return cargaNombres;
};

/**
 * Entidades de ese año que nombra `clave`: un nombre de entonces (español o inglés, sin acentos ni mayúsculas), un grupo
 * o un ISO-3 actual cuyo país ya existía con ese nombre (FRA en 1914 → Francia; POL en 1914 → nada: era del Imperio ruso).
 */
export const resolverEntidad = (anio: number, clave: string): string[] => {
  const ind = indiceDe(anio);
  if (!ind) return [];
  const directo = ind.porClave.get(normal(clave));
  if (directo?.length) return directo;
  if (/^[A-Z]{3}$/.test(clave)) {
    for (const n of nombresIso?.get(clave) ?? []) {
      const r = ind.porClave.get(normal(n));
      if (r?.length) return r;
    }
  }
  return [];
};

/** Nombres en español de las entidades de un año (para listarlas en el MCP o en el inspector). */
export const entidadesDe = (anio: number) => [...(indiceDe(anio)?.entidades.values() ?? [])].map((e) => e.es).filter(Boolean);

// ── Qué época se ve en el segundo t ─────────────────────────────────────────────────────

type Capa = {anio: number; peso: number; rotulos: boolean; texto: string};

/**
 * Épocas visibles en t con su peso (suman 1 o menos; el resto es el mapa actual). Cada elemento 'epoca' entra con su
 * fundido y tapa a las anteriores: si la anterior se va a la vez (hasta = desde de la nueva), el fundido es cruzado.
 */
export const epocasEn = (p: Proyecto, t: number): Capa[] => {
  let capas: Capa[] = p.epoca ? [{anio: anioConDatos(p.epoca), peso: 1, rotulos: true, texto: textoAnio(p.epoca, p.opciones?.idioma)}] : [];
  const els = p.elementos.filter((e) => e.tipo === 'epoca' && !e.oculto).sort((a, b) => a.desde - b.desde);
  for (const e of els) {
    if (e.tipo !== 'epoca') continue;
    // Una época que empieza en el segundo 0 ya está puesta (no se funde desde el mapa de hoy); solo se va con su fundido.
    // En un corte de cámara cambia de golpe con el corte (geo.ts, visibilidadConCortes).
    const cortes = cortesDe(p.camara);
    // Si sale en un corte, el fotograma del corte ya es del plano nuevo (geo.ts, visibilidadConCortes).
    const cs = e.hasta == null ? undefined : cortes.find((c) => Math.abs(c - (e.hasta as number)) < 0.15);
    const fs = Math.max(1e-4, e.fundido);
    const sale = e.hasta == null ? 1 : cs != null ? (t < cs - 1e-6 ? 1 : 0) : Math.min(1, Math.max(0, (e.hasta + fs - t) / fs));
    const w = e.desde <= 0 ? sale : visibilidadConCortes(t, e.desde, e.hasta, e.fundido, cortes);
    if (w <= 0) continue;
    const s = capas.reduce((a, c) => a + c.peso, 0);
    if (s + w > 1 && s > 0) capas = capas.map((c) => ({...c, peso: (c.peso * (1 - w)) / s}));
    capas.push({anio: fronterasDe(e), peso: w, rotulos: e.rotulos !== false, texto: textoAnio(e.anio, p.opciones?.idioma)});
  }
  // Mismo año dos veces: una sola capa. Como mucho dos años a la vez (los de más peso).
  const junta = new Map<number, Capa>();
  for (const c of capas) {
    const y = junta.get(c.anio);
    if (y) junta.set(c.anio, {...y, peso: y.peso + c.peso, texto: c.peso > y.peso ? c.texto : y.texto});
    else junta.set(c.anio, c);
  }
  // A igual peso (mitad exacta del fundido) manda la más nueva: sus rótulos y su año son los que se ven.
  const orden = [...junta.values()];
  return orden.filter((c) => c.peso > 0.002)
    .sort((a, b) => b.peso - a.peso || orden.indexOf(b) - orden.indexOf(a)).slice(0, 2);
};

const pesoEpocas = (capas: Capa[]) => Math.min(1, capas.reduce((a, c) => a + c.peso, 0));

const enEpoca = (e: ElemPais | ElemTerritorio, anio: number) => !e.epoca || anioConDatos(e.epoca) === anio;

/**
 * Gancho de capas.ts: parte (0–1) de la opacidad de un país o territorio que se sigue pintando con las fronteras actuales.
 * 0 = lo pinta del todo la época (o Ucrania con Crimea); 1 = no es cosa de las épocas.
 */
export const factorModerno = (e: ElemPais | ElemTerritorio, p: Proyecto, t: number) => {
  if (e.tipo === 'pais' && e.dejure && e.iso === 'UKR' && listos.has('ucrania-dejure')) return 0;
  if (!usaEpoca(p)) return 1;
  const capas = epocasEn(p, t);
  if (e.epoca) return 0;
  const cubierto = capas.filter((c) => resolverEntidad(c.anio, e.iso).length).reduce((a, c) => a + c.peso, 0);
  // Si el país no existía con ese nombre en la época (POL en 1914), se queda con su contorno actual.
  return cubierto > 0 ? Math.max(0, 1 - pesoEpocas(capas)) : 1;
};

// ── Frente con datos ───────────────────────────────────────────────────────────────────

type Fecha = {fecha: string; geo: MultiPolygon};
const serieDe = (e: ElemFrente): Fecha[] => {
  const fc = listos.get(e.datos);
  if (!fc) return [];
  const todas = fc.features.filter((f) => f.properties?.fecha && f.geometry).map((f) => {
    const g = f.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon;
    return {fecha: String(f.properties!.fecha), geo: (g.type === 'Polygon' ? [g.coordinates] : g.coordinates) as MultiPolygon};
  }).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const pedidas = (e.fechas ?? []).filter((f) => todas.some((x) => x.fecha === f));
  return pedidas.length ? pedidas.map((f) => todas.find((x) => x.fecha === f)!) : todas;
};

const suave = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** Dónde va el frente en t: entre la fecha i y la j, con mezcla m (0 = i, 1 = j). */
const momentoFrente = (e: ElemFrente, n: number, t: number) => {
  if (n <= 1) return {i: 0, j: 0, m: 0};
  const u = e.avance > 0 ? Math.min(1, Math.max(0, (t - e.desde) / e.avance)) : 1;
  const x = u * (n - 1);
  const i = Math.min(n - 2, Math.floor(x));
  // En cada tramo, un 35 % quieto en la fecha y el resto fundiéndose a la siguiente.
  const m = suave(Math.min(1, Math.max(0, (x - i - 0.35) / 0.65)));
  return {i, j: i + 1, m};
};

/** Lo común a dos fechas (quieto) y lo que cambia (se funde): sin bajón de opacidad en lo que no se mueve. */
const piezas = new Map<string, {comun: MultiPolygon; sale: MultiPolygon; entra: MultiPolygon}>();
const piezasEntre = (clave: string, a: MultiPolygon, b: MultiPolygon) => {
  let r = piezas.get(clave);
  if (!r) {
    try {
      r = {comun: polygonClipping.intersection(a, b), sale: polygonClipping.difference(a, b), entra: polygonClipping.difference(b, a)};
    } catch {
      r = {comun: [], sale: a, entra: b};
    }
    piezas.set(clave, r);
  }
  return r;
};

const KM_GRADO = 111.32;
/** Distancia (km) de un punto a un segmento, en plano local. */
const distSeg = (p: LonLat, a: number[], b: number[], k: number) => {
  const [px, py] = [p[0] * k, p[1]];
  const [ax, ay, bx, by] = [a[0] * k, a[1], b[0] * k, b[1]];
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const s = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - ax - s * dx, py - ay - s * dy) * KM_GRADO;
};
const dentroAnillo = (x: number, y: number, a: number[][]) => {
  let d = false;
  for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
    if ((a[i][1] > y) !== (a[j][1] > y) && x < ((a[j][0] - a[i][0]) * (y - a[i][1])) / (a[j][1] - a[i][1]) + a[i][0]) d = !d;
  }
  return d;
};
const dentro = (pt: LonLat, mp: MultiPolygon) => mp.some((pol) => dentroAnillo(pt[0], pt[1], pol[0]) &&
  !pol.slice(1).some((h) => dentroAnillo(pt[0], pt[1], h)));

/** Pone cada línea de frente con el territorio a su izquierda: los dientes (a la derecha) miran al otro bando. */
const orientar = (lineas: LonLat[][], ocupado: MultiPolygon) => lineas.map((l) => {
  const i = Math.floor((l.length - 1) / 2);
  const [a, b] = [l[i], l[Math.min(l.length - 1, i + 1)]];
  const k = Math.cos((a[1] * Math.PI) / 180);
  const [dx, dy] = [(b[0] - a[0]) * k, b[1] - a[1]];
  const n = Math.hypot(dx, dy) || 1;
  // 3 km a la derecha del sentido de la línea.
  const d = 3 / KM_GRADO;
  const derecha: LonLat = [(a[0] + b[0]) / 2 + ((dy / n) * d) / k, (a[1] + b[1]) / 2 - (dx / n) * d];
  return dentro(derecha, ocupado) ? [...l].reverse() : l;
});

/**
 * Línea de frente de una fecha: el borde del territorio ocupado que va por dentro del país, lejos (> 5 km) de su
 * contorno (costa y frontera). Si hay línea publicada para esa fecha, esa.
 */
const lineasFecha = new Map<string, LonLat[][]>();
const lineaDe = (e: ElemFrente, f: Fecha, contorno: MultiPolygon | null): LonLat[][] => {
  const clave = `${e.datos}|${f.fecha}|${e.pais ?? ''}`;
  const hecha = lineasFecha.get(clave);
  if (hecha) return hecha;
  let lineas: LonLat[][] = [];
  const publicada = listos.get(LINEAS_FRENTE[e.datos]?.[f.fecha] ?? '');
  if (publicada) {
    for (const ft of publicada.features) {
      const g = ft.geometry;
      if (g?.type === 'LineString') lineas.push(g.coordinates as LonLat[]);
      if (g?.type === 'MultiLineString') lineas.push(...(g.coordinates as LonLat[][]));
    }
  } else if (contorno) {
    const borde = contorno.flatMap((pol) => pol);
    const lejos = (pt: LonLat) => {
      const k = Math.cos((pt[1] * Math.PI) / 180);
      for (const anillo of borde) {
        for (let i = 1; i < anillo.length; i++) {
          // Descarte rápido por caja (0,1° ≈ 8–11 km).
          const a = anillo[i - 1];
          const b = anillo[i];
          if (Math.min(a[0], b[0]) - 0.1 > pt[0] || Math.max(a[0], b[0]) + 0.1 < pt[0] ||
            Math.min(a[1], b[1]) - 0.1 > pt[1] || Math.max(a[1], b[1]) + 0.1 < pt[1]) continue;
          if (distSeg(pt, a, b, k) < 5) return false;
        }
      }
      return dentro(pt, contorno);
    };
    for (const pol of f.geo) {
      for (const anillo of pol) {
        let tramo: LonLat[] = [];
        const cerrar = () => {
          if (tramo.length >= 2) lineas.push(tramo);
          tramo = [];
        };
        for (const pt of anillo as LonLat[]) {
          if (lejos(pt)) tramo.push(pt);
          else cerrar();
        }
        cerrar();
      }
    }
    // Fuera los trocitos (< 15 km): islas de ríos y entrantes que no son frente.
    lineas = lineas.filter((l) => l.slice(1).reduce((s, q, i) =>
      s + distSeg(q, l[i], l[i], Math.cos((q[1] * Math.PI) / 180)), 0) > 15);
  }
  lineas = orientar(lineas, f.geo);
  lineasFecha.set(clave, lineas);
  return lineas;
};

/** Fecha AAAA-MM-DD en español corto: 13 OCT 2026. */
const MESES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
const MESES_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
export const fechaCorta = (f: string, idioma: 'es' | 'en' = 'es') => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f);
  return m ? `${Number(m[3])} ${(idioma === 'en' ? MESES_EN : MESES)[Number(m[2]) - 1]} ${m[1]}` : f;
};

// ── Capas del mapa ─────────────────────────────────────────────────────────────────────

const SLOTS = 2;
type Estado = {anios: (number | null)[]; ids: Set<string>[]; tocoModerno: boolean; historia: string[][]; ocultas: string[][];
  filtro: ExpressionSpecification | null; ciudadesApagadas: Set<string>; todos: boolean;
  /** Ancho y color de frontera del estilo, para volver a ellos al quitar el mapa político. */
  anchoFrontera?: unknown; colorFrontera?: string; politica: boolean[]};
const estados = new WeakMap<MapLibre, Estado>();

const vacio: FC = {type: 'FeatureCollection', features: []};
const fijar = (map: MapLibre, fuente: string, datos: FC) => (map.getSource(fuente) as GeoJSONSource | undefined)?.setData(datos);

/** La capa que va justo después de `id` en el estilo (para meter las nuestras detrás de ella), o undefined. */
const siguienteA = (map: MapLibre, id: string) => {
  const ids = map.getStyle().layers.map((l) => l.id);
  const i = ids.indexOf(id);
  return i >= 0 ? ids[i + 1] : undefined;
};
const antesDe = (map: MapLibre, ...ids: string[]) => ids.find((id) => map.getLayer(id));

/** Imagen del diente del frente: triángulo bajo la línea (a la derecha del sentido de avance). */
const imagenDiente = (map: MapLibre, color: string) => {
  const id = `mm-diente|${color}`;
  if (map.hasImage(id)) return id;
  const c = document.createElement('canvas');
  c.width = 24;
  c.height = 24;
  // willReadFrequently: lienzo en CPU. Sin él, getImageData espera a vaciar la cola de la GPU, que con el mapa WebGL por
  // software detrás tardaba hasta 11 s (y el clic de «Usar estas fronteras» bloqueaba la página: prueba-epocas fallaba).
  const g = c.getContext('2d', {willReadFrequently: true})!;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(5, 12);
  g.lineTo(19, 12);
  g.lineTo(12, 20.5);
  g.closePath();
  g.fill();
  map.addImage(id, g.getImageData(0, 0, 24, 24), {pixelRatio: 2});
  return id;
};

/** Trama de lo ocupado o disputado (mapa político de la época): rayas rojizas sobre rosa, como en la vista previa. */
const imagenRayado = (map: MapLibre) => {
  const id = 'mm-epoca-rayado';
  if (map.hasImage(id)) return id;
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d', {willReadFrequently: true})!; // en CPU: ver imagenDiente
  g.fillStyle = 'rgba(233,200,190,0.85)';
  g.fillRect(0, 0, 16, 16);
  g.strokeStyle = '#9E3B2E';
  g.lineWidth = 2.6;
  for (const d of [-16, 0, 16]) {
    g.beginPath();
    g.moveTo(d - 2, 18);
    g.lineTo(d + 18, -2);
    g.stroke();
  }
  map.addImage(id, g.getImageData(0, 0, 16, 16), {pixelRatio: 2});
  return id;
};
/** Color estable de cada estado en el mapa político de la época (el mismo tono que la vista previa de Historia). */
const colorPolitico = (id: string, cultura: boolean) => {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const H = h % 360, S = cultura ? 0.18 : 0.42, L = 0.72;
  const k = (n: number) => (n + H / 30) % 12;
  const a = S * Math.min(L, 1 - L);
  const v = (n: number) => Math.round(255 * (L - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, '0');
  return `#${v(0)}${v(8)}${v(4)}`;
};
/** Entidades con nombre de un año (id, cultura, disputa) para el mapa político. */
const politicasCache = new Map<number, {id: string; cultura: boolean; disputa: boolean; ocupaRusia: boolean}[]>();
const entidadesPoliticas = (anio: number) => {
  const a = anioConDatos(anio);
  const hecho = politicasCache.get(a);
  if (hecho) return hecho;
  const fc = listos.get(`mundo_${a}`);
  if (!fc) return [];
  const r = fc.features.filter((f) => !f.properties?.tipo && (f.properties?.es || f.properties?.en)).map((f) => ({
    id: String(f.properties!.id), cultura: Boolean(f.properties!.cultura), disputa: Boolean(f.properties!.disputa),
    ocupaRusia: Boolean(f.properties!.disputa) && f.properties!.sujeto === 'Rusia'}));
  politicasCache.set(a, r);
  return r;
};


// ── Nombres del mapa político (Historia → Épocas) ─────────────────────────────────────────────────────────────────
// Cada estado del encuadre lleva su nombre, puesto sobre su PARTE VISIBLE (el polígono recortado al cuadro, en píxeles):
// el polo de inaccesibilidad de ese recorte (IMPERIO RUSO, cortado por el borde, sin nombre antes). El tamaño va según el
// área visible y se reduce hasta que la caja del texto quepa dentro del estado; si a tamaño mínimo no cabe, no se pone.
// Sin solapes (con aire), nunca cortado por el borde ni bajo la leyenda. Los rótulos normales de época se ocultan.
type CajaPx = [number, number, number, number];
type NombrePolitico = {nombre: string; caja: CajaPx; dentro: boolean; tam: number};
const medidor = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
const anchoTexto = (t: string, tam: number, esp: number) => {
  if (!medidor) return t.length * tam * 0.7;
  medidor.font = `700 ${tam}px "Tinos", "Times New Roman", "Liberation Serif", serif`;
  return medidor.measureText(t).width + esp * tam * Math.max(0, t.length - 1);
};
/** Sutherland–Hodgman: un anillo (px) recortado al rectángulo [0, W] × [0, H]. */
const recortarAnillo = (an: number[][], W: number, H: number) => {
  let r = an;
  const lados: [(q: number[]) => boolean, (a: number[], b: number[]) => number[]][] = [
    [(q) => q[0] >= 0, (a, b) => [0, a[1] + ((b[1] - a[1]) * (0 - a[0])) / (b[0] - a[0])]],
    [(q) => q[0] <= W, (a, b) => [W, a[1] + ((b[1] - a[1]) * (W - a[0])) / (b[0] - a[0])]],
    [(q) => q[1] >= 0, (a, b) => [a[0] + ((b[0] - a[0]) * (0 - a[1])) / (b[1] - a[1]), 0]],
    [(q) => q[1] <= H, (a, b) => [a[0] + ((b[0] - a[0]) * (H - a[1])) / (b[1] - a[1]), H]],
  ];
  for (const [dentro, corte] of lados) {
    if (r.length < 3) return [];
    const o: number[][] = [];
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length];
      if (dentro(b)) {
        if (!dentro(a)) o.push(corte(a, b));
        o.push(b);
      } else if (dentro(a)) o.push(corte(a, b));
    }
    r = o;
  }
  return r;
};
const areaAnillo = (an: number[][]) => {
  let a = 0;
  for (let i = 0, j = an.length - 1; i < an.length; j = i++) a += (an[j][0] + an[i][0]) * (an[j][1] - an[i][1]);
  return Math.abs(a / 2);
};
const enAnillo = (x: number, y: number, an: number[][]) => {
  let d = false;
  for (let i = 0, j = an.length - 1; i < an.length; j = i++) {
    const [xi, yi] = an[i], [xj, yj] = an[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
};
const enPoligono = (x: number, y: number, pol: number[][][]) => enAnillo(x, y, pol[0]) && !pol.slice(1).some((h) => enAnillo(x, y, h));
/** ¿La caja entera cae dentro del polígono? Esquinas, centros de lado y centro (y un punto cada ~12 px por arriba y abajo). */
const cajaDentro = (c: CajaPx, pol: number[][][]) => {
  const xs: number[] = [];
  for (let x = c[0]; x < c[2]; x += 12) xs.push(x);
  xs.push(c[2]);
  const ym = (c[1] + c[3]) / 2;
  return xs.every((x) => enPoligono(x, c[1], pol) && enPoligono(x, c[3], pol) && enPoligono(x, ym, pol));
};
/** Abreviaturas de uso corriente para un nombre que no cabe en su estado. */
const ABREVIATURAS: Record<string, string> = {'UNITED KINGDOM': 'U.K.', 'REINO UNIDO': 'R. Unido', 'UNITED STATES': 'U.S.', 'ESTADOS UNIDOS': 'EE. UU.'};
const nombresPoliticosCache = new WeakMap<MapLibre, {clave: string; fc: FC; lista: NombrePolitico[]}>();
const nombresPoliticos = (map: MapLibre, p: Proyecto, anio: number, mayusculas: boolean, zonas: CajaPx[] = [],
  politica = true): {fc: FC; lista: NombrePolitico[]; nueva: boolean} => {
  const cont = map.getContainer();
  const W = cont.clientWidth, H = cont.clientHeight;
  const cen = map.getCenter();
  const en = p.opciones?.idioma === 'en';
  const clave = JSON.stringify([anioConDatos(anio), W, H, cen.lng.toFixed(4), cen.lat.toFixed(4), map.getZoom().toFixed(3),
    map.getBearing().toFixed(2), map.getPitch().toFixed(2), en, mayusculas, politica, zonas.map((z) => z.map((v) => Math.round(v / 8)))]);
  const hecho = nombresPoliticosCache.get(map);
  if (hecho?.clave === clave) return {...hecho, nueva: false};
  const fc0 = listos.get(`mundo_${anioConDatos(anio)}`);
  const lista: NombrePolitico[] = [];
  const feats: GeoJSON.Feature[] = [];
  if (fc0 && W > 0 && H > 0) {
    const k = H / 540;
    // Globo a vista de continente o mundo (capa histórica): los estados ocupan pocos px; letra mínima menor y basta con
    // que el centro del nombre caiga en su estado y la caja quede mayormente dentro (si no, solo salía IMPERIO RUSO).
    const globo = Boolean(p.opciones?.globo) && map.getZoom() < 5;
    // Sin mapa político (año de la pieza sin relleno de estados) tampoco hace falta que la caja quepa entera: no hay color
    // que delate que el nombre se sale, y ALEMANIA o REINO UNIDO a zoom 2 no caben dentro de su silueta.
    const relajado = (globo && map.getZoom() < 2.8) || !politica;
    const tamMax = 19 * k, tamMin = (relajado && globo ? 6.5 : relajado ? 7.5 : 8.5) * k, aire = (relajado ? 4 : 7) * k, borde = 6 * k;
    const cen0 = map.getCenter();
    const rad = Math.PI / 180;
    // En el globo, lo que está detrás no se proyecta (caería encima de la cara visible): solo vértices a < 86° del centro.
    const visible = (lo: number, la: number) => !globo || Math.sin(la * rad) * Math.sin(cen0.lat * rad) +
      Math.cos(la * rad) * Math.cos(cen0.lat * rad) * Math.cos((lo - cen0.lng) * rad) > Math.cos(86 * rad);
    // La leyenda del mapa político (abajo a la izquierda; pintarEpocas) y la línea de fuente (abajo a la derecha).
    // Fuera del mapa político no hay leyenda, pero sí tarjetas, título y fuente (paneles del overlay, `zonas`): con aire.
    const prohibidas: CajaPx[] = [...(politica ? [[0, H - 0.17 * H, 0.36 * W, H] as CajaPx] : []), [politica ? 0.42 * W : 0, H - 0.07 * H, W, H],
      ...zonas.map((z) => [z[0] - 6 * k, z[1] - 6 * k, z[2] + 6 * k, z[3] + 6 * k] as CajaPx)];
    const b = map.getBounds();
    const [o, s, e, n] = [b.getWest() - 5, b.getSouth() - 5, b.getEast() + 5, b.getNorth() + 5];
    const candidatos: {nombre: string; pol: number[][][]; area: number}[] = [];
    // Alemania ocupada (1945–1949) viene en cuatro zonas («Zona británica»…): para nombrar el país, una sola Alemania
    // (en Yalta, febrero de 1945, aún era un estado; después, un país ocupado, no cuatro). Las zonas siguen pintándose aparte.
    const zonasAlemania = fc0.features.filter((f) => /^Germany \((Soviet|UK|USA|France)\)$/.test(String(f.properties?.id ?? '')) &&
      (f.geometry?.type === 'Polygon' || f.geometry?.type === 'MultiPolygon'));
    let unida: GeoJSON.Feature[] = [];
    if (zonasAlemania.length > 1) {
      try {
        const geo = polygonClipping.union(...zonasAlemania.map((f) => (f.geometry.type === 'Polygon' ? [(f.geometry as GeoJSON.Polygon).coordinates]
          : (f.geometry as GeoJSON.MultiPolygon).coordinates) as MultiPolygon) as [MultiPolygon, ...MultiPolygon[]]);
        unida = [{type: 'Feature', properties: {id: 'Germany', es: 'Alemania', en: 'Germany'}, geometry: {type: 'MultiPolygon', coordinates: geo}}];
      } catch { unida = []; }
    }
    for (const f of [...fc0.features.filter((g) => !unida.length || !zonasAlemania.includes(g)), ...unida]) {
      const q = f.properties ?? {};
      if (q.tipo || q.cultura || !(q.es || q.en) || !f.geometry) continue;
      const g = f.geometry;
      const pols = (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) as number[][][][];
      let mejor: {pol: number[][][]; area: number} | null = null;
      for (const pol of pols) {
        let fuera = true;
        for (const [lo, la] of pol[0]) if (lo >= o && lo <= e && la >= s && la <= n) { fuera = false; break; }
        if (fuera) continue;
        const rec = pol.map((an) => recortarAnillo(an.filter(([lo, la]) => visible(lo, la)).map(([lo, la]) => { const pt = map.project([lo, la]); return [pt.x, pt.y]; }), W, H))
          .filter((an) => an.length >= 3);
        if (!rec.length || rec[0] === undefined) continue;
        const area = areaAnillo(rec[0]) - rec.slice(1).reduce((a, h) => a + areaAnillo(h), 0);
        if (area > (mejor?.area ?? 0)) mejor = {pol: rec, area};
      }
      if (!mejor || mejor.area < (relajado && globo ? 160 : 500) * k * k) continue;
      const nombre = String((en ? q.en : q.es) || q.es || q.en);
      candidatos.push({nombre: mayusculas ? nombre.toLocaleUpperCase(en ? 'en' : 'es') : nombre, ...mejor});
    }
    candidatos.sort((a, b2) => b2.area - a.area);
    const esp = mayusculas ? 0.12 : 0.02;
    for (const c of candidatos) {
      const pl = polylabel(c.pol, 1);
      const [x, y] = pl;
      let tam = Math.min(tamMax, Math.max(tamMin, Math.sqrt(c.area) / 9));
      let caja: CajaPx | null = null;
      // Puntos de prueba: el polo de inaccesibilidad y, si ahí no cabe (Gran Bretaña, estados alargados), una rejilla
      // dentro del estado, de más cerca a más lejos del polo.
      const [bx0, by0, bx1, by1] = c.pol[0].reduce((a, [px, py]) => [Math.min(a[0], px), Math.min(a[1], py), Math.max(a[2], px),
        Math.max(a[3], py)], [Infinity, Infinity, -Infinity, -Infinity]);
      const paso = Math.max(6 * k, Math.min(bx1 - bx0, by1 - by0) / 10);
      const puntos: number[][] = [[x, y]];
      for (let px = bx0 + paso / 2; px < bx1; px += paso) for (let py = by0 + paso / 2; py < by1; py += paso) {
        if (enPoligono(px, py, c.pol)) puntos.push([px, py]);
      }
      puntos.sort((a2, b2) => Math.hypot(a2[0] - x, a2[1] - y) - Math.hypot(b2[0] - x, b2[1] - y));
      const choca = (cj: CajaPx, x2: CajaPx, m: number) => cj[0] < x2[2] + m && cj[2] + m > x2[0] && cj[1] < x2[3] + m && cj[3] + m > x2[1];
      let centro = [x, y];
      // En una línea y, si no cabe ni a tamaño mínimo, en dos (por el espacio más centrado): «REINO / UNIDO» en Gran Bretaña.
      const palabras = c.nombre.split(' ');
      let partido = '';
      if (palabras.length > 1) {
        let mejor = Infinity;
        for (let i = 1; i < palabras.length; i++) {
          const [l1, l2] = [palabras.slice(0, i).join(' '), palabras.slice(i).join(' ')];
          const d = Math.abs(l1.length - l2.length);
          if (d < mejor) { mejor = d; partido = `${l1}\n${l2}`; }
        }
      }
      let texto = c.nombre;
      // Último recurso, la abreviatura de uso corriente (UNITED / KINGDOM no cabe en Gran Bretaña a vista de Europa).
      const corto = ABREVIATURAS[c.nombre.toLocaleUpperCase()];
      const variantes = [c.nombre, ...(partido ? [partido] : []), ...(corto ? [mayusculas ? corto.toLocaleUpperCase() : corto] : [])];
      for (const v of variantes) {
        if (caja) break;
        const lineas = v.split('\n');
        for (tam = Math.min(tamMax, Math.max(tamMin, Math.sqrt(c.area) / 9)); tam >= tamMin - 0.01 && !caja; tam *= 0.88) {
          const w = Math.max(...lineas.map((l) => anchoTexto(l, tam, esp))) * 1.04;
          const h = tam * (lineas.length === 1 ? 1.15 : 2.4);
          for (const [px, py] of puntos.slice(0, 300)) {
            const cj: CajaPx = [px - w / 2, py - h / 2, px + w / 2, py + h / 2];
            if (cj[0] < borde || cj[2] > W - borde || cj[1] < borde || cj[3] > H - borde) continue;
            if (prohibidas.some((z) => choca(cj, z, 0)) || lista.some((l) => choca(cj, l.caja, aire))) continue;
            if (!cajaDentro(cj, c.pol) && !(relajado && enPoligono(px, py, c.pol) &&
              [[cj[0], cj[1]], [cj[2], cj[1]], [cj[0], cj[3]], [cj[2], cj[3]]].filter(([a, b]) => enPoligono(a, b, c.pol)).length >= 2)) continue;
            caja = cj;
            centro = [px, py];
            texto = v;
            break;
          }
          if (caja) break;
        }
      }
      if (!caja) continue;
      lista.push({nombre: c.nombre, caja, dentro: cajaDentro(caja, c.pol) || (relajado && enPoligono(centro[0], centro[1], c.pol)), tam});
      const ll = map.unproject([centro[0], centro[1]]);
      feats.push({type: 'Feature', properties: {nombre: texto, tam}, geometry: {type: 'Point', coordinates: [ll.lng, ll.lat]}});
    }
  }
  const fc: FC = {type: 'FeatureCollection', features: feats};
  nombresPoliticosCache.set(map, {clave, fc, lista});
  return {fc, lista, nueva: true};
};

let creandoCapas = false;
/**
 * Pruebas (scripts/prueba-epocas.mjs): con globalThis.eePruebaEpocas, tras cada pintado se apuntan los nombres de época
 * que se ven (colocados y sin apagar) y, con depura, cada rótulo con su estado. El mapa del render se borra al acabar.
 */
const pruebaEpocas: {nombres: string[]; depura: unknown[]; politicos: {nombre: string; caja: number[]; dentro: boolean; tam: number}[]} = {nombres: [], depura: [], politicos: []};
(globalThis as unknown as {eeRotulosEpoca?: unknown}).eeRotulosEpoca = (depura = false) => (depura ? pruebaEpocas.depura
  : politicaVista || manoVista ? pruebaEpocas.politicos.map((x) => x.nombre) : pruebaEpocas.nombres);
/** Pruebas: los nombres del mapa político con su caja (px CSS) y si caben dentro de su estado. */
(globalThis as unknown as {eeNombresPoliticos?: unknown}).eeNombresPoliticos = () => pruebaEpocas.politicos;
const vigilados = new WeakSet<MapLibre>();
let politicaVista = false;
let manoVista = false;
const vigilarRotulos = (m: MapLibre) => {
  if (vigilados.has(m) || !(globalThis as unknown as {eePruebaEpocas?: boolean}).eePruebaEpocas) return;
  vigilados.add(m);
  m.on('render', () => {
    const capas = m.getLayersOrder().filter((id) => /^mm-epoca-\d-rotulos-/.test(id));
    if (!capas.length) return;
    // Visible = colocado, sin apagar (borde) y con su zoom mínimo alcanzado (la opacidad del atlas va por min_label).
    const z = m.getZoom() + 0.25;
    const visto = (f: {source: string; id?: string | number; properties: Record<string, unknown> | null}) =>
      Number(m.getFeatureState({source: f.source, id: f.id as string})?.borde ?? 1) > 0.5 && Number(f.properties?.min_label ?? 5) <= z + (politicaVista ? 1 : 0);
    pruebaEpocas.nombres = [...new Set(m.queryRenderedFeatures({layers: capas}).filter(visto).map((f) => String(f.properties?.nombre)))];
    pruebaEpocas.depura = m.querySourceFeatures('mm-epoca-0').filter((f) => f.properties?.tipo === 'rotulo')
      .map((f) => [f.properties?.nombre, f.properties?.min_label, m.getFeatureState({source: 'mm-epoca-0', id: f.id as string})]);
  });
};
const crearCapas = (map: MapLibre, p: Proyecto) => {
  const pal = paletaDe(p.estilo, p.preset);
  const atlas = p.estilo === 'atlas';
  const capas = map.getStyle().layers;
  const copia = (id: string) => capas.find((l) => l.id === id) as (LayerSpecification & {layout?: Record<string, unknown>;
    paint?: Record<string, unknown>}) | undefined;
  const tras = map.getLayer('mm-territorio') ? siguienteA(map, 'mm-territorio') : undefined;
  const lineasAntes = antesDe(map, 'mm-foco', 'mm-zonas-relleno');
  const bordesAntes = antesDe(map, 'mm-zonas-relleno');
  const rotulosAntes = antesDe(map, 'paises-etiquetas-vecinos', 'paises-etiquetas', 'mm-columnas');
  const fronteras = copia('fronteras');
  const anchoFrontera = (fronteras?.paint?.['line-width'] ?? 1.2) as number;
  for (let s = 0; s < SLOTS; s++) {
    const src = `mm-epoca-${s}`;
    // Tolerancia 0,2 (no la de 0,375 por defecto): con ella, a zoom 0 el agujero del lago Míchigan de Estados Unidos (1994)
    // cruzaba su costa al simplificar y earcut pintaba una cuña (scripts/comprobar-teselas.mjs).
    map.addSource(src, {type: 'geojson', data: vacio, promoteId: 'id', tolerance: 0.2});
    // Relleno de las entidades de la historia (debajo del relieve, como los países resaltados).
    map.addLayer({id: `${src}-relleno`, type: 'fill', source: src, filter: ['==', ['geometry-type'], 'Polygon'],
      paint: {'fill-color': ['coalesce', ['feature-state', 'color'], '#000000'], 'fill-opacity': 0}}, tras);
    // Lo ocupado o disputado (Crimea, Ucrania ocupada, Kosovo), rayado en el mapa político de la época.
    map.addLayer({id: `${src}-rayado`, type: 'fill', source: src,
      filter: ['all', ['==', ['geometry-type'], 'Polygon'], ['==', ['coalesce', ['get', 'disputa'], 0], 1]],
      paint: {'fill-pattern': imagenRayado(map), 'fill-opacity': 0}}, tras);
    // Fronteras de la época (solo en tierra), con el color y grosor de las actuales; las internas (RSS) y la línea de
    // demarcación, discontinuas.
    // En el atlas las fronteras de hoy son negras al 10 % (estilos.ts): para una época, donde el mapa se lee por sus
    // fronteras, al 30 % en tinta parda.
    const colorFrontera = atlas ? 'rgba(43,30,18,0.3)' : (fronteras?.paint?.['line-color'] as string) ?? pal.frontera;
    map.addLayer({id: `${src}-fronteras`, type: 'line', source: src,
      filter: ['all', ['==', ['get', 'tipo'], 'frontera'], ['==', ['get', 'clase'], 'estado']],
      layout: {'line-join': 'round', 'line-cap': 'round'},
      paint: {'line-color': colorFrontera, 'line-width': anchoFrontera, 'line-opacity': 0}}, lineasAntes);
    map.addLayer({id: `${src}-fronteras-disc`, type: 'line', source: src,
      filter: ['all', ['==', ['get', 'tipo'], 'frontera'], ['!=', ['get', 'clase'], 'estado']],
      paint: {'line-color': colorFrontera, 'line-width': anchoFrontera, 'line-opacity': 0, 'line-dasharray': [2, 1.6]}}, lineasAntes);
    map.addLayer({id: `${src}-borde`, type: 'line', source: src, filter: ['==', ['geometry-type'], 'Polygon'],
      layout: {'line-join': 'round'}, paint: {'line-color': ['coalesce', ['feature-state', 'tinta'], pal.frontera],
        'line-opacity': 0, 'line-width': atlas ? ['interpolate', ['linear'], ['zoom'], 1, 1.2, 5, 2, 9, 3]
          : ['interpolate', ['linear'], ['zoom'], 1, 0.8, 5, 1.3, 9, 2.2]}}, bordesAntes);
    // Rótulos: copias de los del mapa actual (misma letra, tamaño por holgura y aparición por zoom) sobre los puntos de
    // rótulo de la época. 'pleno' = los de la historia; 'vecinos' = el resto (en el atlas, más pequeños y según zoom).
    const filtroRotulo = ['all', ['==', ['get', 'tipo'], 'rotulo'], filtroSinOcultos(p.opciones)] as FilterSpecification;
    for (const [nombre, orig] of [['vecinos', 'paises-etiquetas-vecinos'], ['pleno', 'paises-etiquetas']] as const) {
      // Estilos sin capa de vecinos (hipsométrico, grabado…): se copia la de la historia, para que el mapa limpio
      // (sin culturas, solo vecinos inmediatos; filtrarRotulos) valga en todos los estilos (pulido 21-10).
      const l = copia(orig) ?? copia('paises-etiquetas');
      if (!l || l.type !== 'symbol') continue;
      const campo = JSON.stringify(l.layout?.['text-field'] ?? '').includes('upcase') ? ['upcase', ['get', 'nombre']] : ['get', 'nombre'];
      const layout = {...(l.layout ?? {}), 'text-field': campo, visibility: 'visible'};
      // El tamaño del rótulo de la historia del atlas no se reduce por rango (estilos.ts): sirve tal cual.
      map.addLayer({id: `${src}-rotulos-${nombre}`, type: 'symbol', source: src, filter: filtroRotulo,
        layout, paint: {...(l.paint ?? {})}} as LayerSpecification, rotulosAntes);
    }
  }
  // Nombres del mapa político (nombresPoliticos): ya colocados y medidos aquí, sin colisión de la capa.
  {
    const l = copia('paises-etiquetas-vecinos') ?? copia('paises-etiquetas');
    const color = typeof l?.paint?.['text-color'] === 'string' ? l.paint['text-color'] as string : (atlas ? '#2a2420' : pal.frontera);
    map.addSource('mm-epoca-nombres', {type: 'geojson', data: vacio});
    map.addLayer({id: 'mm-epoca-nombres', type: 'symbol', source: 'mm-epoca-nombres',
      layout: {'text-field': ['get', 'nombre'], 'text-font': (l?.layout?.['text-font'] as string[] | undefined) ?? ['Tinos Bold'],
        'text-size': ['get', 'tam'], 'text-letter-spacing': 0.12, 'text-max-width': 200, 'text-anchor': 'center',
        'text-allow-overlap': true, 'text-ignore-placement': true, 'text-rotation-alignment': 'viewport',
        'text-pitch-alignment': 'viewport', visibility: 'none'},
      paint: {'text-color': color, 'text-opacity': atlas ? 0.72 : 1,
        'text-halo-color': atlas ? 'rgba(255,250,240,0.55)' : 'rgba(255,255,255,0.7)', 'text-halo-width': 1.2}} as LayerSpecification,
    rotulosAntes);
  }
  // Territorios, frentes y Ucrania con Crimea.
  map.addSource('mm-epoca-extra', {type: 'geojson', data: vacio});
  map.addLayer({id: 'mm-epoca-extra-relleno', type: 'fill', source: 'mm-epoca-extra', filter: ['==', ['geometry-type'], 'Polygon'],
    paint: {'fill-color': ['get', 'color'], 'fill-opacity': ['get', 'op']}}, tras);
  map.addLayer({id: 'mm-epoca-extra-borde', type: 'line', source: 'mm-epoca-extra', filter: ['==', ['get', 'borde'], 1],
    layout: {'line-join': 'round'}, paint: {'line-color': ['get', 'colorBorde'], 'line-opacity': ['get', 'opBorde'],
      'line-width': atlas ? ['interpolate', ['linear'], ['zoom'], 1, 1.2, 5, 2, 9, 3] : ['interpolate', ['linear'], ['zoom'], 1, 0.8, 5, 1.3, 9, 2.2]}},
  bordesAntes);
  // Línea de frente: un velo claro debajo y el trazo oscuro encima, fino y nítido; los dientes, muy pequeños.
  map.addSource('mm-frente-lineas', {type: 'geojson', data: vacio});
  map.addLayer({id: 'mm-frente-velo', type: 'line', source: 'mm-frente-lineas', layout: {'line-join': 'round', 'line-cap': 'round'},
    paint: {'line-color': '#FFF8EC', 'line-opacity': ['*', 0.45, ['get', 'op']], 'line-blur': 1.5,
      'line-width': ['interpolate', ['linear'], ['zoom'], 3, 3, 6, 5, 9, 8]}}, bordesAntes);
  map.addLayer({id: 'mm-frente-linea', type: 'line', source: 'mm-frente-lineas', layout: {'line-join': 'round', 'line-cap': 'round'},
    paint: {'line-color': ['get', 'color'], 'line-opacity': ['get', 'op'],
      'line-width': ['interpolate', ['linear'], ['zoom'], 3, 1.5, 6, 2.4, 9, 3.4]}}, bordesAntes);
  map.addLayer({id: 'mm-frente-dientes', type: 'symbol', source: 'mm-frente-lineas', filter: ['==', ['get', 'dentado'], 1],
    layout: {'symbol-placement': 'line', 'symbol-spacing': ['interpolate', ['linear'], ['zoom'], 3, 9, 6, 12, 9, 16] as unknown as number,
      'icon-image': ['get', 'diente'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 3, 0.8, 6, 1.1, 9, 1.4] as unknown as number,
      'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true,
      'icon-keep-upright': false},
    paint: {'icon-opacity': ['get', 'op']}}, bordesAntes);
};

/** Capas del mapa actual que la época tapa (rótulos y fronteras de hoy). */
const ROTULOS_MODERNOS = ['paises-etiquetas', 'paises-etiquetas-vecinos', 'mm-etiquetas-extra', 'mm-etiquetas-extra-v'];

/**
 * Gancho de capas.ts (al final de aplicarElementos): pinta las épocas, los territorios y frentes con datos y Ucrania con
 * Crimea. `barrido` y `geometrias` son los de capas.ts (frente recto que avanza; contornos 1:50m por ISO).
 */
export const aplicarEpocas = (map: MapLibre, p: Proyecto, t: number, ayuda: {
  barrido: (geo: MultiPolygon | undefined, direccion: number, f: number, limite?: [number, number][]) => MultiPolygon | null;
  geometrias: Map<string, MultiPolygon>;
  oscurecer: (hex: string, k: number) => string;
  /** Paneles del overlay en este fotograma (tarjetas, título, fuente; px del mapa): los nombres colocados a mano los esquivan. */
  paneles?: () => CajaPx[];
}) => {
  if (creandoCapas) return;
  vigilarRotulos(map);
  politicaVista = Boolean(p.opciones?.politicaEpoca);
  const hay = usaEpoca(p) || p.elementos.some((e) => e.tipo === 'frente' || (e.tipo === 'pais' && e.dejure));
  let est = estados.get(map);
  if (est && !map.getSource('mm-epoca-0')) est = undefined; // estilo nuevo: las capas se han ido
  if (!hay && !est) return;
  if (!map.getLayer('mm-territorio') && !map.getLayer('fronteras')) return; // estilo aún sin cargar
  if (!est) {
    est = {anios: Array(SLOTS).fill(null), ids: Array.from({length: SLOTS}, () => new Set<string>()), tocoModerno: false,
      // Centinela: la primera pasada SIEMPRE filtra los rótulos. Con [] y una pieza sin países (solo «Época»), no se
      // filtraba nunca y la capa 'pleno' (con solape) pintaba todos los nombres del mundo amontonados.
      historia: Array.from({length: SLOTS}, () => ['\u0000']), ocultas: Array.from({length: SLOTS}, () => []), filtro: null,
      ciudadesApagadas: new Set(), todos: false, politica: []};
    // Antes de crear las capas: addImage (la trama) avisa al mapa y puede volver a llamar aquí; sin el estado ya puesto,
    // esa llamada creaba las capas otra vez («Source mm-epoca-0 already exists») y la época no se aplicaba.
    estados.set(map, est);
    creandoCapas = true;
    try { crearCapas(map, p); } finally { creandoCapas = false; }
  }
  if (usaEpoca(p) || p.elementos.some((e) => (e.tipo === 'pais' || e.tipo === 'territorio') && /^[A-Z]{3}$/.test(e.iso))) cargarNombresIso();
  for (const f of archivosDe(p)) if (!listos.has(f)) cargar(f);

  const capas = hay ? epocasEn(p, t).filter((c) => listos.has(`mundo_${c.anio}`)) : [];
  // Un año sin países de la historia (Yalta 1945: solo tarjetas y un título): todos los estados son iguales y cada uno
  // visible lleva su nombre, colocado a mano como en el mapa político (nombresPoliticos), esquivando los paneles. Con la
  // colisión de MapLibre y la decisión por plano solo salían DINAMARCA, TURQUÍA, IRAK y URSS (faltaban Reino Unido,
  // Francia, Alemania…).
  const manoEpoca = !p.opciones?.politicaEpoca && capas.length > 0 && capas[0].rotulos && !(p.elementos as Elemento[]).some((e) =>
    (e.tipo === 'pais' || e.tipo === 'territorio') && !e.oculto && enEpoca(e, capas[0].anio));
  manoVista = manoEpoca;
  // Cada año, a un hueco: el que ya lo tiene, o uno libre.
  const hueco = new Map<number, number>();
  for (const c of capas) {
    const s = est.anios.indexOf(c.anio);
    if (s >= 0) hueco.set(c.anio, s);
  }
  for (const c of capas) {
    if (hueco.has(c.anio)) continue;
    const libre = est.anios.findIndex((a, s) => ![...hueco.values()].includes(s) && !capas.some((x) => x.anio === a));
    const s = libre >= 0 ? libre : est.anios.findIndex((_, s2) => ![...hueco.values()].includes(s2));
    if (s < 0) continue;
    est.anios[s] = c.anio;
    fijar(map, `mm-epoca-${s}`, listos.get(`mundo_${c.anio}`)!);
    map.removeFeatureState({source: `mm-epoca-${s}`});
    est.ids[s].clear();
    hueco.set(c.anio, s);
  }

  const extra: GeoJSON.Feature[] = [];
  const lineas: GeoJSON.Feature[] = [];
  for (let s = 0; s < SLOTS; s++) {
    const capa = capas.find((c) => hueco.get(c.anio) === s);
    const peso = capa?.peso ?? 0;
    const src = `mm-epoca-${s}`;
    map.setPaintProperty(`${src}-relleno`, 'fill-opacity', capa ? ['*', peso, ['coalesce', ['feature-state', 'op'], 0]] : 0);
    map.setPaintProperty(`${src}-borde`, 'line-opacity', capa ? ['*', peso, ['coalesce', ['feature-state', 'opBorde'], 0]] : 0);
    const opFrontera = capa ? peso : 0;
    const politica = Boolean(p.opciones?.politicaEpoca);
    map.setPaintProperty(`${src}-rayado`, 'fill-opacity', capa && politica ? peso : 0);
    // Mapa político: fronteras más oscuras y gruesas (a 1080p se leen); si no, las del estilo.
    if (politica !== Boolean(est.politica[s])) {
      est.anchoFrontera ??= map.getPaintProperty(`${src}-fronteras`, 'line-width');
      est.colorFrontera ??= map.getPaintProperty(`${src}-fronteras`, 'line-color') as string;
      for (const l of [`${src}-fronteras`, `${src}-fronteras-disc`]) {
        map.setPaintProperty(l, 'line-width', politica ? ['interpolate', ['linear'], ['zoom'], 1, 1, 3, 1.6, 6, 2.4, 9, 3.2] : est.anchoFrontera as number);
        map.setPaintProperty(l, 'line-color', politica ? 'rgba(48,32,20,0.72)' : est.colorFrontera);
        // Extremos planos: con los redondos, los trocitos de frontera que tocan la costa salían como puntos negros.
        map.setLayoutProperty(l, 'line-cap', politica ? 'butt' : 'round');
      }
      est.politica[s] = politica;
    }
    map.setPaintProperty(`${src}-fronteras`, 'line-opacity', opFrontera);
    map.setPaintProperty(`${src}-fronteras-disc`, 'line-opacity', opFrontera);
    for (const n of ['vecinos', 'pleno']) {
      if (map.getLayer(`${src}-rotulos-${n}`)) {
        // Solo los rótulos de la época que más pesa: dos juegos a la vez se pisaban (POLONIA dos veces).
        map.setLayoutProperty(`${src}-rotulos-${n}`, 'visibility', capa && capa === capas[0] && capa.rotulos && !politica && !manoEpoca ? 'visible' : 'none');
        // Nombres en el idioma del proyecto (inglés: nombre_en).
        const campo: ExpressionSpecification = p.opciones?.idioma === 'en' ? ['coalesce', ['get', 'nombre_en'], ['get', 'nombre']] : ['get', 'nombre'];
        const antes = JSON.stringify(map.getLayoutProperty(`${src}-rotulos-${n}`, 'text-field') ?? '');
        if ((p.opciones?.idioma === 'en') !== antes.includes('nombre_en')) {
          map.setLayoutProperty(`${src}-rotulos-${n}`, 'text-field', antes.includes('upcase') ? ['upcase', campo] : campo);
        }
      }
    }
    if (!capa) continue;
    // Países y territorios pintados con las fronteras de este año.
    const estado = new Map<string, {color: string; op: number; opBorde: number; desde?: number}>();
    for (const e of p.elementos as Elemento[]) {
      if ((e.tipo !== 'pais' && e.tipo !== 'territorio') || e.oculto || !enEpoca(e, capa.anio)) continue;
      if (e.tipo === 'pais' && e.dejure && e.iso === 'UKR') continue;
      // Cambio de color de un país: el viejo sigue entero hasta que el nuevo ha entrado (geo.ts, relevoDe).
      const relevo = e.tipo === 'pais' ? relevoDe(e, p.elementos as Elemento[]) : undefined;
      const cortes = cortesDe(p.camara);
      const enCorte = e.hasta != null && cortes.some((c) => Math.abs(c - (e.hasta as number)) < 0.15);
      // El mismo país que sale en un corte y vuelve en el primer medio segundo del plano nuevo entra con el corte (capas.ts).
      const cv = e.tipo === 'pais' ? cortes.find((x) => e.desde - x > 0.15 && e.desde - x <= 0.5) : undefined;
      const vuelve = cv != null && (p.elementos as Elemento[]).some((y) => y !== e && !y.oculto && y.tipo === 'pais' &&
        (y as {iso?: string}).iso === (e as {iso?: string}).iso && y.hasta != null && Math.abs(y.hasta - cv) < 0.15);
      const op = visibilidadConCortes(t, vuelve ? (cv as number) : e.desde, e.hasta == null ? null : e.hasta + (relevo && !enCorte ? Math.max(0.0001, relevo.fundido) : 0),
        e.fundido, cortes);
      if (op <= 0) continue;
      const ids = resolverEntidad(capa.anio, e.iso);
      if (!ids.length) continue;
      if (e.tipo === 'pais') {
        let o = e.opacidad * op;
        if (e.pulso) o *= 0.75 + 0.25 * Math.sin((t - e.desde) * Math.PI * 1.5);
        for (const id of ids) estado.set(id, pintarEncima(estado.get(id), {color: e.color, op: o, opBorde: e.borde ? op : 0, desde: e.desde}));
      } else {
        const ind = indiceDe(capa.anio)!;
        const geo = ids.flatMap((id) => ind.entidades.get(id)?.geo ?? []);
        const f = e.avance > 0 ? suave(Math.min(1, Math.max(0, (t - e.desde) / e.avance))) : 1;
        const mp = ayuda.barrido(geo, e.direccion, f * e.hasta_fraccion, e.limite);
        if (mp?.length) {
          extra.push({type: 'Feature', properties: {color: e.color, op: op * e.opacidad * peso, borde: 0},
            geometry: {type: 'MultiPolygon', coordinates: mp}});
        }
      }
    }
    // Los protagonistas (rótulo a tamaño pleno) son los del proyecto; en el mapa político, el resto de estados también se
    // pinta, cada uno con su color, pero sus nombres van como vecinos.
    const protagonistas = [...estado.keys()].sort();
    if (p.opciones?.politicaEpoca) {
      for (const q of entidadesPoliticas(capa.anio)) {
        if (estado.has(q.id) || q.disputa) continue;
        estado.set(q.id, {color: colorPolitico(q.id, q.cultura), op: q.cultura ? 0.35 : 0.62, opBorde: 0});
      }
    }
    for (const id of est.ids[s]) if (!estado.has(id)) map.setFeatureState({source: src, id}, {op: 0, opBorde: 0, oscuro: false});
    // 'tinta' y no 'borde': el rótulo del atlas lee 'borde' como «cabe en el cuadro» (estilos.ts, BORDE_PAIS).
    // 'oscuro': sobre un relleno oscuro (el rojo soviético, el azul de la OTAN) el nombre va en crema, como en el mapa de
    // hoy (estilos.ts, OSCURO_PAIS); en rojo oscuro sobre rojo, BIELORRUSIA no se leía.
    for (const [id, q] of estado) {
      map.setFeatureState({source: src, id}, {...q, tinta: ayuda.oscurecer(q.color, 0.8), oscuro: q.op > 0.5 && luminanciaHex(q.color) < 0.6});
    }
    est.ids[s] = new Set(estado.keys());
    // Rótulos de la historia (a tamaño pleno) y el resto (vecinos). Sin vecinos (estilos que no son el atlas), todos.
    const historia = protagonistas;
    est.filtro = filtroSinOcultos(p.opciones) as unknown as ExpressionSpecification;
    const todos = p.opciones.nombresEpoca === 'todos' || Boolean(p.opciones.politicaEpoca);
    if (historia.join('|') !== est.historia[s].join('|') || todos !== est.todos) {
      est.historia[s] = historia;
      est.todos = todos;
      filtrarRotulos(map, est, s);
    }
  }

  // Mapa político: los nombres de cada estado sobre su parte visible (nombresPoliticos).
  if (map.getLayer('mm-epoca-nombres')) {
    const pol = (Boolean(p.opciones?.politicaEpoca) || manoEpoca) && capas.length > 0 && capas[0].rotulos && listos.has(`mundo_${capas[0].anio}`);
    map.setLayoutProperty('mm-epoca-nombres', 'visibility', pol ? 'visible' : 'none');
    if (pol) {
      const mayus = p.estilo === 'atlas' || JSON.stringify(map.getLayoutProperty('mm-epoca-0-rotulos-vecinos', 'text-field') ?? '').includes('upcase');
      const r = nombresPoliticos(map, p, capas[0].anio, mayus, manoEpoca ? ayuda.paneles?.() ?? [] : [], !manoEpoca);
      if (r.nueva) fijar(map, 'mm-epoca-nombres', r.fc);
      pruebaEpocas.politicos = r.lista;
      map.setPaintProperty('mm-epoca-nombres', 'text-opacity', (p.estilo === 'atlas' ? 0.72 : 1) * capas[0].peso);
    }
  }

  // Las fronteras y rótulos de hoy se apagan con la época (los rótulos, de golpe a mitad del fundido: su opacidad
  // depende del zoom y no se puede multiplicar).
  const moderno = 1 - pesoEpocas(capas);
  if (capas.length || est.tocoModerno) {
    if (map.getLayer('fronteras')) map.setPaintProperty('fronteras', 'line-opacity', moderno);
    for (const id of ROTULOS_MODERNOS) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', moderno >= 0.5 ? 'visible' : 'none');
    }
    est.tocoModerno = capas.length > 0;
  }
  // Ciudades de hoy (punto y nombre de Natural Earth) en un mapa de antes de 1500: Riad, Ámsterdam o Berlín en el año
  // 500 a. C. son un anacronismo. Se apagan mientras manda esa época y vuelven solo las que se apagaron aquí (si el
  // usuario las había quitado, siguen quitadas).
  // En el mapa político de la época tampoco: las ciudades de hoy (con su punto) ensuciaban el mapa del año.
  const antigua = capas.length > 0 && (capas[0].anio < ANIO_SIN_CIUDADES || Boolean(p.opciones?.politicaEpoca)) && moderno < 0.5;
  // Se miran en cada pasada (no se guardan): las capas de ciudades llegan después que las de época en algunos estilos y
  // una lista guardada al principio salía vacía (ciudades de hoy en el 500 a. C. en vertical).
  const capasCiudad = map.getLayersOrder().filter((id) => id.startsWith('ciudades-'));
  for (const id of new Set([...capasCiudad, ...est.ciudadesApagadas])) {
    if (!map.getLayer(id)) continue;
    if (antigua && (map.getLayoutProperty(id, 'visibility') ?? 'visible') !== 'none') {
      map.setLayoutProperty(id, 'visibility', 'none');
      est.ciudadesApagadas.add(id);
    } else if (!antigua && est.ciudadesApagadas.has(id)) {
      map.setLayoutProperty(id, 'visibility', 'visible');
      est.ciudadesApagadas.delete(id);
    }
  }

  // Ucrania con Crimea (fronteras reconocidas): su relleno y su filo, en lugar del contorno de Natural Earth.
  const dejure = listos.get('ucrania-dejure');
  const geoDejure = dejure?.features[0]?.geometry as GeoJSON.MultiPolygon | GeoJSON.Polygon | undefined;
  for (const e of p.elementos) {
    if (e.tipo !== 'pais' || !e.dejure || e.iso !== 'UKR' || e.oculto || !geoDejure) continue;
    const op = visibilidad(t, e.desde, e.hasta, e.fundido);
    if (op <= 0) continue;
    let o = e.opacidad * op;
    if (e.pulso) o *= 0.75 + 0.25 * Math.sin((t - e.desde) * Math.PI * 1.5);
    extra.push({type: 'Feature', properties: {color: e.color, op: o, borde: e.borde ? 1 : 0, colorBorde: ayuda.oscurecer(e.color, 0.8),
      opBorde: op}, geometry: geoDejure});
  }

  // Frentes con datos: lo común a dos fechas quieto, lo que cambia fundiéndose, y la línea de cada fecha.
  for (const e of p.elementos) {
    if (e.tipo !== 'frente' || e.oculto) continue;
    const op = visibilidad(t, e.desde, e.hasta, e.fundido);
    const serie = serieDe(e);
    if (op <= 0 || !serie.length) continue;
    const {i, j, m} = momentoFrente(e, serie.length, t);
    const color = e.color || BANDOS.adversario;
    const o = op * e.opacidad;
    const poner = (geo: MultiPolygon, k: number) => {
      if (geo.length && k > 0.002) extra.push({type: 'Feature', properties: {color, op: o * k, borde: 0}, geometry: {type: 'MultiPolygon', coordinates: geo}});
    };
    if (i === j || m <= 0) poner(serie[i].geo, 1);
    else if (m >= 1) poner(serie[j].geo, 1);
    else {
      const pz = piezasEntre(`${e.datos}|${serie[i].fecha}|${serie[j].fecha}`, serie[i].geo, serie[j].geo);
      poner(pz.comun, 1);
      poner(pz.sale, 1 - m);
      poner(pz.entra, m);
    }
    if (e.linea) {
      const contorno = e.pais === 'UKR' && geoDejure
        ? (geoDejure.type === 'Polygon' ? [geoDejure.coordinates] : geoDejure.coordinates) as MultiPolygon
        : (e.pais ? ayuda.geometrias.get(e.pais) ?? null : null);
      const tinta = ayuda.oscurecer(color, 0.78);
      const diente = e.dentado ? imagenDiente(map, tinta) : '';
      for (const [idx, k] of [[i, 1 - m], [j, m]] as const) {
        if (k <= 0.002 || (idx === j && i === j)) continue;
        for (const l of lineaDe(e, serie[idx], contorno)) {
          lineas.push({type: 'Feature', properties: {color: tinta, op: op * k, dentado: e.dentado ? 1 : 0, diente},
            geometry: {type: 'LineString', coordinates: l}});
        }
      }
    }
  }
  fijar(map, 'mm-epoca-extra', {type: 'FeatureCollection', features: extra});
  fijar(map, 'mm-frente-lineas', {type: 'FeatureCollection', features: lineas});
};

// ── Overlay: rótulo de fecha, leyenda de bandos, créditos y etalonaje de archivo ──────────

const SERIFA = '"Tinos", "Times New Roman", "Liberation Serif", serif';
const PAPEL = '#F5EEE2';
const TINTA = '#2B231C';

/** Línea de fuente con los créditos de épocas y frentes que la pieza usa y aún no lleva. */
/**
 * Puntos de rótulo de la época que se están pintando (para capas.ts: apagar el que se sale del cuadro o queda bajo un
 * texto de la pieza, como con los rótulos de hoy). 'pleno' = país de la historia.
 */
/** Luminancia percibida (0–1) de un color #RRGGBB. */
export const luminanciaHex = (hex: string) => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  if (Number.isNaN(n)) return 1;
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

/** Filtros de los rótulos de un hueco: los de la historia a tamaño pleno, el resto como vecinos, sin las variantes ocultas. */
const filtrarRotulos = (map: MapLibre, est: Estado, s: number) => {
  const src = `mm-epoca-${s}`;
  if (!map.getLayer(`${src}-rotulos-vecinos`)) return;
  const enHistoria: FilterSpecification = ['in', ['get', 'id'], ['literal', est.historia[s]]];
  const variante = ['concat', ['to-string', ['get', 'id']], '|', ['to-string', ['coalesce', ['get', 'dup'], 0]]];
  const esRotulo = ['all', ['==', ['get', 'tipo'], 'rotulo'], est.filtro ?? true,
    ['!', ['in', variante, ['literal', est.ocultas[s]]]]] as unknown as ExpressionSpecification;
  // Mapa limpio (por defecto): de los demás, solo los vecinos inmediatos de la historia ('vec', scripts/epocas/
  // limpiar_epocas.py) y nunca las culturas sin estado («Cultura de la cerámica lisa», cazadores-recolectores). Sin
  // historia, todos los estados. «Todos los nombres» (opciones.nombresEpoca = 'todos') vuelve a rotularlo todo.
  const vecino = est.historia[s].length
    ? ['any', ...est.historia[s].map((id) => ['in', `|${id}|`, ['coalesce', ['get', 'vec'], '']])] : true;
  const limpio = est.todos ? true : ['all', ['!=', ['coalesce', ['get', 'cultura'], 0], 1], vecino];
  map.setFilter(`${src}-rotulos-vecinos`, ['all', esRotulo, ['!', enHistoria], limpio] as FilterSpecification);
  map.setFilter(`${src}-rotulos-pleno`, ['all', esRotulo, enHistoria] as FilterSpecification);
};

/** Variantes de rótulo ('id|dup') que no se pintan este plano: capas.ts elige un solo punto por país. */
export const ocultarVariantesEpoca = (map: MapLibre, fuente: string, ocultas: string[]) => {
  const est = estados.get(map);
  const s = Number(fuente.replace('mm-epoca-', ''));
  if (!est || !Number.isInteger(s) || s < 0 || s >= SLOTS) return;
  const o = [...ocultas].sort();
  if (o.join(',') === est.ocultas[s].join(',')) return;
  est.ocultas[s] = o;
  filtrarRotulos(map, est, s);
};

/** Puntos del contorno de una entidad del hueco de época (lon, lat), submuestreados, para medir si su nombre cabe. */
export const contornoEntidadEpoca = (map: MapLibre, fuente: string, id: string): [number, number][] => {
  const est = estados.get(map);
  const s = Number(fuente.replace('mm-epoca-', ''));
  const anio = est?.anios[s];
  const ent = anio == null ? undefined : indiceDe(anio)?.entidades.get(id);
  if (!ent) return [];
  const pts = ent.geo.flatMap((pol) => pol[0] ?? []) as [number, number][];
  const paso = Math.max(1, Math.floor(pts.length / 400));
  return pts.filter((_, i) => i % paso === 0);
};

/** Año de cada hueco de época (null si está libre): capas.ts lo usa en la clave de sus decisiones por plano. */
export const aniosEpoca = (map: MapLibre): (number | null)[] => [...(estados.get(map)?.anios ?? [])];

export const rotulosEpocaVisibles = (map: MapLibre) => {
  const est = estados.get(map);
  const out: {fuente: string; id: string; en: [number, number]; q: Record<string, unknown>; pleno: boolean}[] = [];
  if (!est) return out;
  for (let s = 0; s < SLOTS; s++) {
    const src = `mm-epoca-${s}`;
    if (!map.getLayer(`${src}-rotulos-vecinos`) || map.getLayoutProperty(`${src}-rotulos-vecinos`, 'visibility') === 'none') continue;
    const vistos = new Set<string>();
    // De los datos del año y no de querySourceFeatures: este solo ve lo ya teselado, y en el primer fotograma de un
    // render (o en un fotograma suelto) devolvía nada y los rótulos de la época salían cortados por el borde.
    const anio = est.anios[s];
    const datos = anio == null ? null : listos.get(`mundo_${anio}`);
    const fuente = datos ? datos.features.filter((f) => f.properties?.tipo === 'rotulo') : map.querySourceFeatures(src, {filter: ['==', ['get', 'tipo'], 'rotulo']});
    for (const f of fuente) {
      const id = String(f.properties?.id ?? f.id ?? '');
      const clave = `${id}|${f.properties?.dup ?? 0}`;
      if (!id || vistos.has(clave) || f.geometry.type !== 'Point') continue;
      vistos.add(clave);
      out.push({fuente: src, id, en: f.geometry.coordinates as [number, number], q: f.properties ?? {}, pleno: est.historia[s].includes(id)});
    }
  }
  return out;
};

export const conCreditosEpocas = (p: Proyecto): Proyecto => {
  const creditos: string[] = [];
  // Toda época dice que sus fronteras son aproximadas (escala mundial; en la Antigüedad, mucho más): también los proyectos
  // guardados con el crédito antiguo «Fronteras: historical-basemaps».
  let fuente = p.fuente ?? '';
  if (usaEpoca(p) && /historical-basemaps/i.test(fuente) && !/aproximad|approximate/i.test(fuente)) {
    const en = p.opciones?.idioma === 'en';
    if (en) fuente = fuente.replace(/(Fronteras|Borders):\s*historical-basemaps/i, 'Approximate borders: historical-basemaps');
    fuente = fuente.replace(/Fronteras:\s*historical-basemaps/i, 'Fronteras aproximadas: historical-basemaps');
    if (!/aproximad|approximate/i.test(fuente)) fuente = fuente.replace(/historical-basemaps/i, en ? 'historical-basemaps, approximate borders' : 'historical-basemaps, fronteras aproximadas');
    p = {...p, fuente};
  }
  if (usaEpoca(p) && !/historical-basemaps/i.test(fuente)) creditos.push(CREDITO_EPOCA);
  const frentes = p.elementos.filter((e) => e.tipo === 'frente');
  if (frentes.some((e) => /ocupado|deepstate/i.test(e.datos) && !/oficial/i.test(e.datos)) && !/deepstate/i.test(fuente)) creditos.push(CREDITO_FRENTE);
  if (frentes.some((e) => /oficial/i.test(e.datos)) && !/Perelik/i.test(fuente)) creditos.push(CREDITO_FRENTE_OFICIAL);
  const en = p.opciones?.idioma === 'en';
  return creditos.length ? {...p, fuente: [fuente, ...creditos.map((c) => (en ? CREDITOS_EN[c] ?? c : c))].filter(Boolean).join(' · ')} : p;
};

/** Textos de fecha en t con su peso (dos a la vez durante una transición). */
const textosFecha = (p: Proyecto, t: number): {texto: string; peso: number}[] => {
  for (const e of p.elementos) {
    if (e.tipo !== 'frente' || e.oculto) continue;
    const serie = serieDe(e);
    if (!serie.length || visibilidad(t, e.desde, e.hasta, e.fundido) <= 0) continue;
    const {i, j, m} = momentoFrente(e, serie.length, t);
    // El texto cambia de golpe a mitad del fundido (un número a medias no se lee), con un cruce breve.
    const k = Math.min(1, Math.max(0, (m - 0.4) / 0.2));
    return i === j ? [{texto: fechaCorta(serie[i].fecha, p.opciones?.idioma), peso: 1}]
      : [{texto: fechaCorta(serie[i].fecha, p.opciones?.idioma), peso: 1 - k}, {texto: fechaCorta(serie[j].fecha, p.opciones?.idioma), peso: k}];
  }
  // Épocas: el año de la que más pesa (cambia a mitad del fundido, a la vez que los rótulos), con la placa entera
  // mientras haya alguna época a la vista.
  const capas = epocasEn(p, t);
  return capas.length ? [{texto: capas[0].texto, peso: Math.min(1, capas.reduce((a, c) => a + c.peso, 0))}] : [];
};

// Placa de la fecha: tinta translúcida con esquinas suaves, como la leyenda, la gráfica y los créditos.
const placa = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, u: number) => {
  ctx.fillStyle = 'rgba(19,20,23,0.82)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6 * u);
  ctx.fill();
};

/** Gancho de overlay.ts: rótulo de fecha y leyenda de bandos (debajo de los títulos). */
export const pintarEpocas = (ctx: CanvasRenderingContext2D, w: number, h: number, p: Proyecto, t: number,
  margen: {arriba: number; abajo: number; derecha: number},
  apoyo: {focoEn?: (x0: number, y0: number, x1: number, y1: number) => number; memoria?: Map<string, string>;
    /** Avisa de la caja (px del lienzo) de un panel pintado: los rótulos del mapa se apartan de él (capas.ts). */
    panel?: (nombre: string, caja: [number, number, number, number]) => void;
    /** Reel: en vez de pintar la leyenda de bandos, entrega sus entradas a la leyenda única (src/reel.ts). */
    leyendaReel?: (entradas: EntradaReel[]) => void} = {}) => {
  const u = Math.min(w, h) / 1080;
  const vertical = h > w;
  // Rótulo de fecha: una placa de papel con el año (o la fecha) en la Times del atlas.
  const sueltos = p.elementos.filter((e) => e.tipo === 'fecha' && !e.oculto);
  const automaticos = p.elementos.some((e) => e.tipo === 'frente' && e.rotuloFecha && !e.oculto);
  const pedidos: {texto: string; op: number; posicion: string}[] = [];
  for (const e of sueltos) {
    if (e.tipo !== 'fecha') continue;
    const op = visibilidad(t, e.desde, e.hasta, e.fundido);
    if (op <= 0) continue;
    const textos = e.texto.trim() ? [{texto: e.texto.trim(), peso: 1}] : textosFecha(p, t);
    for (const x of textos) pedidos.push({texto: x.texto, op: op * x.peso, posicion: e.posicion ?? 'arriba-izquierda'});
  }
  if (!sueltos.length && automaticos) for (const x of textosFecha(p, t)) pedidos.push({texto: x.texto, op: x.peso, posicion: 'arriba-izquierda'});
  if (pedidos.length) {
    ctx.save();
    // Reel: fecha de 40 px en la esquina de la franja A (x 120, y 296: 20 px bajo la línea de fuente, que acaba en 276).
    const reel = Boolean(apoyo.leyendaReel);
    const sR = w / 1080;
    const tam = Math.round(reel ? 40 * sR : 46 * u);
    ctx.font = `700 ${tam}px ${SERIFA}`;
    ctx.letterSpacing = `${2 * u}px`;
    const pad = 16 * u;
    const ancho = Math.max(...pedidos.map((x) => ctx.measureText(x.texto).width)) + pad * 2;
    const alto = tam + pad * 1.3;
    for (const x of pedidos.filter((q) => q.op > 0.01)) {
      const izq = x.posicion !== 'arriba-derecha';
      const arriba = x.posicion !== 'abajo-izquierda';
      const px = reel ? (izq ? 120 * sR : 960 * sR - ancho) : izq ? 44 * u : w - (vertical ? margen.derecha : 44) * u - ancho;
      const py = reel ? (arriba ? 296 * sR : 1050 * sR - alto)
        : arriba ? (vertical ? margen.arriba : 44) * u : h - (vertical ? margen.abajo : 120) * u - alto;
      if (reel && x.op > 0.5) anotarTexto({tipo: 'fecha', texto: x.texto, caja: [px, py, px + ancho, py + alto], px: 40}, w);
      // La placa sale con el primer texto y solo se funde al entrar o salir; el número se cruza encima.
      const opPlaca = Math.min(1, pedidos.filter((q) => q.posicion === x.posicion).reduce((a, q) => a + q.op, 0));
      ctx.globalAlpha = opPlaca * 0.94;
      // Reel con línea de fuente: la fecha de arriba a la izquierda y la fuente son UN membrete (overlay.ts,
      // pintarFuenteReel): la fuente se pinta en una franja pegada encima y la esquina de arriba a la izquierda va recta.
      if (reel && izq && arriba && p.fuente) {
        ctx.fillStyle = 'rgba(19,20,23,0.82)';
        ctx.beginPath();
        ctx.roundRect(px, py, ancho, alto, [0, 6 * u, 6 * u, 6 * u]);
        ctx.fill();
      } else placa(ctx, px, py, ancho, alto, u);
      if (opPlaca > 0.3) apoyo.panel?.(`la fecha ${x.posicion}`, [px, py, px + ancho, py + alto]);
      ctx.globalAlpha = x.op;
      ctx.fillStyle = '#F3ECE0';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText(x.texto, px + ancho / 2, py + alto / 2 + 2 * u);
    }
    ctx.restore();
  }

  // Mapa político de la época: leyenda de las fronteras del año y de lo ocupado o disputado (rayado), también en el vídeo.
  // Año: el de la época que manda en t (capa histórica con cambios de año por plano), no solo el de toda la pieza.
  const capaLeyenda = p.opciones?.politicaEpoca ? epocasEn(p, t)[0] : undefined;
  if (capaLeyenda) {
    const a = capaLeyenda.anio;
    const ents = entidadesPoliticas(a);
    if (ents.length) {
      const en = p.opciones.idioma === 'en';
      const rusia = ents.some((q) => q.ocupaRusia);
      const filasEp: [string, 'estado' | 'rayado'][] = [[en ? `${textoAnio(a, 'en')} borders` : `Fronteras de ${textoAnio(a)}`, 'estado']];
      if (ents.some((q) => q.disputa) && p.opciones.capaHistorica?.ocupados !== false) {
        filasEp.push([en ? (rusia ? 'Russian-occupied or disputed' : 'Disputed') : (rusia ? 'Ocupado por Rusia o disputado' : 'Disputado'), 'rayado']);
      }
      // Reel: las filas van a la leyenda única (src/reel.ts), con el peso del fundido.
      if (apoyo.leyendaReel) {
        apoyo.leyendaReel(filasEp.map(([texto, tipo]) => ({texto, color: tipo === 'estado' ? '#E3B98F' : '#9E3B2E', op: capaLeyenda.peso, tipo: 'caja', cubre: true})));
      } else {
      ctx.save();
      const tam = Math.round(22 * u);
      ctx.font = `700 ${tam}px ${SERIFA}`;
      ctx.letterSpacing = `${1.5 * u}px`;
      const pad = 16 * u, sw = 34 * u, fila = tam * 1.7;
      const textos = filasEp.map(([x]) => x.toUpperCase());
      const ancho = Math.max(...textos.map((x) => ctx.measureText(x).width)) + sw + pad * 3;
      const alto = fila * textos.length + pad * 1.2;
      const bandos = p.elementos.some((e) => e.tipo === 'leyenda' && !e.oculto);
      const x0 = 44 * u;
      const base = vertical ? h - (margen.abajo + 96) * u : h - 44 * u;
      const y0 = bandos ? (vertical ? margen.arriba : 44) * u + 90 * u : base - alto;
      apoyo.panel?.('la leyenda de la época', [x0, y0, x0 + ancho, y0 + alto]);
      ctx.fillStyle = 'rgba(19,20,23,0.8)';
      ctx.beginPath();
      ctx.roundRect(x0, y0, ancho, alto, 6 * u);
      ctx.fill();
      textos.forEach((tx, i) => {
        const cy = y0 + pad * 0.6 + fila * (i + 0.5);
        const sx = x0 + pad, sy = cy - tam * 0.45, sh = tam * 0.9;
        if (filasEp[i][1] === 'estado') {
          const cols = ['#E3B98F', '#A9C7A0', '#B7A6D6'];
          cols.forEach((c, j) => { ctx.fillStyle = c; ctx.fillRect(sx + (j * sw) / 3, sy, sw / 3, sh); });
          ctx.strokeStyle = 'rgba(48,32,20,0.9)';
          ctx.lineWidth = 1.5 * u;
          ctx.strokeRect(sx, sy, sw, sh);
        } else {
          ctx.fillStyle = '#E9C8BE';
          ctx.fillRect(sx, sy, sw, sh);
          ctx.save();
          ctx.beginPath();
          ctx.rect(sx, sy, sw, sh);
          ctx.clip();
          ctx.strokeStyle = '#9E3B2E';
          ctx.lineWidth = 2.4 * u;
          for (let d = -sh; d < sw + sh; d += 7 * u) { ctx.beginPath(); ctx.moveTo(sx + d, sy + sh); ctx.lineTo(sx + d + sh, sy); ctx.stroke(); }
          ctx.restore();
        }
        ctx.fillStyle = 'rgba(243,236,224,0.94)';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillText(tx, sx + sw + pad, cy + 1 * u);
      });
      ctx.restore();
      }
    }
  }

  // Leyenda de bandos: el color de cada bando que se ve, abajo a la izquierda (encima del logo si lo hay).
  const leyenda = p.elementos.find((e) => e.tipo === 'leyenda' && !e.oculto);
  if (!leyenda || leyenda.tipo !== 'leyenda') return;
  // Un título abajo ocupa la misma zona que la leyenda: mientras se ve, la leyenda se aparta (se funde).
  const tituloAbajo = Math.max(0, ...p.elementos.filter((e) => e.tipo === 'titulo' && !e.oculto && e.posicion === 'abajo')
    .map((e) => visibilidad(t, e.desde, e.hasta, e.fundido)));
  const opLey = visibilidad(t, leyenda.desde, leyenda.hasta, leyenda.fundido) * (apoyo.leyendaReel ? 1 : 1 - tituloAbajo);
  if (opLey <= 0) return;
  const filas = new Map<string, {color: string; op: number; ids?: string[]}>();
  if (leyenda.entradas?.length) {
    // Entradas dadas a mano: las producen los elementos de ese bando (identidad) y, sin bando, los de su misma familia
    // de color (src/reel.ts, mismaFamilia; la más cercana si casan varias). La leyenda viva del reel las muestra solo
    // mientras alguno de ellos se ve (overlay.ts).
    const ents = leyenda.entradas;
    const ids = new Map<string, string[]>(ents.map((x) => [x.texto, []]));
    for (const e of p.elementos) {
      if (e.oculto || e.tipo === 'leyenda' || e.tipo === 'texto' || e.tipo === 'titulo') continue;
      const bando = typeof e.bando === 'string' ? e.bando.trim() : '';
      // Un bando que no es ninguna fila (otra redacción: «… y bases del Golfo») no la excluye: decide su color.
      if (bando && ids.has(bando)) { ids.get(bando)!.push(e.id); continue; }
      const color = 'color' in e && typeof e.color === 'string' ? e.color : '';
      const fila = ents.filter((x) => mismaFamilia(color, x.color)).sort((a, b) => distanciaColor(color, a.color) - distanciaColor(color, b.color))[0];
      if (fila) ids.get(fila.texto)?.push(e.id);
    }
    for (const x of ents) filas.set(x.texto, {color: x.color, op: 1, ids: ids.get(x.texto)});
  } else {
    // Sin «bando», se agrupan por color con los nombres de sus países (antes no salían y la leyenda quedaba vacía: el
    // naranja de Malí, Burkina Faso y Níger sin explicar en todo el vídeo del Sahel).
    const sinBando = new Map<string, {nombres: string[]; op: number; ids: string[]}>();
    for (const e of p.elementos) {
      // Y las zonas con trama (en disputa): sin entrada, el rayado de Aksai Chin no se leía.
      const zonaTrama = e.tipo === 'zona' && Boolean(e.trama);
      if ((e.tipo !== 'pais' && e.tipo !== 'territorio' && e.tipo !== 'frente' && !zonaTrama) || e.oculto) continue;
      const op = visibilidad(t, e.desde, e.hasta, e.fundido);
      if (op <= 0) continue;
      const color = e.color || BANDOS.adversario;
      if (!('bando' in e) || !e.bando) {
        const g = sinBando.get(color) ?? {nombres: [], op: 0, ids: []};
        g.ids.push(e.id);
        const nombre = String(e.nombre ?? '').trim();
        // Los nombres por defecto («Zona», «Territorio») no explican nada: sin bando ni nombre propio no entran.
        if (nombre && !/^(zona|territorio|frente|pa[ií]s)$/i.test(nombre) && !g.nombres.includes(nombre)) g.nombres.push(nombre);
        g.op = Math.max(g.op, op);
        sinBando.set(color, g);
        continue;
      }
      const bando = String(e.bando);
      const ya = filas.get(bando);
      filas.set(bando, {color: ya?.color ?? color, op: Math.max(ya?.op ?? 0, op), ids: [...(ya?.ids ?? []), e.id]});
    }
    // Fichas, pines, piezas, dianas, rutas… con bando: cuentan para la fila de su bando (no crean filas).
    for (const e of p.elementos) {
      if (e.oculto || ['pais', 'territorio', 'frente', 'zona', 'leyenda'].includes(e.tipo)) continue;
      const f = typeof e.bando === 'string' ? filas.get(e.bando.trim()) : undefined;
      if (f) f.ids = [...(f.ids ?? []), e.id];
    }
    for (const [color, g] of sinBando) {
      if (!g.nombres.length) continue;
      const texto = g.nombres.length <= 3 ? g.nombres.join(', ') : (p.opciones?.idioma === 'en' ? `${g.nombres.slice(0, 2).join(', ')} and ${g.nombres.length - 2} more` : `${g.nombres.slice(0, 2).join(', ')} y ${g.nombres.length - 2} más`);
      if (!filas.has(texto)) filas.set(texto, {color, op: g.op, ids: g.ids});
    }
    // Dos entradas del mismo color que dicen lo mismo («Rusia» y «Ocupado por Rusia», del país y de su frente) se funden
    // en una: «Rusia y territorio ocupado». Si una contiene a la otra, queda la más corta.
    const lista = [...filas.entries()];
    for (const [a, va] of lista) {
      for (const [b, vb] of lista) {
        if (a === b || !filas.has(a) || !filas.has(b) || va.color.toLowerCase() !== vb.color.toLowerCase()) continue;
        const ocupado = b.match(/^(?:ocupad[oa] por|occupied by) (.+)$/i);
        if (ocupado && ocupado[1].trim().toLowerCase() === a.trim().toLowerCase()) {
          filas.delete(a); filas.delete(b);
          filas.set(p.opciones?.idioma === 'en' ? `${a} and occupied territory` : `${a} y territorio ocupado`, {color: va.color, op: Math.max(va.op, vb.op), ids: [...(va.ids ?? []), ...(vb.ids ?? [])]});
        } else if (b.toLowerCase().includes(a.toLowerCase())) {
          filas.delete(b);
          filas.set(a, {color: va.color, op: Math.max(va.op, vb.op), ids: [...(va.ids ?? []), ...(vb.ids ?? [])]});
        }
      }
    }
  }
  if (!filas.size) return;
  // Reel (9:16): una sola leyenda en el hueco fijo de la especificación; overlay.ts la pinta con las de las capas.
  if (apoyo.leyendaReel) {
    // Las filas que el autor escribió (entradas) no ceden al tope de textos del reel (src/reel.ts, TEXTOS_REEL_MAX).
    const escritas = new Set((leyenda.entradas ?? []).map((x) => x.texto));
    apoyo.leyendaReel([...filas.entries()].map(([texto, f]) => ({texto, color: f.color, op: f.op * opLey, ids: f.ids, ...(escritas.has(texto) ? {fija: true} : {})})));
    return;
  }
  ctx.save();
  // Leyenda de marca: panel de tinta translúcido, barrita redondeada del color del bando y etiqueta en versalitas
  // espaciadas (misma familia que la gráfica de barras y los créditos).
  // En formatos de móvil (9:16, 4:5, 1:1) la letra sube a LETRA_MOVIL.leyenda (28 px sobre 1080 de ancho): a 16 px la
  // leyenda del reel de Irán era ilegible en un teléfono (18-10). Todo el panel escala con ella; si una fila no cabe en
  // el ancho útil (del margen izquierdo a la columna de botones), se parte en líneas en vez de salirse del cuadro.
  const k = esFormatoMovil(w, h) ? LETRA_MOVIL.leyenda / 16 : 1;
  const uL = u * k;
  const fFila = `600 ${Math.round(16 * uL)}px "Inter", "Helvetica Neue", Arial, sans-serif`;
  ctx.font = fFila;
  ctx.letterSpacing = `${1.6 * uL}px`;
  const pad = 14 * uL;
  const interlinea = 20 * uL;
  const sepFila = 10 * uL;
  const barra = {w: 26 * uL, h: 10 * uL};
  const sangria = barra.w + 12 * uL;
  const anchoUtil = w - 44 * u - (vertical ? margen.derecha : 44) * u - pad * 2 - sangria;
  const partir = (texto: string) => {
    const lineas: string[] = [];
    let actual = '';
    for (const palabra of texto.split(' ')) {
      const prueba = actual ? `${actual} ${palabra}` : palabra;
      if (actual && ctx.measureText(prueba).width > anchoUtil) {
        lineas.push(actual);
        actual = palabra;
      } else actual = prueba;
    }
    return [...lineas, actual];
  };
  const textos = [...filas.keys()].map((k) => partir(k.toUpperCase()));
  const ancho = Math.max(...textos.flat().map((l) => ctx.measureText(l).width)) + sangria + pad * 2;
  const altoFila = (ls: string[]) => ls.length * interlinea;
  const alto = textos.reduce((a, ls) => a + altoFila(ls), 0) + sepFila * (textos.length - 1) + pad * 2;
  const logo = Boolean(p.marca?.imagen);
  // En vertical, por encima de la línea de fuente (que va en el borde de la zona segura de abajo y puede ir en dos líneas).
  const base = vertical ? h - (margen.abajo + 96) * u : h - (logo ? 54 + 0.154 * 1080 + 24 : 44) * u;
  const x0 = 44 * u;
  const y0 = base - alto;
  if (opLey > 0.3) apoyo.panel?.('la leyenda de bandos', [x0, y0, x0 + ancho, y0 + alto]);
  ctx.globalAlpha = opLey;
  ctx.fillStyle = 'rgba(19,20,23,0.8)';
  ctx.beginPath();
  ctx.roundRect(x0, y0, ancho, alto, 6 * u);
  ctx.fill();
  let y = y0 + pad;
  [...filas.values()].forEach((f, i) => {
    ctx.globalAlpha = opLey * f.op;
    const cy = y + interlinea / 2;
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.roundRect(x0 + pad, cy - barra.h / 2, barra.w, barra.h, barra.h / 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(243,236,224,0.92)';
    ctx.textBaseline = 'middle';
    textos[i].forEach((l, j) => ctx.fillText(l, x0 + pad + sangria, cy + j * interlinea + 1 * uL));
    y += altoFila(textos[i]) + sepFila;
  });
  ctx.restore();
};

/**
 * Etalonaje de archivo (OpcionesEstilo.archivo, 0–1): sepia suave y algo menos de saturación, como una lámina impresa
 * vieja. Es un filtro de color por píxel: no desenfoca nada. Lo usan componerMapa (vídeo) y aplicarOpticaPrevia (CSS).
 */
export const filtroArchivo = (o: OpcionesEstilo) => {
  const a = Math.max(0, Math.min(1, o.archivo ?? 0));
  return a > 0 ? `sepia(${(0.42 * a).toFixed(3)}) saturate(${(1 - 0.12 * a).toFixed(3)}) contrast(${(1 + 0.04 * a).toFixed(3)})` : '';
};
/** Grano mínimo del archivo (el del estilo, si es mayor, manda). */
export const granoArchivo = (o: OpcionesEstilo) => Math.max(o.grano, 0.18 * Math.max(0, Math.min(1, o.archivo ?? 0)));

/** Para el inspector y el MCP: la geometría de una entidad (MultiPolygon) de un año, si está cargada. */
export const geometriaEntidad = (anio: number, clave: string): MultiPolygon => {
  const ind = indiceDe(anio);
  return ind ? resolverEntidad(anio, clave).flatMap((id) => ind.entidades.get(id)?.geo ?? []) : [];
};

