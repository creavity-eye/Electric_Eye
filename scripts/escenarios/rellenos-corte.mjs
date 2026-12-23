// Aplica a las fichas ya generadas de la galería (public/escenarios/*.9x16.json) la regla de servidor/rellenos-corte.mjs
// que generar.mjs aplica al generarlas: los rellenos que entran en los últimos 1,6 s de un plano entran con el corte, salvo
// si eso trae avisos de cámara nuevos. Idempotente. Sirve para no regenerar la galería entera cuando solo cambia esta regla
// (23-12: generar.mjs de main ya no reproducía las fichas subidas y dejaba 5 rótulos cortos de lectura; ver CLAUDE.md).
// Uso: node scripts/escenarios/rellenos-corte.mjs [--comprobar]
import {readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {avisosReel} from '../../servidor/planos-cine.mjs';
import {conZonaEpoca} from '../../servidor/zona-epoca.mjs';
import {rellenosConElCorte} from '../../servidor/rellenos-corte.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = join(RAIZ, 'public', 'escenarios');
const soloComprobar = process.argv.includes('--comprobar');
const etiquetas = JSON.parse(readFileSync(join(RAIZ, 'public', 'data', 'paises-etiquetas.geojson'), 'utf8')).features;
const PUNTO_PAIS = new Map(etiquetas.map((f) => [f.properties.iso, f.geometry.coordinates]));
const lugar = conZonaEpoca((iso) => PUNTO_PAIS.get(iso));
let cambian = 0;
for (const f of readdirSync(DIR).filter((x) => x.endsWith('.9x16.json')).sort()) {
  const p = JSON.parse(readFileSync(join(DIR, f), 'utf8'));
  const r = rellenosConElCorte(p, {avisos: (q) => avisosReel(q, {lugarPais: lugar})});
  if (!r.movidos && !r.quedan.length) continue;
  console.log(`${f}: ${r.movidos} rellenos entran con su corte${r.quedan.length ? `; se quedan (avisos nuevos): ${r.quedan.map((g) => `${g.ids.length} en ${g.corte} s`).join(', ')}` : ''}`);
  if (r.movidos) {
    cambian++;
    if (!soloComprobar) writeFileSync(join(DIR, f), `${JSON.stringify({...p, elementos: r.elementos}, null, 1)}\n`);
  }
}
console.log(`${cambian} fichas ${soloComprobar ? 'cambiarían' : 'cambiadas'}`);
process.exit(soloComprobar && cambian ? 1 : 0);
