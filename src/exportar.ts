import {porCola, registrarColaMapLibre} from './cola-red';
import {colorAguaListo} from './agua-viva';
import {coberturasEnMapa, coberturasFinasListas, rejillaCoberturasLista} from './coberturas';
import './filtrado';
import {ampliarPlanoLejano} from './plano-lejano';
import './maplibre-worker';
import {pintarSiempreEnMovimiento} from './movimiento';
import * as maplibregl from 'maplibre-gl';
// El codificador de vídeo (mediabunny, ~1,5 MB sin comprimir) solo se carga al exportar: el editor arranca sin él.
import type {BufferTarget, Mp4OutputFormat, WebMOutputFormat} from 'mediabunny';
import {anchoReferencia, CAMPO_VERTICAL, cortesDe, desfaseZoom, limitarInclinacion, paddingOptico, planoEn, planosDe, ponerVista, type Vista, vistaEn, zoomSuelo} from './camara';
import {precargarModelos} from './modelos3d';
import {costaEnEstilo} from './costa-viva';
import {aplicarElementos, precargarGeometrias, precargarImagenes, registrarImagenes, registroBajoPanel, registroTapadas} from './capas';
import {precargarTematicas} from './tematicas';
import {precargarCapaHistorica} from './capa-historica';
import {epocasListas, precargarEpocas} from './epocas';
import {precargarPersonajes} from './personajes-catalogo';
import {opacidadEspacio, precargarEspacio} from './espacio/escena';
import {construirEstilo, escalaPuntos, fijarDetalleRelieve, paletaDe} from './estilos';
import {prepararCiudad3d} from './ciudad3d';
import {congelarAjustes, prepararAjustesRender} from './hitos-ajuste';
import {precargarAccesosProyecto} from './accesos-osm';
import {cargarOrbitaAcople, conOrbita} from './overlay';
import {orbitaTapaMapa, subidaMapaEn} from './orbita-tramo';
import {precargarPaisesHiperreal} from './rotulos-hiperreal';
import {avisoTexturaHiperreal, teselasHiperrealQueFaltan} from './hiperreal-fuente';
import {cargarFuentes, componerMapa, fijarZonaSegura, pintarOverlay} from './overlay';
import {planExportacion} from './formatos';
import {esReflejo, medirReflejo} from './reflejo';
import {opcionesDeEstilo, type Proyecto} from './proyecto';
import {asegurarCaptura} from './captura-siempre';
import {anotar, medir, medirAsync, perfilActivo, sincronizar} from './perfil';
import {fijarPresupuestoTrozos} from './trozos';
import {pasosIntermedios, placasPisanTexto} from './reel';
import {acumulacionAntigua, acumulador, OBTURADOR_ACTIVO, exposicion, instantesObturador, JITTER_3D, jitterConCentro, mayorDesplazamiento, planObturador, proyectarMercator, type ContextoMovimiento} from './obturador';
import {tramoEspacial} from './orbita-tramo';

export type Progreso = (hecho: number, total: number, fase: string) => void;

/**
 * Motor de render determinista: un mapa oculto del mismo tamaño CSS que el encuadre
 * del editor (así etiquetas y zoom coinciden con lo que ves), con pixelRatio
 * escalado hasta la resolución de salida. Para cada fotograma: coloca la cámara,
 * actualiza capas, espera a que no falte ninguna tesela y compone el overlay.
 */
/**
 * Vacía los GeoJSON del mapa base (países, océano, batimetría, terrazas, lagos…; fuentes `ne-*`) cuando el fotograma no
 * deja ver el mapa. MapLibre los parsea e indexa en su worker aunque estén tapados: ~1,6 GB de los ~2,1 GB del proceso
 * de la página en un fotograma del globo, y como capturarPNG crea un mapa por foto, dos páginas de prueba a la vez
 * llegaban al tope de memoria y el sistema mataba una («Target crashed» en scripts/prueba-espacio-atmosfera.mjs, 10-11).
 * Con los datos vacíos la página se queda en ~0,5 GB y el fotograma sale idéntico (el mapa no se ve).
 */
const vaciarMapaBase = (estilo: maplibregl.StyleSpecification) => {
  for (const [id, f] of Object.entries(estilo.sources)) {
    if (f.type === 'geojson' && id.startsWith('ne-')) estilo.sources[id] = {...f, data: {type: 'FeatureCollection', features: []}};
  }
};

/** ¿Dibuja una tarjeta gráfica de verdad (no SwiftShader ni llvmpipe, que son la CPU)? */
const conGpu = () => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !/swiftshader|llvmpipe|software|basic render/i.test(r);
  } catch {
    return false;
  }
};

/** Relieve nítido: teselas de 128 px (dos datos de elevación por px CSS en su nivel), igual en el editor y en el vídeo. */
const TESELA_RELIEVE = 128;

import {rangoZoom, tramosDePlanos} from './planos-zoom';
export {planosAmplios} from './planos-zoom';

/**
 * Nivel de detalle fijo. Relieve, costas y terrazas del mar son teselas: al cruzar la cámara un zoom entero cambian
 * de nivel (otra imagen, otra simplificación de la costa) y esos cambios a mitad de plano se ven como un hervor.
 * Se limita el nivel máximo de esas fuentes: desde ahí solo se escalan y no cambian de dibujo. Medido con la
 * RTX 4050 del usuario: esas tres capas eran el 50 % del hervor.
 *
 * El relieve nítido se fija POR PLANO (tramo entre cortes): con tres escalas de plano en la misma pieza, un nivel
 * único para todo el vídeo daba 1–2 datos por px CSS en el plano más abierto y 0,33 (borroso) en el más cerrado.
 * Cada nivel distinto lleva su propia copia de la fuente `dem-detalle` y de sus capas, y en cada fotograma solo se
 * ve la del plano en curso: el cambio cae en el corte, que lo oculta, y esperarListo espera a sus teselas.
 * Devuelve, para cada plano, la fuente de relieve que le toca y las capas de cada fuente.
 */
/**
 * Fuentes de imagen (el suelo real de las batallas, src/estilos.ts): MapLibre marca su tesela «cargada» al subir la
 * textura, dentro de painter.render. Como aquí no se dibuja hasta que todo está cargado, nunca se subía y el mapa no
 * llegaba a 'load' (180 s y error). Se suben antes de mirar si está listo.
 */
const prepararImagenes = (map: maplibregl.Map) => {
  const st = (map as unknown as {style?: {tileManagers?: Record<string, {getSource(): unknown}>; sourceCaches?: Record<string, {getSource(): unknown}>}}).style;
  for (const tm of Object.values(st?.tileManagers ?? st?.sourceCaches ?? {})) {
    const src = tm.getSource() as {type?: string; loaded?: () => boolean; prepare?: () => void};
    if (src.type === 'image' && src.loaded?.()) src.prepare?.();
  }
};

const fijarNivelDeDetalle = (estilo: maplibregl.StyleSpecification, p: Proyecto, anchoCss: number, vistaFija: Vista | null) => {
  const fuentes = estilo.sources as Record<string, {type: string; maxzoom?: number; tileSize?: number}>;
  const det = fuentes['dem-detalle'];
  if (det) det.tileSize = TESELA_RELIEVE; // no 64 ni ×supermuestreo: más niveles = más grano que la referencia
  const desfase = desfaseZoom((anchoCss * p.alto) / p.ancho);
  const cortes = planosDe(p.camara).slice(1).map((pl) => pl[0].t);
  const tramos = tramosDePlanos(p);
  // Sin tomas, la vista fija del editor (una foto): sin esto no había tope y salían teselas z9 a zoom 5,7.
  const rangos: [number, number][] = tramos.length
    ? tramos.map(([a, b]) => rangoZoom(p, a, b, anchoCss))
    : vistaFija ? [[vistaFija.zoom, vistaFija.zoom]] : [];
  if (!rangos.length) return null; // sin cámara ni vista: el mapa decide
  const zMin = Math.min(...rangos.map((r) => r[0])) + desfase;
  const zMax = Math.max(...rangos.map((r) => r[1])) + desfase;
  const limite = (atras: number, tope: number) => Math.max(0, Math.min(tope, Math.max(Math.floor(zMin), Math.floor(zMax) - atras)));
  if (fuentes['relieve-fijo']) fuentes['relieve-fijo'].maxzoom = limite(2, 7);
  // Con la cámara de seguimiento el mar también: a 70 km de altura el agua se ve de lejos, con cientos de teselas
  // pequeñas del nivel del vehículo, y se veían las juntas de sus rellenos (una cuadrícula sobre el océano).
  const seguidas = p.camara.some((k) => k.seguir);
  for (const id of ['ne-paises', 'ne-batimetria', 'ne-fronteras', ...(seguidas ? ['ne-oceano', 'ne-terrazas', 'ne-lagos'] : [])]) {
    if (fuentes[id]) fuentes[id].maxzoom = limite(3, 14);
  }
  if (!det) return null;
  // MapLibre pide teselas de zoom ≈ zoom + log2(512 / tamaño): con 128 px, dos niveles más que el mapa. El tope
  // floor(zMin) + 2 da 1–2 datos por px CSS en el zoom más abierto del plano (y si el plano abarca más de dos niveles,
  // se queda a dos por debajo del más cerrado).
  const extra = Math.log2(512 / TESELA_RELIEVE);
  const nivel = ([a, b]: [number, number]) =>
    Math.max(0, Math.min(12, Math.max(Math.floor(a + desfase), Math.floor(b + desfase) - 2) + extra));
  const niveles = rangos.map(nivel);
  det.maxzoom = niveles[0];
  const capasDe: Record<string, string[]> = {'dem-detalle': []};
  const fuenteDe = new Map<number, string>([[niveles[0], 'dem-detalle']]);
  for (const z of niveles) {
    if (!fuenteDe.has(z)) {
      const id = `dem-detalle-z${z}`;
      fuentes[id] = {...det, maxzoom: z};
      fuenteDe.set(z, id);
      capasDe[id] = [];
    }
  }
  const capas: maplibregl.LayerSpecification[] = [];
  for (const capa of estilo.layers) {
    capas.push(capa);
    // Una capa que el estilo ya trae oculta se queda así (no se copia ni se enciende al cambiar de plano).
    if (!('source' in capa) || capa.source !== 'dem-detalle' || capa.layout?.visibility === 'none') continue;
    capasDe['dem-detalle'].push(capa.id);
    for (const [z, id] of fuenteDe) {
      if (id === 'dem-detalle') continue;
      const copia = {...capa, id: `${capa.id}~z${z}`, source: id, layout: {...(capa.layout ?? {}), visibility: 'none'}} as maplibregl.LayerSpecification;
      capas.push(copia);
      capasDe[id].push(copia.id);
    }
  }
  estilo.layers = capas;
  return {fuentePorPlano: niveles.map((z) => fuenteDe.get(z)!), capasDe, cortes};
};

/**
 * Cuántos datos pinta el mapa en una caja (fracciones 0–1 del cuadro): rótulos, burbujas y símbolos pesan 3; áreas y
 * líneas temáticas, 1. Sirve para poner la leyenda donde no tape nada.
 */
/**
 * Estado de las fuentes por teselas del último mapa del render (pruebas: scripts/prueba-costa-carga.mjs). Por fuente: si
 * está cargada su descripción, pausada, en uso, cuántas teselas quiere el encuadre y en qué estado están.
 */
let ultimoEstado: Record<string, unknown> = {};
/** Lo que duró la última espera de «mapa listo» y si se agotó (pruebas). */
let ultimaEspera = {ms: 0, agotada: false};
/** Esperas de cada fotograma desde el último mapa creado: [t, ms, agotada]. */
let esperas: [number, number, boolean, Record<string, unknown>?][] = [];
export const estadoFuentes = () => ({...ultimoEstado, esperas});
const medirFuentes = (mapa: maplibregl.Map) => {
  const m = mapa as unknown as {style?: {tileManagers?: Record<string, GestorDiag>}} | null;
  const out: Record<string, unknown> = {};
  for (const [id, g] of Object.entries(m?.style?.tileManagers ?? {})) {
    const teselas = g._inViewTiles?.getAllIds?.().map((k: string) => g._inViewTiles!.getTileById(k)) ?? [];
    const estados: Record<string, number> = {};
    for (const t of teselas) estados[t?.state ?? '?'] = (estados[t?.state ?? '?'] ?? 0) + 1;
    out[id] = {cargada: g._sourceLoaded, pausada: g._paused, usada: g.used, visibles: g.getVisibleCoordinates?.().length ?? null, estados,
      tipo: g._source?.type, min: g._source?.minzoom, max: g._source?.maxzoom};
  }
  return out;
};
type GestorDiag = {_sourceLoaded?: boolean; _paused?: boolean; used?: boolean; getVisibleCoordinates?: () => unknown[];
  _inViewTiles?: {getAllIds?: () => string[]; getTileById: (k: string) => {state?: string} | undefined};
  _source?: {type?: string; minzoom?: number; maxzoom?: number}};

/**
 * Nivel de las teselas de la cobertura con la cámara de seguimiento (13-11, render del PC del reel Necoclí → ISS): la
 * cámara mira a un punto EN EL AIRE (el propulsor a 8 km) con el zoom del vehículo, y MapLibre elegía las teselas del
 * suelo como si estuviera a esa distancia: a t≈27 (zoom 15,4, inclinación 48°) pedía ~840 teselas z16 de cobertura que se
 * pintaban a ~30 px (256 px de imagen en 30: ×8 de más), el servidor las pintaba una a una y la espera del mapa era el
 * 80 % del fotograma (tres fotogramas seguidos agotaban la espera y el render paraba). Se resta a su nivel la diferencia
 * entre el zoom de la vista y el del suelo en el rayo central (zoomSuelo hace lo mismo con el del borde de arriba para el
 * relieve); sin cámara de seguimiento, nada cambia.
 */
const nivelSueloCobertura = (map: maplibregl.Map, v: Vista) => {
  // Con el suelo del rayo central (con el del borde de abajo, t27,5 daba lo mismo y t7,6 pedía 78 teselas en vez de 26).
  const d = v.elevacion ? Math.max(0, Math.floor(v.zoom - zoomSuelo({...v, inclinacion: Math.max(0, v.inclinacion - CAMPO_VERTICAL / 2)}) - 0.5)) : 0;
  // Por debajo de ~60° de inclinación MapLibre pide TODO el cuadro a un solo nivel (el del zoom de la vista y el tamaño de
  // tesela de la fuente): se baja ese nivel declarando la tesela 2^d veces más grande (la imagen y su URL no cambian).
  for (const id of ['cobertura-suelo', 'cobertura-suelo-grano']) {
    const src = map.getSource(id) as unknown as {tileSize?: number} | undefined;
    if (!src) continue;
    const ts = 256 * 2 ** d;
    if (src.tileSize !== ts) { src.tileSize = ts; map.triggerRepaint(); }
  }
};

/**
 * Relieve visto desde la altura (23-11, reel-espacial-cero; QUEMADO del 16:9 t26–27, paso-banda 0,079–0,084 con umbral 0,085):
 * con la cámara de seguimiento sobre el propulsor a 8–32 km, las sombras proyectadas de 30 m (luz del relieve, sol de la hora
 * dorada) y las luces crema del sombreado salían en rayas duras; el Sentinel-2 y Esri del sitio en la MISMA cámara dan
 * 0,020–0,038 (a esa distancia el aire y la óptica borran la sombra de cada loma de 30 m). Con el punto mirado a `desde`–`hasta`
 * metros de altura, la luz del relieve y la exageración del sombreado bajan a esos factores; a ras de suelo (despegue, captura)
 * y sin cámara de seguimiento, nada cambia. `eeRelieveAltura` lo cambia para medir (critico-video --init).
 */
// Medido con los datos del PC (paso-banda de la tierra sin las cajas de texto, crítico): t26 / t26,5 / t27 0,074 / – / 0,078 →
// con {0,35; 0,6} 0,061 / 0,066 / 0,066 y con {0,15; 0,35} 0,060 / 0,063 / 0,063 (objetivo ≤ 0,070; Sentinel-2 0,020–0,038).
export const RELIEVE_ALTURA = {luz: 0.15, sombreado: 0.35, desde: 2000, hasta: 8000};
/** Factores (luz del relieve, exageración del sombreado) con el punto mirado a `elevacion` m. */
export const factorRelieveAltura = (elevacion: number, cfg = RELIEVE_ALTURA) => {
  const x = Math.min(1, Math.max(0, (elevacion - cfg.desde) / (cfg.hasta - cfg.desde)));
  const k = x * x * (3 - 2 * x);
  return {k, luz: 1 - k * (1 - cfg.luz), sombreado: 1 - k * (1 - cfg.sombreado)};
};
const escalarSalidas = (v: unknown, f: number): unknown => {
  if (typeof v === 'number') return v * f;
  if (Array.isArray(v) && v[0] === 'interpolate') return [...v.slice(0, 3), ...v.slice(3).map((x, i) => (i % 2 ? escalarSalidas(x, f) : x))];
  if (Array.isArray(v) && v[0] === 'step') return [v[0], v[1], escalarSalidas(v[2], f), ...v.slice(3).map((x, i) => (i % 2 ? escalarSalidas(x, f) : x))];
  return v;
};
const relieveEnAltura = (map: maplibregl.Map, v: Vista) => {
  const cfg = {...RELIEVE_ALTURA, ...((globalThis as {eeRelieveAltura?: Partial<typeof RELIEVE_ALTURA>}).eeRelieveAltura ?? {})};
  const {k, luz, sombreado} = factorRelieveAltura(v.elevacion ?? 0, cfg);
  const m = map as unknown as {eeRelieveOrig?: Map<string, unknown>; eeRelieveK?: number};
  if ((m.eeRelieveK ?? 0) === k) return;
  m.eeRelieveK = k;
  m.eeRelieveOrig ??= new Map();
  for (const capa of map.getStyle()?.layers ?? []) {
    const prop = capa.id === 'luz-relieve' ? 'raster-opacity' : capa.type === 'hillshade' ? 'hillshade-exaggeration' : null;
    if (!prop) continue;
    const clave = `${capa.id}|${prop}`;
    if (!m.eeRelieveOrig.has(clave)) m.eeRelieveOrig.set(clave, map.getPaintProperty(capa.id, prop) ?? (prop === 'raster-opacity' ? 1 : 0.5));
    const f = prop === 'raster-opacity' ? luz : sombreado;
    map.setPaintProperty(capa.id, prop, escalarSalidas(m.eeRelieveOrig.get(clave), f) as never);
  }
};

export const datosEnMapa = (map: maplibregl.Map) => (x0: number, y0: number, x1: number, y1: number) => {
  const c = map.getContainer();
  const [W, H] = [c.clientWidth, c.clientHeight];
  const capas = (map.getStyle()?.layers ?? []).filter((l) => /^(tm-|paises-etiquetas|ciudades-(texto|punto))/.test(l.id)
    && map.getLayoutProperty(l.id, 'visibility') !== 'none').map((l) => l.id);
  if (!capas.length) return 0;
  let n = 0;
  for (const f of map.queryRenderedFeatures([[x0 * W, y0 * H], [x1 * W, y1 * H]], {layers: capas})) {
    n += f.layer.type === 'symbol' || f.layer.type === 'circle' ? 3 : 1;
  }
  return n;
};

/**
 * Cuánto del foco cubre una caja (fracciones 0–1 del cuadro), de 0 a 1: se muestrea una rejilla de puntos y cada uno
 * pesa 1 sobre un país o zona resaltados y 4 sobre una pieza o rótulo de la pieza (pines, fichas, textos, rutas). Sirve para
 * que la leyenda y los créditos de un reel busquen un hueco que no pise lo que se cuenta (epocas.ts).
 */
/** Cuántos rótulos del mapa (capas de símbolo con texto) caen en una caja en fracciones 0–1 del cuadro: las leyendas
 * que se pintan en el overlay los esquivan (una leyenda nunca pisa un rótulo). */
export const rotulosEnMapa = (map: maplibregl.Map) => (x0: number, y0: number, x1: number, y1: number) => {
  const c = map.getContainer();
  const [W, H] = [c.clientWidth, c.clientHeight];
  const capas = (map.getStyle()?.layers ?? []).filter((l) => l.type === 'symbol' && map.getLayer(l.id)).map((l) => l.id);
  if (!capas.length) return 0;
  return map.queryRenderedFeatures([[x0 * W, y0 * H], [x1 * W, y1 * H]], {layers: capas})
    .filter((f) => f.layer.layout && 'text-field' in f.layer.layout).length;
};

export const focoEnMapa = (map: maplibregl.Map) => (x0: number, y0: number, x1: number, y1: number) => {
  const c = map.getContainer();
  const [W, H] = [c.clientWidth, c.clientHeight];
  const existen = (ids: string[]) => ids.filter((id) => map.getLayer(id));
  const suave = existen(['mm-pais-relleno', 'mm-territorio', 'mm-zonas-relleno']);
  const duro = existen(['mm-pins-papel', 'mm-fichas', 'mm-textos', 'mm-rotulos-chip', 'mm-rutas', 'mm-columnas', 'mm-pins-punto']);
  const [nx, ny] = [8, 4];
  let suma = 0;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const pt: [number, number] = [(x0 + ((i + 0.5) / nx) * (x1 - x0)) * W, (y0 + ((j + 0.5) / ny) * (y1 - y0)) * H];
      if (duro.length && map.queryRenderedFeatures(pt, {layers: duro}).length) suma += 4;
      else if (suave.length && map.queryRenderedFeatures(pt, {layers: suave}).length) suma += 1;
    }
  }
  return suma / (nx * ny * 4);
};

/** Lo que se ve de la historia en el encuadre (leyenda viva del reel, overlay.ts): por elemento y, sin dueño, por color. */
export type PresenciaMapa = {
  /** Fracción del cuadro de cada elemento (por su id): país, territorio y zona por su relleno; piezas, 0,05 si están dentro. */
  porId: Map<string, number>;
  /** Rellenos de épocas y frentes (sin elemento propio en el mapa), por color en minúsculas. */
  porColor: Map<string, number>;
};

/**
 * Presencia por IDENTIDAD (docs/APRENDIZAJES.md, regla 2): cada punto de una rejilla de 12×21 cuenta para el relleno
 * visible de encima y para el elemento que lo produce (el país por su ISO, territorios y zonas por su id); las piezas con
 * posición o trazado (fichas, pines, columnas, rutas, líneas) cuentan 0,05 si su punto o algún tramo cae en el encuadre.
 * Los colores de la base (tierra, mar, relieve, batimetría) nunca cuentan: no son capas de la historia. Antes se medía
 * por color y cada color se asociaba a la entrada más parecida (RGB < 100): la ruta azul ártica (#4A7FB0) «era» el gris
 * de Rusia y la pastilla «Rusia» seguía con Japón en pantalla.
 */
export const presenciaEnMapa = (map: maplibregl.Map) => (p?: Proyecto, t?: number): PresenciaMapa => {
  const c = map.getContainer();
  const [W, H] = [c.clientWidth, c.clientHeight];
  const porId = new Map<string, number>();
  const porColor = new Map<string, number>();
  const sumar = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
  const capas = (map.getStyle()?.layers ?? []).map((l) => l.id).filter((id) => map.getLayoutProperty(id, 'visibility') !== 'none');
  const rellenos = capas.filter((id) => /^(mm-pais-relleno|mm-territorio|mm-zonas-relleno|mm-epoca-.*-relleno)$/.test(id));
  const paises = new Map<string, string[]>();
  for (const e of p?.elementos ?? []) if (e.tipo === 'pais' && !e.oculto && e.iso) paises.set(e.iso, [...(paises.get(e.iso) ?? []), e.id]);
  const [nx, ny] = [12, 21];
  const celda = 1 / (nx * ny);
  if (rellenos.length) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const fs = map.queryRenderedFeatures([((i + 0.5) / nx) * W, ((j + 0.5) / ny) * H], {layers: rellenos});
    for (const f of fs) {
      const st = (f.state ?? {}) as {color?: string; op?: number};
      const op = Number(st.op ?? f.properties?.op ?? 0);
      if (op <= 0.2) continue;
      // Solo el relleno visible de encima cuenta en ese punto.
      const capa = f.layer.id;
      if (capa === 'mm-pais-relleno') for (const id of paises.get(String(f.id ?? '')) ?? []) sumar(porId, id, celda);
      else if (f.properties?.eid != null) sumar(porId, String(f.properties.eid), celda);
      else {
        const color = st.color ?? f.properties?.color;
        if (typeof color === 'string') sumar(porColor, color.trim().toLowerCase(), celda);
      }
      break;
    }
  }
  if (!p || t == null) return {porId, porColor};
  const dentro = (en: [number, number]) => {
    const q = map.project(en);
    return q.x >= 0.04 * W && q.x <= 0.96 * W && q.y >= 0.08 * H && q.y <= 0.92 * H;
  };
  for (const e of p.elementos as {id: string; tipo: string; oculto?: boolean; en?: unknown; puntos?: unknown; desde: number; hasta: number | null}[]) {
    if (e.oculto || e.tipo === 'texto' || e.tipo === 'titulo') continue;
    if (t < e.desde + 0.1 || (e.hasta != null && t > e.hasta - 0.2)) continue;
    // Piezas con posición (fichas, piezas 3D, emblemas, dianas): por su punto (las 3D no se pueden consultar en el mapa).
    if (Array.isArray(e.en) && dentro(e.en as [number, number])) sumar(porId, e.id, 0.05);
    // Rutas y líneas: algún tramo en el encuadre (muestreado a lo largo del trazado).
    const pts = Array.isArray(e.puntos) ? (e.puntos as [number, number][]).filter((x) => Array.isArray(x) && x.length >= 2) : [];
    let vista = pts.length === 1 && dentro(pts[0]);
    for (let k = 1; k < pts.length && !vista; k++) for (let s = 0; s <= 8 && !vista; s++) {
      const a = pts[k - 1], b = pts[k];
      vista = dentro([a[0] + ((b[0] - a[0]) * s) / 8, a[1] + ((b[1] - a[1]) * s) / 8]);
    }
    if (vista) sumar(porId, e.id, 0.05);
  }
  return {porId, porColor};
};

/** Lo que se usa de la transformación de MapLibre (interna: copia, setters y proyección de las capas a medida). */
type TransformSonda = {elevation: number; setElevation: (e: number) => void; setBearing: (b: number) => void; setPitch: (p: number) => void;
  setPadding: (p: unknown) => void; getProjectionDataForCustomLayer: (globo: boolean) => {mainMatrix: ArrayLike<number>};
  screenPointToMercatorCoordinate: (p: maplibregl.Point, terreno?: unknown) => {x: number; y: number; z?: number} | null};
/** sondaOrbita de src/vista-espacial.ts, cuando el proyecto lleva órbita (se carga con ella). */
let sondaOrbitaCargada: ((p: Proyecto, t: number, t0: number, t1: number, w: number, h: number) => number) | null = null;

/** Cámara interna de MapLibre 6 (transformada, ayudante de la proyección y relieve); en versiones viejas, el propio mapa. */
type CamaraInterna = {transform: {clone: () => TransformSonda}; terrain?: {getElevationForLngLat: (ll: maplibregl.LngLat, tr: unknown) => number} | null;
  cameraHelper: {handleJumpToCenterZoom: (tr: unknown, o: {center: maplibregl.LngLat; zoom: number}) => void}};
const camaraInterna = (map: maplibregl.Map) => {
  const m = map as unknown as CamaraInterna & {_camera?: CamaraInterna};
  return m._camera?.transform ? m._camera : m;
};

class Renderizador {
  private map!: maplibregl.Map;
  get mapa() {
    return this.map;
  }
  /** Decisiones del overlay que no deben cambiar de un fotograma a otro (esquina de la leyenda). */
  private memoriaOverlay = new Map<string, string>();
  private cont: HTMLDivElement;
  readonly lienzo: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private ss = 1;
  /** Teselas del mapa por la cola de la página (src/cola-red.ts). */
  private colaRed = true;
  /** El fotograma no deja ver el mapa (lo tapa entero el viaje al espacio): el mapa base va sin datos (vaciarMapaBase). */
  mapaTapado = false;
  /** Encuadre CSS del mapa: siempre el de referencia (540 px de alto), como el editor. */
  private anchoCss: number;
  private relieve: ReturnType<typeof fijarNivelDeDetalle> = null;
  private fuenteRelieve = 'dem-detalle';
  /** Segundos de cada corte (para no mezclar planos en el desenfoque de movimiento). */
  readonly cortes: number[];
  /** Perfil: repintados del mapa en el fotograma en curso. */
  private rendersFotograma = 0;
  /** Mientras se recorre la trayectoria (precargarTrayectoria): direcciones de las teselas que pide el mapa. */
  private teselasPedidas: Set<string> | null = null;
  private soloPedir = false;
  /** Vídeo final (exportarVideo): supermuestreo ×2 aunque no haya tarjeta gráfica. */
  videoFinal = false;

  /**
   * `_anchoPedido` se ignora: antes era el ancho del marco del editor, que depende de la ventana, y con un marco de
   * 1400 px rótulos, puntos, líneas, fichas y teselas salían a ×0,69 respecto al cuadro. Ahora el render siempre
   * pinta el encuadre de referencia (960×540 en 16:9) y sube la densidad de píxeles hasta la resolución de salida.
   */
  constructor(private p: Proyecto, _anchoPedido: number, private vistaFija: Vista | null = null) {
    // Captura del Super Heavy en primer plano en TODO render (vídeo, fotogramas, juez, circuito del PC), no solo al abrir
    // en el editor: el reel del PC (crítico del 11-11, t=31) salía con la captura a z12,3, un punto invisible.
    if (!vistaFija && p.camara?.length) {
      const q = {...p, camara: p.camara.map((k) => ({...k}))};
      if (asegurarCaptura(q)) { p = q; this.p = q; }
    }
    this.anchoCss = anchoReferencia(p.ancho, p.alto);
    fijarZonaSegura(p.zonaSegura); // márgenes del vídeo vertical que eligió el proyecto
    const anchoCss = this.anchoCss;
    this.cortes = cortesDe(p.camara);
    this.cont = document.createElement('div');
    const altoCss = (anchoCss * p.alto) / p.ancho;
    Object.assign(this.cont.style, {
      position: 'fixed', left: '-20000px', top: '0', width: `${anchoCss}px`, height: `${altoCss}px`,
      pointerEvents: 'none',
    });
    document.body.appendChild(this.cont);
    this.lienzo = document.createElement('canvas');
    this.lienzo.width = p.ancho;
    this.lienzo.height = p.alto;
    this.ctx = this.lienzo.getContext('2d')!;
  }

  async iniciar() {
    await Promise.all([conOrbita(this.p) ? cargarOrbitaAcople().then((m) => { sondaOrbitaCargada = m.sondaOrbita; return m.precargarOrbitaAcople(this.p); }) : null, precargarImagenes(this.p), precargarGeometrias(), cargarFuentes(), precargarModelos(), precargarTematicas(this.p), this.p.estilo === 'hiperreal' ? precargarPaisesHiperreal() : null, this.p.estilo === 'coberturas' || ['hiperreal', 'satelite', 'tierra'].includes(this.p.estilo) ? rejillaCoberturasLista() : null,
      precargarEpocas(this.p), precargarPersonajes(this.p), precargarCapaHistorica(this.p), precargarEspacio(this.p),
      precargarAccesosProyecto(this.p)]); // carretera de acceso de cada plataforma hasta la vía real de OSM (src/accesos-osm.ts) // épocas: fronteras de otro año y frentes con datos; personajes en inglés; Paleolítico de la capa histórica
    // Hiperreal: la foto de satélite base tiene que estar; si EOX o la caché fallan, aviso claro (src/hiperreal-fuente.ts).
    if (this.p.estilo === 'hiperreal') {
      const aviso = avisoTexturaHiperreal(await teselasHiperrealQueFaltan(), this.p.opciones?.idioma);
      if (aviso) console.error(`[exportar] ${aviso}`);
    }
    // Monumentos 3D ajustados a OSM (src/hitos-ajuste.ts): se resuelven ANTES del estilo y del primer fotograma y se
    // congelan hasta destruir(): la posición no cambia a mitad del vídeo.
    if (this.p.opciones?.ciudad3d) {
      await prepararAjustesRender([...this.p.camara, ...(this.vistaFija ? [this.vistaFija] : [])]);
      this.ajustesCongelados = true;
    }
    const estilo = await construirEstilo(this.p.estilo, opcionesDeEstilo(this.p), this.p.preset, escalaPuntos(this.p.ancho, this.p.alto));
    // Supermuestreo: con tarjeta gráfica el mapa se dibuja al doble de resolución y se reduce al componer.
    // Así el detalle fino (relieve, costas) no centellea al moverse la cámara. Sin GPU costaría 4 veces más.
    // Vídeo final (12-11, «calidad al techo»): ×2 SIEMPRE, también sin tarjeta gráfica (antes bajaba a ×1 por software);
    // solo el borrador rápido (?ss=1, servidor/render.mjs) y el tope de memoria lo bajan. Capturas y pruebas, como antes.
    const q = new URLSearchParams(location.search);
    const forzado = q.get('antes') === '1' ? 1 : Number(q.get('ss'));
    // A 4K el tope de memoria (planExportacion) puede bajar el supermuestreo a ×1 para que no se agote la memoria.
    const tope = planExportacion(this.p).ssMax;
    this.ss = forzado === 1 || forzado === 2 ? forzado : this.videoFinal || conGpu() ? tope : 1;
    if (q.get('antes') !== '1') this.relieve = fijarNivelDeDetalle(estilo, this.p, this.anchoCss, this.vistaFija);
    // Sin transiciones de pintura. MapLibre anima 300 ms (de reloj, no del vídeo) cada setPaintProperty: fundidos de
    // épocas y capas temáticas cambian opacidades en cada fotograma, y el mapa seguía repintando hasta acabar la transición
    // antes de dar 'idle'. Con tarjeta gráfica eran ~18 repintados y ≥ 300 ms de espera por fotograma (medido contando
    // los 'render' por fotograma con ?perfil=1). La imagen no cambia: se esperaba a 'idle', que ya era el valor final.
    estilo.transition = {duration: 0, delay: 0};
    if (this.mapaTapado) vaciarMapaBase(estilo);
    // Orilla de OSM en el estilo desde el principio y antes que la cobertura en la cola de imágenes (src/costa-viva.ts).
    if (this.p.opciones?.costaViva !== false) costaEnEstilo(estilo as never, this.p.estilo === 'hiperreal' || this.p.estilo === 'satelite');
    // ?trabajadores=N: hilos de MapLibre para teselas (por defecto 1 fuera de Safari). Solo para medir en el PC con
    // scripts/comparar-render-mapa.mjs --despues=trabajadores=N; vale antes del primer mapa. Sin el parámetro, como siempre.
    const trabajadores = Number(q.get('trabajadores'));
    if (Number.isInteger(trabajadores) && trabajadores >= 1 && trabajadores <= 8) maplibregl.setWorkerCount(trabajadores);
    esperas = [];
    // ?colaRed=0: las teselas como antes, directas (solo para comparar en scripts/prueba-cola-red.mjs).
    this.colaRed = q.get('colaRed') !== '0';
    if (this.colaRed) registrarColaMapLibre();
    this.map = new maplibregl.Map({
      container: this.cont,
      style: estilo,
      pixelRatio: (this.p.ancho / this.anchoCss) * this.ss,
      interactive: false,
      attributionControl: false,
      fadeDuration: 0, // sin fundidos de etiquetas: cada fotograma es exacto
      // Pide la tarjeta gráfica potente (en portátiles con dos, la dedicada).
      canvasContextAttributes: {preserveDrawingBuffer: true, antialias: true, powerPreference: 'high-performance'},
      maxCanvasSize: [8192, 8192],
      // Sin esto MapLibre recorta en silencio a 60° (un render a 62° salía idéntico al de 60° en el 99,6 % de los px).
      maxPitch: 80,
      // Apunta las teselas que el mapa pide mientras se recorre la trayectoria y las manda por la cola de la página
      // (src/cola-red.ts: límite de peticiones en vuelo, tiempo máximo y reintento; mismos bytes y misma imagen).
      transformRequest: (url, tipo) => {
        if (tipo !== 'Tile') return {url};
        if (this.teselasPedidas) this.teselasPedidas.add(url);
        return {url: this.colaRed ? porCola(url) : url};
      },
    });
    this.map.setVerticalFieldOfView(CAMPO_VERTICAL);
    // Cámara de seguimiento a gran altitud: que el suelo del fondo no se recorte (src/plano-lejano.ts).
    ampliarPlanoLejano(this.map);
    if (perfilActivo) {
      // Perfil: CPU del repintado de MapLibre (estilo, teselas, colocación de rótulos, capas a medida), para separar en
      // esperarListo el trabajo de la espera (red, trabajadores).
      const m = this.map as unknown as {_render: (...a: unknown[]) => unknown};
      const original = m._render.bind(this.map);
      m._render = (...a: unknown[]) => {
        const a0 = performance.now();
        try {
          return original(...a);
        } finally {
          anotar('mapa._render', performance.now() - a0);
        }
      };
    }
    if (perfilActivo) this.map.on('render', () => {
      // Perfil (solo con ?perfil=1): repintados del mapa y por qué sigue repintando (lo que queda pendiente tras cada uno).
      anotar('renders', 0);
      this.rendersFotograma++;
      const m = this.map as unknown as Record<string, unknown>;
      const pend = ['_sourcesDirty', '_styleDirty', '_placementDirty', '_repaint'].filter((k) => m[k]);
      if (!this.map.areTilesLoaded()) pend.push('teselas');
      anotar('render.pendiente:' + (pend.join('+') || 'nada'), 0);
    });
    // Sin alinear a píxel: era la causa del hervor (ver src/movimiento.ts).
    if (q.get('antes') !== '1' && q.get('alinear') !== '1') pintarSiempreEnMovimiento(this.map);
    if (q.get('dibujarSiempre') !== '1') this.dibujarSoloListo();
    registrarImagenes(this.map);
    prepararCiudad3d(this.map);
    // La vida de calle se planta de una vez en el vídeo (en el editor, por trozos de ~16 ms: src/trozos.ts).
    fijarPresupuestoTrozos(Infinity);
    // Una tesela que falla (red, CORS) dispara 'error' pero no impide renderizar: solo se registra.
    this.map.on('error', (e) => console.warn('[exportar]', e.error?.message ?? e));
    await new Promise<void>((ok, mal) => {
      // Sin tarjeta gráfica (render por software) y con la máquina cargada, montar el estilo, el relieve y las capas
      // pasa de 60 s: hojas de contactos de las plantillas fallando en serie (19-10). 180 s de margen.
      const t = setTimeout(() => mal(new Error('El mapa no terminó de cargar en 180 s. Revisa la conexión.')), 180000);
      this.map.once('load', () => {
        clearTimeout(t);
        this.comprobarBufer();
            fijarDetalleRelieve(this.map);
        // Un solo nivel de teselas de relieve en todo el cuadro (sin LOD por distancia), solo en el render: con el tope
        // de maxzoom de fijarNivelDeDetalle no dispara el número de teselas. En el editor no hay tope y no se aplica.
        for (const id of Object.keys(this.relieve?.capasDe ?? {})) {
          if (this.map.getSource(id)) this.map.setSourceTileLodParams(1, 50, id);
        }
        // Diagnóstico (solo pruebas): ?ocultar=capa1,capa2 apaga esas capas para ver cuál hierve.
        for (const id of (new URLSearchParams(location.search).get('ocultar') ?? '').split(',').filter(Boolean)) {
          if (this.map.getLayer(id)) this.map.setLayoutProperty(id, 'visibility', 'none');
        }
        ok();
      });
    });
  }

  /**
   * Dibuja el mapa solo cuando está completo. Mientras esperaba a 'idle', MapLibre repintaba cada vez que llegaba una
   * tesela o el trabajador devolvía datos: 4–5 dibujos enteros por fotograma (14–20 al cambiar de plano), y solo el
   * último se usa (medido con ?perfil=1 en el reel de Irán: repintados/fotograma). Ahora esos repintados intermedios
   * hacen su trabajo (cargar fuentes, colocar rótulos) pero no dibujan: el dibujo se hace una vez, cuando ya no queda
   * nada pendiente. Si el repintado que da 'idle' no llegó a dibujar (algo quedó a medias), esperarListo fuerza uno.
   */
  private sinDibujar = false;
  private forzarDibujo = false;
  private dibujarSoloListo() {
    const parchear = () => {
      const m = this.map as unknown as {painter?: {render: (...a: unknown[]) => void; __eeListo?: boolean};
        _sourcesDirty?: boolean; _styleDirty?: boolean; _placementDirty?: boolean; style?: {hasTransitions?: () => boolean}};
      const pintor = m.painter;
      if (!pintor || pintor.__eeListo) return;
      const original = pintor.render.bind(pintor);
      pintor.render = (...a: unknown[]) => {
        // Recorrido de precarga: el mapa ya eligió y pidió sus teselas (antes de pintar); no se dibuja nada.
        if (this.soloPedir) return;
        prepararImagenes(this.map);
        const listo = this.map.loaded() && this.map.areTilesLoaded() && !m._sourcesDirty && !m._styleDirty && !m._placementDirty &&
          !m.style?.hasTransitions?.();
        if (!listo && !this.forzarDibujo) {
          this.sinDibujar = true;
          anotar('dibujosAplazados', 0);
          return;
        }
        this.sinDibujar = false;
        original(...a);
      };
      pintor.__eeListo = true;
    };
    parchear();
    this.map.on('webglcontextrestored', parchear);
  }

  /** Repintado síncrono que dibuja sí o sí (aunque falten teselas). */
  private dibujarYa() {
    this.forzarDibujo = true;
    try {
      medir('redraw', () => this.map.redraw());
    } finally {
      this.forzarDibujo = false;
    }
  }

  /**
   * El navegador puede dar un búfer de dibujo menor que el lienzo si no cabe en la tarjeta (vertical 1080×1920 con
   * supermuestreo = 2160×3840; MAX_VIEWPORT_DIMS / MAX_RENDERBUFFER_SIZE bajos o poca memoria). MapLibre seguiría
   * dibujando como si cupiera y el cuadro saldría recortado o desplazado. Si pasa, se baja el supermuestreo a ×1.
   */
  private comprobarBufer() {
    const c = this.map.getCanvas();
    const gl = c.getContext('webgl2') ?? c.getContext('webgl');
    if (!gl) return;
    const vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
    const rb = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number;
    const cabe = (w: number, h: number) => w <= Math.min(vp[0], rb) && h <= Math.min(vp[1], rb);
    const recortado = gl.drawingBufferWidth < c.width || gl.drawingBufferHeight < c.height || !cabe(c.width, c.height);
    if (!recortado || this.ss === 1) return;
    console.warn(`[exportar] búfer ${gl.drawingBufferWidth}×${gl.drawingBufferHeight} < lienzo ${c.width}×${c.height}: supermuestreo ×1`);
    this.ss = 1;
    this.map.setPixelRatio(this.p.ancho / this.anchoCss);
    this.map.resize();
  }

  /** Copia del relieve (fuente) que corresponde al plano del segundo t. */
  private fuenteDelPlano(t: number) {
    const r = this.relieve;
    if (!r) return null;
    return r.fuentePorPlano[Math.min(r.fuentePorPlano.length - 1, planoEn(r.cortes, t))] ?? 'dem-detalle';
  }

  /** Enseña solo las capas de relieve de `fuente` (con null, ninguna). */
  private verRelieve(fuente: string | null) {
    for (const [id, capas] of Object.entries(this.relieve?.capasDe ?? {})) {
      for (const capa of capas) {
        if (this.map.getLayer(capa)) this.map.setLayoutProperty(capa, 'visibility', id === fuente ? 'visible' : 'none');
      }
    }
  }

  /**
   * Precarga de toda la trayectoria de cámara antes del primer fotograma (con internet lento, por el móvil, cada fotograma
   * esperaba a la red: las teselas nuevas del borde llegaban de una en una, con la latencia entera cada vez). Recorre la
   * cámara del vídeo cada `paso` fotogramas SIN dibujar (dibujarSoloListo aplaza el dibujo mientras falten teselas): en
   * cada posición MapLibre elige él mismo las teselas (las mismas que pedirá el fotograma) y aquí se apuntan. Luego se
   * descargan todas en paralelo (`hilos` a la vez) a la caché del navegador y del servidor local; los fotogramas las
   * encuentran ya en casa. No cambia la imagen: solo adelanta descargas. Tope de tiempo: el render sigue igual si la red cae.
   */
  async precargarTrayectoria(progreso?: Progreso, {desdeF = 0, hastaF = Infinity, paso = 5, hilos = 8, topeMs = 240000} = {}) {
    const total = Math.min(hastaF, Math.max(1, Math.round(this.p.duracion * this.p.fps)));
    const fija = this.vistaFija ? limitarInclinacion(this.vistaFija) : null;
    const desfase = desfaseZoom((this.anchoCss * this.p.alto) / this.p.ancho);
    const urls = new Set<string>();
    const fuente0 = this.fuenteRelieve;
    const a0 = performance.now();
    this.teselasPedidas = urls;
    this.soloPedir = true;
    try {
      for (let i = desdeF; i < total; i += paso) {
        const t = i / this.p.fps;
        const v = vistaEn(this.p.camara, t, this.anchoCss, this.p.elementos) ?? fija;
        if (!v) continue;
        const fuente = this.fuenteDelPlano(t);
        if (fuente !== null && fuente !== this.fuenteRelieve) {
          this.verRelieve(fuente);
          this.fuenteRelieve = fuente;
        }
        ponerVista(this.map, v, desfase);
        await new Promise<void>((ok) => {
          const reloj = window.setTimeout(ok, 2000);
          this.map.once('render', () => { window.clearTimeout(reloj); ok(); });
          this.map.triggerRepaint();
        });
      }
    } finally {
      this.teselasPedidas = null;
      this.soloPedir = false;
      if (this.relieve && fuente0 !== this.fuenteRelieve) {
        this.verRelieve(fuente0);
        this.fuenteRelieve = fuente0;
      }
    }
    anotar('precarga.recorrido', performance.now() - a0);
    const lista = [...urls].filter((u) => /^(https?:|\/)/.test(u));
    const hosts = new Map<string, number>();
    for (const u of lista) { const h = new URL(u, location.href).host; hosts.set(h, (hosts.get(h) ?? 0) + 1); }
    for (const [h, n] of hosts) anotar(`precarga.teselas:${h}=${n}`, 0);
    const limite = performance.now() + topeMs;
    let hechas = 0;
    const trabajar = async () => {
      for (;;) {
        const u = lista.pop();
        if (!u || performance.now() > limite) return;
        const ctl = new AbortController();
        const reloj = window.setTimeout(() => ctl.abort(), 30000);
        try {
          const r = await fetch(u, {signal: ctl.signal});
          await r.arrayBuffer();
        } catch {
          // una tesela que falla aquí la vuelve a pedir el fotograma: nada que hacer
        } finally {
          window.clearTimeout(reloj);
        }
        progreso?.(++hechas, urls.size, 'Precargando teselas');
      }
    };
    const a = performance.now();
    await Promise.all(Array.from({length: hilos}, trabajar));
    anotar('precargaTrayectoria', performance.now() - a);
    console.log(`[exportar] precarga de la trayectoria: ${urls.size} teselas en ${((performance.now() - a) / 1000).toFixed(1)} s`);
    return urls.size;
  }

  /**
   * ¿El fotograma t no deja ver nada del mapa? La vista espacial de un lanzamiento con órbita (src/orbita-tramo.ts) y el
   * viaje al espacio (src/espacio/escena.ts) a opacidad 1 pintan a cuadro completo y opaco encima. Con ?mapaSiempre=1 se
   * dibuja igual (comparación de la prueba scripts/prueba-render-veloz.mjs).
   */
  mapaInvisible(t: number) {
    if (this.mapaSiempre) return false;
    return orbitaTapaMapa(this.p, t) || opacidadEspacio(this.p, t) >= 1;
  }
  private mapaSiempre = typeof location !== 'undefined' && new URLSearchParams(location.search).get('mapaSiempre') === '1';

  /**
   * Fotograma sin mapa visible: ni se coloca la cámara, ni se aplican las capas, ni se esperan teselas, ni se dibuja ni se
   * compone el mapa (en el reel Necoclí → ISS, la mitad del vídeo: 30 s de órbita costaban un mapa a 4K cada fotograma que
   * nadie veía). El fondo y el overlay, como siempre; las consultas al mapa del overlay (leyendas que esquivan rótulos,
   * presencia de la historia) responden «nada»: lo que hay debajo no se ve, y así la respuesta no depende del último
   * fotograma con mapa (una pieza del render en paralelo que empieza en órbita da lo mismo que el vídeo de un tirón).
   */
  private fotogramaSinMapa(t: number) {
    anotar('mapaInvisible', 0);
    const {ctx, lienzo} = this;
    ctx.fillStyle = paletaDe(this.p.estilo, this.p.preset).espacio;
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    const vacio = {porId: new Map<string, number>(), porColor: new Map<string, number>()};
    medir('pintarOverlay', () => pintarOverlay(ctx, lienzo.width, lienzo.height, this.p, t, {datosEn: () => 0, focoEn: () => 0,
      presenciaEn: () => vacio, coberturasEn: () => new Map(), rotulosEn: () => 0, memoria: this.memoriaOverlay, proyectar: () => null}));
    sincronizar('gpu.overlay', lienzo);
  }

  /**
   * Transformación de MapLibre con la vista v puesta, en una copia (sin mover el mapa ni lanzar sus eventos): los mismos
   * pasos que ponerVista → jumpTo (centro pegado al suelo, centro y zoom, elevación, rumbo, inclinación y centro óptico).
   */
  private transformEn(v: Vista) {
    // MapLibre 6 guarda la transformada, el ayudante de la proyección y el relieve en su cámara interna (map._camera).
    const m = camaraInterna(this.map);
    const tr = m.transform.clone();
    const elev = v.elevacion ?? 0;
    const centro = maplibregl.LngLat.convert(v.centro);
    if (m.terrain && !(elev > 0)) tr.setElevation(m.terrain.getElevationForLngLat(centro, tr));
    m.cameraHelper.handleJumpToCenterZoom(tr, {center: centro, zoom: v.zoom + desfaseZoom((this.anchoCss * this.p.alto) / this.p.ancho)});
    if (tr.elevation !== elev) tr.setElevation(elev);
    tr.setBearing(v.rumbo);
    tr.setPitch(v.inclinacion);
    tr.setPadding(paddingOptico(this.map));
    return tr;
  }

  /**
   * Plan del obturador del fotograma t (src/obturador.ts): desplazamiento previsto en pantalla entre los dos extremos de la
   * exposición y subfotogramas. Fuentes: la cámara del mapa (puntos del suelo vistos en t, proyectados con la cámara de
   * cada extremo), la vista espacial (sondaOrbita) y lo que registran las capas (vehículos, rotores). Sin dibujar nada y sin
   * mirar el fotograma anterior.
   */
  /** Límites [desde, hasta] del plano de montaje que contiene t (entre cortes). */
  limitesPlano(t: number): [number, number] {
    const plano = planoEn(this.cortes, t);
    return [plano > 0 ? this.cortes[plano - 1] : 0, plano < this.cortes.length ? this.cortes[plano] - 1e-4 : Infinity];
  }

  planMovimiento(t: number) {
    const {ancho, alto, fps} = this.p;
    // Extremos de la exposición: t ± exposición / 2 (180°: un cuarto de fotograma a cada lado).
    // Dentro del plano del fotograma: la exposición no cruza un corte (las vistas tampoco: instantesObturador con los
    // mismos límites). Sin esto, el primer fotograma tras un corte medía el salto de plano como movimiento (t28: 390 px).
    const [desde, hasta] = this.limitesPlano(t);
    const a = Math.max(desde, t - exposicion(fps) / 2), b = Math.min(hasta, t + exposicion(fps) / 2);
    const extra: {nombre: string; px: number}[] = [];
    let M0: ArrayLike<number> | null = null, M1: ArrayLike<number> | null = null;
    if (!this.mapaInvisible(t) && this.map) {
      try {
        const fija = this.vistaFija ? limitarInclinacion(this.vistaFija) : null;
        const vista = (s: number) => vistaEn(this.p.camara, s, this.anchoCss, this.p.elementos) ?? fija;
        const [vt, va, vb] = [vista(t), vista(a), vista(b)];
        if (vt && va && vb) {
          const [trT, trA, trB] = [this.transformEn(vt), this.transformEn(va), this.transformEn(vb)];
          M0 = trA.getProjectionDataForCustomLayer(false).mainMatrix;
          M1 = trB.getProjectionDataForCustomLayer(false).mainMatrix;
          const MT = trT.getProjectionDataForCustomLayer(false).mainMatrix;
          const terreno = camaraInterna(this.map).terrain ?? undefined;
          const W = this.anchoCss, H = (this.anchoCss * alto) / ancho;
          const pares: [[number, number] | null, [number, number] | null][] = [];
          for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
            const sx = W * (0.04 + (0.92 * i) / 8), sy = H * (0.04 + (0.92 * j) / 8);
            const q = trT.screenPointToMercatorCoordinate(new maplibregl.Point(sx, sy), terreno);
            if (!q || !Number.isFinite(q.x)) continue;
            // Solo el suelo de verdad: por encima del horizonte la desproyección da un punto pegado a él.
            const vuelta = proyectarMercator(MT, q.x, q.y, q.z ?? 0, W, H);
            if (!vuelta || Math.hypot(vuelta[0] - sx, vuelta[1] - sy) > 2) continue;
            pares.push([proyectarMercator(M0, q.x, q.y, q.z ?? 0, ancho, alto), proyectarMercator(M1, q.x, q.y, q.z ?? 0, ancho, alto)]);
          }
          extra.push({nombre: 'cámara del mapa', px: mayorDesplazamiento(pares, ancho, alto)});
        }
      } catch (err) {
        console.warn('[obturador] sin la cámara del mapa', err);
      }
    }
    if (tramoEspacial(this.p, t) && sondaOrbitaCargada) extra.push({nombre: 'vista espacial', px: sondaOrbitaCargada(this.p, t, a, b, ancho, alto)});
    const c: ContextoMovimiento = {t, t0: a, t1: b, ancho, alto, M0, M1};
    return planObturador(c, extra);
  }

  async fotograma(t: number) {
    if (this.mapaInvisible(t)) return this.fotogramaSinMapa(t);
    // Sin keyframes, la cámara se queda en la vista del editor.
    const fija = this.vistaFija ? limitarInclinacion(this.vistaFija) : null;
    const v = vistaEn(this.p.camara, t, this.anchoCss, this.p.elementos) ?? fija;
    // Cambio de plano: cambiar la visibilidad de una capa raster-dem pausa su fuente y, al reanudarla en el siguiente
    // pintado, MapLibre la actualiza con su estado de uso anterior. Si la cámara ya ha saltado, la copia saliente pedía
    // sus teselas (de otro nivel) en la posición nueva: ~180 teselas tiradas por corte. Por eso: se ocultan todas y se
    // asienta con la cámara vieja, se salta y solo entonces se enseña la copia del plano nuevo.
    const fuente = this.fuenteDelPlano(t);
    const cambia = fuente !== null && fuente !== this.fuenteRelieve;
    if (cambia) {
      this.verRelieve(null);
      this.dibujarYa(); // con dibujo, como antes: es un repintado por corte y así el asiento es el mismo
    }
    if (v) medir('jumpTo', () => ponerVista(this.map, v, desfaseZoom((this.anchoCss * this.p.alto) / this.p.ancho)));
    if (v) nivelSueloCobertura(this.map, v);
    if (v && this.p.estilo === 'hiperreal') relieveEnAltura(this.map, v);
    if (cambia) {
      this.verRelieve(fuente);
      this.fuenteRelieve = fuente;
    }
    medir('aplicarElementos', () => aplicarElementos(this.map, this.p, t));
    // Épocas: si las fronteras del año aún no están (descarga fallida o lenta bajo carga), se piden otra vez y se vuelven
    // a aplicar antes de esperar al mapa (esperarListo, además, no da por bueno el fotograma sin ellas).
    if (!epocasListas(this.map, this.p, t)) {
      await precargarEpocas(this.p);
      medir('aplicarElementos', () => aplicarElementos(this.map, this.p, t));
    }
    this.rendersFotograma = 0;
    await medirAsync('esperarListo', () => this.esperarListo(t));
    ultimoEstado = {t, espera: {...ultimaEspera}, ...medirFuentes(this.map)};
    esperas.push([t, ultimaEspera.ms, ultimaEspera.agotada, Object.fromEntries(Object.entries(ultimoEstado).filter(([k]) => /cobertura-suelo|^costa|img-hiperreal$|luz-relieve/.test(k)).map(([k, v]) => [k, (v as {visibles?: number}).visibles]))]);
    // Leyenda viva de Coberturas con WorldCover 10 m (src/coberturas.ts): se espera a que llegue la del encuadre.
    if (this.p.estilo === 'coberturas') await coberturasFinasListas(this.map);
    sincronizar('gpu.mapa', this.map.getCanvas());
    anotar(`repintados/fotograma=${this.rendersFotograma}`, 0);
    const {ctx, lienzo} = this;
    const componer = () => {
      ctx.fillStyle = paletaDe(this.p.estilo, this.p.preset).espacio;
      ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      medir('componerMapa', () => componerMapa(ctx, this.map.getCanvas(), lienzo.width, lienzo.height, this.p.opciones, this.p.estilo,
        {zoom: this.map.getZoom(), inclinacion: this.map.getPitch(), fotograma: Math.round(t * this.p.fps), lat: this.map.getCenter().lat, lon: this.map.getCenter().lng,
          rumbo: this.map.getBearing(), altoCss: this.map.getContainer().clientHeight || undefined, subida: subidaMapaEn(this.p, t)}));
      sincronizar('gpu.componerMapa', lienzo);
      medir('pintarOverlay', () => pintarOverlay(ctx, lienzo.width, lienzo.height, this.p, t, {datosEn: datosEnMapa(this.map), focoEn: focoEnMapa(this.map), presenciaEn: presenciaEnMapa(this.map), coberturasEn: coberturasEnMapa(this.map), rotulosEn: rotulosEnMapa(this.map), memoria: this.memoriaOverlay,
        proyectar: (ll) => {
          const q = this.map.project(ll);
          const k = lienzo.width / Math.max(1, this.map.getContainer().clientWidth);
          return [q.x * k, q.y * k];
        }}));
      sincronizar('gpu.overlay', lienzo);
    };
    componer();
    // Las placas de telemetría (WebGL, se pintan con el mapa) esquivan los textos del ÚLTIMO overlay; si eran de otro
    // instante (primer fotograma, corte, render por tramos) y la placa pisa un texto de este, se vuelve a dibujar el mapa
    // con las reservas ya de este fotograma y se compone otra vez (src/reel.ts, placasCapas; 9:16 Necoclí t 14–17 s).
    if (placasPisanTexto(t)) {
      this.dibujarYa();
      componer();
    }
  }

  private async esperarListo(t?: number) {
    const m = this.map;
    // Color del agua por región (src/agua-viva.ts): una imagen propia que MapLibre no cuenta como tesela pendiente.
    if (this.p.estilo === 'hiperreal' || this.p.estilo === 'satelite' || this.p.estilo === 'tierra') await colorAguaListo();
    const t0 = performance.now();
    // Red caída o tesela que no llega: no bloquear para siempre. Pero «lento» no es «colgado» (13-11, render del PC: con la
    // cámara de seguimiento la cobertura pide ~840 teselas que el servidor pinta una a una y tres fotogramas seguidos
    // agotaban los 30 s fijos con teselas llegando sin parar; el render paraba como «¿sin internet?»). El plazo cuenta
    // desde la ÚLTIMA tesela que llegó: 30 s sin ninguna es estar colgado; mientras lleguen, se espera (tope de 6 min).
    let ultimaLlegada = t0;
    ultimaEspera = {ms: 0, agotada: false};
    const alLlegar = (e: {tile?: unknown}) => { if (e.tile) ultimaLlegada = performance.now(); };
    m.on('sourcedata', alLlegar);
    const limiteDuro = t0 + 360000;
    const agotado = () => { const ahora = performance.now(); return ahora > ultimaLlegada + 30000 || ahora > limiteDuro; };
    // Las fronteras de una época no esperan a un reloj fijo: se espera a que estén (epocasListas), con un tope alto solo
    // para no colgar el render si el archivo no existe (90 s; el render lo cuenta como espera agotada).
    const epocas = () => t == null || epocasListas(m, this.p, t);
    const limiteEpocas = t0 + 90000;
    // ¿Acabó la espera con 'idle'? Entonces el último repintado ya tiene el estado final (MapLibre solo lo emite tras
    // pintar sin nada pendiente: fuentes, estilo, colocación de rótulos) y el lienzo, con preserveDrawingBuffer, lo
    // conserva. Repintar otra vez daba la misma imagen y costaba un dibujo entero más por fotograma (con SwiftShader,
    // 8,8 s de 15,7 por fotograma en el reel de Irán a 640 px; con tarjeta gráfica, un pase más a 4K con supermuestreo).
    let porIdle = false;
    for (;;) {
      porIdle = await new Promise<boolean>((ok) => {
        let hecho = false;
        let reloj = 0;
        const fin = (idle: boolean) => {
          if (hecho) return;
          hecho = true;
          // Se quita el oyente que no llegó a saltar: si no, con la red caída se acumulaba uno por espera.
          m.off('idle', alIdle);
          window.clearTimeout(reloj);
          ok(idle);
        };
        const alIdle = () => fin(true);
        m.once('idle', alIdle);
        m.triggerRepaint();
        anotar('vueltasIdle', 0);
        reloj = window.setTimeout(() => fin(false), 4000);
      });
      const conEpocas = epocas();
      if (m.loaded() && m.areTilesLoaded() && conEpocas) break;
      porIdle = false;
      if (!conEpocas && t != null && performance.now() <= limiteEpocas) {
        // Vuelve a aplicar: el hueco de la época se asigna cuando llega su archivo (aplicarEpocas).
        if (performance.now() > t0 + 5000) {
          await precargarEpocas(this.p);
          aplicarElementos(m, this.p, t);
        }
        continue;
      }
      if (agotado() || performance.now() > limiteEpocas) {
        // Espera agotada de verdad (red caída o tesela que no llega): el render en segundo plano lo cuenta.
        (window as unknown as {eeTeselasAgotadas?: () => void}).eeTeselasAgotadas?.();
        ultimaEspera.agotada = true;
        break;
      }
    }
    m.off('sourcedata', alLlegar);
    ultimaEspera.ms = Math.round(performance.now() - t0);
    // Sin 'idle' (espera agotada) o si el último repintado no llegó a dibujar: repintado síncrono para que el lienzo
    // refleje el último estado.
    if (!porIdle || this.sinDibujar) this.dibujarYa();
  }

  estado() {
    const m = this.map;
    const capa = (id: string) => (m.getLayer(id) ? m.queryRenderedFeatures({layers: [id]}).length : -1);
    return {
      zoom: m.getZoom(), pitch: m.getPitch(), centro: m.getCenter().toArray(),
      canvas: [m.getCanvas().width, m.getCanvas().height], pixelRatio: m.getPixelRatio(),
      fichas: capa('mm-fichas'), territorio: capa('mm-territorio'), ciudades: capa('ciudades-texto-a'),
      paises: capa('paises-etiquetas'), cargado: m.loaded(),
    };
  }

  /** Tarjeta gráfica con la que dibuja el navegador (para saber si el render va por GPU o por software). */
  tarjeta() {
    const gl = this.map.getCanvas().getContext('webgl2') ?? this.map.getCanvas().getContext('webgl');
    if (!gl) return 'desconocida';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  }

  private ajustesCongelados = false;
  destruir() {
    if (this.ajustesCongelados) congelarAjustes(false);
    this.ajustesCongelados = false;
    this.map?.remove();
    this.cont.remove();
  }
}

// Control de calidad (saltos y hervor): la misma cuenta en la página y en el servidor al unir las piezas del render en
// paralelo (servidor/calidad-video.mjs).
import {analizarCambios, combinarCalidad, fotogramasPorHoja, medirHervor, type ParteCalidad} from '../servidor/calidad-video.mjs';
export {analizarCambios, medirHervor};

export const capturarPNG = async (p: Proyecto, t: number, anchoCss: number, vista: Vista | null = null): Promise<Blob> => {
  const r = new Renderizador(p, anchoCss, vista);
  r.mapaTapado = opacidadEspacio(p, t) >= 1;
  try {
    await r.iniciar();
    await r.fotograma(t); // calentamiento: filtros de rótulos e imágenes listos
    await r.fotograma(t);
    // Diagnóstico (scripts de revisión): mirar el mapa del fotograma antes de cerrarlo.
    (window as unknown as {eeDiagnostico?: (m: unknown) => void}).eeDiagnostico?.(r.mapa);
    return await new Promise<Blob>((ok, mal) => r.lienzo.toBlob((b) => (b ? ok(b) : mal(new Error('PNG vacío'))), 'image/png'));
  } finally {
    r.destruir();
  }
};

/**
 * Varios fotogramas sueltos con un solo mapa (revisión: scripts/juez-reel.mjs). Por cada segundo, la imagen (JPEG, o
 * nada con conImagen = false) y las cajas de texto pintadas (window.eeTextosReel). Mucho más rápido que un capturarPNG
 * por fotograma, que monta y desmonta el mapa cada vez. Entre dos tiempos separados más de PASO_CONTINUO dibuja sin
 * guardar los intermedios (pasosIntermedios), como corre el vídeo.
 */
export const capturarVarios = async (p: Proyecto, tiempos: number[], anchoCss: number, conImagen = true,
  cajas: () => unknown = () => null): Promise<{t: number; url: string | null; cajas: unknown}[]> => {
  const r = new Renderizador(p, anchoCss, null);
  const res: {t: number; url: string | null; cajas: unknown}[] = [];
  try {
    await r.iniciar();
    // Calentamiento: el segundo de antes, como cada pieza del render (src/exportar.ts pieza, `calentar`). El crítico pide los
    // fotogramas en tandas de 12 (scripts/qa/critico-video.mjs): calentando en el mismo instante, cada tanda empezaba con
    // un salto de 1 s y la leyenda viva se rehacía (reel de ataque 9:16 t12, «Israel» bajaba 64 px solo en el crítico).
    let antes = Math.max(0, (tiempos[0] ?? 0) - 1);
    await r.fotograma(antes);
    for (const t of tiempos) {
      for (const ti of pasosIntermedios(antes, t, undefined, 1 / Math.max(1, p.fps))) await r.fotograma(ti);
      antes = t;
      await r.fotograma(t);
      // Pruebas (scripts/prueba-video-idiomas.mjs): mirar el mapa de cada fotograma (los rótulos que pinta MapLibre).
      (window as unknown as {eeMapaFotograma?: (m: unknown, t: number) => void}).eeMapaFotograma?.(r.mapa, t);
      res.push({t, url: conImagen ? r.lienzo.toDataURL('image/jpeg', 0.95) : null, cajas: cajas()});
    }
    return res;
  } finally {
    r.destruir();
  }
};

/**
 * Plan del obturador (src/obturador.ts) en varios instantes, dibujando solo el fotograma central de cada uno (como el
 * render): para medir el coste del desenfoque de movimiento en un vídeo sin renderizar sus subfotogramas
 * (scripts/costo-obturador.mjs). Devuelve el desplazamiento previsto (px de salida del proyecto) y sus partes.
 */
export const planesObturador = async (p: Proyecto, tiempos: number[], anchoCss: number) => {
  const r = new Renderizador(p, anchoCss, null);
  const res: {t: number; px: number; n: number; partes: {nombre: string; px: number}[]}[] = [];
  const antes = OBTURADOR_ACTIVO.si;
  OBTURADOR_ACTIVO.si = true;
  try {
    await r.iniciar();
    let previo = Math.max(0, (tiempos[0] ?? 0) - 1);
    await r.fotograma(previo);
    for (const t of tiempos) {
      for (const ti of pasosIntermedios(previo, t, undefined, 1 / Math.max(1, p.fps))) await r.fotograma(ti);
      previo = t;
      await r.fotograma(t);
      const plan = r.planMovimiento(t);
      // Los textos del instante: el relleno del acumulador no los toca (eeTextosReel da px de un cuadro de 1080 de ancho).
      const kTexto = p.ancho / 1080;
      const textos = ((globalThis as unknown as {eeTextosReel?: () => {caja?: number[]}[]}).eeTextosReel?.() ?? [])
        .filter((c) => c?.caja?.length === 4).map((c) => c.caja!.map((v) => v * kTexto) as [number, number, number, number]);
      res.push({t, px: plan.px, n: plan.n, partes: plan.partes.map((q) => ({nombre: q.nombre, px: Math.round(q.px * 100) / 100}))});
    }
    return res;
  } finally {
    OBTURADOR_ACTIVO.si = antes;
    r.destruir();
  }
};

/**
 * Hoja de contactos: varios fotogramas de la pieza en una sola imagen (con el segundo de cada uno), para que el
 * control de calidad vea la pieza entera de un vistazo. Usa un solo mapa para todos los fotogramas.
 */
export const capturarHoja = async (p: Proyecto, tiempos: number[], anchoCss: number, vista: Vista | null = null,
  anchoCelda = 640): Promise<string> => {
  const r = new Renderizador(p, anchoCss, vista);
  try {
    await r.iniciar();
    await r.fotograma(tiempos[0] ?? 0); // calentamiento
    const cols = tiempos.length <= 4 ? 2 : 3;
    const filas = Math.ceil(tiempos.length / cols);
    const altoCelda = Math.round((anchoCelda * p.alto) / p.ancho);
    const hoja = document.createElement('canvas');
    hoja.width = cols * anchoCelda;
    hoja.height = filas * altoCelda;
    const c = hoja.getContext('2d')!;
    c.fillStyle = '#111';
    c.fillRect(0, 0, hoja.width, hoja.height);
    for (const [i, t] of tiempos.entries()) {
      await r.fotograma(t);
      const x = (i % cols) * anchoCelda;
      const y = Math.floor(i / cols) * altoCelda;
      c.drawImage(r.lienzo, x, y, anchoCelda, altoCelda);
      c.fillStyle = 'rgba(0,0,0,0.65)';
      c.fillRect(x, y, 86, 30);
      c.fillStyle = '#fff';
      c.font = 'bold 18px Inter, Arial, sans-serif';
      c.fillText(`${t.toFixed(1)} s`, x + 10, y + 21);
      c.strokeStyle = '#000';
      c.strokeRect(x + 0.5, y + 0.5, anchoCelda - 1, altoCelda - 1);
    }
    return hoja.toDataURL('image/jpeg', 0.82);
  } finally {
    r.destruir();
  }
};

/** Hojas de contacto de la revisión automática: cada fotograma en miniatura, con su número y su segundo. */
export type HojasRevision = {imagenes: Blob[]; porHoja: number; columnas: number; fps: number; total: number;
  /** Cada fotograma suelto (640 px de ancho; 360 en vertical), para revisarlo uno a uno. */
  fotogramas: {nombre: string; blob: Blob}[]};

const nuevasHojas = (p: Proyecto) => {
  const vertical = p.alto > p.ancho;
  const columnas = 10;
  const porHoja = fotogramasPorHoja(p.fps); // ~2 s por hoja (10 columnas); el render en paralelo corta las piezas en múltiplos
  const filas = porHoja / columnas;
  const tw = vertical ? 108 : 192;
  const th = Math.round((tw * p.alto) / p.ancho);
  const cv = document.createElement('canvas');
  cv.width = columnas * tw;
  cv.height = filas * th;
  const c = cv.getContext('2d')!;
  const imagenes: Blob[] = [];
  const pendientes: Promise<void>[] = [];
  // Fotogramas sueltos, a tamaño de revisión (se leen bien y pesan ~40 kB).
  const fotogramas: {nombre: string; blob: Blob}[] = [];
  const fw = vertical ? 360 : 640;
  const fh = Math.round((fw * p.alto) / p.ancho);
  let llenas = 0;
  let total = 0;
  // Al llenarse, la hoja se copia a otro lienzo y se codifica aparte: la hoja de trabajo queda libre al momento.
  const volcar = () => {
    if (!llenas) return;
    const copia = document.createElement('canvas');
    copia.width = cv.width;
    copia.height = cv.height;
    copia.getContext('2d')!.drawImage(cv, 0, 0);
    const n = imagenes.length;
    imagenes.push(new Blob());
    pendientes.push(new Promise<void>((ok) => copia.toBlob((b) => {
      if (b) imagenes[n] = b;
      ok();
    }, 'image/jpeg', 0.82)));
    c.clearRect(0, 0, cv.width, cv.height);
    llenas = 0;
  };
  return {
    poner(lienzo: HTMLCanvasElement, i: number, t: number) {
      const k = llenas++;
      total = i + 1;
      const x = (k % columnas) * tw;
      const y = Math.floor(k / columnas) * th;
      c.drawImage(lienzo, x, y, tw, th);
      c.fillStyle = 'rgba(0,0,0,0.6)';
      c.fillRect(x, y, 64, 14);
      c.fillStyle = '#FFFFFF';
      c.font = '10px sans-serif';
      c.textBaseline = 'top';
      c.fillText(`${i} · ${t.toFixed(1)} s`, x + 3, y + 2);
      if (llenas === porHoja) volcar();
      const f = document.createElement('canvas');
      f.width = fw;
      f.height = fh;
      f.getContext('2d')!.drawImage(lienzo, 0, 0, fw, fh);
      const n = fotogramas.length;
      fotogramas.push({nombre: `f_${String(i + 1).padStart(4, '0')} - ${t.toFixed(2)}s.jpg`, blob: new Blob()});
      pendientes.push(new Promise<void>((ok) => f.toBlob((b) => {
        if (b) fotogramas[n].blob = b;
        ok();
      }, 'image/jpeg', 0.78)));
    },
    async cerrar() {
      volcar();
      await Promise.all(pendientes);
    },
    resultado: (): HojasRevision => ({imagenes, porHoja, columnas, fps: p.fps, total, fotogramas}),
  };
};

type Calidad = ReturnType<typeof combinarCalidad>;

/** Códec y formato del vídeo: H.264 en MP4 si se puede, si no VP9 en WebM. */
/**
 * Por defecto el codificador de la CPU (29-11, juez del PC: con el de la tarjeta, Media Foundation en Windows, el reel
 * Necoclí → ISS salió a 6,5 Mbps en rango completo, yuvj420p, con un QP que no se controla). El de la CPU (OpenH264) es
 * el mismo en todos los ordenadores y con el máster pedido topa en QP 12, casi sin pérdidas (servidor/h264-qp.mjs).
 * 'auto' (EE_RENDER_CODIFICADOR=auto) vuelve al de la tarjeta si el navegador lo ofrece.
 * `preferencia` (render en paralelo por piezas): 'software' hace que TODAS las páginas codifiquen igual (el codificador
 * de la CPU): con varias a la vez, el de la tarjeta puede quedarse sin sesiones (las GeForce admiten pocas a la vez) y
 * una pieza saldría con otro codificador y otra configuración, y las piezas no se podrían unir sin recodificar. Codificar
 * es ~1 % del fotograma (perfil: 1–10 ms frente a segundos), así que no cuesta tiempo. Con el bitrate maestro, la calidad
 * no se resiente.
 */
const elegirCodificador = async (p: Proyecto, preferencia: 'auto' | 'software' = 'software') => {
  const {CanvasSource, getFirstEncodableVideoCodec, Mp4OutputFormat, Output, WebMOutputFormat, BufferTarget} = await import('mediabunny');
  let webm = false;
  let codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], {width: p.ancho, height: p.alto});
  if (!codec) {
    webm = true;
    codec = await getFirstEncodableVideoCodec(['vp9', 'vp8', 'av1'], {width: p.ancho, height: p.alto});
  }
  if (!codec) throw new Error('Este navegador no puede codificar vídeo. Usa Chrome o Edge actualizados.');
  const plan = planExportacion(p);
  for (const a of plan.avisos) console.warn('[exportar]', a);
  // Codificador de vídeo de la tarjeta gráfica (NVENC, Quick Sync, AMF…) si el navegador lo ofrece.
  let aceleracion: 'prefer-hardware' | 'prefer-software' | 'no-preference' = 'no-preference';
  if (preferencia === 'software' && typeof VideoEncoder !== 'undefined') {
    const prueba = await VideoEncoder.isConfigSupported({codec: codec === 'avc' ? plan.avc : codec === 'vp9' ? 'vp09.00.40.08' : codec,
      width: p.ancho, height: p.alto, framerate: p.fps, hardwareAcceleration: 'prefer-software'}).catch(() => null);
    if (prueba?.supported) aceleracion = 'prefer-software';
  } else if (codec === 'avc' && typeof VideoEncoder !== 'undefined') {
    // Nivel según tamaño y fps: el 5.1 (avc1.640033) no llega a 4K/60 (hace falta el 5.2).
    const prueba = await VideoEncoder.isConfigSupported({codec: plan.avc, width: p.ancho, height: p.alto, framerate: p.fps,
      hardwareAcceleration: 'prefer-hardware'}).catch(() => null);
    if (prueba?.supported) aceleracion = 'prefer-hardware';
  }
  const c = codec;
  /** Un archivo nuevo que graba el lienzo (cada pieza del render en paralelo abre el suyo: empieza en fotograma clave). */
  const abrir = async (lienzo: HTMLCanvasElement) => {
    const formato: Mp4OutputFormat | WebMOutputFormat = webm ? new WebMOutputFormat() : new Mp4OutputFormat({fastStart: 'in-memory'});
    const output = new Output({format: formato, target: new BufferTarget()});
    const fuente = new CanvasSource(lienzo, {codec: c, bitrate: plan.bitrate, keyFrameInterval: 2, hardwareAcceleration: aceleracion});
    output.addVideoTrack(fuente, {frameRate: p.fps});
    await output.start();
    return {output, fuente, formato,
      cerrar: async () => {
        await output.finalize();
        return new Blob([(output.target as BufferTarget).buffer!], {type: formato.mimeType});
      }};
  };
  return {codec: c, codificador: aceleracion === 'prefer-hardware' ? 'hardware' : aceleracion === 'prefer-software' ? 'software' : 'automático', abrir};
};

/**
 * Control de calidad por fotograma: cada fotograma se reduce a 64 px de ancho y se compara con el anterior (un cambio
 * mucho mayor que lo normal = salto de cámara, parpadeo, tesela de golpe), el hervor (segunda diferencia a 540 px, en
 * gris: lo que parpadea sin ser movimiento) y el reflejo (cada medio segundo). Los cortes de montaje no cuentan.
 * `anotar = false` (calentamiento de una pieza del render en paralelo): solo deja el estado (fotogramas anteriores).
 */
const controlCalidad = (p: Proyecto, cortes: number[]) => {
  const mini = document.createElement('canvas');
  mini.width = 64;
  mini.height = Math.max(1, Math.round((64 * p.alto) / p.ancho));
  const mctx = mini.getContext('2d', {willReadFrequently: true})!;
  const med = document.createElement('canvas');
  med.width = 540;
  med.height = Math.max(1, Math.round((540 * p.alto) / p.ancho));
  const medCtx = med.getContext('2d', {willReadFrequently: true})!;
  let previo: Uint8ClampedArray | null = null;
  let g1: Float32Array | null = null;
  let g2: Float32Array | null = null;
  const planoDe = (tt: number) => planoEn(cortes, tt);
  const esCorte = (i: number) => i > 0 && planoDe(i / p.fps) !== planoDe((i - 1) / p.fps);
  const cadaReflejo = Math.max(1, Math.round(p.fps / 2));
  const parte = {cambios: [] as [number, number, boolean][], hervores: [] as [number, number][], reflejos: [] as {t: number; r: number; eje: number}[]};
  return {
    parte,
    medir(lienzo: HTMLCanvasElement, i: number, t: number, anotarlo = true) {
      // Una sola lectura del cuadro grande (540 px, la del hervor); la miniatura de 64 px sale de ella, ya en la CPU, sin
      // otra espera a la GPU por fotograma.
      medCtx.drawImage(lienzo, 0, 0, med.width, med.height);
      const dm = medCtx.getImageData(0, 0, med.width, med.height).data;
      mctx.drawImage(med, 0, 0, mini.width, mini.height);
      const px = mctx.getImageData(0, 0, mini.width, mini.height).data;
      if (previo && anotarlo) {
        let suma = 0;
        for (let k = 0; k < px.length; k += 4) suma += Math.abs(px[k] - previo[k]) + Math.abs(px[k + 1] - previo[k + 1]) + Math.abs(px[k + 2] - previo[k + 2]);
        parte.cambios.push([i, suma / (px.length / 4) / 3, esCorte(i)]);
      }
      previo = px.slice();
      const g = new Float32Array(med.width * med.height);
      for (let k = 0, j = 0; k < dm.length; k += 4, j++) g[j] = 0.299 * dm[k] + 0.587 * dm[k + 1] + 0.114 * dm[k + 2];
      // La segunda diferencia usa los fotogramas i−2, i−1 e i: si hay un corte entre ellos, no es hervor.
      if (anotarlo && g1 && g2 && !esCorte(i) && !esCorte(i - 1)) {
        let suma = 0;
        for (let j = 0; j < g.length; j++) suma += Math.abs(g[j] - 2 * g1[j] + g2[j]);
        parte.hervores.push([i, suma / g.length]);
      }
      if (anotarlo && i % cadaReflejo === 0) {
        const m = medirReflejo(g, med.width, med.height);
        if (esReflejo(m)) parte.reflejos.push({t: +t.toFixed(2), r: m.r, eje: m.eje});
      }
      g2 = g1;
      g1 = g;
    },
    /** Lo anotado hasta aquí (con los registros de rótulos tapados) y vacía la cuenta para la pieza siguiente. */
    tomar(): ParteCalidad {
      const r = {...parte, tapadas: [...registroTapadas.values()].map((x) => ({...x})), bajoPanel: [...registroBajoPanel.values()].map((x) => ({...x}))};
      parte.cambios = [];
      parte.hervores = [];
      parte.reflejos = [];
      registroTapadas.clear();
      registroBajoPanel.clear();
      return r;
    },
  };
};

/**
 * Dibuja los fotogramas [desde, hasta) y los graba en `fuente`: desenfoque de movimiento (si lo pide), control de
 * calidad, hojas de contactos y codificación en paralelo con el dibujo del siguiente. Lo usan el vídeo de un tirón
 * (exportarVideo) y cada pieza del render en paralelo (abrirSesionPiezas): el mismo bucle, la misma imagen.
 */
/**
 * Cajas del motor por segundo entero (23-11, juez del PC sobre el MP4, render 1129): el juez de entrega en el PC juzga los
 * fotogramas del MP4 (ffmpeg, 1 por segundo) y no sabía dónde estaban los textos ni los sujetos 3D; el vapor de la captura
 * (t31 → t32, 16:9) contaba como «sujeto» que crece ×3,3 y las placas de texto pesaban en el relieve (paso-banda). En local
 * el crítico las tiene (eeFotosCritico → fotos.json), así que «aquí no se reproducía». El render guarda las del fotograma
 * de cada segundo entero (el que saca `ffmpeg -vf fps=1`) con las mismas funciones que el crítico (src/reel.ts, px de un
 * cuadro de 1080 de ancho) y el servidor las deja en informe.json → `cajas` (execution/juez_entrega.py --cajas).
 */
export type CajasSegundo = {t: number; cajas: {caja: number[]; texto: string; tipo?: string}[]; sujetos: {caja: number[]; texto: string; traza?: number[][]}[]};
export const cajasDelFotograma = (t: number): CajasSegundo => {
  const g = globalThis as unknown as {eeTextosReel?: () => {caja?: number[]; texto?: string; tipo?: string}[]; eeSujetosReel?: () => {caja?: number[]; texto?: string; traza?: number[][]}[]};
  const textos = (g.eeTextosReel?.() ?? []).filter((c) => c?.caja && String(c.texto ?? '').trim());
  const sujetos = (g.eeSujetosReel?.() ?? []).filter((c) => c?.caja);
  return {t: +t.toFixed(3),
    cajas: textos.map((c) => ({caja: c.caja!, texto: String(c.texto).slice(0, 40), ...(c.tipo ? {tipo: c.tipo} : {})})),
    sujetos: sujetos.map((c) => ({caja: c.caja!, texto: String(c.texto ?? '').slice(0, 40), ...(c.traza?.length ? {traza: c.traza} : {})}))};
};

const grabarFotogramas = async (r: Renderizador, p: Proyecto, desdeF: number, hastaF: number, fuente: {add: (t: number, d: number) => Promise<void>},
  cc: ReturnType<typeof controlCalidad>, hojas: ReturnType<typeof nuevasHojas>, alFotograma: (i: number) => void, cancelado: () => boolean,
  alCancelar: () => Promise<void>, cajas?: CajasSegundo[]) => {
  // Desenfoque de movimiento real (src/obturador.ts, 23-12): obturador de 180°, N subfotogramas por fotograma según el
  // desplazamiento previsto en pantalla (≤ 1,5 px entre dos muestras, de 1 a 16), acumulados en coma flotante y una sola
  // conversión a 8 bits; con N > 1, subpíxel de Halton en las capas Three.js. Antes: 3 vistas fijas sumadas en un lienzo de
  // 8 bits con globalAlpha (3 copias separadas en un barrido rápido, redondeo en cada paso).
  const conObturador = Boolean(p.opciones.desenfoqueMovimiento);
  OBTURADOR_ACTIVO.si = conObturador;
  const porSegundo = Math.max(1, Math.round(p.fps));
  const acum = conObturador ? acumulador(p.ancho * p.alto * 4) : null;
  const lctx = r.lienzo.getContext('2d')!;
  const antiguo = typeof location !== 'undefined' && new URLSearchParams(location.search).get('obturador') === 'antiguo';
  const limitesPlano = (t: number) => r.limitesPlano(t);
  const registro = (globalThis as unknown as {eeObturador?: {i: number; t: number; n: number; px: number; partes: {nombre: string; px: number}[]}[]}).eeObturador ??= [];
  let codificando: Promise<void> | null = null;
  for (let i = desdeF; i < hastaF; i++) {
    if (cancelado()) {
      codificando?.catch(() => {});
      await alCancelar();
      throw new Error('Exportación cancelada');
    }
    const t = i / p.fps;
    const a = performance.now();
    if (antiguo) {
      // Malo conocido (?obturador=antiguo, solo para medir: lámina y calibración de FANTASMA): 3 vistas fijas en 8 bits.
      const vistas: Uint8ClampedArray[] = [];
      for (const ts of instantesObturador(t, 3, p.fps, ...limitesPlano(t))) {
        await r.fotograma(ts);
        vistas.push(lctx.getImageData(0, 0, p.ancho, p.alto).data);
      }
      const img = lctx.createImageData(p.ancho, p.alto);
      img.data.set(acumulacionAntigua(vistas));
      lctx.putImageData(img, 0, 0);
    } else if (conObturador) {
      // La muestra central (t, sin subpíxel) primero: el plan sale del estado de este instante (lo que las capas registran al
      // dibujarlo), no del fotograma anterior. Si hay movimiento, las demás muestras y la media en coma flotante.
      await r.fotograma(t);
      const plan = r.planMovimiento(t);
      // Los textos del instante: el relleno del acumulador no los toca (eeTextosReel da px de un cuadro de 1080 de ancho).
      const kTexto = p.ancho / 1080;
      const textos = ((globalThis as unknown as {eeTextosReel?: () => {caja?: number[]}[]}).eeTextosReel?.() ?? [])
        .filter((c) => c?.caja?.length === 4).map((c) => c.caja!.map((v) => v * kTexto) as [number, number, number, number]);
      registro.push({i, t, n: plan.n, px: +plan.px.toFixed(2), partes: plan.partes.map((x) => ({nombre: x.nombre, px: +x.px.toFixed(2)}))});
      anotar(`subfotogramas=${plan.n}`, 0);
      if (plan.n > 1) {
        // Las vistas se quedan dentro del plano del fotograma (no se mezclan dos planos en un corte).
        const tiempos = instantesObturador(t, plan.n, p.fps, ...limitesPlano(t));
        const jit = jitterConCentro(plan.n);
        const c = (plan.n - 1) / 2;
        acum!.reiniciar();
        if (tiempos[c] === t) acum!.sumar(lctx.getImageData(0, 0, p.ancho, p.alto).data);
        // Subpíxel en recorte (NDC): ±0,5 px de salida del cuadro del mapa.
        const W = r.mapa.getCanvas().width, H = r.mapa.getCanvas().height, ss = W / p.ancho;
        try {
          for (let k = 0; k < tiempos.length; k++) {
            if (k === c && tiempos[c] === t) continue;
            JITTER_3D.x = (2 * jit[k][0] * ss) / W;
            JITTER_3D.y = (2 * jit[k][1] * ss) / H;
            await r.fotograma(tiempos[k]);
            acum!.sumar(lctx.getImageData(0, 0, p.ancho, p.alto).data);
          }
        } finally {
          JITTER_3D.x = JITTER_3D.y = 0;
        }
        const img = lctx.createImageData(p.ancho, p.alto);
        // Con el tope de vistas, el hueco entre copias se rellena en lo que se mueve (src/obturador.ts, acumulador).
        acum!.resolver(img.data, p.ancho, plan.px / plan.n, textos);
        lctx.putImageData(img, 0, 0);
      }
    } else {
      await r.fotograma(t);
    }
    if (cajas && i % porSegundo === 0) { try { cajas.push(cajasDelFotograma(t)); } catch { /* sin reel: sin cajas */ } }
    const a2 = performance.now();
    anotar('fotogramaTotal', a2 - a);
    cc.medir(r.lienzo, i, t);
    const a3 = performance.now();
    anotar('analisisCalidad', a3 - a2);
    hojas.poner(r.lienzo, i, t);
    const b = performance.now();
    anotar('hojas', b - a3);
    // Codificación en paralelo: el cuadro se captura ya (VideoSample copia el lienzo al llamar a add) y el codificador
    // trabaja mientras se dibuja el siguiente; solo se espera a la entrega anterior (contrapresión del codificador).
    if (codificando) await codificando;
    codificando = fuente.add(t, 1 / p.fps);
    anotar('codificar', performance.now() - b);
    console.debug(`[exportar] f${i} render ${(b - a).toFixed(0)} ms · codificar ${(performance.now() - b).toFixed(0)} ms`);
    alFotograma(i);
    // Diagnóstico (scripts de rendimiento): comparar los fotogramas exactos antes y después de un cambio.
    await (window as unknown as {eeCuadro?: (c: HTMLCanvasElement, i: number) => Promise<void>}).eeCuadro?.(r.lienzo, i);
  }
  if (codificando) await codificando;
  await hojas.cerrar();
};

export const exportarVideo = async (
  p: Proyecto, anchoCss: number, progreso: Progreso, cancelado: () => boolean, vista: Vista | null = null,
): Promise<{blob: Blob; extension: string; codec: string; calidad: Calidad; tarjeta: string; codificador: string; hojas: HojasRevision; cajas: CajasSegundo[]}> => {
  const r = new Renderizador(p, anchoCss, vista);
  r.videoFinal = true;
  try {
    progreso(0, 1, 'Cargando mapa'); // main.ts muestra esta fase sin contar fotogramas
    await r.iniciar();
    const cod = await elegirCodificador(p);
    const archivo = await cod.abrir(r.lienzo);
    const tarjeta = r.tarjeta();
    console.log(`[exportar] tarjeta: ${tarjeta} · codificador: ${cod.codificador}`);
    const total = Math.max(1, Math.round(p.duracion * p.fps));
    // Fotograma de calentamiento (se descarta): los filtros de rótulos y las imágenes se aplican en el primer
    // pase, y sin él el primer fotograma del vídeo salía con rótulos que no tocaban.
    await r.fotograma(0);
    const cc = controlCalidad(p, r.cortes);
    registroTapadas.clear();
    registroBajoPanel.clear();
    // Revisión automática: TODOS los fotogramas, en miniatura, en hojas de contacto (2 s por hoja: 10 × 6 a 30 fps)
    // con el número y el segundo de cada uno. El chat las mira enteras antes de entregar el vídeo (revisar_video).
    const hojas = nuevasHojas(p);
    // Diagnóstico (revisión por tramos en paralelo): ?desdeF=&hastaF= renderiza solo esos fotogramas.
    const qf = new URLSearchParams(location.search);
    const desdeF = Math.max(0, Number(qf.get('desdeF')) || 0);
    const hastaF = Math.min(total, Number(qf.get('hastaF')) || total);
    // Teselas de toda la trayectoria (del tramo a renderizar) antes de empezar, solo con ?precarga=1: medido con red lenta
    // simulada (400 ms, 3 Mb/s) el fotograma esperaba un 9 % menos pero el recorrido costó más de lo que ahorró en 2 s de vídeo.
    if (qf.get('precarga') === '1') await r.precargarTrayectoria(progreso, {desdeF, hastaF});
    if (desdeF > 0) await r.fotograma(desdeF / p.fps); // calienta el tramo como el fotograma 0
    const cajas: CajasSegundo[] = [];
    await grabarFotogramas(r, p, desdeF, hastaF, archivo.fuente, cc, hojas, (i) => progreso(i + 1, total, 'Renderizando'), cancelado,
      () => archivo.output.cancel(), cajas);
    progreso(total, total, 'Cerrando archivo');
    const blob = await archivo.cerrar();
    return {blob, extension: archivo.formato.fileExtension, codec: cod.codec, calidad: combinarCalidad([cc.tomar()], p.fps), tarjeta,
      codificador: cod.codificador, hojas: hojas.resultado(), cajas};
  } finally {
    r.destruir();
  }
};

/** Resultado de una pieza del render en paralelo (el servidor une los vídeos y combina calidad y hojas). */
export type ResultadoPieza = {blob: Blob; extension: string; codec: string; codificador: string; tarjeta: string; calidad: ParteCalidad;
  hojas: HojasRevision; calentados: number; cajas: CajasSegundo[]};

/**
 * Render en paralelo por piezas (servidor/render.mjs, servidor/tramos.mjs): un solo mapa por página y una pieza
 * [desde, hasta) tras otra, cada una en su propio archivo que empieza en fotograma clave. Si la pieza sigue a la
 * anterior, el mapa, los rótulos y el control de calidad siguen como en el vídeo de un tirón. Si no (primera pieza de la
 * página, pieza robada a otra página o reintento), se CALIENTA: se dibujan sin grabar los `calentar` fotogramas de antes
 * (1 s), con su control de calidad, para que el estado que pasa de un fotograma a otro (sitio de los rótulos, fundidos,
 * esquina de la leyenda, fotogramas anteriores del hervor) sea el de la página única. Desde el fotograma 0, como
 * exportarVideo: un fotograma 0 de calentamiento.
 */
export const abrirSesionPiezas = async (p: Proyecto, anchoCss: number, vista: Vista | null = null, codificador: 'auto' | 'software' = 'software') => {
  const r = new Renderizador(p, anchoCss, vista);
  r.videoFinal = true;
  try {
    await r.iniciar();
  } catch (e) {
    r.destruir();
    throw e;
  }
  const cod = await elegirCodificador(p, codificador);
  const tarjeta = r.tarjeta();
  console.log(`[exportar] pieza · tarjeta: ${tarjeta} · codificador: ${cod.codificador}`);
  const cc = controlCalidad(p, r.cortes);
  let siguiente = -1;
  return {
    tarjeta, codificador: cod.codificador,
    async pieza(desde: number, hasta: number, alFotograma: (hechos: number) => void, cancelado: () => boolean, calentar = Math.round(p.fps)): Promise<ResultadoPieza> {
      let calentados = 0;
      if (desde !== siguiente) {
        siguiente = -1;
        const s = Math.max(0, desde - calentar);
        await r.fotograma(s / p.fps); // como el fotograma de calentamiento de exportarVideo
        for (let i = s; i < desde; i++) {
          if (cancelado()) throw new Error('Exportación cancelada');
          await r.fotograma(i / p.fps);
          cc.medir(r.lienzo, i, i / p.fps, false);
          calentados++;
          alFotograma(0); // latido: el servidor sabe que la página sigue viva mientras calienta
        }
      }
      cc.tomar(); // lo del calentamiento (y de los registros de rótulos) no cuenta
      const archivo = await cod.abrir(r.lienzo);
      const hojas = nuevasHojas(p);
      const cajas: CajasSegundo[] = [];
      await grabarFotogramas(r, p, desde, hasta, archivo.fuente, cc, hojas, (i) => alFotograma(i - desde + 1), cancelado,
        () => archivo.output.cancel(), cajas);
      const blob = await archivo.cerrar();
      siguiente = hasta;
      return {blob, extension: archivo.formato.fileExtension, codec: cod.codec, codificador: cod.codificador, tarjeta,
        calidad: cc.tomar(), hojas: hojas.resultado(), calentados, cajas};
    },
    cerrar: () => r.destruir(),
  };
};

/** Diagnóstico: estado del mapa de exportación tras pintar el fotograma t. */
export const diagnosticar = async (p: Proyecto, t: number, anchoCss: number) => {
  const r = new Renderizador(p, anchoCss);
  try {
    await r.iniciar();
    await r.fotograma(t);
    return r.estado();
  } finally {
    r.destruir();
  }
};
