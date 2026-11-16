// Lector mínimo de PNG RGBA de 8 bits sin entrelazar (las teselas que escribe servidor/cobertura-teselas.mjs png()).
import {inflateSync} from 'node:zlib';
export const leerPngRGBA = (buf) => {
  let p = 8, w = 0, h = 0;
  const idat = [];
  while (p < buf.length) {
    const n = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + n);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); if (d[9] !== 6 || d[8] !== 8) throw new Error('solo RGBA de 8 bits'); }
    else if (t === 'IDAT') idat.push(d);
    else if (t === 'IEND') break;
    p += 12 + n;
  }
  const raw = inflateSync(Buffer.concat(idat)), fila = w * 4, px = new Uint8Array(fila * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (fila + 1)], src = raw.subarray(y * (fila + 1) + 1, (y + 1) * (fila + 1)), o = y * fila;
    for (let i = 0; i < fila; i++) {
      const a = i >= 4 ? px[o + i - 4] : 0, b = y ? px[o - fila + i] : 0, c = i >= 4 && y ? px[o - fila + i - 4] : 0;
      let v = src[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[o + i] = v & 255;
    }
  }
  return {w, h, rgba: px};
};
