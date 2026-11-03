// Estado de la escala de las piezas 3D, sin dependencias (lo leen la capa 3D, los ataques y la misión Starship sin ciclos
// de importación). Regla y motivo: src/escala-real.ts y docs/ESCALA-REAL.md.

/** `noAEscala`: piezas «destacadas» (~70 px, NO a escala). Por defecto, apagado: escala real. src/capas.ts lo fija con
 * la opción del proyecto (`opciones.piezasNoAEscala`) en cada fotograma. */
export const ESCALA_PIEZAS = {noAEscala: false};

/** Tolerancia de la regla: ±2 % en cada medida comparable (petición del usuario, 03-11). */
export const TOLERANCIA = 0.02;

/** Lado en píxeles CSS por debajo del cual una pieza a escala real se cambia por su marcador plano (no se agranda). */
export const MARCADOR_PX = 9;
