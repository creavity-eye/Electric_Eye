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
//   7. Tierra (22-12, encargo tierra-desierto): la escena de desierto del LUGAR (fracción de suelo desnudo de WorldCover en la
//      región, src/desierto-region.ts) separa los desiertos de los paisajes calibrados; el velo de los usos del plano va hacia el
//      color del casco de la región a su misma luz; y la película deja la arena con su croma aunque el plano gris contamine la
//      muestra del cuadro. Con main falla.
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
  // Calles por su superficie de OSM (22-12, encargo sahara-pueblo): asfalto y tierra medidos por separado en las ortofotos
  // (execution/medir_pueblo.py calles); sin etiqueta, asfaltadas las troncales (primary…tertiary) y de tierra las demás.
  const ig = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  comprobar(ig(pt.sueloCalle(5.523, 22.785, 'minor'), paleta.calle_tierra_rgb) && ig(pt.sueloCalle(5.523, 22.785, 'primary'), paleta.calle_asfalto_rgb)
    && ig(pt.sueloCalle(5.523, 22.785, 'minor', 'paved'), paleta.calle_asfalto_rgb) && ig(pt.sueloCalle(5.523, 22.785, 'primary', 'unpaved'), paleta.calle_tierra_rgb)
    && ig(pt.sueloSolar(5.523, 22.785), paleta.solar_rgb),
  `calles y solares de Tamanrasset = la media medida (asfalto ${paleta.calle_asfalto_rgb}, tierra ${paleta.calle_tierra_rgb}, solar ${paleta.solar_rgb})`);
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

// 5. La película en el oblicuo de Satélite (22-12, 2.ª vuelta del juez absoluto): en la ventana del cazador (Tamanrasset z14 a 45°)
//    la arena salía gris parduzca (saturación 0,250 frente a 0,339 de Esri del mismo encuadre; σ(a*, b*) entre bloques 1,10
//    frente a 4,1). Quitando etapas en el render real (EE_GLOBAL_OPC): sin la película 0,311 y 1,70, sin etalonaje, lente,
//    desenfoque ni bruma igual; y dentro de la película, tierraPelicula sola (calibrada con los amarillo-verdes de Urabá frente a
//    AI Telly). Aquí se aplica la película de la ruta de CPU (sin hora dorada en este sol: ganancias 1) a la ventana del
//    fotograma real SIN película (scripts/qa/referencias-foto/sahara-tamanrasset-oblicuo-z14-sin-pelicula.png). Malo conocido:
//    la compresión entera (arena = 0) da 0,250.
{
  const lm = await import(join(CODIGO, 'src/lente-mapa.ts')).catch(() => null);
  const fx = join(RAIZ, 'scripts/qa/referencias-foto/sahara-tamanrasset-oblicuo-z14-sin-pelicula.png');
  if (!lm || !lm.tierraPelicula) comprobar(false, 'no se carga src/lente-mapa.ts (node --experimental-strip-types)');
  else {
    const {rgba, w: ancho, h: alto} = leerPngRGBA(readFileSync(fx));
    const ar = lm.arenaDesnuda ?? (() => 0); // el código de antes no la tiene: la compresión entera
    let desiertoV = 1;
    const lut = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) lut[i] = Math.round(255 * lm.curvaFilmica(i / 255));
    const pelicula = (conArena) => {
      const o = Buffer.alloc(ancho * alto * 3);
      for (let q = 0; q < ancho * alto; q++) {
        const r0 = rgba[q * 4], g0 = rgba[q * 4 + 1], b0 = rgba[q * 4 + 2];
        let [r, g, b] = lm.tierraPelicula(lut[r0] / 255, lut[g0] / 255, lut[b0] / 255, conArena ? desiertoV * ar(r0, g0, b0) : 0).map((v) => v * 255);
        const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        if (L > 200) { const a = Math.min(0.5, (L - 200) / 110); r += (L - r) * a; g += (L - g) * a; b += (L - b) * a; }
        o[q * 3] = Math.round(r); o[q * 3 + 1] = Math.round(g); o[q * 3 + 2] = Math.round(b);
      }
      return o;
    };
    const dir = join(RAIZ, '.tmp/prueba-sahara-ocre-pelicula'); mkdirSync(dir, {recursive: true});
    const medir = (buf, nombre) => {
      writeFileSync(join(dir, `${nombre}.rgb`), buf);
      return JSON.parse(execFileSync('python3', ['-c', `import sys, json; sys.path.insert(0, 'execution')
from PIL import Image; import medir_campo as mc
Image.frombytes('RGB', (${ancho}, ${alto}), open(sys.argv[1], 'rb').read()).save(sys.argv[2])
v = mc.medir(sys.argv[2], (0, ${alto}), (0, ${ancho})); print(json.dumps({k: v[k] for k in ('luz', 'G/R', 'sat', 'entre_L', 'entre_C')}))`,
      join(dir, `${nombre}.rgb`), join(dir, `${nombre}.png`)], {cwd: RAIZ, encoding: 'utf8'}).trim().split('\n').pop());
    };
    const ent = Buffer.alloc(ancho * alto * 3);
    for (let q = 0; q < ancho * alto; q++) for (let k = 0; k < 3; k++) ent[q * 3 + k] = rgba[q * 4 + k];
    { let f = 0; for (let q = 0; q < ancho * alto; q++) f += ar(rgba[q * 4], rgba[q * 4 + 1], rgba[q * 4 + 2]); desiertoV = (lm.desiertoDe ?? (() => 0))(f / (ancho * alto)); }
    const m0 = medir(ent, 'sin-pelicula'), mal = medir(pelicula(false), 'compresion-entera'), m = medir(pelicula(true), 'arena');
    const E = {sat: 0.339, C: 4.13}; // Esri World Imagery del mismo encuadre (execution/referentes_contraste.py, medir_campo.medir)
    comprobar(m.sat >= 0.30 && mal.sat < 0.30 && Math.abs(m.luz - m0.luz) <= 0.02,
      `oblicuo de Satélite z14 en Tamanrasset con la película: saturación ${m.sat.toFixed(3)} (≥ 0,30; sin película ${m0.sat.toFixed(3)}, `
      + `con la compresión entera ${mal.sat.toFixed(3)}; Esri ${E.sat}), luz ${m.luz.toFixed(3)} (sin película ${m0.luz.toFixed(3)} ± 0,02)`);
    comprobar(m.entre_C >= 0.9 * m0.entre_C && mal.entre_C < 0.9 * m0.entre_C,
      `oblicuo de Tamanrasset entre bloques: σ(a*, b*) ${m.entre_C.toFixed(2)} (≥ 0,9 × ${m0.entre_C.toFixed(2)} sin película; con la compresión entera ${mal.entre_C.toFixed(2)}; Esri ${E.C})`);
    // La arena real: los 25 desiertos de la calibración (luz, G/R y saturación de su foto) caen en la familia; la vegetación no.
    const ps = Object.values(cal.quemado?.loo?.por_sitio ?? {});
    const dentro = ps.filter(({medidas: {luz: l, gr: g, sat: s}}) => {
      // Arena: el rojo es el canal alto y el azul el bajo (B = R·(1 − s), G = R·G/R) con la luz de la foto.
      const R = (255 * l[2]) / (0.2126 + 0.7152 * g[2] + 0.0722 * (1 - s[2]));
      return ar(R, R * g[2], R * (1 - s[2])) >= 0.9;
    }).length;
    comprobar(ps.length >= 20 && dentro >= 0.9 * ps.length, `la arena real de ${ps.length} desiertos (su foto) es arena desnuda para la película: ${dentro}`);
    // Escena de desierto: la parte de la tierra que es arena desnuda (la muestra de la película es la tierra del 55 % de abajo).
    const fArena = (img, n) => { let f = 0; for (let q = 0; q < n; q++) f += ar(img[q * 4], img[q * 4 + 1], img[q * 4 + 2]); return f / n; };
    const des = lm.desiertoDe ?? (() => 0);
    const fS = fArena(rgba, ancho * alto);
    comprobar(des(fS) >= 0.99, `la ventana de Tamanrasset es un desierto para la película: arena desnuda ${(100 * fS).toFixed(0)} % de la tierra → ${des(fS).toFixed(2)}`);
    // Donde se calibró la compresión (Urabá real de Sentinel-2, la muestra real de Necoclí t27,5 de prueba-curva-foto) no es
    // desierto: la compresión sigue entera (desiertoDe = 0) aunque haya ocre suelto.
    for (const ref of ['scripts/critico/calibracion/tierra-uraba-s2.jpg', 'scripts/critico/calibracion/foto-muestra-t27-16x9.png', 'scripts/critico/calibracion/sano-region.jpg']) {
      const f = join(RAIZ, ref);
      if (!existsSync(f)) { console.log(`AVISO falta ${ref}`); continue; }
      const raw = execFileSync('python3', ['-c', `import sys; from PIL import Image
im = Image.open(sys.argv[1]).convert('RGBA'); sys.stdout.buffer.write(im.size[0].to_bytes(4, 'little') + im.size[1].to_bytes(4, 'little') + im.tobytes())`, f], {maxBuffer: 1 << 26});
      const W = raw.readUInt32LE(0), H = raw.readUInt32LE(4), px = raw.subarray(8);
      // Sin el agua (oscura con azul ≥ rojo, como la muestra de lutsPelicula) y solo el 55 % de abajo.
      let fa = 0, nt = 0;
      for (let y = Math.round(H * 0.45); y < H; y++) for (let x = 0; x < W; x++) {
        const q = (y * W + x) * 4, r = px[q], g = px[q + 1], b = px[q + 2];
        if (0.2126 * r + 0.7152 * g + 0.0722 * b < 0.32 * 255 && b >= r && b >= 0.9 * g) continue;
        fa += ar(r, g, b); nt++;
      }
      fa /= Math.max(1, nt);
      comprobar(Boolean(lm.desiertoDe) && des(fa) === 0, `${ref.split('/').pop()}: arena desnuda ${(100 * fa).toFixed(1)} % de la tierra → desierto ${des(fa).toFixed(2)} (0: la compresión de la película sigue entera)`);
    }
    const ts = Boolean(lm.arenaDesnuda) && [[200, 170, 120], [120, 140, 60], [90, 120, 70], [170, 150, 105], [150, 110, 80]].every(([r, g, b]) => Math.abs(lm.arenaDesnuda(r, g, b)
      - Math.min(1, Math.max(0, (r / b - 1.2) / 0.1)) * Math.min(1, Math.max(0, (1 - g / r) / 0.05)) * Math.min(1, Math.max(0, (g / r - 0.74) / 0.06))
      * Math.min(1, Math.max(0, ((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 - 0.22) / 0.06))) < 1e-9);
    comprobar(ts, 'arenaDesnuda = su definición (R/B 1,20–1,30, G/R 0,74–0,80 y 0,95–1,00, luz 0,22–0,28)');
    const fs = readFileSync(join(CODIGO, 'src/lente-mapa.ts'), 'utf8'), cg = readFileSync(join(CODIGO, 'src/compositor-gl.ts'), 'utf8');
    comprobar(cg.includes('${GLSL_ARENA}') && fs.includes('${GLSL_ARENA}') && /desierto \* arenaDesnuda\(c0\)/.test(fs) && /desierto \* arenaDesnuda\(c0\)/.test(cg),
      'la GPU (FS de la película y src/compositor-gl.ts) deja fuera la arena desnuda con la misma cuenta (GLSL_ARENA)');
  }
}

// 6. El etalonaje de foto del Hiperreal y el plano de Tierra (22-12, encargo sahara-croma; juez absoluto: en Hiperreal y Tierra
//    la arena de Tamanrasset seguía gris frente a Esri y Bing del mismo encuadre). Quitando etapas en el render real
//    (EE_GLOBAL_OPC; el interruptor cambia el fotograma, md5): en Hiperreal la croma la quitaba el etalonaje de foto (ventana z14
//    saturación 0,211 con él, 0,298 sin él; z17 0,227 / 0,336) y, dentro de él, cromaTierra (la compresión de la tierra calibrada
//    con los amarillo-verdes de Urabá); la película solo un 0,01–0,05 más. Aquí se aplica el etalonaje de la ruta de CPU
//    (etalonarFotoRGBA, src/curva-foto.ts: el mismo código que etalonajeFoto) al fotograma real SIN etalonaje ni película
//    (scripts/qa/referencias-foto/sahara-tamanrasset-hiperreal-z1{4,7}-sin-etalonaje.jpg). Malo conocido: la compresión entera
//    (desierto = 0), que es lo que hace main. En Tierra la etapa de cámara (la película) no pasa el corte de desierto en
//    ninguna escena del Sahara sin cambiar Marsella o Nuuk (medido: no se toca), y la lámina crema era el plano: el uadi de OSM
//    (agua intermitente) pintado con la arena de carta al 75 % sobre la foto.
{
  const cf = await import(join(CODIGO, 'src/curva-foto.ts')).catch(() => null);
  if (!cf || !cf.etalonarFotoRGBA || !cf.parametrosMuestraFoto || !cf.desiertoFoto) comprobar(false, 'src/curva-foto.ts no tiene etalonarFotoRGBA, parametrosMuestraFoto ni desiertoFoto (el etalonaje de foto sin DOM)');
  else {
    const {solMapa} = await import(join(CODIGO, 'src/sol-mapa.ts'));
    const leer = (f) => {
      const raw = execFileSync('python3', ['-c', `import sys; from PIL import Image
im = Image.open(sys.argv[1]).convert('RGBA'); s = im.resize((192, 108), Image.BOX)
sys.stdout.buffer.write(im.size[0].to_bytes(4, 'little') + im.size[1].to_bytes(4, 'little') + im.tobytes() + s.tobytes())`, f], {maxBuffer: 1 << 28});
      const w = raw.readUInt32LE(0), h = raw.readUInt32LE(4);
      return {w, h, d: new Uint8ClampedArray(raw.subarray(8, 8 + w * h * 4)), md: raw.subarray(8 + w * h * 4)};
    };
    const dir = join(RAIZ, '.tmp/prueba-sahara-ocre-etalonaje'); mkdirSync(dir, {recursive: true});
    const medirV = (d, w, h, nombre, filas, cols) => {
      const rgb = Buffer.alloc(w * h * 3);
      for (let q = 0; q < w * h; q++) for (let k = 0; k < 3; k++) rgb[q * 3 + k] = d[q * 4 + k];
      writeFileSync(join(dir, `${nombre}.rgb`), rgb);
      return JSON.parse(execFileSync('python3', ['-c', `import sys, json; sys.path.insert(0, 'execution')
from PIL import Image; import medir_campo as mc
Image.frombytes('RGB', (${w}, ${h}), open(sys.argv[1], 'rb').read()).save(sys.argv[2])
v = mc.medir(sys.argv[2], (${filas[0]}, ${filas[1]}), (${cols[0]}, ${cols[1]})); print(json.dumps({k: v[k] for k in ('luz', 'G/R', 'sat', 'entre_L', 'entre_C')}))`,
      join(dir, `${nombre}.rgb`), join(dir, `${nombre}.png`)], {cwd: RAIZ, encoding: 'utf8'}).trim().split('\n').pop());
    };
    const calidez = solMapa({}, 22.785).calidez;
    // Ventanas de la arena (960×540) y la foto real del mismo encuadre (execution/referentes_contraste.py, medir_campo.medir):
    // z14, la del cazador (Esri 0,339 · Bing 0,353); z17, el solar del uadi arriba a la izquierda (Esri no tiene foto: Bing 0,471).
    for (const [z, filas, cols, real, min] of [[14, [300, 500], [300, 660], 0.339, 0.29], [17, [15, 90], [20, 280], 0.471, 0.33]]) {
      const {w, h, d, md} = leer(join(RAIZ, `scripts/qa/referencias-foto/sahara-tamanrasset-hiperreal-z${z}-sin-etalonaje.jpg`));
      const p = cf.parametrosMuestraFoto(md, 192, 108, calidez, 45);
      comprobar(p.desierto >= 0.99, `Hiperreal z${z} de Tamanrasset: la foto que entra al etalonaje es un desierto (desiertoFoto ${p.desierto.toFixed(2)})`);
      const bien = new Uint8ClampedArray(d), mal = new Uint8ClampedArray(d);
      cf.etalonarFotoRGBA(bien, w, h, p);
      cf.etalonarFotoRGBA(mal, w, h, {...p, desierto: 0});
      const m = medirV(bien, w, h, `z${z}-arena`, filas, cols), x = medirV(mal, w, h, `z${z}-compresion-entera`, filas, cols);
      comprobar(m.sat >= min && x.sat < min && Math.abs(m.luz - x.luz) <= 0.01,
        `Hiperreal z${z}: saturación de la arena tras el etalonaje ${m.sat.toFixed(3)} (≥ ${min}; con la compresión entera ${x.sat.toFixed(3)}; `
        + `foto real ${real}), luz ${m.luz.toFixed(3)} (la misma: ${x.luz.toFixed(3)})`);
      comprobar(m.entre_C >= 1.3 * x.entre_C && m['G/R'] <= x['G/R'],
        `Hiperreal z${z}: σ(a*, b*) entre bloques ${m.entre_C.toFixed(2)} (≥ 1,3 × ${x.entre_C.toFixed(2)} de la compresión entera) y G/R ${m['G/R'].toFixed(3)} (≤ ${x['G/R'].toFixed(3)}: más ocre)`);
    }
    // Fuera del desierto, nada: la muestra real de Urabá (Sentinel-2), la de Necoclí t27,5, la región sana y la foto EOX de la
    // selva, Nuuk, Nueva York y Chamonix dan desiertoFoto = 0 (el etalonaje queda byte a byte; barrido del 22-12).
    for (const ref of ['scripts/critico/calibracion/tierra-uraba-s2.jpg', 'scripts/critico/calibracion/foto-muestra-t27-16x9.png', 'scripts/critico/calibracion/sano-region.jpg',
      'scripts/qa/referencias-foto/real-eox-selva-congo-z10-320.jpg', 'scripts/qa/referencias-foto/real-eox-groenlandia-z10-320.jpg',
      'scripts/qa/referencias-foto/real-eox-nueva-york-z10-320.jpg', 'scripts/qa/referencias-foto/real-eox-alpes-chamonix-z10-320.jpg']) {
      if (!existsSync(join(RAIZ, ref))) { console.log(`AVISO falta ${ref}`); continue; }
      const {md} = leer(join(RAIZ, ref));
      comprobar(cf.desiertoFoto(md, 192, 108) === 0, `${ref.split('/').pop()}: no es un desierto para el etalonaje (desiertoFoto 0)`);
    }
    // Sin arena, cromaTierra es la de siempre (la misma cuenta en coma flotante).
    let igual = true;
    for (let i = 0; i < 2000; i++) {
      const h = (n) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
      const R = 255 * h(1), G = 255 * h(2), B = 255 * h(3), l = 0.2126 * R + 0.7152 * G + 0.0722 * B;
      const mx = Math.max(R, G, B), s = mx > 0 ? (mx - Math.min(R, G, B)) / mx : 0;
      const antes = s <= 0.16 ? 1 : 1 - cf.pesoTierra(R, G, B, l) * (1 - (0.16 + (s - 0.16) * 0.45) / s);
      if (cf.cromaTierra(R, G, B, l) !== antes || cf.cromaTierra(R, G, B, l, 0) !== antes) igual = false;
    }
    comprobar(igual, 'cromaTierra sin arena = la de antes (2000 colores, idéntica)');
    const ov = readFileSync(join(CODIGO, 'src/overlay.ts'), 'utf8'), cg = readFileSync(join(CODIGO, 'src/compositor-gl.ts'), 'utf8'), lm = readFileSync(join(CODIGO, 'src/lente-mapa.ts'), 'utf8');
    comprobar(/FRAG_FOTO[\s\S]*\$\{GLSL_ARENA\}[\s\S]*desierto \* arenaDesnuda\(c\)/.test(ov) && /desiertoF \* arenaDesnuda\(k\)/.test(cg)
      && /uber\.u\('desiertoF'\), f\.desierto/.test(cg),
      'la GPU (FRAG_FOTO y la etapa «foto» de src/compositor-gl.ts) deja fuera la arena desnuda con la misma cuenta');
    comprobar(/desiertoEscena \?\? 0/.test(lm) && /lutsPelicula\(src, ww, hh, \{\.\.\.peli, desiertoEscena\}\)/.test(ov) && /aireMarPelicula\(vista, h, estilo, o\), desiertoEscena\}/.test(ov),
      'la película hereda la escena de desierto del etalonaje (compositor de la GPU y ruta clásica)');
    const c2 = readFileSync(join(CODIGO, 'src/ciudad2d.ts'), 'utf8');
    comprobar(/\.\.\.\(p\.sobreFoto \? \[\] : \[\{id: 'plano-agua-seca'/.test(c2),
      'Tierra (sobre la foto): el lecho seco de OSM no se pinta con la arena de carta (la foto ya trae el uadi)');
  }
}

// 7. Tierra en el Sahara (22-12, encargo tierra-desierto): la arena salía gris (ventana z14 saturación 0,188, Esri 0,339; z17
//    0,228, Bing 0,471). Quitando capas en el render real: el plano de ciudad (usos al 30 % en el gris oliva de la tierra del
//    estilo, calles blancas) agrisaba la arena (sin los usos 0,237; sin plano 0,306) y sus píxeles bajaban la arena desnuda de la
//    muestra de la película al 40 % (sin plano 97 %), así que la película comprimía la arena (desiertoDe = 0). El dato que separa
//    los desiertos de los paisajes calibrados es la fracción de suelo desnudo de ESA WorldCover en la región
//    (public/data/coberturas-rejilla.png, src/desierto-region.ts), no el color del cuadro (Marsella z10: 46 % de garriga).
{
  const dr = await import(join(CODIGO, 'src/desierto-region.ts')).catch(() => null);
  const lm = await import(join(CODIGO, 'src/lente-mapa.ts')).catch(() => null);
  if (!dr || !dr.fraccionDesnudoRegion || !dr.haciaSuelo) comprobar(false, 'falta src/desierto-region.ts (escena de desierto del lugar y velo de los usos hacia el casco de la región)');
  else {
    const rej = execFileSync('python3', ['-c', `import sys; from PIL import Image; im = Image.open(sys.argv[1]); assert im.size == (1440, 720)
sys.stdout.buffer.write(im.convert('L').tobytes() if im.mode != 'P' else im.tobytes())`, join(RAIZ, 'public/data/coberturas-rejilla.png')], {maxBuffer: 1 << 24});
    const desiertos = {Tamanrasset: [5.523, 22.785], Atacama: [-69.2, -23.6], Riad: [46.7, 24.7], Dubái: [55.27, 25.2], Leh: [77.58, 34.16], 'Las Vegas': [-115.14, 36.17], Gobi: [105, 43]};
    const calibrados = {Marsella: [5.37, 43.296], Nuuk: [-51.722, 64.175], Járkov: [36.6, 49.7], 'selva del Congo': [23.6, 0.2], Necoclí: [-76.784, 8.426], Cusco: [-71.967, -13.532],
      Chamonix: [6.869, 45.923], 'Nueva York': [-73.985, 40.748], Manaos: [-60.025, -3.119], Tokio: [139.767, 35.681], Madrid: [-3.7, 40.42], Almería: [-2.46, 36.84], 'Alice Springs': [133.88, -23.7]};
    const d = (ll) => dr.desiertoRegionDe(rej, ...ll);
    const sd = Object.entries(desiertos).map(([n, ll]) => `${n} ${d(ll).toFixed(2)}`), sc = Object.entries(calibrados).filter(([, ll]) => d(ll) > 0).map(([n, ll]) => `${n} ${d(ll).toFixed(2)}`);
    comprobar(Object.values(desiertos).every((ll) => d(ll) >= 0.99), `desiertos del mundo con su escena de desierto por WorldCover: ${sd.join(', ')}`);
    comprobar(sc.length === 0, `paisajes calibrados sin escena de desierto (0, la película y el plano como estaban)${sc.length ? ': ' + sc.join(', ') : ''}`);
    // Sin saltos al cruzar celdas: a lo largo de 2° alrededor de Tamanrasset la fracción cambia poco de un paso de 0,01° al siguiente.
    // (de oeste a este por El Cairo: del desierto líbico al valle del Nilo y al desierto arábigo).
    let salto = 0, prev = null, fmin = 1, fmax = 0;
    for (let x = 28.5; x <= 34; x += 0.01) {
      const f = dr.fraccionDesnudoRegion(rej, x, 30.04); fmin = Math.min(fmin, f); fmax = Math.max(fmax, f);
      if (prev != null) salto = Math.max(salto, Math.abs(f - prev)); prev = f;
    }
    comprobar(salto <= 0.03 && fmax - fmin >= 0.2, `la fracción de la región es continua al mover la cámara: por El Cairo va de ${fmin.toFixed(2)} a ${fmax.toFixed(2)} con un salto máximo de ${salto.toFixed(3)} por 0,01°`);
    // Velo de los usos hacia el casco de la región: con d = 0 el color tal cual; con d = 1 la cromaticidad del color medio de los
    // tejados de la región (en el Sahara central, medidos en las ortofotos de 4 pueblos) y su misma luz.
    const hx = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    const base = ['#A29F8D', '#908E7D', '#C9C3B0', '#8F8C7B'];
    let okV = Boolean(dr.colorPuebloRegion && dr.haciaSuelo);
    const refs = {};
    if (okV) for (const [n, ll] of Object.entries({Tamanrasset: desiertos.Tamanrasset, Riad: desiertos.Riad, 'Las Vegas': desiertos['Las Vegas']})) {
      const ref = dr.colorPuebloRegion(...ll); refs[n] = ref;
      okV &&= base.every((c) => dr.haciaSuelo(c, 0, ref) === c) && base.every((c) => {
        const a = hx(dr.haciaSuelo(c, 1, ref));
        return Math.abs(luz(a) - luz(hx(c))) <= 1.5 / 255 && Math.abs(gr(a) - gr(ref)) <= 0.012 && Math.abs(sat(a) - sat(ref)) <= 0.012;
      });
    }
    const rt = refs.Tamanrasset;
    comprobar(okV && sat(rt) >= 0.25 && gr(rt) <= 0.92, `velo de los usos hacia el casco de la región a su misma luz (Tamanrasset: tejados del Sahara central, saturación `
      + `${rt ? sat(rt).toFixed(3) : '—'}, G/R ${rt ? gr(rt).toFixed(3) : '—'}; el gris oliva del estilo, 0,13 y 0,98); con d = 0, idéntico`);
    // La película en Tierra z14 (fotogramas reales sin película). (a) Con el plano gris de main, la arena desnuda de la muestra de
    // la película (el 55 % de abajo, filas 243–540 de 960 × 540) no llega al 55 %: la escena del cuadro no es un desierto aunque
    // lo sea; la del lugar sí. (b) En la ventana del cazador de la rama (filas 300–500, columnas 300–660), la película con la
    // escena del lugar deja la arena con su croma; sin ella (desierto 0) la comprimía.
    const leerRGBA = (f) => { const raw = execFileSync('python3', ['-c', `import sys; from PIL import Image
im = Image.open(sys.argv[1]).convert('RGBA'); sys.stdout.buffer.write(im.size[0].to_bytes(4, 'little') + im.size[1].to_bytes(4, 'little') + im.tobytes())`, f], {maxBuffer: 1 << 24});
      return {W: raw.readUInt32LE(0), H: raw.readUInt32LE(4), rgba: raw.subarray(8)}; };
    const fm = join(RAIZ, 'scripts/qa/referencias-foto/sahara-tamanrasset-tierra-z14-sin-pelicula-main-abajo.jpg');
    const fv = join(RAIZ, 'scripts/qa/referencias-foto/sahara-tamanrasset-tierra-z14-sin-pelicula-ventana.jpg');
    if (!existsSync(fm) || !existsSync(fv) || !lm?.tierraPelicula) comprobar(false, 'faltan los fotogramas de Tierra z14 sin película o src/lente-mapa.ts');
    else {
      const m = leerRGBA(fm);
      let fa = 0, nt = 0;
      for (let q = 0; q < m.W * m.H; q++) {
        const r = m.rgba[q * 4], g = m.rgba[q * 4 + 1], b = m.rgba[q * 4 + 2];
        if (0.2126 * r + 0.7152 * g + 0.0722 * b < 0.32 * 255 && b >= r && b >= 0.9 * g) continue;
        fa += lm.arenaDesnuda(r, g, b); nt++;
      }
      const dCuadro = lm.desiertoDe(fa / nt), dLugar = d(desiertos.Tamanrasset);
      comprobar(dCuadro === 0 && dLugar >= 0.99, `con el plano gris de main la muestra de la película tiene un ${(100 * fa / nt).toFixed(0)} % de arena desnuda (escena de desierto `
        + `del cuadro ${dCuadro.toFixed(2)}); la del lugar, ${dLugar.toFixed(2)}`);
      const v = leerRGBA(fv), lut = new Uint8ClampedArray(256);
      for (let i = 0; i < 256; i++) lut[i] = Math.round(255 * lm.curvaFilmica(i / 255));
      // Saturación de la mediana por canal, como execution/medir_campo.py.
      const ventana = (des) => { const c = [[], [], []];
        for (let q = 0; q < v.W * v.H; q++) {
          const r0 = v.rgba[q * 4], g0 = v.rgba[q * 4 + 1], b0 = v.rgba[q * 4 + 2];
          lm.tierraPelicula(lut[r0] / 255, lut[g0] / 255, lut[b0] / 255, des * lm.arenaDesnuda(r0, g0, b0)).forEach((x, k) => c[k].push(x));
        }
        return sat(c.map((a) => a.sort((x, y) => x - y)[a.length >> 1])); };
      const mal = ventana(0), bien = ventana(dLugar);
      // Sin película la ventana da 0,255: con la escena del lugar la película la deja (± 0,02); con la del cuadro de main, no.
      comprobar(bien >= 0.24 && bien >= mal + 0.025, `ventana de Tierra z14 con la película: saturación ${mal.toFixed(3)} con la escena del cuadro de main (0) → ${bien.toFixed(3)} con la del lugar `
        + `(≥ 0,24 y ≥ +0,025; sin película 0,255; el fotograma real con la película, 0,255; main 0,188; Esri 0,339)`);
    }
    const ov = readFileSync(join(CODIGO, 'src/overlay.ts'), 'utf8'), cp = readFileSync(join(CODIGO, 'src/capas.ts'), 'utf8'), ex = readFileSync(join(CODIGO, 'src/exportar.ts'), 'utf8');
    comprobar((ov.match(/desiertoRegion\(vista\?\.lon, vista\?\.lat\)/g) ?? []).length === 2 && /lon: this\.map\.getCenter\(\)\.lng/.test(ex)
      && /'hiperreal', 'satelite', 'tierra'\]\.includes\(this\.p\.estilo\) \? rejillaCoberturasLista\(\)/.test(ex),
      'la escena de desierto del lugar entra en la película y el etalonaje por las dos rutas (GPU y clásica) y el render espera la rejilla en los estilos de foto');
    comprobar(/p\.estilo === 'tierra'\) actualizarPlanoDesierto\(map, c\.lng, c\.lat, desiertoRegion\(c\.lng, c\.lat\)\)/.test(cp),
      'Tierra: el velo de los usos del plano va hacia el casco de la región en un desierto, en cada fotograma');
  }
}

console.log(fallos ? `\n${fallos} FALLOS` : '\nTODO BIEN: el Sahara quemado y su pueblo, con la luz, el tono y los tejados de su foto real');
process.exit(fallos ? 1 : 0);
