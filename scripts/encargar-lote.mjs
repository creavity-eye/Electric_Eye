// Encarga de una vez el render de varios proyectos (p. ej. los escenarios en horizontal y vertical) a la cola de
// Electric Eye, que debe estar abierto (npm run iniciar). Cada vídeo va a
// <salidas>/Escenarios/<NN Nombre>/<Nombre> · <Horizontal|Vertical>.mp4
//   node scripts/encargar-lote.mjs <carpeta con NN-id.16x9.json y NN-id.9x16.json> [--solo 01,04] [--ver]
// --ver solo enseña lo que encargaría. La cola se consulta en http://127.0.0.1:5174/api/render/cola.
import {readdirSync, readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';

const args = process.argv.slice(2);
const carpeta = args.find((a) => !a.startsWith('--'));
if (!carpeta) {
  console.log('Uso: node scripts/encargar-lote.mjs <carpeta de proyectos> [--solo 01,04] [--ver]');
  process.exit(1);
}
const iSolo = args.indexOf('--solo');
const solo = iSolo >= 0 ? new Set(String(args[iSolo + 1] ?? '').split(',').map((n) => n.padStart(2, '0'))) : null;
const PUERTO_WEB = Number(process.env.EE_PUERTO_WEB ?? 5174);

const proyectos = [];
for (const f of readdirSync(resolve(carpeta)).filter((x) => /^\d+-.+\.json$/i.test(x)).sort()) {
  const n = f.match(/^(\d+)-/)[1].padStart(2, '0');
  if (solo && !solo.has(n)) continue;
  let p;
  try {
    p = JSON.parse(readFileSync(join(resolve(carpeta), f), 'utf8'));
  } catch (e) {
    console.log(`  Me salto ${f}: no es un proyecto válido (${e.message})`);
    continue;
  }
  // "El mundo en 2026 (9:16)" → "El mundo en 2026": la carpeta es la misma para las dos versiones.
  const titulo = String(p.nombre ?? f).replace(/\s*\(\s*\d+\s*[:x×]\s*\d+\s*\)\s*$/, '').trim();
  const vertical = p.alto > p.ancho;
  proyectos.push({proyecto: p, anchoCss: vertical ? 303.75 : 960, escenario: {n, titulo}});
  console.log(`  ${n} ${titulo} · ${vertical ? 'Vertical' : 'Horizontal'} (${p.duracion} s)`);
}
if (!proyectos.length) {
  console.log('No hay proyectos que encargar.');
  process.exit(1);
}
if (args.includes('--ver')) process.exit(0);

const r = await fetch(`http://127.0.0.1:${PUERTO_WEB}/api/render/lote`, {method: 'POST', headers: {'Content-Type': 'application/json'},
  body: JSON.stringify({proyectos})}).catch((e) => ({ok: false, status: 0, text: async () => e.message}));
if (!r.ok) {
  console.log(`No pude encargar el lote (${r.status}): ${await r.text()}. ¿Está Electric Eye abierto?`);
  process.exit(1);
}
const {trabajos, cola} = await r.json();
for (const t of trabajos) console.log(`  ${t.fase === 'rechazado' ? '✗' : '✓'} ${t.archivo ?? t.titulo ?? ''} ${t.error ?? t.estimado?.texto ?? ''}`);
console.log(`\nEn cola: ${trabajos.filter((t) => t.fase !== 'rechazado').length} vídeos · todo listo en ≈ ${Math.round((cola.restanteTotal ?? 0) / 60)} min (estimado).`);
