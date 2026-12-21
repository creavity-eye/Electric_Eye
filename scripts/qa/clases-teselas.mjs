// Clases de ESA WorldCover de una lista de teselas (servidor/cobertura-teselas.mjs clasesTesela, 512 × 512, índices de
// src/coberturas.ts: 1 árboles · 2 matorral · 3 pasto · 4 cultivo · 5 construido · 6 suelo desnudo…), para las calibraciones
// en Python (execution/calibrar_color_campo.py). Escribe <dir>/<z>-<x>-<y>.bin (bytes sin comprimir).
// Uso: node scripts/qa/clases-teselas.mjs <dir> z/x/y [z/x/y…]
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {clasesTesela} from '../../servidor/cobertura-teselas.mjs';

const [dir, ...teselas] = process.argv.slice(2);
mkdirSync(dir, {recursive: true});
let mal = 0;
for (const t of teselas) {
  const [z, x, y] = t.split('/').map(Number);
  const c = await clasesTesela(z, x, y);
  if (!c) { mal++; console.error(`sin clases ${t}`); continue; }
  writeFileSync(join(dir, `${z}-${x}-${y}.bin`), Buffer.from(c));
}
process.exit(mal ? 1 : 0);
