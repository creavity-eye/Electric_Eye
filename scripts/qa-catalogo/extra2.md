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
