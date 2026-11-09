// Genera public/data/ciudades.json a partir de datos.mjs y lo contrasta con Natural Earth (ciudades.geojson):
//   · el centro de cada ciudad frente al punto de Natural Earth de la misma ciudad (aviso si > 8 km);
//   · la población (POP_MAX de Natural Earth, aglomeración urbana);
//   · cada hito y puente a menos de 45 km del centro (un signo cambiado o lat/lon al revés salta aquí);
//   · claves de modelo únicas por ciudad e ids únicos;
//   · cada hito frente al registro de monumentos 3D (src/hitos-registro.ts, HITOS + ALIAS): si su clave está allí, el hito
//     lleva `clave3d` y se compara su punto con el del registro (aviso si se separan más que su incertidumbre).
// Corrige las coordenadas con datos verificables (scripts/ciudades-2d/referencias/: OSM y Wikidata en WGS84, extraídos
// de github.com/bendyline/molen a un commit fijo): cada hito enlazado en correspondencias.mjs se contrasta con su
// referencia (contrastar.mjs) y, en China continental, se detecta el patrón GCJ-02 y se convierte con la inversa
// iterativa (gcj02.mjs). Lo mismo para el registro 3D: el resultado va a src/hitos-precision.ts (generado), que
// hitos-registro.ts aplica al cargar. Todo queda en docs/diagnosticos/coordenadas-ciudades.md (punto, antes, después,
// distancia, fuente y evidencia).
// Y calcula el encuadre 3D de cada ciudad (`encuadre3d`, para la opción ciudad3d: zoom 15, inclinación 60°).
// Uso: node scripts/ciudades-2d/generar-catalogo.mjs [--tabla]
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {CIUDADES as CIUDADES_A_MANO} from './datos.mjs';
import {ciudadesMundo, PAISES_MUNDO} from './mundo.mjs';
import {CORRESPONDENCIAS} from './referencias/correspondencias.mjs';
import {contrastar, puntoReferencia} from './referencias/contrastar.mjs';
import {metros} from './gcj02.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ne = JSON.parse(readFileSync(join(RAIZ, 'public/data/ciudades.geojson'), 'utf8')).features;
// Las ~100 hechas a mano (datos.mjs) y las de Asia, África y Europa sacadas de Natural Earth (mundo.mjs: capitales y
// ≥ 1 millón con ficha completa; 300 000–999 999 solo con plano 2D).
const MUNDO = ciudadesMundo(join(RAIZ, 'public/data/ciudades.geojson'), CIUDADES_A_MANO);
const CIUDADES = [...CIUDADES_A_MANO, ...MUNDO.ciudades];
const REF = JSON.parse(readFileSync(join(RAIZ, 'scripts/ciudades-2d/referencias/wgs84.json'), 'utf8'));
const limpiar = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
const km = (a, b) => {
  const r = Math.PI / 180;
  const x = (b[0] - a[0]) * r * Math.cos(((a[1] + b[1]) / 2) * r);
  const y = (b[1] - a[1]) * r;
  return Math.hypot(x, y) * 6371;
};
// Nombres de Natural Earth que no coinciden con nombre_en.
const ALIAS = {'kyiv': 'kiev', 'bengaluru': 'bangalore', 'washington d c': 'washington d c', 'kuwait city': 'kuwait',
  'ho chi minh city': 'ho chi minh city', 'brasilia': 'brasilia', 'guangzhou': 'guangzhou'};

// Registro de monumentos 3D: claves con su ciudad, [lon, lat] y radio, y los alias (se lee el código fuente: es TypeScript).
const fuenteHitos = readFileSync(join(RAIZ, 'src/hitos-registro.ts'), 'utf8');
const REGISTRO = new Map([...fuenteHitos.matchAll(/^  '?([a-z0-9-]+)'?: \{nombre: '([^']*)', ciudad: '([^']*)', en: \[(-?[\d.]+), (-?[\d.]+)\][^}]*?radio: ([\d.]+)/gms)]
  .map((m) => [m[1], {nombre: m[2], ciudad: m[3], en: [+m[4], +m[5]], radio: +m[6]}]));
const bloqueAlias = /const ALIAS[^{]*\{([\s\S]*?)\n\};/.exec(fuenteHitos)?.[1] ?? '';
const ALIAS_3D = Object.fromEntries([...bloqueAlias.matchAll(/'?([a-z0-9-]+)'?: '([a-z0-9-]+)'/g)].map((m) => [m[1], m[2]]));
const clave3d = (k) => (REGISTRO.has(k) ? k : REGISTRO.has(ALIAS_3D[k]) ? ALIAS_3D[k] : null);
if (REGISTRO.size < 20) throw new Error(`Solo leí ${REGISTRO.size} monumentos de src/hitos-registro.ts: ¿ha cambiado su formato?`);

// ── Contraste con la referencia WGS84 ───────────────────────────────────────────────
// Incertidumbre de partida del registro 3D: sus notas dicen ±10–50 m; se toma 100 m (lo que se espera de un dato de
// memoria bien conocido). En China continental, sin verificar, 800 m (posible GCJ-02).
const INC_REGISTRO = 100;
const INC_CHINA = 800;
const PAIS_CIUDAD = new Map(CIUDADES.map((c) => [c.nombre, c.pais]));
const contrastes = []; // filas del informe
const contrastarClave = (clave, en, inc, china) => {
  const q = CORRESPONDENCIAS[clave];
  if (!q) return null;
  const el = REF.elementos[q];
  const ref = el && puntoReferencia(el);
  if (!ref) throw new Error(`${clave}: ${q} sin coordenadas en referencias/wgs84.json (¿falta ejecutar extraer.mjs?)`);
  const r = {...contrastar(en, inc, ref, {china}), clave, q, titulo: el.titulo};
  contrastes.push(r);
  return r;
};
// Registro 3D: corrección y precisión de cada monumento (src/hitos-precision.ts).
const PRECISION = {};
for (const [k, h] of REGISTRO) {
  const china = PAIS_CIUDAD.get(h.ciudad) === 'CHN';
  const r = contrastarClave(`registro:${k}`, h.en, INC_REGISTRO, china);
  if (r) {
    PRECISION[k] = {inc_m: r.inc_m, estado: r.estado, fuente: `${r.fuente} (${r.q})`,
      ...(r.en !== h.en ? {en: r.en, antes: h.en, movido_m: Math.round(metros(h.en, r.en))} : {})};
    h.en = r.en;
  } else PRECISION[k] = {inc_m: china ? INC_CHINA : INC_REGISTRO, estado: 'sin-verificar'};
}
// Verificados a mano contra OSM (Nominatim, WGS84) sin pasar por la extracción de Wikidata (referencias/wgs84.json es una copia fija):
// los cuatro monumentos de src/monumentos-mas-faltan.ts; su punto ya es el de OSM, así que solo se anota la fuente y la incertidumbre.
const VERIFICADO_OSM = {
  'monumento-rizal': {inc_m: 25, fuente: 'OSM relation/18787903 (Q7339077), Nominatim'},
  'hotel-corinthia-jartum': {inc_m: 35, fuente: 'OSM node/6010786251, Nominatim'},
  'renacimiento-africano': {inc_m: 25, fuente: 'OSM way/164457299 (Q470763), Nominatim'},
  'teatro-nacional-lagos': {inc_m: 20, fuente: 'OSM way/217574079, Nominatim'},
  'freedom-tower': {inc_m: 20, fuente: 'OSM way/290629021 (Q1453542), Nominatim'},
  // Corregidos en f8c7d79 con el contorno de OSM (nota de cada uno en src/hitos-registro.ts).
  'torre-canton': {inc_m: 10, fuente: 'OSM way/584204634, OpenFreeMap'},
  'torre-grulla-amarilla': {inc_m: 10, fuente: 'OSM way/81641900, OpenFreeMap'},
  'torre-limete': {inc_m: 15, fuente: 'OSM way/57890331, OpenFreeMap'},
  'torres-parque-central': {inc_m: 20, fuente: 'OSM way/601178803 y way/601165340 (punto medio), OpenFreeMap'},
};
for (const [k, v] of Object.entries(VERIFICADO_OSM)) if (PRECISION[k]) PRECISION[k] = {...v, estado: 'confirmado'};
// Nombres de OSM de cada hito enlazado (los usa el auto-ajuste en tiempo de ejecución para reconocerlo en las teselas).
const NOMBRES_OSM = {};
for (const [clave, q] of Object.entries(CORRESPONDENCIAS)) {
  const el = REF.elementos[q];
  const k = clave.split(':')[1];
  const ns = new Set(NOMBRES_OSM[k] ?? []);
  if (el?.titulo) ns.add(el.titulo);
  for (const o of el?.osm ?? []) for (const [t, v] of Object.entries(o.nombres)) for (const n of String(v).split(';')) if (n.trim() && t !== 'official_name') ns.add(n.trim());
  NOMBRES_OSM[k] = [...ns].sort();
}

// País (nombre en español), continente para la galería de ciudades (src/galeria-ciudades.ts) y aspecto de la ciudad 3D
// (paleta de fachadas, tejados y arbolado de src/ciudad3d.ts): paris (caliza y zinc), europa (piedra, ladrillo y pizarra),
// mediterranea (estuco claro y teja), norteamerica (ladrillo, hormigón y vidrio), asia (hormigón blanco y vidrio),
// arido (adobe, arenisca y encalado) y tropical (estuco de colores y chapa).
const PAISES = {
  JPN: ['Japón', 'Asia', 'asia'], KOR: ['Corea del Sur', 'Asia', 'asia'], PRK: ['Corea del Norte', 'Asia', 'asia'],
  CHN: ['China', 'Asia', 'asia'], HKG: ['Hong Kong (China)', 'Asia', 'asia'], TWN: ['Taiwán', 'Asia', 'asia'],
  SGP: ['Singapur', 'Asia', 'asia'], IDN: ['Indonesia', 'Asia', 'tropical'], THA: ['Tailandia', 'Asia', 'tropical'],
  PHL: ['Filipinas', 'Asia', 'tropical'], MYS: ['Malasia', 'Asia', 'asia'], VNM: ['Vietnam', 'Asia', 'tropical'],
  IND: ['India', 'Asia', 'tropical'], PAK: ['Pakistán', 'Asia', 'arido'], BGD: ['Bangladés', 'Asia', 'tropical'],
  AFG: ['Afganistán', 'Asia', 'arido'], UZB: ['Uzbekistán', 'Asia', 'arido'], AZE: ['Azerbaiyán', 'Asia', 'arido'],
  IRN: ['Irán', 'Oriente Medio', 'arido'], IRQ: ['Irak', 'Oriente Medio', 'arido'], SAU: ['Arabia Saudí', 'Oriente Medio', 'arido'],
  ARE: ['Emiratos Árabes Unidos', 'Oriente Medio', 'arido'], QAT: ['Catar', 'Oriente Medio', 'arido'], KWT: ['Kuwait', 'Oriente Medio', 'arido'],
  ISR: ['Israel', 'Oriente Medio', 'mediterranea'], LBN: ['Líbano', 'Oriente Medio', 'mediterranea'], SYR: ['Siria', 'Oriente Medio', 'arido'],
  JOR: ['Jordania', 'Oriente Medio', 'arido'], TUR: ['Turquía', 'Oriente Medio', 'mediterranea'],
  RUS: ['Rusia', 'Europa', 'europa'], UKR: ['Ucrania', 'Europa', 'europa'], BLR: ['Bielorrusia', 'Europa', 'europa'],
  POL: ['Polonia', 'Europa', 'europa'], DEU: ['Alemania', 'Europa', 'europa'], CZE: ['Chequia', 'Europa', 'europa'],
  AUT: ['Austria', 'Europa', 'europa'], HUN: ['Hungría', 'Europa', 'europa'], ROU: ['Rumanía', 'Europa', 'europa'],
  SRB: ['Serbia', 'Europa', 'europa'], GRC: ['Grecia', 'Europa', 'mediterranea'], ITA: ['Italia', 'Europa', 'mediterranea'],
  FRA: ['Francia', 'Europa', 'europa'], GBR: ['Reino Unido', 'Europa', 'europa'], IRL: ['Irlanda', 'Europa', 'europa'],
  NLD: ['Países Bajos', 'Europa', 'europa'], BEL: ['Bélgica', 'Europa', 'europa'], CHE: ['Suiza', 'Europa', 'europa'],
  ESP: ['España', 'Europa', 'mediterranea'], PRT: ['Portugal', 'Europa', 'mediterranea'], SWE: ['Suecia', 'Europa', 'europa'],
  DNK: ['Dinamarca', 'Europa', 'europa'], FIN: ['Finlandia', 'Europa', 'europa'],
  EGY: ['Egipto', 'África', 'arido'], NGA: ['Nigeria', 'África', 'tropical'], COD: ['R. D. del Congo', 'África', 'tropical'],
  ZAF: ['Sudáfrica', 'África', 'norteamerica'], KEN: ['Kenia', 'África', 'tropical'], ETH: ['Etiopía', 'África', 'tropical'],
  MAR: ['Marruecos', 'África', 'arido'], DZA: ['Argelia', 'África', 'mediterranea'], SDN: ['Sudán', 'África', 'arido'],
  SEN: ['Senegal', 'África', 'tropical'],
  USA: ['Estados Unidos', 'América del Norte', 'norteamerica'], CAN: ['Canadá', 'América del Norte', 'norteamerica'],
  MEX: ['México', 'América Latina', 'tropical'], CUB: ['Cuba', 'América Latina', 'tropical'], COL: ['Colombia', 'América Latina', 'tropical'],
  PER: ['Perú', 'América Latina', 'tropical'], VEN: ['Venezuela', 'América Latina', 'tropical'], CHL: ['Chile', 'América Latina', 'mediterranea'],
  ARG: ['Argentina', 'América Latina', 'mediterranea'], BRA: ['Brasil', 'América Latina', 'tropical'],
  AUS: ['Australia', 'Oceanía', 'norteamerica'], NZL: ['Nueva Zelanda', 'Oceanía', 'norteamerica'],
};
// Ciudades con aspecto propio (más reconocible que el de su país).
const ASPECTO_CIUDAD = {paris: 'paris'};

const errores = [];
const avisos = [];
const filas = [];
const ids = new Set();
const salida = CIUDADES.map((c0) => {
  let c = c0;
  if (ids.has(c.id)) errores.push(`id repetido: ${c.id}`);
  ids.add(c.id);
  const clave = ALIAS[limpiar(c.nombre_en)] ?? limpiar(c.nombre_en);
  // Primero por nombre (el más poblado si hay varios homónimos), si no el más poblado a menos de 30 km.
  const porNombre = ne.filter((f) => [f.properties.nombre_en, f.properties.nombre, f.properties.nombre_local].some((n) => limpiar(n) === clave))
    .filter((f) => km(f.geometry.coordinates, c.centro) < 60)
    .sort((a, b) => b.properties.pob - a.properties.pob);
  const cerca = ne.filter((f) => km(f.geometry.coordinates, c.centro) < 30).sort((a, b) => b.properties.pob - a.properties.pob);
  const f = c.origen ? ne.find((g) => g.geometry.coordinates[0] === c.origen.en[0] && g.geometry.coordinates[1] === c.origen.en[1] && g.properties.nombre_en === c.origen.nombre) : porNombre[0] ?? cerca[0];
  const d = f ? km(f.geometry.coordinates, c.centro) : null;
  if (!f) avisos.push(`${c.nombre}: sin punto de Natural Earth a menos de 30 km`);
  else if (d > 8) avisos.push(`${c.nombre}: centro a ${d.toFixed(1)} km del punto de Natural Earth (${f.properties.nombre_en})`);
  const modelos = new Set();
  for (const h of c.hitos) {
    if (modelos.has(h.modelo)) errores.push(`${c.nombre}: modelo repetido ${h.modelo}`);
    modelos.add(h.modelo);
    const dh = km(h.en, c.centro);
    if (dh > 45) errores.push(`${c.nombre}: hito ${h.nombre} a ${dh.toFixed(0)} km del centro`);
  }
  for (const p of [...c.puentes, ...c.rios]) {
    const dp = km(p.en, c.centro);
    if (dp > 45) errores.push(`${c.nombre}: ${p.nombre} a ${dp.toFixed(0)} km del centro`);
  }
  if (!c.origen && (c.hitos.length < 3 || c.hitos.length > 6)) errores.push(`${c.nombre}: ${c.hitos.length} hitos (3–6)`);
  filas.push([c.nombre, c.pais, f?.properties.nombre_en ?? '—', d == null ? '—' : d.toFixed(1), f?.properties.pob ?? '—', c.hitos.length]);
  // Contraste con la referencia WGS84 (OSM/Wikidata) de los hitos enlazados; en China continental, detección de GCJ-02.
  // Muchas coordenadas publicadas de China (mapas chinos, Google en China) van en GCJ-02, desplazadas unos 300–700 m de
  // WGS84/OpenStreetMap: los hitos sin referencia se quedan como están pero con 800 m de incertidumbre, y la ciudad lleva
  // un aviso (en el PC del usuario el auto-ajuste, src/hitos-ajuste.ts, los busca en las teselas de OSM).
  const gcj = c.pais === 'CHN';
  c = {...c, hitos: c.hitos.map((h) => {
    const r = contrastarClave(`${c.id}:${h.modelo}`, h.en, h.inc_m, gcj);
    if (r) return {...h, en: r.en, inc_m: r.inc_m, verificacion: {estado: r.estado, fuente: `${r.fuente} (${r.q})`, distancia_m: r.d_despues}};
    return gcj ? {...h, inc_m: Math.max(h.inc_m, INC_CHINA)} : h;
  })};
  if (gcj) {
    const v = c.hitos.filter((h) => h.verificacion && h.verificacion.estado !== 'referencia-dudosa');
    const conv = v.filter((h) => h.verificacion.estado === 'gcj02').length;
    c = {...c, aviso_coordenadas: `China continental: ${v.length} de ${c.hitos.length} hitos contrastados con OSM/Wikidata (WGS84)` +
      (conv ? `, ${conv} convertidos de GCJ-02` : '') + (v.length < c.hitos.length ? '; el resto, de memoria y posiblemente en ' +
      'GCJ-02 (300–700 m de OSM): incertidumbre 800 m. Con teselas reales se ajustan solos a OSM (src/hitos-ajuste.ts).' : '.'),
    puentes: c.puentes.map((b) => ({...b, inc_m: Math.max(b.inc_m ?? 80, INC_CHINA)}))};
  }
  // Hitos con sitio en el registro 3D (los pinta hitos3d.ts cuando hay modelo) y su acuerdo con el catálogo.
  const hitos = c.hitos.map((h) => {
    const k = clave3d(h.modelo);
    if (!k) return h;
    const dm = km(h.en, REGISTRO.get(k).en) * 1000;
    // Un alias que lleva a un monumento de otra ciudad (p. ej. cristo-rei → cristo-redentor) no es el mismo hito.
    if (dm > 5000) {
      avisos.push(`${c.nombre}: ${h.nombre} → ${k} del registro 3D está a ${(dm / 1000).toFixed(0)} km: no se enlaza`);
      return h;
    }
    if (dm > Math.max(h.inc_m, REGISTRO.get(k).radio)) avisos.push(`${c.nombre}: ${h.nombre} a ${dm.toFixed(0)} m del punto de src/hitos-registro.ts`);
    return {...h, clave3d: k};
  });
  // Encuadre 3D: a escala de calle (zoom 15) sobre el primer hito con modelo 3D si está a menos de 4 km del centro (el
  // monumento que identifica la ciudad); si no, sobre el centro. Inclinación 60° (el rango de la ciudad 3D, 55–65°).
  const foco = hitos.find((h) => h.clave3d && km(h.en, c.centro) < 4);
  const encuadre3d = {centro: foco ? foco.en : c.centro, zoom: 15, rumbo: c.rumbo, inclinacion: 60, foco: foco?.nombre ?? null};
  const mundo = c.origen ? PAISES_MUNDO[c.origen.pais] : null;
  const pais = mundo ? [mundo[1], c.continente_forzado, mundo[4]] : PAISES[c.pais];
  if (!pais) errores.push(`${c.nombre}: país ${c.pais} sin nombre ni continente en PAISES`);
  const {continente_forzado: _cf, origen: _o, ...resto} = c;
  return {
    ...resto,
    nivel: c.nivel ?? 'completa',
    ...(c.origen ? {origen: 'natural-earth'} : {}),
    pais_nombre: pais?.[0] ?? c.pais,
    ...(mundo ? {pais_nombre_en: mundo[2]} : {}),
    continente: pais?.[1] ?? 'Otros',
    aspecto: ASPECTO_CIUDAD[c.id] ?? pais?.[2] ?? 'europa',
    hitos,
    encuadre3d,
    poblacion: f ? {valor: f.properties.pob, ambito: 'aglomeración urbana', fuente: 'Natural Earth 10m populated places (POP_MAX)',
      // Natural Earth no publica el año de cada cifra (estimaciones de la ONU de hacia 2010–2015): ~2015 y ±25 %, el
      // orden de lo que cambia la cifra según dónde se ponga el límite de la aglomeración.
      periodo: 'estimación de hacia 2010–2015', anio: 2015, margen: 0.25, incierta: true} : null,
    natural_earth: f ? {nombre: f.properties.nombre_en, en: f.geometry.coordinates, distancia_km: +d.toFixed(2)} : null,
  };
});

const doc = {
  version: 1,
  descripcion: 'Catálogo de ciudades de Electric Eye: encuadre recomendado, hitos con clave de modelo 3D, ríos y puentes.',
  coordenadas: '[lon, lat] WGS84',
  fuentes: {
    coordenadas: 'Valores de referencia de memoria; los hitos con `verificacion` se contrastaron con OpenStreetMap (Overpass, ' +
      '2026-09-27, © OpenStreetMap contributors, ODbL) y Wikidata P625 (CC0), extraídos de github.com/bendyline/molen (ver ' +
      'scripts/ciudades-2d/referencias/ y docs/diagnosticos/coordenadas-ciudades.md). inc_m = incertidumbre estimada en metros.',
    poblacion: 'Natural Earth 10m populated places, POP_MAX (aglomeración urbana; estimaciones de la ONU de hacia 2010–2015). ' +
      'anio = año aproximado; margen = ±25 % (depende del límite de la aglomeración).',
    mundo: 'Ciudades con origen «natural-earth» (Asia, África, Europa, Oriente Medio, EE. UU., Canadá y Oceanía, 09-11): centro, nombres y población de Natural Earth ' +
      '10m populated places v5 (dominio público; POP_MAX = estimación de la ONU, World Urbanization Prospects, de hacia 2010–2015). ' +
      'nivel «completa» = capital nacional o ≥ 1 000 000 hab. (plano 2D, 3D y 3D de noche); nivel «plano» = 300 000–999 999 hab. ' +
      '(plano 2D y rótulo a escala urbana; 3D propio en una segunda fase). Sin monumentos: se añadirán con fuente. Ver scripts/ciudades-2d/mundo.mjs.',
    centro: 'Elegido para encuadrar el centro reconocible de la ciudad; distancia al punto de Natural Earth en natural_earth.distancia_km.',
  },
  ciudades: salida,
};
writeFileSync(join(RAIZ, 'public/data/ciudades.json'), JSON.stringify(doc, null, 1) + '\n');
// Y el lote de Latinoamérica (scripts/ciudades-latam/): no se pierde al regenerar las 100.
await import('../ciudades-latam/integrar.mjs');
escribirPrecision();
escribirInforme();

const hitos = salida.reduce((s, c) => s + c.hitos.length, 0);
console.log(`ciudades: ${salida.length} · hitos: ${hitos} · puentes: ${salida.reduce((s, c) => s + c.puentes.length, 0)} · ríos: ${salida.reduce((s, c) => s + c.rios.length, 0)}`);
console.log(`hitos con inc ≤ 60 m: ${salida.flatMap((c) => c.hitos).filter((h) => h.inc_m <= 60).length}; 61–200 m: ${salida.flatMap((c) => c.hitos).filter((h) => h.inc_m > 60 && h.inc_m <= 200).length}; > 200 m: ${salida.flatMap((c) => c.hitos).filter((h) => h.inc_m > 200).length}`);
const dist = salida.filter((c) => c.natural_earth).map((c) => c.natural_earth.distancia_km).sort((a, b) => a - b);
console.log(`hitos con clave del registro 3D (src/hitos-registro.ts): ${salida.flatMap((c) => c.hitos).filter((h) => h.clave3d).length} ` +
  `en ${salida.filter((c) => c.hitos.some((h) => h.clave3d)).length} ciudades; encuadre 3D sobre un monumento: ${salida.filter((c) => c.encuadre3d.foco).length}`);
console.log(`distancia centro↔Natural Earth: mediana ${dist[dist.length >> 1]} km, máx ${dist.at(-1)} km`);
console.log(`mundo (Natural Earth): ${MUNDO.ciudades.length} nuevas · completas ${MUNDO.ciudades.filter((c) => c.nivel === 'completa').length} · solo plano ${MUNDO.ciudades.filter((c) => c.nivel === 'plano').length} · descartadas por cercanía ${MUNDO.descartes.length}`);
if (process.argv.includes('--descartes')) for (const d of MUNDO.descartes) console.log('DESCARTE ' + d);
if (process.argv.includes('--tabla')) for (const f of filas) console.log(f.join(' | '));
for (const a of avisos) console.log('AVISO ' + a);
for (const e of errores) console.log('ERROR ' + e);
if (errores.length) process.exit(1);

// ── Salidas del contraste ───────────────────────────────────────────────────────────
function escribirPrecision() {
  const lineas = Object.entries(PRECISION).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `  '${k}': ${JSON.stringify(v)},`);
  const nombres = Object.entries(NOMBRES_OSM).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `  '${k}': ${JSON.stringify(v)},`);
  writeFileSync(join(RAIZ, 'src/hitos-precision.ts'), `// GENERADO por scripts/ciudades-2d/generar-catalogo.mjs: no editar a mano.
// Precisión y corrección de cada monumento del registro 3D (src/hitos-registro.ts) tras contrastarlo con OpenStreetMap
// y Wikidata (WGS84; scripts/ciudades-2d/referencias/, extraído de github.com/bendyline/molen@${REF.fuente.split('@')[1].split(':')[0]}).
// inc_m: incertidumbre del punto en metros (la usa el auto-ajuste, src/hitos-ajuste.ts, para su radio de búsqueda).
// en/antes/movido_m: punto corregido, el de memoria y cuánto se movió. Informe: docs/diagnosticos/coordenadas-ciudades.md.
export type PrecisionHito = {inc_m: number; estado: 'confirmado' | 'gcj02' | 'sustituido' | 'referencia-dudosa' | 'sin-verificar';
  fuente?: string; en?: [number, number]; antes?: [number, number]; movido_m?: number};

export const PRECISION_REGISTRO: Record<string, PrecisionHito> = {
${lineas.join('\n')}
};

/** Nombres con que OSM y Wikidata llaman a cada hito (por clave de modelo o del registro), en todos los idiomas que traen. */
export const NOMBRES_OSM: Record<string, string[]> = {
${nombres.join('\n')}
};
`);
}

function escribirInforme() {
  const f = (p) => `${p[0].toFixed(6)}, ${p[1].toFixed(6)}`;
  const cuenta = (e) => contrastes.filter((r) => r.estado === e).length;
  const movidos = contrastes.filter((r) => r.estado === 'gcj02' || r.estado === 'sustituido');
  const fila = (r) => `| \`${r.clave}\` | ${r.estado} | ${f(r.antes)} | ${f(r.en)} | ${Math.round(metros(r.antes, r.en))} | ` +
    `${r.d_antes} → ${r.d_despues} | ${r.inc_antes} → ${r.inc_m} | ${r.fuente} · ${r.q} «${r.titulo}» | ${r.evidencia} |`;
  const cab = '| Punto | Estado | Antes [lon, lat] | Después [lon, lat] | Movido (m) | Dist. a la referencia (m) | inc_m | Fuente | Evidencia |\n' +
    '|---|---|---|---|---:|---|---|---|---|';
  const chinaSin = salida.filter((c) => c.pais === 'CHN').flatMap((c) => c.hitos.filter((h) => !h.verificacion)
    .map((h) => `\`${c.id}:${h.modelo}\` (${h.nombre})`));
  const md = `# Coordenadas de ciudades y monumentos: contraste con fuentes WGS84

Generado por \`node scripts/ciudades-2d/generar-catalogo.mjs\`: no editar a mano.

## Fuentes

- **OpenStreetMap** (WGS84): respuesta de Overpass del 2026-09-27 con los elementos etiquetados \`wikidata=Q…\`,
  © OpenStreetMap contributors, ODbL-1.0. Archivo \`content/earth/structures/evidence/osm-features.json\` del repositorio
  [bendyline/molen](https://github.com/bendyline/molen/tree/${REF.fuente.split('@')[1].split(':')[0]}) (commit fijo).
- **Wikidata P625** (WGS84, CC0-1.0): \`content/earth/structures/evidence/wikidata-details.json\` del mismo commit.
- Extracto usado: \`scripts/ciudades-2d/referencias/wgs84.json\` (lo genera \`referencias/extraer.mjs\`); enlaces hito → Qxxx
  revisados a mano en \`referencias/correspondencias.mjs\`.
- Conversión GCJ-02 ↔ WGS84: \`scripts/ciudades-2d/gcj02.mjs\`, según [googollee/eviltransform](https://github.com/googollee/eviltransform)
  (BSD-2-Clause); pruebas con sus puntos de referencia en \`scripts/ciudades-2d/prueba-gcj02.mjs\`.
- Centros de ciudad: contrastados con Natural Earth (\`public/data/ciudades.geojson\`), como antes.

En China continental Wikidata coincide con OSM (los dos en WGS84: separación de 4–64 m en los edificios con los dos datos),
así que una referencia solo de Wikidata vale también allí.

## Reglas (\`referencias/contrastar.mjs\`)

- Referencia: centroide del elemento de OSM (edificio antes que parcela; el más pequeño) o, sin OSM, la P625 de Wikidata.
  Si OSM y Wikidata se separan más de 150 m, la referencia es dudosa y no se toca nada.
- China continental (CHN): si el punto está a < 150 m de la referencia pasada a GCJ-02 y a menos del 40 % de la distancia a
  la referencia WGS84 (> 150 m), es GCJ-02 y se convierte con la inversa iterativa. Sin ese patrón, no se convierte.
- Dentro de su incertidumbre o del recinto de referencia: confirmado, no se mueve (la incertidumbre baja). Fuera (y sin
  patrón GCJ-02): se sustituye por la referencia.

## Resumen

- Puntos contrastados: ${contrastes.length} (catálogo de ciudades y registro 3D).
- Confirmados: ${cuenta('confirmado')} · convertidos de GCJ-02: ${cuenta('gcj02')} · sustituidos por la referencia: ${cuenta('sustituido')} · referencia dudosa (sin tocar): ${cuenta('referencia-dudosa')}.
- Movidos: ${movidos.length}; desplazamiento mediano ${(() => { const d = movidos.map((r) => metros(r.antes, r.en)).sort((a, b) => a - b); return d.length ? Math.round(d[d.length >> 1]) : 0; })()} m, máximo ${Math.round(Math.max(0, ...movidos.map((r) => metros(r.antes, r.en))))} m.
- Hitos de China continental sin referencia (siguen con 800 m y los ajusta el auto-ajuste en el PC): ${chinaSin.length}.

## Puntos movidos

${cab}
${movidos.map(fila).join('\n')}

## Todos los contrastes

${cab}
${contrastes.map(fila).join('\n')}

## China continental sin referencia

${chinaSin.map((x) => `- ${x}`).join('\n')}
`;
  mkdirSync(join(RAIZ, 'docs/diagnosticos'), {recursive: true});
  writeFileSync(join(RAIZ, 'docs/diagnosticos/coordenadas-ciudades.md'), md);
  console.log(`contraste WGS84: ${contrastes.length} puntos · confirmados ${cuenta('confirmado')} · GCJ-02 ${cuenta('gcj02')} · ` +
    `sustituidos ${cuenta('sustituido')} · dudosos ${cuenta('referencia-dudosa')} → docs/diagnosticos/coordenadas-ciudades.md`);
}
