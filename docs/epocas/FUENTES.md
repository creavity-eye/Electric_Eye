# Fronteras históricas: fuentes abiertas (investigación del 20-10-2026)

Regla de fuentes libres (docs/noche/tareas/fuentes-libres.md): solo dominio público, CC0, CC BY, CC BY-SA, ODbL o GPL/MIT.
Nada NC, ND, de pago ni sin licencia publicada. Lo «sin confirmar» se dice; no se supone.

| Fuente | Qué es | Años (desde) | Zonas | Precisión | Formato | Licencia (URL) | ¿Se usa? |
|---|---|---|---|---|---|---|---|
| **historical-basemaps** (A. Ourednik) — github.com/aourednik/historical-basemaps | Polígonos de estados y áreas culturales del mundo entero | **123 000 a. C.**; con estados desde 3000 a. C. Instantáneas: 3000, 2000, 1500, 1000, 700, 500, 400, 323, 300, 200, 100, 1 a. C.; 100–1400 cada siglo, 1279, 1492, 1500, 1530, 1600, 1650, 1700, 1715, 1783, 1800, 1815, 1878, 1880, 1900, 1914, 1920, 1930, 1938, 1945, 1960, 1994, 2000, 2010 (comprobado en el repositorio, commit `da7a4b7`, 15-09-2026) | Mundo | Escala mundial/continental. Campo `BORDERPRECISION` 1 (aproximada) – 3 (derecho internacional). El README avisa: «work in progress: verify the maps… before using in academic work» | GeoJSON (un archivo por año) | **GPL-3.0** — github.com/aourednik/historical-basemaps/blob/master/LICENSE (texto copiado en `public/data/historico/LICENCIA-historical-basemaps-GPL-3.0.txt`) | **Sí** (única fuente de polígonos de época del editor) |
| **AWMC geodata** (Ancient World Mapping Center, UNC) — github.com/AWMC/geodata | Datos físicos y culturales del mundo antiguo (costas antiguas, ríos, calzadas, acueductos, nombres de regiones) derivados del Barrington Atlas | Antigüedad grecorromana (no por años) | Mediterráneo y Oriente Próximo | Escala del Barrington Atlas (1:500 000–1:1 000 000) | GeoJSON y shapefile | **ODbL-1.0** (indicado en el repositorio) | No por ahora: no trae fronteras de estados por año (sí servirá para calzadas romanas y costa antigua) |
| **Pleiades** — pleiades.stoa.org | Nomenclátor de lugares antiguos (puntos y algunas áreas) | Antigüedad (con periodos por lugar) | Mundo antiguo, sobre todo el Mediterráneo | Puntos | JSON, CSV, KML | **CC BY 3.0** (indicado en sus páginas y en el archivo de la NYU; un catálogo, EpiHub, dice «CC BY 3.0 US») | No: son lugares, no fronteras. Útil para ciudades antiguas (Cartago, Bizancio…) en una tarea futura |
| **DARMC** (Harvard) — darmc.harvard.edu | Atlas digital del mundo romano y medieval | Romano–medieval | Europa y Mediterráneo | Variable | Shapefile, KMZ | Los puntos de DARMC que publica Pleiades van con CC BY 3.0; **no he podido confirmar la licencia de sus capas de fronteras** (no hay declaración en lo encontrado) | No (licencia sin confirmar) |
| **CShapes 2.0** (ETH Zúrich / ICR) — icr.ethz.ch/data/cshapes | Fronteras de estados soberanos con fecha exacta de cada cambio | **1886**–2019 | Mundo | Alta (fechas exactas por cambio) | Shapefile/GeoJSON, paquete R | El paquete R de CRAN es **GPL-2 \| GPL-3**; **la licencia de los datos en sí no la he podido confirmar** (la web de ETH no respondió desde aquí) | No: no llega antes de 1886 y la licencia de los datos está sin confirmar |
| **Euratlas** (Nüssli) — euratlas.net | Mapas de Europa por siglo, 1 d. C. – 2000 | 1 d. C. | Europa | Buena | Shapefile (venta) | **Propietaria**: uso docente/investigación, sin uso comercial, sin terceros (licencias en euratlas.net/shop/licences) | **No** (no libre) |
| **GeaCron** — geacron.com | Atlas histórico interactivo | ~3000 a. C. | Mundo | Buena | Web (sin descarga abierta) | **No he encontrado términos de uso ni licencia publicada** | **No** (sin licencia publicada) |
| **Natural Earth** — naturalearthdata.com | Fronteras actuales y costas | Solo actuales | Mundo | 1:10m–1:110m | Shapefile/GeoJSON | **Dominio público** | Sí, ya en uso: costa a la que se recortan las épocas |
| **Wikidata** | Fechas de inicio/fin de estados, capitales, a veces coordenadas | Todas | Mundo | Sin polígonos | JSON/SPARQL | **CC0** | No por ahora (sin geometrías); útil para comprobar fechas |

## Recomendación

1. **historical-basemaps (GPL-3.0)** es la única fuente libre con polígonos de fronteras por año desde la Antigüedad; ya era la
   de 1914–1994. Se usa de 3000 a. C. a 1994 (46 instantáneas). Las de 123 000–4000 a. C. no se usan: no hay estados.
2. Toda pieza con época dice en la línea de fuente «**Fronteras aproximadas**: historical-basemaps (GPL-3.0)» (lo añade y lo
   corrige solo `conCreditosEpocas`, también en proyectos antiguos). En la Antigüedad muchas «fronteras» son áreas culturales
   (p. ej. «Celtas», «Pueblos germánicos»), no estados: no se presentan como límites exactos.
3. Para un año sin instantánea se usa la más cercana (Roma en 117 → la de 100; 1939 → 1938) y el editor lo dice
   («117 d. C. → 100 d. C.»). Las plantillas usan solo años que existen, para que el año del rótulo sea el de los datos.
4. Siguiente paso posible: calzadas romanas y costa antigua de AWMC (ODbL) y ciudades antiguas de Pleiades (CC BY 3.0).

## De 1994 a 2026 (añadido el 26-10-2026)

historical-basemaps se usa hasta 1994. Las instantáneas **2000, 2008, 2011, 2014 y 2026** salen de **Natural Earth**
(dominio público; `public/data/paises.geojson`) con `scripts/preparar-epocas-recientes.py`, que deshace los cambios reales
posteriores a cada año (fechas: resoluciones de la ONU y declaraciones oficiales):

| Año | Estado del mapa |
|---|---|
| 2000 | Eritrea independiente (1993); R. F. de Yugoslavia (Serbia + Montenegro + Kosovo, este bajo UNMIK); Timor Oriental bajo la ONU (UNTAET, rayado); Sudán sin dividir; Crimea en Ucrania |
| 2008 | Timor Oriental independiente (20-05-2002); Serbia y Montenegro separados (junio de 2006); Kosovo (17-02-2008, reconocimiento parcial, rayado) |
| 2011 | Sudán del Sur independiente (09-07-2011) |
| 2014 | Crimea ocupada por Rusia (marzo de 2014): entidad propia rayada, frontera internacional de Ucrania intacta. El Donbás 2014-2022 no se dibuja: no hay contorno libre fiable |
| 2026 | Territorios de Ucrania ocupados por Rusia (incluida Crimea) a 16-07-2026 (Perelik + OCHA, CC BY-IGO; `ocupado-oficial.geojson`): entidad propia rayada con línea de contacto discontinua |

Natural Earth pone Crimea en Rusia: se toma de `ucrania-dejure.geojson` y se resta a Rusia en todos los años. Cada
entidad trae `es` y `en` (nombre completo en inglés) y el rótulo `nombre` y `nombre_en`; lo ocupado o disputado lleva
`disputa: 1` (rayado en la vista previa de Historia → Épocas). Un año sin instantánea usa la más cercana (1991 → 1994).

## Nombres de época

Los nombres de las entidades se traducen al español en `scripts/epocas_antiguas.py` (`NOMBRES_ANTIGUOS`, ~330 nombres:
Imperio romano, Imperio bizantino, Califato omeya, Sacro Imperio…); los demás quedan con el nombre de la fuente. Los nombres
de región de época que la fuente no trae como entidad (Hispania, Galia, Britania, Germania, Dacia, Panonia, Tracia, Asia
Menor, Siria, Egipto, África, Mauritania, Mesopotamia; Al-Ándalus 800–1200) van como rótulos de región: su posición es el
centro aproximado de la región histórica (±200 km), solo para el rótulo, no una frontera.

## Fuentes consultadas

- github.com/aourednik/historical-basemaps (README, LICENSE, carpeta geojson; clonado el 20-10-2026, commit da7a4b7)
- github.com/AWMC/geodata (licencia ODbL)
- Pleiades: páginas de lugares con «Creative Commons Attribution 3.0 License (cc-by)»; archive.nyu.edu/jspui/handle/2451/34305
- CRAN cshapes (packages.oit.ncsu.edu/cran/web/packages/cshapes): «License: GPL-2 | GPL-3», «country borders from 1886»
- euratlas.net/shop/licences/licence_gis_gb.pdf y licence_gis_site_gb.pdf
- GeaCron, DARMC: búsqueda sin declaración de licencia encontrada (por eso no se usan)
