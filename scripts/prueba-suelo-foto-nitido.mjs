// Satélite y Tierra a escala de calle sin borrón (17-11, encargo noche-encendido; hallazgo del barrido de los 16 estilos:
// Járkov y Nuuk en satélite/Tierra a z14–17 daban borrón). Medido antes de tocar: la foto real de esa escala NO es borrosa
// (Esri en Járkov inclinada 45° como la cámara: detalle 13,2 a z14 y 8,8 a z17; calibración en
// execution/prueba_detector_global.py, sano-real-esri-jarkov-*), y la foto EOX de 10 m ampliada ×2 / ×16 sí (2,2 / 0,6):
// el fallo es del suelo, no del detector. Arreglo general, sin navegador:
//  1) con imagen de alta resolución configurada (servidor/imagen-alta.mjs, la del usuario), Satélite y Tierra la montan desde
//     z15 encima de su foto, como el hiperreal, y con su crédito (src/overlay.ts);
//  2) sin ella, el detalle lo pone la cobertura (grano de foto aérea, servidor/cobertura-teselas.mjs) ENTERA (g 1, como el
//     hiperreal sin imagen alta; antes 0,45) y el cultivo lleva a escala de calle el suelo de foto aérea isótropa que ya
//     tenían los estilos gráficos, con las coordenadas deformadas (sin deformar, su repetición de 20 m tejía una cuadrícula:
//     autocorrelación en el periodo 0,11–0,16);
//  3) emulado en Járkov (foto EOX + cobertura, inclinado 45°): z14 y z17 pasan el detector (antes 0,9–4,5).
// Red: EOX (teselas de referencia en datos-grandes/ref-teselas) y ESA WorldCover (caché de cobertura).
// Uso: node scripts/prueba-suelo-foto-nitido.mjs
import {execFileSync, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pintarFoto, png, teselaCobertura} from '../servidor/cobertura-teselas.mjs';
import {rutaDatosGrandes} from '../servidor/datos-grandes.mjs';
import {leerPngRGBA} from './qa/_png-rgba.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
const tmp = join(RAIZ, '.tmp', 'prueba-suelo-foto-nitido');
mkdirSync(tmp, {recursive: true});

// ── 1) Estilos: imagen alta en satélite y Tierra, cobertura entera ──────────────────────────────────────────────────
const entrada = join(tmp, 'entrada.ts'), salida = join(tmp, 'estilos.mjs');
writeFileSync(entrada, `export {construirEstilo} from '${join(RAIZ, 'src/estilos.ts')}';\nexport {AJUSTES_COBERTURA} from '${join(RAIZ, 'src/cobertura-suelo.ts')}';\n`);
execFileSync(join(RAIZ, 'node_modules/.bin/esbuild'), [entrada, '--bundle', '--format=esm', '--platform=node', `--outfile=${salida}`,
  '--external:three', '--external:maplibre-gl', '--log-level=error', '--define:__COMPILACION__="prueba"']);
writeFileSync(salida, readFileSync(salida, 'utf8').replace(/import\.meta\.glob\(/g, '((..._a) => ({}))('));
globalThis.location = new URL('http://127.0.0.1/render.html');
globalThis.document = {baseURI: 'http://127.0.0.1/render.html'};
const fetchReal = globalThis.fetch;
let altaActiva = true;
globalThis.fetch = async (u) => String(u).includes('imagen-alta/estado')
  ? {ok: true, json: async () => ({activa: altaActiva, credito: 'Imagen: Esri'})} : {ok: false, json: async () => ({})};
const {construirEstilo, AJUSTES_COBERTURA} = await import(salida);
// Nivel máximo de las teselas de la cobertura de foto que el estilo DECLARA (17-11, verificado en el navegador): con tope 17,
// MapLibre (teselas de 256 a un nivel por encima del zoom de la vista) pintaba a z17 la tesela z17 ampliada ×2 y Járkov salía
// con borrón 5,85 / 5,89 en el cazador mientras esta emulación, que pedía z18, daba 9,7. La emulación usa el tope declarado.
const maxCobertura = {};
for (const id of ['satelite', 'tierra', 'hiperreal']) {
  altaActiva = false;
  const e = await construirEstilo(id, {idioma: 'es', relieve: true, globo: false, ciudad: true});
  maxCobertura[id] = e.sources['cobertura-suelo']?.maxzoom ?? 0;
  if (maxCobertura[id] < 18) mal(`${id}: la cobertura de foto llega solo a z${maxCobertura[id]} (a z17 se pinta ampliada ×2)`);
}
// Tierra sobre la foto (17-11, Járkov z17): ni el arroyo en el azul de carta (#123A5C, una cinta azul de tramos rectos) ni la
// pista de tierra de una finca en el blanco de las calles con filo. El agua interior y los cauces, en el agua oscura de la foto;
// las vías sin asfaltar, como tierra pisada translúcida; los usos del suelo de OSM, translúcidos (un caserío era una lámina crema).
{
  altaActiva = false;
  const e = await construirEstilo('tierra', {idioma: 'es', relieve: true, globo: false, ciudades: true, ciudad: true});
  const capa = (id) => e.layers.find((l) => l.id === id);
  const txt = (x) => JSON.stringify(x ?? null).toLowerCase();
  if (!capa('plano-cauces')) mal('Tierra: sin plano de ciudad (no se puede juzgar el agua sobre la foto)');
  else {
    for (const id of ['plano-cauces', 'plano-agua-interior']) if (/123a5c/.test(txt(capa(id)?.paint))) mal(`Tierra: ${id} en el azul de carta sobre la foto`);
    if (!capa('plano-foto-tierra-pisada')) mal('Tierra: las vías sin asfaltar no van como tierra pisada');
    if (!/unpaved/.test(txt(capa('plano-calle-servicio')?.filter))) mal('Tierra: las vías sin asfaltar siguen pintadas como calles blancas');
    const op = capa('plano-usos')?.paint?.['fill-opacity'], ult = Array.isArray(op) ? op[op.length - 1] : op;
    if (!(ult <= 0.5)) mal(`Tierra: usos del suelo opacos sobre la foto (${ult})`);
  }
  console.log('Tierra sobre la foto: agua interior oscura, vías sin asfaltar como tierra pisada y usos translúcidos');
}
console.log(`Cobertura de foto hasta z${maxCobertura.satelite} (satélite) · z${maxCobertura.tierra} (Tierra) · z${maxCobertura.hiperreal} (hiperreal)`);
for (const id of ['satelite', 'tierra', 'hiperreal']) {
  for (const activa of [true, false]) {
    altaActiva = activa;
    const e = await construirEstilo(id, {idioma: 'es', relieve: true, globo: false, ciudad: true});
    const ids = e.layers.map((l) => l.id);
    const iAlta = ids.indexOf('imagen-alta'), iFoto = ids.indexOf(id === 'satelite' ? 'satelite' : 'imagen-detalle'), iCob = ids.indexOf('cobertura-suelo');
    if (!activa) { if (iAlta >= 0) mal(`${id}: imagen alta sin estar configurada`); continue; }
    if (iAlta < 0 || !e.sources['img-alta']) { mal(`${id}: no monta la imagen de alta resolución configurada`); continue; }
    if (!(iFoto >= 0 && iFoto < iAlta)) mal(`${id}: la imagen alta no va encima de la foto (${iFoto} / ${iAlta})`);
    // La cobertura (grano procedural) debajo de la foto real de alta resolución: donde hay foto real, no se inventa grano.
    if (iCob >= 0 && iCob > iAlta) mal(`${id}: la cobertura va encima de la imagen alta`);
  }
}
altaActiva = false;
globalThis.fetch = fetchReal;
for (const id of ['satelite', 'tierra']) {
  const a = AJUSTES_COBERTURA[id];
  if (!(a?.modo === 'f' && a.g >= 1 && a.op >= 1)) mal(`${id}: cobertura de foto sin el grano entero (g ${a?.g}, op ${a?.op})`);
}
if (!/ESTILOS_IMAGEN_ALTA\.includes\(p\.estilo\)/.test(readFileSync(join(RAIZ, 'src/overlay.ts'), 'utf8'))) mal('el crédito de la imagen alta solo sale en el hiperreal');
console.log('Estilos: imagen alta en satélite, Tierra e hiperreal (encima de la foto, sobre la cobertura); cobertura entera en satélite y Tierra');

// ── 2) Cultivo en foto sin cuadrícula ──────────────────────────────────────────────────────────────────────────────
const LON = 36.6, LAT = 49.7;
{
  const z = 18, n = 2 ** z, x = Math.floor(((LON + 180) / 360) * n), y = Math.floor(((1 - Math.asinh(Math.tan((LAT * Math.PI) / 180)) / Math.PI) / 2) * n);
  const mPx = (40075016.686 * Math.cos((LAT * Math.PI) / 180)) / (256 * n), P = Math.round(20 / mPx), W = 768;
  const L = new Float32Array(W * W);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
    const t = pintarFoto(new Uint8Array(512 * 512).fill(4), z, x + i, y + j, {g: 1, sol: {az: 250, el: 30}});
    for (let q = 0; q < 256 * 256; q++) { const o = q * 4, a = t[o + 3] / 255; L[(j * 256 + (q >> 8)) * W + i * 256 + (q & 255)] = (0.3 * t[o] + 0.59 * t[o + 1] + 0.11 * t[o + 2]) * a + 110 * (1 - a); }
  }
  const H = new Float32Array(W * W);
  for (let yy = P; yy < W - P; yy++) for (let xx = P; xx < W - P; xx++) {
    let s = 0, k = 0;
    for (let d = -P; d <= P; d += 4) { s += L[yy * W + xx + d] + L[(yy + d) * W + xx]; k += 2; }
    H[yy * W + xx] = L[yy * W + xx] - s / k;
  }
  const ac = (dx, dy) => { let s = 0, s0 = 0; for (let yy = 2 * P; yy < W - 2 * P; yy++) for (let xx = 2 * P; xx < W - 2 * P; xx++) { const a = H[yy * W + xx]; s += a * H[(yy + dy) * W + xx + dx]; s0 += a * a; } return s / s0; };
  const [ax, ay] = [ac(P, 0), ac(0, P)];
  console.log(`Cultivo en foto a z18: autocorrelación en el periodo de la textura (${P} px) x ${ax.toFixed(3)} · y ${ay.toFixed(3)} (sin deformar 0,11 / 0,16)`);
  if (Math.max(ax, ay) > 0.08) mal(`el suelo del cultivo teje una cuadrícula (autocorrelación ${Math.max(ax, ay).toFixed(2)} > 0,08)`);
}

// ── 2b) Parcelas reales de OSM (23-11, encargo jarkov-nuuk-real) ──────────────────────────────────────────────────────
// La cobertura pintaba una retícula INVENTADA de parcelas (norte–sur sobre los campos en diagonal de Járkov, lindes rectas,
// tinte de rastrojo beige). Ahora los campos son los polígonos farmland de OSM (servidor/parcelas-osm.mjs): casi todo el
// cultivo de WorldCover cae en uno; las hileras van en la familia de las lindes reales de la ventana z12; un campo cortado
// por el borde de una tesela z14 lleva el MISMO ángulo a los dos lados (si no, las vetas cambian de fase en la junta).
{
  const {parcelasTesela} = await import('../servidor/parcelas-osm.mjs');
  const {clasesTesela} = await import('../servidor/cobertura-teselas.mjs');
  const z = 15, n = 2 ** z, x = Math.floor(((LON + 180) / 360) * n), y = Math.floor(((1 - Math.asinh(Math.tan((LAT * Math.PI) / 180)) / Math.PI) / 2) * n);
  let cult = 0, conId = 0;
  const angulos = [];
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const [p, cl] = await Promise.all([parcelasTesela(z, x + i, y + j), clasesTesela(z, x + i, y + j)]);
    if (!p) { mal(`sin parcelas de OSM en ${z}/${x + i}/${y + j} (¿sin red ni caché?)`); continue; }
    for (let q = 0; q < 65536; q++) {
      const c = cl[(2 * (q >> 8)) * 512 + 2 * (q & 255)];
      if (c !== 4) continue;
      cult++;
      if (p.id[q]) { conId++; angulos.push(p.th[p.id[q] - 1]); }
    }
  }
  const fam = (t) => (((t * 180) / Math.PI) % 90 + 90) % 90;
  const enFam = angulos.filter((t) => { const d = Math.abs(fam(t) - fam(angulos[0])); return Math.min(d, 90 - d) < 1e-3; }).length;
  console.log(`Parcelas de OSM en Járkov z15 (3×3 teselas): ${(100 * conId / Math.max(1, cult)).toFixed(0)} % del cultivo en un campo; ` +
    `${(100 * enFam / Math.max(1, angulos.length)).toFixed(0)} % con la familia de lindes de la ventana (${fam(angulos[0] ?? 0).toFixed(1)}° mod 90)`);
  if (conId < 0.75 * cult) mal(`solo el ${(100 * conId / Math.max(1, cult)).toFixed(0)} % del cultivo cae en un campo de OSM`);
  if (enFam < 0.8 * angulos.length) mal('las hileras de los campos no siguen la familia de lindes de su ventana');
  // Juntas: a los dos lados del borde de una tesela z14, el mismo campo con el mismo ángulo.
  const x14 = Math.floor(x / 2) * 2 + 2; // la siguiente columna de teselas z15 que empieza una z14
  let juntas = 0, rotas = 0;
  for (let j = -1; j <= 1; j++) {
    const [a, b] = await Promise.all([parcelasTesela(z, x14 - 1, y + j), parcelasTesela(z, x14, y + j)]);
    if (!a || !b) continue;
    for (let r = 0; r < 256; r++) {
      const ia = a.id[r * 256 + 255], ib = b.id[r * 256];
      if (!ia || !ib) continue;
      juntas++;
      if (Math.abs(fam(a.th[ia - 1]) - fam(b.th[ib - 1])) > 1e-4) rotas++;
    }
  }
  console.log(`Junta entre teselas z14: ${juntas} filas de campo a los dos lados, ${rotas} con otro ángulo`);
  if (juntas < 50) mal(`la prueba de la junta no encontró campos a los dos lados (${juntas})`);
  if (rotas > 0.05 * juntas) mal(`${rotas} de ${juntas} filas cambian de ángulo en la junta de teselas z14 (vetas con salto de fase)`);
}

// ── 3) Járkov emulado: foto EOX + cobertura, inclinado 45°, por el detector ─────────────────────────────────────────
const EOX = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg';
const teselaEox = async (z, x, y) => {
  const f = join(rutaDatosGrandes('ref-teselas'), 'ref-teselas', 'eox', String(z), String(x), `${y}.jpg`);
  if (!existsSync(f)) {
    const r = await fetch(EOX.replace('{z}', z).replace('{x}', x).replace('{y}', y), {signal: AbortSignal.timeout(30000)});
    if (!r.ok) throw new Error(`EOX ${z}/${x}/${y}: ${r.status}`);
    mkdirSync(dirname(f), {recursive: true});
    writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  }
  return f;
};
// Con el revelado de la foto como lo piden Satélite y Tierra (21-12, servidor/revelado-foto.mjs): la foto de aquí va sin el
// ajuste de MapLibre del estilo, así que el revelado se pide con fa = 0,0 (el de Tierra).
const REVELADO = '&rv=1&fa=0,0';
/** Cuadro cenital 1920×1080 a zoom zML de MapLibre: EOX (≤ z14, ampliada) y la cobertura de foto con grano g encima. */
const emular = async (zML, g, ruta) => {
  const W = 1920, H = 1080, z256 = zML + 1, n = 2 ** z256;
  const cx = ((LON + 180) / 360) * n * 256, cy = ((1 - Math.asinh(Math.tan((LAT * Math.PI) / 180)) / Math.PI) / 2) * n * 256;
  // Foto: mosaico EOX z14 en un JPEG, ampliado con PIL (bicúbico) al cuadro.
  const ze = 14, se = 2 ** (ze - z256);
  const x0 = (cx - W / 2) * se, y0 = (cy - H / 2) * se, x1 = (cx + W / 2) * se, y1 = (cy + H / 2) * se;
  const tes = [];
  for (let ty = Math.floor(y0 / 256); ty <= Math.floor(y1 / 256); ty++) for (let tx = Math.floor(x0 / 256); tx <= Math.floor(x1 / 256); tx++) tes.push([tx, ty, await teselaEox(ze, tx, ty)]);
  const fotoPng = `${ruta}.foto.png`;
  execFileSync('python3', ['-c', `
import json,sys
from PIL import Image
d=json.loads(sys.argv[1]); t=d['t']; tx0=min(a[0] for a in t); ty0=min(a[1] for a in t)
m=Image.new('RGB',((max(a[0] for a in t)-tx0+1)*256,(max(a[1] for a in t)-ty0+1)*256))
for a in t: m.paste(Image.open(a[2]).convert('RGB'),((a[0]-tx0)*256,(a[1]-ty0)*256))
b=d['b']; m.crop((int(b[0]-tx0*256),int(b[1]-ty0*256),int(b[2]-tx0*256),int(b[3]-ty0*256))).resize((${W},${H}),Image.BICUBIC).convert('RGBA').save(sys.argv[2])
`, JSON.stringify({t: tes, b: [x0, y0, x1, y1]}), fotoPng]);
  const foto = leerPngRGBA(readFileSync(fotoPng)).rgba;
  // Cobertura de foto: teselas al nivel que pide la vista (≤ 18), bilineal.
  const zc = Math.min(maxCobertura.satelite || 17, Math.ceil(z256)), s = 2 ** (zc - z256), cache = new Map();
  const tc = async (x, y) => {
    const k = `${x}/${y}`;
    if (!cache.has(k)) { const b = await teselaCobertura(`/f/${zc}/${x}/${y}.png`, new URLSearchParams(`g=${g}&s=250,30${REVELADO}`)); cache.set(k, b ? leerPngRGBA(b).rgba : null); }
    return cache.get(k);
  };
  const out = new Uint8ClampedArray(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const X = (cx - W / 2 + i + 0.5) * s - 0.5, Y = (cy - H / 2 + j + 0.5) * s - 0.5, xx0 = Math.floor(X), yy0 = Math.floor(Y), tx = X - xx0, ty = Y - yy0;
    const px = [0, 0, 0, 0];
    for (const [xx, yy, w] of [[xx0, yy0, (1 - tx) * (1 - ty)], [xx0 + 1, yy0, tx * (1 - ty)], [xx0, yy0 + 1, (1 - tx) * ty], [xx0 + 1, yy0 + 1, tx * ty]]) {
      const t = await tc(Math.floor(xx / 256), Math.floor(yy / 256));
      if (!t) continue;
      const o = ((yy & 255) * 256 + (xx & 255)) * 4;
      for (let c = 0; c < 4; c++) px[c] += w * t[o + c];
    }
    const o = (j * W + i) * 4, a = px[3] / 255;
    for (let c = 0; c < 3; c++) out[o + c] = foto[o + c] * (1 - a) + px[c] * a;
    out[o + 3] = 255;
  }
  writeFileSync(ruta, png(out, W, H));
  const inc = ruta.replace(/\.png$/, '-incl45.png');
  execFileSync('python3', [join(RAIZ, 'execution/inclinar_referente.py'), ruta, inc, '45']);
  return inc;
};
const casos = [];
for (const z of [14, 17]) {
  casos.push([z, 'satélite y Tierra (g de AJUSTES_COBERTURA)', await emular(z, AJUSTES_COBERTURA.satelite.g, join(tmp, `jarkov-z${z}.png`)), true]);
  if (z === 14) casos.push([z, 'grano a 0,45 (antes)', await emular(z, 0.45, join(tmp, `jarkov-z${z}-g045.png`)), false]);
}
// Malo conocido a z17 (29-11): el campo de foto liso a 2 px lo juzga campo_foto del detector (la foto de Esri del encuadre da
// 3,53 y pasa), así que el malo ya no es «menos grano» sino el mismo cuadro AMPLIADO ×2 (la foto sobreescalada de siempre).
{
  const bueno = casos.find((c) => c[0] === 17)[2], x2 = join(tmp, 'jarkov-z17-x2-incl45.png');
  execFileSync('python3', ['-c', `
import sys
from PIL import Image
a=Image.open(sys.argv[1]); w,h=a.size
a.crop((w//4,h//4,3*w//4,3*h//4)).resize((w,h),Image.BILINEAR).save(sys.argv[2])`, bueno, x2]);
  casos.push([17, 'el mismo ampliado ×2 (malo conocido)', x2, false]);
}
const det = JSON.parse(spawnSync('python3', [join(RAIZ, 'execution/detector_bache.py'), ...casos.map((c) => c[2]), '--json'], {encoding: 'utf8'}).stdout);
// Campo como la foto real (23-11, encargo jarkov-nuuk-real; execution/medir_campo.py sobre la franja cercana): la foto de Esri
// del mismo encuadre a z17 no tiene motas (0,06 ‰), su detalle fino es flojo (1,55 % de la luz) y va en líneas de siembra
// (coherencia 0,40); main con la retícula inventada y el grano de roca daba 3,9 ‰ · 3,4 · 0,21.
const campo = JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/medir_campo.py'), casos[2][2], '--json'], {encoding: 'utf8'}))[casos[2][2]];
console.log(`Járkov z17, campo: motas ${campo.motas} ‰ · fino ${campo.fino} · líneas ${campo.lineas} · G/R ${campo['G/R']} (Esri: 0,06 · 1,55 · 0,40 · 1,11; main 3,9 · 3,4 · 0,21 · 0,99)`);
if (campo.motas > 0.6) mal(`Járkov z17: campo moteado (${campo.motas} ‰ de motas; Esri 0,06)`);
// Juez absoluto del coordinador (29-11): con líneas 0,61 y fino 2,44 aquí (0,63 y 3,65 en el navegador) el campo se leía como
// pinceladas o barrido de movimiento; la foto de Esri, 0,40 y 1,55. Se exige la medida de Esri (el navegador da ~×2 el fino).
if (campo.fino > 1.5) mal(`Járkov z17: grano del campo más fuerte que la foto (fino ${campo.fino}; Esri 1,55)`);
if (campo.lineas < 0.3) mal(`Járkov z17: el detalle del campo no va en líneas de siembra (coherencia ${campo.lineas}; Esri 0,40)`);
if (campo.lineas > 0.5) mal(`Járkov z17: vetas de siembra como pinceladas (coherencia ${campo.lineas}; Esri 0,40)`);
// Tinte inventado (23-11: el rastrojo beige daba G/R 0,99 sobre la foto): con el revelado (21-12) el color del campo es el de la
// foto de 2016 revelada (en este encuadre un barbecho: G/R ~1,0, como los barbechos de Esri en Járkov, 0,94), así que se
// juzga lo que AÑADE el grano: el mismo cuadro con el grano a 0 (solo el revelado) tiene que dar el mismo tono.
const soloRevelado = await emular(17, 0, join(tmp, 'jarkov-z17-g0.png'));
const campo0 = JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/medir_campo.py'), soloRevelado, '--json'], {encoding: 'utf8'}))[soloRevelado];
console.log(`Járkov z17, solo el revelado: G/R ${campo0['G/R']} · luz ${campo0.luz}; con el grano G/R ${campo['G/R']} · luz ${campo.luz}`);
if (Math.abs(campo['G/R'] - campo0['G/R']) > 0.03) mal(`Járkov z17: el grano tiñe el campo (G/R ${campo0['G/R']} → ${campo['G/R']}): ¿tinte de rastrojo inventado?`);
// Un solo campo en cuadro (22-12, tercera vuelta del juez: con 0b532a113 el campo de z17 salía caqui y claro, G/R 0,99 y luz
// 0,41 en esta emulación, 0,94 y 0,45 en el cazador, frente a 1,11 y 0,35 de Esri): su color es el de su región más su desvío
// de 2016 por la pendiente medida (servidor/revelado-foto.mjs, campoUnico).
if (campo0['G/R'] < 1.05 || campo0.luz > 0.4) mal(`Járkov z17: el campo revelado sale caqui o claro (G/R ${campo0['G/R']}, luz ${campo0.luz}; Esri 1,11 · 0,35)`);
for (const [z, nombre, r, bueno] of casos) {
  // Veredicto del detector (29-11): un campo de foto real liso a 2 px lo juzga campo_foto (Esri real del encuadre 3,53 pasa, la
  // misma ampliada ×2 cae), no la nitidez sola.
  const d = det[r], borron = (d.fallos ?? []).includes('borron');
  console.log(`Járkov z${z}, ${nombre}: nitidez ${d.nitidez} · liso ${d.liso} · trama ${d.trama} (foto real de Esri en la misma geometría: ${z === 14 ? '13,2' : '8,8'})`);
  if (bueno && borron) mal(`Járkov z${z}: borrón (nitidez ${d.nitidez}; el detector lo da por borrón)`);
  if (bueno && d.trama > 0.3) mal(`Járkov z${z}: trama ${d.trama}`);
  if (!bueno && !borron) mal(`Járkov z${z}, ${nombre}: ya no hay borrón (${d.nitidez}): la prueba no distingue`);
}
console.log(fallos ? `${fallos} FALLOS` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
