# three-movimiento · Desenfoque de movimiento real y antialias de lo fino (23-12)

**Origen:** plan `docs/plan/three-brutal.md` (tarea 3). Hoy (`src/exportar.ts:1186–1210`) el desenfoque de movimiento
es opcional y está apagado, usa **3 subfotogramas fijos** (en un barrido rápido son 3 copias separadas, no una estela) y
los acumula en un lienzo 2D de 8 bits con `globalAlpha = 1/(k+1)` (cada paso redondea: error de cuantización y bandas).
La celosía de la torre, los cables y las antenas tienen dientes aunque el vídeo final lleve supermuestreo ×2.

## Qué hacer
1. **Referentes**: vídeo real de lanzamiento (NASA/SpaceX, `referencias/llamas/FUENTES.md`) y de rotores de helicóptero
   (DVIDS) a 24–30 fps: largo de la estela = desplazamiento × obturación (180° → medio fotograma). Mide con capturas.
2. **Acumulación en coma flotante** (Float32 o FBO RGBA16F/32F del compositor GL), una sola conversión a 8 bits al final.
3. **N adaptativo por fotograma**: a partir de la velocidad en pantalla de la cámara y de los sujetos
   (`anotarSujeto`/`fotos.json → sujetos`, proyectando dos instantes del obturador), N = el necesario para que dos
   muestras seguidas queden a ≤ 1,5 px (tope 16, mínimo 1). Fotogramas quietos: 1 (coste 0). Nada depende del
   fotograma anterior (piezas paralelas, `servidor/tramos.mjs`).
4. **Jitter subpíxel solo en las capas Three.js** (desplazamiento de Halton en la matriz de proyección de
   `situarCamara`, nunca en el mapa: la foto a fracción de píxel se ablanda, aprendizaje del 23-11) cuando N > 1, y en
   los planos 3D quietos un N mínimo de 4 solo si la prueba de coste lo permite.
5. Decidir con la medida si `desenfoqueMovimiento` se enciende por defecto en el vídeo final (coste total ≤ ×1,6);
   si no, queda en la opción y en el informe.

## Criterio de aceptación (prueba nueva `scripts/prueba-movimiento.mjs` + medida FANTASMA del crítico, en la puerta)
- FANTASMA en `execution/critico_video.py`: autocorrelación a lo largo de la dirección del movimiento en la caja del
  sujeto con un segundo pico separado (copias). Malo conocido: barrido con 3 subfotogramas (sale); bueno: N adaptativo.
  Calibración en `scripts/critico/calibracion/fantasma/` y caso en `scripts/critico/prueba-critico-video.py`.
- Error de acumulación ≤ 0,5 niveles frente a una referencia en coma flotante (degradado de prueba).
- Largo de la estela de un rotor y del cohete dentro de ±20 % del referente real.
- `prueba-render-tramos` y `prueba-render-veloz` idénticos; coste total del reel Necoclí → ISS ≤ ×1,6 (contado en
  fotogramas renderizados, no en ms de SwiftShader).
- Lámina `docs/img/three-movimiento.jpg` (antes · después · fotograma real).

Coste estimado: 4 % del uso semanal (estimación).
