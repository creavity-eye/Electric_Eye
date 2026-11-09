#!/usr/bin/env node
// Mete las ciudades de Latinoamérica (scripts/ciudades-latam/latam.json, de preparar.mjs) en el catálogo
// public/data/ciudades.json. Idempotente: quita antes las que llevan `lote: 'latam'` y las vuelve a poner.
// Mismo esquema que el lote del mundo (scripts/ciudades-2d/mundo.mjs): nivel «completa» = capital nacional o ≥ 1 000 000
// hab. (plano 2D, 3D y 3D de noche); «plano» = el resto (plano 2D). `capital` = capital nacional (insignia de la galería);
// `capital_regional` = capital de departamento / estado / provincia. Sin duplicados: se salta la que tenga ya en el
// catálogo (las 100 a mano o las del mundo) un centro a < 8 km o el mismo nombre a < 40 km.
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ruta = join(RAIZ, 'public/data/ciudades.json');
const cat = JSON.parse(readFileSync(ruta, 'utf8'));
const latam = JSON.parse(readFileSync(join(RAIZ, 'scripts/ciudades-latam/latam.json'), 'utf8'));
const base = cat.ciudades.filter((c) => c.lote !== 'latam');
const km = (a, b) => Math.hypot((a[0] - b[0]) * 111.32 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 110.57);
const ids = new Set(base.map((c) => c.id));
const nuevas = [];
for (const c of latam) {
  // Wikidata desambigua algunos municipios con «(city)» / «(City)»: no es parte del nombre.
  for (const k of ['nombre', 'nombre_en']) if (typeof c[k] === 'string') c[k] = c[k].replace(/\s*\((city|ciudad)\)\s*$/i, '');
  if (base.some((x) => km(x.centro, c.centro) < 8 || ((x.nombre === c.nombre || x.nombre_en === c.nombre_en) && km(x.centro, c.centro) < 40))) continue;
  let id = c.id;
  if (ids.has(id)) id = `${id}-${c.pais.toLowerCase()}`;
  if (ids.has(id)) continue;
  ids.add(id);
  const {con3d: _c, capital, ...resto} = c;
  const nacional = capital === 'nacional';
  const completa = nacional || (c.poblacion?.valor ?? 0) >= 1e6;
  nuevas.push({
    ...resto, id,
    // Plano 2D: z12 en las de ≥ 1 millón (la aglomeración entera), z13 en las menores (como mundo.mjs).
    zoom: (c.poblacion?.valor ?? 0) >= 1e6 ? 12 : 13,
    nivel: completa ? 'completa' : 'plano', origen: 'wikidata', capital: nacional,
    ...(capital === 'regional' ? {capital_regional: true} : {}),
    lote: 'latam',
  });
}
cat.ciudades = [...base, ...nuevas];
cat.fuentes.latam = 'Lote «latam» (origen «wikidata», scripts/ciudades-latam/preparar.mjs, 2026-11-09): todas las capitales nacionales y ' +
  'de primer nivel de Latinoamérica y el Caribe y toda ciudad de ≥ 300 000 habitantes. Wikidata (CC0) — P36 capital del país y de cada ' +
  'división de primer nivel, P1082 población (dato fechado más reciente, censo o estimación oficial referenciada), P625 ' +
  'coordenadas; hitos: lugares de Wikidata a ≤ 3–6 km del centro con más artículos de Wikipedia (inc_m 100). Punto de la ' +
  'aglomeración: Natural Earth 10m populated places (dominio público). nivel «completa» = capital nacional o ≥ 1 000 000 hab.; ' +
  '«plano» = el resto.';
writeFileSync(ruta, JSON.stringify(cat, null, 1) + '\n');
console.log(`catálogo: ${base.length} + ${nuevas.length} latam (de ${latam.length}; completas ${nuevas.filter((c) => c.nivel === 'completa').length}) = ${cat.ciudades.length} ciudades`);
