// Grano de suelo de los estilos foto sin rayas (barrido global 11-11, Chamonix hiperreal a z17: el asfalto repetido cada
// 30 m pintaba rayas horizontales en todo el casco). Para cada clase con textura, tesela z17 llena de esa clase: la
// varianza entre FILAS y entre COLUMNAS del grano debe ser parecida (ninguna dirección domina) y sin periodo marcado.
import {pintarFoto} from '../servidor/cobertura-teselas.mjs';

const SS = 512;
const clases = [2, 4, 5, 6, 8, 10];
let mal = 0;
for (const c of clases) {
  const out = pintarFoto(new Uint8Array(SS * SS).fill(c), 17, 68100, 46600, {g: 0.55});
  const v = new Float32Array(256 * 256);
  for (let k = 0; k < v.length; k++) v[k] = (out[k * 4] > 128 ? 1 : -1) * out[k * 4 + 3];
  const filas = [], cols = [];
  for (let j = 0; j < 256; j++) { let s = 0; for (let i = 0; i < 256; i++) s += v[j * 256 + i]; filas.push(s / 256); }
  for (let i = 0; i < 256; i++) { let s = 0; for (let j = 0; j < 256; j++) s += v[j * 256 + i]; cols.push(s / 256); }
  const de = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
  const r = Math.max(de(filas), de(cols)) / Math.max(1e-6, Math.min(de(filas), de(cols)));
  const ok = r < 2.2;
  if (!ok) mal++;
  console.log(`${ok ? 'BIEN' : 'MAL '} clase ${c}: filas ${de(filas).toFixed(2)} · columnas ${de(cols).toFixed(2)} · razón ${r.toFixed(2)} (máx. 2,2)`);
}
console.log(mal ? `${mal} clases con grano rayado` : 'TODO BIEN: grano isótropo');
process.exit(mal ? 1 : 0);
