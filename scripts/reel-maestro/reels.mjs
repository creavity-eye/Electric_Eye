// Monta los tres reels de muestra de 90 s (Irán, Taiwán, Ucrania) con la plantilla de reel narrativo
// (servidor/plantilla-reel.mjs) y los guiones de scripts/reel-maestro/guiones.mjs, y los revisa con el mismo revisor que
// el conector (revisarProyecto). Del escenario de la galería salen el estilo, las opciones, los países, la leyenda, las
// zonas, rutas, frentes y piezas (sin sus textos, títulos ni cifras: los pone la plantilla); la cámara son los 27 planos
// de cine de la plantilla (montarPlanos → generarPlanoCine) con las reglas del reel (adaptarCamaraReel).
// Escribe scripts/reel-maestro/proyectos/<reel>.9x16.json. Uso: node scripts/reel-maestro/reels.mjs [iran|taiwan|ucrania]
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {plantillaReel} from '../../servidor/plantilla-reel.mjs';
import {montarPlanos} from '../../servidor/direccion.mjs';
import {GUIONES} from './guiones.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const {completar, revisarProyecto} = await import('../../servidor/mcp.mjs');
const cine = await import('../../servidor/planos-cine.mjs').catch(() => null);
const SALIDA = join(RAIZ, 'scripts/reel-maestro/proyectos');
mkdirSync(SALIDA, {recursive: true});
const uid = () => randomUUID().slice(0, 8);

/** Elementos de decorado del escenario (todo menos textos, títulos, cifras y fechas), visibles todo el reel. */
const DECORADO = new Set(['pais', 'territorio', 'leyenda', 'zona', 'frente', 'capa', 'trafico', 'ruta', 'pin', 'columna', 'situacion']);
const decorado = (base) => base.elementos.filter((e) => DECORADO.has(e.tipo)).filter((e) => !(e.tipo === 'pin' && String(e.texto ?? '').trim()))
  .map((e) => {
    // La leyenda entra tras el gancho y se queda; el resto está desde el principio (el reel lo cuenta la cámara).
    const desde = e.tipo === 'leyenda' ? 3 : 0;
    return {...e, desde, hasta: null};
  });

let fallos = 0;
for (const clave of process.argv[2] ? [process.argv[2]] : Object.keys(GUIONES)) {
  const g = GUIONES[clave];
  const base = JSON.parse(readFileSync(join(RAIZ, `public/escenarios/${g.base}.9x16.json`), 'utf8'));
  const r = plantillaReel(g);
  const p = {...base, id: undefined, nombre: g.nombre, duracion: r.duracion, fps: 30, camara: [], elementos: decorado(base)};
  delete p.id;
  // Cámara: los planos de la plantilla con el motor de planos de cine.
  const ctx = {atlas: (p.estilo ?? 'atlas') === 'atlas', vertical: true, anchoRef: 540, ancho: p.ancho, alto: p.alto};
  const m = montarPlanos(r.planos.map(({n: _n, bloque: _b, ...x}) => x), ctx, {inicio: 0});
  p.camara = m.kfs.map((k) => ({id: uid(), ...k})).sort((a, b) => a.t - b.t);
  const notas = [...m.notas];
  if (cine?.adaptarCamaraReel) {
    const a = cine.adaptarCamaraReel(p, p.camara, {ancho: p.ancho, alto: p.alto, duracion: p.duracion});
    p.camara = a.camara.map((k) => ({...k, id: uid()}));
    notas.push(...a.notas);
  }
  // Textos de la plantilla, completados como los del conector (tamaños del reel, tiempos de lectura ya puestos).
  const c = {p, avisos: [], creditos: [], notas: []};
  for (const e of r.elementos) {
    if (e.tipo === 'fecha') p.elementos.push({id: uid(), nombre: 'Fecha', fundido: 0.4, oculto: false, ...e});
    else p.elementos.push(...[await completar(e, c)].flat());
  }
  const revision = revisarProyecto(p);
  const f = join(SALIDA, `${clave}.9x16.json`);
  writeFileSync(f, `${JSON.stringify(p, null, 1)}\n`);
  console.log(`\n== ${g.nombre}: ${r.planos.length} planos, ${p.camara.length} tomas, ${r.elementos.length} textos → ${f}`);
  for (const x of r.guion) console.log(`  ${x}`);
  if (r.avisos.length || r.revision.length) console.log(`  plantilla: ${[...r.avisos, ...r.revision].join('\n  ')}`);
  if (notas.length) console.log(`  notas de cámara: ${notas.length} (${notas.slice(0, 3).join(' | ')})`);
  if (c.avisos.length) console.log(`  avisos al completar: ${c.avisos.join(' | ')}`);
  console.log(revision.length ? `  REVISIÓN (${revision.length}):\n    ${revision.join('\n    ')}` : '  revisión: sin fallos');
  fallos += revision.length;
}
process.exit(fallos ? 1 : 0);
