# Mapa hiperreal · plan (fase 2)

Fecha: 8-11-2026. Fuentes: `docs/investigacion-hiperreal/` (técnico, referencias, auditoría).

## Diagnóstico

Hoy el mapa es un atlas vectorial plano, bien calibrado al estilo CaspianReport.

- **Tierra:** un solo color de relleno con un relieve que solo oscurece. No tiene textura.
- **Agua:** 8 escalones planos que no se mueven. La batimetría está simplificada a unos 5 km.
- **Zoom:** el relieve solo llega al nivel 5–7.
- **9:16:** el desenfoque se come casi medio encuadre.

Ver `hiperreal-auditoria.md`: 15 defectos con su archivo:línea.

## Decisión

- **Dos estilos, no uno.** «Atlas» queda intacto: explica fronteras, frentes y cifras. «Hiperreal» es nuevo y sirve para entrar en escena y dar lugar y escala. Habrá una transición animada entre ambos dentro del mismo plano.
- **Texturas preparadas de antemano, sin motor nuevo.** Sin CesiumJS, sin Mapbox y sin Google 3D Tiles como base, por licencia, por depender de la red y por un nivel de detalle no determinista.
- **Toda animación depende solo de `fotograma/fps`,** igual que el render actual.
- **Solo datos con licencia apta para reels monetizados:**

| Dato | Uso | Licencia |
|---|---|---|
| Natural Earth III | Textura a zoom bajo | Dominio público |
| Blue Marble NG | Textura a zoom bajo | Crédito «NASA» |
| EOX Sentinel-2 cloudless 2016 | Textura a zoom medio | CC BY 4.0 |
| GEBCO_2025 | Batimetría | Dominio público |
| Copernicus GLO-30/90 | Relieve | Uso libre citando «© DLR e.V.» |
| ESA WorldCover | Color matizado por uso del suelo | CC BY 4.0 |
| @takram/three-atmosphere | Atmósfera del globo | MIT |

- **Descartados para producción:** EOX 2018–2025 sin la licencia comercial de EOX, Esri World Imagery, MapTiler sin acuerdo escrito, Google Earth Studio (logo y límites de vídeo), nubes volumétricas de takram (beta y no deterministas) y oleaje FFT (no se ve a escala de mapa y es caro en CPU).
- **Fuera de git:** los datos pesados van fuera del repositorio, en PMTiles servidos por el servidor local. Nunca en `dist/`.

## Tareas

Ordenadas de menor a mayor coste.

| Tarea | % uso semanal (estim.) | Valor |
|---|---|---|
| Grading premium: LUT, viñeta, grano determinista y desenfoque más suave en 9:16 | 1–2 % | • Salto inmediato de acabado<br>• Arregla el desenfoque que se come el 9:16 |
| Luz del relieve: cálida/fría, multidireccional, con oclusión (estilo suizo) | 2–3 % | • El relieve gana volumen<br>• Deja de verse sucio |
| Niebla y perspectiva aérea en planos inclinados | 1–2 % | • Da profundidad y escala |
| Batimetría GEBCO continua en lugar de los 8 escalones | 2–3 % | • El mar deja de verse como un SIG |
| Textura real de la Tierra: Natural Earth III a zoom bajo, EOX 2016 a zoom medio y LUT a la paleta | 3–5 % | • Tierra real, sin colores planos |
| Agua viva: capa WebGL con dos normal maps, brillo del sol y espuma de costa, todo dependiente del fotograma | 4–6 % | • Es lo que más se nota<br>• Debe ser determinista |
| Relieve GLO-30 y costas de OSM por región (zoom 9–12) en las regiones de uso | 3–5 % | • Planos cercanos nítidos |
| Atmósfera de Bruneton y nubes 2D con sombra en el globo | 3–4 % | • El globo de cine |
| Transición atlas ↔ hiperreal y preset «Hiperreal» en el editor, el chat y el MCP | 2–3 % | • Se usa sin trabajo extra |
| Ríos que fluyen (flow maps sobre HydroRIVERS) | 3–4 % | • Detalle extra<br>• Antes, confirmar la licencia de HydroRIVERS |

Los porcentajes son estimaciones, no medidas. El total ronda el 25–37 % de una semana.

## Orden de ejecución

1. **Rama `mapa-hiperreal-luz`:** grading, luz del relieve y niebla. Es barato y se ve enseguida.
2. **Rama `mapa-hiperreal-agua`:** batimetría GEBCO y agua viva.
3. **Rama `mapa-hiperreal-textura`:** textura real, relieve por región, transición y preset.
4. **Rama `mapa-hiperreal-globo`:** atmósfera y nubes del globo.

Cada rama lleva capturas antes y después (16:9 y 9:16, ES y EN) revisadas con criterio de UX, una prueba de determinismo (el mismo fotograma da los mismos píxeles) y la puerta de calidad completa.

## Pendiente de verificar

- Términos de Mapbox Satellite.
- Términos propios de Black Marble.
- Rutas de GIBS.
- Licencia de HydroRIVERS.
- Tamaño real de GLO-90.
- Los procesos de Caspian Report, Vox, Bloomberg y Reuters son inferencia visual. Solo Johnny Harris y RealLifeLore tienen fuente: After Effects + GEOlayers.

## Hecho · rama `mapa-hiperreal-luz` (paso 1)

- Opción `opciones.acabado: 'hiperreal'` del atlas (por defecto, `'atlas'`, intacto). Selector «Acabado / Finish» en el editor.
- Relieve (src/estilos.ts, `relieveHiperreal`): tinte hipsométrico suave (`color-relief`), oclusión tipo sky-view (8 luces
  casi cenitales que solo oscurecen) y luz multidireccional cálida al sol / fría en sombra.
- Etalonaje (src/overlay.ts, `etalonajeHiperreal`): perspectiva aérea según la inclinación, curva en S con separación de
  tonos, viñeta, grano con semilla = fotograma. Lente más suave (franja nítida ancha; en 9:16, del 17 % al 86 %).
- Cielo y bruma de MapLibre propios del acabado (se notan con relieve 3D).
- Prueba: `scripts/prueba-hiperreal.mjs` (en la puerta, `--rapida`); capturas en `docs/img/hiperreal-luz/`.
