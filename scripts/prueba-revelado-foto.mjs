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
print(json.dumps(cc.aplicar(np.array([d['K'][n] for n in d['grupos']]), a, u, g, d['encoge_croma']).tolist()))
`], {input: JSON.stringify(puntos), encoding: 'utf8'});
if (py.status === 0) {
  const ref = JSON.parse(py.stdout);
  const dif = Math.max(...puntos.map(([c, mu, g], i) => Math.max(...revelar(c, mu, g).map((v, k) => Math.abs(v - ref[i][k])))));
  comprobar(dif < 0.05, `revelar() del servidor = aplicar() de la calibración en 40 colores (máx. ${dif.toFixed(4)} niveles)`);
} else comprobar(false, `la calibración en Python no corre: ${py.stderr.slice(-300)}`);

// 2. Validación.
const loo = cal.loo, sitios = Object.entries(loo.por_sitio);
comprobar(loo.n >= 16 && loo.mejora === loo.n, `dejando fuera cada sitio mejoran ${loo.mejora}/${loo.n} sitios`);
comprobar(loo.dE_mediana[1] <= 0.5 * loo.dE_mediana[0], `ΔE de la mediana del sitio ${loo.dE_mediana[0]} → ${loo.dE_mediana[1]} (≤ ×0,5)`);
comprobar(loo.croma[0] >= 0.75 * loo.croma[1], `dispersión de la croma revelada ${loo.croma[0]} (real ${loo.croma[1]}: ≥ 3/4, una foto no es plana)`);
const jk = loo.por_sitio.jarkov;
const gr = (v) => v[1] / v[0];
comprobar(!!jk && Math.abs(gr(jk.revelada) - gr(jk.real)) < Math.abs(gr(jk.eox) - gr(jk.real)) && gr(jk.revelada) >= 1.05,
  `Járkov (fuera de su propia calibración): G/R ${gr(jk.eox).toFixed(2)} → ${gr(jk.revelada).toFixed(2)} (Esri ${gr(jk.real).toFixed(2)})`);
for (const [s, v] of sitios) if (v.dE[1] > v.dE[0]) comprobar(false, `${s}: se aleja de su foto real (ΔE ${v.dE[0]} → ${v.dE[1]})`);
for (const s of ['marsella', 'nuuk', 'selva-congo', 'sahara-tamanrasset']) {
  const v = cal.fuera?.[s];
  comprobar(!!v && v.dE[1] < v.dE[0], `fuera de la muestra, ${s} (${v?.fuente}): ΔE ${v?.dE[0]} → ${v?.dE[1]}`);
  // Luz (21-12, juez del coordinador: la selva salía oliva clara, ×1,51 la luz de Esri, con el ajuste único de los cultivos):
  // la luz revelada tiene que quedar a ±15 % de la real o más cerca que la de EOX.
  const [l0, l1] = v?.luz ?? [NaN, NaN];
  comprobar(Math.abs(Math.log(l1)) <= Math.max(Math.log(1.15), Math.abs(Math.log(l0))), `fuera de la muestra, ${s}: luz/real ${l0} → ${l1}`);
}

// El bosque no se aclara como los cultivos (malo conocido: con el ajuste único, la selva del Congo a ×1,51 la luz de Esri; la
// real es ×1,06 la de EOX). El bosque solo toca la croma: su media geométrica de canales queda igual y la luz Rec. 709, ±15 %.
{
  const selva = [31, 53, 50], bosque = revelar(selva, selva, [1, 0, 0, 0]), campo = revelar(selva, selva, [0, 1, 0, 0]);
  const lz = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  comprobar(lz(bosque) / lz(selva) < 1.15 && lz(campo) / lz(selva) > 1.3,
    `el bosque conserva la luz de la foto (×${(lz(bosque) / lz(selva)).toFixed(2)}) y un cultivo de la misma luz regional se aclara (×${(lz(campo) / lz(selva)).toFixed(2)})`);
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
}

console.log(fallos ? `\n${fallos} FALLOS` : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
