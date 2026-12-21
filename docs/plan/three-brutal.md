# Three.js brutal · plan de la fase 2 (23–25-12-2026)

> Pedido del usuario (21-12): «¿cómo hacer más brutal las ciudades, el uso de three.js? ¿es posible? Para mejorar todas
> las animaciones, que haga más efectivo todo, mejor armado. Ya lo usas, pero no de la mejor manera. Busca cómo elevar
> Electric Eye». Se ejecuta de forma autónoma del 23 al 25 de diciembre.
>
> **Respuesta corta: sí, es posible, y casi todo sin cambiar de motor.** Three.js r186 ya trae lo que falta (cascadas de
> sombra, AO en pantalla, TAA/SSAA, volúmenes) y el proyecto ya usa bien varias piezas difíciles (atmósfera de Bruneton,
> fachadas procedurales, sombras PCF de 4096 en los edificios, instancias, llamas incandescentes). Lo que está «mal
> armado» es la **unión entre capas**: cada capa 3D del mapa es un mundo aparte, con su propio renderer, su propio sol y
> sus propias sombras, y por eso un tanque y un edificio del mismo fotograma pueden tener la sombra en direcciones
> distintas. Arreglar eso, poner un cielo físico, texturas reales con fuente y desenfoque de movimiento de verdad es lo
> que más se va a notar. Migrar a WebGPU o a Google 3D Tiles **no** conviene (abajo, con fuentes).

Incertidumbre: las mediciones de este documento son de código (grep y lectura de `main` 38951cdba, sin renders: la
máquina estaba a carga 9–11 en 4 CPU). Los % de uso semanal son **estimaciones** del agente, no medidas. Lo que dice «a
medir» no se ha medido.

---

## 1. Inventario: cómo usa hoy Electric Eye Three.js (medido en el código, 21-12)

| Aspecto | Estado actual | Dónde |
|---|---|---|
| Versión | `three` 0.186.1, `@types/three` 0.186.0, `maplibre-gl` 6.13.0, `@takram/three-atmosphere` 0.19.1 (solo sus funciones GLSL) | `package.json` |
| Renderers | **13** `new THREE.WebGLRenderer`; **8 comparten el contexto de MapLibre**, uno por capa: modelos, decorado, edificios, árboles, hitos, ataques, multitud, vida de ciudad. Cada uno con su caché de programas, su estado y dos `resetState()` por fotograma | `src/modelos3d.ts:1162`, `decorado.ts:109`, `ciudad-edificios3d.ts:846`, `arboles3d.ts:389`, `hitos3d.ts:259`, `capa-ataques.ts:412`, `multitud.ts`, `ciudad-vida3d.ts` |
| Cámara | Ojo recuperado de la matriz de MapLibre (`situarCamara`) en las 8 capas; probado | `src/camara-capa3d.ts`, `scripts/prueba-camara-capas3d.mjs` |
| Materiales | MeshStandard en 34 archivos, MeshPhysical en 17, ShaderMaterial en 12, `onBeforeCompile` en 7 (acabado PBR sin UV con `apPos`) | `src/modelos3d.ts`, `src/plano-detalle.ts` |
| Texturas | **Cero `sampler2D` en edificios, árboles, hitos y catálogo**: todo es procedural (fachadas en el sombreador, acabado por ruido). Solo hay `CanvasTexture`/`DataTexture` generadas | `src/ciudad-edificios3d.ts`, `src/edificios-geometria.ts`, `src/modelos3d.ts:164,610,916` |
| Sombras | `shadowMap` solo en 3 sitios: edificios (PCF, 4096, encajado al suelo visible y a la rejilla de texeles), plano de detalle (2048) y vista espacial (4096). **Las piezas del catálogo sobre el mapa no tienen mapa de sombras**: proyectan una silueta con un **sol fijo de azimut 135°** (`SOL_AZIMUT`), mientras los edificios usan el sol real de la hora y la latitud (`sol-ciudad.ts`). Árboles: plano de sombra + prueba de altura; coches: sombra de contacto | `src/estelas.ts:13`, `src/modelos3d.ts:1415`, `src/ciudad-edificios3d.ts:800–1330`, `src/arboles3d.ts:351,570` |
| Tone mapping / color | ACES en 3 renderers, Neutral en 1, NoToneMapping en 2; salida sRGB; película propia del mapa con curva calibrada (1,0 → 0,875) y marca de emisión en el alfa | `src/luz-piezas3d.ts`, `src/lente-mapa.ts`, `src/compositor-gl.ts` |
| Entorno (IBL) | PMREM de `RoomEnvironment` (estudio) en las piezas; cúpula con degradado + disco de sol en los hitos (`entorno-cielo.ts`). La atmósfera de Bruneton **solo** se usa en el globo | `src/modelos3d.ts:797`, `src/entorno-cielo.ts`, `src/espacio/atmosfera.ts` |
| Posproceso 3D | `EffectComposer` de three solo en `lente-cine.ts` (GTAO, bokeh, bloom, acabado) y solo lo usa el plano de detalle; **la AO está a 0 en los 5 perfiles** (motivo no documentado en el historial accesible) | `src/lente-cine.ts:38–46`, `src/plano-detalle.ts:1768` |
| Posproceso del mapa | Compositor GL propio de una pasada: DoF de tilt-shift, bruma, perspectiva, niveles, película, halación, viñeta, grano | `src/compositor-gl.ts:37` |
| Instancias / lotes | `InstancedMesh` en 24 archivos (árboles, vida de calle, multitud, ruedas); mallas fusionadas por tesela en edificios; `BatchedMesh` y `LOD` de three: no se usan (el LOD es propio) | `src/optimizar3d.ts`, `docs/diagnosticos/rendimiento-3d.md` |
| Llamadas de dibujo (medidas el 17-10) | Florencia z15: 2 950 totales, 168 de 3D, 4,7 M triángulos 3D; Starship despegue: 864/51; catálogo: 9 311 sumando 466 piezas | `docs/diagnosticos/rendimiento-3d.md` |
| Partículas | Billboards (`THREE.Points` y mallas) con fBm «hinchado» y autosombra; **sin fundido contra el suelo ni las fachadas** (no hay lectura de profundidad: el humo corta el suelo en una recta) | `src/efectos-ataque.ts:515` |
| Desenfoque de movimiento | Opcional y apagado por defecto: **3 subfotogramas fijos** promediados en un lienzo 2D de 8 bits con `globalAlpha = 1/(k+1)` (acumulación con pérdida y «copias fantasma» en pasos rápidos) | `src/exportar.ts:1186–1210` |
| Supermuestreo | ×2 siempre en el vídeo final (también sin GPU) | `src/exportar.ts:441–449` |
| WebGPU / TSL | No se usa | — |

**Lo que ya está bien y no hay que tocar**: el ojo situado en todas las capas, la atmósfera de Bruneton con tablas
precalculadas (determinista), las sombras de edificios encajadas a la rejilla de texeles (no tiemblan), la llama
incandescente con marca de emisión, el render por piezas paralelas (exige que nada dependa del fotograma anterior).

## 2. Restricciones que manda el proyecto (de CLAUDE.md y docs/APRENDIZAJES.md)

1. **Determinismo fotograma a fotograma** y por piezas: el render se reparte en tramos con 1 s de calentamiento
   (`servidor/tramos.mjs`). Nada que acumule entre fotogramas (TAA clásico, AO temporal, `accumulate` de N8AO) vale
   tal cual: lo temporal tiene que vivir **dentro** del fotograma (subfotogramas).
2. **SwiftShader** (pruebas y puerta) y **RTX 4050 6 GB con ANGLE D3D11** (render del usuario): una rama de uniforme no
   ahorra nada en SwiftShader (aprendizaje 30-11: se paga aunque nadie la tome); el coste se quita con `#define` por
   variante. Toda textura de datos se lee con `textureLod` y muestreador propio (aprendizaje 16-11).
3. Reglas 1–3 (texturas reales, luz física, sombras coherentes), 10–11 (juez absoluto contra un referente real, crítico
   del vídeo entero) y 12 (todo aprendizaje con prueba en la puerta).
4. La máquina tiene 4 CPU compartidas: **≤ 3 agentes a la vez**, un Chromium por agente con
   `flock -o /tmp/claude-0/chromium.lock`, una sola puerta a la vez.

## 3. Qué hace hoy lo mejor del render web (referentes y técnicas, con fuente)

| Técnica | Qué se ve distinto | Fuente real | Licencia / coste | Encaje en Electric Eye |
|---|---|---|---|---|
| Cascadas de sombra (CSM) | Sombras nítidas cerca de la cámara en planos oblicuos y aún presentes a km | [three.js CSM](https://threejs.org/docs/pages/CSM.html), ejemplo [`webgl_shadowmap_csm`](https://threejs.org/examples/#webgl_shadowmap_csm) | MIT (three); N pasadas de sombra (×3 con 3 cascadas) | Sí, tras unificar el sol (tarea 7). Ojo: `CSM.setupMaterial` parchea los sombreadores y la fachada ya usa `onBeforeCompile` |
| AO en pantalla (N8AO / GTAO) | Contacto y cavidades oscuras sin halo | [N8AO](https://github.com/N8python/n8ao) (CC0, media resolución ×2–4 más rápida, `accumulate` solo sin movimiento), GTAO de three (`GTAOPass`, ya importado) | CC0 / MIT; necesita profundidad y normales propias: **solo** en escenas con renderer propio (plano de detalle, espacio) | Sí en el plano de detalle (tarea 8). En las capas del mapa no: comparten el búfer de MapLibre |
| AO horneada por vértice | Bajos de chasis, pasos de rueda, celosías de la torre «asentados» | Técnica clásica de horneado; aceleración con BVH ([three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh), MIT — licencia a confirmar en el repo) | Coste 0 en el render; CPU al construir | Sí, en el catálogo de 688 piezas (tarea 6) |
| Cielo físico como IBL | Vidrio y metal reflejan el cielo de la hora; sombras azuladas; transición continua día-noche | [@takram/three-atmosphere](https://www.npmjs.com/package/@takram/three-atmosphere) (Bruneton, MIT; ya en el repo) | Un PMREM por cambio de sol | Sí (tarea 1): hoy el reflejo es un estudio (`RoomEnvironment`) o un degradado |
| Texturas PBR reales sin repetición | Muros, tejas, asfalto y metales con grano fotográfico real | [ambientCG](https://ambientcg.com) (CC0), [Poly Haven](https://polyhaven.com/license) (CC0); anti-repetición con [hex-tiling de Mikkelsen, JCGT 2022](https://jcgt.org/published/0011/03/05/paper.pdf) ([demo](https://github.com/mmikk/hextile-demo)) o el de [Heitz y Neyret 2018](https://api.crossref.org/works/10.1145%2F3233304) / [Burley, JCGT 2019](https://www.jcgt.org/published/0008/04/02/paper.pdf) | CC0; 3 lecturas por mapa en hex-tiling; ~20 MB a 1K | Sí (tarea 5). Cuidado: hay webs de «texturas gratis» que NO son CC0 (licencias propias que prohíben redistribuir); solo ambientCG y Poly Haven |
| Desenfoque de movimiento por subfotogramas + jitter | Rotores, misiles y barridos sin copias fantasma; líneas finas (celosía, cables) sin dientes | Obturador de 180° (convención de cine, ya en `exportar.ts`); en three: [`webgl_postprocessing_ssaa`](https://threejs.org/examples/#webgl_postprocessing_ssaa) / `TAARenderPass` (acumula vistas con jitter) | Coste ×N fotogramas solo donde hay movimiento | Sí (tarea 3): N adaptativo y acumulación en coma flotante |
| Partículas suaves | El humo y el polvo se funden con el suelo y las fachadas en vez de cortarlos en recta | Técnica estándar (soft particles); aquí sin búfer de profundidad: contra la cota del terreno y el mapa de alturas de edificios que ya existe (`ciudad-vida3d.ts:1711`) | Casi gratis | Sí (tarea 2) |
| Humo/fuego volumétrico | Bola de fuego y columna con volumen real y autosombra | Ejemplos [`webgpu_volume_fire`, `webgl_volume_cloud`](https://threejs.org/examples/#webgl_volume_cloud); datos de simulación CC0: VDB de EmberGen ([CG Channel, 2020](https://www.cgchannel.com/?p=113054): «fire, smoke plumes and explosions» en CC0) y flipbooks CC0 de [Unity Labs](https://unity.com/blog/engine-platform/free-vfx-image-sequences-flipbooks) | Caro en SwiftShader (raymarching por píxel) | Después del 25 (reserva), con presupuesto de coste |
| Personas con paso real | Escala humana creíble en planos de calle (regla 5) | Modelos CC0 de Quaternius ([«Animated Human Low Poly», CC0](https://opengameart.org/content/animated-human-low-poly)); la base CMU de captura de movimiento tiene **licencia dudosa para uso comercial** ([mocap.cs.cmu.edu](https://mocap.cs.cmu.edu/resources.php): «free for use in research»): no usar | CC0 | Sí (tarea 9), con el paso medido en vídeo real |
| Tejados reales | Siluetas de tejado (dos/cuatro aguas, mansarda, cúpula) del dato y no genéricas | OSM [Simple 3D Buildings](https://wiki.openstreetmap.org/wiki/Simple_3D_Buildings), [`roof:shape`](https://wiki.openstreetmap.org/wiki/Key:roof:shape); [Overture buildings](https://docs.overturemaps.org/guides/buildings) (ODbL, `roof_shape`, `roof_height`, `roof_direction`: [esquema](https://docs.overturemaps.org/schema/reference/buildings/building/)) | ODbL (como OSM); OpenMapTiles **no** trae `roof:shape` | Reserva (tarea 10) |
| Trazado de rayos | Planos héroe de una pieza con luz global real | [three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer) (MIT, WebGL2) | Muy caro; determinista con semilla fija por fotograma | Después del 25, solo plano de detalle en el PC |
| Nubes volumétricas | Nubes con volumen en la subida a la órbita | [@takram/three-clouds](https://www.npmjs.com/package/@takram/three-clouds) (MIT, **beta**, exige el EffectComposer de [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing), Zlib, incompatible con el de three) | Alto | Después del 25 |
| `BatchedMesh` | Menos llamadas de dibujo | [three.js BatchedMesh](https://threejs.org/docs/pages/BatchedMesh.html) (multi-draw con respaldo) | — | **No**: en una escena hay 50–170 llamadas 3D; el cuello son triángulos y relleno, no llamadas |
| WebGPU / TSL | TRAA, SSR, motion blur por velocidad, volúmenes en nodos (ejemplos `webgpu_postprocessing_traa`, `_ssr_*`, `_motion_blur`) | [Manual de WebGPURenderer](https://threejs.org/manual/en/webgpurenderer) | — | **No para estos 3 días**: MapLibre es WebGL2 y un lienzo WebGPU no comparte su contexto ni su profundidad; un usuario midió en r183 ×2 de CPU por llamada y primer fotograma ×5–10 más lento también con `forceWebGL` ([foro three.js](https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904)); y SwiftShader en WebGPU sin probar. Reabrir solo para la vista espacial (lienzo propio) |
| Google Photorealistic 3D Tiles | Ciudades fotogramétricas reales | [3DTilesRendererJS](https://github.com/NASA-AMMOS/3DTilesRendererJS) (Apache-2.0) + API de Google | **De pago y con condiciones que chocan con el producto**: [políticas](https://developers.google.com/maps/documentation/tile/policies) prohíben guardar en caché o precargar, crear contenido derivado y solo permiten vídeos promocionales de ≤ 30 s marcados «for promotional purposes only» | **No** (Electric Eye publica vídeos documentales largos y los renderiza fuera de línea) |
| Cesium ion / OSM Buildings | Edificios de OSM en 3D Tiles | Proveedor de 3DTilesRendererJS con clave de ion | Cuenta y condiciones de ion | **No hace falta**: ya se leen los edificios de OSM por OpenMapTiles |
| MapLibre + three | Patrón oficial: capa a medida con renderer en el lienzo del mapa, también [con sombra](https://maplibre.org/maplibre-gl-js/docs/examples/add-a-3d-model-with-shadow-using-threejs/) | Ejemplos de MapLibre | — | Es lo que ya se hace; el ejemplo usa **un** renderer por capa, que con 8 capas es lo que ya no escala |

Referentes de imagen para el juez absoluto (regla 10): fotos y vídeos con licencia libre, anotados en
`referencias/<tema>/FUENTES.md` de cada tarea: Wikimedia Commons (licencia por archivo), imagen militar de
[DVIDS](https://www.dvidshub.net/about/copyright) (en general sin copyright en EE. UU., con excepciones por archivo y
crédito pedido), vídeo y fotos de NASA/SpaceX ya en `referencias/llamas/`, y los planos medidos de AI Telly
(`referencias/videos/us-space-force/ficha.md`).

## 4. Tabla priorizada

Orden: mayor relación calidad/esfuerzo primero dentro de cada grupo. % = **estimación** del uso semanal para hacerla
completa y con calidad. Todas las pruebas nuevas entran en `scripts/noche/verificar.mjs`.

### Ciudades

| Mejora | Qué se ve distinto | Referente | Coste / riesgo | % (estim.) | Prueba en la puerta |
|---|---|---|---|---|---|
| **1 · Cielo físico como luz y reflejo** (`three-cielo-fisico`) | Muros cortina y metal reflejan el cielo real de la hora (azul arriba, horizonte cálido con sol bajo); caras en sombra azuladas; nada de «estudio» | Bruneton (ya en el repo) + 3 fotos reales de fachadas de vidrio y acero a mediodía y en hora dorada (Commons) + aire de AI Telly | Bajo: un PMREM al cambiar el sol > 1°; determinista | 3 % | `prueba-cielo-fisico.mjs`: B/R del cenit, R/B del horizonte al sol, fachada al sol ≥ 1,3 y en sombra ≤ 0,9 en hora dorada (regla 2 de `directives/estilo-cine-realista.md`), suavidad al mover el sol |
| **4 · Un solo renderer y un solo sol para las 8 capas 3D** (`three-renderer-unico`) | Tanques, coches, árboles y monumentos con la sombra de los edificios encima y la suya propia en la dirección del sol real (hoy el catálogo usa un sol fijo de 135°) | Fotos reales de calle con sol (Commons): sombra en el asfalto frente al sol; dirección de sombra = azimut del sol | Alto (toca las 8 capas); paso 1 debe ser idéntico byte a byte | 9 % | `prueba-renderer-unico.mjs` (paso 1: imagen idéntica, menos programas compilados, menos tiempo del primer fotograma); `prueba-sombra-comun.mjs` (paso 2: ángulo entre sombras de pieza y de edificio ≤ 2°, pieza bajo sombra de edificio ≤ 0,6 de la luz al sol, longitud = h / tan(elevación) ± 10 %) |
| **5 · Texturas reales CC0 sin repetición** (`three-materiales-cc0`) | Ladrillo, revoco, sillería, teja, pizarra, zinc, asfalto y hormigón con grano de foto en vez de color con ruido | Fotos oblicuas reales de fachadas del mismo tipo a la misma escala (Commons) | Medio: 3 lecturas por mapa (hex-tiling); ~20 MB | 6 % | `prueba-materiales-cc0.mjs`: varianza local de la fachada 0,8–1,25 × la del referente, trama ≤ 0,15 (malo conocido sin hex-tiling ≥ 0,3), color medio a z15 sin cambio (≤ 2 niveles), coste ≤ ×1,25 en SwiftShader, licencias en `public/ATRIBUCIONES.md` |
| **7 · Cascadas de sombra en oblicuo** (`three-sombras-csm`) | Sombras de edificios nítidas en primer plano a 45–75° de inclinación y presentes hasta el fondo | Penumbra física del sol (0,53° de diámetro: ancho ≈ distancia al obstáculo × 0,0093) y fotos de calle | Medio: 3 pasadas de sombra solo con inclinación > 35° | 4 % | `prueba-sombras-oblicuo.mjs`: ancho del borde de sombra en pantalla, temblor entre fotogramas ≤ 0,25 px, sin costura entre cascadas (≤ 2 niveles) |
| 10 · Tejados del dato (reserva, `three-tejados`) | Siluetas de tejado reales (dos/cuatro aguas, mansarda, cúpula) | Overture/OSM `roof:shape` + fotos aéreas oblicuas | Medio-alto: dato nuevo por zona | 6 % | `prueba-tejados.mjs`: % de edificios con su forma del dato en Florencia y París; altura de cumbrera |

### Piezas y animaciones del catálogo

| Mejora | Qué se ve distinto | Referente | Coste / riesgo | % (estim.) | Prueba en la puerta |
|---|---|---|---|---|---|
| **6 · AO horneada por vértice** (`three-ao-piezas`) | Pasos de rueda, bajos, juntas de torreta y celosías con oscuridad de contacto: las piezas dejan de parecer de plástico | Fotos reales (DVIDS/Commons) del mismo vehículo: razón de luz bajos/techo | Bajo en render; CPU al construir; regenerar miniaturas | 4 % | `prueba-ao-piezas.mjs`: factor de AO en cavidades ≤ 0,6 y en techos ≥ 0,9, mismo resultado en dos construcciones, tiempo de construcción |
| **9 · Personas con paso medido** (`three-gente-paso`) | Peatones y tropas que andan con ciclo de piernas y brazos, sin patinar | Vídeo real de gente andando (Commons/DVIDS), medido fotograma a fotograma (cadencia y zancada) | Medio | 5 % | `prueba-gente-paso.mjs`: altura 1,60–1,90 m, cadencia y zancada dentro de lo medido, pie de apoyo quieto (≤ 2 cm), una llamada por parte |

### Efectos (fuego, humo, explosiones, agua)

| Mejora | Qué se ve distinto | Referente | Coste / riesgo | % (estim.) | Prueba en la puerta |
|---|---|---|---|---|---|
| **2 · Humo y polvo suaves contra suelo y fachadas** (`three-humo-suave`) | La nube del despegue, el polvo y el humo de impacto se funden con el suelo y las fachadas sin una recta de corte | `referencias/llamas/despegue-nube-ift5.jpg` y vídeo de impactos de DVIDS | Muy bajo | 2 % | `prueba-humo-suave.mjs`: borde recto en el contacto (en la caja del sujeto) frente al malo conocido de main; fotogramas sin humo idénticos; coste ≤ +5 % |
| Humo y fuego volumétricos (después del 25) | Bola de fuego y columna con volumen y luz propia | VDB CC0 de EmberGen, flipbooks CC0 de Unity Labs, DVIDS | Alto en SwiftShader | 7 % | prueba con autosombra, borde turbulento y subida de luz local > 0,2 (regla 17) |
| Agua | — | — | Ya está muy trabajada (`agua-viva.ts`); no entra en estos 3 días | — | — |

### Cámara y animación

| Mejora | Qué se ve distinto | Referente | Coste / riesgo | % (estim.) | Prueba en la puerta |
|---|---|---|---|---|---|
| **3 · Desenfoque de movimiento real** (`three-movimiento`) | Rotores, misiles y barridos de cámara con estela continua (obturador de 180°) en vez de 3 copias; sin bandas por acumular en 8 bits; celosía y cables sin dientes (jitter subpíxel solo en las capas 3D) | Vídeo real de lanzamiento y de helicóptero (NASA/DVIDS); convención del obturador de 180° | Medio: ×N fotogramas solo donde hay movimiento | 4 % | `prueba-movimiento.mjs` + nuevo FANTASMA en `execution/critico_video.py`: sin copias separadas en la dirección del movimiento (malo conocido: 3 subfotogramas), error de acumulación ≤ 0,5 niveles frente a coma flotante, coste total ≤ ×1,6 en el reel Necoclí → ISS, tramos idénticos |

### Posprocesado global

| Mejora | Qué se ve distinto | Referente | Coste / riesgo | % (estim.) | Prueba en la puerta |
|---|---|---|---|---|---|
| **8 · AO en pantalla en el plano de detalle** (`three-ao-detalle`) | Primeros planos de piezas (tanque, Starship, ISS) con contacto y cavidades reales | Fotos reales del mismo vehículo; N8AO/GTAO | Bajo (ya está cableado con AO a 0) | 2 % | `prueba-ao-detalle.mjs`: oscurecimiento de cavidades, sin halo > 3 px fuera de la silueta (malo conocido: radio grande), idéntico en dos pasadas |
| Trazado de rayos de planos héroe (después) | Luz global real en una pieza | three-gpu-pathtracer | Muy alto | 6 % | — |

## 5. Plan de 3 días (tandas de 3 agentes, una fusión y una puerta por día)

Cada tarea tiene su encargo en `docs/noche/tareas/<rama>.md` y su línea en `docs/noche/cola.md` (sección
«Fase 2 · Three.js brutal»). Las reglas comunes de `_comun.md` valen para todas. El coordinador fusiona las tres ramas
de cada día en una sola fusión conjunta (`fusion-3d-<n>`) y pasa **una** puerta por la noche.

| Día | Tanda (≤ 3 agentes en paralelo) | Por qué este orden | Cierre del día |
|---|---|---|---|
| **23-12** | `three-cielo-fisico` · `three-humo-suave` · `three-movimiento` | Riesgo bajo, efecto inmediato en todos los vídeos, archivos casi disjuntos (luz/entorno · partículas · exportar). El cielo va primero porque el resto de tareas 3D lo usan como luz | Fusión 1 + puerta; render de revisión del reel Necoclí → ISS en el PC con `desenfoqueMovimiento` |
| **24-12** | `three-renderer-unico` · `three-materiales-cc0` · `three-ao-piezas` | El renderer único es la base del sol y la sombra comunes (y de las cascadas del 25). Materiales y AO tocan sombreadores de pieza y de fachada, no la construcción del renderer: se reparten así para que los conflictos sean pequeños (materiales en `src/materiales-reales.ts` nuevo, AO en `src/ao-vertices.ts` nuevo) | Fusión 2 + puerta; miniaturas del catálogo regeneradas (`npm run miniaturas-objetos -- --todas`, un Chromium) |
| **25-12** | `three-sombras-csm` · `three-ao-detalle` · `three-gente-paso` (reserva: `three-tejados` si una cae o termina pronto) | Las cascadas necesitan el sol común ya en `main` | Fusión 3 + puerta; lámina final antes/después (ciudad de día, ciudad en hora dorada, combate urbano, despegue) y informe en tabla Logramos · Obtuvimos · Resolvimos · Falta |

Criterios generales de aceptación (todas): (a) cada cifra de la prueba se mide contra un referente REAL guardado en
`referencias/<tema>/` con su licencia, no solo contra `main`; (b) el malo conocido (el comportamiento de `main` o el
defecto sintético) falla la prueba y el arreglo la pasa; (c) mismo fotograma dos veces = misma imagen; (d)
`prueba-camara-capas3d`, `prueba-perfil-luz`, `prueba-cine-pelicula`, `prueba-render-tramos` y el crítico del vídeo
siguen pasando; (e) lámina `docs/img/three-<tema>.jpg` revisada con Read con la pregunta «¿pasaría por una imagen real?»;
(f) aprendizaje en CLAUDE.md con su prueba.

Riesgos y plan B (regla 8):
- Si `three-renderer-unico` no llega a imagen idéntica en el paso 1 antes de media tarde del 24, se sube solo el sol
  común para las piezas (azimut y elevación de `sol-ciudad.ts` en lugar de `SOL_AZIMUT` fijo) y las cascadas del 25 se
  hacen solo en la capa de edificios.
- Si un efecto supera su presupuesto de coste en SwiftShader, entra con `#define` solo en el vídeo final con GPU, y la
  prueba se corre a baja resolución (nunca un `if` de uniforme).
- Si la descarga de texturas CC0 falla, se usa la otra fuente (Poly Haven ↔ ambientCG) sin esperar más de 15 min.

## 6. Lo que NO se hace (y por qué)

- **Migrar a WebGPU/TSL**: no comparte contexto ni profundidad con MapLibre (WebGL2), más CPU por llamada según una
  medida pública en r183 y SwiftShader sin probar. Reabrir para la vista espacial cuando WebGPURenderer madure.
- **Google Photorealistic 3D Tiles**: de pago; sin caché ni contenido derivado y vídeos ≤ 30 s marcados como
  promocionales: incompatible con vídeos documentales renderizados fuera de línea.
- **TAA clásico, AO o nubes con acumulación temporal entre fotogramas**: rompen el render por piezas paralelas.
- **BatchedMesh**: no ataca el cuello medido (triángulos y relleno).
- **Captura de movimiento de la CMU**: licencia comercial no confirmada.

## Fuentes

- three.js: [lista de ejemplos r186 (files.json)](https://threejs.org/examples/files.json), [CSM](https://threejs.org/docs/pages/CSM.html), [BatchedMesh](https://threejs.org/docs/pages/BatchedMesh.html), [WebGPURenderer](https://threejs.org/manual/en/webgpurenderer)
- [Informe de rendimiento de WebGPURenderer r183 (foro three.js)](https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904)
- [N8AO (CC0)](https://github.com/N8python/n8ao) · [pmndrs/postprocessing (Zlib)](https://github.com/pmndrs/postprocessing) · [three-gpu-pathtracer (MIT)](https://github.com/gkjohnson/three-gpu-pathtracer) · [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh)
- [@takram/three-atmosphere](https://www.npmjs.com/package/@takram/three-atmosphere) · [@takram/three-clouds](https://www.npmjs.com/package/@takram/three-clouds)
- [3DTilesRendererJS (Apache-2.0)](https://github.com/NASA-AMMOS/3DTilesRendererJS) · [Políticas de Map Tiles API de Google](https://developers.google.com/maps/documentation/tile/policies)
- [Overture buildings (ODbL)](https://docs.overturemaps.org/guides/buildings) · [esquema building](https://docs.overturemaps.org/schema/reference/buildings/building/) · [OSM Simple 3D Buildings](https://wiki.openstreetmap.org/wiki/Simple_3D_Buildings) · [OSM roof:shape](https://wiki.openstreetmap.org/wiki/Key:roof:shape)
- [ambientCG (CC0)](https://ambientcg.com) · [Poly Haven, licencia CC0](https://polyhaven.com/license)
- [Mikkelsen, «Practical Real-Time Hex-Tiling», JCGT 2022](https://jcgt.org/published/0011/03/05/paper.pdf) · [hextile-demo](https://github.com/mmikk/hextile-demo) · [Heitz y Neyret 2018 (DOI)](https://api.crossref.org/works/10.1145%2F3233304) · [Burley, JCGT 2019](https://www.jcgt.org/published/0008/04/02/paper.pdf)
- [CG Channel: simulaciones CC0 de EmberGen (2020)](https://www.cgchannel.com/?p=113054) · [Unity Labs: flipbooks CC0](https://unity.com/blog/engine-platform/free-vfx-image-sequences-flipbooks)
- [Quaternius «Animated Human Low Poly» (CC0)](https://opengameart.org/content/animated-human-low-poly) · [CMU Motion Capture (uso en investigación)](https://mocap.cs.cmu.edu/resources.php)
- [MapLibre: modelo 3D con sombra en three.js](https://maplibre.org/maplibre-gl-js/docs/examples/add-a-3d-model-with-shadow-using-threejs/) · [DVIDS: copyright](https://www.dvidshub.net/about/copyright)
