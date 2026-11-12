#!/usr/bin/env node
// A escala de ciudad el mar lo manda OSM (servidor/cobertura-teselas.mjs, recortarMarOsm). Barrido global 12-11: en el
// Vieux Port de Marsella WorldCover marca «construido» media dársena (pantalanes y barcos) y la tierra procedimental del
// Hiperreal tapaba el agua a z17.
//  1. Sintético (sin red): una tesela de costa con mar en la mitad sur borra la tierra pintada allí y la deja en el norte,
//     con fundido de pocos metros en la orilla.
//  2. Real (con la caché o la red de OpenFreeMap/WorldCover): Vieux Port, z17, columna lon 5,3705: entre 43,2934 y 43,2950
//     (agua según OSM) no queda tierra opaca. Sin datos de costa, se avisa y se salta solo esta parte.
// Uso: node scripts/prueba-mar-osm-ciudad.mjs
import {codificarDistancia} from '../servidor/costa-teselas.mjs';
import {escribirPng} from '../servidor/gebco-teselas.mjs';
import {recortarMarOsm, teselaCobertura} from '../servidor/cobertura-teselas.mjs';
import {inflateSync} from 'node:zlib';
import {leerPng} from '../servidor/gebco-teselas.mjs';

let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };

// 1. Sintético: z14 (la propia tesela de costa), mar al sur de la fila 256 (distancia = metros desde la orilla).
{
  const L = 512, rgb = Buffer.alloc(L * L * 3);
  for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) rgb[(j * L + i) * 3] = codificarDistancia((j - 256) * 4.8);
  const png = escribirPng(L, L, rgb);
  const rgba = new Uint8Array(256 * 256 * 4).fill(200);
  const n = await recortarMarOsm(rgba, 14, 8436, 6001, png);
  const a = (j) => rgba[(j * 256 + 100) * 4 + 3];
  ok(n > 0 && a(30) === 200 && a(250) === 0 && a(200) === 0, `sintético: tierra al norte (${a(30)}), nada en el mar (${a(200)}, ${a(250)})`);
  ok(a(128) > 0 && a(128) < 200, `sintético: orilla con fundido (${a(128)})`);
  const sin = new Uint8Array(256 * 256 * 4).fill(200);
  ok((await recortarMarOsm(sin, 14, 8436, 6001, null)) === false && sin[3] === 200, 'sin tesela de costa: no toca nada');
}

// 2. Vieux Port real.
{
  const b = await teselaCobertura('f/17/67491/48015.png', new URLSearchParams('g=0.5')).catch(() => null);
  const m = b && leerPng(Buffer.from(b));
  if (!m) console.log('aviso: sin datos de cobertura/costa para el Vieux Port; se salta la parte real');
  else {
    // leerPng da RGB; para el alfa se lee el PNG a mano: IDAT RGBA sin filtro complejo → usar la caja RGB no basta.
    const alfa = alfaPng(Buffer.from(b));
    const lat = (fy) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * fy) / 2 ** 17))) * 180) / Math.PI;
    let tierra = 0, total = 0;
    for (let j = 0; j < 256; j++) { const la = lat(48015 + (j + 0.5) / 256); if (la < 43.2934 || la > 43.2950) continue; total++; if (alfa[(j * 256 + 87)] > 40) tierra++; }
    ok(total > 50 && tierra / total < 0.1, `Vieux Port z17: sin tierra pintada sobre el agua de OSM (${tierra}/${total} px opacos)`);
  }
}
function alfaPng(buf) {
  let p = 8; const idat = []; let w = 0, h = 0;
  while (p < buf.length) { const n = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + n);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); } else if (t === 'IDAT') idat.push(d); p += 12 + n; }
  const raw = inflateSync(Buffer.concat(idat)), fila = w * 4, px = Buffer.alloc(fila * h);
  for (let y = 0; y < h; y++) { const f = raw[y * (fila + 1)], src = raw.subarray(y * (fila + 1) + 1, (y + 1) * (fila + 1)), o = y * fila;
    for (let i = 0; i < fila; i++) { const a = i >= 4 ? px[o + i - 4] : 0, b = y ? px[o - fila + i] : 0, c = i >= 4 && y ? px[o - fila + i - 4] : 0; let v = src[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[o + i] = v & 255; } }
  const out = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) out[i] = px[i * 4 + 3]; return out;
}
// 3. Agua de puerto en la costa viva (foto), medida contra la ortofoto (QA 12-11: el Vieux Port salía más claro que el
//    real). Se reproduce la composición del sombreador de src/costa-viva.ts con SUS constantes (leídas del código) sobre
//    la foto EOX del puerto (≈ 31, 46, 49 a z15, medida) y se compara con el agua del Vieux Port en Esri z17 (≈ 19, 32, 33):
//    a z15 y z17 la luminancia final debe quedar entre 0,6× y 1,35× la de la ortofoto.
{
  const {readFileSync} = await import('node:fs');
  const cv = readFileSync(new URL('../src/costa-viva.ts', import.meta.url), 'utf8');
  const num = (re) => { const m = re.exec(cv); return m ? m.slice(1).map(Number) : null; };
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const cuerpo = num(/vec3 cuerpo = vec3\(([\d.]+), ([\d.]+), ([\d.]+)\)/), cielo = num(/cielo = vec3\(([\d.]+), ([\d.]+), ([\d.]+)\);\n\s*float at/);
  const refl = num(/float refl = ([\d.]+) \+ ([\d.]+) \*/), atK = num(/float at = ([\d.]+) \* cerca/);
  const cercaU = num(/float cerca = smoothstep\(([\d.]+), ([\d.]+), pxm\)/);
  const oscura = num(/const vec3 DARSENA_OSCURA = vec3\(([\d.]+), ([\d.]+), ([\d.]+)\)/);
  const darU = num(/float darsena = .*smoothstep\(([\d.]+), ([\d.]+), pxm\);/);
  ok(cuerpo && cielo && refl && atK && cercaU, 'costa viva: constantes del agua de dársena legibles');
  if (cuerpo && cielo && refl && atK && cercaU) {
    const foto = [31, 46, 49], orto = [19, 32, 33], lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    const d = 60, expo = 0.1; // centro de la dársena: a 60 m del muelle, abrigada
    for (const [z, pxm] of [[15, 1.75], [17, 0.44]]) {
      const k = 1 - Math.exp(-d / 420);
      const somera = [1.07, 1.11, 1.07].map((v) => 1 + (v - 1) * (0.5 + 0.5 * expo) * ss(0, 25, d) * (1 - ss(40, 220, d)));
      const honda = [0.7, 0.8, 0.92];
      let f = somera.map((v, q) => v + (honda[q] - v) * ss(0, 1, k));
      if (oscura && darU) { const w = (1 - ss(0.55, 0.95, expo)) * ss(1, 6, d) * ss(darU[0], darU[1], pxm); f = f.map((v, q) => v * (1 + (oscura[q] - 1) * w)); }
      const cerca = ss(cercaU[0], cercaU[1], pxm) * ss(1, 6, d) * (1 - ss(0.55, 0.95, expo));
      const at = atK[0] * cerca, r = refl[0] + refl[1] * 0.5;
      const col = cuerpo.map((v, q) => (v + (cielo[q] - v) * r) * 255);
      const fin = foto.map((v, q) => v * f[q] * (1 - at) + col[q] * at);
      const razon = lum(fin) / lum(orto);
      ok(razon < 1.35 && razon > 0.6, `Vieux Port z${z}: agua ${fin.map(Math.round).join(', ')} frente a la ortofoto ${orto.join(', ')} (×${razon.toFixed(2)}, entre 0,6 y 1,35)`);
    }
  }
}
console.log(fallos ? `${fallos} fallo(s)` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
