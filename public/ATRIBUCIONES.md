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

Las capas raster se han agregado y redibujado (rejillas de 0,1°-0,5°, isolíneas suavizadas): son obras derivadas, no los
datos originales.

**Texto para créditos:** Datos: Natural Earth; GHS-POP R2023A © European Union, JRC (CC BY 4.0); © ESA WorldCover
project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium (CC BY 4.0); NASA POWER Project (CC BY 4.0); Shipping
lanes: Paul Benden (CC BY 4.0).
