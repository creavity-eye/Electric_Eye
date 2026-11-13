#!/usr/bin/env node
// Blancos fílmicos (13-11): la curva fílmica del mapa (curvaFilmica, src/lente-mapa.ts) lleva el 1,0 a 0,875 para no
// quemar la tierra, y así NINGUNA luz del reel llegaba a blanco: el núcleo de las llamas medía 0,00 en todos los
// fotogramas (execution/medir_llama.py; referentes del IFT-5 con la tobera a la vista 0,61–0,99). Arreglo general: lo que
// EMITE (núcleo de llama, marcado con el alfa ALFA_EMISION en el pase de marca de src/luz-piezas3d.ts) sube su exposición y
// pasa por un hombro con techo 1,0 (emisionFilmica); lo demás conserva el techo calibrado. Esta prueba (sin navegador):
//  1. La tierra no cambia: curvaFilmica(1) sigue en 0,875 y lo tenue de una llama (luminancia ≤ 0,5) no se toca (w = 0).
//  2. El núcleo (lo más claro que deja el etalonaje de foto, tope 232/255) llega a blanco (≥ 250/255, saturación ≤ 0,05)
//     y el cuerpo amarillo y la cola naranja siguen con color (no una llama blanca entera).
//  3. Hombro físico: monótono, sin pasar de 1,0, sin saltos en una rampa de luminancia (≤ 6 niveles por nivel de entrada).
//  4. Mismo cálculo en las tres rutas: sombreador de la película (FS), compositor GPU (src/compositor-gl.ts) y CPU; la
//     marca la escribe el sombreador de la llama (EMISION_MARCA) y el pase de marca la pide siempre que haya película.
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-blancos-filmicos.mjs
import {readFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const {curvaFilmica, emisionFilmica, hombroEmision, pesoEmision, G_EMISION} = await import(join(RAIZ, 'src/lente-mapa.ts'));
let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };
// Paso final de la película: luces muy altas hacia el blanco (AgX), como en FS.
const agx = ([r, g, b]) => {
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (Y <= 200 / 255) return [r, g, b];
  const a = Math.min(0.5, (Y - 200 / 255) / (110 / 255));
  return [r + (Y - r) * a, g + (Y - g) * a, b + (Y - b) * a];
};
const neutra = (c) => c.map(curvaFilmica);
const filmar = (c255, e = 1) => { // película de un píxel marcado con peso de emisión e (curva neutra + emisión)
  const x = c255.map((v) => v / 255), n = neutra(x), {rgb, w} = emisionFilmica(...x);
  return agx(n.map((v, i) => v + (rgb[i] - v) * e * w));
};
const sat = (c) => (Math.max(...c) - Math.min(...c)) / Math.max(1e-6, Math.max(...c));
const a255 = (c) => c.map((v) => Math.round(v * 255));

// ── 1. La tierra conserva su techo ────────────────────────────────────────────────────────────────────────────────
ok(Math.abs(curvaFilmica(1) - 0.875) < 0.002, `la curva de la tierra sigue con su techo calibrado: 1,0 → ${curvaFilmica(1).toFixed(3)}`);
for (const c of [[150, 60, 20], [200, 90, 30], [120, 120, 110]]) {
  const {w} = emisionFilmica(...c.map((v) => v / 255));
  ok(w === 0, `lo tenue (luminancia ≤ 0,5) sigue la curva de siempre aunque esté marcado: ${c} → w = ${w}`);
}
ok(pesoEmision(255) === 0 && pesoEmision(254) === 0 && pesoEmision(253) === 0 && pesoEmision(250) === 1,
  'solo el alfa de emisión (250) cuenta: piezas 3D (254) y calcos (253) no son emisión');

// ── 2. Núcleo blanco, cuerpo y cola con color ─────────────────────────────────────────────────────────────────────
const nucleo = filmar([232, 230, 214]);
ok(Math.min(...a255(nucleo)) >= 250 && sat(nucleo) <= 0.05, `el núcleo (tope del etalonaje 232/255) llega a blanco: ${a255(nucleo)} `
  + `(sin emisión: ${a255(agx(neutra([232, 230, 214].map((v) => v / 255))))})`);
const blanco = filmar([255, 255, 255]);
ok(Math.min(...a255(blanco)) >= 253, `una fuente a 1,0 llega a ${a255(blanco)} (antes ${a255(agx(neutra([1, 1, 1])))})`);
const amarillo = filmar([232, 185, 70]);
ok(sat(amarillo) >= 0.25, `el cuerpo amarillo sigue amarillo: ${a255(amarillo)} (saturación ${sat(amarillo).toFixed(2)} ≥ 0,25)`);
const naranja = filmar([215, 110, 35]);
ok(sat(naranja) >= 0.6, `la cola naranja sigue naranja: ${a255(naranja)} (saturación ${sat(naranja).toFixed(2)})`);

// ── 3. Hombro físico ───────────────────────────────────────────────────────────────────────────────────────────────
let mono = true, techo = 0;
for (let x = 0; x <= 4; x += 0.005) {
  const y = hombroEmision(x), y2 = hombroEmision(x + 0.005);
  if (y2 < y - 1e-9) mono = false;
  techo = Math.max(techo, y);
}
ok(mono && techo <= 1, `hombro de emisión monótono y con techo 1,0 (máx ${techo.toFixed(4)})`);
ok(hombroEmision(G_EMISION * 232 / 255) >= 0.99, `con la exposición de la fuente (×${G_EMISION}) el tope del etalonaje sale a ${(hombroEmision(G_EMISION * 232 / 255) * 255).toFixed(1)}/255`);
let salto = 0;
for (let i = 40; i < 232; i++) { // rampa de un color de llama (de rojo oscuro a blanco cálido)
  const c = (k) => [k, Math.min(232, k * 0.9), Math.min(232, k * 0.7)];
  const a = a255(filmar(c(i))), b = a255(filmar(c(i + 1)));
  salto = Math.max(salto, ...a.map((v, j) => Math.abs(b[j] - v)));
}
ok(salto <= 6, `sin escalones en la rampa de una llama: salto máximo ${salto} niveles por nivel de entrada (≤ 6)`);

// ── 4. Mismo cálculo en todas las rutas ─────────────────────────────────────────────────────────────────────────────
const lm = readFileSync(join(RAIZ, 'src/lente-mapa.ts'), 'utf8');
const cg = readFileSync(join(RAIZ, 'src/compositor-gl.ts'), 'utf8');
const ll = readFileSync(join(RAIZ, 'src/llama-incandescente.ts'), 'utf8');
const lp = readFileSync(join(RAIZ, 'src/luz-piezas3d.ts'), 'utf8');
const ca = readFileSync(join(RAIZ, 'src/capas.ts'), 'utf8');
const hombroGLSL = /\.018 \+ pow\(x \/ \.06, 1\.6\) \* \(\.06 - \.018\) : x; return y > \.7 \? \.7 \+ \.3 \* \(1\. - exp\(-\(y - \.7\) \/ \.3\)\) : y;/;
const lc = readFileSync(join(RAIZ, 'src/lente-cine.ts'), 'utf8');
ok(hombroGLSL.test(lm) && hombroGLSL.test(cg) && hombroGLSL.test(lc), 'el hombro de emisión es el mismo en la película (FS), el compositor GPU y la película 3D (src/lente-cine.ts)');
ok(/smoothstep\(0\.93, 0\.99, dot\(c,/.test(lc), 'película 3D: lo que el tone mapping ya lleva al blanco (≥ 0,93, solo fuentes HDR) pasa por el hombro de emisión');
const pesoGLSL = /clamp\(\(252\.5 - texture\(mascara, uv\)\.a \* 255\.\) \/ 2\., 0\., 1\.\)/;
const rampaGLSL = /clamp\(\(dot\((t\.rgb|c), vec3\(\.2126, \.7152, \.0722\)\) - \.5\) \/ \.35, 0\., 1\.\)/;
ok(pesoGLSL.test(lm) && pesoGLSL.test(cg) && rampaGLSL.test(lm) && rampaGLSL.test(cg) && /G_EMISION\.toFixed\(2\)/.test(lm) && /G_EMISION\.toFixed\(2\)/.test(cg),
  'peso de emisión, rampa de luminancia y exposición iguales en FS y en el compositor GPU');
ok(/pesoEmision\(ma\[i \+ 3\]\)/.test(lm) && /emisionFilmica\(r0 \/ 255, g0 \/ 255, b0 \/ 255\)/.test(lm), 'la ruta de CPU usa emisionFilmica y pesoEmision');
ok(/#ifdef EMISION_MARCA[\s\S]*250\.0 \/ 255\.0/.test(ll), 'el sombreador de la llama escribe la marca de emisión (alfa 250) en su pase de marca');
const ea = readFileSync(join(RAIZ, 'src/efectos-ataque.ts'), 'utf8');
ok((ea.match(/#ifdef EMISION_MARCA/g) ?? []).length >= 2 && /uLuzPropia && !\(s\.uniforms\.uLuzPropia\.value > 0\.5\)\) return null/.test(lp),
  'fuego y explosiones (partículas y estelas con luz propia) también marcan su emisión; el humo no');
ok(/ALFA_EMISION = 250 \/ 255/.test(lp) && /MinEquation/.test(lp) && /AdditiveBlending\) ocultos\.push/.test(lp),
  'el pase de marca usa mezcla MIN para la emisión y deja fuera lo aditivo (los halos no borran la marca del núcleo)');
ok(/fijarSolPiezas\([^;]*peli\)/.test(ca), 'con película la emisión se marca siempre, no solo a la hora dorada (src/capas.ts)');

console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
