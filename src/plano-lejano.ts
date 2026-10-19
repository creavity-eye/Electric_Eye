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

/** Activa la ampliación del plano lejano en un mapa (editor y render). */
export const ampliarPlanoLejano = (map: MapLibre) => {
  if (marcados.has(map)) return;
  marcados.add(map);
  let dentro = false;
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
      if (elev < UMBRAL_M) return;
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
