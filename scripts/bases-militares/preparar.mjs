// Prepara la capa «bases-militares» a partir de Wikidata (CC0): bases con coordenadas, país, operador y tipo declarados en el dato.
//
// Uso: node scripts/bases-militares/preparar.mjs        (descarga a data-raw/bases-militares/, escribe
//      public/data/tematicas/bases-militares.geojson y añade/actualiza su entrada en catalogo.json)
// Regla: solo entra lo que Wikidata dice (tipo = P31, país = P17, operador = P137, coordenadas = P625, sin fecha de cierre P576);
// nada se infiere. El tipo «general» es el de las bases que Wikidata describe solo como «base militar»/«instalación militar».
// La consulta SPARQL queda en la propia entrada del catálogo (campo notas) y en data-raw para repetirla.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const CRUDO = path.join(RAIZ, 'data-raw', 'bases-militares');
const SALIDA = path.join(RAIZ, 'public', 'data', 'tematicas');
fs.mkdirSync(CRUDO, {recursive: true});

// Clases de Wikidata → categoría de la capa. Lo que no está aquí no entra (gendarmerías, cuarteles históricos, radares…).
const CLASES = {
  aerea: ['Q695850', 'Q7373622', 'Q6981985', 'Q1428515', 'Q1593547', 'Q130008763', 'Q2886556', 'Q11493492', 'Q5127959', 'Q129004351',
    'Q71754457', 'Q6886923', 'Q92547605'],
  naval: ['Q1324633', 'Q331367', 'Q1745026', 'Q7619063', 'Q55624858', 'Q7374547', 'Q452020', 'Q105622437'],
  misiles: ['Q21193688'],
  terrestre: ['Q131263', 'Q88556', 'Q2886620', 'Q136644356', 'Q85881832', 'Q2604714', 'Q1321241', 'Q5034013', 'Q136558797', 'Q1536137', 'Q65121211'],
  general: ['Q245016'],
};
// Base fuera de ese árbol de clases pero declarada por Wikidata como instalación militar (con su tipo y operador): se pide por QID.
const EXTRA = {Q2935221: 'general', Q6981953: 'general', Q43881656: 'general', Q2886453: 'aerea'};
// Estados desaparecidos: un operador así (p. ej. «Fuerzas Aéreas Soviéticas») no es el de hoy y no da bandera.
const ANTIGUOS = new Set(['SUN', 'DDR', 'YUG', 'CSK', 'SCG']);
// Bases que Wikidata no da por cerradas pero lo están (o que arrastran un operador de otra época): se revisaron a mano las extranjeras
// y se quitan, para no dibujar como vivo lo que ya no lo es. Solo se QUITA; nada se añade ni se corrige a mano.
const EXCLUIR = /Stalag|Oflag|museum|Camp Century|Subic Bay|Dĩ An|Kohima Camp|Little Norway|Fürstenfeldbruck|Bitburg|Goose Bay|Geilenkirchen|Alconbury|Molesworth|Croughton|Ahlhorner|Deversoir|Ismailiyah|Habbaniya|Grostenquin|Marville|Sembach|Bluie West|Nichols Field|Emirau|Espiritu Santo|Great Ashfield|Feltwell|Hahn Air|Nouasseur|Ain M'lila|Fenty|Suffisant|Tauima|Al Khadim|Kangilinnguit|Thunder Cove/i;
// Un país declarado distinto del que contiene el punto (Natural Earth) se corrige al del mapa, salvo en estos pares, que son territorios
// disputados o soberanía especial y se deja lo que dice Wikidata.
const PARES_DISPUTADOS = new Set(['UKR>RUS', 'GBR>CYP', 'KOR>PRK', 'XKS>KOS', 'CYP>CYN', 'MUS>IOT', 'GBR>IOT', 'CHN>HKG', 'DNK>GRL']);
const MILITAR = /air force|navy|naval|army|marine|armed forces|military|defen[cs]e|aviation|luftwaffe|air defen|coast guard|air arm|garrison/i;
// Nombre en español: la etiqueta «es» de Wikidata; si no existe, solo se traduce el TIPO de instalación con estas reglas fijas y el nombre
// propio se deja tal cual (nada se inventa).
const REGLAS_TIPO = [
  [/^Royal Air Force Station (.+)$/i, 'Estación de la Real Fuerza Aérea $1'], [/^Royal Naval Air Station (.+)$/i, 'Estación aeronaval real de $1'],
  [/^(?:RAAF|PAF) Base (.+)$/i, 'Base aérea de $1'], [/^Canadian Forces Base (.+)$/i, 'Base de las Fuerzas Canadienses de $1'],
  [/^Joint Base (.+)$/i, 'Base conjunta $1'], [/^Naval Submarine Base (.+)$/i, 'Base naval de submarinos de $1'], [/^Naval Air Engineering Station (.+)$/i, 'Estación de ingeniería aeronaval de $1'],
  [/^(.+?) (?:Space Force Base)$/i, 'Base de la Fuerza Espacial $1'], [/^(.+?) Naval Station$/i, 'Estación naval de $1'], [/^(.+?) Naval Shipyard$/i, 'Astillero naval de $1'],
  [/^(.+?) Air Force Station$/i, 'Estación de la Fuerza Aérea de $1'], [/^(.+?) Barracks$/i, 'Cuartel $1'],
  [/^Naval Support Activity (.+)$/i, 'Base de apoyo naval de $1'], [/^Naval Support Facility (.+)$/i, 'Instalación de apoyo naval de $1'],
  [/^Naval Air Station (.+)$/i, 'Estación aeronaval de $1'], [/^Naval Station (.+)$/i, 'Estación naval de $1'], [/^Naval Base (.+)$/i, 'Base naval de $1'],
  [/^Marine Corps Air Station (.+)$/i, 'Estación aérea del Cuerpo de Marines de $1'], [/^Marine Corps Base (.+)$/i, 'Base del Cuerpo de Marines de $1'],
  [/^United States Fleet Activities (.+)$/i, 'Actividades de la Flota de EE. UU. en $1'],
  [/^(.+?) (?:Air Force Base|Air Base|Airbase)$/i, 'Base aérea de $1'], [/^(.+?) Air Station$/i, 'Estación aérea de $1'],
  [/^(.+?) (?:Airfield|Airfield Airport)$/i, 'Aeródromo de $1'], [/^(.+?) Airport$/i, 'Aeropuerto de $1'], [/^(.+?) Naval Base$/i, 'Base naval de $1'],
  [/^(.+?) Military Base$/i, 'Base militar de $1'], [/^(.+?) Garrison$/i, 'Guarnición de $1'], [/^(.+?) Kaserne$/i, 'Cuartel $1'],
];
const enEspanol = (es, en) => {
  if (es && es !== en) return es.charAt(0).toUpperCase() + es.slice(1);
  const n = en ?? es;
  for (const [re, plantilla] of REGLAS_TIPO) if (re.test(n)) return n.replace(re, plantilla);
  return n;
};
const MINIMO_ENLACES = 3; // páginas de Wikipedia: criterio de relevancia (las bases con 0–2 son casi todas históricas o menores)
const SPARQL = `SELECT ?b ?bEs ?bEn ?coord ?pais ?sl ?inicio ?fin
  (GROUP_CONCAT(DISTINCT STRAFTER(STR(?t), "entity/"); separator=",") AS ?tipos)
  (GROUP_CONCAT(DISTINCT STRAFTER(STR(?tc), "entity/"); separator=",") AS ?civiles)
  (GROUP_CONCAT(DISTINCT CONCAT(STRAFTER(STR(?op), "entity/"), "~", COALESCE(?opEt, ""), "~", COALESCE(?opIso, ?opIso2, "")); separator="|") AS ?ops)
WHERE {
  { ?b wdt:P31 ?t . ?t wdt:P279* wd:Q245016 . }
  UNION { VALUES ?b { ${Object.keys(EXTRA).map((q) => 'wd:' + q).join(' ')} } ?b wdt:P31 ?t . }
  ?b wdt:P625 ?coord ; wikibase:sitelinks ?sl .
  OPTIONAL { ?b wdt:P31 ?tc . VALUES ?tc { wd:Q1248784 wd:Q644371 wd:Q1353183 } }
  FILTER(?sl >= ${MINIMO_ENLACES})
  OPTIONAL { ?b wdt:P17 ?p . ?p wdt:P298 ?pais . }
  OPTIONAL { ?b wdt:P576 ?fin }
  OPTIONAL { ?b wdt:P571 ?inicio }
  OPTIONAL { ?b p:P137 ?stOp . ?stOp ps:P137 ?op . FILTER NOT EXISTS { ?stOp pq:P582 [] } FILTER NOT EXISTS { ?stOp wikibase:rank wikibase:DeprecatedRank } OPTIONAL { ?op rdfs:label ?opEt . FILTER(LANG(?opEt)="en") }
    OPTIONAL { ?op wdt:P298 ?opIso } OPTIONAL { ?op wdt:P17 ?opP . ?opP wdt:P298 ?opIso2 } }
  OPTIONAL { ?b rdfs:label ?bEn . FILTER(LANG(?bEn)="en") }
  OPTIONAL { ?b rdfs:label ?bEs . FILTER(LANG(?bEs)="es") }
} GROUP BY ?b ?bEs ?bEn ?coord ?pais ?sl ?inicio ?fin`;

const crudo = path.join(CRUDO, 'wikidata-bases.json');
if (!fs.existsSync(crudo) || fs.statSync(crudo).size < 1000) {
  fs.writeFileSync(path.join(CRUDO, 'consulta.rq'), SPARQL);
  console.log('  consultando Wikidata (query.wikidata.org)…');
  for (let i = 0; i < 3; i++) {
    try {
      execFileSync('curl', ['-sS', '-f', '-m', '240', '-H', 'Accept: application/sparql-results+json', '-A', 'ElectricEye-bases/1.0 (github.com/TimothyArcher90/Electric_Eye)',
        '-G', 'https://query.wikidata.org/sparql', '--data-urlencode', `query@${path.join(CRUDO, 'consulta.rq')}`, '-o', crudo], {stdio: 'inherit'});
      break;
    } catch (e) { if (i === 2) throw e; }
  }
}
const paisesMapa = JSON.parse(fs.readFileSync(path.join(RAIZ, 'public', 'data', 'paises-50m.geojson'), 'utf8')).features;
const enAnillo = (x, y, r) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d; } return d; };
const paisEn = (x, y) => { for (const f of paisesMapa) for (const pol of f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) if (enAnillo(x, y, pol[0]) && !pol.slice(1).some((h) => enAnillo(x, y, h))) return f.properties.iso; return null; };
const filas = JSON.parse(fs.readFileSync(crudo, 'utf8')).results.bindings;
const v = (r, k) => r[k]?.value;

const CAT_DE = new Map(Object.entries(CLASES).flatMap(([cat, qs]) => qs.map((q) => [q, cat])));
// Si una base tiene tipos de varias categorías: misiles > naval > aérea > terrestre > general (la más específica).
const ORDEN = ['misiles', 'naval', 'aerea', 'terrestre', 'general'];
const porId = new Map();
for (const r of filas) {
  const id = v(r, 'b').split('/').pop();
  const iso = v(r, 'pais');
  if (v(r, 'fin') || !iso || iso === 'SUN' || iso === 'DDR') continue; // cerradas, sin país o de estados desaparecidos
  const m = /Point\(([-\d.e]+) ([-\d.e]+)\)/.exec(v(r, 'coord'));
  if (!m) continue;
  const cats = v(r, 'tipos').split(',').map((q) => CAT_DE.get(q) ?? (EXTRA[id] && q !== 'Q0' ? EXTRA[id] : undefined)).filter(Boolean);
  const cat = EXTRA[id] && !cats.length ? EXTRA[id] : ORDEN.find((c) => cats.includes(c));
  if (!cat) continue;
  const civil = Boolean(v(r, 'civiles'));
  const ops = (v(r, 'ops') ?? '').split('|').filter(Boolean).map((s) => s.split('~')).map(([q, et, i]) => ({q, et, iso: i}));
  const f = {id, nombre: enEspanol(v(r, 'bEs'), v(r, 'bEn')), en: v(r, 'bEn'), lon: +(+m[1]).toFixed(4), lat: +(+m[2]).toFixed(4), pais: iso, cat,
    civil, sl: +v(r, 'sl'), okinawa: v(r, 'tipos').includes('Q85881832'), desde: v(r, 'inicio') ? +v(r, 'inicio').slice(0, 4) : undefined, ops};
  // Aeropuerto civil (Wikidata también lo tipa como aeropuerto): solo entra si un operador declarado es militar (p. ej. «Russian Naval Aviation»).
  if (f.civil && !f.ops.some((o) => MILITAR.test(o.et ?? ''))) continue;
  if (!f.nombre || /^Q\d+$/.test(f.nombre) || EXCLUIR.test(`${f.nombre} ${f.en}`)) continue;
  const mapa = paisEn(f.lon, f.lat);
  if (mapa && mapa !== f.pais && !PARES_DISPUTADOS.has(`${f.pais}>${mapa}`)) f.pais = mapa;
  const previo = porId.get(id);
  if (!previo || (previo.pais === 'SUN')) porId.set(id, f);
}
// Dos entradas con el mismo nombre y casi el mismo punto (duplicados de Wikidata): se queda la de más enlaces.
const lista = [...porId.values()].sort((a, b) => b.sl - a.sl);
const final = [];
for (const f of lista) {
  // Una base de otro país con pocas páginas es casi siempre un campo de la Segunda Guerra Mundial o un puesto ya cerrado: fuera, salvo las
  // instalaciones de Okinawa (Q85881832).
  const ops = [...new Set(f.ops.map((o) => o.iso).filter((i) => i && !ANTIGUOS.has(i)))];
  if (ops.length && !ops.includes(f.pais) && f.sl < 7 && !f.okinawa) continue;
  const dup = final.find((g) => Math.abs(g.lon - f.lon) < 0.08 && Math.abs(g.lat - f.lat) < 0.08 && (g.nombre === f.nombre || g.en === f.en));
  if (!dup) final.push(f);
}
const feats = final.map((f) => {
  const isos = [...new Set(f.ops.map((o) => o.iso).filter((i) => i && !ANTIGUOS.has(i)))];
  // Bandera: el país del operador según Wikidata; si hay varios, el primero distinto del anfitrión (presencia extranjera), si no el primero.
  const operador = isos.find((i) => i !== f.pais) ?? isos[0];
  const importancia = f.sl >= 30 ? 5 : f.sl >= 18 ? 4 : f.sl >= 10 ? 3 : f.sl >= 6 ? 2 : 1;
  const p = {nombre: f.nombre, categoria: f.cat, pais: f.pais, importancia, enlaces: f.sl, wikidata: f.id,
    url: `https://www.wikidata.org/wiki/${f.id}`};
  if (operador) p.operador = operador;
  if (isos.length) p.operadores = isos.join(', ');
  const nombresOp = [...new Set(f.ops.filter((o) => !o.iso || !ANTIGUOS.has(o.iso)).map((o) => o.et).filter(Boolean))];
  if (nombresOp.length) p.operador_nombre = nombresOp.join(', ');
  if (operador && operador !== f.pais) p.extranjera = 1;
  if (f.desde && f.desde > 1700) p.desde = f.desde;
  return {type: 'Feature', geometry: {type: 'Point', coordinates: [f.lon, f.lat]}, properties: p};
});
fs.writeFileSync(path.join(SALIDA, 'bases-militares.geojson'), JSON.stringify({type: 'FeatureCollection', features: feats}));
const n = (c) => feats.filter((f) => f.properties.categoria === c).length;
const conOp = feats.filter((f) => f.properties.operador).length;
const ext = feats.filter((f) => f.properties.extranjera).length;
console.log(`${feats.length} bases · aérea ${n('aerea')} · naval ${n('naval')} · misiles ${n('misiles')} · terrestre ${n('terrestre')} · general ${n('general')} · con operador ${conOp} · extranjeras ${ext}`);

const entrada = {
  id: 'bases-militares', nombre: 'Bases militares', grupo: 'defensa', tipo: 'puntos', archivo: 'data/tematicas/bases-militares.geojson',
  campos: {valor: 'importancia', nombre: 'nombre', categoria: 'categoria'},
  fuente: 'Wikidata (consulta SPARQL de bases militares con coordenadas, país y operador; scripts/bases-militares/preparar.mjs)',
  licencia: 'CC0 (Wikidata)', url: 'https://www.wikidata.org/wiki/Q245016',
  notas: `${feats.length} bases con ≥ ${MINIMO_ENLACES} páginas de Wikipedia, sin fecha de cierre. categoria: aerea | naval | misiles | terrestre | general (Wikidata solo dice «base militar»). ` +
    'Propiedades: nombre, pais (ISO-3 donde está), operador (ISO-3 del país que la opera, SOLO si Wikidata declara P137; con varios, el primero distinto del anfitrión), operadores, ' +
    'operador_nombre, extranjera (1 si el operador no es el país donde está), desde (año de inicio si consta), enlaces, wikidata (QID) y url (ficha de Wikidata, que cita sus fuentes). ' +
    `INCERTIDUMBRE: es una selección por relevancia, NO un censo; ${feats.length - conOp} bases no traen operador en Wikidata y van sin bandera; las coordenadas son las de Wikidata ` +
    '(centro aproximado de la instalación, a veces de un cuartel o una pista); el estado «en servicio» solo significa que Wikidata no la da por cerrada. ' +
    'Crédito: «Bases militares: Wikidata (CC0)».',
};
const rutaCat = path.join(SALIDA, 'catalogo.json');
const cat = JSON.parse(fs.readFileSync(rutaCat, 'utf8'));
const i = cat.findIndex((c) => c.id === entrada.id);
if (i >= 0) cat[i] = entrada;
else {
  const j = cat.findIndex((c) => c.id === 'disputados');
  cat.splice(j >= 0 ? j : cat.length, 0, entrada);
}
fs.writeFileSync(rutaCat, JSON.stringify(cat, null, 2) + '\n');
console.log('catálogo actualizado:', cat.length, 'capas');
