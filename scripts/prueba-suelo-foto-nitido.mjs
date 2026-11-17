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
// Geometría del navegador (17-11, segunda vuelta): el barrido real daba borrón 5,85 / 5,89 a z17 y esta emulación 15,0. La
// emulación ponía un cenital de 1920 px a z256 = z + 1 entero en el cuadro de 960: el doble de suelo por píxel que el
// navegador (el cazador pinta a z17 un píxel CSS por píxel del cuadro). Ahora el cenital va a esc 0,5 (un píxel del cuadro =
// un píxel CSS en el centro), la foto EOX y la cobertura al nivel de tesela que pide MapLibre con los maxzoom DEL ESTILO
// construido (sat 15; cobertura de foto 18; con tope 17 a z17 el grano salía ×2 y es el control «antes», que debe caer).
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
writeFileSync(entrada, `export {construirEstilo} from '${join(RAIZ, 'src/estilos.ts')}';\nexport {AJUSTES_COBERTURA} from '${join(RAIZ, 'src/cobertura-suelo.ts')}';\nexport {rectaNiveles} from '${join(RAIZ, 'src/curva-foto.ts')}';\n`);
execFileSync(join(RAIZ, 'node_modules/.bin/esbuild'), [entrada, '--bundle', '--format=esm', '--platform=node', `--outfile=${salida}`,
  '--external:three', '--external:maplibre-gl', '--log-level=error', '--define:__COMPILACION__="prueba"']);
writeFileSync(salida, readFileSync(salida, 'utf8').replace(/import\.meta\.glob\(/g, '((..._a) => ({}))('));
globalThis.location = new URL('http://127.0.0.1/render.html');
globalThis.document = {baseURI: 'http://127.0.0.1/render.html'};
const fetchReal = globalThis.fetch;
let altaActiva = true;
let estiloSat = null;
globalThis.fetch = async (u) => String(u).includes('imagen-alta/estado')
  ? {ok: true, json: async () => ({activa: altaActiva, credito: 'Imagen: Esri'})} : {ok: false, json: async () => ({})};
const {construirEstilo, AJUSTES_COBERTURA, rectaNiveles} = await import(salida);
for (const id of ['satelite', 'tierra', 'hiperreal']) {
  for (const activa of [true, false]) {
    altaActiva = activa;
    const e = await construirEstilo(id, {idioma: 'es', relieve: true, globo: false, ciudad: true});
    const ids = e.layers.map((l) => l.id);
    const iAlta = ids.indexOf('imagen-alta'), iFoto = ids.indexOf(id === 'satelite' ? 'satelite' : 'imagen-detalle'), iCob = ids.indexOf('cobertura-suelo');
    if (!activa) { if (id === 'satelite') estiloSat = e; if (iAlta >= 0) mal(`${id}: imagen alta sin estar configurada`); continue; }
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
/** maxzoom de las fuentes del estilo satélite construido (lo que de verdad pide el navegador). */
const Z_EOX = estiloSat?.sources?.sat?.maxzoom, Z_COB = estiloSat?.sources?.['cobertura-suelo']?.maxzoom;
if (!(Z_EOX >= 14 && Z_COB >= 17)) mal(`no se leen los maxzoom del estilo satélite (sat ${Z_EOX}, cobertura ${Z_COB})`);
/**
 * Cuadro cenital 1920×1080 a zoom zML de MapLibre en píxeles CSS (z256 = zML + 1; el inclinado lo mira a esc 0,5: en el centro,
 * un píxel del cuadro de 960 = un píxel CSS, como el cazador): EOX al nivel zEox ampliada y la cobertura de foto con grano g
 * al nivel que pide la vista con tope zCob.
 */
const emular = async (zML, g, ruta, zCob = Z_COB ?? 18, zEox = Z_EOX ?? 15) => {
  const W = 1920, H = 1080, z256 = zML + 1, n = 2 ** z256;
  const cx = ((LON + 180) / 360) * n * 256, cy = ((1 - Math.asinh(Math.tan((LAT * Math.PI) / 180)) / Math.PI) / 2) * n * 256;
  // Foto: mosaico EOX al maxzoom de la fuente, ampliado con PIL (bicúbico) al cuadro.
  const ze = zEox, se = 2 ** (ze - z256);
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
  const zc = Math.min(zCob, Math.ceil(z256)), s = 2 ** (zc - z256), cache = new Map();
  const tc = async (x, y) => {
    const k = `${x}/${y}`;
    if (!cache.has(k)) { const b = await teselaCobertura(`/f/${zc}/${x}/${y}.png`, new URLSearchParams(`g=${g}&s=250,30`)); cache.set(k, b ? leerPngRGBA(b).rgba : null); }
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
  execFileSync('python3', [join(RAIZ, 'execution/inclinar_referente.py'), ruta, inc, '45', '0.5']);
  // Niveles de Satélite y Tierra (src/overlay.ts lutNiveles: la recta de src/curva-foto.ts sobre la luz del cuadro), como el
  // navegador antes de la película: sin ellos la emulación medía un contraste que el cuadro real no tiene.
  execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\nImage.open(sys.argv[1]).convert("RGBA").save(sys.argv[1])', inc]);
  const {rgba, w: ancho, h: alto} = leerPngRGBA(readFileSync(inc));
  const lums = new Float32Array(ancho * alto);
  for (let q = 0; q < lums.length; q++) lums[q] = (0.2126 * rgba[q * 4] + 0.7152 * rgba[q * 4 + 1] + 0.0722 * rgba[q * 4 + 2]) / 255;
  lums.sort();
  const r = rectaNiveles(lums);
  if (r) for (let q = 0; q < rgba.length; q += 4) for (let c = 0; c < 3; c++) rgba[q + c] = Math.max(0, Math.min(255, Math.round((rgba[q + c] / 255 * r.gan + r.off) * 255)));
  writeFileSync(inc, png(rgba, ancho, alto));
  return inc;
};
const casos = [];
for (const z of [14, 17]) {
  casos.push([z, `satélite y Tierra (g de AJUSTES_COBERTURA, cobertura hasta z${Z_COB})`, await emular(z, AJUSTES_COBERTURA.satelite.g, join(tmp, `jarkov-z${z}.png`)), true]);
  // Controles «antes» que deben caer: a z14, el grano a 0,45; a z17, la cobertura con tope z17 (ampliada ×2).
  casos.push(z === 14 ? [z, 'grano a 0,45 (antes)', await emular(z, 0.45, join(tmp, `jarkov-z${z}-g045.png`)), false]
    : [z, 'cobertura con tope z17 (antes)', await emular(z, AJUSTES_COBERTURA.satelite.g, join(tmp, `jarkov-z${z}-tope17.png`), 17), false]);
}
const det = JSON.parse(spawnSync('python3', [join(RAIZ, 'execution/detector_bache.py'), ...casos.map((c) => c[2]), '--json'], {encoding: 'utf8'}).stdout);
// Umbral de la emulación: el del detector (6,5) entre la ganancia de lo que no se emula (grano de película y lente, tras los
// niveles), medida en el navegador en este mismo sitio el 17-11: z14 5,99 → 7,07 y z17 8,39 → 10,35 (×1,18 y ×1,23). Los
// controles «antes» quedan muy por debajo (2,7 y 3,9) y el juez de verdad sigue siendo el cazador en el navegador.
const GANANCIA_SIN_EMULAR = 1.2, UMBRAL_EMULADO = 6.5 / GANANCIA_SIN_EMULAR;
for (const [z, nombre, r, bueno] of casos) {
  const d = det[r], borron = d.nitidez < UMBRAL_EMULADO;
  console.log(`Járkov z${z}, ${nombre}: nitidez ${d.nitidez} · liso ${d.liso} · trama ${d.trama} (foto real de Esri en la misma geometría: ${z === 14 ? '13,2' : '8,8'})`);
  if (bueno && borron) mal(`Járkov z${z}: borrón (nitidez emulada ${d.nitidez} < ${UMBRAL_EMULADO.toFixed(2)})`);
  if (bueno && d.trama > 0.3) mal(`Járkov z${z}: trama ${d.trama}`);
  if (!bueno && !borron) mal(`Járkov z${z}: el control «${nombre}» ya no da borrón (${d.nitidez}): la prueba no distingue`);
}
console.log(fallos ? `${fallos} FALLOS` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
