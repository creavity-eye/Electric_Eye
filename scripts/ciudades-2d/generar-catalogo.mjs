// Genera public/data/ciudades.json a partir de datos.mjs y lo contrasta con Natural Earth (ciudades.geojson):
//   · el centro de cada ciudad frente al punto de Natural Earth de la misma ciudad (aviso si > 8 km);
//   · la población (POP_MAX de Natural Earth, aglomeración urbana);
//   · cada hito y puente a menos de 45 km del centro (un signo cambiado o lat/lon al revés salta aquí);
//   · claves de modelo únicas por ciudad e ids únicos;
//   · cada hito frente al registro de monumentos 3D (src/hitos-registro.ts, HITOS + ALIAS): si su clave está allí, el hito
//     lleva `clave3d` y se compara su punto con el del registro (aviso si se separan más que su incertidumbre).
// Y calcula el encuadre 3D de cada ciudad (`encuadre3d`, para la opción ciudad3d: zoom 15, inclinación 60°).
// Uso: node scripts/ciudades-2d/generar-catalogo.mjs
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {CIUDADES} from './datos.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ne = JSON.parse(readFileSync(join(RAIZ, 'public/data/ciudades.geojson'), 'utf8')).features;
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

// Registro de monumentos 3D: claves con su [lon, lat] y los alias (se lee el código fuente: es TypeScript).
const fuenteHitos = readFileSync(join(RAIZ, 'src/hitos-registro.ts'), 'utf8');
const REGISTRO = new Map([...fuenteHitos.matchAll(/^  '?([a-z0-9-]+)'?: \{nombre: '[^']*', ciudad: '[^']*', en: \[(-?[\d.]+), (-?[\d.]+)\][^}]*?radio: ([\d.]+)/gms)]
  .map((m) => [m[1], {en: [+m[2], +m[3]], radio: +m[4]}]));
const bloqueAlias = /const ALIAS[^{]*\{([\s\S]*?)\n\};/.exec(fuenteHitos)?.[1] ?? '';
const ALIAS_3D = Object.fromEntries([...bloqueAlias.matchAll(/'?([a-z0-9-]+)'?: '([a-z0-9-]+)'/g)].map((m) => [m[1], m[2]]));
const clave3d = (k) => (REGISTRO.has(k) ? k : REGISTRO.has(ALIAS_3D[k]) ? ALIAS_3D[k] : null);
if (REGISTRO.size < 20) throw new Error(`Solo leí ${REGISTRO.size} monumentos de src/hitos-registro.ts: ¿ha cambiado su formato?`);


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
  const f = porNombre[0] ?? cerca[0];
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
  if (c.hitos.length < 3 || c.hitos.length > 6) errores.push(`${c.nombre}: ${c.hitos.length} hitos (3–6)`);
  filas.push([c.nombre, c.pais, f?.properties.nombre_en ?? '—', d == null ? '—' : d.toFixed(1), f?.properties.pob ?? '—', c.hitos.length]);
  // China continental: muchas coordenadas publicadas (mapas chinos, Google en China) van en GCJ-02, desplazadas unos
  // 300–700 m de WGS84/OpenStreetMap, y no se pueden contrastar desde aquí. En esas ciudades la incertidumbre de cada
  // punto sube a 800 m y la ciudad lleva un aviso: el pin puede caer a una manzana del edificio de OSM.
  const gcj = c.pais === 'CHN';
  if (gcj) {
    c = {...c, aviso_coordenadas: 'China continental: puntos de memoria posiblemente en GCJ-02 (desplazados 300–700 m de ' +
      'WGS84/OSM); sin verificar. Comprueba en vista previa que cada pin cae en su edificio.',
    hitos: c.hitos.map((h) => ({...h, inc_m: Math.max(h.inc_m, 800)})),
    puentes: c.puentes.map((b) => ({...b, inc_m: Math.max(b.inc_m ?? 80, 800)}))};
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
  const pais = PAISES[c.pais];
  if (!pais) errores.push(`${c.nombre}: país ${c.pais} sin nombre ni continente en PAISES`);
  return {
    ...c,
    pais_nombre: pais?.[0] ?? c.pais,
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
    coordenadas: 'Wikipedia/Wikidata y OpenStreetMap (valores de referencia; sin verificar en línea desde el servidor de ' +
      'desarrollo). inc_m = incertidumbre estimada en metros.',
    poblacion: 'Natural Earth 10m populated places, POP_MAX (aglomeración urbana; estimaciones de la ONU de hacia 2010–2015). ' +
      'anio = año aproximado; margen = ±25 % (depende del límite de la aglomeración).',
    centro: 'Elegido para encuadrar el centro reconocible de la ciudad; distancia al punto de Natural Earth en natural_earth.distancia_km.',
  },
  ciudades: salida,
};
writeFileSync(join(RAIZ, 'public/data/ciudades.json'), JSON.stringify(doc, null, 1) + '\n');
const hitos = salida.reduce((s, c) => s + c.hitos.length, 0);
console.log(`ciudades: ${salida.length} · hitos: ${hitos} · puentes: ${salida.reduce((s, c) => s + c.puentes.length, 0)} · ríos: ${salida.reduce((s, c) => s + c.rios.length, 0)}`);
console.log(`hitos con inc ≤ 60 m: ${salida.flatMap((c) => c.hitos).filter((h) => h.inc_m <= 60).length}; 61–200 m: ${salida.flatMap((c) => c.hitos).filter((h) => h.inc_m > 60 && h.inc_m <= 200).length}; > 200 m: ${salida.flatMap((c) => c.hitos).filter((h) => h.inc_m > 200).length}`);
const dist = salida.filter((c) => c.natural_earth).map((c) => c.natural_earth.distancia_km).sort((a, b) => a - b);
console.log(`hitos con clave del registro 3D (src/hitos-registro.ts): ${salida.flatMap((c) => c.hitos).filter((h) => h.clave3d).length} ` +
  `en ${salida.filter((c) => c.hitos.some((h) => h.clave3d)).length} ciudades; encuadre 3D sobre un monumento: ${salida.filter((c) => c.encuadre3d.foco).length}`);
console.log(`distancia centro↔Natural Earth: mediana ${dist[dist.length >> 1]} km, máx ${dist.at(-1)} km`);
if (process.argv.includes('--tabla')) for (const f of filas) console.log(f.join(' | '));
for (const a of avisos) console.log('AVISO ' + a);
for (const e of errores) console.log('ERROR ' + e);
if (errores.length) process.exit(1);
