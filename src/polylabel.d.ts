declare module 'polylabel' {
  /** Polo de inaccesibilidad de un polígono (anillos [x, y]); devuelve el punto con su distancia al borde. */
  export default function polylabel(poligono: number[][][], precision?: number): number[] & {distance: number};
}
