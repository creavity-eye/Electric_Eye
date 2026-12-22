// Revelado de la foto EOX como una foto aérea, a escala de calle en Satélite y Tierra (21-12, encargo jarkov-campo).
//
// Juez absoluto (regla 10): el campo de Járkov a z14–17 salía pardo malva y oscuro frente al caqui verdoso de la foto real de
// Esri del mismo encuadre (G/R 0,99–1,04 frente a 1,11; luz 0,27–0,32 frente a 0,35), y a z14 los campos verdes en un verde
// frío y saturado (G/R 1,55 frente a 1,18). La foto de debajo es la de EOX (Sentinel-2 cloudless 2016, 10 m): su revelado deja
// la tierra de labor en malva (azul alto), oscurece lo oscuro y quema los secanos claros. No es la estación de un campo (cada
// foto aérea es de otra fecha): es un sesgo que se repite en todos los sitios. Medido en 18 sitios de cultivo del mundo
// contra la foto aérea real de cada uno (execution/calibrar_color_campo.py; Esri World Imagery solo como medida, no se
// distribuye), el revelado depende de la luz REGIONAL de la propia foto: una ganancia por canal (en log, pendiente 1 para la
// luz: el contraste entre campos, que es dato real de 2016, no se toca) y la croma de cada píxel frente a su región ×0,45
// (con la ganancia sola los barbechos de Járkov salían rojos, 138, 102, 74 y saturación 0,46 frente a 100, 94, 70 y 0,30 de
// Esri; su dispersión queda en 3,22 frente a 4,26 de las fotos reales)
//        log(c′ + 8) = log(μ + 8) + ℓ + (d − ℓ)·0,45 + K · [log(μ + 8), 1]ᵀ,   d = log(c + 8) − log(μ + 8), ℓ = media de d
// con μ la luz de la tierra alrededor (EOX z7 sobre la tierra de WorldCover, núcleo gaussiano σ 2 px ≈ 2–3 km). Validación
// dejando fuera cada sitio: ΔE (CIELAB) de la mediana de cada sitio 16,9 → 6,6, mejora en 18 de 18; contraste relativo de
// dentro del sitio 0,194 → 0,175. Lo descartado (regresión píxel a píxel, igualar covarianzas) comprimía el contraste entre
// campos a ×0,3–0,6: el «tinte de rastrojo inventado» que se quitó el 23-11.
//
// Segunda vuelta (21-12, juez absoluto del coordinador): el campo revelado de Járkov z14 era un velo caqui uniforme (la croma
// ×0,35 aplanaba el mosaico de parcelas) y el Sahara se apagaba. Ahora la croma se encoge lo justo para que la dispersión del color
// ENTRE campos sea la de las fotos reales (×0,70), la ganancia va al 80 % y sin las muestras de EOX quemado. Los
// coeficientes vigentes, la fuerza y el encogimiento están en scripts/qa/calibracion-revelado.json (los de arriba son la historia).
//
// Se aplica como una capa más de la cobertura de foto (servidor/cobertura-teselas.mjs, ?rv=1): MapLibre no tiene ganancias
// por canal, así que el servidor lee la MISMA foto que pinta el navegador debajo (caché de servidor/hiperreal-teselas.mjs),
// calcula el color revelado de cada píxel y lo escribe como el color y el alfa mínimos que, encima de la foto, dan ese color
// (`sobreFoto`). `fa` = saturación y contraste que el estilo aplica a la foto (MapLibre raster-saturation / raster-contrast).
import {createRequire} from 'node:module';
import {leerPng} from './gebco-teselas.mjs';
import {teselaHiperreal} from './hiperreal-teselas.mjs';

const require = createRequire(import.meta.url);
// Decodificador JPEG puro de JavaScript que trae playwright-core (dependencia fija del proyecto; subruta exportada).
let jpeg = null;
try { jpeg = require('playwright-core/lib/utilsBundle').jpegjs; } catch { jpeg = null; }

/**
 * Coeficientes medidos (execution/calibrar_color_campo.py, 25 sitios, fuente Esri) por GRUPO de clases de WorldCover: filas r,
 * g, b; columnas log(μ+8) r g b, 1. La luz real frente a la de EOX no depende solo de la luz regional sino de lo que hay: con la
 * misma luz regional los cultivos oscuros se aclaran ×1,6–2 (Pampa, Iowa, Dakota) y la selva ×1,06; lo claro y escaso se
 * oscurece (Atacama, Tíbet). Con un solo ajuste (el de los cultivos) la selva del Congo salía oliva clara (luz ×1,51 la de Esri).
 * El bosque solo corrige la croma (su fila de luz, la media de los tres canales, es 0).
 * Fuera del bosque la ganancia va al 80 % de la medida (`fuerza` de la calibración): la que deja más sitios más cerca de su foto
 * real que EOX en luz, G/R y saturación a la vez dejando fuera cada sitio; con la entera Ucrania salía ×1,19 la luz de Esri.
 * Sin las muestras con EOX quemado (un canal ≥ 250), cuyo color real no se puede recuperar.
 */
export const GRUPOS_REVELADO = {"bosque": [1, 9], "abierto": [2, 3, 4, 8], "escaso": [6, 10], "construido": [5]};
export const K_REVELADO = {
  bosque: [
    [-0.40507, 0.39768, -0.3571, 1.52592],
    [0.02962, -0.26378, 0.1956, 0.28929],
    [0.37545, -0.13389, 0.16149, -1.81521],
  ],
  abierto: [
    [-0.65319, 0.23435, -0.06581, 2.32401],
    [-0.09008, -0.20513, -0.18139, 2.26435],
    [-0.01627, 0.46938, -0.83855, 1.63526],
  ],
  escaso: [
    [-0.72193, 0.54704, -0.34129, 2.45053],
    [-0.64816, 0.96041, -0.84635, 2.48797],
    [-0.43877, 1.15456, -1.09312, 1.63475],
  ],
  construido: [
    [-0.60277, 0.16966, 0.0186, 1.99596],
    [-0.08103, -0.21834, -0.12404, 2.01454],
    [0.00521, 0.30043, -0.58947, 1.20708],
  ],
};
/**
 * Encogimiento de la croma local (el color de un campo frente a su región, sin su luz): el que deja la dispersión del color
 * ENTRE campos (σ del vector a*, b* de las muestras de ~40 m de cada sitio) igual a la de las fotos reales dejando fuera cada
 * sitio (×0,98). Segunda vuelta del juez absoluto (21-12): con ×0,35 (el que más acercaba la mediana, ΔE) el mosaico de parcelas
 * de Járkov z14 era un velo caqui uniforme (σ entre campos ×0,70 la real; en Járkov 3,6 frente a 5,8 de Esri).
 */
/**
 * Ganancia de la región de EOX QUEMADA (22-12, encargo sahara-ocre; juez absoluto: la arena de Tamanrasset a z14 salía clara y
 * amarilla pálida, luz 0,567 y saturación 0,26 frente a 0,421 y 0,34 de Esri): donde la luz regional de EOX topa en 255 el
 * color de la región no se lee del dato, pero sí se mide cómo es la foto real de las regiones así. En 25 desiertos quemados
 * del Sahara y Arabia (execution/calibrar_color_campo.py --quemado, Esri solo como medida) la foto real es ×0,5–0,8 la luz de
 * EOX y más ocre: ΔE de la mediana dejando fuera cada desierto 30,1 → 5,9 (mejora en 25/25; el revelado anterior, que solo
 * bajaba la luz y conservaba el tono quemado, dejaba la arena clara y pálida). Tamanrasset no entra en el ajuste: ΔE 22,7 → 4,6.
 * Filas r, g, b; columnas log(μ+8) r g b, desvío del píxel log(c+8) − log(μ+8) r g b, 1 (calibrar_color_campo.rasgos_quemado):
 * el desvío lleva su propia pendiente porque el rojo topado del píxel no dice lo mismo que en una foto sin quemar (con la
 * pendiente fija del revelado, la tesela de erg de Tamanrasset salía G/R 0,92 y saturación 0,33 frente a 0,87 · 0,42 de Esri).
 * Se mezcla con la ganancia del grupo por `quemado(μ)`.
 */
export const K_QUEMADO = [
  [0.14155, 0.70194, 0.08609, -0.73, 1.48947, 0.10914, -5.54063],
  [0.0961, -0.17704, 0.15021, -0.30427, 0.01978, 0.61973, -0.85521],
  [0.05525, -0.05208, -0.27708, -0.26575, 0.10499, 0.4998, 0.91868],
];
/** Pendiente del desvío de UN campo frente a su región (real sobre EOX, dentro de cada sitio, campo abierto): luz y croma. */
export const CAMPO_UNICO = {luz: 0.1573, croma: 0.0729};
export const ENCOGE_CROMA = 0.3;
export const DESPL = 8;
export const ZR = 7, SIGMA_R = 2;
/** Último nivel con foto propia de EOX (servidor/hiperreal-teselas.mjs): más cerca, MapLibre la amplía. */
const Z_FOTO = 14;

export const reveladoDisponible = () => !!jpeg;

/** RGB (Float32Array 256 × 256 × 3) de una tesela EOX, o null. */
const decodificar = (b) => {
  if (!b) return null;
  let rgb = null, w = 0, h = 0, canales = 3;
  if (b[0] === 0x89) { const p = leerPng(b); if (!p) return null; rgb = p.rgb; w = p.w; h = p.h; }
  else if (jpeg) { const d = jpeg.decode(b, {useTArray: true, formatAsRGBA: false}); rgb = d.data; w = d.width; h = d.height; canales = d.data.length / (w * h); }
  if (!rgb || w !== 256 || h !== 256) return null;
  const out = new Float32Array(256 * 256 * 3);
  for (let q = 0; q < 65536; q++) for (let k = 0; k < 3; k++) out[q * 3 + k] = rgb[q * canales + k];
  return out;
};
const fotos = new Map();
const fotoEox = (z, x, y) => {
  const k = `${z}/${x}/${y}`;
  if (!fotos.has(k)) {
    fotos.set(k, teselaHiperreal(z, x, y).then(decodificar, () => null));
    if (fotos.size > 64) fotos.delete(fotos.keys().next().value);
  }
  return fotos.get(k);
};

/** Núcleo gaussiano de σ 2 px truncado a 4σ (como scipy.ndimage.gaussian_filter), bordes repetidos. */
const NUCLEO = (() => {
  const r = Math.round(4 * SIGMA_R), k = [];
  for (let i = -r; i <= r; i++) k.push(Math.exp(-(i * i) / (2 * SIGMA_R * SIGMA_R)));
  const s = k.reduce((a, b) => a + b, 0);
  return k.map((v) => v / s);
})();
const desenfocar = (a, W, canales) => {
  const r = (NUCLEO.length - 1) / 2, tmp = new Float32Array(a.length), out = new Float32Array(a.length);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) for (let c = 0; c < canales; c++) {
    let s = 0;
    for (let d = -r; d <= r; d++) s += NUCLEO[d + r] * a[(j * W + Math.min(W - 1, Math.max(0, i + d))) * canales + c];
    tmp[(j * W + i) * canales + c] = s;
  }
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) for (let c = 0; c < canales; c++) {
    let s = 0;
    for (let d = -r; d <= r; d++) s += NUCLEO[d + r] * tmp[(Math.min(W - 1, Math.max(0, j + d)) * W + i) * canales + c];
    out[(j * W + i) * canales + c] = s;
  }
  return out;
};

/**
 * Luz regional de la tierra alrededor de la tesela z7 (x7, y7): mosaico 3 × 3 de EOX z7 promediado solo sobre la tierra de
 * WorldCover (el mar de una costa no oscurece la luz de la tierra) y desenfocado σ 2 px. Float32Array 768 × 768 × 3, o null.
 * Una tesela de la cobertura cae siempre en la del centro y el núcleo (8 px) no llega al borde del mosaico: dos teselas
 * vecinas con otro centro leen exactamente la misma luz en su junta.
 */
const regionales = new Map();
export const luzRegional = (x7, y7, clasesDe) => {
  const k = `${x7}/${y7}`;
  if (!regionales.has(k)) {
    regionales.set(k, (async () => {
      const n = 2 ** ZR, W = 768;
      const m = new Float32Array(W * W * 3), t = new Float32Array(W * W);
      const ts = [];
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) ts.push([(x7 + i + n) % n, Math.min(n - 1, Math.max(0, y7 + j)), i, j]);
      const datos = await Promise.all(ts.map(async ([x, y]) => [await fotoEox(ZR, x, y), await clasesDe(ZR, x, y).catch(() => null)]));
      for (let q = 0; q < 9; q++) {
        const [f, cl] = datos[q], [, , i, j] = ts[q];
        if (!f || !cl) return null;
        for (let jj = 0; jj < 256; jj++) for (let ii = 0; ii < 256; ii++) {
          let s = 0;
          for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const c = cl[(2 * jj + b) * 512 + 2 * ii + a]; s += c > 0 && c !== 255 ? 0.25 : 0; }
          const o = ((j + 1) * 256 + jj) * W + (i + 1) * 256 + ii, p = jj * 256 + ii;
          t[o] = s;
          for (let c = 0; c < 3; c++) m[o * 3 + c] = f[p * 3 + c] * s;
        }
      }
      const mb = desenfocar(m, W, 3), tb = desenfocar(t, W, 1);
      for (let o = 0; o < W * W; o++) { const d = Math.max(tb[o], 1e-3); for (let c = 0; c < 3; c++) mb[o * 3 + c] /= d; }
      return mb;
    })().catch(() => null));
    if (regionales.size > 12) regionales.delete(regionales.keys().next().value);
  }
  return regionales.get(k);
};

const NOMBRES = Object.keys(GRUPOS_REVELADO);
/**
 * Color revelado de un píxel de EOX `c` (0–255) con la luz regional `mu` y los pesos `wg` de cada grupo (en el orden de
 * GRUPOS_REVELADO; se normalizan; sin ninguno, el abierto): en `out` (0–255). La luz del píxel frente a su región va con pendiente
 * 1 (el contraste entre campos es dato) y su croma frente a la región ×(1 − ENCOGE_CROMA); la ganancia de cada grupo se mezcla
 * en log.
 */
export const revelar = (c, mu, wg = null, out = [0, 0, 0], encoge = ENCOGE_CROMA) => {
  const lm = [Math.log(mu[0] + DESPL), Math.log(mu[1] + DESPL), Math.log(mu[2] + DESPL)];
  const d = [Math.log(c[0] + DESPL) - lm[0], Math.log(c[1] + DESPL) - lm[1], Math.log(c[2] + DESPL) - lm[2]];
  const l = (d[0] + d[1] + d[2]) / 3;
  let sw = 0;
  if (wg) for (const v of wg) sw += v;
  const g = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    NOMBRES.forEach((n, q) => {
      const w = sw > 1e-6 ? wg[q] / sw : n === 'abierto' ? 1 : 0;
      if (w > 0) { const K = K_REVELADO[n][k]; g[k] += w * (K[0] * lm[0] + K[1] * lm[1] + K[2] * lm[2] + K[3]); }
    });
  }
  // Región de EOX quemada (luz regional con un canal en Q0–Q1: la arena del Sahara, 253, 213, 139): la ganancia de los grupos
  // (calibrada sin muestras quemadas) cede a la medida en los desiertos quemados (K_QUEMADO). Antes ahí solo se corregía la luz y
  // se conservaba el tono quemado de EOX: la arena de Tamanrasset salía clara y amarilla pálida. Se mide en la luz REGIONAL
  // (~3 km, lisa): medido en el píxel, la arena salía a manchas de 150–300 m (quemadas y sin quemar).
  // Solo en la región quemada CÁLIDA (arena): un casquete o un glaciar también quema la luz regional, y allí la ganancia del grupo
  // sigue solo en la luz (su media) con el tono de la foto, como antes.
  const qm = quemado(mu), cq = calido(mu), gm = (g[0] + g[1] + g[2]) / 3, e = encoge;
  for (let k = 0; k < 3; k++) {
    // Rasgos: luz regional (log μ), desvío del píxel frente a ella (d, con su propia pendiente: el rojo topado no dice lo mismo
    // que en una foto sin quemar) y 1 (calibrar_color_campo.rasgos_quemado).
    const K = K_QUEMADO[k], gq = qm > 0 ? K[0] * lm[0] + K[1] * lm[1] + K[2] * lm[2] + K[3] * d[0] + K[4] * d[1] + K[5] * d[2] + K[6] : 0;
    const gk = g[k] + qm * (cq * (gq - g[k]) + (1 - cq) * (gm - g[k]));
    out[k] = Math.max(0, Math.min(255, Math.exp(lm[k] + l + (d[k] - l) * (1 - e) + gk) - DESPL));
  }
  return out;
};
/** Cuánto está quemada una luz de EOX (la regional): 0 con todos los canales bajo Q0, 1 desde Q1 (rampa suave). */
// 22-12 (sahara-ocre): la rampa empieza en 215 (antes 225–248). Con K_QUEMADO medido, Tamanrasset (μ 240, 191, 125: q 0,73 con
// la de antes) llevaba aún un cuarto de la ganancia del suelo escaso, calibrada sin arena quemada: arena gris y clara (dejando fuera
// cada desierto, ΔE 7,6 → 7,0; Tamanrasset 10,6 → 5,1). Konya y Atacama (μ 215–235, sitios de la calibración del suelo escaso)
// también se acercan a su foto (ΔE 8,9 → 2,8 y 7,7 → 1,7); Namibia se aleja algo (4,9 → 5,7).
export const Q0 = 215, Q1 = 240;
/** Cuánto es cálida (arena) una luz regional: 0 con el azul a ≤ 5 % bajo el rojo (nieve, hielo), 1 desde el 20 % (los desiertos
 * quemados medidos, 25–50 %). */
export const calido = (c) => { const t = Math.max(0, Math.min(1, ((c[0] - c[2]) / Math.max(c[0], 1) - 0.05) / 0.15)); return t * t * (3 - 2 * t); };
export const quemado = (c) => { const t = Math.max(0, Math.min(1, (Math.max(c[0], c[1], c[2]) - Q0) / (Q1 - Q0))); return t * t * (3 - 2 * t); };

/** Color que enseña MapLibre de una foto con raster-saturation `sat` y raster-contrast `con` (src/render/raster: mismo orden). */
export const ajusteMapLibre = (c, sat = 0, con = 0, out = [0, 0, 0]) => {
  const fs = sat > 0 ? 1 - 1 / (1.001 - sat) : -sat, fc = con > 0 ? 1 / (1 - con) : 1 + con;
  const m = (c[0] + c[1] + c[2]) / 765;
  for (let k = 0; k < 3; k++) { let v = c[k] / 255; v += (m - v) * fs; v = (v - 0.5) * fc + 0.5; out[k] = Math.max(0, Math.min(255, v * 255)); }
  return out;
};

/**
 * Capa «sobre la foto» que lleva cada píxel de `abajo` a `meta`: el alfa más pequeño (cuantizado a 1/255 hacia arriba, para
 * que el color quepa en 0–255) y su color. Devuelve [r, g, b, a8].
 */
export const sobreFoto = (abajo, meta, out = [0, 0, 0, 0]) => {
  let a = 0;
  for (let k = 0; k < 3; k++) {
    const d = meta[k] - abajo[k];
    if (d > 0) a = Math.max(a, d / Math.max(1e-6, 255 - abajo[k]));
    else if (d < 0) a = Math.max(a, -d / Math.max(1e-6, abajo[k]));
  }
  const a8 = Math.min(255, Math.ceil(a * 255 - 1e-6));
  if (a8 <= 0) { out[0] = out[1] = out[2] = out[3] = 0; return out; }
  const af = a8 / 255;
  for (let k = 0; k < 3; k++) out[k] = Math.max(0, Math.min(255, Math.round(abajo[k] + (meta[k] - abajo[k]) / af)));
  out[3] = a8;
  return out;
};

/**
 * Foto EOX que pinta el navegador debajo de la tesela (z, x, y) de 256 px, píxel a píxel: hasta z14 la propia tesela; más
 * cerca, la z14 que la contiene ampliada en bilineal con el borde repetido (como MapLibre, que no muestrea entre teselas).
 */
export const fotoBajoTesela = async (z, x, y) => {
  if (z <= Z_FOTO) return fotoEox(z, x, y);
  const d = 2 ** (z - Z_FOTO), f = await fotoEox(Z_FOTO, Math.floor(x / d), Math.floor(y / d));
  return f ? ampliar(f, z, x, y) : null;
};
/** La parte de la tesela (z, x, y) de una imagen 256 × 256 × 3 de su antepasada z14, en bilineal con el borde repetido. */
const ampliar = (f, z, x, y) => {
  const d = 2 ** (z - Z_FOTO), out = new Float32Array(65536 * 3), ox = (x % d) * 256, oy = (y % d) * 256;
  for (let j = 0; j < 256; j++) {
    const Y = Math.max(0, Math.min(255, (oy + j + 0.5) / d - 0.5)), j0 = Math.min(254, Math.floor(Y)), v = Y - j0;
    for (let i = 0; i < 256; i++) {
      const X = Math.max(0, Math.min(255, (ox + i + 0.5) / d - 0.5)), i0 = Math.min(254, Math.floor(X)), u = X - i0;
      for (let c = 0; c < 3; c++) {
        const p = (a, b) => f[(b * 256 + a) * 3 + c];
        out[(j * 256 + i) * 3 + c] = (p(i0, j0) * (1 - u) + p(i0 + 1, j0) * u) * (1 - v) + (p(i0, j0 + 1) * (1 - u) + p(i0 + 1, j0 + 1) * u) * v;
      }
    }
  }
  return out;
};

/**
 * Un solo campo a escala de calle (22-12, tercera vuelta del juez: Járkov z17 salía caqui y claro, G/R 0,94 y luz 0,45 frente a
 * 1,11 y 0,35 de Esri). Medido dentro de cada sitio de cultivo (execution/calibrar_color_campo.py, muestras de ~40 m de campo
 * abierto): el desvío de un campo frente a su región en EOX 2016 apenas predice el de la foto real de hoy (correlación 0,09;
 * pendiente de la luz `CAMPO_UNICO.luz`, de la croma `CAMPO_UNICO.croma`): cada foto es de otra fecha y el barbecho de 2016 es
 * hoy un sembrado. Con muchos campos en cuadro (z ≤ 15) lo que importa es el MOSAICO (la dispersión, que es la real); con uno
 * solo en cuadro (z ≥ 17) lo que importa es SU color, y el mejor que se puede dar es el de su región más ese desvío por la
 * pendiente medida (el estimador de menor error). El campo bajo el z17 del barrido era un barbecho en EOX (86, 84, 70: G/R 0,98,
 * ×1,4 la luz de su región). Solo el desvío a escala de campo (EOX desenfocada σ `SIGMA_CAMPO` px de z14 ≈ 30 m) y solo en el
 * campo abierto; el detalle más fino (lindes, rodadas) se queda entero. Rampa entre z15 (nada: la vista z14 pide teselas z15) y z17.
 */
export const SIGMA_CAMPO = 3;
const NUCLEO_CAMPO = (() => {
  const r = 4 * SIGMA_CAMPO, k = [];
  for (let i = -r; i <= r; i++) k.push(Math.exp(-(i * i) / (2 * SIGMA_CAMPO * SIGMA_CAMPO)));
  const t = k.reduce((a, b) => a + b, 0);
  return k.map((v) => v / t);
})();
const campos = new Map();
/** EOX z14 desenfocada σ SIGMA_CAMPO px con sus 8 vecinas (sin costuras en las juntas): Float32Array 256 × 256 × 3, o null. */
const campoZ14 = (x, y) => {
  const k = `${x}/${y}`;
  if (!campos.has(k)) {
    campos.set(k, (async () => {
      const n = 2 ** Z_FOTO, R = (NUCLEO_CAMPO.length - 1) / 2, W = 256 + 2 * R;
      const ts = await Promise.all([-1, 0, 1].flatMap((dj) => [-1, 0, 1].map((di) => fotoEox(Z_FOTO, (x + di + n) % n, Math.min(n - 1, Math.max(0, y + dj))))));
      if (!ts[4]) return null;
      const m = new Float32Array(W * W * 3);
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
        const X = i - R, Y = j - R, di = X < 0 ? -1 : X >= 256 ? 1 : 0, dj = Y < 0 ? -1 : Y >= 256 ? 1 : 0;
        const t = ts[(dj + 1) * 3 + di + 1] ?? ts[4], xx = t === ts[4] ? Math.min(255, Math.max(0, X)) : X - di * 256, yy = t === ts[4] ? Math.min(255, Math.max(0, Y)) : Y - dj * 256;
        for (let c = 0; c < 3; c++) m[(j * W + i) * 3 + c] = t[(yy * 256 + xx) * 3 + c];
      }
      const tmp = new Float32Array(W * 256 * 3), out = new Float32Array(65536 * 3);
      for (let j = 0; j < W; j++) for (let i = 0; i < 256; i++) for (let c = 0; c < 3; c++) {
        let a = 0;
        for (let d = 0; d < NUCLEO_CAMPO.length; d++) a += NUCLEO_CAMPO[d] * m[(j * W + i + d) * 3 + c];
        tmp[(j * 256 + i) * 3 + c] = a;
      }
      for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) for (let c = 0; c < 3; c++) {
        let a = 0;
        for (let d = 0; d < NUCLEO_CAMPO.length; d++) a += NUCLEO_CAMPO[d] * tmp[((j + d) * 256 + i) * 3 + c];
        out[(j * 256 + i) * 3 + c] = a;
      }
      return out;
    })().catch(() => null));
    if (campos.size > 16) campos.delete(campos.keys().next().value);
  }
  return campos.get(k);
};
/** Peso del «campo único» al nivel z: 0 hasta z15, 1 desde z17. */
export const pesoCampoUnico = (z) => Math.max(0, Math.min(1, (z - 15) / 2));
/** Campo bajo la tesela (z, x, y) (la EOX z14 desenfocada a escala de campo, ampliada como la foto), o null. */
export const campoBajoTesela = async (z, x, y) => {
  if (z <= Z_FOTO) return null;
  const d = 2 ** (z - Z_FOTO), f = await campoZ14(Math.floor(x / d), Math.floor(y / d));
  return f ? ampliar(f, z, x, y) : null;
};
/** Color de EOX con el desvío de su campo frente a la región llevado a la pendiente medida (`f` = peso del campo único). */
export const campoUnico = (c, campo, mu, f, out = [0, 0, 0]) => {
  if (f <= 0) { out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; return out; }
  const dc = [0, 1, 2].map((k) => Math.log(campo[k] + DESPL) - Math.log(mu[k] + DESPL)), l = (dc[0] + dc[1] + dc[2]) / 3;
  for (let k = 0; k < 3; k++) {
    const nuevo = l * (1 - f * (1 - CAMPO_UNICO.luz)) + (dc[k] - l) * (1 - f * (1 - CAMPO_UNICO.croma));
    out[k] = Math.max(0, Math.min(255, (c[k] + DESPL) * Math.exp(nuevo - dc[k]) - DESPL));
  }
  return out;
};

/** Clase de WorldCover que se revela: toda la tierra (humedal y manglar incluidos) salvo la nieve y el hielo (7: fuera de lo
 * medido, su foto no tiene ese sesgo y se quemaría), sin el agua (0) ni lo que no tiene dato (255). */
export const claseRevelada = (k, nieve = false) => k > 0 && k !== 255 && (nieve || k !== 7);
/** Radio del fundido del peso: ~25 m de Mercator (16 m a 50°), en píxeles de clase (512 por tesela) al nivel z. */
export const radioPeso = (z) => Math.max(1, Math.round((512 * 25) / (40075016.686 / 2 ** z)));

/**
 * Peso del revelado de cada píxel de 256 de una tesela con clases 512 × 512 de WorldCover (Float32Array 65536): la fracción
 * de tierra revelada en una ventana de ±radioPeso(z). Con el peso de la celda (corte duro), las charcas de una celda de 10 m de
 * WorldCover quedaban SIN revelar: cuadros oscuros de borde recto en el campo revelado a z17 (y con el humedal y el manglar
 * fuera, cuadros junto al bosque). Fundido a 25 m, una charca suelta se revela casi entera y un lago grande no, con borde blando.
 */
export const pesosRevelado = (clases, z, vecinas = null, nieve = false) => ventanaClases(clases, z, vecinas, (k) => claseRevelada(k, nieve));

/** Fracción de las clases que cumplen `es` en la ventana ±radioPeso(z) de cada píxel de 256 (con las teselas vecinas). */
export const ventanaClases = (clases, z, vecinas, es) => {
  // `vecinas`: clases de las 8 teselas de alrededor (índice (dj + 1) * 3 + di + 1; null donde falten): la ventana cruza el borde
  // con el dato de la vecina, así las dos teselas dan el mismo peso en su junta (recortada al borde, salía una costura recta).
  const N = 512, r = radioPeso(z), M = N + 2 * r, I = new Float64Array((M + 1) * (M + 1)), C = new Float64Array((M + 1) * (M + 1));
  for (let j = 0; j < M; j++) {
    let fila = 0, cuenta = 0;
    for (let i = 0; i < M; i++) {
      const X = i - r, Y = j - r, di = X < 0 ? -1 : X >= N ? 1 : 0, dj = Y < 0 ? -1 : Y >= N ? 1 : 0;
      const t = di === 0 && dj === 0 ? clases : vecinas?.[(dj + 1) * 3 + di + 1];
      if (t) { cuenta++; fila += es(t[(Y - dj * N) * N + X - di * N]) ? 1 : 0; }
      I[(j + 1) * (M + 1) + i + 1] = I[j * (M + 1) + i + 1] + fila;
      C[(j + 1) * (M + 1) + i + 1] = C[j * (M + 1) + i + 1] + cuenta;
    }
  }
  const caja = (A, x0, y0, x1, y1) => A[y1 * (M + 1) + x1] - A[y0 * (M + 1) + x1] - A[y1 * (M + 1) + x0] + A[y0 * (M + 1) + x0];
  const w = new Float32Array(65536);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const cx = 2 * i + 1 + r, cy = 2 * j + 1 + r;
    w[j * 256 + i] = caja(I, cx - r, cy - r, cx + r, cy + r) / Math.max(1, caja(C, cx - r, cy - r, cx + r, cy + r));
  }
  return w;
};

/**
 * Pone el revelado DEBAJO del grano ya pintado (`rgba`, RGBA 256 × 256 que va sobre la foto) en la tierra de la tesela, con el
 * peso de `pesosRevelado`.
 * `fa` = [saturación, contraste] de la foto en el estilo. Devuelve false si falta la foto o la luz regional (se deja igual).
 */
export const aplicarRevelado = async (rgba, clases, z, x, y, {fa = [0, 0], clasesDe, encoge = ENCOGE_CROMA} = {}) => {
  if (!jpeg || z < ZR) return false;
  const s7 = 2 ** (z - ZR), x7 = Math.floor(x / s7), y7 = Math.floor(y / s7);
  const fu = pesoCampoUnico(z);
  const [foto, reg, campo] = await Promise.all([fotoBajoTesela(z, x, y), luzRegional(x7, y7, clasesDe), fu > 0 ? campoBajoTesela(z, x, y) : null]);
  if (!foto || !reg) return false;
  const n = 2 ** z, vecinas = await Promise.all([-1, 0, 1].flatMap((dj) => [-1, 0, 1].map((di) =>
    (di || dj) && y + dj >= 0 && y + dj < n ? clasesDe(z, (x + di + n) % n, y + dj).catch(() => null) : null)));
  // La «nieve» de WorldCover en un desierto cálido es arena clara mal clasificada (Tamanrasset z17: manchas amarillas de 10 m sin
  // revelar): donde la luz regional no es la de la nieve (azul ≥ rojo), la clase 7 se revela como la tierra.
  const pesos = pesosRevelado(clases, z, vecinas), pesosN = pesosRevelado(clases, z, vecinas, true);
  // Fracción de cada grupo (fundida como el peso: sin bordes de 10 m entre el revelado del bosque y el del campo); la «nieve» del
  // desierto cuenta como suelo escaso.
  const fr = NOMBRES.map((n) => ventanaClases(clases, z, vecinas, (k) => GRUPOS_REVELADO[n].includes(k)));
  const frN = ventanaClases(clases, z, vecinas, (k) => k === 7);
  const wg = [0, 0, 0, 0], iEsc = NOMBRES.indexOf('escaso'), iAb = NOMBRES.indexOf('abierto');
  const W = 768, c = [0, 0, 0], disp = [0, 0, 0], mu = [0, 0, 0], t = [0, 0, 0], meta = [0, 0, 0], capa = [0, 0, 0, 0];
  for (let j = 0; j < 256; j++) {
    const py = Math.max(0, Math.min(W - 1.001, ((y - (y7 - 1) * s7) * 256 + j + 0.5) / s7 - 0.5));
    const j0 = Math.floor(py), v = py - j0;
    for (let i = 0; i < 256; i++) {
      const q0 = j * 256 + i;
      if (pesosN[q0] <= 0) continue;
      const px = Math.max(0, Math.min(W - 1.001, ((x - (x7 - 1) * s7) * 256 + i + 0.5) / s7 - 0.5));
      const i0 = Math.floor(px), u = px - i0;
      for (let k = 0; k < 3; k++) {
        const p = (a, b) => reg[(b * W + a) * 3 + k];
        mu[k] = (p(i0, j0) * (1 - u) + p(i0 + 1, j0) * u) * (1 - v) + (p(i0, j0 + 1) * (1 - u) + p(i0 + 1, j0 + 1) * u) * v;
      }
      const w = mu[2] >= mu[0] ? pesos[q0] : pesosN[q0];
      if (w <= 0) continue;
      const q = q0;
      for (let k = 0; k < 3; k++) c[k] = foto[q * 3 + k];
      ajusteMapLibre(c, fa[0], fa[1], disp);
      // Un solo campo en cuadro: su desvío de 2016 frente a la región, a la pendiente medida (solo en el campo abierto).
      const fa0 = campo ? fu * fr[iAb][q0] : 0;
      if (fa0 > 0) campoUnico(c, [campo[q * 3], campo[q * 3 + 1], campo[q * 3 + 2]], mu, fa0, c);
      for (let g = 0; g < NOMBRES.length; g++) wg[g] = fr[g][q0];
      if (mu[2] < mu[0]) wg[iEsc] += frN[q0];
      revelar(c, mu, wg, t, encoge);
      for (let k = 0; k < 3; k++) meta[k] = disp[k] + (t[k] - disp[k]) * w;
      sobreFoto(disp, meta, capa);
      if (!capa[3]) continue;
      // El grano (`rgba`) va ENCIMA del revelado: operador «sobre» de dos capas en una.
      const o = q * 4, ag = rgba[o + 3] / 255, ar = capa[3] / 255, A = ag + ar * (1 - ag);
      for (let k = 0; k < 3; k++) rgba[o + k] = Math.max(0, Math.min(255, Math.round((rgba[o + k] * ag + capa[k] * ar * (1 - ag)) / A)));
      rgba[o + 3] = Math.max(0, Math.min(255, Math.round(A * 255)));
    }
  }
  return true;
};
