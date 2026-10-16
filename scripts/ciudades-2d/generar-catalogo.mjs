// Genera public/data/ciudades.json a partir de datos.mjs y lo contrasta con Natural Earth (ciudades.geojson):
//   · el centro de cada ciudad frente al punto de Natural Earth de la misma ciudad (aviso si > 8 km);
//   · la población (POP_MAX de Natural Earth, aglomeración urbana);
//   · cada hito y puente a menos de 45 km del centro (un signo cambiado o lat/lon al revés salta aquí);
//   · claves de modelo únicas por ciudad e ids únicos.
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

const errores = [];
const avisos = [];
const filas = [];
const ids = new Set();
const salida = CIUDADES.map((c) => {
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
  return {
    ...c,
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
console.log(`distancia centro↔Natural Earth: mediana ${dist[dist.length >> 1]} km, máx ${dist.at(-1)} km`);
if (process.argv.includes('--tabla')) for (const f of filas) console.log(f.join(' | '));
for (const a of avisos) console.log('AVISO ' + a);
for (const e of errores) console.log('ERROR ' + e);
if (errores.length) process.exit(1);
