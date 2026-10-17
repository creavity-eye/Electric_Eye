// Banco de pruebas del auto-ajuste de hitos (src/hitos-ajuste.ts) en el navegador, sin red: el estilo del editor (atlas
// con ciudad 3D) con la fuente de la ciudad cambiada por teselas MVT sintéticas (geojson-vt + vt-pbf, esquema
// OpenMapTiles) del escenario de escenario.mjs. Prueba el modo pasivo del editor: el mapa carga las teselas, en cada
// 'idle' vigilarAjustes lee sus rasgos (querySourceFeatures) y coloca cada hito; además comprueba que la huella oculta
// (filtro 'distance' de los edificios) sigue al hito y que la posición no salta entre fotogramas. La captura y el
// informe los hace capturar.mjs.
import '../../src/maplibre-worker';
import 'maplibre-gl/dist/maplibre-gl.css';
import * as maplibregl from 'maplibre-gl';
import {GeoJSONVT} from '@maplibre/geojson-vt';
import {fromGeojsonVt} from '@maplibre/vt-pbf';
import {construirEstilo} from '../../src/estilos';
import {OPCIONES_DE_ESTILO, OPCIONES_POR_DEFECTO, type OpcionesEstilo} from '../../src/proyecto';
import {FUENTE_CIUDAD, prepararCiudad3d} from '../../src/ciudad3d';
import {fijarHitos} from '../../src/hitos3d';
import {ajustableCatalogo, informeAjustes, metros, posicion, registrarAjustables} from '../../src/hitos-ajuste';
// @ts-expect-error módulo JS del banco, sin tipos
import {CAPAS, EDIFICIO_ALTO, HITO_EDIFICIO, HITO_LEJOS, HITO_PERLA, HITO_SIN_POI, POI_PERLA} from './escenario.mjs';

declare global {
  interface Window { listo?: boolean; informe?: unknown; mapa?: maplibregl.Map }
}
type L = [number, number];
type HitoBanco = {id: string; modelo: string; nombre: string; base: L; inc_m: number; altura_m?: number};

// Sin caché de sesiones anteriores: el banco empieza siempre de cero.
try {
  localStorage.clear();
} catch { /* sin almacenamiento */ }

const indices = Object.fromEntries(Object.entries(CAPAS as Record<string, GeoJSON.Feature[]>).map(([k, fs]) =>
  [k, new GeoJSONVT({type: 'FeatureCollection', features: fs}, {maxZoom: 14, indexMaxZoom: 5, extent: 4096, buffer: 64, tolerance: 1})]));
maplibregl.addProtocol('sintetico', async (params) => {
  const [z, x, y] = params.url.replace('sintetico://', '').split('/').map(Number);
  const teselas: Record<string, NonNullable<ReturnType<GeoJSONVT['getTile']>>> = {};
  for (const [k, ix] of Object.entries(indices)) {
    const t = ix.getTile(z, x, y);
    if (t) teselas[k] = t;
  }
  const datos = fromGeojsonVt(teselas as never, {version: 2, extent: 4096});
  return {data: datos.buffer.slice(datos.byteOffset, datos.byteOffset + datos.byteLength) as ArrayBuffer};
});

const hitosBanco = [HITO_PERLA, HITO_LEJOS, HITO_SIN_POI, HITO_EDIFICIO] as HitoBanco[];
const ajustables = hitosBanco.map((h) => ({...ajustableCatalogo({id: 'banco'}, {modelo: h.modelo, nombre: h.nombre, en: h.base, inc_m: h.inc_m,
  ...(h.altura_m ? {altura_m: h.altura_m} : {})}), id: h.id}));
registrarAjustables(ajustables);

const opciones: OpcionesEstilo = {...OPCIONES_POR_DEFECTO, ...OPCIONES_DE_ESTILO.atlas, ciudad3d: true};
const estilo = await construirEstilo('atlas', opciones);
estilo.sources[FUENTE_CIUDAD] = {type: 'vector', tiles: ['sintetico://{z}/{x}/{y}'], minzoom: 0, maxzoom: 14,
  attribution: '© OpenStreetMap contributors (datos sintéticos de prueba)'};
// Capa de prueba con una huella oculta en el punto de catálogo de la Perla (como las de los monumentos en ciudad3d.ts).
const perla = HITO_PERLA as HitoBanco;
estilo.layers.push({id: 'ee-banco-zona', type: 'fill', source: FUENTE_CIUDAD, 'source-layer': 'building',
  filter: ['>', ['distance', {type: 'Point', coordinates: perla.base}], 40] as never, paint: {'fill-color': '#9A8B76', 'fill-opacity': 0.8}});
// Puntos: catálogo (rojo) y posición ajustada (verde), y los poi.
const marcas = (): GeoJSON.FeatureCollection => ({type: 'FeatureCollection', features: hitosBanco.flatMap((h) => [
  {type: 'Feature', properties: {tipo: 'catalogo', nombre: h.nombre}, geometry: {type: 'Point', coordinates: h.base}},
  {type: 'Feature', properties: {tipo: 'ajustado', nombre: h.nombre}, geometry: {type: 'Point', coordinates: posicion(h.id, h.base)}},
] as GeoJSON.Feature[])});
estilo.sources['banco-marcas'] = {type: 'geojson', data: marcas()};
estilo.layers.push(
  {id: 'banco-poi', type: 'circle', source: FUENTE_CIUDAD, 'source-layer': 'poi', paint: {'circle-radius': 6, 'circle-color': '#2F6FB0'}},
  {id: 'banco-marcas', type: 'circle', source: 'banco-marcas', paint: {'circle-radius': 9, 'circle-stroke-width': 2, 'circle-stroke-color': '#fff',
    'circle-color': ['match', ['get', 'tipo'], 'catalogo', '#C0392B', '#2E8B57']}},
);

const map = new maplibregl.Map({container: 'mapa', style: estilo, center: perla.base, zoom: 14.6, pitch: 0, bearing: 0,
  attributionControl: false, canvasContextAttributes: {antialias: true, preserveDrawingBuffer: true}});
window.mapa = map;
prepararCiudad3d(map);
map.on('styledata', () => fijarHitos(map)); // engancha vigilarAjustes, como capas.ts en el editor
map.on('error', (e) => console.warn('[banco]', e.error?.message ?? e));

// Saltos: cuántas veces cambia la posición de cada hito a lo largo de todos los fotogramas pintados.
const cambios: Record<string, number> = {};
const ultima: Record<string, L> = {};
let fotogramas = 0;
map.on('render', () => {
  fotogramas++;
  for (const h of ajustables) {
    const p = posicion(h.id, h.base);
    const u = ultima[h.id];
    if (u && (u[0] !== p[0] || u[1] !== p[1])) cambios[h.id] = (cambios[h.id] ?? 0) + 1;
    ultima[h.id] = p;
  }
});

// 'idle' con tope (si algo del estilo no termina de cargar sin red, se sigue a los 30 s).
const esperarIdle = () => new Promise<void>((ok) => {
  const t = setTimeout(ok, 30000);
  map.once('idle', () => {
    clearTimeout(t);
    ok();
  });
  map.triggerRepaint();
});
await esperarIdle();
// Recorrido: cada hito en el centro a z14,6 (su círculo de búsqueda cabe en la vista y las teselas z14 traen los poi).
for (const h of [...hitosBanco.slice(1), perla]) {
  map.jumpTo({center: h.base, zoom: 14.6});
  await esperarIdle();
  await esperarIdle(); // el ajuste del primer 'idle' repinta: un segundo para verlo pintado
}
(map.getSource('banco-marcas') as maplibregl.GeoJSONSource).setData(marcas());
await esperarIdle();

const inf = informeAjustes();
const filtro = JSON.stringify(map.getFilter('ee-banco-zona'));
const pPerla = posicion(perla.id, perla.base);
window.informe = {
  fotogramas,
  saltos: cambios,
  ajustados: inf.ajustados.map((a) => ({id: a.id, metros: a.metros, por: a.por})),
  sin_coincidencia: inf.sin_coincidencia.map((a) => a.id),
  perla_a_poi_m: +metros(pPerla, POI_PERLA as L).toFixed(2),
  edificio_a_huella_m: +metros(posicion((HITO_EDIFICIO as HitoBanco).id, (HITO_EDIFICIO as HitoBanco).base), EDIFICIO_ALTO as L).toFixed(2),
  lejos_movido: posicion((HITO_LEJOS as HitoBanco).id, (HITO_LEJOS as HitoBanco).base)[0] !== (HITO_LEJOS as HitoBanco).base[0],
  sin_poi_movido: posicion((HITO_SIN_POI as HitoBanco).id, (HITO_SIN_POI as HitoBanco).base)[0] !== (HITO_SIN_POI as HitoBanco).base[0],
  zona_filtro: filtro,
  zona_sigue_al_hito: (() => {
    const c = (JSON.parse(filtro) as [string, [string, {coordinates: L}], number])[1][1].coordinates;
    return metros(c, pPerla) < 0.01 && metros(c, perla.base) > 400;
  })(),
  cache: Object.keys(JSON.parse(localStorage.getItem('ee-hitos-ajuste-v1') ?? '{}')),
};
document.getElementById('rotulo')!.innerHTML = `Auto-ajuste de hitos · rojo: catálogo · verde: ajustado a OSM · azul: poi` +
  `<small>Perla Oriental: ${inf.ajustados.find((a) => a.id === perla.id)?.metros ?? '—'} m hasta el poi «东方明珠» · datos sintéticos (esquema OpenMapTiles)</small>`;
window.listo = true;
