// Someras con borde definido a escala de región (15-11, barrido de los 16 estilos): la franja de aguas someras de la cobertura
// (servidor/cobertura-teselas.mjs, pintarOrilla) se fundía en sus 1,6 km enteros y a z10–11 cada islote o bahía era un halo
// celeste borroso (hipsométrico, grabado, documental y noche: «nubes sobre el mar»). Sin navegador: costa recta sintética,
// ancho del fundido (alfa 0,9 → 0,1) en píxeles de tesela. Debe ser ≤ 10 px a z10–11 (antes ~20) y seguir siendo un
// degradado amplio (≥ 60 px) a escala de ciudad (z14); la orilla, opaca; sin costuras con la vecina.
// Uso: node scripts/prueba-orilla-nitida.mjs
import {fundidoOrilla, pintarOrilla} from '../servidor/cobertura-teselas.mjs';

let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
const SS = 512;
const tes = (fn) => { const t = new Uint8Array(SS * SS); for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) t[j * SS + i] = fn(i, j); return t; };
const agua = tes(() => 0), tierra = tes(() => 1);
// Tierra al oeste (vecinas de la columna izquierda), agua en el centro y al este: la costa es el borde izquierdo del centro.
const vecinas = [tierra, agua, agua, tierra, agua, agua, tierra, agua, agua];
const ancho = (z, y) => {
  const o = pintarOrilla(vecinas, z, y, [142, 211, 199]);
  const a = (i) => o[(128 * 256 + i) * 4 + 3] / 255;
  if (a(0) < 0.94) mal(`z${z}: la orilla no es opaca (alfa ${a(0).toFixed(2)})`);
  let i9 = -1, i1 = -1;
  for (let i = 0; i < 256; i++) { if (i9 < 0 && a(i) < 0.9) i9 = i; if (i1 < 0 && a(i) < 0.1) i1 = i; }
  return {i9, i1, w: (i1 < 0 ? 256 : i1) - i9};
};
const filaDe = (z, lat) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z);
for (const [z, max, min] of [[10, 10, 0], [11, 10, 0], [14, 1e9, 60]]) {
  const y = filaDe(z, 43.3); // Marsella
  const {i9, i1, w} = ancho(z, y);
  console.log(`z${z}: fundido ${w} px de tesela (alfa 0,9 en ${i9}, 0,1 en ${i1}); ${Math.round(fundidoOrilla(40075016.7 * Math.cos((43.3 * Math.PI) / 180) / (SS * 2 ** z)))} m`);
  if (w > max) mal(`z${z}: el fundido de las someras mide ${w} px (> ${max}): halo borroso`);
  if (w < min) mal(`z${z}: a escala de ciudad el fundido mide ${w} px (< ${min}): línea dura en el mar`);
}
// La franja termina en el color del mar del estilo (sin aro alrededor de los islotes): en su último píxel opaco, el color
// es el del mar que se le pasa (antes terminaba en el azul de someras × 0,78 y la franja se leía como un anillo).
{
  const z = 11, y = filaDe(11, 43.3), mar = [60, 110, 160];
  const o = pintarOrilla(vecinas, z, y, [142, 211, 199], mar);
  let ult = -1;
  for (let i = 0; i < 256; i++) if (o[(128 * 256 + i) * 4 + 3] >= 128) ult = i;
  const c = [0, 1, 2].map((q) => o[(128 * 256 + ult) * 4 + q]);
  const d = Math.hypot(...c.map((v, q) => v - mar[q]));
  console.log(`borde de la franja: (${c.join(', ')}) frente al mar (${mar.join(', ')}): Δ ${d.toFixed(1)}`);
  if (d > 20) mal(`la franja de someras no termina en el color del mar (Δ ${d.toFixed(1)}): se lee como un aro`);
}
// Sin costura: la misma distancia a tierra da el mismo alfa a un lado y otro del borde de tesela.
{
  const z = 11, y = filaDe(11, 43.3);
  const izq = tes((i) => (i < 300 ? 1 : 0));
  const o1 = pintarOrilla([tierra, izq, agua, tierra, izq, agua, tierra, izq, agua], z, y, [142, 211, 199]);
  const o2 = pintarOrilla([izq, agua, agua, izq, agua, agua, izq, agua, agua], z, y, [142, 211, 199]);
  const a1 = o1[(128 * 256 + 255) * 4 + 3], a2 = o2[(128 * 256 + 0) * 4 + 3];
  if (Math.abs(a1 - a2) > 12) mal(`costura entre teselas: alfa ${a1} frente a ${a2}`);
}
console.log(fallos ? `${fallos} fallos` : 'TODO BIEN: someras con borde definido a escala de región');
process.exit(fallos ? 1 : 0);
