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
// Uso: node scripts/prueba-espacio-real.mjs [--red] [--fotogramas <carpeta con .ppm>] [--limbo <carpeta>]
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
if (!/rumboMapaEn\(p, sp\)/.test(ve)) mal('la subida no arranca con el rumbo de la cámara del mapa');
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
  if (!/dot\(c, c\) < rd \* rd/.test(limbo) || !(h > flecha)) mal(`el limbo se descarta con el radio exacto (holgura ${h} km ≤ flecha de la esfera ${flecha.toFixed(2)} km): línea discontinua en el borde`);
  if (/\(sup \* trans \+ aire\) \* wb/.test(tr)) mal('el balance de blancos se aplica al aire: bruma malva junto al limbo azul');
}
if (!/fijarDetalle\(det\?\.grueso \?\? null, det\?\.fino \?\? null\)/.test(ve)) mal('la vista espacial no pone las teselas de detalle (≈1 km y fina ≈0,5 km)');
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
  if (!/tonoAtm\(limboDiurno\(L, dot\(normalize\(c\), sol\), 1\.0\)\)/.test(tr)) mal('el limbo no corrige su tono con la altura del Sol en el punto tangente');
  if (!/limboDiurno\(sup \* trans \* wb \+ aire, dot\(n, sol\)/.test(tr)) mal('la bruma del horizonte no corrige su tono (salmón)');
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
  const camara = (c) => c.map((v, i) => v * BAL[i]);
  const salmon = [113, 81, 96].map((v, i) => v / BAL[i]); // el píxel del vídeo, deshecho el balance
  const dia = camara(limbo(salmon, 0.5));
  if (!(dia[2] / dia[0] >= 1.2)) mal(`limbo de día: B/R ${(dia[2] / dia[0]).toFixed(2)} (< 1,2, sigue salmón)`);
  const rasante = camara(limbo(salmon, 0.0));
  if (Math.abs(rasante[0] - 113) > 0.5) mal('el limbo pierde su naranja junto al terminador');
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
console.log(fallos ? `${fallos} fallos` : 'Espacio real: subida continua, Tierra con detalle de ~1 km y limbo de día azul');
process.exit(fallos ? 1 : 0);
