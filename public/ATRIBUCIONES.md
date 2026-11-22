# Atribuciones

Electric Eye solo usa material abierto. Aquí está lo que exige atribución, con su licencia. Si un vídeo usa estas
piezas, basta con copiar la línea «Texto para créditos» en la descripción.

## Fichas: siluetas y pictogramas (`src/iconos.ts`)

| Pieza | Origen | Autor | Licencia |
|---|---|---|---|
| `soldado`, `soldado-corto` (fusilero con fusil largo y corto) | Obra original de Electric Eye: esqueleto de cápsulas, rasterizado y vectorizado con potrace (solo como herramienta) | Electric Eye | CC0-1.0 |
| `marina` (icono `battleship`) | game-icons.net, vía `@iconify/json` 2.2.542 | Cathelineau | CC BY 3.0 |
| `espacio` (icono `satellite`) | game-icons.net, vía `@iconify/json` 2.2.542 | Lorc | CC BY 3.0 |
| `presupuesto` (icono `money-stack`) | game-icons.net, vía `@iconify/json` 2.2.542 | Delapouite | CC BY 3.0 |
| `votacion` (icono `vote`) | game-icons.net, vía `@iconify/json` 2.2.542 | Delapouite | CC BY 3.0 |
| `pozo` (icono `oil-rig`) | game-icons.net, vía `@iconify/json` 2.2.542 | Delapouite | CC BY 3.0 |
| `tridente` (icono `trident`) | game-icons.net, vía `@iconify/json` 2.2.542 | Lorc | CC BY 3.0 |
| `tanque-emblema` (icono `battle-tank`) | game-icons.net, vía `@iconify/json` 2.2.542 | Lorc | CC BY 3.0 |
| `opinion` (`people-group`), `protesta` (`bullhorn`), `infanteria-marina` (`person-military-rifle`), `mezquita` (`mosque`) | Font Awesome Free 6 (`fa6-solid`), vía `@iconify/json` 2.2.542 | Dave Gandy / Fonticons, Inc. | CC BY 4.0 |
| `capitolio` (icono `capitol`) | Temaki, vía `@iconify/json` 2.2.542 | Bryan Housel (rapideditor/temaki) | CC0-1.0 |
| `fuerza-aerea` (icono `f22-raptor-fighter-jet`) | Pinhead Map Icons, vía `@iconify/json` 2.2.542 | Quincy Morgan | CC0-1.0 |

Los pictogramas se usan tal cual (solo se escalan y se tiñen). Nunca se usan sellos ni escudos oficiales.

**Texto para créditos:** Pictogramas de game-icons.net (Cathelineau, Lorc, Delapouite; CC BY 3.0) y Font Awesome Free
(CC BY 4.0). Siluetas de soldado de Electric Eye (CC0).

## Letras (`public/fuentes`)

| Letra | Uso | Licencia |
|---|---|---|
| Oswald | Rótulos de las fichas de líder y de emblema | SIL OFL 1.1 (`OFL-Oswald.txt`) |
| Inter | Interfaz y créditos | SIL OFL 1.1 (`OFL-Inter.txt`) |
| Tinos negrita (latín, `Tinos-Bold.woff2`, de @fontsource/tinos 5.3.0) | Títulos de la leyenda de las capas temáticas | SIL OFL 1.1 (`OFL-Tinos.txt`) |
| Tinos redonda y cursiva (latín, `Tinos-Regular.woff2`, `Tinos-Italic.woff2`, de @fontsource/tinos 5.2.5) | Filas de la leyenda y línea de fuente del atlas | SIL OFL 1.1 (`OFL-Tinos.txt`) |

Juegos de letra de los rótulos de la pieza (`opciones.tipografia`), como glifos SDF en `public/fonts/` generados con
`scripts/generar-glifos.py` desde los TTF variables de Google Fonts (github.com/google/fonts, carpeta `ofl/`):

| Letra | Juego | Licencia |
|---|---|---|
| Source Serif 4 seminegrita y seminegrita cursiva (Frank Grießhammer, Adobe) | `editorial` | SIL OFL 1.1 (`OFL-SourceSerif4.txt`) |
| Inter seminegrita y seminegrita cursiva (Rasmus Andersson) | `moderna` | SIL OFL 1.1 (`OFL-Inter.txt`) |
| Space Grotesk seminegrita y media (Florian Karsten) | `tecnologia` | SIL OFL 1.1 (`OFL-SpaceGrotesk.txt`) |

## Retratos de líderes

Los retratos que trae `servidor/retratos.mjs` llevan su propio crédito (autor y licencia de Wikimedia Commons) en el
campo `lider.credito` de la ficha. Por defecto solo se aceptan dominio público, CC0 y CC BY; una ficha estarcida a
partir de una foto CC BY-SA hereda esa licencia.

## Capas temáticas (`public/data/tematicas`)

Las genera `node scripts/preparar-tematicas.mjs` (o `npm run tematicas`) a partir de los originales; el catálogo con la
fuente y la licencia de cada capa está en `public/data/tematicas/catalogo.json`.

| Capas | Fuente | Licencia |
|---|---|---|
| `rios`, `ciudades`, `areas-urbanas`, `puertos`, `aeropuertos`, `carreteras`, `ferrocarriles`, `regiones-fisicas` | [Natural Earth](https://github.com/nvkelso/natural-earth-vector) 10m (Tom Patterson, Nathaniel Vaughn Kelso y colaboradores) | Dominio público |
| `densidad`, `densidad-zonas` | GHS-POP R2023A, estimación 2025, 30″ — Schiavina M. et al., Comisión Europea, Joint Research Centre (JRC). Bucket `jrc-ghsl` del AWS Open Data Registry | CC BY 4.0 |
| `bosques`, `cultivos`, `manglares` | ESA WorldCover 10 m 2021 v200 (Zanaga D. et al., 2022, doi:10.5281/zenodo.7254221). Bucket `esa-worldcover` del AWS Open Data Registry | CC BY 4.0 |
| `temperatura`, `precipitacion` | NASA POWER (NASA Langley Research Center), climatología 2001-2020 sobre el reanálisis MERRA-2. Bucket `nasa-power` del AWS Open Data Registry | CC BY 4.0 |
| `rutas-maritimas` | [Global Shipping Lanes v1](https://github.com/newzealandpaul/Shipping-Lanes), Paul Benden, georreferenciado del mapa «Map of the World's Oceans» (CIA, 2012) | CC BY 4.0 (la licencia del repositorio excluye expresamente a Statista) |
| `cables-submarinos` | **OpenStreetMap** (© colaboradores de OpenStreetMap): cables submarinos con nombre (`communication=line`, trazados que van por el mar), leídos de las teselas vectoriales de [Open Infrastructure Map](https://openinframap.org) con `scripts/rutas-infra/bajar-cables-osm.py`. Cobertura parcial: sin propietarios ni año | **ODbL 1.0** ([copyright](https://www.openstreetmap.org/copyright); uso comercial permitido con crédito; las obras derivadas, bajo la misma licencia). Datos de Open Infrastructure Map: [openinframap.org/copyright](https://openinframap.org/copyright) |
| `gasoductos`, `oleoductos` | **Global Energy Monitor**, trackers GGIT y GOIT, repositorio [GlobalEnergyMonitor/goit-ggit-pipeline-routes](https://github.com/GlobalEnergyMonitor/goit-ggit-pipeline-routes) (commit `7485167`, `data/individual-routes`). Solo la geometría; el nombre sale únicamente de las propiedades que el propio trazado lleva (GEM u OpenStreetMap, © colaboradores de OpenStreetMap, ODbL). No trae estado ni capacidad: las tablas del tracker (PipelineName, Status, Capacity) se descargan con un formulario de GEM y no se incluyen | CC BY 4.0: «All Global Energy Monitor tracker data are freely available under a Creative Commons Attribution 4.0 International Public License unless otherwise noted» ([globalenergymonitor.org](https://globalenergymonitor.org/projects/global-gas-infrastructure-tracker/)); el repositorio de rutas no incluye archivo de licencia propio |
| `bases-militares` | **Wikidata** (consulta SPARQL de instalaciones militares con coordenadas, país P17, operador P137 y tipo P31; `scripts/bases-militares/preparar.mjs`). Cada base lleva el QID y el enlace a su ficha, que cita sus fuentes | CC0 |
| `estrechos` | Posiciones aproximadas sobre Natural Earth. Cifras de ancho/largo solo donde las publica una fuente de dominio público, citada en cada fila (propiedad `fuente_cifra`): **U.S. Energy Information Administration** ([Ormuz 21 millas y Bab el-Mandeb 18 millas](https://www.eia.gov/todayinenergy/detail.php?id=32352), [Malaca 1,7 millas](https://www.eia.gov/todayinenergy/detail.php?id=32452), [estrechos turcos, media milla](https://www.eia.gov/todayinenergy/detail.php?id=32552), [Panamá 50 millas](https://www.eia.gov/international/content/analysis/special_topics/World_Oil_Transit_Chokepoints/)) y **CIA World Factbook** (Reino Unido–Francia, 35 km). Suez, Taiwán y Gibraltar no llevan cifra | Dominio público (EIA, CIA, Natural Earth); selección e «importancia» editoriales, CC0 |

Las capas raster se han agregado y redibujado (rejillas de 0,1°-0,5°, isolíneas suavizadas): son obras derivadas, no los
datos originales.

**Texto para créditos:** Datos: Natural Earth; GHS-POP R2023A © European Union, JRC (CC BY 4.0); © ESA WorldCover
project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium (CC BY 4.0); NASA POWER Project (CC BY 4.0); Shipping
lanes: Paul Benden (CC BY 4.0); Cables submarinos: © colaboradores de OpenStreetMap (ODbL); Oleoductos y gasoductos: Global Energy Monitor (CC BY 4.0); Bases militares: Wikidata (CC0).

## Fronteras por época y frentes con datos (`public/data/historico/`, `src/epocas.ts`)

| Datos | Autor / origen | Licencia | Uso |
|---|---|---|---|
| `mundo_1914`, `1920`, `1938`, `1945`, `1956`, `1960`, `1994` | **historical-basemaps**, Aourednik, A. — github.com/aourednik/historical-basemaps (commit `da7a4b7`, 2026-09-15) | **GPL-3.0** (`LICENCIA-historical-basemaps-GPL-3.0.txt`) | Fronteras de época. Escala mundial: bordes aproximados. Procesadas con `scripts/preparar-historico.py` (recortadas a la tierra de Natural Earth 50m, nombres en español, fronteras solo en tierra). 1956 = 1960 con Vietnam partido por la línea de demarcación de 1954 (trazado propio, aproximado ±3 km). 1945 añade la RSS de Ucrania (geometría de Natural Earth sin Crimea, aproximada). |
| `mundo_-3000` … `mundo_-1` (a. C., en negativo) y `mundo_100` … `mundo_1900` (39 años) | **historical-basemaps**, Aourednik, A. (mismo commit `da7a4b7`) | **GPL-3.0** | Fronteras de 3000 a. C. a 1900. Muy aproximadas en la Antigüedad (muchas son áreas culturales, no estados; la fuente avisa «work in progress»). Procesadas con `scripts/preparar-historico.py --antiguos` (nombres en español: `scripts/epocas_antiguas.py`). Los rótulos de región (Hispania, Galia, Britania…; Al-Ándalus) son trabajo propio: centro aproximado de la región (±200 km), sin frontera. Línea de fuente: «Fronteras aproximadas: historical-basemaps (GPL-3.0)». Comparativa de fuentes: `docs/epocas/FUENTES.md`. |
| `mundo_2000`, `2008`, `2011`, `2014`, `2026` | **Natural Earth** Admin 0 (naturalearthdata.com, vía `public/data/paises.geojson`) y, para la ocupación de Ucrania en 2026, la serie libre oficial (Ministerio de Desarrollo de Ucrania, lista Perelik, y OCHA; `ocupado-oficial.geojson`, 16-07-2026) | **Dominio público** (Natural Earth); **CC BY-IGO** (OCHA) | Instantáneas posteriores a 1994 (historical-basemaps acaba ahí para el editor). Construidas con `scripts/preparar-epocas-recientes.py` deshaciendo los cambios reales: Timor Oriental (ONU hasta 2002), R. F. de Yugoslavia hasta 2006 (Serbia + Montenegro + Kosovo), Kosovo 2008 (reconocimiento parcial, rayado), Sudán del Sur 2011, Crimea 2014 y territorios ocupados de Ucrania 2026 como entidades propias «ocupadas» (rayadas), no como Rusia. Sin línea del Donbás 2014-2022 (no hay datos libres fiables). Nombres en español y en inglés. |
| `ucrania-dejure`, `ucrania-1945`, `vietnam-1956` | Natural Earth 10m (dominio público) + trabajo propio | Dominio público / ver notas en cada archivo | Ucrania con Crimea (fronteras reconocidas internacionalmente); anexiones de 1939–1945 y Vietnam de 1956 (aproximados). |
| `bloques.json`, `bases-y-cadenas.geojson` | Recopilación propia de conocimiento general | — | Listas sin fuente oficial descargada: lo dudoso lleva `incierto`. Verificar antes de publicar. |
| `ocupado-serie`, `frente-2026-10-17` | **DeepStateMap** (deepstatemap.live), vía github.com/cyterat/deepstate-map-data (archivos `deepstatemap_data_20240708`, `20250102`, `20260101` y `20261017`.geojson); procesado con `scripts/frente-ucrania/preparar.py` | Repositorio **GPL-3.0** (`LICENCIA-deepstate-map-data-GPL-3.0.txt`). **Excepción a la regla de fuentes libres: uso decidido por el usuario el 17-10-2026; términos: [deepstatemap.live/license-en.html](https://deepstatemap.live/license-en.html)** (el material visual con referencia textual al sitio puede usarse, también con fin comercial; la API no puede redistribuirse sin permiso). Búsqueda de una fuente libre equivalente: `docs/FUENTES-FRENTE-UCRANIA.md` | Territorio ocupado en Ucrania (2024-07-08, 2025-01-02, 2026-01-01, 2026-10-17; áreas aproximadas en las propiedades) y línea de frente del 17-10-2026. |
| `ocupado-oficial`, `frente-oficial-2026-07-16` | **Perelik oficial de territorios ocupados** del Ministerio de Desarrollo de Comunidades y Territorios de Ucrania ([orden n.º 376 de 28-02-2025](https://zakon.rada.gov.ua/laws/show/z0380-25), redacción de la n.º 987 de 26-05-2026 y cambios hasta la n.º 1389 de 16-07-2026) + **gazetteer administrativo de OCHA / Kartographia** ([cod-gz-ukr](https://data.humdata.org/dataset/cod-gz-ukr), punto de cada localidad con su código KATOTTG) | Perelik: documento oficial, no objeto de derecho de autor (art. 10 de la Ley de Ucrania sobre derecho de autor). Gazetteer: **CC BY-IGO** (adaptado: celdas de Voronoi por localidad, unión por fecha, recorte a Ucrania y alisado de ~1 km; `scripts/frente-ucrania/preparar-oficial.py`) | Fuente libre de contraste: territorio ocupado en 2024-07-08, 2025-01-02, 2026-01-01 y 2026-07-16 (IoU 0,95–0,97 frente a `ocupado-serie`; la línea se desvía hasta 15–25 km en algunos tramos) y línea del 16-07-2026. Detalle de la búsqueda: `docs/FUENTES-FRENTE-UCRANIA.md`. |

**Qué implica la GPL-3.0 de historical-basemaps** (y de cyterat/deepstate-map-data). Los archivos `mundo_*.geojson` son
una obra derivada de los datos (recortados, traducidos, con vecinos y culturas marcadas por
`scripts/epocas/limpiar_epocas.py`): quien los redistribuya (este repositorio, un instalador de Electric Eye o una copia de
`public/data/historico`) los entrega bajo GPL-3.0, con el texto de la licencia (`LICENCIA-historical-basemaps-GPL-3.0.txt`),
el aviso de la fuente y acceso a los datos y a los scripts que los preparan (`scripts/preparar-historico.py`,
`scripts/epocas_antiguas.py`, `scripts/epocas/`). Los vídeos, fotogramas y hojas que genera Electric Eye son una salida del
programa (la GPL no cubre la salida, salvo que contenga el propio código o datos de forma redistribuible): no quedan bajo
GPL-3.0 y pueden publicarse con cualquier fin, también comercial; basta con la línea de fuente, que el editor añade sola. El
resto de Electric Eye no pasa a GPL por leer esos archivos en tiempo de ejecución (son datos separados en su propia
carpeta). Esto es una lectura de la licencia, no asesoramiento jurídico.

Línea de fuente del vídeo (se añade sola cuando se usan): «Fronteras: historical-basemaps (GPL-3.0)» y «Frente: DeepStateMap (17-10-2026)» (uso decidido por el usuario el 17-10-2026; términos: deepstatemap.live/license-en.html) o, con la serie libre, «Frente: Min. Desarrollo de Ucrania (Perelik) y OCHA CC BY-IGO (16-07-2026)». Atribución completa recomendada para la descripción del vídeo: *Fronteras históricas: A. Ourednik, historical-basemaps (GPL-3.0). Territorio ocupado y línea de frente: DeepStateMap (deepstatemap.live), 17-10-2026. Datos: cyterat/deepstate-map-data (GPL-3.0).*

## Estilos de imagen fija (Hipsométrico clásico, Tierra real, Noche dramática, Coberturas del suelo, Grabado, Hiperreal)

Teselas propias calculadas una vez (`relieve/<estilo>/`, `scripts/generar-teselas-estilos.py`, `scripts/generar-coberturas.py`,
`scripts/generar-grabado.py`). Licencias comprobadas en la página oficial de cada fuente el **19-10-2026**.

| Estilo | Fuente | Licencia (página oficial) |
|---|---|---|
| `hipsometrico` | Natural Earth II «Cross-blended Hypsometric Tints with Shaded Relief, Ocean Bottom and Drainages» 1:10m (Tom Patterson) | Dominio público — https://www.naturalearthdata.com/about/terms-of-use/ |
| `tierra` | NASA Blue Marble: Next Generation (2004), capa `BlueMarble_NextGeneration` de NASA GIBS | Sin copyright; datos de misión NASA bajo CC0, se cita a la NASA — https://www.earthdata.nasa.gov/engage/open-data-services-software-policies/data-use-guidance |
| `noche-dramatica` | NASA Black Marble 2016 (VIIRS), capa `VIIRS_Black_Marble` de NASA GIBS | Igual que la anterior (CC0, cita a la NASA) — misma página |
| `coberturas` | ESA WorldCover 10 m 2021 v200 (Zanaga D. et al., 2022, doi:10.5281/zenodo.7254221), bucket `esa-worldcover` de AWS | CC BY 4.0 — https://esa-worldcover.org/en/data-access. Crédito: © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium |
| `grabado` | Elevación AWS Terrain Tiles (Mapzen/Joerd: SRTM, GMTED, ETOPO1… ver la sección del relieve) y costas de Natural Earth | Las del relieve fijo (libres) y dominio público |
| `hiperreal` | Imagen: la de `tierra` (NASA Blue Marble NG). Mar: **GEBCO_2025 Grid** (GEBCO Compilation Group, 2025; catálogo https://catalogue.ceda.ac.uk/uuid/05fba4c5b8fe4daea8ff751026daf438), rejilla de 15″ teselada en `datos-grandes/gebco` con `scripts/preparar-gebco.py` (fuera de git). Sin GEBCO local (17-11): **NOAA NCEI ETOPO 2022** (DEM Global Mosaic, ImageServer `gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic`; 15″, incorpora GEBCO en el mar), dominio público (datos del Gobierno de EE. UU.), cacheada en `datos-grandes/gebco-noaa`; las Terrarium de AWS solo como último recurso (`servidor/gebco-teselas.mjs`). Agua viva: shader propio (`src/agua-viva.ts`), técnica de three.js Water2/`webgl_water_flowmap` (MIT) reimplementada, normal maps procedurales propios | GEBCO: dominio público («public domain and may be used free of charge»; la copia de CEDA cita además la Open Government Licence v3, también libre con atribución), atribución sugerida «GEBCO_2025 Grid», no apto para navegación — https://www.gebco.net/data-products/gridded-bathymetry/terms-of-use (comprobado el 9-11-2026). Blue Marble: CC0 (cita a la NASA) |

## Plano de detalle y texturas de primer plano (src/plano-detalle.ts)

Cielo, mar de nubes, cúmulos, suelo, mar, acabado PBR de las piezas (líneas de panel, remaches, rugosidad, suciedad),
holograma, rayos X y HUD IR: todo procedural, código propio de Electric Eye (sin texturas ni modelos externos). El
reflejo de estudio es `RoomEnvironment` de Three.js (licencia MIT). Los interiores de los rayos X son esquemáticos
(disposición típica por familia sobre la caja real de la pieza), no planos de fabricante.

## Ferrocarriles 1800–2000 (capas temáticas)

- Gran Bretaña 1851: Satchell, Wrigley, Shaw-Taylor, You y Martí-Henneberg, «1851 England, Wales and Scotland Rail Lines», UK Data Service ReShare 852991 (CC BY 4.0).
- Estados Unidos 1826–1911: Jeremy Atack, «Historical GIS database of U.S. Railroads» (Vanderbilt), citado como pide el autor.
- Galitzia y Silesia austriaca 1847–1914: D. Kaim, J. Taczanowski, M. Szwagrzyk y K. Ostafin, Mendeley Data, DOI 10.17632/h2gzf2pggm.3 (CC BY 4.0); reproyectado a WGS84 y renombrado al español.
- Canadá 1836–1990: Cartography Office, Dept. of Geography, University of Toronto, «Historical Canadian Railroads», Borealis, DOI 10.5683/SP2/UCCFVQ — **CC BY-NC-SA 4.0, licencia NO COMERCIAL** (uso aprobado por el usuario el 31-10-2026): no usar en vídeos comerciales sin permiso de la U. de Toronto; lo derivado se comparte con la misma licencia. Reproyectado a WGS84 y simplificado. / Canada 1836–1990: same source, **CC BY-NC-SA 4.0, non-commercial licence**.
- Alta velocidad 1964–2000: trazado © colaboradores de OpenStreetMap (ODbL 1.0); fechas oficiales en docs/ferrocarriles/FUENTES.md §6.
- Líneas «abiertas» de Japón, Alemania, Francia, Italia y España: trazado © colaboradores de OpenStreetMap (ODbL 1.0); fecha de apertura de Wikidata (CC0).
- Líneas «abiertas» de Rusia, India, Argentina, Brasil, Chile y Sudáfrica (ferro-abierta-mundo): trazado © colaboradores de OpenStreetMap (ODbL 1.0); fecha de Wikidata (CC0); años de los tramos del Transiberiano de Wikipedia en ruso, «Транссибирская магистраль», tabla «Хронология строительства» (CC BY-SA 4.0); docs/ferrocarriles/FUENTES.md §11 ter.
- Tanda «huecos» (ferro-abierta-mundo, -francia, -japon, -alta-velocidad; docs/ferrocarriles/FUENTES.md §11 quater): Reino Unido, China, Australia, Turquía, Irán, Tailandia, Birmania, Vietnam, Indonesia, México, Tsárskoye Seló, F. C. Oeste, Valparaíso–Santiago, Mendoza–Eugenio Bustos, Seikan, Saint-Étienne–Lyon y LGV Sud-Est: trazado © colaboradores de OpenStreetMap (ODbL 1.0); fechas de Wikidata (CC0), del Inventaire général du patrimoine culturel (Región Auvergne-Rhône-Alpes) y de Fern-Express 2/2015. / "Gaps" batch: route © OpenStreetMap contributors (ODbL 1.0); dates from Wikidata (CC0), the Auvergne-Rhône-Alpes heritage inventory and Fern-Express 2/2015.

## Estaciones espaciales (`public/modelos/iss.glb`, `src/estaciones-espaciales.ts`)

- Estación Espacial Internacional: modelo «International Space Station (ISS) (D) (IGOAL)» de NASA 3D Resources (Integrated Graphics, Operations and Analysis Laboratory, NASA JSC), https://github.com/nasa/NASA-3D-Resources (commit 11ebb4e). «Libres y sin copyright» según el README del repositorio (ficha del repositorio: NASA Open Source Agreement 1.3); se usa según las normas de medios de NASA (https://www.nasa.gov/nasa-brand-center/images-and-media): se cita «NASA», no implica respaldo de NASA y no lleva su logotipo. Convertido (pulgadas → metros sin el espejo del original, paneles a beta 0, malla simplificada, texturas WebP) con `scripts/estaciones/convertir-iss.mjs`. Foto de comparación: NASA iss072e316172 (23-10-2024, tripulación Crew-8), dominio público. / International Space Station: NASA 3D Resources model "International Space Station (ISS) (D) (IGOAL)" (NASA JSC IGOAL), "free and without copyright"; used under the NASA media guidelines, credited to NASA, no endorsement implied. Comparison photo: NASA iss072e316172, public domain.
## Viaje al espacio (`public/espacio/`, `docs/ESPACIO.md`)

| Pieza | Origen | Autor | Licencia |
|---|---|---|---|
| `tierra-color-8192.webp` | NASA Blue Marble: Next Generation (2004), capa `BlueMarble_NextGeneration` de NASA GIBS (WMS EPSG:4326) | NASA Earth Observatory / GSFC | NASA, sin copyright en EE. UU. (atribución) |
| `tierra-aux-4096.webp` (R) | Nubes de un día real (20-10-2026): VIIRS Corrected Reflectance True Color de Suomi NPP y NOAA-20, NASA GIBS | NASA EOSDIS / LANCE | Ídem (datos EOSDIS sin restricciones, cita a la NASA) |
| `tierra-aux-4096.webp` (G) | Máscara de agua MODIS (`MODIS_Terra_L3_Land_Water_Mask`, NASA GIBS), corregida con el Blue Marble en los hielos | NASA | Ídem |
| `tierra-aux-4096.webp` (B) | Luces nocturnas NASA Black Marble 2016 (`VIIRS_Black_Marble`, NASA GIBS) | NASA Earth Observatory / Suomi NPP VIIRS | Ídem |
| `tierra-relieve-4096.webp` | Relieve (normal ×18) de AWS Terrain Tiles, Terrarium z4 (SRTM, GMTED2010, ETOPO1) | Mapzen / Joerd (ver la sección del relieve) | Las del relieve fijo (libres, con atribución) |
| `luna-lroc-2048.jpg` | CGI Moon Kit, SVS 4720 (LRO LROC WAC) | NASA / GSFC / Arizona State University | NASA, sin copyright en EE. UU. (atribución) |
| `marte-nasa-1440.jpg` | NASA 3D Resources, «Images and Textures/Mars» | NASA | NASA, sin copyright en EE. UU. (atribución) |
| `estrellas-bsc5.json` | Yale Bright Star Catalogue 5.ª ed. rev. (Hoffleit y Warren 1991), NASA HEASARC | Yale University Observatory | Dominio público |

Texto para créditos: «Texturas: NASA (Blue Marble NG, Black Marble, VIIRS, MODIS vía GIBS; LRO; NASA 3D Resources). Relieve: SRTM/GMTED/ETOPO1 (AWS Terrain Tiles). Estrellas: Yale Bright Star Catalogue (NASA HEASARC). Efemérides: astronomy-engine (MIT). Satélites: TLE de CelesTrak (celestrak.org), Dr. T.S. Kelso; SGP4 (satellite.js, MIT).»

## Cables submarinos (`public/datos/cables-submarinos/`, capas `cables-tg` y `cables-tg-amarres`)

- Cables submarinos y puntos de amarre: © TeleGeography — submarinecablemap.com (Submarine Cable Map, https://www.submarinecablemap.com/), CC BY-NC-SA 3.0, uso aprobado por el usuario el 08-11-2026 (solo uso NO comercial; las adaptaciones, bajo la misma licencia). Ver `public/datos/cables-submarinos/README.md` y `docs/CABLES-SUBMARINOS.md`. / Submarine cables and landing points: © TeleGeography — submarinecablemap.com, CC BY-NC-SA 3.0, use approved by the user on 08-11-2026 (non-commercial use only; adaptations under the same licence).
