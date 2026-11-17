// Distancia a la orilla REAL por tesela (z10–14) para la costa viva (src/costa-viva.ts): espuma de rompiente, transición
// someras→profundas, arena mojada. La orilla es la del mar de OpenStreetMap (capa `water`, clase `ocean`, de las
// teselas OpenFreeMap/OpenMapTiles), no el escalón de ~450 m de GEBCO que dejaba bordes rectos a escala de ciudad.
//  1. Se piden las 3×3 teselas vectoriales alrededor (la distancia no puede cortarse en el filo: sin costuras).
//  2. Se rasteriza el mar (relleno de regla no nula) y las playas (`landcover` clase `sand`) a 1536² px.
//  3. Distancia euclídea exacta (Felzenszwalb–Huttenlocher) al mar y a la tierra → distancia con signo en metros.
//  4. Se guarda la tesela central 512² en PNG: R = 128 + 127·signo·√(|d|/D) (D = 3 km; + mar, − tierra; resolución fina
//     junto a la orilla y monótona, así el filtro lineal de la GPU interpola bien), G = 255 si hay costa de mar a < D en
//     la tesela, B = playa (arena) 0–255. G = exposición al mar abierto (0–255): «fetch», el recorrido medio sobre agua
//     sin cruzar tierra en 16 direcciones (hasta EXPOSICION_M), suavizado; la cara protegida de un espigón queda baja
//     porque la tierra corta las direcciones hacia mar abierto. Antes: el máximo de la distancia a tierra en
//     un radio de EXPOSICION_M, dividido por ese radio. En una dársena, un canal o un río mapeado como mar no pasa de
//     unas decenas de metros (sin rompientes: muelles y espigones no tienen olas de playa); en costa abierta llega a 1.
// Caché: $EE_DATOS_GRANDES/costa (PNG) y costa-pbf (teselas vectoriales). Sin red y sin caché: null → 204.
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {PbfReader as Pbf} from 'pbf';
import {VectorTile} from '@mapbox/vector-tile';
import {escribirPng, leerPng} from './gebco-teselas.mjs';
import {rutaDatosGrandes} from './datos-grandes.mjs';

export const COSTA_Z = [10, 14];
/** Distancia (m) a la que la codificación satura. */
export const COSTA_D = 3000;
/** Radio (m) de la exposición al mar abierto. */
export const EXPOSICION_M = 600;
const TILEJSON = 'https://tiles.openfreemap.org/planet';
// Se rasteriza al doble (512 px por tesela): la orilla sale sin escalones de 10 m a z14 y la tesela se sirve a 512².
const T = 512, M = 3 * T;
const pendientes = new Map();
let plantilla = null;
let ultimoAviso = 0;

/** Codifica una distancia con signo (m) en un byte (128 = orilla). */
export const codificarDistancia = (d) => Math.max(0, Math.min(255, Math.round(128 + 127 * Math.sign(d) * Math.sqrt(Math.min(Math.abs(d), COSTA_D) / COSTA_D))));
/** Inversa de codificarDistancia. */
export const decodificarDistancia = (v) => { const s = (v - 128) / 127; return Math.sign(s) * s * s * COSTA_D; };

const urlTeselas = async () => {
  if (plantilla) return plantilla;
  const r = await fetch(TILEJSON, {signal: AbortSignal.timeout(15000)});
  plantilla = (await r.json()).tiles[0];
  return plantilla;
};

/** Tesela vectorial (buffer) de OpenFreeMap, guardada en disco; null si no se puede. */
export const pbfDe = async (z, x, y) => {
  const n = 2 ** z;
  if (y < 0 || y >= n) return Buffer.alloc(0);
  x = ((x % n) + n) % n;
  const f = join(rutaDatosGrandes('costa-pbf'), 'costa-pbf', String(z), String(x), `${y}.pbf`);
  if (existsSync(f)) return readFileSync(f);
  if (process.env.EE_HIPERREAL_SIN_RED === '1') return null;
  for (const espera of [0, 1000, 3000]) {
    if (espera) await new Promise((ok) => setTimeout(ok, espera));
    try {
      const r = await fetch((await urlTeselas()).replace('{z}', z).replace('{x}', x).replace('{y}', y), {signal: AbortSignal.timeout(20000)});
      if (r.status === 204 || r.status === 404) return Buffer.alloc(0);
      if (!r.ok) continue;
      const b = Buffer.from(await r.arrayBuffer());
      mkdirSync(dirname(f), {recursive: true});
      writeFileSync(`${f}.tmp`, b);
      renameSync(`${f}.tmp`, f);
      return b;
    } catch { /* reintento */ }
  }
  return null;
};

/** Relleno de regla no nula de los polígonos `geoms` (anillos en px del lienzo M×M) sobre `m` con el valor `v`. */
export const rellenar = (m, anillos, v = 1, ancho = M, alto = M) => {
  for (let py = 0; py < alto; py++) {
    const yc = py + 0.5, cortes = [];
    for (const r of anillos) {
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [x1, y1] = r[j], [x2, y2] = r[i];
        if (y1 <= yc && y2 > yc) cortes.push([x1 + ((yc - y1) * (x2 - x1)) / (y2 - y1), 1]);
        else if (y2 <= yc && y1 > yc) cortes.push([x1 + ((yc - y1) * (x2 - x1)) / (y2 - y1), -1]);
      }
    }
    if (!cortes.length) continue;
    cortes.sort((a, b) => a[0] - b[0]);
    let w = 0;
    for (let k = 0; k < cortes.length - 1; k++) {
      w += cortes[k][1];
      if (!w) continue;
      const a = Math.max(0, Math.ceil(cortes[k][0] - 0.5)), b = Math.min(ancho - 1, Math.floor(cortes[k + 1][0] - 0.5));
      for (let px = a; px <= b; px++) m[py * ancho + px] = v;
    }
  }
};

/** Distancia euclídea al cuadrado 1D (Felzenszwalb–Huttenlocher). */
const edt1 = (f, n, d, v, zz) => {
  let k = 0;
  v[0] = 0; zz[0] = -Infinity; zz[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s;
    do { const p = v[k]; s = (f[q] + q * q - (f[p] + p * p)) / (2 * q - 2 * p); } while (s <= zz[k] && --k >= 0);
    k++; v[k] = q; zz[k] = s; zz[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (zz[k + 1] < q) k++; const r = q - v[k]; d[q] = r * r + f[v[k]]; }
};
/** Distancia (px) de cada píxel al píxel más cercano con `m == objetivo`. */
export const distancia = (m, w, h, objetivo) => {
  const INF = 1e12, g = new Float64Array(w * h), n = Math.max(w, h);
  const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), zz = new Float64Array(n + 1);
  for (let i = 0; i < w * h; i++) g[i] = m[i] === objetivo ? 0 : INF;
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x];
    edt1(f, h, d, v, zz);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x];
    edt1(f, w, d, v, zz);
    for (let x = 0; x < w; x++) g[y * w + x] = Math.sqrt(d[x]);
  }
  return g;
};

/** Máximo en ventana cuadrada de lado 2r+1 (separable, van Herk/Gil-Werman: O(n) por fila). */
export const maximoVentana = (g, w, h, r) => {
  const tmp = new Float64Array(w * h), out = new Float64Array(w * h), n = Math.max(w, h);
  const izq = new Float64Array(n + 2 * r + 1), der = new Float64Array(n + 2 * r + 1), lin = new Float64Array(n + 2 * r);
  const k = 2 * r + 1;
  const pasada = (leer, escribir, largo, cuantas) => {
    for (let c = 0; c < cuantas; c++) {
      const L = largo + 2 * r;
      for (let i = 0; i < L; i++) { const j = i - r; lin[i] = j < 0 || j >= largo ? -Infinity : leer(c, j); }
      for (let i = 0; i < L; i++) izq[i] = i % k === 0 ? lin[i] : Math.max(izq[i - 1], lin[i]);
      for (let i = L - 1; i >= 0; i--) der[i] = i === L - 1 || (i + 1) % k === 0 ? lin[i] : Math.max(der[i + 1], lin[i]);
      for (let j = 0; j < largo; j++) escribir(c, j, Math.max(der[j], izq[j + 2 * r]));
    }
  };
  pasada((y, x) => g[y * w + x], (y, x, v) => { tmp[y * w + x] = v; }, w, h);
  pasada((x, y) => tmp[y * w + x], (x, y, v) => { out[y * w + x] = v; }, h, w);
  return out;
};

/**
 * Exposición (0..rpx) de cada píxel: el «fetch» medio sobre agua en 16 direcciones, hasta rpx, calculado a 1/4 de
 * resolución y suavizado. En tierra, el mayor de sus vecinos de agua (la arena de una costa abierta también lo está).
 */
export const exposicion = (mar, lado, rpx) => {
  const f = 4, n = Math.ceil(lado / f), R = Math.max(2, Math.ceil(rpx / f));
  const m = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let c = 0;
    for (let a = 0; a < f; a++) for (let b = 0; b < f; b++) c += mar[Math.min(lado - 1, y * f + a) * lado + Math.min(lado - 1, x * f + b)];
    // Un solo píxel de tierra basta para cortar (un espigón de 3 px no puede desaparecer al reducir).
    m[y * n + x] = c === f * f ? 1 : 0;
  }
  const e = new Float64Array(n * n);
  const dirs = Array.from({length: 16}, (_, k) => [Math.cos((k * Math.PI) / 8), Math.sin((k * Math.PI) / 8)]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!m[y * n + x]) continue;
    let suma = 0;
    for (const [dx, dy] of dirs) {
      let s = 1;
      for (; s <= R; s++) {
        const qx = Math.round(x + dx * s), qy = Math.round(y + dy * s);
        if (qx < 0 || qy < 0 || qx >= n || qy >= n) { s = R + 1; break; }   // fuera del lienzo: se supone abierto
        if (!m[qy * n + qx]) break;
      }
      suma += Math.min(s - 1, R);
    }
    // Media de las 16 direcciones; una costa recta abierta ve ~la mitad de ellas libres (media ≥ 0,45) → 1; por debajo de 0,15 → 0. Un canal (2 de 16) o la cara
    // protegida de un espigón (la tierra corta el abanico hacia mar abierto) se quedan bajos.
    e[y * n + x] = Math.min(1, Math.max(0, (suma / (16 * R) - 0.15) / 0.3));
  }
  // Suavizado 5×5 solo entre celdas de agua (no cruza un espigón); luego la tierra toma el mayor de sus vecinos de agua.
  const s2 = new Float64Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!m[y * n + x]) continue;
    let a = 0, c = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const qx = x + i, qy = y + j;
      if (qx < 0 || qy < 0 || qx >= n || qy >= n || !m[qy * n + qx]) continue;
      a += e[qy * n + qx]; c++;
    }
    s2[y * n + x] = a / c;
  }
  const t2 = maximoVentana(s2, n, n, 1);
  for (let i = 0; i < n * n; i++) if (!m[i]) s2[i] = t2[i];
  // Vuelta a resolución completa (bilineal), en unidades de rpx.
  const out = new Float64Array(lado * lado);
  for (let y = 0; y < lado; y++) for (let x = 0; x < lado; x++) {
    const gx = Math.min(n - 1.001, Math.max(0, (x + 0.5) / f - 0.5)), gy = Math.min(n - 1.001, Math.max(0, (y + 0.5) / f - 0.5));
    const x0 = Math.floor(gx), y0 = Math.floor(gy), u = gx - x0, v = gy - y0;
    // Bilineal solo entre celdas de la misma clase que el píxel (el agua tras un espigón no hereda la cara al mar).
    const clase = mar[y * lado + x];
    let a = 0, w = 0;
    for (const [i, j, p] of [[x0, y0, (1 - u) * (1 - v)], [x0 + 1, y0, u * (1 - v)], [x0, y0 + 1, (1 - u) * v], [x0 + 1, y0 + 1, u * v]]) {
      const k = Math.min(n - 1, j) * n + Math.min(n - 1, i);
      const q = (m[k] === clase || (!clase && !m[k]) ? 1 : 1e-3) * p;
      a += s2[k] * q; w += q;
    }
    out[y * lado + x] = rpx * (w > 0 ? a / w : 0);
  }
  return out;
};

// Islotes que faltan en el mar de OSM (13-11, «mar cerca»): una isla que la capa `water` no recorta salía cubierta de agua
// azul. Donde el relieve real (Terrarium de AWS: SRTM/EU-DEM/Copernicus, el mismo de la capa de relieve) supera
// COTA_ISLOTE m y el sitio está a más de LEJOS_OSM_M de toda tierra de OSM, es tierra. La distancia a la tierra de OSM evita
// que el relieve de 30 m, que se derrama sobre el mar al pie de un acantilado, mueva la orilla buena de OSM.
export const COTA_ISLOTE = 8;
export const LEJOS_OSM_M = 60;
const URL_TERRARIUM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const terrarium = async (z, x, y) => {
  const n = 2 ** z;
  x = ((x % n) + n) % n;
  if (y < 0 || y >= n) return null;
  const f = join(rutaDatosGrandes('terrarium-costa'), 'terrarium-costa', String(z), String(x), `${y}.png`);
  if (existsSync(f)) return leerPng(readFileSync(f));
  if (process.env.EE_HIPERREAL_SIN_RED === '1') return null;
  try {
    const r = await fetch(URL_TERRARIUM.replace('{z}', z).replace('{x}', x).replace('{y}', y), {signal: AbortSignal.timeout(15000)});
    if (!r.ok) return null;
    const b = Buffer.from(await r.arrayBuffer());
    const png = leerPng(b);
    if (!png) return null;
    mkdirSync(dirname(f), {recursive: true});
    writeFileSync(`${f}.tmp`, b);
    renameSync(`${f}.tmp`, f);
    return png;
  } catch {
    return null;
  }
};
/**
 * Marca como tierra (mar = 0) los píxeles del raster M² con cota > COTA_ISLOTE lejos de la tierra de OSM. `cota(i)` da la
 * cota del píxel i o null. Puro (lo usa la prueba). Devuelve cuántos píxeles cambió.
 */
export const islotesDeRelieve = (mar, lado, mpx, cota) => {
  const aTierra = distancia(mar, lado, lado, 0);
  const lejos = LEJOS_OSM_M / mpx;
  let n = 0;
  for (let i = 0; i < mar.length; i++) {
    if (!mar[i] || aTierra[i] <= lejos) continue;
    const h = cota(i);
    if (h !== null && h > COTA_ISLOTE) { mar[i] = 0; n++; }
  }
  return n;
};
/**
 * Latitud hasta la que el relieve de Terrarium vale para sacar islotes (17-11): SRTM llega a 60° N; más al norte Terrarium
 * rellena con modelos gruesos ampliados y en el fiordo de Nuuk da 5–26 m de «cota» donde OSM dice mar: la regla de los
 * islotes convertía en tierra todo el fiordo a más de LEJOS_OSM_M de la orilla (15 % de la tesela z14 5838/4351), y con esa
 * «tierra» la costa viva, el recorte del mar de la cobertura y el aplanado del relieve de servidor/dem-teselas.mjs no veían
 * el agua. Fuera de esta franja manda solo OSM.
 */
export const LAT_ISLOTES = 60;
/** Latitud del centro de la tesela z/y. */
export const latTesela = (z, y) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z))) * 180) / Math.PI;
/**
 * Ruta de la caché de una tesela de costa: v5 de siempre, v6 donde cambió la regla de los islotes (|lat| > LAT_ISLOTES).
 * Así no se rehacen las teselas que no cambian (la caché del PC del usuario sigue valiendo al sur de 60° N).
 */
export const rutaCosta = (z, x, y, base = rutaDatosGrandes('costa')) =>
  join(base, 'costa', Math.abs(latTesela(z, y)) > LAT_ISLOTES ? 'v6' : 'v5', String(z), String(x), `${y}.png`);
const islotes = async (mar, z, x, y) => {
  if (Math.abs(latTesela(z, y)) > LAT_ISLOTES) return true;
  const zt = Math.min(z, 14);
  const k = 2 ** (z - zt);
  const tes = new Map();
  await Promise.all([-1, 0, 1].flatMap((dy) => [-1, 0, 1].map(async (dx) => {
    const kx = Math.floor((x + dx) / k), ky = Math.floor((y + dy) / k);
    const q = `${kx}/${ky}`;
    if (!tes.has(q)) tes.set(q, null);
    tes.set(q, await terrarium(zt, kx, ky));
  })));
  if ([...tes.values()].some((t) => !t)) return false;
  const n = 2 ** z, lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n)));
  const mpx = (40075016.686 * Math.cos(lat)) / (T * n);
  islotesDeRelieve(mar, M, mpx, (i) => {
    // Píxel del raster → coordenada global en teselas z (x − 1 … x + 2) → píxel Terrarium (256² por tesela zt).
    const gx = x - 1 + ((i % M) + 0.5) / T, gy = y - 1 + (Math.floor(i / M) + 0.5) / T;
    const tx = Math.floor(gx / k), ty = Math.floor(gy / k);
    const t = tes.get(`${tx}/${ty}`);
    if (!t) return null;
    const px = Math.min(t.w - 1, Math.floor((gx / k - tx) * t.w)), py = Math.min(t.w - 1, Math.floor((gy / k - ty) * t.w));
    const j = (py * t.w + px) * 3;
    return t.rgb[j] * 256 + t.rgb[j + 1] + t.rgb[j + 2] / 256 - 32768;
  });
  return true;
};

/** Rasteriza mar y playa de las 3×3 teselas: {mar, playa, hayMar} o null si falta alguna. */
const rasterizar = async (z, x, y) => {
  const mar = new Uint8Array(M * M), playa = new Uint8Array(M * M);
  let hay = false;
  const bufs = await Promise.all([-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => pbfDe(z, x + dx, y + dy).then((b) => [dx, dy, b]))));
  if (bufs.some(([, , b]) => b === null)) return null;
  for (const [dx, dy, b] of bufs) {
    if (!b.length) continue;
    const vt = new VectorTile(new Pbf(b));
    const capa = (nom, filtro, dest) => {
      const l = vt.layers[nom];
      if (!l) return;
      const anillos = [];
      for (let i = 0; i < l.length; i++) {
        const f = l.feature(i);
        if (f.type !== 3 || !filtro(f.properties)) continue;
        const k = T / l.extent;
        for (const r of f.loadGeometry()) anillos.push(r.map((p) => [(dx + 1) * T + p.x * k, (dy + 1) * T + p.y * k]));
      }
      if (anillos.length) { rellenar(dest, anillos); if (dest === mar) hay = true; }
    };
    // El búfer de cada tesela se solapa con la vecina: rellenar dos veces la misma zona da lo mismo.
    capa('water', (p) => p.class === 'ocean' && p.brunnel !== 'tunnel', mar);
    capa('landcover', (p) => p.class === 'sand' || p.subclass === 'beach', playa);
  }
  // Sin relieve (sin red): la tesela vale con la orilla de OSM, pero no se guarda en la caché (se reintenta).
  const relieve = hay ? await islotes(mar, z, x, y) : true;
  return {mar, playa, hay, relieve};
};

/** Bytes RGB de la tesela de costa (512²) a partir del raster 1536² de mar y playa. Puro (lo usa la prueba). */
export const codificarTesela = (mar, playa, z, y, lado = M) => {
  const t = lado / 3;
  const n = 2 ** z, lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n)));
  const mpx = (40075016.686 * Math.cos(lat)) / (t * n);
  const aMar = distancia(mar, lado, lado, 1), aTierra = distancia(mar, lado, lado, 0);
  const rgb = Buffer.alloc(t * t * 3);
  let cerca = false;
  // Exposición: el máximo de la distancia a tierra (solo mar) en un radio de EXPOSICION_M.
  const rpx = Math.max(1, Math.round(EXPOSICION_M / mpx));
  const abierto = exposicion(mar, lado, rpx);
  for (let py = 0; py < t; py++) for (let px = 0; px < t; px++) {
    const i = (py + t) * lado + px + t, o = (py * t + px) * 3;
    // + en el mar (distancia a la tierra), − en tierra (distancia al mar); medio píxel: la orilla cae entre los dos.
    const d = mar[i] ? (aTierra[i] - 0.5) * mpx : -(aMar[i] - 0.5) * mpx;
    if (Math.abs(d) < COSTA_D) cerca = true;
    rgb[o] = codificarDistancia(d);
    rgb[o + 2] = playa[i] ? 255 : 0;
  }
  // Suavizado 3×3 de la playa (bordes sin escalera) y marca de costa en G.
  const b = Buffer.from(rgb);
  for (let py = 0; py < t; py++) for (let px = 0; px < t; px++) {
    let s = 0, c = 0;
    for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) {
      const qx = px + e, qy = py + a;
      if (qx < 0 || qy < 0 || qx >= t || qy >= t) continue;
      s += b[(qy * t + qx) * 3 + 2]; c++;
    }
    const o = (py * t + px) * 3;
    rgb[o + 2] = Math.round(s / c);
    rgb[o + 1] = cerca ? Math.max(1, Math.round((255 * abierto[(py + t) * lado + px + t]) / rpx)) : 0;
  }
  return rgb;
};

/** PNG de la tesela de costa z/x/y o null (sin red ni caché, o fuera de rango). */
export const teselaCosta = async (z, x, y) => {
  if (!(z >= COSTA_Z[0] && z <= COSTA_Z[1] && x >= 0 && y >= 0 && x < 2 ** z && y < 2 ** z)) return null;
  const f = rutaCosta(z, x, y);
  if (existsSync(f)) return readFileSync(f);
  const k = `${z}/${x}/${y}`;
  if (!pendientes.has(k)) {
    pendientes.set(k, (async () => {
      try {
        const r = await rasterizar(z, x, y);
        if (!r) {
          if (Date.now() - ultimoAviso > 30000) {
            ultimoAviso = Date.now();
            console.warn(`  [costa] Sin teselas de OpenFreeMap para ${k}: la orilla saldrá sin espuma · No coastline tiles for ${k}.`);
          }
          return null;
        }
        const png = escribirPng(T, T, codificarTesela(r.mar, r.playa, z, y));
        if (!r.relieve) return png;
        mkdirSync(dirname(f), {recursive: true});
        writeFileSync(`${f}.tmp`, png);
        renameSync(`${f}.tmp`, f);
        return png;
      } finally {
        pendientes.delete(k);
      }
    })());
  }
  return pendientes.get(k);
};
