// Plano lejano de la cámara de seguimiento a gran altitud (Starship por encima de ~110 km, src/mision-starship.ts).
// Con el centro de la vista levantado a la altitud del vehículo (src/camara.ts, ponerVista con elevación), MapLibre calcula el
// plano lejano con un horizonte de cámara a ras de suelo: el suelo del fondo del cuadro queda más allá, las teselas que lo
// cruzan se descartan enteras (prueba de la pirámide de visión) y en su sitio salía el fondo del mapa, con bordes rectos de
// tesela. Aquí, en cada cambio de vista con el centro alto, se toma el plano lejano automático y se alarga hasta el punto donde
// el rayo más alto del cuadro toca el nivel del mar (o hasta el horizonte de la Tierra, si no lo toca). No toca la cámara: solo
// el recorte de profundidad del mismo encuadre.
import type {Map as MapLibre} from 'maplibre-gl';

/** Por encima de esta elevación del centro (m) se amplía el plano lejano. */
const UMBRAL_M = 20000;
const R_TIERRA = 6371000;

type Transformada = {
  farZ: number; nearZ: number; pitch: number; fov: number; cameraToCenterDistance: number;
  pixelsPerMeter?: number; _helper?: {_pixelPerMeter?: number};
  overrideNearFarZ: (n: number, f: number) => void; clearNearFarZOverride: () => void;
};

const marcados = new WeakSet<MapLibre>();

/**
 * Nivel de las teselas con el centro levantado. A esta inclinación (60°) MapLibre usa UN solo nivel en todo el cuadro, el
 * del zoom del centro, y con el plano lejano hasta el horizonte pedía el suelo entero a ese nivel (relieve z9: 212 teselas a
 * 156 km; a 179 km, miles, ~25 min por fotograma en SwiftShader; y la batimetría en cientos de teselas pequeñas, alguna sin
 * llegar a tiempo: el escalón con forma de tesela). Mientras el centro está alto: nivel variable por tesela (como con
 * relieve 3D) y, en la fórmula de MapLibre, la distancia vertical a cada tesela medida desde el SUELO y no desde el centro
 * levantado (si no, el suelo bajo la nave le parece a pocos km): lo lejano baja de nivel como se ve.
 */
type ZoomTesela = ((zCentro: number, d2d: number, dz: number, dCentro3d: number, fov: number) => number) & {eeAltura?: boolean};
/** El de MapLibre por defecto (createCalculateTileZoomFunction(9.314, 3) de maplibre-gl 6, que no se exporta), copiado. */
const ZOOM_POR_DEFECTO: ZoomTesela = (() => {
  const rad = (g: number) => (g * Math.PI) / 180, HORIZONTE = 89.25, NIVELES = 9.314, RAZON = 3;
  const integral = (p: number, x1: number, x2: number) => {
    let s = 0;
    const dx = (x2 - x1) / 10;
    for (let i = 0; i < 10; i++) s += dx * Math.pow(Math.cos(x1 + ((i + 0.5) / 10) * (x2 - x1)), p);
    return s;
  };
  return (zc: number, d2d: number, dz: number, dc: number, fov: number) => {
    const p = 2 * ((NIVELES - 1) / Math.log2(Math.cos(rad(HORIZONTE - fov)) / Math.cos(rad(HORIZONTE))) - 1);
    const centro = Math.acos(Math.min(1, dz / dc));
    const n0 = 2 * integral(p - 1, 0, rad(fov / 2));
    const alto = Math.min(rad(HORIZONTE), centro + rad(fov / 2));
    const bajo = Math.min(alto, centro - rad(fov / 2));
    const n = integral(p - 1, bajo, alto);
    let z = zc + Math.log2(dc / Math.hypot(d2d, dz) / Math.max(0.5, Math.cos(rad(fov / 2))));
    z += (p * Math.log2(Math.cos(Math.atan(d2d / dz)))) / 2;
    z -= Math.log2(Math.max(1, n / n0 / RAZON)) / 2;
    return z;
  };
})();
type Proveedor = {allowVariableZoom: (t: unknown, o: unknown) => boolean; eeAltura?: boolean};

export const ampliarPlanoLejano = (map: MapLibre) => {
  if (marcados.has(map)) return;
  marcados.add(map);
  let dentro = false;
  /** Altura del centro en unidades Mercator (0: centro a ras de suelo, MapLibre como siempre). */
  let extra = 0;
  const preparar = (tr: {getCoveringTilesDetailsProvider?: () => Proveedor}) => {
    const pr = tr.getCoveringTilesDetailsProvider?.();
    if (pr && !pr.eeAltura) {
      const orig = pr.allowVariableZoom.bind(pr);
      pr.allowVariableZoom = (t, o) => extra > 0 || orig(t, o);
      pr.eeAltura = true;
    }
    const tm = (map as unknown as {style?: {tileManagers?: Record<string, {getSource(): {calculateTileZoom?: ZoomTesela}}>}}).style?.tileManagers;
    for (const id in tm ?? {}) {
      const src = tm![id].getSource();
      if (src.calculateTileZoom?.eeAltura) continue;
      const base = src.calculateTileZoom ?? ZOOM_POR_DEFECTO;
      const f: ZoomTesela = (zc, d2d, dz, dc, fov) => {
        const z = base(zc, d2d, dz, dc, fov);
        // Escala ∝ 1/distancia: lo que pide MapLibre, menos lo que la tesela está más lejos de verdad (desde el suelo).
        return extra > 0 ? z - Math.log2(Math.hypot(d2d, dz + extra) / Math.max(1e-12, Math.hypot(d2d, dz))) : z;
      };
      f.eeAltura = true;
      src.calculateTileZoom = f;
    }
  };
  const ajustar = () => {
    if (dentro) return;
    // MapLibre 6 guarda la transformada en la cámara interna del mapa (map._camera.transform).
    const m = map as unknown as {transform?: Transformada; _camera?: {transform?: Transformada}};
    const tr = m._camera?.transform ?? m.transform;
    if (!tr?.overrideNearFarZ) return;
    dentro = true;
    try {
      const elev = map.getCenterElevation?.() ?? 0;
      tr.clearNearFarZOverride();
      extra = 0;
      if (elev < UMBRAL_M) return;
      preparar(tr as unknown as {getCoveringTilesDetailsProvider?: () => Proveedor});
      // Unidades Mercator por metro en el centro (MapLibre mide las distancias de coveringTiles en Mercator 0–1).
      extra = elev / (40075016.686 * Math.cos((map.getCenter().lat * Math.PI) / 180));
      const ppm = tr.pixelsPerMeter ?? tr._helper?._pixelPerMeter ?? 0;
      if (!(ppm > 0)) return;
      // Altura de la cámara sobre el mar (m): la del centro mirado más lo que sube el rayo central hasta la cámara.
      const pitch = (tr.pitch * Math.PI) / 180;
      const dCentro = tr.cameraToCenterDistance / ppm;
      const alt = elev + dCentro * Math.cos(pitch);
      // Ángulo del rayo más alto del cuadro bajo la horizontal; si no corta el mar, hasta el horizonte de la Tierra.
      const arriba = pitch + ((tr.fov * Math.PI) / 180) / 2;
      const bajoHorizonte = Math.PI / 2 - arriba;
      const horizonte = Math.sqrt(2 * R_TIERRA * alt + alt * alt);
      const hastaMar = bajoHorizonte > 0.002 ? alt / Math.sin(bajoHorizonte) : horizonte;
      const lejos = Math.min(hastaMar, horizonte * 1.05) * ppm * 1.05;
      if (lejos > tr.farZ) tr.overrideNearFarZ(tr.nearZ, lejos);
    } finally {
      dentro = false;
    }
  };
  map.on('move', ajustar);
  map.on('resize', ajustar);
  map.on('styledata', ajustar);
};
