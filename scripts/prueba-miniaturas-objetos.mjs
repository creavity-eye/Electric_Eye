// Prueba de las miniaturas de la biblioteca de Objetos (public/objetos/miniaturas/, scripts/miniaturas-objetos.mjs):
//   · cada pieza del catálogo con vista 3D (servidor/catalogo3d.json, sin monumentos) tiene su <clave>.webp y su
//     entrada en indice.json, y no sobra ninguna;
//   · ninguna está casi vacía: al menos un 1 % de píxeles opacos, y la silueta ocupa ≥ 60 % de su lado limitante
//     (el generador encuadra al 80 %) y está centrada (±8 %).
// Lee los WebP con Python + Pillow (un solo proceso). Uso: node scripts/prueba-miniaturas-objetos.mjs
import {spawnSync} from 'node:child_process';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(RAIZ, 'public', 'objetos', 'miniaturas');
const fallos = [];
const claves = JSON.parse(readFileSync(join(RAIZ, 'servidor', 'catalogo3d.json'), 'utf8')).piezas.filter((p) => p.familia !== 'monumento').map((p) => p.clave);
const indice = existsSync(join(DIR, 'indice.json')) ? JSON.parse(readFileSync(join(DIR, 'indice.json'), 'utf8')).piezas ?? {} : {};
const archivos = new Set(readdirSync(DIR).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5)));
for (const k of claves) {
  if (!archivos.has(k)) fallos.push(`${k}: falta ${k}.webp`);
  if (!indice[k]) fallos.push(`${k}: falta en indice.json`);
}
for (const k of archivos) if (!claves.includes(k)) fallos.push(`${k}.webp: no está en el catálogo (bórrala)`);

const py = `
import sys, json
from PIL import Image
out = {}
for k in json.loads(sys.stdin.read()):
    a = Image.open(sys.argv[1] + '/' + k + '.webp').convert('RGBA').split()[3].point(lambda v: 255 if v > 16 else 0)
    w, h = a.size
    bb = a.getbbox()
    cov = a.histogram()[255] / (w * h)
    out[k] = [cov, max((bb[2]-bb[0])/w, (bb[3]-bb[1])/h) if bb else 0, ((bb[0]+bb[2])/2/w - .5) if bb else 1, ((bb[1]+bb[3])/2/h - .5) if bb else 1]
print(json.dumps(out))`;
const presentes = claves.filter((k) => archivos.has(k));
const r = spawnSync('python3', ['-I', '-c', py, DIR], {input: JSON.stringify(presentes), encoding: 'utf8', maxBuffer: 1 << 26});
if (r.status !== 0) fallos.push(`no pude medir los WebP (¿python3 con Pillow?): ${(r.stderr || r.error?.message || '').trim().split('\n').pop()}`);
else
  for (const [k, [cov, relleno, dx, dy]] of Object.entries(JSON.parse(r.stdout))) {
    if (cov < 0.01) fallos.push(`${k}: casi vacía (${(cov * 100).toFixed(1)} % de píxeles)`);
    else if (relleno < 0.6) fallos.push(`${k}: objeto pequeño (ocupa ${(relleno * 100).toFixed(0)} % del lado)`);
    else if (Math.abs(dx) > 0.08 || Math.abs(dy) > 0.08) fallos.push(`${k}: descentrada (${dx.toFixed(2)}, ${dy.toFixed(2)})`);
  }
if (fallos.length) {
  console.log(`✗ Miniaturas de Objetos: ${fallos.length} fallos\n  ${fallos.slice(0, 40).join('\n  ')}\n  Arreglo: npm run dev y luego npm run miniaturas-objetos (o con --todas).`);
  process.exit(1);
}
console.log(`✓ Miniaturas de Objetos: ${claves.length} piezas, todas con su WebP, en el índice, llenas y centradas`);
