// Datos con fuente automática (docs/APRENDIZAJES.md, regla 19). Cada cifra que sale en pantalla viene de una API
// abierta con licencia libre, nunca de memoria. Cada consulta devuelve {valor, unidad, fecha_dato, fuente, url,
// consultado} y se guarda en caché en disco (servidor/datos/cache/, 30 días) para no repetir llamadas.
// Conectores:
//  - banco-mundial: indicadores WDI (CC BY 4.0). api.worldbank.org/v2.
//  - wikidata: propiedades con cantidad (CC0). El valor más reciente (calificador P585) de rango preferente o normal.
//  - eia: API v2 de la EIA (dominio público, EE. UU.). Clave en EIA_API_KEY (DEMO_KEY por defecto, con límite de uso).
//  - r4v: Plataforma R4V (refugiados y migrantes de Venezuela), publicada en el portal de datos de ACNUR (situación 39).
//  - acnur: Refugee Data Finder de ACNUR (CC BY 4.0), por país de origen y de asilo.
// `fetch` se puede sustituir (red simulada en scripts/prueba-datos.mjs).
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, writeFileSync, existsSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const DIAS_CACHE = 30;
let dirCache = join(AQUI, 'cache');
// Detrás de un proxy corporativo: NODE_USE_ENV_PROXY=1 (Node ≥ 22.21) para que fetch use HTTPS_PROXY.
let fetchDatos = (...a) => globalThis.fetch(...a);

export const configurarDatos = ({fetch, cache} = {}) => {
  if (fetch) fetchDatos = fetch;
  if (cache) dirCache = cache;
};

const hoy = () => new Date().toISOString().slice(0, 10);

const leerJson = async (url) => {
  const r = await fetchDatos(url, {headers: {'User-Agent': 'ElectricEye/1.0 (mapas; datos con fuente)'}, signal: AbortSignal.timeout(25_000)});
  if (!r.ok) throw new Error(`${url.replace(/api_key=[^&]+/, 'api_key=…')} respondió ${r.status}`);
  return r.json();
};

const conectores = {
  // {indicador: 'SP.POP.TOTL', pais: 'CL' | 'CHL', anio?: 2024}
  async 'banco-mundial'({indicador, pais, anio}) {
    if (!indicador || !pais) throw new Error('banco-mundial necesita indicador (p. ej. SP.POP.TOTL) y pais (ISO-2 o ISO-3)');
    const url = `https://api.worldbank.org/v2/country/${encodeURIComponent(pais)}/indicator/${encodeURIComponent(indicador)}` +
      `?format=json&${anio ? `date=${anio}` : 'mrnev=1'}`;
    const j = await leerJson(url);
    const fila = (j?.[1] ?? []).find((f) => f.value != null);
    if (!fila) throw new Error(`Banco Mundial sin dato de ${indicador} para ${pais}${anio ? ' en ' + anio : ''}`);
    return {valor: fila.value, unidad: fila.indicator?.value ?? indicador, fecha_dato: fila.date,
      fuente: `Banco Mundial, WDI ${indicador}, ${fila.date}`, url, licencia: 'CC BY 4.0'};
  },
  // {qid: 'Q298', propiedad: 'P1082'}
  async wikidata({qid, propiedad}) {
    if (!/^Q\d+$/.test(qid ?? '') || !/^P\d+$/.test(propiedad ?? '')) throw new Error('wikidata necesita qid (Q…) y propiedad (P…)');
    const j = await leerJson(`https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`);
    const ent = j?.entities?.[qid];
    const decl = (ent?.claims?.[propiedad] ?? []).filter((c) => c.rank !== 'deprecated' && c.mainsnak?.datavalue?.value?.amount != null);
    if (!decl.length) throw new Error(`Wikidata: ${qid} no tiene cantidad en ${propiedad}`);
    const fecha = (c) => c.qualifiers?.P585?.[0]?.datavalue?.value?.time?.replace(/^\+/, '').slice(0, 10) ?? '';
    decl.sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred') || fecha(b).localeCompare(fecha(a)));
    const c = decl[0];
    const unidad = c.mainsnak.datavalue.value.unit?.split('/').pop();
    return {valor: Number(c.mainsnak.datavalue.value.amount), unidad: unidad === '1' ? '' : unidad, fecha_dato: fecha(c) || null,
      fuente: `Wikidata, ${ent.labels?.es?.value ?? ent.labels?.en?.value ?? qid} (${propiedad})${fecha(c) ? ', ' + fecha(c).slice(0, 4) : ''}`,
      url: `https://www.wikidata.org/wiki/${qid}#${propiedad}`, licencia: 'CC0'};
  },
  // {ruta: 'international/data', facetas: {activityId: 1, productId: 57, countryRegionId: 'SAU', unit: 'TBPD'}, frecuencia: 'annual'}
  async eia({ruta, facetas = {}, frecuencia = 'annual'}) {
    if (!ruta) throw new Error('eia necesita ruta (p. ej. international/data) y facetas');
    const q = new URLSearchParams({api_key: process.env.EIA_API_KEY || 'DEMO_KEY', frequency: frecuencia, 'data[0]': 'value',
      'sort[0][column]': 'period', 'sort[0][direction]': 'desc', length: '1'});
    for (const [k, v] of Object.entries(facetas)) q.append(`facets[${k}][]`, String(v));
    const url = `https://api.eia.gov/v2/${ruta.replace(/^\/|\/$/g, '')}/?${q}`;
    const j = await leerJson(url);
    if (j?.error) throw new Error(`EIA no responde: ${j.error.message ?? j.error.code ?? j.error}`);
    const f = j?.response?.data?.[0];
    if (!f || f.value == null) throw new Error('EIA sin dato con esas facetas');
    return {valor: Number(f.value), unidad: f['unit-name'] ?? f.unit ?? '', fecha_dato: String(f.period),
      fuente: `EIA, ${ruta}, ${f.period}`, url: url.replace(/api_key=[^&]+&?/, ''), licencia: 'dominio público (EIA)'};
  },
  // {pais?: 'Colombia'} → refugiados y migrantes de Venezuela (total o en un país de acogida)
  async r4v({pais}) {
    const url = 'https://data.unhcr.org/population/get/sublocation?widget_id=283573&sv_id=39&population_group=4797&forcesublocation=0';
    const j = await leerJson(url);
    const filas = (j?.data ?? []).filter((f) => Number(f.individuals) > 0);
    if (!filas.length) throw new Error('R4V no devuelve datos ahora (portal de ACNUR, situación 39): usa acnur o cifras-verificadas.json');
    const elegidas = pais ? filas.filter((f) => (f.geomaster_name ?? f.name ?? '').toLowerCase() === pais.toLowerCase()) : filas;
    if (!elegidas.length) throw new Error(`R4V sin dato para ${pais}`);
    const fecha = elegidas.map((f) => f.date ?? '').sort().pop();
    return {valor: elegidas.reduce((s, f) => s + Number(f.individuals), 0), unidad: 'personas', fecha_dato: fecha || null,
      fuente: `R4V${pais ? ', ' + pais : ''}${fecha ? ', ' + fecha : ''}`, url: 'https://www.r4v.info/es/refugiadosymigrantes', licencia: 'datos públicos R4V/ACNUR'};
  },
  // {origen: 'VEN', asilo?: 'COL', anio: 2024, campo?: 'refugees'|'asylum_seekers'|'oip'|'idps'|'stateless'}
  async acnur({origen, asilo, anio, campo = 'refugees'}) {
    if (!origen && !asilo) throw new Error('acnur necesita origen o asilo (ISO-3)');
    const q = new URLSearchParams({limit: '1', yearFrom: String(anio ?? new Date().getFullYear() - 1), yearTo: String(anio ?? new Date().getFullYear() - 1)});
    if (origen) q.set('coo', origen);
    if (asilo) q.set('coa', asilo);
    const url = `https://api.unhcr.org/population/v1/population/?${q}`;
    const j = await leerJson(url);
    const f = j?.items?.[0];
    const v = Number(f?.[campo]);
    if (!f || !Number.isFinite(v)) throw new Error('ACNUR sin dato con esos filtros');
    return {valor: v, unidad: campo, fecha_dato: String(f.year), fuente: `ACNUR, Refugee Data Finder, ${f.year}`,
      url: `https://www.unhcr.org/refugee-statistics/download?url=${j['short-url'] ?? ''}`, licencia: 'CC BY 4.0'};
  },
};

export const FUENTES_DATOS = Object.keys(conectores);

// Devuelve {valor, unidad, fecha_dato, fuente, url, licencia, consultado, cache}. Lanza un error con el motivo si la
// fuente no responde (y no hay caché, aunque esté vieja).
export const datoConFuente = async ({fuente, ...params}) => {
  const con = conectores[fuente];
  if (!con) throw new Error(`Fuente desconocida «${fuente}». Disponibles: ${FUENTES_DATOS.join(', ')}`);
  const clave = createHash('sha1').update(JSON.stringify([fuente, params])).digest('hex').slice(0, 16);
  const archivo = join(dirCache, `${fuente}-${clave}.json`);
  let viejo = null;
  if (existsSync(archivo)) {
    try { viejo = JSON.parse(readFileSync(archivo, 'utf8')); } catch { /* caché rota: se vuelve a pedir */ }
    if (viejo && (Date.now() - Date.parse(viejo.consultado)) / 864e5 < DIAS_CACHE) return {...viejo, cache: true};
  }
  try {
    const r = {...(await con(params)), consultado: hoy(), consulta: {fuente, ...params}};
    mkdirSync(dirCache, {recursive: true});
    writeFileSync(archivo, JSON.stringify(r, null, 1));
    return {...r, cache: false};
  } catch (e) {
    if (viejo) return {...viejo, cache: true, aviso: `fuente sin respuesta (${e.message}); dato de la caché del ${viejo.consultado}`};
    throw e;
  }
};

// ——— Revisor: cifras en pantalla sin fuente ———
// «Cifra en pantalla»: el valor de un elemento cifra o columna y cada barra de un gráfico. Vale si el elemento lleva
// fuenteDato (el sello que deja dato_con_fuente, con fuente y url) cuyo valor cuadra, o si el número aparece en una
// entrada de servidor/datos/cifras-verificadas.json (texto o dato) o en su lista explícita de «excepciones».
const registro = (() => {
  let cache = null;
  return () => cache ??= JSON.parse(readFileSync(join(AQUI, 'cifras-verificadas.json'), 'utf8'));
})();

// Números de un texto en formato español o inglés: «18 480 432», «3,2», «20 %», «1.234», «92 millones».
export const numerosDe = (txt) => {
  const out = [];
  const s = String(txt).replace(/[   ]/g, ' ');
  for (const m of s.matchAll(/\d{1,3}(?:[ .]\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?/g)) {
    let t = m[0];
    if (/^\d{1,3}([ .]\d{3})+(,\d+)?$/.test(t)) t = t.replace(/[ .]/g, '').replace(',', '.');
    else if (/^\d+,\d+$/.test(t)) t = t.replace(',', '.');
    const n = Number(t);
    if (!Number.isFinite(n)) continue;
    const resto = s.slice(m.index + m[0].length, m.index + m[0].length + 14).toLowerCase();
    const escala = /^\s*(mil millones|billones)/.test(resto) ? 1e9 : /^\s*(millones|millón|m\b|mill)/.test(resto) ? 1e6 : /^\s*mil\b/.test(resto) ? 1e3 : 1;
    out.push(n, n * escala);
  }
  return out;
};

const cuadra = (v, n, escalas = [1]) => {
  if (!Number.isFinite(v)) return true;
  for (const k of escalas) {
    const m = n * k;
    if (m === v || Math.abs(m - v) <= Math.max(Math.abs(v), Math.abs(m)) * 0.006) return true;
  }
  return false;
};

export const cifrasEnPantalla = (p) => {
  const out = [];
  for (const e of (p.elementos ?? []).filter((x) => !x.oculto)) {
    if ((e.tipo === 'cifra' || e.tipo === 'columna') && typeof e.valor === 'number') {
      out.push({e, valor: e.valor, nombre: e.etiqueta ?? e.texto ?? e.nombre ?? e.tipo});
    } else if (e.tipo === 'grafico') {
      for (const b of e.barras ?? []) if (typeof b.valor === 'number') out.push({e, valor: b.valor, nombre: `${e.titulo ?? e.nombre ?? 'gráfico'} · ${b.etiqueta}`});
    }
  }
  return out;
};

export const cifrasSinFuente = (p) => {
  const reg = registro();
  const numeros = (reg.cifras ?? []).flatMap((c) => numerosDe(`${c.texto} ${c.dato ?? ''}`));
  const fallos = [];
  for (const {e, valor, nombre} of cifrasEnPantalla(p)) {
    const sello = e.fuenteDato;
    if (sello?.fuente && sello?.url && [sello.valor, ...(sello.valores ?? [])].some((n) => n != null && cuadra(valor, n, [1, 1e3, 1e6, 1e9, 1e-3, 1e-6, 1e-9]))) continue;
    // La escala que dice el sufijo o la unidad («117» + « mil km²» = 117 000; «997» + «mil M$» = 997 000 millones).
    const suf = `${e.sufijo ?? ''} ${e.unidad ?? ''}`.toLowerCase();
    const escala = /mil (m\b|m\$|millones)|billones/.test(suf) ? 1e9 : /millones|\bm\b/.test(suf) ? 1e6 : /\bmil\b/.test(suf) ? 1e3 : 1;
    if (numeros.some((n) => cuadra(valor, n) || cuadra(valor * escala, n))) continue;
    if ((reg.excepciones ?? []).some((x) => cuadra(valor, x.valor) && (!x.nombre || String(nombre).includes(x.nombre)))) continue;
    fallos.push(`Cifra sin fuente: «${nombre}» = ${valor} no está en servidor/datos/cifras-verificadas.json ni viene de un conector: ` +
      'pídela con dato_con_fuente (banco-mundial, wikidata, eia, r4v, acnur) y pásale aplicar_a con el id del elemento, o regístrala con su fuente y URL.');
  }
  return fallos;
};
