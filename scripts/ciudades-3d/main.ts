// Banco de pruebas de la ciudad 3D (src/ciudad3d.ts, src/hitos3d.ts) sin red: aquí no se llega a OpenFreeMap, así que se
// genera una ciudad sintética con el MISMO esquema que las teselas de OpenMapTiles (capas building, transportation,
// water, waterway, park, landcover, landuse; campos render_height, render_min_height, hide_3d, class, brunnel) y se
// sirve como teselas vectoriales MVT de verdad (geojson-vt + vt-pbf, por un protocolo propio) hasta z14, sobreampliadas
// después como las reales. El estilo es el del editor (construirEstilo 'atlas' con ciudad3d), solo cambia la URL de la
// fuente de la ciudad.
// La ciudad imita Midtown Manhattan en su sitio real: rejilla girada 29°, avenidas cada 270 m y calles cada 80 m,
// manzanas parceladas con torres (podio + torre como building:part, contorno hide_3d), un río con autopista en la orilla,
// un puente de carretera y uno de tren, un parque con lago y sendas. El Empire State lleva una maqueta escalonada de
// prueba (solo de este banco: comprueba la colocación, la escala y el ocultado de la huella de OSM).
// Vistas: ?vista=dia | noche | cerca | lejos. La captura la hace capturar.mjs.
import '../../src/maplibre-worker';
import 'maplibre-gl/dist/maplibre-gl.css';
import * as maplibregl from 'maplibre-gl';
import * as THREE from 'three';
import {GeoJSONVT} from '@maplibre/geojson-vt';
import {fromGeojsonVt} from '@maplibre/vt-pbf';
import {construirEstilo} from '../../src/estilos';
import {CAMPO_VERTICAL} from '../../src/camara';
import {OPCIONES_DE_ESTILO, OPCIONES_POR_DEFECTO, type OpcionesEstilo} from '../../src/proyecto';
import {FUENTE_CIUDAD, prepararCiudad3d} from '../../src/ciudad3d';
import {fijarHitos, HITOS, registrarMonumentos} from '../../src/hitos3d';
import {fijarArboles} from '../../src/arboles3d';
import {capaEdificios, fijarEdificios3d} from '../../src/ciudad-edificios3d';
import {fijarPresupuestoTrozos} from '../../src/trozos';
import {depurarCamara, depurarPeatones, depurarTrafico, depurarVida, estadoVida, fijarVida} from '../../src/ciudad-vida3d';
import {registrarImagenes} from '../../src/capas';
import {componerMapa} from '../../src/overlay';
import {generarParis} from './paris';
import {fijarAtaques} from '../../src/capa-ataques';
import {fijarBuscadorEdificios} from '../../src/edificios-blanco';
import {COMBATE} from '../../src/dano-ciudad';
import type {ElemAtaque, LonLat} from '../../src/proyecto';

declare global {
  interface Window { listo?: boolean; informe?: unknown; mapa?: maplibregl.Map }
}

const q = new URLSearchParams(location.search);
const ciudadQ = q.get('ciudad') ?? 'nueva-york';
const vista = q.get('vista') ?? (ciudadQ === 'paris' ? 'usuario' : ciudadQ === 'florencia' ? 'florencia' : 'dia');
/** nueva-york (Midtown sintético), paris (Campo de Marte sintético) o florencia (teselas reales de OSM, Protomaps). */
const ciudad = ciudadQ;
const noche = vista === 'noche' || q.get('noche') === '1';
/** Con optica=1 la captura pasa por la óptica del editor (profundidad de campo del atlas, componerMapa). */
const optica = q.get('optica') === '1';
if (noche) document.body.classList.add('noche');

// ── Marco local en metros ───────────────────────────────────────────────────────────
// ?lugar=kiev|telaviv|teheran: la misma ciudad sintética de Midtown trasladada al centro de otra (combate-ciudad: datos
// sintéticos; en el PC del usuario salen las teselas reales de OpenFreeMap). Con él, el aspecto regional cambia.
const LUGARES: Record<string, {centro: [number, number]; aspecto: string; origen: LonLat}> = {
  kiev: {centro: [30.5234, 50.4501], aspecto: 'europa', origen: [31.55, 51.05]},
  telaviv: {centro: [34.7818, 32.0853], aspecto: 'mediterranea', origen: [34.45, 31.5]},
  teheran: {centro: [51.3890, 35.6892], aspecto: 'arido', origen: [50.35, 35.3]},
};
const lugar = LUGARES[q.get('lugar') ?? ''];
const [LON_ESB, LAT_ESB] = lugar ? lugar.centro : HITOS['empire-state'].en;
const KM_LON = 111320 * Math.cos((LAT_ESB * Math.PI) / 180);
const KM_LAT = 110540;
const RUMBO = (29 * Math.PI) / 180; // avenidas de Manhattan
const U = [Math.sin(RUMBO), Math.cos(RUMBO)]; // a lo largo de las avenidas (hacia el norte de la isla)
const V = [Math.sin(RUMBO + Math.PI / 2), Math.cos(RUMBO + Math.PI / 2)]; // a lo largo de las calles (hacia el este)
// El Empire State en el centro de su manzana: u = 40, v = 135 desde el origen de la rejilla.
const O = [LON_ESB - (40 * U[0] + 135 * V[0]) / KM_LON, LAT_ESB - (40 * U[1] + 135 * V[1]) / KM_LAT];
const p = (u: number, v: number): [number, number] =>
  [O[0] + (u * U[0] + v * V[0]) / KM_LON, O[1] + (u * U[1] + v * V[1]) / KM_LAT];
/** Rectángulo en coordenadas de la rejilla, anillo antihorario cerrado. */
const rect = (u0: number, v0: number, u1: number, v1: number) => [[p(u0, v0), p(u0, v1), p(u1, v1), p(u1, v0), p(u0, v0)]];

let semilla = 20251016;
const azar = () => ((semilla = (semilla * 1664525 + 1013904223) >>> 0) / 4294967296);

type F = GeoJSON.Feature;
const capas: Record<string, F[]> = {building: [], transportation: [], water: [], waterway: [], park: [], landcover: [], landuse: []};
let siguienteId = 1000;
const poligono = (capa: string, anillos: number[][][], props: Record<string, unknown>) =>
  capas[capa].push({type: 'Feature', id: siguienteId++, properties: props, geometry: {type: 'Polygon', coordinates: anillos}});
const linea = (capa: string, puntos: [number, number][], props: Record<string, unknown>) =>
  capas[capa].push({type: 'Feature', id: siguienteId++, properties: props, geometry: {type: 'LineString', coordinates: puntos}});

let edificios = 0, torres = 0, ocultosHide3d = 0;
if (ciudad === 'nueva-york') {
  // ── Geografía ───────────────────────────────────────────────────────────────────────
  const U0 = -1500, U1 = 1500;
  const AV = 270, ST = 80;
  const RIO = [-1160, -880]; // orillas del río (v)
  const PARQUE = {u0: 880, u1: 1600, v0: 0, v1: 540};
  const enParque = (u: number, v: number) => u > PARQUE.u0 - 5 && u < PARQUE.u1 && v > PARQUE.v0 - 5 && v < PARQUE.v1 + 5;

  // Agua: el río y un lago en el parque. Cauce (waterway) por el eje.
  poligono('water', rect(U0 - 400, RIO[0], U1 + 400, RIO[1]), {class: 'river'});
  linea('waterway', [p(U0 - 400, (RIO[0] + RIO[1]) / 2), p(U1 + 400, (RIO[0] + RIO[1]) / 2)], {class: 'river'});
  // Parque con su césped, un bosquete y un lago.
  poligono('park', rect(PARQUE.u0, PARQUE.v0, PARQUE.u1, PARQUE.v1), {class: 'park'});
  poligono('landcover', rect(PARQUE.u0, PARQUE.v0, PARQUE.u1, PARQUE.v1), {class: 'grass', subclass: 'park'});
  poligono('landcover', rect(PARQUE.u0 + 420, PARQUE.v0 + 30, PARQUE.u1 - 40, PARQUE.v0 + 230), {class: 'wood', subclass: 'wood'});
  {
    const c = [PARQUE.u0 + 220, PARQUE.v0 + 330];
    const anillo: [number, number][] = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      anillo.push(p(c[0] + Math.cos(a) * 150 * (1 + 0.12 * Math.sin(3 * a)), c[1] + Math.sin(a) * 85));
    }
    poligono('water', [anillo], {class: 'lake'});
  }
  // Usos del suelo: Midtown comercial, el resto residencial; la otra orilla, industrial.
  poligono('landuse', rect(U0, RIO[1], U1, 3 * AV + 40), {class: 'residential'});
  poligono('landuse', rect(-560, -AV, 560, 2 * AV), {class: 'commercial'});
  poligono('landuse', rect(U0, -1700, U1, RIO[0]), {class: 'industrial'});

  // ── Calles ──────────────────────────────────────────────────────────────────────────
  // Avenidas (primary/secondary) a lo largo de u, cortadas por el parque.
  for (let k = -3; k <= 3; k++) {
    const v = k * AV;
    const clase = k % 2 === 0 ? 'primary' : 'secondary';
    if (v > PARQUE.v0 && v < PARQUE.v1) {
      linea('transportation', [p(U0, v), p(PARQUE.u0, v)], {class: clase});
      linea('transportation', [p(PARQUE.u1, v), p(U1, v)], {class: clase});
    } else linea('transportation', [p(U0, v), p(U1, v)], {class: clase});
  }
  // Autopista de la orilla (como la West Side Highway) y avenida de la otra orilla.
  linea('transportation', [p(U0 - 400, RIO[1] + 22), p(U1 + 400, RIO[1] + 22)], {class: 'motorway'});
  linea('transportation', [p(U0 - 400, RIO[0] - 30), p(U1 + 400, RIO[0] - 30)], {class: 'primary'});
  // Calles transversales (minor; una de cada cinco, secondary) de la orilla al este.
  for (let j = Math.ceil(U0 / ST); j * ST <= U1; j++) {
    const u = j * ST;
    const clase = j % 5 === 0 ? 'secondary' : 'minor';
    if (u > PARQUE.u0 && u < PARQUE.u1) {
      linea('transportation', [p(u, RIO[1] + 22), p(u, PARQUE.v0)], {class: clase});
      linea('transportation', [p(u, PARQUE.v1), p(u, 3 * AV + 60)], {class: clase});
    } else linea('transportation', [p(u, RIO[1] + 22), p(u, 3 * AV + 60)], {class: clase});
  }
  // Otra orilla: calles cada 120 m.
  for (let u = U0; u <= U1; u += 120) linea('transportation', [p(u, -1700), p(u, RIO[0] - 30)], {class: 'minor'});
  // Puente de carretera sobre el río (brunnel=bridge, layer=1) y su prolongación a nivel.
  const UP = -320;
  linea('transportation', [p(UP, RIO[1] + 22), p(UP, RIO[0] - 30)], {class: 'primary', brunnel: 'bridge', layer: 1});
  // Tren: a nivel en la otra orilla, puente sobre el río, y en túnel bajo la ciudad (no se pinta).
  const UT = 560;
  linea('transportation', [p(UT, -1700), p(UT, RIO[0] - 30)], {class: 'rail'});
  linea('transportation', [p(UT, RIO[0] - 30), p(UT, RIO[1] + 22)], {class: 'rail', brunnel: 'bridge', layer: 1});
  linea('transportation', [p(UT, RIO[1] + 22), p(UT, 600)], {class: 'rail', brunnel: 'tunnel', layer: -1});
  // Sendas del parque.
  {
    const s: [number, number][] = [];
    for (let i = 0; i <= 30; i++) {
      const t = i / 30;
      s.push(p(PARQUE.u0 + t * (PARQUE.u1 - PARQUE.u0), PARQUE.v0 + 270 + Math.sin(t * 7) * 150));
    }
    linea('transportation', s, {class: 'path', subclass: 'footway'});
    linea('transportation', [p(PARQUE.u0, PARQUE.v0 + 60), p(PARQUE.u1, PARQUE.v1 - 60)], {class: 'path', subclass: 'footway'});
  }

  // ── Edificios ───────────────────────────────────────────────────────────────────────
  // Altura según la distancia a Midtown (torres en el centro, casas de pisos lejos), con algo de azar por parcela.
  const parcela = (u0: number, v0: number, u1: number, v1: number) => {
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
    if (enParque(cu, cv) || cv < RIO[1] + 40) return;
    const d = Math.hypot(cu / 900, (cv - 130) / 700);
    const centro = Math.max(0, 1 - d);
    const r = azar();
    let h = 10 + r * 22 + centro * (30 + azar() * 80);
    const torre = azar() < 0.03 + centro * 0.12;
    if (torre && (u1 - u0) * (v1 - v0) > 700) {
      // Rascacielos como en OSM: contorno con hide_3d (no se extruye) + podio + torre retranqueada (building:part).
      const H = 120 + azar() * (120 + centro * 230);
      const podio = 18 + azar() * 25;
      poligono('building', rect(u0, v0, u1, v1), {render_height: 500, render_min_height: 0, hide_3d: true});
      ocultosHide3d++;
      poligono('building', rect(u0, v0, u1, v1), {render_height: podio, render_min_height: 0});
      const iu = (u1 - u0) * 0.18, iv = (v1 - v0) * 0.18;
      poligono('building', rect(u0 + iu, v0 + iv, u1 - iu, v1 - iv), {render_height: H, render_min_height: podio});
      edificios += 2;
      torres++;
      return;
    }
    if (cv < -AV * 2.5 && azar() < 0.3) h *= 0.5;
    poligono('building', rect(u0, v0, u1, v1), {render_height: Math.round(h * 10) / 10, render_min_height: 0});
    edificios++;
  };
  for (let k = -4; k <= 3; k++) {
    for (let j = Math.floor(U0 / ST); j * ST < U1; j++) {
      const ua = j * ST + 9, ub = (j + 1) * ST - 9;
      const va = Math.max(k * AV + 14, RIO[1] + 46), vb = (k + 1) * AV - 14;
      if (vb - va < 30) continue;
      // Parcelas: dos fondos (dan a cada calle) y frentes de 16–40 m; en las esquinas, una parcela entera.
      let v = va;
      while (v < vb - 8) {
        const ancho = Math.min(vb - v, 16 + azar() * 24);
        const um = (ua + ub) / 2 + (azar() - 0.5) * 8;
        if (ancho > 30 && azar() < 0.35) parcela(ua, v + 0.6, ub, v + ancho - 0.6);
        else {
          parcela(ua, v + 0.6, um - 0.6, v + ancho - 0.6);
          parcela(um + 0.6, v + 0.6, ub, v + ancho - 0.6);
        }
        v += ancho;
      }
    }
  }
  // La otra orilla: naves y bloques bajos.
  for (let u = U0; u < U1; u += 120) {
    for (let v = RIO[0] - 60; v > -1650; v -= 70) {
      if (Math.abs(u + 60 - UT) < 70) continue;
      const h = 6 + azar() * 16;
      poligono('building', rect(u + 14, v - 50, u + 106, v - 8), {render_height: Math.round(h), render_min_height: 0});
      edificios++;
    }
  }

}
if (ciudad === 'paris') {
  // La generación tarda ~30 s: si hay una copia en .tmp/paris.json (esbuild de paris.ts + node), se usa.
  const r = await fetch('/.tmp/paris.json').catch(() => null);
  Object.assign(capas, r?.ok && (r.headers.get('content-type') ?? '').includes('json') ? await r.json() : generarParis());
}
if (ciudad === 'florencia') {
  // node scripts/ciudades-3d/florencia.mjs la deja en .tmp/ (no se sube: 18 MB).
  const r = await fetch('/.tmp/florencia.json');
  if (!r.ok) throw new Error('Falta .tmp/florencia.json: node scripts/ciudades-3d/florencia.mjs');
  Object.assign(capas, (await r.json()).capas);
}
edificios ||= capas.building.length;
// París sintético: cafés, restaurantes y tiendas en la esquina de uno de cada ~18 inmuebles (capa poi de OpenMapTiles), para
// las terrazas y la gente de la acera (src/ciudad-vida3d.ts). Las teselas reales los traen de OSM.
if (ciudad === 'paris' && !capas.poi) {
  capas.poi = [];
  const clases = ['cafe', 'restaurant', 'cafe', 'shop', 'bakery', 'bar', 'shop'];
  capas.building.forEach((f, i) => {
    const r = ((i * 2654435761) >>> 0) / 4294967296;
    if (r > 0.055 || f.geometry.type !== 'Polygon') return;
    const [lon, lat] = (f.geometry as GeoJSON.Polygon).coordinates[0][0];
    capas.poi.push({type: 'Feature', id: 900000 + i, properties: {class: clases[Math.floor(r * 1000) % clases.length]},
      geometry: {type: 'Point', coordinates: [lon, lat]}});
  });
}

// ── Teselas MVT (esquema OpenMapTiles) ──────────────────────────────────────────────
const indices = Object.fromEntries(Object.entries(capas).map(([k, fs]) =>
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

// ── Maqueta de prueba del Empire State (solo este banco) ────────────────────────────
// Volúmenes escalonados con las medidas reales aproximadas (Wikipedia): parcela 129 × 57 m, podio de 5 plantas,
// retranqueos a la planta 30, torre hasta la azotea (381 m) y mástil hasta 443 m. Eje +y a lo largo de la Quinta Avenida.
registrarMonumentos({
  'empire-state': () => {
    const g = new THREE.Group();
    const piedra = new THREE.MeshStandardMaterial({color: '#D8CDBA', roughness: 0.85});
    const caja = (x: number, y: number, z0: number, z1: number, m: THREE.Material = piedra) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(x, y, z1 - z0), m);
      b.position.z = (z0 + z1) / 2;
      g.add(b);
    };
    caja(57, 129, 0, 25);
    caja(50, 100, 25, 90);
    caja(42, 60, 90, 260);
    caja(34, 44, 260, 320);
    caja(26, 30, 320, 350);
    caja(16, 18, 350, 381);
    const metal = new THREE.MeshStandardMaterial({color: '#B9B4AA', roughness: 0.4, metalness: 0.6});
    const mastil = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 5, 62, 12), metal);
    mastil.rotation.x = Math.PI / 2;
    mastil.position.z = 381 + 31;
    g.add(mastil);
    g.userData.metros = 129;
    return g;
  },
});

// ── Mapa ────────────────────────────────────────────────────────────────────────────
const camaras: Record<string, {center: [number, number]; zoom: number; pitch: number; bearing: number}> = {
  dia: {center: p(380, -420), zoom: 15.05, pitch: 60, bearing: 82},
  noche: {center: p(380, -420), zoom: 15.05, pitch: 60, bearing: 82},
  cerca: {center: p(-300, -1000), zoom: 16.4, pitch: 58, bearing: 70},
  lejos: {center: p(200, -200), zoom: 13.45, pitch: 50, bearing: 60},
  // El encuadre de la captura del usuario (2,294, 48,858, z15, rumbo −20°, 60°).
  usuario: {center: [2.294, 48.858], zoom: 15, pitch: 60, bearing: -20},
  paris: {center: [2.2955, 48.8566], zoom: 16.2, pitch: 62, bearing: -38},
  'paris-alto': {center: [2.2985, 48.8545], zoom: 14.2, pitch: 55, bearing: -25},
  'paris-calle': {center: [2.2985, 48.8590], zoom: 17.2, pitch: 64, bearing: 15},
  // Primer plano del mismo encuadre del usuario (z16,5) y una calle haussmanniana de cerca.
  'paris-cerca': {center: [2.2985, 48.8590], zoom: 16.5, pitch: 60, bearing: -20},
  'paris-manzanas': {center: [2.3005, 48.8575], zoom: 17.4, pitch: 65, bearing: 40},
  'nueva-york-cerca': {center: [-73.9880, 40.7470], zoom: 16.6, pitch: 62, bearing: 60},
  // Florencia: el Duomo, el Arno y el Ponte Vecchio con el mismo zoom, rumbo e inclinación.
  florencia: {center: [11.2545, 43.7705], zoom: 15, pitch: 60, bearing: -20},
  'florencia-cerca': {center: [11.2540, 43.7695], zoom: 16.5, pitch: 62, bearing: 20},
  // Vida de calle (src/ciudad-vida3d.ts): un cruce y el Sena de cerca, y el Arno en el Ponte Vecchio.
  'vida-cerca': {center: [2.2912, 48.8562], zoom: 16.5, pitch: 60, bearing: 35},
  'vida-florencia': {center: [11.2530, 43.7683], zoom: 16.5, pitch: 60, bearing: -30},
  'vida-calle': {center: [2.2905, 48.8545], zoom: 17.8, pitch: 62, bearing: 35},
  // Pulido (ciudad-pulido): el Ponte Vecchio de lado desde el Arno, el Ponte alle Grazie y la Carraia, y Florencia con
  // relieve 3D (?terreno=1: Oltrarno y San Miniato al fondo).
  'puente': {center: [11.2518, 43.7681], zoom: 17.6, pitch: 66, bearing: 104},
  'puentes': {center: [11.2500, 43.7690], zoom: 16.4, pitch: 62, bearing: 112},
  'cruce': {center: [11.2609, 43.7842], zoom: 18.0, pitch: 58, bearing: 30},
  'terreno': {center: [11.2600, 43.7660], zoom: 16.0, pitch: 70, bearing: 160},
  'tejados': {center: [11.2560, 43.7700], zoom: 17.6, pitch: 55, bearing: -20},
};
const vistaPorDefecto = ciudad === 'paris' ? 'usuario' : ciudad === 'florencia' ? 'florencia' : 'dia';
// Aspecto (paleta regional) como lo pondría el catálogo: París, Florencia mediterránea, Nueva York norteamericana.
const ASPECTO_BANCO: Record<string, string> = {paris: 'paris', florencia: 'mediterranea', 'nueva-york': 'norteamerica'};
const opciones: OpcionesEstilo = {...OPCIONES_POR_DEFECTO, ...OPCIONES_DE_ESTILO.atlas, ciudad3d: true, ciudadNoche: noche,
  ciudadAspecto: q.get('aspecto') ?? lugar?.aspecto ?? ASPECTO_BANCO[ciudad], ...(q.get('arboles') === '0' ? {arboles3d: false} : {}),
  // Sol: ?hora=16 (hora solar) o ?dorada=1 (hora dorada).
  ...(q.get('hora') ? {ciudadHora: Number(q.get('hora'))} : {}), ...(q.get('dorada') === '1' ? {ciudadHoraDorada: true} : {}),
  ...(q.get('vida') === '0' ? {vida3d: false} : {}),
  // Relieve 3D (?terreno=1&exageracion=1.5): DEM Terrarium de .tmp/dem (node .tmp/bajar-dem.mjs, sin red en el banco).
  ...(q.get('terreno') === '1' ? {terreno3d: true, exageracion: Number(q.get('exageracion') ?? 1.5)} : {})};
const estilo = await construirEstilo('atlas', opciones);
estilo.sources[FUENTE_CIUDAD] = {type: 'vector', tiles: ['sintetico://{z}/{x}/{y}'], minzoom: 0, maxzoom: 14,
  attribution: '© OpenStreetMap contributors (datos sintéticos de prueba)'};
// ?ciudad=osm&lugar=kiev|telaviv|teheran: las teselas REALES de OpenFreeMap que bajó scripts/ciudades-3d/bajar-osm.mjs a
// .tmp/osm/<lugar> (las mismas del editor). Una tesela que no se bajó sale vacía en vez de dar error.
if (ciudad === 'osm') {
  maplibregl.addProtocol('osmlocal', async (params) => {
    const r = await fetch(params.url.replace('osmlocal://', '/.tmp/osm/'));
    const tipo = r.headers.get('content-type') ?? '';
    return {data: r.ok && !tipo.includes('html') ? await r.arrayBuffer() : new ArrayBuffer(0)};
  });
  // El ajuste del impacto al edificio lee estas mismas teselas z14 por su cuenta (src/edificios-blanco.ts).
  fijarBuscadorEdificios((u) => fetch(u.replace('osmlocal://', '/.tmp/osm/')));
  estilo.sources[FUENTE_CIUDAD] = {type: 'vector', tiles: [`osmlocal://${q.get('lugar') ?? 'kiev'}/{z}/{x}/{y}.pbf`], minzoom: 0,
    maxzoom: 14, attribution: '© OpenStreetMap contributors · OpenFreeMap'};
}
// El relieve, de la copia local (.tmp/dem) si la hay: aquí no hay red.
for (const f of Object.values(estilo.sources)) {
  const t = (f as {tiles?: string[]}).tiles;
  if (t?.[0]?.includes('elevation-tiles')) (f as {tiles: string[]}).tiles = [location.origin + '/.tmp/dem/{z}/{x}/{y}.png'];
}
// Combate (?combate=impacto|balistico|crucero|interceptado|cupula|patriot, ?t=segundo): un ataque de combate urbano sobre el
// blanco (el centro del encuadre), con el origen en la dirección del lugar. ?viento=grados ?radio=m ?cantidad=n.
// ?escala=pais: el mismo ataque a escala de país (ciudad = false: vuelo e impacto en km, sin ajuste a edificios).
const combate = q.get('combate');
// Con teselas reales el blanco es el centro del lugar (o ?blanco=lon,lat): el ajuste lo lleva a la fachada real más cercana.
const blanco: [number, number] = ciudad === 'osm'
  ? (q.get('blanco')?.split(',').map(Number) as [number, number] | undefined) ?? lugar?.centro ?? [30.5234, 50.4501] : p(380, -420);
const ataque = combate ? {
  id: 'combate', tipo: 'ataque', nombre: 'Combate', oculto: false, desde: Number(q.get('desde') ?? 0), hasta: null, fundido: 0,
  modo: combate === 'patriot' ? 'cupula' : combate, sistema: combate === 'patriot' ? 'patriot' : 'cupula',
  origen: lugar?.origen ?? [LON_ESB + 0.4, LAT_ESB + 0.3], destino: blanco, color: '#C74227', duracion: Number(q.get('duracion') ?? 8),
  tamano: Number(q.get('tamano') ?? 1), ciudad: q.get('escala') !== 'pais', ...(q.get('radio') ? {radio: Number(q.get('radio'))} : {}),
  ...(q.get('viento') ? {viento: Number(q.get('viento'))} : {}), ...(q.get('cantidad') ? {cantidad: Number(q.get('cantidad'))} : {}),
} as unknown as ElemAtaque : null;
const camaraCombate = {center: blanco, zoom: Number(q.get('zoom') ?? 16.3), pitch: Number(q.get('pitch') ?? 62),
  bearing: Number(q.get('bearing') ?? 60)};
const map = new maplibregl.Map({
  container: 'mapa', style: estilo, ...camaras[vista] ?? camaras[vistaPorDefecto], ...(combate ? camaraCombate : {}), attributionControl: false, maxPitch: 80,
  canvasContextAttributes: {antialias: true, preserveDrawingBuffer: true},
});
map.setVerticalFieldOfView(CAMPO_VERTICAL);
window.mapa = map; // para depurar desde la consola
(window as unknown as {informeEdificios: () => unknown}).informeEdificios = () => capaEdificios(map)?.informe;
(window as unknown as {capaEdificios: () => unknown}).capaEdificios = () => capaEdificios(map);
(window as unknown as {depurarCamara: () => unknown}).depurarCamara = () => depurarCamara(map);
registrarImagenes(map); // las del editor (punto de ciudad…): comprueba que conviven con las fachadas de noche
prepararCiudad3d(map);
/** Tiempo del vídeo (s) para la vida de la ciudad: ?t=12.5 (por defecto 0). */
const tiempo = Number(q.get('t') ?? 0);
const ponerCombate = (t: number) => {
  if (ataque) fijarAtaques(map, [{e: ataque, op: 1}], t);
};
map.on('styledata', () => {
  ponerCombate(tiempo);
  fijarEdificios3d(map);
  fijarArboles(map);
  fijarVida(map, tiempo);
  fijarHitos(map);
});
map.on('error', (e) => console.warn('[banco]', e.error?.message ?? e));

const rotulo = document.getElementById('rotulo')!;
const NOMBRES: Record<string, string> = {
  'nueva-york': 'Datos sintéticos con el esquema OpenMapTiles (Midtown imitado)',
  paris: 'Datos sintéticos con el esquema OpenMapTiles (Campo de Marte y Sena en su sitio)',
  florencia: 'Teselas reales de OpenStreetMap (ejemplo de PMTiles de Florencia, pasado al esquema OpenMapTiles)',
  osm: 'Teselas reales de OpenFreeMap (copia local de scripts/ciudades-3d/bajar-osm.mjs)',
};
rotulo.innerHTML = `Ciudad 3D · ${ciudad} · ${noche ? 'noche' : 'día'} · z${map.getZoom().toFixed(1)}` +
  `<small>${NOMBRES[ciudad] ?? ''} · © OpenStreetMap contributors · OpenMapTiles</small>`;
if (q.get('rotulo') === '0') rotulo.hidden = true;

/** Óptica del editor (componerMapa: la profundidad de campo del atlas) sobre la captura, en un lienzo encima del mapa. */
const ponerOptica = () => {
  const c = document.createElement('canvas');
  const fuente = map.getCanvas();
  c.width = fuente.width;
  c.height = fuente.height;
  Object.assign(c.style, {position: 'absolute', inset: '0', width: '100%', height: '100%', zIndex: '1'});
  componerMapa(c.getContext('2d')!, fuente, c.width, c.height, opciones, 'atlas',
    {zoom: map.getZoom(), inclinacion: map.getPitch(), ciudad3d: true});
  document.body.append(c);
};

// Plantación de la vida de calle: de una vez, como en el vídeo (con SwiftShader cada fotograma tarda segundos); ?trozos=16
// la reparte en trozos de 16 ms como en el editor (src/trozos.ts), para comprobar que sale lo mismo.
fijarPresupuestoTrozos(Number(q.get('trozos') ?? Infinity));
map.once('idle', () => {
  ponerCombate(tiempo);
  fijarEdificios3d(map);
  fijarArboles(map);
  fijarVida(map, tiempo);
  fijarHitos(map);
  map.triggerRepaint();
  map.once('idle', () => {
    const capasCiudad = map.getStyle().layers.filter((l) => l.id.startsWith('ee-ciudad-')).map((l) => l.id);
    window.informe = {
      // Dónde cayó cada impacto (el edificio elegido no debe depender del encuadre: src/edificios-blanco.ts).
      golpes: COMBATE.golpes.map((g) => ({id: g.id, lng: +g.lng.toFixed(6), lat: +g.lat.toFixed(6), alto: +g.alto.toFixed(1)})),
      edificios, torres, ocultosHide3d, capas: capasCiudad.length, hitos: map.getLayer('ee-hitos') ? 'sí' : 'no',
      // Edificios de OSM dentro de la huella del Empire State (deben ser 0: los oculta el filtro 'distance').
      bajoHito: map.querySourceFeatures(FUENTE_CIUDAD, {sourceLayer: 'building'}).filter((f) => {
        const g = f.geometry as GeoJSON.Polygon;
        const [lon, lat] = g.coordinates[0][0];
        return Math.hypot((lon - LON_ESB) * KM_LON, (lat - LAT_ESB) * KM_LAT) < 50;
      }).length,
      visiblesBajoHito: map.queryRenderedFeatures({layers: ['ee-ciudad-edificios']}).filter((f) => {
        const g = f.geometry as GeoJSON.Polygon;
        const [lon, lat] = g.type === 'Polygon' ? g.coordinates[0][0] : [0, 0];
        return Math.hypot((lon - LON_ESB) * KM_LON, (lat - LAT_ESB) * KM_LAT) < 50;
      }).length,
      hide3dVisibles: map.queryRenderedFeatures({layers: ['ee-ciudad-edificios']}).filter((f) => f.properties.hide_3d).length,
      // Edificios Three.js (src/ciudad-edificios3d.ts): teselas, edificios, triángulos y tiempos del último fotograma.
      edificios3d: capaEdificios(map)?.informe,
      vida: {...estadoVida},
      teselasVida: q.get('depurar') ? depurarVida(map) : undefined,
      // Continuidad del tráfico: coches que saltan entre dos instantes seguidos (deben ser 0), fundidos y solapes.
      trafico: [0.05, 0.1].map((dt) => depurarTrafico(map, tiempo, dt)),
      peatonesEnAgua: depurarPeatones(map),
    };
    if (optica) ponerOptica();
    // Para los GIF: cambia el segundo del combate y espera a que el mapa pinte (window.avanzar(t) → promesa).
    (window as unknown as {avanzar: (t: number) => Promise<void>}).avanzar = (t) => new Promise((ok) => {
      ponerCombate(t);
      map.once('render', () => requestAnimationFrame(() => ok()));
      map.triggerRepaint();
    });
    (window as unknown as {combate: unknown}).combate = () => ({golpes: COMBATE.golpes, t: COMBATE.t, noche: COMBATE.noche});
    window.listo = true;
  });
});
