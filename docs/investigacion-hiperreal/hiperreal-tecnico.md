# Electric Eye: del «mapa normal» al MAPA HIPERREAL (investigación técnica, v2, 08-11-2026)

Investigación hecha sin cambiar código y sin abrir Chromium.
- **(V)** = comprobado hoy en la web (resumen del buscador; las páginas no las abrí enteras).
- **[verificar]** = sigue sin confirmar.

Zooms del código (`maxzoom` en src/):
- 5–8 en la mayoría de capas;
- 12–16 en capas de ciudad.

## Diagnóstico
El aspecto «normal» viene de colores planos, hillshade de una sola luz, agua lisa y ausencia de atmósfera. El salto a «hiperreal» se consigue sobre todo con texturas precalculadas offline: satélite con el color ajustado, relieve Imhof con oclusión ambiental y batimetría. Encima van unos shaders baratos de agua y atmósfera animados con t = fotograma/fps. Esto encaja con el render determinista.

## Tabla de opciones
Calidad: de 1 (peor) a 5 (mejor). Riesgo det. = riesgo para el render determinista.

| Opción | Qué es | Calidad | Esfuerzo | Licencia | Riesgo det. | Coste |
|---|---|---|---|---|---|---|
| EOX Sentinel-2 cloudless | Mosaico global sin nubes, 10 m | 5 | Medio | 2016: CC BY 4.0. 2018–2025: **CC BY-NC-SA 4.0**. Uso comercial con «EOX Commercial Attribution-RestrictedUse» 1.2 **(V)** | Bajo (caché local) | Comercial: presupuesto |
| NASA Blue Marble NG | Mosaico mensual, 500 m | 3–4 a escala país/continente | Bajo | Imágenes NASA; solo es obligatorio el crédito «NASA» (Visible Earth image-use policy) **(V)** | Nulo | 0 |
| NASA Black Marble | Luces nocturnas VIIRS | 4 (noche) | Bajo | Producto NASA. La política general de NASA aplica; no encontré términos propios **[verificar]** | Nulo | 0 |
| Natural Earth III (Tom Patterson) | Textura global pintada y realista, con relieve y bruma | 4–5 a zoom bajo, muy «documental» | Muy bajo | **Dominio público**, uso comercial libre, atribución opcional **(V)**. Las luces nocturnas derivan de NASA City Lights | Nulo | 0 |
| NASA GIBS | Teselas WMTS diarias | 3 | Bajo | Datos NASA abiertos **[verificar]** | Bajo (fecha fija) | 0 |
| Esri World Imagery | Mosaico de alta resolución (Maxar, etc.) | 5 | Bajo | Esri Master License Agreement. Un empleado de Esri dice que exige licencia ArcGIS y que **no es para uso comercial** **(V, foro)**. Para vídeo monetizado, consultar a Esri | Medio | Licencia ArcGIS |
| MapTiler Satellite | Satélite en teselas, nativo en MapLibre | 4–5 | Muy bajo | El uso en **producción de vídeo es un permiso aparte**. Exportar fuera de la app está prohibido salvo acuerdo escrito. Para TV/cine, «contact sales» **(V)** | Medio | Plan a medida |
| Mapbox Satellite | Satélite + aéreo | 5 | Bajo (exige el SDK de Mapbox) | Términos de Mapbox **[verificar]** | Medio | Por uso |
| Google Photorealistic 3D Tiles | Mallas fotogramétricas | 5 en ciudades | Alto | Logo de Google obligatorio. Vídeos promocionales de 30 s como máximo, con etiqueta, sin reventa **(V)** | Alto | API de pago |
| Google Earth Studio | Animación web | 5 | Queda fuera del pipeline | Atribución «Google Earth» en cada fotograma; no hay licencia sin atribución **(V)** | No integrable | 0 |
| Copernicus DEM GLO-30 / GLO-90 | Modelo de superficie (incluye edificios y vegetación), 30/90 m | 5 | Medio | Licencia libre mundial, también comercial. Obligatorio citar «produced using Copernicus WorldDEM-30 © DLR e.V.»; quedan algunas teselas sin publicar **(V)** | Nulo | 0 |
| GEBCO_2025 | Batimetría y topografía, 15″ (≈450 m) | 4 | Bajo | **Dominio público**. Atribución sugerida; no usar para navegación **(V)** | Nulo | 0 |
| ESA WorldCover 2020/2021 | Usos del suelo, 10 m | 4 (máscara de color) | Medio | **CC BY 4.0** **(V)** | Nulo | 0 |
| HydroRIVERS / HydroSHEDS | Red fluvial vectorial | 4 (flow maps) | Medio–alto | Fuentes contradictorias. Las recientes (WWF, Earth Engine) dicen «libre comercial y no comercial»; una ficha antigua dice CC BY-NC 3.0. **[verificar en hydrosheds.org]** | Nulo | 0 |
| Hillshade multidireccional + AO | `gdaldem hillshade -multidirectional` + sky-view (RVT/Whitebox) | 5 | Bajo–medio | GDAL MIT | Nulo | 0 |
| Agua: Water2 / flowmap (three.js) | Dos normal maps desplazados por un flow map (`USE_FLOWMAP`, `tFlowMap`). Ejemplo oficial `webgl_water_flowmap`; en las versiones nuevas hay `Water2Mesh` (WebGPU/TSL) **(V, vía espejos y foro)** | 4 | Bajo | MIT | Bajo con t = fotograma/fps. **Ojo**: Water2 lee un reloj interno; hay que sustituirlo por el tiempo del fotograma | 0 |
| Agua: FFT / Gerstner | Oleaje físico | 5 de cerca, inútil a escala país | Alto | MIT | Medio | 0 |
| takram three-geospatial | Atmósfera Bruneton (`@takram/three-atmosphere` **0.19.1**, 26-05-2026) + nubes volumétricas (`three-clouds` 0.7.x, beta) | 5 | Medio–alto | Monorepo **MIT** («except where indicated»); `three-clouds` MIT. El campo de licencia de `three-atmosphere` no lo vi directamente **(V parcial)**. La entrada WebGPU/TSL exige three ≥ 0.182: compatible con 0.186 | Atmósfera: bajo. Nubes: **alto** (acumulación temporal) | 0 |
| 3d-tiles-renderer (NASA-AMMOS) | Cargador de 3D Tiles para Three | 4–5 | Medio | **Apache 2.0** **(V)** | Medio–alto (LOD asíncrono) | 0 |
| CesiumJS / deck.gl TerrainLayer / three-geo | Otros motores o capas | 3–5 | Alto o muy alto | Apache/MIT | Medio | — |
| Blender GIS / Aerialod / Unreal + Cesium | Render offline | 5+ | Muy alto (otro pipeline) | GPL / EULA | Fuera de alcance | — |

## Qué NO conviene, y por qué
- **Google 3D Tiles / Earth Studio como base**: logo obligatorio, vídeos de 30 s como máximo, dependencia de la red y LOD no determinista.
- **Esri y MapTiler satélite para vídeo monetizado sin contrato**: sus términos (V) no lo cubren por defecto. Antes hay que pedir presupuesto por escrito.
- **EOX 2018–2025 sin licencia comercial**: los reels monetizados son uso comercial. Usar 2016 (CC BY) o pagar.
- **Oleaje FFT**: invisible a escala de mapa y caro en SwiftShader.
- **Nubes volumétricas de takram en el render final**: dependen de la reproyección temporal, así que no son deterministas, y son lentas. La atmósfera sí se puede usar.
- **GLO-30 a escala global**: a z ≤ 8 (≈600 m/px) es un desperdicio. GEBCO o GLO-90 bastan. GLO-30 solo por región para z 9–12.
- **Satélite sin gradar**: queda «Google Maps». Siempre con un LUT propio.

## Las 5 recomendaciones (por prioridad)
1. **P1. Relieve Imhof offline.**
   - Fuentes: GEBCO_2025 en z 0–6, GLO-90 en z 7–8, GLO-30 bajo demanda por región en z 9–12.
   - Hillshade multidireccional + sky-view/AO + tinte hipsométrico suave.
   - Teselas WebP propias como capa raster de MapLibre en multiply. Coste por fotograma: cero.
2. **P2. Base satelital gradada.**
   - z 0–5: **Natural Earth III** (dominio público y ya con aspecto documental) o Blue Marble NG.
   - z 6–12: EOX S2 cloudless 2016 (CC BY) o licencia comercial reciente.
   - LUT «Caspian» aplicado offline.
3. **P3. Agua viva.**
   - Color por profundidad con GEBCO.
   - Capa Three con normal maps al estilo `webgl_water_flowmap`: tiempo inyectado, especular del sol, espuma con distance field de costa.
   - Corrientes y estrechos opcionales mediante flow map.
4. **P4. Atmósfera y luz.**
   - `@takram/three-atmosphere` solo en las vistas de globo (src/espacio).
   - Bruma por altura en las vistas planas.
   - Nubes 2D con sombra desplazada; noche con Black Marble.
5. **P5. Ríos y usos del suelo.** HydroRIVERS (tras confirmar la licencia) y matiz con WorldCover (CC BY).

Regla común:
- Nada se baja de la red durante el render.
- Los shaders reciben t = fotograma/fps.
- Prueba de píxeles con tolerancia en SwiftShader.

## Estimación de datos y preproceso (relieve suizo + satélite)
**Hipótesis:** teselas de 256 px en WebP (≈25 KB de media para el relieve y ≈35 KB para el satélite), CPU de 8 núcleos, GDAL. **Son órdenes de magnitud, no medidos.**

| Pirámide | Teselas (global) | Relieve | Satélite | Preproceso estimado |
|---|---|---|---|---|
| z 0–6 | ≈5 500 | ≈0,15 GB | ≈0,2 GB | GEBCO 15″ (≈3,7 Gpx, unos 7 GB en netCDF): hillshade ~15–30 min, sky-view ~1–2 h, teselado ~10 min |
| z 0–8 | ≈87 000 | ≈2 GB | ≈3 GB | + GLO-90 global (unos 30–50 GB de descarga **[verificar]**): ~3–6 h en total |
| z 9–12, **solo por región** (p. ej. 1 000×1 000 km) | ≈30 000 por región | ≈0,7 GB | ≈1 GB | GLO-30 de la región (unos pocos GB): ~30–60 min por región |
| z 9–12 global | ≈22 millones | ≈500 GB | ≈800 GB | **No hacerlo**: días de CPU y TB de disco |

Recomendación de producción: precalcular una sola vez z 0–8 global (≈5 GB, una noche de cálculo) y z 9–12 bajo demanda por reel y región. Se guarda fuera de git o en PMTiles; el `dist/` versionado no debe cargar con esto.

## Demos en vivo de referencia
- Agua:
  - three.js `webgl_water_flowmap`: https://threejs.org/examples/#webgl_water_flowmap (V por foro; la URL sigue el patrón oficial de ejemplos).
  - Ejemplo de océano: https://threejs.org/examples/#webgl_shaders_ocean [verificar].
  - FFT Ocean de jbouny: https://github.com/jbouny/fft-ocean (V).
  - «Seascape» de Alexander Alekseev en Shadertoy: https://www.shadertoy.com/view/Ms2SD1 [verificar ID].
- Atmósfera y nubes (escala geoespacial): storybook de takram https://takram-design-engineering.github.io/three-geospatial (V). Es la mejor referencia de la escala que nos interesa.
- Relieve: Natural Earth III, galería de texturas https://www.shadedrelief.com/natural3/pages/textures.html (V). Ejemplos de hillshade de Tom Patterson en https://www.shadedrelief.com [verificar sección exacta].

## Enlaces
**Comprobados hoy (V):**
- EOX: https://cloudless.eox.at/documentation/license · https://cloudless.eox.at/pricing · https://eox.at/2025/03/sentinel-2-cloudless-2024/
- Google: https://earth.google.com/studio/docs/attribution/ · https://developers.google.com/maps/documentation/tile/policies
- Visible Earth (NASA): https://www.visibleearth.nasa.gov/image-use-policy · Blue Marble NG: https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/
- Natural Earth III: https://www.shadedrelief.com/natural3/pages/use.html
- GEBCO_2025: https://www.gebco.net/data-products-gridded-bathymetry-data/gebco2025-grid · términos: https://www.gebco.net/data-products/gridded-bathymetry/terms-of-use
- Copernicus DEM: licencia en https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf · colección: https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM · AWS: https://registry.opendata.aws/copernicus-dem/
- ESA WorldCover: https://registry.opendata.aws/esa-worldcover-vito/index.html · https://worldcover2020.esa.int/download
- HydroSHEDS FAQ: https://www.hydrosheds.org/faq
- MapTiler: https://www.maptiler.com/cloud/terms/ · https://maptiler.com/satellite/
- Esri: https://community.esri.com/t5/arcgis-online-questions/current-terms-of-use-for-http-services/td-p/173432
- takram: https://github.com/takram-design-engineering/three-geospatial · https://cdn.jsdelivr.net/npm/@takram/three-atmosphere@0.19.1/package.json
- 3d-tiles-renderer: https://github.com/NASA-AMMOS/3DTilesRendererJS

**Sin confirmar [verificar]:**
- Términos de Mapbox Satellite.
- Términos propios de Black Marble.
- Rutas exactas de GIBS.
- ID de Seascape en Shadertoy.
- Licencia definitiva de HydroRIVERS.
- Tamaño real de GLO-90.

## Resumen (15 líneas)
1. El hiperrealismo sale de texturas precalculadas + shaders baratos con t = fotograma/fps, no de cambiar de motor.
2. P1: relieve Imhof offline. GEBCO (dominio público) en z 0–6, GLO-90/30 (libre comercial con cita a DLR) más arriba.
3. P2: satélite gradado. Natural Earth III (dominio público) a zoom bajo, EOX 2016 (CC BY) a zoom medio.
4. EOX 2018–2025 es CC BY-NC-SA: para reels monetizados hace falta la licencia comercial de EOX.
5. Esri y MapTiler: su uso en vídeo NO está cubierto por defecto (V). Solo con contrato escrito.
6. Google 3D Tiles / Earth Studio: logo obligatorio y vídeos de 30 s como máximo. Descartado como base.
7. P3: agua con color GEBCO + normal maps de `webgl_water_flowmap` (sustituyendo su reloj) + especular + espuma.
8. P4: `@takram/three-atmosphere` 0.19.1 (MIT, three ≥ 0.182) solo en vistas de globo.
9. Las nubes volumétricas de takram no son deterministas (acumulación temporal): no usarlas en el render final.
10. P5: ríos (HydroRIVERS, licencia contradictoria, confirmar) y matiz con WorldCover (CC BY 4.0).
11. Datos: z 0–8 global ≈ 5 GB (relieve + satélite), unas 3–6 h de CPU, una sola vez.
12. z 9–12 solo por región y por reel (≈1–2 GB y ≤ 1 h cada uno). Nunca global (TB).
13. Guardar fuera de git o en PMTiles; nada desde la red durante el render.
14. Referencias en vivo: storybook de takram, `webgl_water_flowmap`, FFT Ocean, texturas de Natural Earth III.
15. Quedan seis puntos marcados [verificar] (Mapbox, Black Marble, GIBS, Shadertoy, HydroRIVERS, GLO-90).
