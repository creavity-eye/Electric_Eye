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
| `inet-arpanet` ARPANET: nodos | 41 nodos | dic. 1969 – sep. 1973 (Burroughs sale en 1972; McClellan y Tinker en 1973; todos se apagan en 1990 con el cierre de ARPANET) | BBN, *ARPANET Completion Report* (1978), cap. III §1.4.5.2, figs. 5–11 (mapas fechados), https://walden-family.com/bbn/arpanet-completion-report.pdf | Informe del Gobierno de EE. UU. (dominio público) | Año = **primer mapa de BBN** en que figura (cota superior: pudo instalarse meses antes). Posición = sede de la institución (±1 km), no el edificio del IMP |
| `inet-fibra` Fibra óptica submarina atlántica | 18 cables | 1988 (TAT-8) – 2023 (Amitié); TAT-8 retirado en 2002 | Wikipedia: *Transatlantic communications cable* (tablas TAT, privados y Atlántico Sur), *TAT-8* | Hechos citados (año de servicio, amarres); trazado propio | Año de entrada en servicio. Trazado **esquemático** entre los amarres que nombra la fuente |
| `inet-hitos` Rótulos de año | 10 rótulos breves (1851, 1858 · 1866, 1870, 1902 ×2, ARPANET · 1969, TAT-8 · 1988, MAREA · 2018, SACS · 2018, Amitié · 2023) | con su cable | Las de cada cable | Hechos citados | Punto medio del trazado esquemático; MapLibre evita solapes. Sin fila de leyenda |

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

1. Mapa de TeleGeography: no comercial → fibra limitada al Atlántico con amarres citados.
2. Fibra en el Pacífico, el Índico, el Mediterráneo, Asia y África oriental: sin datos todavía.
3. TAT-9 a TAT-14, CANTAT-3, PTAT-1 y Havfrue: la fuente da estado o país, no el punto de amarre → no se dibujan.
4. Retiradas de fibra: solo consta TAT-8 (2002). Gemini y Columbus III se omiten (retirados, año sin fuente). AC-1, FLAG
   Atlantic-1 y Apollo se dibujan hasta 2026 porque la fuente no da retirada.
5. Telégrafo: solo 13 troncales; ni la red completa (miles de cables) ni los coaxiales telefónicos (TAT-1 1956…).
6. Trazado real de todos los cables: sin fuente libre.
7. ARPANET 1974–1983: los mapas BBN 1974–1977 existen (figs. 12–15 del mismo informe) pero no están digitalizados aquí;
   1978–1983 sin fuente libre localizada. Nodos renombrados (NOAA→DOCB, SAAC→SDAC, AFGWC→GWC) se mantienen con su primer nombre;
   segundos IMP en el mismo sitio (TIP de BBN, TIP de Ames, MIT-IPC) no se duplican.
8. Enlaces entre nodos ARPANET: no se dibujan.
9. Centros de datos y puntos de intercambio (IXP): ninguna fuente libre con fecha de apertura → no hay capa.

## 4. Hechos comprobados por la prueba

- 1969: exactamente 4 nodos (UCLA, SRI, UCSB, Utah) — BBN fig. 5, «The ARPANET in December 1969».
- Cable de 1858: visible en 1858, ausente en 1859 (funcionó unas tres semanas).
- TAT-8: visible en 1988, ausente en 2026 (retirado en 2002).
