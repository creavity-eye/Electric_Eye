// Batimetría del estilo Hiperreal (src/estilos.ts, fuente 'gebco'): teselas Terrarium z0–7.
//  1. Las locales de GEBCO_2025 (scripts/preparar-hiperreal.mjs → $EE_DATOS_GRANDES/gebco), si están.
//  2. Si no (el caso normal en un PC recién instalado: GEBCO pesa 7,5 GB), las Terrarium de AWS (Mapzen/Tilezen
//     «Terrain Tiles»: GEBCO, ETOPO1 y SRTM; ya las usa el relieve del mapa), bajo demanda y guardadas en
//     $EE_DATOS_GRANDES/gebco-aws. La tierra se aplana a +2 m como en las de GEBCO: el sombreado del fondo marino no
//     tiene que sombrear también la tierra de la foto.
// Antes, sin GEBCO local el servidor respondía 204 y el mar del estilo era un azul liso de punta a punta (queja de
// Necoclí → ISS, 10-11). Sin red y sin nada guardado: null (204) y aviso en la consola, nunca en silencio.
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {deflateSync, inflateSync} from 'node:zlib';
import {rutaDatosGrandes} from './datos-grandes.mjs';

const URL_AWS = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const MAX_ZOOM = 7;
const pendientes = new Map();
let ultimoAviso = 0;

// ── PNG mínimo (RGB/RGBA de 8 bits sin entrelazar, lo que sirve AWS) ─────────────────────────────────────────
const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc32 = (b) => {
  let c = -1;
  for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};
/** {w, h, rgb} de un PNG RGB(A) de 8 bits, o null si es de otro tipo. */
export const leerPng = (buf) => {
  if (buf.readUInt32BE(0) !== 0x89504e47) return null;
  let p = 8, w = 0, h = 0, tipo = 0, prof = 0, entre = 0;
  const idat = [];
  while (p < buf.length) {
    const n = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + n);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); prof = d[8]; tipo = d[9]; entre = d[12]; }
    else if (t === 'IDAT') idat.push(d);
    else if (t === 'IEND') break;
    p += 12 + n;
  }
  if (prof !== 8 || entre || (tipo !== 2 && tipo !== 6)) return null;
  const bpp = tipo === 6 ? 4 : 3, fila = w * bpp;
  const raw = inflateSync(Buffer.concat(idat));
  const px = Buffer.alloc(fila * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (fila + 1)], src = raw.subarray(y * (fila + 1) + 1, (y + 1) * (fila + 1));
    const o = y * fila;
    for (let i = 0; i < fila; i++) {
      const a = i >= bpp ? px[o + i - bpp] : 0, b = y ? px[o - fila + i] : 0, c = i >= bpp && y ? px[o - fila + i - bpp] : 0;
      let v = src[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[o + i] = v & 255;
    }
  }
  const rgb = Buffer.alloc(w * h * 3);
  for (let i = 0, j = 0; i < px.length; i += bpp, j += 3) { rgb[j] = px[i]; rgb[j + 1] = px[i + 1]; rgb[j + 2] = px[i + 2]; }
  return {w, h, rgb};
};
const trozo = (t, d) => {
  const n = Buffer.alloc(4); n.writeUInt32BE(d.length);
  const td = Buffer.concat([Buffer.from(t, 'latin1'), d]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td));
  return Buffer.concat([n, td, c]);
};
/** PNG RGB de 8 bits (filtro «ninguno»). */
export const escribirPng = (w, h, rgb) => {
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), trozo('IHDR', ih), trozo('IDAT', deflateSync(raw)), trozo('IEND', Buffer.alloc(0))]);
};
/** Terrarium: tierra (≥ 0 m) a +2 m, el fondo marino intacto. */
export const aplanarTierra = ({w, h, rgb}) => {
  for (let i = 0; i < rgb.length; i += 3) {
    if (rgb[i] * 256 + rgb[i + 1] + rgb[i + 2] / 256 - 32768 >= 0) { rgb[i] = 128; rgb[i + 1] = 2; rgb[i + 2] = 0; }
  }
  return escribirPng(w, h, rgb);
};

/** PNG Terrarium de la batimetría (GEBCO local, o AWS aplanada y guardada), o null. */
export const teselaGebco = async (z, x, y) => {
  if (!(z >= 0 && z <= MAX_ZOOM && x >= 0 && y >= 0 && x < 2 ** z && y < 2 ** z)) return null;
  const local = join(rutaDatosGrandes('gebco'), 'gebco', String(z), String(x), `${y}.png`);
  if (existsSync(local)) return readFileSync(local);
  const f = join(rutaDatosGrandes('gebco-aws'), 'gebco-aws', String(z), String(x), `${y}.png`);
  if (existsSync(f)) return readFileSync(f);
  if (process.env.EE_HIPERREAL_SIN_RED === '1') return null;
  const k = `${z}/${x}/${y}`;
  if (!pendientes.has(k)) {
    pendientes.set(k, (async () => {
      let motivo = '';
      try {
        for (const espera of [0, 1000, 3000]) {
          if (espera) await new Promise((ok) => setTimeout(ok, espera));
          try {
            const r = await fetch(URL_AWS.replace('{z}', z).replace('{x}', x).replace('{y}', y), {signal: AbortSignal.timeout(15000)});
            if (!r.ok) { motivo = `HTTP ${r.status}`; continue; }
            const png = leerPng(Buffer.from(await r.arrayBuffer()));
            if (!png) { motivo = 'PNG inesperado'; continue; }
            const b = aplanarTierra(png);
            mkdirSync(dirname(f), {recursive: true});
            writeFileSync(`${f}.tmp`, b);
            renameSync(`${f}.tmp`, f);
            return b;
          } catch (e) { motivo = String(e?.message ?? e).split('\n')[0]; }
        }
        if (Date.now() - ultimoAviso > 30000) {
          ultimoAviso = Date.now();
          console.warn(`  [hiperreal] Sin batimetría para ${k} (${motivo}): ese mar saldrá liso. Con red se descarga sola; sin red: node scripts/preparar-hiperreal.mjs · No bathymetry for ${k}.`);
        }
        return null;
      } finally {
        pendientes.delete(k);
      }
    })());
  }
  return pendientes.get(k);
};
