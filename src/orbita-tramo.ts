// Tramo espacial de un lanzamiento con llegada a órbita (src/vista-espacial.ts): cuándo se ve la vista espacial y con qué
// opacidad sobre el mapa. Vive aparte de vista-espacial (Three.js, modelos y texturas, que se cargan solo al usarla) para
// que el motor de render (src/exportar.ts) sepa, sin cargarla, qué fotogramas tapa por completo: en esos el mapa no se
// coloca, no espera teselas ni se dibuja (no se ve), y el fotograma sale idéntico (scripts/prueba-render-veloz.mjs).
import {DISOLVER_ESPACIO, DURACION_ESPACIO, inicioEspacio, type OpcionesOrbita, PRELUDIO_ESPACIO, SUBIDA_MAPA} from './orbita-acople';
import {planMision, type FaseOpcion} from './mision-starship';
import type {ElemAtaque, Proyecto} from './proyecto';

export type ElemOrbital = ElemAtaque & {orbita: OpcionesOrbita};

/** Lanzamientos con llegada a órbita del proyecto. */
export const orbitales = (p: Proyecto) => p.elementos.filter((e): e is ElemOrbital => e.tipo === 'ataque' && e.modo === 'lanzamiento' &&
  !e.oculto && Boolean((e as ElemOrbital).orbita));

export const suave01 = (x: number) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};

/**
 * Tramo espacial activo en t: el elemento, su fracción u (0–1, desde el SECO), la opacidad sobre el mapa y `pre`, la
 * fracción de la subida (0–1 en los PRELUDIO_ESPACIO s antes del SECO; 1 después). El fundido solo existe en la subida,
 * mirando al suelo: nunca sobre el negro del espacio.
 */
export const tramoEspacial = (p: Proyecto, t: number) => {
  for (const e of orbitales(p)) {
    const s0 = e.desde + inicioEspacio(planMision(e.fases as FaseOpcion[] | undefined).en.orbita);
    const D = e.orbita.duracion || DURACION_ESPACIO;
    const sp = s0 - PRELUDIO_ESPACIO;
    if (t >= sp && t <= s0 + D + 0.5) {
      return {e, u: Math.min(1, Math.max(0, (t - s0) / D)), alfa: suave01((t - sp) / DISOLVER_ESPACIO), s0, D,
        pre: Math.min(1, (t - sp) / PRELUDIO_ESPACIO)};
    }
  }
  return null;
};

/**
 * Subida del mapa hacia la órbita en t (0–1): entra en los primeros 0,25 s de la subida (SUBIDA_MAPA s antes del relevo,
 * la misma cuenta que tramoSubidaMapa de src/mision-starship.ts) y dura hasta que la vista espacial tapa el mapa. 0 fuera.
 * El etalonaje del mapa la usa para acercar su agua a la de la órbita (src/overlay.ts, aireMarOrbita).
 */
export const subidaMapaEn = (p: Proyecto, t: number) => {
  for (const e of orbitales(p)) {
    const relevo = e.desde + inicioEspacio(planMision(e.fases as FaseOpcion[] | undefined).en.orbita) - PRELUDIO_ESPACIO;
    const a = relevo - SUBIDA_MAPA;
    if (t >= a && t <= relevo + DISOLVER_ESPACIO + 0.05) return suave01((t - a) / 0.25);
  }
  return 0;
};

/**
 * ¿La vista espacial tapa el mapa entero en t? Con opacidad 1 pinta su lienzo opaco (fondo negro y Tierra) a cuadro
 * completo sobre el mapa (pintarOrbitaAcople, rama sin fundido).
 */
export const orbitaTapaMapa = (p: Proyecto, t: number) => (tramoEspacial(p, t)?.alfa ?? 0) >= 1;
