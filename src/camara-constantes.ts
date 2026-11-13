// Constantes de la cámara del mapa sin dependencias (las importa también src/camara-orbita.ts, que se prueba en node sin
// MapLibre: scripts/prueba-encuadre-orbita.mjs). src/camara.ts las reexporta.

/** Alto (px CSS) del encuadre de referencia de los zooms del proyecto. */
export const ALTO_REFERENCIA = 540;
/** Campo de visión vertical (°) de la cámara del mapa (src/camara.ts: MapLibre exagera la perspectiva con 36,87°). */
export const CAMPO_VERTICAL = 32.4;
