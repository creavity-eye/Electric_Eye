// Edificios alrededor de un blanco de combate urbano leídos de los DATOS (las teselas z14 de la fuente de la ciudad, pedidas
// aparte), no de lo que el mapa tenga cargado: querySourceFeatures devuelve lo de las teselas de la vista, cuyo nivel y recorte
// dependen del encuadre (un edificio podía faltar o venir partido por el borde de la tesela), y el edificio elegido cambiaba
// según el primer fotograma. Así el mismo blanco da siempre el mismo edificio (src/capa-ataques.ts, ajustarAEdificio).
import {VectorTile} from '@mapbox/vector-tile';
import {PbfReader} from 'pbf';

/** Nivel de las teselas: el máximo de OpenMapTiles (donde están todas las huellas de los edificios). */
export const ZOOM_EDIFICIOS = 14;
export type EdificioBlanco = {props: Record<string, unknown>; geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon};

let buscador: ((url: string) => Promise<Response>) | null = null;
/** Para los bancos con un protocolo propio (osmlocal://…): cómo leer sus teselas. */
export const fijarBuscadorEdificios = (f: ((url: string) => Promise<Response>) | null) => {
  buscador = f;
};

const teselas = new Map<string, EdificioBlanco[] | 'pidiendo' | 'error'>();

const tesela = (lon: number, lat: number, z: number) => {
  const n = 2 ** z;
  const s = Math.sin((lat * Math.PI) / 180);
  return [Math.floor(((lon + 180) / 360) * n), Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n)] as const;
};

/** Teselas z14 que cubren un cuadrado de ±r metros alrededor del punto. */
export const teselasAlrededor = (lon: number, lat: number, r: number) => {
  const dLat = r / 110540, dLon = r / (111320 * Math.cos((lat * Math.PI) / 180));
  const [x0, y0] = tesela(lon - dLon, lat + dLat, ZOOM_EDIFICIOS);
  const [x1, y1] = tesela(lon + dLon, lat - dLat, ZOOM_EDIFICIOS);
  const out: [number, number, number][] = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push([ZOOM_EDIFICIOS, x, y]);
  return out;
};

/** Capa building de una tesela MVT en lon/lat. */
export const edificiosDeTesela = (datos: ArrayBuffer | Uint8Array, [z, x, y]: readonly [number, number, number]): EdificioBlanco[] => {
  const vt = new VectorTile(new PbfReader(datos instanceof Uint8Array ? datos : new Uint8Array(datos)));
  const l = vt.layers.building;
  const out: EdificioBlanco[] = [];
  if (!l) return out;
  for (let i = 0; i < l.length; i++) {
    const f = l.feature(i);
    const g = f.toGeoJSON(x, y, z).geometry;
    if (g.type === 'Polygon' || g.type === 'MultiPolygon') out.push({props: f.properties as Record<string, unknown>, geometry: g});
  }
  return out;
};

/**
 * Edificios de las teselas z14 alrededor del punto (±r m) con la plantilla `{z}/{x}/{y}` de la fuente. Sincrónica: si falta
 * alguna tesela, la pide y devuelve 'esperar'; si alguna falló (sin red), 'error' (el que llama usa lo cargado en el mapa).
 */
export const edificiosAlrededor = (plantilla: string, lon: number, lat: number, r: number): EdificioBlanco[] | 'esperar' | 'error' => {
  // Un protocolo propio de MapLibre (los bancos sintéticos) no se puede pedir con fetch: sin buscador, lo cargado en el mapa.
  const buscar = buscador ?? (/^(https?:)?\/\//.test(plantilla) || plantilla.startsWith('/') ? (u: string) => fetch(u) : null);
  if (!buscar) return 'error';
  const out: EdificioBlanco[] = [];
  let falta = false, fallo = false;
  for (const t of teselasAlrededor(lon, lat, r)) {
    const url = plantilla.replace('{z}', String(t[0])).replace('{x}', String(t[1])).replace('{y}', String(t[2]));
    const v = teselas.get(url);
    if (v === undefined) {
      teselas.set(url, 'pidiendo');
      buscar(url)
        .then(async (res) => {
          if (res.status === 204 || res.status === 404) return teselas.set(url, []); // tesela vacía (mar, campo)
          if (!res.ok) throw new Error(`${res.status}`);
          teselas.set(url, edificiosDeTesela(await res.arrayBuffer(), t));
        })
        .catch((e) => {
          console.warn('[edificios-blanco]', url, e);
          teselas.set(url, 'error');
        });
      falta = true;
    } else if (v === 'pidiendo') falta = true;
    else if (v === 'error') fallo = true;
    else out.push(...v);
  }
  return fallo ? 'error' : falta ? 'esperar' : out;
};

/** Solo pruebas: vacía la caché. */
export const olvidarEdificios = () => teselas.clear();
