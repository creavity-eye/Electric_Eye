// Sitio de lanzamiento en tierra firme (queja del 10-11: «la plataforma está medio puesta sobre el mar»). Máscara de
// agua real: public/data/oceano.geojson (Natural Earth 10 m, océano en celdas de 5°; precisión ~0,001° ≈ 110 m). La
// plataforma tipo Starbase (soporte orbital, torre de ~146 m, granja de tanques y explanada) ocupa unos 500 × 300 m
// (SpaceX, FAA PEA 2022): radio de huella HUELLA_KM; con el margen a la costa MARGEN_KM, el centro debe quedar a
// ≥ HUELLA_KM + MARGEN_KM del agua. Un sitio hipotético que no cumple se mueve al punto más cercano que sí cumple.
// Costa fina: cerca de las plataformas reales y los sitios de ejemplo manda public/data/costa-sitios.json (océano de
// OpenStreetMap a ~11 m, © OpenStreetMap contributors, ODbL; scripts/sitios-tierra/recortar-costa.mjs); fuera, Natural Earth.
// Terreno llano: pendiente media ≤ PENDIENTE_MAX en la huella con el DEM Terrarium (AWS, el mismo de la batimetría),
// teselas z12 (~38 m/px) guardadas en caché; sin red (EE_SIN_RED) o sin tesela, la pendiente no se mira.
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {leerPng} from './gebco-teselas.mjs';
import {rutaDatosGrandes} from './datos-grandes.mjs';

export const HUELLA_KM = 0.25;
export const MARGEN_KM = 0.3;
export const PENDIENTE_MAX = 3;
export const BLOQUE = 0.04;
export const CELDA = 0.0001;
const NB = Math.round(BLOQUE / CELDA);
// ── Costa fina (OSM) ──────────────────────────────────────────────────────────────────────────────────────────
let fina = null;
const cargarFina = () => {
  if (fina) return fina;
  fina = new Map();
  const ruta = new URL('../public/data/costa-sitios.json', import.meta.url);
  if (!existsSync(ruta)) return fina;
  for (const [k, rle] of Object.entries(JSON.parse(readFileSync(ruta, 'utf8')).bloques)) fina.set(k, rle);
  return fina;
};
const mascaras = new Map();
const mascara = (k) => {
  if (mascaras.has(k)) return mascaras.get(k);
  const rle = cargarFina().get(k);
  let m = null;
  if (rle) {
    m = new Uint8Array(NB * NB);
    let i = 0, v = 0;
    for (const n of rle) { if (v) m.fill(1, i, i + n); i += n; v ^= 1; }
  }
  mascaras.set(k, m);
  return m;
};
/** 1 agua, 0 tierra, null si no hay costa fina en ese punto. */
const aguaFina = (x, y) => {
  const bx = Math.floor(x / BLOQUE), by = Math.floor(y / BLOQUE);
  const m = mascara(`${bx},${by}`);
  if (!m) return null;
  const c = Math.min(NB - 1, Math.floor((x - bx * BLOQUE) / CELDA)), r = Math.min(NB - 1, Math.floor((y - by * BLOQUE) / CELDA));
  return m[r * NB + c];
};
/** ¿Hay costa fina (OSM) en [lon, lat]? */
export const conCostaFina = ([x, y]) => aguaFina(x, y) !== null;
const RUTA = new URL('../public/data/oceano.geojson', import.meta.url);
let anillos = null;
const cargar = () => {
  if (anillos) return anillos;
  anillos = [];
  for (const f of JSON.parse(readFileSync(RUTA, 'utf8')).features) {
    const g = f.geometry;
    const polis = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const pol of polis) {
      const caja = (a) => a.reduce((c, [x, y]) => [Math.min(c[0], x), Math.min(c[1], y), Math.max(c[2], x), Math.max(c[3], y)], [180, 90, -180, -90]);
      anillos.push({exterior: pol[0], huecos: pol.slice(1), caja: caja(pol[0]), cajasH: pol.slice(1).map(caja)});
    }
  }
  return anillos;
};
const dentro = (x, y, a) => {
  let d = false;
  for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
    const [xi, yi] = a[i];
    const [xj, yj] = a[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
};
const enCaja = (x, y, c, m = 0) => x >= c[0] - m && x <= c[2] + m && y >= c[1] - m && y <= c[3] + m;
/** ¿[lon, lat] cae en el mar? Costa fina de OSM donde la hay; si no, Natural Earth 10 m. */
export const enAgua = ([x, y]) => {
  const f = aguaFina(x, y);
  return f === null ? enAguaNE([x, y]) : f === 1;
};
const enAguaNE = ([x, y]) => cargar().some((p) => enCaja(x, y, p.caja) && dentro(x, y, p.exterior) &&
  !p.huecos.some((h, i) => enCaja(x, y, p.cajasH[i]) && dentro(x, y, h)));
// Bordes de celda de 5° del archivo: no son costa.
const deCelda = (a, b) => (a[0] === b[0] && a[0] % 5 === 0) || (a[1] === b[1] && a[1] % 5 === 0);
/** Distancia (km) de [lon, lat] a la costa; 0 si está en el agua. Busca hasta `radioKm`. */
export const distanciaCostaKm = (p, radioKm = 60) => {
  if (enAgua(p)) return 0;
  const [x, y] = p;
  const kx = 111.32 * Math.cos((y * Math.PI) / 180);
  const ky = 110.57;
  if (aguaFina(x, y) !== null) {
    // Costa fina: celda de agua más cercana dentro del radio (hasta 3 km; más allá, Natural Earth).
    const rk = Math.min(radioKm, 3);
    const nx = Math.ceil(rk / (kx * CELDA)), ny = Math.ceil(rk / (ky * CELDA));
    let d = Infinity, sinDatos = false;
    for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) {
      const dk = Math.hypot(i * CELDA * kx, j * CELDA * ky);
      if (dk >= d || dk > rk) continue;
      const a = aguaFina(x + i * CELDA, y + j * CELDA);
      if (a === null) sinDatos = true; else if (a === 1) d = dk;
    }
    if (d < Infinity) return Math.max(0, d - (CELDA * ky) / 2);
    if (!sinDatos && rk >= radioKm) return radioKm;
    if (!sinDatos) return Math.min(radioKm, Math.max(rk, distanciaNE(p, radioKm, kx, ky)));
  }
  return distanciaNE(p, radioKm, kx, ky);
};
const distanciaNE = (p, radioKm, kx, ky) => {
  const [x, y] = p;
  const m = radioKm / ky;
  let mejor = radioKm;
  const seg = (a, b) => {
    if (deCelda(a, b)) return;
    const ax = (a[0] - x) * kx; const ay = (a[1] - y) * ky;
    const bx = (b[0] - x) * kx; const by = (b[1] - y) * ky;
    const dx = bx - ax; const dy = by - ay;
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    mejor = Math.min(mejor, Math.hypot(ax + dx * t, ay + dy * t));
  };
  for (const pol of cargar()) {
    if (!enCaja(x, y, pol.caja, m / Math.max(0.2, Math.cos((y * Math.PI) / 180)))) continue;
    for (const a of [pol.exterior, ...pol.huecos]) for (let i = 1; i < a.length; i++) seg(a[i - 1], a[i]);
  }
  return mejor;
};
/** ¿Cabe la plataforma entera en tierra con su margen? */
export const sitioEnTierra = (p, {huella = HUELLA_KM, margen = MARGEN_KM} = {}) => distanciaCostaKm(p, huella + margen + 0.05) >= huella + margen;

// ── Terreno llano (DEM Terrarium) ────────────────────────────────────────────────────────────────────────────
const ZD = 12;
const URL_TERRARIUM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const dirTerrarium = () => process.env.EE_TERRARIUM_DIR ?? join(rutaDatosGrandes(), 'terrarium-sitios');
const memoria = new Map();
const tx = (lon) => ((lon + 180) / 360) * 2 ** ZD;
const ty = (lat) => ((1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2) * 2 ** ZD;
const leerTesela = (x, y) => {
  const k = `${x}/${y}`;
  if (memoria.has(k)) return memoria.get(k);
  const f = join(dirTerrarium(), String(ZD), String(x), `${y}.png`);
  const t = existsSync(f) ? leerPng(readFileSync(f)) : null;
  if (t) memoria.set(k, t);
  return t;
};
/** Cota (m) en [lon, lat] con interpolación bilineal, o null si la tesela no está en caché. */
export const cotaEn = (lon, lat) => {
  const X = tx(lon) * 256 - 0.5, Y = ty(lat) * 256 - 0.5;
  const x0 = Math.floor(X), y0 = Math.floor(Y);
  const v = (px, py) => {
    const t = leerTesela(Math.floor(px / 256), Math.floor(py / 256));
    if (!t) return null;
    const i = (((py % 256) + 256) % 256) * t.w + (((px % 256) + 256) % 256);
    return t.rgb[i * 3] * 256 + t.rgb[i * 3 + 1] + t.rgb[i * 3 + 2] / 256 - 32768;
  };
  const a = v(x0, y0), b = v(x0 + 1, y0), c = v(x0, y0 + 1), d = v(x0 + 1, y0 + 1);
  if ([a, b, c, d].includes(null)) return null;
  const fx = X - x0, fy = Y - y0;
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
};
/** Baja (y guarda) las teselas Terrarium z12 que cubren `radioKm` alrededor de p. Sin red (EE_SIN_RED) solo usa la caché. */
export const prepararCotas = async (p, radioKm = 16) => {
  if (process.env.EE_SIN_RED) return cotaEn;
  const dx = radioKm / (111.32 * Math.cos((p[1] * Math.PI) / 180)), dy = radioKm / 110.57;
  const xs = [Math.floor(tx(p[0] - dx)), Math.floor(tx(p[0] + dx))], ys = [Math.floor(ty(p[1] + dy)), Math.floor(ty(p[1] - dy))];
  const trabajos = [];
  for (let x = xs[0]; x <= xs[1]; x++) for (let y = ys[0]; y <= ys[1]; y++) {
    const f = join(dirTerrarium(), String(ZD), String(x), `${y}.png`);
    if (existsSync(f)) continue;
    trabajos.push((async () => {
      try {
        const r = await fetch(URL_TERRARIUM.replace('{z}', ZD).replace('{x}', x).replace('{y}', y), {signal: AbortSignal.timeout(8000)});
        if (!r.ok) return;
        mkdirSync(join(dirTerrarium(), String(ZD), String(x)), {recursive: true});
        writeFileSync(f, Buffer.from(await r.arrayBuffer()));
      } catch { /* sin red: la pendiente no se mira ahí */ }
    })());
  }
  await Promise.all(trabajos);
  return cotaEn;
};
/**
 * Pendiente media (grados) en la huella: rejilla de puntos cada 50 m en el círculo de radio `huella`, gradiente por
 * diferencias centradas a ±80 m (~2 píxeles z12: el ruido del SRTM a 1 píxel inventa pendientes). null si falta el DEM.
 */
export const pendienteMedia = (p, {huella = HUELLA_KM, cota = cotaEn} = {}) => {
  const kx = 111.32 * Math.cos((p[1] * Math.PI) / 180), ky = 110.57, h = 0.08, paso = 0.05;
  let suma = 0, n = 0;
  for (let j = -huella; j <= huella + 1e-9; j += paso) for (let i = -huella; i <= huella + 1e-9; i += paso) {
    if (Math.hypot(i, j) > huella + 1e-9) continue;
    const x = p[0] + i / kx, y = p[1] + j / ky;
    const e = cota(x + h / kx, y), o = cota(x - h / kx, y), nn = cota(x, y + h / ky), s = cota(x, y - h / ky);
    if ([e, o, nn, s].includes(null)) return null;
    const g = Math.hypot((e - o) / (2000 * h), (nn - s) / (2000 * h));
    suma += (Math.atan(g) * 180) / Math.PI;
    n++;
  }
  return n ? suma / n : null;
};
/** ¿Terreno llano (pendiente media ≤ PENDIENTE_MAX) en la huella? true si no hay DEM. */
export const sitioLlano = (p, {cota = cotaEn, huella = HUELLA_KM, pendienteMax = PENDIENTE_MAX} = {}) => {
  const g = pendienteMedia(p, {huella, cota});
  return g === null || g <= pendienteMax;
};
/** Plataforma entera en tierra, con margen a la costa y en terreno llano. */
export const sitioValido = (p, opciones = {}) => sitioEnTierra(p, opciones) && (!opciones.cota || sitioLlano(p, opciones));
/**
 * Lleva un sitio hipotético al punto más cercano donde la plataforma cabe en tierra con margen y en terreno llano (si se
 * pasa `cota`; ver prepararCotas) buscando en anillos cada 0,25 km, 48 direcciones, hasta 40 km. Devuelve
 * {punto, movidoKm, ajustado, pendiente}; si no encuentra sitio, el original y ajustado false.
 */
export const ajustarSitio = (p, opciones = {}) => {
  const pend = (q) => (opciones.cota ? pendienteMedia(q, {huella: opciones.huella ?? HUELLA_KM, cota: opciones.cota}) : null);
  const red = (g) => (g === null ? null : +g.toFixed(1));
  if (sitioValido(p, opciones)) return {punto: p, movidoKm: 0, ajustado: false, pendiente: red(pend(p))};
  const kx = 111.32 * Math.cos((p[1] * Math.PI) / 180);
  for (let r = 0.25; r <= 40; r += 0.25) {
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * 2 * Math.PI;
      const q = [+(p[0] + (r * Math.sin(a)) / kx).toFixed(5), +(p[1] + (r * Math.cos(a)) / 110.57).toFixed(5)];
      if (sitioValido(q, opciones)) return {punto: q, movidoKm: r, ajustado: true, pendiente: red(pend(q))};
    }
  }
  return {punto: p, movidoKm: 0, ajustado: false, pendiente: red(pend(p))};
};
