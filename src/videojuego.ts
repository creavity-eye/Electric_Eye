// Estilo «videojuego», fase 1 (docs/ROADMAP.md, H): mapa de estrategia en tiempo real con las piezas 3D bajo luz de
// juego. Aquí, la cámara de estrategia; sin dependencias para que la prueba (scripts/prueba-videojuego.mjs) la cargue
// tal cual con node. Mapa: src/estilos.ts (paleta, rampa y relieve 'videojuego'); piezas: src/modelos3d.ts (ACABADOS_3D).

/** Inclinación de la cámara de estrategia (vista de juego de estrategia en tiempo real, entre cenital e isométrica). */
export const INCLINACION_VIDEOJUEGO = 52;
/** Por debajo de esta inclinación una toma se considera «en planta» y pasa a la de estrategia. */
export const INCLINACION_MIN_VIDEOJUEGO = 35;
/** Rumbo de la cámara de estrategia cuando la toma va al norte: ligera diagonal, como en los RTS. */
export const RUMBO_VIDEOJUEGO = -20;

type Toma = {inclinacion?: number; rumbo?: number; seguir?: unknown};

/**
 * Cámara de estrategia: las tomas en planta (o casi) pasan a 52° con rumbo en diagonal; las que ya van inclinadas
 * (35° o más) o siguen a un vehículo se dejan como están (el autor las eligió). Devuelve tomas nuevas.
 */
export const camaraEstrategia = <T extends Toma>(tomas: T[]): T[] => tomas.map((k) => {
  if (k.seguir || (k.inclinacion ?? 0) >= INCLINACION_MIN_VIDEOJUEGO) return {...k};
  return {...k, inclinacion: INCLINACION_VIDEOJUEGO, rumbo: Math.abs(k.rumbo ?? 0) < 1 ? RUMBO_VIDEOJUEGO : k.rumbo};
});

/**
 * Barra de vida de juego con valor real (H fase 2, sexta tanda): relleno de cada uno de los cinco segmentos (0..1; el
 * último encendido puede ir a medias) y color por tramo, verde > 60 %, ámbar > 30 %, rojo por debajo.
 */
export const segmentosVida = (vida = 1) => {
  const v = Math.max(0, Math.min(1, Number.isFinite(vida) ? vida : 1));
  return Array.from({length: 5}, (_, k) => Math.max(0, Math.min(1, v * 5 - k)));
};
export const colorVida = (vida = 1) => (vida > 0.6 ? '#58F27A' : vida > 0.3 ? '#FFC23A' : '#FF4B3A');

/**
 * Materiales de juego por pieza (H fase 2, séptima tanda): sombreado escalonado suave (cel) y contorno de silueta
 * invertida en carros, aviones y buques. CEL_PASOS bandas de luz por unidad de luminancia directa, con un fundido de
 * CEL_BLANDO entre bandas (no la escalera dura de dibujo animado); el contorno crece CONTORNO_GROSOR (fracción del largo
 * de la pieza) a lo largo de las normales y se pinta en CONTORNO_COLOR. El shader de src/modelos3d.ts repite esta cuenta.
 */
export const CEL_PASOS = 3;
export const CEL_BLANDO = 0.18;
export const CONTORNO_GROSOR = 0.016;
export const CONTORNO_COLOR = '#0B0F14';
const suave = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Luminancia escalonada: misma cuenta que el shader (bandas de 1/CEL_PASOS con borde fundido). */
export const escalonCel = (l: number, pasos = CEL_PASOS, blando = CEL_BLANDO) => {
  const f = Math.max(0, l) * pasos;
  return (Math.floor(f) + suave(0.5 - blando, 0.5 + blando, f - Math.floor(f))) / pasos;
};
/** Qué piezas llevan materiales de juego: por ahora carros, aviones y buques (el resto, igual que en estudio). */
export type ClaseJuego = 'carro' | 'avion' | 'buque' | null;
export const CLASES_JUEGO: ReadonlyArray<Exclude<ClaseJuego, null>> = ['carro', 'avion', 'buque'];
