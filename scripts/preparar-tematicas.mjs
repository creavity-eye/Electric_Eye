// Prepara las capas temáticas (ríos, población, comercio, naturaleza, infraestructura) a partir de datos abiertos reales.
//
// Uso: node scripts/preparar-tematicas.mjs [id ...]      (sin ids prepara todas)
// Descarga a data-raw/tematicas/ (caché, no se publica) y escribe public/data/tematicas/<id>.geojson y catalogo.json.
// Herramientas (mapshaper, geotiff, d3-contour, numcodecs) se instalan solas en data-raw/tematicas/herramientas: no tocan package.json.
// Cada fuente lleva su licencia leída del origen; ver public/ATRIBUCIONES.md.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { partirColeccion } from './rejilla-poligonos.mjs';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CRUDO = path.join(RAIZ, 'data-raw', 'tematicas');
const SALIDA = path.join(RAIZ, 'public', 'data', 'tematicas');
const HERR = path.join(CRUDO, 'herramientas');
fs.mkdirSync(CRUDO, { recursive: true });
fs.mkdirSync(SALIDA, { recursive: true });

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
const NE_WEB = 'https://github.com/nvkelso/natural-earth-vector';
const RUTAS_MAR = 'https://raw.githubusercontent.com/newzealandpaul/Shipping-Lanes/main/data/Shipping_Lanes_v1.geojson';
// Repos de GitHub con trazados (se clonan a data-raw/tematicas fijando el commit, para que la capa se pueda regenerar igual).
const GEM_REPO = { url: 'https://github.com/GlobalEnergyMonitor/goit-ggit-pipeline-routes.git', commit: '7485167caa4de4e8090108f11daed224e3c5cf18',
  dir: 'gem-rutas' };
const GHS_POP = 'https://jrc-ghsl.s3.eu-central-1.amazonaws.com/ghs-pop/r2023a/4326/30asec/2025/GHS_POP_E2025_GLOBE_R2023A_4326_30ss_V1_0.tif';
const WORLDCOVER = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/';

// ---------- herramientas ----------

const VERSIONES = { mapshaper: '0.6.102', geotiff: '2.1.3', 'd3-contour': '4.0.2', numcodecs: '0.3.2' };
function herramientas() {
  const falta = Object.keys(VERSIONES).filter((p) => !fs.existsSync(path.join(HERR, 'node_modules', p, 'package.json')));
  if (falta.length) {
    fs.mkdirSync(HERR, { recursive: true });
    if (!fs.existsSync(path.join(HERR, 'package.json'))) fs.writeFileSync(path.join(HERR, 'package.json'), '{"private":true}');
    console.log('Instalando herramientas:', falta.join(', '));
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    execFileSync(npm, ['install', '--no-audit', '--no-fund', '--prefix', HERR, ...falta.map((p) => `${p}@${VERSIONES[p]}`)],
      { stdio: 'inherit', shell: process.platform === 'win32' });
  }
  const req = createRequire(path.join(HERR, 'package.json'));
  // Paquetes solo-ESM (sin "require" en exports): se resuelve a mano su entrada "import".
  const resolver = (p) => {
    try { return req.resolve(p); } catch {
      const dir = path.join(HERR, 'node_modules', p);
      const pj = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
      const e = pj.exports?.['.'];
      return path.join(dir, (typeof e === 'string' ? e : e?.import) || pj.module || pj.main);
    }
  };
  const cargar = (p) => import(pathToFileURL(resolver(p)).href);
  return { cargar };
}
const { cargar } = herramientas();
const mapshaper = (await cargar('mapshaper')).default;

// ---------- utilidades ----------

async function bajar(url, nombre = path.basename(new URL(url).pathname)) {
  const destino = path.join(CRUDO, nombre);
  if (fs.existsSync(destino) && fs.statSync(destino).size > 0) return destino;
  console.log('  descargando', url);
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} en ${url}`);
  fs.writeFileSync(destino + '.parcial', Buffer.from(await r.arrayBuffer()));
  fs.renameSync(destino + '.parcial', destino);
  return destino;
}
// Clona (solo ese commit) un repo de GitHub a data-raw/tematicas/<dir>; si ya está, no hace nada.
function clonar({ url, commit, dir }) {
  const d = path.join(CRUDO, dir);
  if (fs.existsSync(path.join(d, '.git'))) return d;
  console.log('  clonando', url, '@', commit.slice(0, 7));
  fs.mkdirSync(d, { recursive: true });
  const git = (...a) => execFileSync('git', a, { cwd: d, stdio: 'inherit' });
  git('init', '-q'); git('remote', 'add', 'origin', url); git('fetch', '-q', '--depth', '1', 'origin', commit); git('checkout', '-q', 'FETCH_HEAD');
  return d;
}
const leerJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const coleccion = (features) => ({ type: 'FeatureCollection', features });
const limpio = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));

// Pasa una colección por mapshaper (simplificar, reparar, disolver…) y la escribe en public/data/tematicas.
// rejilla: las isobandas de medio mundo (clima, bosques, cultivos, densidad) se parten en celdas de 5°
// (scripts/rejilla-poligonos.mjs); de una pieza, MapLibre las triangulaba mal a zoom bajo (caras planas de aristas rectas).
async function escribir(id, geo, comandos = '', precision = 0.001, rejilla = false) {
  const salida = await mapshaper.applyCommands(
    `-i entrada.json ${comandos} -o salida.json format=geojson precision=${precision}`,
    { 'entrada.json': JSON.stringify(geo) });
  // Fuera los elementos que la simplificación deja sin geometría (en las rutas, bucles diminutos del original).
  const d = JSON.parse(salida['salida.json'].toString());
  d.features = d.features.filter((f) => f.geometry);
  fs.writeFileSync(path.join(SALIDA, `${id}.geojson`), JSON.stringify(rejilla ? partirColeccion(d) : d));
}

// ---------- capas ----------

const CAPAS = {};

// Ríos con jerarquía: mundial + suplementos de Europa y Norteamérica (más ríos menores).
CAPAS.rios = async () => {
  const feats = [];
  for (const n of ['ne_10m_rivers_lake_centerlines_scale_rank', 'ne_10m_rivers_europe', 'ne_10m_rivers_north_america']) {
    for (const f of leerJson(await bajar(NE + n + '.geojson')).features) {
      const p = f.properties; if (!f.geometry) continue;
      const cla = String(p.featurecla || '');
      const tipo = /Canal/.test(cla) ? 'canal' : /Lake/.test(cla) ? 'eje-lago' : /Intermittent/.test(cla) ? 'intermitente' : 'rio';
      const rango = Number(p.scalerank);
      feats.push({ type: 'Feature', geometry: f.geometry, properties: limpio({
        nombre: p.name_es || p.name || undefined, importancia: Math.max(1, 13 - rango), tipo }) });
    }
  }
  await escribir('rios', coleccion(feats), '-simplify interval=800 keep-shapes', 0.001);
  return { nombre: 'Ríos (jerarquía)', grupo: 'agua', tipo: 'lineas', campos: { valor: 'importancia', nombre: 'nombre', categoria: 'tipo' },
    fuente: 'Natural Earth 10m (ríos y ejes de lagos + suplementos de Europa y Norteamérica)', licencia: 'Dominio público', url: NE_WEB,
    notas: 'importancia = 13 − scalerank (12 = Amazonas, Nilo…; 1 = arroyos regionales). tipo: rio, intermitente, canal, eje-lago.' };
};

// Ciudades con población (burbujas).
CAPAS.ciudades = async () => {
  const feats = [];
  for (const f of leerJson(await bajar(NE + 'ne_10m_populated_places.geojson')).features) {
    const p = f.properties; const pob = Number(p.POP_MAX);
    if (!(pob > 0)) continue;
    const cla = String(p.FEATURECLA || '');
    const categoria = Number(p.ADM0CAP) === 1 ? 'capital' : /Admin-1/.test(cla) ? 'capital-regional' : 'ciudad';
    const [x, y] = f.geometry.coordinates;
    feats.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [x, y] }, properties: limpio({
      nombre: p.NAME_ES || p.NAME, pais: p.ADM0NAME, iso: p.ADM0_A3, pob, categoria, rango: Number(p.SCALERANK) }) });
  }
  feats.sort((a, b) => b.properties.pob - a.properties.pob);
  await escribir('ciudades', coleccion(feats), '', 0.0001);
  return { nombre: 'Ciudades por población', grupo: 'poblacion', tipo: 'puntos', campos: { valor: 'pob', nombre: 'nombre', categoria: 'categoria' },
    fuente: 'Natural Earth 10m populated places', licencia: 'Dominio público', url: NE_WEB,
    notas: 'pob = POP_MAX (aglomeración). Ordenadas de mayor a menor. categoria: capital, capital-regional, ciudad.' };
};

// Manchas urbanas.
CAPAS['areas-urbanas'] = async () => {
  const feats = leerJson(await bajar(NE + 'ne_10m_urban_areas.geojson')).features.filter((f) => f.geometry).map((f) => ({
    type: 'Feature', geometry: f.geometry, properties: { km2: Math.round(Number(f.properties.area_sqkm) || 0), rango: Number(f.properties.scalerank) } }));
  await escribir('areas-urbanas', coleccion(feats), '-simplify interval=400 keep-shapes -filter-slivers min-area=1sqkm', 0.001);
  return { nombre: 'Áreas urbanas', grupo: 'poblacion', tipo: 'areas', campos: { valor: 'km2' },
    fuente: 'Natural Earth 10m urban areas (MODIS 2002-2003)', licencia: 'Dominio público', url: NE_WEB,
    notas: 'Huella urbana derivada de MODIS; km2 = superficie de la mancha.' };
};

// Densidad de población: GHS-POP 2025 (JRC) agregado a una rejilla de 0,4° (calor) y a zonas por umbral (áreas).
async function rejillaPoblacion() {
  const cache = path.join(CRUDO, 'ghs-pop-0.2.bin');
  const ANCHO = 1800, ALTO = 900; // celdas de 0,2°
  if (fs.existsSync(cache)) return { pob: new Float64Array(fs.readFileSync(cache).buffer.slice(0)), ANCHO, ALTO, paso: 0.2 };
  const { fromUrl } = await cargar('geotiff');
  console.log('  leyendo GHS-POP (vista general de 4′ del GeoTIFF global, en la nube)…');
  const tif = await fromUrl(GHS_POP);
  const im0 = await tif.getImage(0);
  const im = await tif.getImage(3); // 8× más gruesa que 30″: media de 8×8 celdas
  const factor = im0.getWidth() / im.getWidth();
  const [ox, oy] = im0.getOrigin();
  const [rx, ry] = im0.getResolution();
  const pasoX = rx * factor, pasoY = ry * factor;
  const W = im.getWidth(), H = im.getHeight();
  const multiplo = factor * (im0.getHeight() / H); // la vista general guarda la media: × nº de celdas = personas
  const pob = new Float64Array(ANCHO * ALTO);
  const BANDA = 256;
  for (let y0 = 0; y0 < H; y0 += BANDA) {
    const y1 = Math.min(H, y0 + BANDA);
    const [d] = await im.readRasters({ window: [0, y0, W, y1] });
    for (let y = y0; y < y1; y++) {
      const lat = oy + (y + 0.5) * pasoY;
      const fy = Math.floor((90 - lat) / 0.2);
      if (fy < 0 || fy >= ALTO) continue;
      for (let x = 0; x < W; x++) {
        const v = d[(y - y0) * W + x];
        if (!(v > 0)) continue;
        const lon = ox + (x + 0.5) * pasoX;
        const fx = Math.min(ANCHO - 1, Math.max(0, Math.floor((lon + 180) / 0.2)));
        pob[fy * ANCHO + fx] += v * multiplo;
      }
    }
  }
  fs.writeFileSync(cache, Buffer.from(pob.buffer));
  return { pob, ANCHO, ALTO, paso: 0.2 };
}
const areaCeldaKm2 = (lat, paso) => (111.32 * paso) * (111.32 * paso) * Math.cos(lat * Math.PI / 180);

CAPAS.densidad = async () => {
  const { pob, ANCHO, ALTO } = await rejillaPoblacion();
  // Calor: celdas de 0,4° (2×2 de la rejilla) con población.
  const feats = [];
  let total = 0;
  for (let fy = 0; fy < ALTO; fy += 2) for (let fx = 0; fx < ANCHO; fx += 2) {
    const s = pob[fy * ANCHO + fx] + pob[fy * ANCHO + fx + 1] + pob[(fy + 1) * ANCHO + fx] + pob[(fy + 1) * ANCHO + fx + 1];
    total += s;
    if (s < 1000) continue;
    const lon = -180 + (fx + 1) * 0.2, lat = 90 - (fy + 1) * 0.2;
    feats.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [+lon.toFixed(1), +lat.toFixed(1)] },
      properties: { pob: Math.round(s), dens: Math.round(s / areaCeldaKm2(lat, 0.4)) } });
  }
  console.log(`  población total de la rejilla: ${(total / 1e9).toFixed(2)} mil millones`);
  await escribir('densidad', coleccion(feats), '', 0.1);
  return { nombre: 'Densidad de población (rejilla)', grupo: 'poblacion', tipo: 'calor', campos: { valor: 'dens' },
    fuente: 'GHS-POP R2023A, estimación 2025 (JRC, Comisión Europea)', licencia: 'CC BY 4.0', url: GHS_POP,
    notas: 'Celdas de 0,4° con ≥1000 hab. pob = habitantes de la celda; dens = hab/km². Atribución: «GHS-POP R2023A, European Commission JRC».' };
};

// Zonas habitadas por umbral de densidad, con isolíneas suaves (no escalones de rejilla).
CAPAS['densidad-zonas'] = async () => {
  const { pob, ANCHO, ALTO, paso } = await rejillaPoblacion();
  const dens = new Float64Array(ANCHO * ALTO);
  for (let fy = 0; fy < ALTO; fy++) {
    const a = areaCeldaKm2(90 - (fy + 0.5) * paso, paso);
    for (let fx = 0; fx < ANCHO; fx++) dens[fy * ANCHO + fx] = pob[fy * ANCHO + fx] / a;
  }
  const feats = await isobandas(suavizar(dens, ANCHO, ALTO, 1), ANCHO, ALTO, paso, [25, 100, 300], (u) => ({ nivel: u, categoria: u >= 300 ? 'muy-densa' : u >= 100 ? 'densa' : 'habitada' }));
  await escribir('densidad-zonas', coleccion(feats), '-simplify interval=2500 keep-shapes -filter-slivers min-area=400sqkm', 0.01, true);
  return { nombre: 'Zonas por densidad de población', grupo: 'poblacion', tipo: 'areas', campos: { valor: 'nivel', categoria: 'categoria' },
    fuente: 'GHS-POP R2023A, estimación 2025 (JRC, Comisión Europea)', licencia: 'CC BY 4.0', url: GHS_POP,
    notas: 'Polígonos anidados: ≥25, ≥100 y ≥300 hab/km² (nivel). Pintar de menor a mayor. Rejilla de 0,2° suavizada (≈ gaussiano de 0,4°) para contornos limpios.' };
};

// Desenfoque de caja separable aplicado dos veces (≈ gaussiano): quita el moteado de la rejilla antes de trazar isolíneas.
function suavizar(valores, ANCHO, ALTO, radio = 1, pasadas = 2) {
  let a = Float64Array.from(valores), b = new Float64Array(a.length);
  const n = 2 * radio + 1;
  for (let k = 0; k < pasadas; k++) {
    for (let y = 0; y < ALTO; y++) for (let x = 0; x < ANCHO; x++) {
      let s = 0; for (let d = -radio; d <= radio; d++) s += a[y * ANCHO + ((x + d + ANCHO) % ANCHO)]; // da la vuelta en ±180°
      b[y * ANCHO + x] = s / n;
    }
    for (let y = 0; y < ALTO; y++) for (let x = 0; x < ANCHO; x++) {
      let s = 0; for (let d = -radio; d <= radio; d++) s += b[Math.min(ALTO - 1, Math.max(0, y + d)) * ANCHO + x];
      a[y * ANCHO + x] = s / n;
    }
  }
  return a;
}

// Isolíneas con d3-contour sobre una rejilla (filas de norte a sur) → polígonos lon/lat.
// malla: lon0/lat0 = esquina noroeste de la primera celda, dx/dy = tamaño de celda. Por defecto, rejilla global desde -180°/90°.
// relleno: valor del borde añadido (0 cierra los polígonos en el límite; 'copia' repite el borde, y luego se recorta).
async function isobandas(valores, ANCHO, ALTO, paso, umbrales, props, malla = {}, relleno = 0) {
  const { contours } = await cargar('d3-contour');
  const { lon0 = -180, lat0 = 90, dx = paso, dy = paso } = malla;
  const W = ANCHO + 2, H = ALTO + 2;
  const datos = new Float64Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const yy = Math.min(ALTO - 1, Math.max(0, y - 1)), xx = Math.min(ANCHO - 1, Math.max(0, x - 1));
    const dentro = y >= 1 && y <= ALTO && x >= 1 && x <= ANCHO;
    datos[y * W + x] = dentro || relleno === 'copia' ? valores[yy * ANCHO + xx] : relleno;
  }
  const capas = contours().size([W, H]).smooth(true).thresholds(umbrales)(datos);
  const aLonLat = ([x, y]) => [lon0 + (x - 1) * dx, lat0 - (y - 1) * dy];
  return capas.filter((c) => c.coordinates.length).map((c) => ({
    type: 'Feature', properties: props(c.value),
    geometry: { type: 'MultiPolygon', coordinates: c.coordinates.map((pol) => pol.map((anillo) => anillo.map(aLonLat).reverse())) },
  }));
}

// Clima: climatología 2001-2020 de NASA POWER (reanálisis MERRA-2, 0,5° × 0,625°), leída del Zarr público en S3.
const POWER = 'https://nasa-power.s3.amazonaws.com/merra2/spatial/power_merra2_climatology_spatial_utc.zarr';
async function climatologia(variable) {
  const cache = path.join(CRUDO, `power-${variable}.bin`);
  const ANCHO = 576, ALTO = 361;
  if (fs.existsSync(cache)) return { v: new Float32Array(fs.readFileSync(cache).buffer.slice(0)), ANCHO, ALTO };
  const { Blosc } = await cargar('numcodecs');
  const blosc = Blosc.fromConfig({ id: 'blosc' });
  const meta = await (await fetch(`${POWER}/${variable}/.zarray`)).json();
  const [{ scale, offset }] = meta.filters;
  const r = await fetch(`${POWER}/${variable}/12.0.0`); // índice 12 = media anual (0-11 son los meses)
  if (!r.ok) throw new Error(`HTTP ${r.status} en ${POWER}`);
  const crudo = new Float32Array((await blosc.decode(new Uint8Array(await r.arrayBuffer()))).buffer);
  // Las filas vienen de sur a norte: se invierten para la rejilla norte → sur.
  const v = new Float32Array(ANCHO * ALTO);
  for (let y = 0; y < ALTO; y++) for (let x = 0; x < ANCHO; x++) v[(ALTO - 1 - y) * ANCHO + x] = crudo[y * ANCHO + x] / scale + offset;
  fs.writeFileSync(cache, Buffer.from(v.buffer));
  return { v, ANCHO, ALTO };
}
const MALLA_POWER = { lon0: -180 - 0.3125, lat0: 90 + 0.25, dx: 0.625, dy: 0.5 };
const POWER_URL = 'https://power.larc.nasa.gov/';

CAPAS.temperatura = async () => {
  const { v, ANCHO, ALTO } = await climatologia('T2M');
  const umbrales = [-20, -10, 0, 5, 10, 15, 20, 25];
  const feats = await isobandas(v, ANCHO, ALTO, 0.5, umbrales, (u) => ({ minimo: u, categoria: u >= 25 ? 'muy-calido' : u >= 20 ? 'calido'
    : u >= 15 ? 'templado-calido' : u >= 10 ? 'templado' : u >= 5 ? 'fresco' : u >= 0 ? 'frio' : u >= -10 ? 'muy-frio' : 'helado' }), MALLA_POWER, 'copia');
  // Se añade la base (todo el globo, ≥ −∞) para poder pintar también la banda más fría.
  feats.unshift({ type: 'Feature', properties: { minimo: -99, categoria: 'polar' },
    geometry: { type: 'Polygon', coordinates: [[[-180, -90], [180, -90], [180, 90], [-180, 90], [-180, -90]]] } });
  await escribir('temperatura', coleccion(feats), '-clip bbox=-180,-90,180,90 -simplify interval=8000 keep-shapes -filter-slivers min-area=2000sqkm', 0.01, true);
  return { nombre: 'Temperatura media anual', grupo: 'clima', tipo: 'areas', campos: { valor: 'minimo', categoria: 'categoria' },
    fuente: 'NASA POWER (NASA Langley), climatología 2001-2020 sobre el reanálisis MERRA-2', licencia: 'CC BY 4.0', url: POWER_URL,
    notas: 'Polígonos anidados: temperatura media anual a 2 m ≥ minimo (°C): −99 (todo), −20, −10, 0, 5, 10, 15, 20, 25. Pintar de menor a mayor. Incluye el océano. Crédito: «NASA POWER Project».' };
};

CAPAS.precipitacion = async () => {
  const { v, ANCHO, ALTO } = await climatologia('PRECTOTCORR');
  const anual = v.map((mmDia) => mmDia * 365.25);
  const umbrales = [250, 500, 1000, 2000, 3000];
  const feats = await isobandas(anual, ANCHO, ALTO, 0.5, umbrales, (u) => ({ minimo: u, categoria: u >= 3000 ? 'muy-humedo' : u >= 2000 ? 'humedo'
    : u >= 1000 ? 'subhumedo' : u >= 500 ? 'semiarido' : 'arido' }), MALLA_POWER, 'copia');
  feats.unshift({ type: 'Feature', properties: { minimo: 0, categoria: 'desertico' },
    geometry: { type: 'Polygon', coordinates: [[[-180, -90], [180, -90], [180, 90], [-180, 90], [-180, -90]]] } });
  await escribir('precipitacion', coleccion(feats), '-clip bbox=-180,-90,180,90 -simplify interval=8000 keep-shapes -filter-slivers min-area=2000sqkm', 0.01, true);
  return { nombre: 'Precipitación anual', grupo: 'clima', tipo: 'areas', campos: { valor: 'minimo', categoria: 'categoria' },
    fuente: 'NASA POWER (NASA Langley), climatología 2001-2020 sobre MERRA-2 (precipitación corregida)', licencia: 'CC BY 4.0', url: POWER_URL,
    notas: 'Polígonos anidados: lluvia anual ≥ minimo (mm): 0 (todo), 250, 500, 1000, 2000, 3000. <250 mm = desértico. Incluye el océano. Crédito: «NASA POWER Project».' };
};

// Rutas marítimas principales.
CAPAS['rutas-maritimas'] = async () => {
  const d = leerJson(await bajar(RUTAS_MAR, 'shipping-lanes-v1.geojson'));
  const NIVEL = { Major: 'principal', Middle: 'media', Minor: 'secundaria' };
  const VALOR = { Major: 3, Middle: 2, Minor: 1 };
  const feats = d.features.map((f) => ({ type: 'Feature', geometry: f.geometry,
    properties: { categoria: NIVEL[f.properties.Type] || 'secundaria', importancia: VALOR[f.properties.Type] || 1 } }));
  // Intervalo de 600 m (antes 2000: las rutas se veían quebradas de cerca). Las seis que se quedan sin geometría son
  // bucles cerrados de 3–11 vértices del original (en ±180° y en el canal de Panamá), no rutas.
  await escribir('rutas-maritimas', coleccion(feats), '-explode -simplify interval=600', 0.01);
  return { nombre: 'Rutas marítimas', grupo: 'economia', tipo: 'flujos', campos: { valor: 'importancia', categoria: 'categoria' },
    fuente: 'Global Shipping Lanes v1 (Paul Benden), georreferenciado del mapa «World Oceans» de la CIA (2012)', licencia: 'CC BY 4.0 (excluye a Statista)',
    url: 'https://github.com/newzealandpaul/Shipping-Lanes',
    notas: 'categoria: principal, media, secundaria (corresponde aproximadamente al tráfico). OJO: ninguna ruta entra en el golfo Pérsico (la última llega al estrecho de Ormuz, 56,70 E 26,37 N): para una historia del Golfo, añadir un elemento «ruta» propio dentro. Crédito: «Shipping lanes: Paul Benden, CC BY 4.0».' };
};

// Puertos.
CAPAS.puertos = async () => {
  const feats = leerJson(await bajar(NE + 'ne_10m_ports.geojson')).features.map((f) => ({ type: 'Feature', geometry: f.geometry,
    properties: limpio({ nombre: f.properties.name, rango: Number(f.properties.scalerank), importancia: Math.max(1, 9 - Number(f.properties.scalerank)) }) }));
  await escribir('puertos', coleccion(feats), '', 0.0001);
  return { nombre: 'Puertos', grupo: 'economia', tipo: 'puntos', campos: { valor: 'importancia', nombre: 'nombre' },
    fuente: 'Natural Earth 10m ports', licencia: 'Dominio público', url: NE_WEB,
    notas: 'importancia = 9 − scalerank (6 = grandes puertos mundiales). No trae tonelaje.' };
};

// Aeropuertos.
CAPAS.aeropuertos = async () => {
  const feats = leerJson(await bajar(NE + 'ne_10m_airports.geojson')).features.map((f) => {
    const p = f.properties; const t = String(p.type || '');
    const categoria = /spaceport/.test(t) ? 'puerto-espacial' : /major/.test(t) ? (/military/.test(t) ? 'mayor-militar' : 'mayor')
      : /military/.test(t) ? (/mid/.test(t) ? 'mediano-militar' : 'militar') : 'mediano';
    return { type: 'Feature', geometry: f.geometry, properties: limpio({ nombre: p.name_es || p.name, iata: p.iata_code, categoria,
      rango: Number(p.scalerank), importancia: Math.max(1, 11 - Number(p.scalerank)) }) };
  });
  await escribir('aeropuertos', coleccion(feats), '', 0.0001);
  return { nombre: 'Aeropuertos', grupo: 'infraestructura', tipo: 'puntos', campos: { valor: 'importancia', nombre: 'nombre', categoria: 'categoria' },
    fuente: 'Natural Earth 10m airports', licencia: 'Dominio público', url: NE_WEB,
    notas: 'categoria: mayor, mayor-militar, mediano, mediano-militar, militar, puerto-espacial.' };
};

// Carreteras principales.
CAPAS.carreteras = async () => {
  const feats = [];
  for (const f of leerJson(await bajar(NE + 'ne_10m_roads.geojson')).features) {
    const p = f.properties; const t = p.type; const sr = Number(p.scalerank);
    let categoria = null;
    if (['Major Highway', 'Beltway', 'Bypass'].includes(t)) categoria = 'principal';
    else if (t === 'Secondary Highway' && sr <= 7) categoria = 'secundaria';
    if (!categoria || !f.geometry) continue;
    feats.push({ type: 'Feature', geometry: f.geometry, properties: limpio({ categoria, importancia: categoria === 'principal' ? 2 : 1,
      ruta: p.label || undefined }) });
  }
  // Natural Earth trae cada vía en tramos sueltos: se unen los contiguos de la misma categoría antes de simplificar,
  // así el filtro de tramos cortos del plano general (tematicas.ts) mide la línea entera y no un trozo.
  await escribir('carreteras', coleccion(feats), '-dissolve categoria copy-fields=importancia -explode -simplify interval=1500', 0.002);
  return { nombre: 'Carreteras principales', grupo: 'infraestructura', tipo: 'lineas', campos: { valor: 'importancia', categoria: 'categoria' },
    fuente: 'Natural Earth 10m roads', licencia: 'Dominio público', url: NE_WEB,
    notas: 'Autopistas y vías rápidas (principal) y carreteras secundarias de rango ≤7 (secundaria). ruta = nº de la vía si existe.' };
};

// Ferrocarriles.
CAPAS.ferrocarriles = async () => {
  const feats = [];
  for (const f of leerJson(await bajar(NE + 'ne_10m_railroads.geojson')).features) {
    const p = f.properties; const c = Number(p.category); const sr = Number(p.scalerank);
    if (!(c === 1 || c === 2) || !f.geometry) continue;
    // En Europa occidental casi todo es categoría 2: las líneas troncales de esa categoría (scalerank ≤ 6) también son
    // principales; si no, el ferrocarril desaparecía de Francia o Alemania con el filtro por defecto.
    const principal = c === 1 || sr <= 6;
    feats.push({ type: 'Feature', geometry: f.geometry, properties: { categoria: principal ? 'principal' : 'secundaria',
      importancia: principal ? 2 : 1 } });
  }
  await escribir('ferrocarriles', coleccion(feats), '-dissolve categoria copy-fields=importancia -explode -simplify interval=1500', 0.002);
  return { nombre: 'Ferrocarriles', grupo: 'infraestructura', tipo: 'lineas', campos: { valor: 'importancia', categoria: 'categoria' },
    fuente: 'Natural Earth 10m railroads', licencia: 'Dominio público', url: NE_WEB,
    notas: 'principal: categoría 1 de Natural Earth y las troncales de categoría 2 (scalerank ≤ 6); secundaria: el resto de la categoría 2. Se omiten ramales menores. Tramos contiguos unidos.' };
};

// Regiones físicas: desiertos, cuencas (Amazonas, Congo), cordilleras, mesetas, llanuras…
CAPAS['regiones-fisicas'] = async () => {
  const TIPO = { Desert: 'desierto', Basin: 'cuenca', 'Range/mtn': 'cordillera', Plateau: 'meseta', Plain: 'llanura', Lowland: 'llanura',
    Tundra: 'tundra', Wetlands: 'humedal', Delta: 'delta', Depression: 'depresion', Valley: 'valle', Foothills: 'piedemonte', Geoarea: 'region' };
  const feats = [];
  for (const f of leerJson(await bajar(NE + 'ne_10m_geography_regions_polys.geojson')).features) {
    const p = f.properties; const categoria = TIPO[p.FEATURECLA];
    if (!categoria || !f.geometry) continue;
    feats.push({ type: 'Feature', geometry: f.geometry, properties: limpio({ nombre: p.NAME_ES || p.NAME, categoria, rango: Number(p.SCALERANK) }) });
  }
  await escribir('regiones-fisicas', coleccion(feats), '-simplify interval=1000 keep-shapes', 0.001);
  return { nombre: 'Regiones físicas', grupo: 'naturaleza', tipo: 'areas', campos: { nombre: 'nombre', categoria: 'categoria' },
    fuente: 'Natural Earth 10m geography regions', licencia: 'Dominio público', url: NE_WEB,
    notas: 'Contornos aproximados de rotulación (no límites científicos). Incluye la cuenca del Amazonas y del Congo, Sahara, Gobi, Tíbet…' };
};

// Cobertura del suelo (ESA WorldCover 2021, 10 m) agregada a 0,1°: fracción de bosque y de cultivo por celda.
async function rejillaCobertura() {
  const ANCHO = 3600, ALTO = 1800, paso = 0.1;
  const cache = path.join(CRUDO, 'worldcover-0.1.bin');
  if (fs.existsSync(cache)) {
    const b = new Float32Array(fs.readFileSync(cache).buffer.slice(0));
    const n = ANCHO * ALTO;
    return { bosque: b.subarray(0, n), cultivo: b.subarray(n, 2 * n), manglar: b.subarray(2 * n, 3 * n), ANCHO, ALTO, paso };
  }
  const { fromUrl } = await cargar('geotiff');
  const malla = leerJson(await bajar(WORLDCOVER + 'esa_worldcover_grid.geojson', 'worldcover-malla.geojson'));
  const teselas = malla.features.map((f) => f.properties.ll_tile);
  const n = ANCHO * ALTO;
  const cuenta = { total: new Uint32Array(n), bosque: new Uint32Array(n), cultivo: new Uint32Array(n), manglar: new Uint32Array(n) };
  let hechas = 0;
  const una = async (t) => {
    const url = `${WORLDCOVER}map/ESA_WorldCover_10m_2021_v200_${t}_Map.tif`;
    for (let intento = 0; ; intento++) {
      try {
        const tif = await fromUrl(url);
        const im0 = await tif.getImage(0);
        // Vista general más gruesa que aún tenga ≥500 px de lado (~20″): unas 19 muestras por celda de 0,1°.
        let im = im0;
        for (let k = (await tif.getImageCount()) - 1; k > 0; k--) { const o = await tif.getImage(k); if (o.getWidth() >= 500) { im = o; break; } }
        const [ox, oy] = im0.getOrigin();
        const W = im.getWidth(), H = im.getHeight();
        const px = (im0.getWidth() * im0.getResolution()[0]) / W, py = (im0.getHeight() * im0.getResolution()[1]) / H;
        const [d] = await im.readRasters();
        for (let y = 0; y < H; y++) {
          const fy = Math.floor((90 - (oy + (y + 0.5) * py)) / paso);
          if (fy < 0 || fy >= ALTO) continue;
          for (let x = 0; x < W; x++) {
            const v = d[y * W + x];
            if (!v || v === 80) continue; // sin dato o agua: no cuentan
            const fx = Math.min(ANCHO - 1, Math.floor((ox + (x + 0.5) * px + 180) / paso));
            const i = fy * ANCHO + fx;
            cuenta.total[i]++;
            if (v === 10) cuenta.bosque[i]++;
            else if (v === 40) cuenta.cultivo[i]++;
            else if (v === 95) { cuenta.manglar[i]++; cuenta.bosque[i]++; }
          }
        }
        break;
      } catch (e) {
        if (intento >= 3) { console.warn('  tesela fallida', t, e.message); break; }
      }
    }
    if (++hechas % 200 === 0) console.log(`  WorldCover: ${hechas}/${teselas.length} teselas`);
  };
  const cola = [...teselas];
  await Promise.all(Array.from({ length: 24 }, async () => { while (cola.length) await una(cola.shift()); }));
  const b = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    const t = cuenta.total[i]; if (!t) continue;
    b[i] = cuenta.bosque[i] / t; b[n + i] = cuenta.cultivo[i] / t; b[2 * n + i] = cuenta.manglar[i] / t;
  }
  fs.writeFileSync(cache, Buffer.from(b.buffer));
  return { bosque: b.subarray(0, n), cultivo: b.subarray(n, 2 * n), manglar: b.subarray(2 * n, 3 * n), ANCHO, ALTO, paso };
}

const WC_FUENTE = 'ESA WorldCover 10 m 2021 v200 (Agencia Espacial Europea)';
const WC_URL = 'https://esa-worldcover.org/';
const WC_LIC = 'CC BY 4.0';

CAPAS.bosques = async () => {
  const { bosque, ANCHO, ALTO, paso } = await rejillaCobertura();
  const feats = await isobandas(suavizar(bosque, ANCHO, ALTO, 1), ANCHO, ALTO, paso, [0.4, 0.7], (u) => ({ nivel: u, categoria: u >= 0.7 ? 'bosque-denso' : 'bosque' }));
  await escribir('bosques', coleccion(feats), '-simplify interval=1500 keep-shapes -filter-slivers min-area=200sqkm', 0.01, true);
  return { nombre: 'Bosques y selvas', grupo: 'naturaleza', tipo: 'areas', campos: { valor: 'nivel', categoria: 'categoria' },
    fuente: WC_FUENTE, licencia: WC_LIC, url: WC_URL,
    notas: 'Zonas donde la cubierta arbórea (incl. manglar) supera el 40 % (bosque) y el 70 % (bosque-denso) de la tierra. Polígonos anidados. Crédito: «© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium».' };
};

CAPAS.cultivos = async () => {
  const { cultivo, ANCHO, ALTO, paso } = await rejillaCobertura();
  const feats = await isobandas(suavizar(cultivo, ANCHO, ALTO, 1), ANCHO, ALTO, paso, [0.35, 0.65], (u) => ({ nivel: u, categoria: u >= 0.65 ? 'intensivo' : 'agricola' }));
  await escribir('cultivos', coleccion(feats), '-simplify interval=1500 keep-shapes -filter-slivers min-area=200sqkm', 0.01, true);
  return { nombre: 'Tierras de cultivo', grupo: 'economia', tipo: 'areas', campos: { valor: 'nivel', categoria: 'categoria' },
    fuente: WC_FUENTE, licencia: WC_LIC, url: WC_URL,
    notas: 'Zonas donde el cultivo supera el 35 % (agricola) y el 65 % (intensivo) de la tierra. Polígonos anidados. Crédito: «© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium».' };
};

CAPAS.manglares = async () => {
  const { manglar, ANCHO, ALTO, paso } = await rejillaCobertura();
  const feats = await isobandas(suavizar(manglar, ANCHO, ALTO, 1), ANCHO, ALTO, paso, [0.1], () => ({ categoria: 'manglar' }));
  await escribir('manglares', coleccion(feats), '-simplify interval=800 keep-shapes -filter-slivers min-area=30sqkm', 0.01);
  return { nombre: 'Manglares', grupo: 'naturaleza', tipo: 'areas', campos: { categoria: 'categoria' },
    fuente: WC_FUENTE, licencia: WC_LIC, url: WC_URL,
    notas: 'Costas donde el manglar cubre más del 10 % de la tierra de la celda (0,1°). Crédito: «© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium».' };
};


// ---------- Rutas, infraestructura y pasos estratégicos ----------

const km = (a, b) => { // distancia en km entre dos [lon, lat] (haversine)
  const r = Math.PI / 180, dp = (b[1] - a[1]) * r, dl = (b[0] - a[0]) * r;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dl / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
const lineasDe = (g) => !g ? [] : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
const largoKm = (lineas) => lineas.reduce((s, l) => s + l.slice(1).reduce((t, c, i) => t + km(l[i], c), 0), 0);

// Cables submarinos: OpenStreetMap (ODbL, permite uso comercial con crédito), líneas communication=line / location=underwater, leídas de
// las teselas de Open Infrastructure Map con scripts/rutas-infra/bajar-cables-osm.py (data-raw/tematicas/cables-osm.json). OSM no trae
// propietarios ni año, y su cobertura es parcial (solo los cables que alguien ha trazado y nombrado): no es el censo completo.
CAPAS['cables-submarinos'] = async () => {
  const geo = leerJson(path.join(CRUDO, 'cables-osm.json'));
  // OSM no marca en las teselas cuáles son submarinos (muchos llevan location=underwater, otros no): se queda con las líneas con nombre
  // cuyo trazado va sobre todo por el mar (≥ 60 % de las muestras fuera de la tierra de Natural Earth), y las terrestres quedan fuera.
  const tierra = leerJson(path.join(RAIZ, 'public', 'data', 'paises.geojson')).features.flatMap((f) => f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)
    .map((poly) => { const xs = poly[0].map((c) => c[0]), ys = poly[0].map((c) => c[1]);
      return { poly, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; });
  const dentroAnillo = (a, x, y) => { let d = false;
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) if ((a[i][1] > y) !== (a[j][1] > y) && x < ((a[j][0] - a[i][0]) * (y - a[i][1])) / (a[j][1] - a[i][1]) + a[i][0]) d = !d;
    return d; };
  const enTierra = (x, y) => tierra.some((t) => x >= t.x0 && x <= t.x1 && y >= t.y0 && y <= t.y1 && dentroAnillo(t.poly[0], x, y) && !t.poly.slice(1).some((h) => dentroAnillo(h, x, y)));
  const fraccionMar = (lineas) => { let mar = 0, n = 0;
    for (const l of lineas) for (let i = 0; i < l.length - 1; i++) {
      const pasos = Math.max(1, Math.ceil(km(l[i], l[i + 1]) / 10));
      for (let k = 0; k < pasos; k++) { n++; if (!enTierra(l[i][0] + ((l[i + 1][0] - l[i][0]) * k) / pasos, l[i][1] + ((l[i + 1][1] - l[i][1]) * k) / pasos)) mar++; } }
    return n ? mar / n : 0; };
  const porNombre = new Map();
  for (const f of geo.features) {
    const nombre = String(f.properties?.name ?? '').trim();
    if (!nombre || !f.geometry) continue; // sin nombre en OSM no se puede citar
    const g = porNombre.get(nombre) ?? { lineas: [], osm: f.properties.osm_id };
    g.lineas.push(...lineasDe(f.geometry));
    porNombre.set(nombre, g);
  }
  const feats = [];
  for (const [nombre, g] of porNombre) {
    const largo = Math.round(largoKm(g.lineas));
    if (largo < 100 || fraccionMar(g.lineas) < 0.6) continue;
    feats.push({ type: 'Feature', geometry: { type: 'MultiLineString', coordinates: g.lineas }, properties: limpio({
      nombre, km: largo, osm: `way/${g.osm}`,
      importancia: largo >= 15000 ? 5 : largo >= 8000 ? 4 : largo >= 3000 ? 3 : largo >= 1000 ? 2 : 1 }) });
  }
  feats.sort((a, b) => b.properties.km - a.properties.km);
  await escribir('cables-submarinos', coleccion(feats), '-simplify interval=300 keep-shapes', 0.01);
  return { nombre: 'Cables submarinos', grupo: 'infraestructura', tipo: 'lineas', campos: { valor: 'importancia', nombre: 'nombre' },
    fuente: 'OpenStreetMap (© colaboradores de OpenStreetMap), cables submarinos nombrados, vía las teselas de Open Infrastructure Map',
    licencia: 'ODbL 1.0 (uso comercial permitido con crédito; obras derivadas bajo la misma licencia)', url: 'https://www.openstreetmap.org/copyright',
    notas: `${feats.length} cables con nombre en OSM. Propiedades: nombre, km (longitud medida sobre el trazado, aproximada), osm (id de OSM), importancia 1–5 por longitud. ` +
      'OSM no trae propietarios ni año de entrada en servicio y su cobertura es PARCIAL: faltan cables; no digas «todos los cables» ni cuentes cuántos cruzan una zona como si fuera un censo. ' +
      'Los trazados son los dibujados por la comunidad (aproximados, no la ruta exacta por el fondo). Para una zona usa filtro.caja: Mar Rojo [32, 11, 45, 30], golfo Pérsico [47, 23, 58, 31], ' +
      'Mediterráneo [-6, 30, 36, 46], mar de la China Meridional [105, 1, 122, 24]. Un cable que cruza la caja se dibuja entero. ' +
      'Crédito: «Cables submarinos: © colaboradores de OpenStreetMap (ODbL)».' };
};

// Oleoductos y gasoductos: trazados de Global Energy Monitor (trackers GOIT y GGIT) en su repositorio de rutas. Cada proyecto es un archivo
// P####.geojson (sin atributos: el estado, la capacidad y el nombre están en su hoja, que el repositorio no trae). Los nombres salen de las
// propiedades que algunos trazados llevan (OpenStreetMap, Gazprom…): nunca se deducen ni se ponen a mano.
let gemLeido = null;
function leerGem() {
  if (gemLeido) return gemLeido;
  const raiz = path.join(clonar(GEM_REPO), 'data', 'individual-routes');
  const res = { gas: [], petroleo: [] };
  const LATIN = /[A-Za-z]/;
  for (const [carpeta, clave] of [['gas-pipelines', 'gas'], ['liquid-pipelines', 'petroleo']]) {
    for (const nombre of fs.readdirSync(path.join(raiz, carpeta))) {
      const m = /^(P\d{4})\.geojson$/.exec(nombre);
      if (!m) continue; // fuera los -compressor-stations
      let d; try { d = leerJson(path.join(raiz, carpeta, nombre)); } catch { continue; }
      const lineas = (d.features ?? []).flatMap((f) => lineasDe(f.geometry)).filter((l) => l.length >= 2);
      if (!lineas.length) continue;
      const largo = largoKm(lineas);
      const vertices = lineas.reduce((s, l) => s + l.length, 0);
      // Nombre: el que traen las propiedades (en inglés si lo hay); en redes de muchos tramos (EE. UU.) el de un tramo no vale.
      const cuenta = new Map();
      for (const f of d.features ?? []) {
        const p = f.properties ?? {};
        const n = p['name:en'] || (LATIN.test(p.name ?? '') ? p.name : '') || p.name || '';
        if (n && String(n).length <= 70) cuenta.set(n, (cuenta.get(n) ?? 0) + 1);
      }
      const propio = lineas.length <= 30 ? [...cuenta.entries()].filter(([n]) => !/^(gas[ -]?)?pipeline$/i.test(n) && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(n) && !/^(bahia|sswj2)$/i.test(n)).sort((a, b) => b[1] - a[1])[0]?.[0] : undefined;
      // Los esquemas (una recta de cientos de km, sin vértices) no son trazados: se descartan salvo los troncales identificados.
      const esquema = largo / Math.max(1, vertices - lineas.length) > 90;
      res[clave].push({ id: m[1], lineas, largo, nombre: propio, esquema });
    }
  }
  return (gemLeido = res);
}
async function capaGem(clave, id, nombre, descripcion) {
  const feats = [];
  for (const t of leerGem()[clave]) {
    if (t.esquema) continue;
    // principal: los que traen nombre en la propia fuente (GEM/OSM) y ≥ 800 km; red: el resto ≥ 150 km.
    const principal = Boolean(t.nombre) && t.largo >= 800;
    if (!principal && t.largo < 150) continue;
    feats.push({ type: 'Feature', geometry: { type: 'MultiLineString', coordinates: t.lineas }, properties: limpio({
      nombre: t.nombre, proyecto: t.id, km: Math.round(t.largo), categoria: principal ? 'principal' : 'red',
      importancia: t.largo >= 3000 ? 5 : t.largo >= 1500 ? 4 : t.largo >= 800 ? 3 : t.largo >= 300 ? 2 : 1 }) });
  }
  feats.sort((a, b) => b.properties.km - a.properties.km);
  await escribir(id, coleccion(feats), '-simplify interval=1500 keep-shapes', 0.01);
  const n = (c) => feats.filter((f) => f.properties.categoria === c).length;
  return { nombre, grupo: 'infraestructura', tipo: 'lineas', campos: { valor: 'importancia', nombre: 'nombre', categoria: 'categoria' },
    fuente: 'Global Energy Monitor (' + descripcion + '), repositorio GlobalEnergyMonitor/goit-ggit-pipeline-routes',
    licencia: 'CC BY 4.0', url: 'https://github.com/GlobalEnergyMonitor/goit-ggit-pipeline-routes',
    notas: `categoria: principal (${n('principal')}: los que traen nombre en la propia fuente, ≥ 800 km) | red (${n('red')}: el resto ≥ 150 km; por defecto se pinta solo «principal»). ` +
      'Propiedades: nombre (solo cuando el propio trazado lo trae, de GEM u OpenStreetMap; no se deduce ninguno), proyecto (ID de GEM, P####), km (longitud medida sobre el trazado), importancia 1–5 por longitud. ' +
      'OJO: el repositorio trae solo la geometría, NO el estado ni la capacidad: incluye tramos operativos, en construcción, propuestos o cancelados. ' +
      'Algunos trazados son aproximados (una recta por un mar, p. ej. Blue Stream por el mar Negro) y varios llevan geometría de OpenStreetMap (ODbL, © colaboradores de OpenStreetMap). ' +
      'Nord Stream 1 y 2 están en el trazado aunque su tubería está dañada desde septiembre de 2022; no se dice «operativo» sin otra fuente. ' +
      'Crédito: «Oleoductos y gasoductos: Global Energy Monitor, CC BY 4.0».' };
}
CAPAS.gasoductos = () => capaGem('gas', 'gasoductos', 'Gasoductos', 'Global Gas Infrastructure Tracker, rutas de gasoductos');
CAPAS.oleoductos = () => capaGem('petroleo', 'oleoductos', 'Oleoductos', 'Global Oil Infrastructure Tracker, rutas de oleoductos y de líquidos del gas');

// Estrechos y canales por donde pasa el comercio marítimo. Posición: centro del paso, medida sobre el mapa de Natural Earth (aprox.).
// Las cifras (km) solo salen de fuentes de dominio público citadas en cada fila (EIA: Today in Energy / World Oil Transit Chokepoints;
// CIA World Factbook); donde ninguna publica la cifra, no hay cifra. Millas → km con 1,609344.
CAPAS.estrechos = async () => {
  const EIA = (id) => `U.S. Energy Information Administration, https://www.eia.gov/todayinenergy/detail.php?id=${id} (dominio público)`;
  const EIA_CH = 'U.S. Energy Information Administration, World Oil Transit Chokepoints, https://www.eia.gov/international/content/analysis/special_topics/World_Oil_Transit_Chokepoints/ (dominio público)';
  const P = [
    // nombre, lon, lat, importancia (criterio editorial: peso en el comercio de energía y contenedores), km (o null), tipo, nota, fuente de la cifra
    ['Estrecho de Ormuz', 56.4, 26.55, 6, 34, 'estrecho', 'Ancho mínimo ≈ 34 km (21 millas); cada carril de navegación mide ≈ 3 km (2 millas), con otras 2 millas de separación. Único acceso por mar al golfo Pérsico.', EIA(32352)],
    ['Estrecho de Malaca', 100.9, 3.2, 6, 2.7, 'estrecho', 'En su punto más estrecho (canal Phillips, estrecho de Singapur) mide ≈ 2,7 km (1,7 millas). Une el Índico con el Pacífico.', EIA(32452)],
    ['Canal de Suez', 32.35, 30.6, 5, null, 'canal', 'Une el Mediterráneo con el mar Rojo sin rodear África (sin cifra de longitud en fuente libre citable).', ''],
    ['Bab el-Mandeb', 43.35, 12.65, 5, 29, 'estrecho', 'Ancho mínimo ≈ 29 km (18 millas), con dos canales de ≈ 3 km (2 millas) de entrada y salida. Une el mar Rojo con el golfo de Adén.', EIA(32352)],
    ['Canal de Panamá', -79.75, 9.1, 5, 80, 'canal', 'Largo ≈ 80 km (50 millas). Une el Atlántico con el Pacífico.', EIA_CH],
    ['Estrecho de Taiwán', 119.6, 24.2, 4, null, 'estrecho', 'Entre Taiwán y China continental (sin cifra de ancho en fuente libre citable).', ''],
    ['Estrecho de Gibraltar', -5.6, 35.95, 3, null, 'estrecho', 'Une el Atlántico con el Mediterráneo (sin cifra de ancho en fuente libre citable).', ''],
    ['Bósforo', 29.05, 41.1, 3, 0.8, 'estrecho', 'Los estrechos turcos miden en su punto más estrecho menos de media milla náutica (≈ 0,8 km). Con los Dardanelos, única salida del mar Negro.', EIA(32552)],
    ['Canal de la Mancha (paso de Calais)', 1.5, 51.0, 3, 35, 'estrecho', 'Reino Unido y Francia están a solo 35 km (22 millas). Entrada a los puertos del mar del Norte.', 'CIA World Factbook, Reino Unido, «Geography - note», https://www.cia.gov/the-world-factbook/countries/united-kingdom/ (dominio público)'],
  ];
  const feats = P.map(([nombre, x, y, importancia, ancho, categoria, nota, fuente]) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [x, y] },
    properties: limpio({ nombre, importancia, km: ancho ?? undefined, categoria, nota, fuente_cifra: fuente || undefined }) }));
  await escribir('estrechos', coleccion(feats), '', 0.0001);
  return { nombre: 'Estrechos y canales clave', grupo: 'economia', tipo: 'puntos', campos: { valor: 'importancia', nombre: 'nombre', categoria: 'categoria' },
    fuente: 'Posiciones: Natural Earth (aprox.). Cifras: U.S. Energy Information Administration y CIA World Factbook (dominio público), citadas en cada fila (fuente_cifra)',
    licencia: 'Dominio público (EIA, CIA World Factbook, Natural Earth); selección e «importancia» editoriales de Electric Eye (CC0)', url: NE_WEB,
    notas: 'Nueve pasos marítimos. importancia: criterio editorial (6 = Ormuz y Malaca), no es un dato. km = ancho mínimo (estrechos) o largo (canales) SOLO cuando la EIA o la CIA lo publican (propiedad fuente_cifra); Suez, Taiwán y Gibraltar no tienen cifra. ' +
      'Pensada para ir junto a «rutas-maritimas»; las rutas del catálogo acaban en Ormuz y no entran en el golfo Pérsico. ' +
      'Las posiciones son el centro aproximado del paso (error de unos km), suficientes para un rótulo, no para navegar. Crédito: «Estrechos: EIA y CIA World Factbook (dominio público)».' };
};

// ---------- validación y catálogo ----------

function validar(id) {
  const f = path.join(SALIDA, `${id}.geojson`);
  const d = leerJson(f);
  if (d.type !== 'FeatureCollection' || !Array.isArray(d.features)) throw new Error(`${id}: no es FeatureCollection`);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, vertices = 0;
  const recorrer = (c) => {
    if (typeof c[0] === 'number') {
      if (!Number.isFinite(c[0]) || !Number.isFinite(c[1])) throw new Error(`${id}: coordenada no válida`);
      vertices++; x0 = Math.min(x0, c[0]); y0 = Math.min(y0, c[1]); x1 = Math.max(x1, c[0]); y1 = Math.max(y1, c[1]);
    } else c.forEach(recorrer);
  };
  for (const ft of d.features) if (ft.geometry) recorrer(ft.geometry.coordinates);
  if (!d.features.length) throw new Error(`${id}: vacío`);
  if (x0 < -180.01 || x1 > 180.01 || y0 < -90.01 || y1 > 90.01) throw new Error(`${id}: fuera de rango`);
  return { features: d.features.length, vertices, bbox: [x0, y0, x1, y1].map((v) => +v.toFixed(3)), kb: Math.round(fs.statSync(f).size / 1024) };
}

const ORDEN = ['rios', 'ciudades', 'areas-urbanas', 'densidad', 'densidad-zonas', 'rutas-maritimas', 'puertos', 'cultivos',
  'bosques', 'manglares', 'regiones-fisicas', 'temperatura', 'precipitacion', 'carreteras', 'ferrocarriles', 'aeropuertos',
  'cables-submarinos', 'gasoductos', 'oleoductos', 'estrechos'];
const pedidas = process.argv.slice(2).length ? process.argv.slice(2) : ORDEN;
const rutaCatalogo = path.join(SALIDA, 'catalogo.json');
const previo = fs.existsSync(rutaCatalogo) ? leerJson(rutaCatalogo) : [];
const catalogo = new Map(previo.map((e) => [e.id, e]));
const fallos = [];
for (const id of pedidas) {
  if (!CAPAS[id]) { console.warn('Capa desconocida:', id); continue; }
  console.log(`• ${id}`);
  try {
    const meta = await CAPAS[id]();
    const v = validar(id);
    console.log(`  ${v.features} elementos, ${v.vertices} vértices, ${v.kb} KB, bbox ${v.bbox.join(' ')}`);
    catalogo.set(id, { id, nombre: meta.nombre, grupo: meta.grupo, tipo: meta.tipo, archivo: `data/tematicas/${id}.geojson`,
      campos: meta.campos, fuente: meta.fuente, licencia: meta.licencia, url: meta.url, notas: meta.notas });
  } catch (e) {
    console.error(`  FALLO en ${id}:`, e.message);
    fallos.push(id);
  }
}
// Las capas que no genera este script (p. ej. «disputados») se conservan tal cual, al final.
const lista = [...ORDEN.filter((id) => catalogo.has(id)), ...[...catalogo.keys()].filter((id) => !ORDEN.includes(id))].map((id) => catalogo.get(id));
fs.writeFileSync(rutaCatalogo, JSON.stringify(lista, null, 2) + '\n');
const totalKb = lista.reduce((s, e) => s + fs.statSync(path.join(RAIZ, 'public', e.archivo)).size, 0) / 1024;
console.log(`\nCatálogo: ${lista.length} capas, ${(totalKb / 1024).toFixed(1)} MB en total.`);
if (fallos.length) { console.log('Fallaron:', fallos.join(', ')); process.exitCode = 1; }
