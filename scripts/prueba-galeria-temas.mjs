// Galería principal temática (src/galeria-catalogo.ts): cada escenario, cadena de valor, batalla y colección lleva un tema
// que existe en public/escenarios/temas.json, una época válida, lugar, y aparece al buscar su título en español y en
// inglés. Además, búsquedas reales: «ferrocarril», «railway», «1846», «iran» sin tilde, «waterloo», «chips».
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-galeria-temas.mjs
import {existsSync, readFileSync} from 'node:fs';
import {EPOCAS, FILTROS_VACIOS, buscar, coincide, rangosResaltado, fichasDeBatallas, fichasDeCadenas, fichasDeColecciones, fichasDeEscenarios, filtrar} from '../src/galeria-catalogo.ts';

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
// Orden: el primer resultado de búsquedas típicas (ES y EN, sinónimos y erratas).
const primero = (texto, esperado) => {
  const r = buscar(fichas, {...FILTROS_VACIOS, texto}).map((x) => x.ficha.id);
  const ok = Array.isArray(esperado) ? esperado.includes(r[0]) : r[0] === esperado;
  if (!ok) fallos.push(`buscar «${texto}»: primero ${r[0] ?? 'nada'}, se esperaba ${esperado} (${r.slice(0, 4).join(', ')})`);
  return r;
};
const fer = ['ferrocarril-1804-1846', 'ferrocarril-1825-hoy'];
for (const q of ['ferrocarril', 'railway', 'tren', 'train', 'trenes', 'ferrocaril', 'railwya', 'rail']) {
  const r = primero(q, fer);
  if (!fer.every((id) => r.slice(0, 2).includes(id))) fallos.push(`«${q}»: los dos del ferrocarril no van primeros (${r.slice(0, 3).join(', ')})`);
}
primero('chips', 'semiconductores');
primero('semiconductors', 'semiconductores');
primero('semiconductres', 'semiconductores');
primero('waterloo', 'waterloo');
primero('watrloo', 'waterloo');
primero('iran', 'iran');
primero('cannas', 'cannas');
primero('El nacimiento del ferrocarril', 'ferrocarril-1804-1846');
for (const q of ['ww2', 'segunda guerra mundial', 'second world war']) {
  const a = buscar(fichas, {...FILTROS_VACIOS, texto: q}).map((x) => x.ficha.id);
  const b = buscar(fichas, {...FILTROS_VACIOS, texto: 'segunda guerra mundial'}).map((x) => x.ficha.id);
  if (b.length && a.join() !== b.join()) fallos.push(`«${q}» no da lo mismo que «segunda guerra mundial»`);
}
// Precisión: lo que no tiene nada que ver no sale.
for (const [q, id] of [['tren', 'iran'], ['chips', 'waterloo'], ['railway', 'semiconductores'], ['waterloo', 'mundo-2026']]) {
  if (buscar(fichas, {...FILTROS_VACIOS, texto: q}).some((x) => x.ficha.id === id)) fallos.push(`«${q}» devuelve ${id}`);
}
// Precisión estricta: estas búsquedas dan exactamente estas piezas (sin «1914» por «trenches», «ships» por «chips» ni
// «fuente» por «frente»). Si una pieza nueva menciona de verdad la palabra, se añade aquí y sale resaltada.
const exactos = {
  railway: fer, tren: fer, train: fer, ferrocarril: fer, chips: ['broadcom', 'google', 'microsoft', 'semiconductores'], semiconductors: ['broadcom', 'google', 'microsoft', 'semiconductores'],
  waterloo: ['waterloo'], ww2: ['segunda-guerra-mundial'], oil: ['ormuz-flota', 'petroleo'],
};
for (const [q, todos] of Object.entries(exactos)) {
  const ids = todos.filter((id) => fichas.some((f) => f.id === id)); // solo las piezas presentes en esta rama
  const r = buscar(fichas, {...FILTROS_VACIOS, texto: q}).map((x) => x.ficha.id).sort();
  if (r.join() !== [...ids].sort().join()) fallos.push(`«${q}» debe dar solo ${ids.join(', ')} (da ${r.join(', ')})`);
}
for (const q of ['frente', 'front']) if (buscar(fichas, {...FILTROS_VACIOS, texto: q}).some((x) => x.terminos.includes('fuente'))) fallos.push(`«${q}» trae «fuente»`);
// Cada término resaltado aparece de verdad en el texto visible de la pieza.
for (const q of ['railway', 'tren', 'chips', 'cold war', 'china']) for (const r of buscar(fichas, {...FILTROS_VACIOS, texto: q})) {
  const visible = [r.ficha.titulo.es, r.ficha.titulo.en, r.ficha.subtitulo.es, r.ficha.subtitulo.en, r.ficha.lugar.es, r.ficha.lugar.en].join(' ');
  if (r.ficha.clase === 'escenario' && !r.terminos.some((t) => rangosResaltado(visible, [t]).length) && !/^\d/.test(q)) {
    // Coincide solo en el resumen/tema: aceptable si el término está en ese texto real.
    if (!r.terminos.every((t) => r.ficha.indice.includes(t))) fallos.push(`«${q}» → ${r.ficha.id}: término invisible`);
  }
}
// Estado vacío: una búsqueda sin sentido no devuelve nada.
for (const q of ['xqzwv', 'zzzz qqq']) if (buscar(fichas, {...FILTROS_VACIOS, texto: q}).length) fallos.push(`«${q}» debería dar 0`);
// Resaltado: tramos del título original (con tildes).
const rr = rangosResaltado('El nacimiento del Ferrocarril', ['ferrocarril']);
if (JSON.stringify(rr) !== '[[18,29]]') fallos.push(`resaltado mal: ${JSON.stringify(rr)}`);
if (JSON.stringify(rangosResaltado('Irán', ['iran'])) !== '[[0,4]]') fallos.push('resaltado con tilde mal');
// Épocas de un clic: cada pieza cae en alguna, y ninguna época queda vacía de forma inesperada.
for (const f of fichas) if (!EPOCAS.some((e) => f.era.hasta >= e.desde && f.era.desde <= e.hasta)) fallos.push(`${f.id}: fuera de toda época`);
if (!filtrar(fichas, {...FILTROS_VACIOS, ...EPOCAS.find((e) => e.id === 's19')}).some((f) => f.id === 'ferrocarril-1804-1846')) fallos.push('1800–1914 sin ferrocarril');
// Miniaturas en inglés (scripts/miniaturas-en.mjs): toda pieza con texto en inglés tiene su <miniatura>.en.jpg, que la
// galería usa con la interfaz en inglés (las españolas llevan rótulos en español: «GUERRA EN UCRANIA», «LOS PASILLOS»…).
for (const f of fichas) {
  if (!f.idiomas?.includes('en') || f.clase === 'coleccion') continue;
  const rutas = f.clase === 'escenario'
    ? ['h', 'v'].map((x) => `public/escenarios/mini/${f.id}-${x}.en.jpg`)
    // Cadenas y batallas: también la vertical 9:16 de las pestañas «Cadenas» e «Historia» si existe la española.
    : ['16x9', '9x16'].map((x) => `${f.clase === 'cadena' ? 'public/cadenas/portadas' : 'docs/img/portadas'}/${f.id}-${x}.en.jpg`)
      .filter((r) => r.includes('16x9') || existsSync(r.replace('.en.jpg', '.jpg')));
  for (const r of rutas) if (!existsSync(r)) fallos.push(`${f.clase} «${f.id}»: falta la miniatura en inglés ${r}`);
}
// Las pestañas «Historia» (batallas) y «Cadenas» eligen la portada EN con la interfaz en inglés, con respaldo español.
for (const [archivo, glob] of [['src/historia.ts', '{,.en}.jpg'], ['src/cadenas.ts', '*.jpg']]) {
  const src = readFileSync(archivo, 'utf8');
  if (!src.includes(glob) || !/en\(\) \? PORTADAS\[`\$\{base\}\.en\.jpg`\] : ''\) \|\| PORTADAS\[`\$\{base\}\.jpg`\]/.test(src))
    fallos.push(`${archivo}: no usa la portada en inglés (con respaldo español) cuando la interfaz está en inglés`);
}
console.log(`${fichas.length} fichas, ${temas.length} temas.`);
if (fallos.length) {
  console.log(`FALLA:\n  - ${fallos.join('\n  - ')}`);
  process.exit(1);
}
console.log('Galería temática: todo bien.');
