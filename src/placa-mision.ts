// Placa de telemetría de la misión de Starship (src/mision-starship.ts): dónde va sin tapar la pieza ni la línea de
// fuentes. Sin Three.js, para probarla en node (scripts/prueba-lanzamiento-sitios.mjs).
/**
 * Sitio de la placa de telemetría (esquina de abajo a la izquierda, px desde el centro, y hacia arriba): fuera de la caja
 * en pantalla de la pieza (a un lado, al otro, debajo o encima: la primera que cabe), dentro del cuadro y entre `suelo`
 * (franja de textos de abajo) y `techo` (línea de fuentes de arriba en vertical). Si nada cabe libre, el lado con más sitio.
 */
export const sitioPlaca = (caja: {x0: number; x1: number; y0: number; y1: number}, W: number, Hh: number,
  marco: {rx: number; ry: number; m: number; suelo: number; techo: number; hueco: number}, izquierda = false): [number, number] => {
  const {x0, x1, y0, y1} = caja;
  const {rx, m, suelo, techo, hueco: g} = marco;
  const lim = (v: number, a: number, b: number) => Math.min(Math.max(v, a), Math.max(a, b));
  const yc = lim((y0 + y1) / 2 - Hh / 2, suelo, techo - Hh);
  const xc = lim((x0 + x1) / 2 - W / 2, -rx + m, rx - m - W);
  const lados: [number, number][] = [[x1 + g, yc], [x0 - g - W, yc]];
  if (izquierda) lados.reverse();
  const cand: [number, number][] = [...lados, [xc, y0 - g - Hh], [xc, y1 + g]];
  const cabe = ([x, y]: [number, number]) => x >= -rx + m - 0.5 && x + W <= rx - m + 0.5 && y >= suelo - 0.5 && y + Hh <= techo + 0.5;
  const libre = ([x, y]: [number, number]) => x + W <= x0 || x >= x1 || y + Hh <= y0 || y >= y1;
  const [px0, py0] = cand.find((c) => cabe(c) && libre(c)) ?? (rx - x1 > x0 + rx ? [x1 + g, yc] : [x0 - g - W, yc]);
  return [lim(px0, -rx + m, rx - m - W), lim(py0, suelo, techo - Hh)];
};
