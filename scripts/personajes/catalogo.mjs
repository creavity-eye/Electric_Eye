// Catálogo de líderes de los siglos XX y XXI (public/data/personajes.json): jefes de Estado y de Gobierno de los países
// principales desde 1900, sacados de Wikidata (CC0) por los cargos que declara cada Estado (P1906 «cargo del jefe de
// Estado», P1313 «cargo del jefe de Gobierno»), con sus fechas de mandato (calificadores P580/P582 de P39).
//
// Retratos: la foto (P18) de cada persona se comprueba UNA A UNA en Wikimedia Commons (extmetadata de su página de
// archivo): solo se guarda si su licencia es libre — dominio público, CC0, CC BY o CC BY-SA — con autor, licencia y
// página; no libre, GFDL sola, desconocida o de agencia (servidor/retratos.mjs, clasificarLicencia) → sin retrato, y la
// tarjeta pinta una silueta neutra. Nunca imágenes generadas ni montajes.
//
// Uso: node scripts/personajes/catalogo.mjs            (consulta Wikidata y Commons, de una en una, con caché en .tmp/)
//      node scripts/personajes/catalogo.mjs --comprobar (solo valida el JSON ya generado)
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {coherenciaAnios} from './coherencia.mjs';
import {join, resolve} from 'node:path';
import {clasificarLicencia, textoPlano, USER_AGENT} from '../../servidor/retratos.mjs';

const RAIZ = resolve(import.meta.dirname, '../..');
const SALIDA = join(RAIZ, 'public', 'data', 'personajes.json');
const CACHE = join(RAIZ, '.tmp', 'personajes');
mkdirSync(CACHE, {recursive: true});

// Estados (Q-id de Wikidata) → país de hoy (ISO-3) para la bandera y el ancla en el mapa. Incluye los Estados
// históricos del siglo XX cuyo cargo es otro (URSS, Reich, RDA/RFA, Imperio ruso, otomano, del Japón, Reino de Italia…).
export const ESTADOS = [
  ['Q30', 'USA'], ['Q145', 'GBR'], ['Q142', 'FRA'], ['Q183', 'DEU'], ['Q159', 'RUS'], ['Q148', 'CHN'], ['Q17', 'JPN'],
  ['Q38', 'ITA'], ['Q29', 'ESP'], ['Q668', 'IND'], ['Q155', 'BRA'], ['Q96', 'MEX'], ['Q414', 'ARG'], ['Q16', 'CAN'],
  ['Q408', 'AUS'], ['Q43', 'TUR'], ['Q794', 'IRN'], ['Q801', 'ISR'], ['Q79', 'EGY'], ['Q851', 'SAU'], ['Q258', 'ZAF'],
  ['Q884', 'KOR'], ['Q423', 'PRK'], ['Q212', 'UKR'], ['Q36', 'POL'], ['Q241', 'CUB'], ['Q717', 'VEN'], ['Q739', 'COL'],
  ['Q298', 'CHL'], ['Q843', 'PAK'], ['Q252', 'IDN'], ['Q881', 'VNM'], ['Q865', 'TWN'], ['Q45', 'PRT'], ['Q796', 'IRQ'],
  ['Q858', 'SYR'], ['Q1033', 'NGA'], ['Q115', 'ETH'], ['Q419', 'PER'], ['Q55', 'NLD'], ['Q34', 'SWE'], ['Q41', 'GRC'],
  // Históricos
  ['Q15180', 'RUS'], ['Q34266', 'RUS'], ['Q7318', 'DEU'], ['Q41304', 'DEU'], ['Q43287', 'DEU'], ['Q16957', 'DEU'],
  ['Q713750', 'DEU'], ['Q12560', 'TUR'], ['Q188712', 'JPN'], ['Q172579', 'ITA'], ['Q13426199', 'CHN'],
  ['Q29520', 'CHN'], ['Q83286', 'SRB'], ['Q33946', 'CZE'], ['Q28513', 'AUT'], ['Q174193', 'GBR'],
];
// Cargos que el Estado no declara como de su jefe de Estado o de Gobierno (P1906/P1313) pero que ocupó quien mandaba:
// el Presidente de Cuba de 1976 (Fidel Castro), el jefe del Estado español (Franco), el secretario general del PCUS
// (Stalin), el presidente del PCCh (Mao), el Líder Supremo de Irán y de Corea del Norte, el Führer.
export const CARGOS_EXTRA = [
  ['Q1370482', 'CUB'], ['Q6502015', 'CUB'], ['Q111703559', 'ESP'], ['Q32966677', 'ESP'], ['Q1048744', 'RUS'],
  ['Q4376682', 'RUS'], ['Q2708520', 'CHN'], ['Q849418', 'CHN'], ['Q332486', 'IRN'], ['Q56876342', 'PRK'], ['Q707631', 'PRK'],
  ['Q484079', 'DEU'],
];
// Etiquetas de Wikidata en español que se leen mal en una tarjeta → el nombre corriente del mismo cargo.
const CARGO_CORTO = {
  'presidente de la federación': 'Presidente de Rusia', 'jefe del estado español': 'Jefe del Estado español',
  'presidente del comité central del partido comunista de china': 'Presidente del Partido Comunista de China',
  'secretario general del comité central del partido comunista de china': 'Secretario general del PCCh',
  'secretario general del partido comunista de la unión soviética': 'Secretario general del PCUS',
  // Etiqueta que Wikidata solo tiene en inglés (salía en inglés en un vídeo en español) y un «premier» que no es español.
  'reich chancellor in the weimar republic': 'Canciller del Reich (República de Weimar)',
  'premier de corea del norte': 'Primer ministro de Corea del Norte',
};

export const LICENCIA_OK = /^(public domain|cc0( 1\.0)?|cc by(-sa)? \d(\.\d)?( [a-z]{2,3})?)$/i;

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** GET con User-Agent de la política de Wikimedia, de uno en uno, esperando lo que pida el servidor (429/503). */
async function pedir(url, tipo = 'json') {
  for (let i = 0; ; i++) {
    let r;
    try {
      r = await fetch(url, {headers: {'User-Agent': USER_AGENT, Accept: tipo === 'json' ? 'application/sparql-results+json, application/json' : '*/*'},
        signal: AbortSignal.timeout(90_000)});
    } catch (e) {
      if (i > 5) throw e;
      await esperar(3000 * (i + 1));
      continue;
    }
    if ((r.status === 429 || r.status >= 500) && i < 8) {
      const s = Number(r.headers.get('retry-after'));
      await esperar(Math.min(120, Number.isFinite(s) && s > 0 ? s : 5 * 2 ** i) * 1000);
      continue;
    }
    if (!r.ok) throw new Error(`HTTP ${r.status} ${url.slice(0, 120)}`);
    return r.json();
  }
}
const enCache = async (nombre, fn) => {
  const f = join(CACHE, nombre);
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  const d = await fn();
  writeFileSync(f, JSON.stringify(d));
  await esperar(400);
  return d;
};

const SPARQL = 'https://query.wikidata.org/sparql';
const consulta = (estado) => `
SELECT ?persona ?personaLabel ?personaDescription ?nombreEn ?descripcionEn ?cargo ?cargoLabel ?inicio ?fin ?img ?nace ?muere WHERE {
  ${estado.startsWith('cargo:') ? `VALUES ?cargo { wd:${estado.slice(6)} }` : `{ wd:${estado} wdt:P1906 ?cargo } UNION { wd:${estado} wdt:P1313 ?cargo }`}
  ?persona p:P39 ?st . ?st ps:P39 ?cargo . ?persona wdt:P31 wd:Q5 .
  MINUS { ?st wikibase:rank wikibase:DeprecatedRank }
  OPTIONAL { ?st pq:P580 ?inicio } OPTIONAL { ?st pq:P582 ?fin }
  OPTIONAL { ?persona wdt:P18 ?img } OPTIONAL { ?persona wdt:P569 ?nace } OPTIONAL { ?persona wdt:P570 ?muere }
  OPTIONAL { ?persona rdfs:label ?nombreEn FILTER(LANG(?nombreEn) = 'en') }
  OPTIONAL { ?persona schema:description ?descripcionEn FILTER(LANG(?descripcionEn) = 'en') }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". }
}`;
const anio = (v) => (v ? Number(/^-?\d+/.exec(v)?.[0]) : null);

async function lideres() {
  const porQid = new Map();
  for (const [estado, iso] of [...ESTADOS, ...CARGOS_EXTRA.map(([c, i]) => [`cargo:${c}`, i])]) {
    const j = await enCache(`sparql-${estado.replace(':', '-')}.json`, () => pedir(`${SPARQL}?format=json&query=${encodeURIComponent(consulta(estado))}`));
    let n = 0;
    for (const b of j.results.bindings) {
      const qid = b.persona.value.split('/').pop();
      const desde = anio(b.inicio?.value);
      const hasta = anio(b.fin?.value);
      // Siglos XX y XXI: mandatos que siguen en 1900 o después. Sin ninguna fecha no se sabe cuándo: fuera.
      if (desde == null && hasta == null) continue;
      if ((hasta ?? desde) < 1900) continue;
      const nombre = b.personaLabel?.value ?? qid;
      if (/^Q\d+$/.test(nombre)) continue; // sin etiqueta en español ni en inglés
      // nombre_en / descripcion_en: la tarjeta y el buscador en un proyecto en inglés (servidor/personajes.mjs, datosTarjetaEn).
      const p = porQid.get(qid) ?? {qid, nombre, ...(b.nombreEn ? {nombre_en: b.nombreEn.value} : {}), descripcion: b.personaDescription?.value ?? '',
        ...(b.descripcionEn ? {descripcion_en: b.descripcionEn.value} : {}), nace: anio(b.nace?.value),
        muere: anio(b.muere?.value), archivo: b.img ? decodeURIComponent(b.img.value.split('/').pop()).replace(/_/g, ' ') : null, cargos: []};
      const etq = b.cargoLabel?.value ?? '';
      const cargo = CARGO_CORTO[etq.toLowerCase()] ?? etq;
      if (/^Q\d+$/.test(cargo)) continue;
      if (!p.cargos.some((c) => c.cargo === cargo && c.desde === desde && c.hasta === hasta)) {
        p.cargos.push({cargo, pais: iso, estado: estado.replace('cargo:', ''), desde, hasta});
        n++;
      }
      porQid.set(qid, p);
    }
    console.log(`  ${estado} (${iso}): ${n} mandatos`);
  }
  return [...porQid.values()];
}

/** Miniatura en upload.wikimedia.org (Commons sirve a veces thumb.wikimedia.org) y sin parámetros de seguimiento. */
const limpiarUrl = (u) => String(u ?? '').split('?')[0].replace('https://thumb.wikimedia.org/', 'https://upload.wikimedia.org/');

/** Licencia de cada archivo, uno a uno (su propia extmetadata), en lotes de 50 títulos por petición. */
async function licencias(archivos) {
  const fuera = new Map();
  const lista = [...new Set(archivos)];
  for (let i = 0; i < lista.length; i += 50) {
    const lote = lista.slice(i, i + 50);
    const params = new URLSearchParams({action: 'query', format: 'json', formatversion: '2', maxlag: '5', prop: 'imageinfo',
      titles: lote.map((a) => `File:${a}`).join('|'), iiprop: 'url|size|extmetadata', iiurlwidth: '330',
      iiextmetadatafilter: 'LicenseShortName|UsageTerms|Artist|Credit|AttributionRequired|NonFree|Copyrighted'});
    const j = await enCache(`commons-${i}-${lote.length}-${lote[0].slice(0, 20).replace(/[^\w]/g, '_')}.json`,
      () => pedir(`https://commons.wikimedia.org/w/api.php?${params}`));
    const norm = new Map((j.query?.normalized ?? []).map((n) => [n.to, n.from]));
    for (const pg of j.query?.pages ?? []) {
      const titulo = (norm.get(pg.title) ?? pg.title).replace(/^File:/, '');
      if (pg.missing || !pg.imageinfo?.length) continue;
      const ii = pg.imageinfo[0];
      const m = (k) => textoPlano(ii.extmetadata?.[k]?.value);
      const licencia = m('LicenseShortName') || m('UsageTerms') || '';
      // «Unknown authorUnknown author»: Commons repite el texto del autor desconocido (enlace + texto).
      let autor = m('Artist').replace(/^(.{4,}?)\1$/, '$1').slice(0, 160);
      // Autor vacío o solo una nota («[1]»): el crédito de la página, si es corto; si no, «autor en Wikimedia Commons».
      if (!/\p{L}{2}/u.test(autor) || /https?:/.test(autor)) autor = /\p{L}{2}/u.test(m('Credit')) && !/https?:/.test(m('Credit')) && m('Credit').length <= 80 ? m('Credit') : '';
      const credito = m('Credit').slice(0, 200);
      const noLibre = m('NonFree').toLowerCase() === 'true';
      const c = clasificarLicencia(licencia, {autor, credito, aceptarBySa: true});
      // Solo las cuatro familias del encargo, por su nombre exacto en Commons: «Attribution», «Copyrighted free use»,
      // «No restrictions» o la Free Art License también son libres, pero no constan como PD/CC0/CC BY/CC BY-SA: fuera.
      const cuatro = LICENCIA_OK.test(licencia);
      fuera.set(titulo.replace(/_/g, ' '), {licencia, clase: noLibre ? 'no-libre' : cuatro || !c.permitida ? c.clase : 'otra-libre',
        permitida: !noLibre && cuatro && c.permitida,
        autor, url: limpiarUrl(ii.thumburl ?? ii.url), pagina: limpiarUrl(ii.descriptionurl), ancho: ii.thumbwidth, alto: ii.thumbheight});
    }
    process.stdout.write(`\r  Commons: ${Math.min(i + 50, lista.length)}/${lista.length}`);
  }
  console.log();
  return fuera;
}

export function validar(lista) {
  const fallos = [];
  for (const p of lista) {
    if (!/^Q\d+$/.test(p.qid) || !p.nombre || !p.cargos?.length) fallos.push(`${p.qid}: incompleto`);
    if (p.retrato) {
      if (!['dominio-publico', 'cc0', 'cc-by', 'cc-by-sa'].includes(p.retrato.clase) || !LICENCIA_OK.test(p.retrato.licencia)) {
        fallos.push(`${p.qid}: licencia ${p.retrato.licencia} (${p.retrato.clase})`);
      }
      if (!/^https:\/\/upload\.wikimedia\.org\//.test(p.retrato.url)) fallos.push(`${p.qid}: url fuera de Commons`);
      if (!/^https:\/\/commons\.wikimedia\.org\//.test(p.retrato.pagina)) fallos.push(`${p.qid}: sin página de Commons`);
    }
  }
  return fallos;
}

if (process.argv.includes('--comprobar')) {
  const lista = JSON.parse(readFileSync(SALIDA, 'utf8')).personas;
  const f = validar(lista);
  console.log(f.length ? f.join('\n') : `${lista.length} líderes, ${lista.filter((p) => p.retrato).length} con retrato libre`);
  process.exit(f.length ? 1 : 0);
}

console.log('Wikidata: mandatos por Estado');
const personas = await lideres();
console.log(`Commons: licencias de ${personas.filter((p) => p.archivo).length} retratos`);
const lic = await licencias(personas.filter((p) => p.archivo).map((p) => p.archivo));
const rechazos = {};
for (const p of personas) {
  const l = p.archivo ? lic.get(p.archivo) : null;
  if (l?.permitida) {
    p.retrato = {archivo: p.archivo, url: l.url, pagina: l.pagina, licencia: l.licencia, clase: l.clase, autor: l.autor || 'autor en Wikimedia Commons'};
  } else if (p.archivo) rechazos[l?.clase ?? 'sin-datos'] = (rechazos[l?.clase ?? 'sin-datos'] ?? 0) + 1;
  delete p.archivo;
  p.cargos.sort((a, b) => (a.desde ?? a.hasta) - (b.desde ?? b.hasta));
}
// Años coherentes: ningún «desde» de quien murió o ya tiene sucesor (scripts/personajes/coherencia.mjs).
console.log(coherenciaAnios(personas).join('\n'));
personas.sort((a, b) => (a.cargos[0].desde ?? a.cargos[0].hasta) - (b.cargos[0].desde ?? b.cargos[0].hasta));
const f = validar(personas);
if (f.length) throw new Error(f.join('\n'));
// Capital de cada país del catálogo (Natural Earth, public/data/ciudades.geojson; la más poblada si hay varias): el
// ancla por defecto de la tarjeta en el editor, como capitalDe en servidor/mcp.mjs.
const limpiar = (x) => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const leerGeo = (f) => JSON.parse(readFileSync(join(RAIZ, 'public', 'data', f), 'utf8')).features;
const isoPorNombre = new Map();
for (const f of leerGeo('paises-etiquetas.geojson')) {
  for (const n of [f.properties.nombre, f.properties.nombre_en]) if (n) isoPorNombre.set(limpiar(n), f.properties.iso);
}
const capitales = {};
const pobCap = {};
for (const f of leerGeo('ciudades.geojson')) {
  const c = f.properties;
  const iso = c.capital ? isoPorNombre.get(limpiar(c.pais)) : null;
  if (!iso || (pobCap[iso] ?? -1) >= (c.pob ?? 0)) continue;
  capitales[iso] = {nombre: c.nombre, en: f.geometry.coordinates};
  pobCap[iso] = c.pob ?? 0;
}
const faltan = [...new Set(ESTADOS.map(([, iso]) => iso))].filter((iso) => !capitales[iso]);
if (faltan.length) console.log(`  sin capital en ciudades.geojson: ${faltan.join(', ')}`);
writeFileSync(SALIDA, JSON.stringify({
  capitales: Object.fromEntries([...new Set(ESTADOS.map(([, iso]) => iso))].filter((iso) => capitales[iso]).map((iso) => [iso, capitales[iso]])),
  fuente: 'Wikidata (CC0): cargos P1906/P1313 de cada Estado y mandatos P39 con P580/P582. Retratos: Wikimedia Commons, licencia comprobada archivo por archivo (dominio público, CC0, CC BY, CC BY-SA).',
  generado: new Date().toISOString().slice(0, 10), personas,
}));
console.log(`${personas.length} líderes; ${personas.filter((p) => p.retrato).length} con retrato libre; rechazados: ${JSON.stringify(rechazos)}`);
