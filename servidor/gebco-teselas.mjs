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
  if (prof !== 8 || entre || (tipo !== 0 && tipo !== 2 && tipo !== 6)) return null;
  // Gris (tipo 0): se devuelve como RGB con los tres canales iguales.
  const bpp = tipo === 6 ? 4 : tipo === 2 ? 3 : 1, fila = w * bpp;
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
  if (bpp === 1) for (let i = 0, j = 0; i < px.length; i++, j += 3) { rgb[j] = rgb[j + 1] = rgb[j + 2] = px[i]; }
  else for (let i = 0, j = 0; i < px.length; i += bpp, j += 3) { rgb[j] = px[i]; rgb[j + 1] = px[i + 1]; rgb[j + 2] = px[i + 2]; }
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
// Máscara de mar real (public/data/oceano.geojson, Natural Earth, en celdas de 5°): la cota sola no basta, Qattara,
// el mar Muerto o Turpan están bajo el nivel del mar y salían pintados de mar. Anillos con su caja, cargados una vez.
let anillos = null;
const cargarAnillos = () => {
  if (anillos) return anillos;
  anillos = [];
  try {
    const gj = JSON.parse(readFileSync(new URL('../public/data/oceano.geojson', import.meta.url), 'utf8'));
    for (const f of gj.features) {
      const g = f.geometry;
      for (const pol of g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) {
        for (const r of pol) {
          let [o, s, e, n] = [180, 90, -180, -90];
          for (const [x, y] of r) { o = Math.min(o, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
          anillos.push({r, caja: [o, s, e, n]});
        }
      }
    }
  } catch (e) {
    console.warn(`  [hiperreal] Sin máscara de mar (${e.message}): las depresiones interiores pueden salir de mar.`);
  }
  return anillos;
};
/** Máscara (1 = mar) de la tesela z/x/y de w×h píxeles: relleno par-impar por filas. Null si no hay máscara. */
export const mascaraMar = (z, x, y, w, h) => {
  const A = cargarAnillos();
  if (!A.length) return null;
  const n = 2 ** z;
  const lon = (px) => ((x + px / w) / n) * 360 - 180;
  const lat = (py) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + py / h)) / n))) * 180) / Math.PI;
  const [o, e, nn, ss] = [lon(0), lon(w), lat(0), lat(h)];
  const cerca = A.filter(({caja: c}) => c[0] <= e && c[2] >= o && c[1] <= nn && c[3] >= ss);
  const m = new Uint8Array(w * h);
  for (let py = 0; py < h; py++) {
    const la = lat(py + 0.5);
    const xs = [];
    for (const {r, caja} of cerca) {
      if (la < caja[1] || la > caja[3]) continue;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [x1, y1] = r[i], [x2, y2] = r[j];
        if ((y1 > la) !== (y2 > la)) xs.push(x1 + ((la - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const a = Math.max(0, Math.ceil(((xs[k] + 180) / 360 * n - x) * w - 0.5));
      const b = Math.min(w - 1, Math.floor(((xs[k + 1] + 180) / 360 * n - x) * w - 0.5));
      for (let px = a; px <= b; px++) m[py * w + px] = 1;
    }
  }
  return m;
};
/** Terrarium: tierra (≥ 0 m) y depresiones de tierra adentro (fuera de la máscara de mar) a +2 m; el fondo marino intacto. */
export const aplanarTierra = ({w, h, rgb}, mascara = null) => {
  for (let i = 0, p = 0; i < rgb.length; i += 3, p++) {
    const tierra = rgb[i] * 256 + rgb[i + 1] + rgb[i + 2] / 256 - 32768 >= 0 || (mascara && !mascara[p]);
    if (tierra) { rgb[i] = 128; rgb[i + 1] = 2; rgb[i + 2] = 0; }
  }
  return escribirPng(w, h, rgb);
};

/** Cuarto de la tesela madre (z−1) ampliado al doble, como Terrarium PNG; null si tampoco hay madre. */
const deMadre = async (z, x, y) => {
  const buf = await teselaGebco(z - 1, x >> 1, y >> 1);
  const m = buf && leerPng(buf);
  if (!m) return null;
  const {w, h, rgb} = m;
  const out = Buffer.alloc(w * h * 3);
  const ox = (x & 1) * (w >> 1), oy = (y & 1) * (h >> 1);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const s = ((oy + (j >> 1)) * w + ox + (i >> 1)) * 3, d = (j * w + i) * 3;
    out[d] = rgb[s]; out[d + 1] = rgb[s + 1]; out[d + 2] = rgb[s + 2];
  }
  return escribirPng(w, h, out);
};
/** PNG Terrarium de la batimetría (GEBCO local, o AWS aplanada y guardada), o null. */
export const teselaGebco = async (z, x, y) => {
  if (!(z >= 0 && z <= MAX_ZOOM && x >= 0 && y >= 0 && x < 2 ** z && y < 2 ** z)) return null;
  const local = join(rutaDatosGrandes('gebco'), 'gebco', String(z), String(x), `${y}.png`);
  if (existsSync(local)) return readFileSync(local);
  const f = join(rutaDatosGrandes('gebco-aws'), 'gebco-aws', String(z), String(x), `${y}.png`);
  if (existsSync(f)) return readFileSync(f);
  if (process.env.EE_HIPERREAL_SIN_RED === '1') return z > 0 ? deMadre(z, x, y) : null;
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
            const b = aplanarTierra(png, mascaraMar(z, x, y, png.w, png.h));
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
        // Sin la tesela, su hueco era un CUADRADO de lados rectos con otro mar (barrido global 11-11, Pacífico a z6 junto a
        // las Marquesas): se rellena con la madre ampliada (misma batimetría, menos detalle), nunca transparente.
        return z > 0 ? deMadre(z, x, y) : null;
      } finally {
        pendientes.delete(k);
      }
    })());
  }
  return pendientes.get(k);
};
