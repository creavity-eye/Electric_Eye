// Genera docs/ESCALA-REAL-INVENTARIO.md: cada pieza 3D del catálogo con su ficha (L × An × Al, m), su fuente, la medida
// que manda la escala y la corrección por eje aplicada (de .tmp/medidas.json, que escribe scripts/escala/explorar.mjs).
// Uso: node scripts/escala/explorar.mjs && node scripts/escala/inventario.mjs
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cat = JSON.parse(readFileSync(join(RAIZ, 'servidor', 'catalogo3d.json'), 'utf8')).piezas;
const med = new Map(JSON.parse(readFileSync(join(RAIZ, '.tmp', 'medidas.json'), 'utf8')).map((x) => [x.c, x]));
const SIN_FICHA = new Set(Object.keys(JSON.parse(readFileSync(join(RAIZ, 'src', 'catalogo3d.ts'), 'utf8')
  .match(/MEDIDAS_SIN_FICHA[^=]*= (\{[\s\S]*?\n\});/)[1].replace(/'/g, '"').replace(/([{,]\s*)([a-z][a-z0-9-]*)\s*:/gi, '$1"$2":').replace(/,\s*\}/, '}'))));
const MORRO = new Set(['blindado', 'lanzador', 'defensa', 'misil', 'buque', 'submarino', 'avion', 'helicoptero', 'dron', 'locomotora', 'vagon', 'coche', 'mercante']);
const n = (v) => (Math.round(v * 100) / 100).toLocaleString('es-ES');
const filas = [];
let corregidas = 0;
for (const p of cat) {
  const m = med.get(p.clave);
  const manda = !p.metros ? '—' : MORRO.has(p.tipo) ? 'largo' : ['largo', 'ancho', 'alto'][p.metros.indexOf(Math.max(...p.metros))] ?? 'mayor';
  const fuente = SIN_FICHA.has(p.clave) ? 'MEDIDAS_SIN_FICHA (docs/ESCALA-REAL.md §3)'
    : p.fuente ? p.fuente.replace(/\|/g, '/').slice(0, 90) : 'ficha del catálogo (constructor citado en src/)';
  let corr = '';
  if (m?.aj && m.aj.eje.some((x) => x !== 1)) {
    corregidas++;
    const [ex, , ez] = m.aj.eje;
    const a = m.aj.antes;
    corr = `ancho ${n(a[1])} → ${n(p.metros[1])} m (${ex > 1 ? '+' : ''}${n((ex - 1) * 100)} %)${ez !== 1 ? `; alto ${n(a[2])} → ${n(p.metros[2])} m` : ''}`;
  }
  filas.push(`| ${p.clave} | ${p.nombre.replace(/\|/g, '/')} | ${p.tipo} | ${p.metros ? p.metros.map(n).join(' × ') : '—'} | ${manda} | ${corr} | ${fuente} |`);
}
writeFileSync(join(RAIZ, 'docs', 'ESCALA-REAL-INVENTARIO.md'), `# Inventario de la escala real de las piezas 3D

Generado por \`scripts/escala/inventario.mjs\` (no editar a mano). Regla y motivos: [ESCALA-REAL.md](ESCALA-REAL.md).
${cat.length} piezas; ${corregidas} con corrección por eje (envergadura o manga) además de la medida que manda, que es
exacta en todas. Ficha = [largo, ancho, alto] en metros (en piezas sin morro, medidas horizontales de la planta).

| Clave | Pieza | Tipo | Ficha L × An × Al (m) | Manda | Corrección aplicada (antes → después) | Fuente de las medidas |
|---|---|---|---|---|---|---|
${filas.join('\n')}
`);
console.log(`docs/ESCALA-REAL-INVENTARIO.md: ${cat.length} piezas, ${corregidas} corregidas por eje`);
