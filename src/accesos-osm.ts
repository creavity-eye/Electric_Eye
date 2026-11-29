// Carretera de acceso de una plataforma de lanzamiento (auditor 13-11: «sin accesos»). Nada de vías inventadas en la pieza
// (crítico 11-11: una recta de kilómetros por el bosque no es real): el acceso sale del claro hacia la vía REAL de
// OpenStreetMap más cercana (capa transportation de las teselas z14 de OpenFreeMap, esquema OpenMapTiles) y la empalma con
// una curva suave. Si no hay vía a menos de RADIO_ACCESO, no se pinta acceso (y se dice en la consola).
// Referentes: el LC-39A (Sentinel-2, 2026) tiene camino perimetral y dos accesos asfaltados de ~8 m con arcenes de grava;
// Starbase, la carretera estatal 4 pegada al recinto.
import {VectorTile} from '@mapbox/vector-tile';
import {PbfReader} from 'pbf';

export type Via = {clase: string; puntos: [number, number][]};
/** Distancia máxima (m) a la que se busca una vía real para empalmar. */
export const RADIO_ACCESO = 4000;
const ZOOM = 14;
const URL_TILEJSON = 'https://tiles.openfreemap.org/planet';
/** Clases de OpenMapTiles por las que puede entrar un camión (sin sendas, raíles ni ferris). */
const CLASES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'track'];

let plantilla: Promise<string> | null = null;
const plantillaTeselas = () => plantilla ??= fetch(URL_TILEJSON).then(async (r) => {
  if (!r.ok) throw new Error(`${URL_TILEJSON}: ${r.status}`);
  const j = (await r.json()) as {tiles?: string[]};
  if (!j.tiles?.[0]) throw new Error('TileJSON sin tiles');
  return j.tiles[0];
}).catch((e) => { plantilla = null; throw e; });

const tesela = (lon: number, lat: number) => {
  const n = 2 ** ZOOM, s = Math.sin((lat * Math.PI) / 180);
  return [Math.floor(((lon + 180) / 360) * n), Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n)] as const;
};

/** Vías de una tesela MVT (lon/lat). */
export const viasDeTesela = (datos: ArrayBuffer | Uint8Array, x: number, y: number): Via[] => {
  const vt = new VectorTile(new PbfReader(datos instanceof Uint8Array ? datos : new Uint8Array(datos)));
  const l = vt.layers.transportation;
  const out: Via[] = [];
  if (!l) return out;
  for (let i = 0; i < l.length; i++) {
    const f = l.feature(i);
    const p = f.properties as Record<string, unknown>;
    const clase = String(p.class ?? '');
    if (!CLASES.includes(clase) || p.brunnel === 'tunnel' || p.brunnel === 'bridge') continue;
    const g = f.toGeoJSON(x, y, ZOOM).geometry;
    const lineas = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
    for (const c of lineas) if (c.length >= 2) out.push({clase, puntos: c.map(([a, b]) => [a, b] as [number, number])});
  }
  return out;
};

const cache = new Map<string, Via[] | Promise<Via[]>>();
const clave = (lon: number, lat: number) => `${lon.toFixed(5)},${lat.toFixed(5)}`;

/** Descarga (una vez) las vías a ±RADIO_ACCESO del punto. Nunca falla: sin red, ninguna vía. */
export const precargarAccesos = (lon: number, lat: number): Promise<Via[]> => {
  const k = clave(lon, lat);
  const v = cache.get(k);
  if (v) return Promise.resolve(v);
  const p = (async () => {
    try {
      const url = await plantillaTeselas();
      const dLat = RADIO_ACCESO / 110540, dLon = RADIO_ACCESO / (111320 * Math.cos((lat * Math.PI) / 180));
      const [x0, y0] = tesela(lon - dLon, lat + dLat), [x1, y1] = tesela(lon + dLon, lat - dLat);
      const pedidos: Promise<Via[]>[] = [];
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const u = url.replace('{z}', String(ZOOM)).replace('{x}', String(x)).replace('{y}', String(y));
        pedidos.push(Promise.race([
          // Con su propia señal: a los 15 s se corta de verdad (y suelta su turno en la cola del render, src/cola-red.ts).
          fetch(u, {signal: AbortSignal.timeout(15000)}).then(async (r) => (r.ok ? viasDeTesela(await r.arrayBuffer(), x, y) : [])),
          new Promise<Via[]>((ok) => setTimeout(() => ok([]), 15000)),
        ]).catch(() => []));
      }
      const vias = (await Promise.all(pedidos)).flat();
      cache.set(k, vias);
      return vias;
    } catch (e) {
      console.warn('[accesos-osm] sin vías de OSM:', e);
      cache.set(k, []);
      return [];
    }
  })();
  cache.set(k, p);
  return p;
};

/** Vías ya descargadas alrededor del punto, o null si aún no están. */
export const viasCercanas = (lon: number, lat: number): Via[] | null => {
  const v = cache.get(clave(lon, lat));
  return Array.isArray(v) ? v : null;
};

/** Para el render (src/exportar.ts): las vías de cada sitio de lanzamiento del proyecto, antes del primer fotograma. */
export const precargarAccesosProyecto = async (p: {elementos?: unknown[]}) => {
  const sitios = (p.elementos ?? []).filter((e): e is {modo: string; origen: [number, number]} =>
    (e as {modo?: string}).modo === 'lanzamiento' && Array.isArray((e as {origen?: unknown}).origen));
  await Promise.all(sitios.map((e) => precargarAccesos(e.origen[0], e.origen[1])));
};

/**
 * Trazado del acceso en metros locales (x este, y norte, origen en la mesa): de la puerta del claro a la vía real más
 * cercana, por una curva de Bézier que sale perpendicular al claro y entra en la vía con un ángulo suave. `aLocal` pasa
 * de lon/lat a metros locales; `puerta(dirX, dirY)` da el punto del borde del claro en esa dirección.
 */
export const trazarAcceso = (vias: Via[], aLocal: (p: [number, number]) => [number, number],
  puerta: (dx: number, dy: number) => [number, number], paso = 6) => {
  let mejor: {d: number; p: [number, number]; t: [number, number]} | null = null;
  for (const v of vias) {
    const q = v.puntos.map(aLocal);
    for (let i = 0; i + 1 < q.length; i++) {
      const [a, b] = [q[i], q[i + 1]];
      const ab = [b[0] - a[0], b[1] - a[1]], L2 = ab[0] ** 2 + ab[1] ** 2;
      if (L2 < 1e-6) continue;
      const u = Math.max(0, Math.min(1, -(a[0] * ab[0] + a[1] * ab[1]) / L2));
      const p: [number, number] = [a[0] + ab[0] * u, a[1] + ab[1] * u];
      const d = Math.hypot(p[0], p[1]);
      // Una vía real que ya llega al claro (Necoclí: la pista de OSM acaba a ~150 m de la mesa) ES el acceso: no se añade otro.
      if (d < 300) return {puntos: [] as [number, number][], largo: 0, via: p, existente: true};
      if (d > RADIO_ACCESO) continue;
      if (!mejor || d < mejor.d) { const l = Math.sqrt(L2); mejor = {d, p, t: [ab[0] / l, ab[1] / l]}; }
    }
  }
  if (!mejor) return null;
  const g = puerta(mejor.p[0] / mejor.d, mejor.p[1] / mejor.d);
  const n = [mejor.p[0] / mejor.d, mejor.p[1] / mejor.d];
  const D = Math.hypot(mejor.p[0] - g[0], mejor.p[1] - g[1]);
  // Entrada en la vía: por el lado de la tangente que mira hacia la puerta, a 45° como un cruce real en T suavizado.
  const haciaG = [g[0] - mejor.p[0], g[1] - mejor.p[1]];
  const sgn = haciaG[0] * mejor.t[0] + haciaG[1] * mejor.t[1] >= 0 ? 1 : -1;
  const nl = Math.hypot(haciaG[0], haciaG[1]) || 1;
  const e = [(haciaG[0] / nl + sgn * mejor.t[0] * 0.4), (haciaG[1] / nl + sgn * mejor.t[1] * 0.4)];
  const c1: [number, number] = [g[0] + n[0] * D * 0.4, g[1] + n[1] * D * 0.4];
  const c2: [number, number] = [mejor.p[0] + e[0] * D * 0.3, mejor.p[1] + e[1] * D * 0.3];
  const n0 = Math.max(4, Math.ceil(D / paso));
  const pts: [number, number][] = [];
  for (let i = 0; i <= n0; i++) {
    const t = i / n0, s = 1 - t;
    pts.push([s * s * s * g[0] + 3 * s * s * t * c1[0] + 3 * s * t * t * c2[0] + t * t * t * mejor.p[0],
      s * s * s * g[1] + 3 * s * s * t * c1[1] + 3 * s * t * t * c2[1] + t * t * t * mejor.p[1]]);
  }
  return {puntos: pts, largo: D, via: mejor.p, existente: false};
};
