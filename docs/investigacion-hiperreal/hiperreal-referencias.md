# Mapas «hiperreales»: referencias, ingredientes y crítica (Electric Eye)

Fecha: 2026-11-08. Método: lectura de docs/CASPIAN-REPORT.md y docs/REELS-CINE.md + conocimiento propio. **v2:** sección 1 rehecha con búsqueda web real. Antes: los enlaces son páginas de canal, productos o proyectos conocidos de larga vida (no vídeos concretos con ID, para no inventar). La columna «Evidencia» distingue [P] = lo dice el propio autor/producto públicamente, [I] = inferencia visual. Verificar cada enlace antes de citarlo fuera.

## 1. Referencias (v2, con búsqueda web 2026-11-08)

Marcas: **[P-web]** = evidencia encontrada y citada abajo; **[I]** = inferencia visual sin fuente; **[403]** = la página existe en buscador pero WebFetch fue bloqueado (no leída). Ninguna página de vídeo de YouTube pudo abrirse para ver minutos.

| # | Quién | Enlace verificado | Técnica | Herramienta | Evidencia |
|---|---|---|---|---|---|
| 1 | Johnny Harris | https://aescripts.com/learn/how-johnny-harris-makes-maps/ [403, indexada] · vídeo «How I Make My Maps» (11-12-2020, ~29 min): https://www.youtube.com/watch?v=GsojLuJpe_0 (ID tomado de https://glasp.co/youtube/GsojLuJpe_0) | Evolución 2012→animación; capas Illustrator de países; mapas texturizados | After Effects + **GEOlayers 3**, Illustrator, Mapbox Studio | [P-web] descripción del vídeo citada por aescripts («I make maps using this AE Plugin») y https://aescripts.com/learn/making-maps-for-johnny-harris---volcanoes/ («Adobe After Effects and GEOlayers 3»); resumen https://rosetta.to/u/johnnyharris/how-i-make-my-maps |
| 2 | Jason Boone (animador de Johnny Harris) | https://bluebird-star-4e83.squarespace.com/episode/jason-boone-animating-maps-for-a-living-working-with-johnny-harris-amp-joining-a-tech-startup-mbm56 | Oficio de animación de mapas para el canal | AE/GEOlayers | [P-web] podcast Minds Behind Maps #56 (no escuchado) |
| 3 | RealLifeLore | https://aescripts.com/learn/tag/GEOlayers/ | Satélite + DEM, zooms, ríos | **GEOlayers** | [P-web] aescripts: «uses GEOlayers to do all their map animations» (snippet de buscador) |
| 4 | GEOlayers 3 / Markus Bergelt | https://aescripts.com/geolayers/ · podcast https://bluebird-star-4e83.squarespace.com/episode/creating-the-most-used-map-animation-tool-geolayers-markus-bergelt-mbm65 | Teselas online (satélite, DEM, vector) renderizadas dentro de AE | AE | [P-web] |
| 5 | Caspian Report | https://www.youtube.com/@CaspianReport | Ken Burns sobre imágenes estáticas + mapas animados, relieve oscuro | AE probable | [I]; sin entrevista sobre software encontrada (búsqueda negativa) |
| 6 | PolyMatter / Wendover / Vox | https://www.youtube.com/@PolyMatter · https://www.youtube.com/@Wendoverproductions · https://www.youtube.com/@Vox | Vector limpio / rutas / collage | AE | [I]; búsqueda sin fuentes primarias |
| 7 | Scott Reinhard | https://www.thisiscolossal.com/?p=137818 · https://www.engadget.com/2019-02-10-the-big-picture-3d-us-geological-survey-maps.html | Mapas USGS históricos + elevación moderna; luz solar simulada; render 3D | GIS + 3D (Blender según terceros) | [P-web] Colossal: «combines historical USGS maps with contemporary elevation data… "That data that's stored in a paper map can still be activated"»; trabaja en gráficos del NYT (Engadget) |
| 8 | Daniel Huffman | https://somethingaboutmaps.wordpress.com/2017/11/16/creating-shaded-relief-in-blender/ | Relieve sombreado con path tracing de Blender (sombra suave, luz rasante) | Blender | [P-web] citado por Andy Woodruff https://andywoodruff.com/blog/seasonal-relief/ y Axis Maps https://axismaps.com/blog/relief-mapping-in-10-easy-steps ; versión con script https://github.com/joewdavies/geoblender |
| 9 | BlenderGIS | https://github.com/domlysz/BlenderGIS | Importa DEM + ortofoto | Blender | [P-web] |
| 10 | Tom Patterson – Natural Earth III | https://www.shadedrelief.com/natural3/ [403] | Textura Tierra sin nubes, colores naturales, batimetría | Photoshop + DEM | [P] conocido; no leída hoy |
| 11 | Google Earth Studio | https://earth.google.com/studio/docs/ | «Browser-based animation tool for Google Earth's 3D and satellite imagery»; keyframes, render en nube, **3D Camera Export**, sección de atribución obligatoria | GES → AE | [P-web] docs oficiales |
| 12 | Aerialod | https://ephtracy.github.io/ (enlace «Aerialod») | Path tracing de DEM | Aerialod | Página principal leída solo la navegación; funciones [P] por conocimiento previo, no verificadas hoy |
| 13 | NYT Graphics | https://www.nytimes.com/projects/2012/snow-fall/ · https://www.mapbox.com/showcase/the-new-york-times | Datos animados en Mapbox GL; terreno 3D | Mapbox GL JS | [P-web] showcase Mapbox (no detalla terreno) |
| 14 | Mapbox terrain + sky | https://www.mapbox.com/blog/3d-design-terrain-and-sky-component-in-mapbox-studio | Terreno DEM + cielo/atmósfera en GL (análogo a MapLibre) | Mapbox GL | [P-web] |
| 15 | three-geo / map33.js | https://github.com/w3reality/three-geo (fork indexado: https://github.com/cuulee/three-geo) · https://discourse.threejs.org/t/map33-js-v0-1-a-library-to-build-3d-maps/16877 | DEM RGB → malla Three.js con z correcta | Three.js | [P-web] |
| 16 | GMT + Blender (sombreado) | https://www.generic-mapping-tools.org/GMTjl_doc/tutorials/blender_shading/blender_rt.html | Ray tracing de relieve desde GMT a Blender | GMT, Blender | [P-web] |
| 17 | Reuters / WaPo / Bloomberg / BBC Earth / NatGeo / Kurzgesagt | https://www.reuters.com/graphics/ · https://www.washingtonpost.com/graphics/ · https://www.youtube.com/@business · https://www.bbcearth.com/ · https://www.nationalgeographic.com/maps · https://www.youtube.com/@kurzgesagt | Satélite anotado / 3D forense / globo oscuro luminoso / atmósfera / relieve pintado / plano con glow | varias | [I]: búsqueda de making-of de Reuters sin resultado |

### Ejemplos concretos de vídeo
- Johnny Harris, «How I Make My Maps» (2020): https://www.youtube.com/watch?v=GsojLuJpe_0 — todo el vídeo es el making-of (Illustrator → AE → GEOlayers).
- aescripts, «Making maps for Johnny Harris – Volcanoes»: https://aescripts.com/learn/making-maps-for-johnny-harris---volcanoes/
- aescripts, «Why China is shrinking very fast» (ejemplo GEOlayers): https://aescripts.com/learn/why-china-is-shrinking-very-fast/
- **Minutos exactos: NO verificados.** YouTube y aescripts devolvieron 403/sin transcripción; no doy marcas de tiempo para no inventarlas. Pendiente: verlo con navegador.

## 2. Los 10 ingredientes del mapa premium

1. **Relieve con luz rasante + oclusión ambiental** (no solo hillshade): Scott Reinhard, Aerialod, NYT.
2. **Textura base real y sin nubes** (Natural Earth III, Sentinel-2 cloudless, Blue Marble) con grading propio: Patterson, RealLifeLore.
3. **Agua con batimetría y vida**: gradiente de profundidad, brillo especular leve, oleaje/ruido lento en costa: BBC Earth, NatGeo.
4. **Atmósfera**: niebla por distancia, halo de limbo, terminador día/noche: BBC, Bloomberg.
5. **Cámara con intención**: un movimiento por plano, easings largos, parallax por capas, profundidad de campo: Johnny Harris, NYT.
6. **Jerarquía tipográfica cartográfica**: tipo con halo, espaciado, versalitas para regiones, cursiva para agua: NatGeo, PolyMatter.
7. **Paleta y grading coherentes por serie** (LUT fija, viñeta, grano fino): Bloomberg, Caspian Report, Kurzgesagt.
8. **Capa física/táctil** (papel, grano, marcador, escaneos): Vox, Johnny Harris.
9. **Datos animados con física** (flechas que se dibujan, frentes que avanzan con trazo irregular, glow aditivo): Wendover, Caspian.
10. **Sonido**: whooshes sincronizados a cámara, foley de papel/clics, cama ambient que respira: Vox, Johnny Harris.

## 3. Automatizable en MapLibre + Three (editor web)

**Sí, automatizable:**
- Relieve: terrain-RGB/DEM + hillshade multidireccional + AO precalculada en teselas (o shader SSAO en Three).
- Textura base cloudless (Sentinel-2 cloudless, Natural Earth III) con grading por LUT en shader.
- Agua: máscara de océano + batimetría GEBCO como gradiente; normal map animado (ruido) + especular según sol; espuma costera por distancia.
- Atmósfera/niebla por distancia, cielo y halo de globo (fog de MapLibre; shader de dispersión simple en Three).
- Cámara: curvas de easing, límites de velocidad (ya en ESPEC), DOF post (bokeh pass).
- Tipografía con halo, reglas de cursiva para agua, colocación anticolisión.
- Grano, viñeta, aberración leve, LUT por serie: postproceso en render de vídeo.
- Flechas/frentes animados con trazo procedural; sincronía de SFX a eventos de cámara (pistas de sonido generadas desde la línea de tiempo).

**No (o solo a medias):**
- Path tracing real tipo Aerialod/Cycles (en web solo aproximado; viable precalcular offline en servidor con Blender headless).
- Fotogrametría 3D de Google (licencia: Google Earth Studio/3D Tiles tienen términos de atribución y uso; revisar antes).
- Criterio editorial: qué mostrar, metáfora visual, ritmo del guion.
- Collage artesanal y rodaje físico (papel real, manos).
- Mezcla de sonido fina y música original.

## 4. Crítica honesta (humo / envejece mal)

- **Exageración vertical extrema** (x5–x10): espectacular, pero falsea; se nota y resta credibilidad geopolítica. Usar 1,5–3 y declararlo.
- **Glow neón/«cyber» en todo**: estética Bloomberg/2018 ya saturada; satura móvil y tapa datos.
- **Zooms globo→calle en cada vídeo** (efecto Google Earth): fue wow en 2015, hoy cliché; solo si aporta escala.
- **Papel/grano Johnny Harris copiado** sin rodaje real: se ve plantilla barata.
- **Imágenes IA de terreno/satélite**: rompen la fidelidad (regla 27-10) y el riesgo reputacional es alto; nunca como base cartográfica.
- **Fotogrametría 3D derretida** (edificios fundidos) en primer plano: delata la herramienta.
- **«Hiperreal» como objetivo absoluto**: en reels móviles de 1080x1920 gana la legibilidad; el realismo debe servir a la lectura, no competir con ella.
- **Agua «animada» demasiado rápida o reflejos fuertes**: a escala continental el mar real no se ve moverse; movimiento muy sutil o solo en costa/planos cercanos.

## Resumen (15 líneas)

1. El premium no es una herramienta: es luz rasante + textura real + atmósfera + cámara con intención.
2. El estándar YouTube geopolítico es After Effects + GeoLayers 3; Google Earth Studio para 3D fotogramétrico.
3. La cartografía artística (Reinhard, Huffman, Patterson) sale de Blender/BlenderGIS y Aerialod con DEM real.
4. Prensa (NYT, Reuters, WaPo) aporta precisión: satélite real anotado y terreno 3D sobrio.
5. BBC/NatGeo enseñan agua y atmósfera: batimetría, limbo, terminador, especular sutil.
6. Johnny Harris/Vox aportan lo táctil y el sonido foley; inimitable sin rodaje real.
7. Bloomberg/Kurzgesagt/Caspian enseñan coherencia de serie: paleta y LUT fijas.
8. Casi todo lo técnico es automatizable en MapLibre+Three: DEM, AO, LUT, agua con normal map, niebla, DOF, grano.
9. El path tracing puede precalcularse offline con Blender headless para planos héroe.
10. No automatizable: criterio editorial, collage físico, música y mezcla fina.
11. Fuentes base recomendadas: Natural Earth III, Sentinel-2 cloudless, GEBCO, Copernicus DEM.
12. Evitar: exageración vertical extrema, neón, zooms cliché, IA como terreno, 3D derretido.
13. El realismo debe subordinarse a la legibilidad móvil (ESPEC manda).
14. Enlaces son de canal/producto; los vídeos concretos deben verificarse antes de citarse.
15. Siguiente paso sugerido: prototipo de un plano héroe (agua+relieve+LUT) y comparación A/B contra Caspian.
