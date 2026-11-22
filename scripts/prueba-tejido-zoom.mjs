// Casas generadas del tejido urbano iguales a todos los zooms (17-11, encargo jarkov-marsella-z17). Al servir la cobertura de
// foto hasta z18 (la vista a z17 pide teselas de 256 a z18), el casco de Marsella en satélite y Tierra pasó de filas de casas a
// un cascajo de motas de colores: servidor/pueblo-teselas.mjs medía la orientación de las calles en la tesela de SALIDA y la de
// z18 (~110 m) no llegaba a los 400 m de calles; sin orientación, los lotes giraban con un campo de ángulo alrededor del origen
// del mundo (X ≈ 1,5·10⁷ m: un milésimo de radián son 15 m por metro) y cada píxel caía en otra casa. Ahora la orientación se
// mide en la tesela z14 que contiene a la de salida (igual de z14 a z18) y sin calles el ángulo es uno por tesela z14.
// Sin red: pintarTejido con rasgos sintéticos (sin calles y con una cuadrícula de calles en la tesela z14).
// Uso: node scripts/prueba-tejido-zoom.mjs
import {pintarTejido} from '../servidor/pueblo-teselas.mjs';

let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
const hash = (a, b) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const ruido = (u, v) => {
  const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, s = (t) => t * t * (3 - 2 * t);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return ((a * (1 - s(fu)) + b * s(fu)) * (1 - s(fv)) + (c * (1 - s(fu)) + d * s(fu)) * s(fv)) * 2 - 1;
};
// Marsella (Vieux-Port), donde lo vio el cazador.
const LON = 5.37, LAT = 43.2962;
const tesela = (z) => {
  const n = 2 ** z;
  return [Math.floor(((LON + 180) / 360) * n), Math.floor(((1 - Math.asinh(Math.tan((LAT * Math.PI) / 180)) / Math.PI) / 2) * n)];
};
// Cuadrícula de calles «minor» en coordenadas de tesela z14 (cada 0,1 de tesela ≈ 240 m), girada 20°, en la z14 del sitio y sus
// vecinas: dentro de una tesela z18 (con su margen) caen menos de 400 m de calle; en la z14, kilómetros.
const calles = () => {
  const [x14, y14] = tesela(14), out = [], a = (20 * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  for (let k = -16; k <= 16; k++) for (const eje of [0, 1]) {
    const linea = [];
    for (let t = -40; t <= 40; t++) {
      const p = k * 0.1, q = t * 0.04, u = eje ? p : q, v = eje ? q : p;
      linea.push([x14 + 0.5 + u * ca - v * sa, y14 + 0.5 + u * sa + v * ca]);
    }
    out.push({capa: 'transportation', p: {class: 'minor'}, g: [linea]});
  }
  return out;
};
/** Fracción de píxeles opacos cuyo vecino de la derecha cambia de color más de 40 niveles (motas: > 0,4; casas: < 0,2). */
const motas = (rgba) => {
  let n = 0, d = 0;
  for (let j = 0; j < 256; j++) for (let i = 0; i < 255; i++) {
    const o = (j * 256 + i) * 4;
    if (rgba[o + 3] < 200 || rgba[o + 7] < 200) continue;
    n++;
    if (Math.abs(rgba[o] - rgba[o + 4]) + Math.abs(rgba[o + 1] - rgba[o + 5]) + Math.abs(rgba[o + 2] - rgba[o + 6]) > 40) d++;
  }
  return n ? d / n : 0;
};
const lista = [[0.5, [176, 98, 78]], [0.8, [150, 140, 128]], [1, [205, 200, 190]]];
for (const [nombre, rasgos] of [['sin calles de OSM', null], ['con calles en la tesela z14', calles()]]) {
  // A z15–16 una casa de 8–12 m son 2–4 px y el casco ES grano fino: se juzga desde z17, donde una casa son ≥ 10 px.
  for (const z of [17, 18]) {
    const [x, y] = tesela(z);
    const mEsc = (40075016.686 * Math.cos((LAT * Math.PI) / 180)) / (256 * 2 ** z);
    const r = pintarTejido({z, x, y, rasgos, construido: () => 1, lista, lon: LON, lat: LAT, dosel: () => 0, ruido, mEsc});
    const m = r ? motas(r.rgba) : 1;
    console.log(`${nombre}, z${z}: motas ${m.toFixed(3)}${r?.generadas != null ? ` · orientación ${((r.generadas * 180) / Math.PI).toFixed(1)}°` : ' · sin orientación'}`);
    if (m > 0.25) mal(`${nombre}, z${z}: las casas generadas son motas (${m.toFixed(2)} > 0,25)`);
    if (rasgos && (r?.generadas == null || Math.abs(((r.generadas * 180) / Math.PI) - 20) > 3)) mal(`${nombre}, z${z}: no sigue la orientación de las calles (20°)`);
  }
}
console.log(fallos ? `${fallos} FALLOS` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
