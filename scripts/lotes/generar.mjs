// Lote de proyectos a partir de un CSV/JSON (encargo K, Fase 2). Ver servidor/lotes.mjs para el formato de las filas.
//   node scripts/lotes/generar.mjs lote.csv [--salida carpeta] [--encolar]
// Escribe en la carpeta (por defecto <lote>-proyectos junto al CSV) NN-tema.<16x9|9x16>.json + informe.csv + informe.md.
// --encolar manda los proyectos que pasan revisarProyecto a la cola de render de Electric Eye (si está abierto); los
// vídeos se renderizan en el PC del usuario, nunca aquí.
import {basename, dirname, join, resolve} from 'node:path';
import {encolarLote, generarLote, leerLote} from '../../servidor/lotes.mjs';

const args = process.argv.slice(2);
const ruta = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--salida');
if (!ruta) {
  console.log('Uso: node scripts/lotes/generar.mjs lote.csv [--salida carpeta] [--encolar]');
  process.exit(1);
}
const iS = args.indexOf('--salida');
const salida = resolve(iS >= 0 ? args[iS + 1] : join(dirname(resolve(ruta)), basename(ruta).replace(/\.(csv|json)$/i, '') + '-proyectos'));
// revisarProyecto y evaluarDireccion viven en servidor/mcp.mjs (que al importarse abre su transporte stdio: por eso
// el proceso termina con process.exit).
const {revisarProyecto, evaluarDireccion} = await import('../../servidor/mcp.mjs');
const lote = await generarLote(leerLote(resolve(ruta)), {salida, revisar: (p) => revisarProyecto(p), evaluar: evaluarDireccion});
for (const r of lote.resultados) {
  console.log(`${r.n} ${r.estado === 'listo' ? 'ok   ' : r.estado === 'error' ? 'ERROR' : 'AVISO'} ${r.tema} · ${r.plantilla} ${r.formato}` +
    ` · nota ${r.nota ?? '—'}${r.avisos.length ? '\n     ' + r.avisos.join('\n     ') : ''}`);
}
console.log(`\nProyectos e informe (informe.md, informe.csv) en ${salida}`);
if (args.includes('--encolar')) console.log((await encolarLote(lote)).mensaje);
process.exit(0);
