// Pruebas de la vida por guion (servidor/vida-guion.mjs) y de la lectura real (servidor/legibilidad.mjs).
// docs/APRENDIZAJES.md, reglas 1 y 3. Uso: node scripts/prueba-vida-guion.mjs (sale con 1 si algo falla).
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {elementosPersistentes, normalizar, recortarVidas} from '../servidor/vida-guion.mjs';
import {ajustarLectura, revisarLegibilidad, revisarSolapesPantalla, separarPantalla, tiempoLegible} from '../servidor/legibilidad.mjs';
import {plantillaReel} from '../servidor/plantilla-reel.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0, n = 0;
const ok = (cond, que) => { n++; if (!cond) fallos++; console.log(`${cond ? 'ok ' : 'MAL'} ${que}`); };

// Un reel de 60 s con 12 planos de 5 s; la narración solo nombra Rusia en el plano 4.
const camara = Array.from({length: 12}, (_, i) => ({t: i * 5, centro: [60, 70], zoom: 3, ...(i ? {corte: true} : {})}));
const base = (extra = []) => ({duracion: 60, ancho: 1080, alto: 1920, camara, elementos: [
  {id: 't0', tipo: 'titulo', texto: 'La ruta que abre el hielo', desde: 0.2, hasta: 4.6},
  {id: 'rus', tipo: 'pais', nombre: 'Rusia', iso: 'RUS', color: '#8C8C8C', desde: 0.6, hasta: null},
  {id: 'r1', tipo: 'texto', texto: 'MÚRMANSK', en: [33.1, 69], desde: 15.3, hasta: 19.6},
  ...extra], narracion: [{desde: 15, hasta: 20, texto: 'Rusia la controla desde Múrmansk.'}]});

// 1. El aviso salta en el caso real (hasta = null, 12 planos, solo el 4 nombra Rusia).
const p1 = base();
const av = elementosPersistentes(p1);
ok(av.length === 1 && av[0].elemento === 'rus' && /persistente sin motivo/.test(av[0].mensaje), 'aviso «elemento persistente sin motivo» para Rusia');
// 2. Acentos y mayúsculas: «MÚRMANSK» nombra la pieza «Murmansk».
ok(normalizar('MÚRMANSK') === normalizar('Murmansk'), 'normaliza acentos y mayúsculas');
const pin = {id: 'pm', tipo: 'pin', nombre: 'Murmansk', en: [33.1, 69], desde: 0, hasta: null};
ok(!elementosPersistentes({...base([pin]), narracion: Array.from({length: 12}, (_, i) => ({desde: i * 5, hasta: i * 5 + 5, texto: 'MÚRMANSK'}))})
  .some((x) => x.elemento === 'pm'), 'un pin nombrado (con acento) en todos los planos no salta');
// 3. Protagonista declarado: «fijo» o el país del título del gancho no saltan.
ok(!elementosPersistentes({...p1, elementos: p1.elementos.map((e) => (e.id === 'rus' ? {...e, fijo: true} : e))}).length,
  'fijo: true (protagonista declarado) no salta');
ok(!elementosPersistentes({...p1, elementos: p1.elementos.map((e) => (e.id === 't0' ? {...e, texto: 'Rusia abre el Ártico'} : e))}).length,
  'el país que nombra el título del gancho es protagonista');
// 4. Lo que dura poco (≤ 60 %) o cruza menos de 3 planos sin nombre no salta.
ok(!elementosPersistentes({...p1, elementos: p1.elementos.map((e) => (e.id === 'rus' ? {...e, hasta: 30} : e))}).length, '≤ 60 % del vídeo no salta');
// 5. Corrección automática: Rusia queda en los planos que la nombran, con su tiempo de lectura.
const rec = recortarVidas(p1);
const rus = rec.elementos.filter((e) => e.iso === 'RUS');
ok(rus.length === 1 && rus[0].desde >= 15 && rus[0].hasta <= 20 && rus[0].hasta != null, `recortar_vidas: Rusia → ${rus.map((e) => `${e.desde}–${e.hasta}`)}`);
ok(!elementosPersistentes({...p1, elementos: rec.elementos}).length, 'tras recortar, sin avisos');
// 6. Dos tramos que la nombran lejos uno de otro: se parte en dos elementos.
const p2 = {...p1, narracion: [...p1.narracion, {desde: 50, hasta: 55, texto: 'Y Rusia vigila.'}]};
const rec2 = recortarVidas(p2).elementos.filter((e) => e.iso === 'RUS');
ok(rec2.length === 2 && rec2[1].desde >= 50, `dos tramos → dos vidas (${rec2.map((e) => `${e.desde}–${e.hasta}`)})`);

// 7. Lectura real: un texto que acaba justo después de un corte se apaga antes (como el motor) y no llega a leerse.
const pl = {duracion: 20, camara: [{t: 0, centro: [0, 0], zoom: 4}, {t: 3, corte: true, centro: [0, 0], zoom: 4}, {t: 6, corte: true, centro: [0, 0], zoom: 4}],
  elementos: [{id: 'c', tipo: 'cifra', valor: 89, sufijo: ' millones', etiqueta: 'de habitantes', desde: 3.2, hasta: 6.2}]};
const l = revisarLegibilidad(pl);
ok(l.length === 1 && l[0].legible < l[0].necesita, `cartela recortada por el corte: ${l[0]?.legible} de ${l[0]?.necesita} s`);
const aj = ajustarLectura(pl);
ok(aj.cambios.length === 1 && !revisarLegibilidad({...pl, elementos: aj.elementos}).length, `ajustar_lectura la arregla (${aj.cambios[0]?.despues.join('–')})`);
// 8. Caso T-90M (frente-ucrania 9:16): el proyecto de la galería ya se lee entero y un rótulo fuera de cuadro no cuenta.
const fu = JSON.parse(readFileSync(join(RAIZ, 'public/escenarios/frente-ucrania.9x16.json'), 'utf8'));
const t90 = fu.elementos.find((e) => e.tipo === 'texto' && e.texto === 'T-90M');
ok(t90 && tiempoLegible(t90, fu).legible >= 1.2 && !revisarLegibilidad(fu).length, `T-90M se lee ${t90 && tiempoLegible(t90, fu).legible} s (mínimo 1,2)`);
const fuera = {...t90, en: [10, 10]};
ok(tiempoLegible(fuera, fu).legible === 0, 'un rótulo fuera del cuadro no se lee');
// 9. La plantilla da a sus textos su lectura real con los cortes y su narración a cada paso.
const r = plantillaReel({duracion: 60, pasos: {gancho: {centro: [80, 74], titulo: 'La ruta que abre el hielo'},
  contexto: {centro: [33, 69], rotulos: [{texto: 'Múrmansk', en: [33, 69]}], locucion: 'Rusia la controla.'},
  desarrollo: {centro: [80, 74]}, giro: {centro: [80, 74]}, consecuencia: {centro: [80, 74]},
  cierre: [{centro: [80, 74], cierre: 'El hielo se abre; Rusia vigila'}, {centro: [80, 74], cta: 'Síguenos para el próximo mapa'}]}});
const pr = {duracion: 60, camara: r.planos.map((x, i) => ({t: x.desde, centro: [0, 0], zoom: 4, ...(i ? {corte: true} : {})})),
  elementos: r.elementos.map((e) => ({...e, en: undefined}))};
ok(!revisarLegibilidad(pr).length && !r.revision.length, `plantilla: textos legibles con sus cortes (${r.revision.length} avisos)`);
ok(r.narracion.some((x) => /Rusia/.test(x.texto) && x.desde >= 3 && x.hasta <= 30), 'plantilla: la locución del paso va a la narración');

ok(!revisarSolapesPantalla({duracion: 60, elementos: r.elementos}).length, 'plantilla: cierre y llamada no se pisan');
// 10. Dos títulos a la vez en el mismo hueco: fallo, y la corrección los encadena respetando la lectura de los dos.
const ps = {duracion: 60, camara: [{t: 0, centro: [0, 0], zoom: 4}], elementos: [
  {id: 'c1', tipo: 'titulo', texto: 'El hielo se abre; Rusia vigila', lectura: 'cta', desde: 54.3, hasta: 57.9},
  {id: 'c2', tipo: 'titulo', texto: 'Síguenos para el próximo mapa', lectura: 'cta', desde: 57.3, hasta: 60}]};
ok(revisarSolapesPantalla(ps).length === 1, 'dos títulos a la vez: fallo');
const sp = separarPantalla(ps).elementos;
ok(!revisarSolapesPantalla({...ps, elementos: sp}).length && !revisarLegibilidad({...ps, elementos: sp}).length,
  `separados y legibles (${sp.map((e) => `${e.desde}–${e.hasta}`).join(', ')})`);
console.log(`\n${n - fallos}/${n} pruebas bien`);
process.exit(fallos ? 1 : 0);
