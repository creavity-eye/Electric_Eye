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

## Fronteras por época (`public/data/historico/`, `src/epocas.ts`)

| Datos | Autor / origen | Licencia | Uso |
|---|---|---|---|
| `mundo_1914`, `1920`, `1938`, `1945`, `1956`, `1960`, `1994` | **historical-basemaps**, Aourednik, A. — github.com/aourednik/historical-basemaps (commit `da7a4b7`, 2026-09-15) | **GPL-3.0** (`LICENCIA-historical-basemaps-GPL-3.0.txt`) | Fronteras de época. Escala mundial: bordes aproximados. Procesadas con `scripts/preparar-historico.py` (recortadas a la tierra de Natural Earth 50m, nombres en español, fronteras solo en tierra). 1956 = 1960 con Vietnam partido por la línea de demarcación de 1954 (trazado propio, aproximado ±3 km). 1945 añade la RSS de Ucrania (geometría de Natural Earth sin Crimea, aproximada). |
| `ucrania-dejure`, `ucrania-1945`, `vietnam-1956` | Natural Earth 10m (dominio público) + trabajo propio | Dominio público / ver notas en cada archivo | Ucrania con Crimea (fronteras reconocidas internacionalmente); anexiones de 1939–1945 y Vietnam de 1956 (aproximados). |
| `bloques.json`, `bases-y-cadenas.geojson` | Recopilación propia de conocimiento general | — | Listas sin fuente oficial descargada: lo dudoso lleva `incierto`. Verificar antes de publicar. |

Línea de fuente del vídeo (se añade sola cuando se usan): «Fronteras: historical-basemaps (GPL-3.0)». Atribución completa recomendada para la descripción del vídeo: *Fronteras históricas: A. Ourednik, historical-basemaps (GPL-3.0).*
