// Noche a escala de región y ciudad (src/luces-noche.ts; encargo estilos-noche-z10, 15-11). Comprueba sin navegador:
//  1. el Black Marble (~500 m: nivel 8 = 1:1 en el cuadro z6) no sale como imagen más allá de su dato: a z ≥ 9 solo la
//     envolvente (opacidad ≤ 0,35, brillo ≤ 0,55: ×16 a z10 quemaba Nueva York a blanco) y nada desde z13,5;
//  2. TODAS las capas del Black Marble de src/estilos.ts (luces y noche dramática) llevan esa opacidad, y los círculos de
//     ciudad de Natural Earth se van con él;
//  3. el color de la luz cae en el de las fotos de la ISS de Nueva York (R/B 1,06–1,79) y ninguna calle va a pleno;
//  4. la luna empieza a la ganancia del suelo del propio Black Marble y no pasa de la luna llena de ISS023 a z ≥ 9;
//  5. productoRampas multiplica bien dos rampas por zoom.
// El barrido rápido de la puerta (scripts/qa/cazar.mjs --global --rapida, RAPIDOS_NOCHE) lo comprueba con píxeles.
import {buildSync} from 'esbuild';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'luces-noche-'));
const sal = join(dir, 'l.mjs');
buildSync({entryPoints: ['src/luces-noche.ts'], bundle: true, format: 'esm', platform: 'node', outfile: sal, logLevel: 'silent'});
const L = await import(pathToFileURL(sal).href);
rmSync(dir, {recursive: true, force: true});

let mal = 0;
const ok = (c, m) => { console.log(`${c ? 'BIEN' : 'MAL '} ${m}`); if (!c) mal++; };
/** Valor de ['interpolate', ['linear'], ['zoom'], z0, v0, …] en z. */
const en = (exp, z) => {
  const p = exp.slice(3);
  if (z <= p[0]) return p[1];
  for (let i = 2; i < p.length; i += 2) if (z <= p[i]) return p[i - 1] + (p[i + 1] - p[i - 1]) * (z - p[i - 2]) / (p[i] - p[i - 2]);
  return p[p.length - 1];
};

// 1. Black Marble.
const op = L.opacidadBlackMarble(), br = L.brilloBlackMarble();
ok(en(op, 6) === 1 && en(op, 7) === 1, `Black Marble entero hasta z7 (z6: ${en(op, 6)})`);
ok([9, 10, 12].every((z) => en(op, z) <= 0.35), `a z9–12 solo envolvente (z10: ${en(op, 10).toFixed(2)} ≤ 0,35)`);
ok(en(op, 13.5) === 0 && en(op, 17) === 0, 'nada desde z13,5');
ok(en(br, 10) <= 0.55, `brillo comprimido a z10 (${en(br, 10)} ≤ 0,55: el centro saturado no quema a blanco)`);
ok(en(L.opacidadCiudadesNE(1), 9) === 0, 'círculos de ciudad de Natural Earth fuera a z9');

// 2. Fuente de los estilos: toda capa del Black Marble lleva la opacidad del relevo.
const fuente = readFileSync(process.env.FUENTE ?? 'src/estilos.ts', 'utf8');
const capasBM = [...fuente.matchAll(/\{id: 'luces-nasa'[\s\S]*?\}\}\);/g)].map((m) => m[0]);
ok(capasBM.length >= 2 && capasBM.every((c) => c.includes('opacidadBlackMarble()') && c.includes('brilloBlackMarble()')),
  `las ${capasBM.length} capas del Black Marble (luces, noche dramática) usan opacidadBlackMarble y brilloBlackMarble`);
ok(!/'raster-contrast': 0\.2, 'raster-saturation': 0\.15/.test(fuente), 'sin el contraste que recortaba a negro el suelo del Black Marble');
ok(/capasLucesCiudad\(/.test(fuente) && /integrarNoche\(capas, sources, id, o\)/.test(fuente), 'las luces de OSM se integran en el estilo');

// 3. Color y brillo de las calles.
const rb = (h) => parseInt(h.slice(1, 3), 16) / parseInt(h.slice(5, 7), 16);
for (const [n, c] of [['calle', L.LUZ_CALLE], ['halo', L.LUZ_HALO], ['tejido', L.LUZ_TEJIDO]]) {
  ok(rb(c) >= 1.06 && rb(c) <= 2.2, `luz ${n} ${c}: R/B ${rb(c).toFixed(2)} (ISS Nueva York 1,06–1,79; halo de sodio hasta 2,2)`);
}
const capas = L.capasLucesCiudad('ee-ciudad', 1);
const nucleos = capas.filter((c) => c.id.startsWith('luces-calle-'));
ok(nucleos.length === 5 && nucleos.every((c) => Math.max(...c.paint['line-opacity'].slice(3).filter((_, i) => i % 2)) < 0.9),
  'ninguna clase de calle a pleno (entre ciudades casi nada está alumbrado)');
// La luz urbana de región (16-11) es un ráster del servidor con su propia fuente (scripts/prueba-luz-urbana.mjs).
ok(capas.filter((c) => c.id !== 'luces-urbanas').every((c) => c.source === 'ee-ciudad' && (c.minzoom ?? 0) >= L.LUCES_INI - 0.02)
  && capas.some((c) => c.id === 'luces-urbanas' && c.source === L.FUENTE_LUZ_URBANA && c.minzoom >= L.LUCES_INI),
  'todas de la fuente de la ciudad (o la luz urbana de región, la suya) y desde el relevo');

// 4. Luna.
const luna = L.capasLuna('luces', [[7, 0], [8.8, 1]]);
const g = luna[1].paint['raster-brightness-max'];
ok(luna.length === 2 && en(g, 5) <= 0.35 && en(g, 10) <= 0.65, `luna de luces: ganancia ${en(g, 5)} de lejos, ${en(g, 10)} de cerca`);
ok(L.capasLuna('atlas', [[0, 1]]).length === 0, 'sin luna fuera de los estilos de noche');

// 5. Producto de rampas.
const p = L.productoRampas([[0, 0], [10, 1]], [[5, 1], [10, 0]]);
ok(JSON.stringify(p) === JSON.stringify([[0, 0], [5, 0.5], [10, 0]]), `productoRampas ${JSON.stringify(p)}`);

console.log(mal ? `${mal} comprobaciones fallan` : 'TODO BIEN: noche a escala de región y ciudad');
process.exit(mal ? 1 : 0);
