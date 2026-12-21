# three-renderer-unico · Un solo renderer, un solo sol y una sombra común para las capas 3D del mapa (24-12)

**Origen:** plan `docs/plan/three-brutal.md` (tarea 4). El «mal armado» medido: 8 capas a medida de MapLibre crean cada
una su `THREE.WebGLRenderer` sobre el mismo contexto (`src/modelos3d.ts:1162`, `decorado.ts:109`,
`ciudad-edificios3d.ts:846`, `arboles3d.ts:389`, `hitos3d.ts:259`, `capa-ataques.ts:412`, `multitud.ts`,
`ciudad-vida3d.ts`): 8 cachés de programas, 16 `resetState()` por fotograma y **solo los edificios tienen mapa de
sombras**. Las piezas del catálogo proyectan una silueta con un sol fijo de azimut 135° (`SOL_AZIMUT`, `src/estelas.ts:13`,
`src/modelos3d.ts:1415`) mientras los edificios usan el sol real (`sol-ciudad.ts`): en una ciudad a las 9 de la mañana
las dos sombras salen en direcciones distintas (regla 3).

## Qué hacer, en dos pasos que suben por separado
**Paso 1 (idéntico byte a byte):** `src/renderer-mapa3d.ts` con UN `WebGLRenderer` por contexto de MapLibre (WeakMap
por `gl`) que comparten las 8 capas; cada capa conserva su escena, su cámara situada y su orden en el estilo. Cuidado
con el estado que hoy es por renderer: `shadowMap`, `toneMapping`/`toneMappingExposure`, `outputColorSpace`, `autoClear`,
`info`, el pase de marca de `src/luz-piezas3d.ts` y los PMREM (aprendizaje: dejan su propio viewport). Se fija por capa
antes de cada `render()`.
- Prueba `scripts/prueba-renderer-unico.mjs`: Florencia z16,5, Starship despegue e Irán–Israel plano 3
  (`scripts/rendimiento-3d/medir.mjs`) dan la MISMA imagen que `main`; `renderer.info.programs` baja; tiempo hasta el
  primer fotograma listo en SwiftShader anotado antes/después.

**Paso 2 (sol y sombra comunes):** una sola dirección de sol por fotograma para todas las capas (la de `sol-ciudad.ts` /
`solEnLugar`; el sol fijo de 135° queda solo para los estilos de atlas sin hora, como hoy en las fichas) y un mapa de
sombras común: la capa de edificios lo dibuja una vez por fotograma con TODOS los que proyectan (edificios, piezas del
catálogo, árboles por instancias, hitos, coches), pasando cada escena con un material de profundidad sobre el mismo
destino, y todos los materiales lo leen (fragmento común por `onBeforeCompile`, `textureLod`, muestreador propio:
aprendizaje del 16-11). La silueta proyectada de las piezas se mantiene donde no hay ciudad 3D.
- **Referentes**: 3 fotos reales de calle con sol (Commons): razón de luz asfalto en sombra / al sol y dirección de la
  sombra frente al azimut deducido.
- Prueba `scripts/prueba-sombra-comun.mjs`: ángulo entre la sombra de una pieza y la de un edificio ≤ 2°; pieza bajo
  la sombra de un edificio con luz ≤ 0,6 × la misma al sol (y dentro del rango de las fotos); largo de la sombra de una
  pieza = h / tan(elevación) ± 10 %; malo conocido: `main` (falla el ángulo). Siguen `prueba-camara-capas3d`,
  `prueba-plataforma-terreno`, `prueba-perfil-luz`, `prueba-rendimiento-ciudades`.

**Plan B (regla 8):** si el paso 1 no da imagen idéntica a media tarde del 24, sube solo el sol común para las siluetas
de las piezas (dirección de `sol-ciudad`) con su prueba de ángulo, y el mapa común pasa al día siguiente.

Lámina `docs/img/three-sombra-comun.jpg` (antes · después · foto real). Coste estimado: 9 % del uso semanal (estimación).
