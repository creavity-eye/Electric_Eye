// Caso real de la vida por guion (docs/APRENDIZAJES.md, regla 1): «La ruta que abre el hielo», reel de 60 s del Ártico
// hecho desde el chat con la plantilla, en el que el resalte gris de RUSIA (hasta = null) se quedaba los 60 s aunque la
// narración solo trataba Rusia en un tramo. Este script lo reproduce por el mismo camino (plantilla de reel + el
// conector: completar, montarPlanos, adaptarCamaraReel) y escribe dos proyectos:
//   scripts/reel-maestro/artico/artico-antes.9x16.json   — como salía: Rusia y la ruta del decorado, hasta el final;
//   scripts/reel-maestro/artico/artico-despues.9x16.json — con la vida por guion (recortarVidas) y la lectura real (ajustarLectura).
// La ruta del Mar del Norte es la protagonista declarada del guion (`fijo`): esa sí dura todo el vídeo.
// Uso: node scripts/reel-maestro/artico.mjs   (no renderiza; la hoja sale de scripts/juez-reel.mjs --proyectos=…)
//
// Datos: Administración de la Ruta del Mar del Norte (nsra.ru): la ruta va de las Puertas de Kara al estrecho de Bering,
// ≈ 5 600 km. NSIDC (Sea Ice Index): el mínimo de hielo de septiembre baja ≈ 12–13 % por década desde 1979.
// Coordenadas de los lugares: Natural Earth / OSM, redondeadas a 0,1°.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {plantillaReel} from '../../servidor/plantilla-reel.mjs';
import {montarPlanos} from '../../servidor/direccion.mjs';
import {elementosPersistentes, recortarVidas} from '../../servidor/vida-guion.mjs';
import {ajustarLectura, revisarLegibilidad, sinFallosNuevos} from '../../servidor/legibilidad.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const {completar, revisarProyecto} = await import('../../servidor/mcp.mjs');
const {adaptarCamaraReel} = await import('../../servidor/planos-cine.mjs');
const SALIDA = join(RAIZ, 'scripts/reel-maestro/artico');
mkdirSync(SALIDA, {recursive: true});
const uid = () => randomUUID().slice(0, 8);

const MURMANSK = [33.1, 69.0], KARA = [58.0, 70.4], YAMAL = [71.3, 71.3], CHELIUSKIN = [104.3, 77.7], BERING = [-169.0, 66.0];
const GUION = {
  duracion: 60,
  pasos: {
    gancho: {centro: [80, 74], zoom: 2.6, titulo: 'La ruta que abre el hielo'},
    contexto: [
      {centro: [80, 74], zoom: 2.4, rotulos: [{texto: 'Océano Ártico', en: [70, 80]}]},
      {centro: [70, 73], zoom: 2.6, cartela: {texto: '≈ 5600 km de ruta', fuente: 'Administración de la Ruta del Mar del Norte'}},
      {centro: MURMANSK, zoom: 4.4, rotulos: [{texto: 'Múrmansk', en: MURMANSK}], locucion: 'Rusia la controla desde Múrmansk.'},
    ],
    desarrollo: [
      {centro: KARA, zoom: 4.2, rotulos: [{texto: 'Puertas de Kara', en: KARA}]},
      {centro: YAMAL, zoom: 4.2, rotulos: [{texto: 'Gas de Yamal', en: YAMAL}]},
      {centro: CHELIUSKIN, zoom: 3.8, rotulos: [{texto: 'Cabo Cheliuskin', en: CHELIUSKIN}]},
      {centro: [-172, 66], zoom: 4, rotulos: [{texto: 'Bering', en: [-173.5, 64.2]}]},
    ],
    giro: {centro: [80, 76], zoom: 2.6, aviso: {texto: 'Menos hielo cada verano', fuente: 'NSIDC'}},
    consecuencia: {centro: [150, 60], zoom: 2.6, rotulos: [{texto: 'Rumbo a Asia', en: [150, 55]}]},
    cierre: [{centro: [80, 74], zoom: 2.6, cierre: 'El hielo se abre; Rusia vigila'},
      {centro: [80, 74], zoom: 2.6, cta: 'Síguenos para el próximo mapa'}],
  },
};

const base = JSON.parse(readFileSync(join(RAIZ, 'public/escenarios/mundo-2026.9x16.json'), 'utf8'));
const r = plantillaReel(GUION);
// Decorado como lo ponía el chat: el país resaltado en gris y la ruta, desde el principio y hasta el final (hasta = null).
const decorado = [
  {id: uid(), desde: 0.6, hasta: null, oculto: false, tipo: 'pais', nombre: 'Rusia', iso: 'RUS', color: '#8C8C8C', opacidad: 1,
    borde: true, pulso: false, fundido: 0.6, bando: 'Rusia'},
  {id: uid(), desde: 3.2, hasta: null, oculto: false, tipo: 'leyenda', nombre: 'Leyenda', fundido: 0.5},
  {id: uid(), desde: 3.2, hasta: null, oculto: false, tipo: 'ruta', nombre: 'Ruta del Mar del Norte', fijo: true,
    puntos: [MURMANSK, [45, 71], KARA, [75, 74], CHELIUSKIN, [140, 74], [175, 68], BERING], color: '#2F6FB0', grosor: 4,
    discontinua: false, flecha: true, forma: 'mar', trazo: 2.4, fundido: 0.6, estilo: 'linea'},
];
const p = {...base, nombre: 'La ruta que abre el hielo · 60 s', duracion: r.duracion, fps: 30, camara: [], elementos: [...decorado],
  fuente: 'Administración de la Ruta del Mar del Norte · NSIDC · Natural Earth'};
delete p.id;
delete p.narracion;
const ctx = {atlas: true, vertical: true, anchoRef: 540, ancho: p.ancho, alto: p.alto};
const m = montarPlanos(r.planos.map(({n: _n, bloque: _b, ...x}) => x), ctx, {inicio: 0});
p.camara = m.kfs.map((k) => ({id: uid(), ...k})).sort((a, b) => a.t - b.t);
const c = {p, avisos: [], creditos: [], notas: []};
for (const e of r.elementos) {
  if (e.tipo === 'fecha') p.elementos.push({id: uid(), nombre: 'Fecha', fundido: 0.4, oculto: false, ...e});
  else p.elementos.push(...[await completar(e, c)].flat());
}
p.camara = adaptarCamaraReel(p, p.camara, {ancho: p.ancho, alto: p.alto, duracion: p.duracion}).camara.map((k) => ({...k, id: uid()}));
p.narracion = r.narracion;

const informe = (q, que) => {
  const rusia = q.elementos.filter((e) => e.iso === 'RUS').map((e) => `${e.desde}–${e.hasta ?? 'fin'} s`).join(', ');
  console.log(`\n== ${que}: Rusia ${rusia}`);
  for (const x of elementosPersistentes(q)) console.log(`  aviso: ${x.mensaje}`);
  for (const x of revisarLegibilidad(q)) console.log(`  lectura: ${x.mensaje}`);
  const rev = revisarProyecto(q);
  console.log(rev.length ? `  revisión (${rev.length}):\n    ${rev.join('\n    ')}` : '  revisión: sin fallos');
  // Lo que este caso prueba: vida por guion y lectura real (el resto de la revisión es informativo).
  return rev.filter((x) => /^(Vida|Lectura):/.test(x)).length;
};
writeFileSync(join(SALIDA, 'artico-antes.9x16.json'), `${JSON.stringify(p, null, 1)}\n`);
const antes = informe(p, 'Antes');
if (!antes) throw new Error('El caso de antes debería dar el aviso de Rusia');
// La corrección que aplica el chat en su paso de revisión (recortar_vidas del conector).
const d = structuredClone(p);
d.elementos = recortarVidas(d, {nuevoId: () => uid()}).elementos;
d.elementos = ajustarLectura(d, {aceptar: sinFallosNuevos(revisarProyecto, d)}).elementos;
writeFileSync(join(SALIDA, 'artico-despues.9x16.json'), `${JSON.stringify(d, null, 1)}\n`);
process.exit(informe(d, 'Después') ? 1 : 0);
