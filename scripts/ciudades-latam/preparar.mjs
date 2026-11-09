#!/usr/bin/env node
// Ciudades de Latinoamérica y el Caribe para el catálogo (public/data/ciudades.json, pestaña Ciudades).
// Criterio (encargo del usuario, 09-11): TODAS las capitales nacionales, las de departamento / estado / provincia (división
// de primer nivel) y toda ciudad de ≥ 300 000 habitantes de los 34 países y territorios de la lista PAISES.
// Fuente: Wikidata (CC0) por SPARQL — P36 (capital) de cada país y de cada división de primer nivel (P31/P279*
// Q10864048, sin P576 «disuelta»), P1082 (población, la de fecha más reciente; censo o estimación oficial que Wikidata
// referencia) y P625 (coordenadas WGS84). Hitos: por ciudad, los 4 lugares con más artículos en Wikipedia a ≤ 3 km del
// centro de tipos reconocibles (catedral, plaza, palacio, museo, teatro, monumento, rascacielos, estadio, parque…), con
// su P625 (incertidumbre 100 m). Natural Earth 10m populated places (dominio público) para el punto de la aglomeración.
// Las ciudades que ya están en el catálogo (Bogotá, Lima, Ciudad de México…) no se tocan.
// Uso: node scripts/ciudades-latam/preparar.mjs  (caché de respuestas en .tmp/wikidata-latam/; reanuda si se corta)
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CACHE = join(RAIZ, '.tmp', 'wikidata-latam');
mkdirSync(CACHE, {recursive: true});

// ISO-3, QID de Wikidata, nombre en español y en inglés.
export const PAISES = [
  ['ARG', 'Q414', 'Argentina', 'Argentina'], ['BOL', 'Q750', 'Bolivia', 'Bolivia'], ['BRA', 'Q155', 'Brasil', 'Brazil'],
  ['CHL', 'Q298', 'Chile', 'Chile'], ['COL', 'Q739', 'Colombia', 'Colombia'], ['ECU', 'Q736', 'Ecuador', 'Ecuador'],
  ['GUY', 'Q734', 'Guyana', 'Guyana'], ['PRY', 'Q733', 'Paraguay', 'Paraguay'], ['PER', 'Q419', 'Perú', 'Peru'],
  ['SUR', 'Q730', 'Surinam', 'Suriname'], ['URY', 'Q77', 'Uruguay', 'Uruguay'], ['VEN', 'Q717', 'Venezuela', 'Venezuela'],
  ['MEX', 'Q96', 'México', 'Mexico'], ['GTM', 'Q774', 'Guatemala', 'Guatemala'], ['BLZ', 'Q242', 'Belice', 'Belize'],
  ['HND', 'Q783', 'Honduras', 'Honduras'], ['SLV', 'Q792', 'El Salvador', 'El Salvador'], ['NIC', 'Q811', 'Nicaragua', 'Nicaragua'],
  ['CRI', 'Q800', 'Costa Rica', 'Costa Rica'], ['PAN', 'Q804', 'Panamá', 'Panama'], ['CUB', 'Q241', 'Cuba', 'Cuba'],
  ['DOM', 'Q786', 'República Dominicana', 'Dominican Republic'], ['HTI', 'Q790', 'Haití', 'Haiti'], ['JAM', 'Q766', 'Jamaica', 'Jamaica'],
  ['TTO', 'Q754', 'Trinidad y Tobago', 'Trinidad and Tobago'], ['BHS', 'Q778', 'Bahamas', 'Bahamas'], ['BRB', 'Q244', 'Barbados', 'Barbados'],
  ['LCA', 'Q760', 'Santa Lucía', 'Saint Lucia'], ['VCT', 'Q757', 'San Vicente y las Granadinas', 'Saint Vincent and the Grenadines'],
  ['GRD', 'Q769', 'Granada', 'Grenada'], ['DMA', 'Q784', 'Dominica', 'Dominica'], ['ATG', 'Q781', 'Antigua y Barbuda', 'Antigua and Barbuda'],
  ['KNA', 'Q763', 'San Cristóbal y Nieves', 'Saint Kitts and Nevis'], ['PRI', 'Q1183', 'Puerto Rico', 'Puerto Rico'],
];

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const sparql = async (q, intentos = 6) => {
  const f = join(CACHE, createHash('sha1').update(q).digest('hex') + '.json');
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  for (let i = 0; i < intentos; i++) {
    const r = await fetch('https://query.wikidata.org/sparql', {method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json',
        'User-Agent': 'ElectricEye/1.0 (city catalog builder)'},
      body: 'query=' + encodeURIComponent(q)}).catch(() => null);
    if (r && !r.ok) console.log('wikidata', r.status, (await r.text()).slice(0, 300));
    if (r?.ok) {
      const d = (await r.json()).results.bindings;
      writeFileSync(f, JSON.stringify(d));
      await espera(400);
      return d;
    }
    await espera(3000 * (i + 1));
  }
  throw new Error('Wikidata no responde');
};
const v = (b, k) => b[k]?.value;
const qid = (u) => u?.split('/').pop();
const punto = (wkt) => {
  const m = /Point\(([-\d.eE]+) ([-\d.eE]+)\)/.exec(wkt ?? '');
  return m ? [+(+m[1]).toFixed(4), +(+m[2]).toFixed(4)] : null;
};

// Tipos de asentamiento (P31 directo: con P279* la consulta no cabe en el minuto de Wikidata). Sin los distritos del
// Perú: los de Lima no son ciudades.
const TIPOS_CIUDAD = ['Q515', 'Q1549591', 'Q1637706', 'Q174844', 'Q200250', 'Q902814', 'Q15284', 'Q3957', 'Q486972', 'Q7930989', 'Q5119',
  // Por país (tipos con más ciudades de ≥ 300 000 en Wikidata, consulta del 09-11; sin subprefecturas de São Paulo ni
  // alcaldías de la Ciudad de México, que son partes de una ciudad del catálogo):
  'Q13997861', 'Q5770918', 'Q3243765', // Argentina: partido, ciudad, municipio
  'Q1062710', 'Q3184121', 'Q1840161', 'Q25412763', // Bolivia, Brasil, Chile
  'Q2555896', 'Q63209072', 'Q63208468', 'Q1724017', // Colombia, Ecuador
  'Q3327920', 'Q20202352', 'Q1952852', 'Q1872284', 'Q2602693', 'Q3556889', 'Q318727', // Venezuela, México, Centroamérica
  'Q953822', 'Q3710488', 'Q558330', 'Q6005581', 'Q3685462'].map((t) => 'wd:' + t).join(' ');
const VALORES = PAISES.map((p) => `(wd:${p[1]} "${p[0]}")`).join(' ');
// Población: la de fecha más reciente (o la mayor si no hay fecha).
const POB = `OPTIONAL { ?c p:P1082 ?ps . ?ps ps:P1082 ?pob . OPTIONAL { ?ps pq:P585 ?fecha } }`;
const consultas = {
  nacional: `SELECT ?c ?iso ?coord ?es ?en ?pob ?fecha WHERE { VALUES (?pais ?iso) { ${VALORES} } ?pais wdt:P36 ?c . ?c wdt:P625 ?coord .
    OPTIONAL { ?c rdfs:label ?es FILTER(LANG(?es)="es") } OPTIONAL { ?c rdfs:label ?en FILTER(LANG(?en)="en") } ${POB} }`,
  regional: `SELECT ?c ?iso ?coord ?es ?en ?pob ?fecha ?div ?divEs WHERE { VALUES (?pais ?iso) { ${VALORES} }
    ?div wdt:P31/wdt:P279* wd:Q10864048 ; wdt:P17 ?pais ; wdt:P36 ?c . FILTER NOT EXISTS { ?div wdt:P576 [] }
    ?c wdt:P625 ?coord . OPTIONAL { ?div rdfs:label ?divEs FILTER(LANG(?divEs)="es") }
    OPTIONAL { ?c rdfs:label ?es FILTER(LANG(?es)="es") } OPTIONAL { ?c rdfs:label ?en FILTER(LANG(?en)="en") } ${POB} }`,
  // Por país (de una vez, la consulta pasa del minuto de Wikidata).
  ...Object.fromEntries(PAISES.map((p) => [`grande-${p[0]}`, `SELECT ?c ?iso ?coord ?es ?en ?pob ?fecha WHERE { VALUES (?pais ?iso) { (wd:${p[1]} "${p[0]}") }
    hint:Query hint:optimizer "None" . VALUES ?tc { ${TIPOS_CIUDAD} } ?c wdt:P31 ?tc . ?c wdt:P17 ?pais ; wdt:P1082 ?p0 . FILTER(?p0 >= 300000) ?c wdt:P625 ?coord .
    FILTER NOT EXISTS { ?c wdt:P576 [] }
    OPTIONAL { ?c rdfs:label ?es FILTER(LANG(?es)="es") } OPTIONAL { ?c rdfs:label ?en FILTER(LANG(?en)="en") } ${POB} }`])),
};
// Plan B por país: con VALUES ?tc la consulta agota a veces el minuto de Wikidata (Argentina: Rosario, Mar del Plata y La
// Matanza se quedaban fuera; Brasil, 504). Sin el filtro de tipo responde en segundos; el tipo se filtra aquí (TIPOS_SET).
const ligera = (p) => `SELECT ?c ?iso ?coord ?es ?en ?pob ?fecha ?tc WHERE { VALUES (?pais ?iso) { (wd:${p[1]} "${p[0]}") }
    ?c wdt:P17 ?pais ; wdt:P1082 ?p0 . FILTER(?p0 >= 300000) ?c wdt:P625 ?coord ; wdt:P31 ?tc . FILTER NOT EXISTS { ?c wdt:P576 [] }
    OPTIONAL { ?c rdfs:label ?es FILTER(LANG(?es)="es") } OPTIONAL { ?c rdfs:label ?en FILTER(LANG(?en)="en") } ${POB} }`;
// Argentina va directa con la ligera (la otra no ha respondido nunca).
consultas['grande-ARG'] = ligera(PAISES[0]);
const TIPOS_SET = new Set([...TIPOS_CIUDAD.matchAll(/wd:(Q\d+)/g)].map((m) => m[1]).concat('Q129676344')); // + ciudad de Buenos Aires (provincia)

const ciudades = new Map();
const divisiones = new Set(); // QID de las divisiones de primer nivel: no son ciudades
for (const [clave, q] of Object.entries(consultas)) {
  const tipo = clave.replace(/-[A-Z]{3}$/, '');
  const p = PAISES.find((x) => clave === `grande-${x[0]}`);
  // Si la consulta con tipos no está ya en caché, va directa la ligera (la otra suele agotar el minuto).
  const enCache = existsSync(join(CACHE, createHash('sha1').update(q).digest('hex') + '.json'));
  const filas = p && !enCache ? await sparql(ligera(p)) : await sparql(q);
  console.log(`${clave}: ${filas.length} filas`);
  for (const b of filas) {
    if (v(b, 'div')) divisiones.add(qid(v(b, 'div')));
    if (v(b, 'tc') && !TIPOS_SET.has(qid(v(b, 'tc')))) continue;
    const id = qid(v(b, 'c'));
    const en = punto(v(b, 'coord'));
    if (!id || !en) continue;
    const c = ciudades.get(id) ?? {qid: id, iso: v(b, 'iso'), en, es: v(b, 'es'), ing: v(b, 'en'), tipos: new Set(), pobs: [], divisiones: new Set()};
    c.tipos.add(tipo);
    if (v(b, 'divEs')) c.divisiones.add(v(b, 'divEs'));
    if (v(b, 'pob')) c.pobs.push([+v(b, 'pob'), v(b, 'fecha') ?? '']);
    ciudades.set(id, c);
  }
}
for (const d of divisiones) ciudades.delete(d);
// La población que vale: la de fecha más reciente; sin fechas, la mayor.
for (const c of ciudades.values()) {
  const fechadas = c.pobs.filter(([, f]) => f).sort((a, b) => b[1].localeCompare(a[1]));
  const [valor, fecha] = fechadas[0] ?? [...c.pobs].sort((a, b) => b[0] - a[0])[0] ?? [null, ''];
  c.pob = valor;
  c.anio = fecha ? +fecha.slice(0, 4) : null;
}
// «grande» exige ≥ 300 000 con la población vigente (la consulta acepta cualquier cifra histórica ≥ 300 000).
for (const [k, c] of ciudades) {
  if (c.tipos.size === 1 && c.tipos.has('grande') && !(c.pob >= 300000)) ciudades.delete(k);
  else if (!c.es && !c.ing) ciudades.delete(k);
}
console.log(`candidatas: ${ciudades.size}`);

// Hitos: lugares reconocibles a ≤ 3 km, por artículos de Wikipedia.
const TIPOS_HITO = ['Q2977', 'Q174782', 'Q16560', 'Q33506', 'Q24354', 'Q4989906', 'Q11303', 'Q483110', 'Q22698', 'Q163687', 'Q16970',
  'Q1497364', 'Q23413', 'Q57821', 'Q1081138', 'Q12518', 'Q44539', 'Q1137809', 'Q17350442'];
const hitosDe = async (c, radio = 3, minimo = 3) => {
  const q = `SELECT ?h ?coord ?es ?en ?n WHERE { SERVICE wikibase:around { ?h wdt:P625 ?coord . bd:serviceParam wikibase:center "Point(${c.en[0]} ${c.en[1]})"^^geo:wktLiteral . bd:serviceParam wikibase:radius "${radio}" . }
    ?h wdt:P31 ?t . VALUES ?t { ${TIPOS_HITO.map((t) => 'wd:' + t).join(' ')} } ?h wikibase:sitelinks ?n . FILTER(?n >= ${minimo})
    OPTIONAL { ?h rdfs:label ?es FILTER(LANG(?es)="es") } OPTIONAL { ?h rdfs:label ?en FILTER(LANG(?en)="en") } } ORDER BY DESC(?n) LIMIT 12`;
  const vistos = new Set();
  const out = [];
  for (const b of await sparql(q)) {
    const id = qid(v(b, 'h'));
    const en = punto(v(b, 'coord'));
    const nombre = v(b, 'es') ?? v(b, 'en');
    if (!id || !en || !nombre || vistos.has(id) || /^Q\d+$/.test(nombre)) continue;
    vistos.add(id);
    out.push({modelo: slug(nombre), nombre, nombre_en: v(b, 'en') ?? nombre, en, inc_m: 100, wikidata: id});
    if (out.length >= 4) break;
  }
  return out;
};
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Natural Earth: el punto de la aglomeración más cercano (≤ 15 km).
const ne = JSON.parse(readFileSync(join(RAIZ, 'public/data/ciudades.geojson'), 'utf8')).features;
const km = (a, b) => Math.hypot((a[0] - b[0]) * 111.32 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 110.57);
const catalogo = JSON.parse(readFileSync(join(RAIZ, 'public/data/ciudades.json'), 'utf8'));
const existentes = catalogo.ciudades.filter((c) => c.lote !== 'latam');
const paisDe = Object.fromEntries(PAISES.map((p) => [p[0], p]));
// Paleta de la ciudad 3D por clima (src/ciudad3d.ts): árido en el norte de México, la costa del Perú y el norte de
// Chile; mediterránea en Chile central; europea en el Cono Sur templado; tropical el resto.
const aspectoDe = (iso, [lon, lat]) => {
  if (iso === 'MEX' && lat > 24) return 'arido';
  if ((iso === 'PER' && lon < -76.5) || (iso === 'CHL' && lat > -30)) return 'arido';
  if (iso === 'CHL' && lat > -38) return 'mediterranea';
  if (lat < -30 || iso === 'URY') return 'europa';
  return 'tropical';
};

// Errores de Wikidata comprobados a mano (población imposible para el lugar).
const EXCLUIDAS = {Q1442359: 'Palermo (Huila): P1082 = 800 000, el censo del DANE da ~35 000',
  Q188011: 'Santo Domingo (Chile): P1082 = 1 029 110, el censo del INE da ~10 000',
  Q5196734: 'Abasto (La Plata): la cifra es la del partido entero, no la de la localidad',
  Q3112883: 'San Pedro (Buenos Aires): P1082 = 390 654, el censo del INDEC da ~65 000 en el partido'};
const nuevas = [];
const ids = new Set(existentes.map((c) => c.id));
// Capitales primero (si un municipio grande y su ciudad cabecera coinciden, queda la ciudad con su título de capital:
// «La Plata» y no «Partido de La Plata»), luego por población.
const peso = (c) => (c.tipos.has('nacional') ? 2 : c.tipos.has('regional') ? 1 : 0);
const lista = [...ciudades.values()].sort((a, b) => peso(b) - peso(a) || (b.pob ?? 0) - (a.pob ?? 0));
for (const c of lista) {
  if (EXCLUIDAS[c.qid]) continue;
  // Ya en el catálogo (por distancia o por nombre: el centro de Wikidata de Ciudad de México está a 9 km del nuestro).
  if (existentes.some((x) => km(x.centro, c.en) < 8 || ((x.nombre === c.es || x.nombre_en === c.ing) && km(x.centro, c.en) < 40))) continue;
  if (nuevas.some((x) => km(x.centro, c.en) < 3)) continue; // duplicada (municipio y ciudad)
  const [, , paisEs, paisEn] = paisDe[c.iso];
  // «Partido de Quilmes» → «Quilmes»; «Departamento Guaymallén» → «Guaymallén» (el municipio lleva el nombre de la ciudad).
  const limpio = (x) => x?.replace(/^(Partido de |Partido |Departamento de |Departamento |Municipio de |Municipio )/, '').replace(/ (Partido|Department|Municipality)$/, '');
  // Partido que se conoce por su ciudad cabecera (la ciudad cae a < 3 km y se descarta como duplicada).
  const CABECERA = {'General Pueyrredón': ['Mar del Plata', 'Mar del Plata']};
  const nombre = CABECERA[limpio(c.es)]?.[0] ?? limpio(c.es ?? c.ing);
  c.ing = CABECERA[limpio(c.es)]?.[1] ?? limpio(c.ing);
  let id = slug(nombre);
  if (ids.has(id)) id = `${id}-${c.iso.toLowerCase()}`;
  if (ids.has(id)) continue;
  ids.add(id);
  const cerca = ne.map((f) => [f, km(f.geometry.coordinates, c.en)]).filter(([, d]) => d <= 15).sort((a, b) => a[1] - b[1])[0];
  // Ciudades pequeñas: si no hay hitos con 3 artículos a 3 km, se amplía a 6 km y 1 artículo.
  let hitos = await hitosDe(c);
  if (hitos.length < 2) hitos = await hitosDe(c, 6, 1);
  const tipos = [...c.tipos];
  nuevas.push({
    id, nombre, nombre_en: c.ing ?? nombre, pais: c.iso, centro: c.en, zoom: 12.5, rumbo: 0, inclinacion: 55, hitos, rios: [], puentes: [],
    pais_nombre: paisEs, pais_nombre_en: paisEn, continente: 'América Latina', aspecto: aspectoDe(c.iso, c.en),
    encuadre3d: {centro: hitos[0]?.en ?? c.en, zoom: 15, rumbo: 0, inclinacion: 60, foco: hitos[0]?.nombre ?? null},
    poblacion: c.pob ? {valor: c.pob, ambito: 'municipio o ciudad (Wikidata P1082)', fuente: 'Wikidata P1082 (censo o estimación oficial)',
      periodo: c.anio ? `dato de ${c.anio}` : 'sin fecha en la fuente', anio: c.anio ?? 0, margen: 0.1,
      // Dudosa: sin fecha, o el punto de Natural Earth más cercano da menos de la mitad (municipio mucho mayor que la ciudad).
      incierta: !c.anio || Boolean(cerca && cerca[0].properties.pob && cerca[0].properties.pob < c.pob / 2)} : null,
    natural_earth: cerca ? {nombre: cerca[0].properties.nombre, en: cerca[0].geometry.coordinates, distancia_km: +cerca[1].toFixed(2)} : null,
    capital: tipos.includes('nacional') ? 'nacional' : tipos.includes('regional') ? 'regional' : null,
    division: [...c.divisiones][0] ?? null,
    con3d: tipos.includes('nacional') || (c.pob ?? 0) >= 1e6,
    wikidata: c.qid,
  });
  if (nuevas.length % 25 === 0) console.log(`… ${nuevas.length}`);
}
writeFileSync(join(RAIZ, 'scripts/ciudades-latam/latam.json'), JSON.stringify(nuevas, null, 1));
console.log(`nuevas: ${nuevas.length} (capitales nacionales ${nuevas.filter((c) => c.capital === 'nacional').length}, ` +
  `regionales ${nuevas.filter((c) => c.capital === 'regional').length}, con 3D ${nuevas.filter((c) => c.con3d).length})`);
