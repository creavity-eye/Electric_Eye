#!/usr/bin/env node
// Mete las ciudades de Latinoamérica (scripts/ciudades-latam/latam.json, de preparar.mjs) en el catálogo
// public/data/ciudades.json. Idempotente: quita antes las que llevan `lote: 'latam'` y las vuelve a poner.
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ruta = join(RAIZ, 'public/data/ciudades.json');
const cat = JSON.parse(readFileSync(ruta, 'utf8'));
const latam = JSON.parse(readFileSync(join(RAIZ, 'scripts/ciudades-latam/latam.json'), 'utf8'));
const base = cat.ciudades.filter((c) => c.lote !== 'latam');
cat.ciudades = [...base, ...latam.map((c) => ({...c, lote: 'latam'}))];
cat.descripcion = 'Catálogo de ciudades de Electric Eye: encuadre recomendado, hitos con clave de modelo 3D, ríos y puentes. ' +
  'Lote «latam»: todas las capitales nacionales y de primer nivel de Latinoamérica y el Caribe y toda ciudad de ≥ 300 000 habitantes.';
cat.fuentes.latam = 'Lote «latam» (scripts/ciudades-latam/preparar.mjs, 2026-11-09): Wikidata (CC0) — P36 capital del país y de cada ' +
  'división de primer nivel, P1082 población (dato fechado más reciente, censo o estimación oficial referenciada), P625 ' +
  'coordenadas; hitos: lugares de Wikidata a ≤ 3–6 km del centro con más artículos de Wikipedia (inc_m 100). Punto de la ' +
  'aglomeración: Natural Earth 10m populated places (dominio público).';
writeFileSync(ruta, JSON.stringify(cat, null, 1) + '\n');
console.log(`catálogo: ${base.length} + ${latam.length} = ${cat.ciudades.length} ciudades`);
