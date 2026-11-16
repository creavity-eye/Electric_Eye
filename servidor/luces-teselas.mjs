// Luz urbana de noche a escala de región (z9–z12, estilos luces y noche-dramatica; encargo 16-11 «noche más encendida»).
//
// A z10 las fotos de la ISS de Nueva York tienen encendido el 9–17 % del cuadro (referencias/noche/FUENTES.md): no son las
// autopistas, es la trama de calles de barrio, más fina que el píxel, que se ve como un brillo continuo con manzanas,
// parques y agua oscuros. La tesela de OpenMapTiles a z10 no trae esas calles (las menores llegan a z12), así que las
// líneas de la propia tesela solo encendían el 1–2 %. Aquí la luz sale del dato a su escala:
//  1. las calles de un nivel más fino (z+2: a z10, las de z12, con las menores y de servicio), cada una con la anchura
//     del pasillo que alumbran sus farolas y el brillo de su clase, ACUMULADAS por área: el valor de un píxel es la
//     fracción de su suelo que está alumbrada (una calle de 15 m en un píxel de 58 m le da 0,26), así que la luz conserva
//     la cantidad aunque la calle sea más fina que el píxel;
//  2. modulada por el Black Marble (NASA VIIRS 2016, ~500 m): cuánta luz emite de verdad cada medio kilómetro. Sin él las
//     carreteras rurales (que OSM trae y que de noche están a oscuras) se encendían igual que Manhattan. El Black Marble
//     NO se pinta (encima era una niebla parda, 15-11): solo dice qué calles están encendidas y cuánto.
//  3. y bajo la luz, donde el Black Marble dice ciudad, un velo negro: la exposición de una cámara que fotografía las luces
//     (VELO_CIUDAD); en el campo y la selva la luna sigue enseñando el relieve.
// Lo que no tiene calles (selva, mar, parques, campo) queda a oscuras: es la realidad medida (Black Marble del Congo 0,044).
//
// Salida: PNG RGBA de 512 px con el color de la luz de la calle de src/luces-noche.ts y la luz en el alfa.
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {PbfReader as Pbf} from 'pbf';
import {VectorTile} from '@mapbox/vector-tile';
import {pbfDe} from './costa-teselas.mjs';
import {leerPng} from './gebco-teselas.mjs';
import {png} from './cobertura-teselas.mjs';
import {rutaDatosGrandes} from './datos-grandes.mjs';

/** Lado de la tesela servida (px): se declara con tileSize 512 en el estilo, como las vectoriales de OpenMapTiles. */
export const LADO = 512;
/** Niveles de la tesela en que hay luz urbana (por debajo manda el Black Marble; por encima, las calles vectoriales). */
export const LUZ_URBANA_Z = [8, 12];
/** Niveles de más que se leen las calles: a z10, las de z12 (allí llegan las calles menores de OpenMapTiles). */
const MAS_FINO = 2;
/**
 * Por clase de OpenMapTiles: [anchura alumbrada en m, brillo relativo]. Anchura: calzada + aceras que bañan las farolas
 * (una calle de barrio de EE. UU. o Europa, 12–18 m entre fachadas; una avenida, 25–35 m; una autopista con arcenes,
 * 35–45 m). Brillo: el de CLASES_LUZ de src/luces-noche.ts (las arterias son las rayas más blancas en las fotos de la ISS).
 */
export const CLASES = {
  motorway: [40, 0.85], trunk: [32, 0.75], primary: [30, 0.72], secondary: [26, 0.62], tertiary: [20, 0.45],
  minor: [15, 0.3], service: [8, 0.2],
};
/**
 * Ganancia de la exposición: luz = 1 − e^(−GANANCIA · fracción alumbrada · brillo · BM). Ajustada a las fotos de la ISS de
 * Nueva York (referencias/noche/FUENTES.md): con 2,0 el cuadro de z10 tiene > 0,25 en el 33 % y p90 0,41 (ISS: 17–43 % y
 * 0,34–0,59; 2013, Brooklyn y Queens densos, 43 % y 0,59; 2017–2020, más extensas, 17–19 % y 0,34). Con 3,2 era el 51 %.
 */
export const GANANCIA = 2.6;
/** Black Marble: por debajo de BM_SUELO (luminancia sRGB) no hay luz de ciudad; desde BM_LLENO, toda. */
export const BM_SUELO = 0.06;
export const BM_LLENO = 0.42;
const URL_BM = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png';
const BM_Z = 8;
/** Color de la luz (sRGB): el de la calle encendida de src/luces-noche.ts (LUZ_CALLE, R/B 1,40 del Black Marble). */
export const COLOR = [0xF4, 0xD5, 0xAE];

const bmCache = new Map();
/** Tesela del Black Marble (nivel 8 de GIBS, 256 px RGB) en luminancia 0–1, en disco; null si no se puede. */
const blackMarble = async (x, y) => {
  const k = `${x}/${y}`;
  if (bmCache.has(k)) return bmCache.get(k);
  const p = (async () => {
    const f = join(rutaDatosGrandes('luces-bm'), 'luces-bm', String(x), `${y}.png`);
    let b = existsSync(f) ? readFileSync(f) : null;
    if (!b && process.env.EE_HIPERREAL_SIN_RED !== '1') {
      for (const espera of [0, 1000, 3000]) {
        if (espera) await new Promise((ok) => setTimeout(ok, espera));
        try {
          const r = await fetch(URL_BM.replace('{z}', BM_Z).replace('{x}', x).replace('{y}', y), {signal: AbortSignal.timeout(20000)});
          if (!r.ok) continue;
          b = Buffer.from(await r.arrayBuffer());
          mkdirSync(dirname(f), {recursive: true});
          writeFileSync(`${f}.tmp`, b);
          renameSync(`${f}.tmp`, f);
          break;
        } catch { /* reintento */ }
      }
    }
    const im = b ? leerPng(b) : null;
    if (!im) return null;
    const L = new Float32Array(im.w * im.h);
    for (let i = 0; i < L.length; i++) {
      const o = i * 3;
      L[i] = (0.2126 * im.rgb[o] + 0.7152 * im.rgb[o + 1] + 0.0722 * im.rgb[o + 2]) / 255;
    }
    return {w: im.w, h: im.h, L};
  })();
  bmCache.set(k, p);
  const v = await p;
  if (!v) bmCache.delete(k);
  return v;
};

/** Factor del Black Marble (0–1) en cada píxel de la tesela z/x/y de LADO px (bilineal, centro del píxel). */
export const moduladorBM = async (z, x, y) => {
  const d = z - BM_Z;
  const out = new Float32Array(LADO * LADO);
  if (d < 0) return out.fill(1);
  const k = 2 ** d, bx = Math.floor(x / k), by = Math.floor(y / k);
  const bm = await blackMarble(bx, by);
  if (!bm) return null;
  const ox = ((x % k) / k) * bm.w, oy = ((y % k) / k) * bm.h, esc = bm.w / k / LADO;
  for (let j = 0; j < LADO; j++) {
    const fy = Math.min(bm.h - 1.001, Math.max(0, oy + (j + 0.5) * esc - 0.5));
    const y0 = Math.floor(fy), ty = fy - y0;
    for (let i = 0; i < LADO; i++) {
      const fx = Math.min(bm.w - 1.001, Math.max(0, ox + (i + 0.5) * esc - 0.5));
      const x0 = Math.floor(fx), tx = fx - x0;
      const a = bm.L[y0 * bm.w + x0], b = bm.L[y0 * bm.w + x0 + 1], c = bm.L[(y0 + 1) * bm.w + x0], e = bm.L[(y0 + 1) * bm.w + x0 + 1];
      const v = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + e * tx) * ty;
      const s = Math.min(1, Math.max(0, (v - BM_SUELO) / (BM_LLENO - BM_SUELO)));
      out[j * LADO + i] = s * s * (3 - 2 * s);
    }
  }
  return out;
};

/** Recorte de Liang–Barsky del tramo (x0,y0)–(x1,y1) al cuadrado [0, e]²; null si queda fuera. */
export const recortar = (x0, y0, x1, y1, e) => {
  let t0 = 0, t1 = 1;
  const dx = x1 - x0, dy = y1 - y0;
  for (const [p, q] of [[-dx, x0], [dx, e - x0], [-dy, y0], [dy, e - y0]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [x0 + t0 * dx, y0 + t0 * dy, x0 + t1 * dx, y0 + t1 * dy];
};

/** Metros por píxel de la tesela z (LADO px) en la latitud de su centro. */
const metrosPx = (z, y) => {
  const n = 2 ** z, lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n)));
  return (40075016.686 * Math.cos(lat)) / (n * LADO);
};

/**
 * Fracción alumbrada × brillo, acumulada por área (Float32Array LADO²). Cada tramo de calle reparte su área alumbrada
 * (largo × ancho) en los píxeles que cruza, en pasos de ¼ px con huella bilineal: la cantidad de luz no depende de que la
 * calle sea más fina que el píxel ni del nivel de la tesela.
 */
export const fraccionAlumbrada = async (z, x, y) => {
  const zf = Math.min(14, z + MAS_FINO), k = 2 ** (zf - z);
  const acc = new Float32Array(LADO * LADO);
  const mpx = metrosPx(z, y);
  const hijas = [];
  for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) hijas.push([i, j]);
  const bufs = await Promise.all(hijas.map(([i, j]) => pbfDe(zf, x * k + i, y * k + j)));
  if (bufs.some((b) => b === null)) return null;
  const pon = (px, py, w) => {
    const fx = px - 0.5, fy = py - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    for (const [xx, yy, ww] of [[x0, y0, (1 - tx) * (1 - ty)], [x0 + 1, y0, tx * (1 - ty)], [x0, y0 + 1, (1 - tx) * ty], [x0 + 1, y0 + 1, tx * ty]]) {
      if (xx >= 0 && yy >= 0 && xx < LADO && yy < LADO) acc[yy * LADO + xx] += w * ww;
    }
  };
  hijas.forEach(([i, j], n) => {
    const b = bufs[n];
    if (!b?.length) return;
    const capa = new VectorTile(new Pbf(b)).layers.transportation;
    if (!capa) return;
    const esc = LADO / k / capa.extent;
    for (let f = 0; f < capa.length; f++) {
      const rasgo = capa.feature(f);
      if (rasgo.type !== 2) continue;
      const p = rasgo.properties;
      const clase = CLASES[p.class];
      if (!clase || p.brunnel === 'tunnel') continue;
      // Ancho en px de la tesela de salida; el brillo por área se reparte a lo largo de la línea.
      const anchoPx = clase[0] / mpx, brillo = clase[1];
      for (const linea of rasgo.loadGeometry()) {
        for (let s = 1; s < linea.length; s++) {
          // Recorte a la tesela hija (sin su margen): el margen lo trae también la vecina y la calle contaría dos veces
          // (rayas claras en las juntas de las teselas hijas).
          const tramo = recortar(linea[s - 1].x, linea[s - 1].y, linea[s].x, linea[s].y, capa.extent);
          if (!tramo) continue;
          const ax = (i * capa.extent + tramo[0]) * esc, ay = (j * capa.extent + tramo[1]) * esc;
          const bx = (i * capa.extent + tramo[2]) * esc, by = (j * capa.extent + tramo[3]) * esc;
          const largo = Math.hypot(bx - ax, by - ay);
          if (!largo) continue;
          const pasos = Math.max(1, Math.ceil(largo * 4));
          const w = (largo / pasos) * anchoPx * brillo;
          for (let q = 0; q < pasos; q++) {
            const t = (q + 0.5) / pasos;
            pon(ax + (bx - ax) * t, ay + (by - ay) * t, w);
          }
        }
      }
    }
  });
  return acc;
};

/** Desenfoque de caja separable de radio r (px): la luz que las farolas echan alrededor (aire, fachadas). */
const caja = (a, r) => {
  if (r < 1) return a;
  const t = new Float32Array(a.length), o = new Float32Array(a.length), n = 2 * r + 1;
  for (let y = 0; y < LADO; y++) {
    let s = 0;
    for (let x = -r; x <= r; x++) s += a[y * LADO + Math.min(LADO - 1, Math.max(0, x))];
    for (let x = 0; x < LADO; x++) {
      t[y * LADO + x] = s / n;
      s += a[y * LADO + Math.min(LADO - 1, x + r + 1)] - a[y * LADO + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < LADO; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += t[Math.min(LADO - 1, Math.max(0, y)) * LADO + x];
    for (let y = 0; y < LADO; y++) {
      o[y * LADO + x] = s / n;
      s += t[Math.min(LADO - 1, y + r + 1) * LADO + x] - t[Math.max(0, y - r) * LADO + x];
    }
  }
  return o;
};

/** Luz urbana 0–1 por píxel y factor del Black Marble (antes de pasar a PNG): calles a su escala × Black Marble, con halo. */
const componentes = async (z, x, y) => {
  const [acc, bm] = await Promise.all([fraccionAlumbrada(z, x, y), moduladorBM(z, x, y)]);
  if (!acc) return null;
  // Halo: el 25 % de la luz se dispersa en ~150 m alrededor (aire húmedo, fachadas): las fotos de la ISS no tienen
  // calles de borde de cuchillo a esta escala. El resto se queda en su píxel.
  const r = Math.max(1, Math.round(150 / metrosPx(z, y)));
  const halo = caja(caja(acc, r), r);
  const L = new Float32Array(LADO * LADO);
  for (let i = 0; i < L.length; i++) {
    const e = (0.75 * acc[i] + 0.25 * halo[i]) * (bm ? bm[i] : 0.6);
    L[i] = 1 - Math.exp(-GANANCIA * e);
  }
  return {L, bm};
};
export const luzUrbana = async (z, x, y) => (await componentes(z, x, y))?.L ?? null;

/**
 * Exposición de la cámara sobre la ciudad: una foto de la ISS de una ciudad se expone para sus luces y el suelo sin luz sale
 * casi negro (Nueva York 2013–2020: p10 0,02–0,06), mientras que la luna llena enseña el relieve del campo (ISS023: 0,12).
 * Con la luna del estilo (foto del suelo a 0,42 de ganancia) el hormigón de Nueva York sin luces quedaba a ~0,2 y el cuadro
 * de z10 era un gris medio (mediana 0,26 frente a 0,12–0,18). Donde el Black Marble dice ciudad, la tesela lleva un velo
 * negro de hasta VELO_CIUDAD bajo la luz (la cámara cierra); en el campo y la selva (Black Marble ≈ 0) no hay velo.
 */
export const VELO_CIUDAD = 0.75;
const pendientes = new Map();
/** PNG de la luz urbana de la tesela z/x/y (caché en disco); null fuera de LUZ_URBANA_Z o sin datos. */
export const teselaLuzUrbana = async (z, x, y) => {
  if (z < LUZ_URBANA_Z[0] || z > LUZ_URBANA_Z[1]) return null;
  // La caché lleva los parámetros: si cambia la calibración, no se sirve luz vieja.
  const f = join(rutaDatosGrandes('luces-urbanas'), 'luces-urbanas', `v3-${GANANCIA}-${BM_SUELO}-${BM_LLENO}-${VELO_CIUDAD}`, String(z), String(x), `${y}.png`);
  if (existsSync(f)) return readFileSync(f);
  const k = `${z}/${x}/${y}`;
  if (pendientes.has(k)) return pendientes.get(k);
  const p = (async () => {
    const c = await componentes(z, x, y);
    if (!c) return null;
    const {L, bm} = c;
    const rgba = new Uint8ClampedArray(LADO * LADO * 4);
    for (let i = 0; i < L.length; i++) {
      // Sobre el suelo: suelo·(1 − velo)·(1 − luz) + color·luz, como UNA capa «encima» de alfa A y color color·luz/A.
      const v = VELO_CIUDAD * (bm ? bm[i] : 0), A = 1 - (1 - v) * (1 - L[i]);
      const k = A > 1e-4 ? L[i] / A : 0;
      rgba[i * 4] = COLOR[0] * k; rgba[i * 4 + 1] = COLOR[1] * k; rgba[i * 4 + 2] = COLOR[2] * k;
      rgba[i * 4 + 3] = Math.round(255 * A);
    }
    const b = png(rgba, LADO, LADO);
    mkdirSync(dirname(f), {recursive: true});
    writeFileSync(`${f}.tmp`, b);
    renameSync(`${f}.tmp`, f);
    return b;
  })().finally(() => pendientes.delete(k));
  pendientes.set(k, p);
  return p;
};
