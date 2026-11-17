#!/usr/bin/env node
// Tierra de OpenStreetMap bajo el plano de ciudad (17-11; barrido global 14-11, Nuuk atlas z17: «franjas suaves de ~50 px» en
// el mar). El plano pintaba la tierra con Natural Earth ensanchada MARGEN_COSTA_M (~390 m a 64° N) sobre un fondo de agua: en
// Nuuk Natural Earth no tiene la península y medio pueblo salía como mar, con la luz del relieve de esa tierra encima. Ahora
// la tierra de OSM sale de la distancia a la orilla de servidor/costa-teselas.mjs (color-relief sobre un modelo de elevación
// propio, src/ciudad3d.ts capaTierraOsm), y al norte de 60° los islotes del relieve de Terrarium no convierten fiordos en
// tierra (LAT_ISLOTES). Sin navegador:
//  1. estructura: en los estilos con plano, `plano-suelo-osm` (color-relief de la fuente `costa-tierra`, raster-dem con la
//     codificación de la costa, las mismas teselas de 256 que la costa viva) entre `plano-suelo` y `plano-suelo-margen`, debajo del agua de OSM, con el color y la
//     opacidad del suelo; y en el lanzamiento (sin suelo opaco) no va;
//  2. datos reales (caché de datos grandes; sin ella, aviso): con el mar vectorial de OSM como verdad, la tierra de OSM que el
//     plano pintaba de mar (Natural Earth + margen) baja de > 40 % a < 1 % en Nuuk, y en Marsella y Nueva York no empeora;
//     la tierra nueva solo entra en el mar a < 25 m de la orilla (debajo del agua vectorial);
//  3. la costa de Nuuk (14/5838/4351) casa con el mar vectorial de OSM (≥ 98 %; con los islotes de Terrarium, 85 %);
//  4. la luz del relieve no pinta el mar de OSM (Nuuk 14/5837/4351: la costa del modelo de 30 m se metía en el agua y a z17
//     cada celda era un bloque blando de sombra: las «franjas» del barrido), y su caché nueva solo junto al mar.
// Con el código anterior falla 1 (no hay capa), 2 (Nuuk 56 %) y 3.
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {PbfReader as Pbf} from 'pbf';
import {VectorTile} from '@mapbox/vector-tile';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0;
const ok = (c, m) => { console.log(`${c ? '✓' : '✗'} ${m}`); if (!c) fallos++; };

// ── 1) Estructura ────────────────────────────────────────────────────────────────────────────────────────────────
const tmp = join(RAIZ, '.tmp', 'prueba-tierra-osm');
mkdirSync(tmp, {recursive: true});
const entrada = join(tmp, 'entrada.ts'), salida = join(tmp, 'estilos.mjs');
writeFileSync(entrada, `export {construirEstilo} from '${join(RAIZ, 'src/estilos.ts')}';\nexport {opcionesDeEstilo} from '${join(RAIZ, 'src/proyecto.ts')}';\n`);
execFileSync(join(RAIZ, 'node_modules/.bin/esbuild'), [entrada, '--bundle', '--format=esm', '--platform=node', `--outfile=${salida}`,
  '--external:three', '--external:maplibre-gl', '--log-level=error', '--define:__COMPILACION__="prueba"']);
writeFileSync(salida, readFileSync(salida, 'utf8').replace(/import\.meta\.glob\(/g, '((..._a) => ({}))('));
globalThis.location = new URL('http://127.0.0.1/render.html');
globalThis.document = {baseURI: 'http://127.0.0.1/render.html'};
globalThis.fetch = async () => ({ok: false, json: async () => ({})});
const {construirEstilo, opcionesDeEstilo} = await import(salida);
const {proyectoGlobal, SITIOS_GLOBALES} = await import(join(RAIZ, 'scripts/qa/global.mjs'));
const nuuk = SITIOS_GLOBALES.find((s) => s[0] === 'groenlandia');
for (const estilo of ['atlas', 'documental', 'geopolitico', 'minimal', 'grabado', 'hipsometrico']) {
  const st = await construirEstilo(estilo, opcionesDeEstilo(proyectoGlobal(nuuk, estilo)));
  const ids = st.layers.map((l) => l.id);
  const i = ids.indexOf('plano-suelo-osm'), capa = st.layers[i], f = st.sources['costa-tierra'];
  const suelo = st.layers[ids.indexOf('plano-suelo')];
  const bien = i >= 0 && capa.type === 'color-relief' && capa.source === 'costa-tierra'
    && f?.type === 'raster-dem' && f.encoding === 'custom' && f.redFactor === 1 && !f.greenFactor && !f.blueFactor && f.baseShift === 128
    && f.tileSize === 256 && /costa\/\{z\}\/\{x\}\/\{y\}\.png$/.test(f.tiles?.[0] ?? '')
    && ids.indexOf('plano-suelo') < i && i < ids.indexOf('plano-suelo-margen') && i < ids.indexOf('plano-agua')
    && JSON.stringify(capa.paint['color-relief-opacity']) === JSON.stringify(suelo.paint['fill-opacity'])
    && capa.paint['color-relief-color'][4] === suelo.paint['fill-color'];
  ok(bien, `${estilo}: tierra de OSM (color-relief de la orilla) entre el suelo de Natural Earth y su margen, bajo el agua de OSM`);
}
{
  const p = proyectoGlobal(nuuk, 'atlas');
  const st = await construirEstilo('atlas', {...opcionesDeEstilo(p), planoLanzamiento: true});
  ok(!st.layers.some((l) => l.id === 'plano-suelo-osm'), 'lanzamiento (sin suelo opaco del plano): sin tierra de OSM');
}

// ── 2) y 3) Datos reales ─────────────────────────────────────────────────────────────────────────────────────────
const costa = await import(join(RAIZ, 'servidor/costa-teselas.mjs'));
const {leerPng} = await import(join(RAIZ, 'servidor/gebco-teselas.mjs'));
const {COSTA_TIERRA_UMBRAL, MARGEN_COSTA_M} = await import(join(RAIZ, 'src/ciudad3d.ts')).catch(() => ({}));
const umbral = (COSTA_TIERRA_UMBRAL ?? [6, 10]).reduce((a, b) => a + b) / 2;
const dg = ['/tmp/claude-0/datos-grandes', join(RAIZ, 'datos-grandes'), process.env.EE_DATOS_GRANDES].filter(Boolean);
const T = 512, M = 3 * T;
const paises = JSON.parse(readFileSync(join(RAIZ, 'public/data/paises.geojson'), 'utf8'));
const merc = (lon, lat, z) => {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n];
};
/** Tierra de Natural Earth ensanchada como el plano (margen en m ecuatoriales: MARGEN·cos φ reales) en la tesela central. */
const tierraNE = (z, x, y) => {
  const m = new Uint8Array(M * M), anillos = [];
  for (const f of paises.features) {
    const g = f.geometry, polis = g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates];
    for (const p of polis) for (const r of p) {
      const pts = r.map(([lo, la]) => { const [fx, fy] = merc(lo, la, z); return [(fx - x + 1) * T, (fy - y + 1) * T]; });
      if (pts.every(([a]) => a < -M) || pts.every(([a]) => a > 2 * M) || pts.every(([, b]) => b < -M) || pts.every(([, b]) => b > 2 * M)) continue;
      anillos.push(pts);
    }
  }
  costa.rellenar(m, anillos, 1);
  const d = costa.distancia(m, M, M, 1);
  const lat = costa.latTesela(z, y), mpx = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (T * 2 ** z);
  const margen = (MARGEN_COSTA_M ?? 900) * Math.cos((lat * Math.PI) / 180) / mpx;
  const out = new Uint8Array(T * T);
  for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) out[j * T + i] = d[(j + T) * M + i + T] <= margen ? 1 : 0;
  return out;
};
/** Mar vectorial de OSM (capa water, clase ocean) de la tesela, a 512². */
const marOsm = (b) => {
  const m = new Uint8Array(T * T), vt = new VectorTile(new Pbf(b)), l = vt.layers.water, anillos = [];
  for (let i = 0; i < (l?.length ?? 0); i++) {
    const f = l.feature(i);
    if (f.type !== 3 || f.properties.class !== 'ocean' || f.properties.brunnel === 'tunnel') continue;
    for (const r of f.loadGeometry()) anillos.push(r.map((p) => [(p.x * T) / l.extent, (p.y * T) / l.extent]));
  }
  if (anillos.length) costa.rellenar(m, anillos, 1, T, T);
  return m;
};
const casos = [['Nuuk', 14, 5838, 4351, 0.40], ['Nuuk', 14, 5838, 4350, 0.10], ['Marsella', 14, 8436, 6001, null], ['Marsella', 14, 8436, 6000, null], ['Nueva York', 14, 4824, 6157, null]];
for (const [nom, z, x, y, antesMin] of casos) {
  const base = dg.find((d) => existsSync(costa.rutaCosta(z, x, y, d)) && existsSync(join(d, 'costa-pbf', String(z), String(x), `${y}.pbf`)));
  if (!base) { console.log(`AVISO sin la caché de ${nom} ${z}/${x}/${y} (costa y su tesela de OSM): se salta`); continue; }
  const c = leerPng(readFileSync(costa.rutaCosta(z, x, y, base)));
  const mar = marOsm(readFileSync(join(base, 'costa-pbf', String(z), String(x), `${y}.pbf`)));
  const ne = tierraNE(z, x, y);
  const mpx = (40075016.686 * Math.cos((costa.latTesela(z, y) * Math.PI) / 180)) / (T * 2 ** z);
  let tierra = 0, antes = 0, despues = 0, derrame = 0, acuerdo = 0;
  for (let k = 0; k < T * T; k++) {
    const r = c.rgb[3 * k], osm = r - 128 < umbral, dist = costa.decodificarDistancia(r);
    if ((r >= 128) === Boolean(mar[k])) acuerdo++;
    if (!mar[k]) { tierra++; if (!ne[k]) { antes++; if (!osm) despues++; } }
    else if (osm && !ne[k] && dist > 25 && dist < 2900) derrame++;
  }
  const pa = antes / Math.max(1, tierra), pd = despues / Math.max(1, tierra);
  ok(antesMin == null || pa > antesMin, `${nom} ${z}/${x}/${y}: antes, el plano pintaba de mar el ${(100 * pa).toFixed(1)} % de la tierra de OSM`);
  ok(pd < 0.01 && pd <= pa, `${nom} ${z}/${x}/${y}: con la tierra de OSM, ${(100 * pd).toFixed(2)} % (< 1 %)`);
  ok(derrame / (T * T) < 0.005, `${nom} ${z}/${x}/${y}: la tierra nueva no entra en el mar a > 25 m de la orilla (${(100 * derrame / (T * T)).toFixed(2)} % de la tesela; ${mpx.toFixed(1)} m/px)`);
  if (nom === 'Nuuk' && y === 4351) ok(acuerdo / (T * T) >= 0.98, `Nuuk ${z}/${x}/${y}: la costa casa con el mar vectorial de OSM (${(100 * acuerdo / (T * T)).toFixed(1)} %; los islotes de Terrarium al norte de 60° la dejaban en 85 %)`);
}
ok(costa.LAT_ISLOTES === 60 && /return true/.test(readFileSync(join(RAIZ, 'servidor/costa-teselas.mjs'), 'utf8').match(/const islotes = async[\s\S]{0,200}/)?.[0] ?? ''),
  'costa: los islotes del relieve solo donde Terrarium es SRTM (|lat| ≤ 60°)');

// ── 4) Luz del relieve recortada con el mar de OSM (Nuuk 14/5837/4351: alfa 25 a > 5 m mar adentro, bloques de 30 m a z17) ──
{
  const luzM = await import(join(RAIZ, 'servidor/relieve-luz.mjs'));
  const base = dg.find((d) => existsSync(costa.rutaCosta(14, 5837, 4351, d)));
  let elev = null;
  try { elev = base ? await luzM.rejillaElevacion(14, 5837, 4351) : null; } catch { elev = null; }
  if (!elev?.fuente) console.log('AVISO sin la caché de Nuuk (costa y Copernicus de 14/5837/4351): se salta la luz del relieve');
  else {
    const c = leerPng(readFileSync(costa.rutaCosta(14, 5837, 4351, base)));
    const {az, el} = luzM.cuantizarSol(315, 20);
    const l = luzM.calcularLuz(elev.e, 14, elev.latCentro, az, el, {soloSombras: true});
    const enMar = (arr) => {
      let s = 0, n = 0;
      for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
        const d = costa.decodificarDistancia(c.rgb[3 * ((2 * j + 1) * 512 + 2 * i + 1)]);
        if (d > 5) { s += arr[j * 256 + i]; n++; }
      }
      return n ? s / n : 0;
    };
    const antes = enMar(l.sombra) + enMar(l.luz);
    luzM.recortarLuzMar(l.sombra, l.luz, 14, 4351, c);
    const despues = enMar(l.sombra) + enMar(l.luz);
    ok(antes > 0.02 && despues < 0.001, `luz del relieve en el mar de OSM de Nuuk (> 5 m de la orilla): ${antes.toFixed(3)} → ${despues.toFixed(4)} (< 0,001)`);
    ok(luzM.conMarOsm(14, 5837, 4351) && !luzM.conMarOsm(12, 2132, 1462) && /v15/.test(luzM.rutaLuz(14, 5837, 4351, 315, 20, 's'))
      && /v14/.test(luzM.rutaLuz(12, 2132, 1462, 315, 20, 's')), 'luz del relieve: caché nueva solo en las teselas junto al mar (Chamonix sigue en v14)');
  }
}

console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTODO BIEN: la tierra de OSM manda bajo el plano');
process.exit(fallos ? 1 : 0);
