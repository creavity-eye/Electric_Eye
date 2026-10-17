# Rendimiento 3D: medida antes y después

Fecha: 2026-10-17 · rama `rendimiento-3d` · 466 piezas del catálogo (con los huecos del arsenal ya en main).

**Para medirlo en tu PC (con la tarjeta gráfica, en Edge o Chrome):**

```
npm run medir-3d -- --ab
```

Mide dos veces en la misma sesión, sin optimizar (`?r3d=0`, el 3D como estaba) y optimizado, y escribe la tabla
antes/después en la consola. Los datos quedan en `.tmp/rendimiento-3d/` (antes-ab.json, despues-ab.json y las capturas).
La primera vez baja las teselas de Florencia (`scripts/ciudades-3d/florencia.mjs`, unos 20 MB de OSM/Protomaps).

## Cómo se mide

`scripts/rendimiento-3d/medir.mjs` arranca su propio Vite y un navegador (aquí Chromium con SwiftShader; en Windows,
Edge o Chrome con la ventana fuera de la pantalla para que use la GPU) y:

- **Escenas**: repinta 7 veces el mismo fotograma (`map.redraw()` y lectura de un píxel para esperar a la GPU) y cuenta
  todas las llamadas `drawElements`/`drawArrays` de WebGL del lienzo, y aparte las de cada capa Three.js (las «3D»).
  - Irán–Israel (`scripts/catalogo-3d/iran-israel.16x9.json`, ~20 piezas, cuatro planos) con el motor del render
    (`render.html` → `eeFoto`, 1920 × 1080).
  - Starship: despegue de cerca (z 10,5) y Max-Q a escala de mapa (z 8,6), el elemento `lanzamiento` del editor.
  - Florencia con la ciudad 3D completa (edificios, árboles, vida de calle, monumentos) a z15 y a z16,5, con las
    teselas reales de OSM del banco `scripts/ciudades-3d` (1920 × 1080).
- **Piezas**: cada pieza del catálogo construida como en el mapa (`crearPieza`: plantilla y copia), pintada sola, con
  `renderer.info` (llamadas y triángulos reales) en sus dos niveles de detalle, y la memoria que comparte una segunda copia.

Las cifras de llamadas y triángulos son exactas y no dependen de la máquina: `?r3d=0` da las mismas que main antes
del cambio (comprobado: 495 / 695 / 965 / 813 / 1086 / 886 / 2948 / 1158 llamadas, idénticas). **Los milisegundos de
aquí no sirven para juzgar**: SwiftShader dibuja con la CPU, el equipo tenía otros dos agentes trabajando (carga 8–12
en 4 núcleos) y la misma escena variaba un 40 % de una pasada a otra. Los que valen son los de tu PC.

## Escenas (antes = `?r3d=0`, después = optimizado; misma sesión)

| Escena · plano | Llamadas (total) | Llamadas 3D | Triángulos (total) | Triángulos 3D | ms/fotograma (SwiftShader, orientativo) |
|---|---|---|---|---|---|
| Irán–Israel · plano 1 (3,2 s) | 495 → 494 | 53 → 52 | 429.465 → 429.417 | 43.566 → 43.518 | 1711 → 1841 |
| Irán–Israel · plano 2 (10,5 s) | 695 → 561 (−19 %) | 250 → 116 (−54 %) | 213.967 → 202.319 | 99.076 → 87.428 (−12 %) | 1618 → 902 |
| Irán–Israel · plano 3 (16,5 s) | 965 → 696 (−28 %) | 362 → 93 (−74 %) | 261.149 → 233.305 | 92.564 → 64.720 (−30 %) | 1258 → 1141 |
| Irán–Israel · plano 4 (22,5 s) | 813 → 789 | 100 → 76 (−24 %) | 308.935 → 304.741 | 15.361 → 11.167 (−27 %) | 1591 → 970 |
| Starship · despegue de cerca | 1086 → 864 (−20 %) | 273 → 51 (−81 %) | 67.132 → 76.996 (+15 %) | 51.230 → 61.094 | 2027 → 1718 |
| Starship · Max-Q a escala de mapa | 886 → 582 (−34 %) | 360 → 56 (−84 %) | 80.581 → 80.581 | 62.488 → 62.488 | 1680 → 1123 |
| Florencia z15 · ciudad 3D | 2948 → 2950 | 166 → 168 | 10.050.809 → 5.136.893 (−49 %) | 9.610.940 → 4.697.024 (−51 %) | 12.497 → 13.197 |
| Florencia z16,5 · de cerca | 1158 → 1167 | 84 → 93 | 3.854.816 → 2.777.404 (−28 %) | 3.658.365 → 2.580.953 (−29 %) | 11.052 → 8865 |

Florencia z15 por capa (triángulos dibujados, con la pasada de sombras de los edificios): árboles 6.065.948 →
1.525.528; edificios 2.559.807 → 2.494.311; vida de calle 776.764 → 468.764 (farolas lejanas); calzada, suelo y
agua sin cambios. En Florencia las llamadas casi no cambian: ya eran pocas (mallas por tesela e instanciadas); lo que
sobraba eran triángulos. En Starship de cerca suben los triángulos (+15 %): la torre fundida es una sola malla y ya no
se descartan las partes que caen fuera del encuadre; a cambio, 222 llamadas menos.

## Catálogo (466 piezas)

| | Antes | Después |
|---|---|---|
| Llamadas de dibujo (suma, detalle completo) | 33.989 | 9.311 (−73 %) |
| Piezas con más de 30 llamadas | 265 | 94 |
| Triángulos (suma, detalle completo) | 6.327.204 | 6.428.876 (+1,6 %: lo que antes descartaba el recorte por cámara) |
| Triángulos (suma, detalle del mapa) | 6.326.976 | 5.320.700 (−16 %) |
| KB de vértices nuevos por cada copia extra (suma) | 857 | 0 |

Las del encargo (llamadas antes → después; triángulos completo → lejano):

| Pieza | Llamadas | Triángulos completo | Triángulos lejano |
|---|---|---|---|
| enjambre-irgc | 202 → 15 | 26.464 | 19.930 |
| pinaka | 220 → 34 | 22.992 | 18.660 |
| chunmoo | 215 → 35 | 22.740 | 19.563 |
| phl-16 | 242 → 35 | 23.076 | 20.030 |
| tos-1a | 134 → 31 | 21.916 | 20.996 |
| leopard-2a7 | 199 → 28 | 20.828 | 18.951 |
| merkava-4 | 130 → 31 | 20.000 | 18.590 |
| t-90m | 138 → 31 | 17.880 | 17.397 |
| tor-m2 | 14 → 14 | 17.392 | 15.720 |
| himars | 14 → 14 | 7.014 | 5.941 |
| terminal-contenedores (la peor) | 1496 → 53 | 140.364 | 137.107 |
| centro-comercial | 663 → 19 | 201.174 | 201.210 |

El detalle lejano ahorra poco en los carros y lanzadores (5–20 %): su peso está en superficies grandes (casco, cajas
de lanzadores, ruedas) y se ha preferido no tocar nada que cambie la imagen (ver abajo). A 150 px, 20.000 triángulos
por pieza son nada para cualquier GPU; lo caro de verdad eran las llamadas, y esas bajan de 130–240 a 15–35.

## Qué se ha cambiado

**Piezas** (`src/optimizar3d.ts`, aplicado en `src/modelos3d.ts` a cada plantilla, una vez por pieza y país):

- Fusión por material de todas las mallas rígidas (también los grupos de las mallas con varios materiales: el enjambre
  pasa de 202 a 15 llamadas). Los pivotes animados se conservan aparte con su cadena de transformaciones (userData
  `rotor`, `gira`, `llama`, `baliza`, `vapor`, `lado`), y dentro de cada pivote se funde lo suyo; también lo que cita
  el userData de la raíz (la nave y el propulsor de la pila, los palillos de la torre), las instanciadas, las líneas y
  lo oculto. Comprobado: las 44 piezas con animación se mueven igual que antes.
- Detalle lejano automático por malla fundida: fuera las componentes conexas de menos del 1,5 % de la pieza (si no
  son más del 20 % de la superficie de su material: las traviesas de una vía y los coches de un aparcamiento se
  quedan) y agrupación de vértices en una rejilla del 1,4 % (media de cada celda, sin mezclar caras de distinta
  orientación ni de distinto eje de textura). Se descarta material a material si la superficie cambia más de un 8 %
  (rasgos finos que desaparecerían o caras tendidas entre piezas vecinas). Las instanciadas, igual con su geometría.
  La versión lejana no proyecta silueta de sombra (`sinSombra`).
- La capa elige el nivel por el largo de la pieza en el búfer de dibujo: lejano por debajo de 180 px y no vuelve al
  completo hasta pasar de 230 px (histéresis: dentro de un plano no oscila). Las piezas a escala de país miden 70–200 px.
- Copias: comparten geometría **y** material de la plantilla; una copia solo estrena materiales cuando se funde
  (opacidad < 0,99). Plantillas también para las genéricas (`REALES`), las nuevas (`NUEVOS`) y el enjambre genérico.
- Monumentos de la ciudad (`src/hitos3d.ts`) y misión de Starship (`src/mision-starship.ts`: torre, propulsor y nave)
  fundidos por material, sin detalle lejano (se ven de cerca).

**Ciudad**:

- Árboles (`src/arboles3d.ts`): cada copa tiene su versión lejana (las mismas matas con la cuarta parte de caras; conos,
  husos y hojas con menos lados) que se usa por debajo de 14 px de ancho, y las copas fuera del encuadre no se dibujan.
  Se decide en cada fotograma solo con su cámara. Era lo más caro de Florencia (6 de los 10 millones de triángulos).
- Farolas (`src/ciudad-vida3d.ts`, `src/ciudad-vida-piezas.ts`): a más de 700 m, versión de cajas (36 triángulos en vez
  de 80; allí el poste mide menos de un píxel). Cambio localizado: una malla instanciada más y un reparto.
- Edificios (`src/ciudad-edificios3d.ts`): detalle completo (chimeneas, equipos de azotea, toldos) solo en las teselas
  donde un metro mide 1,6 px o más en su punto más cercano a la cámara (vuelve al medio por debajo de 1,2 px); el halo de
  contacto se mantiene en el detalle medio (`src/edificios-geometria.ts`). Ventanas, marcos, impostas y cornisas ya eran
  sombreado, no geometría, en todos los niveles. Ahorra poco (−2 % a z15): los edificios ya eran ligeros. Con el mapa
  quieto, la lectura de teselas se reparte en fotogramas de 60 ms como máximo (antes, hasta 400 ms de un tirón).
- Con `?r3d=0` en la dirección, todo como antes (para el A/B).

## Calidad y determinismo

Imágenes: `docs/img/rendimiento-3d-escenas.jpg` (las cuatro escenas antes | después), `rendimiento-3d-detalle.jpg`
(recortes a 2× con la diferencia ×4) y `rendimiento-3d-piezas.jpg` (primeros planos y tamaño de mapa, completo | lejano).

- Primer plano: idéntico (Starship de cerca, diferencia media 0,00/255; primeros planos del catálogo, mismas mallas).
- A escala de mapa: Irán–Israel plano 3, diferencia media 0,04/255 en el fotograma (0,36 en el recorte de las piezas);
  plano 1 y Starship, 0. Florencia z16,5, 0,02; z15, 1,08 en el recorte de un parque lejano (copas de 5–10 px).
- Determinismo: el mismo fotograma dos veces con `eeFoto` sale idéntico byte a byte (10,5 s y 16,5 s); el plano 3
  pintado tras los planos 1 y 2 en el mismo mapa (como en el vídeo) frente a pintado solo da el mismo error que sin
  optimizar (0,54/255, el del JPEG de la hoja). Árboles y farolas dependen solo de la cámara del fotograma; las piezas,
  de la histéresis, que en el vídeo recorre los fotogramas en orden.

## Lo que no está verificado

- **Milisegundos con GPU**: aquí no hay tarjeta. La medida en tu PC (`npm run medir-3d -- --ab`) es la que dirá cuánto
  se gana en fluidez; lo esperable es que baje más el coste de CPU (llamadas) que el de GPU en Florencia, cuyo coste está
  sobre todo en el sombreado de fachadas píxel a píxel y en el mapa de sombras de 4096².
- La vida de calle y los árboles ya plantan por trozos (`src/trozos.ts`, rama ciudad-pulido): presupuesto de 16 ms por
  fotograma en el editor; en el render de vídeo, de una vez y con el mapa «sucio» mientras falte algo. Florencia (vista
  `puente` del banco, equipo con carga ~10): ~0,9 s de trabajo en 43 trozos, el mayor de 55 ms (el índice de cortes del
  grafo de calles y el procesado de una tesela no se parten más); antes, un solo bloque de 0,5–1,4 s. La imagen final,
  idéntica píxel a píxel a la plantación de una vez (`?trozos=16` frente a sin él).
- Las piezas pagan la optimización la primera vez que salen (20–300 ms aquí según la pieza; las del arsenal, 20–110 ms).
