# Internet 1850–2026: fuentes, precisión y huecos

Grupo del catálogo `internet-1850-2026` (Editor → Capas temáticas). Mismo patrón que «Ferrocarriles 1800–2000»: un año
común (`p.anioInternet`, deslizador con marcas 1858 / 1902 / 1969 / 1988 / 2026 y ▶ para que avance en el vídeo). Se dibuja
solo lo que estaba en servicio ese año: `anio ≤ año` y, si el rasgo tiene `fin`, `fin > año` (cable retirado, nodo que deja
la red). Los datos se generan con `python3 scripts/internet/construir-internet.py`; la prueba es
`scripts/prueba-internet-1850-2026.mjs`.

## 1. Capas y cobertura

| Capa (id) | Rasgos | Años | Fuente | Licencia | Precisión |
|---|---|---|---|---|---|
| `inet-telegrafo` Telégrafo submarino | 13 cables troncales | 1851–1903 (1858 retirado en 1859; Pacífico EE. UU. hasta 1951, más allá de Midway hasta 1941) | Wikipedia: *Submarine communications cable*, *Transatlantic telegraph cable* (y las obras que citan) | Hechos citados (fecha, amarres); trazado propio | Año de apertura. Trazado **esquemático**: arco de círculo máximo entre amarres con puntos de paso en el mar; no es la ruta real |
| `inet-arpanet` ARPANET: nodos | 61 nodos | dic. 1969 – jul. 1977 (XEROX, FNWC, UCSD, USC-ISI, CCA, ABERDEEN y HAWAII desde dic. 1972 por el mapa lógico de RFC 432; Burroughs sale en 1972; McClellan y Tinker en 1973; Case en 1975; UCSB, UCSD, ETAC y RML en 1976; SDC, Purdue y NUC en 1977; los demás se apagan en 1990 con el cierre de ARPANET) | BBN, *ARPANET Completion Report* (1978), cap. III §1.4.5.2, figs. 5–15 (mapas fechados; figs. 12–15 = jun. 1974, jul. 1975, jul. 1976, jul. 1977, págs. III-86 a III-89 del PDF), https://walden-family.com/bbn/arpanet-completion-report.pdf | Informe del Gobierno de EE. UU. (dominio público) | Año = **primer mapa de BBN** en que figura (cota superior: pudo instalarse meses antes). Posición = sede de la institución (±1 km), no el edificio del IMP |
| `inet-arpanet-enlaces` ARPANET: enlaces | 166 tramos (4 en 1969, 17 en 1970, 21 en 1971, 37 en 1972, 46 en 1974, 61 en 1977) | dic. 1969 (fig. 5), jun./dic. 1970 (figs. 6–7), sep. 1971 (fig. 8), 30 dic. 1972, ene. 1974, mar. 1977 | 1969–1971: BBN, *ARPANET Completion Report* (1978), figs. 5–8, https://walden-family.com/bbn/arpanet-completion-report.pdf · 1972: BBN, «ARPA Network, Logical Map, January 1973» (estado a 30 dic. 1972), anexo de N. Neigus, RFC 432, escaneo a 300 ppp https://archive.org/details/networklogicalma00unse (también https://www.rfc-editor.org/rfc/rfc432.pdf, baja resolución) · 1974: BBN, «ARPA Network, Logical Map, January 1974», D. Walden, RFC 616, https://www.rfc-editor.org/rfc/rfc616.pdf · 1977: BBN, «ARPANET Logical Map, March 1977», David Rumsey Map Collection n.º 10442.000, https://www.davidrumsey.com/luna/servlet/detail/RUMSEY~8~1~321998~90091121 (JP2 5682 × 4450 px en https://archive.org/details/dr_arpanet-logical-map-march-1977-10442000) | Mapas de BBN para ARPA (Gobierno de EE. UU.); se extraen solo hechos (qué IMP enlaza con cuál) | Mapas **lógicos** (esquemas sin geografía): cada línea IMP–IMP se lee de extremo a extremo; cruces sin nodo no son empalmes (p. ej. SDAC–NORSAR cruza ABERDEEN–NBS). Año = último mapa leído del año; el de ene. 1974 cuenta como 1974 y el de mar. 1977 como 1977 (los nodos de 1977 son de jul.). Un enlace vive solo en años con mapa: termina el año siguiente si este no tiene mapa. Varios IMP/TIP de una sede = un nodo (AMES 15/16, SRI 2/51, MIT 6/44 y MIT-MAC/IPC, BBN/NCC/RCC, ISI 22/52, EGLIN ×2) y no se dibuja el circuito interno. Siglas: DOCB = NOAA, GWC = AFGWC, SDAC = SAAC, CMU = CARNEGIE, ANL = ARGONNE, AFWL = KIRTLAND. XEROX, FNWC, UCSD, USC-ISI, CCA, ABERDEEN y HAWAII se adelantan a 1972 en la capa de nodos porque ya figuran en el mapa de RFC 432. Trazo recto. **Huecos**: 1973, 1975 y 1976 (solo mapas geográficos figs. 9–15 del Completion Report, con cruces que no permiten asegurar extremos; Wikimedia Commons devuelve HTTP 429), desde 1978 (sin mapa), y UCLA–NUC y NUC–NELC en 1977 (el nodo NUC acaba en 1977). Revisados sin lista de circuitos en texto: BBN Report 4799 (archive.org, solo texto parcial), ARPANET Information Brochure (DTIC ADA096798 / archive.org, 1978–1980) y el índice de RFC (las únicas RFC con mapa son 432 y 616) |
| `inet-fibra` Fibra óptica submarina | 29 cables: 18 atlánticos + 11 del Pacífico, Asia, Índico y África | 1988 (TAT-8) – 2025 (2Africa); TAT-8 retirado en 2002, SEA-ME-WE 3 el 2 dic. 2024 | Atlántico: Wikipedia *Transatlantic communications cable*, *TAT-8*. Resto: el artículo de Wikipedia de cada cable (ver §5), Submarine Networks (APCN 2) y Meta Engineering (2Africa) | Hechos citados (año de servicio, amarres); trazado propio | Año de entrada en servicio. Trazado **esquemático** entre los amarres que nombra la fuente |
| `inet-hitos` Rótulos de año | 15 rótulos breves (1851, 1858 · 1866, 1870, 1902 ×2, ARPANET · 1969, TAT-8 · 1988, TPC-5 · 1996, FLAG · 1997, Southern Cross · 2000, APCN 2 · 2001, MAREA · 2018, SACS · 2018, Amitié · 2023, 2Africa · 2025) | con su cable | Las de cada cable | Hechos citados | Punto medio del trazado esquemático; MapLibre evita solapes. Sin fila de leyenda |

Los cables se dibujan con línea continua en tinta oscura del atlas (cobre y azul petróleo) para leerse sobre el mar, y los nodos con puntos; la leyenda dice «trazado esquemático» o
«año del primer mapa de BBN» para que nadie lo lea como ruta exacta.

## 2. Licencias revisadas

- **TeleGeography Submarine Cable Map** (`submarinecablemap.com`, repositorio `telegeography/www.submarinecablemap.com`):
  según el README de su repositorio público, datos con licencia Creative Commons **no comercial y compartir igual**
  (BY-NC-SA 3.0); en esta sesión GitHub no dejó releerlo, así que se trata como no libre. Además el proyecto bloquea
  TeleGeography en la puerta de licencias. No se usa (regla del proyecto:
  solo fuentes de uso libre, también comercial). Por eso la fibra no cubre el mundo.
- **atlantic-cable.com**: bloquea las descargas automáticas (403) y no declara licencia abierta; no se usa. Las fechas que
  allí aparecen se tomaron de Wikipedia, que cita las mismas obras (Haigh 1968, Glover/atlantic-cable).
- **Wikidata** (CC0): la consulta SPARQL estaba limitada (rate limit) durante la preparación; no se usó.
- **OpenStreetMap** (cables `communication=line` bajo el mar, ODbL): Overpass cortó la conexión; no se usó. Sería la vía
  para cambiar los trazados esquemáticos por rutas reales.

## 3. Huecos (se enseñan en el panel, bajo el deslizador)

1. Mapa de TeleGeography: no comercial → fuera del Atlántico solo 11 cables troncales con amarres de Wikipedia.
2. Fibra fuera del Atlántico: faltan cientos de cables. SEA-ME-WE 6 se deja fuera: Wikipedia (nov. 2025) solo da «RFS esperado en el 1.er trimestre de 2026», sin fecha confirmada. El orden de los tramos entre amarres no lo da la fuente (esquemático).
3. TAT-9 a TAT-14, CANTAT-3, PTAT-1 y Havfrue: la fuente da estado o país, no el punto de amarre → no se dibujan.
4. Retiradas de fibra: solo constan TAT-8 (2002) y SEA-ME-WE 3 (2 dic. 2024). Gemini y Columbus III se omiten (retirados, año sin fuente). AC-1, FLAG
   Atlantic-1 y Apollo se dibujan hasta 2026 porque la fuente no da retirada.
5. Telégrafo: solo 13 troncales; ni la red completa (miles de cables) ni los coaxiales telefónicos (TAT-1 1956…).
6. Trazado real de todos los cables: sin fuente libre.
7. ARPANET 1978–1983: sin mapa fechado de fuente libre; los nodos de 1977 siguen hasta 1990. En 1974–1977 no se duplican
   los IMP de BBN (10X, RCC, NCC), ni ACCAT (en NOSC), ni los segundos IMP de MIT, SRI, Ames e ISI. Nodos renombrados (NOAA→DOCB, SAAC→SDAC, AFGWC→GWC, KIRTLAND→AFWL, ARGONNE→ANL, NELC→NOSC) se mantienen con su primer nombre;
   segundos IMP en el mismo sitio (TIP de BBN, TIP de Ames, MIT-IPC) no se duplican.
8. Enlaces entre nodos ARPANET: solo 1969–1972, 1974 y 1977 (mapas leídos sin duda); 1973, 1975, 1976 y desde 1978 quedan sin líneas.
9. Centros de datos y puntos de intercambio (IXP): ninguna fuente libre con fecha de apertura → no hay capa.

## 4. Hechos comprobados por la prueba

- 1969: exactamente 4 nodos (UCLA, SRI, UCSB, Utah) — BBN fig. 5, «The ARPANET in December 1969».
- Cable de 1858: visible en 1858, ausente en 1859 (funcionó unas tres semanas).
- TAT-8: visible en 1988, ausente en 2026 (retirado en 2002).

## 5. Parte B: fibra fuera del Atlántico (año y fuente de cada cable)

Amarres = los que nombra el artículo de Wikipedia del cable; coordenada = la de la localidad (±5 km). Trazado
esquemático por corredores marinos (Gibraltar, Mediterráneo, mar Rojo, Arábigo, Bengala, Malaca, mar de China, sur de
Japón) comprobado contra `paises-50m.geojson` para no cruzar tierra; tramos terrestres (Alejandría–Suez, Abu Talat–Zafarana,
Satun–Songkhla, Ras Ghareb–Port Said) no se dibujan.

| Cable | Año | Dato y fuente |
|---|---|---|
| TPC-5CN | 1996 | «started operation on 31 December 1996» — https://en.wikipedia.org/wiki/TPC-5CN |
| FLAG Europe-Asia | 1997 | «first segment opened for commercial use on 22 November 1997» — https://en.wikipedia.org/wiki/Fibre-optic_Link_Around_the_Globe |
| Southern Cross | 2000 | infobox «first traffic 2000», segmentos A–I — https://en.wikipedia.org/wiki/Southern_Cross_Cable |
| SEA-ME-WE 3 | 2000 (retirado 2 dic. 2024) | infobox «construction finished 2000», «declared end-of-life … 2 December 2024» — https://en.wikipedia.org/wiki/SEA-ME-WE_3 |
| APCN 2 | 2001 | amarres: https://en.wikipedia.org/wiki/APCN_2 ; «ready for service on December 20, 2001»: https://www.submarinenetworks.com/en/systems/intra-asia/apcn-2 |
| SEA-ME-WE 4 | 2005 | «completed on 13 December 2005» (Fujitsu) — https://en.wikipedia.org/wiki/SEA-ME-WE_4 |
| Unity | 2010 | «ready for service, in April 2010»; amarres Chikura y Los Ángeles — https://en.wikipedia.org/wiki/Unity_(cable_system) |
| FASTER | 2016 | «went live during the last week of June 2016» — https://en.wikipedia.org/wiki/FASTER_(cable_system) |
| SEA-ME-WE 5 | 2016 | «completed in December 2016» (lanzamiento oficial 16 ene. 2017) — https://en.wikipedia.org/wiki/SEA-ME-WE_5 |
| AAE-1 | 2017 | infobox «first traffic 23 June 2017» — https://en.wikipedia.org/wiki/AAE-1 |
| 2Africa | 2025 | «In November 2025, Meta announced that the core 2Africa system was completed» — https://en.wikipedia.org/wiki/2Africa |

Fuera: SEA-ME-WE 6 (sin fecha de servicio confirmada). Enlaces ARPANET: 1973, 1975, 1976 y desde 1978 siguen sin dibujarse.
