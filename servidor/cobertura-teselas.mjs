// Texturas del terreno según la cobertura real del suelo (docs/noche/tareas/mapas-nivel.md, agente A).
// Dato: ESA WorldCover 10 m v200 (2021, CC BY 4.0), leído BAJO DEMANDA de sus GeoTIFF optimizados (COG) en AWS con
// peticiones de rango: solo los bloques de 1024 px que pide la zona, guardados en $EE_DATOS_GRANDES/worldcover (caché por
// zona; servidor/datos-grandes.mjs). El servidor precalcula la tesela ya pintada; el editor solo la pinta (MapLibre raster).
//   /cobertura/g/{z}/{x}/{y}.png?b=RRGGBB&k=0..1&p=0..1  estilos gráficos: paleta por clase mezclada con la tierra del
//       estilo (b, fuerza k) + patrón cartográfico sutil (p): punteado de bosque, rayado de cultivo, grano de desierto…
//   /cobertura/f/{z}/{x}/{y}.png?g=0..1                    estilos foto (z ≥ 13): solo GRANO de paso alto de texturas
//       aéreas CC0 de Poly Haven (servidor/datos/texturas-suelo, scripts/cobertura/preparar-texturas.py) a su tamaño real en
//       metros, con mip: donde la foto EOX (10 m) se queda blanda. Nunca cambia el tono medio (luz blanca/negra con alfa).
//   /cobertura/estado  descargas y fallos.
// Sin red o con EE_COBERTURA_SIN_RED=1: solo la caché; sin dato, tesela transparente (y aviso en /cobertura/estado).
import {listaTejados, MATERIALES_TEJADO, tejadosRegion} from './tejados-region.mjs';
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {deflateSync, inflateSync} from 'node:zlib';
import os from 'node:os';
import {isMainThread, Worker} from 'node:worker_threads';
import {rutaDatosGrandes} from './datos-grandes.mjs';
import {COSTA_Z, decodificarDistancia, teselaCosta} from './costa-teselas.mjs';
import {leerPng} from './gebco-teselas.mjs';
import {pintarTejido, rasgosTesela} from './pueblo-teselas.mjs';
import {parcelasTesela} from './parcelas-osm.mjs';
import {aplicarRevelado} from './revelado-foto.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
export const CARPETA_WORLDCOVER = join(rutaDatosGrandes('worldcover'), 'worldcover');
const URL_WC = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{t}_Map.tif';
export const ZOOM_MIN = 6;
// z18 solo lo pide el GRANO de los estilos gráficos (src/cobertura-suelo.ts): a z17 MapLibre pide teselas de 256 px un nivel
// por encima de la vista y, con tope 17, el grano salía ampliado ×2 (borrón del barrido global, 14-11, atlas z17).
export const ZOOM_MAX = 18;
/** Clase de «sin dato» (bloque o cabecera que no cargó): ni tierra ni agua, no se pinta. */
const SIN_DATO = 255;
const SS = 512; // la clase se muestrea a 2× (512 por tesela): bordes suavizados al pintar a 256

/** Clases de ESA WorldCover → índice de src/coberturas.ts (0 = agua o sin dato). */
const CLASE = new Uint8Array(256);
[[10, 1], [20, 2], [30, 3], [40, 4], [50, 5], [60, 6], [70, 7], [80, 0], [90, 8], [95, 9], [100, 10]].forEach(([v, k]) => (CLASE[v] = k));

const estado = {descargas: 0, bytes: 0, fallos: 0, motivo: ''};
export const estadoCobertura = () => ({...estado, carpeta: CARPETA_WORLDCOVER, sinRed: process.env.EE_COBERTURA_SIN_RED === '1'});
const sinRed = () => process.env.EE_COBERTURA_SIN_RED === '1';

// ── Lectura de los COG de WorldCover ─────────────────────────────────────────────────────────────────────────────
let enCurso = 0;
const cola = [];
const turno = () => new Promise((ok) => (enCurso < 4 ? (enCurso++, ok()) : cola.push(ok)));
const libre = () => { const s = cola.shift(); if (s) s(); else enCurso--; };
const rango = async (url, a, b) => {
  await turno();
  try {
    let motivo = '';
    // Más paciencia (barrido global 11-11: en el PC del usuario, Manaos y Járkov a z10 salían con media pantalla sin
    // cobertura y un BORDE RECTO de tesela: la primera bajada de una zona nueva pasaba de 30 s con 4 a la vez).
    for (const espera of [0, 1000, 3000, 8000]) {
      if (espera) await new Promise((ok) => setTimeout(ok, espera));
      try {
        const r = await fetch(url, {headers: {Range: `bytes=${a}-${b}`, 'User-Agent': 'ElectricEye (cobertura del suelo; cache local)'},
          signal: AbortSignal.timeout(60000)});
        if (r.status === 404 || r.status === 403) return 'no-existe'; // fuera de tierra: WorldCover no tiene archivo
        if (r.status !== 206 && r.status !== 200) { motivo = `HTTP ${r.status}`; continue; }
        const buf = Buffer.from(await r.arrayBuffer());
        estado.descargas++;
        estado.bytes += buf.length;
        return buf;
      } catch (e) { motivo = String(e?.message ?? e).split('\n')[0]; }
    }
    estado.fallos++;
    estado.motivo = motivo;
    return null;
  } finally { libre(); }
};

/** Nombre del archivo de 3° × 3° que contiene (lon, lat): esquina suroeste, p. ej. N06W078. */
export const nombreCelda = (lon, lat) => {
  const la = Math.floor(lat / 3) * 3;
  const lo = Math.floor(lon / 3) * 3;
  return `${la < 0 ? 'S' : 'N'}${String(Math.abs(la)).padStart(2, '0')}${lo < 0 ? 'W' : 'E'}${String(Math.abs(lo)).padStart(3, '0')}`;
};

const leerU = (b, o, tipo, n) => {
  const out = [];
  for (let i = 0; i < n; i++) out.push(tipo === 3 ? b.readUInt16LE(o + 2 * i) : tipo === 16 ? Number(b.readBigUInt64LE(o + 8 * i)) : b.readUInt32LE(o + 4 * i));
  return out;
};
const TAM = {3: 2, 4: 4, 16: 8};
/** Cabecera de un COG: por nivel {ancho, alto, bloque, offsets, bytes}. Se guarda en disco (JSON) para no volver a pedirla. */
const cabeceras = new Map();
const cabecera = (celda) => {
  if (!cabeceras.has(celda)) cabeceras.set(celda, (async () => {
    const f = join(CARPETA_WORLDCOVER, 'cab', `${celda}.json`);
    if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
    if (sinRed()) return null;
    const url = URL_WC.replace('{t}', celda);
    let b = await rango(url, 0, 131071);
    if (b === 'no-existe') { guardar(f, JSON.stringify({mar: true})); return {mar: true}; }
    if (!b) return null;
    const extra = async (o, n) => { // valores fuera de los primeros 128 KB
      if (o + n <= b.length) return b.subarray(o, o + n);
      const r = await rango(url, o, o + n - 1);
      return Buffer.isBuffer(r) ? r : null;
    };
    const niveles = [];
    let ifd = b.readUInt32LE(4);
    while (ifd && niveles.length < 8) {
      const n = b.readUInt16LE(ifd);
      const t = {};
      for (let i = 0; i < n; i++) {
        const e = ifd + 2 + 12 * i;
        const tag = b.readUInt16LE(e), tipo = b.readUInt16LE(e + 2), cuenta = b.readUInt32LE(e + 4);
        const tam = (TAM[tipo] ?? 1) * cuenta;
        t[tag] = tam <= 4 ? leerU(b, e + 8, tipo, cuenta) : {tipo, cuenta, o: b.readUInt32LE(e + 8)};
      }
      const arr = async (v) => Array.isArray(v) ? v : leerU(await extra(v.o, TAM[v.tipo] * v.cuenta), 0, v.tipo, v.cuenta);
      niveles.push({ancho: t[256][0], alto: t[257][0], bloque: t[322][0], comp: t[259][0], offsets: await arr(t[324]), bytes: await arr(t[325])});
      ifd = b.readUInt32LE(ifd + 2 + 12 * n);
    }
    const cab = {niveles};
    guardar(f, JSON.stringify(cab));
    return cab;
  })().catch((e) => { estado.fallos++; estado.motivo = String(e?.message ?? e); cabeceras.delete(celda); return null; }));
  return cabeceras.get(celda);
};
const guardar = (f, datos) => {
  mkdirSync(dirname(f), {recursive: true});
  writeFileSync(`${f}.tmp`, datos);
  renameSync(`${f}.tmp`, f);
};

// Bloques ya descomprimidos (1 MB cada uno): los últimos 48 en memoria.
const bloques = new Map();
const bloque = (celda, nivel, i) => {
  const k = `${celda}/${nivel}/${i}`;
  if (bloques.has(k)) { const v = bloques.get(k); bloques.delete(k); bloques.set(k, v); return v; }
  const p = (async () => {
    const cab = await cabecera(celda);
    if (!cab || cab.mar) return null;
    const N = cab.niveles[nivel];
    if (!N.bytes[i]) return null;
    const f = join(CARPETA_WORLDCOVER, 'cog', celda, String(nivel), `${i}.bin`);
    let crudo = existsSync(f) ? readFileSync(f) : null;
    if (!crudo) {
      if (sinRed()) return null;
      const r = await rango(URL_WC.replace('{t}', celda), N.offsets[i], N.offsets[i] + N.bytes[i] - 1);
      if (!Buffer.isBuffer(r)) return null;
      guardar(f, r);
      crudo = r;
    }
    return new Uint8Array(N.comp === 8 || N.comp === 32946 ? inflateSync(crudo) : crudo);
  })().catch(() => null);
  bloques.set(k, p);
  if (bloques.size > 48) bloques.delete(bloques.keys().next().value);
  return p;
};

const latDeY = (y) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/**
 * Clases de la tesela muestreadas a 512 × 512 (índices de src/coberturas.ts). Caché en disco por tesela. null si no hay
 * dato (sin red y sin caché). Nivel del COG según la escala: el más fino que no se queda corto (submuestreo por punto).
 */
const clasesCache = new Map();
/** Teselas a las que les faltó algún bloque (red): no se cachean en el navegador, para que la siguiente vez se completen. */
const incompletas = new Set();
export const teselaIncompleta = (z, x, y) => incompletas.has(`${z}/${x}/${y}`);
export const clasesTesela = (z, x, y) => {
  const k = `${z}/${x}/${y}`;
  if (clasesCache.has(k)) return clasesCache.get(k);
  const p = (async () => {
    const f = join(CARPETA_WORLDCOVER, 'clases', String(z), String(x), `${y}.bin`);
    if (existsSync(f)) return new Uint8Array(inflateSync(readFileSync(f)));
    const n = 2 ** z;
    const gradosPx = 360 / n / SS;
    const nivel = Math.max(0, Math.min(6, Math.floor(Math.log2(gradosPx * 12000))));
    const esc = 12000 / 2 ** nivel; // píxeles del nivel por grado
    const lon = new Float64Array(SS), lat = new Float64Array(SS);
    for (let i = 0; i < SS; i++) lon[i] = ((x + (i + 0.5) / SS) / n) * 360 - 180;
    for (let j = 0; j < SS; j++) lat[j] = latDeY((y + (j + 0.5) / SS) / n);
    // Bloques necesarios
    const pedidos = new Map();
    const llave = new Array(SS * SS);
    for (let j = 0; j < SS; j++) {
      for (let i = 0; i < SS; i++) {
        const celda = nombreCelda(lon[i], lat[j]);
        const lo0 = Math.floor(lon[i] / 3) * 3, la0 = Math.floor(lat[j] / 3) * 3;
        const col = Math.floor((lon[i] - lo0) * esc), fila = Math.floor((la0 + 3 - lat[j]) * esc);
        llave[j * SS + i] = [celda, col, fila];
        if (!pedidos.has(celda)) pedidos.set(celda, null);
      }
    }
    const cabs = new Map();
    let faltan = false;
    for (const c of pedidos.keys()) { const cab = await cabecera(c); if (!cab) faltan = true; cabs.set(c, cab); }
    const out = new Uint8Array(SS * SS);
    const cacheB = new Map();
    for (let q = 0; q < out.length; q++) {
      const [celda, col, fila] = llave[q];
      const cab = cabs.get(celda);
      if (!cab) { out[q] = SIN_DATO; continue; }
      if (cab.mar) continue; // celda de mar abierto (WorldCover no la cubre): agua
      const N = cab.niveles[nivel];
      const c = Math.min(N.ancho - 1, col), r = Math.min(N.alto - 1, fila);
      const porFila = Math.ceil(N.ancho / N.bloque);
      const bi = Math.floor(r / N.bloque) * porFila + Math.floor(c / N.bloque);
      const kb = `${celda}/${bi}`;
      if (!cacheB.has(kb)) cacheB.set(kb, await bloque(celda, nivel, bi));
      const B = cacheB.get(kb);
      if (!B) { faltan = true; out[q] = SIN_DATO; continue; }
      out[q] = CLASE[B[(r % N.bloque) * N.bloque + (c % N.bloque)]];
    }
    if (!faltan) guardar(f, deflateSync(out));
    else incompletas.add(k);
    return out;
  })().finally(() => setTimeout(() => clasesCache.delete(k), 60000));
  clasesCache.set(k, p);
  return p;
};

// ── PNG ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (b) => { let c = -1; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const trozo = (tipo, datos) => {
  const t = Buffer.concat([Buffer.from(tipo), datos]);
  const l = Buffer.alloc(4); l.writeUInt32BE(datos.length);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc32(t));
  return Buffer.concat([l, t, c]);
};
export const png = (rgba, w = 256, h = 256) => {
  const crudo = Buffer.alloc((w * 4 + 1) * h);
  for (let j = 0; j < h; j++) Buffer.from(rgba.buffer, rgba.byteOffset + j * w * 4, w * 4).copy(crudo, j * (w * 4 + 1) + 1);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', ihdr), trozo('IDAT', deflateSync(crudo, {level: 6})), trozo('IEND', Buffer.alloc(0))]);
};

// ── Estilos gráficos: paleta por clase + patrón ──────────────────────────────────────────────────────────────────
/** Colores cartográficos por clase (mismos que la leyenda de src/coberturas.ts). */
export const PALETA_CLASES = [null, [62, 107, 64], [151, 150, 92], [196, 190, 118], [226, 196, 120], [176, 64, 52],
  [232, 214, 182], [246, 249, 252], [128, 140, 108], [70, 104, 78], [170, 165, 140]];
/**
 * Atlas clásico: verdes y ocres claros (sin grises): para atlas, documental, geopolítico, minimal, hipsométrico. Construido (16-11):
 * el tostado claro del casco urbano de National Geographic (232, 216, 184) y no un salmón de luminancia 0,77: la ciudad salía
 * tan oscura como el agua de la plataforma (Nueva York a z10, tierra − agua ≈ 0 frente a +0,09 del real).
 */
export const PALETA_ATLAS = [null, [163, 196, 132], [204, 206, 152], [221, 222, 168], [238, 221, 164], [238, 220, 192],
  [242, 230, 200], [250, 251, 252], [196, 202, 166], [160, 182, 140], [212, 208, 184]];
/**
 * «Calles» (OpenFreeMap liberty, 16-11): el color que el propio liberty da a cada cubierta de OSM, ya compuesto sobre su fondo
 * #F8F4F0 (k = 1): bosque = landcover_wood hsla(98,61%,72%,0,7) × 0,4 → (227, 239, 212), el mismo verde que mide su captura
 * real de la selva del Congo; pasto y matorral = landcover_grass (176, 213, 154) × 0,3; construido = landuse_residential
 * hsla(35,57%,88%,0,49); suelo desnudo = landcover_sand; nieve = landcover_ice × 0,8; cultivo, el fondo (liberty no pinta
 * farmland). Humedal y manglar aproximan su patrón wetland_bg (verde agua claro). Así la clase de 10 m de WorldCover sustituye
 * a los polígonos de OSM (que en la selva tienen huecos de borde recto) sin cambiar el registro del estilo.
 */
export const PALETA_CALLES = [null, [227, 239, 212], [226, 235, 214], [226, 235, 214], [248, 244, 240], [245, 236, 224],
  [247, 239, 195], [229, 237, 237], [221, 235, 224], [218, 234, 214], [232, 236, 222]];
/**
 * «Minimal» (OpenFreeMap positron, 16-11): los grises verdosos con que positron pinta cada cubierta de OSM (k = 1): bosque =
 * landcover_wood rgb(220, 224, 220), pasto y matorral = park rgb(230, 233, 229), construido = landuse_residential
 * rgb(234, 234, 230), nieve = glaciar hsl(0, 0 %, 98 %), cultivo y suelo desnudo = su fondo rgb(242, 243, 240); humedal y
 * manglar, entre el bosque y su agua rgb(194, 200, 202) (aproximado: positron no los distingue). Con la paleta del atlas a k 0,35
 * la selva de «minimal» salía verde (saturación 0,07–0,10) en un estilo que a z6 es gris (0,005), como Positron (≤ 0,02).
 */
export const PALETA_POSITRON = [null, [220, 224, 220], [230, 233, 229], [230, 233, 229], [242, 243, 240], [234, 234, 230],
  [242, 243, 240], [250, 250, 250], [214, 220, 220], [214, 222, 216], [236, 238, 234]];
// Humedal y manglar en colores apagados de marisma (oliva y salvia, sin azul): antes cian [180, 212, 190] / [102, 156, 150]
// y, a escala de calle, se leían como agua en cuadraditos sobre Boca Chica (referente: ortofoto NAIP de la laguna Madre).
const hash = (a, b) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Patrón sutil por clase en coordenadas globales de píxel (continuo entre teselas): factor multiplicativo de luz. */
const patron = (k, gx, gy) => {
  switch (k) {
    case 1: case 9: { // bosque/manglar: punteado de copas en rejilla de 6 px con jitter
      const cx = Math.floor(gx / 6), cy = Math.floor(gy / 6);
      const px = cx * 6 + 1 + hash(cx, cy) * 4, py = cy * 6 + 1 + hash(cy, cx + 7) * 4;
      const d = (gx + 0.5 - px) ** 2 + (gy + 0.5 - py) ** 2;
      return d < 1.6 ? -1 : d < 3 ? -0.4 : 0.15;
    }
    case 4: return ((gx + gy) % 7 + 7) % 7 === 0 ? -0.8 : 0.1; // cultivos: rayado diagonal
    case 3: case 10: return hash(gx, gy) > 0.94 ? -0.7 : 0; // pastizal/tundra: motas sueltas
    case 2: { const cx = Math.floor(gx / 9), cy = Math.floor(gy / 9); return gx % 9 === Math.floor(hash(cx, cy) * 8) && gy % 9 === Math.floor(hash(cy, cx) * 8) ? -1 : 0; }
    case 5: return (hash(gx, gy) - 0.5) * 0.5 + (hash(gx >> 2, gy >> 2) - 0.5) * 0.4; // ciudad: grano de tejados (sin trama rosa cuadriculada, crítico 11-11)
    case 6: return (hash(gx, gy) - 0.5) * 0.9; // desierto: grano
    // Humedal: matas de marisma y charcas someras en manchas sin periodo (ruido girado + grano); las rayitas en rejilla de
    // 5 × 8 px de antes eran una trama repetida (detector de periodicidad) y parecían una teja de agua.
    case 8: return 0.32 * ruido(gx / 7.3 + 0.37 * gy / 7.3, gy / 7.3 - 0.37 * gx / 7.3 + 5) + (hash(gx, gy) - 0.5) * 0.35;
    default: return 0;
  }
};


// Tejados por región: servidor/tejados-region.mjs (lo comparte el mapa: src/ciudad2d.ts, edificios del relevo de la foto).
/** Color de una cubierta: material elegido por su peso regional y brillo propio (sol, suciedad, edad) ±14 %. */
const tejado = (lista, tx, ty) => {
  const h = hash(tx * 7 + 3, ty * 13 + 1) * lista[lista.length - 1][0];
  const col = (lista.find(([w]) => h <= w) ?? lista[lista.length - 1])[1];
  const v = 0.86 + 0.28 * hash(tx + 11, ty + 17);
  return [col[0] * v, col[1] * v, col[2] * v];
};
const lonDeX = (xf) => xf * 360 - 180;
export {MATERIALES_TEJADO, tejadosRegion};

/**
 * Tierras de cultivo a escala de calle (z ≥ 15), procedimental y con la geometría de un campo real (referente: ortofotos
 * de la estepa de Járkov y de la Pampa, 0,5–1 m/px): parcelas rectangulares de 150–450 × 400–1200 m con una orientación
 * por comarca (catastro de ~3 km), lindes oscuras de 2–4 m, surcos paralelos que se promedian bajo el píxel, «tramlines»
 * (rodadas de tractor, dos huellas a 1,8 m cada 24 m) y bandas suaves de pasada de 12 m. Brillo propio por parcela
 * (cultivo, rastrojo, barbecho). Antes: la textura de tierra repetida daba una red de celdas «de hoja» (barrido 12-11).
 * Devuelve [-1, 1]. `mPx`: metros por píxel (lo más fino que no se resuelve se apaga en vez de hacer grano).
 */
/** Mancha de humedad del suelo (−1…1): dos octavas de ruido en ejes girados 37° y 71° (sin filas alineadas). */
const humedad = (X, Y) => {
  const r = (x, y, a, e) => { const c = Math.cos(a), s = Math.sin(a); return ruido((x * c - y * s) / e + 17, (x * s + y * c) / e - 4); };
  return 0.65 * r(X, Y, 0.65, 70) + 0.35 * r(X, Y, 1.24, 23);
};
/** Parcela del último `surcos()` (tipo de uso 0…1, tono propio y distancia a la linde en m): la usa pintarFoto para teñirla. */
export const ULTIMO_SURCO = {tipo: 0, id: 0, borde: 0, pista: Infinity};
export const surcos = (X, Y, mPx = 1, grafico = false) => {
  const COM = 3200;
  const ci = Math.floor(X / COM + 0.3 * ruido(Y / 2000, 3)), cj = Math.floor(Y / COM + 0.3 * ruido(X / 2000, 9));
  const th = (hash(ci * 5 + 1, cj * 3 + 7) - 0.5) * 1.2 + (hash(ci, cj) < 0.5 ? 0 : Math.PI / 2);
  const c = Math.cos(th), sn = Math.sin(th);
  const a = X * c + Y * sn, b = -X * sn + Y * c; // a: a lo largo de los surcos; b: a lo ancho
  const ancho = 150 + 300 * hash(ci + 3, cj + 11);
  const fila = Math.floor(b / ancho);
  const largo = 400 + 800 * hash(fila, ci * 7 + cj);
  const desfase = hash(fila + 5, cj) * largo;
  const col = Math.floor((a + desfase) / largo);
  const id1 = hash(fila * 13 + 1, col * 7 + 3), id2 = hash(col * 11 + 5, fila * 3 + 9);
  // Lindes: distancia al borde de la parcela (m).
  const db = Math.min(b - fila * ancho, (fila + 1) * ancho - b);
  const da = Math.min((a + desfase) - col * largo, (col + 1) * largo - (a + desfase));
  const borde = Math.min(da, db);
  const ver = (lam) => Math.max(0, Math.min(1, (lam / (2.2 * mPx)) - 0.4)); // 0 si el detalle mide < ~1 px
  let v = (id1 - 0.5) * 0.7; // tono propio de la parcela
  const tipo = id2;
  ULTIMO_SURCO.tipo = tipo; ULTIMO_SURCO.id = id1; ULTIMO_SURCO.borde = borde; // < 0,35 surcos marcados (tierra labrada) · < 0,75 cultivo en hileras · resto rastrojo/pasto
  const sw = b - fila * ancho;
  // Estilos gráficos: parcela, lindes y humedad; sin surcos ni rodadas (en el atlas se leían como persiana, QA 12-11).
  if (grafico) {
    v += humedad(X, Y) * 0.14;
    const lw0 = 2 + 2 * hash(fila, col);
    if (borde < lw0 + mPx) v = v * 0.4 - 0.55 * Math.max(0, 1 - Math.max(0, borde - lw0) / Math.max(mPx, 0.5));
    return Math.max(-1, Math.min(1, v));
  }
  v += (tipo < 0.35 ? 0.45 : tipo < 0.75 ? 0.22 : 0.06) * Math.cos((2 * Math.PI * sw) / 0.75) * ver(0.75);
  // Bandas de pasada de 12 m (sembradora/segadora): ±, suaves.
  v += (tipo < 0.75 ? 0.03 : 0.05) * Math.sin((2 * Math.PI * sw) / 12 + id1 * 6) * ver(12);
  // Rodadas cada 24 m: dos huellas de 0,5 m separadas 1,8 m.
  if (tipo >= 0.35 && tipo < 0.9) {
    const q = ((sw + id2 * 24) % 24 + 24) % 24;
    const h = Math.min(Math.abs(q - 11.1), Math.abs(q - 12.9));
    // Huella fina y rota (no continua): con 0,45 y el desenfoque de campo se leía como persiana (QA 12-11, Járkov z17).
    v -= 0.22 * Math.max(0, 1 - h / Math.max(0.5, mPx * 0.7)) * ver(1.8) * (0.55 + 0.45 * ruido(X / 30 + 3, Y / 30 + 1));
  }
  // Variación de suelo dentro de la parcela (humedad, manchas de 30–80 m).
  // Humedad del suelo: ruido girado y con dos octavas. El de valor en ejes se alineaba en filas y, en perspectiva y con
  // desenfoque, salía como franjas paralelas sobre toda la parcela (QA 12-11, Járkov z17).
  v += humedad(X, Y) * 0.14;
  // Linde: franja de hierba/zanja de 2–4 m más oscura.
  const lw = 2 + 2 * hash(fila, col);
  if (borde < lw + mPx) v = v * 0.4 - 0.55 * Math.max(0, 1 - Math.max(0, borde - lw) / Math.max(mPx, 0.5));
  return Math.max(-1, Math.min(1, v));
};

// Fuerzas del grano del campo, calibradas en Járkov contra la foto de Esri del mismo encuadre (execution/medir_campo.py y
// execution/detector_bache.py, en la emulación de scripts/prueba-suelo-foto-nitido.mjs y en el navegador con el cazador):
// KV vetas de siembra (cada octava ×PV la anterior), KM pasadas de 6 m, KF grano de matas de LF m, KR rodadas.
const KV = 0.7, PV = 0.6, KM = 0.25, KF = 0.22, LF = 1.1, KR = 0.4;
// De cerca (29-11, juez absoluto del coordinador: Járkov z17 en satélite se leía como pinceladas o barrido de movimiento, líneas
// 0,63 y fino 3,65 en el navegador frente a 0,40 y 1,55 de Esri): donde ya se resuelven las vetas de 1,3 m las vetas van a
// ×0,36 y menos estiradas (×2,6 en vez de ×5,4), las pasadas a 0,12, el grano a 0,13 y las rodadas a 0,22 (en el navegador eran
// dobles líneas oscuras más marcadas que en Esri) (emulación: líneas 0,61 → 0,45, fino 2,44 → 1,1; el navegador da ~×2 el fino de la emulación). A z14–15 (3–6 m/px) todo sigue igual: allí la veta de 5,2 m es
// el único detalle del campo (nitidez 6,9 en el navegador; umbral 6,5). El borrón de un campo así lo juzga campo_foto de
// execution/detector_bache.py (la foto de Esri del encuadre es igual de lisa a 2 px: 3,53).
const KV_CERCA = 0.32, KM_CERCA = 0.12, KF_CERCA = 0.13, KR_CERCA = 0.22, EL_LEJOS = 5.4, EL_CERCA = 2.6;
/**
 * Campo de una parcela REAL de OpenStreetMap a escala de calle (23-11, encargo jarkov-nuuk-real; servidor/parcelas-osm.mjs).
 * Con parcelas de OSM no se inventa ni la retícula de parcelas ni sus lindes ni su tinte (contradecían la foto: a z14
 * rectángulos norte–sur sobre los campos en diagonal de Járkov), y el color del campo es el de la foto. Lo que una foto aérea
 * de 0,3–1 m enseña dentro de un campo (Esri, Járkov z17, execution/medir_campo.py: coherencia del detalle fino 0,40, contraste
 * fino 1,55 % de la luz, ninguna mota) son LÍNEAS DE SIEMBRA: la densidad del cultivo varía a lo largo de cada pasada de la
 * sembradora, así que el detalle fino son vetas largas (decenas de metros) y estrechas (1–2 m) en la dirección de las hileras
 * (`th`: la de los lados largos del campo, encajada en la familia de lindes de su ventana z12), más las bandas de pasada de
 * 12 m y las rodadas cada 24 m. Las lindes son las aristas reales de farmland y wood (franja de hierba de 2–4 m) y las pistas,
 * los track de OSM. Nada de grano de suelo de roca: sus motas claras eran el «moteado» (3 ‰ de motas frente a 0,06 ‰).
 * `tipo`, `borde` y `pista` del último punto quedan en ULTIMO_SURCO. Devuelve [-1, 1].
 */
export const surcosParcela = (X, Y, mPx, grafico, th, borde, pista) => {
  const c = Math.cos(th), sn = Math.sin(th);
  const a = X * c + Y * sn, b = -X * sn + Y * c; // a: a lo largo de las hileras; b: a lo ancho
  const ver = (lam) => Math.max(0, Math.min(1, (lam / (2.2 * mPx)) - 0.4));
  // Uso del campo (labrado, en hileras, rastrojo) sin identificador estable entre teselas: un campo cortado por el borde de
  // una tesela z14 llega en dos trozos; un ruido de ~600 m anclado al mundo da lo mismo a los dos lados.
  const tipo = 0.5 + 0.5 * ruido(X / 640 + 31, Y / 640 - 17);
  ULTIMO_SURCO.tipo = tipo; ULTIMO_SURCO.borde = borde; ULTIMO_SURCO.pista = pista;
  let v = humedad(X, Y) * (grafico ? 0.14 : 0.08);
  if (!grafico) {
    // Vetas de siembra: ruido de valor estirado ×5 a lo largo de las hileras, en octavas de 0,65 · 1,3 · 2,6 · 5,2 m a lo ancho.
    // Cada octava solo si se resuelve (≥ ~1,5 px) y cede cuando la siguiente más fina ya se ve: así, a cualquier nivel de
    // tesela (MapLibre pinta el plano inclinado con z18 de cerca y z17–z16 más lejos), el detalle de píxel son vetas en la
    // dirección de las hileras, como en la foto de Esri, y no manchas (con el grano isótropo en octavas de 2,2 y 4,4 m el
    // campo salía moteado en el navegador: coherencia 0,25 frente a 0,40).
    const cerca = ver(1.3);
    const k = (KV + (KV_CERCA - KV) * cerca) * (tipo < 0.35 ? 0.55 : tipo < 0.8 ? 0.75 : 0.45);
    const EL = EL_LEJOS + (EL_CERCA - EL_LEJOS) * cerca;
    for (let o = 0, l = 0.65, pw = 1; o < 4; o++, l *= 2) {
      // La octava más fina que ya se ve la tapa en parte; la más gruesa (5,2 m) es la ÚNICA veta a z14–15 (3–6 m/px) y allí
      // pesa ×2,5 (con ×1 el campo de Járkov a z14 era una lámina: nitidez 6,4 en el navegador, umbral 6,5; Esri 13,2).
      const wv = ver(l) * (1 - 0.55 * (o > 0 ? ver(l / 2) : 0)) * (o === 3 ? 1 + 1.5 * (1 - ver(l / 2)) : 1);
      if (wv > 0) v += k * pw * wv * ruido(a / (EL * l) + 3.1 + 11 * o, b / l - 0.7 + 5 * o);
      pw *= PV;
    }
    // Pasadas de pulverizador y sembradora (~6 m a lo ancho, decenas de metros a lo largo): las vetas que la foto de Esri
    // enseña a z14 (3 m/px) dentro de cada campo.
    v += (KM + (KM_CERCA - KM) * cerca) * (1 - 0.65 * ver(2)) * ruido(a / 45 - 1.3, b / 6 + 8.2) * ver(6); // de cerca la tapan las vetas finas
    // Grano de las matas y del suelo entre hileras (~1 m): isótropo, gaussiano (dos ruidos girados, sin colas: nada de piedras
    // claras sueltas como en la textura de roca) y flojo.
    v += (KF + (KF_CERCA - KF) * cerca) * 0.7071 * (ruido(X / LF + 5.3, Y / LF - 2.1) + ruido((0.8 * X - 0.6 * Y) / (0.8 * LF) - 9.7, (0.6 * X + 0.8 * Y) / (0.8 * LF) + 4.4)) * ver(0.8 * LF);
    // Bandas de pasada de 12 m, suaves y con la fase deformada (no una persiana).
    v += 0.05 * Math.sin((2 * Math.PI * b) / 12 + 6 * ruido(a / 400, b / 400)) * ver(12);
    // Rodadas cada 24 m (dos huellas de 0,5 m a 1,8 m), rotas: en los campos en hileras y el rastrojo.
    if (tipo >= 0.35) {
      const q = ((b + 24 * ruido(X / 900 - 3, Y / 900 + 5)) % 24 + 24) % 24;
      const h = Math.min(Math.abs(q - 11.1), Math.abs(q - 12.9));
      // Por debajo del píxel conserva su cantidad (huellas de 2 × 0,5 m: cobertura 1 m / mPx), no se apaga: a z14 (3 m/px) la foto
      // de Esri aún enseña las rodadas como líneas tenues.
      v -= (KR + (KR_CERCA - KR) * cerca) * Math.max(0, 1 - h / Math.max(0.5, mPx * 0.5)) * Math.min(1, 1.2 / mPx) * (0.55 + 0.45 * ruido(a / 30 + 3, b / 30 + 1));
    }
  }
  // Simétrico en la foto: la luz se pinta en blanco cálido y la sombra en casi negro con el mismo alfa, y sobre un campo de luz
  // ~0,3 el blanco mueve ~2,8 veces más que el negro (175 frente a 62 niveles por unidad de alfa): el grano salía en motas
  // claras (DoG > 3 MAD, 1,3 ‰ frente a 0,06 ‰ de Esri). La parte clara del grano, a ×0,36.
  if (!grafico && v > 0) v *= 0.36;
  // Linde real: franja de hierba y zanja de 2–4 m, más oscura.
  const lw = 2.5 + 1.5 * (0.5 + 0.5 * ruido(a / 300, b / 300));
  if (borde < lw + mPx) v = v * 0.4 - 0.5 * Math.max(0, 1 - Math.max(0, borde - lw) / Math.max(mPx, 0.5));
  return Math.max(-1, Math.min(1, v));
};

/**
 * Trama a escala de calle (z ≥ 15) en METROS, no en píxeles de pantalla: el grano por píxel (hash) del suelo desnudo y las
 * motas del pasto, sobreescalados ×4 a z19, se leían como sal y pimienta en bloques (crítico 12-11, Boca Chica atlas).
 * Todo detalle ≥ 3 m (≥ 3 px a z17). Devuelve ~[-1, 1].
 */
const TRAMA_CALLE = [];
TRAMA_CALLE[6] = (X, Y) => humedad(X * 1.7, Y * 1.7) * 0.7 + ruido(X / 3.3 + 3, Y / 3.3) * 0.25; // arena, llanura mareal
TRAMA_CALLE[3] = TRAMA_CALLE[10] = (X, Y) => humedad(X, Y) * 0.6 - 0.9 * Math.max(0, ruido(X / 3.4, Y / 3.4 + 9) - 0.35); // matas
export const pintarGrafico = (clases, z, x, y, {base = [238, 228, 205], k = 0.5, p = 0.5, pal = 'carto'} = {}) => {
  const out = new Uint8Array(256 * 256 * 4);
  const cols = (pal === 'atlas' ? PALETA_ATLAS : pal === 'calles' ? PALETA_CALLES : pal === 'positron' ? PALETA_POSITRON : PALETA_CLASES).map((c) => c && c.map((v, i) => base[i] + (v - base[i]) * k));
  // Ciudad desde z12: mosaico de cubiertas de la región (~12 m; a z12–13, varios tejados por píxel se promedian) mezclado con el
  // color de la clase: cartográfico, pero con la variedad de un pueblo real (nunca una mancha de un solo tono).
  const n = 2 ** z;
  // Positron (pal=positron, «minimal», 17-11): sin mosaico de tejados. Positron real pinta el construido de un gris liso
  // (residential rgb(234, 234, 230)); con la teja de la región mezclada al 30–55 % el casco de Marsella a z17 era un mosaico
  // rosado de ~12 m (rayas 5,18 frente a 3,69 de Positron real en el mismo encuadre). Lo urbano lo dibuja el plano en sus grises.
  const lista = z >= 12 && pal !== 'positron' ? listaTejados(lonDeX((x + 0.5) / n), latDeY((y + 0.5) / n)) : null;
  const mPx = lista ? (40075016.686 * Math.cos((latDeY((y + 0.5) / n) * Math.PI) / 180)) / (256 * n) : 1;
  const mezcla = lista ? Math.min(0.55, 0.3 + 0.06 * (z - 12)) : 0;
  const celda = lista ? Math.max(1, 12 / mPx) : 1; // píxeles por tejado
  const muestras = lista ? Math.max(1, Math.min(4, Math.round(mPx / 12))) : 1;
  const mPxG = (40075016.686 * Math.cos((latDeY((y + 0.5) / n) * Math.PI) / 180)) / (256 * n);
  // Coordenadas con escala FIJA por zona (la del antepasado z6), como pintarFoto: con la escala de cada fila la fase
  // saltaba entre teselas y salían rayas (prueba-grano-isotropo).
  const n6g = 2 ** Math.min(6, z), y6g = Math.floor(y / 2 ** (z - Math.min(6, z)));
  const mTG = (40075016.686 * Math.cos((latDeY((y6g + 0.5) / n6g) * Math.PI) / 180)) / (256 * n);
  // Bordes de clase SUAVES a escala de calle (Boca Chica en atlas a z18, 12-11): con el píxel de 10 m de WorldCover a más de
  // ~2,5 px de pantalla, cada clase se leía como cuadraditos de bordes rectos. Como en pintarFoto, cada clase pesa su
  // fracción en una ventana de ~8 m (tablas de áreas sumadas), y el centro de la ventana se deforma con ruido global
  // (continuo entre teselas): bordes fundidos e irregulares, como la orilla de una marisma, nunca una escalera.
  const suave = mPxG < 10 / 2.5;
  const mSSg = mPxG / 2, W1 = SS + 1;
  const Rg = Math.max(1, Math.min(48, Math.round(4 / mSSg)));
  const satsG = new Map();
  if (suave) {
    for (const k of new Set(clases)) {
      if (!k || k === SIN_DATO) continue;
      const S = new Float32Array(W1 * W1);
      for (let j = 0; j < SS; j++) {
        let fila = 0;
        for (let i = 0; i < SS; i++) { fila += clases[j * SS + i] === k ? 1 : 0; S[(j + 1) * W1 + i + 1] = S[j * W1 + i + 1] + fila; }
      }
      satsG.set(k, S);
    }
  }
  const cajaG = (S, ci, cj) => {
    const x0 = Math.max(0, Math.min(SS - 1, ci - Rg)), x1 = Math.max(x0 + 1, Math.min(SS, ci + Rg + 1));
    const y0 = Math.max(0, Math.min(SS - 1, cj - Rg)), y1 = Math.max(y0 + 1, Math.min(SS, cj + Rg + 1));
    return (S[y1 * W1 + x1] - S[y0 * W1 + x1] - S[y1 * W1 + x0] + S[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0));
  };
  const ancho = 10 / mSSg; // un píxel de WorldCover, en muestras
  for (let j = 0; j < 256; j++) {
    for (let i = 0; i < 256; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      const gx = x * 256 + i, gy = y * 256 + j;
      let pesos = null;
      if (suave) {
        const X = (gx + 0.5) * mTG, Y = (gy + 0.5) * mTG;
        // Tercera octava fina (±2 m en ondas de 3 m, 12-11): con solo las dos primeras el borde fundido seguía recto a lo
        // largo de cada píxel de 10 m (48–61 % del borde en tramos rectos en Boca Chica y Doñana, prueba-cobertura-saturados).
        const wx = 0.55 * ancho * (ruido(X / 17 + 3.1, Y / 17 - 7.7) + 0.5 * ruido(X / 6.5 - 1.3, Y / 6.5 + 2.9)) + (2 / mSSg) * ruido(X / 3.1 + 4.2, Y / 3.1 - 0.7);
        const wy = 0.55 * ancho * (ruido(X / 17 - 5.3, Y / 17 + 1.9) + 0.5 * ruido(X / 6.5 + 8.1, Y / 6.5 - 4.4)) + (2 / mSSg) * ruido(X / 3.1 - 6.6, Y / 3.1 + 3.3);
        const ci = Math.round(2 * i + 1 + wx), cj = Math.round(2 * j + 1 + wy);
        pesos = [];
        let tierra = 0;
        for (const [k, S] of satsG) { const w = cajaG(S, ci, cj); if (w > 0.004) { pesos.push([k, w]); tierra += w; } }
        if (tierra <= 0.02) continue;
      }
      for (const [c, wq] of pesos ?? [[0, 0], [1, 0], [0, 1], [1, 1]].map(([di, dj]) => [clases[(2 * j + dj) * SS + 2 * i + di], 1])) {
        if (!c || c === SIN_DATO) continue;
        let col = cols[c];
        if (c === 5 && lista) {
          let tr = 0, tg = 0, tb = 0;
          for (let s2 = 0; s2 < muestras * muestras; s2++) {
            let u = gx + (s2 % muestras + 0.5) / muestras, v = gy + (Math.floor(s2 / muestras) + 0.5) / muestras;
            // A escala de calle, manzanas que siguen calles algo torcidas (±3–4,5 m, como pintarFoto): la cuadrícula recta
            // de 12 m se leía como «Minecraft» junto a Starbase (crítico 12-11, atlas z18).
            if (z >= 15) {
              const XM = (gx + 0.5) * mTG, YM = (gy + 0.5) * mTG;
              u += (3 * ruido(XM / 9 + 5, YM / 9) + 1.5 * ruido(XM / 31, YM / 31 - 3)) / mPx;
              v += (3 * ruido(XM / 9, YM / 9 + 7) + 1.5 * ruido(XM / 31 + 8, YM / 31)) / mPx;
            }
            const t = tejado(lista, Math.floor((u + 0.35 * celda * hash(Math.floor(v / celda), 3)) / celda), Math.floor(v / celda));
            tr += t[0]; tg += t[1]; tb += t[2];
          }
          const q = muestras * muestras;
          col = [col[0] + (tr / q - col[0]) * mezcla, col[1] + (tg / q - col[1]) * mezcla, col[2] + (tb / q - col[2]) * mezcla];
        }
        // A escala de calle (z ≥ 15) la trama pesa más: si no, una isla de bosque a z17 era una lámina lisa (barrido 11-11, Komodo).
        // La ciudad (clase 5) con su grano de tejados ×3: a z9–11, antes de las calles de OSM, Manhattan era una mancha
        // salmón lisa (ronda 3, Nueva York geopolítico z10).
        // Cultivo a escala de calle: la parcela real (surcos) en vez del rayado diagonal fijo en píxeles de pantalla.
        const f = c === 4 && z >= 15
          ? 1 + 0.16 * p * 1.2 * surcos((gx + 0.5) * mTG, (gy + 0.5) * mTG, mPxG, true)
          : z >= 15 && TRAMA_CALLE[c] ? 1 + 0.22 * p * TRAMA_CALLE[c]((gx + 0.5) * mTG, (gy + 0.5) * mTG)
            : 1 + 0.14 * p * (z >= 15 ? 3.6 : z >= 13 ? 1.6 : 1) * (c === 5 && z < 13 ? 3 : 1) * patron(c, gx, gy);
        r += col[0] * f * wq; g += col[1] * f * wq; b += col[2] * f * wq; a += wq;
      }
      const o = (j * 256 + i) * 4;
      if (!a) continue;
      // Sin saturar: el Uint8Array no recorta, da la vuelta (a 256 el rojo vuelve a 0): la arena clara con trama ×1,14
      // salía en motas CIAN y azules sobre las marismas de Boca Chica (atlas z17–18, 12-11).
      out[o] = Math.min(255, r / a); out[o + 1] = Math.min(255, g / a); out[o + 2] = Math.min(255, b / a);
      out[o + 3] = Math.min(1, pesos ? a : a / 4) * 255;
    }
  }
  return out;
};

// ── Estilos foto: grano de texturas aéreas CC0 ───────────────────────────────────────────────────────────────────
const CARPETA_TEX = join(AQUI, 'datos', 'texturas-suelo');
let texturas = null;
const cargarTexturas = () => {
  if (texturas) return texturas;
  const meta = JSON.parse(readFileSync(join(CARPETA_TEX, 'texturas.json'), 'utf8'));
  texturas = {};
  for (const [n, m] of Object.entries(meta)) {
    const base = new Int8Array(inflateSync(readFileSync(join(CARPETA_TEX, `${n}.bin`))).buffer.slice(0));
    // Pirámide de mips (promedio 2×2): el grano se apaga solo cuando un píxel de pantalla cubre varios del original.
    const mips = [Float32Array.from(base, (v) => v / 100)];
    for (let t = 512; t > 1; t /= 2) {
      const a = mips.at(-1), h = t / 2, m = new Float32Array(h * h);
      for (let j = 0; j < h; j++) for (let i = 0; i < h; i++) m[j * h + i] = (a[2 * j * t + 2 * i] + a[2 * j * t + 2 * i + 1] + a[(2 * j + 1) * t + 2 * i] + a[(2 * j + 1) * t + 2 * i + 1]) / 4;
      mips.push(m);
    }
    texturas[n] = {metros: m.metros, mips};
  }
  return texturas;
};
/** Textura por clase (null: sin grano, o grano procedural de copas para el bosque). */
// Humedal: `aerial_ground_rock` (manchas sin dirección). `aerial_mud_1` tiene trazos rectos (rodadas) y, sumada a su copia
// girada 90° (grano isótropo), tejía una cuadrícula de tela sobre toda la marisma (crítico 12-11, Boca Chica atlas z17);
// `dirt_aerial_02` trae una red de diagonales. Prueba: scripts/prueba-cobertura-saturados.mjs (malla del grano).
const TEX_CLASE = [null, 'copas', 'aerial_grass_rock', 'aerial_grass_rock', 'dirt_aerial_02', 'aerial_asphalt_01',
  'aerial_sand', null, 'aerial_ground_rock', 'copas', 'aerial_ground_rock'];
const muestra = (t, u, v, mip) => { // u, v en repeticiones; bilineal con envoltura
  const m = t.mips[mip], n = 512 >> mip;
  const fx = (((u % 1) + 1) % 1) * n - 0.5, fy = (((v % 1) + 1) % 1) * n - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
  const g = (i, j) => m[((j + n) % n) * n + ((i + n) % n)];
  return (g(x0, y0) * (1 - ax) + g(x0 + 1, y0) * ax) * (1 - ay) + (g(x0, y0 + 1) * (1 - ax) + g(x0 + 1, y0 + 1) * ax) * ay;
};
const ruido = (u, v) => { // ruido de valor suave en [-1, 1]
  const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
  const s = (t) => t * t * (3 - 2 * t);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return ((a * (1 - s(fu)) + b * s(fu)) * (1 - s(fv)) + (c * (1 - s(fu)) + d * s(fu)) * s(fv)) * 2 - 1;
};

// ── Dosel de selva procedimental (sin textura repetida): copas de 3–11 m de radio sobre rejilla con jitter, girada y
// deformada (sin ejes), cúpula iluminada desde el sol real (s=azimut,elevación), sombra proyectada en 3 pasos y claros
// oscuros entre copas. Variación de especie por copa y manchas de 40–160 m de ruido fBm. Devuelve [-1, 1].
const CELDA = 8.5;
const altura = (u, v, out) => { // copa más alta en (u, v): {h, nx, ny, nz} (h = 0 si claro)
  const ci = Math.floor(u / CELDA), cj = Math.floor(v / CELDA);
  let best = 0, bnx = 0, bny = 0, bnz = 1, tono = 0;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const a = ci + di, b = cj + dj;
    const h1 = hash(a * 3 + 11, b * 7 + 5);
    // Claros: más donde el bosque es secundario o abierto (densidad que varía a 60–200 m), nunca uniforme.
    if (h1 < 0.06 + 0.16 * Math.max(0, fbm(a * CELDA / 140 + 9, b * CELDA / 140))) continue;
    const px = (a + 0.15 + 0.7 * hash(a, b + 91)) * CELDA, py = (b + 0.15 + 0.7 * hash(a + 37, b)) * CELDA;
    const r = 2.4 + 10.5 * hash(a + 13, b + 29) ** 2.6; // copas de 2,4 a 13 m: palmas, guarumos y emergentes // la mayoría 3–6 m, algún emergente de 10 m
    const dx = u - px, dy = v - py, q = (dx * dx + dy * dy) / (r * r);
    if (q >= 1) continue;
    const hz = r * 1.6 * (0.6 + 0.4 * h1) * Math.sqrt(1 - q) + r * 1.2; // cúpula sobre el tronco
    if (hz > best) { best = hz; const k = Math.sqrt(1 - q) + 1e-3; bnx = dx / r; bny = dy / r; bnz = k; tono = hash(a + 71, b + 3) - 0.5; }
  }
  out.nx = bnx; out.ny = bny; out.nz = bnz; out.tono = tono;
  return best;
};
const fbm = (u, v) => 0.6 * ruido(u, v) + 0.3 * ruido(u * 2.13 + 7.1, v * 2.13 - 3.3) + 0.1 * ruido(u * 4.7 - 1.7, v * 4.7 + 9.2);
const N1 = {}, N2 = {};
export const dosel = (X, Y, sol = {az: 250, el: 20}) => {
  // Giro de 31° y deformación suave: la rejilla de copas no se alinea con ningún eje ni se repite.
  const c = 0.857, s = 0.515;
  let u = X * c - Y * s, v = X * s + Y * c;
  u += 2.2 * ruido(X / 19 + 3, Y / 19); v += 2.2 * ruido(X / 19, Y / 19 + 8);
  const h = altura(u, v, N1);
  const az = (sol.az * Math.PI) / 180, el = (Math.max(4, sol.el) * Math.PI) / 180;
  // Dirección al sol en coordenadas de tesela (x este, y SUR) llevada al dominio girado.
  const sx0 = Math.sin(az), sy0 = -Math.cos(az);
  const sx = sx0 * c - sy0 * s, sy = sx0 * s + sy0 * c;
  const ce = Math.cos(el), se = Math.sin(el);
  let luz;
  if (h <= 0) luz = -0.85; // claro: sotobosque en sombra
  else {
    // Copa en coliflor, no cúpula lisa: racimos de hojas de ~1–2 m inclinan la normal (una cúpula lisa por copa se leía
    // como guijarros o escamas desde el dron; QA noche-imagen 12-11). Dos octavas giradas, más marcadas hacia el borde.
    const borde = 1 - Math.min(1, N1.nz);
    const gx = ruido(u / 1.6 + 17, v / 1.6) + 0.5 * ruido(u / 0.8 - 3, v / 0.8 + 41);
    const gy = ruido(u / 1.6, v / 1.6 + 29) + 0.5 * ruido(u / 0.8 + 13, v / 0.8 - 7);
    const k2 = 0.55 + 0.6 * borde;
    const nx = N1.nx + k2 * gx, ny = N1.ny + k2 * gy, nz = N1.nz;
    const lam = (nx * sx * ce + ny * sy * ce + nz * se) / Math.hypot(nx, ny, nz);
    luz = 0.7 * (Math.max(-0.2, lam) - 0.45) / 0.55 + 0.55 * N1.tono; // especies: tono propio por copa
    // Hueco de sombra entre racimos dentro de la copa.
    luz -= 0.22 * Math.max(0, -ruido(u / 1.1 + 5, v / 1.1 - 9) - 0.35);
  }
  // Sombra proyectada: algo más alto entre el punto y el sol.
  const tg = se / ce;
  for (const paso of [2.5, 5, 9]) {
    const hs = altura(u + sx * paso, v + sy * paso, N2);
    if (hs > h + paso * tg) { luz = Math.min(luz, -0.4 - 0.25 * (h <= 0)); break; }
  }
  const manchas = 0.34 * fbm(X / 220 + 40, Y / 220) + 0.18 * fbm(X / 60, Y / 60 + 21);
  ULTIMO_DOSEL.tono = h > 0 ? N1.tono : 0;
  return Math.max(-1, Math.min(1, luz * 0.8 + manchas));
};
/** Tono de especie de la última copa evaluada (−0,5…0,5): tinta la luz de cada copa (olivo, verde hondo, amarillento). */
export const ULTIMO_DOSEL = {tono: 0};

export const pintarFoto = (clases, z, x, y, {g = 0.5, sol, grafico = false, tejido = null, parcelas = null} = {}) => {
  const T = cargarTexturas();
  const out = new Uint8Array(256 * 256 * 4);
  const n = 2 ** z;
  const C = 40075016.686;
  // Mezcla SUAVE de clases (crítico 11-11, captura a z17): cada píxel de 10 m de WorldCover salía como un escalón recto
  // (bordes «tipo Minecraft» entre bosque, pasto y cultivo). Ahora cada textura pesa la fracción de su clase en una ventana
  // de ~15 m (tablas de áreas sumadas por clase): bordes fundidos, sin escalera, a cualquier zoom.
  const mSS = (C * Math.cos((latDeY((y + 0.5) / n) * Math.PI) / 180)) / (SS * n);
  const R = Math.max(1, Math.min(48, Math.round(7.5 / mSS)));
  const W1 = SS + 1;
  const presentes = [...new Set(clases)].filter((c) => c && c !== SIN_DATO && TEX_CLASE[c] !== undefined);
  const sats = new Map();
  for (const k of [...presentes, -1]) {
    const S = new Float32Array(W1 * W1);
    for (let j = 0; j < SS; j++) {
      let fila = 0;
      for (let i = 0; i < SS; i++) {
        const c = clases[j * SS + i];
        fila += k === -1 ? (c && c !== SIN_DATO ? 1 : 0) : c === k ? 1 : 0;
        S[(j + 1) * W1 + i + 1] = S[j * W1 + i + 1] + fila;
      }
    }
    sats.set(k, S);
  }
  const caja = (S, ci, cj) => {
    const x0 = Math.max(0, ci - R), x1 = Math.min(SS, ci + R + 1), y0 = Math.max(0, cj - R), y1 = Math.min(SS, cj + R + 1);
    return (S[y1 * W1 + x1] - S[y0 * W1 + x1] - S[y1 * W1 + x0] + S[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0));
  };
  const listaT = listaTejados(lonDeX((x + 0.5) / n), latDeY((y + 0.5) / n));
  const n6 = 2 ** Math.min(6, z), y6 = Math.floor(y / 2 ** (z - Math.min(6, z)));
  const mT = (C * Math.cos((latDeY((y6 + 0.5) / n6) * Math.PI) / 180)) / (256 * n);
  for (let j = 0; j < 256; j++) {
    const lat = latDeY((y + (j + 0.5) / 256) / n);
    const mPx = (C * Math.cos((lat * Math.PI) / 180)) / (256 * n); // metros de suelo por píxel
    for (let i = 0; i < 256; i++) {
      // Coordenadas de la textura con escala FIJA por zona (la del antepasado z6, ~600 km): con mPx de cada fila, X ≈ 10⁶ m
      // cambiaba de fase fila a fila y el grano salía en RAYAS horizontales (barrido global 11-11, Chamonix z17;
      // scripts/prueba-grano-isotropo.mjs). El tamaño en metros sigue siendo el de la fila (mPx) para elegir el mip.
      const X = (x * 256 + i) * mT, Y = (y * 256 + j) * mT;
      const ci = 2 * i + 1, cj = 2 * j + 1;
      const tierra = caja(sats.get(-1), ci, cj);
      if (tierra <= 0.02) continue;
      let d = 0, wb = 0, wu = 0, tonoCopa = 0, wc = 0, ampC = 0;
      // Dirección de las hileras de la parcela de OSM de este píxel (servidor/parcelas-osm.mjs), o la de su ventana z12.
      const q0 = j * 256 + i, idP = parcelas ? parcelas.id[q0] : 0;
      const thP = parcelas ? (idP ? parcelas.th[idP - 1] : parcelas.ventana) : null;
      const conParcela = thP !== null && Number.isFinite(thP);
      for (const c of presentes) {
        const w = caja(sats.get(c), ci, cj);
        if (w <= 0.01) continue;
        const nom = TEX_CLASE[c];
        if (!nom) continue;
        if (nom === 'copas') wb += w;
        // En el grano de los estilos gráficos (gr=1) sin tejados procedimentales: los edificios los pone OSM y los cuadros
        // salmón y grises de 10 m a alfa 0,6 se leían como «Minecraft» junto a Starbase (crítico 12-11, atlas z18).
        if (c === 5 && !grafico) wu += w;
        if (nom === 'copas') { // dosel tropical: copas con volumen, luz del sol real y sombra proyectada (crítico 11-11)
          const amp = Math.max(0, Math.min(1, ((grafico ? 8 : 6) - mPx) / 4));
          if (amp > 0) { d += w * amp * dosel(X, Y, sol); tonoCopa += w * amp * ULTIMO_DOSEL.tono; }
          else d += w * -0.18; // sin resolver la copa: el dosel medio es algo más oscuro que la foto de 10 m
          continue;
        }
        if (c === 4) { // cultivo: a escala de calle, parcelas, surcos y rodadas (surcos); de más lejos, solo la foto
          // La textura de tierra repetida pintaba una red de triángulos blancos sobre todos los campos a z13–17 (barrido
          // 12-11, estepa de Járkov): fuera. Entre z13 y z15 la foto de 10 m ya dibuja las parcelas reales; solo humedad.
          const amp = Math.max(0, Math.min(1, (4 - mPx) / 2));
          // Con parcelas de OSM (23-11): sus lindes, sus pistas y sus hileras; en foto, sin el grano de suelo de roca (motas).
          if (conParcela) {
            // Con la geometría real (lindes, pistas, rodadas) el detalle vale hasta ~6 m/px (z14–15: la foto de Esri aún enseña
            // lindes y rodadas como líneas): la rampa no es la de la retícula inventada (que se apagaba ya a 3–4 m/px).
            const amp = Math.max(0, Math.min(1, (8 - mPx) / 4));
            d += w * (amp * 0.6 * surcosParcela(X, Y, mPx, grafico, thP, parcelas.borde[q0], parcelas.pista[q0]) + (1 - amp) * 0.1 * humedad(X, Y));
            wc += w; ampC = amp;
            if (!grafico) continue;
          } else {
          // Grano sobre un estilo gráfico (atlas, ?gr=1): la misma parcela que pinta la paleta, sin surcos ni rodadas; con
          // g = 2,2 los surcos de 0,75 m y las rodadas cada 24 m salían como franjas sobre todos los campos (QA 12-11, z17).
          d += w * (amp * 0.6 * surcos(X, Y, mPx, grafico) + (1 - amp) * 0.1 * humedad(X, Y));
          wc += w; ampC = amp;
          }
          // Grano de un estilo gráfico (gr=1): parcela, linde y humedad solas son manchas de 30–80 m sin un solo detalle fino y
          // a escala de calle el campo era un borrón (14-11, barrido global completo, Járkov atlas z17: nitidez del detalle
          // 5,9 frente a 15 de un plano impreso real). Encima, el suelo de una foto aérea real e isótropa (aerial_ground_rock,
          // la del humedal: sin trazos ni red; dirt_aerial_02 tejía diagonales), con el mismo filtro de periodo y mip.
          if (!grafico && !(amp > 0)) continue;
        }
        const t = T[c === 4 ? 'aerial_ground_rock' : nom];
        // Cultivo (solo en el grano gráfico): la octava fina a media fuerza (entera, con g = 2,2 el campo salía moteado de
        // negro, Járkov z17); la de 7× entera mientras la fina no se dibuja (z ≤ 14: es el único grano del campo).
        // En foto (17-11) la octava fina a 0,8: con la mitad, Járkov a z17 en satélite quedaba en 5,7 de nitidez (umbral 6,5).
        const wt = c === 4 ? w * (grafico ? 0.5 : 0.8) : w;
        const texel = t.metros / 512;
        const mip = Math.max(0, Math.min(9, Math.log2(mPx / texel)));
        const m0 = Math.floor(mip);
        // Isótropo y sin periodo (barrido global 11-11, Chamonix a z17): una sola orientación de la textura repetida cada
        // 30 m dejaba RAYAS horizontales en todo el casco (asfalto y barro tienen 3–9× más varianza entre filas que entre
        // columnas). Se suman dos muestras giradas 90° y desplazadas (√½ conserva la amplitud): ni dirección ni retícula.
        const u = X / t.metros, w2 = Y / t.metros;
        const fil = (uu, vv) => {
          const v = muestra(t, uu, vv, m0);
          return m0 < 9 ? v + (muestra(t, uu, vv, m0 + 1) - v) * (mip - m0) : v;
        };
        // Periodo en pantalla: por debajo de ~48 px la textura repetida es un mip de pocos téxeles cada pocos píxeles y se
        // lee como MALLA (crítico 12-11, Boca Chica atlas z17: pasto de 15 m = 14 px). Esa octava se apaga y su peso pasa a
        // la segunda (7× mayor), que sí tiene grano a esa escala (prueba-cobertura-saturados, malla del grano).
        const w1 = Math.max(0, Math.min(1, (t.metros / mPx - 16) / 32));
        // Campo en un estilo de foto a escala de calle: la repetición de 20 m de la primera octava (51 px a z17) se leía como
        // una cuadrícula de líneas claras sobre el cultivo; coordenadas deformadas con ruido de ±0,45 repeticiones, como la
        // segunda octava de los estilos gráficos.
        const def1 = c === 4 && !grafico, P1 = 2.1 * t.metros;
        const du1 = def1 ? 0.45 * ruido(X / P1 + 3, Y / P1 - 9) : 0, dv1 = def1 ? 0.45 * ruido(X / P1 - 17, Y / P1 + 5) : 0;
        // La segunda muestra girada 90° sumaba los trazos alargados de la textura en cruces («+» en celosía) sobre el campo;
        // en el cultivo de foto se gira 50°.
        const ru = def1 ? 0.598 * u - 0.713 * w2 : w2 * 0.93, rv = def1 ? 0.713 * u + 0.598 * w2 : -u * 0.93;
        if (w1 > 0) d += wt * w1 * 0.7071 * (fil(u + du1, w2 + dv1) + fil(ru + 0.37 - dv1, rv + 0.61 + du1));
        // Segunda octava a 7× la escala (manchas de 100 m en vez de 15): a z15–17 la primera se promedia en su mip y el
        // prado o la arena quedaban lisos (barrido global 11-11, Komodo y Járkov en atlas a z17). Mip propio, más fino.
        const mip2 = Math.max(0, Math.min(9, Math.log2(mPx / (texel * 7))));
        const m2 = Math.floor(mip2);
        const fil2 = (uu, vv) => {
          const v2 = muestra(t, uu, vv, m2);
          return m2 < 9 ? v2 + (muestra(t, uu, vv, m2 + 1) - v2) * (mip2 - m2) : v2;
        };
        // Sin periodo en los estilos gráficos (14-11, atlas nítido): esta octava se repite cada 7×15–20 m, 24–35 px en las
        // teselas z15 que el grano enseña ya entero a z14, y las medias por fila y columna salían periódicas (malla 0,28–0,32
        // σ, ya 0,18–0,25 en main a z16). Coordenadas deformadas con ruido suave de ±0,45 repeticiones y ~2 periodos de
        // escala: el grano local es el mismo, pero no hay dos repeticiones alineadas (prueba-cobertura-saturados z15/z17/z18).
        const P = 7 * t.metros, du = grafico || def1 ? 0.45 * ruido(X / (2.1 * P) + 11, Y / (2.1 * P) - 5) : 0;
        const dv = grafico || def1 ? 0.45 * ruido(X / (2.1 * P) - 7, Y / (2.1 * P) + 13) : 0;
        d += (c === 4 ? w * (0.5 + 0.5 * (1 - w1)) : wt) * (0.42 + 0.3 * (1 - w1)) * (fil2(u / 7 + 0.13 + du, w2 / 7 + 0.71 + dv) + fil2(w2 / 7 * 0.93 + 0.29 - dv, -u / 7 * 0.93 + 0.47 + du));
      }
      d = Math.max(-1, Math.min(1, d * g * Math.min(1, tierra * 1.5)));
      const o = (j * 256 + i) * 4;
      // Luz blanca cálida o sombra fría con alfa: suma grano sin mover el tono medio de la foto.
      // En el dosel la luz es verde amarilla (hoja al sol) y la sombra verde muy oscura, no blanco/gris (eso era el
      // «camuflaje» lavado del crítico 11-11).
      // Ciudad (clase 5): tejados de ~8–12 m con tono propio (zinc gris, fibrocemento claro, teja apagada, alguno azul)
      // que bajan la saturación de la foto de 10 m: de lejos el pueblo se leía como manchas naranjas (crítico 11-11).
      // Con tejido urbano real (servidor/pueblo-teselas.mjs: calles y edificios de OSM, solares y sombras) el casco lo pinta
      // él encima, al final; aquí no se pone el mosaico de cubiertas de borde a borde (la «meseta crema» del 13-11).
      if (wu > 0.05 && tejido) continue;
      if (wu > 0.05) {
        // Cubiertas de ~10 m con los materiales de la región (tejadosRegion: teja, zinc, fibrocemento, azotea, adobe,
        // pizarra…), en filas que siguen calles algo torcidas; a z ≤ 14 varios tejados por píxel se promedian (sin grano).
        const lado = 10, mq = Math.max(1, Math.min(3, Math.round(mPx / lado)));
        let r2 = 0, g2 = 0, b2 = 0;
        for (let q2 = 0; q2 < mq * mq; q2++) {
          const XX = X + ((q2 % mq) + 0.5) * mPx / mq, YY = Y + (Math.floor(q2 / mq) + 0.5) * mPx / mq;
          const ty = Math.floor((YY + 3 * ruido(XX / 9 + 5, YY / 9)) / lado);
          const tx = Math.floor((XX + 3 * ruido(XX / 9, YY / 9) + 4 * hash(ty, 5)) / lado);
          const t = tejado(listaT, tx, ty);
          // Calle o callejón entre cubiertas (13-11, «el pueblo en meseta crema»): a escala de calle (≤ 4 m/px) cada tejado de
          // 10 m se pintaba de borde a borde y el pueblo era un damero claro sin huecos. Franja del 12 % del lado en tierra/
          // sombra (×0,78 del tono del tejado, así cada región conserva su mezcla: prueba-tejados-region).
          const ux = (XX + 3 * ruido(XX / 9, YY / 9) + 4 * hash(ty, 5)) / lado - tx, uy = (YY + 3 * ruido(XX / 9 + 5, YY / 9)) / lado - ty;
          const hueco = mPx <= 4 && (ux < 0.12 || uy < 0.12) ? 0.78 : 1;
          r2 += t[0] * hueco; g2 += t[1] * hueco; b2 += t[2] * hueco;
        }
        const nq = mq * mq;
        const o2 = (j * 256 + i) * 4;
        r2 /= nq; g2 /= nq; b2 /= nq;
        // Pueblo bajo el píxel (12-11, «el pueblo reventado a crema»): con ≥ 2 tejados por píxel solo se promediaban
        // cubiertas y Necoclí salía como una meseta crema lisa (L 0,84 tras el etalonaje). En la ortofoto o en Sentinel-2
        // (10 m) un pueblo tiene el grano de sus manzanas (~70 m, unas con más patio, árbol o sombra que otras) y de sus lotes
        // (~12 m). Factor de brillo de media 1 (la mezcla de cada región no cambia: prueba-tejados-region): manzana ×0,8–1,2
        // y lote ×0,92–1,08.
        if (!grafico && mPx > 4) {
          const bx = Math.floor((X + 25 * ruido(X / 90, Y / 90 + 3)) / 70), by = Math.floor((Y + 25 * ruido(X / 90 + 7, Y / 90)) / 70);
          const v = (0.8 + 0.4 * hash(bx + 31, by + 47)) * (0.92 + 0.16 * hash(Math.floor(X / 12) + 3, Math.floor(Y / 12) + 9));
          r2 *= v; g2 *= v; b2 *= v;
        }
        out[o2] = Math.min(255, r2); out[o2 + 1] = Math.min(255, g2); out[o2 + 2] = Math.min(255, b2); out[o2 + 3] = Math.min(1, wu) * 150;
        continue;
      }
      // Campos en los estilos foto (hiperreal): el grano solo aclaraba u oscurecía, y sobre la foto de 10 m de una estepa
      // en barbecho todo era tierra parda lisa (QA 12-11, Járkov z17). Una ortofoto real muestra el mosaico de usos: cada
      // parcela con su cultivo (verde de cereal o girasol), su rastrojo pajizo o su tierra labrada oscura. Tinte suave
      // por parcela (alfa ≤ 0,3: la foto real manda), la linde en verde hierba, modulado por el grano de surcos.
      // Con parcela de OSM no hay tinte inventado: el color del campo es el de la foto y el grano (hileras, rodadas, linde
      // oscura) sale por la luz y la sombra de abajo; la pista de tierra (track de OSM), en el color de la tierra pisada de la
      // foto (src/ciudad2d.ts TIERRA_PISADA) y translúcida: a 1 m/px una pista de 3 m es una línea apenas más clara (Esri, Járkov:
      // pista 98, 103, 77 sobre campo 74–92, 88–100, 63–75).
      if (!grafico && conParcela && wc > 0.3 && wu <= 0.05 && ampC > 0 && ULTIMO_SURCO.pista < 1.5 + mPx) {
        const kp = Math.max(0, 1 - Math.max(0, ULTIMO_SURCO.pista - 1.5) / Math.max(mPx, 0.5));
        out[o] = 164; out[o + 1] = 156; out[o + 2] = 130; out[o + 3] = Math.min(1, wc) * ampC * 0.5 * kp * 255;
        continue;
      }
      if (!grafico && !conParcela && wc > 0.3 && wu <= 0.05 && ampC > 0) {
        const tp = ULTIMO_SURCO.tipo, id = ULTIMO_SURCO.id;
        const base = tp < 0.35 ? [92, 72, 54] : tp < 0.75 ? (id < 0.5 ? [96, 124, 58] : [128, 138, 66]) : [206, 186, 128];
        const lind = ULTIMO_SURCO.borde < 3 ? 1 : 0;
        const col = lind ? [70, 92, 52] : base;
        const k = 1 + 0.9 * d;
        const o = (j * 256 + i) * 4;
        out[o] = Math.max(0, Math.min(255, col[0] * k)); out[o + 1] = Math.max(0, Math.min(255, col[1] * k)); out[o + 2] = Math.max(0, Math.min(255, col[2] * k));
        out[o + 3] = Math.min(1, wc) * ampC * Math.min(1, (0.3 + 0.14 * id + 0.12 * lind) * g + 0.35 * Math.abs(d)) * 255;
        continue;
      }
      const f = Math.min(1, wb);
      // Luz del dosel: verde oliva claro y poco saturado (hoja al sol a la luz de la tarde), con tinte por especie;
      // el amarillo limón saturado de antes (185, 228, 100) hacía brillar cada copa como una escama.
      // Contraste de foto (12-11, «quemado»): a plena alfa el dosel junto a la torre daba un paso-banda de 0,075 (escamas
      // amarillas y huecos negros); los bosques vistos desde el aire en AI Telly, 0,032–0,043. Las copas al 70 % en los
      // estilos de foto (el resto del grano y los estilos gráficos, igual).
      const ka = grafico ? 1 : 1 - 0.3 * f;
      if (d > 0) { const tq = tonoCopa; out[o] = 255 - (92 - 60 * tq) * f; out[o + 1] = 246 - (52 - 20 * tq) * f; out[o + 2] = 228 - (122 + 30 * tq) * f; out[o + 3] = d * ka * 255; }
      else { out[o] = 14 - 6 * f; out[o + 1] = 18 + 4 * f; out[o + 2] = 26 - 14 * f; out[o + 3] = -d * ka * 255; }
    }
  }
  if (tejido) componerEncima(out, tejido);
  return out;
};

/** Operador «sobre» (RGBA no premultiplicado): `arriba` encima de `abajo`, en `abajo`. */
const componerEncima = (abajo, arriba) => {
  for (let o = 0; o < abajo.length; o += 4) {
    const at = arriba[o + 3] / 255;
    if (!at) continue;
    const ab = abajo[o + 3] / 255, a = at + ab * (1 - at);
    for (let q = 0; q < 3; q++) abajo[o + q] = (arriba[o + q] * at + abajo[o + q] * ab * (1 - at)) / a;
    abajo[o + 3] = a * 255;
  }
};

/** Fracción construida (clase 5) de cada píxel de salida en una ventana de ~8 m (tabla de áreas sumadas). */
export const fraccionConstruida = (clases, z, y) => {
  const n = 2 ** z, W1 = SS + 1;
  const mSS = (40075016.686 * Math.cos((latDeY((y + 0.5) / n) * Math.PI) / 180)) / (SS * n);
  const R = Math.max(1, Math.min(48, Math.round(7.5 / mSS)));
  const S = new Float32Array(W1 * W1);
  let hay = 0;
  for (let j = 0; j < SS; j++) {
    let fila = 0;
    for (let i = 0; i < SS; i++) { const c = clases[j * SS + i] === 5 ? 1 : 0; hay += c; fila += c; S[(j + 1) * W1 + i + 1] = S[j * W1 + i + 1] + fila; }
  }
  return {hay, f: (i, j) => {
    const ci = 2 * i + 1, cj = 2 * j + 1;
    const x0 = Math.max(0, ci - R), x1 = Math.min(SS, ci + R + 1), y0 = Math.max(0, cj - R), y1 = Math.min(SS, cj + R + 1);
    return (S[y1 * W1 + x1] - S[y0 * W1 + x1] - S[y1 * W1 + x0] + S[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0));
  }};
};

/** Tejido urbano real de la tesela (servidor/pueblo-teselas.mjs) para pintarFoto, o null (sin casco, gráfico o z < 12). */
export const tejidoTesela = async (clases, z, x, y, sol) => {
  if (z < 12) return null;
  const fc = fraccionConstruida(clases, z, y);
  const rasgos = await rasgosTesela(z, x, y).catch(() => null);
  if (!fc.hay && !rasgos?.some((f) => f.capa === 'building')) return null;
  const n = 2 ** z;
  const lon = lonDeX((x + 0.5) / n), lat = latDeY((y + 0.5) / n);
  const n6 = 2 ** Math.min(6, z), y6 = Math.floor(y / 2 ** (z - Math.min(6, z)));
  const mEsc = (40075016.686 * Math.cos((latDeY((y6 + 0.5) / n6) * Math.PI) / 180)) / (256 * n);
  // Bosque del entorno (~5 km, la tesela z13 que la contiene): fracción de árboles (clase 1) en la tierra que no es casco.
  const zc = Math.min(z, 13), k = 2 ** (z - zc);
  const cc = await clasesTesela(zc, Math.floor(x / k), Math.floor(y / k)).catch(() => null);
  let arb = 0, tierra = 0;
  if (cc) for (let i = 0; i < cc.length; i += 7) { const c = cc[i]; if (!c || c === SIN_DATO || c === 5) continue; tierra++; if (c === 1) arb++; }
  const arbolado = tierra ? arb / tierra : 0.3;
  const r = pintarTejido({z, x, y, rasgos, construido: fc.f, lista: listaTejados(lon, lat), sol: sol ?? {az: 250, el: 30}, lon, lat, dosel, ruido, mEsc, arbolado});
  return r?.rgba ?? null;
};

/** Clase WorldCover (índice de src/coberturas.ts, 0 agua; -1 sin dato) en cada punto, al zoom z (6–12). */
export const clasesEnPuntos = async (z, pts) => {
  z = Math.max(ZOOM_MIN, Math.min(12, Math.round(Number.isFinite(z) ? z : 8)));
  const n = 2 ** z;
  const out = [];
  for (const par of pts.split(';').slice(0, 1200)) {
    const [lon, lat] = par.split(',').map(Number);
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 85) { out.push(-1); continue; }
    const fx = ((lon + 180) / 360) * n, fy = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
    const x = Math.min(n - 1, Math.floor(fx)), y = Math.min(n - 1, Math.floor(fy));
    const c = await clasesTesela(z, x, y).catch(() => null);
    out.push(c ? c[Math.min(SS - 1, Math.floor((fy - y) * SS)) * SS + Math.min(SS - 1, Math.floor((fx - x) * SS))] : -1);
  }
  return out;
};

// ── Servicio ─────────────────────────────────────────────────────────────────────────────────────────────────────
const hex = (s) => /^[0-9a-f]{6}$/i.test(s ?? '') ? [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)) : undefined;
const num = (s, d) => { const v = Number(s); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d; };
let VACIA = null;
const solDe = (t) => { const [az, el] = String(t ?? '').split(',').map(Number); return Number.isFinite(az) && Number.isFinite(el) ? {az, el} : undefined; };

/**
 * Orilla y aguas someras (crítico del 11-11, «Starship desde Necoclí»: franja BEIGE de bordes rectos a lo largo de toda la
 * costa). Causa raíz: la tierra del estilo es el polígono de Natural Earth (costa de ~1 km de error, tramos rectos) y la
 * cobertura de WorldCover deja el agua transparente: donde NE dice tierra y WorldCover dice agua quedaba el beige liso de
 * NE. Ahora el agua de WorldCover (10 m) junto a la costa se pinta OPACA con el color de someras del estilo hasta ~1,6 km
 * mar adentro (más que el error de NE) y se funde a transparente después (el mar del estilo sigue mandando lejos), con una
 * línea de espuma suave pegada a la orilla. La distancia a tierra se mide con las 8 teselas vecinas: sin costuras.
 * `agua`: color de someras [r, g, b]. Devuelve RGBA 256×256 que se compone DEBAJO de la cobertura de tierra.
 */
const ANCHO_ORILLA_M = 1600;
/**
 * Metros del fundido de la franja de someras a esta escala (15-11, barrido de los 16 estilos: a z10–11 la franja se fundía en
 * sus 1,6 km enteros, 20–26 px de tesela, y cada islote o bahía era un halo celeste borroso, «nubes sobre el mar», en
 * hipsométrico, grabado, documental y noche). Una carta impresa pinta las someras como una franja con borde definido: el
 * fundido no pasa de ~8 px de tesela mientras la franja es estrecha en pantalla, y vuelve al degradado entero cuando la
 * franja ocupa ≥ 100 px (escala de ciudad, donde el agua se aclara poco a poco hacia la orilla).
 */
export const fundidoOrilla = (mPx) => Math.min(ANCHO_ORILLA_M,
  Math.max(16 * mPx, ANCHO_ORILLA_M * Math.min(1, ANCHO_ORILLA_M / (2 * mPx) / 100)));
/** `mar` (opcional): color del mar del estilo junto a la costa. La franja termina EN ese color (15-11): con el azul de
 * someras más oscuro o más claro que el mar de debajo, la franja de 1,6 km era un aro alrededor de cada islote (y, fundida,
 * un halo celeste borroso); acabando en el color del mar, la orilla se aclara hacia la costa y mar adentro no se nota. */
export const pintarOrilla = (vecinas, z, y, agua, mar) => {
  const n = 2 ** z;
  const lat = latDeY((y + 0.5) / n);
  const mPx = (40075016.7 * Math.cos((lat * Math.PI) / 180)) / (SS * n);
  const T = fundidoOrilla(mPx);
  const out = new Uint8ClampedArray(256 * 256 * 4); // satura, no da la vuelta (motas cian del 12-11)
  if (mPx > ANCHO_ORILLA_M / 3) return out; // a escala de país la franja no llega a 3 px: no hace falta
  const M = Math.min(SS, Math.ceil((ANCHO_ORILLA_M * 1.2) / mPx)); // margen de vecinas que importa
  const W = SS + 2 * M;
  const INF = 1e9;
  const d = new Float32Array(W * W).fill(INF);
  const tierra = (c) => c > 0 && c !== SIN_DATO;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const gi = i - M + SS, gj = j - M + SS; // en la rejilla 3×3 de vecinas
    const t = vecinas[Math.floor(gj / SS) * 3 + Math.floor(gi / SS)];
    if (!t) continue;
    if (tierra(t[(gj % SS) * SS + (gi % SS)])) d[j * W + i] = 0;
  }
  // Distancia de chaflán (3-4) en dos pasadas, en píxeles × 3.
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i; let v = d[k];
    if (i > 0) v = Math.min(v, d[k - 1] + 3);
    if (j > 0) { v = Math.min(v, d[k - W] + 3); if (i > 0) v = Math.min(v, d[k - W - 1] + 4); if (i < W - 1) v = Math.min(v, d[k - W + 1] + 4); }
    d[k] = v;
  }
  for (let j = W - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) {
    const k = j * W + i; let v = d[k];
    if (i < W - 1) v = Math.min(v, d[k + 1] + 3);
    if (j < W - 1) { v = Math.min(v, d[k + W] + 3); if (i < W - 1) v = Math.min(v, d[k + W + 1] + 4); if (i > 0) v = Math.min(v, d[k + W - 1] + 4); }
    d[k] = v;
  }
  const centro = vecinas[4];
  const hondo = mar ?? agua.map((v) => v * 0.78);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const ci = 2 * i + di, cj = 2 * j + dj;
      const c = centro[cj * SS + ci];
      if (c !== 0) continue; // solo agua conocida
      const dm = (d[(cj + M) * W + ci + M] / 3) * mPx;
      const f = Math.min(1, dm / ANCHO_ORILLA_M);
      const h = Math.min(1, Math.max(0, (dm - (ANCHO_ORILLA_M - T)) / T)); // opaca hasta 1,6 km − T, fundido en T
      const op = 1 - h * h * (3 - 2 * h);
      const espuma = Math.max(0, 1 - dm / Math.max(12, mPx * 1.5)) * 0.55;
      const fc = Math.min(1, dm / Math.max(ANCHO_ORILLA_M - T, ANCHO_ORILLA_M * 0.5)); // el color llega al del mar donde empieza el fundido
      const col = agua.map((v, q) => v + (hondo[q] - v) * fc);
      r += (col[0] + (250 - col[0]) * espuma) * op; g += (col[1] + (252 - col[1]) * espuma) * op; b += (col[2] + (250 - col[2]) * espuma) * op; a += op;
    }
    if (!a) continue;
    const o = (j * 256 + i) * 4;
    out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; out[o + 3] = (a / 4) * 255;
  }
  return out;
};

/**
 * A escala de ciudad el mar lo manda OpenStreetMap, no WorldCover: en puertos deportivos (el Vieux Port de Marsella, lleno
 * de pantalanes y barcos) WorldCover marca «construido» la mitad de la dársena y los tejados procedimentales tapaban el
 * agua (barrido global 12-11, Marsella hiperreal z17: medio puerto de tejados). Se borra la tierra pintada donde la
 * distancia con signo al mar de OSM (servidor/costa-teselas.mjs, z10–14, mismo dato que la costa viva) dice mar, con un
 * fundido de unos metros en la orilla. Sin tesela de costa (sin red), se deja como estaba.
 */
export const MAR_OSM_Z = 14;
export const recortarMarOsm = async (rgba, z, x, y, costaPng = undefined) => {
  const zc = Math.min(z, COSTA_Z[1]), d = 2 ** (z - zc), xc = Math.floor(x / d), yc = Math.floor(y / d);
  const b = costaPng !== undefined ? costaPng : await teselaCosta(zc, xc, yc).catch(() => null);
  const m = b && b.length ? leerPng(b) : null;
  if (!m) return false;
  const n = 2 ** z, C = 40075016.686;
  const mPx = (C * Math.cos((latDeY((y + 0.5) / n) * Math.PI) / 180)) / (256 * n);
  const fundido = Math.max(3, 1.5 * mPx);
  const muestra = (fx, fy) => { // bilineal sobre la tesela de costa (lado m.w)
    const X = Math.max(0, Math.min(m.w - 1.001, fx * m.w - 0.5)), Y = Math.max(0, Math.min(m.h - 1.001, fy * m.h - 0.5));
    const i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, R = (a, c) => m.rgb[(c * m.w + a) * 3];
    return (R(i, j) * (1 - u) + R(i + 1, j) * u) * (1 - v) + (R(i, j + 1) * (1 - u) + R(i + 1, j + 1) * u) * v;
  };
  let tocados = 0;
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const o = (j * 256 + i) * 4;
    if (!rgba[o + 3]) continue;
    const dm = decodificarDistancia(muestra(((x % d) + (i + 0.5) / 256) / d, ((y % d) + (j + 0.5) / 256) / d));
    if (dm <= 0) continue;
    const k = Math.max(0, 1 - dm / fundido);
    rgba[o + 3] = Math.round(rgba[o + 3] * k);
    tocados++;
  }
  return tocados;
};

/** Tesela pintada (PNG) o null. `ruta` = 'g/z/x/y.png' o 'f/z/x/y.png'; `q` = URLSearchParams. */
export const teselaCobertura = async (ruta, q) => {
  const m = /^\/?([gf])\/(\d{1,2})\/(\d{1,6})\/(\d{1,6})\.png$/.exec(ruta);
  if (!m) return null;
  const [modo, z, x, y] = [m[1], +m[2], +m[3], +m[4]];
  if (z < ZOOM_MIN || z > ZOOM_MAX || x >= 2 ** z || y >= 2 ** z) return null;
  const clases = await clasesTesela(z, x, y);
  if (!clases) return (VACIA ??= png(new Uint8Array(256 * 256 * 4)));
  const rgba = modo === 'g'
    ? pintarGrafico(clases, z, x, y, {base: hex(q.get('b')), k: num(q.get('k'), 0.5), p: num(q.get('p'), 0.5), pal: ['atlas', 'calles', 'positron'].includes(q.get('pal')) ? q.get('pal') : 'carto'})
    : pintarFoto(clases, z, x, y, {g: num(q.get('g'), 0.5), sol: solDe(q.get('s')), grafico: q.get('gr') === '1',
      // EE_SIN_TEJIDO=1: sin el tejido urbano (para atribuir un defecto del casco quitando la capa en el render real).
      tejido: q.get('gr') === '1' || process.env.EE_SIN_TEJIDO === '1' ? null : await tejidoTesela(clases, z, x, y, solDe(q.get('s'))),
      // Campos de OSM (servidor/parcelas-osm.mjs) donde hay cultivo a escala de calle; sin red ni caché, la retícula de antes.
      parcelas: z >= 14 && clases.includes(4) ? await parcelasTesela(z, x, y).catch(() => null) : null});
  // Revelado de la foto EOX como una foto aérea (21-12, servidor/revelado-foto.mjs): Satélite y Tierra (?rv=1, con la saturación
  // y el contraste que su estilo da a la foto en ?fa=). Antes del recorte del mar de OSM, que también lo funde en la orilla.
  // EE_REVELADO=0: la foto sin revelar (para medir el antes con el mismo cliente).
  if (modo === 'f' && q.get('rv') === '1' && q.get('gr') !== '1' && process.env.EE_REVELADO !== '0') {
    const fa = String(q.get('fa') ?? '0,0').split(',').map(Number);
    await aplicarRevelado(rgba, clases, z, x, y, {fa: [Number.isFinite(fa[0]) ? fa[0] : 0, Number.isFinite(fa[1]) ? fa[1] : 0], clasesDe: clasesTesela});
  }
  if (z >= MAR_OSM_Z) await recortarMarOsm(rgba, z, x, y);
  const agua = hex(q.get('a'));
  if (agua) {
    const n = 2 ** z;
    const vecinas = await Promise.all([-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => {
      const yy = y + dy, xx = (x + dx + n) % n;
      return yy < 0 || yy >= n ? null : dx === 0 && dy === 0 ? clases : clasesTesela(z, xx, yy).catch(() => null);
    })));
    const ori = pintarOrilla(vecinas, z, y, agua, hex(q.get('m')));
    // Orilla DEBAJO de la tierra de la cobertura (operador «sobre»: tierra encima).
    for (let o = 0; o < rgba.length; o += 4) {
      const at = rgba[o + 3] / 255, ao = ori[o + 3] / 255;
      if (!ao) continue;
      const a = at + ao * (1 - at);
      for (let q2 = 0; q2 < 3; q2++) rgba[o + q2] = (rgba[o + q2] * at + ori[o + q2] * ao * (1 - at)) / a;
      rgba[o + 3] = a * 255;
    }
  }
  return png(rgba);
};

/**
 * Hilos de pintado (30-11; servidor/cobertura-hilo.mjs). Cada tesela son ~0,35 s de CPU y se pintaban de una en una en el
 * hilo del servidor: con la cámara de seguimiento del reel Necoclí → ISS, cada cambio de nivel de zoom pedía ~85 teselas z16
 * de golpe y el fotograma esperaba 20–30 s a «listo» (prueba-costa-carga, pieza t20 → t30, también en main). Con N hilos
 * (por defecto los núcleos − 1, hasta 6; EE_COBERTURA_HILOS=1 vuelve al hilo único) se pintan a la vez, byte a byte iguales
 * (scripts/prueba-cobertura-hilos.mjs). Si un hilo no arranca o se cae, la tesela se pinta aquí como antes.
 */
const HILOS = (() => {
  const n = Number(process.env.EE_COBERTURA_HILOS);
  if (process.env.EE_COBERTURA_HILOS && Number.isFinite(n) && n >= 0) return Math.min(16, Math.floor(n));
  return Math.max(1, Math.min(6, (os.availableParallelism?.() ?? os.cpus().length) - 1));
})();
const hilos = [];
const pendientes = new Map();
const colaHilos = [];
const estadoHilos = new Map();
let idHilo = 0, hilosRotos = false;
const pintarAqui = async ({ruta, q}) => {
  const b = await teselaCobertura(ruta, new URLSearchParams(q));
  const m = /^\/?[gf]\/(\d+)\/(\d+)\/(\d+)\.png$/.exec(ruta);
  return {b, parcial: !!(m && teselaIncompleta(+m[1], +m[2], +m[3]))};
};
const despachar = () => {
  if (!hilos.length) for (const t of colaHilos.splice(0)) { const p = pendientes.get(t.id); pendientes.delete(t.id); pintarAqui(t).then(p?.res, p?.rej); }
  while (colaHilos.length) {
    const libre = hilos.find((h) => !h.ocupado);
    if (!libre) return;
    const t = colaHilos.shift();
    libre.ocupado = t;
    libre.w.ref(); // ocupado: el proceso espera su tesela
    libre.w.postMessage(t);
  }
};
const nuevoHilo = () => {
  // Sin los argumentos de código en línea del proceso (node -e / --input-type): el hilo carga su propio módulo.
  const execArgv = process.execArgv.filter((a, i, l) => !/^--(input-type|eval|print)\b/.test(a) && !['-e', '-p'].includes(a) && !['-e', '-p', '--eval', '--print'].includes(l[i - 1]));
  const w = new Worker(new URL('./cobertura-hilo.mjs', import.meta.url), {execArgv});
  const h = {w, ocupado: null};
  w.on('message', (m) => {
    estadoHilos.set(w, m.estado);
    const p = pendientes.get(m.id);
    pendientes.delete(m.id);
    h.ocupado = null;
    w.unref(); // libre: no retiene un proceso que ya terminó
    if (m.error) p?.rej(new Error(m.error));
    else p?.res({b: m.b ? Buffer.from(m.b.buffer, m.b.byteOffset, m.b.byteLength) : null, parcial: m.parcial});
    despachar();
  });
  const caido = (e) => {
    const i = hilos.indexOf(h);
    if (i < 0) return;
    hilos.splice(i, 1);
    if (!hilos.length) hilosRotos = true;
    // Lo que llevaba se pinta aquí.
    if (h.ocupado) { const p = pendientes.get(h.ocupado.id); pendientes.delete(h.ocupado.id); pintarAqui(h.ocupado).then(p?.res, p?.rej); h.ocupado = null; }
    if (e) console.warn('[cobertura] un hilo de pintado se cayó:', e?.message ?? e);
    despachar();
  };
  w.on('error', caido);
  w.on('exit', (c) => caido(c ? new Error(`salió con ${c}`) : null));
  // Anclado solo mientras pinta (despachar → ref, mensaje → unref): libre y anclado, un proceso que ya terminó (pruebas,
  // node -e) no salía nunca (prueba-render-veloz colgada 60 min tras «TODO BIEN»). Va después de los oyentes: el de
  // 'message' vuelve a anclarlo.
  w.unref();
  return h;
};
/** Pinta la tesela en un hilo libre (o aquí si no hay hilos): {b, parcial}. */
export const pintarCoberturaHilos = (ruta, q) => {
  if (HILOS <= 1 || hilosRotos || !isMainThread) return pintarAqui({ruta, q: String(q)});
  if (!hilos.length) {
    try { for (let i = 0; i < HILOS; i++) hilos.push(nuevoHilo()); } catch (e) {
      console.warn('[cobertura] sin hilos de pintado:', e?.message ?? e);
      hilosRotos = true;
      for (const h of hilos.splice(0)) h.w.terminate();
      return pintarAqui({ruta, q: String(q)});
    }
  }
  return new Promise((res, rej) => {
    const t = {id: ++idHilo, ruta, q: String(q)};
    pendientes.set(t.id, {res, rej});
    colaHilos.push(t);
    despachar();
  });
};
/** Solo para scripts/prueba-cobertura-hilos.mjs: tumba un hilo ocupado (si no hay, el primero). */
export const _romperUnHiloCobertura = () => { const h = hilos.find((x) => x.ocupado) ?? hilos[0]; h?.w.terminate(); };
/** Estado sumando el de los hilos (descargas, bytes y fallos de cada uno). */
const estadoConHilos = () => {
  const e = estadoCobertura();
  for (const s of estadoHilos.values()) {
    e.descargas += s.descargas; e.bytes += s.bytes; e.fallos += s.fallos;
    if (s.motivo) e.motivo = s.motivo;
  }
  return {...e, hilos: hilos.length};
};

/** Middleware (servidor/iniciar.mjs y vite.config.ts): /cobertura/... */
export const servirCobertura = (req, res, url) => {
  const u = new URL(url ?? req.url, 'http://x');
  const ruta = u.pathname.replace(/^\/cobertura/, '');
  if (ruta === '/fracciones') { // leyenda viva: clase en cada punto (?z=&p=lon,lat;lon,lat…)
    clasesEnPuntos(Number(u.searchParams.get('z')), u.searchParams.get('p') ?? '').then((c) => res.writeHead(200,
      {'Content-Type': 'application/json', 'Cache-Control': 'max-age=3600'}).end(JSON.stringify(c)), () => res.writeHead(500).end());
    return;
  }
  if (ruta === '/estado') {
    res.writeHead(200, {'Content-Type': 'application/json', 'Cache-Control': 'no-cache'}).end(JSON.stringify(estadoConHilos()));
    return;
  }
  pintarCoberturaHilos(ruta, u.searchParams).then(({b, parcial}) => {
    if (b) res.writeHead(200, {'Content-Type': 'image/png', 'Cache-Control': parcial ? 'no-store' : 'max-age=86400'}).end(b);
    else res.writeHead(404, {'Cache-Control': 'no-cache'}).end();
  }, (e) => { estado.fallos++; estado.motivo = String(e?.message ?? e); res.writeHead(500).end(); });
};
