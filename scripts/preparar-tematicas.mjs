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

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CRUDO = path.join(RAIZ, 'data-raw', 'tematicas');
const SALIDA = path.join(RAIZ, 'public', 'data', 'tematicas');
const HERR = path.join(CRUDO, 'herramientas');
fs.mkdirSync(CRUDO, { recursive: true });
fs.mkdirSync(SALIDA, { recursive: true });

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
const NE_WEB = 'https://github.com/nvkelso/natural-earth-vector';
const RUTAS_MAR = 'https://raw.githubusercontent.com/newzealandpaul/Shipping-Lanes/main/data/Shipping_Lanes_v1.geojson';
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
const leerJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const coleccion = (features) => ({ type: 'FeatureCollection', features });
const limpio = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));

// Pasa una colección por mapshaper (simplificar, reparar, disolver…) y la escribe en public/data/tematicas.
async function escribir(id, geo, comandos = '', precision = 0.001) {
  const salida = await mapshaper.applyCommands(
    `-i entrada.json ${comandos} -o salida.json format=geojson precision=${precision}`,
    { 'entrada.json': JSON.stringify(geo) });
  // Fuera los elementos que la simplificación deja sin geometría (en las rutas, bucles diminutos del original).
  const d = JSON.parse(salida['salida.json'].toString());
  d.features = d.features.filter((f) => f.geometry);
  fs.writeFileSync(path.join(SALIDA, `${id}.geojson`), JSON.stringify(d));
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
  await escribir('densidad-zonas', coleccion(feats), '-simplify interval=2500 keep-shapes -filter-slivers min-area=400sqkm', 0.01);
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
  await escribir('temperatura', coleccion(feats), '-clip bbox=-180,-90,180,90 -simplify interval=8000 keep-shapes -filter-slivers min-area=2000sqkm', 0.01);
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
  await escribir('precipitacion', coleccion(feats), '-clip bbox=-180,-90,180,90 -simplify interval=8000 keep-shapes -filter-slivers min-area=2000sqkm', 0.01);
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
  await escribir('bosques', coleccion(feats), '-simplify interval=1500 keep-shapes -filter-slivers min-area=200sqkm', 0.01);
  return { nombre: 'Bosques y selvas', grupo: 'naturaleza', tipo: 'areas', campos: { valor: 'nivel', categoria: 'categoria' },
    fuente: WC_FUENTE, licencia: WC_LIC, url: WC_URL,
    notas: 'Zonas donde la cubierta arbórea (incl. manglar) supera el 40 % (bosque) y el 70 % (bosque-denso) de la tierra. Polígonos anidados. Crédito: «© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium».' };
};

CAPAS.cultivos = async () => {
  const { cultivo, ANCHO, ALTO, paso } = await rejillaCobertura();
  const feats = await isobandas(suavizar(cultivo, ANCHO, ALTO, 1), ANCHO, ALTO, paso, [0.35, 0.65], (u) => ({ nivel: u, categoria: u >= 0.65 ? 'intensivo' : 'agricola' }));
  await escribir('cultivos', coleccion(feats), '-simplify interval=1500 keep-shapes -filter-slivers min-area=200sqkm', 0.01);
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
  'bosques', 'manglares', 'regiones-fisicas', 'temperatura', 'precipitacion', 'carreteras', 'ferrocarriles', 'aeropuertos'];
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
const lista = ORDEN.filter((id) => catalogo.has(id)).map((id) => catalogo.get(id));
fs.writeFileSync(rutaCatalogo, JSON.stringify(lista, null, 2) + '\n');
const totalKb = lista.reduce((s, e) => s + fs.statSync(path.join(RAIZ, 'public', e.archivo)).size, 0) / 1024;
console.log(`\nCatálogo: ${lista.length} capas, ${(totalKb / 1024).toFixed(1)} MB en total.`);
if (fallos.length) { console.log('Fallaron:', fallos.join(', ')); process.exitCode = 1; }
