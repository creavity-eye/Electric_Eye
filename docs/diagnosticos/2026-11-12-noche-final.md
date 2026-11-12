# Noche final · 11→12 de noviembre de 2026 (entrega 5:00 Bogotá)

**Resumen.** Las 5 ramas de la noche (imagen, espacio, ciudades, render y puerta) están en `main`. Cada una pasó tsc, sus
pruebas propias, el build y la revisión de sus láminas con Read contra un referente real (Regla 10). Último commit:
`554b7d4d`. Repositorio: https://github.com/TimothyArcher90/Electric_Eye. La revisión completa sobre main (`verificar.mjs`) se
lanzó a las 08:54 UTC; su resultado está al final.

## Logramos · Obtuvimos · Resolvimos · Falta

| | Detalle |
|---|---|
| **Logramos** | 1. Transición Tierra → órbita → ISS sin cortes, sin fotogramas negros y sin la nave fuera de cuadro. 2. Ciudades 3D (Nueva York, Bogotá, Dubái, Kiev) con sombras de día y ventanas por plantas de noche. 3. Un solo lenguaje gráfico en las plantillas. 4. Exportación con supermuestreo ×2 y bitrate de máster. 5. La ISS ya no desaparece si falla una descarga. |
| **Obtuvimos** | Láminas antes/después con referente real (NASA, Wikimedia Commons, satélite Esri). 10 pruebas nuevas enganchadas en la puerta, cada una comprobada contra el código viejo (fallaba antes, pasa después). |
| **Resolvimos** | Disco lleno (33 MB libres → 2,7 GB) sin parar a nadie. Límite de 5 h de uso de los agentes (04:30–08:20 UTC): reanudados al renovarse, con cierre duro a las 09:00. Conflictos de fusión en el registro de aprendizajes y en el bitrate, unidos sin perder nada. |
| **Falta** | Ver la tabla «Pendientes» abajo. |

## Qué se hizo

| # | Frente | Qué cambió | Cómo se comprobó | Commit |
|---|---|---|---|---|
| 1 | Transición espacial | Sin el corte de 1,4 s a un plano general; placas que se van antes del fundido; sin línea negra en el limbo; bruma azul como en las fotos de la NASA; nave y objetivo siempre en cuadro; ISS con el Sol a la espalda y alas cobrizas con su cuadrícula; Starship alabeada para ver las losetas negras; estrellas del catálogo real Yale BSC5; tesela fina de la NASA (~0,5 km por texel) bajo la nave; textos EN («Cargo from Necoclí», «17,328 mph») | `prueba-encuadre-orbita` (397 fallos con la cámara vieja → 0), `prueba-idioma-orbita`, `prueba-espacio-real`, `prueba-regreso-propulsor`, `prueba-orbita-acople` (11 449 comprobaciones); lámina contra 5 fotos de la NASA | `18897bb4` |
| 2 | Ciudades 3D | Sombras proyectadas de día, cara en sombra y bruma al fondo; noche con plantas enteras encendidas o apagadas en luz cálida, neutra y fría, calles con brillo de sodio; Empire State de caliza (antes, columna negra con un cono blanco); Colpatria con su bandera LED; Burj Khalifa sin cromado negro; rótulos con el nombre local de OSM, como mucho 8 | `prueba-brutal-ciudades` en las 4 ciudades de día y de noche, con controles nuevos (un solo idioma, ≤ 8 rótulos, cámara real en monumentos, densidad de luces como en fotos reales) | `998fa805` |
| 3 | Imagen y diseño | Plantillas con cifra en placa oscura, fuente Inter, separador español (18.480.432); Starship sin la nube color crema de ~40 km ni el tubo blanco; bosque cercano con copas con volumen; agua de dársena oscura con reflejo del cielo (antes, borrón gris); campos sin la red de triángulos blancos | `prueba-lenguaje-grafico` (7 fallos con el código viejo → 0), `prueba-pulido-starship`, `prueba-mar-osm-ciudad`, `prueba-grano-isotropo` (grano fino 10,4 → 0,81), `prueba-cobertura-suelo`, `prueba-tejados-region` | `b36149e7`, `554b7d4d` |
| 4 | Render | Supermuestreo ×2 en el vídeo final; anisotropía máxima (16 de 16); bitrate de máster de 0,35 bits por píxel (reel ≈ 21,8 Mbps, antes ≈ 11,6); borrador rápido sin profundidad de campo (×0,35 del tiempo de composición); compositor WebGL2 en una sola pasada, solo con `?compositorGL=1` | `prueba-render-rapido` (imagen idéntica a la ruta clásica en 8 composiciones, diferencia media 0/255), `prueba-formatos` | `f699beca` |
| 5 | Puerta de calidad | La ISS ya no queda fuera de todo el vídeo por un solo corte de descarga (reintentos a 0,5, 2 y 5 s); el aviso de GPU ya no tapa el menú «⋯ Más»; perfil de luz y película medidos sobre tierra para respetar el mar azul; cortes pasajeros de servidores externos como aviso, no como fallo | Las 8 pruebas que fallaban pasan solas; prueba nueva `qa/prueba-red-externa` | `554b7d4d` |

## Imágenes clave

1. `docs/img/noche-espacio/antes-despues-16x9-es.jpg`: referente NASA · antes · después de la transición.
2. `docs/img/noche-espacio/comprobacion-final-9x16-es.jpg`: 8 fotogramas clave en vertical.
3. `docs/img/brutal/ciudades-nueva-york-despues.jpg`: foto real · antes · después, de día y de noche.
4. `docs/img/noche-imagen/1-starship-nube-estela.jpg`: despegue real IFT-5 · antes · después.
5. `docs/img/noche-imagen/3-plantillas.jpg`: plantillas antes y después.
6. `docs/img/noche-imagen/4-puerto-campos-hiperreal.jpg`: Vieux Port por satélite real · antes · después.

## Pendientes

| Tarea | % uso semanal estimado | Valor |
|---|---|---|
| Título «PASO 5/6» que pisa la etiqueta de la ISS en t≈48 (EN 16:9 y 9:16) | 1 % | • Último choque de textos de la transición espacial |
| Lado del sol en el limbo: tono salmón en algunos planos frente al azul de las fotos de la NASA | 1 % | • Atmósfera igual que en las fotos reales |
| Campos a z17: franjas aún visibles en atlas y tierra parda sin cultivo en hiperreal | 2 % | • Campos que pasen por foto aérea |
| Vieux Port: agua aún más clara que la real; faltan pantalanes y barcos | 2 % | • Puertos a nivel de satélite |
| Atlas z18 en Boca Chica: cuadraditos cian de la cobertura WorldCover | 1 % | • Suelo limpio junto a la torre |
| Bloques rectangulares en el mar hiperreal de Necoclí (captura de la puerta cargada) | 2 % | • Mar sin teselas visibles |
| Compositor WebGL2 por defecto: medirlo en la RTX 4050 (en SwiftShader es ×12 más lento) | 1 % | • Render más rápido en el PC del usuario |
| Misma cámara mal puesta en piezas 3D, árboles, decorado y multitudes (ya se arregló en monumentos) | 2 % | • Sin conos blancos en ninguna pieza |
| Prueba de ciudades en la puerta: tarda 4–5 min, el objetivo es < 3 | 1 % | • Puerta más rápida |
| Mar abierto liso sin GEBCO (Pacífico z10–17) y bache leve en NY/Marsella a z17 | 2 % | • Océano con oleaje aunque falten los datos de profundidad |

## No verificado aquí (solo en el PC del usuario)

1. Todo lo de GPU real: el compositor WebGL2 y el rendimiento en la RTX 4050. Aquí todo corre en SwiftShader, sin tarjeta.
2. Satélite Esri de alta resolución: necesita `ESRI_API_KEY` en `.env`; sin ella se usa el respaldo procedimental.
3. Circuito al PC (`wip/circuito-pc`): hay que reinstalarlo en el PC para el latido y el vigilante.
4. Brave con la tarjeta gráfica: Windows → Configuración de gráficos → Brave → «Alto rendimiento».

## Decisiones tomadas sin preguntar

1. **Bitrate:** quedó el de la rama de imagen (20–100 Mbps), no el de render (8–160 Mbps). Así se evitan vídeos 4K/60 de 160 Mbps que muchos reproductores no decodifican. Para revertirlo, cambiar `bitrateMaestro` en `src/formatos.ts` y su copia en `servidor/render.mjs`.
2. **Compositor WebGL2:** queda opcional (`?compositorGL=1`) hasta medirlo en GPU real.
3. **Rótulos de ciudad:** siempre con el nombre local de OSM, para no mezclar idiomas.
4. **Disco:** borré dos copias de trabajo ya fusionadas (mar y tejados de hora dorada) y fotogramas viejos de la transición. Para recuperarlas: `git worktree add` desde sus ramas.

## Incidencias

1. **04:20 UTC:** disco al 100 % (33 MB libres). Se liberaron 2,7 GB. Quedan 4 carpetas viejas (≈ 5,5 GB) cuyo borrado bloqueó el sistema y que esperan tu visto bueno: `/tmp/tmp.H2PxEueBEl`, `/tmp/claude-0/wt-blender-cine`, `/tmp/claude-0/wt-circuito-pc` y `/tmp/node-compile-cache`.
2. **≈ 06:00–08:20 UTC:** límite de 5 h de uso. Los 5 agentes se pararon y se reanudaron a las 08:22 con cierre a las 09:00.
3. **Toda la noche:** espera larga en la cola de Chromium (hasta 30 min por ejecución) con 5 agentes. Se respetó el cerrojo para evitar «Target crashed».
4. **Reinicio del proceso de la sesión:** la tanda de pruebas de imagen se cortó; se repitió completa y pasó.

## Revisión completa sobre main (estado a las 09:30 UTC)

La revisión completa (`verificar.mjs`, unas 90 pruebas) arrancó a las 08:54 UTC sobre `554b7d4d`, con la máquina libre.
A las 09:30 llevaba 7 pruebas y todas pasaban: tsc, instrucciones idénticas, build, catálogo 3D, capas animadas,
satélites reales y menú «⋯ Más». En SwiftShader de 4 núcleos tarda entre 2 y 3 horas, así que este informe se sube antes y
su resultado final se añadirá aquí al terminar. Lo que falle se arregla en la siguiente subida (Regla 9).

## Resultado final de la revisión completa (10:45 UTC)

Terminó con 102 pruebas bien y 6 fallos. Cinco se arreglaron y se subieron en `ff8d8b67`. Cada uno se comprobó: la prueba
fallaba antes y pasa después.

| Prueba | Causa | Arreglo |
|---|---|---|
| Perfil de luz de cine | La rama de la puerta hizo más cálidas las luces solo en la CPU; la GPU seguía con la fórmula vieja (Urabá: luces R/B 1,13) | Misma fórmula en los dos sombreadores GPU → R/B 1,20 |
| Render rápido | Esa misma diferencia entre GPU y CPU (media 1,1/255) | Imagen idéntica a la ruta clásica (0/255) |
| Crítico Starship | `src/reel.ts` importaba `lenguaje-grafico` sin extensión y node no lo cargaba; además la prueba esperaba el oleaje a z6,5, pero ya entra a z3,5 | Import con `.ts`; la prueba acepta el oleaje más temprano |
| Legibilidad de rótulos | La prueba buscaba el color de la leyenda en `overlay.ts`; ahora está en `lenguaje-grafico.ts` | La prueba lee el color nuevo; contraste ≥ 7:1 |
| Agua viva | El servidor de la prueba tardó más de 30 s en arrancar con la máquina cargada | Espera de hasta 2 min, con un mensaje claro si no arranca |
| **Barrido global (pendiente)** | Océano Pacífico hiperreal liso de z10 a z17: aquí no están las teselas GEBCO, la profundidad sale 0 y el mar queda sin oleaje ni cuerpo. Nueva York geopolítico a z17 y Marsella atlas: «bache» leve | Pendiente: dar oleaje al mar abierto aunque falte GEBCO y revisar NY y Marsella a z17 |
