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
//  9) «noche dramática» con su propia luz (17-11): el sodio de 2013 de ISS035-E-8056, sin cambiar la de «luces» (ámbar < 30 %,
//     R/B ≤ 1,4). Desde el 23-11 (encargo noche-luz-iss) «luces» y «noche dramática» se comparan con su foto de la ISS en el
//     MISMO encuadre (execution/encuadre_iss.py): cuantiles de la ciudad, encendido a umbral fijo, negro, grano (también en
//     Nueva Jersey) y, en el sodio, la curva de color de la cámara por franjas de luminancia;
// 10) y en el navegador (cazador), la noche dramática por franjas de luminancia;
// 11) el blanco de la noche dramática (29-11, encargo noche-blanco): cantidad, sitio (Midtown) y color como ISS035 en el mismo
//     encuadre, en la tesela y en el navegador (en planta), y sin placa quemada a z10 ni a z12. Desde el 21-12 (encargo
//     midtown-chispas): Midtown con ≥ 0,8 × el blanco de la foto en su caja, del color de su blanco (B/R y G/R) y concentrado
//     (Upper East Side sin el blanco del núcleo, Distrito Financiero con algo): con el núcleo sobre el volumen total de GHSL
//     falla 3 veces en la tesela y 3 en el navegador (lámina docs/img/noche-midtown-nres.jpg).
// Red: OpenFreeMap y NASA GIBS, con caché en disco (datos-grandes/costa-pbf, luces-bm).
// Uso: node scripts/prueba-luz-urbana.mjs
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {fraccionAlumbrada, GANANCIA, LADO, luzUrbana, teselaLuzUrbana, VARIANTES} from '../servidor/luces-teselas.mjs';
import {leerPngRGBA} from './qa/_png-rgba.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
/**
 * Caja de 44 px (2,5 km) en Midtown (−73,982, 40,756: donde ISS035 tiene su mayor densidad de blanco) en el recorte del
 * encuadre e (fotograma de 960×540 a z11, centro −73,985, 40,748, escala 2 de encuadre_iss.py): 29-11, encargo noche-blanco.
 */
const cajaMidtown = (e, lon = -73.982, lat = 40.756) => {
  const merc = (lon, lat) => [((lon + 180) / 360) * 512 * 2 ** 11, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 512 * 2 ** 11];
  const [mx, my] = merc(lon, lat), [cx, cy] = merc(-73.985, 40.748);
  const x = Math.round((mx - cx) / 2 + 480 - e.recorte[0]), y = Math.round((my - cy) / 2 + 270 - e.recorte[1]);
  return [x - 22, y - 22, x + 22, y + 22];
};
/**
 * Cajas iguales fuera del núcleo (21-12, encargo midtown-chispas): el Upper East Side (−73,958, 40,773: residencial, en ISS035
 * ámbar con un 2 % de blanco) y el Distrito Financiero (−74,008, 40,709: oficinas, 15 % de blanco en la foto).
 */
const CAJA_UES = [-73.958, 40.773], CAJA_FIDI = [-74.008, 40.709];
/** Blanco de la caja (lon, lat) del encuadre e en la foto y en el nuestro (medir_noche.py --caja). */
const blancoEnCaja = (e, mpx, [lon, lat]) => {
  const r = JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/medir_noche.py'), e.iss, e.nuestro, '--json', `--mpx=${mpx}`,
    `--caja=${cajaMidtown(e, lon, lat).join(',')}`], {encoding: 'utf8'}));
  return {iss: r[e.iss], nos: r[e.nuestro]};
};
/**
 * Blanco de la noche dramática frente a ISS035-E-8056 en el mismo encuadre (29-11, encargo noche-blanco): cantidad (≥ 0,8 × el
 * de la foto), sitio (Midtown, la caja de cajaMidtown: ≥ 0,5 × el de la foto) y color (verde ≥ rojo como la lámpara de
 * mercurio o halogenuro de la foto: G/R ≥ 0,96; ISS 1,01, el nuestro antes 0,94–0,95).
 */
const blancoComoIss = (nom, n, i, fuera) => {
  const gr = (c) => (c ? c[1] / Math.max(1, c[0]) : 0);
  console.log(`${nom}: blanco ${n.blanco_luz} (ISS ${i.blanco_luz}, ×${(n.blanco_luz / i.blanco_luz).toFixed(2)}) · Midtown ${n.caja_blanco} (ISS ${i.caja_blanco}) · color ${n.blanco_color?.join(', ')} (ISS ${i.blanco_color?.join(', ')}; G/R ${gr(n.blanco_color).toFixed(2)} / ${gr(i.blanco_color).toFixed(2)})`);
  if (!(n.blanco_luz >= 0.8 * i.blanco_luz)) mal(`${nom}: blanco ${n.blanco_luz} < 0,8 × el de ISS035 (${i.blanco_luz})`);
  if (!(n.caja_blanco >= 0.5 * i.caja_blanco)) mal(`${nom}: Midtown con blanco ${n.caja_blanco} de su caja (ISS ${i.caja_blanco}): sin núcleo blanco`);
  // Luz y no tinte, y sin borde (29-11, juez del coordinador sobre la primera versión: Midtown era una mancha gris azulada de
  // borde duro, una pegatina). Lo blanco de Midtown tan claro como las chispas de la foto (caja_L_blanco ≥ ISS − 0,08: la
  // versión de tinte daba 0,63 en el navegador frente a 0,80 de ISS035; ahora 0,87) y el núcleo que se desvanece hacia fuera:
  // el mayor salto de blanco entre anillos de ~350 m (borde_blanco) ≤ el de la foto + 0,2 (a esta escala solo caza un corte
  // grueso: la pegatina pasaba, 0,35; la caza la luz de lo blanco).
  console.log(`${nom}: luz de lo blanco en Midtown ${n.caja_L_blanco} (ISS ${i.caja_L_blanco}) · borde ${n.borde_blanco} (ISS ${i.borde_blanco}) · perfil ${n.perfil_blanco?.join(' / ')} (ISS ${i.perfil_blanco?.join(' / ')})`);
  if (!(n.caja_L_blanco >= i.caja_L_blanco - 0.08)) mal(`${nom}: lo blanco de Midtown es un gris medio (L ${n.caja_L_blanco}; ISS ${i.caja_L_blanco}): tinte, no luz`);
  if (!(n.borde_blanco <= i.borde_blanco + 0.2)) mal(`${nom}: el núcleo blanco tiene borde duro (salto ${n.borde_blanco}; ISS ${i.borde_blanco})`);
  if (!(gr(n.blanco_color) >= 0.96)) mal(`${nom}: el blanco es cálido (${n.blanco_color}; G/R ${gr(n.blanco_color).toFixed(2)} < 0,96; ISS ${i.blanco_color})`);
  // 21-12 (encargo midtown-chispas): Midtown con el blanco de la foto (≥ 0,8 ×; antes 0,26 en la tesela y 0,30 en el navegador
  // frente a 0,51), de su color (el de oficinas, más azulado que el de la ciudad: B/R ≥ el de la foto − 0,03 y G/R ≥ el de la
  // foto − 0,02; antes 237, 232, 204: B/R 0,86 frente a 0,91) y concentrado: el Upper East Side residencial sin el blanco del
  // núcleo (≤ el de la foto + 0,03; antes 0,10 frente a 0,02) y el Distrito Financiero con algo (≥ 0,3 × el de la foto).
  const cb = n.caja_color_blanco, ci = i.caja_color_blanco, br = (c) => (c ? c[2] / Math.max(1, c[0]) : 0);
  console.log(`${nom}: Midtown ×${(n.caja_blanco / i.caja_blanco).toFixed(2)} · color de su blanco ${cb?.join(', ')} (ISS ${ci?.join(', ')}; B/R ${br(cb).toFixed(2)} / ${br(ci).toFixed(2)}) · Upper East Side ${fuera?.ues.nos.caja_blanco} (ISS ${fuera?.ues.iss.caja_blanco}) · Distrito Financiero ${fuera?.fidi.nos.caja_blanco} (ISS ${fuera?.fidi.iss.caja_blanco})`);
  if (!(n.caja_blanco >= 0.8 * i.caja_blanco)) mal(`${nom}: Midtown con blanco ${n.caja_blanco} de su caja (< 0,8 × ISS ${i.caja_blanco})`);
  if (!(br(cb) >= br(ci) - 0.03 && gr(cb) >= gr(ci) - 0.02)) mal(`${nom}: el blanco de Midtown es crema (${cb}; ISS ${ci})`);
  if (!fuera) { mal(`${nom}: sin las cajas de fuera del núcleo`); return; }
  if (!(fuera.ues.nos.caja_blanco <= fuera.ues.iss.caja_blanco + 0.03)) mal(`${nom}: el blanco del núcleo se extiende al Upper East Side (${fuera.ues.nos.caja_blanco}; ISS ${fuera.ues.iss.caja_blanco})`);
  if (!(fuera.fidi.nos.caja_blanco >= 0.3 * fuera.fidi.iss.caja_blanco)) mal(`${nom}: el Distrito Financiero sin blanco (${fuera.fidi.nos.caja_blanco}; ISS ${fuera.fidi.iss.caja_blanco})`);
};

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
  // Teselas de 512 px declaradas a 256 (23-11): vistas a 2:1, nítidas tras el remuestreo lineal de MapLibre; a 1:1 la trama
  // de calles salía blanda en el navegador (detalle fino 7,0 frente a 12,1 de ISS035 en el mismo encuadre).
  if (!f || f.type !== 'raster' || f.tileSize !== LADO / 2 || !String(f.tiles?.[0]).includes(ruta)) mal(`${id}: fuente de luz urbana mal declarada (${f?.tiles?.[0]}, tileSize ${f?.tileSize})`);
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
// De noche sin la costa viva de día (23-11): su espuma, su tinta somera y su brillo dibujaban en noche dramática a z12 un
// filete gris azulado con halo a lo largo de los ríos; con la luna y la cámara expuesta para las luces, ISS035 da el agua
// oscura hasta la orilla.
{
  const capasTs = readFileSync(join(RAIZ, 'src/capas.ts'), 'utf8');
  if (!/fijarCosta\(map, [^;]*!esNoche\(p\.estilo\)/.test(capasTs)) mal('la costa viva (espuma y tinta somera de día) sigue activa en los estilos de noche');
}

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
  /**
   * Mismo encuadre que la foto de la ISS (23-11, encargo noche-luz-iss): «lo encendido» de medir_noche.py (> 0,25 y > 3 × la
   * mediana del cuadro) depende del encuadre (ISS035 tiene un 30 % de agua negra y mediana 0,18; nuestro cuadro, casi todo
   * ciudad, 0,23–0,26: en el navegador «3 % frente al 13 %» con la luz ya igual). execution/encuadre_iss.py lleva la foto
   * al suelo del cuadro (georreferencia de referencias/noche/georreferencia.json) y recorta los dos igual; se miden con
   * --mpx del recorte reducido a 960 y un umbral fijo (3 × la mediana de la foto entera). También el tercio izquierdo (los
   * polígonos industriales de Nueva Jersey, donde salían los racimos de focos).
   */
  const mismoEncuadre = (ruta, foto, umbral) => {
    // Reducido a 960 como el fotograma que guarda el cazador (la foto de la ISS está a ~50 m/px; el cuadro a 29).
    const r960 = ruta.replace(/\.png$/, '-960.png');
    execFileSync('python3', ['-c', `from PIL import Image; Image.open('${ruta}').convert('RGB').resize((960, 540), Image.BILINEAR).save('${r960}')`]);
    const e = JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/encuadre_iss.py'), join(RAIZ, 'referencias/noche', foto), r960,
      '--centro=-73.985,40.748', '--zoom=11', '--escala=2', `--salida=${join(tmp, 'encuadre')}`], {encoding: 'utf8'}));
    const ancho = e.recorte[2] - e.recorte[0], mpx = (e.mpx * ancho) / 960;
    const izq = (r) => { const o = r.replace(/\.png$/, '-izq.png'); execFileSync('python3', ['-c', `from PIL import Image; im = Image.open('${r}'); im.crop((0, 0, im.width // 3, im.height)).save('${o}')`]); return o; };
    const [iI, nI] = [izq(e.iss), izq(e.nuestro)];
    const a = JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/medir_noche.py'), e.iss, e.nuestro, '--json', `--mpx=${mpx}`, `--umbral=${umbral}`,
      `--caja=${cajaMidtown(e).join(',')}`], {encoding: 'utf8'}));
    const b = JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/medir_noche.py'), iI, nI, '--json', `--mpx=${mpx / 3}`], {encoding: 'utf8'}));
    return {iss: a[e.iss], nos: a[e.nuestro], issIzq: b[iI], nosIzq: b[nI], e, mpx};
  };
  /** Comprueba nuestro cuadro contra la foto de la ISS en el mismo encuadre (tolerancias medidas, 23-11). */
  const comoLaIss = (nom, r, t) => {
    // Cuantiles 25–95 (el 99 lo pone el hombro de la película del navegador, que aquí no está: noche dramática 0,96 en la
    // tesela, 0,92 en el navegador, ISS 0,90).
    const {iss: i, nos: n} = r, dq = n.ciudad_q.slice(0, 5).map((v, k) => Math.abs(v - i.ciudad_q[k]));
    console.log(`${nom} en el encuadre de la ISS: media ${n.media} (ISS ${i.media}) · ciudad ${n.ciudad_q.join(' / ')} (ISS ${i.ciudad_q.join(' / ')}) · sobre ${t.umbral} ${n.sobre_umbral} (ISS ${i.sobre_umbral}) · negro ${n.negro} · grano ${n.grano_p90} (ISS ${i.grano_p90}; NJ ${r.nosIzq.grano_p90} / ${r.issIzq.grano_p90}) · blanco ${n.blanco_luz} (ISS ${i.blanco_luz}) · núcleo ×${n.nucleo_p99} (ISS ×${i.nucleo_p99}) · R/B por franja ${n.franjas.map((f) => f[3]).join(' / ')} (ISS ${i.franjas.map((f) => f[3]).join(' / ')})`);
    if (Math.abs(n.media - i.media) > t.media) mal(`${nom}: media ${n.media} frente a ${i.media} de la ISS en el mismo encuadre`);
    if (Math.max(...dq) > t.q) mal(`${nom}: cuantiles de la ciudad ${n.ciudad_q.join('/')} frente a ${i.ciudad_q.join('/')} (Δ ${Math.max(...dq).toFixed(2)} > ${t.q})`);
    if (Math.abs(n.sobre_umbral - i.sobre_umbral) > t.sobre) mal(`${nom}: encendido (> ${t.umbral}) ${n.sobre_umbral} frente a ${i.sobre_umbral} de la ISS`);
    if (n.negro > 0.03) mal(`${nom}: negro ${n.negro} (la ISS no tiene negro bajo la ciudad: piso del aire)`);
    if (n.grano_p90 > i.grano_p90 + t.grano) mal(`${nom}: grano ${n.grano_p90} (punteado; ISS ${i.grano_p90})`);
    if (r.nosIzq.grano_p90 > r.issIzq.grano_p90 + t.grano) mal(`${nom}: grano de Nueva Jersey ${r.nosIzq.grano_p90} (racimos de focos; ISS ${r.issIzq.grano_p90})`);
    if (!(n.nucleo_p99 >= t.nucleo[0] && n.nucleo_p99 <= t.nucleo[1])) mal(`${nom}: núcleo p99 ×${n.nucleo_p99} fuera de ×${t.nucleo.join('–')} (ISS ×${i.nucleo_p99})`);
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
  // Cantidad de luz (23-11): contra ISS064-E-16772 (2020) en el MISMO encuadre, no por «lo encendido» del cuadro entero.
  // Antes (luz expuesta con ganancia 1,8 y velo negro), en el navegador: ciudad 0,18/0,26/0,40/0,55/0,65/0,77, negro 19 %,
  // sobre 0,36 el 19 %; ISS 0,17/0,24/0,34/0,45/0,53/0,68, negro 0, 13 %. Después: 0,18/0,23/0,33/0,46/0,56/0,71, 0, 13 %.
  comoLaIss('luces', mismoEncuadre(rNY, 'iss064-e-16772-nueva-york-2020.jpg', 0.36), {umbral: 0.36, media: 0.05, q: 0.08, sobre: 0.06, grano: 0.15, nucleo: [2.4, 5.5]});
  if (!(m.rb_luz >= 1.06 && m.rb_luz <= 1.78)) mal(`Nueva York: R/B de lo encendido ${m.rb_luz} fuera de la ISS (1,06–1,78)`);
  if (!(m.coherencia_luz <= 0.5)) mal(`Nueva York: coherencia ${m.coherencia_luz} (> 0,5: red de calles continuas, no grano de farolas)`);
  if (!(mm.coherencia_luz <= 0.5)) mal(`Marsella: coherencia ${mm.coherencia_luz} (> 0,5)`);
  // Marsella se enciende (medio cuadro es mar gris). Con la exposición de «luces» calibrada con ISS064 en el mismo encuadre
  // (23-11: ganancia 1,8 → 1,35) da el 2,6 % (con o sin núcleo: 2,6 / 2,5 %); con la de antes, 2,9 %.
  if (mm.luz < 0.02) mal(`Marsella: encendido ${(mm.luz * 100).toFixed(1)} % (< 2 %)`);
  // 8) Núcleo: la energía a 1 km de la ciudad (luz lineal) frente a su mediana, como en las fotos de la ISS de Nueva York
  //    (2013 / 2017 / 2020: p90 ×2,05 / 2,99 / 2,09 y p99 ×3,2 / 5,2 / 3,8). Sin núcleo (solo el Black Marble, saturado):
  //    ×1,79 y ×2,88. Y el núcleo está donde debe: la ventana de 1 km de Midtown (el centro del cuadro) en el 5 % más brillante.
  console.log(`Núcleo NY: p90 ×${m.nucleo_p90} · p99 ×${m.nucleo_p99} de la mediana a 1 km (ISS ×2,05–2,99 · ×3,2–5,2) · ciudad ${m.ciudad_q.join(' / ')} (ISS 2020 0,11 / 0,17 / 0,28 / 0,43 / 0,53 / 0,75)`);
  // (El núcleo frente a la ISS se mide en el mismo encuadre, arriba: el p90/p99 del cuadro entero depende de cuánta ciudad
  // entra.) Que esté en Midtown:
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
  // 9) «Noche dramática»: el sodio de 2013 de ISS035-E-8056, medido en el MISMO encuadre (23-11, encargo noche-luz-iss).
  //    Antes: ciudad 0,23/0,34/0,52/0,69/0,77/0,87 frente a 0,37/0,47/0,60/0,72/0,78/0,88 de la foto (lo encendido del navegador,
  //    «3 % frente al 13 %», era el encuadre); el sodio con el mismo R/B a toda luz (2,1 / 1,8 / 1,7 / 1,6 entre 0,2 y 0,7,
  //    frente a 3,2 / 2,9 / 2,1 / 1,5: la cámara satura el rojo y el verde antes que el azul); grano 1,43 (punteado) frente
  //    a 1,23 y en Nueva Jersey 1,48 (confeti de focos) frente a 1,29; agua y parques a negro (8 %). Respuesta por canal,
  //    patios alumbrados por parcela, luz de manzana en muchas fuentes débiles y el piso del aire bajo el velo.
  const so = med[rSo];
  const rS = mismoEncuadre(rSo, 'iss035-e-8056-nueva-york-2013.jpg', 0.54);
  comoLaIss('noche dramática', rS, {umbral: 0.54, media: 0.05, q: 0.07, sobre: 0.05, grano: 0.08, nucleo: [2.0, 4.5]});
  // La curva de color de la cámara: el sodio de los tonos medios muy saturado y lo más claro blanqueando.
  const encS = rS.nos, rb = (x, k) => x.franjas[k][3];
  if (!(rb(encS, 2) >= 2.6 && rb(encS, 3) >= 2.4)) mal(`noche dramática: sodio de los tonos medios R/B ${rb(encS, 2)} / ${rb(encS, 3)} (ISS035 3,2 / 2,9; antes 1,95 / 1,94)`);
  if (!(rb(encS, 5) >= 1.3 && rb(encS, 5) <= 1.8)) mal(`noche dramática: lo más claro R/B ${rb(encS, 5)} (ISS035 1,5: la cámara blanquea)`);
  if (!(rb(encS, 2) - rb(encS, 5) >= 1)) mal('noche dramática: el sodio no blanquea con la luz (respuesta por canal)');
  // Midtown blanco y chispeante (23-11): la luz de los edificios del núcleo en puntos blancos sueltos que no se tocan
  // (edifPunto). Antes la ciudad tenía de blanco claro (L > 0,45, R/B < 1,3) el 1,4 % y Midtown era un relleno crema; ISS035
  // el 6 %. Y sin placa: la mayor mancha de blanco quemado, como en la foto (fracción del cuadro).
  // 29-11 (encargo noche-blanco): el blanco como el de la foto en cantidad, sitio, color y luz, sin placa. Antes blanco 0,034
  // (0,58 × ISS035), Midtown blanco el 4,5 % de su caja (ISS 51 %), color (213, 202, 173) frente a (192, 194, 168): G/R 0,95 /
  // 1,01; después 0,064 (1,10 ×), 26 %, (203, 199, 170).
  blancoComoIss('noche dramática (tesela)', encS, rS.iss, {ues: blancoEnCaja(rS.e, rS.mpx, CAJA_UES), fidi: blancoEnCaja(rS.e, rS.mpx, CAJA_FIDI)});
  console.log(`noche dramática: placa blanca ${encS.placa} del cuadro (ISS ${rS.iss.placa})`);
  if (!(encS.placa <= Math.max(0.0014, rS.iss.placa))) mal(`noche dramática: placa blanca quemada ${encS.placa} del cuadro (ISS ${rS.iss.placa}: chispas separadas)`);
  if (!(so.coherencia_luz === null || so.coherencia_luz <= 0.6)) mal(`noche dramática: coherencia ${so.coherencia_luz} (> 0,6)`);
  if (!(m.ambar_luz <= 0.3 && m.rb_luz <= 1.4)) mal(`luces: ámbar ${m.ambar_luz} / R/B ${m.rb_luz}: ya no es la mezcla (≤ 0,3 / ≤ 1,4)`);
  if (!(m.franjas[2][3] <= 1.6)) mal(`luces: tonos medios R/B ${m.franjas[2][3]} (> 1,6: ya no es la mezcla de 2020)`);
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
// 10) En el NAVEGADOR (17-11, noche-ambar-nuuk; salvo --sin-navegador): la noche dramática de Nueva York a z10 por el cazador
//     (dist/: `npm run build` antes), sin el pin (su cartela blanca era un tercio de lo encendido: R/B 1,28 con ella). La
//     composición en node daba el sodio (R/B 1,74, ámbar 67 %) y el navegador crema: la luz urbana al 85 % dejaba asomar la
//     luna por su velo y la curva de la película, por canal, comprimía el rojo del sodio claro. Antes (2fd575ab7): R/B 1,50 y
//     ámbar 34 %; después 1,59 / 53 % (ISS035-E-8056: 1,78 / 65 %; el 13,5 % más claro, como lo encendido de la foto: 1,67 /
//     70 % frente a 1,78 / 65 %).
if (!process.argv.includes('--sin-navegador')) {
  const dir = join(tmp, 'f'); // el cazador une --fotogramas a la raíz: relativa
  const r = spawnSync('node', [join(RAIZ, 'scripts/qa/cazar.mjs'), '--global', '--sin-hojas', '--informe=.tmp/prueba-luz-urbana/qa',
    '--fotogramas=.tmp/prueba-luz-urbana/f'], {cwd: RAIZ, encoding: 'utf8', timeout: 1200000,
    env: {...process.env, EE_GLOBAL_ZOOMS: '10,12', EE_GLOBAL_T: '1,4', EE_GLOBAL_ESTILOS: 'noche-dramatica', EE_GLOBAL_SITIOS: 'nueva-york', EE_GLOBAL_SIN_PIN: '1'}});
  const f = join(dir, 'global-nueva-york-noche-dramatica-t1.jpg'), f12 = join(dir, 'global-nueva-york-noche-dramatica-t4.jpg');
  // A z12 tampoco hay placa (23-11): antes, una banda blanca saturada en Manhattan (0,066 del cuadro).
  try {
    const m12 = JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/medir_noche.py'), f12, '--json', '--mpx=14.5'], {encoding: 'utf8'}))[f12];
    console.log(`Navegador, noche dramática NY z12: placa blanca ${m12.placa} del cuadro (antes 0,066)`);
    // ≤ 0,0014 (29-11, encargo noche-blanco: el de ISS035 en el mismo encuadre; antes 0,001; con las chispas y su mancha sin
    // tope en la tesela z12, que esta vista amplía ×2, la retícula de Midtown se unía en una placa de 0,018–0,02; ahora 0,0011).
    if (!(m12.placa <= 0.0014)) mal(`noche dramática a z12: banda blanca quemada (placa ${m12.placa} > 0,0014)`);
  } catch { mal('el cazador no dio el fotograma de la noche dramática a z12'); }
  let m = null;
  try { m = JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/medir_noche.py'), f, '--json', '--mpx=58'], {encoding: 'utf8'}))[f]; } catch { /* sin fotograma */ }
  if (!m) mal(`el cazador no dio el fotograma de la noche dramática:\n${(r.stdout ?? '') + (r.stderr ?? '')}`.slice(0, 1500));
  else {
    // Por franjas de luminancia (23-11): «lo encendido» (> 3 × la mediana) depende del encuadre y en este cuadro, casi todo
    // ciudad, ya no hay nada por encima (la ciudad entera está encendida, como en la foto en el mismo suelo). El sodio de
    // los tonos medios y el blanqueo de lo más claro sí se miden igual en cualquier encuadre: antes R/B 1,87 / 1,80 / 1,59
    // (0,2–0,35 / 0,35–0,5 / > 0,7); después 3,16 / 2,92 / 1,56; ISS035-E-8056 3,2 / 2,9 / 1,5.
    const rb = m.franjas.map((f) => f[3]);
    console.log(`Navegador, noche dramática NY z10: R/B por franja ${rb.join(' / ')} · media ${m.media} · negro ${m.negro} · grano ${m.grano_p90} (antes 1,87 / 1,80 / 1,59 en las franjas 0,2–0,35 / 0,35–0,5 / > 0,7; ISS035 3,2 / 2,9 / 1,5)`);
    if (!(rb[2] >= 2.6 && rb[3] >= 2.3)) mal(`noche dramática en el navegador: el sodio de los tonos medios sale crema (R/B ${rb[2]} / ${rb[3]})`);
    if (!(rb[5] >= 1.3 && rb[5] <= 1.8)) mal(`noche dramática en el navegador: lo más claro R/B ${rb[5]} (la cámara blanquea a ~1,5)`);
    if (!(m.negro <= 0.03)) mal(`noche dramática en el navegador: negro ${m.negro} (el piso del aire no llega)`);
    if (!(m.media >= 0.25 && m.media <= 0.42)) mal(`noche dramática en el navegador: media ${m.media}`);
    // Nitidez de la trama, blanco y puntos (23-11): antes detalle fino de la ciudad 7,5, blanco 0,9 % y el anillo a 1 px de
    // los puntos blancos al 0,63 del pico (discos); después 14,9 / 2,9 % / 0,40. ISS035 en el mismo encuadre: 12,1 / 6 %.
    console.log(`Navegador, noche dramática NY z10: detalle fino de la ciudad ${m.fino_ciudad} · blanco ${m.blanco_luz} · anillo de los puntos ${m.punto_r1} (antes 7,5 / 0,009 / 0,63)`);
    if (!(m.fino_ciudad >= 11)) mal(`noche dramática en el navegador: trama blanda (detalle fino ${m.fino_ciudad} < 11; ISS035 12,1)`);
    if (!(m.blanco_luz >= 0.02)) mal(`noche dramática en el navegador: blanco ${m.blanco_luz} (< 2 %: Midtown crema)`);
    // Sin placa blanca (23-11): antes de separar los puntos, 0,016 en planta y 0,066 a z12; ISS035 0,0014.
    console.log(`Navegador, noche dramática NY z10: placa blanca ${m.placa} del cuadro (ISS035 0,0014)`);
    if (!(m.placa <= 0.0014)) mal(`noche dramática en el navegador: placa blanca quemada ${m.placa} del cuadro (> 0,0014)`);
    if (!(m.punto_r1 === null || m.punto_r1 <= 0.55)) mal(`noche dramática en el navegador: los focos blancos son discos (anillo ${m.punto_r1})`);
  }
}
// 11) El blanco en el navegador frente a ISS035 en el MISMO encuadre (29-11, encargo noche-blanco): fotograma EN PLANTA
//     (EE_GLOBAL_INCL=0, el de la georreferencia de encuadre_iss.py) de la noche dramática de Nueva York a z10 sin el pin. Antes
//     (3e01cbc6a): blanco 0,026 (0,45 × ISS 0,058), Midtown 0,014 de su caja (ISS 0,51), color (207, 195, 168); con chispas y
//     su mancha 0,054 (0,93 ×), 0,30, (201, 195, 166), luz de lo blanco en Midtown 0,87 (ISS 0,80); placa 0,0003 (ISS 0,0015).
if (!process.argv.includes('--sin-navegador')) {
  const d = '.tmp/prueba-luz-urbana/planta';
  spawnSync('node', [join(RAIZ, 'scripts/qa/cazar.mjs'), '--global', '--sin-hojas', `--informe=${d}/qa`, `--fotogramas=${d}`], {cwd: RAIZ, encoding: 'utf8', timeout: 1200000,
    env: {...process.env, EE_GLOBAL_ZOOMS: '10', EE_GLOBAL_T: '1', EE_GLOBAL_ESTILOS: 'noche-dramatica', EE_GLOBAL_SITIOS: 'nueva-york', EE_GLOBAL_SIN_PIN: '1', EE_GLOBAL_INCL: '0'}});
  const f = join(RAIZ, d, 'global-nueva-york-noche-dramatica-t1.jpg');
  try {
    const e = JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/encuadre_iss.py'), join(RAIZ, 'referencias/noche/iss035-e-8056-nueva-york-2013.jpg'), f,
      '--centro=-73.985,40.748', '--zoom=11', '--escala=2', `--salida=${join(RAIZ, d, 'encuadre')}`], {encoding: 'utf8'}));
    const mpx = (e.mpx * (e.recorte[2] - e.recorte[0])) / 960;
    const caja = cajaMidtown(e);
    const r = JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/medir_noche.py'), e.iss, e.nuestro, '--json', `--mpx=${mpx}`, `--caja=${caja.join(',')}`], {encoding: 'utf8'}));
    const [i, n] = [r[e.iss], r[e.nuestro]];
    blancoComoIss('navegador, noche dramática NY z10 en planta', n, i, {ues: blancoEnCaja(e, mpx, CAJA_UES), fidi: blancoEnCaja(e, mpx, CAJA_FIDI)});
    if (!(n.placa <= Math.max(0.0014, i.placa))) mal(`navegador, noche dramática en planta: placa ${n.placa} (ISS ${i.placa})`);
  } catch (err) { mal(`sin el fotograma en planta de la noche dramática: ${String(err).slice(0, 300)}`); }
}
console.log(fallos ? `${fallos} FALLOS` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
