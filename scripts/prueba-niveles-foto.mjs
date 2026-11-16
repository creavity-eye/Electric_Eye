// Exposición de Satélite y Tierra (niveles de cámara, src/curva-foto.ts rectaNiveles, que usa lutNiveles de src/overlay.ts)
// sobre muestras REALES (scripts/qa/referencias-foto, EOX y Esri en la geometría del barrido global).
// 17-11: la selva del Congo salía ×0,5 más oscura que la foto real (satélite z10 0,096 y tierra 0,092 frente a EOX 0,186 y
// Esri 0,166) y el Sahara de Tamanrasset ×0,3 (0,235 frente a 0,72 / 0,59): los niveles llevaban el p2 de CUALQUIER escena a
// 0,025, es decir, restaban la luz de una escena plana sin negro. Comprueba:
//  1) en ninguna escena real la recta baja la mediana (la luz media de la foto) más de 0,005 ni la media más del 3 %;
//  2) con sombra y nieve (Alpes de Chamonix a z10) oscurecidas por las sombras del relieve (×0,82), la nieve vuelve al blanco
//     (p95 ≥ 0,9: lo que pedía la regla del 11-11);
//  3) sin quemar lo claro: el blanco (≥ 0,995) no crece más de un punto (el p99 no pasa de 0,98 o de donde ya estaba);
//  4) la recta de antes (p2 → 0,025 sin pivote) FALLA en la selva y el Sahara (malo conocido: la prueba lo distingue).
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-niveles-foto.mjs
import {execFileSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {rectaNiveles} from '../src/curva-foto.ts';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const DIR = `${raiz}scripts/qa/referencias-foto/`;
let fallos = 0;
const ok = (c, m) => { console.log(`${c ? 'ok   ' : 'FALLA'} ${m}`); if (!c) fallos++; };

/** Luminancias (Rec. 709, 0–1) ordenadas de una muestra. */
const luminancias = (ruta) => Float32Array.from(JSON.parse(execFileSync('python3', ['-c', `
import json, sys
import numpy as np
from PIL import Image
a = np.asarray(Image.open(sys.argv[1]).convert('RGB'), dtype=np.float64)
print(json.dumps([round(float(v), 5) for v in (a @ [0.2126, 0.7152, 0.0722] / 255).ravel()]))`, ruta], {encoding: 'utf8', maxBuffer: 1 << 26}))).sort();
/** Aplica la recta como la tabla de lutNiveles (8 bits por canal; en luminancia es la misma recta). */
const aplicar = (lums, r) => r ? lums.map((v) => Math.min(1, Math.max(0, Math.round((v * r.gan + r.off) * 255) / 255))).sort() : lums;
const pct = (a, q) => a[Math.min(a.length - 1, Math.floor(q * a.length))];
const media = (a) => a.reduce((s, v) => s + v, 0) / a.length;
/** La recta del 11-11 (sin pivote): malo conocido. */
const rectaAntes = (lums) => {
  const n = lums.length, lo = lums[Math.floor(n * 0.02)], hi = lums[Math.floor(n * 0.95)];
  const gan = Math.min(1.25, (0.98 - 0.025) / Math.max(0.05, hi - lo));
  return gan <= 1.01 ? null : {gan, off: 0.025 - lo * gan};
};

const archivos = readdirSync(DIR).filter((f) => f.endsWith('.jpg')).sort();
ok(archivos.length >= 8, `${archivos.length} muestras reales`);
for (const f of archivos) {
  const L = luminancias(DIR + f);
  const r = rectaNiveles(L), d = aplicar(L, r);
  const m0 = pct(L, 0.5), m1 = pct(d, 0.5), a0 = media(L), a1 = media(d);
  console.log(`      ${f}: mediana ${m0.toFixed(3)} → ${m1.toFixed(3)} · media ${a0.toFixed(3)} → ${a1.toFixed(3)} · p2–p95 ${pct(d, 0.02).toFixed(3)}–${pct(d, 0.95).toFixed(3)}`);
  ok(m1 >= m0 - 0.005, `${f}: la mediana no baja (${m0.toFixed(3)} → ${m1.toFixed(3)})`);
  ok(a1 >= a0 * 0.97, `${f}: la media no baja más del 3 % (${a0.toFixed(3)} → ${a1.toFixed(3)})`);
  const q0 = L.filter((v) => v >= 0.995).length / L.length, q1 = d.filter((v) => v >= 0.995).length / d.length;
  ok(q1 <= q0 + 0.01, `${f}: no quema lo claro (blanco ${(q0 * 100).toFixed(1)} % → ${(q1 * 100).toFixed(1)} %)`);
  if (/alpes-chamonix-z10/.test(f)) {
    // La foto real ya va de la sombra a la nieve (p2 0,05, p95 0,95: la recta no hace nada). Con las sombras del relieve
    // encima (la luz del relieve multiplica: ×0,82 en la nieve al sol bajo) la recta devuelve la nieve al blanco.
    const S = L.map((v) => v * 0.82), dS = aplicar(S, rectaNiveles(S));
    ok(pct(dS, 0.95) >= 0.9, `${f} con el relieve encima: la nieve vuelve al blanco (p95 ${pct(S, 0.95).toFixed(3)} → ${pct(dS, 0.95).toFixed(3)})`);
  }
  if (/selva-congo-z10|sahara-tamanrasset-z10/.test(f)) {
    const v = aplicar(L, rectaAntes(L));
    ok(pct(v, 0.5) < m0 * 0.75, `${f}: la recta de antes la oscurecía (malo conocido: mediana ${m0.toFixed(3)} → ${pct(v, 0.5).toFixed(3)})`);
  }
}
console.log(fallos ? `${fallos} FALLOS` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
