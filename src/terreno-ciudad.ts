// Altura del terreno (relieve 3D de MapLibre) para las capas Three.js de la ciudad: edificios, puentes, árboles y vida
// de calle se apoyan en él. Se lee la elevación del DEM al nivel de detalle más fino (z13, el máximo de la fuente
// dem-3d), no la del terreno «tal como se dibuja»: así no cambia con la cámara ni con el nivel de detalle que pinta
// MapLibre en cada fotograma (el vídeo sale igual), y al llegar una tesela del DEM se sube la versión para que cada
// capa vuelva a leer sus alturas. Incluye la exageración del relieve, como MapLibre.
import type {Map as MapLibre} from 'maplibre-gl';
import {LngLat, MercatorCoordinate} from 'maplibre-gl';

type Terreno = {getElevationForLngLatZoom?: (ll: LngLat, z: number) => number; tileManager?: {maxzoom?: number}};

const versiones = new WeakMap<MapLibre, {v: number; quitar: () => void}>();

/** ¿Hay relieve 3D en el mapa? */
export const hayTerreno = (map: MapLibre) => Boolean(map.getTerrain());

/** Versión del DEM cargado: cambia cada vez que llega una tesela de la fuente del relieve. */
export const versionTerreno = (map: MapLibre) => {
  let e = versiones.get(map);
  if (!e) {
    const st = {v: 1, quitar: () => {}};
    const alCargar = (ev: {sourceId?: string; tile?: unknown}) => {
      const fuente = map.getTerrain()?.source;
      if (ev.tile && fuente && ev.sourceId === fuente) st.v++;
    };
    map.on('sourcedata', alCargar);
    st.quitar = () => map.off('sourcedata', alCargar);
    versiones.set(map, st);
    e = st;
  }
  return map.getTerrain() ? e.v : 0;
};

/** Elevación (m, con la exageración) en lon/lat; 0 sin relieve. */
export const elevacion = (map: MapLibre, lng: number, lat: number) => {
  if (!map.getTerrain()) return 0;
  const t = (map as unknown as {terrain?: Terreno}).terrain;
  const ll = new LngLat(lng, lat);
  try {
    if (t?.getElevationForLngLatZoom) return t.getElevationForLngLatZoom(ll, Math.min(13, t.tileManager?.maxzoom ?? 13)) || 0;
  } catch {
    /* tesela sin datos: abajo */
  }
  return map.queryTerrainElevation(ll) ?? 0;
};

/** Elevación en coordenadas Mercator. */
export const elevacionMerc = (map: MapLibre, mx: number, my: number) => {
  const ll = new MercatorCoordinate(mx, my, 0).toLngLat();
  return elevacion(map, ll.lng, ll.lat);
};

/**
 * Rejilla de alturas sobre una zona en metros locales (origen Mercator ox, oy; s unidades Mercator por metro; y al
 * norte), muestreada una vez y leída con interpolación bilineal: miles de consultas por fotograma (coches, peatones)
 * sin tocar el DEM.
 */
export class RejillaTerreno {
  private z: Float32Array;
  private nx: number;
  private ny: number;
  readonly activa: boolean;
  constructor(map: MapLibre | null, private o: {ox: number; oy: number; s: number}, private x0: number, private y0: number,
    x1: number, y1: number, private paso: number) {
    this.activa = Boolean(map?.getTerrain());
    this.nx = this.activa ? Math.max(2, Math.ceil((x1 - x0) / paso) + 1) : 1;
    this.ny = this.activa ? Math.max(2, Math.ceil((y1 - y0) / paso) + 1) : 1;
    this.z = new Float32Array(this.nx * this.ny);
    if (!this.activa || !map) return;
    for (let j = 0; j < this.ny; j++) {
      for (let i = 0; i < this.nx; i++) {
        const x = x0 + i * paso, y = y0 + j * paso;
        this.z[j * this.nx + i] = elevacionMerc(map, o.ox + x * o.s, o.oy - y * o.s);
      }
    }
  }
  /** Altura en (x, y) metros locales (0 sin relieve). */
  en(x: number, y: number) {
    if (!this.activa) return 0;
    const fx = Math.min(this.nx - 1.0001, Math.max(0, (x - this.x0) / this.paso));
    const fy = Math.min(this.ny - 1.0001, Math.max(0, (y - this.y0) / this.paso));
    const i = Math.floor(fx), j = Math.floor(fy);
    const a = fx - i, b = fy - j;
    const z = this.z, n = this.nx;
    return (z[j * n + i] * (1 - a) + z[j * n + i + 1] * a) * (1 - b) + (z[(j + 1) * n + i] * (1 - a) + z[(j + 1) * n + i + 1] * a) * b;
  }
}
