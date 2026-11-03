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

**Resuelto en §11 quater (dos tramos, 1981 y 1983).** Antes: HUECO, TGV Sud-Est (en 1981 solo abrió Saint-Florentin–Sathonay; la línea completa de 1983 no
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
| Túnel Seikan | 13-3-1988 | Wikidata Q99250 P1619 | **resuelto en §11 quater** (capa ferro-abierta-japon) |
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

### 11 quater. Tanda 4 «huecos»: Europa 1827–1846, Reino Unido tras 1851, China, Australia, México, Turquía, Irán, Sudeste asiático y líneas pioneras (02-11-2026)

Sin capas nuevas: los rasgos van a `ferro-abierta-francia`, `ferro-abierta-alemania`, `ferro-abierta-japon` (Seikan),
`ferro-alta-velocidad` (LGV Sud-Est) y `ferro-abierta-mundo` (campo `pais`). Script: `scripts/ferrocarriles/preparar_huecos.py`
(+ `ruta_vias.py`, `descargar_pasillo.py`); datos de trabajo en el scratchpad de la sesión (borrables).

**Búsqueda de SIG fechados (02-11-2026)**: el SIG europeo de Martí-Henneberg (Lleida, 1825/1830–2010) no tiene descarga ni
licencia pública (solo la ficha); el de Gran Bretaña 1807–1994 (CAMPOP, `engwalesscotlandrail_lines1807to1994`) sigue
restringido «por copyright» a los equipos de Cambridge y Lleida; 1861/1881 solo para usuarios registrados del UK Data Service
(licencia de usuario final, no libre). Abierto: solo España 1848–2023 (CC BY 4.0, ya citado). Por eso se sigue el método de §11:
**fecha de Wikidata (CC0) o de una fuente citada + trazado actual de OSM (ODbL)**, sin inventar años.

Dos vías de trazado:
- **A) relación OSM** que Wikidata enlaza (P402), API `relation/<id>/full.json` (route_master: solo su primera ruta hija).
- **B) camino más corto** por las vías OSM (`railway=rail|narrow_gauge|disused|preserved`, Overpass maps.mail.ru) entre las
  estaciones terminales de Wikidata (P559 + P625), en un pasillo alrededor de la recta o de ciudades de paso (`via.json`:
  Colmar/Mulhouse, Nîmes/Montpellier, Otumba/Apizaco/Orizaba…). Se rechaza si una estación queda a > 3 km de la vía, si no hay
  conexión o si el camino supera 1,6 × la recta (1,8 con puntos de paso). Huecos de digitalización < 500 m se saltan en recta.

Consulta SPARQL (en vivo, 02-11-2026), por país: `?l wdt:P17 wd:<país>; wdt:P1619 ?d; wdt:P402 ?osm` (A) y
`?l wdt:P31/wdt:P279* wd:Q728937; wdt:P1619 ?d; wdt:P559 ?t. ?t wdt:P625 ?co` sin P402 (B). Filtros: tipos de línea
ferroviaria; fuera metros, tranvías, metro ligero, funiculares, cremalleras turísticas, servicios y estaciones; ≤ 2000;
Alemania y Francia solo ≤ 1846 (lo posterior ya estaba en §11). Mismas reglas de precisión: «año de apertura de la línea
(primer tramo); trazado actual completo».

| País | Líneas | Años | Líneas (Wikidata Q o tramo) |
|---|---|---|---|
| Alemania | 1 | 1840–1840 | Munich–Augsburg railway 1840 (Q326877) |
| Argentina | 2 | 1857–1923 | F. C. Oeste de Buenos Aires (Once–Floresta) 1857 (oeste); Ramal Mendoza–Eugenio Bustos 1923 (mendoza) |
| Australia | 15 | 1860–1996 | Tocumwal railway line 1860 (Q7494550); Picton–Mittagong loop railway line 1867 (Q7191115); Belair railway line 1883 (Q4881878); North Australia Railway 1887 (Q1997622); Inner Circle railway line 1888 (Q16927228); Midland railway line, Western Australia 1894 (Q22329520); Bankstown railway line 1895 (Q20026797); North Coast railway line 1905 (Q7054876); Canberra railway line 1914 (Q781353); Sedan railway line 1919 (Q19878827); Boggabilla railway line 1932 (Q4937573); Unanderra–Moss Vale railway line 1932 (Q7882278); Whyalla railway line 1972 (Q19630256); Dongara–Eneabba railway line 1976 (Q128031759); Brisbane–Gold Coast railway line 1996 (Q5578678) |
| Birmania | 2 | 1942–1954 | Ferrocarril de Birmania 1942 (Q11718); Ferrocarril Circular de Rangún 1954 (Q8048613) |
| Chile | 1 | 1863–1863 | Ferrocarril Valparaíso–Santiago 1863 (valpo) |
| China | 20 | 1909–1997 | Beijing–Baotou Railway 1909 (Q836566); Kunming–Hekou Railway 1910 (Q29582844); Longhai Railway 1910 (Q634214); Guangzhou–Shenzhen railway 1911 (Q938748); Jijie-Gejiu Railway 1921 (Q11174151); Bei'an–Heihe railway 1935 (Q10904139); Yingtan–Xiamen Railway 1957 (Q5966243); Minhang-Wujing Railway 1960 (Q10919617); Sichuan–Guizhou Railway 1965 (Q11056223); Jiajing Railway 1966 (Q10924209); Lanzhou–Xinjiang Railway 1966 (Q837682); Jiayuguan Ring Railway 1968 (Q130302499); Caoba–Guanjiashan railway 1970 (Q15927693); Chengdu–Kunming railway 1970 (Q171748); Jinshan railway 1975 (Q3338133); Xiangyang–Chongqing Railway 1979 (Q8044186); Southern Xinjiang Railway 1984 (Q836548); Xuancheng–Hangzhou railway 1992 (Q6124483); Jining–Tongliao Railway 1995 (Q4505440); Nanning–Kunming Railway 1997 (Q6133508) |
| Francia | 9 | 1827–1846 | Saint-Étienne to Andrézieux Railway 1827 (Q803142); Saint-Étienne–Lyon: Rive-de-Gier–Givors 1830 (sel-1); Saint-Étienne–Lyon: Givors–Lyon-Perrache 1832 (sel-2); Saint-Étienne–Lyon: Saint-Étienne–Rive-de-Gier 1832 (sel-3); Tarascon–Sète railway line 1839 (Q803311); ligne de Paris-Saint-Lazare à Versailles-Rive-Droite 1839 (Q3239779); Line from Invalides to Versailles-Rive-Gauche 1840 (Q3240097); Strasbourg–Basel railway 1840 (Q663526); Ligne de Pierrelaye à Creil 1846 (Q3239795) |
| Francia (AV) | 2 | 1981–1983 | LGV Sud-Est: Saint-Florentin–Sathonay 1981 (lgv-1981); LGV Sud-Est: Combs-la-Ville/Lieusaint–Saint-Florentin 1983 (lgv-1983) |
| Indonesia | 1 | 1944–1944 | Saketi–Bayah railway 1944 (Q5225773) |
| Irán | 2 | 1958–1959 | Garmsar–Mashhad Railway 1958 (Q25379662); Tehran–Tabriz railway 1959 (Q16045802) |
| Japón | 1 | 1988–1988 | Túnel Seikan 1988 (Q99250) |
| México | 1 | 1873–1873 | Ferrocarril Mexicano (México–Veracruz) 1873 (mexicano) |
| Reino Unido | 40 | 1835–1894 | Tyne Valley line 1835 (Q1983456); South Western Main Line 1838 (Q1135715); Severn Beach line 1840 (Q9335712); Línea Principal del Great Western 1841 (Q1415063); Hertford East Branch Line 1843 (Q5744695); Cumbrian Coast Line 1844 (Q1143766); Wherry Lines 1844 (Q7608228); Airedale line 1846 (Q4698668); Furness Line 1846 (Q1475064); Ipswich to Ely Line 1846 (Q16995078); Riviera Line 1846 (Q7338870); Varsity Line 1846 (Q7916153); Barton Line 1848 (Q4865655); Belfast–Bangor line 1848 (Q3743313); Belfast–Larne line 1848 (Q3743316); Braintree Branch Line 1848 (Q4955938); Crewe–Derby line 1848 (Q5184842); Harrogate Line 1848 (Q5666416); Coventry to Nuneaton Line 1850 (Q5179137); Cambridge Line 1851 (Q5025469); Coventry to Leamington Line 1851 (Q5179135); Tarka Line 1851 (Q1640388); East Suffolk Line 1854 (Q5329453); Mayflower Line 1854 (Q6797232); Manchester to Southport Line 1855 (Q6747592); Abbey Line 1858 (Q19883); Aldeburgh Branch Line 1859 (Q4713496); Avocet Line 1861 (Q4829130); Great Eastern Main Line 1862 (Q1502917); Bristol and Portishead Pier and Railway 1867 (Q917991); Hertford loop line 1871 (Q5744702); Penicuik Railway 1872 (Q7162874); Bittern Line 1874 (Q276629); Settle to Carlisle Line 1875 (Q803210); Felixstowe Branch Line 1877 (Q5442402); Rishworth Branch 1878 (Q7336092); Paisley Canal Line 1884 (Q7125176); New Guildford Line 1885 (Q7007887); Crouch Valley line 1889 (Q5189027); Hope Valley Line 1894 (Q5899582) |
| Rusia | 1 | 1837–1837 | Ferrocarril de Tsárskoye Seló (San Petersburgo–Pávlovsk) 1837 (tsarskoye) |
| Tailandia | 6 | 1896–1963 | Northeastern Line 1896 (Q6585979); Northern Line 1896 (Q13015462); Southern Line 1903 (Q6585966); Maeklong Railway 1905 (Q13015457); Eastern Line 1907 (Q15984114); Suphanburi Line 1963 (Q15614024) |
| Turquía | 20 | 1865–1996 | İzmir–Afyonkarahisar railway 1865 (Q24088801); Izmir–Eğirdir railway 1866 (Q6102066); Istanbul–Ankara railway 1872 (Q15103266); Feneryolu–Fenerbahçe railway 1873 (Q110660972); Istanbul–Pythio railway 1873 (Q6088559); Manisa–Bandırma railway 1890 (Q25378778); Ortaklar–Söke railway 1890 (Q110677691); Mandıra–Kırklareli railway 1912 (Q60786200); Toprakkale–İskenderun railway 1912 (Q107550203); Şenyurt–Mardin railway 1918 (Q137923810); Irmak-Zonguldak railway 1931 (Q21171409); Samsun–Kalın railway 1932 (Q20470826); Afyonkarahisar–Karakuyu demiryolu 1936 (Q124061015); Bozanönü–Isparta railway 1936 (Q123688212); Gümüşgün–Burdur railway 1936 (Q110634009); Tavşanlı–Tunçbilek railway 1944 (Q124363569); Köprüağzı–Kahramanmaraş railway 1948 (Q137924085); Kütahya–Seyitömer railway 1962 (Q110663269); Pehlivanköy–Svilengrad railway 1971 (Q5338333); Menemen-Bergama railway 1996 (Q16250713) |
| Vietnam | 1 | 1906–1906 | línea Hanoi–Lào Cai 1906 (Q10841015) |

Fechas con fuente propia (no Wikidata):
| Línea / tramo | Fecha | Fuente | Licencia |
|---|---|---|---|
| Saint-Étienne–Lyon: Rive-de-Gier–Givors | 28-6-1830 | Inventaire général du patrimoine culturel, Région Auvergne-Rhône-Alpes, dossier «voie ferrée», https://patrimoine.auvergnerhonealpes.fr/dossier/pdf/1b68ca6d-99e3-40f6-bea9-7b1ffa555d2d/voie-ferree.pdf («la section Rive-de-Gier - Givors est achevée le 28 juin 1830, Givors - Lyon Perrache le 3 avril 1832, Saint-Etienne - Rive-de-Gier le 1er octobre ; la voie est complètement terminée le 15 décembre 1832»; leído vía buscador) | dato (hecho) citado |
| Saint-Étienne–Lyon: Givors–Lyon-Perrache | 3-4-1832 | ídem | ídem |
| Saint-Étienne–Lyon: Saint-Étienne–Rive-de-Gier | 1-10-1832 | ídem (en.wikipedia da la apertura completa el 4-4-1833) | ídem |
| LGV Sud-Est: Saint-Florentin–Sathonay | 22-9-1981 (servicio 27-9-1981) | Fern-Express 2/2015 «TGV», https://www.fern-express.de/wp/wp-content/uploads/2015/07/Heft-II-2015_FE_TGV_01.pdf; en.wikipedia «LGV Sud-Est» | dato citado |
| LGV Sud-Est: Combs-la-Ville/Lieusaint–Saint-Florentin | 25-9-1983 (línea completa) | ídem (117 km; trazado: 121 km) | dato citado |
| Túnel Seikan | 13-3-1988 | Wikidata Q99250 P1619 (resuelve el hueco de §6) | CC0 |

Trazado de la LGV: relación OSM 270176 (P402 de Wikidata Q585219), cortada en el punto de la LGV más cercano a la estación de
Saint-Florentin (a 3,0 km). Tsárskoye Seló: Wikidata Q148083 (1837; terminales Vítebsk Q1238406 y Pávlovsk Q4341790), 26 km.
F. C. Oeste: Wikidata Q4985551 (1857); se dibuja Once–Floresta del Sarmiento (7 km); el tramo desde la estación del Parque (hoy
Teatro Colón) desapareció. Valparaíso–Santiago: Q5860760 (14-9-1863), 185 km por Quillota y Llay-Llay (oficial ~187 km).
Ferrocarril Mexicano: Q6825977 (1873), por Otumba, Apizaco y Orizaba; las Cumbres de Maltrata (Esperanza–Boca del Monte,
~16 km) no tienen vía en OSM y quedan en blanco. Ramal Mendoza–Eugenio Bustos: Q28503212 (1923); su relación OSM 1687625 está
borrada (HTTP 410) → camino más corto (152 km) entre Estación Mendoza (Q18417796) y Estación Eugenio Bustos (Q131294314).

**No se dibujan (hueco, en el panel)**:
- Líneas con un solo año en Wikidata para décadas de obras: París–Burdeos (Q802972, 1840), París–Brest (Q802974, 1840),
  Moret–Lyon (Q3239712, 1828), Berlín–Breslavia (Q317129), Stuttgart–Ulm (Q314970), Stuttgart–Wurzburgo (Q314958),
  Ferrocarril de Bagdad (Q639128, 1903), Transmongoliano (Q559037, 1947); y Saint-Étienne–Lyon entero (Q803148, 1830: se usa por tramos).
- Sin trazado conectado en OSM o fuera del pasillo: Ligne de Sceaux, Berlín–Stettin (Overpass sin respuesta), Adana–Mersin,
  Serviceton (Australia), Harbin–Suifenhe, Harbin–Manzhouli, Pekín–Kowloon, Transiraní (Q162835, 1938), Gaziemir–Seydiköy
  (rodeo 1,65×), North Warwickshire y Ebbw Valley (relación OSM borrada).
- Sin datos: Núremberg–Fürth 1835 (ya no hay vía), París–Saint-Germain 1837 (hoy RER A por otro trazado), Egipto
  (Alejandría–El Cairo 1856: ni P1619 ni P402), Filipinas, Malasia (solo servicios y metro).
- Gran Bretaña tras 1851: 40 líneas por línea entera (1835–1894); tramo a tramo sigue siendo imposible sin CAMPOP.
- Fuentes no accesibles desde el entorno: Wikipedia (HTTP 429 / DNS bloqueado en fr.wikipedia), Overpass principal (sin
  conexión; se usó el espejo maps.mail.ru, con muchos 504). Las fechas de Saint-Étienne–Lyon y la LGV se leyeron a través del buscador.

Revisión visual (02-11-2026, 24 fotogramas 1835/1846/1860/1900/1950/2026 × ES/EN × 16:9/9:16, `scripts/ferrocarriles/capturar-anios.mjs`):
leyenda compacta del grupo (solo nombre corto, catálogo `corto`/`corto_en`, en 1–3 columnas, ≈ 5 % del cuadro; fuentes y licencias
solo en la línea de créditos), capas «abiertas» más gruesas a zoom mundial (`porZoomMundo`) y sin los puntos amarillos de las
ciudades de hoy (plantilla del atlas): «Añadir las capas» del grupo apaga Estilo → Ciudades.
