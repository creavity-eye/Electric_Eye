// Cartografía de región en los estilos de carta (16-11, encargo cartografia-rotulos; referentes REALES del mismo sitio, zoom e
// inclinación: Positron y Liberty de OpenFreeMap con scripts/qa/referente-openfreemap.mjs y National Geographic con
// execution/referentes_contraste.py; medidas con execution/medir_contraste.py). Sin navegador (src/estilos.ts con esbuild):
//  1) Lugares de OSM (src/ciudad2d.ts capasLugaresOsm): Positron real nombra a z10 ~45 ciudades, pueblos y aldeas en Nueva
//     York; nuestros estilos de carta solo las ~4 de Natural Earth. Cada estilo de LUGARES_OSM con ciudades lleva las dos capas
//     (pueblos y aldeas) de la fuente de la ciudad, DEBAJO de las ciudades del mapa base; la jerarquía de Positron (ciudad >
//     pueblo > aldea, ×1,2 por nivel); sin las ciudades que ya rotula Natural Earth (rank ≤ 10); el MISMO texto en ES y en EN
//     (nombre propio local: nunca «Ciudad de Jersey» junto a «New Rochelle»); apagables bajo la pieza (feature-state
//     'tapada'). Ni en los de foto, noche, «calles» ni el videojuego, ni con las ciudades apagadas.
//  2) Red hidrográfica de OSM (HIDRO_OSM) en los estilos de carta con ríos: con el río y el lago de cada estilo, entrando
//     mientras ceden los ríos de Natural Earth (nunca los dos trazos del mismo río a la vez).
//  3) Red troncal perfilada a escala de región: el borde de autopistas y principales entra con su relleno (antes, desde z12).
//  4) Figura y fondo en la paleta: el construido ≥ 0,07 más claro que el agua más clara (plataforma, lagos).
//  5) Los 16 estilos validan (validateStyleMin): una expresión mal formada tumba el estilo entero sin error de tsc.
// Con el código anterior fallan 1, 2 (salvo «minimal»), 3 y 4. Uso: node scripts/qa/prueba-cartografia-rotulos.mjs
import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
// --fuentes=DIR: compilar src/ de otra copia (p. ej. la de main, para ver que esta prueba falla con el código anterior).
const FUENTES = process.argv.find((a) => a.startsWith('--fuentes='))?.slice(10) ?? RAIZ;
let fallos = 0, n = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
const ok = (c, m) => { n++; if (!c) mal(m); };

const tmp = join(RAIZ, '.tmp', 'prueba-cartografia-rotulos');
mkdirSync(tmp, {recursive: true});
const entrada = join(tmp, 'entrada.ts'), salida = join(tmp, 'estilos.mjs');
writeFileSync(entrada, `export {construirEstilo, LUGARES_OSM, HIDRO_OSM, PALETAS} from '${join(FUENTES, 'src/estilos.ts')}';\n` +
  `export {TAM_LUGAR, tamanoLugar, CAPA_LUGARES_OSM} from '${join(FUENTES, 'src/ciudad2d.ts')}';\n` +
  `export {tintasMar} from '${join(FUENTES, 'src/tintas-mar.ts')}';\n` +
  `export {AJUSTES_COBERTURA} from '${join(FUENTES, 'src/cobertura-suelo.ts')}';\n` +
  `export {PALETA_ATLAS} from '${join(FUENTES, 'servidor/cobertura-teselas.mjs')}';\n`);
execFileSync(join(RAIZ, 'node_modules/.bin/esbuild'), [entrada, '--bundle', '--format=esm', '--platform=node', `--outfile=${salida}`,
  '--external:three', '--external:maplibre-gl', '--log-level=error', '--define:__COMPILACION__="prueba"']);
writeFileSync(salida, readFileSync(salida, 'utf8').replace(/import\.meta\.glob\(/g, '((..._a) => ({}))('));
globalThis.location = new URL('http://127.0.0.1/render.html');
globalThis.document = {baseURI: 'http://127.0.0.1/render.html'};
const fetchReal = globalThis.fetch;
// «calles» pide el estilo Liberty a OpenFreeMap: aquí, uno mínimo (solo importa que no lleve nuestras capas de OSM).
globalThis.fetch = async (u) => (/openfreemap/.test(String(u))
  ? {ok: true, json: async () => ({version: 8, sources: {}, layers: [{id: 'background', type: 'background', paint: {'background-color': '#F8F4F0'}}]})}
  : {ok: false, json: async () => ({})});
const M = await import(salida);
const {validateStyleMin} = await import('@maplibre/maplibre-gl-style-spec');
const {construirEstilo, HIDRO_OSM} = M;
const LUGARES_OSM = M.LUGARES_OSM ?? [], CAPA_LUGARES_OSM = M.CAPA_LUGARES_OSM ?? 'plano-rotulo-lugar';

/** Valor de una propiedad a un zoom (número, interpolate lineal o exponencial sobre ['zoom'], o step). */
const aZoom = (v, z, def = null) => {
  if (v == null) return def;
  if (typeof v === 'number') return v;
  if (!Array.isArray(v)) return def;
  if (v[0] === 'interpolate' && Array.isArray(v[2]) && v[2][0] === 'zoom') {
    const base = v[1][0] === 'exponential' ? v[1][1] : 1;
    const p = v.slice(3);
    if (z <= p[0]) return aZoom(p[1], z, def);
    for (let i = 0; i + 2 < p.length; i += 2) {
      if (z <= p[i + 2]) {
        const a = aZoom(p[i + 1], z, def), b = aZoom(p[i + 3], z, def);
        if (typeof a !== 'number' || typeof b !== 'number') return a;
        const t = base === 1 ? (z - p[i]) / (p[i + 2] - p[i]) : (base ** (z - p[i]) - 1) / (base ** (p[i + 2] - p[i]) - 1);
        return a + (b - a) * t;
      }
    }
    return aZoom(p[p.length - 1], z, def);
  }
  return def;
};
/** Evalúa un 'match' de la clase de lugar (o lo que haya en las paradas) para una clase dada. */
const deClase = (v, clase) => {
  if (typeof v === 'number') return v;
  if (Array.isArray(v) && v[0] === 'match') {
    for (let i = 2; i + 1 < v.length - 1; i += 2) if (v[i] === clase || (Array.isArray(v[i]) && v[i].includes(clase))) return v[i + 1];
    return v[v.length - 1];
  }
  return null;
};
const tamano = (capa, clase, z) => {
  const v = capa.layout['text-size'];
  const p = v.slice(3).map((x, i) => (i % 2 ? deClase(x, clase) : x));
  return aZoom([...v.slice(0, 3), ...p], z);
};

const OPC = {idioma: 'es', relieve: true, globo: false, ciudad: true, ciudades: true, rios: true, mares: true, etiquetasPaises: true,
  soloHistoria: false, luzRelieve: true};
const TODOS = ['atlas', 'documental', 'geopolitico', 'realista', 'noche', 'luces', 'satelite', 'calles', 'minimal', 'hipsometrico', 'tierra',
  'noche-dramatica', 'coberturas', 'grabado', 'videojuego', 'hiperreal'];
const SIN_LUGARES = ['hiperreal', 'satelite', 'tierra', 'calles', 'noche', 'luces', 'noche-dramatica', 'videojuego'];

// ── 1) Lugares de OSM ────────────────────────────────────────────────────────────────────────────────────────────
ok(Array.isArray(LUGARES_OSM) && LUGARES_OSM.length >= 6, `LUGARES_OSM con los estilos de carta (${LUGARES_OSM})`);
for (const id of ['minimal', 'documental', 'atlas']) ok(LUGARES_OSM?.includes(id), `«${id}» sin lugares de OSM (Positron y National Geographic reales los nombran a z8–12)`);
for (const id of TODOS) {
  const es = await construirEstilo(id, OPC);
  const errores = validateStyleMin(es);
  ok(!errores.length, `${id}: estilo inválido: ${errores.slice(0, 2).map((x) => x.message).join(' · ')}`);
  const pueblos = es.layers.find((l) => l.id === CAPA_LUGARES_OSM);
  const aldeas = es.layers.find((l) => l.id === `${CAPA_LUGARES_OSM}-aldea`);
  if (SIN_LUGARES.includes(id) || !LUGARES_OSM.includes(id)) {
    ok(!pueblos && !aldeas, `${id}: lleva lugares de OSM (foto, noche, calles y videojuego no)`);
    continue;
  }
  if (!pueblos || !aldeas) { mal(`${id}: sin las capas de lugares de OSM`); continue; }
  for (const c of [pueblos, aldeas]) {
    ok(c.type === 'symbol' && c['source-layer'] === 'place' && es.sources[c.source]?.type === 'vector', `${id}/${c.id}: no es un símbolo de la capa place de la fuente de la ciudad`);
    // Bajo la pieza, apagable: opacidad de texto y punto con feature-state 'tapada'.
    ok(JSON.stringify(c.paint['text-opacity']).includes('"tapada"') && JSON.stringify(c.paint['icon-opacity']).includes('"tapada"'), `${id}/${c.id}: no se apaga bajo la pieza (tapada)`);
    // Sin las ciudades de Natural Earth (rank ≤ 10 en OpenMapTiles): nunca dos nombres para un punto.
    ok(/\["coalesce",\["get","rank"\],99\]\]?,10\]/.test(JSON.stringify(c.filter)), `${id}/${c.id}: no excluye las ciudades que ya rotula Natural Earth (rank ≤ 10)`);
    // Debajo de las ciudades del mapa base y de los rótulos de la pieza (pierde las colisiones).
    const i = es.layers.indexOf(c);
    const j = es.layers.findIndex((l) => l.id.startsWith('ciudades-texto-'));
    const k = es.layers.findIndex((l) => l.id === 'mm-pins-papel');
    ok(j < 0 || i < j, `${id}/${c.id}: encima de las ciudades de Natural Earth`);
    ok(k < 0 || i < k, `${id}/${c.id}: encima de los rótulos de la pieza`);
  }
  ok(es.layers.indexOf(aldeas) < es.layers.indexOf(pueblos), `${id}: las aldeas encima de los pueblos (deben ceder el sitio)`);
  ok(aldeas.minzoom >= 9 && pueblos.minzoom <= 8, `${id}: zooms de entrada (pueblos ${pueblos.minzoom}, aldeas ${aldeas.minzoom}; Positron 6 y 9)`);
  // Jerarquía de Positron a z8, z10 y z12: ciudad > pueblo > aldea, y crecen con el zoom.
  for (const z of [8, 10, 12]) {
    const [c, t, v] = ['city', 'town', 'village'].map((cl) => tamano(cl === 'village' ? aldeas : pueblos, cl, z));
    ok(c > t && t > v && v >= 9, `${id}: jerarquía a z${z} (ciudad ${c?.toFixed(1)} > pueblo ${t?.toFixed(1)} > aldea ${v?.toFixed(1)} ≥ 9 px)`);
    ok(Math.abs(t - M.tamanoLugar('town', z)) < 0.05, `${id}: el pueblo a z${z} no mide lo de Positron (${t?.toFixed(2)} frente a ${M.tamanoLugar('town', z).toFixed(2)})`);
  }
  ok(tamano(pueblos, 'town', 12) > tamano(pueblos, 'town', 8), `${id}: el pueblo no crece con el zoom`);
  // ES y EN: el mismo nombre propio local (sin name:es ni name:en, que mezclarían idiomas en el cuadro).
  const en = await construirEstilo(id, {...OPC, idioma: 'en'});
  const enP = en.layers.find((l) => l.id === CAPA_LUGARES_OSM);
  ok(enP && JSON.stringify(enP.layout['text-field']) === JSON.stringify(pueblos.layout['text-field']), `${id}: el nombre del pueblo cambia entre ES y EN`);
  ok(!/name:es|name:en"/.test(JSON.stringify(pueblos.layout['text-field'])), `${id}: el nombre usa name:es o name:en (mezcla idiomas)`);
  // Sin ciudades, no hay lugares.
  const sin = await construirEstilo(id, {...OPC, ciudades: false});
  ok(!sin.layers.some((l) => l.id.startsWith(CAPA_LUGARES_OSM)), `${id}: con las ciudades apagadas sigue nombrando pueblos`);
}

// ── 2) Red hidrográfica de OSM ─────────────────────────────────────────────────────────────────────────────────────
for (const id of ['documental', 'atlas', 'geopolitico', 'hipsometrico', 'minimal']) ok(HIDRO_OSM.includes(id), `«${id}» sin la red hidrográfica de OSM`);
for (const id of TODOS) {
  const es = await construirEstilo(id, OPC);
  const agua = es.layers.find((l) => l.id === 'hidro-osm-agua'), rios = es.layers.find((l) => l.id === 'hidro-osm-rios');
  if (!HIDRO_OSM.includes(id)) { ok(!agua && !rios, `${id}: lleva la red de OSM y no debería`); continue; }
  if (!agua || !rios) { mal(`${id}: sin la red hidrográfica de OSM`); continue; }
  const c = M.PALETAS[id];
  ok(rios.paint['line-color'] === c.rio && agua.paint['fill-color'] === c.lago, `${id}: la red de OSM no lleva el río y el lago del estilo`);
  const ne = es.layers.find((l) => l.id === 'rios');
  for (const z of [4.5, 5, 5.5, 7, 9]) {
    const a = aZoom(rios.paint['line-opacity'], z, 1), b = ne ? aZoom(ne.paint['line-opacity'], z, 1) : 0;
    ok(a + b <= 1.0001 && a + b >= 0.999, `${id}: a z${z} los ríos de OSM (${a.toFixed(2)}) y de Natural Earth (${b.toFixed(2)}) no se relevan`);
  }
  const sin = await construirEstilo(id, {...OPC, rios: false});
  ok(!sin.layers.some((l) => l.id.startsWith('hidro-osm-')), `${id}: con los ríos apagados sigue la red de OSM`);
}

// ── 4) Figura y fondo en la paleta ──────────────────────────────────────────────────────────────────────────────
// Nueva York y Marsella a z10 (16-11): el agua de la plataforma de los mares claros (tintasMar, 22 % hacia el blanco) y el
// construido salmón de la paleta atlas daban tierra − agua 0,00 y −0,06 frente a +0,09 de National Geographic y +0,14–0,17
// de Positron y Liberty reales del mismo encuadre (execution/medir_contraste.py --agua-ref). En la paleta, antes de la luz
// del relieve que oscurece la tierra y no el agua: el construido compuesto sobre la tierra del estilo (k de su cobertura)
// ≥ 0,07 más claro que el agua más clara (plataforma y lagos), en los estilos de carta con mar claro (el atlas, con
// el agua gris verdosa medida en CaspianReport, #C6D1CB, queda en +0,073: su agua no se toca, la da su referente).
const lum = (c) => { const v = Array.isArray(c) ? c : [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return (0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]) / 255; };
for (const id of ['documental', 'atlas', 'minimal']) {
  const c = M.PALETAS[id], cob = M.AJUSTES_COBERTURA?.[id];
  if (!cob || !M.PALETA_ATLAS) { mal(`${id}: sin cobertura o paleta`); continue; }
  const base = [1, 3, 5].map((i) => parseInt(c.tierra.slice(i, i + 2), 16));
  // «minimal» lleva la paleta de positron (construido rgb(234, 234, 230), k 1); los demás, la del atlas.
  const cons = cob.pal === 'positron' ? [234, 234, 230] : M.PALETA_ATLAS[5];
  const urbano = base.map((v, i) => v + (cons[i] - v) * cob.k);
  const aguas = [c.lago, ...(M.tintasMar && ['documental', 'minimal'].includes(id) ? [M.tintasMar(c.oceano)[0]] : [])].filter((x) => /^#/.test(x));
  const agua = Math.max(...aguas.map(lum));
  ok(lum(urbano) - agua >= 0.07, `${id}: el construido (${lum(urbano).toFixed(3)}) no es ≥ 0,07 más claro que el agua más clara (${agua.toFixed(3)})`);
}

// ── 3) Red troncal perfilada a escala de región ──────────────────────────────────────────────────────────────────
for (const id of ['documental', 'atlas', 'minimal']) {
  const es = await construirEstilo(id, OPC);
  for (const [via, z0] of [['troncal', 9], ['principal', 10]]) {
    const b = es.layers.find((l) => l.id === `plano-borde-${via}`), f = es.layers.find((l) => l.id === `plano-calle-${via}`);
    if (!b || !f) { mal(`${id}: sin ${via}`); continue; }
    ok((b.minzoom ?? 0) <= z0, `${id}: el borde de ${via} entra a z${b.minzoom} (su relleno, a z${z0})`);
    ok(Math.abs(aZoom(b.paint['line-opacity'], z0 + 1, 1) - aZoom(f.paint['line-opacity'], z0 + 1, 1)) < 1e-6, `${id}: el borde de ${via} no se funde con su relleno`);
    ok(aZoom(b.paint['line-width'], z0 + 1) > aZoom(f.paint['line-width'], z0 + 1), `${id}: el borde de ${via} no asoma del relleno`);
  }
}
globalThis.fetch = fetchReal;
console.log(`${n} comprobaciones · ${fallos ? `${fallos} FALLOS` : 'TODO BIEN'}`);
process.exit(fallos ? 1 : 0);
