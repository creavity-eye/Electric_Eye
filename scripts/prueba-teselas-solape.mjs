// Teselas solapadas en las capas propias del agua (src/teselas-solape.ts; 12-11, reel Necoclí → ISS t = 27–27,5 s:
// «rectángulo claro con oleaje» sobre el golfo). MapLibre devuelve en getVisibleCoordinates() la tesela madre junto a
// las hijas ya cargadas; agua-viva y costa-viva las pintaban todas y el efecto salía doble en el hueco de cada hija.
// Comprueba: 1) cada tesela recibe exactamente los rectángulos de sus descendientes (y no los de otras ramas ni de otro
// «wrap»); 2) los recortes de madre + hijas cubren cada punto UNA sola vez; 3) las dos capas descartan lo recortado.
// Uso: node scripts/prueba-teselas-solape.mjs
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';

const fallos = [];
const ok = (c, m) => { if (!c) fallos.push(m); };
const js = transformSync(readFileSync(new URL('../src/teselas-solape.ts', import.meta.url), 'utf8'), {loader: 'ts', format: 'esm'}).code;
const {recortesTeselas, MAX_RECORTES} = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

const t = (z, x, y, wrap = 0) => ({wrap, overscaledZ: z, canonical: {z, x, y}});
// Madre z12 (1173, 1950) con 3 de sus 16 nietas z14 cargadas, una hija z13 y teselas de otra rama y de otro wrap.
const madre = t(12, 1173, 1950);
const hija = t(13, 2347, 3900);                 // cuadrante superior derecho de la madre
const nietas = [t(14, 4692, 7800), t(14, 4693, 7801), t(14, 4694, 7800)]; // dos en el cuadrante sup. izq., una en el sup. der.
const ajena = t(14, 4700, 7800);                // de otra madre z12 (1175)
const otroWrap = t(14, 4692, 7800, 1);
const coords = [madre, hija, ...nietas, ajena, otroWrap];
const r = recortesTeselas(coords);
const rects = (c) => { const a = r.get(c), l = []; for (let i = 0; i < MAX_RECORTES; i++) if (a[i * 4] >= 0) l.push([...a.slice(i * 4, i * 4 + 4)]); return l; };
ok(rects(madre).length === 4, `la madre debería recibir 4 recortes (1 hija + 3 nietas), recibe ${rects(madre).length}`);
ok(rects(hija).length === 1, `la hija z13 debería recibir 1 recorte (su nieta), recibe ${rects(hija).length}`);
ok(rects(ajena).length === 0 && rects(otroWrap).length === 0 && nietas.every((n) => rects(n).length === 0), 'teselas sin descendientes no deben recortarse');
// Cada punto de la madre se pinta una sola vez: cuenta cuántas teselas lo dibujan (sin recortar) en una rejilla.
const dentro = (q, u, v) => u >= q[0] && u < q[2] && v >= q[1] && v < q[3];
const cubre = (c, gx, gy) => { // gx, gy en coordenadas de mundo de z14
  const k = 14 - c.canonical.z, n = 2 ** k;
  const u = gx / n - c.canonical.x, v = gy / n - c.canonical.y;
  if (c.wrap !== 0 || u < 0 || v < 0 || u >= 1 || v >= 1) return false;
  return !rects(c).some((q) => dentro(q, u, v));
};
let dobles = 0, huecos = 0;
for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) {
  const gx = 4692 + (i + 0.5) / 16, gy = 7800 + (j + 0.5) / 16; // la madre entera: 4×4 teselas z14
  const n = coords.filter((c) => cubre(c, gx, gy)).length;
  if (n > 1) dobles++;
  if (n < 1) huecos++;
}
ok(dobles === 0, `${dobles} muestras de la madre se pintan dos veces (rectángulo de brillo doble)`);
ok(huecos === 0, `${huecos} muestras de la madre se quedan sin pintar (hueco)`);
// Más descendientes que recortes: se juntan por cuadrantes completos, nunca se abre un hueco.
const todas = [madre];
for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) todas.push(t(14, 4692 + x, 7800 + y));
todas.push(t(15, 9384, 15600));
const r2 = recortesTeselas(todas);
ok(r2.get(todas[0])[0] >= 0, 'con 17 descendientes la madre debería quedar recortada por cuadrantes');
// Las dos capas propias descartan lo recortado.
for (const f of ['src/agua-viva.ts', 'src/costa-viva.ts']) {
  const s = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  ok(/if \(recortado\(v_\w+\)\) discard;/.test(s) && /recortesTeselas\((\[\.\.\.)?coords[,)]/.test(s) && /u_recortes/.test(s), `${f} no recorta las teselas solapadas`);
}
if (fallos.length) {
  console.log(`FALLOS (${fallos.length}):\n- ${fallos.join('\n- ')}`);
  process.exit(1);
}
console.log('OK · teselas solapadas: cada punto del agua se pinta una sola vez (madre + hijas + nietas)');
