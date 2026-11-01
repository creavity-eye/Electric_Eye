// Prueba corta (< 1 min) de los ferrocarriles históricos. Falla si:
//  · una pieza (src/ferrocarriles-historicos.ts) no tiene fuente, url, periodo válido, nombre_en o referencia visual con
//    licencia y archivo en docs/img/ref-ferrocarriles/;
//  · un tramo de public/data/ferrocarriles/*.geojson no tiene año, fuente de la fecha, url, geometría y licencia (los
//    británicos, además, fecha completa AAAA-MM-DD);
//  · un escenario usa una pieza ferroviaria fuera de su periodo (anacronismo): el año es el `anio` del elemento o, sin él,
//    el de la última {tipo: 'epoca'} anterior a su `desde`; sin año alguno, también falla;
//  · un hito de hitos-mundo.json no tiene fecha comprobable y fuente con url, o un HUECO (dibujar: false) sale en un escenario;
//  · «El ferrocarril de 1825 a hoy» no llega a 2026 (16:9 y 9:16), filtra por año la red actual (que no tiene fechas) o
//    enseña alta velocidad de un año posterior a su época;
//  · los escenarios de ferrocarril (16:9 y 9:16) en inglés (src/textos-video.ts) dejan texto de pantalla en español, o en
//    español dejan inglés suelto; o una pieza ferroviaria no tiene nombre inglés (src/catalogo3d-en.json);
//  · una pieza de la biblioteca de Objetos tiene `fuente` o `nota` en español sin `fuente_en` / `nota_en` (o con otras cifras).
// Uso: node scripts/prueba-ferrocarriles.mjs
import {build} from 'esbuild';
import {existsSync, mkdtempSync, readFileSync, readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {proyectoEnIngles} from '../src/textos-video.ts';

const RAIZ = new URL('..', import.meta.url).pathname;
const fallos = [];
const mal = (m) => fallos.push(m);

// 1. Piezas
const dir = mkdtempSync(join(tmpdir(), 'ferro-'));
const salida = join(dir, 'f.mjs');
await build({entryPoints: [join(RAIZ, 'src/ferrocarriles-historicos.ts')], bundle: true, format: 'esm', platform: 'node', outfile: salida,
  logLevel: 'error', nodePaths: [join(RAIZ, 'node_modules')]});
const {FERROCARRILES_HISTORICOS: F} = await import(pathToFileURL(salida).href);
for (const [k, p] of Object.entries(F)) {
  if (!p.fuente || p.fuente.length < 20) mal(`pieza ${k}: sin fuente de medidas`);
  if (!/^https:\/\//.test(p.url_fuente ?? '')) mal(`pieza ${k}: sin url de la fuente`);
  if (!p.nombre_en) mal(`pieza ${k}: sin nombre_en`);
  const [a, b] = p.periodo ?? [];
  if (!(a >= 1750 && b >= a)) mal(`pieza ${k}: periodo inválido ${p.periodo}`);
  const r = p.referencia ?? {};
  if (!r.licencia || /pendiente/i.test(`${r.licencia} ${r.autor}`)) mal(`pieza ${k}: referencia visual sin licencia/autor (${r.commons ?? '—'})`);
  if (!/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(r.commons ?? '')) mal(`pieza ${k}: referencia sin página de Commons`);
  if (!r.archivo || !existsSync(join(RAIZ, r.archivo))) mal(`pieza ${k}: falta el archivo de referencia ${r.archivo}`);
  if (!(p.metros?.length === 3 && p.metros.every((v) => v > 0))) mal(`pieza ${k}: sin medidas`);
}
// La referencia tiene que ser de ESTA pieza: el archivo no lo comparte otra pieza y su nombre (sin extensión) está hecho
// de palabras de la clave («chaldron.jpg» para vagon-chaldron-1825; «locomotion.jpg» no vale para una vía).
const usosRef = new Map();
for (const [k, p] of Object.entries(F)) {
  const base = (p.referencia?.archivo ?? '').split('/').pop().replace(/\.[a-z]+$/i, '');
  usosRef.set(base, [...(usosRef.get(base) ?? []), k]);
  const palabras = base.split('-');
  if (!palabras.every((w) => k.split('-').includes(w))) mal(`pieza ${k}: la referencia «${base}» no es de esta pieza`);
}
for (const [base, ks] of usosRef) if (ks.length > 1) mal(`referencia «${base}» compartida por ${ks.join(', ')}: cada pieza, la suya`);
console.log(`Piezas: ${Object.keys(F).length}`);

// 2. Líneas
const dl = join(RAIZ, 'public/data/ferrocarriles');
let tramos = 0;
for (const f of readdirSync(dl).filter((n) => n.endsWith('.geojson'))) {
  const g = JSON.parse(readFileSync(join(dl, f), 'utf8'));
  for (const [i, r] of g.features.entries()) {
    tramos++;
    const p = r.properties ?? {};
    const id = `${f}#${p.id ?? i} (${p.nombre})`;
    if (!Number.isInteger(p.anio)) mal(`línea ${id}: sin año de apertura`);
    if (!p.fuente_fecha || !/^https:\/\//.test(p.url_fecha ?? '')) mal(`línea ${id}: sin fuente de la fecha`);
    if (!p.fuente_geometria || !/^https:\/\//.test(p.url_geometria ?? '')) mal(`línea ${id}: sin fuente de la geometría`);
    if (!p.licencia) mal(`línea ${id}: sin licencia`);
    if (p.pais === 'GBR' && !/^\d{4}-\d{2}-\d{2}$/.test(p.apertura ?? '')) mal(`línea ${id}: sin fecha de apertura completa`);
    if (!r.geometry?.coordinates?.length) mal(`línea ${id}: sin geometría`);
  }
}
console.log(`Tramos: ${tramos}`);

// 2 bis. Canadá 1836–1990 (U. de Toronto, CC BY-NC-SA 4.0): tiene que estar en el catálogo con la licencia no comercial
// a la vista y el crédito del vídeo; cada tramo con año del conjunto, nombre ES/EN, fuente, url y licencia.
{
  const cat = JSON.parse(readFileSync(join(RAIZ, 'public/data/tematicas/catalogo.json'), 'utf8'));
  const c = (Array.isArray(cat) ? cat : cat.capas ?? []).find((x) => x.id === 'ferro-canada');
  if (!c) mal('catálogo: falta ferro-canada');
  else {
    if (!/CC BY-NC-SA 4\.0/.test(c.licencia ?? '') || !/\bNC\b/.test(c.licencia)) mal('ferro-canada: licencia sin CC BY-NC-SA 4.0 (NC)');
    if (!c.fuente || !c.fuente_en || c.url !== 'https://doi.org/10.5683/SP2/UCCFVQ') mal('ferro-canada: sin fuente ES/EN o url');
    if (!/Crédito:\s*«[^»]*NC[^»]*»/.test(c.notas ?? '') || !/Credit:\s*«[^»]*NC[^»]*»/.test(c.notas_en ?? '')) mal('ferro-canada: sin crédito con licencia (ES/EN)');
  }
  const archivo = join(RAIZ, 'public/data/ferrocarriles/1800-2000/canada-1836-1990.geojson');
  if (!existsSync(archivo)) mal('falta canada-1836-1990.geojson');
  else {
    const g = JSON.parse(readFileSync(archivo, 'utf8'));
    if (g.features.length < 1000) mal(`Canadá: solo ${g.features.length} tramos`);
    for (const [i, r] of g.features.entries()) {
      const p = r.properties ?? {};
      if (!(Number.isInteger(p.anio) && p.anio >= 1836 && p.anio <= 1990)) mal(`Canadá #${i}: año ${p.anio}`);
      if (p.fin != null && !(p.fin > p.anio && p.fin <= 2000)) mal(`Canadá #${i}: abandono ${p.fin} incoherente con ${p.anio}`);
      if (!p.nombre || !p.nombre_en) mal(`Canadá #${i}: sin nombre ES/EN`);
      if (!p.fuente || !/^https:\/\//.test(p.url_fuente ?? '')) mal(`Canadá #${i}: sin fuente/url`);
      if (!/CC BY-NC-SA 4\.0/.test(p.licencia ?? '') || !p.licencia_en) mal(`Canadá #${i}: sin licencia ES/EN`);
      if (!r.geometry?.coordinates?.length) mal(`Canadá #${i}: sin geometría`);
    }
    console.log(`Canadá: ${g.features.length} tramos`);
  }
}

// 3. Escenarios: ninguna pieza fuera de su época.
const {ESCENARIOS} = await import(pathToFileURL(join(RAIZ, 'scripts/escenarios/escenarios.mjs')).href);
// Control negativo: un Rocket en 1850 y una vía de 1825 sin año tienen que salir como fallo (si no, la prueba no prueba).
const CONTROL = {id: '_control', elementos: [{tipo: 'modelo', modelo: 'loco-rocket-1829', anio: 1850, desde: 1}, {tipo: 'modelo', modelo: 'via-vientre-pez-1825', desde: 1}]};
let usos = 0;
for (const e of [...ESCENARIOS, CONTROL]) {
  const epocas = e.elementos.filter((x) => x.tipo === 'epoca').sort((a, b) => a.desde - b.desde);
  for (const el of e.elementos) {
    if (el.tipo !== 'modelo' || !F[el.modelo]) continue;
    usos++;
    const anio = el.anio ?? epocas.filter((x) => x.desde <= el.desde).at(-1)?.anio;
    const [a, b] = F[el.modelo].periodo;
    if (anio == null) mal(`escenario ${e.id}: ${el.modelo} sin año (pon \`anio\` o una época)`);
    else if (anio < a || anio > b) mal(`escenario ${e.id}: ${el.modelo} (${a}–${b}) en ${anio}: anacronismo`);
  }
}
const control = fallos.filter((f) => f.startsWith('escenario _control'));
if (control.length !== 2) mal(`el control de anacronismos no falla como debe (${control.length} de 2)`);
fallos.splice(0, fallos.length, ...fallos.filter((f) => !f.startsWith('escenario _control')));
console.log(`Usos de piezas ferroviarias en escenarios: ${usos - 2} (control de anacronismo: ${control.length}/2 detectados)`);


// 4. Hitos mundiales: fecha y fuente; los HUECO no se dibujan en ningún escenario.
const H = JSON.parse(readFileSync(join(dl, 'hitos-mundo.json'), 'utf8')).hitos;
const huecos = [];
for (const h of H) {
  if (h.dibujar === false) { huecos.push(h); continue; }
  if (!/^\d{4}(-\d{2}-\d{2})?$/.test(h.fecha ?? '')) mal(`hito ${h.id}: fecha «${h.fecha}» no válida`);
  if (!h.fuente || !/^https:\/\//.test(h.url ?? '')) mal(`hito ${h.id}: sin fuente con url`);
  if (!h.verificacion) mal(`hito ${h.id}: sin nota de verificación`);
  if (!h.nombre_en) mal(`hito ${h.id}: sin nombre_en`);
}
for (const e of ESCENARIOS.filter((x) => x.id.startsWith('ferrocarril'))) for (const h of huecos) for (const el of e.elementos) {
  const cerca = (a, b) => a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.3;
  if (el.tipo === 'pin' && cerca(el.en, h.en)) mal(`escenario ${e.id}: dibuja el HUECO ${h.id}`);
}
console.log(`Hitos: ${H.length} (${huecos.length} HUECO sin dibujar)`);

// 5. «De 1825 a hoy» llega a 2026 y la red actual va sin fechas.
const catalogo = JSON.parse(readFileSync(join(RAIZ, 'public/data/tematicas/catalogo.json'), 'utf8'));
const red = catalogo.find((c) => c.id === 'ferrocarriles-red-actual');
if (!red || red.campos?.anio || !/sin fecha/.test(red.nombre)) mal('capa ferrocarriles-red-actual: falta, tiene año o no dice «sin fecha»');
const hoy = ESCENARIOS.find((e) => e.id === 'ferrocarril-1825-hoy');
const epocasHoy = hoy.elementos.filter((x) => x.tipo === 'epoca').sort((a, b) => a.desde - b.desde);
if (epocasHoy.at(-1)?.anio !== 2026) mal('ferrocarril-1825-hoy: la última época no es 2026');
for (const el of hoy.elementos.filter((x) => x.tipo === 'capa')) {
  const anio = epocasHoy.filter((x) => x.desde <= el.desde).at(-1)?.anio;
  if (el.capa === 'ferrocarriles-red-actual' && el.filtro?.hasta != null) mal('ferrocarril-1825-hoy: la red actual no tiene fechas, no se filtra por año');
  if (el.capa === 'ferrocarriles' ) mal('ferrocarril-1825-hoy: usa la capa «ferrocarriles» sin el rótulo «sin fecha»');
  if (el.filtro?.hasta != null && anio != null && el.filtro.hasta > anio) mal(`ferrocarril-1825-hoy: ${el.capa} hasta ${el.filtro.hasta} en la época ${anio}`);
}
for (const f of ['16x9', '9x16']) {
  const pr = JSON.parse(readFileSync(join(RAIZ, `public/escenarios/ferrocarril-1825-hoy.${f}.json`), 'utf8'));
  const ep = pr.elementos.filter((x) => x.tipo === 'epoca').map((x) => x.anio);
  const dur = pr.duracion ?? Math.max(...pr.elementos.map((x) => x.hasta ?? 0));
  if (Math.max(...ep) !== 2026) mal(`ferrocarril-1825-hoy ${f}: no llega a 2026`);
  if (!pr.elementos.some((x) => x.tipo === 'capa' && x.capa === 'ferrocarriles-alta-velocidad')) mal(`ferrocarril-1825-hoy ${f}: sin alta velocidad`);
  if (!(dur >= 70)) mal(`ferrocarril-1825-hoy ${f}: dura ${dur} s`);
}

// 6. Idiomas: texto de pantalla de los escenarios de ferrocarril en inglés y en español.
const tabla = JSON.parse(readFileSync(join(RAIZ, 'public/escenarios/textos-en.json'), 'utf8'));
const CAMPOS = new Set(['texto', 'subtitulo', 'nombre', 'titulo', 'pie', 'conclusion', 'fuente', 'rotulo', 'unidad', 'prefijo', 'sufijo', 'bando']);
const ESPAÑOL = /[ñ¿¡áéíóú]|ción\b|\b(de|del|la|las|el|los|con|para|por|que|sin|y|desde|hasta|fuente|fronteras|época|fecha|red actual|alta|velocidad|puente|viaducto|línea|vía|solo|hito|trazado|cita|año|serie|eléctrica|diésel)\b/i;
const INGLÉS = /\b(the|and|of|from|since|source|borders|era|date|network|current|high-speed|bridge|line|only|milestone|route|undated|citation|official)\b/i;
const PROPIOS = [/Natural Earth/g, /historical-basemaps/g, /Metropolitan Railway/g, /Farringdon Street/g, /Bishop’s Road/g, /Canadian Pacific/g, /Central Pacific/g,
  /Best Friend of Charleston/g, /Railway Regulation \(Gauge\) Act/g, /Liverpool Road/g, /Olive Mount/g, /Stockton (&|and) Darlington/g, /Stirling Single/g,
  /Puffing Billy/g, /Locomotion No\. 1/g, /John Bull/g, /DeWitt Clinton/g, /Mohawk & Hudson/g, /Shin-Ōsaka/g, /Tōkaidō/g, /Göltzsch(tal)?/g, /Fürth/g, /Núremberg/g,
  /Jabárovsk/g, /París/g, /Pekín/g, /Seúl/g, /Daegu/g, /Tianjin/g, /Shanghái/g, /Seúl/g, /Sevilla/g, /Eurotúnel/g, /San Gotardo/g, /Sud-Est/g, /Waterloo/g, /Mánchester/g, /Liverpool/g];
const limpiar = (t) => PROPIOS.reduce((x, re) => x.replace(re, ' '), String(t));
const textos = (o, out = []) => {
  if (Array.isArray(o)) o.forEach((x) => textos(x, out));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) {
    if (['narracion', 'id', 'opciones'].includes(k)) continue;
    if (typeof v === 'string' && CAMPOS.has(k) && v.trim()) out.push(v); else textos(v, out);
  }
  return out;
};
let revisados = 0;
for (const id of ['ferrocarril-1804-1846', 'ferrocarril-1825-hoy']) for (const f of ['16x9', '9x16']) {
  const es = JSON.parse(readFileSync(join(RAIZ, `public/escenarios/${id}.${f}.json`), 'utf8'));
  const en = proyectoEnIngles(es, tabla);
  if (en.opciones?.idioma !== 'en') mal(`${id} ${f}: la versión inglesa no lleva opciones.idioma 'en'`);
  for (const t of textos(en)) { revisados++; if (ESPAÑOL.test(limpiar(t))) mal(`${id} ${f} EN: texto en español «${t}»`); }
  for (const t of textos(es)) { revisados++; if (INGLÉS.test(limpiar(t))) mal(`${id} ${f} ES: inglés suelto «${t}»`); }
}
// Control: una frase española sin traducir tiene que salir como fallo.
if (!ESPAÑOL.test(limpiar('Red actual sin fecha')) || !INGLÉS.test(limpiar('Current network, undated'))) mal('el control de idiomas no detecta lo que debe');
const en3d = JSON.parse(readFileSync(join(RAIZ, 'src/catalogo3d-en.json'), 'utf8'));
for (const [k, p] of Object.entries(F)) if (en3d[k] !== p.nombre_en) mal(`pieza ${k}: src/catalogo3d-en.json no tiene su nombre inglés («${en3d[k]}»)`);
console.log(`Idiomas: ${revisados} textos de pantalla revisados en ES y EN (4 proyectos × 2 idiomas)`);

// 7. Notas de fuente en inglés: toda pieza que enseña la biblioteca de Objetos (src/objetos-biblioteca.ts) con `fuente` o `nota`
//    en español tiene que traer `fuente_en` / `nota_en` (y cada pieza ferroviaria su `fuente_en`), sin español suelto y con las
//    mismas cifras (las fechas d-m-aaaa pueden ir con el mes en letra; «s. XII» puede ir como «12th c.»).
const PROPIOS_NOTAS = [/Galeón Andalucía/g, /Fundación Nao Victoria/g, /Santísima Trinidad/g, /Cité du Train/g, /Historisches Wahrzeichen der Ingenieurbaukunst/g,
  /Ingenieurbaukunst/g, /Empereur Napoléon/g, /Ubena von Bremen/g, /Deutsches Schiffahrtsmuseum/g, /Gesta Henrici Quinti/g, /Asclepiodotus/g, /Pseudo-Hyginus/g];
const cifras = (s) => String(s).replace(/\b(\d{1,2})-(\d{1,2})-(\d{4})\b/g, '$1 $3').replace(/(\d)[ ,.](?=\d{3}\b)/g, '$1').match(/\d+/g) ?? [];
const faltanCifras = (es, en) => {
  const quedan = cifras(String(en).replace(/\bone\b/gi, '1'));
  return cifras(es).filter((n) => { const i = quedan.indexOf(n); if (i < 0) return true; quedan.splice(i, 1); return false; });
};
const revisarEn = (k, campo, es, en) => {
  if (!es) return 0;
  if (!en || en.length < Math.min(15, es.length / 2)) { mal(`pieza ${k}: tiene ${campo} en español y no ${campo}_en («${es.slice(0, 60)}…»)`); return 1; }
  const suelto = limpiar(PROPIOS_NOTAS.reduce((x, re) => x.replace(re, ' '), en.split(' · Ref.: ')[0]));
  if (/\b(de|del|la|las|los|con|para|por|que|sin|desde|hasta|ruedas|motrices|medido|medidas|proporciones|foto|réplica)\b/i.test(suelto)) mal(`pieza ${k}: ${campo}_en con español suelto «${en}»`);
  const f = faltanCifras(es, en);
  if (f.length) mal(`pieza ${k}: ${campo}_en no conserva las cifras ${f.join(', ')} de ${campo}`);
  return 1;
};
for (const [k, p] of Object.entries(F)) if (!p.fuente_en) mal(`pieza ${k}: sin fuente_en`);
const salidaBib = join(dir, 'b.mjs');
await build({entryPoints: [join(RAIZ, 'src/objetos-biblioteca.ts')], bundle: true, format: 'esm', platform: 'node', outfile: salidaBib,
  logLevel: 'error', nodePaths: [join(RAIZ, 'node_modules')], loader: {'.png': 'empty', '.jpg': 'empty', '.svg': 'empty', '.glb': 'empty'}});
const {construirBiblioteca} = await import(pathToFileURL(salidaBib).href);
let notasEn = 0;
for (const o of construirBiblioteca([])) {
  const p = o.pieza;
  if (!p) continue;
  notasEn += revisarEn(o.clave, 'fuente', p.fuente, p.fuente_en) + revisarEn(o.clave, 'nota', p.nota, p.nota_en);
}
// Control: una nota sin traducir o con una cifra cambiada tiene que salir como fallo.
const antes = fallos.length;
revisarEn('control', 'nota', 'Arcos de 1,87–2,11 m (Mary Rose, 1545)', undefined);
revisarEn('control', 'nota', 'Arcos de 1,87–2,11 m (Mary Rose, 1545)', 'Bows of 1.87–2.12 m (Mary Rose, 1545)');
if (fallos.length - antes !== 2) mal('el control de notas en inglés no detecta lo que debe'); else fallos.splice(antes);
console.log(`Notas en inglés: ${notasEn} fuentes y notas de la biblioteca de Objetos revisadas`);

if (fallos.length) {
  console.log(`\nFALLOS (${fallos.length}):\n- ${fallos.join('\n- ')}`);
  process.exit(1);
}
console.log('\nFerrocarriles: TODO BIEN');
