# Frente de Ucrania: de dónde sale y qué otras fuentes se buscaron

Búsqueda hecha el 17-10-2026 (HDX, Wikimedia Commons / Wikidata, OpenStreetMap, ACLED, UNOSAT, Copernicus EMS, GitHub, Kaggle,
ISW, Bellingcat y compañía, y el Gobierno de Ucrania). Cada intento va con su URL, su licencia y lo que se sacó en limpio.
Los scripts que reproducen los datos están en `scripts/frente-ucrania/`.

## Qué se usa

| Serie | Fuente | Licencia / términos | Fecha más reciente | Cómo se hizo |
|---|---|---|---|---|
| `ocupado-serie`, `frente-2026-10-17` (**principal**) | DeepStateMap, copia diaria de [cyterat/deepstate-map-data](https://github.com/cyterat/deepstate-map-data) | Repositorio GPL-3.0; DeepStateMap: [deepstatemap.live/license-en.html](https://deepstatemap.live/license-en.html). **Uso decidido por el usuario el 17-10-2026**: el material visual con referencia textual al sitio puede usarse (también con fin comercial); la API no puede redistribuirse sin permiso | 2026-10-17 | `scripts/frente-ucrania/preparar.py` |
| `ocupado-oficial`, `frente-oficial-2026-07-16` (**fuente libre, de contraste**) | Perelik oficial de territorios ocupados (Ministerio de Desarrollo de Comunidades y Territorios de Ucrania, orden n.º 376 de 28-02-2025, redacción de la n.º 987 de 26-05-2026 con cambios hasta la n.º 1389 de 16-07-2026) + gazetteer de OCHA/Kartographia | Documento oficial: no es objeto de derecho de autor (art. 10 de la Ley de Ucrania sobre derecho de autor y derechos afines). Gazetteer: CC BY-IGO | 2026-07-16 | `scripts/frente-ucrania/preparar-oficial.py` |

Atribución visible en el vídeo: «Frente: DeepStateMap (17-10-2026)» o, si se usa la serie libre, «Frente: Min. Desarrollo de Ucrania
(Perelik) y OCHA CC BY-IGO (16-07-2026)».

## Por qué la fuente libre no sustituye a DeepStateMap (todavía)

La serie oficial es real y libre, pero no es equivalente en lo que importa para el frente que se dibuja y se recorre:

- **Resolución**: el Perelik da el estado localidad a localidad (4 009 localidades ocupadas el 16-07-2026), no una línea. El territorio
  sale de celdas de Voronoi de las ~29 700 localidades (2–5 km entre ellas en el frente) alisadas ~1 km.
- **Retraso**: las modificaciones del Perelik llegan con semanas de retraso y la última es del 16-07-2026; DeepStateMap tiene el 17-10-2026.
- **Contraste medido** (misma fecha, recortado a Ucrania; IoU = intersección / unión):

| Fecha | Perelik (km²) | DeepStateMap (km²) | IoU |
|---|---|---|---|
| 2024-07-08 | 108 998 | 107 342 | 0,971 |
| 2025-01-02 | 110 441 | 109 862 | 0,964 |
| 2026-01-01 | 112 424 | 114 057 | 0,949 |
| 2026-07-16 | 113 432 | 114 746 | 0,951 |

  El territorio coincide al 95–97 %, pero la línea de frente del Perelik se desvía hasta 15–25 km en algunos tramos (Zaporiyia y sur
  del Donbás, donde los avances de 2026 tardan en entrar en la lista) y es más corta (1 015 km frente a 1 181 km) por la resolución.
  Para un plano que dice «kilómetro a kilómetro» no basta; para un plano general, sí.
- Las fechas de inicio y fin de ocupación del Perelik permiten reconstruir cualquier día desde 2014 (p. ej. 31-03-2022: 5 368
  localidades; 30-04-2022: 4 445). `preparar-oficial.py` acepta fechas como argumentos.

## Lo que se buscó

| # | Fuente | URL | Licencia | Resultado |
|---|---|---|---|---|
| 1 | **HDX / OCHA**: búsqueda «frontline», «areas of control», «front line», «occupied», «territorial control», «line of contact» (API `package_search`) | https://data.humdata.org/group/ukr | varias | No hay polígonos de áreas de control de Ucrania. Solo: *Ukraine - Frontline Monitoring* (AQLITY, CC BY-IGO, tabla de localidades, 08/2024–02/2025), *NRC Frontline Hromada Buffer Analysis* (CC BY, tabla de hromadas a 5–50 km del frente, hasta 01-12-2025, sin geometría) y *NRC Humanitarian Proximity Analysis* (CC BY, tabla). Los «Areas of control» de HDX son de Yemen y Myanmar |
| 2 | HDX: *Ukraine: Affected areas (Donetska and Luhanska oblasts)* | https://data.humdata.org/dataset/ukraine-affected-areas-donetska-and-luhanska-oblasts | CC BY | Línea de contacto de 2018 (Donbás): sirve para 2014–2022, no para hoy |
| 3 | HDX: *Ukraine - Subnational Administrative Boundaries* (COD-AB, hromadas) y *Gazetteer* | https://data.humdata.org/dataset/cod-ab-ukr · https://data.humdata.org/dataset/cod-gz-ukr | CC BY-IGO | Sin marca de ocupación; el gazetteer da el punto de cada localidad con su código KATOTTG: **se usa** en `ocupado-oficial` |
| 4 | HDX: *Populated Places of Ukraine* (OSM, HOT) | https://data.humdata.org/dataset/hotosm_ukr_populated_places | ODbL | Solo puntos, sin estado de control |
| 5 | geoBoundaries / Kaggle *Ukraine Administrative Boundaries* | https://data.humdata.org/dataset/geoboundaries-admin-boundaries-for-ukraine · https://www.kaggle.com/datasets/mariia01011/ukraine-area | ODbL / PDDL | Solo límites administrativos |
| 6 | **Gobierno de Ucrania**: Perelik del Ministerio de Desarrollo (orden 376/2025, redacción 987/2026) | https://zakon.rada.gov.ua/laws/show/z0380-25 (adjuntos `f543637n52/54/55.docx`) | Oficial, sin derecho de autor (art. 10 Ley de derecho de autor) | **Sí**: estado por localidad con fechas de inicio y fin; con el gazetteer da `ocupado-oficial`. Sustituye a la orden 309/2022 del Ministerio de Reintegración (derogada el 20-03-2025). No hay capa geográfica oficial publicada (data.gov.ua y los geoportales de los ministerios no la traen) |
| 7 | **VIINA 2.0** (Zhukov y Ayers, Univ. de Michigan): control territorial diario por localidad (KATOTTH), desde 2022 hasta 2026 | https://github.com/zhukovyuri/VIINA (`Data/kontrol_latest_2026.zip`, `Data/katotth_UA_tess.geojson`) | **ODbL** | **La mejor pista libre, pero no se pudo bajar**: los datos de control (57 MB por año) están en Git LFS y el proxy de la sesión no sirve LFS de repositorios ajenos. Votación mayoritaria de la wiki, DeepStateMap y eventos; actualizado a diario (último commit 14-10-2026). Descargar a mano `Data/kontrol_latest_2026.zip` y `Data/katotth_UA_tess.geojson` (esta sí se bajó: 29 724 teselas) y aplicar el mismo método que `preparar-oficial.py`. Ojo: su fuente «dsm» es DeepStateMap |
| 8 | **ACLED**: metodología y Ukraine Conflict Monitor | https://acleddata.com/methodology/ukraine · https://data.humdata.org/dataset/ukraine-acled-conflict-data | Términos de uso y política de atribución de ACLED (no abierta); en HDX solo conteos semanales | Son eventos, no polígonos de control; los cambios de control se registran solo si duran más de 24 h en un asentamiento entero |
| 9 | ACLED / Black Bird Group: *Frontline Mapping Methodology Summary* | https://acleddata.com/system/files/2026-07/Black-Bird-Group-Frontline-Mapping-Methodology-Summary.pdf | Sin licencia ni descarga indicadas | Solo metodología; sin datos descargables |
| 10 | **Wikimedia Commons, espacio `Data:`** (API `allpages` con prefijos Ukraine, Donbas, Donbass, Crimea, Donetsk, Luhansk, Zaporizhzhia, Occupied, Front, Frontline, Russo, DNR, LNR, DeepState, Conflict, Invasion, Disputed…) y búsqueda de texto «occupied/frontline ukraine» | https://commons.wikimedia.org/wiki/Data:Ukraine.map | CC0 / ODbL | Solo `Data:Ukraine.map`, `Data:Ukraine/<oblast>.map` (límites de oblast), `Ukraine-flagmap` y tablas demográficas. **Ningún dato de ocupación ni de frente.** Los mapas de la guerra de Commons son imágenes SVG/PNG |
| 11 | Wikipedia: módulos *Russo-Ukrainian war detailed map* | https://en.wikipedia.org/wiki/Module:Russo-Ukrainian_war_detailed_map | CC BY-SA | Solo la proyección de imágenes dibujadas a mano; sin datos de control (los usa VIINA como una de sus fuentes) |
| 12 | **Wikidata** (SPARQL, `P3896` geoforma + `P17` Ucrania) | https://query.wikidata.org | CC0 | Geoformas de calles y barrios de Kiev; nada de territorios ocupados |
| 13 | **OpenStreetMap** (Overpass: `disputed`, `disputed_by`, `claimed_by`, `military=frontline`, límites de Donetsk, Lugansk, Jersón, Zaporiyia, Crimea) | https://wiki.openstreetmap.org/wiki/Crimea | ODbL | Solo Crimea y sus distritos llevan `claimed_by=RU`, `disputed_by=UA`; los demás oblasts figuran como ucranianos. OSM no mapea línea de frente |
| 14 | **UNOSAT / UNITAR** | https://unosat.org · https://data.humdata.org (productos UNOSAT) | CC BY-SA en sus productos | Evaluaciones de daños e inundaciones; ningún producto de línea de frente ni de territorio |
| 15 | **Copernicus EMS** | https://emergency.copernicus.eu | Libre (Copernicus) | Ninguna activación de delimitación de ocupación; las de Ucrania son inundaciones (EMSR444/445) |
| 16 | **GitHub**: `longlinecode/russo-ukrainian-front-daily` | https://github.com/longlinecode/russo-ukrainian-front-daily | sin LICENSE | Derivado de DeepStateMap + ISW (geometría esquemática); no aporta fuente nueva |
| 17 | GitHub: `AlexTsiris/Russian-Ukraine-War`, `engelde/ukrainewar`, `lazar-bit/deepstate-map-data-analytics`, `slawomirmatuszak/ukrainian_geodata`, `simonhuwiler/russo-ukrainian-data-ressources` | https://github.com/simonhuwiler/russo-ukrainian-data-ressources | MIT (código) / AGPL-3.0 / GPL-3.0 / sin licencia | Todos derivan de DeepStateMap (el código es libre, los datos no) o son listas de enlaces. La lista de simonhuwiler confirma: DeepState «sin descarga», Liveuamap de pago (≈ 85 USD/año), ISW «gratis pero hay que contactar» |
| 18 | **Kaggle** *Automated DeepStateMap Occupied Areas* | https://www.kaggle.com/datasets/zsoltlazar/automated-deepstatemap-occupied-areas | «Unknown» | Copia de DeepStateMap sin licencia propia |
| 19 | Kaggle: otros conjuntos de la guerra (piterfm, jpmiller, etc.) | https://www.kaggle.com/datasets/piterfm/2022-ukraine-russian-war | CC0 / CC BY | Bajas, ataques y eventos; ninguno de territorio |
| 20 | **ISW** (mapa de control del terreno; servicio ArcGIS, GeoJSON) | https://understandingwar.org/analysis/russia-ukraine/ | No publica licencia; «hay que contactar» | No usable sin permiso por escrito |
| 21 | **Liveuamap** | https://liveuamap.com | De pago | Fuera |
| 22 | **Bellingcat / CIR Russia-Ukraine Monitor Map / Conflict Intelligence Team** | https://www.bellingcat.com/ · https://citeam.org | — | Eventos geolocalizados; sin capa de control descargable |
| 23 | **DeepStateMap** (el mismo proyecto) | https://deepstatemap.live/license-en.html | Acuerdo de licencia propio | API gratis solo para voluntarios y defensa de Ucrania; comercial con permiso (`api.deepstatemap.live/request`); el material visual con referencia textual puede usarse |

## Si se quiere dejar solo fuentes libres

1. Bajar `Data/kontrol_latest_2026.zip` y `Data/katotth_UA_tess.geojson` de VIINA (ODbL) y generar la serie con el mismo método de
   `preparar-oficial.py` (la tesela ya viene hecha). Daría un estado diario hasta hoy, sin el retraso del Perelik.
2. Pedir a DeepStateMap permiso comercial a través de `api.deepstatemap.live/request` si el vídeo se monetiza.
