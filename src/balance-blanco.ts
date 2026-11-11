// Balance de blancos del etalonaje de foto (src/overlay.ts, etalonajeFoto). Solo calienta una escena fría: una escena ya
// cálida (desierto, otoño) es su color real. Antes se le quitaba rojo y se le daba azul y el Sahara salía OLIVA
// (barrido global 11-11, Tamanrasset hiperreal z6). Prueba: scripts/prueba-etalonaje-calido.mjs.
/** Ganancias [rojo, azul] a partir de la suma de rojo y azul del cuadro y la calidez del sol (0–1). */
export const balanceBlanco = (sr: number, sb: number, calidez: number): [number, number] => {
  const q = Math.sqrt((1.0 + 0.2 * calidez) / ((sr + 1e-3) / (sb + 1e-3)));
  return [Math.min(1.1, Math.max(1, q)), Math.min(1, Math.max(0.92, 1 / q))];
};
