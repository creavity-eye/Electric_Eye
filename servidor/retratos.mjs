// Retratos de líderes, abiertos y con licencia: Wikidata (quién es y cuál es su foto) + Wikimedia Commons (la foto,
// su licencia y su autor). Sin dependencias: Node 22 (fetch, fs, crypto).
//
//   obtenerRetrato({nombre: 'Donald Trump'})                → foto de esa persona
//   obtenerRetrato({pais: 'USA', cargo: 'jefe-estado'})      → foto del jefe de Estado vigente (P35)
//   obtenerRetrato({pais: 'Israel', cargo: 'jefe-gobierno'}) → foto del jefe de Gobierno vigente (P6)
//   obtenerRetrato({qid: 'Q22686'})                          → por Q-id
//
// Devuelve {dataUrl, licencia, autor, fuente, nombre, …}. Todo queda en caché en disco (cache/retratos/): la foto, su
// licencia y su autor; los cargos se vuelven a consultar cada 24 h (los líderes cambian), las fotos cada 30 días.
//
// Política de Wikimedia: User-Agent con nombre, versión y contacto (https://meta.wikimedia.org/wiki/User-Agent_policy);
// peticiones de una en una, y si el servidor pide esperar (429/503 con Retry-After), se espera.
//
// Licencias: por defecto solo dominio público, CC0 y CC BY (clasificarLicencia); CC BY-SA solo si se acepta a
// propósito (licencias: 'by-sa'), con aviso; GFDL, no libres y fotos de agencia, nunca.
//
// Línea de órdenes:  node servidor/retratos.mjs "Donald Trump"
//                    node servidor/retratos.mjs --pais USA --cargo jefe-estado [--licencias abiertas|by-sa|todas]
import {existsSync, mkdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {autorCommons} from './personajes.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = resolve(process.env.EE_CACHE_RETRATOS ?? join(RAIZ, 'cache', 'retratos'));
const VERSION = (() => {
  try {
    return JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8')).version ?? '1.0.0';
  } catch {
    return '1.0.0';
  }
})();
const CONTACTO = process.env.EE_CONTACTO ?? 'https://github.com/TimothyArcher90/Electric_Eye';
export const USER_AGENT = `ElectricEye/${VERSION} (${CONTACTO}) Node.js/${process.versions.node}`;

const WIKIDATA = 'https://www.wikidata.org/w/api.php';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const DIA = 24 * 3600 * 1000;
const TTL_CARGO = DIA;
const TTL_FOTO = 30 * DIA;

/** Cargos: propiedad de Wikidata que va en el país. */
export const CARGOS = {
  'jefe-estado': 'P35', // head of state
  'jefe-gobierno': 'P6', // head of government
};
// Ítems que cuentan como país (instancia de): estado soberano, país, estado.
const ES_PAIS = new Set(['Q3624078', 'Q6256', 'Q7275', 'Q15634554' /* estado con reconocimiento limitado */]);
const HUMANO = 'Q5';

// ── HTTP: de una en una, con User-Agent y reintentos ──────────────────────────────────────────────────────────

let cola = Promise.resolve();
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function pedirYa(url, tipo, intento = 0) {
  let r;
  try {
    r = await fetch(url, {
      headers: {'User-Agent': USER_AGENT, Accept: tipo === 'json' ? 'application/json' : 'image/*'},
      signal: AbortSignal.timeout(25_000),
    });
  } catch (e) {
    if (intento < 2) {
      await esperar(1500 * (intento + 1));
      return pedirYa(url, tipo, intento + 1);
    }
    throw new Error(`Sin conexión con ${new URL(url).host}: ${e.message}`);
  }
  if ((r.status === 429 || r.status >= 500) && intento < 4) {
    const s = Number(r.headers.get('retry-after'));
    await esperar(Math.min(30, Number.isFinite(s) && s > 0 ? s : 2 ** intento) * 1000);
    return pedirYa(url, tipo, intento + 1);
  }
  if (!r.ok) throw new Error(`HTTP ${r.status} de ${new URL(url).host}`);
  if (tipo === 'json') {
    const j = await r.json();
    if (j.error?.code === 'maxlag' && intento < 4) {
      await esperar(5000);
      return pedirYa(url, tipo, intento + 1);
    }
    if (j.error) throw new Error(`${new URL(url).host}: ${j.error.code} ${j.error.info ?? ''}`.trim());
    return j;
  }
  return {buf: Buffer.from(await r.arrayBuffer()), mime: (r.headers.get('content-type') ?? '').split(';')[0].trim()};
}

/** Todas las peticiones a Wikimedia pasan por aquí: en serie, nunca en paralelo. */
const pedir = (url, tipo = 'json') => {
  const p = cola.then(() => pedirYa(url, tipo));
  cola = p.then(() => esperar(120), () => esperar(120));
  return p;
};
/**
 * Foto de Commons como data URL, con la misma cola, reintentos (429 con Retry-After) y caché en disco que los retratos
 * (cache/retratos/fotos/): la usa anadir_personaje con las miniaturas del catálogo public/data/personajes.json.
 */
export async function imagenComoDataUrl(url) {
  const dir = join(CACHE, 'fotos');
  const f = join(dir, createHash('sha1').update(url).digest('hex'));
  if (existsSync(f) && existsSync(`${f}.tipo`)) return `data:${readFileSync(`${f}.tipo`, 'utf8')};base64,${readFileSync(f).toString('base64')}`;
  const {buf, mime} = await pedir(url, 'imagen');
  mkdirSync(dir, {recursive: true});
  writeFileSync(f, buf);
  writeFileSync(`${f}.tipo`, mime || 'image/jpeg');
  return `data:${mime || 'image/jpeg'};base64,${buf.toString('base64')}`;
}
// maxlag: si las réplicas de Wikimedia van con retraso, la API responde con error 'maxlag' en vez de cargar más el
// servidor, y pedirYa espera y reintenta (recomendado para herramientas automáticas).
const api = (base, params) => pedir(`${base}?${new URLSearchParams({format: 'json', formatversion: '2', maxlag: '5', ...params})}`);

// ── Caché en disco ─────────────────────────────────────────────────────────────────────────────────────────────

const ruta = (...p) => join(CACHE, ...p);
const clave = (s) => createHash('sha1').update(s).digest('hex').slice(0, 16);
const leerCache = (archivo, ttl) => {
  try {
    if (!existsSync(archivo) || Date.now() - statSync(archivo).mtimeMs > ttl) return null;
    return JSON.parse(readFileSync(archivo, 'utf8'));
  } catch {
    return null;
  }
};
const escribirCache = (archivo, datos) => {
  mkdirSync(dirname(archivo), {recursive: true});
  writeFileSync(archivo, typeof datos === 'string' || Buffer.isBuffer(datos) ? datos : JSON.stringify(datos, null, 2));
};

// ── Wikidata ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Declaraciones con valor de una propiedad, sin las obsoletas (rango "deprecated"). */
const declaraciones = (ent, p) =>
  (ent?.claims?.[p] ?? []).filter((s) => s.rank !== 'deprecated' && s.mainsnak?.snaktype === 'value');
const valor = (s) => {
  const v = s.mainsnak.datavalue.value;
  return typeof v === 'object' && v?.id ? v.id : v;
};
const valores = (ent, p) => declaraciones(ent, p).map(valor);
/** Las de rango preferido si las hay; si no, todas. */
const preferidas = (sts) => (sts.some((s) => s.rank === 'preferred') ? sts.filter((s) => s.rank === 'preferred') : sts);

/** Fecha de Wikidata ("+2025-01-20T00:00:00Z", con mes o día 00 si la precisión es baja) → milisegundos. */
const fecha = (t) => {
  const m = /^([+-]\d+)-(\d\d)-(\d\d)/.exec(t ?? '');
  if (!m) return null;
  return Date.UTC(Number(m[1]), Math.max(1, Number(m[2])) - 1, Math.max(1, Number(m[3])));
};
const calificador = (s, p) => s.qualifiers?.[p] ?? [];
const fechaCal = (s, p) => {
  const q = calificador(s, p).find((x) => x.snaktype === 'value');
  return q ? fecha(q.datavalue.value.time) : null;
};

/** ¿Sigue en el cargo hoy? Sin fecha de fin (P582) o con fin futura, y con inicio (P580) ya pasado. */
const vigente = (s, hoy = Date.now()) => {
  const fines = calificador(s, 'P582');
  if (fines.some((q) => q.snaktype === 'somevalue')) return false; // terminó en fecha desconocida
  const fin = fechaCal(s, 'P582');
  if (fin !== null && fin <= hoy) return false;
  const ini = fechaCal(s, 'P580');
  return ini === null || ini <= hoy;
};

const etiqueta = (ent, idioma) =>
  ent?.labels?.[idioma]?.value ?? ent?.labels?.es?.value ?? ent?.labels?.en?.value ?? ent?.id ?? '';

/** wbgetentities en lotes de 50. */
async function entidades(ids, idioma = 'es', props = 'claims|labels|descriptions') {
  const fuera = {};
  for (let i = 0; i < ids.length; i += 50) {
    const r = await api(WIKIDATA, {action: 'wbgetentities', ids: ids.slice(i, i + 50).join('|'), props,
      languages: [...new Set([idioma, 'es', 'en'])].join('|')});
    Object.assign(fuera, r.entities);
  }
  return fuera;
}

/** Busca una persona por su nombre: primer humano (P31 = Q5) de la búsqueda, mejor si tiene foto (P18). */
export async function buscarPersona(nombre, idioma = 'es') {
  const archivo = ruta('busquedas', `${clave(`${idioma}|${nombre.trim().toLowerCase()}`)}.json`);
  const guardada = leerCache(archivo, TTL_FOTO);
  if (guardada?.qid) return guardada.qid;
  const r = await api(WIKIDATA, {action: 'wbsearchentities', search: nombre, language: idioma, uselang: idioma,
    type: 'item', limit: '10'});
  const ids = (r.search ?? []).map((s) => s.id);
  if (!ids.length) throw new Error(`Wikidata no encuentra a "${nombre}".`);
  const ents = await entidades(ids, idioma, 'claims');
  const humanos = ids.map((id) => ents[id]).filter((e) => e && valores(e, 'P31').includes(HUMANO));
  const elegido = humanos.find((e) => valores(e, 'P18').length) ?? humanos[0];
  if (!elegido) throw new Error(`"${nombre}" no es una persona en Wikidata (no hay ningún humano con ese nombre).`);
  escribirCache(archivo, {qid: elegido.id, nombre});
  return elegido.id;
}

/** País → Q-id. Acepta Q-id, ISO 3166-1 alfa-3 (P298) o alfa-2 (P297), o el nombre ("Irán", "United States"). */
export async function resolverPais(pais, idioma = 'es') {
  const p = String(pais).trim();
  if (/^Q\d+$/i.test(p)) return p.toUpperCase();
  const archivo = ruta('paises', `${clave(`${idioma}|${p.toLowerCase()}`)}.json`);
  const guardado = leerCache(archivo, 365 * DIA);
  if (guardado?.qid) return guardado.qid;
  let candidatos = [];
  if (/^[A-Za-z]{2,3}$/.test(p)) {
    const prop = p.length === 3 ? 'P298' : 'P297';
    const r = await api(WIKIDATA, {action: 'query', list: 'search', srsearch: `haswbstatement:${prop}=${p.toUpperCase()}`,
      srlimit: '10', srnamespace: '0'});
    candidatos = (r.query?.search ?? []).map((s) => s.title);
  }
  if (!candidatos.length) {
    const r = await api(WIKIDATA, {action: 'wbsearchentities', search: p, language: idioma, uselang: idioma, type: 'item',
      limit: '10'});
    candidatos = (r.search ?? []).map((s) => s.id);
  }
  if (!candidatos.length) throw new Error(`Wikidata no encuentra el país "${p}".`);
  const ents = await entidades(candidatos, idioma, 'claims');
  // Un país de hoy: instancia de estado soberano/país y sin fecha de disolución (P576).
  const pais0 = candidatos.map((id) => ents[id]).find((e) =>
    e && valores(e, 'P31').some((v) => ES_PAIS.has(v)) && !declaraciones(e, 'P576').length);
  if (!pais0) throw new Error(`"${p}" no es un país vigente en Wikidata.`);
  escribirCache(archivo, {qid: pais0.id, consulta: p});
  return pais0.id;
}

/** Titular vigente de un cargo del país (P35 jefe de Estado, P6 jefe de Gobierno), según los calificadores de fecha. */
export async function liderVigente(pais, cargo = 'jefe-estado', idioma = 'es') {
  const prop = CARGOS[cargo] ?? cargo;
  if (!/^P\d+$/.test(prop)) throw new Error(`Cargo desconocido: ${cargo} (usa jefe-estado o jefe-gobierno).`);
  const qPais = await resolverPais(pais, idioma);
  const archivo = ruta('cargos', `${qPais}-${prop}.json`);
  const guardado = leerCache(archivo, TTL_CARGO);
  if (guardado?.qid) return guardado;
  const ents = await entidades([qPais], idioma, 'claims|labels');
  const ent = ents[qPais];
  const sts = declaraciones(ent, prop).filter((s) => vigente(s));
  if (!sts.length) throw new Error(`Wikidata no tiene un ${cargo} vigente para ${etiqueta(ent, idioma)} (${qPais}).`);
  // Varios vigentes (p. ej. dos copríncipes o el dato aún sin cerrar): primero el preferido, luego el más reciente.
  const orden = preferidas(sts).slice().sort((a, b) => (fechaCal(b, 'P580') ?? 0) - (fechaCal(a, 'P580') ?? 0));
  const personas = await entidades(orden.map(valor), idioma, 'claims|labels');
  // Comprobación de cordura: una persona fallecida (P570) no puede seguir en el cargo.
  const viva = orden.map(valor).find((q) => personas[q] && !declaraciones(personas[q], 'P570').length);
  if (!viva) throw new Error(`El ${cargo} que figura en Wikidata para ${etiqueta(ent, idioma)} ha fallecido: dato sin actualizar.`);
  const s = orden.find((x) => valor(x) === viva);
  const fuera = {qid: viva, nombre: etiqueta(personas[viva], idioma), pais: etiqueta(ent, idioma), qPais, cargo, propiedad: prop,
    desde: s.qualifiers?.P580?.[0]?.datavalue?.value?.time ?? null, otros: orden.map(valor).filter((q) => q !== viva)};
  escribirCache(archivo, fuera);
  return fuera;
}

/** Nombre del archivo de la foto (P18) de una persona y su nombre visible. */
export async function fotoDePersona(qid, idioma = 'es') {
  const ents = await entidades([qid], idioma, 'claims|labels|descriptions');
  const ent = ents[qid];
  if (!ent || ent.missing !== undefined) throw new Error(`No existe ${qid} en Wikidata.`);
  const sts = preferidas(declaraciones(ent, 'P18'));
  return {archivo: sts.length ? valor(sts[0]) : null, nombre: etiqueta(ent, idioma),
    descripcion: ent.descriptions?.[idioma]?.value ?? ent.descriptions?.en?.value ?? ''};
}

// ── Commons ────────────────────────────────────────────────────────────────────────────────────────────────────

/** Texto plano de los campos HTML de extmetadata (Artist y Credit traen enlaces y etiquetas). */
export const textoPlano = (html) => String(html ?? '')
  .replace(/<br\s*\/?>/gi, ' ')
  .replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/\s+/g, ' ').trim();

/** Licencias libres de Commons (para el campo `libre`; si se pueden usar en una ficha lo decide clasificarLicencia). */
const LIBRE = /^(cc0|public domain|pd\b|pd-|dominio p[uú]blico|cc[ -]by(-sa)?([ -]\d(\.\d)?)?\b|attribution|no restrictions|copyrighted free use|free art license|fal\b)/i;

// Fotos de agencia: aunque estén en Commons, no se usan (suelen ser subidas sin permiso o con acuerdos que no cubren
// un vídeo). Se miran el autor y el crédito.
const AGENCIA = /\b(AP Photo|Associated Press|Reuters|AFP|Agence France|Getty|EPA\b|European Pressphoto|Xinhua|TASS|Sputnik|RIA Novosti|Anadolu|Shutterstock|Alamy)/i;

/**
 * Qué se puede hacer con la licencia de un retrato. La cara de la ficha es una obra derivada (el retrato estarcido):
 *  · dominio público, CC0 y CC BY: se usan (CC BY con atribución en la línea de fuente);
 *  · CC BY-SA y Free Art License (copyleft): la ficha hereda la licencia; solo si se acepta a propósito, con aviso;
 *  · GFDL: obliga a acompañar el texto entero de la licencia; no se usa;
 *  · no libre, desconocida o de agencia: no se usa.
 * Devuelve {clase, permitida, aviso}. `aceptarBySa` permite las copyleft.
 */
export const clasificarLicencia = (licencia, {autor = '', credito = '', aceptarBySa = false} = {}) => {
  const l = String(licencia ?? '').trim();
  if (AGENCIA.test(`${autor ?? ''} ${credito ?? ''}`)) {
    return {clase: 'agencia', permitida: false, aviso: `Foto de agencia (${textoPlano(credito || autor)}): no se usa en un vídeo.`};
  }
  let clase = 'desconocida';
  if (/^cc0\b|^cc-zero/i.test(l)) clase = 'cc0';
  else if (/^(public domain|pd\b|pd-|dominio p[uú]blico|no restrictions|copyrighted free use)/i.test(l)) clase = 'dominio-publico';
  else if (/\b(nc|nd)\b|non-?commercial|no ?deriv/i.test(l)) clase = 'no-libre';
  else if (/^cc[ -]?by[ -]sa\b/i.test(l) || /^(free art license|fal\b|licence art libre)/i.test(l)) clase = 'cc-by-sa';
  else if (/^cc[ -]?by\b/i.test(l) || /^attribution$/i.test(l)) clase = 'cc-by';
  else if (/^(gfdl|gnu free documentation)/i.test(l)) clase = 'gfdl';
  switch (clase) {
    case 'cc0': case 'dominio-publico':
      return {clase, permitida: true, aviso: null};
    case 'cc-by':
      return {clase, permitida: true, aviso: null};
    case 'cc-by-sa':
      return aceptarBySa
        ? {clase, permitida: true, aviso: `Licencia ${l} (copyleft): la ficha estarcida es obra derivada y hereda esa licencia; acredita al autor y la licencia.`}
        : {clase, permitida: false, aviso: `Licencia ${l} (copyleft): la ficha estarcida heredaría esa licencia. Por defecto solo se usan dominio público, CC0 y CC BY. Acéptala a propósito (aceptar_by_sa) o pasa otra foto (un retrato oficial de dominio público).`};
    case 'gfdl':
      return {clase, permitida: false, aviso: `Licencia ${l}: obliga a acompañar el texto entero de la GFDL; no se usa. Pasa otra foto.`};
    default:
      return {clase, permitida: false, aviso: `Licencia "${l || 'desconocida'}": no consta como dominio público, CC0 ni CC BY; no se usa.`};
  }
};

// Anchos de miniatura estándar de Wikimedia (los demás se generan aparte y pueden limitarse): se pide el primero que
// alcance el ancho deseado.
const ANCHOS_ESTANDAR = [120, 250, 330, 500, 960, 1280, 1920];
export const anchoEstandar = (w) => ANCHOS_ESTANDAR.find((a) => a >= w) ?? ANCHOS_ESTANDAR[ANCHOS_ESTANDAR.length - 1];

/** Datos de la foto en Commons: miniatura del ancho pedido, licencia, autor, crédito y página del archivo. */
export async function infoImagen(archivo, ancho = 960, idioma = 'es') {
  const r = await api(COMMONS, {action: 'query', titles: `File:${archivo}`, prop: 'imageinfo',
    iiprop: 'url|size|mime|thumbmime|extmetadata', iiurlwidth: String(ancho), iiextmetadatalanguage: idioma,
    iiextmetadatafilter: 'LicenseShortName|LicenseUrl|UsageTerms|Artist|Credit|AttributionRequired|Copyrighted|NonFree|Restrictions|DateTimeOriginal'});
  const pg = r.query?.pages?.[0];
  if (!pg || pg.missing || !pg.imageinfo?.length) throw new Error(`Commons no tiene el archivo "${archivo}".`);
  const ii = pg.imageinfo[0];
  const m = (k) => textoPlano(ii.extmetadata?.[k]?.value);
  const licencia = m('LicenseShortName') || m('UsageTerms') || 'desconocida';
  const noLibre = m('NonFree').toLowerCase() === 'true';
  return {
    miniatura: ii.thumburl ?? ii.url, original: ii.url, fuente: ii.descriptionurl, mime: ii.thumbmime ?? ii.mime,
    ancho: ii.thumbwidth ?? ii.width, alto: ii.thumbheight ?? ii.height,
    licencia, licenciaUrl: m('LicenseUrl') || null, autor: m('Artist') || null, credito: m('Credit') || null,
    restricciones: m('Restrictions') || null, fecha: m('DateTimeOriginal') || null,
    atribucionObligatoria: m('AttributionRequired').toLowerCase() === 'true',
    libre: !noLibre && LIBRE.test(licencia),
  };
}

const EXT = {'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg'};

/** Línea de crédito lista para el rótulo final del vídeo. */
export const atribucion = (d) =>
  [autorCommons(d.autor) ? `Foto: ${autorCommons(d.autor)}` : 'Foto', d.licencia, 'vía Wikimedia Commons'].filter(Boolean).join(' · ');

/** Foto (con licencia y autor) de una persona por Q-id, en caché 30 días. */
async function retratoDeQid(qid, {ancho = 960, idioma = 'es', refrescar = false} = {}) {
  const meta = ruta('fotos', `${qid}-${ancho}.json`);
  let d = refrescar ? null : leerCache(meta, TTL_FOTO);
  if (!d || !existsSync(ruta('fotos', d.local ?? '-'))) {
    const p = await fotoDePersona(qid, idioma);
    if (!p.archivo) throw new Error(`${p.nombre} (${qid}) no tiene foto (P18) en Wikidata.`);
    // Miniatura del ancho pedido; si no se sirve, la de 500 px (tamaño estándar de Commons). Si el ancho pedido es
    // mayor que el original, Commons da el original tal cual.
    let info;
    let foto;
    let error;
    for (const w of [...new Set([ancho, 500])]) {
      try {
        info = await infoImagen(p.archivo, w, idioma);
        foto = await pedir(info.miniatura, 'imagen');
        break;
      } catch (e) {
        error = e;
      }
    }
    if (!foto) throw error;
    const mime = EXT[foto.mime] ? foto.mime : info.mime;
    const local = `${qid}-${ancho}.${EXT[mime] ?? 'jpg'}`;
    escribirCache(ruta('fotos', local), foto.buf);
    d = {qid, nombre: p.nombre, descripcion: p.descripcion, archivo: p.archivo, local, mime, ...info,
      descargado: new Date().toISOString()};
    escribirCache(meta, d);
  }
  const buf = readFileSync(ruta('fotos', d.local));
  return {
    dataUrl: `data:${d.mime};base64,${buf.toString('base64')}`,
    licencia: d.licencia, autor: d.autor, fuente: d.fuente, nombre: d.nombre,
    qid: d.qid, archivo: d.archivo, licenciaUrl: d.licenciaUrl, credito: d.credito, restricciones: d.restricciones,
    libre: d.libre, atribucionObligatoria: d.atribucionObligatoria, atribucion: atribucion(d),
    ancho: d.ancho, alto: d.alto, rutaLocal: ruta('fotos', d.local),
  };
}

/**
 * Retrato de un líder. Una de estas entradas:
 *   {nombre}            persona por su nombre ("Donald Trump", "Alí Jamenei")
 *   {qid}               persona por Q-id
 *   {pais, cargo}       titular vigente: cargo = 'jefe-estado' (P35) o 'jefe-gobierno' (P6)
 * Opciones: ancho (px de la miniatura, 960 por defecto), idioma ('es'), refrescar (ignora la caché).
 */
export async function obtenerRetrato({nombre, qid, pais, cargo = 'jefe-estado', ancho = 960, idioma = 'es', refrescar = false,
  licencias = 'abiertas'} = {}) {
  let extra = {};
  if (!qid && pais) {
    const l = await liderVigente(pais, cargo, idioma);
    qid = l.qid;
    extra = {cargo: l.cargo, pais: l.pais, qPais: l.qPais, desde: l.desde, otros: l.otros};
  } else if (!qid && nombre) {
    qid = await buscarPersona(nombre, idioma);
  }
  if (!qid) throw new Error('Falta el nombre, el Q-id o el país del líder.');
  const r = await retratoDeQid(qid, {ancho: anchoEstandar(Math.max(120, Math.min(1920, Number(ancho) || 960))), idioma, refrescar});
  // Licencia: 'abiertas' (por defecto: dominio público, CC0, CC BY), 'by-sa' (también copyleft, con aviso) o 'todas'
  // (no rechaza nada: para la hoja de revisión, que enseña la clase de cada una).
  const lic = clasificarLicencia(r.licencia, {autor: r.autor, credito: r.credito, aceptarBySa: licencias === 'by-sa'});
  if (!lic.permitida && licencias !== 'todas') {
    const e = new Error(`${r.nombre}: ${lic.aviso}`);
    e.datos = {nombre: r.nombre, qid: r.qid, licencia: r.licencia, autor: r.autor, fuente: r.fuente, ...lic, ...extra};
    throw e;
  }
  return {...r, ...extra, ...lic};
}

// ── Ruta HTTP para el puente (GET /retrato?nombre=… | ?pais=USA&cargo=jefe-estado | ?qid=Q22686) ──────────────────

export async function rutaRetrato(url, res, cabeceras = {}) {
  const q = Object.fromEntries(url.searchParams);
  try {
    const r = await obtenerRetrato({nombre: q.nombre, qid: q.qid, pais: q.pais, cargo: q.cargo, ancho: q.ancho,
      idioma: q.idioma, refrescar: q.refrescar === '1', licencias: q.licencias});
    delete r.rutaLocal;
    res.writeHead(200, {'Content-Type': 'application/json; charset=utf-8', ...cabeceras});
    res.end(JSON.stringify({ok: true, ...r}));
  } catch (e) {
    // 422 si la foto existe pero su licencia no vale (con la clase y el autor, para explicarlo); 404 si no hay foto.
    res.writeHead(e.datos ? 422 : 404, {'Content-Type': 'application/json; charset=utf-8', ...cabeceras});
    res.end(JSON.stringify({ok: false, error: e.message, ...(e.datos ?? {})}));
  }
}

// ── Línea de órdenes ───────────────────────────────────────────────────────────────────────────────────────────

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  const opt = (k) => {
    const i = a.indexOf(`--${k}`);
    return i >= 0 ? a[i + 1] : undefined;
  };
  const conValor = new Set(['--qid', '--pais', '--cargo', '--ancho', '--idioma', '--licencias']);
  const libres = a.filter((x, i) => !x.startsWith('--') && !(i > 0 && conValor.has(a[i - 1])));
  obtenerRetrato({nombre: libres.join(' ') || undefined, qid: opt('qid'), pais: opt('pais'), cargo: opt('cargo'),
    ancho: opt('ancho'), idioma: opt('idioma'), refrescar: a.includes('--refrescar'), licencias: opt('licencias')})
    .then((r) => {
      const {dataUrl, ...resto} = r;
      console.log(JSON.stringify({...resto, dataUrl: `${dataUrl.slice(0, 40)}… (${dataUrl.length} caracteres)`}, null, 2));
    })
    .catch((e) => {
      console.error(`Error: ${e.message}`);
      process.exit(1);
    });
}
