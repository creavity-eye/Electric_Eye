// Luz del relieve precalculada por tesela en el servidor (encargo «mapas de mayor nivel», agente B; regla madre: que el
// mapa se vea como el mundo). Para TODOS los estilos, encima de su suelo y debajo de calles y rótulos:
//  · Elevación: Copernicus GLO-30 (30 m, ESA/Airbus, licencia Copernicus: libre con atribución) en z ≥ 10, leída del COG
//    público de AWS por rangos (solo los bloques de 1024² que hacen falta), con caché en $EE_DATOS_GRANDES/copernicus.
//    Reserva: Terrarium de AWS (SRTM/ETOPO1/GEBCO) para z < 10, celdas sin Copernicus o sin red; caché en .../terrarium.
//  · Sombreado multidireccional (forma de las laderas con luces de relleno) + sol real (src/sol-mapa.ts: lugar, fecha y
//    hora) con SOMBRAS PROYECTADAS (mapa de horizonte hacia el sol: con sol bajo, una cresta tapa el valle de al lado) y
//    OCLUSIÓN DEL CIELO (sky-view factor en 8 direcciones: fondos de valle y barrancos más oscuros).
//  · Salida: PNG RGBA de 256 px. Sombra fría (azul pizarra) con alfa por oscurecimiento; luz cálida al sol con alfa por
//    aclarado; terreno llano = transparente (no lava el estilo). Caché por sol cuantizado en $EE_DATOS_GRANDES/luz-relieve.
// Determinista: la misma tesela y el mismo sol dan los mismos bytes. Sin red y sin caché: tesela transparente y aviso.
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {deflateSync, inflateSync} from 'node:zlib';
import {leerPng} from './gebco-teselas.mjs';
import {rutaDatosGrandes} from './datos-grandes.mjs';
import {COSTA_Z, decodificarDistancia, teselaCosta} from './costa-teselas.mjs';
import {cercaDelMar} from './dem-teselas.mjs';

export const VERSION_LUZ = 14;
export const ZOOM_COPERNICUS = 10;
export const ZOOM_MIN = 3;
export const ZOOM_MAX = 14;
const N = 256;
const MARGEN = 128;
const G = N + 2 * MARGEN;
const URL_COP = 'https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif';
const URL_TERRARIUM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const sinRed = () => process.env.EE_HIPERREAL_SIN_RED === '1' || process.env.EE_SIN_RED === '1';
const carpeta = (sub) => join(rutaDatosGrandes(sub), sub);
let ultimoAviso = 0;
const avisar = (m) => {
  if (Date.now() - ultimoAviso < 30000) return;
  ultimoAviso = Date.now();
  console.warn(`  [relieve] ${m}`);
};

// ── Descargas con caché en disco (atómicas) y sin repetir peticiones simultáneas ────────────────────────────────
const enCurso = new Map();
/** Bytes de `url` (o de un rango) guardados en `fichero`; null si 404/sin red. Un 404 se recuerda con `<f>.no`. */
const traer = (url, fichero, rango = null) => {
  if (existsSync(fichero)) return Promise.resolve(readFileSync(fichero));
  if (existsSync(fichero + '.no') || sinRed()) return Promise.resolve(null);
  if (enCurso.has(fichero)) return enCurso.get(fichero);
  const p = (async () => {
    let motivo = '';
    for (const espera of [0, 800, 2500]) {
      if (espera) await new Promise((ok) => setTimeout(ok, espera));
      try {
        const r = await fetch(url, {signal: AbortSignal.timeout(60000), headers: rango ? {Range: `bytes=${rango[0]}-${rango[1]}`} : {}});
        if (r.status === 404 || r.status === 403) {
          mkdirSync(dirname(fichero), {recursive: true});
          writeFileSync(fichero + '.no', '');
          return null;
        }
        if (!r.ok) { motivo = `HTTP ${r.status}`; continue; }
        const b = Buffer.from(await r.arrayBuffer());
        mkdirSync(dirname(fichero), {recursive: true});
        writeFileSync(`${fichero}.tmp`, b);
        renameSync(`${fichero}.tmp`, fichero);
        return b;
      } catch (e) { motivo = String(e?.message ?? e).split('\n')[0]; }
    }
    avisar(`sin datos de elevación (${motivo}): ${url}`);
    return null;
  })().finally(() => enCurso.delete(fichero));
  enCurso.set(fichero, p);
  return p;
};

// ── Copernicus GLO-30 (GeoTIFF en la nube: float32, DEFLATE, predictor 3, bloques de 1024²) ───────────────────────
export const nombreCelda = (latI, lonI) => {
  const ns = latI >= 0 ? 'N' : 'S';
  const ew = lonI >= 0 ? 'E' : 'W';
  return `Copernicus_DSM_COG_10_${ns}${String(Math.abs(latI)).padStart(2, '0')}_00_${ew}${String(Math.abs(lonI)).padStart(3, '0')}_00_DEM`;
};

/** Cabecera de un TIFF (primer IFD): ancho, alto, bloque, desplazamientos y tamaños de bloque, escala y punto de anclaje. */
export const leerCabeceraTiff = (b) => {
  const le = b.toString('latin1', 0, 2) === 'II';
  const u16 = (o) => (le ? b.readUInt16LE(o) : b.readUInt16BE(o));
  const u32 = (o) => (le ? b.readUInt32LE(o) : b.readUInt32BE(o));
  const f64 = (o) => (le ? b.readDoubleLE(o) : b.readDoubleBE(o));
  const ifd = u32(4);
  const n = u16(ifd);
  const t = {};
  for (let i = 0; i < n; i++) {
    const e = ifd + 2 + 12 * i;
    const tag = u16(e), tipo = u16(e + 2), cnt = u32(e + 4);
    const tam = {3: 2, 4: 4, 12: 8, 2: 1}[tipo] ?? 4;
    const dentro = tam * cnt <= 4;
    const off = dentro ? e + 8 : u32(e + 8);
    const leer = (k) => (tipo === 3 ? u16(off + 2 * k) : tipo === 4 ? u32(off + 4 * k) : tipo === 12 ? f64(off + 8 * k) : b[off + k]);
    if (off + tam * cnt > b.length) { t[tag] = null; continue; }
    t[tag] = cnt === 1 ? leer(0) : Array.from({length: cnt}, (_, k) => leer(k));
  }
  return {le, ancho: t[256], alto: t[257], compresion: t[259], predictor: t[317] ?? 1, bloqueX: t[322], bloqueY: t[323],
    offsets: [].concat(t[324] ?? []), tamanos: [].concat(t[325] ?? []), formato: t[339] ?? 1, bits: t[258],
    escala: t[33550], ancla: t[33922]};
};

/** Bloque float32 de un TIFF DEFLATE con predictor 3 (coma flotante: bytes por planos, MSB primero, y diferencias). */
export const decodificarBloque = (comprimido, w, h, le = true) => {
  const raw = inflateSync(comprimido);
  const fila = w * 4;
  const out = new Float32Array(w * h);
  const dv = new DataView(out.buffer);
  for (let y = 0; y < h; y++) {
    const o = y * fila;
    for (let i = 1; i < fila; i++) raw[o + i] = (raw[o + i] + raw[o + i - 1]) & 255;
    for (let c = 0; c < w; c++) {
      // Plano 0 = byte más significativo.
      const b0 = raw[o + c], b1 = raw[o + w + c], b2 = raw[o + 2 * w + c], b3 = raw[o + 3 * w + c];
      dv.setUint32((y * w + c) * 4, ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0, false);
    }
  }
  // DataView escribió en big-endian el valor; lo leemos como float en el orden de la máquina.
  const fl = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) fl[i] = dv.getFloat32(i * 4, false);
  void le;
  return fl;
};

const cabeceras = new Map();
const cabeceraCelda = async (latI, lonI) => {
  const n = nombreCelda(latI, lonI);
  if (cabeceras.has(n)) return cabeceras.get(n);
  const p = (async () => {
    const b = await traer(URL_COP.replaceAll('{n}', n), join(carpeta('copernicus'), n, 'cabecera.bin'), [0, 65535]);
    if (!b) return null;
    try {
      const c = leerCabeceraTiff(b);
      if (!c.offsets.length || c.compresion !== 8 || c.formato !== 3 || !c.escala || !c.ancla) return null;
      return {...c, nombre: n};
    } catch { return null; }
  })();
  cabeceras.set(n, p);
  return p;
};

/** Bloques decodificados en memoria (≤ 48 × 4 MB). */
const bloques = new Map();
const bloque = async (cab, i) => {
  const k = `${cab.nombre}/${i}`;
  if (bloques.has(k)) {
    const v = bloques.get(k);
    bloques.delete(k);
    bloques.set(k, v);
    return v;
  }
  const off = cab.offsets[i], tam = cab.tamanos[i];
  const b = tam ? await traer(URL_COP.replaceAll('{n}', cab.nombre), join(carpeta('copernicus'), cab.nombre, `b${i}.bin`), [off, off + tam - 1]) : null;
  const v = b ? decodificarBloque(b, cab.bloqueX, cab.bloqueY, cab.le) : null;
  bloques.set(k, v);
  while (bloques.size > 48) bloques.delete(bloques.keys().next().value);
  return v;
};

// ── Terrarium (reserva) ──────────────────────────────────────────────────────────────────────────────────────────
const terrariumMem = new Map();
const teselaTerrarium = async (z, x, y) => {
  const k = `${z}/${x}/${y}`;
  if (terrariumMem.has(k)) return terrariumMem.get(k);
  const b = await traer(URL_TERRARIUM.replace('{z}', z).replace('{x}', x).replace('{y}', y), join(carpeta('terrarium'), String(z), String(x), `${y}.png`));
  const png = b ? leerPng(b) : null;
  let v = null;
  if (png) {
    v = new Float32Array(png.w * png.h);
    for (let i = 0; i < v.length; i++) v[i] = png.rgb[3 * i] * 256 + png.rgb[3 * i + 1] + png.rgb[3 * i + 2] / 256 - 32768;
  }
  terrariumMem.set(k, v);
  while (terrariumMem.size > 64) terrariumMem.delete(terrariumMem.keys().next().value);
  return v;
};

// ── Rejilla de elevación de una tesela (con margen) ──────────────────────────────────────────────────────────────
const lonDe = (px, z) => (px / (N * 2 ** z)) * 360 - 180;
const latDe = (py, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * py) / (N * 2 ** z)))) * 180) / Math.PI;

/**
 * Elevación (m, mar y huecos a 0) en una rejilla G×G con MARGEN píxeles alrededor de la tesela z/x/y. Devuelve también
 * la fuente usada ('copernicus' | 'terrarium' | 'mezcla' | null).
 */
export const rejillaElevacion = async (z, x, y) => {
  const e = new Float32Array(G * G);
  const lon = new Float64Array(G), lat = new Float64Array(G);
  for (let i = 0; i < G; i++) {
    lon[i] = lonDe(x * N + i - MARGEN, z);
    lat[i] = latDe(Math.min(N * 2 ** z, Math.max(0, y * N + i - MARGEN)), z);
  }
  const hecho = new Uint8Array(G * G);
  let deCop = 0;
  if (z >= ZOOM_COPERNICUS) {
    // Celdas de 1° que toca la rejilla.
    const celdas = [];
    for (let la = Math.floor(lat[G - 1]); la <= Math.floor(lat[0]); la++)
      for (let lo = Math.floor(lon[0]); lo <= Math.floor(lon[G - 1]); lo++) celdas.push([la, lo]);
    for (const [la, lo] of celdas) {
      const cab = await cabeceraCelda(la, lo);
      if (!cab) continue;
      const [sx, sy] = cab.escala;
      const x0 = cab.ancla[3], y0 = cab.ancla[4];
      const porFila = Math.ceil(cab.ancho / cab.bloqueX);
      // Bloques necesarios.
      const filas = [], cols = [];
      for (let gy = 0; gy < G; gy++) if (lat[gy] >= la && lat[gy] < la + 1) filas.push(gy);
      for (let gx = 0; gx < G; gx++) if (lon[gx] >= lo && lon[gx] < lo + 1) cols.push(gx);
      if (!filas.length || !cols.length) continue;
      const fy = (gy) => Math.min(cab.alto - 1, Math.max(0, (y0 - lat[gy]) / sy));
      const fx = (gx) => Math.min(cab.ancho - 1, Math.max(0, (lon[gx] - x0) / sx));
      const necesarios = new Set();
      for (const gy of [filas[0], filas.at(-1)]) for (const gx of [cols[0], cols.at(-1)]) void gx, void gy;
      const by0 = Math.floor(fy(filas[0]) / cab.bloqueY), by1 = Math.floor(Math.min(cab.alto - 1, fy(filas.at(-1)) + 1) / cab.bloqueY);
      const bx0 = Math.floor(fx(cols[0]) / cab.bloqueX), bx1 = Math.floor(Math.min(cab.ancho - 1, fx(cols.at(-1)) + 1) / cab.bloqueX);
      for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) necesarios.add(by * porFila + bx);
      const datos = new Map();
      for (const i of necesarios) datos.set(i, await bloque(cab, i));
      const valor = (r, c) => {
        const d = datos.get(Math.floor(r / cab.bloqueY) * porFila + Math.floor(c / cab.bloqueX));
        if (!d) return NaN;
        const v = d[(r % cab.bloqueY) * cab.bloqueX + (c % cab.bloqueX)];
        return v > -1000 ? v : 0;
      };
      for (const gy of filas) {
        const ry = fy(gy), r0 = Math.floor(ry), r1 = Math.min(cab.alto - 1, r0 + 1), ty = ry - r0;
        for (const gx of cols) {
          const rx = fx(gx), c0 = Math.floor(rx), c1 = Math.min(cab.ancho - 1, c0 + 1), tx = rx - c0;
          const v = (valor(r0, c0) * (1 - tx) + valor(r0, c1) * tx) * (1 - ty) + (valor(r1, c0) * (1 - tx) + valor(r1, c1) * tx) * ty;
          if (Number.isFinite(v)) { e[gy * G + gx] = Math.max(0, v); hecho[gy * G + gx] = 1; deCop++; }
        }
      }
    }
  }
  let deTer = 0;
  if (deCop < G * G) {
    const zt = Math.min(z, 12);
    const k = 2 ** (z - zt);
    const tam = N * 2 ** zt;
    const necesarios = new Set();
    for (let gy = 0; gy < G; gy += 16) for (let gx = 0; gx < G; gx += 16) if (!hecho[gy * G + gx]) necesarios.add(0);
    const cache = new Map();
    const tt = async (tx, ty) => {
      const kk = `${tx}/${ty}`;
      if (!cache.has(kk)) cache.set(kk, ty < 0 || ty >= 2 ** zt ? null : await teselaTerrarium(zt, ((tx % 2 ** zt) + 2 ** zt) % 2 ** zt, ty));
      return cache.get(kk);
    };
    // Precarga (mismo orden siempre: determinista).
    const pxT = (gx) => (x * N + gx - MARGEN) / k;
    const pyT = (gy) => Math.min(tam - 1, Math.max(0, (y * N + gy - MARGEN) / k));
    for (let ty = Math.floor(pyT(0) / N); ty <= Math.floor(pyT(G - 1) / N); ty++)
      for (let tx = Math.floor(pxT(0) / N); tx <= Math.floor(pxT(G - 1) / N); tx++) await tt(tx, ty);
    const valor = (px, py) => {
      const tx = Math.floor(px / N), ty = Math.floor(py / N);
      const d = cache.get(`${tx}/${ty}`);
      if (!d) return NaN;
      return d[(py - ty * N) * N + (px - tx * N)];
    };
    for (let gy = 0; gy < G; gy++) {
      const py = pyT(gy) - 0.5, p0 = Math.max(0, Math.floor(py)), p1 = Math.min(tam - 1, p0 + 1), ty = Math.max(0, py - p0);
      for (let gx = 0; gx < G; gx++) {
        if (hecho[gy * G + gx]) continue;
        const px = pxT(gx) - 0.5, q0 = Math.floor(px), q1 = q0 + 1, tx = px - q0;
        const v = (valor(q0, p0) * (1 - tx) + valor(q1, p0) * tx) * (1 - ty) + (valor(q0, p1) * (1 - tx) + valor(q1, p1) * tx) * ty;
        if (Number.isFinite(v)) { e[gy * G + gx] = Math.max(0, v); deTer++; }
      }
    }
    void necesarios;
  }
  const fuente = deCop && deTer ? 'mezcla' : deCop ? 'copernicus' : deTer ? 'terrarium' : null;
  return {e, fuente, latCentro: latDe(y * N + N / 2, z)};
};

// ── Luz ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Exageración vertical por zoom: a escala de continente el relieve real es casi invisible (z ≥ 11: real). */
export const exageracion = (z) => (z >= 11 ? 1 : z <= 4 ? 4 : 1 + (3 * (11 - z)) / 7);
/** Sol cuantizado (5° de azimut; 1° de elevación por debajo de 20°, 5° por encima): la caché no explota. */
export const cuantizarSol = (az, el) => {
  const a = ((Math.round((Number(az) || 0) / 5) * 5) % 360 + 360) % 360;
  const e0 = Math.min(85, Math.max(2, Number(el) || 20));
  return {az: a, el: e0 < 20 ? Math.round(e0) : Math.round(e0 / 5) * 5};
};
const PASOS_CIELO = [1, 2, 3, 5, 8, 12, 18, 27, 40, 60, 90];
const DIRS_CIELO = Array.from({length: 8}, (_, i) => [Math.sin((i * Math.PI) / 4), -Math.cos((i * Math.PI) / 4)]);

/**
 * Luz de una rejilla de elevación: {sombra, luz} en [0,1] por píxel de la tesela (N×N) y la fracción de sombra
 * proyectada. Sol: azimut desde el norte (horario) y elevación en grados.
 */
export const calcularLuz = (e, z, latCentro, az, el, {soloSombras = false} = {}) => {
  const mpp = (40075016.686 * Math.cos((latCentro * Math.PI) / 180)) / (N * 2 ** z);
  const ex = exageracion(z);
  const E = (gx, gy) => e[gy * G + gx] * ex;
  // Muestreo bilineal (rayos de sombra y de cielo sin dientes de sierra en el borde de la sombra).
  const Eb = (fx, fy) => {
    const x0 = Math.min(G - 2, Math.max(0, Math.floor(fx))), y0 = Math.min(G - 2, Math.max(0, Math.floor(fy)));
    const tx = Math.min(1, Math.max(0, fx - x0)), ty = Math.min(1, Math.max(0, fy - y0));
    const o = y0 * G + x0;
    return ((e[o] * (1 - tx) + e[o + 1] * tx) * (1 - ty) + (e[o + G] * (1 - tx) + e[o + G + 1] * tx) * ty) * ex;
  };
  const azR = (az * Math.PI) / 180, elR = (el * Math.PI) / 180;
  // Las laderas se modelan con el sol a ≥ 18° (con el sol rasante real todo el mapa sería sombra y no se leería la
  // forma); las sombras PROYECTADAS sí usan la elevación real: son las que dan la hora del día.
  const elD = (Math.max(el, 18) * Math.PI) / 180;
  const s = [Math.sin(azR) * Math.cos(elD), Math.cos(azR) * Math.cos(elD), Math.sin(elD)];
  const rel = [90, 180, 270, 0].map((d) => {
    const a = ((az + d) * Math.PI) / 180;
    return [Math.sin(a) * 0.7071, Math.cos(a) * 0.7071, 0.7071];
  });
  const tanSol = Math.tan(elR);
  const dx = Math.sin(azR), dy = -Math.cos(azR); // hacia el sol, en la rejilla (fila hacia el sur)
  const sombra = new Float32Array(N * N), luz = new Float32Array(N * N);
  let proyectada = 0;
  const flatI = 0.58 * Math.sin(elD) + 0.17 * 0.7071 + 0.25;
  for (let py = 0; py < N; py++) {
    const gy = py + MARGEN;
    for (let px = 0; px < N; px++) {
      const gx = px + MARGEN;
      const h0 = E(gx, gy);
      // Normal (Horn).
      const a = E(gx - 1, gy - 1), b = E(gx, gy - 1), c = E(gx + 1, gy - 1), d = E(gx - 1, gy), f = E(gx + 1, gy),
        g = E(gx - 1, gy + 1), h = E(gx, gy + 1), i = E(gx + 1, gy + 1);
      const dzdx = ((c + 2 * f + i) - (a + 2 * d + g)) / (8 * mpp);
      const dzdn = ((a + 2 * b + c) - (g + 2 * h + i)) / (8 * mpp); // hacia el norte
      const L = Math.hypot(dzdx, dzdn, 1);
      const n0 = -dzdx / L, n1 = -dzdn / L, n2 = 1 / L;
      const directo = Math.max(0, n0 * s[0] + n1 * s[1] + n2 * s[2]);
      let relleno = 0;
      for (const l of rel) relleno += Math.max(0, n0 * l[0] + n1 * l[1] + n2 * l[2]);
      relleno /= 4;
      // Sombra proyectada: el ángulo del horizonte hacia el sol (paso 1 px y luego más largo), con penumbra de ~1,5°.
      let maxTan = -Infinity;
      for (let k = 1, paso = 1; k <= MARGEN; k += paso) {
        const t = (Eb(gx + dx * k, gy + dy * k) - h0) / (k * mpp);
        if (t > maxTan) maxTan = t;
        if (k >= 24) paso = 2;
        if (k >= 64) paso = 3;
      }
      const dif = Math.atan(maxTan) - elR;
      const ps = Math.min(1, Math.max(0, (dif + 0.02) / 0.06));
      const sProy = ps * ps * (3 - 2 * ps);
      if (sProy > 0.5) proyectada++;
      // Oclusión del cielo (sky-view): 1 − seno medio del horizonte en 8 direcciones.
      let svf = 0;
      for (const [ux, uy] of DIRS_CIELO) {
        let m = 0;
        for (const k of PASOS_CIELO) {
          if (k > MARGEN) break;
          const t = (Eb(gx + ux * k, gy + uy * k) - h0) / (k * mpp);
          if (t > m) m = t;
        }
        svf += 1 - m / Math.sqrt(1 + m * m);
      }
      svf /= 8;
      void tanSol;
      const j = py * N + px;
      if (soloSombras) {
        // Estilos con sombreado propio: solo lo que el suyo no tiene (sombra proyectada y oclusión del cielo); sin luces.
        // La sombra proyectada solo donde la ladera mira al sol (las de espaldas ya las oscurece el sombreado del estilo):
        // así no se apila sombra sobre sombra ni se lava el contraste.
        const deCara = Math.min(1, directo / Math.max(0.15, s[2]));
        // «Más brutal» (11-11): la sombra proyectada pesa 0,72 (antes 0,5) y la oclusión 0,42 (antes 0,3): crestas y
        // valles con presencia; la oclusión solo en barrancos y fondos hondos (cielo < 0,8): las laderas abiertas y la nieve al sol no
        // se apagan (con 0,92 toda ladera perdía ~9 % y el p95 de la nieve bajaba de 0,93 a 0,82).
        const osc = 1 - (1 - 0.72 * sProy * deCara) * (1 - 0.4 * Math.min(1, Math.max(0, (0.8 - svf) / 0.25)));
        // Y la luz del sol en las caras al sol libres de sombra: sube las luces lo que la sombra baja (el contraste crece).
        // Solo lo que está MÁS iluminado que el llano (el llano no se aclara: subía la luminancia de todo el cuadro).
        const lz = Math.min(1, 1.25 * Math.max(0, (directo - s[2]) / (1 - s[2]))) * (1 - sProy) * Math.min(1, svf / 0.9);
        if (osc > lz) sombra[j] = Math.min(1, osc); else luz[j] = Math.min(1, lz);
        continue;
      }
      const I = 0.58 * directo * (1 - 0.85 * sProy) + 0.17 * relleno + 0.25 * svf * svf;
      const r = I / flatI;
      if (r < 1) sombra[j] = Math.min(1, 1 - r);
      else luz[j] = Math.min(1, (r - 1) * 0.8);
    }
  }
  // Mar (elevación ≤ 0): ni sombra proyectada ni luz del relieve. Las sombras de los cerros de la costa caían sobre el agua
  // como manchas oscuras a lo largo de toda la orilla (crítico del 11-11, PC del usuario, Necoclí t=4 y t=31): el agua refleja
  // el cielo y no recibe la sombra como un suelo; su luz la pone la capa del mar.
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (e[(y + MARGEN) * G + x + MARGEN] <= 0) { sombra[y * N + x] = 0; luz[y * N + x] = 0; }
  }
  return {sombra, luz, proyectada: proyectada / (N * N), mpp, ex};
};

/** PNG RGBA de 8 bits (filtro «ninguno»). */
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
const trozo = (t, d) => {
  const n = Buffer.alloc(4); n.writeUInt32BE(d.length);
  const td = Buffer.concat([Buffer.from(t, 'latin1'), d]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td));
  return Buffer.concat([n, td, c]);
};
export const escribirPngRgba = (w, h, rgba) => {
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), trozo('IHDR', ih), trozo('IDAT', deflateSync(raw, {level: 9})), trozo('IEND', Buffer.alloc(0))]);
};

/**
 * Colores: sombra fría (cielo azul que la rellena) y luz cálida al sol; cuanto más bajo el sol, más dorada la luz y más
 * azul la sombra (perfil «hora dorada» de directives/estilo-cine-realista.md: luces R/B ≥ 1,3, sombras ≤ 0,9).
 */
export const coloresLuz = (el) => {
  const k = Math.min(1, Math.max(0, (40 - el) / 30));
  // 11-11 «más brutal»: sombra mucho más oscura (antes 44,42,52 ≈ lum 0,17: sobre bosques de satélite más oscuros que
  // ella los ACLARABA y subía el p5, lavando el cuadro) y luz cálida algo más tenue (casi blanca lavaba los verdes al sol; el p95 de la nieve lo repone nivelesFoto).
  return {sombra: [Math.round(18 - 4 * k), Math.round(20 - 4 * k), Math.round(30 + 8 * k)],
    luz: [255, Math.round(240 - 12 * k), Math.round(212 - 30 * k)], alfaSombra: 0.86, alfaLuz: 0.42 + 0.14 * k};
};

export const pintarLuz = ({sombra, luz}, el, modo = 'c') => {
  const c = coloresLuz(el);
  if (modo === 's') c.sombra = [30, 30, 40]; // pardo oscuro, el del sombreado de los estilos (sin velo violeta); 11-11: más hondo
  const rgba = Buffer.alloc(N * N * 4);
  for (let j = 0; j < N * N; j++) {
    const o = 4 * j;
    if (sombra[j] > 0.004) {
      rgba[o] = c.sombra[0]; rgba[o + 1] = c.sombra[1]; rgba[o + 2] = c.sombra[2];
      rgba[o + 3] = Math.round(255 * c.alfaSombra * Math.pow(sombra[j], 0.85));
    } else if (luz[j] > 0.004) {
      rgba[o] = c.luz[0]; rgba[o + 1] = c.luz[1]; rgba[o + 2] = c.luz[2];
      rgba[o + 3] = Math.round(255 * c.alfaLuz * luz[j]);
    }
  }
  return escribirPngRgba(N, N, rgba);
};

const VACIA = escribirPngRgba(N, N, Buffer.alloc(N * N * 4));
/** Tesela transparente (mar, llano a 0 m, fuera de zoom). */
export const TESELA_VACIA = VACIA;
/** ¿Se recorta la tesela con el mar de OSM? De z10 a z14 (donde hay orilla de OSM) y cerca del mar de Natural Earth. */
export const conMarOsm = (z, x, y) => z >= COSTA_Z[0] && z <= COSTA_Z[1] && cercaDelMar(z, x, y);
/** Versión de la caché: la 15 solo en las teselas que recorta el mar de OSM (las demás no cambian: la caché sigue valiendo). */
export const rutaLuz = (z, x, y, az, el, modo = 'c') => join(carpeta('luz-relieve'), `v${conMarOsm(z, x, y) ? VERSION_LUZ_MAR : VERSION_LUZ}`,
  `${modo}a${az}e${el}`, String(z), String(x), `${y}.png`);
export const VERSION_LUZ_MAR = 15;

/**
 * Sin luz ni sombra donde OpenStreetMap dice mar (17-11, barrido global, Nuuk atlas z17: «franjas suaves de ~50 px» en el
 * mar). El corte de arriba (elevación ≤ 0) usa la costa del MODELO de elevación (celdas de 30 m de Copernicus, o el relleno
 * grueso de Terrarium al norte de 60°), que no casa con la orilla de OSM que dibujan el agua de los estilos y la costa viva:
 * en la tesela z14 5837/4351 de Nuuk la luz tenía alfa medio 14 (p95 115) a más de 30 m mar adentro, y a z17 cada celda
 * de 30 m ampliada ×8 era un bloque blando de sombra o de luz sobre el agua. Aquí se borra con la distancia con signo al
 * mar de OSM (servidor/costa-teselas.mjs, la misma de la costa viva y del recorte de la cobertura), con un fundido de unos
 * metros en la orilla. Sin tesela de costa (sin red), queda como estaba. Puro salvo la lectura de la costa. Devuelve los
 * píxeles tocados.
 */
export const recortarLuzMar = (sombra, luz, z, y, costa) => {
  const w = costa.w;
  const lat = latDe(y * N + N / 2, z);
  const mPx = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (N * 2 ** z);
  const fundido = Math.max(3, 1.5 * mPx);
  let n = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i;
    if (!sombra[k] && !luz[k]) continue;
    const fx = Math.min(w - 1.001, Math.max(0, ((i + 0.5) / N) * w - 0.5)), fy = Math.min(w - 1.001, Math.max(0, ((j + 0.5) / N) * w - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const r = (a, b) => costa.rgb[3 * (b * w + a)];
    const v = (r(x0, y0) * (1 - tx) + r(x0 + 1, y0) * tx) * (1 - ty) + (r(x0, y0 + 1) * (1 - tx) + r(x0 + 1, y0 + 1) * tx) * ty;
    const d = decodificarDistancia(v);
    if (d <= 0) continue;
    const f = Math.max(0, 1 - d / fundido);
    sombra[k] *= f; luz[k] *= f;
    n++;
  }
  return n;
};

const pendientes = new Map();
/** Tesela de luz del relieve (PNG RGBA de 256 px) para el sol (az, el). Siempre devuelve un PNG (transparente sin datos). */
export const teselaLuz = async (z, x, y, azPedido, elPedido, modo = 'c') => {
  modo = modo === 's' ? 's' : 'c';
  if (!(Number.isInteger(z) && z >= 0 && z <= 22 && x >= 0 && y >= 0 && x < 2 ** z && y < 2 ** z)) return null;
  if (z < ZOOM_MIN) return VACIA;
  if (z > ZOOM_MAX) return VACIA;
  const {az, el} = cuantizarSol(azPedido, elPedido);
  const f = rutaLuz(z, x, y, az, el, modo);
  if (existsSync(f)) return readFileSync(f);
  const k = f;
  if (!pendientes.has(k)) {
    pendientes.set(k, (async () => {
      try {
        const {e, fuente, latCentro} = await rejillaElevacion(z, x, y);
        if (!fuente) return VACIA; // sin datos: no se guarda (con red, se calculará la próxima vez)
        let max = 0;
        for (let i = 0; i < e.length; i++) if (e[i] > max) max = e[i];
        let b = VACIA;
        if (max >= 1) {
          const c = calcularLuz(e, z, latCentro, az, el, {soloSombras: modo === 's'});
          if (conMarOsm(z, x, y)) {
            const png = await teselaCosta(z, x, y).catch(() => null);
            const costa = png ? leerPng(png) : null;
            if (!costa) return pintarLuz(c, el, modo); // sin orilla de OSM (sin red): no se guarda, se recorta la próxima vez
            recortarLuzMar(c.sombra, c.luz, z, y, costa);
          }
          b = pintarLuz(c, el, modo);
        }
        mkdirSync(dirname(f), {recursive: true});
        writeFileSync(`${f}.tmp`, b);
        renameSync(`${f}.tmp`, f);
        return b;
      } finally {
        pendientes.delete(k);
      }
    })());
  }
  return pendientes.get(k);
};

/** /luz-relieve/{z}/{x}/{y}.png?az=..&el=.. → [z, x, y, az, el] o null. */
export const rutaPedida = (url) => {
  const [ruta, q = ''] = String(url ?? '').split('?');
  const m = /^\/?(\d{1,2})\/(\d{1,6})\/(\d{1,6})\.png$/.exec(ruta.replace(/^\/luz-relieve/, ''));
  if (!m) return null;
  const p = new URLSearchParams(q);
  return [+m[1], +m[2], +m[3], Number(p.get('az') ?? 225), Number(p.get('el') ?? 20), p.get('m') === 's' ? 's' : 'c'];
};
