// Placa de telemetría de la misión de Starship (src/mision-starship.ts): dónde va sin tapar la pieza, la línea de
// fuentes ni los textos del overlay. Sin Three.js, para probarla en node (scripts/prueba-lanzamiento-sitios.mjs,
// scripts/prueba-placas-texto.mjs).

/** Caja en px desde el centro del cuadro, y hacia ARRIBA: [x0, y0, x1, y1] con y0 < y1. */
export type CajaCentro = [number, number, number, number];

/** Fracciones del cuadro (y hacia abajo, como las reservas del overlay) → px desde el centro, y hacia arriba. */
export const fraccionACentro = (c: [number, number, number, number], rx: number, ry: number): CajaCentro =>
  [c[0] * 2 * rx - rx, ry - c[3] * 2 * ry, c[2] * 2 * rx - rx, ry - c[1] * 2 * ry];

/**
 * Sitio de la placa de telemetría (esquina de abajo a la izquierda, px desde el centro, y hacia arriba): fuera de la caja
 * en pantalla de la pieza (a un lado, al otro, debajo o encima: la primera que cabe), dentro del cuadro y entre `suelo`
 * (franja de textos de abajo) y `techo` (línea de fuentes de arriba en vertical). Si nada cabe libre, el lado con más sitio.
 *
 * `evitar`: cajas de texto del overlay (títulos de paso, cifras, paneles; px desde el centro, y hacia arriba) que la placa
 * NUNCA pisa (13-11, 9:16 t 14–17 s: «PASO 2 / SEPARACIÓN EN CALIENTE» encima de «STARSHIP · ASCENSO»: texto sobre texto
 * no se lee, tapar un trozo del cohete sí). Con textos que esquivar, a cada candidato que choca se le prueban también los
 * sitios justo debajo y justo encima del texto; se prefiere el que no tapa ni la pieza ni los textos, después el que solo
 * tapa la pieza (lo menos posible) y, si todos pisan un texto, devuelve null: la placa no se pinta ese fotograma.
 */
export const sitioPlaca = (caja: {x0: number; x1: number; y0: number; y1: number}, W: number, Hh: number,
  marco: {rx: number; ry: number; m: number; suelo: number; techo: number; hueco: number}, izquierda = false,
  evitar: CajaCentro[] = []): [number, number] | null => {
  const {x0, x1, y0, y1} = caja;
  const {rx, m, suelo, techo, hueco: g} = marco;
  const lim = (v: number, a: number, b: number) => Math.min(Math.max(v, a), Math.max(a, b));
  const yc = lim((y0 + y1) / 2 - Hh / 2, suelo, techo - Hh);
  const xc = lim((x0 + x1) / 2 - W / 2, -rx + m, rx - m - W);
  const lados: [number, number][] = [[x1 + g, yc], [x0 - g - W, yc]];
  if (izquierda) lados.reverse();
  const base: [number, number][] = [...lados, [xc, y0 - g - Hh], [xc, y1 + g]];
  const cabe = ([x, y]: [number, number]) => x >= -rx + m - 0.5 && x + W <= rx - m + 0.5 && y >= suelo - 0.5 && y + Hh <= techo + 0.5;
  const libre = ([x, y]: [number, number]) => x + W <= x0 || x >= x1 || y + Hh <= y0 || y >= y1;
  const sujeto = (c: [number, number]): [number, number] => [lim(c[0], -rx + m, rx - m - W), lim(c[1], suelo, techo - Hh)];
  const tapa = ([x, y]: [number, number]) => Math.max(0, Math.min(x + W, x1) - Math.max(x, x0)) * Math.max(0, Math.min(y + Hh, y1) - Math.max(y, y0));
  if (!evitar.length) {
    const libreYa = base.find((c) => cabe(c) && libre(c));
    if (libreYa) return sujeto(libreYa);
    // Nada cabe libre (pieza que llena el cuadro, 9:16): la posición dentro del cuadro que menos la tapa.
    return base.map(sujeto).sort((a, b) => tapa(a) - tapa(b))[0];
  }
  const aire = g * 0.5;
  const pisaTexto = ([x, y]: [number, number]) => evitar.some((e) => x < e[2] + aire && x + W > e[0] - aire && y < e[3] + aire && y + Hh > e[1] - aire);
  // Candidatos, por orden: los de siempre tal cual, sujetos al cuadro y, por cada texto que pisan, justo debajo y justo
  // encima de él (así, con sitio libre junto a la pieza, la placa sigue donde iba).
  const cand: [number, number][] = [...base, ...base.map(sujeto)];
  for (const c of base.map(sujeto)) {
    for (const e of evitar) {
      if (!(c[0] < e[2] + aire && c[0] + W > e[0] - aire)) continue;
      cand.push([c[0], e[1] - aire - Hh], [c[0], e[3] + aire]);
    }
  }
  const validos = cand.filter((c) => cabe(c) && !pisaTexto(c));
  const limpio = validos.find(libre);
  if (limpio) return limpio;
  if (!validos.length) return null;
  // Solo queda tapar algo de la pieza: lo menos posible y, a igualdad, lo más cerca del primer candidato.
  const d0 = base[0];
  return validos.sort((a, b) => tapa(a) - tapa(b) || Math.hypot(a[0] - d0[0], a[1] - d0[1]) - Math.hypot(b[0] - d0[0], b[1] - d0[1]))[0];
};
