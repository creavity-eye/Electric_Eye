# three-ao-detalle · Oclusión ambiental en pantalla en el plano de detalle (25-12)

**Origen:** plan `docs/plan/three-brutal.md` (tarea 8). `src/lente-cine.ts` ya monta `GTAOPass` en su `EffectComposer`,
pero los 5 perfiles (`tierra`, `detalle`, `orbita`, `termico`, `estudio`) llevan `ao: 0`; el motivo no está documentado
en el historial accesible. Solo lo usa `src/plano-detalle.ts:1768` (escena con renderer propio: aquí sí hay profundidad
y normales).

## Qué hacer
1. Medir por qué estaba apagada: coste en SwiftShader y en el PC (si hay render de revisión), halos, ruido, si cambia
   entre pasadas. Comparar `GTAOPass` con [N8AO](https://github.com/N8python/n8ao) (CC0, media resolución, sin
   `accumulate`: es temporal y rompería el render por piezas).
2. Encender la que pase con perfiles por plano (tierra y detalle sí; órbita, térmico y estudio no) y radio en metros
   reales de la pieza; ruido con semilla fija por fotograma (determinista).
3. Si con `three-ao-piezas` en `main` la AO horneada ya da el contacto, la de pantalla solo añade la de pieza con suelo y
   entre piezas: que no se doble (medir oscurecimiento total).

## Criterio de aceptación (prueba nueva `scripts/prueba-ao-detalle.mjs`, en la puerta)
- **Referentes**: los de `three-ao-piezas` (fotos reales del mismo vehículo) y una foto real de un vehículo sobre
  hormigón con la sombra de contacto.
- Razón de luz en la línea de contacto pieza–suelo y en cavidades dentro de ±25 % del referente.
- Sin halo: luminancia fuera de la silueta (3–10 px) cambia ≤ 2 niveles; malo conocido: radio ×4 (sale).
- Idéntico en dos pasadas; coste anotado (SwiftShader a 640 × 360 y 1080p en el PC si hay render).
- `prueba-blancos-filmicos` y las pruebas del plano de detalle pasan. Lámina `docs/img/three-ao-detalle.jpg`.

Coste estimado: 2 % del uso semanal (estimación).
