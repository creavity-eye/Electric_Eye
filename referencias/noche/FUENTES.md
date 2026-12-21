# Referentes de noche (estilos luces, noche y noche dramática)

Fotos de astronautas de la NASA (dominio público, NASA Image and Video Library / Gateway to Astronaut Photography of
Earth) y teselas del Black Marble 2016 (NASA, VIIRS, servido por GIBS, sin restricciones de uso). Descargados el
15-11-2026 para el encargo `docs/noche/tareas/estilos-noche-z10.md`. Medidos con `execution/medir_noche.py` (mismas
definiciones que el cazador) y `execution/detector_bache.py`.

| Archivo | Qué muestra | Fuente |
|---|---|---|
| `iss035-e-8056-nueva-york-2013.jpg` | Nueva York de noche, 400 mm, 23-03-2013: trama de calles de sodio ámbar, parques y agua negros | NASA, ISS035-E-008056 · https://images.nasa.gov/details/iss035e008056 |
| `iss053-e-239527-nueva-york-2017.jpg` | Nueva York, 23-11-2017: los cinco distritos, luz LED más blanca | NASA, ISS053-E-239527 · https://images.nasa.gov/details/iss053e239527 |
| `iss064-e-16772-nueva-york-2020.jpg` | Nueva York y Nueva Jersey, 30-12-2020, desde 263 mi sobre Pensilvania | NASA, ISS064-E-16772 · https://images.nasa.gov/details/iss064e016772 |
| `iss023-e-29061-marsella-alpes-luna.jpg` | Turín, Lyon y Marsella con luna llena (28-04-2010): reflejo de la luna en el mar y relieve de los Alpes a la luz de la luna | NASA, ISS023-E-029061 · https://images.nasa.gov/details/iss023e029061 |
| `iss023-e-29061-tierra-luna-recorte.jpg` | Recorte (x 900–1250, y 600–830 del medio de 1280 px) de la tierra sin luces a la luz de la luna, lejos de ella | idem |
| `black-marble-<sitio>-L8.jpg` | Black Marble 2016 a su resolución (nivel 8 de GIBS, ~500 m/px; 1920×1080 = el cuadro z6 del barrido, aquí reducido a 960) centrado en Nueva York, Marsella, Cusco y la selva del Congo (23,6° E, 0,2° N) | NASA GIBS, capa `VIIRS_Black_Marble`, 2016-01-01, `GoogleMapsCompatible_Level8` |

También consultada (no guardada): ISS029-E-005352 (costa del Congo de noche con exposición larga a la luz de la luna:
nubes y tierra visibles) y la capa de GIBS `VIIRS_Night_Lights` (solo luces, blanca con transparencia).

## Lo que enseñan (medido, 15-11-2026)

| Medida (`medir_noche.py`) | ISS Nueva York 2013 / 2017 / 2020 | Black Marble Nueva York ×1 | Black Marble Nueva York ×16 (= z10) | Black Marble Congo ×1 | Tierra a la luz de la luna (ISS023) |
|---|---|---|---|---|---|
| Luminancia media | 0,25 / 0,14 / 0,17 | 0,13 | 0,94 | 0,044 | 0,034 |
| Encendido (% del cuadro) | 13,5 / 17,3 / 9,4 | 13,6 | 0 (todo quemado) | 0,01 | 0,05 |
| R/B de lo encendido | 1,78 (sodio) / 1,21 / 1,06 (LED) | 1,35 | — | — | — |
| Detalle fino en lo encendido (\|Laplaciano\|×100) | 17,5 / 21,6 / 47,2 | 24,6 | — | — | — |
| Quemado (> 0,95) | 0,2 % / 0 / 0 | 1,8 % | 77 % | 0 | 0 |
| Celdas planas (8×8) | 9 % / 8 % / 2 % | 30 % | 41 % | 98 % | 72 % |

1. **El Black Marble no se amplía más allá de su dato.** A su resolución es la referencia (z6 del barrido); ×16 (z10)
   quema el centro de Nueva York a blanco. De cerca, la luz sale de las calles de OpenStreetMap (`src/luces-noche.ts`),
   con el color de lo encendido entre el sodio de 2013 y el LED de 2020 (R/B 1,1–1,4).
2. **Lo que no tiene luces es oscuro y casi liso de verdad.** El Black Marble del Congo (su propia luna: 0,044, 98 % de
   celdas planas) y la tierra a la luz de la luna llena de ISS023 (desviación por bloques 0,011, bajo el umbral de 0,02
   del detector de «plano»). El detector lo sabe (`--noche`, `noche_sin_luces`), salvo si hay una ciudad grande en cuadro
   a escala de ciudad.
3. **La luna enseña el relieve.** En ISS023 la tierra iluminada por la luna llena tiene relieve y luminancia ~0,12 sin
   color: la luna de los estilos de noche es la foto real del suelo (EOX Sentinel-2) en gris a esa ganancia.

Lo que queda por debajo de la referencia: a z10 lo encendido es el 2–10 % del cuadro (ISS: 9–17 %). La tesela de
OpenMapTiles a z10 no trae las calles de barrio (llegan a z13), que en las fotos de la ISS son la mayor parte de la luz.

## Grano de la luz urbana (17-11)

A escala de región la ciudad de las fotos de la ISS no es un plano de calles: es un grano de puntos (farolas, focos de naves,
aparcamientos y playas de vías) sobre el que se adivina la trama de las calles, con barrios de sodio ámbar y de LED blanco.
`execution/medir_noche.py` mide la coherencia del tensor de estructura de lo encendido (1 = rayas, 0 = puntos):

| Medida | ISS 2013 / 2017 / 2020 | Luz de calles continuas (16-11) |
|---|---|---|
| Coherencia de lo encendido | 0,49 / 0,44 / 0,39 | 0,68 (cuadro real) · 0,81 (tesela sola) |
| Ámbar (R/B ≥ 1,6) entre lo encendido | 65 % / 8 % / 1 % | — (un solo color crema) |
| Color medio | ámbar (199, 162, 88) · blanco de focos (193, 197, 176) en 2013; blanco LED (130, 129, 125) en 2020 | (244, 213, 174) |

Esos tres colores son los de `servidor/luces-teselas.mjs` (COLOR_SODIO, COLOR_FOCO, COLOR_LED).

## Núcleo de la ciudad y sodio de 2013 (17-11, encargo noche-encendido)

El Black Marble 2016 está **saturado** (255) en toda el área de Nueva York: Midtown, Queens, Newark y Long Island dan lo
mismo; también `VIIRS_Night_Lights` y `VIIRS_CityLights_2012` de GIBS, y la radiancia diaria de GIBS
(`VIIRS_SNPP_DayNightBand_At_Sensor_Radiance`, `…GapFilled_BRDF_Corrected…`) topa en 38,2 nW/cm²·sr en su paleta. Para el
núcleo se usa el volumen construido:

| Archivo | Qué es | Fuente |
|---|---|---|
| `servidor/datos/volumen-ghsl/f*c*.png` + `indice.json` | Volumen construido por celda de 30″ (~1 km), log2 con 8 pasos por octava, 0 bajo 3·10⁵ m³ (3,4 MB, 252 losas de 10°) | GHS-BUILT-V R2023A, época 2020, 4326 30ss (JRC, © UE, **CC BY 4.0**, doi:10.2905/7A71FB2A-D9BB-4C2E-8DD1-F6E2D1B79B0A), `execution/preparar_volumen_ghsl.py` |

Medido (17-11): en las celdas con el Black Marble en su techo (≥ 0,99) de Nueva York, Marsella, París, Madrid, Bogotá y
Wichita (21 567), el volumen tiene mediana 2,6 M m³/km² y p95 6,3 (Midtown 13,7; Brooklyn de casas 5,8–6,8; Long Island
2,1). Lo que pasa de 6,3 es el núcleo (`VOL_NUCLEO`, `servidor/luces-teselas.mjs`).

Distribución de la ciudad en las fotos (`medir_noche.py --mpx=45`: cuantiles 25/50/75/90/95/99 de la luminancia donde la
energía media a 1 km pasa de su p40; núcleo = p90 y p99 de esa energía sobre su mediana; ámbar = R/B ≥ 1,6 en lo encendido):

| | ciudad_q | núcleo p90 / p99 | ámbar |
|---|---|---|---|
| ISS035-E-8056 (2013, sodio) | 0,22 / 0,35 / 0,52 / 0,67 / 0,76 / 0,89 | ×2,05 / ×3,2 | 65 % |
| ISS053-E-239527 (2017) | 0,08 / 0,15 / 0,27 / 0,42 / 0,53 / 0,73 | ×2,99 / ×5,2 | 8 % |
| ISS064-E-16772 (2020, LED) | 0,11 / 0,17 / 0,28 / 0,43 / 0,53 / 0,75 | ×2,09 / ×3,8 | 1 % |

«luces» se calibra con 2020 (y su mezcla de barrios) y «noche dramática» (variante `sodio`) con 2013.

## En el mismo encuadre (23-11, encargo noche-luz-iss)

«Lo encendido» (> 0,25 y > 3 × la mediana del cuadro) depende del encuadre: ISS035-E-8056 tiene un 30 % de agua negra
(mediana 0,18) y el cuadro del barrido de Nueva York es casi todo ciudad (0,23–0,26), así que el «3 % frente al 13 %» del
navegador era el encuadre, no la luz. `execution/encuadre_iss.py` lleva la foto al suelo de un fotograma EN PLANTA
(`EE_GLOBAL_INCL=0`; semejanza con los puntos de control de `georreferencia.json`: punta de la Batería y lados sur y norte de
Central Park, residuo 8 px en ISS035 y 1 px en ISS064, ±150–250 m) y recorta los dos igual. Medido con
`medir_noche.py --mpx=<m/px del recorte reducido a 960> --umbral=<3 × la mediana de la foto entera>`:

| Nueva York z10 (navegador, en planta) | media | ciudad 25/50/75/90/95/99 | > umbral | negro | grano | R/B por franja 0,05–0,1 / 0,1–0,2 / 0,2–0,35 / 0,35–0,5 / 0,5–0,7 / > 0,7 |
|---|---|---|---|---|---|---|
| ISS035-E-8056 (2013) | 0,354 | 0,37/0,47/0,60/0,72/0,78/0,88 | 22 % (> 0,54) | 0,6 % | 1,23 | 0,93 / 1,67 / 3,18 / 2,86 / 2,12 / 1,50 |
| noche dramática antes | 0,300 | 0,28/0,39/0,54/0,69/0,76/0,82 | 15 % | 5,3 % | 1,23 | 1,52 / 1,79 / 1,88 / 1,84 / 1,74 / 1,61 |
| noche dramática después | 0,363 | 0,40/0,46/0,57/0,69/0,75/0,85 | 19 % | 0 | 1,16 | 0,91 / 1,95 / 3,00 / 3,04 / 2,30 / 1,52 |
| ISS064-E-16772 (2020) | 0,214 | 0,17/0,24/0,34/0,45/0,53/0,68 | 13 % (> 0,36) | 0 | 1,41 | 0,93 / 1,08 / 1,10 / 1,08 / 1,07 / 1,03 |
| luces antes | 0,219 | 0,18/0,26/0,40/0,55/0,65/0,77 | 19 % | 19 % | 1,44 | 1,42 / 1,43 / 1,33 / 1,25 / 1,20 / 1,15 |
| luces después | 0,211 | 0,18/0,23/0,33/0,46/0,56/0,71 | 13 % | 0 | 1,37 | 0,97 / 1,27 / 1,26 / 1,21 / 1,17 / 1,14 |

La curva de color de la cámara (mediana por franja de ISS035): el azul del sodio casi no entra hasta 0,25 de luminancia
((96, 68, 22): R/B 4,4) y el rojo y el verde se saturan antes que el azul, así que lo claro blanquea ((239, 223, 178) a 0,85).
Es la respuesta por canal (`CANAL_SODIO` en `servidor/luces-teselas.mjs`). El piso de lo oscuro bajo la ciudad y en el agua
junto a ella es (20, 17, 20) (`PISO_AIRE`): con la cámara expuesta para las luces nada sale negro. «luces» queda más cálida
que ISS064 (R/B 1,2–1,3 frente a 1,1) a propósito: es la mezcla de sodio y LED por barrios entre 2013 y 2020.

### Midtown en el mismo suelo (21-12, encargo midtown-chispas)

Cajas de 44 px (2,5 km) del encuadre de Nueva York a z10 en planta (`execution/encuadre_iss.py`, `medir_noche.py --caja`):
fracción blanca (L > 0,45 y R/B < 1,3) y color mediano del blanco. El blanco de ISS035 está en Midtown y algo en el Distrito
Financiero; el Upper East Side residencial es ámbar. El dato que lo separa es el volumen construido NO residencial de GHSL
(GHS-BUILT-V NRES R2023A 2020, 30″, JRC, CC BY 4.0, doi:10.2905/7A71FB2A-D9BB-4C2E-8DD1-F6E2D1B79B0A;
`servidor/datos/volumen-ghsl-nres`, `execution/preparar_volumen_ghsl.py --nres`): Midtown 5,2–6,7 M m³/km², Distrito
Financiero 2,6, Long Island City 3,2, Upper East Side 0,5, Chelsea 0,95 (el total: 11–13, 6,4–10, 6,2, 9,8, 8,5).

| Navegador, en planta | Midtown | color de su blanco | Upper East Side | Distrito Financiero | blanco de la ciudad | placa z10 / z12 |
|---|---|---|---|---|---|---|
| ISS035-E-8056 (2013) | 0,51 | 205, 204, 186 | 0,024 | 0,146 | 0,058 | 0,0015 |
| antes (volumen total) | 0,31 | 232, 222, 192 | 0,088 | 0,059 | 0,055 | 0,0002 / 0,0012 |
| después (no residencial) | 0,55 | 208, 204, 187 | 0,017 | 0,073 | 0,059 | 0,0003 / 0,0013 |
