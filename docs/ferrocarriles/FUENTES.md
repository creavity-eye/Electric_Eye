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
| Hoy | Natural Earth 10m railroads (capa `ferrocarriles` ya existente) | Dominio público | red principal de 2026 |
| OpenStreetMap railway=rail / alta velocidad | Overpass API | ODbL | **no respondió** (504 / sin DNS): sin trazados de Shinkansen, TGV, Transiberiano ni China |
| Promontory Summit, 10-5-1869 | National Park Service (Golden Spike NHP) | — | pin; línea de Atack (1869) |
| Puente de Jabárovsk (Transiberiano), 5-10-1916 | Structurae / Khabarovsk Bridge (búsqueda 27-10-2026); RZD | — | solo pin; calendario no aclarado |
| Tōkaidō Shinkansen, 1-10-1964 | JR Central | — | pines de los extremos |
| TGV Sud-Est París–Lyon, 27-9-1981 | SNCF | — | pines |
| Pekín–Tianjin, 1-8-2008 | China State Railway Group | — | pines |

Piezas por etapa (regla: nada anacrónico; sin referencia no se modela):
- 1804–1846: 9 locomotoras, 1 vagón, 1 coche, 3 vías, 4 puentes/viaductos, 1 trinchera, 1 estación.
- 1846–1900: viaducto del Göltzschtal (1851). **Hueco**: locomotoras y estaciones de 1850–1900 sin modelar todavía.
- 1900–1950 y 1950–hoy: **hueco** (sin piezas modeladas con referencia en esta tanda).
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
