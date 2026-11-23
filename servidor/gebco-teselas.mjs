// Batimetría del estilo Hiperreal (src/estilos.ts, fuente 'gebco'): teselas Terrarium z0–7.
//  1. Las locales de GEBCO_2025 (scripts/preparar-hiperreal.mjs → $EE_DATOS_GRANDES/gebco), si están.
//  2. Si no, NOAA NCEI (ETOPO 2022, ver teselaNoaa) y, solo si NOAA no responde, las Terrarium de AWS (Mapzen/Tilezen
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
/**
 * Respaldo de NOAA (17-11, render del PC 1129: el golfo de Urabá salía con una cuadrícula de recuadros claros con anillos
 * que se atribuyó a la GPU y era el DATO). Sin GEBCO local (7,5 GB, scripts/preparar-hiperreal.mjs: lo normal en un PC
 * recién instalado) el servidor caía a las Terrarium de AWS, y en los mares someros cerca de la costa esas teselas no son
 * batimetría: el agua de SRTM a −1…−6 m con un patrón de remuestreo de ~3 píxeles. En el golfo (7/36/61) daban 2,4 m de
 * fondo medio donde GEBCO_2025 da 22,8 m, y el agua viva (fondo visible, someras) convertía cada píxel de 1,2 km en un
 * recuadro claro. El mosaico global de NOAA NCEI (ETOPO 2022, 15″, que ya incorpora GEBCO en el mar; dominio público) se
 * sirve por ImageServer de ArcGIS como alturas en coma flotante: da el golfo a 22–37 m como GEBCO. Orden: GEBCO local →
 * NOAA (guardada en $EE_DATOS_GRANDES/gebco-noaa) → AWS (último recurso, con aviso) → madre ampliada.
 * EE_BATIMETRIA_RESPALDO=aws salta NOAA (solo para las pruebas que reproducen el defecto).
 */
const URL_NOAA = 'https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer/exportImage';
export const ATRIBUCION_NOAA = 'NOAA NCEI ETOPO 2022 / DEM Global Mosaic (dominio público)';
const estado = {gebco: 0, noaa: 0, aws: 0, madre: 0, nada: 0};
let fallosNoaa = 0, noaaCaidoHasta = 0;
const vistas = new Set();
/** Teselas de batimetría servidas por fuente desde que arrancó el servidor (cada tesela una vez). */
export const estadoBatimetria = () => ({...estado});
const anotar = (fuente, k) => { if (!vistas.has(`${fuente} ${k}`)) { vistas.add(`${fuente} ${k}`); estado[fuente]++; } };
const MERC = 20037508.342789244;
/** Caja de la tesela z/x/y en EPSG:3857 (metros). */
export const cajaMercator = (z, x, y) => {
  const n = 2 ** z, t = (2 * MERC) / n;
  return [-MERC + x * t, MERC - (y + 1) * t, -MERC + (x + 1) * t, MERC - y * t];
};
/**
 * Alturas en metros (lado 2w × 2h, filas de norte a sur) → Terrarium w×h con media de área 2×2 (como preparar-gebco.py,
 * que promedia por caja la rejilla de 15″) y la misma máscara: mar = min(altura, −2 m), tierra = +2 m. NaN = sin dato
 * (cuenta como tierra si no es mar; en el mar, la media de los demás).
 */
export const terrariumDeAlturas = (alt, w, h, mascara = null) => {
  const rgb = Buffer.alloc(w * h * 3);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let s = 0, c = 0;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const v = alt[(2 * j + b) * 2 * w + 2 * i + a];
      if (Number.isFinite(v) && Math.abs(v) < 12000) { s += v; c++; }
    }
    const p = j * w + i, o = p * 3;
    const mar = mascara ? mascara[p] : c && s / c < 0;
    const v = mar ? Math.min(c ? s / c : -2, -2) : 2;
    const e = Math.round((v + 32768) * 256);
    rgb[o] = e >> 16; rgb[o + 1] = (e >> 8) & 255; rgb[o + 2] = e & 255;
  }
  return escribirPng(w, h, rgb);
};
/**
 * Peticiones a NOAA a la vez (22-11, render del PC: dos páginas pedían la batimetría de su encuadre a la vez y NOAA, lento
 * por tesela, recibía decenas de golpe). Las demás esperan su turno aquí, no en el navegador.
 */
export const NOAA_A_LA_VEZ = 4;
let noaaEnCurso = 0;
const colaNoaa = [];
const estadoNoaa = {max: 0};
/** Pico de peticiones a NOAA a la vez (pruebas). */
export const picoNoaa = () => estadoNoaa.max;
const conTurnoNoaa = async (f) => {
  if (noaaEnCurso >= NOAA_A_LA_VEZ) await new Promise((ok) => colaNoaa.push(ok));
  noaaEnCurso++;
  estadoNoaa.max = Math.max(estadoNoaa.max, noaaEnCurso);
  try {
    return await f();
  } finally {
    noaaEnCurso--;
    colaNoaa.shift()?.();
  }
};
/** Tesela de NOAA como Terrarium PNG (256²), o null si no responde. */
export const teselaNoaa = async (z, x, y) => {
  const [o, s, e, n] = cajaMercator(z, x, y);
  const url = `${URL_NOAA}?bbox=${o},${s},${e},${n}&bboxSR=3857&imageSR=3857&size=512,512&format=bsq&pixelType=F32` +
    '&interpolation=RSP_BilinearInterpolation&f=image';
  const b = await conTurnoNoaa(async () => {
    const r = await fetch(url, {signal: AbortSignal.timeout(45000)});
    if (!r.ok) throw new Error(`NOAA HTTP ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  });
  if (b.length < 512 * 512 * 4) throw new Error(`NOAA: respuesta de ${b.length} bytes`);
  // BSQ de una banda: 512×512 float32 little-endian (detrás, la máscara de validez de ArcGIS, que no se usa).
  const alt = new Float32Array(512 * 512);
  for (let i = 0; i < alt.length; i++) alt[i] = b.readFloatLE(i * 4);
  let validos = 0;
  for (const v of alt) if (Number.isFinite(v) && Math.abs(v) < 12000) validos++;
  if (validos < alt.length * 0.5) throw new Error('NOAA: tesela casi sin datos');
  return terrariumDeAlturas(alt, 256, 256, mascaraMar(z, x, y, 256, 256));
};
const guardar = (f, b) => {
  mkdirSync(dirname(f), {recursive: true});
  writeFileSync(`${f}.tmp`, b);
  renameSync(`${f}.tmp`, f);
};
/**
 * Respaldo SIN red y sin esperar: la antepasada más cercana ya guardada (GEBCO local o NOAA) ampliada a esta tesela, como
 * deMadre pero subiendo los niveles que haga falta. null si no hay ninguna en disco.
 */
export const antepasadaEnDisco = (z, x, y) => {
  for (let d = 1; d <= z; d++) {
    const [za, xa, ya] = [z - d, x >> d, y >> d];
    const f = [join(rutaDatosGrandes('gebco'), 'gebco', String(za), String(xa), `${ya}.png`),
      join(rutaDatosGrandes('gebco-noaa'), 'gebco-noaa', String(za), String(xa), `${ya}.png`)].find((r) => existsSync(r));
    const m = f && leerPng(readFileSync(f));
    if (!m) continue;
    const {w, h, rgb} = m;
    const k = 2 ** d, ox = (x - (xa << d)) * (w / k), oy = (y - (ya << d)) * (h / k);
    const out = Buffer.alloc(w * h * 3);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const sI = ((oy + Math.floor(j / k)) * w + ox + Math.floor(i / k)) * 3, dI = (j * w + i) * 3;
      out[dI] = rgb[sI]; out[dI + 1] = rgb[sI + 1]; out[dI + 2] = rgb[sI + 2];
    }
    return escribirPng(w, h, out);
  }
  return null;
};
/**
 * Plazo de la respuesta HTTP de una tesela de batimetría (22-11, render del PC sin GEBCO local: NOAA puede tardar 45 s por
 * intento, dos intentos y luego AWS). Si en este tiempo no está, se responde con la antepasada guardada ampliada y SIN
 * caché (no-store): el render no se queda esperando; NOAA sigue en segundo plano, se guarda y la siguiente petición (otra
 * página, otra pieza) recibe la buena. Con NOAA a tiempo (o la tesela ya guardada) la respuesta es la de siempre.
 */
export const PLAZO_BATIMETRIA_MS = Number(process.env.EE_PLAZO_BATIMETRIA_MS) || 30000;
/** {png, respaldo} para la ruta /gebco/: la tesela buena, o tras el plazo la antepasada en disco (respaldo: true). */
export const teselaGebcoConPlazo = (z, x, y, plazoMs = PLAZO_BATIMETRIA_MS) => {
  const buena = teselaGebco(z, x, y).then((png) => ({png, respaldo: false}));
  let reloj;
  const plazo = new Promise((ok) => { reloj = setTimeout(ok, plazoMs); }).then(() => {
    const png = antepasadaEnDisco(z, x, y);
    if (!png) return buena; // nada guardado: se espera a la buena (con su propio tiempo máximo)
    if (Date.now() - ultimoAviso > 30000) {
      ultimoAviso = Date.now();
      console.warn(`  [hiperreal] NOAA tarda más de ${Math.round(plazoMs / 1000)} s con ${z}/${x}/${y}: sirvo su antepasada guardada ampliada mientras llega · NOAA slow: serving the cached parent tile meanwhile.`);
    }
    return {png, respaldo: true};
  });
  return Promise.race([buena, plazo]).finally(() => clearTimeout(reloj));
};
/** PNG Terrarium de la batimetría (GEBCO local, o NOAA, o AWS aplanada, guardadas), o null. */
export const teselaGebco = async (z, x, y) => {
  if (!(z >= 0 && z <= MAX_ZOOM && x >= 0 && y >= 0 && x < 2 ** z && y < 2 ** z)) return null;
  const k = `${z}/${x}/${y}`;
  const local = join(rutaDatosGrandes('gebco'), 'gebco', String(z), String(x), `${y}.png`);
  if (existsSync(local)) { anotar('gebco', k); return readFileSync(local); }
  const soloAws = process.env.EE_BATIMETRIA_RESPALDO === 'aws';
  const fn = join(rutaDatosGrandes('gebco-noaa'), 'gebco-noaa', String(z), String(x), `${y}.png`);
  if (!soloAws && existsSync(fn)) { anotar('noaa', k); return readFileSync(fn); }
  const f = join(rutaDatosGrandes('gebco-aws'), 'gebco-aws', String(z), String(x), `${y}.png`);
  const sinRed = process.env.EE_HIPERREAL_SIN_RED === '1';
  if (sinRed) {
    if (existsSync(f)) { anotar('aws', k); return readFileSync(f); }
    const b = z > 0 ? await deMadre(z, x, y) : null;
    anotar(b ? 'madre' : 'nada', k);
    return b;
  }
  if (!pendientes.has(k)) {
    pendientes.set(k, (async () => {
      let motivo = '';
      try {
        if (!soloAws && Date.now() > noaaCaidoHasta) {
          for (const espera of [0, 2000]) {
            if (espera) await new Promise((ok) => setTimeout(ok, espera));
            try {
              const b = await teselaNoaa(z, x, y);
              guardar(fn, b);
              anotar('noaa', k);
              fallosNoaa = 0;
              return b;
            } catch (e) { motivo = `NOAA: ${String(e?.message ?? e).split('\n')[0]}`; }
          }
          // Tres teselas seguidas sin NOAA (sin red o servicio caído): 10 min sin pedirle, para no esperar 45 s por tesela.
          if (++fallosNoaa >= 3) noaaCaidoHasta = Date.now() + 600000;
        }
        // Último recurso: AWS. Sus mares someros junto a la costa no son batimetría (ver arriba): se avisa.
        if (existsSync(f)) {
          anotar('aws', k);
          if (Date.now() - ultimoAviso > 30000) {
            ultimoAviso = Date.now();
            console.warn(`  [hiperreal] Batimetría de AWS para ${k} (${motivo || 'respaldo pedido'}): los mares someros saldrán con recuadros. Instala GEBCO: node scripts/preparar-hiperreal.mjs · AWS bathymetry fallback for ${k}.`);
          }
          return readFileSync(f);
        }
        for (const espera of [0, 1000, 3000]) {
          if (espera) await new Promise((ok) => setTimeout(ok, espera));
          try {
            const r = await fetch(URL_AWS.replace('{z}', z).replace('{x}', x).replace('{y}', y), {signal: AbortSignal.timeout(15000)});
            if (!r.ok) { motivo = `HTTP ${r.status}`; continue; }
            const png = leerPng(Buffer.from(await r.arrayBuffer()));
            if (!png) { motivo = 'PNG inesperado'; continue; }
            const b = aplanarTierra(png, mascaraMar(z, x, y, png.w, png.h));
            guardar(f, b);
            anotar('aws', k);
            return b;
          } catch (e) { motivo = String(e?.message ?? e).split('\n')[0]; }
        }
        if (Date.now() - ultimoAviso > 30000) {
          ultimoAviso = Date.now();
          console.warn(`  [hiperreal] Sin batimetría para ${k} (${motivo}): ese mar saldrá liso. Con red se descarga sola; sin red: node scripts/preparar-hiperreal.mjs · No bathymetry for ${k}.`);
        }
        // Sin la tesela, su hueco era un CUADRADO de lados rectos con otro mar (barrido global 11-11, Pacífico a z6 junto a
        // las Marquesas): se rellena con la madre ampliada (misma batimetría, menos detalle), nunca transparente.
        const b = z > 0 ? await deMadre(z, x, y) : null;
        anotar(b ? 'madre' : 'nada', k);
        return b;
      } finally {
        pendientes.delete(k);
      }
    })());
  }
  return pendientes.get(k);
};
