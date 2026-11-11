# Créditos y licencias de terceros

El código de Electric Eye es MIT (ver `LICENSE`). Lo que viene de fuera conserva su licencia:

| Qué | Fuente | Licencia | Dónde |
|---|---|---|---|
| Países, fronteras, ciudades, ríos, lagos, mares, batimetría | [Natural Earth](https://www.naturalearthdata.com) | Dominio público | `public/data/` |
| Relieve fijo y terreno 3D | Terrarium (Mapzen / Joerd) en [AWS Open Data](https://registry.opendata.aws/terrain-tiles/) | Abierta, con atribución | `public/relieve/` (generado con `scripts/generar-relieve.py`) |
| Luz del relieve de todos los estilos (sombreado, sombras proyectadas del sol, oclusión del cielo) desde z10 | Copernicus GLO-30 DEM (30 m), COG público en [AWS Open Data](https://registry.opendata.aws/copernicus-dem/): «produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved» | [Licencia Copernicus DEM](https://spacedata.copernicus.eu/documents/20123/121286/CSCDA_ESA_Mission-specific+Annex_31_Oct_22.pdf): uso libre, con esa atribución | caché local (`datos-grandes/copernicus/`, `datos-grandes/luz-relieve/`), calculado por `servidor/relieve-luz.mjs` |
| Luz del relieve por debajo de z10 y donde falte Copernicus | Terrarium (Mapzen / Joerd: SRTM, GMTED2010, ETOPO1) en [AWS Open Data](https://registry.opendata.aws/terrain-tiles/) | Abierta, con atribución | caché local (`datos-grandes/terrarium/`) |
| Luces nocturnas (estilo Tierra de noche, en línea) | NASA Black Marble 2016 (VIIRS) vía [NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/) | Datos de la NASA, uso libre con atribución |
| Satélite (opcional, en línea) | Sentinel-2 cloudless 2016 de [EOX](https://s2maps.eu) | CC BY 4.0 | servido desde EOX |
| Cobertura del suelo (texturas por clase, todos los estilos) | [ESA WorldCover 10 m v200 (2021)](https://esa-worldcover.org) · © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium | CC BY 4.0 | bajo demanda, caché en $EE_DATOS_GRANDES/worldcover |
| Grano de suelo de los estilos foto (z ≥ 13) | Texturas aéreas de [Poly Haven](https://polyhaven.com): aerial_grass_rock, aerial_ground_rock, dirt_aerial_02, aerial_asphalt_01, aerial_sand, aerial_rocks_02, aerial_mud_1 | CC0 | servidor/datos/texturas-suelo |
| Costa fina de los sitios de lanzamiento (máscara de océano a ~11 m alrededor de las plataformas reales y los sitios de ejemplo) | © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (polígonos de agua de [osmdata](https://osmdata.openstreetmap.de), capa `water`/`ocean` de las teselas z14 de [OpenFreeMap](https://openfreemap.org), esquema OpenMapTiles) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/): base de datos derivada, se comparte con la misma licencia y con atribución | `public/data/costa-sitios.json` (generado con `scripts/sitios-tierra/recortar-costa.mjs`) |
| Pendiente de los sitios hipotéticos de lanzamiento (terreno llano ≤ 3°) | Terrarium z12 (Mapzen / Joerd: SRTM, GMTED2010, ETOPO1…) en [AWS Open Data](https://registry.opendata.aws/terrain-tiles/) | Abierta, con atribución | caché local (`datos-grandes/terrarium-sitios/`); fixture de prueba en `scripts/sitios-tierra/fixtures/terrarium/` |
| Calles (opcional, en línea) | [OpenFreeMap](https://openfreemap.org) con datos de OpenStreetMap | ODbL | servido desde OpenFreeMap |
| Tipografías Oswald e Inter | Google Fonts | SIL Open Font License | `public/fuentes/` |
| Tipografías de rótulos (Noto Sans, Cinzel, EB Garamond, Tinos, Source Serif 4, Inter, Space Grotesk) | Google Fonts | SIL Open Font License | `public/fonts/` |
| Tinos Bold y Bold Italic (la Times de los rótulos del atlas) | [Tinos](https://github.com/googlefonts/tinos) vía npm `@fontsource/tinos` 5.3.0 | SIL Open Font License (`public/fonts/OFL-Tinos.txt`) | `public/fonts/` (glifos de `scripts/generar-glifos.py`) |
| Tierra del viaje al espacio (Blue Marble NG, Black Marble 2016, nubes VIIRS del 20-10-2026, máscara de agua MODIS) | [NASA GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software-policies/data-use-guidance) | NASA, sin copyright en EE. UU.; atribución según las directrices de medios de la NASA | `public/espacio/tierra-color-8192.webp`, `tierra-aux-4096.webp` |
| Relieve de la Tierra del viaje al espacio | AWS Terrain Tiles (SRTM, GMTED2010, ETOPO1) | Libre con atribución | `public/espacio/tierra-relieve-4096.webp` |
| Luna (LRO LROC WAC, CGI Moon Kit) | NASA SVS [4720](https://svs.gsfc.nasa.gov/4720) | NASA, ídem | `public/espacio/luna-lroc-2048.jpg` |
| Marte | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) | NASA, ídem | `public/espacio/marte-nasa-1440.jpg` |
| Estrellas (9096, hasta mag. ~6,5) | Yale Bright Star Catalogue 5.ª ed. rev., copia [NASA HEASARC](https://heasarc.gsfc.nasa.gov/W3Browse/star-catalog/bsc5p.html) | Dominio público | `public/espacio/estrellas-bsc5.json` |
| Efemérides (Sol, Luna, Marte, rotaciones IAU) | [astronomy-engine](https://github.com/cosinekitty/astronomy) 2.1.19 | MIT | dependencia npm (ver `docs/ESPACIO.md`) |
| Motor de mapas | [MapLibre GL JS](https://maplibre.org) 6 | BSD-3-Clause | dependencia npm |
| Motor 3D | [Three.js](https://threejs.org) | MIT | dependencia npm |
| Codificación de vídeo | [Mediabunny](https://mediabunny.dev) | MPL-2.0 | dependencia npm |
| Conector con Claude | [Model Context Protocol SDK](https://github.com/modelcontextprotocol/typescript-sdk) | MIT | dependencia npm |
| Render en segundo plano | [Playwright](https://playwright.dev) (playwright-core) | Apache-2.0 | dependencia npm |

Los modelos 3D (tanque, buques, aviones, drones, misil, fichas y peanas) y las siluetas de `src/iconos.ts` están
hechos para este proyecto con geometría propia; no vienen de bancos de modelos.

Natural Earth dibuja una versión de las fronteras en disputa (Crimea, Cachemira, Sáhara Occidental…). Si la frontera es
el tema de la pieza, avísalo en pantalla.

> Comprueba las licencias en las páginas oficiales antes de un uso comercial: pueden haber cambiado desde que se
> escribió este documento.

## Modelos 3D más detallados (opcionales)

Las piezas de serie están hechas para el proyecto con las proporciones de las clases reales. Para más detalle se
pueden añadir modelos `.glb` en `public/modelos/` (ver el README). Se buscaron modelos libres en octubre de 2026
y casi no existen con licencia abierta. Lo encontrado, por si sirve:

| Modelo | Fuente | Licencia |
|---|---|---|
| Conjunto de aviones, helicópteros, buques y carros (baja poligonización) | [captainys/YSFLIGHT](https://github.com/captainys/YSFLIGHT) (formato propio, requiere conversión) | BSD-3-Clause |
| Submarino clase Ohio (GLB) | Repositorio Submarine-Simulation-System; autor original "yakudami" en Sketchfab | CC BY 4.0 (con atribución) |
| Global Hawk y cohetes (GLB) | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) | Uso libre de la NASA |

Para un acabado fotorrealista lo habitual son los bancos de pago (TurboSquid, CGTrader, Fab). Comprueba que la licencia
permita usarlos en vídeo publicado.
