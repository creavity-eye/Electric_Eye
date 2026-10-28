// Galería principal temática (src/galeria-catalogo.ts): cada escenario, cadena de valor, batalla y colección lleva un tema
// que existe en public/escenarios/temas.json, una época válida, lugar, y aparece al buscar su título en español y en
// inglés. Además, búsquedas reales: «ferrocarril», «railway», «1846», «iran» sin tilde, «waterloo», «chips».
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-galeria-temas.mjs
import {readFileSync} from 'node:fs';
import {FILTROS_VACIOS, coincide, fichasDeBatallas, fichasDeCadenas, fichasDeColecciones, fichasDeEscenarios, filtrar} from '../src/galeria-catalogo.ts';

const leer = (p) => JSON.parse(readFileSync(p, 'utf8'));
const {temas, colecciones} = leer('public/escenarios/temas.json');
const cadenas = leer('public/cadenas/indice.json').cadenas.map((id) => leer(`public/cadenas/${id}.json`));
const fichas = [
  ...fichasDeEscenarios(leer('public/escenarios/indice.json'), temas), ...fichasDeCadenas(cadenas, temas),
  ...fichasDeBatallas(leer('public/batallas/batallas.json').batallas, temas), ...fichasDeColecciones(colecciones, temas),
];
const fallos = [];
const ids = new Set(temas.map((t) => t.id));
for (const f of fichas) {
  const q = `${f.clase} «${f.id}»`;
  if (!ids.has(f.tema)) fallos.push(`${q}: sin tema o tema desconocido («${f.tema}»)`);
  if (!Number.isFinite(f.era?.desde) || !Number.isFinite(f.era?.hasta) || f.era.desde > f.era.hasta) fallos.push(`${q}: época no válida`);
  if (!f.lugar.es) fallos.push(`${q}: sin lugar`);
  for (const l of ['es', 'en']) {
    if (!f.titulo[l]) fallos.push(`${q}: sin título ${l}`);
    else if (!filtrar(fichas, {...FILTROS_VACIOS, texto: f.titulo[l]}).includes(f)) fallos.push(`${q}: no sale al buscar «${f.titulo[l]}»`);
  }
  if (!filtrar(fichas, {...FILTROS_VACIOS, tema: f.tema}).includes(f)) fallos.push(`${q}: no sale al filtrar por su tema`);
}
for (const t of temas) if (!fichas.some((f) => f.tema === t.id)) fallos.push(`tema «${t.id}» vacío`);
const debe = (texto, esperados, extra = {}) => {
  const r = filtrar(fichas, {...FILTROS_VACIOS, ...extra, texto}).map((f) => f.id);
  for (const id of esperados) if (!r.includes(id)) fallos.push(`buscar «${texto}» no devuelve ${id} (devuelve: ${r.join(', ') || 'nada'})`);
  return r;
};
debe('ferrocarril', ['ferrocarril-1804-1846', 'ferrocarril-1825-hoy']);
debe('railway', ['ferrocarril-1804-1846', 'ferrocarril-1825-hoy']);
debe('El nacimiento del ferrocarril', ['ferrocarril-1804-1846']);
const r1846 = debe('1846', ['ferrocarril-1804-1846', 'ferrocarril-1825-hoy']);
if (r1846.includes('mundo-2026')) fallos.push('«1846» no debería devolver mundo-2026');
debe('iran', ['iran']);
debe('IRÁN', ['iran']);
debe('waterloo', ['waterloo']);
debe('chips', ['semiconductores']);
debe('guerra fria', ['urss-vs-eeuu', 'guerra-fria-1991']);
debe('cold war', ['urss-vs-eeuu']);
debe('216 a. C.', ['cannas']);
debe('', ['ferrocarril-1804-1846'], {tema: 'ferrocarriles', desde: 1800, hasta: 1850, formato: 'v', idioma: 'en'});
if (filtrar(fichas, {...FILTROS_VACIOS, desde: 1800, hasta: 1850}).some((f) => f.id === 'mundo-2026')) fallos.push('filtro 1800–1850 deja pasar mundo-2026');
if (coincide(fichas.find((f) => f.id === 'iran'), 'ferrocarril')) fallos.push('«ferrocarril» coincide con iran');
console.log(`${fichas.length} fichas, ${temas.length} temas.`);
if (fallos.length) {
  console.log(`FALLA:\n  - ${fallos.join('\n  - ')}`);
  process.exit(1);
}
console.log('Galería temática: todo bien.');
