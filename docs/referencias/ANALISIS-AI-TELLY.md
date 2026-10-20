# Qué hace AI Telly (análisis de 551 fotogramas, 20-10-2026)
Observado en docs/referencias/ai-telly/ (1 fotograma cada 2 s). Es análisis visual, no conozco su software.

| Recurso | Cómo se ve | ¿Lo podemos hacer en Electric Eye (WebGL/Three.js)? |
|---|---|---|
| Plano de héroe en el cielo | Caza llenando el cuadro, mar de nubes volumétricas, sol bajo con halo | Sí: cielo/nubes con capas (sprites o sombreador), sol con bloom; el modelo debe tener detalle |
| Rayos X / corte | Fuselaje semitransparente (fantasma) y dentro motores, cañón, cableado en sólido | Sí: material fantasma (fresnel + transparencia) + piezas internas modeladas |
| Holograma de resalte | Pieza resaltada en cian/verde brillante con contorno y rótulo 3D («TWIN ENGINES», «TURBINE») | Sí: material emisivo + contorno + rótulo anclado; muy rentable visualmente |
| Malla de alambre | Superposición wireframe amarilla sobre el avión | Sí, fácil |
| Interiores | Cabina con pantallas de radar, piloto, despiece de turbina | Parcial: alto coste de modelado; empezar por cabina simple y turbina |
| HUD de puntería | Vista IR/ térmica con retícula, texto «TRK», «GBU-38 JDAM», láser verde | Sí: filtro de imagen + capa 2D |
| Velocidad | Estelas de velocidad, desenfoque radial, cámara pegada al ala | Sí (ya hay desenfoque de movimiento y estelas) |
| Entorno de juego | Hangar, pista con rótulo pintado, bosque y costa en vuelo bajo | Parcial: relieve real sí; vegetación/edificios instanciados |
| Mapa como mesa | Mapa estilizado plano con mano y maqueta encima | Sí: nuestro mapa ya existe; la «mesa» es estilo |
| Acabado | Luz cálida, alto contraste, logo pequeño abajo a la derecha | Sí |

Conclusión: el estilo combina **planos de detalle** (héroe, rayos X, hologramas) con **escenas de mapa**. Prioridad para Electric Eye:
1. Plano de detalle con cielo de nubes y luz de sol (héroe).
2. Holograma de resalte + rótulo 3D sobre una pieza.
3. Rayos X (fantasma + interior) para 3–5 piezas estrella (F-15/F-16, tanque, misil, Starship).
4. HUD de puntería IR.
5. Texturas PBR en las piezas que salen en primer plano.
