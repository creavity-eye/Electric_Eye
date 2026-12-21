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
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {PbfReader as Pbf} from 'pbf';
import {VectorTile} from '@mapbox/vector-tile';
import {pbfDe, rellenar} from './costa-teselas.mjs';
import {leerPng} from './gebco-teselas.mjs';
import {png} from './cobertura-teselas.mjs';
import {rutaDatosGrandes} from './datos-grandes.mjs';
import {densidadVolumen, densidadVolumenNres, hayVolumen, hayVolumenNres} from './volumen-ghsl.mjs';

/** Lado de la tesela servida (px): se declara con tileSize 512 en el estilo, como las vectoriales de OpenMapTiles. */
export const LADO = 512;
/** Niveles de la tesela en que hay luz urbana (por debajo manda el Black Marble; por encima, las calles vectoriales). */
export const LUZ_URBANA_Z = [8, 12];
/** Niveles de más que se leen las calles: a z10, las de z12 (allí llegan las calles menores de OpenMapTiles). */
const MAS_FINO = 2;
/**
 * Por clase de OpenMapTiles: [anchura alumbrada en m, brillo relativo por área]. Anchura: calzada + aceras que bañan las
 * farolas (una calle de barrio de EE. UU. o Europa, 12–18 m entre fachadas; una avenida, 25–35 m; una autopista con arcenes,
 * 35–45 m). Brillo por ÁREA casi igual en todas (17-11): en las fotos de la ISS las autopistas no son más brillantes por
 * metro cuadrado que las calles con comercios; con las arterias al doble que las calles de barrio, lo encendido del cuadro
 * real de Nueva York era la red de autopistas (coherencia 0,64) y Manhattan quedaba apagado.
 */
export const CLASES = {
  motorway: [40, 0.35], trunk: [32, 0.35], primary: [30, 0.39], secondary: [26, 0.35], tertiary: [20, 0.59],
  minor: [15, 0.42], service: [8, 0.28],
};
/**
 * Ganancia de la exposición: luz = 1 − e^(−GANANCIA · energía de las fuentes × BM), tras la mancha de cámara. Ajustada al
 * cuadro de Nueva York a z10 y z11 contra las fotos de la ISS (referencias/noche/FUENTES.md; media 0,14–0,25): con 1,3 la
 * media del cuadro es 0,16–0,17 y la coherencia de lo encendido 0,37–0,40 (ISS 0,39–0,49).
 */
export const GANANCIA = 1.35;
/** Curva de la cámara en S: luz = 1 − e^(−(ganancia · energía)^CURVA) (pie oscuro, hombro hasta el blanco). */
export const CURVA = 1.3;
/** Luz de los edificios del núcleo por unidad de exceso de volumen y de densidad de calles (moduladorVolumen). */
export const EDIF = 4;
/** Black Marble: por debajo de BM_SUELO (luminancia sRGB) no hay luz de ciudad; desde BM_LLENO, toda. */
export const BM_SUELO = 0.06;
export const BM_LLENO = 0.42;
/** Intensidad: el centro de la ciudad (Black Marble ≥ BM_PICO) emite más que el extrarradio (BM_FONDO de él en el umbral). */
export const BM_PICO = 0.9;
export const BM_FONDO = 0.4;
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

/**
 * Factor del Black Marble (0–1) en cada píxel de la tesela z/x/y de LADO px (bilineal, centro del píxel), con un margen de
 * M px alrededor (lienzo de LADO + 2M; el margen lee el borde de la misma tesela del Black Marble, que es suave).
 */
export const moduladorBM = async (z, x, y, M = 0) => {
  const d = z - BM_Z, S = LADO + 2 * M;
  const out = new Float32Array(S * S);
  if (d < 0) return out.fill(1);
  const k = 2 ** d, bx = Math.floor(x / k), by = Math.floor(y / k);
  const bm = await blackMarble(bx, by);
  if (!bm) return null;
  const ox = ((x % k) / k) * bm.w, oy = ((y % k) / k) * bm.h, esc = bm.w / k / LADO;
  for (let j = 0; j < S; j++) {
    const fy = Math.min(bm.h - 1.001, Math.max(0, oy + (j - M + 0.5) * esc - 0.5));
    const y0 = Math.floor(fy), ty = fy - y0;
    for (let i = 0; i < S; i++) {
      const fx = Math.min(bm.w - 1.001, Math.max(0, ox + (i - M + 0.5) * esc - 0.5));
      const x0 = Math.floor(fx), tx = fx - x0;
      const a = bm.L[y0 * bm.w + x0], b = bm.L[y0 * bm.w + x0 + 1], c = bm.L[(y0 + 1) * bm.w + x0], e = bm.L[(y0 + 1) * bm.w + x0 + 1];
      const v = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + e * tx) * ty;
      const s = Math.min(1, Math.max(0, (v - BM_SUELO) / (BM_LLENO - BM_SUELO)));
      out[j * S + i] = s * s * (3 - 2 * s) * (BM_FONDO + (1 - BM_FONDO) * Math.min(1, v / BM_PICO));
    }
  }
  return out;
};

/*
 * Núcleo de la ciudad (17-11, «falta el núcleo brillante de Manhattan»). El Black Marble satura en toda el área de Nueva York
 * (Midtown, Queens, Newark y Long Island dan 255; también VIIRS_Night_Lights y CityLights 2012 de GIBS, y la radiancia
 * diaria de GIBS topa en 38 nW/cm²·sr): dice dónde hay ciudad pero no cuánta luz hay en su centro. El volumen construido de
 * GHSL (GHS-BUILT-V 2020, servidor/volumen-ghsl.mjs) sí lo distingue: medido en las celdas donde el Black Marble está en su
 * techo (≥ 0,99) de 6 ciudades (Nueva York, Marsella, París, Madrid, Bogotá, Wichita; 21 567 celdas), su densidad tiene
 * mediana 2,6 M m³/km² y p95 6,3 (Midtown 13,7; el Brooklyn de casas 5,8–6,8; Long Island 2,1). Lo que pasa de VOL_NUCLEO
 * (el 5 % más denso de la ciudad saturada) es núcleo: oficinas, comercio, vestíbulos y letreros que llenan las manzanas
 * de luz blanca (en ISS064-E-16772 Midtown es una mancha blanca y el resto, calles sobre manzanas oscuras).
 */
export const VOL_NUCLEO = 6.3e6;
export const VOL_MAX = 3;
/** Tope de la densidad de volumen no residencial (M m³/km²) que lee moduladorVolumen con dato 'nres'. */
export const NRES_MAX = 20;
/** Dispersión (log-normal) de la luz de edificios entre celdas de ~29 m: unas manzanas más encendidas que otras. */
export const EDIF_SIGMA = 0.8;
/** Parte de la luz de edificios en las fachadas de las calles (el resto, repartida por la manzana): la trama se sigue leyendo. */
export const EDIF_CALLE = 0.7;
/** Separación mínima (px de imagen) entre los puntos blancos de los edificios (edifPunto). */
export const PUNTO_SEP = 2;
/**
 * Exceso de núcleo (V / VOL_NUCLEO − 1, de 0 a VOL_MAX) en cada píxel de la tesela z/x/y con margen M; null sin GHSL.
 * Con dato 'nres' (21-12, encargo midtown-chispas): la densidad de volumen NO residencial en M m³/km² (de 0 a NRES_MAX).
 */
export const moduladorVolumen = (z, x, y, M = 0, dato = 'total') => {
  const nres = dato === 'nres';
  if (!(nres ? hayVolumenNres() : hayVolumen())) return null;
  const S = LADO + 2 * M, n = 2 ** z * LADO, out = new Float32Array(S * S);
  // La densidad varía a 1 km: se calcula en una rejilla de 8 px y se interpola (a z12 una celda de GHSL son ~60 px).
  const P = 8, G = Math.ceil(S / P) + 2, g = new Float32Array(G * G);
  for (let j = 0; j < G; j++) {
    const Y = y * LADO - M + (j - 0.5) * P, lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * Y) / n))) * 180 / Math.PI;
    for (let i = 0; i < G; i++) {
      const lon = ((x * LADO - M + (i - 0.5) * P) / n) * 360 - 180;
      g[j * G + i] = nres ? Math.min(NRES_MAX, densidadVolumenNres(lon, lat) / 1e6) : Math.min(VOL_MAX, Math.max(0, densidadVolumen(lon, lat) / VOL_NUCLEO - 1));
    }
  }
  for (let j = 0; j < S; j++) {
    const fy = (j + 0.5) / P + 0.5, j0 = Math.floor(fy), ty = fy - j0;
    for (let i = 0; i < S; i++) {
      const fx = (i + 0.5) / P + 0.5, i0 = Math.floor(fx), tx = fx - i0;
      out[j * S + i] = (g[j0 * G + i0] * (1 - tx) + g[j0 * G + i0 + 1] * tx) * (1 - ty) + (g[(j0 + 1) * G + i0] * (1 - tx) + g[(j0 + 1) * G + i0 + 1] * tx) * ty;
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

/** Clases de las arterias (autopistas y vías principales): su brillo por área se escala con `arterias` de la variante. */
export const ARTERIAS = ['motorway', 'trunk', 'primary'];
/** Usos del suelo de OpenMapTiles alumbrados con focos (aparcamientos, naves, playas de vías, centros comerciales). */
export const USOS_FOCOS = ['commercial', 'retail', 'industrial', 'railway'];
/** Calles y usos de la tesela z+2 (buffers de pbf), en caché corta: la luz y la prueba los piden a la vez. */
const hijasDe = async (z, x, y, conVecinas = false) => {
  const zf = Math.min(14, z + MAS_FINO), k = 2 ** (zf - z);
  const hijas = [], a = conVecinas ? -1 : 0, b = conVecinas ? k : k - 1;
  for (let j = a; j <= b; j++) for (let i = a; i <= b; i++) hijas.push([i, j]);
  const bufs = await Promise.all(hijas.map(([i, j]) => pbfDe(zf, x * k + i, y * k + j)));
  if (bufs.some((b) => b === null)) return null;
  return {k, hijas, bufs};
};

/**
 * Fracción alumbrada × brillo, acumulada por área (Float32Array LADO²). Cada tramo de calle reparte su área alumbrada
 * (largo × ancho) en los píxeles que cruza, en pasos de ¼ px con huella bilineal: la cantidad de luz no depende de que la
 * calle sea más fina que el píxel ni del nivel de la tesela.
 */
export const fraccionAlumbrada = async (z, x, y) => (await callesYUsos(z, x, y))?.acc ?? null;
/** Tamaño en px de la tesela de salida de una tesela hija (z+2): el margen máximo que leen las vecinas. */
const PX_HIJA = LADO / 2 ** MAS_FINO;

/**
 * {acc: fracción alumbrada × brillo, focos: 1 donde el uso del suelo es de focos (USOS_FOCOS), agua: 1 en el agua de OSM},
 * en un lienzo de LADO + 2M px (margen M ≤ PX_HIJA leído de las teselas hijas vecinas: los desenfoques de después no
 * tienen costura en el borde de la tesela); null sin datos.
 */
export const callesYUsos = async (z, x, y, M = 0, arterias = 1, usosFocos = USOS_FOCOS, aeroFocos = []) => {
  const h = await hijasDe(z, x, y, M > 0);
  if (!h) return null;
  const {k, hijas, bufs} = h, S = LADO + 2 * M;
  const acc = new Float32Array(S * S), focos = new Uint8Array(S * S), agua = new Uint8Array(S * S);
  const mpx = metrosPx(z, y);
  const pon = (px, py, w) => {
    const fx = px - 0.5, fy = py - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    for (const [xx, yy, ww] of [[x0, y0, (1 - tx) * (1 - ty)], [x0 + 1, y0, tx * (1 - ty)], [x0, y0 + 1, (1 - tx) * ty], [x0 + 1, y0 + 1, tx * ty]]) {
      if (xx >= 0 && yy >= 0 && xx < S && yy < S) acc[yy * S + xx] += w * ww;
    }
  };
  hijas.forEach(([i, j], n) => {
    const b = bufs[n];
    if (!b?.length) return;
    const capas = new VectorTile(new Pbf(b)).layers;
    // Agua de OSM (mar, ríos, lagos): ni focos ni casas en ella (los muelles y puentes llevan sus calles).
    const aguas = capas.water;
    if (aguas) {
      const esc = LADO / k / aguas.extent;
      for (let f = 0; f < aguas.length; f++) {
        const rasgo = aguas.feature(f);
        if (rasgo.type !== 3 || rasgo.properties.brunnel === 'tunnel') continue;
        rellenar(agua, rasgo.loadGeometry().map((r) => r.map((p) => [(i * aguas.extent + p.x) * esc + M, (j * aguas.extent + p.y) * esc + M])), 1, S, S);
      }
    }
    const usos = capas.landuse;
    if (usos) {
      const esc = LADO / k / usos.extent;
      for (let f = 0; f < usos.length; f++) {
        const rasgo = usos.feature(f);
        if (rasgo.type !== 3 || !usosFocos.includes(rasgo.properties.class)) continue;
        // El polígono de la hija se recorta a su cuadro (el margen lo pinta la vecina con el mismo valor: rellenar es idempotente).
        const anillos = rasgo.loadGeometry().map((r) => r.map((p) => [(i * usos.extent + p.x) * esc + M, (j * usos.extent + p.y) * esc + M]));
        rellenar(focos, anillos, 1, S, S);
      }
    }
    // Plataformas de aeropuerto (aeroway: apron): torres de focos de halogenuro sobre el estacionamiento de los aviones.
    const aero = aeroFocos.length ? capas.aeroway : null;
    if (aero) {
      const esc = LADO / k / aero.extent;
      for (let f = 0; f < aero.length; f++) {
        const rasgo = aero.feature(f);
        if (rasgo.type !== 3 || !aeroFocos.includes(rasgo.properties.class)) continue;
        rellenar(focos, rasgo.loadGeometry().map((r) => r.map((p) => [(i * aero.extent + p.x) * esc + M, (j * aero.extent + p.y) * esc + M])), 1, S, S);
      }
    }
    const capa = capas.transportation;
    if (!capa) return;
    const esc = LADO / k / capa.extent;
    for (let f = 0; f < capa.length; f++) {
      const rasgo = capa.feature(f);
      if (rasgo.type !== 2) continue;
      const p = rasgo.properties;
      const clase = CLASES[p.class];
      if (!clase || p.brunnel === 'tunnel') continue;
      // Ancho en px de la tesela de salida; el brillo por área se reparte a lo largo de la línea.
      const anchoPx = clase[0] / mpx, brillo = clase[1] * (ARTERIAS.includes(p.class) ? arterias : 1);
      for (const linea of rasgo.loadGeometry()) {
        for (let s = 1; s < linea.length; s++) {
          // Recorte a la tesela hija (sin su margen): el margen lo trae también la vecina y la calle contaría dos veces
          // (rayas claras en las juntas de las teselas hijas).
          const tramo = recortar(linea[s - 1].x, linea[s - 1].y, linea[s].x, linea[s].y, capa.extent);
          if (!tramo) continue;
          const ax = (i * capa.extent + tramo[0]) * esc + M, ay = (j * capa.extent + tramo[1]) * esc + M;
          const bx = (i * capa.extent + tramo[2]) * esc + M, by = (j * capa.extent + tramo[3]) * esc + M;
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
  return {acc, focos, agua, S};
};

/** Desenfoque gaussiano separable en el sitio (σ en px; nada por debajo de 0,3 px). */
const gauss = (a, sg, S = LADO) => {
  if (sg < 0.3) return a;
  const LADO = S;
  const r = Math.ceil(3 * sg), k = [];
  for (let d = -r; d <= r; d++) k.push(Math.exp(-(d * d) / (2 * sg * sg)));
  const sum = k.reduce((p, q) => p + q, 0);
  const t = new Float32Array(a.length);
  for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) {
    let v = 0;
    for (let d = -r; d <= r; d++) v += k[d + r] * a[y * LADO + Math.min(LADO - 1, Math.max(0, x + d))];
    t[y * LADO + x] = v / sum;
  }
  for (let x = 0; x < LADO; x++) for (let y = 0; y < LADO; y++) {
    let v = 0;
    for (let d = -r; d <= r; d++) v += k[d + r] * t[Math.min(LADO - 1, Math.max(0, y + d)) * LADO + x];
    a[y * LADO + x] = v / sum;
  }
  return a;
};

/** Desenfoque de caja separable de radio r (px): la luz que las farolas echan alrededor (aire, fachadas). */
const caja = (a, r, S = LADO) => {
  if (r < 1) return a;
  const LADO = S;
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

/*
 * Grano de farolas (17-11, «la luz se lee como una red de calles en crema»). En las fotos de la ISS a esta escala la ciudad
 * no es un plano de calles: es un grano de PUNTOS (ISS064-E-16772, Nueva York 2020: farolas LED blancas sueltas; ISS035-E-8056,
 * 2013: sodio ámbar con manchas blancas de focos en naves, aparcamientos y playas de vías). Medido con
 * execution/medir_noche.py (coherencia de la estructura de lo encendido: 0,39–0,49 en las tres fotos de Nueva York, 0,68 en
 * nuestras calles continuas). La luz sale de fuentes discretas ancladas al mundo, no a la tesela (mismo grano en z9–z12 y
 * sin costuras):
 *  · una celda de CELDA_N (2^20 celdas por vuelta: ~29 m a 40°, la distancia entre farolas de una calle) lleva una farola con
 *    flujo log-normal (σ FAROLA_SIGMA: farolas apagadas, más potentes, ventanas y escaparates) que alumbra la parte de su
 *    celda que es calle (la fracción alumbrada de la tesela); de sodio o LED según su barrio (ruido de ~1 km: la conversión a
 *    LED va por distritos, ISS035 2013: ámbar el 65 % de lo encendido; ISS064 2020: 1 %);
 *  · y algunas celdas llevan un FOCO (luz de nave, gasolinera, aparcamiento, cancha): pocos en barrio (FOCO_BARRIO junto a
 *    calles alumbradas), muchos en los usos de focos (FOCO_USO en comercio, industria y vías de OSM), con su luz blanca.
 * Todo se reparte por área (una celda de 29 m en un píxel de 58 m pone su cuarto): la cantidad de luz no cambia con el nivel.
 * Color de cada tipo medido en las fotos (sRGB normalizado): sodio = ámbar medio de ISS035 (199, 162, 88), LED = blanco
 * medio de ISS064 (130, 129, 125), foco = blanco de las manchas de ISS035 (193, 197, 176).
 */
export const CELDA_N = 20;
export const FAROLA_SIGMA = 1.2;
/** Fracción de farolas LED (el resto, sodio), entre el Nueva York de 2013 (ámbar) y el de 2020 (LED); por barrios. */
export const CUOTA_LED = 0.4;
/** Probabilidad de foco por celda: junto a calles alumbradas (barrio) y dentro de un uso de focos. Flujo medio del foco. */
export const FOCO_BARRIO = 0.004;
export const FOCO_USO = 0.08;
export const FOCO_FLUJO = 6;
/**
 * Luz de las manzanas (ventanas, porches, patios, escaparates): muchas fuentes débiles ENTRE las calles. En ISS035 (2013) las
 * manzanas de Brooklyn y Queens están encendidas en ámbar casi tan claras como sus calles; sin ellas la ciudad era una red de
 * líneas sobre negro. Probabilidad por celda junto a calles alumbradas y flujo medio (con el color del barrio).
 */
export const CASA_P = 0.01;
/** Parcelas de los patios alumbrados (focoArea): 2^AREA_CELDAS celdas de luz por lado (~230 m) y su dispersión de brillo. */
export const AREA_CELDAS = 3;
export const AREA_SIGMA = 0.35;
/** Zonas de color de los patios (sodio o halogenuro): 2^AREA_COLOR celdas de luz (~1 km). */
export const AREA_COLOR = 5;
/** Dispersión (log-normal) del flujo de cada celda de luz dentro del patio. */
export const AREA_GRANO = 0.7;
export const CASA_FLUJO = 2.5;
/**
 * Mancha de una luz puntual en la cámara (σ en px de la tesela, que se ve a ~1:1): la de la óptica y el sensor es de
 * píxeles de la IMAGEN, no de metros del suelo (en 30 m fijos, a z12 cada farola era un disco borroso de 4 px).
 */
export const PSF_PX = 0.6;
/**
 * Variantes de la luz urbana por estilo (17-11), cada una calibrada con su foto de la ISS de Nueva York (cuadro de 1920×1080
 * a z11 medido con execution/medir_noche.py y la distribución de la ciudad: cuantiles 25–99 de la luminancia donde la
 * energía media a 1 km pasa de su p40, ámbar = R/B ≥ 1,6 entre lo que pasa de 0,25):
 *  · luces — la mezcla de sodio y LED por barrios entre 2013 y 2020, expuesta como ISS064-E-16772 (2020): ciudad
 *    0,10/0,17/0,30/0,47/0,58/0,76 (ISS 0,11/0,17/0,28/0,43/0,53/0,75), encendido 13 % (ISS 9,4–17,3), media 0,17, R/B 1,27.
 *  · sodio («noche dramática») — el alumbrado de 2013, ISS035-E-8056: farolas de sodio de alta presión en toda la ciudad (sin
 *    barrios de LED), proyectores de sodio en el 70 % de los focos de naves y playas (el halogenuro blanco, el resto), la
 *    luz de las manzanas más difusa (la foto de 2013 es más blanda: halo 0,45, mancha 1,2 px) y una exposición más larga:
 *    ciudad 0,20/0,30/0,50/0,70/0,79/0,88 (ISS 0,22/0,35/0,52/0,67/0,76/0,89), ámbar 86 % de lo encendido (ISS 81 %),
 *    R/B 1,74 (ISS 1,78), media 0,27 (ISS 0,25).
 *    23-11 (noche-luz-iss), en el MISMO encuadre que la foto (execution/encuadre_iss.py): respuesta por canal (canal), piso del
 *    aire (piso), patios por parcela (focoArea), luz de manzana en muchas fuentes débiles (casaP, casaFlujo) y la de los
 *    edificios del núcleo en puntos blancos sueltos que no se tocan (edifPunto, PUNTO_SEP) y solo donde el volumen de GHSL
 *    pasa de edifUmbral (Midtown; Times Square 0,75 y el Upper East Side 0,55 sobre VOL_NUCLEO): en ISS035 el blanco son
 *    chispas separadas sobre la trama ámbar, concentradas en Midtown; repartida, el sensor la saturaba en una placa.
 *    29-11 (noche-blanco), en el mismo encuadre: el blanco de la ciudad era el 3,4 % frente al 5,8 % de ISS035. En la foto
 *    Midtown es un campo de chispas casi blancas con su mancha (en una caja de 2,5 km, blanco el 51 % frente al 1–5 % nuestro)
 *    que se funde con la trama ámbar y se desvanece hacia fuera, y el blanco es el de una lámpara de mercurio o halogenuro
 *    (verde ≥ rojo). Ahora la luz de edificios sigue el volumen de GHSL con una rampa ancha y ruido (nucleoDesde–nucleoHasta,
 *    nucleoRuido), en chispas que llevan la luz de todo su bloque (puntoJunta: la misma luz por área a z11 que a z12) con
 *    una mancha ancha (puntoHalo de su luz en σ = medio bloque) que satura suave (haloTope: es el velo de la cámara, no se
 *    quema), el blanco con los pesos por canal de los colores de la foto por franja (canalFoco), sin patios de focos dentro
 *    del núcleo y con los de las plataformas de los aeropuertos (aeroFocos). Probado y descartado: teñir de blanco la luz
 *    de la calle en racimos (una mancha gris azulada de borde duro, una pegatina), un resplandor liso (niebla lechosa a
 *    z12) y la mancha sin tope (la retícula de calles de Midtown pasaba de 0,8 y se unía en placa a z12).
 *    21-12 (midtown-chispas), en el mismo encuadre: el blanco de Midtown era la mitad del de la foto (caja de 2,5 km: 0,26–0,30
 *    frente a 0,51), crema (237, 232, 204; ISS 205, 204, 186) y extendido por todo Manhattan (Upper East Side 0,10 frente a
 *    0,02), porque la rampa seguía el volumen TOTAL de GHSL, que casi no separa las oficinas de las casas (Midtown 11–13 M m³/km²,
 *    Upper East Side 9,8, Chelsea 8,5). Ahora sigue el volumen NO residencial (nucleoDato 'nres': GHS-BUILT-V NRES, Midtown
 *    5,2–6,7, Distrito Financiero 2,6, Long Island City 3,2, Upper East Side 0,5, Chelsea 0,95) con la rampa en M m³/km²;
 *    en el núcleo la luz de las manzanas es la de las oficinas, blanca (casaNucleo), y la luz de los edificios lleva su propio
 *    color (canalEdif: fluorescente y mercurio, más azulada que los focos de halogenuro de los patios). Probado y descartado:
 *    subir el tope del resplandor (haloTope 0,25 llegaba al 0,50 de Midtown pero la placa pasaba a 0,0046: más luz encima
 *    del sodio quema; la foto tiene Midtown igual de claro que el nuestro, 0,69 frente a 0,71, pero blanco).
 * nucleoDato: 'nres' para la rampa del núcleo sobre el volumen no residencial (nucleoDesde/Hasta/Ruido en M m³/km²);
 * casaNucleo: parte de la luz de las manzanas del núcleo que es de oficinas (blanca); canalEdif: pesos por canal de la luz de
 * los edificios del núcleo (sin él, la de los focos);
 * canalFoco: pesos por canal del blanco (sin él, el color del foco llevado al espacio de la curva); areaSodio: parte de las
 * zonas de patios que es de sodio (por defecto focoSodio); aeroFocos: clases de aeroway alumbradas como patios;
 * nucleoDesde/nucleoHasta/nucleoRuido: rampa de la luz de edificios sobre el exceso de volumen (en vez de edifUmbral);
 * puntoJunta, puntoHalo, haloTope: chispas que llevan la luz de su bloque, parte en una mancha ancha con tope suave;
 * ganancia y curva: exposición y curva en S de la cámara; cuotaLed: fracción de farolas LED (≤ 0,1: sin barrios);
 * focoSodio / edifSodio: parte de los focos y de la luz de edificios que es de sodio; halo: parte de la luz que se dispersa
 * ~150 m; psf: mancha de cámara (px); edif: luz de edificios del núcleo (moduladorVolumen).
 */
export const VARIANTES = {
  luces: {ganancia: GANANCIA, curva: CURVA, cuotaLed: CUOTA_LED, edif: EDIF, piso: 1},
  sodio: {ganancia: 3.8, curva: 1.5, cuotaLed: 0.05, focoSodio: 0.25, edifSodio: 0.15, halo: 0.35, psf: 0.8, edif: 20, canal: 1,
    farolaSigma: 0.4, casaP: 0.7, casaFlujo: 0.13, focoUso: 0.01, focoArea: 0.2, arterias: 0.6, focoBarrio: 0.012, focoFlujo: 2.5,
    edifCalle: 0.5, piso: 1, edifSigma: 0.5, edifPunto: 16, edifUmbral: 0.6, canalFoco: [0.84, 1, 0.96], areaSodio: 0.25,
    nucleoDato: 'nres', nucleoDesde: 2, nucleoHasta: 6, nucleoRuido: 1, casaNucleo: 1, canalEdif: [0.72, 0.92, 1],
    puntoJunta: 1, puntoHalo: 0.8, haloTope: 0.15, haloTopeZmax: 0.07, aeroFocos: ["apron"]},
};
const norm = (c) => { const m = Math.max(...c); return c.map((v) => v / m); };
export const COLOR_SODIO = norm([199, 162, 88]);
export const COLOR_LED = norm([130, 129, 125]);
export const COLOR_FOCO = norm([193, 197, 176]);
/*
 * Respuesta por canal del sensor (23-11, encargo noche-luz-iss). Con la exposición sobre la energía total y un solo color por
 * tipo de luz, el sodio salía con el MISMO R/B a toda luz (en el navegador, noche dramática de Nueva York: 1,86 / 1,87 /
 * 1,80 / 1,70 entre 0,1 y 0,7 de luminancia), mientras que en ISS035-E-8056 la mediana de cada franja de luminancia dibuja
 * la curva de una cámara: el azul del sodio casi no entra hasta 0,25 (96, 68, 22: R/B 4,4) y los canales rojo y verde se
 * saturan antes que el azul, así que lo más claro blanquea (0,5: 165, 132, 69, R/B 2,4; 0,85: 239, 223, 178, R/B 1,3).
 * Con `canal` la exposición en S se aplica a CADA canal: V_c = 1 − e^(−(ganancia · Σ energía · peso_c)^curva). Los pesos
 * por canal de cada tipo de luz: el sodio de alta presión (casi sin azul) ajustado a esa curva con la curva de la variante
 * (rojo 1, verde 0,79, azul 0,33: en la franja de 0,25 da R/B 4,4 y G/R 0,71 como la foto); los blancos, su color medido
 * llevado al mismo espacio (color^(1/curva)).
 */
export const CANAL_SODIO = [1, 0.7, 0.3];
const aCanal = (c, p) => c.map((v) => v ** (1 / p));

/** Hash entero de una celda (x, y) y una semilla: uniforme en [0, 1). */
export const azar = (x, y, s) => {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Flujo log-normal de media 1 de la farola de la celda. */
const flujo = (cx, cy, sigma, s) => {
  const u1 = Math.max(1e-7, azar(cx, cy, s)), u2 = azar(cx, cy, s + 1);
  return Math.exp(sigma * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) - (sigma * sigma) / 2);
};
/** Ruido de valor (bilineal con suavizado) de f(parcela) entre parcelas de 2^nivel celdas de luz, en la celda (cx, cy). */
const suave = (cx, cy, f, nivel) => {
  const d = 2 ** nivel, fx = (cx + 0.5) / d - 0.5, fy = (cy + 0.5) / d - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  return (f(x0, y0) * (1 - sx) + f(x0 + 1, y0) * sx) * (1 - sy) + (f(x0, y0 + 1) * (1 - sx) + f(x0 + 1, y0 + 1) * sx) * sy;
};
/** Cuota de LED del barrio (ruido de valor bilineal en celdas de 2^15 por vuelta, ~1 km) en la celda de luz (cx, cy). */
const cuotaBarrio = (cx, cy, cuota = CUOTA_LED) => {
  // Sin barrios de LED (alumbrado de 2013, casi todo sodio): la misma cuota en todas partes.
  if (cuota <= 0.1) return cuota;
  const d = 2 ** (CELDA_N - 15), fx = (cx + 0.5) / d - 0.5, fy = (cy + 0.5) / d - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  const v = (azar(x0, y0, 7) * (1 - sx) + azar(x0 + 1, y0, 7) * sx) * (1 - sy) + (azar(x0, y0 + 1, 7) * (1 - sx) + azar(x0 + 1, y0 + 1, 7) * sx) * sy;
  // Barrios casi de un solo tipo: la cuota sale de 0,1 a 0,9 alrededor de CUOTA_LED.
  return Math.min(0.95, Math.max(0.05, cuota + (v - 0.5) * 1.6));
};

/**
 * Luz urbana por píxel (antes de pasar a PNG): energía de sodio, LED y focos (Float32Array LADO² cada una, ya × Black
 * Marble), su suma expuesta L (0–1) y el factor del Black Marble.
 */
export const componentes = async (z, x, y, v = VARIANTES.luces) => {
  // Halo: una parte de la luz se dispersa en ~150 m alrededor (aire húmedo, fachadas): las fotos de la ISS no tienen
  // calles de borde de cuchillo a esta escala. El resto se queda en su farola. Halo y mancha de cámara se calculan con un
  // margen leído de las teselas vecinas (sin él, cada borde de tesela era una costura recta a z12: 17-11).
  const r = Math.max(1, Math.round(150 / metrosPx(z, y))), sg = v.psf ?? PSF_PX;
  const M = Math.min(PX_HIJA - 1, Math.ceil(2 * r + 3 * sg + 1));
  const [cu, bmM] = await Promise.all([callesYUsos(z, x, y, M, v.arterias ?? 1, v.usosFocos ?? USOS_FOCOS, v.aeroFocos ?? []), moduladorBM(z, x, y, M)]);
  const volM = v.edif ? moduladorVolumen(z, x, y, M, v.nucleoDato) : null;
  if (!cu) return null;
  const {acc, focos, agua, S} = cu;
  const halo = caja(caja(acc, r, S), r, S);
  const HALO = v.halo ?? 0.08, CALLE = 1 - HALO, SCASA = 0.6;
  const N = S * S;
  const eS = new Float32Array(N), eL = new Float32Array(N), eF = new Float32Array(N), eH = v.puntoHalo ? new Float32Array(N) : null;
  // Luz de los edificios del núcleo con su propio color (canalEdif, 21-12): sin él va con los focos (la misma energía).
  const eE = v.canalEdif ? new Float32Array(N) : eF;
  const zp = z + Math.log2(LADO), vuelta = 2 ** CELDA_N;
  // Celdas por píxel y eje (≥ 1 hasta z11 con teselas de 512); a z12 una celda mide 2 px y se interpola.
  const k = 2 ** Math.max(0, CELDA_N - zp), ancho = 2 ** Math.max(0, zp - CELDA_N);
  // Bloque de los puntos de edificios (edifPunto): una celda mide ancho / k px de tesela y la tesela se ve a 2:1
  // (LADO_LUZ_URBANA, src/luces-noche.ts); los puntos van en la mitad central de su bloque, así que dos vecinos quedan a
  // ≥ bloque / 2 celdas = PUNTO_SEP px: z10 → bloques de 16 celdas, z11 → 8, z12 → 4.
  const bloque = 2 ** Math.max(1, Math.ceil(Math.log2((2 * (v.puntoSep ?? PUNTO_SEP)) / (ancho / k / 2))));
  const X0 = x * LADO - M, Y0 = y * LADO - M;
  // La tesela del nivel más alto se ve también ampliada ×2 (vista de z12 del barrido: MapLibre 13 sobre teselas z12): su
  // mancha de chispas, que es de la cámara (px de imagen), con su propio ancho y tope (haloZmax, haloTopeZmax).
  const enZmax = z >= LUZ_URBANA_Z[1], topeH = enZmax ? (v.haloTopeZmax ?? v.haloTope) : v.haloTope;
  /** Aporte de la celda (cx, cy) al píxel i con peso w: farola sobre la calle y, si le toca, foco. */
  const celda = (i, cx, cy, w, pFoco, pCasa, eEdif, area = 0, nb = 0) => {
    cx = ((cx % vuelta) + vuelta) % vuelta;
    // Patio alumbrado (AREA_CELDAS): el suelo entero de la parcela de focos, de sodio o blanco por parcela.
    if (area) {
      // Brillo y color de la parcela por ruido de valor suave entre parcelas (con un valor por parcela salían cuadrados de
      // 230 m de borde recto, blancos y ámbar, como píxeles; en ISS035 los patios son manchas de borde irregular).
      // El color va por zonas de ~1 km (2^AREA_COLOR celdas) con las coordenadas deformadas: un polígono industrial entero de
      // sodio o de halogenuro, con el borde entre los dos irregular.
      // Y dentro de la parcela, cada mástil de focos con su flujo (AREA_GRANO por celda): un patio uniforme se veía como una
      // mancha plana (meseta de las manchas blancas 0,64 frente a 0,49 de ISS035, cuyos patios tienen textura de focos).
      const ea = w * area * suave(cx, cy, (gx, gy) => flujo(gx, gy, AREA_SIGMA, 21), AREA_CELDAS) * flujo(cx, cy, AREA_GRANO, 25);
      const dx = (suave(cx, cy, (gx, gy) => azar(gx, gy, 23), AREA_COLOR - 1) - 0.5) * 2 ** AREA_COLOR;
      const dy = (suave(cx, cy, (gx, gy) => azar(gx, gy, 24), AREA_COLOR - 1) - 0.5) * 2 ** AREA_COLOR;
      const blanco = Math.min(1, Math.max(0, (suave(cx + dx, cy + dy, (gx, gy) => azar(gx, gy, 22), AREA_COLOR) - (v.areaSodio ?? v.focoSodio ?? 0)) * 5 + 0.5));
      eS[i] += ea * (1 - blanco); eF[i] += ea * blanco;
    }
    const f = flujo(cx, cy, v.farolaSigma ?? FAROLA_SIGMA, 1) * w * CALLE * acc[i];
    if (azar(cx, cy, 3) < cuotaBarrio(cx, cy, v.cuotaLed)) eL[i] += f; else eS[i] += f;
    if (azar(cx, cy, 4) < pFoco) {
      // Foco de halogenuro (blanco) o, en el alumbrado de sodio, proyector de sodio de alta presión (ámbar).
      const ff = w * (v.focoFlujo ?? FOCO_FLUJO) * flujo(cx, cy, 0.6, 5);
      if (azar(cx, cy, 6) < (v.focoSodio ?? 0)) eS[i] += ff; else eF[i] += ff;
    }
    if (azar(cx, cy, 8) < pCasa) {
      const c = w * (v.casaFlujo ?? CASA_FLUJO) * flujo(cx, cy, SCASA, 9);
      // En el núcleo de oficinas (casaNucleo, 21-12): la luz de las manzanas es la de sus oficinas, vestíbulos y escaparates
      // (fluorescente, mercurio y halogenuro: blanca), no la de ventanas y porches de casas con la luz del barrio.
      if (v.casaNucleo && azar(cx, cy, 12) < nb * v.casaNucleo) eE[i] += c;
      else if (azar(cx, cy, 11) < cuotaBarrio(cx, cy, v.cuotaLed)) eL[i] += c; else eS[i] += c;
    }
    // Luz de los edificios del núcleo (ventanas de oficinas, vestíbulos, letreros): llena las manzanas, blanca.
    if (eEdif > 0) {
      // Con `edifPunto` la luz de edificios va en fuentes sueltas de ese flujo (probabilidad eEdif / edifPunto por celda, la
      // misma luz media): los puntos blancos que chispean en el Midtown de ISS035, no un relleno que el sensor satura a crema.
      // Y nunca se tocan (23-11, juez de la lámina: se fundían en una placa blanca quemada en Midtown y en una banda a z12):
      // como mucho un punto por bloque de B×B celdas, en una celda al azar del bloque, y se descarta si cae a menos de B/2
      // celdas del de un bloque vecino de más prioridad (muestreo de disco de Poisson determinista: sin rejilla regular);
      // B tal que B/2 celdas sean ≥ PUNTO_SEP px de imagen a este zoom. Cada punto alumbra su celda y las de alrededor hasta
      // `rp` celdas (una chispa de 1–2 px, no un píxel suelto). Si la luz del bloque pide más de un punto, el resto no se pinta.
      let ed;
      if (v.edifPunto) {
        const B = bloque, rp = Math.max(0, Math.floor(B / 4));
        // Puntos esperados en el bloque; con más de uno (`puntoJunta`), el único punto lleva la luz de todos (la luz por área no
        // cambia con el nivel de la tesela: a z11 un bloque tiene 4 veces las celdas de uno de z12).
        const nPunto = (eEdif * B * B) / v.edifPunto, pPunto = Math.min(1, nPunto), fPunto = v.puntoJunta ? Math.max(1, nPunto) : 1;
        const punto = (bx, by) => (azar(bx, by, 15) < pPunto
          ? [bx * B + Math.floor(azar(bx, by, 16) * B), by * B + Math.floor(azar(bx, by, 17) * B), azar(bx, by, 18)] : null);
        const vivoEn = (bx, by, q) => {
          for (let ey = -1; ey <= 1; ey++) for (let ex = -1; ex <= 1; ex++) {
            if (!ex && !ey) continue;
            const o = punto(bx + ex, by + ey);
            if (o && o[2] > q[2] && Math.hypot(o[0] - q[0], o[1] - q[1]) < B / 2 + 2 * rp) return false;
          }
          return true;
        };
        // Mancha ancha de cada chispa (29-11, encargo noche-blanco): una parte de su luz (puntoHalo) en una gaussiana de σ = B/2
        // celdas. Las de las chispas vecinas se suman en un resplandor blanco de luz media que se funde con la trama ámbar y
        // se desvanece con su densidad (ISS035: chispas casi a 1 con su mancha); los núcleos siguen separados (sin placa).
        if (v.puntoHalo) {
          const sh = (B / 2) * (enZmax ? (v.haloZmax ?? 1) : 1), bx0 = Math.floor(cx / B), by0 = Math.floor(cy / B);
          for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
            const q = punto(bx0 + dx, by0 + dy);
            if (!q || !vivoEn(bx0 + dx, by0 + dy, q)) continue;
            const d2 = (q[0] - cx) ** 2 + (q[1] - cy) ** 2;
            const eh = w * v.edifPunto * fPunto * v.puntoHalo * flujo(bx0 + dx, by0 + dy, v.edifSigma ?? EDIF_SIGMA, 13) * Math.exp(-d2 / (2 * sh * sh)) / (2 * Math.PI * sh * sh);
            eH[i] += eh;
          }
        }
        // Bloques que pueden tener un punto a ≤ rp celdas de esta.
        let peso = 0, cual = null;
        for (let dy = -1; dy <= 1 && !cual; dy++) for (let dx = -1; dx <= 1 && !cual; dx++) {
          const bx = Math.floor((cx + dx * rp) / B), by = Math.floor((cy + dy * rp) / B);
          const q = punto(bx, by);
          if (!q || Math.max(Math.abs(q[0] - cx), Math.abs(q[1] - cy)) > rp) continue;
          // Descartado si un vecino de más prioridad lo tiene a menos de B/2 celdas.
          if (!vivoEn(bx, by, q)) continue;
          cual = [bx, by];
          const d2 = (q[0] - cx) ** 2 + (q[1] - cy) ** 2;
          peso = rp ? Math.exp(-d2 / (2 * (0.6 * rp) ** 2)) / (2 * Math.PI * (0.6 * rp) ** 2) : 1;
        }
        if (!cual) return;
        ed = w * v.edifPunto * fPunto * (1 - (v.puntoHalo ?? 0)) * Math.min(1, peso) * flujo(cual[0], cual[1], v.edifSigma ?? EDIF_SIGMA, 13);
        if (azar(cual[0], cual[1], 14) < (v.edifSodio ?? 0)) eS[i] += ed; else eE[i] += ed;
        return;
      }
      ed = w * eEdif * flujo(cx, cy, v.edifSigma ?? EDIF_SIGMA, 13);
      if (azar(cx, cy, 14) < (v.edifSodio ?? 0)) eS[i] += ed; else eE[i] += ed;
    }
  };
  for (let j = 0; j < S; j++) {
    for (let ii = 0; ii < S; ii++) {
      const i = j * S + ii;
      const b = bmM ? bmM[i] : 0.6;
      if (b <= 0) continue;
      // Focos: donde hay calles alumbradas cerca (el halo) o un uso de focos de OSM.
      const cerca = agua[i] ? 0 : Math.min(1, halo[i] / 0.05);
      const pFoco = (v.focoBarrio ?? FOCO_BARRIO) * cerca + (agua[i] ? 0 : (v.focoUso ?? FOCO_USO) * focos[i] * Math.min(1, halo[i] / 0.01)), pCasa = (v.casaP ?? CASA_P) * cerca;
      // Núcleo: luz de edificios donde el volumen construido pasa de VOL_NUCLEO, con la densidad de calles alrededor (halo:
      // la trama de manzanas sigue leyéndose bajo la luz).
      // Con `nucleoDesde`/`nucleoHasta` (29-11, encargo noche-blanco) la luz de edificios sigue el volumen con una rampa ANCHA
      // (suave entre las dos cotas de volM) movida por ruido de ~460 m (nucleoRuido): sin umbral duro, el núcleo se
      // desvanece hacia fuera como en ISS035 (con un umbral, o tiñendo la calle, salía una mancha recortada como una pegatina).
      let nucleo = volM && !agua[i] ? Math.max(0, volM[i] - (v.edifUmbral ?? 0)) : 0;
      if (v.nucleoHasta && volM && !agua[i]) {
        const ruido = (suave((X0 + ii + 0.5) * k, (Y0 + j + 0.5) * k, (a1, b1) => azar(a1, b1, 31), CELDA_N - 16) - 0.5) * (v.nucleoRuido ?? 0);
        const u = Math.min(1, Math.max(0, (volM[i] + ruido - v.nucleoDesde) / (v.nucleoHasta - v.nucleoDesde)));
        nucleo = u * u * (3 - 2 * u);
      }
      const eEdif = v.edif * nucleo * ((v.edifCalle ?? EDIF_CALLE) * acc[i] + (1 - (v.edifCalle ?? EDIF_CALLE)) * halo[i]);
      // En el núcleo un uso «comercial» de OSM es una manzana de torres (su luz ya es la de los edificios), no un patio abierto
      // con torres de focos: sin patio (29-11: en Times Square el patio y las chispas se fundían en la placa quemada de z12).
      const nb = v.nucleoHasta ? Math.min(1, nucleo) : 0;
      const area = v.focoArea && focos[i] && !agua[i] ? v.focoArea * Math.min(1, halo[i] / 0.01) * (1 - nb) : 0;
      if (k >= 1) {
        const w = 1 / (k * k), cx0 = (X0 + ii) * k, cy0 = (Y0 + j) * k;
        for (let b2 = 0; b2 < k; b2++) for (let a2 = 0; a2 < k; a2++) celda(i, cx0 + a2, cy0 + b2, w, pFoco, pCasa, eEdif, area, nb);
      } else {
        // Celda mayor que el píxel: bilineal entre los centros de las 4 celdas vecinas (sin bloques de 2 px).
        const fx = (X0 + ii + 0.5) / ancho - 0.5, fy = (Y0 + j + 0.5) / ancho - 0.5;
        const cx = Math.floor(fx), cy = Math.floor(fy), tx = fx - cx, ty = fy - cy;
        celda(i, cx, cy, (1 - tx) * (1 - ty), pFoco, pCasa, eEdif, area, nb); celda(i, cx + 1, cy, tx * (1 - ty), pFoco, pCasa, eEdif, area, nb);
        celda(i, cx, cy + 1, (1 - tx) * ty, pFoco, pCasa, eEdif, area, nb); celda(i, cx + 1, cy + 1, tx * ty, pFoco, pCasa, eEdif, area, nb);
      }
      // El halo, con la mezcla del barrio (la luz dispersa de muchas farolas).
      const q = cuotaBarrio((X0 + ii) * k | 0, (Y0 + j) * k | 0, v.cuotaLed);
      eL[i] += HALO * halo[i] * q; eS[i] += HALO * halo[i] * (1 - q);
      eS[i] *= b; eL[i] *= b; eF[i] *= b;
      if (eE !== eF) eE[i] *= b;
      // El resplandor de las chispas es el velo de la cámara alrededor de las luces: satura suave hacia `haloTope` (no se
      // quema: con el resplandor sin tope las manchas vecinas pasaban de 0,8 y se unían en una placa a z12).
      if (eH) eE[i] += topeH * (1 - Math.exp((-eH[i] * b) / topeH));
    }
  }
  // Mancha de cada luz en la cámara (óptica, aire y sensor: en las fotos de la ISS un foco ocupa 2–3 píxeles): gaussiana
  // de PSF_PX píxeles. Con la exposición saturante de después, un foco muy brillante se ve como un punto gordo y no
  // como un píxel quemado que el resto del cuadro promedia a gris.
  for (const e of eE !== eF ? [eS, eL, eF, eE] : [eS, eL, eF]) gauss(e, sg, S);
  // Recorte al interior de la tesela.
  const NI = LADO * LADO, L = new Float32Array(NI), bm = bmM ? new Float32Array(NI) : null;
  const oS = new Float32Array(NI), oL = new Float32Array(NI), oF = new Float32Array(NI);
  // Respuesta por canal (CANAL_SODIO): V en sRGB 0–1 por canal y L su luminancia.
  const p = v.curva ?? 1, V = v.canal ? [new Float32Array(NI), new Float32Array(NI), new Float32Array(NI)] : null;
  const pS = CANAL_SODIO, pL = aCanal(COLOR_LED, p), pF = v.canalFoco ?? aCanal(COLOR_FOCO, p), pE = v.canalEdif ?? pF;
  for (let j = 0; j < LADO; j++) for (let ii = 0; ii < LADO; ii++) {
    const o = j * LADO + ii, i = (j + M) * S + ii + M;
    oS[o] = eS[i]; oL[o] = eL[i]; oF[o] = eF[i] + (eE !== eF ? eE[i] : 0);
    if (bm) bm[o] = bmM[i];
    if (V) {
      for (let c = 0; c < 3; c++) V[c][o] = 1 - Math.exp(-((v.ganancia * (eS[i] * pS[c] + eL[i] * pL[c] + eF[i] * pF[c] + (eE !== eF ? eE[i] * pE[c] : 0))) ** p));
      L[o] = 0.2126 * V[0][o] + 0.7152 * V[1][o] + 0.0722 * V[2][o];
    } else L[o] = 1 - Math.exp(-((v.ganancia * (eS[i] + eL[i] + eF[i])) ** p));
  }
  return {L, bm, eS: oS, eL: oL, eF: oF, V};
};
export const luzUrbana = async (z, x, y, v = VARIANTES.luces) => (await componentes(z, x, y, v))?.L ?? null;

/**
 * Exposición de la cámara sobre la ciudad: una foto de la ISS de una ciudad se expone para sus luces y el suelo sin luz sale
 * casi negro (Nueva York 2013–2020: p10 0,02–0,06), mientras que la luna llena enseña el relieve del campo (ISS023: 0,12).
 * Con la luna del estilo (foto del suelo a 0,42 de ganancia) el hormigón de Nueva York sin luces quedaba a ~0,2 y el cuadro
 * de z10 era un gris medio (mediana 0,26 frente a 0,12–0,18). Donde el Black Marble dice ciudad, la tesela lleva un velo
 * negro de hasta VELO_CIUDAD bajo la luz (la cámara cierra); en el campo y la selva (Black Marble ≈ 0) no hay velo.
 */
export const VELO_CIUDAD = 0.75;
/**
 * Piso del aire bajo la ciudad (23-11, encargo noche-luz-iss): con la cámara expuesta para las luces, lo que no tiene luz no
 * es negro. En ISS035-E-8056 la mediana de lo más oscuro de la ciudad y del agua junto a ella es (20, 17, 20) (luminancia
 * 0,05–0,10: R/B 0,94; resplandor del aire sobre la ciudad, luna y ruido del sensor) y apenas hay negro (0,6 % < 0,03 en el
 * encuadre de Nueva York a z10); con el velo negro, nuestro agua y parques salían a negro (5,8 %) y lo oscuro ámbar (R/B 2,3).
 * Con `piso` el velo lleva el suelo hacia este color en vez de al negro.
 */
export const PISO_AIRE = [20 / 255, 17 / 255, 20 / 255];
/** Luminancia de la luz desde la que el piso ya no se suma (nivel de negro bajo la luz). */
export const PISO_HASTA = 0.3;
const pendientes = new Map();
/** PNG de la luz urbana de la tesela z/x/y (caché en disco); null fuera de LUZ_URBANA_Z o sin datos. */
export const teselaLuzUrbana = async (z, x, y, variante = 'luces') => {
  const v = VARIANTES[variante];
  if (!v) return null;
  if (z < LUZ_URBANA_Z[0] || z > LUZ_URBANA_Z[1]) return null;
  // La caché lleva los parámetros: si cambia la calibración, no se sirve luz vieja.
  // El nombre lleva un resumen (SHA-1) de TODOS los parámetros: con cada uno escrito pasaba de 255 caracteres (ENAMETOOLONG).
  const clave = `${JSON.stringify(v)}${v.canal ? `-c${CANAL_SODIO.join('_')}` : ''}${v.piso ? `-p${PISO_AIRE.map((x) => Math.round(x * 255)).join('_')}_${PISO_HASTA}` : ''}${v.edifPunto ? `-e${PUNTO_SEP}d4` : ''}${v.focoArea ? `-a${AREA_CELDAS}_${AREA_SIGMA}_${AREA_COLOR}_${AREA_GRANO}s` : ''}-${VOL_NUCLEO}-${VOL_MAX}-${EDIF_SIGMA}-${EDIF_CALLE}-${hayVolumen() ? 'ghsl' : 'sin'}${v.nucleoDato === 'nres' ? `-nres${hayVolumenNres() ? 1 : 0}_${NRES_MAX}` : ''}-${BM_SUELO}-${BM_LLENO}-${VELO_CIUDAD}-${FAROLA_SIGMA}-${FOCO_BARRIO}-${FOCO_USO}-${FOCO_FLUJO}-${CASA_P}-${CASA_FLUJO}-${CLASES.motorway[1]}-${CLASES.minor[1]}-${PSF_PX}`;
  const f = join(rutaDatosGrandes('luces-urbanas'), 'luces-urbanas', `v16-${variante}-${createHash('sha1').update(clave).digest('hex').slice(0, 16)}`, String(z), String(x), `${y}.png`);
  if (existsSync(f)) return readFileSync(f);
  const k = `${variante}/${z}/${x}/${y}`;
  if (pendientes.has(k)) return pendientes.get(k);
  const p = (async () => {
    const c = await componentes(z, x, y, v);
    if (!c) return null;
    const {L, bm, eS, eL, eF, V} = c;
    const rgba = new Uint8ClampedArray(LADO * LADO * 4);
    for (let i = 0; i < L.length; i++) {
      if (V) {
        // Por canal: el suelo se apaga con la luminancia de la luz (y el velo) y el alfa cubre el canal más alto (color ≤ 1).
        // El velo lleva al suelo hacia el piso del aire (PISO_AIRE), no al negro.
        const velo = VELO_CIUDAD * (bm ? bm[i] : 0), piso = v.piso ? PISO_AIRE : [0, 0, 0];
        // El piso solo donde no hay luz: bajo la luz lo tapa el nivel de negro de la cámara (en ISS035 la franja de 0,2–0,35
        // tiene el azul en 27/255, el del sodio solo).
        const sinLuz = Math.max(0, 1 - L[i] / PISO_HASTA);
        const C = [0, 1, 2].map((c) => piso[c] * velo * sinLuz + V[c][i]);
        const A = Math.max(1 - (1 - velo) * (1 - L[i]), ...C);
        for (let c = 0; c < 3; c++) rgba[i * 4 + c] = A > 1e-4 ? 255 * C[c] / A : 0;
        rgba[i * 4 + 3] = Math.round(255 * A);
        continue;
      }
      // Sobre el suelo: suelo·(1 − velo)·(1 − luz) + color·luz, como UNA capa «encima» de alfa A y color color·luz/A.
      const velo = VELO_CIUDAD * (bm ? bm[i] : 0), A0 = 1 - (1 - velo) * (1 - L[i]);
      const E = eS[i] + eL[i] + eF[i], k = E > 0 ? L[i] / E : 0;
      const sinLuz = v.piso ? velo * Math.max(0, 1 - L[i] / PISO_HASTA) : 0;
      const C = [0, 1, 2].map((c) => PISO_AIRE[c] * sinLuz + k * (eS[i] * COLOR_SODIO[c] + eL[i] * COLOR_LED[c] + eF[i] * COLOR_FOCO[c]));
      const A = Math.max(A0, ...C);
      for (let c = 0; c < 3; c++) rgba[i * 4 + c] = A > 1e-4 ? 255 * C[c] / A : 0;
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
