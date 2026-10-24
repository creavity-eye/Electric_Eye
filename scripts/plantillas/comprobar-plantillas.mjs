// Comprueba public/plantillas-chat.json (desplegable «Plantillas» del chat, recetas del chat y herramienta
// plantillas_de_pedido del conector): ids únicos, título, frases que reconoce, pedido de ejemplo y receta; y las que
// declaran «formatos» (versión 16:9 y 9:16) también sus campos rellenables, sus planos con nombre, su hoja de fotogramas
// en cada formato (docs/img/plantilla-<id>-{16x9,9x16}.jpg) y su proyecto de prueba (scripts/plantillas/proyectos).
// Uso: node scripts/plantillas/comprobar-plantillas.mjs
import {existsSync, readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {PLANOS_PLANTILLA} from '../../servidor/plantilla-reel.mjs';

const RAIZ = resolve(import.meta.dirname, '../..');
const lista = JSON.parse(readFileSync(join(RAIZ, 'public', 'plantillas-chat.json'), 'utf8'));
const fallos = [];
const ids = new Set();
const nombres = ['plano general', 'plano medio', 'detalle', 'cenital', 'orbita', 'órbita', 'zoom in', 'zoom out', 'cambio de foco', 'cierre'];
for (const t of lista) {
  const n = `«${t.id ?? t.titulo}»`;
  if (!t.id || ids.has(t.id)) fallos.push(`${n}: sin id o repetido`);
  ids.add(t.id);
  if (!t.titulo) fallos.push(`${n}: sin título`);
  if (!Array.isArray(t.reconoce) || !t.reconoce.length) fallos.push(`${n}: sin frases que reconoce`);
  if (!t.ejemplo || t.ejemplo.length < 40) fallos.push(`${n}: sin pedido de ejemplo`);
  if (!Array.isArray(t.receta) || !t.receta.length) fallos.push(`${n}: sin receta`);
  if (!t.formatos) continue;
  for (const f of ['16:9', '9:16']) if (!t.formatos[f]) fallos.push(`${n}: sin versión ${f}`);
  if (!t.campos || !Object.keys(t.campos).length) fallos.push(`${n}: sin campos rellenables`);
  // Las de planos con nombre (plantillas-a) traen además su hoja y su proyecto de prueba en scripts/plantillas; las de
  // plantillas-b se prueban con sus propios scripts.
  if (!t.planos) continue;
  if (!Array.isArray(t.planos) || t.planos.length < 3) fallos.push(`${n}: menos de 3 planos con nombre`);
  for (const pl of t.planos ?? []) {
    const nombre = pl.split('—')[0].toLowerCase();
    if (!nombres.some((x) => nombre.includes(x))) fallos.push(`${n}: el plano «${pl.slice(0, 40)}» no dice qué plano de cine es (${PLANOS_PLANTILLA.join(', ')})`);
  }
  // Variantes (otra batalla con la misma plantilla): id, título, pedido de ejemplo y también su hoja y su proyecto.
  for (const v of t.variantes ?? []) {
    if (!v.id || !v.titulo || !v.ejemplo || v.ejemplo.length < 40) fallos.push(`${n}: variante «${v.id ?? '?'}» sin id, título o pedido`);
    for (const f of ['16x9', '9x16']) {
      const id = `${t.id}-${v.id}`;
      if (!existsSync(join(RAIZ, 'docs', 'img', `plantilla-${id}-${f}.jpg`))) fallos.push(`${n}: falta docs/img/plantilla-${id}-${f}.jpg`);
      if (!existsSync(join(RAIZ, 'scripts', 'plantillas', 'proyectos', `${id}.${f}.json`))) fallos.push(`${n}: falta scripts/plantillas/proyectos/${id}.${f}.json`);
    }
  }
  for (const f of ['16x9', '9x16']) {
    if (!existsSync(join(RAIZ, 'docs', 'img', `plantilla-${t.id}-${f}.jpg`))) fallos.push(`${n}: falta docs/img/plantilla-${t.id}-${f}.jpg`);
    if (!existsSync(join(RAIZ, 'scripts', 'plantillas', 'proyectos', `${t.id}.${f}.json`))) fallos.push(`${n}: falta scripts/plantillas/proyectos/${t.id}.${f}.json`);
  }
}
for (const f of fallos) console.log(`  MAL  ${f}`);
console.log(fallos.length ? `${fallos.length} fallos en las plantillas` : `${lista.length} plantillas completas`);
process.exit(fallos.length ? 1 : 0);
