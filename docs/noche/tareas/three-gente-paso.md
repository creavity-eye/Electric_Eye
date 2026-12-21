# three-gente-paso · Personas que andan con un paso medido en vídeo real (25-12)

**Origen:** plan `docs/plan/three-brutal.md` (tarea 9); regla 5 de `directives/estilo-cine-realista.md` (escala humana en
todo plano general/medio). Los peatones de la vida de calle (`src/ciudad-vida-piezas.ts`, `src/ciudad-vida3d.ts`) y las
multitudes de época (`src/multitud.ts`, figuras de cajas y conos instanciadas) se desplazan sin un ciclo de paso creíble.

## Qué hacer
1. **Referentes** (regla 4): 2 vídeos reales con licencia libre (Commons o DVIDS) de gente andando por una acera y de
   tropa marchando, analizados fotograma a fotograma (`directives/referencias-video.md`): cadencia (pasos/s), largo de
   zancada, oscilación vertical de la cadera y ángulos de cadera, rodilla y hombro a lo largo del ciclo. Anota cifras y
   licencias en `referencias/gente/FUENTES.md`. No usar la base CMU (licencia comercial no confirmada).
2. Figura articulada (cadera, muslo, pierna, pie, tronco, brazos, cabeza) con las proporciones de un adulto de 1,60–1,90 m;
   base geométrica propia o CC0 (Quaternius, [«Animated Human Low Poly»](https://opengameart.org/content/animated-human-low-poly);
   comprueba el CC0 en la descarga). Animación por partes rígidas en el sombreador de vértices de un `InstancedMesh`
   (una llamada por parte), fase y velocidad por hash de la posición del mundo, ángulos de las curvas medidas en el
   referente. El pie de apoyo no patina: velocidad de avance = cadencia × zancada.
3. Escala a la vista: por debajo de ~6 px de alto la figura vuelve a la versión simple actual (sin coste).

## Criterio de aceptación (prueba nueva `scripts/prueba-gente-paso.mjs`, en la puerta)
- Altura 1,60–1,90 m; cadencia y zancada dentro de ±10 % de lo medido en los referentes; pie de apoyo quieto
  (≤ 2 cm por paso); determinismo (misma pose a la misma t).
- En un plano de calle (Florencia z17,5) hay figuras de > 6 px y en una multitud de época (Cannas) la marcha se lee; una
  llamada de dibujo por parte; coste anotado.
- `prueba-vida-guion`, `prueba-camara-capas3d` y las pruebas del modo videojuego pasan. Lámina
  `docs/img/three-gente.jpg` (fotogramas seguidos frente al referente).

Coste estimado: 5 % del uso semanal (estimación).
