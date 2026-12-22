// Revelado de la foto EOX como una foto aérea en Satélite y Tierra a escala de calle (21-12, encargo jarkov-campo).
//
// El campo de Járkov a z14–17 salía pardo malva y oscuro (G/R 0,99–1,04, luz 0,27–0,32) y a z14 los campos verdes en un verde
// frío (G/R 1,55) frente a la foto real de Esri del MISMO encuadre (1,11–1,18, luz 0,33–0,35): el revelado de EOX, medido en
// 18 sitios de cultivo contra su foto aérea real (execution/calibrar_color_campo.py → scripts/qa/calibracion-revelado.json).
// Esta prueba exige:
//  1. que los coeficientes del servidor sean los medidos y que su cuenta sea la de la calibración (la misma fórmula en Python);
//  2. que la calibración valga dejando fuera cada sitio (ΔE de la mediana ≤ 0,5 × el de EOX, mejora en todos, croma ≥ 3/4) y
//     que NINGÚN sitio del barrido fuera de la muestra (Marsella, Nuuk, la selva, el Sahara) se aleje de su foto real;
//  3. que la capa «sobre la foto» lleve la foto exactamente al color revelado (≤ 1,5 niveles) y que el peso cubra toda la
//     tierra salvo la nieve, fundido a ~25 m (con el corte por celda, las charcas de 10 m de WorldCover quedaban como cuadros
//     oscuros sin revelar en el campo a z17; con el humedal y el manglar fuera, cuadros junto al bosque);
//  4. que Satélite y Tierra pidan el revelado (`rv=1`) y que, en la tesela real de Járkov z14, el campo compuesto salga con el
//     G/R y la luz de la foto de Esri (y la foto sin revelar, como malo conocido, fuera).
// Segunda vuelta (21-12, juez absoluto del coordinador sobre d0e57e2d6): el campo revelado de Járkov z14 era un velo caqui
// uniforme (se perdía el mosaico de parcelas de tonos distintos) y el Sahara de Tamanrasset salía más gris que sin revelar.
// Ahora también exige:
//  5. que la dispersión del color ENTRE campos revelada sea la de las fotos reales (×0,85–1,15 dejando fuera cada sitio; con la
//     croma ×0,35 era ×0,70) y, en la tesela real de Járkov z14, ≥ 0,85 × la de Esri (malo conocido: la croma ×0,35);
//  6. que cada sitio fuera de la muestra quede más cerca de su foto real que EOX, o dentro de la tolerancia, en luz, G/R y
//     saturación (el Sahara con el revelado anterior: saturación 0,27 frente a 0,40 de Esri y 0,50 de EOX, cae).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {K_REVELADO, GRUPOS_REVELADO, ENCOGE_CROMA, DESPL, ZR, SIGMA_R, revelar, sobreFoto, ajusteMapLibre, claseRevelada, pesosRevelado, radioPeso, reveladoDisponible,
  fotoBajoTesela} from '../servidor/revelado-foto.mjs';

let fallos = 0;
const comprobar = (ok, msg) => { console.log(`${ok ? 'OK   ' : 'FALLO'} ${msg}`); if (!ok) fallos++; };
const cal = JSON.parse(readFileSync(new URL('./qa/calibracion-revelado.json', import.meta.url), 'utf8'));

// 1. Coeficientes y cuenta.
const maxDif = Math.max(...Object.keys(cal.K).flatMap((n) => K_REVELADO[n] ? K_REVELADO[n].flatMap((f, i) => f.map((v, j) => Math.abs(v - cal.K[n][i][j]))) : [Infinity]));
comprobar(JSON.stringify(GRUPOS_REVELADO) === JSON.stringify(cal.grupos), `grupos de WorldCover del servidor = los de la calibración (${Object.keys(cal.grupos).join(', ')})`);
comprobar(maxDif < 1e-5 && ENCOGE_CROMA === cal.encoge_croma && DESPL === cal.desplazamiento && ZR === cal.zr && SIGMA_R === cal.sigma,
  `coeficientes del servidor = los medidos (máx. diferencia ${maxDif.toExponential(1)}, croma ×${1 - ENCOGE_CROMA})`);
comprobar(reveladoDisponible(), 'decodificador JPEG disponible (playwright-core)');
const puntos = [];
for (let i = 0; i < 40; i++) {
  const h = (n) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
  puntos.push([[h(1) * 255, h(2) * 255, h(3) * 255], [20 + h(4) * 200, 20 + h(5) * 200, 20 + h(6) * 180], [h(7), h(8), h(9) * 0.5, i % 5 === 0 ? 0 : h(10)].map((v) => (i % 7 === 0 ? 0 : v))]);
}
const py = spawnSync('python3', ['-c', `
import sys, json; sys.path.insert(0, 'execution')
import numpy as np, calibrar_color_campo as cc
d = json.load(open('scripts/qa/calibracion-revelado.json')); p = json.loads(sys.stdin.read())
a = np.array([q[0] for q in p], float); u = np.array([q[1] for q in p], float); g = np.array([q[2] for q in p], float)
print(json.dumps(cc.aplicar(np.array([d['K'][n] for n in d['grupos']]), a, u, g, d['encoge_croma'], np.array(d['quemado']['K'])).tolist()))
`], {input: JSON.stringify(puntos), encoding: 'utf8'});
if (py.status === 0) {
  const ref = JSON.parse(py.stdout);
  const dif = Math.max(...puntos.map(([c, mu, g], i) => Math.max(...revelar(c, mu, g).map((v, k) => Math.abs(v - ref[i][k])))));
  comprobar(dif < 0.05, `revelar() del servidor = aplicar() de la calibración en 40 colores (máx. ${dif.toFixed(4)} niveles)`);
} else comprobar(false, `la calibración en Python no corre: ${py.stderr.slice(-300)}`);

// 2. Validación.
const loo = cal.loo, sitios = Object.entries(loo.por_sitio);
// Con la croma elegida por la dispersión entre campos (no por el ΔE de la mediana, que premia aplanar) un sitio de matorral
// gris (Nevada, ΔE 8,1 → 10,6: su foto real es la menos saturada) se aleja algo: se admite uno, ≤ 3 de ΔE.
const peores = sitios.filter(([, v]) => v.dE[1] > v.dE[0]);
comprobar(loo.n >= 16 && loo.mejora >= loo.n - 1 && peores.every(([, v]) => v.dE[1] - v.dE[0] <= 3),
  `dejando fuera cada sitio mejoran ${loo.mejora}/${loo.n} sitios${peores.map(([s, v]) => ` (${s}: ${v.dE[0]} → ${v.dE[1]})`).join('')}`);
comprobar(loo.dE_mediana[1] <= 0.5 * loo.dE_mediana[0], `ΔE de la mediana del sitio ${loo.dE_mediana[0]} → ${loo.dE_mediana[1]} (≤ ×0,5)`);
comprobar(loo.croma[0] >= 0.75 * loo.croma[1], `dispersión de la croma revelada ${loo.croma[0]} (real ${loo.croma[1]}: ≥ 3/4, una foto no es plana)`);
// 5. Mosaico de parcelas (velo uniforme = malo conocido).
const [ecE, ecR] = cal.entre_campos ?? [NaN, NaN];
comprobar(ecR >= 0.85 && ecR <= 1.15, `dispersión del color entre campos revelada / real ×${ecR} (EOX ×${ecE}; con la croma ×0,35 era ×0,70: velo)`);
{
  const m = loo.por_sitio.jarkov?.medidas?.dC ?? [NaN, NaN, NaN];
  comprobar(m[1] >= 0.8 * m[2], `Járkov (fuera de su calibración): color entre campos σ(a*, b*) ${m[0]} → ${m[1]} (Esri ${m[2]}; con la croma ×0,35, 3,6)`);
}
const jk = loo.por_sitio.jarkov;
const gr = (v) => v[1] / v[0];
comprobar(!!jk && Math.abs(gr(jk.revelada) - gr(jk.real)) < Math.abs(gr(jk.eox) - gr(jk.real)) && gr(jk.revelada) >= 1.05,
  `Járkov (fuera de su propia calibración): G/R ${gr(jk.eox).toFixed(2)} → ${gr(jk.revelada).toFixed(2)} (Esri ${gr(jk.real).toFixed(2)})`);
for (const s of ['marsella', 'nuuk', 'selva-congo', 'sahara-tamanrasset']) {
  const v = cal.fuera?.[s];
  comprobar(!!v && v.dE[1] < v.dE[0], `fuera de la muestra, ${s} (${v?.fuente}): ΔE ${v?.dE[0]} → ${v?.dE[1]}`);
  // Luz (21-12, juez del coordinador: la selva salía oliva clara, ×1,51 la luz de Esri, con el ajuste único de los cultivos):
  // la luz revelada tiene que quedar a ±15 % de la real o más cerca que la de EOX.
  const [l0, l1] = v?.luz ?? [NaN, NaN];
  comprobar(Math.abs(Math.log(l1)) <= Math.max(Math.log(1.15), Math.abs(Math.log(l0))), `fuera de la muestra, ${s}: luz/real ${l0} → ${l1}`);
  // 6. Luz, G/R y saturación: más cerca que EOX o dentro de una tolerancia menor que lo que separa dos fotos aéreas reales del
  // mismo sitio (Esri y Bing de la arena de Tamanrasset, mismo encuadre: luz 0,43 frente a 0,52, G/R 0,92 frente a 0,81,
  // saturación 0,36 frente a 0,48).
  const md = v?.medidas ?? {};
  for (const [k, tol] of [['luz', Math.log(1.12)], ['gr', 0.08], ['sat', 0.06]]) {
    const [e, r, real] = md[k] ?? [NaN, NaN, NaN];
    const d = (x) => (k === 'luz' ? Math.abs(Math.log(x / real)) : Math.abs(x - real));
    comprobar(d(r) < d(e) || d(r) <= tol, `fuera de la muestra, ${s}: ${k} EOX ${e} → revelada ${r} (real ${real})`);
  }
}

// El bosque no se aclara como los cultivos (malo conocido: con el ajuste único, la selva del Congo a ×1,51 la luz de Esri; la
// real es ×1,06 la de EOX). El bosque solo toca la croma: su media geométrica de canales queda igual y la luz Rec. 709, ±15 %.
{
  const selva = [31, 53, 50], bosque = revelar(selva, selva, [1, 0, 0, 0]), campo = revelar(selva, selva, [0, 1, 0, 0]);
  const lz = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  comprobar(lz(bosque) / lz(selva) < 1.15 && lz(campo) / lz(selva) > 1.3,
    `el bosque conserva la luz de la foto (×${(lz(bosque) / lz(selva)).toFixed(2)}) y un cultivo de la misma luz regional se aclara (×${(lz(campo) / lz(selva)).toFixed(2)})`);
}

// 7. Un solo campo en cuadro (z17): el desvío de 2016 de un campo frente a su región apenas predice el de hoy (pendiente medida);
// con muchos campos (la vista z14 pide teselas z15) no se toca nada.
{
  const {CAMPO_UNICO, campoUnico, pesoCampoUnico} = await import('../servidor/revelado-foto.mjs');
  comprobar(CAMPO_UNICO.luz === cal.campo_unico?.luz && CAMPO_UNICO.croma === cal.campo_unico?.croma && CAMPO_UNICO.luz < 0.5,
    `pendiente del desvío de un campo = la medida (luz ${CAMPO_UNICO.luz}, croma ${CAMPO_UNICO.croma}; correlación ${cal.campo_unico?.correlacion_luz})`);
  comprobar(pesoCampoUnico(15) === 0 && pesoCampoUnico(14) === 0 && pesoCampoUnico(17) === 1 && pesoCampoUnico(18) === 1,
    'el campo único entra entre z15 (vista z14 intacta) y z17');
  // El barbecho bajo el z17 del barrido: EOX (86, 84, 70) en una región (55, 73, 59).
  const lz = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const reg = [55, 73, 59], barb = [86, 84, 70], c = campoUnico(barb, barb, reg, 1), igual = campoUnico(barb, barb, reg, 0);
  comprobar(lz(c) / lz(reg) < 1.15 && c[1] / c[0] > 1.15 && igual.every((v, k) => v === barb[k]),
    `un barbecho de 2016 solo en cuadro toma el color de su región (luz ×${(lz(barb) / lz(reg)).toFixed(2)} → ×${(lz(c) / lz(reg)).toFixed(2)}, G/R ${(barb[1] / barb[0]).toFixed(2)} → ${(c[1] / c[0]).toFixed(2)})`);
}

// 3. Capa sobre la foto y peso.
let peor = 0;
for (let i = 0; i < 3000; i++) {
  const h = (n) => ((Math.sin(i * 7.13 + n * 3.71) * 9631.77) % 1 + 1) % 1;
  const abajo = [h(1) * 255, h(2) * 255, h(3) * 255], meta = [h(4) * 255, h(5) * 255, h(6) * 255];
  const [r, g, b, a8] = sobreFoto(abajo, meta), a = a8 / 255;
  peor = Math.max(peor, ...[r, g, b].map((c, k) => Math.abs(abajo[k] * (1 - a) + c * a - meta[k])));
}
comprobar(peor <= 1.5, `la capa sobre la foto da el color revelado (peor ${peor.toFixed(2)} niveles en 3000 pares)`);
comprobar([1, 2, 3, 4, 5, 6, 8, 9, 10].every((k) => claseRevelada(k)) && ![0, 7, 255].some((k) => claseRevelada(k)) && claseRevelada(7, true),
  'el revelado cubre toda la tierra (humedal y manglar incluidos) y deja el agua, la nieve y lo que no tiene dato');
// Charca de una celda de WorldCover (10 m) en un campo a z17: con el corte duro quedaba un cuadro oscuro sin revelar.
{
  const z = 17, cl = new Uint8Array(512 * 512).fill(4), m = 10 / (40075016.686 / 2 ** z / 512); // px de clase por 10 m
  for (let j = 200; j < 200 + m; j++) for (let i = 200; i < 200 + m; i++) cl[Math.round(j) * 512 + Math.round(i)] = 0;
  const w = pesosRevelado(cl, z), centro = w[Math.round((200 + m / 2) / 2) * 256 + Math.round((200 + m / 2) / 2)];
  comprobar(centro >= 0.85, `una charca de 10 m en el campo a z17 se revela con el campo (peso ${centro.toFixed(2)}; radio ${radioPeso(z)} px)`);
  const lago = new Uint8Array(512 * 512).fill(0); for (let q = 0; q < 512 * 100; q++) lago[q] = 4;
  const wl = pesosRevelado(lago, z);
  comprobar(wl[200 * 256 + 128] === 0 && wl[10 * 256 + 128] === 1, 'un lago grande no se revela (y la tierra lejos de él, entera)');
  let salto = 0;
  for (let j = 1; j < 256; j++) salto = Math.max(salto, Math.abs(wl[j * 256 + 128] - wl[(j - 1) * 256 + 128]));
  comprobar(salto <= 0.05, `borde del lago fundido (salto máximo del peso ${salto.toFixed(3)} por píxel)`);
  // Junta: un lago que cruza el borde de dos teselas da el mismo peso a los dos lados (recortada al borde, costura recta).
  const izq = new Uint8Array(512 * 512).fill(4), der = new Uint8Array(512 * 512).fill(4);
  for (let j = 0; j < 512; j++) for (let i = 480; i < 512; i++) izq[j * 512 + i] = 0;
  const vI = Array(9).fill(null), vD = Array(9).fill(null); vI[5] = der; vD[3] = izq;
  const wI = pesosRevelado(izq, z, vI), wD = pesosRevelado(der, z, vD);
  const costura = Math.max(...[40, 128, 220].map((j) => Math.abs(wI[j * 256 + 255] - wD[j * 256])));
  const sinVecina = Math.abs(pesosRevelado(izq, z)[128 * 256 + 255] - pesosRevelado(der, z)[128 * 256]);
  comprobar(costura <= 0.03 && sinVecina > 0.1, `sin costura en la junta de teselas (salto ${costura.toFixed(3)}; sin la vecina ${sinVecina.toFixed(3)})`);
}

// 4. Estilos y tesela real.
const suelo = readFileSync(new URL('../src/cobertura-suelo.ts', import.meta.url), 'utf8');
for (const e of ['satelite', 'tierra']) {
  const m = suelo.match(new RegExp(`\\n\\s*${e}: \\{[^\\n]*\\}`));
  comprobar(!!m && /revelado: \[/.test(m[0]), `el estilo ${e} pide el revelado de la foto`);
}
comprobar(/&rv=1&fa=/.test(suelo), 'la URL de la cobertura de foto lleva rv=1 y el ajuste de la foto del estilo');
comprobar(/mu\[2\] >= mu\[0\] \? pesos\[q0\] : pesosN\[q0\]/.test(readFileSync(new URL('../servidor/revelado-foto.mjs', import.meta.url), 'utf8')),
  'la «nieve» de WorldCover en un desierto cálido (luz regional roja) se revela como arena (Tamanrasset: manchas de 10 m)');
const cob = readFileSync(new URL('../servidor/cobertura-teselas.mjs', import.meta.url), 'utf8');
comprobar(/aplicarRevelado\(/.test(cob) && /q\.get\('rv'\) === '1'/.test(cob), 'la cobertura de foto aplica el revelado con rv=1');

const {teselaCobertura} = await import('../servidor/cobertura-teselas.mjs');
const {leerPngRGBA} = await import('./qa/_png-rgba.mjs');
const z = 14, n = 2 ** z, LON = 36.6, LAT = 49.7;
const x = Math.floor(((LON + 180) / 360) * n), y = Math.floor(((1 - Math.asinh(Math.tan((LAT * Math.PI) / 180)) / Math.PI) / 2) * n);
const foto = await fotoBajoTesela(z, x, y);
if (!foto) {
  console.log('AVISO sin la foto EOX de Járkov (sin red y sin caché): la parte 4b no se mide');
} else {
  const medir = async (rv) => {
    const b = await teselaCobertura(`/f/${z}/${x}/${y}.png`, new URLSearchParams(`g=1&s=250,30${rv ? '&rv=1&fa=-0.1,0.08' : ''}`));
    const t = leerPngRGBA(b).rgba, d = [0, 0, 0], s = [0, 0, 0];
    for (let q = 0; q < 65536; q++) {
      ajusteMapLibre([foto[q * 3], foto[q * 3 + 1], foto[q * 3 + 2]], -0.1, 0.08, d);
      const a = t[q * 4 + 3] / 255;
      for (let k = 0; k < 3; k++) s[k] += d[k] * (1 - a) + t[q * 4 + k] * a;
    }
    return s.map((v) => v / 65536);
  };
  const [antes, despues] = [await medir(false), await medir(true)];
  const luz = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  const txt = (c) => `(${c.map(Math.round).join(', ')}) G/R ${gr(c).toFixed(2)} luz ${luz(c).toFixed(3)}`;
  // Esri del mismo sitio (calibración, z13 3 × 3): G/R 1,18; en el encuadre del cazador a z14 1,18 y luz 0,33.
  comprobar(gr(despues) >= 1.05 && gr(despues) <= 1.3 && luz(despues) >= 0.27 && luz(despues) <= 0.4,
    `Járkov z14 compuesta con el revelado ${txt(despues)} (Esri 1,18 · 0,33)`);
  comprobar(gr(antes) > 1.3 || luz(antes) < 0.27, `malo conocido: la misma tesela sin revelar ${txt(antes)} cae`);

  // 5b. Mosaico de parcelas en la tesela real: σ del vector (a*, b*) de bloques de 16 px (~150 m). Esri, la misma tesela z14
  // (medida el 21-12): 4,8; EOX 5,4. Malo conocido: el revelado con la croma ×0,35 (velo caqui uniforme).
  const {clasesTesela} = await import('../servidor/cobertura-teselas.mjs');
  const {aplicarRevelado} = await import('../servidor/revelado-foto.mjs');
  const clases = await clasesTesela(z, x, y);
  const lab = (c) => { const v = c.map((u) => { u /= 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; });
    const X = (0.4124 * v[0] + 0.3576 * v[1] + 0.1805 * v[2]) / 0.95047, Y = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    const Z = (0.0193 * v[0] + 0.1192 * v[1] + 0.9505 * v[2]) / 1.08883, f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]; };
  const entre = async (encoge) => {
    const t = new Uint8ClampedArray(65536 * 4);
    await aplicarRevelado(t, clases, z, x, y, {fa: [-0.1, 0.08], clasesDe: clasesTesela, encoge});
    const bl = [], d = [0, 0, 0];
    for (let bj = 0; bj < 256; bj += 16) for (let bi = 0; bi < 256; bi += 16) {
      const c = [0, 0, 0];
      for (let j = bj; j < bj + 16; j++) for (let i = bi; i < bi + 16; i++) {
        const q = j * 256 + i, a = t[q * 4 + 3] / 255;
        ajusteMapLibre([foto[q * 3], foto[q * 3 + 1], foto[q * 3 + 2]], -0.1, 0.08, d);
        for (let k = 0; k < 3; k++) c[k] += (d[k] * (1 - a) + t[q * 4 + k] * a) / 256;
      }
      bl.push(lab(c));
    }
    const m = [1, 2].map((k) => bl.reduce((a, b) => a + b[k], 0) / bl.length);
    return Math.sqrt([1, 2].reduce((a, k, i) => a + bl.reduce((s2, b) => s2 + (b[k] - m[i]) ** 2, 0) / bl.length, 0));
  };
  const [ahora, velo] = [await entre(ENCOGE_CROMA), await entre(0.65)];
  comprobar(ahora >= 0.85 * 4.8, `Járkov z14: color entre parcelas σ(a*, b*) ${ahora.toFixed(2)} (Esri 4,8; ≥ 0,85 ×)`);
  comprobar(velo < 0.85 * 4.8, `malo conocido: con la croma ×0,35 (velo caqui) ${velo.toFixed(2)} cae`);

  // 6b. Arena del Sahara (Tamanrasset, tesela z14 de erg al noreste del pueblo): EOX quemada (253, 213, 139). Con la ganancia por
  // canal salía gris verdosa (G/R 0,96, saturación 0,29) frente a la arena ocre de Esri (G/R 0,92, saturación 0,36) y Bing
  // (0,81 · 0,48) en el mismo encuadre: lo quemado conserva el tono de la foto y solo baja de luz.
  const zs = 14, ns = 2 ** zs, xs = Math.floor(((5.6 + 180) / 360) * ns), ys = Math.floor(((1 - Math.asinh(Math.tan((22.85 * Math.PI) / 180)) / Math.PI) / 2) * ns);
  const fotoS = await fotoBajoTesela(zs, xs, ys);
  if (fotoS) {
    const t = leerPngRGBA(await teselaCobertura(`/f/${zs}/${xs}/${ys}.png`, new URLSearchParams('g=1&s=250,30&rv=1&fa=-0.1,0.08'))).rgba, d = [0, 0, 0], c = [0, 0, 0];
    for (let q = 0; q < 65536; q++) {
      ajusteMapLibre([fotoS[q * 3], fotoS[q * 3 + 1], fotoS[q * 3 + 2]], -0.1, 0.08, d);
      const a = t[q * 4 + 3] / 255;
      for (let k = 0; k < 3; k++) c[k] += (d[k] * (1 - a) + t[q * 4 + k] * a) / 65536;
    }
    const sat = (Math.max(...c) - Math.min(...c)) / Math.max(...c);
    comprobar(sat >= 0.36 && gr(c) <= 0.92 && luz(c) < 0.8, `arena del Sahara revelada (${c.map(Math.round).join(', ')}) saturación ${sat.toFixed(2)} G/R ${gr(c).toFixed(2)} luz ${luz(c).toFixed(2)} (Esri 0,36 · 0,92; Bing 0,48 · 0,81)`);
  } else console.log('AVISO sin la foto EOX del Sahara (sin red y sin caché): la parte 6b no se mide');
}

console.log(fallos ? `\n${fallos} FALLOS` : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
