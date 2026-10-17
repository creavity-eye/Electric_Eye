// Pruebas del auto-ajuste de hitos (src/hitos-ajuste.ts) en Node, con teselas MVT sintéticas de verdad (geojson-vt +
// vt-pbf, el esquema de OpenMapTiles) servidas por un fetch falso. Uso: node scripts/hitos-ajuste/prueba.mjs
// Comprueba:
//   · un poi «东方明珠» / «Oriental Pearl Tower» a 500 m del punto del catálogo → el hito se ajusta a él;
//   · un poi homónimo a 5 km → NO se ajusta (fuera del radio, que tiene tope);
//   · un hito sin poi → no se mueve; un rascacielos sin poi → se ajusta a la huella de su altura;
//   · la caché (localStorage con versión): en una sesión nueva la posición sale ya ajustada desde el primer uso, sin
//     saltos; si cambia el punto del catálogo, la entrada no vale;
//   · congelado (render): ningún ajuste nuevo cambia una posición ya fijada;
//   · comparación de nombres: tildes, mayúsculas, escritura (chino, árabe, ruso) y coincidencia parcial.
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {GeoJSONVT} from '@maplibre/geojson-vt';
import {fromGeojsonVt} from '@maplibre/vt-pbf';
import {CAPAS, EDIFICIO_ALTO, HITO_EDIFICIO, HITO_LEJOS, HITO_PERLA, HITO_SIN_POI, POI_PERLA} from './escenario.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = mkdtempSync(join(tmpdir(), 'ee-hitos-ajuste-'));
let n = 0;
const prueba = async (nombre, f) => {
  await f();
  n++;
  console.log(`ok  ${nombre}`);
};
try {
  await build({entryPoints: [join(RAIZ, 'src', 'hitos-ajuste.ts')], bundle: true, format: 'esm', platform: 'node',
    outfile: join(dir, 'ajuste.mjs'), logLevel: 'error', absWorkingDir: RAIZ});
  // localStorage de mentira (en memoria), como el del navegador.
  const almacen = new Map();
  globalThis.localStorage = {getItem: (k) => almacen.get(k) ?? null, setItem: (k, v) => almacen.set(k, String(v)),
    removeItem: (k) => almacen.delete(k)};
  const A = await import(pathToFileURL(join(dir, 'ajuste.mjs')).href);

  // Teselas sintéticas y un fetch que las sirve (cuenta las peticiones).
  const indices = Object.fromEntries(Object.entries(CAPAS).map(([k, fs]) =>
    [k, new GeoJSONVT({type: 'FeatureCollection', features: fs}, {maxZoom: 14, indexMaxZoom: 5, extent: 4096, buffer: 64, tolerance: 1})]));
  let peticiones = 0;
  const buscar = async (url) => {
    peticiones++;
    const [z, x, y] = url.replace('sintetico://', '').split('/').map(Number);
    const teselas = {};
    for (const [k, ix] of Object.entries(indices)) {
      const t = ix.getTile(z, x, y);
      if (t) teselas[k] = t;
    }
    const d = fromGeojsonVt(teselas, {version: 2, extent: 4096});
    return {ok: true, arrayBuffer: async () => d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)};
  };
  const URL = 'sintetico://{z}/{x}/{y}';
  const ajustable = (h) => ({...A.ajustableCatalogo({id: 'banco'}, {modelo: h.modelo, nombre: h.nombre, en: h.base, inc_m: h.inc_m,
    ...(h.altura_m ? {altura_m: h.altura_m} : {})}), id: h.id});
  const hitos = [HITO_PERLA, HITO_LEJOS, HITO_SIN_POI, HITO_EDIFICIO].map(ajustable);
  const [perla, lejos, sinPoi, edificio] = hitos;

  await prueba('nombres: tildes, mayúsculas, escritura y coincidencia parcial', () => {
    assert.equal(A.parecido('Sacré-Cœur', 'sacre coeur'), 1);
    assert.ok(A.parecido('东方明珠', '东方明珠电视塔') >= 0.85);
    assert.ok(A.parecido('Oriental Pearl Tower', 'oriental pearl tower') === 1);
    assert.ok(A.parecido('برج خليفة', 'برج خليفة') === 1);
    assert.ok(A.parecido('Исаакиевский собор', 'исаакиевский собор') === 1);
    assert.ok(A.parecido('Tower', 'Shanghai Tower') < 0.7, 'una palabra genérica no basta');
    assert.ok(A.parecido('东方明珠', '上海科技馆') === 0);
    assert.ok(perla.nombres.includes('东方明珠') && perla.nombres.includes('Oriental Pearl Tower'), 'faltan alias de la Perla');
  });

  await prueba('radio: proporcional a inc_m, entre 60 y 1000 m', () => {
    assert.equal(A.radioBusqueda(20), 60);
    assert.equal(A.radioBusqueda(400), 500);
    assert.equal(A.radioBusqueda(800), 1000);
    assert.equal(A.radioBusqueda(5000), 1000);
  });

  // Antes de resolver: posiciones del catálogo (y quedan fijadas para la sesión).
  const antes = hitos.map((h) => A.posicion(h.id, h.base));
  const informe = await A.resolverAjustes(hitos, {url: URL, buscar});
  console.log(`    ${peticiones} teselas z14 leídas; ajustados: ${informe.ajustados.map((a) => `${a.id} ${a.metros} m (${a.por})`).join(', ')}`);

  await prueba('poi «东方明珠» a 500 m → la Perla se ajusta al poi', () => {
    const a = informe.ajustados.find((x) => x.id === perla.id);
    assert.ok(a, 'no se ajustó');
    assert.ok(A.metros(a.osm, POI_PERLA) < 1, `${A.metros(a.osm, POI_PERLA)} m del poi`);
    assert.ok(Math.abs(a.metros - 500) <= 2, `${a.metros} m`);
    assert.match(a.por, /^poi «/);
    assert.ok(A.metros(A.posicion(perla.id, perla.base), POI_PERLA) < 1);
  });
  await prueba('poi homónimo a 5 km → NO se ajusta', () => {
    assert.ok(!informe.ajustados.some((x) => x.id === lejos.id));
    assert.deepEqual(A.posicion(lejos.id, lejos.base), lejos.base);
  });
  await prueba('hito sin poi (y sin edificio de su altura) → no se mueve', () => {
    assert.ok(!informe.ajustados.some((x) => x.id === sinPoi.id));
    assert.deepEqual(A.posicion(sinPoi.id, sinPoi.base), sinPoi.base);
    assert.ok(informe.sin_coincidencia.some((x) => x.id === sinPoi.id));
  });
  await prueba('rascacielos sin poi → se ajusta a la huella de su altura (632 m a 300 m)', () => {
    const a = informe.ajustados.find((x) => x.id === edificio.id);
    assert.ok(a, 'no se ajustó');
    assert.ok(A.metros(a.osm, EDIFICIO_ALTO) < 3, `${A.metros(a.osm, EDIFICIO_ALTO)} m`);
    assert.match(a.por, /edificio de 632 m/);
  });
  await prueba('nunca mueve más que el radio permitido', () => {
    for (const a of informe.ajustados) {
      const h = hitos.find((x) => x.id === a.id);
      assert.ok(A.metros(h.base, a.osm) <= A.radioBusqueda(h.inc_m));
    }
  });
  await prueba('dos candidatos igual de buenos en sitios distintos → no se ajusta (ambiguo)', () => {
    const h = {...perla, id: 'banco:ambiguo'};
    const c = (en) => ({capa: 'poi', en, nombres: ['东方明珠']});
    assert.equal(A.elegirCoincidencia(h, [c(POI_PERLA), c([POI_PERLA[0] - 0.006, POI_PERLA[1]])]), null);
  });

  await prueba('caché: en una sesión nueva la posición sale ajustada desde el primer uso (sin saltos entre fotogramas)', async () => {
    A.reiniciarAjustes();
    const p0 = peticiones;
    const fotogramas = [];
    for (let f = 0; f < 30; f++) {
      if (f === 10) await A.resolverAjustes(hitos, {url: URL, buscar}); // llega «tarde», a mitad
      fotogramas.push(A.posicion(perla.id, perla.base));
    }
    assert.ok(fotogramas.every((p) => A.metros(p, POI_PERLA) < 1), 'algún fotograma fuera del sitio de OSM');
    assert.equal(peticiones - p0 > 0, true, 'los hitos sin ajuste se vuelven a buscar');
    const r = A.informeAjustes().ajustados.find((x) => x.id === perla.id);
    assert.equal(r.origen, 'cache');
    const guardado = JSON.parse(localStorage.getItem(A.CLAVE_CACHE));
    assert.ok(guardado[perla.id] && A.CLAVE_CACHE.endsWith(`v${A.VERSION_AJUSTE}`));
  });
  await prueba('caché: si cambia el punto del catálogo, la entrada no vale', () => {
    A.reiniciarAjustes();
    const otraBase = [perla.base[0] + 0.001, perla.base[1]];
    assert.deepEqual(A.posicion(perla.id, otraBase), otraBase);
  });
  await prueba('congelado (render): un ajuste que llega a mitad no cambia ninguna posición', async () => {
    A.reiniciarAjustes();
    localStorage.removeItem(A.CLAVE_CACHE);
    A.olvidarPlantilla();
    const fijada = A.posicion(perla.id, perla.base); // primer fotograma: catálogo
    A.congelarAjustes(true);
    const fotogramas = [];
    for (let f = 0; f < 20; f++) {
      if (f === 5) await A.resolverAjustes(hitos, {url: URL, buscar});
      fotogramas.push(A.posicion(perla.id, perla.base));
    }
    assert.ok(fotogramas.every((p) => p[0] === fijada[0] && p[1] === fijada[1]), 'la posición cambió durante el render');
    A.congelarAjustes(false);
  });
  await prueba('render: prepararAjustesRender resuelve antes del primer fotograma y congela', async () => {
    A.reiniciarAjustes();
    localStorage.removeItem(A.CLAVE_CACHE);
    // Recorrido de cámara sobre la Perla del registro 3D: se usa el escenario como teselas de esa zona.
    const inf = await A.resolverAjustes([perla], {url: URL, buscar});
    assert.ok(inf.ajustados.some((a) => a.id === perla.id));
    const r = await A.prepararAjustesRender([{centro: [121.4995, 31.2397], zoom: 15}], {url: URL, buscar});
    assert.equal(r.congelado, true);
    assert.equal(A.ajustesCongelados(), true);
    A.congelarAjustes(false);
    assert.equal(A.ajustesCongelados(), false);
  });
  await prueba('sin red: se queda la coordenada del catálogo, sin errores', async () => {
    A.reiniciarAjustes();
    localStorage.removeItem(A.CLAVE_CACHE);
    A.olvidarPlantilla();
    const inf = await A.resolverAjustes(hitos, {url: 'https://no.existe/planet', buscar: async () => { throw new Error('sin red'); }});
    assert.equal(inf.ajustados.length, 0);
    assert.deepEqual(A.posicion(perla.id, perla.base), perla.base);
  });
  console.log(`${n} pruebas del auto-ajuste superadas.`);
} finally {
  rmSync(dir, {recursive: true, force: true});
}
