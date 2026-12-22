#!/usr/bin/env node
// El Sahara quemado de EOX y su pueblo (22-12, encargo sahara-ocre; juez absoluto del coordinador, lámina
// docs/img/jarkov-campo-fuera.jpg, filas de Tamanrasset): en Satélite a z14 la arena salía clara y amarilla pálida (ventana luz
// 0,567, saturación 0,26 frente a 0,421 · 0,34 de Esri) porque el revelado, donde la luz regional de EOX topa en 255, solo bajaba
// la luz y conservaba el tono quemado; y a z17 el casco era un mosaico de tejados gris claro y blancos (la mezcla «mena» del
// Magreb) donde Esri y Bing dan adobe ocre, calles de arena y árboles en los patios.
//   1. K_QUEMADO (servidor/revelado-foto.mjs) = la calibración (execution/calibrar_color_campo.py --quemado), la misma cuenta en
//      JS y en Python con luz regional quemada cálida y fría, y su validación: dejando fuera cada desierto quemado mejoran todos.
//   2. Teselas de Tamanrasset (z14, foto + cobertura revelada como las compone el estilo) frente a Esri del mismo sitio: el erg y
//      el pueblo con la luz de la foto real (±0,06) y su saturación. Malo conocido: main (erg luz 0,696, pueblo 0,604).
//   3. Tejados del Sahara central = la paleta medida en las ortofotos de Tamanrasset, In Salah, Djanet y Sebha
//      (execution/medir_pueblo.py referencia --iluminado + paleta; scripts/pueblo/ref-sahara), no la de «mena».
//   4. Casco de Tamanrasset con el revelado (z17, como en Satélite) frente a su ortofoto: sin meseta crema, luz, histograma y
//      verde de los patios. Con main: crema 0,092, luz 0,597, histograma 0,48, verde 0,019 (falla las cuatro).
// EE_PRUEBA_RAIZ=<otra copia del repositorio>: mide el código de esa copia con los datos de esta (para ver el malo conocido).
// Necesita la caché de EOX/WorldCover/OSM ($EE_DATOS_GRANDES) o red; sin datos de una parte, lo avisa y la salta.
import {execFileSync, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const CODIGO = process.env.EE_PRUEBA_RAIZ || RAIZ;
const rv = await import(join(CODIGO, 'servidor/revelado-foto.mjs'));
const {teselaCobertura} = await import(join(CODIGO, 'servidor/cobertura-teselas.mjs'));
const {teselaHiperreal} = await import(join(CODIGO, 'servidor/hiperreal-teselas.mjs'));
const tr = await import(join(CODIGO, 'servidor/tejados-region.mjs'));
const {leerPngRGBA} = await import(join(RAIZ, 'scripts/qa/_png-rgba.mjs'));

let fallos = 0;
const comprobar = (ok, msg) => { console.log(`${ok ? 'OK   ' : 'FALLO'} ${msg}`); if (!ok) fallos++; };
const cal = JSON.parse(readFileSync(join(RAIZ, 'scripts/qa/calibracion-revelado.json'), 'utf8'));
const luz = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
const sat = (c) => (Math.max(...c) - Math.min(...c)) / Math.max(...c);
const gr = (c) => c[1] / c[0];

// 1. K_QUEMADO = calibración, misma cuenta en JS y en Python, y validación.
{
  const q = cal.quemado;
  const KQ = rv.K_QUEMADO;
  const dif = q && KQ ? Math.max(...q.K.flatMap((f, i) => f.map((v, j) => Math.abs(v - (KQ[i]?.[j] ?? Infinity))))) : Infinity;
  comprobar(q && KQ && KQ.length === 3 && KQ[0].length === 7 && dif < 1e-5,
    `K_QUEMADO del servidor = la calibración (3 × 7: luz regional, desvío del píxel y 1; máx. diferencia ${Number.isFinite(dif) ? dif.toExponential(1) : '—'})`);
  comprobar(rv.Q0 === 215 && rv.Q1 === 240, `rampa de la región quemada ${rv.Q0}–${rv.Q1} (la de la calibración, 215–240)`);
  // Colores con la luz regional quemada: arena cálida (el Sahara) y blanca fría (un casquete: allí sigue solo la luz).
  const puntos = [];
  for (let i = 0; i < 30; i++) {
    const h = (n) => ((Math.sin(i * 7.31 + n * 41.17) * 24634.6345) % 1 + 1) % 1;
    const frio = i % 5 === 0;
    const mu = frio ? [215 + h(1) * 40, 220 + h(2) * 35, 225 + h(3) * 30] : [215 + h(1) * 40, 160 + h(2) * 80, 100 + h(3) * 70];
    const c = mu.map((v, k) => Math.max(0, Math.min(255, v * (0.75 + 0.5 * h(4 + k)))));
    const g = [h(7) * 0.2, h(8), h(9) * 0.3, i % 3 === 0 ? h(10) : 0];
    puntos.push([c, mu, g]);
  }
  const py = spawnSync('python3', ['-c', `
import sys, json; sys.path.insert(0, 'execution')
import numpy as np, calibrar_color_campo as cc
d = json.load(open('scripts/qa/calibracion-revelado.json')); p = json.loads(sys.stdin.read())
a = np.array([q[0] for q in p], float); u = np.array([q[1] for q in p], float); g = np.array([q[2] for q in p], float)
print(json.dumps(cc.aplicar(np.array([d['K'][n] for n in d['grupos']]), a, u, g, d['encoge_croma'], np.array(d['quemado']['K'])).tolist()))
`], {cwd: RAIZ, input: JSON.stringify(puntos), encoding: 'utf8'});
  if (py.status === 0) {
    const ref = JSON.parse(py.stdout);
    const d = Math.max(...puntos.map(([c, mu, g], i) => Math.max(...rv.revelar(c, mu, g).map((v, k) => Math.abs(v - ref[i][k])))));
    comprobar(d < 0.05, `revelar() = aplicar() de la calibración con la luz regional quemada, cálida y fría (30 colores, máx. ${d.toFixed(4)} niveles)`);
  } else comprobar(false, `la calibración en Python no corre: ${py.stderr.slice(-300)}`);
  const l = q?.loo;
  comprobar(l && l.n >= 20 && l.mejora === l.n && l.dE[1] <= 0.25 * l.dE[0],
    `dejando fuera cada desierto quemado: ΔE ${l?.dE?.[0]} → ${l?.dE?.[1]}, mejoran ${l?.mejora}/${l?.n}`);
  comprobar(l && l.mas_cerca.luz === l.n && l.mas_cerca.gr >= 0.8 * l.n && l.mas_cerca.sat >= 0.75 * l.n,
    `más cerca de su foto real que el revelado anterior: luz ${l?.mas_cerca?.luz}, G/R ${l?.mas_cerca?.gr}, saturación ${l?.mas_cerca?.sat} de ${l?.n}`);
  const f = cal.fuera?.['sahara-tamanrasset']?.medidas;
  comprobar(f && f.luz[1] / f.luz[2] <= 1.15 && Math.abs(f.gr[1] - f.gr[2]) <= 0.05,
    `Tamanrasset fuera de la muestra: luz ${f?.luz?.[1]} (real ${f?.luz?.[2]}; EOX ${f?.luz?.[0]}), G/R ${f?.gr?.[1]} (${f?.gr?.[2]})`);
}

// 2. Teselas z14 de Tamanrasset compuestas como en el estilo Satélite (saturación −0,1 y contraste 0,08 de la foto).
const tesela = async (lon, lat, z) => {
  const n = 2 ** z, x = Math.floor(((lon + 180) / 360) * n), y = Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n);
  const f = await rv.fotoBajoTesela(z, x, y).catch(() => null);
  if (!f) return null;
  const t = leerPngRGBA(await teselaCobertura(`/f/${z}/${x}/${y}.png`, new URLSearchParams('g=1&s=250,30&rv=1&fa=-0.1,0.08'))).rgba;
  const d = [0, 0, 0], c = [0, 0, 0];
  for (let q = 0; q < 65536; q++) {
    rv.ajusteMapLibre([f[q * 3], f[q * 3 + 1], f[q * 3 + 2]], -0.1, 0.08, d);
    const a = t[q * 4 + 3] / 255;
    for (let k = 0; k < 3; k++) c[k] += (d[k] * (1 - a) + t[q * 4 + k] * a) / 65536;
  }
  return c;
};
// Esri World Imagery de las mismas teselas (media; medida el 22-12 con execution/referentes_contraste.py, solo como medida).
const ESRI = {erg: [138, 119, 80], pueblo: [122, 112, 78]};
for (const [nombre, lon, lat, minSat] of [['erg', 5.6, 22.85, 0.36], ['pueblo', 5.528, 22.795, 0.8 * sat(ESRI.pueblo)]]) {
  const c = await tesela(lon, lat, 14);
  if (!c) { console.log(`AVISO sin la foto EOX de Tamanrasset (${nombre}): no se mide`); continue; }
  const e = ESRI[nombre];
  comprobar(Math.abs(luz(c) - luz(e)) <= 0.06 && sat(c) >= minSat && gr(c) <= gr(e) + 0.04,
    `${nombre} de Tamanrasset z14 (${c.map(Math.round).join(', ')}): luz ${luz(c).toFixed(3)} (Esri ${luz(e).toFixed(3)} ± 0,06), `
    + `saturación ${sat(c).toFixed(3)} (≥ ${minSat.toFixed(2)}; Esri ${sat(e).toFixed(3)}), G/R ${gr(c).toFixed(3)} (Esri ${gr(e).toFixed(3)})`);
}

// 2b. Mosaico cenital z14 de 3 × 3 teselas (~7 km) alrededor de Tamanrasset, con el tejido, frente al de Esri: la luz, la
//     saturación y la dispersión entre bloques de 24 px (una corrección que acierta la mediana puede aplanar: aprendizaje 22-12).
//     main: luz 0,639 y σ(a*, b*) 9,0 (la arena quemada a manchas) frente a 0,449 y 3,8 de Esri.
{
  const z = 14, n = 2 ** z, x0 = Math.floor(((5.523 + 180) / 360) * n), y0 = Math.floor(((1 - Math.asinh(Math.tan((22.786 * Math.PI) / 180)) / Math.PI) / 2) * n);
  const img = Buffer.alloc(768 * 768 * 3), d = [0, 0, 0];
  let falta = false;
  for (let dy = -1; dy <= 1 && !falta; dy++) for (let dx = -1; dx <= 1; dx++) {
    const f = await rv.fotoBajoTesela(z, x0 + dx, y0 + dy).catch(() => null);
    if (!f) { falta = true; break; }
    const t = leerPngRGBA(await teselaCobertura(`/f/${z}/${x0 + dx}/${y0 + dy}.png`, new URLSearchParams('g=1&s=250,30&rv=1&fa=-0.1,0.08'))).rgba;
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      const q = j * 256 + i, a = t[q * 4 + 3] / 255, o = ((dy + 1) * 256 + j) * 768 * 3 + ((dx + 1) * 256 + i) * 3;
      rv.ajusteMapLibre([f[q * 3], f[q * 3 + 1], f[q * 3 + 2]], -0.1, 0.08, d);
      for (let k = 0; k < 3; k++) img[o + k] = Math.round(d[k] * (1 - a) + t[q * 4 + k] * a);
    }
  }
  if (falta) console.log('AVISO sin la foto EOX alrededor de Tamanrasset: el mosaico no se mide');
  else {
    const dir = join(RAIZ, '.tmp/prueba-sahara-ocre-mosaico'); mkdirSync(dir, {recursive: true});
    writeFileSync(join(dir, 'z14.rgb'), img);
    const m = JSON.parse(execFileSync('python3', ['-c', `import sys, json; sys.path.insert(0, 'execution')
from PIL import Image; import medir_campo as mc
Image.frombytes('RGB', (768, 768), open(sys.argv[1], 'rb').read()).save(sys.argv[2])
v = mc.medir(sys.argv[2], (0, 768), (0, 768)); print(json.dumps({k: v[k] for k in ('luz', 'G/R', 'sat', 'entre_L', 'entre_C')}))`,
    join(dir, 'z14.rgb'), join(dir, 'z14.png')], {cwd: RAIZ, encoding: 'utf8'}).trim().split('\n').pop());
    const E = {luz: 0.449, sat: 0.386, L: 5.58, C: 3.8}; // Esri del mismo mosaico, medido el 22-12 (medir_campo.medir)
    comprobar(Math.abs(m.luz - E.luz) <= 0.05 && m.sat >= 0.85 * E.sat,
      `mosaico z14 de Tamanrasset: luz ${m.luz.toFixed(3)} (Esri ${E.luz} ± 0,05), saturación ${m.sat.toFixed(3)} (≥ 0,85 × ${E.sat})`);
    comprobar(m.entre_C >= 0.7 * E.C && m.entre_C <= 1.3 * E.C && m.entre_L >= 0.7 * E.L,
      `mosaico z14 de Tamanrasset entre bloques: σ(a*, b*) ${m.entre_C.toFixed(2)} (Esri ${E.C}, ×0,7–1,3), σL* ${m.entre_L.toFixed(2)} (≥ 0,7 × ${E.L})`);
  }
}

// 3. Tejados y suelo del Sahara central = lo medido.
{
  const paleta = JSON.parse(readFileSync(join(RAIZ, 'scripts/pueblo/paleta-sahara-central.json'), 'utf8'));
  const refs = paleta.pueblos.map((p) => join(RAIZ, 'scripts/pueblo/ref-sahara', `${p}.json`));
  const otra = JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/medir_pueblo.py'), 'paleta', ...refs], {cwd: RAIZ, encoding: 'utf8'}).trim().split('\n').pop());
  comprobar(JSON.stringify(otra.materiales) === JSON.stringify(paleta.materiales), `la paleta del Sahara central sale de las 4 referencias (${paleta.pueblos.join(', ')})`);
  const mezcla = tr.tejadosRegion(5.523, 22.785);
  const colores = Object.keys(mezcla).map((k) => tr.MATERIALES_TEJADO[k]);
  const casan = paleta.materiales.every((m) => colores.some((c) => c && c.every((v, k) => v === m.rgb[k]))
    && Object.entries(mezcla).some(([k, w]) => tr.MATERIALES_TEJADO[k]?.every((v, j) => v === m.rgb[j]) && Math.abs(w - m.peso) < 0.002));
  comprobar(casan, `Tamanrasset pinta los tejados medidos del Sahara central (${Object.entries(mezcla).map(([k, w]) => `${k} ${w}`).join(', ')})`);
  const mena = tr.tejadosRegion(3.06, 36.75); // Argel: sigue en el Magreb de azoteas encaladas
  comprobar(!Object.keys(mena).some((k) => k in mezcla), `Argel sigue con la mezcla de «mena» (${Object.keys(mena).join(', ')}: la paleta del Sahara central no sale de su caja)`);
  const pt = await import(join(CODIGO, 'servidor/pueblo-teselas.mjs'));
  comprobar(JSON.stringify(pt.sueloCalle(5.523, 22.785, 'residential')) === JSON.stringify(paleta.calle_rgb)
    && JSON.stringify(pt.sueloSolar(5.523, 22.785)) === JSON.stringify(paleta.solar_rgb),
  `calles y solares de Tamanrasset = la media medida (calle ${paleta.calle_rgb}, solar ${paleta.solar_rgb})`);
}

// 4. Casco de Tamanrasset con el revelado, como en Satélite (z17 ≈ la resolución de la ortofoto).
{
  const refJ = join(RAIZ, 'scripts/pueblo/ref-sahara/tamanrasset.json');
  const R = JSON.parse(readFileSync(refJ, 'utf8'));
  const [lon0, lat0, lon1, lat1] = R.caja, z = 17, zb = 14;
  const n = 2 ** z, tx = (lon) => ((lon + 180) / 360) * n, ty = (lat) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
  const X0 = Math.floor(tx(lon0)), X1 = Math.floor(tx(lon1)), Y0 = Math.floor(ty(lat1)), Y1 = Math.floor(ty(lat0));
  const d = join(RAIZ, '.tmp/prueba-sahara-ocre');
  rmSync(d, {recursive: true, force: true}); mkdirSync(d, {recursive: true});
  let faltan = 0;
  for (let x = X0; x <= X1; x++) for (let y = Y0; y <= Y1; y++) {
    const k = 2 ** (z - zb), fe = join(d, `eox-${zb}-${Math.floor(x / k)}-${Math.floor(y / k)}.jpg`);
    if (!existsSync(fe)) { const e = await teselaHiperreal(zb, Math.floor(x / k), Math.floor(y / k)).catch(() => null); if (e) writeFileSync(fe, e); else faltan++; }
    const c = await teselaCobertura(`f/${z}/${x}/${y}.png`, new URLSearchParams('g=1&s=130,58&rv=1&fa=-0.1,0.08')).catch(() => null);
    if (c) writeFileSync(join(d, `cob-${z}-${x}-${y}.png`), c); else faltan++;
  }
  if (faltan) console.log(`AVISO casco de Tamanrasset sin ${faltan} teselas (sin red ni caché): no se mide`);
  else {
    writeFileSync(join(d, 'caja.json'), JSON.stringify({lon0, lat0, lon1, lat1, z, zb, X0, X1, Y0, Y1}));
    const m = JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/medir_pueblo.py'), 'mapa', d, `--ref=${refJ}`], {cwd: RAIZ, encoding: 'utf8', maxBuffer: 1 << 24}).trim().split('\n').pop());
    const o = R.metricas_ortofoto;
    comprobar(m.crema <= 0.08, `casco de Tamanrasset sin meseta crema: ${m.crema.toFixed(3)} (ortofoto ${o.crema.toFixed(3)}; ≤ 0,08)`);
    comprobar(Math.abs(m.lum_media - o.lum_media) <= 0.1, `casco de Tamanrasset: luz ${m.lum_media.toFixed(3)} (ortofoto ${o.lum_media.toFixed(3)} ± 0,1)`);
    comprobar(m.dist_hist <= 0.45, `casco de Tamanrasset: distancia de histograma ${m.dist_hist.toFixed(3)} (≤ 0,45)`);
    comprobar(m.verde >= 0.5 * o.verde, `casco de Tamanrasset: verde de los patios ${m.verde.toFixed(3)} (≥ 0,5 × ${o.verde.toFixed(3)} de la ortofoto)`);
  }
}

console.log(fallos ? `\n${fallos} FALLOS` : '\nTODO BIEN: el Sahara quemado y su pueblo, con la luz, el tono y los tejados de su foto real');
process.exit(fallos ? 1 : 0);
