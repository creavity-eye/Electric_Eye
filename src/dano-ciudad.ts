// Combate en la ciudad 3D: lo que comparten la capa de los ataques (src/capa-ataques.ts, que sabe dónde y cuándo cae cada
// proyectil) y la de los edificios (src/ciudad-edificios3d.ts, que pinta el daño en sus fachadas). Es un tablón sin
// lógica: la capa de ataques lo rellena en cada fotograma con los impactos de los ataques visibles y el tiempo del
// proyecto; la de edificios lo lee al pintar. Todo es función del tiempo t del proyecto (no del reloj), así que el mismo
// fotograma sale igual en la vista previa y en el vídeo.

/** Un impacto en un edificio. Los datos de posición los fija el ajuste a la geometría real (src/capa-ataques.ts). */
export type Golpe = {
  id: string;
  /** Dónde cae (en la fachada del edificio más cercano al blanco, si hay teselas de edificios). */
  lng: number;
  lat: number;
  /** Segundo del proyecto en que estalla. */
  t0: number;
  /** Radio de la explosión en metros (el hueco ocupa ≈ 0,4 de él; el hollín, ≈ 1,6). */
  radio: number;
  /** Altura del impacto sobre el suelo, en metros. */
  alto: number;
  /**
   * Cota del suelo bajo el edificio (m, con la exageración del relieve 3D; 0 sin relieve): la planta del edificio está ahí
   * (src/ciudad-edificios3d.ts la sube al terreno), así que el hueco va a suelo + alto.
   */
  suelo: number;
  /** Hacia dónde sopla el viento que arrastra el humo, en radianes desde el norte (0 = norte, π/2 = este). */
  viento: number;
  /** Semilla de las irregularidades del hueco y del hollín. */
  semilla: number;
};

export const MAX_GOLPES = 6;

/** El tablón: impactos de los ataques visibles, tiempo del proyecto y si la ciudad está de noche. */
export const COMBATE = {golpes: [] as Golpe[], t: 0, noche: false};

export const fijarGolpes = (golpes: Golpe[], t: number) => {
  COMBATE.golpes = golpes;
  COMBATE.t = t;
};

/**
 * Intensidad del fuego de un impacto, 0–1, a los `edad` segundos de estallar: prende en un instante, arde con fuerza
 * medio minuto y queda en brasas (nunca del todo apagado mientras el elemento esté en pantalla).
 */
export const fuegoDe = (edad: number) => {
  if (edad <= 0) return 0;
  const k = Math.min(1, edad / 0.35);
  return (0.22 + 0.78 * Math.exp(-edad / 45)) * k * k * (3 - 2 * k);
};

/** Parpadeo del fuego, 0,7–1,1, reproducible (función del tiempo y de la semilla). */
export const parpadeoFuego = (t: number, semilla: number) =>
  0.9 + 0.12 * Math.sin(t * 13.1 + semilla * 6.3) * Math.sin(t * 7.7 + semilla * 2.1) + 0.08 * Math.sin(t * 29 + semilla);
