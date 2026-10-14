// Hervor del vídeo: causa y arreglo.
// MapLibre, cuando cree que la cámara está quieta, dibuja el relieve (hillshade) y las imágenes raster con una matriz
// «alineada a píxel» (mercator_transform.ts, _alignedProjMatrix: redondea la posición a píxeles CSS enteros) para que
// salgan nítidos en una vista fija. El render del vídeo coloca la cámara con jumpTo en cada fotograma y dibuja con el mapa
// parado, así que en cada fotograma se aplicaba ese redondeo: el relieve se quedaba quieto 3–4 fotogramas y saltaba un
// píxel CSS entero (3,5–7 px de salida) mientras costas y fichas se movían suaves. Ese tirón es el hervor.
// Medido en un paneo lento a velocidad constante: pasos de 0 · 0 · 0 · 0,95 px (a 540 px de alto) en vez de ~0,25 por paso.
// Arreglo: el pintor recibe siempre «en movimiento» (y zoom/giro, para que los rótulos se filtren en lineal y no se
// enganchen tampoco), así todo se dibuja en su posición subpíxel exacta.
import type {Map as MapLibre} from 'maplibre-gl';

type Pintor = {render: (style: unknown, transform: unknown, data: Record<string, unknown>) => void; __eeMovimiento?: boolean};

/** Hace que el mapa se pinte siempre como si la cámara se moviera (sin alinear a píxel). Idempotente. */
export const pintarSiempreEnMovimiento = (map: MapLibre) => {
  const parchear = () => {
    const pintor = (map as unknown as {painter?: Pintor}).painter;
    if (!pintor || pintor.__eeMovimiento) return;
    const original = pintor.render.bind(pintor);
    pintor.render = (style, transform, data) => original(style, transform, {...data, moving: true, zooming: true, rotating: true});
    pintor.__eeMovimiento = true;
  };
  parchear();
  // El pintor se rehace si se pierde y recupera el contexto WebGL.
  map.on('webglcontextrestored', parchear);
};
