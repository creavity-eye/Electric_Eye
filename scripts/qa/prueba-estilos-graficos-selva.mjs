// «Calles» y «minimal» fuera de la ciudad (16-11, docs/noche/tareas/estilos-graficos-selva.md). El barrido de los 16 estilos dio
// en la selva del Congo borrón a z10–17 en «calles» (nitidez 0,4–2,7), retazos rectangulares de relieve con bandas lisas a z14,
// y en «minimal» borrón a z6–10 (1,2–1,9) y un salto de estilo de z10 (papel casi blanco) a z14 (grano de selva oscuro).
// Referentes reales del mismo punto y zooms (OpenFreeMap liberty y positron, © OpenMapTiles © OpenStreetMap, ODbL; capturados
// con MapLibre e inclinados como la cámara): a z10–17 son una lámina plana de un solo color (liso 0,75–1,0, nitidez 0), así que
// el arreglo no copia el referente sino que pone DATOS a su escala con el registro del estilo (CLAUDE.md, regla 1 y 14-11):
//  1) Sin navegador (src/estilos.ts empaquetado con esbuild y un liberty de muestra con sus capas reales):
//     · la luz del relieve de «calles» va ENCIMA de su suelo (el margen de tierra de sueloRecortado, una línea opaca de ~1,8 km
//       que también se traza por los bordes de recorte de las teselas del GeoJSON, la tapaba en franjas: los retazos) y de sus
//       cubiertas de OSM, y debajo del agua y las vías;
//     · «calles» y «minimal» llevan el sombreado de 30 m (relieve-nitido) a escala de región y el relieve fijo de z7 se apaga
//       (< 0,15) antes de ampliarse ×8 o más;
//     · «calles» lleva la cobertura de WorldCover en su paleta (pal=calles) debajo de las cubiertas de OSM, que ceden;
//     · el grano de «minimal» y «calles» es el de su registro (≤ 0,45), no el entero de los estilos de tinta media.
//  2) Con navegador (salvo --sin-navegador): el cazador global de los dos estilos en la selva a z6/z10/z14/z17 con
//     execution/detector_bache.py: ningún BACHE; y el tono de «minimal» coherente de z10 a z17 (luz ±0,08, saturación ±0,04).
// Uso: node scripts/qa/prueba-estilos-graficos-selva.mjs [--puerto=N] [--sin-navegador]
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const opcion = (n, d) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? d;
let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };

// ── 1) Estructura ────────────────────────────────────────────────────────────────────────────────────────────────
const tmp = join(RAIZ, '.tmp', 'prueba-estilos-graficos-selva');
mkdirSync(tmp, {recursive: true});
const entrada = join(tmp, 'entrada.ts'), salida = join(tmp, 'estilos.mjs');
writeFileSync(entrada, `export {construirEstilo} from '${join(RAIZ, 'src/estilos.ts')}';\n`);
execFileSync(join(RAIZ, 'node_modules/.bin/esbuild'), [entrada, '--bundle', '--format=esm', '--platform=node', `--outfile=${salida}`,
  '--external:three', '--external:maplibre-gl', '--log-level=error', '--define:__COMPILACION__="prueba"']);
writeFileSync(salida, readFileSync(salida, 'utf8').replace(/import\.meta\.glob\(/g, '((..._a) => ({}))('));
globalThis.location = new URL('http://127.0.0.1/render.html');
globalThis.document = {baseURI: 'http://127.0.0.1/render.html'};
// Liberty de muestra: las capas de suelo, agua, vías y rótulos de https://tiles.openfreemap.org/styles/liberty con su orden y
// su pintura reales (16-11), sin las ~90 de vías y rótulos que no cambian nada aquí.
const LIBERTY = {version: 8, sources: {ne2_shaded: {type: 'raster', url: 'https://tiles.openfreemap.org/natural_earth/ne2sr', tileSize: 256, maxzoom: 6},
  openmaptiles: {type: 'vector', url: 'https://tiles.openfreemap.org/planet'}}, layers: [
  {id: 'background', type: 'background', paint: {'background-color': '#f8f4f0'}},
  {id: 'natural_earth', type: 'raster', source: 'ne2_shaded', maxzoom: 7, paint: {'raster-opacity': ['interpolate', ['exponential', 1.5], ['zoom'], 0, 0.6, 6, 0.1]}},
  {id: 'park', type: 'fill', source: 'openmaptiles', 'source-layer': 'park', paint: {'fill-color': '#d8e8c8', 'fill-opacity': 0.7}},
  {id: 'park_outline', type: 'line', source: 'openmaptiles', 'source-layer': 'park', paint: {'line-color': 'rgba(228, 241, 215, 1)', 'line-dasharray': [1, 1.5]}},
  {id: 'landuse_residential', type: 'fill', source: 'openmaptiles', 'source-layer': 'landuse', maxzoom: 12, paint: {'fill-color': 'hsla(35,57%,88%,0.49)'}},
  {id: 'landcover_wood', type: 'fill', source: 'openmaptiles', 'source-layer': 'landcover', paint: {'fill-antialias': false, 'fill-color': 'hsla(98,61%,72%,0.7)', 'fill-opacity': 0.4}},
  {id: 'landcover_grass', type: 'fill', source: 'openmaptiles', 'source-layer': 'landcover', paint: {'fill-antialias': false, 'fill-color': 'rgba(176, 213, 154, 1)', 'fill-opacity': 0.3}},
  {id: 'landuse_school', type: 'fill', source: 'openmaptiles', 'source-layer': 'landuse', paint: {'fill-color': 'rgb(236,238,204)'}},
  {id: 'waterway_river', type: 'line', source: 'openmaptiles', 'source-layer': 'waterway', paint: {'line-color': '#a0c8f0'}},
  {id: 'water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water', paint: {'fill-color': 'rgb(158,189,255)'}},
  {id: 'road_minor', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation', paint: {'line-color': '#fff'}},
  {id: 'boundary_2', type: 'line', source: 'openmaptiles', 'source-layer': 'boundary', paint: {'line-color': '#a37da1'}},
  {id: 'place_town', type: 'symbol', source: 'openmaptiles', 'source-layer': 'place', layout: {'text-field': '{name}', 'text-font': ['Noto Sans Bold']}},
]};
globalThis.fetch = async (u) => (String(u).includes('styles/liberty')
  ? {ok: true, json: async () => JSON.parse(JSON.stringify(LIBERTY))} : {ok: false, json: async () => ({})});
const {construirEstilo} = await import(salida);

/** Valor de una propiedad de pintura a un zoom (número o interpolate sobre ['zoom']). */
const aZoom = (v, z, def) => {
  if (v == null) return def;
  if (typeof v === 'number') return v;
  if (!Array.isArray(v) || v[0] !== 'interpolate' || v[2]?.[0] !== 'zoom') return def;
  const p = v.slice(3);
  if (z <= p[0]) return aZoom(p[1], z, def);
  for (let i = 0; i + 2 < p.length; i += 2) {
    if (z <= p[i + 2]) { const a = aZoom(p[i + 1], z, def), b = aZoom(p[i + 3], z, def); return a + ((b - a) * (z - p[i])) / (p[i + 2] - p[i]); }
  }
  return aZoom(p[p.length - 1], z, def);
};
const opciones = {idioma: 'es', relieve: true, rios: true, globo: false, luzRelieve: true, ciudad: true, manchaUrbana: true};
const calles = await construirEstilo('calles', opciones);
const minimal = await construirEstilo('minimal', opciones);
const pos = (e, id) => e.layers.findIndex((l) => l.id === id);
const capa = (e, id) => e.layers.find((l) => l.id === id);

// Retazos: la luz del relieve, encima de todo el suelo de «calles» y debajo de lo que va encima.
{
  const luz = pos(calles, 'luz-relieve');
  const suelo = ['calles-suelo-margen', 'park', 'park_outline', 'landcover_wood', 'landcover_grass', 'landuse_school', 'cobertura-suelo', 'relieve-nitido'];
  for (const id of suelo) if (pos(calles, id) < 0 || pos(calles, id) > luz) mal(`calles: la luz del relieve (${luz}) debe ir encima de «${id}» (${pos(calles, id)})`);
  for (const id of ['waterway_river', 'water', 'road_minor', 'boundary_2']) if (pos(calles, id) < luz) mal(`calles: la luz del relieve (${luz}) debe ir debajo de «${id}» (${pos(calles, id)})`);
  if (pos(calles, 'relieve-nitido') > pos(calles, 'waterway_river')) mal('calles: el sombreado de 30 m va encima de los ríos y las vías');
  // Cobertura de 10 m en la paleta de liberty, debajo de sus cubiertas de OSM (que ceden al entrar).
  const url = calles.sources['cobertura-suelo']?.tiles?.[0] ?? '';
  if (!/pal=calles/.test(url)) mal(`calles: sin cobertura de WorldCover en su paleta (${url || 'sin fuente'})`);
  if (!(pos(calles, 'cobertura-suelo') > pos(calles, 'calles-suelo-margen') && pos(calles, 'cobertura-suelo') < pos(calles, 'park')))
    mal('calles: la cobertura debe ir sobre el suelo y debajo de los parques y cubiertas de OSM');
  const wood = aZoom(capa(calles, 'landcover_wood')?.paint?.['fill-opacity'], 10, 1);
  if (wood > 0.01) mal(`calles: el bosque de OSM sigue a z10 (${wood}) encima de la cobertura de 10 m`);
  if (aZoom(capa(calles, 'landcover_wood')?.paint?.['fill-opacity'], 6, 0) < 0.39) mal('calles: el bosque de OSM debe seguir en los planos de continente');
  console.log(`calles: suelo → cobertura ${pos(calles, 'cobertura-suelo')} · sombreado ${pos(calles, 'relieve-nitido')} · luz ${luz} · ríos ${pos(calles, 'waterway_river')}`);
}
// Relieve a su escala en los dos estilos (z10/14/17 del barrido = 11/15/18 de MapLibre a 1080 de alto).
for (const [nombre, e] of [['calles', calles], ['minimal', minimal]]) {
  const nit = capa(e, 'relieve-nitido');
  if (!nit || aZoom(nit.paint?.['hillshade-exaggeration'], 11, 0) < 0.1) mal(`${nombre}: sin sombreado de 30 m a z11 (${nit ? aZoom(nit.paint?.['hillshade-exaggeration'], 11, 0) : 'no está'})`);
  for (const Z of [11, 15, 18]) {
    const f = aZoom(capa(e, 'relieve')?.paint?.['raster-opacity'], Z, 0);
    if (f >= 0.15) mal(`${nombre}: el relieve fijo de z7 (×${2 ** (Z - 7)}) pinta ${f.toFixed(2)} a z${Z}`);
  }
  const g = aZoom(capa(e, 'cobertura-grano')?.paint?.['raster-opacity'], 15, null);
  if (g == null || g > 0.45 || g < 0.2) mal(`${nombre}: grano a z15 ${g} fuera de su registro (0,2–0,45)`);
  else console.log(`${nombre}: sombreado de 30 m y grano ${g} a escala de calle`);
}
// «Minimal» en gris de z6 a z17: su cobertura en los grises de positron, su grano desaturado y los verdes del plano de ciudad
// (bosque y parques de OSM, que a z ≥ 10,4 van encima de la cobertura) también grises; y la red hidrográfica de OSM desde z4,5.
{
  if (!/pal=positron/.test(minimal.sources['cobertura-suelo']?.tiles?.[0] ?? '')) mal('minimal: la cobertura no va en los grises de positron');
  if ((capa(minimal, 'cobertura-grano')?.paint?.['raster-saturation'] ?? 0) > -0.5) mal('minimal: el grano de las copas no está desaturado');
  const hex = JSON.stringify(capa(minimal, 'plano-cobertura')?.paint?.['fill-color'] ?? '').match(/#[0-9A-Fa-f]{6}/g) ?? [];
  const sat = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return (Math.max(...v) - Math.min(...v)) / Math.max(1, ...v); };
  // Verdes = el verde manda (la arena del plano, F9F3DC, es arena de verdad).
  const verdes = hex.filter((h) => sat(h) > 0.06 && parseInt(h.slice(3, 5), 16) > Math.max(parseInt(h.slice(1, 3), 16), parseInt(h.slice(5, 7), 16)));
  if (!hex.length || verdes.length) mal(`minimal: bosque/prado del plano de ciudad con color (${verdes.join(', ') || 'sin plano'})`);
  for (const id of ['hidro-osm-agua', 'hidro-osm-rios']) if (!capa(minimal, id) || minimal.sources[capa(minimal, id).source]?.type !== 'vector')
    mal(`minimal: sin «${id}» (red hidrográfica de OSM a escala de región)`);
  if (aZoom(capa(minimal, 'rios')?.paint?.['line-opacity'], 6, 1) > 0.01) mal('minimal: los ríos de Natural Earth siguen a z6 debajo de los de OSM');
}
// Otros estilos gráficos conservan el grano entero (no es una rebaja general).
const atlas = await construirEstilo('atlas', opciones);
if (aZoom(capa(atlas, 'cobertura-grano')?.paint?.['raster-opacity'], 15, 0) < 0.89) mal('atlas: el grano dejó de ser entero');

// ── 2) Barrido de la selva con el detector y tono de «minimal» ───────────────────────────────────────────────────────
if (!args.includes('--sin-navegador')) {
  // Carpeta temporal propia y CORTA (los fotogramas del cazador salen en ella): bajo .tmp/… la ruta del socket de Chromium
  // (TMPDIR/org.chromium.Chromium.XXXXXX/SingletonSocket) pasaba de los 108 caracteres de un socket Unix y abortaba al arrancar.
  const dirTmp = mkdtempSync(join(tmpdir(), 'ee-selva-'));
  const r = spawnSync('node', [join(RAIZ, 'scripts/qa/cazar.mjs'), '--global', `--puerto=${opcion('puerto', 6000 + (process.pid % 1000) * 7 + 5)}`,
    '--sin-hojas', `--informe=${join(tmp, 'informe')}`], {cwd: RAIZ, encoding: 'utf8', timeout: 30 * 60000,
    env: {...process.env, TMPDIR: dirTmp, EE_GLOBAL_T: '1,4,7,10', EE_GLOBAL_ESTILOS: 'calles,minimal', EE_GLOBAL_SITIOS: 'selva-congo'}});
  const salidaCazar = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  const baches = salidaCazar.split('\n').filter((l) => /MAL .*BACHE|\[alta\] BACHE/.test(l));
  if (r.status === null) mal('el cazador no terminó en 30 min');
  if (baches.length) mal(`bache en la selva:\n  ${baches.join('\n  ')}`);
  else if (!/8 fotogramas/.test(salidaCazar)) mal(`el cazador no midió los 8 fotogramas:\n${salidaCazar.slice(-1500)}`);
  else console.log('Selva del Congo, calles y minimal a z6/z10/z14/z17: sin baches');
  // Tono de «minimal» por zoom (banda central, la que mide el detector).
  const dir = readdirSync(dirTmp).filter((d) => d.startsWith('ee-bache-')).map((d) => join(dirTmp, d)).at(-1);
  if (dir) {
    const py = `import sys, json, numpy as np\nfrom PIL import Image\nr={}\nfor f in sys.argv[1:]:\n a=np.asarray(Image.open(f).convert('RGB').resize((960,540)),dtype=np.float32)/255\n c=a[162:405,48:912]\n mx,mn=c.max(2),c.min(2)\n r[f]=[float((c@np.array([.2126,.7152,.0722])).mean()), float(np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0).mean())]\nprint(json.dumps(r))`;
    const fs = [4, 7, 10].map((t) => join(dir, `global-selva-congo-minimal-${t}.jpg`));
    const m = JSON.parse(spawnSync('python3', ['-c', py, ...fs], {encoding: 'utf8'}).stdout || '{}');
    const [z10, ...cerca] = fs.map((f) => m[f]);
    if (!z10 || cerca.some((x) => !x)) mal('minimal: no se pudo medir el tono de los fotogramas');
    else {
      cerca.forEach((x, i) => {
        const dz = `z${[14, 17][i]}`;
        if (Math.abs(x[0] - z10[0]) > 0.08 || Math.abs(x[1] - z10[1]) > 0.04)
          mal(`minimal: el tono salta de z10 (luz ${z10[0].toFixed(3)}, sat ${z10[1].toFixed(3)}) a ${dz} (${x[0].toFixed(3)}, ${x[1].toFixed(3)})`);
      });
      console.log(`minimal: tono z10 ${z10.map((v) => v.toFixed(3))} · z14 ${cerca[0].map((v) => v.toFixed(3))} · z17 ${cerca[1].map((v) => v.toFixed(3))}`);
    }
  } else mal('minimal: sin fotogramas del cazador para medir el tono');
  rmSync(dirTmp, {recursive: true, force: true});
}
console.log(fallos ? `${fallos} fallos` : 'TODO BIEN: calles y minimal con datos a su escala fuera de la ciudad');
process.exit(fallos ? 1 : 0);
