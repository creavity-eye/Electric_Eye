// Paso de la Tierra al espacio y Tierra desde la órbita (quejas del 10-11, «Necoclí to the ISS»).
//  A) Continuidad: la vista espacial empieza PRELUDIO_ESPACIO s antes del SECO y se funde con el mapa solo mientras sube
//     mirando al suelo; nunca un fundido sobre el negro. Con fotogramas (--fotogramas <carpeta> con t-*.png de la subida):
//     el brillo medio y el color no saltan más de 0,06 entre fotogramas consecutivos y nunca hay un fotograma gris
//     (brillo < 0,12 con saturación < 0,05 entre dos fotogramas claros).
//  B) Nitidez: bajo la órbita hay tesela de detalle de NASA GIBS a ≤ 1,1 km por texel (color Blue Marble NG y nubes VIIRS
//     del mismo día que la textura global), que cubre lo visible (≥ 30° × 20° delante de la marcha) y el sombreador la
//     usa para el suelo, las nubes y su sombra. Con red (--red), descarga una tesela y mide la nitidez (gradiente medio).
//  C) Limbo de día azul (12-11, t = 48 s del reel Necoclí → ISS: limbo y bruma del horizonte salmón, R 113 G 81 B 96):
//     el limbo y la bruma pasan por limboDiurno (azul con el Sol alto, naranja solo junto al terminador), y su réplica en
//     JS da azul de día, deja el naranja rasante y no tiñe el blanco. Con --limbo <carpeta de .jpg/.png de la vista
//     espacial> mide el tono real con execution/medir_limbo.py (B/R ≥ 1,2; antes 0,84–1,02, después 1,30–1,72).
//  D) Tierra «burda» (12-11, reel Necoclí → ISS, 38–65 s: mar azul marino plano R 23 G 36 B 73, nubes recortadas en
//     blanco sin volumen ni sombra, ni rastro del brillo del Sol). Referente: fotos de la ISS (eol.jsc.nasa.gov) y la
//     cámara HDEV. El sombreador lleva sunglint de Cox y Munk (pendientes del oleaje con varianza 0,02–0,06), mar con
//     Fresnel que refleja el cielo, nubes con relieve iluminado y borde traslúcido, y su sombra quita ≥ 70 % del Sol. La
//     réplica en JS exige un brillo ancho (a 10° del espejo aún ≥ 1,5× el mar difuso; el Phong de antes daba 0,1×).
//     Con --tierra <carpeta de .png de la vista espacial> mide el cuadro: < 55 % negro y liso (crítico de vídeo) y el
//     mar no azul marino saturado (B/R mediana del cuarto de abajo ≤ 3,8; antes 4,0–4,3; fotos de la ISS ~2,5–3).
// Uso: node scripts/prueba-espacio-real.mjs [--red] [--fotogramas <carpeta con .ppm>] [--limbo <carpeta>] [--tierra <carpeta>]
import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';

let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), 'utf8');

// A) Código: subida y fundido.
const oa = leer('src/orbita-acople.ts');
const pre = Number(oa.match(/PRELUDIO_ESPACIO = ([\d.]+)/)?.[1]);
const dis = Number(oa.match(/DISOLVER_ESPACIO = ([\d.]+)/)?.[1]);
if (!(pre >= 2.5 && dis > 0 && dis < pre)) mal(`subida ${pre} s y fundido ${dis} s: el fundido debe acabar antes de mirar al espacio`);
const ve = leer('src/vista-espacial.ts');
if (/alfa: Math\.min\(1, \(t - s0\) \/ 1\.2\)/.test(ve)) mal('vuelve el fundido de 1,2 s sobre el negro del espacio');
if (!/altIni \+ \(alt - altIni\)/.test(ve)) mal('la altitud de la vista no sube de la de la misión a la de la órbita (salto de escala)');
// 13-11: la subida arranca con la cámara ENTERA del mapa en el relevo (posición, rumbo, inclinación y campo), no solo su rumbo.
if (!/vistaEn\(p\.camara, sp,[^\n]*\n[^\n]*camaraDelMapa\(vm\)/.test(ve)) mal('la subida no arranca con la cámara del mapa (posición, rumbo e inclinación del relevo)');
if (!/if \(pre >= 1\) pintarHud/.test(ve)) mal('los rótulos de fase salen durante la subida');

if (!/naveHasta: inicioEspacio/.test(leer('src/capa-ataques.ts')) || !/o\.naveHasta != null && s >= o\.naveHasta/.test(leer('src/mision-starship.ts'))) mal('en la subida se ven dos naves (la del mapa no cede a la 3D)');
if (!/if \(alfa < 1\)[\s\S]{0,700}ctx\.globalAlpha = mapaSigueNave\(p, tr\.s0 - PRELUDIO_ESPACIO\) \? 1 : alfa;/.test(ve)) {
  mal('en la subida la nave 3D no va entera cuando el mapa la sigue, o no se funde cuando el mapa enseña otra cosa (posada sobre la torre)');
}
if (!/fijarPenacho/.test(ve)) mal('la nave 3D sube sin penacho antes del SECO');
// B) Tesela de detalle.
const tr = leer('src/espacio/tierra-real.ts');
const nivel = Number(tr.match(/NIVEL_DETALLE = (\d+)/)?.[1]);
const kmTexel = ((288 / 2 ** nivel) / 512) * 111.32;
if (!(kmTexel <= 1.1)) mal(`tesela de detalle a ${kmTexel.toFixed(2)} km por texel (≤ 1,1 km)`);
const fechaGlobal = leer('docs/ESPACIO.md').match(/nubes VIIRS (\d\d)-(\d\d)-(\d{4})/);
const fecha = tr.match(/FECHA_NUBES = '([\d-]+)'/)?.[1];
if (!fechaGlobal || fecha !== `${fechaGlobal[3]}-${fechaGlobal[2]}-${fechaGlobal[1]}`) mal(`nubes de detalle del ${fecha} y globales del ${fechaGlobal?.slice(1).join('-')}: no casan en el borde`);
for (const capa of ['BlueMarble_NextGeneration', 'VIIRS_SNPP_CorrectedReflectance_TrueColor', 'VIIRS_NOAA20_CorrectedReflectance_TrueColor']) {
  if (!tr.includes(`'${capa}'`)) mal(`falta la capa ${capa}`);
}
for (const uso of ['nubesEn(vUv + desp)', 'nubesEn(vUv)', 'texture2D(detMapa']) if (!tr.includes(uso)) mal(`el sombreador no usa el detalle en «${uso}»`);
if (!/lumB \/ max\(luzB/.test(tr)) mal('sin balance de blancos: nubes salmón con el Sol a 30°');
// Revisión del 12-11 (reel Necoclí → ISS): limbo sin línea discontinua y bruma sin malva.
{
  const m = ve.match(/const SOL = new THREE\.Vector3\(([-\d.]+), ([-\d.]+), ([-\d.]+)\)\.normalize\(\);/);
  const sol = m ? m.slice(1).map(Number) : [0, 0, 0];
  const elev = (Math.asin(sol[1] / Math.hypot(...sol)) * 180) / Math.PI;
  if (!(elev >= 45)) mal(`Sol de la vista espacial a ${elev.toFixed(0)}° de elevación (< 45°): horizonte malva y oscuro, no el azul de las fotos de la ISS`);
  const limbo = tr.slice(tr.indexOf('FRAG_LIMBO'));
  const h = Number(tr.match(/holgura = \{value: radioKm \* \(1 - Math\.cos\(Math\.PI \/ (\d+)\) \*\* 2\) \* ([\d.]+)\}/)?.slice(1).reduce((a, b) => (1 - Math.cos(Math.PI / a) ** 2) * b * 6371));
  const segs = Number(tr.match(/new THREE\.SphereGeometry\(radioKm, (\d+), \d+\), mat\)/)?.[1]);
  const flecha = 6371 * (1 - Math.cos(Math.PI / segs) ** 2);
  if (!/dc \+ dcPx < rd/.test(limbo) || !(h > flecha)) mal(`el limbo se descarta con el radio exacto (holgura ${h} km ≤ flecha de la esfera ${flecha.toFixed(2)} km): línea discontinua en el borde`);
  // 21-12 (reel Necoclí → ISS t41–75, motas oscuras de 1–2 px en el limbo): con antialias el descarte vale para el píxel
  // entero y la malla cubre por muestra; un píxel del limbo abarca 1,5–4 km desde la órbita, más que la holgura. El descarte
  // tiene que sumar la variación de la distancia en el píxel (fwidth) calculada ANTES del discard.
  {
    const iF = limbo.indexOf('fwidth(dc)');
    const iD = limbo.indexOf('discard');
    if (!(iF >= 0 && iD > iF)) mal('el limbo se descarta por el centro del píxel (sin fwidth antes del discard): con antialias, motas negras a lo largo del borde');
  }
  if (/\(sup \* trans \+ aire\) \* wb/.test(tr)) mal('el balance de blancos se aplica al aire: bruma malva junto al limbo azul');
}
// 21-12: la precarga de la órbita espera al catálogo de estrellas (si no, una pieza que empieza en órbita sale sin cielo).
if (!/await Promise\.all\(\[cargarTierraReal\(\), cargarEstrellas\(\)\]\)/.test(ve)) mal('la precarga de la órbita no espera al catálogo de estrellas: el cielo cambia según dónde empiece el render');
if (!/fijarDetalle\(det\?\.grueso \?\? null, det\?\.fino \?\? null, det\?\.origen \?\? null\)/.test(ve)) mal('la vista espacial no pone las teselas de detalle (≈1 km, fina ≈0,5 km y fina bajo la plataforma para el relevo)');
// Suelo cercano a 1080p (12-11, orden del usuario «subir el límite de resolución»): tesela fina al máximo de Blue Marble NG.
{
  const fino = Number(tr.match(/NIVEL_FINO = (\d+)/)?.[1]);
  const km = ((288 / 2 ** fino) / 512) * 111.32;
  if (!(km <= 0.55)) mal(`tesela fina a ${km.toFixed(2)} km por texel (≤ 0,55 km)`);
  for (const u of ['texture2D(detMapa2', 'texture2D(detAux2']) if (!tr.includes(u)) mal(`el sombreador no usa la tesela fina («${u}»)`);
}
if (!/precargarDetalles\(p\)\]\)/.test(ve)) mal('la exportación no espera a la tesela de detalle');
// Cobertura: misma cuenta que teselasDetalle (sin navegador).
const g = 288 / 2 ** nivel;
for (const [lat, rumbo] of [[8, 20], [26, 97], [28, 60], [45, 90], [-30, 45]]) {
  const r = (rumbo * Math.PI) / 180;
  const cLat = Math.max(-70, Math.min(70, lat + 7 * Math.cos(r)));
  const f0 = Math.floor((90 - (cLat + 12)) / g);
  const f1 = Math.floor((90 - (cLat - 12)) / g);
  const alto = (f1 - f0 + 1) * g;
  if (alto < 20) mal(`detalle de ${alto}° de alto en lat ${lat}`);
}
if (!/36° × 24°/.test(tr) || !/grueso: \{semiLon: 18, semiLat: 12, delante: 7\}/.test(tr)) mal('la tesela de detalle no cubre ~36° × 24°');

// Con red: nitidez de una tesela real (nubes VIIRS sobre el Caribe) frente a la textura global.
if (process.argv.includes('--red')) {
  const {default: sharp} = await import('sharp').catch(() => ({default: null}));
  const url = `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/${fecha}/250m/${nivel}/16/24.jpg`;
  const r = await fetch(url);
  if (!r.ok) mal(`GIBS no da la tesela (${r.status})`);
  else if (sharp) {
    const {data, info} = await sharp(Buffer.from(await r.arrayBuffer())).greyscale().raw().toBuffer({resolveWithObject: true});
    let s = 0;
    for (let y = 0; y < info.height; y++) for (let x = 1; x < info.width; x++) s += Math.abs(data[y * info.width + x] - data[y * info.width + x - 1]);
    const grad = s / (info.height * (info.width - 1));
    if (grad < 3) mal(`tesela de detalle sin detalle (gradiente ${grad.toFixed(2)})`);
    console.log(`tesela VIIRS ${nivel}: gradiente medio ${grad.toFixed(2)}`);
  }
}

// A) Fotogramas de la subida.
const i = process.argv.indexOf('--fotogramas');
if (i > 0) {
  // Fotogramas PPM binarios (P6), sin dependencias: p. ej. las celdas de la hoja de la subida recortadas con
  // python3 -I scripts/espacio-real/celdas.py docs/img/espacio-real/<hoja>.jpg .tmp/subida
  const dir = process.argv[i + 1];
  const archivos = readdirSync(dir).filter((f) => /\.ppm$/.test(f)).sort();
  const medidas = [];
  for (const f of archivos) {
    const buf = readFileSync(join(dir, f));
    const cab = buf.toString('latin1', 0, 64).match(/^P6\s+(\d+)\s+(\d+)\s+255\s/);
    if (!cab) { mal(`${f}: no es PPM P6`); continue; }
    const data = buf.subarray(cab[0].length);
    const info = {width: Number(cab[1]), height: Number(cab[2])};
    let [r, gg, b, sat] = [0, 0, 0, 0];
    const n = info.width * info.height;
    for (let k = 0; k < data.length; k += 3) {
      r += data[k]; gg += data[k + 1]; b += data[k + 2];
      sat += (Math.max(data[k], data[k + 1], data[k + 2]) - Math.min(data[k], data[k + 1], data[k + 2])) / 255;
    }
    medidas.push({f, r: r / n / 255, g: gg / n / 255, b: b / n / 255, sat: sat / n, l: (0.2126 * r + 0.7152 * gg + 0.0722 * b) / n / 255});
  }
  // Fotogramas con su segundo (t-<segundo>.ppm): el color medio no cambia más de 0,6 por segundo (0,02 por fotograma a
  // 30 fps; un fundido de 1,2 s sobre negro daba ~0,5 en 0,4 s). --cortes a,b: segundos de corte de plano, exentos.
  const cortes = (process.argv[process.argv.indexOf('--cortes') + 1] ?? '').split(',').map(Number).filter(Number.isFinite);
  const seg = (f) => Number(f.match(/t-([\d.]+)\.ppm/)?.[1]);
  let peor = 0;
  for (let k = 1; k < medidas.length; k++) {
    const [a, b] = [medidas[k - 1], medidas[k]];
    const dt = seg(b.f) - seg(a.f);
    if (!(dt > 0) || cortes.some((c) => c > seg(a.f) && c <= seg(b.f))) continue;
    const v = Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b)) / dt;
    peor = Math.max(peor, v);
    if (v > 0.6) mal(`salto de color ${v.toFixed(2)}/s entre ${a.f} y ${b.f}`);
  }
  for (let k = 1; k < medidas.length - 1; k++) {
    const m = medidas[k];
    if (m.l < 0.12 && m.sat < 0.05 && medidas[k - 1].l > 0.3 && medidas[k + 1].l > 0.3) mal(`fotograma gris en ${m.f}`);
  }
  console.log(`subida: ${medidas.length} fotogramas, cambio máximo ${peor.toFixed(2)} por segundo`);
}
// C) Limbo de día azul.
{
  const tr = leer('src/espacio/tierra-real.ts');
  const n = (tr.match(/\$\{GLSL_LIMBO_DIURNO\}/g) ?? []).length;
  if (n < 2) mal('el limbo y el suelo no incluyen limboDiurno (limbo salmón de día)');
  if (!/tonoAtm\(limboCian\(limboDiurno\(L, dot\(normalize\(c\), sol\), 1\.0\), dot\(normalize\(c\), sol\)\)\)/.test(tr) || !/smoothstep\(1\.45, 1\.05, q\.g/.test(tr)) mal('el limbo no corrige su tono con la altura del Sol en el punto tangente');
  // 13-11: la bruma entra en el relevo con el peso aireRelevo (1 en la órbita); el tono se corrige igual.
  if (!/limboDiurno\(sup \* (trans|mix\(vec3\(1\.0\), trans, aireRelevo\)) \* wb \+ aire( \* aireRelevo)?, dot\(n, sol\)/.test(tr)) mal('la bruma del horizonte no corrige su tono (salmón)');
  // Réplica de limboDiurno (GLSL) para medir el tono como sale de la cámara (tonoAtm sin la curva).
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const BAL = [0.9, 1.02, 1.06];
  const limbo = (L, mu, peso = 1) => {
    const dia = sm(0.03, 0.22, mu) * peso;
    const q = L.map((v, i) => v * BAL[i]);
    const rojez = sm(1.0, 1.18, q[0] / Math.max(q[2], 1e-6));
    let az = [0.55, 0.75, 1.0].map((v, i) => v / BAL[i]);
    const k = lum(L) / lum(az);
    az = az.map((v) => v * k);
    return L.map((v, i) => v + (az[i] - v) * dia * rojez);
  };
  // Réplica de limboCian (solo la banda del limbo): de lavanda al cian de la NASA.
  const cian = (L, mu) => {
    const q = L.map((v, i) => v * BAL[i]);
    const lavanda = sm(1.45, 1.05, q[1] / Math.max(q[0], 1e-6)) * sm(1.1, 1.4, q[2] / Math.max(q[0], 1e-6));
    let c = [0.095, 0.314, 0.82].map((v, i) => v / BAL[i]);
    const k = lum(L) / lum(c);
    c = c.map((v) => v * k);
    return L.map((v, i) => v + (c[i] - v) * sm(0.03, 0.22, mu) * lavanda);
  };
  const camara = (c) => c.map((v, i) => v * BAL[i]);
  const salmon = [113, 81, 96].map((v, i) => v / BAL[i]); // el píxel del vídeo, deshecho el balance
  const dia = camara(limbo(salmon, 0.5));
  if (!(dia[2] / dia[0] >= 1.2)) mal(`limbo de día: B/R ${(dia[2] / dia[0]).toFixed(2)} (< 1,2, sigue salmón)`);
  const rasante = camara(limbo(salmon, 0.0));
  if (Math.abs(rasante[0] - 113) > 0.5) mal('el limbo pierde su naranja junto al terminador');
  // 13-11 (auditoría): limbo lavanda (80, 75, 142) frente al cian de la NASA (87, 152, 234; G/R 1,75).
  const lav = camara(cian(limbo([80, 75, 142].map((v, i) => v / BAL[i]), 0.5), 0.5));
  const nube = camara(cian([200, 205, 225].map((v, i) => v / BAL[i]), 0.5));
  if (Math.abs(nube[1] / nube[0] - 205 / 200) > 0.02) mal('limboCian tiñe de cian una nube blanco azulada');
  if (!(lav[1] / lav[0] >= 1.4)) mal(`limbo de día lavanda: G/R ${(lav[1] / lav[0]).toFixed(2)} (NASA 1,4–1,85)`);
  const blanco = [200, 200, 200].map((v, i) => v / BAL[i]);
  const b2 = camara(limbo(blanco, 0.6));
  if (Math.abs(b2[2] / b2[0] - 1) > 0.02) mal('limboDiurno tiñe de azul el blanco neutro (nubes)');
  const j = process.argv.indexOf('--limbo');
  if (j > 0) {
    const {spawnSync} = await import('node:child_process');
    const dir = process.argv[j + 1];
    const imgs = readdirSync(dir).filter((f) => /\.(jpe?g|png)$/i.test(f)).map((f) => join(dir, f));
    const r = spawnSync('python3', ['execution/medir_limbo.py', ...imgs, '--min', '1.2'], {encoding: 'utf8'});
    process.stdout.write(r.stdout);
    if (r.status !== 0) mal(`limbo salmón en los fotogramas de ${dir} (B/R < 1,2)`);
  }
  console.log(`limbo: de día B/R ${(dia[2] / dia[0]).toFixed(2)}, junto al terminador conserva el naranja, blanco sin teñir`);
}
// D) Tierra con mar, nubes y brillo del Sol como en las fotos de la ISS.
{
  if (/pow\(nh, 2500\.0\)/.test(tr)) mal('vuelve el brillo del Sol de Phong (un punto): el sunglint real es ancho (Cox y Munk)');
  const s2 = 0.003 + 0.00512 * Number(tr.match(/SIGMA2_OLEAJE = 0\.003 \+ 0\.00512 \* ([\d.]+)/)?.[1]);
  if (!(s2 >= 0.02 && s2 <= 0.06)) mal(`varianza del oleaje ${s2} fuera de 0,02–0,06 (vientos de 3–11 m/s)`);
  for (const [uso, que] of [['exp(-(1.0 - cb * cb) / (cb * cb) / SIGMA2_OLEAJE)', 'sunglint de Cox y Munk'], ['agua * fr * cieloN', 'mar con Fresnel (cielo reflejado)'],
    ['nNube', 'relieve iluminado de las nubes'], ['ALTO_NUBE_KM', 'altura de la nube para su relieve'], ['mix(suelo, nube, alfaN)', 'nube con borde traslúcido'],
    ['smoothstep(0.02, 0.75, nubesSuaves)', 'borde de nube promediado (sin recortes)'], ['base * 0.7 + MAR_ABIERTO', 'reflectancia del mar abierto']]) {
    if (!tr.includes(uso)) mal(`el sombreador de la Tierra no tiene ${que} («${uso}»)`);
  }
  if (tr.includes('mix(suelo, nube, nubes * 0.9)')) mal('nubes recortadas (mezcla lineal plana con el suelo)');
  const sombra = Number(tr.match(/float sombraNube = ([\d.]+) \*/)?.[1]);
  if (!(sombra >= 0.7)) mal(`la sombra de la nube quita ${sombra} del Sol (< 0,7): no se ve en el mar`);
  // Réplica: Sol a 53° de altura, mirada casi vertical; β = inclinación del semivector respecto a la normal del mar.
  // Mar difuso: albedo 0,03 (agua abierta), con la irradiancia μ0; el brillo, con la del Sol de frente (E⊥ = 1).
  const mu0 = Math.sin((53 * Math.PI) / 180), nv = 0.95, difuso = (0.03 * mu0) / Math.PI;
  const glint = (b) => {
    const cb = Math.cos((b * Math.PI) / 180);
    const p = Math.exp(-(1 - cb * cb) / (cb * cb) / s2) / (Math.PI * s2);
    return (0.02 * p) / (4 * nv * cb ** 4);
  };
  const antiguo = (b) => (Math.cos((b * Math.PI) / 180) ** 2500 * 1.2 + Math.cos((b * Math.PI) / 180) ** 220 * 0.03) * mu0; // × irradiancia horizontal
  const r10 = glint(10) / difuso, r0 = glint(0) / difuso;
  if (!(r10 >= 1.5)) mal(`sunglint estrecho: a 10° del espejo ${r10.toFixed(2)}× el mar difuso (< 1,5×)`);
  if (!(r0 <= 60)) mal(`sunglint quemado: ${r0.toFixed(0)}× el mar difuso en el espejo (> 60×)`);
  console.log(`sunglint: ${r0.toFixed(1)}× el mar en el espejo, ${r10.toFixed(1)}× a 10° (el Phong de antes: ${(antiguo(10) / difuso).toFixed(2)}×)`);
  const j = process.argv.indexOf('--tierra');
  if (j > 0) {
    const {spawnSync} = await import('node:child_process');
    const dir = process.argv[j + 1];
    const imgs = readdirSync(dir).filter((f) => /\.png$/i.test(f)).sort().map((f) => join(dir, f));
    const py = `
import sys, numpy as np
from PIL import Image
malos = 0
for r in sys.argv[1:]:
    a = np.asarray(Image.open(r).convert('RGB'), dtype=np.float32) / 255
    l = a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    h, w = l.shape; bl = l[:h // 8 * 8, :w // 8 * 8].reshape(h // 8, 8, w // 8, 8)
    vacio = float(((bl.std(axis=(1, 3)) < 0.02) & (bl.mean(axis=(1, 3)) < 0.06)).mean())
    suelo = a[int(h * 0.75):][l[int(h * 0.75):] > 0.06]
    br = float(np.median(suelo[:, 2] / np.maximum(suelo[:, 0], 0.02))) if len(suelo) > 100 else 0
    mal = vacio > 0.55 or br > 3.8
    malos += mal
    print(f"{r.split('/')[-1]}: negro liso {vacio*100:.0f} %, B/R del suelo {br:.2f}{'  MAL' if mal else ''}")
sys.exit(1 if malos else 0)`;
    const r = spawnSync('python3', ['-c', py, ...imgs], {encoding: 'utf8'});
    process.stdout.write(r.stdout + r.stderr);
    if (r.status !== 0) mal(`Tierra en ${dir}: cuadro negro (> 55 %) o mar azul marino saturado (B/R > 3,8)`);
  }
}
console.log(fallos ? `${fallos} fallos` : 'Espacio real: subida continua, Tierra con detalle de ~1 km y limbo de día azul');
process.exit(fallos ? 1 : 0);
