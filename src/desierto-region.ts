// Escena de desierto por el DATO del lugar (22-12, encargo tierra-desierto). La película (src/lente-mapa.ts) y el etalonaje
// de foto (src/curva-foto.ts) dejan la arena desnuda fuera de su compresión de croma cuando el cuadro ES un desierto, y lo
// medían por el color del propio cuadro (desiertoDe: la parte de la tierra de la muestra que es arena). En Tierra el plano
// de ciudad va encima de la foto (calles blancas, usos al 30 %): en Tamanrasset a z14 la muestra de la película daba un 40 %
// de arena (sin el plano, 97 %) y la arena salía comprimida y gris. Los colores del cuadro no separan esa escena de Marsella
// (46 % de garriga a z10); el dato sí: ESA WorldCover (public/data/coberturas-rejilla.png, 1/4°, la moda de cada celda) da
// la fracción de suelo desnudo (clase 60) de la tierra de la región: Tamanrasset, Atacama, Gobi y Leh 1,0, Riad 0,96, Dubái
// 0,89, Las Vegas 0,80; Marsella, Nuuk, Járkov, la selva del Congo, Necoclí, Cusco, Chamonix, Nueva York, Tokio, Manaos,
// Madrid y Almería 0,00 (medido el 22-12 con un radio de 2 celdas). La misma rampa que desiertoDe (nada hasta el 55 %,
// entera desde el 70 %). Por píxel sigue mandando arenaDesnuda: solo la arena ocre sale de la compresión.
import {rejillaCoberturas} from './coberturas.ts';
import {desiertoDe} from './lente-mapa.ts';
import {MATERIALES_TEJADO, tejadosRegion} from '../servidor/tejados-region.mjs';

/** Celdas de la rejilla de WorldCover (1440 × 720, equirectangular de 1/4°) e índice del suelo desnudo (src/coberturas.ts). */
export const REJILLA_W = 1440, REJILLA_H = 720, CLASE_DESNUDO = 6;
/** Radio de la ventana en celdas (2: 5 × 5 celdas, ~1,25°, unos 130 km). */
export const RADIO_REGION = 2;

const fraccionCelda = (rej: ArrayLike<number>, i: number, j: number, r: number) => {
  let tierra = 0, desnudo = 0;
  for (let dj = -r; dj <= r; dj++) {
    const jj = Math.max(0, Math.min(REJILLA_H - 1, j + dj));
    for (let di = -r; di <= r; di++) {
      const k = rej[jj * REJILLA_W + (((i + di) % REJILLA_W) + REJILLA_W) % REJILLA_W];
      if (!k) continue; // agua
      tierra++;
      if (k === CLASE_DESNUDO) desnudo++;
    }
  }
  return tierra ? desnudo / tierra : 0;
};

/**
 * Fracción de suelo desnudo de la tierra de la región alrededor de (lon, lat): la de la ventana de cada una de las cuatro
 * celdas más cercanas, interpolada en bilineal (sin saltos cuando la cámara cruza de una celda a otra).
 */
export const fraccionDesnudoRegion = (rej: ArrayLike<number>, lon: number, lat: number, r = RADIO_REGION) => {
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return 0;
  const x = ((((lon + 180) % 360) + 360) % 360) * 4 - 0.5, y = (90 - Math.max(-90, Math.min(90, lat))) * 4 - 0.5;
  const i0 = Math.floor(x), j0 = Math.floor(y), u = x - i0, v = y - j0;
  const f = (i: number, j: number) => fraccionCelda(rej, i, Math.max(0, Math.min(REJILLA_H - 1, j)), r);
  return (f(i0, j0) * (1 - u) + f(i0 + 1, j0) * u) * (1 - v) + (f(i0, j0 + 1) * (1 - u) + f(i0 + 1, j0 + 1) * u) * v;
};

/** Escena de desierto (0–1) del lugar con la rejilla dada. */
export const desiertoRegionDe = (rej: ArrayLike<number>, lon: number, lat: number) => desiertoDe(fraccionDesnudoRegion(rej, lon, lat));

/** Escena de desierto del lugar en el navegador (0 mientras la rejilla no ha llegado: el render la espera, src/exportar.ts). */
export const desiertoRegion = (lon?: number, lat?: number) => {
  if (lon == null || lat == null) return 0;
  const rej = rejillaCoberturas();
  return rej ? desiertoRegionDe(rej, lon, lat) : 0;
};

/**
 * Color medio de los tejados de la región (servidor/tejados-region.mjs: los materiales y sus pesos, medidos en ortofotos donde la
 * región tiene medida, como el Sahara central en Tamanrasset, In Salah, Djanet y Sebha): el color del casco de un pueblo.
 */
export const colorPuebloRegion = (lon: number, lat: number): [number, number, number] => {
  const R = tejadosRegion(lon, lat) as Record<string, number>, M = MATERIALES_TEJADO as Record<string, number[]>;
  const c = [0, 0, 0];
  let t = 0;
  for (const [m, w] of Object.entries(R)) { if (!M[m]) continue; for (let k = 0; k < 3; k++) c[k] += w * M[m][k]; t += w; }
  return c.map((v) => v / Math.max(t, 1e-9)) as [number, number, number];
};

/**
 * Los velos del plano de Tierra sobre la foto (usos al 30 %, tierra pisada al 35 %, huellas de los edificios) llevan la tierra
 * del estilo, un gris oliva (urbano 162, 159, 141): sobre la arena ocre la agrisaban (Tamanrasset z14: sin los usos, saturación
 * de la ventana 0,188 → 0,237) y la volvían verdosa (G/R 0,951 → 0,919). En un desierto, el velo de los usos (que cubre el casco)
 * va con la cromaticidad del casco de la región (`ref`, colorPuebloRegion) A LA MISMA LUZ (src/ciudad2d.ts
 * actualizarPlanoDesierto): el uso se sigue adivinando por la luz. Probado y descartado: un color fijo de arena (la mediana de la
 * foto de 25 desiertos del Sahara: Calama, gris, de 0,151 a 0,262 de saturación frente a 0,15 de su foto) y el color de la tierra
 * de la región (EOX a ~25 km revelada: Calama 0,217, la tierra del Atacama no es el color de su pueblo).
 */
/** `c` (#rrggbb) con la cromaticidad de `ref` (RGB 0–255) y su misma luz, a la parte `d` (0, sin `ref` o un color que no es hex: `c`). */
export const haciaSuelo = (c: string, d: number, ref: ArrayLike<number> | null) => {
  if (!(d > 0) || !ref || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const L = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2], Lr = 0.2126 * ref[0] + 0.7152 * ref[1] + 0.0722 * ref[2];
  if (!(Lr > 0)) return c;
  const t = Math.min(1, d);
  return `#${[0, 1, 2].map((k) => Math.max(0, Math.min(255, Math.round(v[k] + ((ref[k] * L) / Lr - v[k]) * t))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
};
