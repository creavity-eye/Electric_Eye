// Fuentes locales (15-11, barrido de los 16 estilos): el estilo «calles» tomaba los glifos de OpenFreeMap, que no tiene
// «Noto Sans Medium» (la de nuestros rótulos), y cada rótulo propio daba 404 en consola. Comprueba, sin navegador:
//  1. toda fuente que declara src/estilos.ts (FUENTE_* y las del estilo de calles tras el cambio) existe en public/fonts;
//  2. «calles» no vuelve a usar los glifos de OpenFreeMap (glyphs = estiloCallesCache.glyphs);
//  3. las fuentes de OpenFreeMap que no tenemos se cambian por una local (Bold → Medium).
import {existsSync, readFileSync} from 'node:fs';

const fallos = [];
const ok = (c, m) => { console.log(`${c ? 'ok   ' : 'FALLO'} ${m}`); if (!c) fallos.push(m); };
const src = readFileSync('src/estilos.ts', 'utf8');

const nombres = new Set();
for (const m of src.matchAll(/export const FUENTE_[A-Z_]+ = \[([^\]]+)\]/g)) {
  for (const n of m[1].matchAll(/'([^']+)'/g)) nombres.add(n[1]);
}
ok(nombres.size >= 5, `src/estilos.ts declara sus fuentes (${nombres.size})`);
for (const n of nombres) ok(existsSync(`public/fonts/${n}/0-255.pbf`), `«${n}» está en public/fonts`);

ok(!/glyphs\s*=\s*estiloCallesCache\.glyphs/.test(src), '«calles» usa los glifos locales, no los de OpenFreeMap');
// Las del estilo liberty de OpenFreeMap (Regular, Italic, Bold): las dos primeras locales; Bold se cambia.
for (const n of ['Noto Sans Regular', 'Noto Sans Italic']) ok(existsSync(`public/fonts/${n}/0-255.pbf`), `liberty: «${n}» está en local`);
ok(/'Noto Sans Bold'[^\n]*FUENTE_MEDIA\[0\]/.test(src), 'liberty: «Noto Sans Bold» se cambia por la Medium local');

console.log(fallos.length ? `\n${fallos.length} FALLO(S)` : '\nTODO BIEN');
process.exit(fallos.length ? 1 : 0);
