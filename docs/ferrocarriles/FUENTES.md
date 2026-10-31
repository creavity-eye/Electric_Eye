# Ferrocarriles históricos · fuentes, licencias y huecos

Regla: solo se dibuja lo que tiene fuente libre y fechada; cada pieza 3D lleva su periodo y su referencia visual citada
(src/ferrocarriles-historicos.ts). Lo comprueba `scripts/prueba-ferrocarriles.mjs` (< 1 min).

## 1. Hitos (fecha comprobada y fuente)

| Hito | Fecha | Fuente primaria / institucional | Estado |
|---|---|---|---|
| Locomotora de Trevithick en Penydarren (Merthyr Tydfil, Gales) | 21-2-1804 | National Railway Museum (réplica y ficha), https://www.railwaymuseum.org.uk/ | fecha de uso común en NRM/SMG; no se pudo abrir la ficha del SMG desde este entorno (DNS bloqueado) |
| Stockton & Darlington, apertura | 27-9-1825 | Science Museum Group / NRM; Head of Steam (Darlington) | ídem |
| Pruebas de Rainhill (gana Rocket) | 6–14-10-1829 | Science Museum Group (Rocket) | ídem |
| Liverpool & Manchester, apertura | 15-9-1830 | Science and Industry Museum (Liverpool Road, 1830) | ídem |
| Gauge Act (Railway Regulation (Gauge) Act 1846, 9 & 10 Vict c. 57) | sancionada 18-8-1846 | legislation.gov.uk, https://www.legislation.gov.uk/ukpga/Vict/9-10/57/enacted (metadato `EnactmentDate 1846-08-18`, leído el 27-10-2026; Open Government Licence) | **verificado**. El texto original no está digitalizado allí: el ancho de 4 ft 8½ in se cita del NRM |
| Núremberg–Fürth (Ludwigsbahn, Adler) | 7-12-1835 | DB Museum Núremberg, https://dbmuseum.de/ | sitio accesible; fecha de la colección del museo |

Nota honesta: los sitios del Science Museum Group, Smithsonian e ICPSR respondían 403 / sin DNS desde el entorno de
trabajo; se citan como fuente institucional pero el dato no se leyó en vivo. legislation.gov.uk, UK Data Service, la web
de J. Atack, DB Museum y Wikimedia Commons sí se leyeron.

## 2. Datos geográficos de redes (capa `public/data/ferrocarriles/lineas-1825-1846.geojson`)

| Red | Fuente | Licencia | Uso |
|---|---|---|---|
| Gran Bretaña, red de 1851 (geometría) | Satchell, Wrigley, Shaw-Taylor, You, Martí-Henneberg, «1851 England, Wales and Scotland Rail Lines», UK Data Service ReShare 852991, DOI 10.5255/UKDA-SN-852991, https://reshare.ukdataservice.ac.uk/852991/ (digitalizado del atlas de M. Cobb) | **CC BY** (campo `license: cc_by` del registro, acceso abierto) | Cada línea histórica = camino más corto en la red de 1851 entre sus estaciones de paso; se rechaza si da un rodeo (> 1,6 × la recta) |
| Gran Bretaña, red dinámica 1807–1994 (CAMPOP) | engwalesscotlandrail_lines1807to1994 | **acceso restringido** (copyright del atlas de Cobb) | **No se usa** (hueco): solo están abiertas las instantáneas de 1851, 1861 y 1881 |
| Fechas de las líneas británicas | Ley/compañía de cada línea; artículo de referencia enlazado en `url_fecha` | — | 13 líneas con fecha de apertura completa al día (ver tabla 3) |
| Estados Unidos 1826–1911 | Jeremy Atack, «Historical GIS database of U.S. Railroads», RR1826-1911Modified103123 (rev. 31-10-2023), https://my.vanderbilt.edu/jeremyatack/data-downloads/ (también ICPSR 36353) | **Sin licencia declarada**: publicado por el autor para descarga libre con cita sugerida. Se cita como pide | 186 rasgos hasta 1846: `ExactDate` (año exacto) o `InOpBy` (en servicio hacia, tramos de 5 años), marcado en `precision` |
| Estados alemanes 1835–1846 | — | — | **HUECO**: no se encontró ningún SIG libre fechado (Martí-Henneberg/Lleida solo publica libre España 1848–2023, CC BY 4.0, DOI 10.34810/data917). **No se dibuja**; Núremberg–Fürth y Leipzig–Dresde salen solo como punto con fecha |
| Francia 1827–1846 | — | — | **HUECO**: sin SIG libre fechado localizado. No se dibuja |

Líneas británicas descartadas por no pasar la prueba de rodeo en la red de 1851 (hueco de digitalización): Leeds–Selby
(1834) y Lancaster–Carlisle (1846). No se dibujan.

### 3. Líneas británicas trazadas (apertura completa)

| id | Apertura | km trazados | Fuente de la fecha |
|---|---|---|---|
| stockton-darlington | 27-9-1825 | 46 | SMG/NRM; Stockton and Darlington Railway Act 1821 |
| canterbury-whitstable | 3-5-1830 | 10 | compañía |
| liverpool-manchester | 15-9-1830 | 44 (desde Broad Green: el tramo de Edge Hill no conecta en el dato de 1851) | Science and Industry Museum |
| grand-junction | 4-7-1837 | 136 | compañía |
| newcastle-carlisle | 18-6-1838 | 97 | compañía |
| london-birmingham | 17-9-1838 | 181 | compañía |
| london-southampton | 11-5-1840 | 125 | compañía |
| north-midland | 1-7-1840 | 119 | compañía |
| manchester-leeds | 1-3-1841 | 81 | compañía |
| great-western | 30-6-1841 | 190 | compañía |
| london-brighton | 21-9-1841 | 82 | compañía |
| edinburgh-glasgow | 21-2-1842 | 74 | compañía |
| south-eastern-dover | 7-2-1844 | 108 | compañía |

Los km coinciden con las longitudes publicadas (GJR 82½ mi = 133 km; L&BR 112½ mi = 181 km; GWR 118¼ mi = 190 km).

## 4. Referencias visuales de las piezas (docs/img/ref-ferrocarriles/)

Todas de Wikimedia Commons; la licencia y el autor van en cada pieza (`referencia`) y al pie de la hoja
`docs/img/ferrocarriles-piezas.jpg`. CC BY-SA / CC BY exigen atribución: se hace en la hoja y aquí.

| Archivo | Commons | Licencia | Autor |
|---|---|---|---|
| penydarren.jpg | File:Penydarren replica at NRM 01.jpg | CC BY-SA 4.0 | Thryduulf |
| puffing-billy.jpg | File:Puffing Billy 1813.jpg | Dominio público | desconocido |
| locomotion.jpg | File:Locomotion No. 1..jpg | CC BY-SA 3.0 | Chris55 |
| rocket.jpg | File:Robert Stephenson locomotive, 1931 replica of 1829 original, view 1 - Museum of Science and Industry (Chicago) - DSC06584.JPG | CC0 | Daderot |
| planet.jpg | File:Planet Locomotive Replica - September 2012.jpg | CC BY 2.0 | Brian Adamson |
| john-bull.jpg | File:John Bull locomotive at the National Museum of American History in Washington, DC. - January 2009.jpg | CC BY 2.0 | Kurt Raschke |
| best-friend.png | File:Best Friend of Charleston - left side elevation.png | Dominio público | Angus Sinclair (1907) |
| adler.jpg | File:DB Museum Nuernberg, Adler 01 11.jpg | CC BY-SA 3.0 | Chriusha |
| sankey.jpg | File:Sankey Viaduct 3.jpg | CC BY-SA 4.0 | Rodhullandemu |
| skerne.jpg | File:Skerne Bridge, Darlington, October 2014 01.JPG | CC BY-SA 4.0 | Edgepedia |
| thomas.jpg | File:Thomas-viaduct-1.jpg | Dominio público | Edmund Barrett (HABS/HAER) |
| liverpool-road.jpg | File:MOSI Liverpool Road Station 2346.JPG | CC BY-SA 3.0 | ver ficha |

## 5. Ampliación «de 1825 a hoy»

| Red / hito | Fuente | Licencia | Uso |
|---|---|---|---|
| EE. UU. 1826–1911 | J. Atack (arriba) → `lineas-eeuu-1826-1911.geojson` (88 grupos año/precisión, simplificado a 0,01°) | cita del autor | capa por años |
| Gran Bretaña 1861 y 1881 | UKDS ReShare 852992 / 852993 | **UKDA End User Licence (no libre)** | **HUECO**: no se usa |
| España 1848–2023 | Martí-Henneberg y Esteban-Oliver, DOI 10.34810/data917 | CC BY 4.0 | no descargable desde el entorno (el repositorio CSUC pide comprobación anti-bots): pendiente |
| Hoy | Natural Earth 10m railroads → capa `ferrocarriles-red-actual`, rotulada **«Red ferroviaria actual (sin fecha)»** (mismo archivo que `ferrocarriles`) | Dominio público | red principal de hoy; **sin fechas**: no se filtra por año ni se le inventan (lo comprueba la prueba) |
| OpenStreetMap, alta velocidad y túneles | API de OSM (`/api/0.6/relation/<id>/full.json`; Overpass sigue sin responder) | ODbL 1.0 | **6 trazados** con fecha oficial leída (tabla 6), `public/data/ferrocarriles/alta-velocidad-1964-2026.geojson`, generado por `scripts/ferrocarriles/preparar_alta_velocidad.py` |
(Hitos con fecha y fuente: tabla 7.)

Piezas por etapa (regla: nada anacrónico; sin referencia no se modela):
- 1804–1846: 9 locomotoras, 1 vagón, 1 coche, 3 vías, 4 puentes/viaductos, 1 trinchera, 1 estación.
- 1846–1900: viaducto del Göltzschtal (1851), Jupiter (CP nº 60, 1868) y GNR Stirling Single nº 1 (1870). **Hueco**: estaciones de 1850–1900.
- 1900–2026 (familia «Ferrocarriles 1900–2026»): LNER A4 Mallard (1938), PRR GG1 (1934), EMD F7 (1949), Shinkansen serie 0 (1964),
  TGV Sud-Est (1981) y CR400AF Fuxing (2017). Hoja: `docs/img/ferrocarriles-piezas-1851-2026.jpg` (y detalle del frente,
  `-detalle.jpg`). **Hueco**: estaciones, puentes y vías modernas sin modelar.
- Quitadas por falta de referencia libre localizada: coche de 1.ª clase del Liverpool–Manchester y túnel de Wapping.

### Referencias propias de vagón, vías y coche (ronda de detalle)

| Archivo | Commons | Licencia | Autor |
|---|---|---|---|
| chaldron.jpg | File:Chaldron wagon, Beamish Museum, 17 May 2011.jpg | CC BY-SA 2.0 | Pauline E |
| vientre-pez.jpg | File:Tracts vol 25 p79 B John Birkinshaw's patent for Malleable Iron Rails 1821 plate 2 of 2.jpg | Dominio público | J. Birkinshaw (1821) |
| doble-cabeza.jpg | File:DB Museum double-headed rail 1.jpg | CC BY-SA 3.0 | Arnoldius |
| placas.jpg | File:Little Eaton Tramway Replica Wagon small.jpg | CC BY-SA 3.0 | Tina Cordon |
| mohawk.jpg | File:First Train In State Of New York, Run On The Mohawk & Hudson R. R., 1831 — Official Views Of The World's Columbian Exposition — 37.jpg | Dominio público | C. D. Arnold / H. D. Higinbotham (1893) |
| goltzschtal.jpg | (antes goltzsch.jpg) File:Göltzschtalbrücke 2012.jpg | CC BY 3.0 | UlrichAAB |

La prueba exige que el nombre del archivo de referencia esté hecho de palabras de la clave de su pieza y que ninguna
referencia la compartan dos piezas.

## 6. Alta velocidad y grandes túneles con fecha oficial (capa `ferrocarriles-alta-velocidad`)

Geometría: OpenStreetMap (ODbL 1.0, © colaboradores de OpenStreetMap), relación completa por la API de OSM, simplificada a
0,002°. Fecha: página oficial (operador o gobierno) **leída el 27-10-2026** con el texto citado; si la web oficial bloquea la
descarga automática se dice. Lo que no tiene las dos cosas es HUECO y no se dibuja.

| id | Apertura | Relación OSM | Fuente de la fecha (leída) | Nota |
|---|---|---|---|---|
| tokaido-shinkansen | 1-10-1964 | 5263977 | MLIT, Libro blanco del transporte 1965: «東海道新幹線は,昭和39年10月1日開業», https://www.mlit.go.jp/hakusyo/transport/shouwa40/ind040103/002.html | trazado actual (= 1964 salvo retoques) |
| ave-madrid-sevilla | 21-4-1992 | 1254828 | Fundación de los Ferrocarriles Españoles (Vía Libre), «30 años del AVE en España»: «El 21 de abril de 1992 entró en servicio…», https://vialibre-ffe.com/pdf/2023_30_a%C3%B1os_AVE_Espa%C3%B1a.pdf | servicio comercial |
| tunel-canal-mancha | 6-5-1994 | 2147197 (solo los tubos) | Getlink: «The Channel Tunnel was inaugurated on 6 May 1994», https://press.getlinkgroup.com/news/1994-2024-the-channel-tunnel-30-years-of-unique-history-d776-0791e.html | |
| thsr-taiwan | 5-1-2007 | 4500371 | Gobierno de Taichung: «began operations on January 5, 2007», https://www.ud.taichung.gov.tw/1156368/post | sin el ramal de Nangang (posterior) |
| pekin-shanghai | 30-6-2011 | 356778 | govt.chinadaily.com.cn (Xinhua): «Since its opening on June 30, 2011», https://govt.chinadaily.com.cn/s/201907/02/WS5d1ab352498e5314096b6847/over-1b-trips-on-beijing-shanghai-high-speed-railway.html | 1 318 km de una vez |
| tunel-base-gotardo | 1-6-2016 | 6283450 | AlpTransit Gotthard AG, folleto «Gottardo 2016»: entrega el 1-6-2016, servicio el 11-12-2016, https://www.alptransit-portal.ch/Storages/User/Meilensteine/Pin_051/Dokumente_051/Gottardo_2016_Booklet_RZ_GzD_0505_ENG_WEB.pdf | |

**HUECO (no se dibuja el trazado)**: TGV Sud-Est (en 1981 solo abrió Saint-Florentin–Sathonay; la línea completa de 1983 no
tiene fecha oficial leída) → solo extremos; KTX 2004 (abrieron dos tramos sueltos) → extremos; Pekín–Tianjin 2008 (el trazado
de OSM incluye la prolongación de 2015) → extremos; Transiberiano y Canadian Pacific (sin trazado libre fechado) → punto;
Seikan 1988 (ninguna página de JR Hokkaido/JRTT leída con la fecha) → ni punto. Aperturas de 2017–2026: ninguna con fecha
oficial leída en esta tanda.

Webs oficiales que no se pudieron leer: JR Central (la historia en inglés empieza en 1987), SNCF (403 a descargas
automáticas: la fecha del TGV se cita de la página de Groupe SNCF tal como la muestra el buscador), Adif/Renfe (sin página
con la fecha), THSRC, China State Railway (sin DNS), RZD.

## 7. Hitos mundiales 1846–2026 (`public/data/ferrocarriles/hitos-mundo.json`)

Cada hito lleva `fecha`, `fuente`, `url`, `verificacion` (leída en la página / citada vía buscador / no leída) y `geometria`.

| Hito | Fecha | Fuente | Verificación |
|---|---|---|---|
| Ferrocarril del Semmering | 1854 (solo el año) | UNESCO, Patrimonio Mundial 785 | vía buscador (la web bloquea descargas) |
| Metropolitan Railway (primer metro) | 10-1-1863 | Transport for London, archivo corporativo | vía buscador |
| Primer transcontinental, Promontory Summit | 10-5-1869 | National Park Service | leída |
| Canadian Pacific, último clavo | 7-11-1885 | Parks Canada (Eagle Pass NHE) | vía buscador |
| Transiberiano, puente de Jabárovsk | 5-10-1916 | RZD / Structurae | **no leída**; calendario sin aclarar |
| Tōkaidō Shinkansen | 1-10-1964 | MLIT | leída |
| TGV Sud-Est, primer servicio | 27-9-1981 | Groupe SNCF | vía buscador |
| Túnel Seikan | HUECO | — | no verificada: **no se dibuja** |
| AVE Madrid–Sevilla | 21-4-1992 | FFE (Vía Libre) | leída |
| Túnel del Canal | 6-5-1994 | Getlink | leída |
| KTX Seúl–Daegu | 1-4-2004 | Korail | leída |
| Alta velocidad de Taiwán | 5-1-2007 | Gobierno de Taichung | leída |
| Pekín–Tianjin | 1-8-2008 | english.www.gov.cn (Xinhua, 15.º aniversario el 1-8-2023) | leída |
| Pekín–Shanghái | 30-6-2011 | govt.chinadaily.com.cn | leída |
| Túnel de base del San Gotardo | 1-6-2016 | AlpTransit Gotthard AG | leída |

## 8. Referencias de las piezas 1851–2026 (docs/img/ref-ferrocarriles/)

Licencia comprobada en el wikitexto de cada ficha de Commons (27-10-2026).

| Archivo | Commons | Licencia | Autor |
|---|---|---|---|
| jupiter.jpg | File:CP steam loco.jpg | GFDL | Mr Snrub (en.wikipedia) |
| stirling-single.jpg | File:GNR Number 1 G Class Stirling Single at the National Railway Museum - April 2024 - 01.jpg | Dominio público (Flickr PDM) | Alan C. King |
| gg1.jpg | File:PRR GG1 4890 at NRM, Green Bay, 20040426.jpg | CC BY-SA 2.0 | Sean Lamb (Slambo) |
| mallard.jpg | File:LNER Class A4 4468 Mallard National Railway Museum.jpg | CC BY 3.0 | BWard 1997 |
| emd-f7.jpg | File:ATSF 309 (Flickr 22322834666).jpg | Dominio público (colección Roger Puta, PD-heir) | Roger Puta |
| shinkansen-serie-0.jpg | File:Shinkansen Series0 R67 JNRcolor.jpg | CC BY 3.0 / GFDL | ナダテ (Nadate) |
| tgv-sud-est.jpg | File:TGV original livery 1987.jpg | CC BY 2.0 | Phillip Capper |
| fuxing-cr400af.jpg | File:CR400AF-2031 at Shoupakou (20180506093817).jpg | CC BY-SA 4.0 | N509FZ |

Medidas: las publicadas por el museo/operador citado en `fuente` de cada pieza (diámetro de ruedas, largo, ancho, alto); el
resto, proporción medida sobre la foto (±10 %). Libreas pintadas a mano en lienzo según la foto de referencia (sin rótulos
de texto, que saldrían en espejo en un costado).

## 9. Idiomas

Los dos escenarios (16:9 y 9:16) se generan en español y en inglés (`src/textos-video.ts` con
`public/escenarios/textos-en.json`; nombres de hitos con `nombre_en`; piezas con `src/catalogo3d-en.json`; leyenda de capas
con `nombre_en` del catálogo). `npm run prueba-ferrocarriles` comprueba que en inglés no queda texto de pantalla en español
ni en español inglés suelto. Fotogramas revisados: `docs/img/ferrocarriles-hoy-escenario.jpg`.

## 10. Grupo «Ferrocarriles 1800–2000 / Railways 1800–2000» (Editor → Capas temáticas)

Capas superpuestas con un año común (`p.anioFerro`, deslizador 1800–2000 con marcas 1830/1870/1914/1945/2000 y ▶ que hace
avanzar el año en el vídeo). Cada rasgo lleva `anio`, `precision`, `nombre`/`nombre_en`, `fuente`, `url_fuente` y
`licencia`. Generado por `scripts/ferrocarriles/preparar_1800_2000.py`; comprobado por `scripts/prueba-ferro-1800-2000.mjs`.

| Capa (id) | Años | Rasgos | Fuente | Licencia |
|---|---|---|---|---|
| ferro-gb-troncales | 1825–1844 | 13 | Tabla 3 (geometría UKDS ReShare 852991; fecha de cada compañía) | CC BY 4.0 |
| ferro-gb-1851 | 1851 (instantánea) | 84 | UKDS ReShare 852991, DOI 10.5255/UKDA-SN-852991 | CC BY 4.0 |
| ferro-eeuu | 1826–1916 | 88 | J. Atack, Historical GIS of U.S. Railroads, RR1826-1911 (rev. 31-10-2023); los dos últimos grupos son «en servicio hacia» 1912 y 1916 del mismo archivo | uso libre con cita del autor |
| ferro-galitzia | 1847–1914 | 127 | D. Kaim, J. Taczanowski, M. Szwagrzyk, K. Ostafin, «Railway network of Galicia and Austrian Silesia 1847–1914», Mendeley Data v3, DOI 10.17632/h2gzf2pggm.3, https://data.mendeley.com/datasets/h2gzf2pggm/3 (metadatos y licencia leídos por la API pública el 29-10-2026; campo `date` = año de apertura; reproyectado de ETRS89-LAEA a WGS84) | CC BY 4.0 |
| ferro-canada | 1836–1990 | 1418 | Cartography Office, Dept. of Geography, University of Toronto, «Historical Canadian Railroads», Borealis v2.0 (2022-06-02), DOI 10.5683/SP2/UCCFVQ, https://doi.org/10.5683/SP2/UCCFVQ (licencia leída por la API de Borealis el 31-10-2026; `CNSTRCTD` = año de construcción, `ABNDND` = abandono; compañía de `hr_codes.dbf`; NAD27 Lambert → WGS84). **Aprobada por el usuario el 31-10-2026 pese a ser no comercial** | CC BY-NC-SA 4.0 (**no comercial**) |
| ferro-alta-velocidad | 1964–1994 | 3 | Tabla 6 (fecha oficial leída + trazado OSM) | ODbL 1.0 |

Huecos visibles en el panel («No se dibuja: sin fuente libre fechada»): Gran Bretaña después de 1851 (CAMPOP restringido);
resto de Europa continental (SIG europeo de Lleida de acceso restringido; España 1848–2023 CC BY tras muro antibots);
EE. UU. 1917–1963; Rusia/Transiberiano, India y China (ninguna fuente tras 3 búsquedas); Japón antes de 1950 (MLIT N05 fecha
lo anterior como 1950 y es no comercial); América Latina, África y Australia. Detalle de búsquedas:
`/tmp/claude-0/fuentes-ferro-academico.md` (29-10-2026).

## 11. Subgrupo «Abiertas · precisión por línea, red actual» (aprobado por el usuario el 29-10-2026)

Capas aparte, con **trazo discontinuo** en el mapa y en la leyenda («fecha por línea, trazado actual») y nota visible en el
panel. Cada rasgo = una línea entera con su **trazado actual** (OpenStreetMap, API `relation/<id>/full.json`, 2026) y el
**año de apertura de la línea** (Wikidata P1619; si hay varias, la menor = primer tramo). Límites: no enseña aperturas por
etapas (en 1872 la Tōkaidō sale entera Tokio–Kobe), ni líneas cerradas o desmanteladas, ni trazados antiguos.
Datos: `/tmp/claude-0/ferro-abiertos-datos` (README con la consulta SPARQL) → `scripts/ferrocarriles/preparar_abiertos.py`.

| Capa (id) | Años | Líneas | Quitados (metro, tranvía, funicular, monorraíl, teleférico) |
|---|---|---|---|
| ferro-abierta-japon | 1872–2000 | 395 | 16 |
| ferro-abierta-alemania | 1837–1998 | 253 | 6 |
| ferro-abierta-francia | 1840–1999 | 88 | 26 |
| ferro-abierta-italia | 1839–1999 | 150 | 33 |
| ferro-abierta-espana | 1854–1995 | 22 | 24 |

Una línea en dos países (Bordeaux–Irún) se cuenta una vez. Licencias: trazado © colaboradores de OpenStreetMap, **ODbL 1.0**
(atribución en la leyenda, en el pie del vídeo y en public/ATRIBUCIONES.md; los GeoJSON derivados siguen bajo ODbL); fechas
y nombres de Wikidata, **CC0**. OpenHistoricalMap no se usó (Overpass inaccesible).

Fechas corregidas a mano (Wikidata daba otra):
- **Línea principal de Kagoshima: 1889** (Wikidata 1872). La Kyushu Railway abrió Mojikō–Hakata–Kumamoto entre 1889 y 1891:
  D. Free, *Early Japanese Railways 1853–1914*, Tuttle 2008, ISBN 978-4805310069, citado en
  https://en.wikipedia.org/wiki/Kagoshima_Main_Line (leído el 29-10-2026).
- **Burdeos–Irún: 1864** (Wikidata 1841, que es solo el ramal Burdeos–La Teste). Bayona–Irún abrió el 21-4-1864:
  F. y M. Palau, *Le rail en France*, 2004, pp. 8-9; A. Joanne, *Atlas historique et statistique des chemins de fer
  français*, 1859 (Gallica bpt6k103434s), citados en https://fr.wikipedia.org/wiki/Ligne_de_Bordeaux-Saint-Jean_%C3%A0_Irun (leído el 29-10-2026).

Hueco visible (sin relación OSM o sin fecha en Wikidata; no se dibujan ni como punto en esta tanda): Saint-Étienne–Lyon 1832,
Núremberg–Fürth 1835, París–Saint-Germain 1837, Nápoles–Portici 1839, Barcelona–Mataró 1848, Madrid–Aranjuez 1851,
Turín–Génova 1853, Brennero 1867.

### 11 bis. Tanda 2: Rusia, India, Argentina, Brasil, Sudáfrica (30-10-2026)

Mismo método y misma consulta SPARQL (país `wd:Q159|Q668|Q414|Q155|Q298|Q96|Q258|Q79`), datos en `/tmp/claude-0/ferro-abiertos-2`
(sel.json = líneas elegidas a mano; raw/ borrable) → `scripts/ferrocarriles/preparar_abiertos_mundo.py`. Quitados a mano: metros,
metros ligeros, premetro, funiculares y planos inclinados, Tren de la Costa (hoy tren ligero), el Transiberiano y todo lo posterior a 2000.

| Capa (id) | Años | Líneas | Nota |
|---|---|---|---|
| ferro-abierta-mundo (campo `pais`) | 1851–1994 | 25 | Rusia 3 (San Petersburgo–Moscú 1851, Moscú–Kursk 1868, Anillo de Moscú 1908); India 6 (Bombay–Thane 1853 …); Argentina 4 (falta Ramal Mendoza–Eugenio Bustos: su relación OSM 1687625 no devolvió datos); Brasil 11 (Linha do Centro 1858 …); Sudáfrica 1 (Sishen–Saldanha 1976) |

Una sola capa y no cinco: con cinco capas más, «Añadir las capas» dejaba el editor ocupado varios minutos con el mapa por software (cada
capa añadida re-aplica el mapa entero). Además, el oyente `styledata` del editor ya no re-entra en `aplicar()` mientras aplica (src/main.ts).

Sin capa: **México** y **Egipto** (Wikidata solo enlaza a OSM metros y trenes ligeros), **Chile** (la consulta SPARQL caducó tres
veces). **Transiberiano**: Wikidata Q58767 da un solo año (1903) para toda la línea, que se construyó por tramos de 1891 a 1916;
no se dibuja ni por tramos ni como hitos (no se pudo leer en vivo una fuente con fecha por tramo: Wikipedia devolvió error por
límite de peticiones). Ausentes, hueco visible en el panel: Tsarskoye Selo, F. C. Oeste de Buenos Aires (1857), Valparaíso–Santiago,
México–Veracruz, Alejandría–El Cairo.

Verificación en vivo (curl -sSL -A "Mozilla/5.0", 30-10-2026):

| URL | Consultado | Cita literal |
|---|---|---|
| https://www.wikidata.org/wiki/Special:EntityData/Q803184.json | 30-10-2026 | P1619 `+1851-00-00T00:00:00Z` («Nikolaevskaya railway») |
| https://www.wikidata.org/wiki/Special:EntityData/Q5061366.json | 30-10-2026 | P1619 `+1853-04-16T00:00:00Z` («Central Line») |
| https://www.wikidata.org/wiki/Special:EntityData/Q1274493.json | 30-10-2026 | P1619 `+1858-00-00T00:00:00Z` (Linha do Centro) |
| https://en.wikipedia.org/wiki/Central_line_(Mumbai_Suburban_Railway) | 30-10-2026 | «…from Chhatrapati Shivaji Maharaj Terminus (Bori Bunder railway station) in Mumbai to Thane ran on 16 April 1853…» |
| https://en.wikipedia.org/wiki/Trans-Siberian_Railway | 30-10-2026 | «…supervised the building of the railway network between 1891 and 1916» |
| https://en.wikipedia.org/wiki/Ferrocarril_Oeste_de_Buenos_Aires | 30-10-2026 | «…inaugurated in the city of Buenos Aires on 29 August 1857, was the first railway built in Argentina…» |

No se corrigió ningún año: los tres comprobados coinciden con Wikidata; los demás son Wikidata sin contraste (como en §11).

### 11 ter. Tanda 3: Chile y el Transiberiano por tramos (31-10-2026)

Misma capa `ferro-abierta-mundo` (no se añaden capas). Datos en `/tmp/claude-0/-home-user/a6ba92a6-923e-5ef7-a7d7-ee74ccc24240/scratchpad/ferro-datos`
(relaciones OSM `relation/<id>/full.json`, borrables) → `scripts/ferrocarriles/preparar_transsib_chile.py`.

**Chile** (SPARQL en vivo: `?l wdt:P17 wd:Q298; wdt:P402 ?osm; wdt:P1619 ?d`). Quitados: metros, funicular, teleférico,
trolebuses, aeropuertos y museos (mal enlazados), «línea 1/2» sin nombre claro y todo lo posterior a 2000.

| Wikidata | Línea | P1619 | Relación OSM |
|---|---|---|---|
| Q8961474 | Ferrocarril Tacna–Arica (Tacna está hoy en Perú) | 1856 | 2926536 |
| Q2962328 | Ferrocarril Arica–La Paz | 1913 | 2162567 |
| Q89627152 | Longitudinal Norte | 1914-01-10 | 7067451 |
| Q6099071 | Ramal Rucapequén–Concepción | 1916 | 6854908 |

Hueco en Chile: Valparaíso–Santiago (Q5860760, P1619 1863-09-14) y la mayoría de ramales (Ramal Parral–Cauquenes 1896,
Ferrocarril de Antofagasta a Bolivia 1873…): Wikidata no les enlaza relación OSM → sin trazado, no se dibujan.

**Transiberiano** por tramos. Fecha: tabla «Хронология строительства железных дорог Транссиба» de
https://ru.wikipedia.org/wiki/Транссибирская_магистраль (CC BY-SA 4.0; leída en vivo con `action=raw` el 31-10-2026): se toma el
año de «Открытие временного движения» (primer tráfico) y se guarda el del servicio permanente en `anio_permanente`. Trazado:
relación OSM 4224465 (P402 de Wikidata Q58767), cortada por el camino más corto sobre sus vías entre las estaciones (nodos
`stop` de la relación; Novosibirsk y Kultuk por P625 de Wikidata Q564114 y Q4246439).

| Tramo | Año (temporal / permanente) | Cita literal (tabla) |
|---|---|---|
| Omsk–Obi | 1895 / 1896 | «Омск — Обь … {{СС\|27\|октября\|1895\|15}} \| {{СС\|13\|октября\|1896\|1}}» |
| Obi–Krasnoyarsk | 1895 / 1898 | «Обь — Тайга — Красноярск … 1895 … 1898» |
| Krasnoyarsk–Irkutsk | 1897 / 1899 | «Красноярск — Иркутск … {{СС\|27\|февраля\|1897\|15}} \| {{СС\|13\|января\|1899\|1}}» |
| Kultuk–Tanjói | 1904 / 1905 | «Култук — Танхой … 1904 … 1905» |
| Tanjói–Mysóvaya | 1902 / 1903 | «Танхой — Мысовая … 1902 … 1903» |
| Mysóvaya–Kuenga | 1899 / 1900 | «Мысовая — Китайский разъезд — Приисковая — Куэнга … 1899 … 1900» |
| Kuenga–Uriúm | 1910 / 1910 | «Куэнга — Урюм … осень1910 год» |
| Uriúm–Bochkariovo | 1913 / 1913 | «Урюм — … Керак» y «Керак — Бочкарёво»: «{{СС\|5\|октября\|1913\|22\|сентября}}» |
| Bochkariovo–Bureya | 1914 / 1915 | «Бочкарёво — Бурея … {{СС\|2\|марта\|1914\|17\|февраля}}» |
| Bureya–Jabárovsk | 1914 / 1915 | «Бурея — Архара — Покровка — Хабаровск … 1914 … 1915» (puente del Amur en 1916) |
| Jabárovsk–Gráfskaya | 1897 / 1897 | «Хабаровск — Графская … {{СС\|27\|октября\|1897\|15}}» |
| Gráfskaya–Vladivostok | 1894 / 1896 | «Графская — Никольское — Владивосток … {{СС\|18\|декабря\|1894\|6}}» |

No se dibujan (hueco visible en el panel): **Cheliábinsk–Omsk** (1894/1896): la relación OSM sigue el trazado actual por
Ekaterimburgo–Tiumén y la estación de Cheliábinsk queda a 176 km de ella; **Irkutsk–Baikal–Kultuk**: el tramo de 1898–1900
quedó bajo el embalse de Irkutsk y el de hoy es la variante de 1949, sin fecha leída en vivo.
