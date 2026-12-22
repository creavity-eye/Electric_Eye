# Referentes de foto para la exposición de Satélite y Tierra (17-11)

Muestras de 320×180 (la que mide `lutNiveles`, reducidas como el lienzo con `execution/medir_contraste.py`) de los cuadros
reales que da `execution/referentes_contraste.py` en la geometría del barrido global (960×540, z de MapLibre = z + 1,
inclinación 0° a z6, 25° a z10, 45° a z14). Solo para medir; no se distribuyen como imagen del producto.

| Archivo | Fuente |
|---|---|
| `real-eox-*` | Sentinel-2 cloudless 2016 de EOX IT Services (CC BY 4.0), la misma foto base de hiperreal, satélite y tierra |
| `real-esri-*` | Esri World Imagery (Maxar, Earthstar Geographics): solo referencia de medida |

Sitios (los de `scripts/qa/global.mjs`): selva del Congo (23,6° E, 0,2° N), Tamanrasset (5,523° E, 22,785° N), Nueva York,
Nuuk (Groenlandia) y Chamonix (Alpes). Los usa `scripts/prueba-niveles-foto.mjs`.
- `sahara-tamanrasset-oblicuo-z14-sin-pelicula.png`: ventana del cazador (filas 300–500, columnas 300–660 de 960×540) del fotograma Satélite z14 a 45° de Tamanrasset con `EE_GLOBAL_OPC='{"pelicula":false}'` (22-12): la entrada de la película para `scripts/prueba-sahara-ocre.mjs` 5. Foto EOX Sentinel-2 cloudless 2016 revelada + cobertura y tejido de OSM.
- `sahara-tamanrasset-hiperreal-z14-sin-etalonaje.jpg` y `-z17-`: fotogramas enteros (960×540) del cazador, Hiperreal de Tamanrasset a z14 y z17 (45°) con `EE_GLOBAL_OPC='{"etalonajeFoto":false,"pelicula":false}'` (22-12, encargo sahara-croma): la entrada del etalonaje de foto para `scripts/prueba-sahara-ocre.mjs` 6. Foto EOX Sentinel-2 cloudless 2016 revelada + cobertura, tejido y ciudad de OSM, con la curva del hiperreal.
- `sahara-tamanrasset-tierra-z14-sin-pelicula-main-abajo.jpg`: filas 243–540 (el 55 % de abajo, la muestra de la película) del fotograma Tierra z14 de Tamanrasset (45°) del cazador con `EE_GLOBAL_OPC='{"pelicula":false}'` y el código de main 8d28e7f1f (22-12, encargo tierra-desierto): el plano de ciudad gris oliva encima de la foto. `sahara-tamanrasset-tierra-z14-sin-pelicula-ventana.jpg`: la ventana del cazador (filas 300–500, columnas 300–660) del mismo fotograma con la rama (el velo de los usos hacia el casco de la región). Los usa `scripts/prueba-sahara-ocre.mjs` 7. Foto EOX Sentinel-2 cloudless 2016 revelada + cobertura, tejido y plano de OSM.
