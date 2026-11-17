// Noche más encendida a escala de región (16-11; aprendizaje del 15-11: a z10 lo encendido era el 2–10 % del cuadro frente
// al 9–17 % de las fotos de la ISS de la misma ciudad, porque la tesela de OpenMapTiles a z10 no trae las calles de barrio).
// La luz urbana de z9–z12 sale ahora de servidor/luces-teselas.mjs: las calles de dos niveles más abajo acumuladas por área
// (fracción alumbrada de cada píxel) y moduladas por el Black Marble (qué calles están encendidas de verdad).
// Comprueba, sin navegador:
//  1) los estilos con luces (luces, noche dramática) llevan la capa ráster «luces-urbanas» de /luz-urbana/ (512 px, z8–12)
//     entera a z9–z12 y apagada a z7 y z14; «noche» (Warm Black, sin luces) no la lleva;
//  2) Nueva York a z10 (cuadro de 960×540 sobre suelo a la luz de la luna): lo encendido (luminancia > 0,25) y el p90 caen
//     en el rango de las fotos de la ISS de la misma ciudad (referencias/noche/FUENTES.md: > 0,25 en el 17–43 % del cuadro,
//     p90 0,34–0,59), y el Hudson y el puerto quedan a oscuras;
//  3) la selva del Congo (sin calles) y el campo de Kansas (carreteras rurales de OSM, a oscuras en el Black Marble)
//     no se encienden; sin el Black Marble, el campo SÍ se encendería (la modulación hace falta);
//  4) sin rayas en las juntas de las teselas hijas (cada calle cuenta una vez);
//  5) velo de exposición sobre la ciudad y no sobre la selva;
//  6) grano de farolas (17-11): encendido, media, color y coherencia de lo encendido en el rango de las fotos de la ISS,
//     dos tipos de alumbrado (sodio y LED) y sin trama periódica;
//  7) sin costuras en el borde de las teselas a z12 (halo y mancha de cámara con margen de las vecinas);
//  8) núcleo (17-11): el Black Marble satura en toda Nueva York; con el volumen construido de GHSL la energía a 1 km de la
//     ciudad tiene el p99 ×3,2–5,3 su mediana como las fotos de la ISS (sin núcleo, ×2,9) y Midtown está en su 5 % más
//     brillante; encendido en el rango de la ISS (9,4–17,3 %);
//  9) «noche dramática» con su propia luz (17-11): el sodio de 2013 de ISS035-E-8056 (ámbar en el 65 % de lo encendido,
//     R/B 1,78), sin cambiar la de «luces» (ámbar < 30 %, R/B ≤ 1,4).
// 10) el FOTOGRAMA DEL NAVEGADOR (17-11), no solo la composición de node: el caso del barrido global nueva-york a z10 / 25°
//     (scripts/qa/global.mjs, t4) por render.html con el compositor entero (película, lente, profundidad de campo), sin el
//     pin (su cartela blanca contaba como «luz» a R/B 1,0: la mitad de lo encendido del cazador) y en PNG (el JPEG de
//     Chromium es 4:2:0 y diluye el color de las farolas de 1 px: R/B 1,68 → 1,56). Pide la tesela z+1 (la que calibran
//     6–9), el sodio de noche dramática llega al fotograma (R/B, ámbar, encendido y grano) y «luces» sigue siendo la mezcla.
//     Antes (tesela de z10 al 85 %, película por canal): R/B 1,52, ámbar 40 %, encendido 2,4 %, coherencia 0,55; ahora
//     1,67 / 62 % / 4,8 % / 0,47 (node 1,74 / 67 %; ISS035 1,78 / 65 % / 13,5 % / 0,49).
// Red: OpenFreeMap y NASA GIBS, con caché en disco (datos-grandes/costa-pbf, luces-bm).
// Uso: node scripts/prueba-luz-urbana.mjs [--sin-navegador] [--dist=carpeta]   (10 sirve dist/: `npm run build` antes)
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {fraccionAlumbrada, GANANCIA, LADO, luzUrbana, teselaLuzUrbana, VARIANTES} from '../servidor/luces-teselas.mjs';
import {fotogramaNavegador} from './qa/fotograma-navegador.mjs';
import {leerPngRGBA} from './qa/_png-rgba.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };

// ── 1) Estilo ────────────────────────────────────────────────────────────────────────────────────────────────────
const tmp = join(RAIZ, '.tmp', 'prueba-luz-urbana');
mkdirSync(tmp, {recursive: true});
const entrada = join(tmp, 'entrada.ts'), salida = join(tmp, 'estilos.mjs');
writeFileSync(entrada, `export {construirEstilo} from '${join(RAIZ, 'src/estilos.ts')}';\nexport {peliculaDe, tierraPelicula, curvaFilmica, curvaLuminancia} from '${join(RAIZ, 'src/lente-mapa.ts')}';\n`);
execFileSync(join(RAIZ, 'node_modules/.bin/esbuild'), [entrada, '--bundle', '--format=esm', '--platform=node', `--outfile=${salida}`,
  '--external:three', '--external:maplibre-gl', '--log-level=error', '--define:__COMPILACION__="prueba"']);
writeFileSync(salida, readFileSync(salida, 'utf8').replace(/import\.meta\.glob\(/g, '((..._a) => ({}))('));
globalThis.location = new URL('http://127.0.0.1/render.html');
globalThis.document = {baseURI: 'http://127.0.0.1/render.html'};
const fetchReal = globalThis.fetch;
globalThis.fetch = async () => ({ok: false, json: async () => ({})});
const {construirEstilo, peliculaDe, tierraPelicula, curvaFilmica, curvaLuminancia} = await import(salida);
// La película de los estilos de noche no comprime la croma de «la tierra» (17-11): lo cálido y claro de noche es luz emitida.
// Con la compresión, el sodio de la tesela (R/B ~1,9) salía en el barrido de noche dramática a R/B 1,21 y ámbar 3 %.
{
  const sodio = [0.6, 0.49, 0.26], [r, , b] = tierraPelicula(...sodio);
  console.log(`Película: tierraPelicula lleva el sodio de R/B ${(sodio[0] / sodio[2]).toFixed(2)} a ${(r / b).toFixed(2)}; en los estilos de noche no se aplica`);
  for (const id of ['luces', 'noche-dramatica', 'noche']) if (peliculaDe(id, 0)?.cromaTierra !== 0) mal(`${id}: la película comprime la croma de las luces como si fueran tierra`);
  if ((peliculaDe('hiperreal', 0)?.cromaTierra ?? 1) !== 1) mal('hiperreal: la película ya no comprime la croma de la tierra');
  // Y la curva va por LUMINANCIA en los estilos de noche (17-11, noche-ambar-nuuk): por canal, el hombro (desde 0,70)
  // comprimía el rojo del sodio claro y lo volvía crema (en el navegador, Nueva York de noche dramática: lo encendido R/B
  // 1,63 → 1,47 y ámbar 57 → 31 % solo por la curva; ISS035-E-8056: 1,78 / 65 %). Sodio claro de la tesela (R/B 2,2).
  const claro = [0.95, 0.77, 0.43];
  const canal = claro.map((v) => curvaFilmica(v)), lum = curvaLuminancia(...claro, ...canal);
  const rb = (c) => c[0] / c[2], Y = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  console.log(`Curva de noche: sodio claro R/B ${rb(claro).toFixed(2)} → por canal ${rb(canal).toFixed(2)} · por luminancia ${rb(lum).toFixed(2)} (luminancia ${Y(canal).toFixed(3)} = ${Y(lum).toFixed(3)})`);
  if (peliculaDe('noche-dramatica', 0)?.luzLum !== 1) mal('noche dramática: la película va por canal (el sodio claro sale crema)');
  for (const id of ['luces', 'noche']) if (peliculaDe(id, 0)?.luzLum) mal(`${id}: la película cambió (este arreglo es solo de noche dramática)`);
  if (peliculaDe('hiperreal', 0)?.luzLum) mal('hiperreal: la película va por luminancia (cambia la tierra al sol)');
  if (Math.abs(rb(lum) - rb(claro)) > 0.02) mal(`curva por luminancia: el sodio cambia de color (R/B ${rb(claro).toFixed(2)} → ${rb(lum).toFixed(2)})`);
  if (Math.abs(Y(lum) - Y(canal)) > 0.002) mal('curva por luminancia: no da la luminancia de la curva');
  const sat = curvaLuminancia(1, 0.9, 0.3, 1, 0.92, 0.3);
  if (Math.max(...sat) > 1 + 1e-6) mal(`curva por luminancia: un canal pasa de 1 (${sat.map((v) => v.toFixed(3))})`);
}
const aZoom = (v, z) => {
  if (typeof v === 'number') return v;
  const p = v.slice(3);
  if (z <= p[0]) return p[1];
  for (let i = 0; i + 2 < p.length; i += 2) if (z <= p[i + 2]) return p[i + 1] + ((p[i + 3] - p[i + 1]) * (z - p[i])) / (p[i + 2] - p[i]);
  return p[p.length - 1];
};
const {validateStyleMin} = await import('@maplibre/maplibre-gl-style-spec');
for (const id of ['luces', 'noche-dramatica', 'noche']) {
  const e = await construirEstilo(id, {idioma: 'es', relieve: true, globo: false, ciudad: true, luzRelieve: true});
  // El estilo entero tiene que validar: una interpolación con paradas que no crecen (el halo de las calles de barrio, 16-11)
  // hace que MapLibre rechace el estilo y el mapa no carga nunca («no terminó de cargar en 180 s» en el barrido).
  const errores = validateStyleMin(e).filter((x) => /luces|luz-urbana/.test(x.message));
  for (const x of errores) mal(`${id}: estilo inválido: ${x.message}`);
  const capa = e.layers.find((l) => l.id === 'luces-urbanas');
  if (id === 'noche') { if (capa) mal('«noche» (Warm Black, sin luces) lleva luz urbana'); continue; }
  if (!capa) { mal(`${id}: sin la capa «luces-urbanas»`); continue; }
  const f = e.sources[capa.source];
  const ruta = id === 'noche-dramatica' ? '/luz-urbana/sodio/{z}/{x}/{y}.png' : '/luz-urbana/{z}/{x}/{y}.png';
  // tileSize 256 con imágenes de 512 (17-11): a zoom z se pinta la tesela z+1, la que calibran 6–9 (con 512, la de z ampliada).
  if (!f || f.type !== 'raster' || f.tileSize !== 256 || !String(f.tiles?.[0]).includes(ruta)) mal(`${id}: fuente de luz urbana mal declarada (${f?.tileSize} px, ${f?.tiles?.[0]})`);
  const op = (z) => aZoom(capa.paint['raster-opacity'], z);
  // Entera en los dos estilos (17-11, noche-ambar-nuuk): la tesela ya es la exposición calibrada con su foto de la ISS, velo
  // negro incluido; al 85 % (noche dramática) la luz bajaba y la luna asomaba por el velo: en el navegador el sodio salía
  // crema (R/B de lo encendido 1,50, ámbar 35 % sin la cartela, frente a 1,67 / 62 % de la misma tesela entera).
  const min = 0.999;
  for (const z of [9, 10, 11, 12]) if (op(z) < min) mal(`${id}: luz urbana a z${z} solo al ${op(z).toFixed(2)}`);
  for (const z of [7, 14]) if (op(z) > 0.01 && z >= (capa.minzoom ?? 0) && z < (capa.maxzoom ?? 24)) mal(`${id}: luz urbana a z${z} (${op(z).toFixed(2)})`);
  // Debajo de las calles vectoriales (que la relevan de cerca).
  const i = e.layers.indexOf(capa), j = e.layers.findIndex((l) => l.id.startsWith('luces-calle-'));
  if (j >= 0 && i > j) mal(`${id}: la luz urbana va encima de las calles`);
}
globalThis.fetch = fetchReal;

/** Medidas de la composición de node del sodio (9), para compararlas con el fotograma del navegador (10). */
let so = null;

// ── 2–4) Teselas ─────────────────────────────────────────────────────────────────────────────────────────────────
/** Cuadro cenital de 960×540 a z (MapLibre, teselas de 512) con la luz urbana (0–1); `f` da la tesela. */
const cuadro = async (lon, lat, z, f = luzUrbana) => {
  const n = 2 ** z, W = 960, H = 540;
  const cx = ((lon + 180) / 360) * n * LADO, cy = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n * LADO;
  const x0 = Math.round(cx - W / 2), y0 = Math.round(cy - H / 2);
  const out = new Float32Array(W * H);
  for (let ty = Math.floor(y0 / LADO); ty <= Math.floor((y0 + H - 1) / LADO); ty++) {
    for (let tx = Math.floor(x0 / LADO); tx <= Math.floor((x0 + W - 1) / LADO); tx++) {
      const L = await f(z, tx, ty);
      if (!L) throw new Error(`sin datos en ${z}/${tx}/${ty}`);
      for (let j = 0; j < LADO; j++) for (let i = 0; i < LADO; i++) {
        const X = tx * LADO + i - x0, Y = ty * LADO + j - y0;
        if (X >= 0 && Y >= 0 && X < W && Y < H) out[Y * W + X] = L[j * LADO + i];
      }
    }
  }
  return out;
};
const pct = (a, q) => { const s = Float32Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
// Suelo a la luz de la luna (ISS023-E-29061: tierra 0,12; bajo la luz de ciudad el estilo lo apaga a ~0,07) y la luz encima
// con el color de la calle (luminancia del color: 0,85).
const SUELO = 0.07, LUZ = 0.2126 * 0xF4 / 255 + 0.7152 * 0xD5 / 255 + 0.0722 * 0xAE / 255;
const lum = (a) => a.map((v) => SUELO * (1 - v) + LUZ * v);

const ny = await cuadro(-73.985, 40.748, 10);
const L = lum(ny);
const encendido = L.filter((v) => v > 0.25).length / L.length, p90 = pct(L, 0.9);
console.log(`Nueva York z10: luminancia > 0,25 en el ${(encendido * 100).toFixed(1)} % (ISS 17–43 %), p90 ${p90.toFixed(2)} (ISS 0,34–0,59)`);
if (encendido < 0.17 || encendido > 0.43) mal(`Nueva York z10: encendido ${(encendido * 100).toFixed(1)} % fuera del de la ISS`);
if (p90 < 0.34 || p90 > 0.7) mal(`Nueva York z10: p90 ${p90.toFixed(2)} fuera del de la ISS`);
// El Hudson frente a Midtown está a oscuras: ventana de 9×9 px (±230 m) en el centro del río (−74,011; los muelles de
// Manhattan llegan a −74,005 y están encendidos de verdad).
{
  const n = 2 ** 10, X = ((-74.011 + 180) / 360) * n * LADO, Y = ((1 - Math.asinh(Math.tan((40.762 * Math.PI) / 180)) / Math.PI) / 2) * n * LADO;
  const cx = ((-73.985 + 180) / 360) * n * LADO, cy = ((1 - Math.asinh(Math.tan((40.748 * Math.PI) / 180)) / Math.PI) / 2) * n * LADO;
  const px = Math.round(X - cx + 480), py = Math.round(Y - cy + 270);
  let m = 0;
  for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) m = Math.max(m, ny[(py + j) * 960 + px + i]);
  console.log(`Hudson frente a Midtown: luz máxima ${m.toFixed(3)}`);
  if (m > 0.15) mal(`el Hudson se enciende (${m.toFixed(2)})`);
}
// 3) Selva y campo.
const selva = await cuadro(23.6, 0.2, 10);
const maxSelva = selva.reduce((a, b) => Math.max(a, b), 0);
console.log(`Selva del Congo z10: luz máxima ${maxSelva.toFixed(3)}`);
if (maxSelva > 0.02) mal(`la selva se enciende (${maxSelva.toFixed(3)})`);
// Campo de Kansas al oeste de Salina (cuadrícula de caminos de sección de OSM; casi negro en el Black Marble).
const campo = await cuadro(-98.2, 38.75, 10);
const encCampo = campo.filter((v) => v > 0.2).length / campo.length;
const sinBM = await cuadro(-98.2, 38.75, 10, async (z, x, y) => {
  const a = await fraccionAlumbrada(z, x, y);
  return a && a.map((v) => 1 - Math.exp(-GANANCIA * v));
});
const media = (a) => a.reduce((x, y) => x + y, 0) / a.length;
console.log(`Campo de Kansas z10: encendido ${(encCampo * 100).toFixed(2)} %, luz media ${media(campo).toFixed(4)} (sin Black Marble: ${media(sinBM).toFixed(4)})`);
if (encCampo > 0.03) mal(`el campo se enciende (${(encCampo * 100).toFixed(1)} %)`);
if (media(sinBM) < 4 * media(campo)) mal('sin el Black Marble el campo no cambia: la modulación no hace nada');
// 4) Juntas de las teselas hijas (cada 128 px de la tesela de 512 a z10): fila de junta frente a sus vecinas.
{
  const n = 2 ** 10, tx = Math.floor(((-73.985 + 180) / 360) * n), ty = Math.floor(((1 - Math.asinh(Math.tan((40.748 * Math.PI) / 180)) / Math.PI) / 2) * n);
  const a = await fraccionAlumbrada(10, tx, ty);
  const fila = (y) => { let s = 0; for (let x = 0; x < LADO; x++) s += a[y * LADO + x]; return s; };
  const col = (x) => { let s = 0; for (let y = 0; y < LADO; y++) s += a[y * LADO + x]; return s; };
  let peor = 0;
  for (const k of [128, 256, 384]) {
    for (const [f, nom] of [[fila, 'fila'], [col, 'columna']]) {
      const r = (f(k) + f(k - 1)) / Math.max(1e-6, f(k - 3) + f(k + 2));
      peor = Math.max(peor, r);
      if (r > 1.35) mal(`raya en la junta (${nom} ${k}): ×${r.toFixed(2)} sus vecinas`);
    }
  }
  console.log(`Juntas de teselas hijas: peor ×${peor.toFixed(2)} sus vecinas`);
}
// 5) Exposición sobre la ciudad: la tesela lleva un velo negro bajo la luz donde el Black Marble dice ciudad (el hormigón de
//    Nueva York sin luz quedaba a ~0,2 con la luna; en las fotos de la ISS, 0,02–0,06) y ninguno en la selva.
{
  const alfaMedio = async (lon, lat) => {
    const n = 2 ** 10, tx = Math.floor(((lon + 180) / 360) * n), ty = Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n);
    const b = await teselaLuzUrbana(10, tx, ty);
    if (!b) return 0;
    const {rgba} = leerPngRGBA(b);
    let s = 0;
    for (let i = 3; i < rgba.length; i += 4) s += rgba[i];
    return s / (rgba.length / 4) / 255;
  };
  const [aNY, aSelva] = [await alfaMedio(-73.985, 40.748), await alfaMedio(23.6, 0.2)];
  console.log(`Velo + luz (alfa medio de la tesela): Nueva York ${aNY.toFixed(2)}, selva ${aSelva.toFixed(3)}`);
  if (aNY < 0.6) mal(`sin velo de exposición sobre Nueva York (alfa ${aNY.toFixed(2)})`);
  if (aSelva > 0.01) mal(`velo sobre la selva (alfa ${aSelva.toFixed(3)})`);
}
// 6) Grano de farolas (17-11): a escala de región la ciudad de las fotos de la ISS es un grano de PUNTOS (farolas de sodio y
//    LED, focos de naves y aparcamientos), no una red de calles continuas en crema. Cuadro de 1920×1080 a z11 (el «z10» del
//    barrido a 1080) con la tesela RGBA de verdad sobre un suelo de luna gris (0,11), medido con execution/medir_noche.py a
//    960 como las fotos de la ISS de Nueva York (referencias/noche/FUENTES.md: 2013 / 2017 / 2020):
//      encendido 13,5 / 17,3 / 9,4 %, media 0,25 / 0,14 / 0,17, R/B de lo encendido 1,78 / 1,21 / 1,06, coherencia 0,49 / 0,44 / 0,39.
//    Con la luz de antes (calles continuas): coherencia 0,81, encendido 5 %. Y dos tipos de luz (sodio ámbar y LED blanco),
//    sin trama periódica (execution/detector_bache.py) y sin luz en el mar.
{
  const {png} = await import('../servidor/cobertura-teselas.mjs');
  const componer = async (lon, lat, z, ruta, variante = 'luces') => {
    const n = 2 ** z, W = 1920, H = 1080, SUELO_LUNA = 0.11 * 255;
    const cx = ((lon + 180) / 360) * n * LADO, cy = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n * LADO;
    const x0 = Math.round(cx - W / 2), y0 = Math.round(cy - H / 2);
    const out = new Uint8ClampedArray(W * H * 4);
    for (let ty = Math.floor(y0 / LADO); ty <= Math.floor((y0 + H - 1) / LADO); ty++) {
      for (let tx = Math.floor(x0 / LADO); tx <= Math.floor((x0 + W - 1) / LADO); tx++) {
        const b = await teselaLuzUrbana(z, tx, ty, variante);
        const t = b ? leerPngRGBA(b).rgba : null;
        for (let j = 0; j < LADO; j++) for (let i = 0; i < LADO; i++) {
          const X = tx * LADO + i - x0, Y = ty * LADO + j - y0;
          if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
          const o = (Y * W + X) * 4, q = (j * LADO + i) * 4, A = t ? t[q + 3] / 255 : 0;
          for (let c = 0; c < 3; c++) out[o + c] = SUELO_LUNA * (1 - A) + (t ? t[q + c] : 0) * A;
          out[o + 3] = 255;
        }
      }
    }
    writeFileSync(ruta, png(out, W, H));
    return out;
  };
  const rNY = join(tmp, 'nueva-york-z11.png'), rMa = join(tmp, 'marsella-z11.png');
  const px = await componer(-73.985, 40.748, 11, rNY);
  await componer(5.37, 43.296, 11, rMa);
  const rSo = join(tmp, 'nueva-york-z11-sodio.png');
  await componer(-73.985, 40.748, 11, rSo, 'sodio');
  // El cuadro reducido a 960 de ancho a z11 en Nueva York: 58 m por píxel.
  const med = JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/medir_noche.py'), rNY, rMa, rSo, '--json', '--mpx=58'], {encoding: 'utf8'}));
  const m = med[rNY], mm = med[rMa];
  console.log(`Grano NY z10: encendido ${(m.luz * 100).toFixed(1)} % · media ${m.media} · R/B ${m.rb_luz} · coherencia ${m.coherencia_luz} (ISS 9,4–17,3 % · 0,14–0,25 · 1,06–1,78 · 0,39–0,49)`);
  console.log(`Grano Marsella z10: encendido ${(mm.luz * 100).toFixed(1)} % · media ${mm.media} · coherencia ${mm.coherencia_luz}`);
  // Encendido: la luz de calles continuas daba el 5,1 % en este cuadro; el grano sin núcleo, el 7,9 %; con el núcleo de
  // GHSL y la cámara en S, el 13 %: en el rango de las fotos de la ISS (9,4–17,3 %).
  if (m.luz < 0.094 || m.luz > 0.18) mal(`Nueva York: encendido ${(m.luz * 100).toFixed(1)} % (ISS 9,4–17,3 %)`);
  if (m.media < 0.12 || m.media > 0.26) mal(`Nueva York: media ${m.media} fuera de la de la ISS (0,14–0,25)`);
  if (!(m.rb_luz >= 1.06 && m.rb_luz <= 1.78)) mal(`Nueva York: R/B de lo encendido ${m.rb_luz} fuera de la ISS (1,06–1,78)`);
  if (!(m.coherencia_luz <= 0.5)) mal(`Nueva York: coherencia ${m.coherencia_luz} (> 0,5: red de calles continuas, no grano de farolas)`);
  if (!(mm.coherencia_luz <= 0.5)) mal(`Marsella: coherencia ${mm.coherencia_luz} (> 0,5)`);
  if (mm.luz < 0.03) mal(`Marsella: encendido ${(mm.luz * 100).toFixed(1)} % (< 3 %; sin núcleo, 2,9 % en este cuadro de mar gris)`);
  // 8) Núcleo: la energía a 1 km de la ciudad (luz lineal) frente a su mediana, como en las fotos de la ISS de Nueva York
  //    (2013 / 2017 / 2020: p90 ×2,05 / 2,99 / 2,09 y p99 ×3,2 / 5,2 / 3,8). Sin núcleo (solo el Black Marble, saturado):
  //    ×1,79 y ×2,88. Y el núcleo está donde debe: la ventana de 1 km de Midtown (el centro del cuadro) en el 5 % más brillante.
  console.log(`Núcleo NY: p90 ×${m.nucleo_p90} · p99 ×${m.nucleo_p99} de la mediana a 1 km (ISS ×2,05–2,99 · ×3,2–5,2) · ciudad ${m.ciudad_q.join(' / ')} (ISS 2020 0,11 / 0,17 / 0,28 / 0,43 / 0,53 / 0,75)`);
  if (!(m.nucleo_p99 >= 3.1 && m.nucleo_p99 <= 5.5)) mal(`Nueva York: núcleo p99 ×${m.nucleo_p99} fuera de la ISS (×3,2–5,2)`);
  if (!(m.nucleo_p90 >= 1.9 && m.nucleo_p90 <= 3.1)) mal(`Nueva York: núcleo p90 ×${m.nucleo_p90} fuera de la ISS (×2,05–2,99)`);
  {
    const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const W = 1920, H = 1080, K = 34; // 1 km a z11 (29 m por píxel).
    const Y = new Float64Array(W * H);
    for (let i = 0; i < W * H; i++) Y[i] = 0.2126 * lin(px[i * 4]) + 0.7152 * lin(px[i * 4 + 1]) + 0.0722 * lin(px[i * 4 + 2]);
    const media1km = (cx, cy) => { let t = 0; for (let y = cy - K / 2; y < cy + K / 2; y++) for (let x = cx - K / 2; x < cx + K / 2; x++) t += Y[y * W + x]; return t / (K * K); };
    const todas = [];
    for (let y = K; y < H - K; y += K / 2) for (let x = K; x < W - K; x += K / 2) todas.push(media1km(x, y));
    todas.sort((a, b) => a - b);
    const ciudad = todas.slice(Math.floor(todas.length * 0.4));
    const centro = media1km(W / 2, H / 2), rango = ciudad.filter((v) => v < centro).length / ciudad.length;
    console.log(`Midtown: su ventana de 1 km está en el percentil ${(rango * 100).toFixed(0)} de la ciudad`);
    if (rango < 0.95) mal(`el núcleo no está en Midtown (percentil ${(rango * 100).toFixed(0)} de la ciudad, < 95)`);
  }
  // 9) «Noche dramática»: el sodio de 2013 (ISS035-E-8056: ámbar 65 % de lo encendido, R/B 1,78, media 0,25, ciudad
  //    0,22 / 0,35 / 0,52 / 0,67 / 0,76 / 0,89), y «luces» sigue siendo la mezcla (ámbar 18 %, R/B 1,27).
  so = med[rSo];
  console.log(`Sodio (noche dramática) NY z10: ámbar ${(so.ambar_luz * 100).toFixed(0)} % · R/B ${so.rb_luz} · media ${so.media} · coherencia ${so.coherencia_luz} · ciudad ${so.ciudad_q.join(' / ')} · núcleo ×${so.nucleo_p90} / ×${so.nucleo_p99}`);
  if (!(so.ambar_luz >= 0.55)) mal(`noche dramática: ámbar ${so.ambar_luz} (< 0,55; ISS 2013 0,65)`);
  if (!(so.rb_luz >= 1.55 && so.rb_luz <= 2.0)) mal(`noche dramática: R/B ${so.rb_luz} fuera del sodio de 2013 (1,78)`);
  if (!(so.media >= 0.2 && so.media <= 0.32)) mal(`noche dramática: media ${so.media} (ISS 2013 0,25)`);
  if (!(so.coherencia_luz <= 0.5)) mal(`noche dramática: coherencia ${so.coherencia_luz} (> 0,5)`);
  if (!(so.ciudad_q[1] >= 0.25 && so.ciudad_q[1] <= 0.42)) mal(`noche dramática: mediana de la ciudad ${so.ciudad_q[1]} (ISS 2013 0,35)`);
  if (!(so.nucleo_p99 >= 3.0)) mal(`noche dramática: núcleo p99 ×${so.nucleo_p99} (< 3)`);
  if (!(m.ambar_luz <= 0.3 && m.rb_luz <= 1.4)) mal(`luces: ámbar ${m.ambar_luz} / R/B ${m.rb_luz}: ya no es la mezcla (≤ 0,3 / ≤ 1,4)`);
  if (VARIANTES.sodio === VARIANTES.luces) mal('las dos variantes son la misma');
  // Dos tipos de luz: entre lo encendido (luminancia > 0,25), sodio (R/B ≥ 1,6) y blanco (R/B ≤ 1,3), cada uno ≥ 10 %.
  let nS = 0, nB = 0, nL = 0;
  for (let i = 0; i < px.length; i += 4) {
    const L = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
    if (L <= 0.25) continue;
    nL++;
    const rb = px[i] / Math.max(1, px[i + 2]);
    if (rb >= 1.6) nS++; else if (rb <= 1.3) nB++;
  }
  console.log(`Tipos de luz en NY: sodio ${(nS / nL * 100).toFixed(0)} % · blanco ${(nB / nL * 100).toFixed(0)} % de lo encendido`);
  if (nS / nL < 0.1 || nB / nL < 0.1) mal('Nueva York: falta uno de los dos tipos de alumbrado (sodio ámbar y LED blanco)');
  // 7) Sin costuras en el borde de las teselas (17-11): el halo y la mancha de cámara se calculan con margen de las vecinas.
  //    Con los desenfoques recortados al borde, a z12 cada junta era una costura recta (salto entre columnas ×4,5 la mediana).
  {
    const n12 = 2 ** 12, cx12 = ((-73.985 + 180) / 360) * n12 * LADO, x0 = Math.round(cx12 - 960);
    const p12 = await componer(-73.985, 40.748, 12, join(tmp, 'nueva-york-z12.png'));
    const salto = (c) => { let t = 0; for (let y = 0; y < 1080; y++) { const i = (y * 1920 + c) * 4, j = i - 4; t += Math.abs(0.2126 * (p12[i] - p12[j]) + 0.7152 * (p12[i + 1] - p12[j + 1]) + 0.0722 * (p12[i + 2] - p12[j + 2])); } return t / 1080; };
    const todos = []; for (let c = 1; c < 1920; c++) todos.push(salto(c));
    const med = Float32Array.from(todos).sort()[todos.length >> 1];
    let peor = 0;
    for (let c = Math.ceil(x0 / LADO) * LADO - x0; c < 1920; c += LADO) if (c > 0) peor = Math.max(peor, salto(c) / med);
    console.log(`Juntas de teselas a z12: peor ×${peor.toFixed(2)} la mediana de las columnas`);
    if (peor > 1.6) mal(`costura en el borde de las teselas a z12 (×${peor.toFixed(2)} la mediana)`);
  }
  // El detector sale con 1 si algún cuadro tiene un bache: aquí solo se lee su trama.
  const det = JSON.parse(spawnSync('python3', [join(RAIZ, 'execution/detector_bache.py'), rNY, rMa, '--json', '--regional', '--noche'], {encoding: 'utf8'}).stdout);
  for (const [r, d] of Object.entries(det)) {
    console.log(`Trama ${r.split('/').pop()}: ${d.trama}`);
    if (d.trama > 0.3) mal(`trama periódica en la luz urbana (${r.split('/').pop()}: ${d.trama})`);
  }
}
// 10) En el NAVEGADOR (17-11; salvo --sin-navegador; sirve dist/: `npm run build` antes): Nueva York a z10 / 25° en noche
//     dramática y luces por render.html con el compositor entero (scripts/qa/fotograma-navegador.mjs), sin el pin (su cartela
//     blanca, R/B 1,0, era entre un tercio y la mitad de lo encendido) y en PNG (el JPEG de Chromium del cazador es 4:2:0 y
//     diluye el color de las farolas de 1 px: R/B 1,68 → 1,56). Pérdidas medidas entre la tesela y el fotograma y arregladas:
//     la luz urbana al 85 % (la luna asomaba por su velo), la curva de la película por canal (comprimía el rojo del sodio
//     claro: curva por luminancia, noche-ambar-nuuk) y la tesela de z en vez de la z+1 que calibran 6–9 (tileSize 256).
if (!process.argv.includes('--sin-navegador')) {
  const dist = process.argv.find((a) => a.startsWith('--dist='))?.slice(7);
  const sitio = ['nueva-york', 'Nueva York', 'New York', -73.985, 40.748, 'ciudad densa'];
  const r = await fotogramaNavegador([{sitio, estilo: 'noche-dramatica', t: 4}, {sitio, estilo: 'luces', t: 4}], {dist, dir: tmp, sinPin: true});
  const rutas = r.map((x) => x.ruta);
  // 960 de ancho a z10: 58 m por píxel, como 6–9.
  const med = JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/medir_noche.py'), ...rutas, '--json', '--mpx=58'], {encoding: 'utf8'}));
  const [nd, lu] = rutas.map((x) => med[x]);
  console.log(`Navegador, noche dramática NY z10 (PNG, sin pin): encendido ${(nd.luz * 100).toFixed(1)} % · R/B ${nd.rb_luz} · ámbar ${(nd.ambar_luz * 100).toFixed(0)} % · coherencia ${nd.coherencia_luz} · media ${nd.media} · núcleo ×${nd.nucleo_p99} (node ${so ? `${so.rb_luz} / ${(so.ambar_luz * 100).toFixed(0)} %` : '—'}; ISS035 13,5 % · 1,78 · 65 % · 0,49)`);
  console.log(`Navegador, luces NY z10: encendido ${(lu.luz * 100).toFixed(1)} % · R/B ${lu.rb_luz} · ámbar ${(lu.ambar_luz * 100).toFixed(0)} % · coherencia ${lu.coherencia_luz}`);
  // La tesela que se pinta: a zoom 10, la de z11 (con tileSize 512 era la de z10 ampliada ×2: grano en mancha, coherencia 0,57).
  const zs = [...new Set(r[0].teselas.map((p) => +p.split('/').at(-3)))];
  console.log(`Teselas de luz urbana pedidas a zoom ${r[0].zoom}: z${zs.join(', z')}`);
  if (!zs.length || zs.some((z) => z !== Math.round(r[0].zoom) + 1)) mal(`el navegador pinta la luz urbana de z${zs.join('/')} a zoom ${r[0].zoom} (debe ser la z+1 que calibra la prueba)`);
  // Entre la tesela y el fotograma solo se pierde ya la profundidad de campo (arriba y abajo, −2 puntos de encendido).
  // Antes (f1a4df7a): R/B 1,52, ámbar 40 %, encendido 2,4 %, coherencia 0,55; con la luz entera y la curva por luminancia
  // (e1cd104a): 1,63 / 58 % / 3,3 % / 0,56; con la tesela z+1: 1,67 / 62 % / 4,8 % / 0,47.
  if (!(nd.rb_luz >= 1.6)) mal(`noche dramática en el navegador: R/B de lo encendido ${nd.rb_luz} (< 1,6: el sodio sale crema; ISS035 1,78)`);
  if (!(nd.ambar_luz >= 0.55)) mal(`noche dramática en el navegador: ámbar ${nd.ambar_luz} (< 0,55; ISS035 0,65)`);
  if (!(nd.luz >= 0.04)) mal(`noche dramática en el navegador: encendido ${(nd.luz * 100).toFixed(1)} % (< 4 %; ISS035 13,5 %)`);
  if (!(nd.coherencia_luz <= 0.5)) mal(`noche dramática en el navegador: coherencia ${nd.coherencia_luz} (> 0,5: mancha, no grano de farolas)`);
  if (!(nd.nucleo_p99 >= 3)) mal(`noche dramática en el navegador: núcleo p99 ×${nd.nucleo_p99} (< 3)`);
  if (so && !(nd.rb_luz >= so.rb_luz - 0.15 && nd.ambar_luz >= so.ambar_luz - 0.1))
    mal(`el navegador pierde el sodio de la tesela: R/B ${so.rb_luz} → ${nd.rb_luz}, ámbar ${so.ambar_luz} → ${nd.ambar_luz}`);
  if (!(lu.ambar_luz <= 0.3 && lu.rb_luz <= 1.4)) mal(`luces en el navegador: ámbar ${lu.ambar_luz} / R/B ${lu.rb_luz}: ya no es la mezcla (≤ 0,3 / ≤ 1,4)`);
  if (!(lu.coherencia_luz <= 0.5)) mal(`luces en el navegador: coherencia ${lu.coherencia_luz} (> 0,5)`);
}

console.log(fallos ? `${fallos} FALLOS` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
