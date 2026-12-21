// Volumen construido de GHSL (JRC, GHS-BUILT-V R2023A 2020, 30″ ≈ 1 km, CC BY 4.0) para la luz urbana de noche.
// Losas de 10° en servidor/datos/volumen-ghsl (execution/preparar_volumen_ghsl.py; solo las lee el servidor, así no van a
// dist/): gris de 8 bits en log2, 8 pasos por octava. Aquí se leen y se dan como densidad (m³ por km²) en cualquier punto,
// con interpolación bilineal entre celdas.
// Y el volumen NO RESIDENCIAL (GHS-BUILT-V NRES, servidor/datos/volumen-ghsl-nres, 21-12, encargo midtown-chispas): dónde
// están las oficinas y el comercio (la luz blanca de los edificios), con la misma codificación.
import {existsSync, readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {leerPng} from './gebco-teselas.mjs';

const DATOS = join(dirname(fileURLToPath(import.meta.url)), 'datos');

/** Lector de una carpeta de losas de GHSL: {hay, densidad(lon, lat)} (m³ por km² de suelo). */
const capa = (carpeta) => {
  const DIR = join(DATOS, carpeta);
  let indice = null;
  const losas = new Map();
  const cargarIndice = () => {
    if (indice !== null) return indice;
    try {
      const j = JSON.parse(readFileSync(join(DIR, 'indice.json'), 'utf8'));
      j.hay = new Set(j.losas.map(([f, c]) => `${f}/${c}`));
      indice = j;
    } catch { indice = false; }
    return indice;
  };
  /** Losa (fila, col) como Float32Array de volumen por celda en m³ (sin la corrección de área por latitud: va por celda). */
  const losa = (f, c) => {
    const k = `${f}/${c}`;
    if (losas.has(k)) return losas.get(k);
    const ix = cargarIndice();
    let v = null;
    if (ix && ix.hay.has(k)) {
      const ruta = join(DIR, `f${f}c${c}.png`);
      const im = existsSync(ruta) ? leerPng(readFileSync(ruta)) : null;
      if (im) {
        v = new Float32Array(im.w * im.h);
        for (let i = 0; i < v.length; i++) {
          const q = im.rgb[i * 3];
          v[i] = q ? ix.escala * (2 ** (q / ix.pasos_octava) - 1) : 0;
        }
        v.w = im.w; v.h = im.h;
      }
    }
    losas.set(k, v);
    return v;
  };
  /** Volumen de la celda (fila, col) de la rejilla de GHSL, m³ por celda (0 fuera o bajo el umbral). */
  const celda = (r, c) => {
    const ix = cargarIndice();
    if (!ix || r < 0 || r >= ix.alto) return 0;
    c = ((c % ix.ancho) + ix.ancho) % ix.ancho;
    const L = ix.losa, a = losa(Math.floor(r / L), Math.floor(c / L));
    return a ? a[(r % L) * a.w + (c % L)] : 0;
  };
  /**
   * Densidad de volumen construido (m³ por km² de suelo) en (lon, lat): bilineal entre los centros de las celdas de 30″.
   * El área de una celda es (paso·111,32 km)² · cos(lat).
   */
  const densidad = (lon, lat) => {
    const ix = cargarIndice();
    if (!ix) return 0;
    const fx = (lon - ix.lon0) / ix.paso - 0.5, fy = (ix.lat0 - lat) / ix.paso - 0.5;
    const c0 = Math.floor(fx), r0 = Math.floor(fy), tx = fx - c0, ty = fy - r0;
    const v = (celda(r0, c0) * (1 - tx) + celda(r0, c0 + 1) * tx) * (1 - ty) + (celda(r0 + 1, c0) * (1 - tx) + celda(r0 + 1, c0 + 1) * tx) * ty;
    const km = ix.paso * 111.32;
    return v / (km * km * Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
  };
  return {hay: () => Boolean(cargarIndice()), densidad};
};

const TOTAL = capa('volumen-ghsl'), NRES = capa('volumen-ghsl-nres');
/** ¿Hay datos de volumen (las losas generadas)? Sin ellas la luz urbana sigue sin núcleo, como antes. */
export const hayVolumen = TOTAL.hay;
/** Densidad de volumen construido total (m³ por km² de suelo) en (lon, lat). */
export const densidadVolumen = TOTAL.densidad;
/** ¿Hay volumen no residencial (servidor/datos/volumen-ghsl-nres)? */
export const hayVolumenNres = NRES.hay;
/** Densidad de volumen construido NO residencial (oficinas, comercio, industria; m³ por km² de suelo) en (lon, lat). */
export const densidadVolumenNres = NRES.densidad;
