# Auditoría «hiperreal» de los mapas de Electric Eye (solo lectura)

Fecha: 2026-11-08. Sin cambios de código ni Chromium. 16 capturas revisadas de docs/img/.

## 1. Veredicto de dirección de arte
El producto es un **atlas vectorial plano bien calibrado a CaspianReport**, no un mapa hiperrealista. Es limpio y legible,
pero se ve «de plantilla»: tierra de color crema uniforme, mar en 8 escalones planos (bandas visibles como curvas de nivel
de un SIG), relieve gris-pardo que solo oscurece, costas de Natural Earth 1:10 m que se deshacen al acercar, cero
movimiento del agua, cero luz especular, cero atmósfera. El etalonaje (sepia + desenfoque arriba/abajo) intenta
«cinematizar» algo que de base es 2D, y en 9:16 el desenfoque se come casi la mitad del encuadre. El globo de «espacio»
es la única pieza con textura real de la Tierra (Blue Marble) y aun así se ve como un render de stock (atmósfera naranja
plana, sin nubes, sin terminador).

Capturas revisadas: venezuela.jpg, rutas-ormuz-energia.jpg, cables-submarinos-africa-16x9.png, auditoria-reel-ucrania.jpg,
auditoria-reel-taiwan.jpg, brasil-despues-sudamerica-cerca-9x16.jpg, espacio/globo-16x9-es.png, 3d-mapa-antes-despues.jpg,
tierra-de-noche.jpg, epoca-muestra-16x9.jpg, estilo-hipsometrico-16x9.jpg, estilo-noche-dramatica-16x9.jpg,
bases-militares-mar-de-china.jpg, ciudades-2d-documental.jpg, banderas-epoca.jpg (no es mapa; descartada).

## 2. Cómo se pinta hoy (código)
- **Tierra (atlas, id interno 'satelite')**: `fill` de un solo color sobre `ne-paises` (src/estilos.ts:543, color de
  PALETAS_ATLAS :414-420, p. ej. #F5E2D1) + `hillshade` 'igor' de AWS Terrain Tiles (terrarium) que **solo oscurece**
  (relieveAtlas, :449-470; fuente dem-detalle :373, teselas de 128 px, maxzoom 12). Sin albedo, sin vegetación, sin
  textura: el color es literalmente un hex.
- **Agua**: `background` + `fill` en `step` por profundidad con 8 escalones (TERRAZAS_ATLAS :400-404, terrazasDe :427,
  batimetria.geojson simplificada ~5 km en celdas de 5°, :313-316). Sin degradado continuo, sin normales, sin especular,
  sin animación. No hay ningún shader de agua en src/ (reflejo.ts es solo de piezas 3D).
- **Estilos de imagen** (hipsometrico, tierra, coberturas, grabado, noche): raster precocinado en public/relieve/ con
  **maxzoom 5–7** (:320-331): por encima de z6–7 se estira y se ablanda (visible en estilo-hipsometrico a z~6).
- **Postproceso**: src/overlay.ts:224-248 `componerMapa`: filtro CSS saturate/contrast, screen+soft-light cálidos y
  profundidadDeCampo (desenfoque vertical, σ≈1,6 px a 960). Todo en Canvas 2D.
- **Límites técnicos**: render determinista fotograma a fotograma en Chromium headless con SwiftShader (CPU): cada
  shader extra cuesta lineal en píxeles; MapLibre no admite shaders personalizados en capas base (solo CustomLayer WebGL);
  los niveles de detalle se fijan al exportar para que el relieve «no hierva» (src/exportar.ts:84), lo que a su vez
  limita la nitidez; teselas DEM terrarium z≤12–13 (~20–40 m), raster propios z≤7 (~1,2 km/px).

## 3–4. Los 15 defectos, por impacto
| # | Defecto | Captura | Causa (archivo:línea) | Propuesta | Esf. |
|---|---|---|---|---|---|
| 1 | Agua muerta: color plano, sin olas, brillo ni movimiento | venezuela.jpg, auditoria-reel-taiwan.jpg | estilos.ts:497-501 y :540 (fill step); no existe shader de agua | CustomLayer WebGL «mar» bajo la tierra: normales de ruido procedural en función de `t` del fotograma (determinista), especular con sol fijo NO, Fresnel por inclinación de cámara, máscara costa por SDF. Desactivable por estilo | L |
| 2 | Tierra sin textura real (hex crema) | cables-submarinos-africa-16x9.png, brasil-despues-sudamerica-cerca-9x16.jpg | estilos.ts:543, PALETAS_ATLAS :414-420 | Raster de albedo real (Sentinel-2 cloudless / NE II / Blue Marble) desaturado y llevado a la paleta por LUT, con multiply del hillshade; mantiene look atlas pero con «piel» | M |
| 3 | Batimetría en bandas duras (terrazas tipo SIG) | venezuela.jpg, epoca-muestra-16x9.jpg | TERRAZAS_ATLAS estilos.ts:400-404; batimetria.geojson 5 km :316 | Sustituir por raster GEBCO continuo (color-relief + hillshade submarino suave), escalones solo como opción «atlas clásico» | M |
| 4 | Costas de baja resolución, poligonales al acercar | rutas-ormuz-energia.jpg, venezuela.jpg (islas como manchas) | ne-paises Natural Earth simplificado, tolerance 0.1 :311 | Costas OSM (osmdata land-polygons) por teselas vectoriales a z≥6; espuma/orilla clara de 1–3 px con buffer | M |
| 5 | Relieve que solo oscurece: plano, sin luz, «sucio» | 3d-mapa-antes-despues.jpg, auditoria-reel-ucrania.jpg | relieveAtlas estilos.ts:449-470 ('igor', luz casi transparente) | Modo «premium»: hillshade multi-direccional + luz cálida/sombra fría (dos capas), oclusión ambiental precalculada (sky-view factor) | S–M |
| 6 | Estilos de imagen se ablandan a partir de z6–7 | estilo-hipsometrico-16x9.jpg | maxzoom 5–7 en :320-331 | Regenerar teselas hasta z9–10 en regiones de uso (Oriente Medio, Ucrania, Taiwán, Caribe); el resto por demanda | M |
| 7 | Desenfoque DOF excesivo en 9:16: medio encuadre borroso | brasil-despues-sudamerica-cerca-9x16.jpg, auditoria-reel-*.jpg | overlay.ts:236 profundidadDeCampo, desenfoqueEfectivo :161 | DOF guiado por profundidad real (pitch) y no franja fija; σ menor en vertical; añadir bruma atmosférica azulada en el horizonte en vez de blur | S |
| 8 | Etalonaje sepia lavado: negros levantados, sin contraste ni color | epoca-muestra-16x9.jpg, cables-submarinos-africa-16x9.png | overlay.ts:229-247 (saturate/contrast <1 + screen marrón) | LUT 3D (cube) por estilo con curva S, separación cálido/frío tierra-mar; viñeta suave; grano determinista por semilla | S |
| 9 | Sin atmósfera ni horizonte en planos inclinados | auditoria-reel-taiwan.jpg, venezuela.jpg | no hay `sky`/fog de MapLibre en estilos.ts | `setSky`/fog con color por estilo + perspectiva aérea (desaturar y aclarar con la distancia) | S |
| 10 | Rótulos pegados al terreno sin integración (serif con halo débil, a veces solapan piezas) | venezuela.jpg («PUERTO RICO» cruzando isla), cables-…africa (ARABIA SAUDITA borrosa) | capas symbol de estilos.ts; desenfoque aplicado tras los rótulos | Rótulos fuera del DOF (componer después), tracking/tamaño por jerarquía, colisión con piezas 3D | S |
| 11 | Piezas 3D sobre mar sin estela ni interacción con el agua | venezuela.jpg, 3d-mapa-antes-despues.jpg | reflejo.ts solo sombra elipse; sin espuma | Estela procedural (decal animado) y oclusión de contacto en el CustomLayer de agua | M |
| 12 | Modo noche: tierra gris-azul sin textura y luces como puntos con glow genérico | tierra-de-noche.jpg | 'mm-apagones' fill + puntos; estilo noche :187-192 | Usar Black Marble a mayor zoom en todos los nocturnos, relieve lunar azulado, especular de luna en el agua | M |
| 13 | Globo espacial de stock: sin nubes, terminador ni nubes; atmósfera naranja de anillo | espacio/globo-16x9-es.png | src/espacio (textura Blue Marble sin capas) | Capa de nubes (NASA cloud combined), terminador día/noche por fecha real con luces nocturnas, scattering Rayleigh en shader | M |
| 14 | Planos de ciudad sintéticos («Rue Est 3», cuadrícula) que parecen falsos | ciudades-2d-documental.jpg | datos sintéticos en ciudad2d.ts | Nunca publicar sin datos OSM reales; ortofoto/sat a z≥14 cuando la licencia lo permita | M |
| 15 | Fondo crema y bandas tipo «paper» uniformes en todo el planeta: monotonía, no se distingue desierto de selva | bases-militares-mar-de-china.jpg, cables-submarinos-africa-16x9.png | mismo `fill` :543 | Tinta por cobertura (ESA WorldCover a baja intensidad) mezclada con la paleta; ver #2 | M |

## Límites y riesgos al mejorar
- SwiftShader: un CustomLayer de agua a 1920×1080 con ruido de 3–4 octavas es asumible (~10–30 ms/fotograma);
  evitar raymarching. Toda animación debe depender solo del número de fotograma (no de performance.now()).
- Rasters nuevos: peso en public/ y dist/ versionado; generar por región y servir por demanda.
- Mantener el modo «atlas Caspian» actual como opción: el cambio debe ser un estilo nuevo («realista/premium»), no
  romper la calibración medida.

## Resumen (15 líneas)
1. Los mapas son un atlas vectorial plano, no hiperrealista: el usuario tiene razón.
2. La tierra es un color hex (estilos.ts:543) más un hillshade que solo oscurece (:449-470).
3. El agua es un fill escalonado de 8 tonos (:400-404, :497-501); no existe ningún shader de agua.
4. La batimetría en terrazas parece un SIG, no un océano.
5. Las costas Natural Earth se deshacen al acercar (islas como manchas).
6. Los estilos de imagen tienen maxzoom 5–7 (:320-331) y se ablandan de cerca.
7. El DOF de overlay.ts:236 desenfoca medio encuadre en 9:16: parece error, no cine.
8. El etalonaje (overlay.ts:229-247) lava negros y color; falta curva S/LUT.
9. No hay cielo, fog ni perspectiva aérea en planos inclinados.
10. Las piezas 3D flotan sobre agua sin estela ni contacto.
11. El globo espacial carece de nubes, terminador y scattering.
12. Quick wins (S): LUT+viñeta+grano, fog/sky, DOF por profundidad, rótulos fuera del blur, hillshade bicolor.
13. Inversión clave (L): CustomLayer WebGL de agua determinista por fotograma.
14. Inversión media (M): albedo real con LUT, GEBCO continuo, costas OSM, teselas a z9–10.
15. Hacerlo como estilo nuevo «premium», manteniendo el atlas calibrado intacto para no romper producción.
