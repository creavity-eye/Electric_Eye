// Elevación del sombreado de detalle (fuente `dem-detalle` de src/estilos.ts: hillshade del atlas, relieve nítido de los
// estilos de imagen, altitud del hipsométrico). Es el Terrarium de AWS de siempre, pero sin tierra falsa en el MAR.
// Defecto (barrido global 14-11, atlas de Nuuk a z17, «escalones blandos de ~50 px junto a la costa»): por encima de 60° N
// Terrarium no tiene SRTM y rellena con modelos gruesos ampliados; en el fiordo de Nuuk, donde OpenStreetMap dice mar, da
// 5–26 m de «cota» con pendientes de hasta 0,4 m/px (medido con las teselas z14 5838/4350–4351 y la orilla de OSM de
// servidor/costa-teselas.mjs). El sombreado exagerado del atlas dibujaba esas colinas de agua como bloques blandos del
// tamaño de una celda de z12 ampliada (~32 px a z17).
// Arreglo en el dato: de z10 a z14 (donde hay orilla real de OSM) la cota positiva se quita donde la distancia con signo al
// mar de OSM pasa de ORILLA_M (fundido de ORILLA_M a 2·ORILLA_M: sin un acantilado nuevo en la orilla); la batimetría
// negativa se conserva y la tierra no cambia ni un bit. Fuera de ese rango, o sin orilla (sin red), Terrarium tal cual.
// Prueba: scripts/prueba-dem-mar.mjs (sin navegador; caso real de Nuuk y una tesela sin costa idéntica byte a byte).
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {COSTA_Z, decodificarDistancia, teselaCosta} from './costa-teselas.mjs';
import {escribirPng, leerPng, mascaraMar} from './gebco-teselas.mjs';
import {rutaDatosGrandes} from './datos-grandes.mjs';

const URL_TERRARIUM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
/**
 * Bytes de la tesela Terrarium (caché compartida con servidor/relieve-luz.mjs). Antes el navegador la pedía directamente a
 * AWS, también en las pruebas con EE_HIPERREAL_SIN_RED (que solo corta la foto del hiperreal): aquí igual; solo
 * EE_SIN_RED=1 deja sin red. null si no hay.
 */
const bytesTerrarium = async (z, x, y) => {
  const f = join(rutaDatosGrandes('terrarium'), 'terrarium', String(z), String(x), `${y}.png`);
  if (existsSync(f)) return readFileSync(f);
  if (process.env.EE_SIN_RED === '1') return null;
  for (const espera of [0, 800, 2500]) {
    if (espera) await new Promise((ok) => setTimeout(ok, espera));
    try {
      const r = await fetch(URL_TERRARIUM.replace('{z}', z).replace('{x}', x).replace('{y}', y), {signal: AbortSignal.timeout(30000)});
      if (r.status === 404 || r.status === 403) return null;
      if (!r.ok) continue;
      const b = Buffer.from(await r.arrayBuffer());
      if (!leerPng(b)) return null;
      mkdirSync(dirname(f), {recursive: true});
      writeFileSync(`${f}.${process.pid}.tmp`, b);
      renameSync(`${f}.${process.pid}.tmp`, f);
      return b;
    } catch { /* red: se reintenta */ }
  }
  return null;
};

/** Metros mar adentro desde los que el relieve se aplana (con fundido hasta el doble). */
export const ORILLA_M = 12;

/**
 * Quita la cota positiva del mar: `e` (Float32Array n²) en metros, `costa` el PNG {w, h, rgb} de la orilla de la MISMA
 * tesela (servidor/costa-teselas.mjs, lado w). Devuelve cuántos píxeles cambió. Puro (lo usa la prueba).
 */
export const aplanarMar = (e, n, costa) => {
  const w = costa.w;
  let cambiados = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    // Distancia en el centro del píxel de la elevación (bilineal sobre la tesela de costa, que puede ser de otro lado).
    const fx = Math.min(w - 1, Math.max(0, ((i + 0.5) / n) * w - 0.5)), fy = Math.min(w - 1, Math.max(0, ((j + 0.5) / n) * w - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(w - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
    const r = (x, y) => costa.rgb[3 * (y * w + x)];
    const v = (r(x0, y0) * (1 - tx) + r(x1, y0) * tx) * (1 - ty) + (r(x0, y1) * (1 - tx) + r(x1, y1) * tx) * ty;
    const d = decodificarDistancia(v);
    if (d <= ORILLA_M) continue;
    const k = Math.min(1, (d - ORILLA_M) / ORILLA_M);
    const p = j * n + i;
    if (e[p] > 0) { e[p] -= k * e[p]; cambiados++; }
  }
  return cambiados;
};

const decodificar = (png) => {
  const v = new Float32Array(png.w * png.h);
  for (let i = 0; i < v.length; i++) v[i] = png.rgb[3 * i] * 256 + png.rgb[3 * i + 1] + png.rgb[3 * i + 2] / 256 - 32768;
  return v;
};
const codificar = (e) => {
  const rgb = Buffer.alloc(e.length * 3);
  for (let i = 0; i < e.length; i++) {
    const v = Math.max(0, Math.min(65535.99, e[i] + 32768));
    const ent = Math.floor(v);
    rgb[3 * i] = ent >> 8; rgb[3 * i + 1] = ent & 255; rgb[3 * i + 2] = Math.min(255, Math.floor((v - ent) * 256));
  }
  return rgb;
};

/**
 * ¿Hay mar de Natural Earth en la tesela o en las dos de alrededor (5 × 5)? Tierra adentro no se pide la orilla de OSM (son
 * 9 teselas vectoriales y una distancia exacta por tesela: ~1,6 s en los Alpes) y la tesela sale de Terrarium tal cual. El
 * margen de dos teselas (≥ 8 km a z12 y 64° N) cubre el error de la costa de Natural Earth y los fiordos que no recoge.
 */
export const cercaDelMar = (z, x, y) => {
  const n = 2 ** z;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const ty = y + dy;
    if (ty < 0 || ty >= n) continue;
    const m = mascaraMar(z, (((x + dx) % n) + n) % n, ty, 8, 8);
    if (!m || m.some((v) => v)) return true;
  }
  return false;
};

const mem = new Map();
/** Tesela Terrarium (PNG) de `dem-detalle` con el mar aplanado; null sin Terrarium (el cliente recibe 204). */
export const teselaDem = async (z, x, y) => {
  if (!(z >= 0 && z <= 15 && x >= 0 && y >= 0 && x < 2 ** z && y < 2 ** z)) return null;
  const k = `${z}/${x}/${y}`;
  if (mem.has(k)) return mem.get(k);
  const p = (async () => {
    const bytes = await bytesTerrarium(z, x, y);
    const png = bytes ? leerPng(bytes) : null;
    if (!png) return null;
    const e = decodificar(png);
    if (z >= COSTA_Z[0] && z <= COSTA_Z[1] && cercaDelMar(z, x, y)) {
      const b = await teselaCosta(z, x, y).catch(() => null);
      const costa = b ? leerPng(b) : null;
      if (costa && aplanarMar(e, png.w, costa) > 0) return escribirPng(png.w, png.h, codificar(e));
    }
    // Sin cambios: los bytes de Terrarium tal cual.
    return bytes;
  })();
  mem.set(k, p);
  while (mem.size > 256) mem.delete(mem.keys().next().value);
  p.then((v) => { if (!v) mem.delete(k); }, () => mem.delete(k));
  return p;
};
