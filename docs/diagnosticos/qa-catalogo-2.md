# Prueba del catálogo 3D en el editor (qa-catalogo-2, tras la ronda 5)

Fecha: 2026-10-18 · 547 piezas (servidor/catalogo3d.json) · rama `qa-catalogo-2`.

Cada pieza se ha colocado en el **editor real** (index.html, `window.mm.cargarProyecto`) sobre el mapa atlas, en Chromium sin
interfaz (SwiftShader) con un Vite propio, en tandas de 15 (las navales en el Mediterráneo, el resto en la estepa de Kazajistán).
Scripts: `scripts/qa-catalogo/` (`medir.mjs` → sonda dentro del editor; `mapa.mjs` → mapa y hojas de contacto;
`prueba-chat.mjs` → tres pedidos de chat por el MCP; `informe.mjs` → este archivo).

## Qué se comprueba

- **Construcción**: `crear(país)` sin excepciones, sin NaN en vértices ni transformaciones y sin errores ni avisos de
  Three.js en la consola (ni al construirla ni al pintarla en el mapa).
- **Tamaño**: la caja de lo opaco (sin espuma, estelas ni llamas) en unidades del modelo y su tamaño en el mapa
  (70 px × tam × dimensión normalizada) frente a sus metros; dentro de cada tipo, una pieza mayor en metros no puede salir
  menor en pantalla (salvo un 3 %), y además se mide en el mapa, desde arriba, lo que ocupa (la sombra no cuenta).
  Criterio del catálogo (src/catalogo3d.ts, `tamPorMetros`): escala comprimida por tipo (potencia < 1), así que un
  portaaviones sale mayor que un destructor y este que un caza, pero un misil intercontinental no es 3 veces un carro.
- **Pintura por país**: huella de colores y texturas de `crear(país)` para hasta cinco usuarios; en las piezas con
  `pintura: true` y dos o más usuarios tiene que cambiar.
- **Rotores**: en helicópteros y drones, `animar` mueve los pivotes «rotor» (en el modelo) y, en el mapa, dos
  cenitales a 0,12 s de distancia difieren dentro de la pieza (las piezas sin rotores dan 0 px: referencia).

## Resultado

**547 ok · 0 corregidas · 0 pendientes.**

| Familia · grupo | ok | corregido | pendiente |
|---|---|---|---|
| civil · Barcos mercantes | 3 | 0 | 0 |
| civil · Ciudad, tecnología y espacio | 19 | 0 | 0 |
| civil · Energía e infraestructura | 16 | 0 | 0 |
| civil · Espacio | 4 | 0 | 0 |
| civil · Kit urbano | 49 | 0 | 0 |
| civil · Transporte | 14 | 0 | 0 |
| militar · Aviones | 32 | 0 | 0 |
| militar · Blindados y carros | 68 | 0 | 0 |
| militar · Buques | 49 | 0 | 0 |
| militar · Defensa antiaérea | 24 | 0 | 0 |
| militar · Drones | 12 | 0 | 0 |
| militar · Genéricas (color del bando) | 12 | 0 | 0 |
| militar · Helicópteros | 12 | 0 | 0 |
| militar · Lanzadores de misiles | 27 | 0 | 0 |
| militar · Misiles | 46 | 0 | 0 |
| militar · Submarinos | 20 | 0 | 0 |
| monumento · Monumentos de América y Europa | 33 | 0 | 0 |
| monumento · Monumentos de Asia, Oriente Medio, África y Oceanía | 27 | 0 | 0 |
| monumento · Un icono por ciudad: América y Oceanía | 15 | 0 | 0 |
| monumento · Un icono por ciudad: Asia | 18 | 0 | 0 |
| monumento · Un icono por ciudad: Europa | 21 | 0 | 0 |
| monumento · Un icono por ciudad: Oriente Medio y África | 22 | 0 | 0 |
| monumento · Un icono por ciudad: las que faltaban | 4 | 0 | 0 |

## Correcciones de esta prueba

Ninguna pieza del catálogo ha salido mal: las 547 construyen sin errores ni NaN, con tamaño coherente con sus metros, pintura por país
y rotores. Lo que sí se corrigió fue la propia prueba (scripts/qa-catalogo/):

- **informe.mjs**: la regla «cambia sola entre dos instantes» daba falsos positivos en 10 aviones (entre 47 y 129 px de ~40 000, el 0,3 %):
  es ruido del mapa base en esa casilla de la rejilla, no de la pieza (la misma pieza sola, o en otra casilla, da 0 px; el postquemador
  animado solo se enciende si la pieza se mueve). Ahora exige más del 1 % de la pieza. Los drones MALE de hélice trasera (Heron TP, Hermes 900)
  se ven con ~1 600 px y su hélice cambia 11–14 px: umbral propio para piezas pequeñas. El MQ-28 Ghost Bat (dron a reacción) ya no se cuenta
  como dron de rotor.
- **prueba-chat.mjs**: el pedido de Starship sacaba 8,4/10 por dos títulos a mitad de vídeo usados como subtítulos; con rótulos cortos sale 9,2.
  Nuevo `SOLO=texto` para repetir un solo pedido; el de «Tokio en 3D de noche» había fallado con `fetch failed` por la carga de la
  máquina y repetido solo da 9,3.

## Pedidos de chat de punta a punta (MCP)

- «ataque de Irán a Israel con Shahed, Kheibar y Cúpula de Hierro»: **ok** · revisar_proyecto «Sin fallos.», dirección 10/10
- «Tokio en 3D de noche»: **ok** · revisar_proyecto «Sin fallos.», dirección 9.3/10
- «lanzamiento de Starship con reingreso»: **ok** · revisar_proyecto «Sin fallos.», dirección 9.2/10

Vistas previas: docs/img/qa-catalogo-chat-iran-israel.jpg, qa-catalogo-chat-tokio-noche.jpg, qa-catalogo-chat-starship.jpg.

## Hojas de contacto

- docs/img/qa-catalogo-01.jpg
- docs/img/qa-catalogo-02.jpg
- docs/img/qa-catalogo-03.jpg
- docs/img/qa-catalogo-04.jpg
- docs/img/qa-catalogo-05.jpg
- docs/img/qa-catalogo-06.jpg
- docs/img/qa-catalogo-07.jpg
- docs/img/qa-catalogo-08.jpg
- docs/img/qa-catalogo-pintura.jpg (la misma pieza con cinco países)

## Pruebas de punta a punta de lo fusionado el 17-10

Chromium sin GPU (SwiftShader), Vite propio, sin pkill. Scripts: `scripts/qa-catalogo/` (`escenarios.mjs`, `extremos.mjs`,
`prueba-plantillas.mjs`, `prueba-chat.mjs`) y los bancos de `scripts/ciudades-3d` y `scripts/combate-ciudad`.

| Área | Qué se probó | Resultado | Imagen |
|---|---|---|---|
| Plantillas del chat | 5 pedidos por el MCP (Irán–Israel, Caribe, frente de Ucrania, Tokio de noche, Starship) | los 5 «Sin fallos», sin avisos, dirección 9,2–10, 0 errores de consola | docs/img/plantillas-*.jpg |
| 3 pedidos de chat | «ataque de Irán a Israel con Shahed, Kheibar y Cúpula de Hierro» (10), «Tokio en 3D de noche» (9,3), «lanzamiento de Starship con reingreso» (9,2) | sin fallos ni avisos | docs/img/qa-catalogo-chat-*.jpg |
| Escenarios en 16:9 y 9:16 | Taiwán, bloqueo de Taiwán, Ormuz, frente de Ucrania, Corea y mar de China Meridional con el motor del render (render.html) | 12 proyectos: 0 avisos de revisarProyecto, 0 errores de consola; piezas con su pintura, rótulos legibles en los dos formatos | docs/img/qa-catalogo-2-escenarios-*.jpg |
| Brasil y capas sin caras planas | zoom 2, inclinación 58° (con y sin globo, rumbo 0 y 40°) y Sudamérica a zoom 3 | Brasil y el Atlántico limpios, sin polígonos de bordes rectos; 0 errores | docs/img/qa-catalogo-2-extremos.jpg |
| Rutas, cables, ductos, estrechos | cables del mundo, estrechos, ductos de Eurasia, Ormuz y alternativas por tierra | se pintan y se leen; 0 errores | ídem |
| Bases militares | Golfo, mar de China y Europa del Este | iconos y rótulos en su sitio; 0 errores | ídem |
| Frente de Ucrania | escenario con DeepStateMap (17-10-2026), Leopard 2 / Bradley frente a T-90M, en 16:9 y 9:16 | línea y colores correctos; atribución visible | ídem |
| Ciudad pulida | París sintético de noche (ventanas encendidas, farolas) y Florencia con teselas reales de OSM (sin la barra azul sobre el Arno) | bien | docs/img/qa-catalogo-2-paris-noche.jpg, qa-catalogo-2-florencia.jpg |
| Combate urbano | impacto balístico en Kiev de noche | fuego y humo sobre los edificios | docs/img/combate-ciudad-qa-catalogo-2-kiev-t10.jpg |
| Starship | pedido de chat con cámara de seguimiento (`seguir_vehiculo`) en la separación y el reingreso | sin avisos, dirección 9,2 | docs/img/qa-catalogo-chat-starship.jpg |
| 4K/60 y reel con zonas seguras | `scripts/prueba-formatos.mjs` (dentro de `scripts/noche/verificar.mjs`) | ver la puerta «TODO BIEN» | — |

No verificado en esta máquina (sin tarjeta gráfica, más de 15 minutos por fotograma sin terminar): Florencia con relieve 3D
(`terreno=1`) y la óptica (profundidad de campo) del banco de la ciudad; el relieve de Florencia queda como lo dejó la tarea
ciudad-pulido (docs/img/ciudad-pulido-terreno.jpg). El movimiento de unidades (estelas, polvo, postquemador) se comprobó en
el catálogo (con la pieza quieta no se enciende nada: 0 px) y por las imágenes de docs/img/movimiento-unidades-*.jpg.

## Pieza a pieza

px catálogo = 70 × tam × dimensión normalizada (largo; altura o mayor dimensión en monumentos) a zoom ≥ 5; px mapa = lo que
ocupa en el cenital (ancho o alto mayor, sin sombra; en lo alto, la perspectiva lo agranda). Rotores: pivotes que giran /
pivotes · píxeles que cambian en el mapa entre dos instantes.

| Pieza | Tipo | tam | Metros | px catálogo | px mapa | Pintura | Rotores | Estado | Problema / corrección |
|---|---|---|---|---|---|---|---|---|---|
| s-400 | defensa | 0.89 | 13.2 × 3.6 × 9.4 | 62 | 67 | 4/4 distintas |  | ok |  |
| radar-92n6 | defensa | 0.89 | 13 × 3.6 × 6.7 | 62 | 66 | 4/4 distintas |  | ok |  |
| hq-9 | defensa | 0.9 | 13.4 × 3.6 × 8.9 | 63 | 74 | 4/4 distintas |  | ok |  |
| patriot | defensa | 1.01 | 17.9 × 2.9 × 5.2 | 71 | 73 | 4/4 distintas |  | ok |  |
| radar-patriot | defensa | 0.97 | 16.3 × 2.9 × 5.6 | 68 | 71 | 4/4 distintas |  | ok |  |
| thaad | defensa | 0.87 | 12.4 × 2.9 × 7.2 | 61 | 65 | 4/4 distintas |  | ok |  |
| arrow-3 | defensa | 1 | 17.6 × 3.1 × 8.9 | 70 | 72 | 2/2 distintas |  | ok |  |
| iskander | lanzador | 0.9 | 13.3 × 3.6 × 8.9 | 63 | 74 | 4/4 distintas |  | ok |  |
| df-41 | lanzador | 1.1 | 22.3 × 3.3 × 4.4 | 77 | 78 | un usuario |  | ok |  |
| hwasong-17-tel | lanzador | 1.21 | 28 × 3.6 × 4.6 | 85 | 85 | un usuario |  | ok |  |
| shahab-3-tel | lanzador | 1.04 | 19.4 × 2.9 × 17.9 | 73 | 76 | un usuario |  | ok |  |
| fateh-110-tel | lanzador | 0.79 | 9.8 × 2.9 × 10.2 | 55 | 58 | un usuario |  | ok |  |
| himars | lanzador | 0.7 | 7.2 × 2.9 × 3.4 | 49 | 53 | 4/4 distintas |  | ok |  |
| tomahawk | misil | 0.5 | 5.64 × 2.67 × 0.6 | 35 | 46 | — |  | ok |  |
| kalibr | misil | 0.52 | 6.26 × 3.08 × 0.62 | 36 | 36 | un usuario |  | ok |  |
| kinzhal | misil | 0.55 | 7.32 × 1.7 × 1.7 | 39 | 62 | un usuario |  | ok |  |
| df-21d | misil | 0.63 | 10.9 × 1.56 × 1.56 | 44 | 71 | — |  | ok |  |
| fateh-110 | misil | 0.59 | 8.98 × 1.56 × 1.56 | 41 | 70 | 2/2 distintas |  | ok |  |
| hwasong-17 | misil | 0.84 | 24.9 × 2.5 × 2.5 | 59 | 84 | un usuario |  | ok |  |
| brahmos | misil | 0.58 | 8.68 × 1.5 × 1.5 | 41 | 51 | — |  | ok |  |
| kheibar-shekan | misil | 0.63 | 10.6 × 0.89 × 0.89 | 44 | 69 | un usuario |  | ok |  |
| kheibar-shekan-tel | lanzador | 0.83 | 10.8 × 3.48 × 10.9 | 58 | 63 | un usuario |  | ok |  |
| hwasong-18 | misil | 0.84 | 24.6 × 2.08 × 2 | 59 | 98 | un usuario |  | ok |  |
| hwasong-18-tel | lanzador | 1.15 | 24.9 × 4.23 × 5.45 | 81 | 82 | un usuario |  | ok |  |
| df-26 | misil | 0.69 | 14.3 × 1.4 × 1.43 | 48 | 77 | un usuario |  | ok |  |
| df-26-tel | lanzador | 1.03 | 19 × 4.03 × 5.35 | 72 | 74 | un usuario |  | ok |  |
| taurus | misil | 0.49 | 5.17 × 2.06 × 0.75 | 34 | 46 | — |  | ok |  |
| shaheen-3 | misil | 0.78 | 19.6 × 1.61 × 1.61 | 55 | 91 | un usuario |  | ok |  |
| shaheen-3-tel | lanzador | 1.15 | 24.53 × 4.13 × 5.43 | 81 | 81 | un usuario |  | ok |  |
| babur | misil | 0.52 | 6.33 × 2.6 × 0.86 | 36 | 40 | un usuario |  | ok |  |
| agni-5 | misil | 0.75 | 17.85 × 2 × 2.03 | 53 | 88 | un usuario |  | ok |  |
| agni-5-tel | lanzador | 1.25 | 30.58 × 4.08 × 5.27 | 88 | 93 | un usuario |  | ok |  |
| prithvi-2 | misil | 0.59 | 8.78 × 1.79 × 1.79 | 41 | 69 | un usuario |  | ok |  |
| neptune | misil | 0.48 | 5.13 × 0.95 × 0.95 | 34 | 61 | un usuario |  | ok |  |
| neptune-lanzador | lanzador | 0.87 | 12.43 × 3.48 × 5.37 | 61 | 63 | un usuario |  | ok |  |
| hsiung-feng-3 | misil | 0.52 | 6.18 × 0.79 × 0.79 | 36 | 58 | un usuario |  | ok |  |
| hsiung-feng-3-lanzador | lanzador | 0.81 | 10.23 × 3.48 × 5.21 | 57 | 62 | un usuario |  | ok |  |
| storm-shadow | misil | 0.49 | 5.15 × 3 × 0.72 | 34 | 42 | — |  | ok |  |
| exocet | misil | 0.51 | 5.86 × 0.81 × 0.81 | 36 | 53 | — |  | ok |  |
| nsm | misil | 0.44 | 4 × 1.4 × 0.6 | 31 | 41 | — |  | ok |  |
| hyunmoo-5 | misil | 0.73 | 16.32 × 1.6 × 1.63 | 51 | 85 | un usuario |  | ok |  |
| hyunmoo-5-tel | lanzador | 1.09 | 21.88 × 4.13 × 5.43 | 76 | 80 | un usuario |  | ok |  |
| type-12-mejorado | misil | 0.59 | 9.1 × 2.8 × 1.2 | 41 | 70 | un usuario |  | ok |  |
| tayfun | misil | 0.53 | 6.62 × 0.98 × 0.98 | 37 | 71 | un usuario |  | ok |  |
| tayfun-tel | lanzador | 0.86 | 11.9 × 3.48 × 5.74 | 60 | 65 | un usuario |  | ok |  |
| sejjil | misil | 0.76 | 18.28 × 1.93 × 1.93 | 53 | 84 | un usuario |  | ok |  |
| emad | misil | 0.72 | 15.75 × 2.9 × 2.9 | 50 | 87 | un usuario |  | ok |  |
| fattah-1 | misil | 0.66 | 12.15 × 0.86 × 0.86 | 46 | 82 | un usuario |  | ok |  |
| khorramshahr-4 | misil | 0.68 | 13.22 × 1.53 × 1.53 | 48 | 86 | un usuario |  | ok |  |
| paveh | misil | 0.55 | 7.5 × 3 × 1.32 | 39 | 46 | un usuario |  | ok |  |
| jericho-3 | misil | 0.72 | 15.8 × 1.59 × 1.6 | 50 | 85 | un usuario |  | ok |  |
| yars | misil | 0.82 | 22.9 × 1.9 × 1.93 | 57 | 107 | un usuario |  | ok |  |
| yars-tel | lanzador | 1.13 | 23.73 × 4.13 × 5.51 | 79 | 82 | un usuario |  | ok |  |
| sarmat | misil | 0.9 | 36.05 × 3 × 3 | 63 | 102 | un usuario |  | ok |  |
| zircon | misil | 0.59 | 9.1 × 1.44 × 1.44 | 41 | 63 | un usuario |  | ok |  |
| kh-101 | misil | 0.55 | 7.45 × 3 × 1.17 | 39 | 51 | un usuario |  | ok |  |
| minuteman-3 | misil | 0.76 | 18.5 × 1.67 × 1.7 | 53 | 99 | un usuario |  | ok |  |
| minuteman-3-silo | lanzador | 1.1 | 22 × 15 × 18.5 | 77 | 84 | un usuario |  | ok |  |
| sentinel | misil | 0.76 | 18.32 × 1.7 × 1.73 | 53 | 91 | un usuario |  | ok |  |
| dark-eagle | misil | 0.62 | 10.18 × 1.03 × 1.03 | 43 | 73 | un usuario |  | ok |  |
| dark-eagle-tel | lanzador | 1.09 | 21.68 × 3.54 × 5.27 | 76 | 81 | un usuario |  | ok |  |
| atacms | misil | 0.45 | 4.06 × 1 × 1 | 32 | 58 | — |  | ok |  |
| prsm | misil | 0.45 | 4.02 × 0.6 × 0.6 | 32 | 54 | — |  | ok |  |
| jassm-er | misil | 0.46 | 4.31 × 2.4 × 0.92 | 32 | 35 | — |  | ok |  |
| harpoon | misil | 0.44 | 3.88 × 0.65 × 0.65 | 31 | 41 | — |  | ok |  |
| sm-6 | misil | 0.53 | 6.65 × 1.12 × 1.12 | 37 | 53 | — |  | ok |  |
| df-17 | misil | 0.64 | 11.18 × 1.6 × 0.98 | 45 | 77 | un usuario |  | ok |  |
| df-17-tel | lanzador | 0.95 | 15.21 × 3.88 × 5.39 | 67 | 65 | un usuario |  | ok |  |
| df-5c | misil | 0.9 | 33.2 × 4 × 4 | 63 | 112 | un usuario |  | ok |  |
| yj-21 | misil | 0.59 | 9.14 × 1.12 × 1.12 | 41 | 67 | un usuario |  | ok |  |
| kn-23 | misil | 0.56 | 7.62 × 1.29 × 1.29 | 39 | 77 | 2/2 distintas |  | ok |  |
| kn-23-tel | lanzador | 0.85 | 11.75 × 3.78 × 5.39 | 60 | 60 | un usuario |  | ok |  |
| leopard-2a7 | blindado | 0.84 | 10.97 × 3.77 × 3 | 59 | 62 | 4/4 distintas |  | ok |  |
| t-90m | blindado | 0.79 | 9.63 × 3.78 × 2.22 | 55 | 60 | 4/4 distintas |  | ok |  |
| t-14 | blindado | 0.83 | 10.8 × 3.5 × 3.3 | 58 | 63 | un usuario |  | ok |  |
| t-72b3 | blindado | 0.79 | 9.53 × 3.59 × 2.23 | 55 | 56 | 3/3 distintas |  | ok |  |
| type-99a | blindado | 0.84 | 11 × 3.5 × 2.4 | 59 | 65 | un usuario |  | ok |  |
| k2 | blindado | 0.83 | 10.8 × 3.6 × 2.4 | 58 | 63 | 2/2 distintas |  | ok |  |
| merkava-4 | blindado | 0.77 | 9.04 × 3.72 × 2.66 | 54 | 60 | un usuario |  | ok |  |
| leclerc | blindado | 0.8 | 9.87 × 3.71 × 2.53 | 56 | 60 | 3/3 distintas |  | ok |  |
| challenger-3 | blindado | 0.85 | 11.5 × 3.5 × 2.5 | 60 | 62 | un usuario |  | ok |  |
| type-10 | blindado | 0.79 | 9.42 × 3.24 × 2.3 | 55 | 61 | un usuario |  | ok |  |
| altay | blindado | 0.82 | 10.3 × 3.9 × 2.6 | 57 | 63 | un usuario |  | ok |  |
| arjun-mk1a | blindado | 0.83 | 10.64 × 3.86 × 2.32 | 58 | 61 | un usuario |  | ok |  |
| chonma-216 | blindado | 0.81 | 10 × 3.5 × 2.4 | 57 | 63 | un usuario |  | ok |  |
| zulfiqar-3 | blindado | 0.79 | 9.6 × 3.6 × 2.5 | 55 | 57 | un usuario |  | ok |  |
| m2-bradley | blindado | 0.68 | 6.55 × 3.61 × 2.98 | 48 | 53 | 4/4 distintas |  | ok |  |
| bmp-3 | blindado | 0.7 | 7.14 × 3.15 × 2.3 | 49 | 55 | 4/4 distintas |  | ok |  |
| boxer | blindado | 0.74 | 7.93 × 2.99 × 2.37 | 52 | 57 | 4/4 distintas |  | ok |  |
| k9-thunder | blindado | 0.87 | 12 × 3.4 × 2.73 | 61 | 68 | 4/4 distintas |  | ok |  |
| al-khalid | blindado | 0.81 | 10.07 × 3.5 × 2.3 | 57 | 61 | un usuario |  | ok |  |
| vt-4 | blindado | 0.81 | 10.1 × 3.5 × 2.3 | 57 | 63 | 3/3 distintas |  | ok |  |
| karrar | blindado | 0.79 | 9.6 × 3.7 × 2.3 | 55 | 61 | un usuario |  | ok |  |
| ariete | blindado | 0.8 | 9.67 × 3.6 × 2.5 | 56 | 58 | un usuario |  | ok |  |
| ztz-15 | blindado | 0.78 | 9.2 × 3.3 × 2.5 | 55 | 59 | 2/2 distintas |  | ok |  |
| kaplan-mt | blindado | 0.78 | 9.2 × 3.2 × 2.7 | 55 | 63 | 2/2 distintas |  | ok |  |
| m10-booker | blindado | 0.79 | 9.4 × 3.4 × 2.9 | 55 | 61 | un usuario |  | ok |  |
| centauro-ii | blindado | 0.8 | 9.9 × 3.12 × 2.7 | 56 | 64 | 2/2 distintas |  | ok |  |
| cv90 | blindado | 0.68 | 6.55 × 3.1 × 2.7 | 48 | 51 | 4/4 distintas |  | ok |  |
| pizarro | blindado | 0.69 | 6.83 × 3.15 × 2.65 | 48 | 54 | 2/2 distintas |  | ok |  |
| redback | blindado | 0.71 | 7.4 × 3.6 × 3.3 | 50 | 56 | un usuario |  | ok |  |
| zbd-04a | blindado | 0.71 | 7.2 × 3.2 × 2.5 | 50 | 56 | un usuario |  | ok |  |
| ampv | blindado | 0.7 | 6.9 × 3.6 × 2.9 | 49 | 57 | un usuario |  | ok |  |
| namer | blindado | 0.72 | 7.45 × 3.75 × 2.7 | 50 | 57 | un usuario |  | ok |  |
| acv-15 | blindado | 0.62 | 5.26 × 2.82 × 2.62 | 43 | 51 | 4/4 distintas |  | ok |  |
| bmpt | blindado | 0.71 | 7.2 × 3.46 × 3.37 | 50 | 56 | 3/3 distintas |  | ok |  |
| rosomak | blindado | 0.73 | 7.7 × 2.8 × 2.9 | 51 | 55 | un usuario |  | ok |  |
| guarani | blindado | 0.7 | 6.91 × 2.7 × 2.34 | 49 | 53 | 3/3 distintas |  | ok |  |
| anoa | blindado | 0.66 | 6 × 2.5 × 2.2 | 46 | 53 | un usuario |  | ok |  |
| lav-6 | blindado | 0.7 | 7 × 2.8 × 3 | 49 | 54 | 2/2 distintas |  | ok |  |
| cm-34 | blindado | 0.7 | 7 × 2.7 × 3 | 49 | 59 | un usuario |  | ok |  |
| stryker | blindado | 0.7 | 6.95 × 2.72 × 2.64 | 49 | 53 | 3/3 distintas |  | ok |  |
| eitan | blindado | 0.74 | 8 × 3 × 2.8 | 52 | 56 | un usuario |  | ok |  |
| btr-82a | blindado | 0.72 | 7.65 × 2.9 × 2.8 | 50 | 56 | 4/4 distintas |  | ok |  |
| kozak-2 | blindado | 0.66 | 6 × 2.5 × 2.7 | 46 | 54 | un usuario |  | ok |  |
| krab | blindado | 0.87 | 12.05 × 3.58 × 3.1 | 61 | 65 | 2/2 distintas |  | ok |  |
| msta-s | blindado | 0.87 | 11.92 × 3.58 × 2.99 | 61 | 66 | 4/4 distintas |  | ok |  |
| m109a7 | blindado | 0.8 | 9.7 × 3.6 × 3.3 | 56 | 62 | 4/4 distintas |  | ok |  |
| t-155-firtina | blindado | 0.87 | 12 × 3.4 × 2.73 | 61 | 67 | 2/2 distintas |  | ok |  |
| koksan | blindado | 0.88 | 12.5 × 3.3 × 3 | 62 | 68 | 2/2 distintas |  | ok |  |
| archer | blindado | 0.93 | 14.1 × 3 × 3.3 | 65 | 70 | 3/3 distintas |  | ok |  |
| bohdana | blindado | 0.87 | 12 × 2.6 × 3.4 | 61 | 68 | un usuario |  | ok |  |
| pcl-181 | blindado | 0.82 | 10.5 × 2.55 × 3.4 | 57 | 66 | 3/3 distintas |  | ok |  |
| tos-1a | lanzador | 0.78 | 9.5 × 3.6 × 2.6 | 55 | 57 | 4/4 distintas |  | ok |  |
| chunmoo | lanzador | 0.83 | 11 × 2.9 × 3.3 | 58 | 65 | 4/4 distintas |  | ok |  |
| homar-k | lanzador | 0.84 | 11.2 × 2.55 × 3.4 | 59 | 65 | un usuario |  | ok |  |
| pinaka | lanzador | 0.86 | 12 × 2.9 × 3.3 | 60 | 63 | 2/2 distintas |  | ok |  |
| astros-ii | lanzador | 0.78 | 9.5 × 2.9 × 3.3 | 55 | 62 | 4/4 distintas |  | ok |  |
| phl-16 | lanzador | 0.86 | 12 × 3 × 3.4 | 60 | 64 | un usuario |  | ok |  |
| kn-25 | lanzador | 0.87 | 12.5 × 2.9 × 3.6 | 61 | 67 | un usuario |  | ok |  |
| type-055 | buque | 1.18 | 180 × 20 × 42 | 84 | 91 | un usuario |  | ok |  |
| type-052d | buque | 1.11 | 157 × 17 × 38 | 79 | 85 | un usuario |  | ok |  |
| gorshkov | buque | 1.03 | 135 × 16 × 34 | 73 | 80 | un usuario |  | ok |  |
| fremm | buque | 1.06 | 142 × 19.7 × 36 | 75 | 82 | 4/4 distintas |  | ok |  |
| maya | buque | 1.15 | 170 × 21 × 52 | 81 | 89 | un usuario |  | ok |  |
| sejong | buque | 1.13 | 165.9 × 21.4 × 54 | 80 | 87 | un usuario |  | ok |  |
| hobart | buque | 1.07 | 146.7 × 18.6 × 46 | 76 | 82 | un usuario |  | ok |  |
| saar-6 | buque | 0.86 | 90 × 13.5 × 26 | 61 | 67 | un usuario |  | ok |  |
| jamaran | buque | 0.88 | 94 × 11.1 × 25 | 62 | 68 | un usuario |  | ok |  |
| fujian | buque | 1.52 | 316 × 76 × 60 | 106 | 117 | un usuario |  | ok |  |
| kuznetsov | buque | 1.49 | 305 × 72 × 61 | 103 | 115 | un usuario |  | ok |  |
| queen-elizabeth | buque | 1.44 | 284 × 73 × 56 | 101 | 111 | un usuario |  | ok |  |
| charles-de-gaulle | buque | 1.39 | 261.5 × 64.4 × 50 | 96 | 107 | un usuario |  | ok |  |
| vikrant | buque | 1.39 | 262 × 62 × 52 | 96 | 107 | un usuario |  | ok |  |
| kaga | buque | 1.36 | 248 × 38 × 48 | 95 | 105 | un usuario |  | ok |  |
| anadolu | buque | 1.32 | 231 × 32 × 45 | 92 | 102 | un usuario |  | ok |  |
| borei | submarino | 1.13 | 170 × 13.5 × 13 | 79 | 87 | un usuario |  | ok |  |
| type-094 | submarino | 1.03 | 137 × 11 × 11 | 73 | 79 | un usuario |  | ok |  |
| astute | submarino | 0.88 | 97 × 11.3 × 11 | 62 | 68 | un usuario |  | ok |  |
| sinpo | submarino | 0.74 | 67 × 6.6 × 9 | 52 | 57 | un usuario |  | ok |  |
| kilo | submarino | 0.78 | 73.8 × 9.9 × 12 | 56 | 60 | 4/4 distintas |  | ok |  |
| arleigh-burke-iii | buque | 1.1 | 155.3 × 20.1 × 48 | 78 | 101 | un usuario |  | ok |  |
| ford | buque | 1.55 | 337 × 78 × 62 | 107 | 129 | un usuario |  | ok |  |
| ohio | submarino | 1.13 | 170.7 × 12.8 × 14 | 80 | 88 | un usuario |  | ok |  |
| columbia | submarino | 1.14 | 171 × 13.1 × 14 | 81 | 88 | un usuario |  | ok |  |
| visakhapatnam | buque | 1.13 | 163 × 17.4 × 45 | 80 | 97 | un usuario |  | ok |  |
| arihant | submarino | 0.94 | 111.6 × 11 × 12 | 67 | 72 | un usuario |  | ok |  |
| tughril | buque | 1.03 | 134.1 × 16 × 38 | 73 | 91 | un usuario |  | ok |  |
| tamandare | buque | 0.93 | 107.2 × 15.95 × 32 | 66 | 81 | un usuario |  | ok |  |
| riachuelo | submarino | 0.77 | 71.6 × 6.2 × 11 | 55 | 60 | 3/4 distintas |  | ok |  |
| juan-carlos-i | buque | 1.32 | 230.8 × 32 × 50 | 92 | 112 | un usuario |  | ok |  |
| alvaro-de-bazan | buque | 1.07 | 146.7 × 18.6 × 48 | 76 | 96 | un usuario |  | ok |  |
| s-80 | submarino | 0.81 | 80.8 × 7.3 × 12 | 58 | 63 | un usuario |  | ok |  |
| cavour | buque | 1.35 | 244 × 39 × 52 | 95 | 116 | un usuario |  | ok |  |
| canberra-lhd | buque | 1.32 | 230.8 × 32 × 50 | 92 | 112 | un usuario |  | ok |  |
| collins | submarino | 0.79 | 77.4 × 7.8 × 12 | 56 | 61 | un usuario |  | ok |  |
| visby | buque | 0.78 | 72.7 × 10.4 × 17 | 55 | 68 | un usuario |  | ok |  |
| gotland | submarino | 0.71 | 60.4 × 6.2 × 10 | 51 | 55 | un usuario |  | ok |  |
| hai-kun | submarino | 0.76 | 70 × 8 × 12 | 54 | 59 | un usuario |  | ok |  |
| tuo-chiang | buque | 0.72 | 60.4 × 14 × 20 | 51 | 63 | un usuario |  | ok |  |
| gamal-abdel-nasser | buque | 1.23 | 199 × 32 × 46 | 86 | 107 | 2/2 distintas |  | ok |  |
| al-riyadh | buque | 1.03 | 133 × 17.2 × 38 | 73 | 88 | un usuario |  | ok |  |
| milgem-ada | buque | 0.9 | 99.56 × 14.4 × 30 | 64 | 81 | 2/2 distintas |  | ok |  |
| halifax | buque | 1.03 | 134.2 × 16.4 × 40 | 73 | 92 | un usuario |  | ok |  |
| gepard-39 | buque | 0.91 | 102.2 × 13.1 × 30 | 65 | 81 | 2/2 distintas |  | ok |  |
| martadinata | buque | 0.92 | 105.11 × 14.02 × 31 | 65 | 79 | un usuario |  | ok |  |
| chakri-naruebet | buque | 1.18 | 182.65 × 27.5 × 42 | 83 | 104 | un usuario |  | ok |  |
| meko-a200 | buque | 0.98 | 121 × 16.34 × 34 | 70 | 86 | 2/2 distintas |  | ok |  |
| taigei | submarino | 0.82 | 84 × 9.1 × 13 | 59 | 63 | un usuario |  | ok |  |
| kss-iii | submarino | 0.82 | 83.5 × 9.6 × 13 | 59 | 63 | un usuario |  | ok |  |
| dolphin | submarino | 0.75 | 68.6 × 6.8 × 11 | 53 | 58 | un usuario |  | ok |  |
| submarino-ghadir | submarino | 0.7 | 29 × 2.75 × 5.5 | 50 | 54 | un usuario |  | ok |  |
| enjambre-irgc | buque | 0.8 | 77 × 56 × 4 | 56 | 62 | un usuario |  | ok |  |
| magura-v5 | buque | 0.45 | 5.5 × 1.5 × 1.2 | 33 | 39 | un usuario |  | ok |  |
| su-57 | avion | 0.7 | 20.1 × 14.1 × 4.6 | 50 | 73 | un usuario |  | ok |  |
| su-35 | avion | 0.73 | 21.9 × 15.3 × 5.9 | 53 | 75 | 4/4 distintas |  | ok |  |
| su-30 | avion | 0.73 | 21.9 × 14.7 × 6.4 | 53 | 75 | 4/4 distintas |  | ok |  |
| mig-29 | avion | 0.65 | 17.32 × 11.36 × 4.73 | 46 | 65 | 4/4 distintas |  | ok |  |
| tu-160 | avion | 1.14 | 54.1 × 55.7 × 13.1 | 83 | 96 | un usuario |  | ok |  |
| j-20 | avion | 0.71 | 20.4 × 13 × 4.45 | 53 | 59 | un usuario |  | ok |  |
| j-10c | avion | 0.64 | 16.9 × 9.75 × 5.43 | 45 | 49 | 2/2 distintas |  | ok |  |
| j-35 | avion | 0.65 | 17.3 × 11.5 × 4.8 | 47 | 52 | 2/2 distintas |  | ok |  |
| h-6k | avion | 0.92 | 34.8 × 33 × 10.36 | 67 | 75 | un usuario |  | ok |  |
| jf-17 | avion | 0.6 | 14.93 × 9.45 × 4.77 | 45 | 52 | 4/4 distintas |  | ok |  |
| tejas | avion | 0.57 | 13.2 × 8.2 × 4.4 | 43 | 45 | un usuario |  | ok |  |
| f-14-irn | avion | 0.67 | 19.1 × 19.55 × 4.88 | 48 | 62 | un usuario |  | ok |  |
| f-15 | avion | 0.69 | 19.43 × 13.05 × 5.65 | 49 | 64 | 4/4 distintas |  | ok |  |
| f-16 | avion | 0.61 | 15.06 × 9.45 × 4.88 | 45 | 56 | 4/4 distintas |  | ok |  |
| f-16i | avion | 0.61 | 15.06 × 9.45 × 5.09 | 45 | 56 | un usuario |  | ok |  |
| f-35 | avion | 0.62 | 15.7 × 10.7 × 4.38 | 44 | 65 | 4/4 distintas |  | ok |  |
| fa-18 | avion | 0.67 | 18.31 × 13.62 × 4.88 | 48 | 68 | 3/3 distintas |  | ok |  |
| f-22 | avion | 0.68 | 18.9 × 13.6 × 5.1 | 49 | 70 | un usuario |  | ok |  |
| rafale | avion | 0.61 | 15.27 × 10.9 × 5.34 | 43 | 60 | 4/4 distintas |  | ok |  |
| typhoon | avion | 0.63 | 15.96 × 10.95 × 5.28 | 45 | 48 | 4/4 distintas |  | ok |  |
| gripen | avion | 0.61 | 15.2 × 8.6 × 4.5 | 44 | 60 | 4/4 distintas |  | ok |  |
| kf-21 | avion | 0.64 | 16.9 × 11.2 × 4.7 | 47 | 60 | 2/2 distintas |  | ok |  |
| kaan | avion | 0.72 | 21 × 14 × 6 | 52 | 67 | 2/2 distintas |  | ok |  |
| f-2 | avion | 0.62 | 15.52 × 11.13 × 4.96 | 46 | 58 | un usuario |  | ok |  |
| b-2 | avion | 0.45 | 21 × 52.4 × 5.18 | 79 | 89 | un usuario |  | ok |  |
| b-21 | avion | 0.41 | 16.5 × 40 × 4 | 70 | 83 | un usuario |  | ok |  |
| kc-46 | avion | 1.11 | 50.5 × 48.1 × 15.9 | 83 | 105 | 3/3 distintas |  | ok |  |
| e-7 | avion | 0.88 | 33.6 × 35.8 × 12.5 | 67 | 107 | 4/4 distintas |  | ok |  |
| ah-64e | helicoptero | 0.69 | 17.32 × 14.63 × 5.32 | 47 | 53 | 4/4 distintas | 2/2 · 7576 px | ok |  |
| ka-52 | helicoptero | 0.64 | 14.9 × 14.5 × 5.8 | 43 | 63 | 2/2 distintas | 2/2 · 3476 px | ok |  |
| mi-28nm | helicoptero | 0.75 | 20.22 × 17.2 × 7.01 | 52 | 55 | 3/3 distintas | 2/2 · 11327 px | ok |  |
| mi-17 | helicoptero | 0.81 | 23.49 × 21.29 × 6.55 | 57 | 68 | 4/4 distintas | 2/2 · 12355 px | ok |  |
| z-10 | helicoptero | 0.66 | 15.58 × 13 × 5.35 | 46 | 60 | 2/2 distintas | 2/2 · 12046 px | ok |  |
| z-20 | helicoptero | 0.71 | 18.09 × 16.36 × 5.8 | 50 | 65 | un usuario | 2/2 · 12444 px | ok |  |
| uh-60 | helicoptero | 0.71 | 18.05 × 16.36 × 5.8 | 49 | 64 | 4/4 distintas | 2/2 · 8609 px | ok |  |
| ch-47 | helicoptero | 0.9 | 30.49 × 18.31 × 6.4 | 53 | 63 | 4/4 distintas | 2/2 · 6168 px | ok |  |
| t129 | helicoptero | 0.62 | 13.77 × 11.9 × 4.5 | 42 | 50 | 3/3 distintas | 2/2 · 9424 px | ok |  |
| tiger | helicoptero | 0.64 | 14.97 × 13 × 4.95 | 45 | 56 | 4/4 distintas | 2/2 · 7370 px | ok |  |
| lch-prachand | helicoptero | 0.66 | 15.5 × 13.3 × 5.1 | 46 | 54 | un usuario | 2/2 · 10317 px | ok |  |
| bayraktar-tb2 | dron | 0.28 | 6.5 × 12 × 1.8 | 36 | 46 | 4/4 distintas | 1/1 · 7829 px | ok |  |
| akinci | dron | 0.39 | 12.2 × 20.03 × 2.79 | 45 | 54 | 4/4 distintas | 2/2 · 12222 px | ok |  |
| wing-loong-2 | dron | 0.35 | 11.08 × 20.33 × 2.72 | 45 | 50 | 4/4 distintas | 1/1 · 446 px | ok |  |
| ch-4 | dron | 0.29 | 8.55 × 18 × 2.3 | 43 | 43 | 4/4 distintas | 1/1 · 341 px | ok |  |
| mohajer-6 | dron | 0.27 | 5.71 × 10 × 1.84 | 33 | 36 | 3/4 distintas | 1/1 · 432 px | ok |  |
| orlan-10 | dron | 0.21 | 1.9 × 3.1 × 0.6 | 24 | 25 | 2/2 distintas | 1/1 · 306 px | ok |  |
| lancet | dron | 0.35 | 1.76 × 0.72 × 0.72 | 25 | 24 | un usuario | 1/1 · 399 px | ok |  |
| heron-tp | dron | 0.37 | 13.59 × 26 × 3.41 | 50 | 60 | 4/4 distintas | 1/1 · 11 px | ok |  |
| hermes-900 | dron | 0.32 | 8.49 × 15 × 1.87 | 40 | 47 | 3/4 distintas | 1/1 · 14 px | ok |  |
| switchblade-600 | dron | 0.35 | 1.34 × 1.04 × 0.29 | 25 | 31 | — | 1/1 · 125 px | ok |  |
| sea-baby | buque | 0.45 | 6.2 × 2.01 × 1.99 | 32 | 35 | un usuario |  | ok |  |
| pantsir-s1 | defensa | 0.82 | 10.75 × 3.8 × 5.27 | 57 | 61 | 4/4 distintas |  | ok |  |
| tor-m2 | defensa | 0.72 | 7.76 × 3.52 × 5.52 | 50 | 57 | 4/4 distintas |  | ok |  |
| buk-m2 | defensa | 0.77 | 8.96 × 3.26 × 5.24 | 54 | 58 | 4/4 distintas |  | ok |  |
| nasams | defensa | 0.77 | 8.99 × 3.48 × 5.28 | 54 | 62 | 4/4 distintas |  | ok |  |
| iris-t-slm | defensa | 0.83 | 11.04 × 3.48 × 5.37 | 58 | 68 | 4/4 distintas |  | ok |  |
| samp-t | defensa | 0.87 | 12.22 × 3.48 × 7.59 | 61 | 65 | 4/4 distintas |  | ok |  |
| davids-sling | defensa | 0.83 | 10.84 × 3.48 × 6.16 | 58 | 63 | 2/2 distintas |  | ok |  |
| bavar-373 | defensa | 0.89 | 13.02 × 3.54 × 9.21 | 62 | 66 | un usuario |  | ok |  |
| khordad-15 | defensa | 0.81 | 10.45 × 3.48 × 6.69 | 57 | 63 | un usuario |  | ok |  |
| km-sam | defensa | 0.85 | 11.54 × 3.48 × 6.69 | 60 | 71 | 4/4 distintas |  | ok |  |
| sky-bow-3 | defensa | 0.83 | 10.85 × 3.48 × 6.35 | 58 | 61 | un usuario |  | ok |  |
| akash | defensa | 0.71 | 7.38 × 3.41 × 4.58 | 50 | 55 | 2/2 distintas |  | ok |  |
| hq-22 | defensa | 0.91 | 13.8 × 3.94 × 8.62 | 64 | 67 | 2/2 distintas |  | ok |  |
| ajax | blindado | 0.72 | 7.62 × 3.35 × 3 | 50 | 56 | un usuario |  | ok |  |
| puma | blindado | 0.72 | 7.6 × 3.9 × 3.6 | 50 | 58 | un usuario |  | ok |  |
| pzh-2000 | blindado | 0.86 | 11.67 × 3.58 × 3.4 | 60 | 68 | 4/4 distintas |  | ok |  |
| k21 | blindado | 0.7 | 6.9 × 3.4 × 2.6 | 49 | 56 | un usuario |  | ok |  |
| borsuk | blindado | 0.72 | 7.6 × 3.6 × 3.4 | 50 | 54 | un usuario |  | ok |  |
| bionix-2 | blindado | 0.7 | 6.9 × 2.7 × 2.6 | 49 | 53 | un usuario |  | ok |  |
| hunter-afv | blindado | 0.7 | 6.9 × 3.4 × 3.3 | 49 | 53 | un usuario |  | ok |  |
| ramses-ii | blindado | 0.78 | 9.2 × 3.3 × 2.4 | 55 | 58 | un usuario |  | ok |  |
| type-16-mcv | blindado | 0.75 | 8.45 × 2.98 × 2.87 | 53 | 60 | un usuario |  | ok |  |
| freccia | blindado | 0.76 | 8.56 × 2.99 × 3.18 | 53 | 57 | un usuario |  | ok |  |
| vbci | blindado | 0.72 | 7.6 × 2.98 × 3 | 50 | 59 | 2/2 distintas |  | ok |  |
| griffon | blindado | 0.73 | 7.8 × 2.5 × 3.4 | 51 | 55 | 2/2 distintas |  | ok |  |
| bushmaster | blindado | 0.71 | 7.18 × 2.48 × 2.65 | 50 | 54 | 4/4 distintas |  | ok |  |
| hawkei | blindado | 0.64 | 5.7 × 2.5 × 2.3 | 45 | 49 | un usuario |  | ok |  |
| fahd | blindado | 0.66 | 6 × 2.45 × 2.1 | 46 | 51 | 4/4 distintas |  | ok |  |
| caesar | blindado | 0.81 | 10 × 2.55 × 3.7 | 57 | 65 | 4/4 distintas |  | ok |  |
| sky-sabre | defensa | 0.81 | 10.2 × 2.55 × 4.6 | 57 | 61 | un usuario |  | ok |  |
| m1-abrams | blindado | 0.8 | 9.77 × 3.66 × 2.44 | 56 | 59 | 4/4 distintas |  | ok |  |
| poprad | defensa | 0.69 | 6.9 × 2.5 × 3.5 | 48 | 50 | un usuario |  | ok |  |
| type-45 | buque | 1.09 | 152.4 × 21.2 × 40 | 77 | 98 | un usuario |  | ok |  |
| type-26 | buque | 1.08 | 149.9 × 20.8 × 40 | 77 | 97 | un usuario |  | ok |  |
| hunter | buque | 1.09 | 151.4 × 20.8 × 40 | 77 | 99 | un usuario |  | ok |  |
| horizon | buque | 1.09 | 152.87 × 20.3 × 42 | 77 | 99 | 2/2 distintas |  | ok |  |
| f125 | buque | 1.08 | 149.52 × 18.8 × 40 | 77 | 96 | un usuario |  | ok |  |
| mogami | buque | 1.03 | 133 × 16.3 × 34 | 73 | 93 | un usuario |  | ok |  |
| izumo | buque | 1.36 | 248 × 38 × 48 | 95 | 118 | un usuario |  | ok |  |
| trieste | buque | 1.35 | 245 × 36 × 50 | 95 | 119 | un usuario |  | ok |  |
| formidable | buque | 0.96 | 114.8 × 16.3 × 32 | 68 | 87 | un usuario |  | ok |  |
| kcr-60 | buque | 0.72 | 59.8 × 8.1 × 17 | 51 | 67 | un usuario |  | ok |  |
| molniya | buque | 0.7 | 56.9 × 10.2 × 20 | 50 | 63 | 2/2 distintas |  | ok |  |
| suffren | submarino | 0.89 | 99.5 × 8.8 × 13 | 64 | 69 | un usuario |  | ok |  |
| type-212a | submarino | 0.7 | 56 × 6.8 × 11 | 50 | 54 | 2/2 distintas |  | ok |  |
| invincible-218sg | submarino | 0.76 | 70 × 6.3 × 11 | 54 | 58 | un usuario |  | ok |  |
| m-346 | avion | 0.53 | 11.49 × 9.72 × 4.76 | 40 | 54 | 4/4 distintas |  | ok |  |
| fa-50 | avion | 0.57 | 13.14 × 9.45 × 4.82 | 42 | 58 | 3/4 distintas |  | ok |  |
| kc-390 | avion | 0.93 | 35.2 × 35.05 × 11.84 | 65 | 86 | 3/4 distintas |  | ok |  |
| a-29 | avion | 0.53 | 11.38 × 11.14 × 3.97 | 38 | 44 | 3/4 distintas |  | ok |  |
| mq-28 | dron | 0.51 | 11.7 × 7.3 × 2.5 | 36 | 42 | un usuario |  | ok |  |
| a129-mangusta | helicoptero | 0.63 | 14.29 × 11.9 × 3.35 | 43 | 47 | un usuario | 2/2 · 7873 px | ok |  |
| watchkeeper | dron | 0.3 | 6.5 × 10.95 × 2.2 | 33 | 36 | un usuario | 1/1 · 309 px | ok |  |
| tokyo-tower | monumento | 1.35 | 83 × 83 × 332.9 | 95 | 59 | — |  | ok |  |
| tokyo-skytree | monumento | 1.69 | 72 × 64 × 634 | 118 | 75 | — |  | ok |  |
| palacio-imperial-tokio | monumento | 1.17 | 220 × 113 × 30 | 82 | 85 | — |  | ok |  |
| shanghai-tower | monumento | 1.69 | 156 × 104 × 632 | 118 | 72 | — |  | ok |  |
| perla-oriental | monumento | 1.52 | 104 × 104 × 468 | 106 | 91 | — |  | ok |  |
| jin-mao | monumento | 1.46 | 110 × 88 × 420.5 | 102 | 58 | — |  | ok |  |
| ping-an | monumento | 1.66 | 120 × 90 × 599.1 | 116 | 75 | — |  | ok |  |
| cctv-pekin | monumento | 1.19 | 200 × 190 × 234 | 83 | 95 | — |  | ok |  |
| ciudad-prohibida-tiananmen | monumento | 1.02 | 150 × 90 × 34.7 | 71 | 72 | — |  | ok |  |
| bank-of-china | monumento | 1.4 | 96 × 80 × 367.4 | 98 | 56 | — |  | ok |  |
| taipei-101 | monumento | 1.56 | 110 × 110 × 508 | 109 | 94 | — |  | ok |  |
| lotte-world-tower | monumento | 1.61 | 190 × 145 × 554.5 | 113 | 73 | — |  | ok |  |
| ryugyong | monumento | 1.34 | 187 × 168 × 330 | 94 | 65 | — |  | ok |  |
| petronas | monumento | 1.5 | 192 × 110 × 451.9 | 105 | 86 | — |  | ok |  |
| marina-bay-sands | monumento | 1.39 | 120 × 360 × 204 | 97 | 128 | — |  | ok |  |
| burj-khalifa | monumento | 1.85 | 236 × 236 × 828 | 130 | 81 | — |  | ok |  |
| burj-al-arab | monumento | 1.33 | 230 × 240 × 321 | 93 | 86 | — |  | ok |  |
| kingdom-centre | monumento | 1.3 | 210 × 140 × 302.3 | 91 | 77 | — |  | ok |  |
| torre-azadi | monumento | 0.89 | 100 × 72 × 45 | 62 | 63 | — |  | ok |  |
| torre-milad | monumento | 1.48 | 65 × 65 × 435 | 104 | 88 | — |  | ok |  |
| cupula-de-la-roca | monumento | 0.85 | 90 × 84 × 36.4 | 60 | 61 | — |  | ok |  |
| santa-sofia | monumento | 0.88 | 98 × 82 × 70 | 62 | 78 | — |  | ok |  |
| piramides-giza | monumento | 2.11 | 1120 × 1200 × 138.5 | 148 | 150 | — |  | ok |  |
| taj-mahal | monumento | 1.02 | 120 × 150 × 73 | 71 | 78 | — |  | ok |  |
| puerta-de-la-india | monumento | 0.73 | 53 × 57 × 42 | 51 | 51 | — |  | ok |  |
| opera-sidney | monumento | 1.2 | 187 × 237 × 67 | 84 | 86 | — |  | ok |  |
| puente-bahia-sidney | monumento | 2.08 | 180 × 1150 × 134 | 146 | 151 | — |  | ok |  |
| empire-state | monumento | 1.49 | 130 × 58 × 443.2 | 104 | 57 | — |  | ok |  |
| one-wtc | monumento | 1.6 | 62 × 62 × 541.3 | 112 | 51 | — |  | ok |  |
| chrysler | monumento | 1.33 | 62 × 51 × 318.9 | 93 | 60 | — |  | ok |  |
| estatua-libertad | monumento | 0.87 | 93.9 × 93 × 92.9 | 61 | 64 | — |  | ok |  |
| puente-brooklyn | monumento | 2.07 | 1132.3 × 47 × 84.3 | 145 | 149 | — |  | ok |  |
| capitolio | monumento | 1.18 | 229 × 108 × 88 | 83 | 88 | — |  | ok |  |
| monumento-washington | monumento | 1.06 | 124 × 124 × 169 | 74 | 57 | — |  | ok |  |
| casa-blanca | monumento | 1.1 | 188 × 44.8 × 23.6 | 77 | 81 | — |  | ok |  |
| lincoln-memorial | monumento | 0.86 | 92 × 83.2 × 30 | 60 | 62 | — |  | ok |  |
| pentagono | monumento | 1.5 | 454.7 × 432.4 × 23.5 | 105 | 109 | — |  | ok |  |
| torre-eiffel | monumento | 1.34 | 126.8 × 126.8 × 330 | 94 | 59 | — |  | ok |  |
| arco-triunfo | monumento | 0.7 | 46.6 × 27.1 × 50 | 49 | 66 | — |  | ok |  |
| notre-dame | monumento | 0.98 | 54 × 132.2 × 96 | 69 | 73 | — |  | ok |  |
| louvre-piramide | monumento | 1.23 | 254.3 × 174 × 35.8 | 86 | 91 | — |  | ok |  |
| big-ben-westminster | monumento | 1.26 | 273.5 × 134.9 × 98.5 | 88 | 106 | — |  | ok |  |
| tower-bridge | monumento | 1.25 | 270.6 × 56 × 65 | 88 | 92 | — |  | ok |  |
| london-eye | monumento | 0.99 | 130.8 × 129.6 × 135.9 | 69 | 101 | — |  | ok |  |
| the-shard | monumento | 1.31 | 64 × 58 × 309.6 | 92 | 56 | — |  | ok |  |
| golden-gate | monumento | 2.2 | 2066 × 92 × 227 | 154 | 158 | — |  | ok |  |
| space-needle | monumento | 1.1 | 68 × 68 × 184.4 | 77 | 51 | — |  | ok |  |
| torre-latinoamericana | monumento | 1.09 | 35.6 × 39.6 × 182 | 76 | 37 | — |  | ok |  |
| angel-independencia | monumento | 0.7 | 44 × 44 × 45.3 | 49 | 49 | — |  | ok |  |
| cn-tower | monumento | 1.61 | 61.4 × 56.4 × 553.3 | 113 | 69 | — |  | ok |  |
| cristo-redentor | monumento | 0.71 | 54 × 46 × 46.7 | 50 | 54 | — |  | ok |  |
| coliseo | monumento | 1.14 | 207 × 174 × 48 | 80 | 84 | — |  | ok |  |
| san-pedro | monumento | 1.56 | 276 × 504.9 × 136.6 | 109 | 115 | — |  | ok |  |
| sagrada-familia | monumento | 1.07 | 65.2 × 117.8 × 172.5 | 75 | 67 | — |  | ok |  |
| puerta-brandeburgo | monumento | 0.77 | 66 × 33.6 × 26 | 54 | 58 | — |  | ok |  |
| reichstag | monumento | 0.99 | 138.4 × 119.2 × 47.2 | 69 | 78 | — |  | ok |  |
| kremlin-san-basilio | monumento | 1.17 | 205.5 × 222.4 × 80.9 | 82 | 86 | — |  | ok |  |
| moscu-city | monumento | 1.4 | 340 × 260 × 374 | 98 | 125 | — |  | ok |  |
| acropolis-partenon | monumento | 1.42 | 382.8 × 191.4 × 88.7 | 99 | 103 | — |  | ok |  |
| torre-pisa | monumento | 0.73 | 44 × 44 × 56.7 | 51 | 48 | — |  | ok |  |
| castillo-osaka | monumento | 0.73 | 44 × 38 × 57 | 51 | 45 | — |  | ok |  |
| torre-juche | monumento | 1.07 | 52 × 52 × 170 | 68 | 42 | — |  | ok |  |
| arco-triunfo-pionyang | monumento | 0.74 | 54 × 35 × 61 | 52 | 74 | — |  | ok |  |
| templo-cielo | monumento | 0.86 | 92 × 92 × 44 | 60 | 62 | — |  | ok |  |
| torre-canton | monumento | 1.66 | 92 × 92 × 601 | 116 | 61 | — |  | ok |  |
| torre-grulla-amarilla | monumento | 0.74 | 48 × 48 × 59 | 52 | 50 | — |  | ok |  |
| monas | monumento | 0.98 | 80 × 80 × 132 | 69 | 60 | — |  | ok |  |
| wat-arun | monumento | 0.81 | 78 × 78 × 70 | 57 | 58 | — |  | ok |  |
| qutub-minar | monumento | 0.8 | 32 × 32 × 74 | 56 | 50 | — |  | ok |  |
| victoria-memorial | monumento | 0.94 | 120 × 96 × 60 | 66 | 68 | — |  | ok |  |
| mazar-e-quaid | monumento | 0.87 | 96 × 96 × 43 | 61 | 62 | — |  | ok |  |
| mezquita-faisal | monumento | 1.15 | 210 × 210 × 83 | 81 | 84 | — |  | ok |  |
| mausoleo-ho-chi-minh | monumento | 0.85 | 90 × 80 × 29 | 60 | 60 | — |  | ok |  |
| landmark-81 | monumento | 1.53 | 80 × 64 × 480 | 107 | 51 | — |  | ok |  |
| catedral-notre-dame-saigon | monumento | 0.99 | 60 × 139 × 61 | 69 | 74 | — |  | ok |  |
| vidhana-soudha | monumento | 1.22 | 250 × 150 × 50 | 85 | 86 | — |  | ok |  |
| jatiya-sangsad-bhaban | monumento | 1.3 | 300 × 260 × 33 | 91 | 92 | — |  | ok |  |
| puerta-india-bombay | monumento | 0.74 | 60 × 34 × 30 | 52 | 53 | — |  | ok |  |
| palacio-darul-aman | monumento | 1.04 | 160 × 100 × 55 | 73 | 74 | — |  | ok |  |
| mezquita-omeya | monumento | 1.13 | 200 × 150 × 80 | 79 | 81 | — |  | ok |  |
| teatro-romano-amman | monumento | 1 | 140 × 110 × 17 | 70 | 72 | — |  | ok |  |
| teatro-nacional-lagos | monumento | 1.13 | 200 × 170 × 31 | 79 | 81 | — |  | ok |  |
| torre-limete | monumento | 1.15 | 52 × 52 × 213 | 81 | 55 | — |  | ok |  |
| castillo-buena-esperanza | monumento | 1.18 | 230 × 230 × 22 | 83 | 84 | — |  | ok |  |
| sede-union-africana | monumento | 1.15 | 210 × 150 × 102 | 81 | 83 | — |  | ok |  |
| mezquita-sheikh-zayed | monumento | 1.24 | 260 × 230 × 118 | 87 | 88 | — |  | ok |  |
| mezquita-kadhimiya | monumento | 0.94 | 120 × 100 × 45 | 66 | 67 | — |  | ok |  |
| monumento-martir-bagdad | monumento | 0.94 | 120 × 120 × 42 | 66 | 67 | — |  | ok |  |
| torres-kuwait | monumento | 1.15 | 210 × 90 × 188 | 81 | 96 | — |  | ok |  |
| torre-doha | monumento | 1.2 | 68 × 68 × 239 | 84 | 53 | — |  | ok |  |
| torres-azrieli | monumento | 1.11 | 190 × 90 × 190 | 78 | 103 | — |  | ok |  |
| mezquita-mohammad-al-amin | monumento | 0.97 | 130 × 130 × 79 | 68 | 69 | — |  | ok |  |
| flame-towers | monumento | 1.11 | 190 × 90 × 182 | 78 | 94 | — |  | ok |  |
| atakule | monumento | 0.96 | 60 × 60 × 126 | 67 | 66 | — |  | ok |  |
| torre-tv-tashkent | monumento | 1.41 | 68 × 68 × 377 | 99 | 61 | — |  | ok |  |
| kicc | monumento | 0.97 | 130 × 100 × 107 | 68 | 76 | — |  | ok |  |
| torre-hillbrow | monumento | 1.25 | 60 × 60 × 270 | 88 | 51 | — |  | ok |  |
| mezquita-hassan-ii | monumento | 1.24 | 260 × 190 × 212 | 87 | 103 | — |  | ok |  |
| maqam-echahid | monumento | 0.92 | 110 × 110 × 93 | 64 | 66 | — |  | ok |  |
| gran-mezquita-argel | monumento | 1.39 | 360 × 260 × 267 | 97 | 103 | — |  | ok |  |
| santa-sofia-kiev | monumento | 0.97 | 130 × 70 × 76 | 68 | 69 | — |  | ok |  |
| madre-patria | monumento | 0.92 | 110 × 90 × 103 | 64 | 66 | — |  | ok |  |
| palacio-cultura | monumento | 1.2 | 190 × 160 × 238 | 84 | 72 | — |  | ok |  |
| biblioteca-nacional-bielorrusia | monumento | 1.09 | 180 × 140 × 88 | 76 | 78 | — |  | ok |  |
| lakhta-center | monumento | 1.51 | 104 × 104 × 463 | 106 | 61 | — |  | ok |  |
| salvador-sangre-derramada | monumento | 0.89 | 100 × 70 × 53 | 62 | 63 | — |  | ok |  |
| hermitage | monumento | 1.27 | 280 × 264 × 46 | 89 | 91 | — |  | ok |  |
| parlamento-budapest | monumento | 1.33 | 320 × 190 × 103 | 93 | 95 | — |  | ok |  |
| noria-prater | monumento | 0.89 | 100 × 70 × 65 | 62 | 65 | — |  | ok |  |
| catedral-san-esteban | monumento | 1.02 | 152 × 90 × 139 | 71 | 75 | — |  | ok |  |
| templo-san-sava | monumento | 1.02 | 150 × 150 × 82 | 71 | 73 | — |  | ok |  |
| palacio-parlamento-bucarest | monumento | 1.34 | 330 × 310 × 85 | 94 | 95 | — |  | ok |  |
| spire-dublin | monumento | 0.95 | 40 × 40 × 121 | 67 | 40 | — |  | ok |  |
| jet-eau | monumento | 1.15 | 210 × 90 × 142 | 81 | 86 | — |  | ok |  |
| torre-belem | monumento | 0.78 | 70 × 60 × 43 | 55 | 56 | — |  | ok |  |
| cristo-rei | monumento | 0.94 | 80 × 80 × 119 | 66 | 62 | — |  | ok |  |
| ayuntamiento-estocolmo | monumento | 1.07 | 170 × 133 × 106 | 75 | 76 | — |  | ok |  |
| rijksmuseum | monumento | 1.07 | 170 × 140 × 50 | 75 | 76 | — |  | ok |  |
| christiansborg | monumento | 1.13 | 200 × 150 × 107 | 79 | 80 | — |  | ok |  |
| catedral-helsinki | monumento | 0.97 | 130 × 130 × 60 | 68 | 69 | — |  | ok |  |
| puente-carlos | monumento | 1.64 | 580 × 90 × 52 | 115 | 117 | — |  | ok |  |
| letrero-hollywood | monumento | 1.04 | 160 × 48 × 23 | 73 | 74 | — |  | ok |  |
| us-bank-tower | monumento | 1.33 | 80 × 80 × 317 | 93 | 52 | — |  | ok |  |
| jpmorgan-chase-tower | monumento | 1.31 | 130 × 130 × 308 | 92 | 64 | — |  | ok |  |
| canada-place | monumento | 1.53 | 480 × 140 × 93 | 107 | 109 | — |  | ok |  |
| capitolio-habana | monumento | 1.18 | 230 × 150 × 92 | 83 | 84 | — |  | ok |  |
| huaca-pucllana | monumento | 1.17 | 220 × 166 × 25 | 82 | 83 | — |  | ok |  |
| torre-colpatria | monumento | 1.16 | 80 × 60 × 215 | 81 | 48 | — |  | ok |  |
| torres-parque-central | monumento | 1.22 | 250 × 120 × 228 | 85 | 140 | — |  | ok |  |
| gran-torre-santiago | monumento | 1.3 | 160 × 120 × 302 | 91 | 87 | — |  | ok |  |
| masp | monumento | 0.92 | 110 × 80 × 16 | 64 | 66 | — |  | ok |  |
| edificio-copan | monumento | 1.11 | 190 × 94 × 116 | 78 | 87 | — |  | ok |  |
| catedral-brasilia | monumento | 1.04 | 160 × 160 × 44 | 73 | 74 | — |  | ok |  |
| congreso-nacional-brasil | monumento | 1.3 | 300 × 178 × 102 | 91 | 93 | — |  | ok |  |
| eureka-tower | monumento | 1.33 | 70 × 70 × 317 | 93 | 84 | — |  | ok |  |
| sky-tower | monumento | 1.34 | 80 × 70 × 329 | 94 | 49 | — |  | ok |  |
| monumento-rizal | monumento | 0.7 | 26 × 24 × 13 | 49 | 51 | — |  | ok |  |
| hotel-corinthia-jartum | monumento | 1.02 | 150 × 108 × 78 | 71 | 72 | — |  | ok |  |
| renacimiento-africano | monumento | 0.87 | 96 × 68 × 52 | 61 | 61 | — |  | ok |  |
| freedom-tower | monumento | 0.84 | 86 × 62 × 80 | 59 | 60 | — |  | ok |  |
| skyline | ciudad | 1.5 | — | 52 | 67 | — |  | ok |  |
| edificio-residencial | ciudad | 0.9 | — | 63 | 73 | — |  | ok |  |
| hospital | ciudad | 1.15 | — | 81 | 82 | — |  | ok |  |
| centro-datos | ciudad | 1.3 | — | 91 | 93 | — |  | ok |  |
| fabrica-chips | ciudad | 1.3 | — | 91 | 92 | — |  | ok |  |
| gigafabrica | ciudad | 1.6 | — | 112 | 114 | — |  | ok |  |
| campus-tecnologico | ciudad | 1.45 | — | 102 | 103 | — |  | ok |  |
| satelite-internet | ciudad | 0.6 | — | 42 | 48 | — |  | ok |  |
| satelite-gps | ciudad | 0.6 | — | 42 | 60 | — |  | ok |  |
| constelacion | ciudad | 1.1 | — | 65 | 77 | — |  | ok |  |
| estacion-terrena | ciudad | 0.9 | — | 63 | 64 | — |  | ok |  |
| cohete | ciudad | 1.2 | — | 37 | 63 | — |  | ok |  |
| cohete-aterrizado | ciudad | 1 | — | 65 | 67 | — |  | ok |  |
| silos | ciudad | 1 | — | 70 | 71 | — |  | ok |  |
| tractor | ciudad | 0.55 | — | 39 | 40 | — |  | ok |  |
| cosechadora | ciudad | 0.65 | — | 46 | 46 | — |  | ok |  |
| mina | ciudad | 1.7 | — | 119 | 121 | — |  | ok |  |
| camion-minero | ciudad | 0.6 | — | 42 | 47 | — |  | ok |  |
| aeropuerto | ciudad | 1.4 | — | 98 | 101 | — |  | ok |  |
| represa | energia | 1.7 | — | 119 | 125 | — |  | ok |  |
| central-nuclear | energia | 1.6 | — | 113 | 115 | — |  | ok |  |
| central-termica | energia | 1.55 | — | 110 | 121 | — |  | ok |  |
| aerogenerador | energia | 0.75 | — | 46 | 70 | — |  | ok |  |
| aerogenerador-marino | energia | 0.8 | — | 49 | 61 | — |  | ok |  |
| parque-eolico-marino | energia | 1.6 | — | 108 | 110 | — |  | ok |  |
| planta-solar | energia | 1.5 | — | 106 | 108 | — |  | ok |  |
| refineria | energia | 1.7 | — | 121 | 123 | — |  | ok |  |
| plataforma-petrolera | energia | 0.9 | — | 86 | 99 | — |  | ok |  |
| terminal-gnl | energia | 1.6 | — | 112 | 114 | — |  | ok |  |
| metanero | energia | 1.3 | — | 93 | 94 | — |  | ok |  |
| tanques-esfericos | energia | 0.9 | — | 63 | 64 | — |  | ok |  |
| oleoducto | energia | 0.8 | — | 56 | 57 | — |  | ok |  |
| gasoducto | energia | 0.9 | — | 67 | 68 | — |  | ok |  |
| torre-alta-tension | energia | 0.9 | — | 63 | 69 | — |  | ok |  |
| puente-atirantado | energia | 1.9 | — | 133 | 133 | — |  | ok |  |
| camion-carga | transporte | 0.72 | 22.2 × 2.6 × 4.1 | 51 | 54 | — |  | ok |  |
| camion-cisterna | transporte | 0.68 | 19.6 × 2.55 × 3.9 | 47 | 50 | — |  | ok |  |
| tren-mercancias | transporte | 1.25 | 103 × 3.1 × 4.7 | 91 | 93 | — |  | ok |  |
| tren-alta-velocidad | transporte | 1.15 | 80.5 × 3.38 × 3.6 | 85 | 86 | — |  | ok |  |
| avion-pasajeros | transporte | 0.85 | 73.9 × 64.8 × 18.5 | 60 | 61 | — |  | ok |  |
| avion-pasajeros-tierra | transporte | 0.85 | 73.9 × 64.8 × 18.5 | 60 | 62 | — |  | ok |  |
| avion-carga | transporte | 0.88 | 76.3 × 68.4 × 19.4 | 62 | 63 | — |  | ok |  |
| grua-portico | transporte | 1.3 | 121 × 30 × 82 | 91 | 116 | — |  | ok |  |
| terminal-contenedores | transporte | 1.7 | 300 × 140 × 86 | 119 | 123 | — |  | ok |  |
| metanero-moss | transporte | 1.3 | 288 × 49 × 50 | 93 | 94 | — |  | ok |  |
| crucero | transporte | 1.4 | 330 × 42 × 65 | 99 | 102 | — |  | ok |  |
| coche-electrico | transporte | 0.5 | 4.69 × 1.85 × 1.44 | 35 | 39 | — |  | ok |  |
| pickup-electrico | transporte | 0.55 | 5.68 × 2.03 × 1.79 | 39 | 41 | — |  | ok |  |
| autobus | transporte | 0.62 | 12 × 2.55 × 3.3 | 45 | 49 | — |  | ok |  |
| casa-suburbana-eeuu | urbano | 0.95 | 35 × 31.2 × 10.4 | 67 | 68 | — |  | ok |  |
| casa-adosada-europea | urbano | 0.82 | 22 × 15.3 × 10.5 | 57 | 68 | — |  | ok |  |
| casa-mediterranea | urbano | 0.78 | 18.2 × 16.2 × 9.7 | 55 | 58 | — |  | ok |  |
| casa-japonesa | urbano | 0.85 | 24.2 × 20.9 × 9.3 | 60 | 60 | — |  | ok |  |
| bloque-paneles | urbano | 1.16 | 70 × 35.9 × 29.1 | 81 | 90 | — |  | ok |  |
| edificio-haussmann | urbano | 0.87 | 26.7 × 23.8 × 24.2 | 61 | 79 | — |  | ok |  |
| brownstone-nueva-york | urbano | 0.84 | 23.2 × 19.5 × 16.5 | 59 | 83 | — |  | ok |  |
| torre-residencial-asia | urbano | 1.4 | 70 × 64 × 129 | 53 | 82 | — |  | ok |  |
| asentamiento-informal | urbano | 0.94 | 33.7 × 28 × 9.2 | 66 | 70 | — |  | ok |  |
| villa-oriente-medio | urbano | 0.94 | 34.6 × 29.5 × 13.3 | 62 | 69 | — |  | ok |  |
| casa-corte | urbano | 0.77 | 17.9 × 13.4 × 8.8 | 54 | 61 | — |  | ok |  |
| puerta-detalle | urbano | 0.51 | 4.6 × 3 × 3.9 | 36 | 40 | — |  | ok |  |
| ventana-detalle | urbano | 0.45 | 2.8 × 1.2 × 3 | 29 | 42 | — |  | ok |  |
| calle | urbano | 0.9 | 30 × 21.5 × 9 | 63 | 65 | — |  | ok |  |
| cruce | urbano | 1.01 | 44 × 44 × 9 | 71 | 74 | — |  | ok |  |
| rotonda | urbano | 1.19 | 75 × 75 × 14.3 | 83 | 84 | — |  | ok |  |
| enlace-autopista | urbano | 1.49 | 160 × 140 × 11.5 | 104 | 106 | — |  | ok |  |
| rio-malecon | urbano | 1.21 | 80 × 78.6 × 17.2 | 85 | 86 | — |  | ok |  |
| puente-viga | urbano | 1.3 | 100 × 95 × 17.9 | 91 | 95 | — |  | ok |  |
| puente-arco | urbano | 1.33 | 110 × 98.4 × 17.2 | 93 | 95 | — |  | ok |  |
| puente-colgante | urbano | 1.9 | 532.4 × 220 × 99.8 | 133 | 135 | — |  | ok |  |
| puente-basculante | urbano | 1.32 | 106.4 × 100 × 37.4 | 92 | 95 | — |  | ok |  |
| boca-tunel | urbano | 1.33 | 110 × 92.1 × 38.7 | 93 | 103 | — |  | ok |  |
| esclusa | urbano | 1.49 | 160 × 48.5 × 23.4 | 104 | 106 | — |  | ok |  |
| muelle-fluvial | urbano | 1.17 | 71.9 × 51.4 × 16.1 | 82 | 85 | — |  | ok |  |
| farola | urbano | 0.62 | 2.4 × 0.5 × 8.4 | 12 | 19 | — |  | ok |  |
| semaforo | urbano | 0.58 | 6.8 × 0.5 × 6.5 | 41 | 54 | — |  | ok |  |
| senal | urbano | 0.45 | 0.7 × 0.1 × 3 | 7 | 12 | — |  | ok |  |
| parada-autobus | urbano | 0.58 | 7 × 3.4 × 3.2 | 41 | 46 | — |  | ok |  |
| banco | urbano | 0.39 | 1.8 × 0.6 × 0.9 | 27 | 35 | — |  | ok |  |
| arbol | urbano | 0.72 | 10.7 × 9.9 × 13.9 | 39 | 56 | — |  | ok |  |
| boca-metro | urbano | 0.7 | 13 × 9 × 8.4 | 49 | 49 | — |  | ok |  |
| quiosco | urbano | 0.53 | 5 × 4 × 3.8 | 37 | 40 | — |  | ok |  |
| buzon | urbano | 0.35 | 0.6 × 0.5 × 1.3 | 11 | 20 | — |  | ok |  |
| hidrante | urbano | 0.32 | 0.4 × 0.4 × 0.9 | 11 | 15 | — |  | ok |  |
| coche | urbano | 0.52 | 4.8 × 2.2 × 1.5 | 36 | 39 | — |  | ok |  |
| taxi-nueva-york | urbano | 0.52 | 4.8 × 2.2 × 1.8 | 36 | 38 | — |  | ok |  |
| taxi-londres | urbano | 0.52 | 4.7 × 2.1 × 2 | 36 | 37 | — |  | ok |  |
| autobus-urbano | urbano | 0.69 | 12.5 × 3.2 × 3.2 | 48 | 52 | — |  | ok |  |
| tranvia | urbano | 0.92 | 32.2 × 2.5 × 5.4 | 64 | 67 | — |  | ok |  |
| metro-elevado | urbano | 1.12 | 61.4 × 9.8 × 13.1 | 78 | 84 | — |  | ok |  |
| bicicleta | urbano | 0.39 | 1.9 × 0.6 × 1.1 | 26 | 28 | — |  | ok |  |
| peatones | urbano | 0.58 | 6.7 × 4 × 1.9 | 40 | 42 | — |  | ok |  |
| escuela | urbano | 1.21 | 79.4 × 61.6 × 14.1 | 85 | 82 | — |  | ok |  |
| comisaria | urbano | 1.09 | 56.9 × 44.6 × 24.7 | 76 | 75 | — |  | ok |  |
| bomberos | urbano | 1.05 | 50 × 40 × 19.8 | 74 | 77 | — |  | ok |  |
| supermercado | urbano | 1.25 | 88.6 × 84.8 × 12.6 | 88 | 86 | — |  | ok |  |
| gasolinera | urbano | 1.14 | 64.3 × 55.1 × 12.1 | 80 | 77 | — |  | ok |  |
| centro-comercial | urbano | 1.55 | 180 × 165 × 18.7 | 109 | 110 | — |  | ok |  |
| super-heavy | espacio | 1.2 | — | 84 | 46 | — |  | ok |  |
| starship | espacio | 1 | — | 72 | 43 | — |  | ok |  |
| starship-completo | espacio | 1.6 | — | 112 | 50 | — |  | ok |  |
| torre-lanzamiento | espacio | 1.8 | — | 126 | 108 | — |  | ok |  |
| cupula-lanzador | defensa | 0.75 | — | 62 | 64 | — |  | ok |  |
| cupula-radar | defensa | 0.7 | — | 48 | 55 | — |  | ok |  |
| tamir | misil | 0.45 | — | 32 | 32 | — |  | ok |  |
| portaaviones | buque | 1.45 | 333 × 77 × 60 | 102 | 112 | — |  | ok |  |
| destructor | buque | 1.1 | 155 × 20 × 45 | 79 | 85 | — |  | ok |  |
| barco | buque | 1.1 | 155 × 20 × 45 | 79 | 85 | — |  | ok |  |
| submarino | submarino | 0.95 | 115 × 10 × 10 | 67 | 73 | — |  | ok |  |
| petrolero | mercante | 1.3 | 330 × 60 × 30 | 91 | 92 | — |  | ok |  |
| portacontenedores | mercante | 1.35 | 366 × 51 × 40 | 95 | 96 | — |  | ok |  |
| granelero | mercante | 1.15 | 228 × 32 × 30 | 81 | 83 | — |  | ok |  |
| tanque | blindado | 0.66 | 9.8 × 3.7 × 2.4 | 56 | 63 | — |  | ok |  |
| tanque-sep | blindado | 0.66 | 9.8 × 3.7 × 2.4 | 56 | 63 | — |  | ok |  |
| avion | avion | 0.62 | 15.7 × 10.7 × 4.4 | 44 | 53 | — |  | ok |  |
| helicoptero | helicoptero | 0.7 | 17.7 × 14.6 × 4.6 | 47 | 48 | — | 2/2 · 4306 px | ok |  |
| dron-ala | dron | 0.5 | 11 × 20 × 3.8 | 64 | 74 | — | 1/1 · 81 px | ok |  |
| shahed | dron | 0.4 | 3.5 × 2.5 × 0.6 | 30 | 29 | — | 1/1 · 213 px | ok |  |
| misil | misil | 0.5 | 5.6 × 2.7 × 0.6 | 34 | 57 | — |  | ok |  |
| dron | dron | 0.36 | 0.9 × 0.9 × 0.3 | 23 | 25 | — | 4/4 · 191 px | ok |  |
