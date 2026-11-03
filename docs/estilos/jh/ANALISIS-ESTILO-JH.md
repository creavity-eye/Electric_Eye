# Análisis de estilo: planos de MAPA de «Why China Will Never Surrender the South China Sea» (Johnny Harris)

Solo se midió la técnica. No se incluye ningún fotograma suelto ni el vídeo (derechos de Johnny Harris). Las hojas de contacto son collages de baja resolución para referencia interna.

Leyenda: **[M]** medido con código · **[O]** observado a ojo en los fotogramas · **[I]** inferido.

## 0. Material y método
- Origen [M]: H.264 1920×1080, 23,976 fps, 1394,4 s, 33 432 fotogramas, ≈1,39 Mbps de vídeo. Ese bitrate es bajo: comprime grano fino y degradados, así que las cifras de grano son un **límite inferior** del material original [I].
- Cortes [M]: `select='gt(scene,0.25)'` → 323 cortes, 324 planos. Clasificados MAPA / NO MAPA mirando el fotograma central de cada uno [O].
- **81 planos de mapa** que suman 549,9 s (13 184 fotogramas): 67 de «mapa político 3D» (mar azul + países) y 14 de «relieve dorado» (mapa antiguo fotografiado sobre una mesa con líneas luminosas). Excluidos: imágenes de satélite, escaneos de mapas antiguos planos, documentos, y el mapa oscuro del bloque patrocinado (planos 45, 46, 317), que tiene otro estilo.
- **Desvío respecto al encargo:** no volqué 13 184 PNG a disco (≈40 GB). Decodifiqué todos los fotogramas en memoria, sin pérdida respecto al vídeo, y medí cada par consecutivo. Guardé 12 PNG por plano en la carpeta local `frames_sel` para color, textura y líneas. Los resultados son equivalentes.
- Cámara [M]: ORB (2000 puntos, 960×540) + `estimateAffinePartial2D` RANSAC entre fotogramas consecutivos; desplazamiento del centro, escala y rotación, reescalados a 1080p. Con inclinación 3D el modelo de similitud es una aproximación: infravalora la perspectiva. Se anotó también la homografía.
- Las velocidades pico usan el percentil 97 para no contar saltos puntuales del estimador (planos 76, 124, 183, 243 dieron picos brutos de 1300–2200 px/s, probablemente error; el valor bruto queda en `camara_resumen.csv`).

## 1. Tabla de planos de mapa
Resumen [M]: duración mediana 3,9 s en mapa político (media 7,4 s) y 3,4 s en relieve. 24 de 81 planos son estáticos (movimiento total bajo); el resto se mueve de forma continua, sin pausa inicial. Reparto de easing: lineal 29, ease-in-out 22, ease-out 16, ease-in 14. Hay planos largos con zoom hasta 2,0–2,7× (204, 215, 223, 226, 279) y giros de hasta 24° (30, 134). Los tiempos de arranque y frenado no son fiables con este método (el umbral del 10 % de la velocidad máxima queda dentro del ruido), por eso la tabla solo da el tipo de ease y la velocidad pico.

Zoom «1.00→x» es la escala acumulada de la imagen: x>1 es empuje (se acerca), x<1 es tiro (se aleja). Ease: tipo deducido de dónde cae el pico de velocidad (centro = ease-in-out) y de la variación de velocidad.

| Plano | Inicio s | Fin s | Dur s | Estilo | Cámara [M] | Ease [M] | Zoom ini→fin [M] | Pan px (x,y) | Giro ° | Vel. pico px/s |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 0.0 | 2.336 | 2.34 | político | tiro (zoom out) | ease-in-out | 1.00→0.884 | -2,-28 | -3.85 | 24.6 |
| 3 | 3.795 | 10.594 | 6.8 | político | empuje (zoom in) | lineal | 1.00→1.424 | 20,30 | -0.4 | 10.6 |
| 4 | 10.594 | 13.847 | 3.25 | político | giro | ease-in-out | 1.00→1.0 | 1,0 | 2.51 | 0.7 |
| 5 | 13.847 | 15.515 | 1.67 | político | estático | lineal | 1.00→0.999 | 2,0 | 1.09 | 1.6 |
| 6 | 15.515 | 18.101 | 2.59 | político | estático | ease-in | 1.00→1.026 | 0,-14 | 0.62 | 9.6 |
| 7 | 18.101 | 21.104 | 3.0 | político | paneo | ease-in | 1.00→1.213 | 26,219 | -4.54 | 99.3 |
| 30 | 35.244 | 41.458 | 6.21 | político | giro | lineal | 1.00→0.84 | -10,-284 | -24.18 | 55.2 |
| 33 | 44.92 | 46.38 | 1.46 | político | empuje (zoom in) + paneo | lineal | 1.00→1.26 | 26,163 | -0.1 | 129.7 |
| 34 | 46.38 | 48.507 | 2.13 | político | tiro (zoom out) | ease-out | 1.00→0.925 | 3,17 | -0.42 | 11.7 |
| 37 | 51.51 | 54.179 | 2.67 | relieve | estático | lineal | 1.00→0.975 | 9,13 | 2.18 | 7.2 |
| 38 | 54.179 | 57.349 | 3.17 | político | empuje (zoom in) + paneo | lineal | 1.00→1.471 | 175,312 | -6.2 | 122.8 |
| 40 | 58.934 | 62.062 | 3.13 | político | tiro (zoom out) + paneo | ease-in | 1.00→0.791 | 85,86 | 6.91 | 56.8 |
| 42 | 65.482 | 66.358 | 0.88 | político | estático | lineal | 1.00→0.989 | 0,-15 | -1.01 | 20.1 |
| 43 | 66.358 | 67.317 | 0.96 | político | estático | ease-in | 1.00→1.004 | -1,-3 | -0.17 | 6.1 |
| 75 | 100.684 | 102.269 | 1.58 | relieve | giro | lineal | 1.00→0.97 | -19,5 | -4.82 | 23.5 |
| 76 | 102.269 | 105.772 | 3.5 | relieve | paneo | ease-in-out | 1.00→1.354 | 341,420 | 19.87 | 1269.8 |
| 78 | 107.524 | 111.528 | 4.0 | relieve | giro | lineal | 1.00→0.957 | -10,-109 | -12.21 | 38.1 |
| 80 | 112.821 | 116.7 | 3.88 | político | tiro (zoom out) | lineal | 1.00→0.63 | -20,19 | 4.78 | 17.0 |
| 82 | 118.827 | 124.207 | 5.38 | relieve | estático | lineal | 1.00→0.981 | -2,-21 | -2.18 | 5.4 |
| 83 | 124.207 | 125.584 | 1.38 | relieve | estático | lineal | 1.00→0.999 | 0,-2 | -0.41 | 2.0 |
| 96 | 149.608 | 157.074 | 7.47 | relieve | giro | lineal | 1.00→0.971 | -52,-17 | -3.28 | 8.0 |
| 97 | 157.074 | 159.66 | 2.59 | relieve | estático | lineal | 1.00→0.997 | 0,-5 | -0.95 | 3.1 |
| 99 | 162.204 | 169.127 | 6.92 | relieve | paneo | ease-in-out | 1.00→1.001 | -6,46 | -2.58 | 51.8 |
| 104 | 184.226 | 190.107 | 5.88 | relieve | paneo | lineal | 1.00→1.195 | -726,406 | 7.26 | 149.4 |
| 110 | 198.448 | 202.16 | 3.71 | político | estático | ease-in | 1.00→1.015 | -2,-8 | -1.55 | 4.5 |
| 111 | 202.16 | 205.539 | 3.38 | relieve | giro | lineal | 1.00→0.968 | 12,15 | 2.65 | 6.5 |
| 113 | 206.665 | 210.377 | 3.71 | relieve | estático | ease-out | 1.00→0.998 | 0,-5 | -0.84 | 2.1 |
| 117 | 216.341 | 218.76 | 2.42 | político | tiro (zoom out) | lineal | 1.00→0.829 | 74,67 | 0.65 | 62.8 |
| 121 | 227.811 | 230.272 | 2.46 | político | tiro (zoom out) | ease-out | 1.00→0.891 | 46,49 | -1.23 | 54.3 |
| 124 | 233.817 | 248.749 | 14.93 | político | empuje (zoom in) + paneo | ease-in-out | 1.00→1.806 | 133,-320 | 14.82 | 38.3 |
| 127 | 254.588 | 274.316 | 19.73 | político | paneo | ease-in-out | 1.00→0.865 | -399,225 | -3.11 | 409.0 |
| 131 | 281.281 | 283.45 | 2.17 | político | estático | ease-out | 1.00→1.032 | 9,-5 | -0.04 | 12.5 |
| 134 | 287.829 | 308.141 | 20.31 | político | giro | ease-in-out | 1.00→1.421 | 153,-335 | 21.52 | 64.7 |
| 136 | 310.644 | 313.605 | 2.96 | político | estático | lineal | 1.00→0.986 | 1,-10 | -1.48 | 4.0 |
| 137 | 313.605 | 317.901 | 4.3 | político | giro | lineal | 1.00→0.946 | 2,-76 | -5.09 | 20.2 |
| 139 | 322.03 | 328.578 | 6.55 | político | paneo | ease-in-out | 1.00→0.771 | 560,936 | 10.3 | 697.0 |
| 150 | 331.998 | 367.492 | 35.49 | político | paneo | ease-out | 1.00→1.484 | -430,-1127 | -5.05 | 382.1 |
| 152 | 369.828 | 385.051 | 15.22 | político | tiro (zoom out) + paneo | ease-in-out | 1.00→0.526 | -113,22 | -0.0 | 26.1 |
| 154 | 387.095 | 390.849 | 3.75 | político | giro | ease-in | 1.00→1.024 | 10,-22 | -2.73 | 10.0 |
| 156 | 395.896 | 399.274 | 3.38 | político | giro | ease-out | 1.00→1.023 | 13,-22 | -2.47 | 11.3 |
| 175 | 564.063 | 599.682 | 35.62 | político | paneo | ease-out | 1.00→1.2 | 74,211 | 9.36 | 244.6 |
| 178 | 608.399 | 614.197 | 5.8 | político | tiro (zoom out) + paneo | ease-in-out | 1.00→0.833 | -39,-167 | -8.7 | 46.3 |
| 183 | 625.875 | 630.296 | 4.42 | político | empuje (zoom in) + paneo | ease-in-out | 1.00→1.451 | -296,-216 | 1.89 | 63.6 |
| 187 | 655.697 | 664.998 | 9.3 | político | empuje (zoom in) | ease-in | 1.00→1.123 | 2,-9 | 2.21 | 2.7 |
| 188 | 664.998 | 666.082 | 1.08 | político | estático | lineal | 1.00→1.034 | -2,-4 | 0.54 | 6.1 |
| 189 | 666.082 | 666.875 | 0.79 | político | estático | lineal | 1.00→1.003 | -5,2 | 0.82 | 11.2 |
| 190 | 666.875 | 670.795 | 3.92 | político | empuje (zoom in) | ease-out | 1.00→1.044 | 2,-7 | 0.49 | 3.2 |
| 193 | 683.099 | 691.316 | 8.22 | político | empuje (zoom in) | ease-in-out | 1.00→1.125 | -6,5 | -2.64 | 4.7 |
| 197 | 699.574 | 702.452 | 2.88 | político | tiro (zoom out) + paneo | lineal | 1.00→0.79 | 8,-158 | 6.51 | 66.0 |
| 200 | 708.625 | 712.754 | 4.13 | político | estático | ease-in | 1.00→1.017 | -4,-9 | -1.64 | 4.7 |
| 204 | 723.89 | 764.18 | 40.29 | político | empuje (zoom in) + paneo | ease-in-out | 1.00→1.78 | -393,-172 | 8.84 | 55.8 |
| 206 | 769.727 | 777.11 | 7.38 | político | tiro (zoom out) + paneo | ease-in | 1.00→0.857 | 25,-125 | -3.5 | 35.1 |
| 208 | 779.028 | 792.333 | 13.3 | político | paneo | ease-out | 1.00→1.102 | 13,-112 | 1.43 | 27.2 |
| 210 | 795.962 | 797.755 | 1.79 | político | estático | lineal | 1.00→1.034 | 0,-3 | 0.61 | 2.7 |
| 212 | 799.257 | 800.758 | 1.5 | político | estático | ease-out | 1.00→0.999 | 2,4 | -0.01 | 9.0 |
| 213 | 800.758 | 806.139 | 5.38 | político | paneo | ease-out | 1.00→0.933 | 13,-75 | -1.23 | 28.8 |
| 215 | 808.85 | 819.027 | 10.18 | político | empuje (zoom in) + paneo | ease-in-out | 1.00→2.232 | 141,140 | -1.96 | 44.1 |
| 217 | 823.489 | 827.744 | 4.25 | político | tiro (zoom out) + paneo | ease-in-out | 1.00→0.475 | -87,-130 | -1.36 | 63.2 |
| 219 | 837.587 | 844.51 | 6.92 | político | paneo | ease-in-out | 1.00→0.989 | 315,-869 | -5.9 | 296.4 |
| 223 | 855.98 | 866.074 | 10.09 | político | empuje (zoom in) + paneo | ease-in-out | 1.00→2.027 | 17,-154 | 5.43 | 47.6 |
| 226 | 872.33 | 934.225 | 61.9 | político | empuje (zoom in) + paneo | ease-out | 1.00→1.963 | -40,-410 | 1.93 | 140.7 |
| 228 | 940.982 | 946.32 | 5.34 | político | tiro (zoom out) | ease-out | 1.00→0.96 | 1,14 | -0.03 | 9.4 |
| 231 | 953.202 | 959.25 | 6.05 | político | empuje (zoom in) | ease-in | 1.00→1.065 | -3,-2 | 0.03 | 2.0 |
| 232 | 959.25 | 968.843 | 9.59 | político | paneo | ease-in-out | 1.00→0.851 | -88,-259 | -10.0 | 48.7 |
| 236 | 981.063 | 983.357 | 2.29 | político | estático | ease-out | 1.00→0.98 | -12,1 | 0.02 | 16.9 |
| 238 | 990.573 | 997.83 | 7.26 | político | paneo | ease-in-out | 1.00→0.546 | 1054,-25 | 0.48 | 555.4 |
| 239 | 997.83 | 999.832 | 2.0 | político | estático | ease-in | 1.00→0.976 | -3,-21 | -2.11 | 16.2 |
| 240 | 999.832 | 1001.626 | 1.79 | político | estático | lineal | 1.00→0.978 | -5,-34 | -2.36 | 24.0 |
| 243 | 1019.435 | 1028.653 | 9.22 | político | paneo | lineal | 1.00→1.104 | 36,290 | 1.58 | 29.2 |
| 245 | 1047.296 | 1051.634 | 4.34 | político | empuje (zoom in) | ease-in-out | 1.00→1.111 | -57,-6 | 4.07 | 17.9 |
| 262 | 1081.163 | 1083.916 | 2.75 | político | empuje (zoom in) | lineal | 1.00→1.067 | -31,-4 | 2.45 | 14.0 |
| 265 | 1089.63 | 1092.675 | 3.04 | político | estático | ease-in-out | 1.00→1.002 | -4,11 | 0.82 | 5.1 |
| 267 | 1094.927 | 1098.639 | 3.71 | político | giro | lineal | 1.00→0.913 | -14,-189 | -15.38 | 57.7 |
| 273 | 1140.181 | 1142.767 | 2.59 | político | paneo | ease-in-out | 1.00→0.937 | -12,-73 | -3.22 | 37.5 |
| 279 | 1173.005 | 1178.427 | 5.42 | político | empuje (zoom in) + paneo | ease-out | 1.00→2.661 | 215,-174 | -4.3 | 87.5 |
| 288 | 1217.925 | 1220.845 | 2.92 | relieve | estático | ease-in | 1.00→0.98 | 7,10 | 1.75 | 7.7 |
| 289 | 1220.845 | 1225.057 | 4.21 | político | giro | lineal | 1.00→0.911 | -4,-189 | -16.26 | 55.8 |
| 290 | 1225.057 | 1226.559 | 1.5 | político | estático | ease-in | 1.00→1.0 | 0,0 | 0.21 | 0.5 |
| 291 | 1226.559 | 1229.687 | 3.13 | político | estático | lineal | 1.00→0.995 | 0,0 | 1.96 | 0.4 |
| 293 | 1247.997 | 1251.5 | 3.5 | político | tiro (zoom out) | ease-in | 1.00→0.805 | 78,73 | 6.1 | 53.1 |
| 295 | 1256.464 | 1259.216 | 2.75 | relieve | paneo | ease-out | 1.00→1.006 | 1,56 | 1.25 | 53.5 |

Curvas fotograma a fotograma: `camara_curvas.csv` (dx, dy, escala, rotación, inliers, términos de perspectiva p1/p2, luminancia, saturación). Resumen por plano: `camara_resumen.csv`.

## 2. Paleta (hex)
### Mapa político 3D [M] (mediana de píxeles por rol, 804 fotogramas)
| Elemento | Hex | % de píxeles |
|---|---|---|
| Mar | #708CAD | 57.48 |
| Tierra clara (arena) | #B5AA88 | 14.39 |
| País resaltado (China, vino) | #693534 | 8.79 |
| Territorio vecino (morado) | #58355A | 1.5 |
| Núcleo línea de reclamo | #D6AC3C (perfil de píxeles, plano 33) | — |
| Halo línea de reclamo | #A66578 (perfil de píxeles, plano 33) | — |
| Amarillo bandera/iconos | #E9DD10 | 0.43 |
| Texto y placas | blanco #F2F1F0 sobre negro #090A08 | — |

k-means (8 colores, Lab) [M]: #788DA0 (23.1%), #497CA5 (20.2%), #86A5B7 (18.6%), #BAAE8F (13.5%), #5C3438 (11.6%), #4A5C6B (6.3%), #8D5C3F (6.2%), #E5DE17 (0.5%).
Los azules y arenas son desaturados; los únicos colores saturados son banderas, línea de reclamo e iconos [O]. Otros colores de país vistos [O]: verde oscuro (Vietnam del Sur), oliva (Vietnam del Norte), naranja tostado (Hainan/Taiwán).

### Relieve dorado [M]
k-means: #816D42 (22.5%), #927C49 (20.6%), #6E5C3A (19.0%), #594930 (14.0%), #A48D55 (12.6%), #3F3425 (6.2%), #BDAA83 (3.3%), #D1B659 (1.9%). Dominante ocre #816D42–#927C49, sombras #3F3425, luces #D1B659/#BDAA83. Las líneas luminosas son amarillo-oro [O].

## 3. Recetas de textura
| Parámetro | Mapa político | Relieve dorado | Etiqueta |
|---|---|---|---|
| Grano (σ del ruido de alta frecuencia en zonas planas, 0-255) | 0.81 (p10–p90: [0.37, 1.4]) | 3.05 (p10–p90: [2.09, 4.84]) | [M] (afectado por la compresión) |
| Luminancia centro / borde / esquinas | 125.6 / 120.8 / 109.1 | 121.7 / 100.8 / 92.8 | [M] |
| Viñeta (caída de brillo centro→borde / →esquina) | 3.8 % / 13.1 % | 17.1 % / 23.7 % | [M] |
| Varianza del laplaciano (nitidez) | 172.8 | 257.8 | [M] |

- Receta mapa político: viñeta suave, ≈4 % en el borde y ≈13 % en las esquinas; grano casi nulo (σ≈0,8); nitidez alta en costas y tipografía [M]. Sin textura de papel visible [O].
- Receta relieve dorado: viñeta fuerte (≈17 % borde, ≈24 % esquina); grano de papel/pergamino σ≈3; profundidad de campo con desenfoque en los bordes superior e inferior y mesa inclinada en perspectiva (plano 97) [M/O]. El patrón de papel es el del propio escaneo, no una textura repetida [O].
- Relieve del mapa político: sombreado suave (hillshade) sobre la tierra, discreto, con el color casi plano a través del relleno; costas con contorno oscuro fino. Exageración baja [O]. No medí el ángulo de luz [I: parece luz desde arriba-izquierda].
- Retícula de latitud/longitud muy tenue con marcas pequeñas en el mar, sobre un degradado de mar más claro hacia la costa [O].
- Halo azul luminoso alrededor de cada isla o arrecife, tipo glow [O].

## 4. Líneas y rótulos
**Línea de reclamo (naranja)** [M, 123 segmentos medidos]:
- Perfil de píxeles en el plano 33: ancho total ≈14 px a 1080p (de x=1504 a 1517), con núcleo amarillo #D6AC3C de 2–4 px y halo rosado #A66578 de ≈5–6 px por lado. La máscara solo del halo daba mediana de 9.6 px.
- Trazo discontinuo: largo mediano 178.2 px (p10–p90: 128.1–310.9); hueco mediano 153.6 px entre trazos (p90 220.5). El p10 del hueco (≈11 px) es probablemente ruido de máscara. Los trazos siguen la curvatura de la costa [O].
- Brillo: núcleo claro rodeado de halo de color, sensación de neón suave, sin bloom amplio [O].

**Líneas finas de frontera marítima** (magenta y verde oscuro) [O]: ≈2 px, con relleno translúcido del área. Se **dibujan progresivamente a velocidad constante**: en el plano 239 el cambio de píxeles crece de forma casi lineal durante ≈47 fotogramas (≈2 s) [M]; el trazo avanza de punto a punto y gira en las esquinas [O].

**Banderas y etiquetas de país** [O]: octógonos (forma de señal de stop) con contorno negro grueso (~4 px), bandera dentro y, debajo, una placa negra con el nombre en mayúsculas bold blancas, sans-serif con algo de interletra. Aparecen con pop-in corto; no pude aislar su entrada sin el movimiento de cámara [I: ~6–12 fotogramas].

**Rótulos de mar y archipiélago** [O]: cursiva, versalitas con interletra amplia, blanco azulado semitransparente, pegados al plano del mapa (siguen su perspectiva y no flotan). En el relieve dorado, los nombres son placas negras con serif blanca (plano 97).

**Iconos** [O]: barriles de petróleo negros con gota amarilla, barcos de vela con banderín; planos, sin sombra.

## 5. Transiciones entre planos de mapa [M]
Medí la diferencia media de píxeles en ±6 fotogramas alrededor de la entrada de cada uno de los 81 planos. Todos son **cortes secos** (un único fotograma de salto, sin fundido). Esto es coherente con el método (el detector de escenas solo ve cortes), así que no descarta fundidos internos dentro de un plano [I]. Los giros 3D de hasta 24° (30, 134, 289) funcionan como «vuelos» dentro del mismo plano, no como transición.

## 6. Los 10 trucos clave, por impacto visual
1. **Cámara siempre en movimiento sobre una mesa 3D** [M]: ~70 % de los planos se desplazan, giran (hasta 24°) o hacen zoom (hasta 2,7×); casi nunca hay un cuadro quieto. Los planos largos (35–62 s) se sostienen con un empuje lento.
2. **Plano inclinado con perspectiva y profundidad** [O]: el mapa es un plano 3D visto en ángulo (p. ej. planos 239, 273, 267), no un mapa plano. Vende la «maqueta».
3. **Paleta desaturada y muy contenida** [M]: mar #708CAD, tierra #B5AA88, país protagonista vino #693534. El color vivo se reserva para lo importante.
4. **Línea de reclamo naranja con núcleo amarillo y halo** [M]: lo único saturado del mar; trazos largos (~178 px) con huecos (~150 px).
5. **Banderas octogonales con contorno negro** [O]: lectura instantánea de «quién es quién» sin texto.
6. **Líneas que se dibujan solas** [M/O]: bordes marítimos finos (≈2 px) que avanzan en ≈2 s a velocidad lineal.
7. **Rótulos pegados al plano del mapa** [O]: cursiva con interletra amplia y semitransparentes, siguen la perspectiva.
8. **Tierra con sombreado suave, costa oscura fina y retícula tenue** [O]: da lectura de relieve sin recargar.
9. **Cortes secos entre planos** [M]: 81 de 81; ritmo de montaje, no de efecto.
10. **Variante relieve dorado** [M/O]: mapa antiguo «fotografiado» con profundidad de campo, viñeta fuerte (≈17–24 %), grano σ≈3 y rutas luminosas doradas para el tramo histórico. Cambia de textura sin cambiar de lenguaje.

## 7. Qué quedó fuera
- Duración exacta de la entrada de banderas y del pop-in (no aislable sin compensar la cámara 3D).
- Ángulo de inclinación absoluto de la cámara: el modelo de similitud no lo da; solo queda el término de perspectiva en el CSV.
- Fuente tipográfica exacta: solo se describe su aspecto.
