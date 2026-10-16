// Banco de pruebas del plano de ciudad (src/ciudad2d.ts) y del catálogo (src/ciudades.ts). Construye el estilo con
// construirEstilo, igual que el editor y el render, y pone la cámara de ?vista. Las teselas de OpenFreeMap las sirve
// capturar.mjs (Playwright) con datos SINTÉTICOS del esquema OpenMapTiles (teselas-sinteticas.mjs).
//   ?estilo=atlas|documental|noche|…  ?vista=lon,lat,zoom,rumbo,inclinacion  ?mundo=1 (las 100 ciudades)  ?ciudad=0
//   ?c3d=1 (enciende también la ciudad 3D de src/ciudad3d.ts: comprueba que las dos conviven)
import * as maplibregl from 'maplibre-gl';
import type {StyleSpecification} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '../../src/maplibre-worker';
import {CAMPO_VERTICAL} from '../../src/camara';
import {construirEstilo, FUENTE_MEDIA, FUENTE_TIMES_CURSIVA} from '../../src/estilos';
import {OPCIONES_DE_ESTILO, OPCIONES_POR_DEFECTO, type EstiloId} from '../../src/proyecto';
import {cargarCiudades, textoPoblacion} from '../../src/ciudades';
import {ATRIBUCION_CIUDAD, PREFIJO_PLANO} from '../../src/ciudad2d';
import {PREFIJO_CIUDAD as PREFIJO_3D, prepararCiudad3d} from '../../src/ciudad3d';

declare global {
  interface Window {
    listo: boolean;
    informe: unknown;
  }
}

const q = new URLSearchParams(location.search);
const estiloId = (q.get('estilo') ?? 'atlas') as EstiloId;
const mundo = q.get('mundo') === '1';
const [lon, lat, zoom, rumbo, inclinacion] = (q.get('vista') ?? '2.34,48.858,12.5,-20,55').split(',').map(Number);
const opciones = {...OPCIONES_POR_DEFECTO, ...(OPCIONES_DE_ESTILO[estiloId] ?? {}), ciudad: q.get('ciudad') !== '0', relieve: q.get('relieve') === '1',
  ciudad3d: q.get('c3d') === '1'};

const estilo: StyleSpecification = await construirEstilo(estiloId, opciones, null, 1);
estilo.transition = {duration: 0, delay: 0};
const map = new maplibregl.Map({
  container: 'mapa', style: estilo, center: mundo ? [15, 22] : [lon, lat], zoom: mundo ? 1.25 : zoom, bearing: mundo ? 0 : rumbo,
  pitch: mundo ? 0 : inclinacion, maxPitch: 80, attributionControl: false, fadeDuration: 0, pixelRatio: 1,
  canvasContextAttributes: {preserveDrawingBuffer: true, antialias: true},
});
map.setVerticalFieldOfView(CAMPO_VERTICAL);
prepararCiudad3d(map);
const errores: string[] = [];
map.on('error', (e) => errores.push(String(e.error?.message ?? e)));

const ciudades = await cargarCiudades('/data/ciudades.json');
await new Promise<void>((ok) => map.once('load', () => ok()));

if (mundo) {
  // Las 100 ciudades del catálogo con el punto y el nombre en la letra del atlas.
  map.addSource('cat', {type: 'geojson', data: {type: 'FeatureCollection', features: ciudades.map((c) => ({type: 'Feature',
    properties: {nombre: c.nombre, pob: c.poblacion?.valor ?? 0}, geometry: {type: 'Point', coordinates: c.centro}}))}});
  map.addLayer({id: 'cat-punto', type: 'circle', source: 'cat', paint: {'circle-color': '#B0322A', 'circle-stroke-color': '#FFF8EC',
    'circle-stroke-width': 1.2, 'circle-radius': ['interpolate', ['linear'], ['get', 'pob'], 1e6, 2.6, 2e7, 5.5]}});
  map.addLayer({id: 'cat-nombre', type: 'symbol', source: 'cat', layout: {'text-field': ['get', 'nombre'], 'text-font': FUENTE_TIMES_CURSIVA,
    'text-size': 10.5, 'text-offset': [0, 0.75], 'text-anchor': 'top', 'text-padding': 1, 'symbol-sort-key': ['-', 0, ['get', 'pob']]},
  paint: {'text-color': '#2F2925', 'text-halo-color': '#FFF8EC', 'text-halo-width': 1.2}});
} else {
  // Hitos del catálogo de la ciudad más cercana: anillo rojo en su [lon, lat] exacto.
  const c = [...ciudades].sort((a, b) => Math.hypot(a.centro[0] - lon, a.centro[1] - lat) - Math.hypot(b.centro[0] - lon, b.centro[1] - lat))[0];
  map.addSource('hitos', {type: 'geojson', data: {type: 'FeatureCollection', features: c.hitos.map((h) => ({type: 'Feature',
    properties: {nombre: h.nombre}, geometry: {type: 'Point', coordinates: h.en}}))}});
  map.addLayer({id: 'hitos', type: 'circle', source: 'hitos', paint: {'circle-radius': 6, 'circle-color': 'rgba(0,0,0,0)',
    'circle-stroke-color': '#C2372B', 'circle-stroke-width': 2.2, 'circle-pitch-alignment': 'map'}});
  map.addLayer({id: 'hitos-n', type: 'symbol', source: 'hitos', layout: {'text-field': ['get', 'nombre'], 'text-font': FUENTE_MEDIA,
    'text-size': 12, 'text-anchor': 'bottom', 'text-offset': [0, -0.9]}, paint: {'text-color': '#8E2119', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.4}});
  window.informe = {ciudad: c.nombre, poblacion: textoPoblacion(c.poblacion)};
}
await new Promise<void>((ok) => {
  const fin = () => (map.loaded() && map.areTilesLoaded() ? ok() : map.once('idle', fin));
  map.once('idle', fin);
});
document.getElementById('nota')!.textContent = mundo
  ? `Catálogo: ${ciudades.length} ciudades · ${ciudades.reduce((s, c) => s + c.hitos.length, 0)} hitos · estilo ${estiloId}`
  : `${estiloId} · z${zoom} · DATOS SINTÉTICOS con el esquema OpenMapTiles · ${ATRIBUCION_CIUDAD}`;
const capas = map.getStyle().layers.map((l) => l.id);
const visibles = (id: string) => map.queryRenderedFeatures({layers: capas.filter((x) => x.startsWith(id))}).length;
const pos = (pre: string) => capas.findIndex((x) => x.startsWith(pre));
window.informe = {...(window.informe as object ?? {}), errores, capasPlano: capas.filter((x) => x.startsWith(PREFIJO_PLANO)).length,
  capas3d: capas.filter((x) => x.startsWith(PREFIJO_3D)).length,
  // Con las dos: el trazado 2D debe ir antes (debajo) de la primera capa 3D y los rótulos 2D después de la última.
  orden: {primeraCalle2d: pos('plano-calle'), primera3d: pos(PREFIJO_3D), ultima3d: capas.findLastIndex((x) => x.startsWith(PREFIJO_3D)),
    primerRotulo2d: pos('plano-rotulo')},
  rasgos: Object.fromEntries(['plano-calle', 'plano-borde', 'plano-puente', 'plano-tren', 'plano-edificios', 'plano-agua', 'plano-parques',
    'plano-rotulo', 'plano-poi', 'plano-tunel', 'ee-ciudad-edificios', 'ee-ciudad-calles'].map((k) => [k, visibles(k)]))};
window.listo = true;
