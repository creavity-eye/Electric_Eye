# Viaje al espacio · base espacial y órbitas

«Contar la historia en el espacio»: la cámara sale del mapa, sube al globo y sigue al espacio real sin cortes. Tierra,
Luna, Marte y Sol a escala real de tamaño y distancia, en la posición de la fecha; estrellas reales; halo de atmósfera y
terminador día/noche; órbitas con su altura e inclinación reales y su fuente.

- Código: `src/espacio/` (API pública en `src/espacio/index.ts`). Servidor: `servidor/espacio.mjs`.
- Prueba: `node scripts/prueba-espacio-base.mjs` (en la puerta `scripts/noche/verificar.mjs`).
- Capturas: `docs/img/espacio/{globo,orbitas,luna,marte}-{16x9,9x16}-{es,en}.png`.

## Cómo se usa

| Dónde | Qué |
|---|---|
| Editor | Herramienta **✦ Espacio** (barra de herramientas): crea el viaje desde el cabezal con la vista actual. En el inspector: fecha UTC, paradas (Mapa, Globo, Órbitas de la Tierra, Tierra y Luna, Tierra y Marte), órbitas (con su color y trazo), segundos de viaje y de pausa, tiempo simulado, rótulos y leyenda, «Ajustar la duración al viaje». |
| Chat | «Cuéntalo desde el espacio», «sal al espacio y enseña la órbita de la ISS», «de Madrid a Marte»: el chat usa `viaje_al_espacio`. |
| MCP | `viaje_al_espacio`, `posicion_orbital` (elementos → posición), `efemerides_espacio` (distancias de una fecha). |

Paradas (`viaje`), en el orden que se den:

| Parada | Encuadre |
|---|---|
| `mapa` | La misma escala en m/píxel que la toma del proyecto en ese segundo (zoom de referencia sobre 540 px y campo vertical de 32,4°), cenital, con el norte girado por el rumbo: el fundido de entrada casa con el mapa. |
| `globo` | La Tierra ocupa el 72 % del lado menor, vista desde encima del punto de partida. |
| `orbitas` | Cabe la órbita geoestacionaria entera (42 164 km × 1,1), 29° por encima del ecuador. |
| `luna` | Tierra y Luna en la misma toma (la línea que las une, horizontal), 32° sobre el plano de la órbita lunar. |
| `marte` | El Sol en el centro y la órbita de Marte entera, 57° sobre la eclíptica, con la Tierra hacia la cámara. |

Entre paradas la distancia cambia en escala logarítmica y el punto mirado avanza al ritmo de la distancia (no se escapa
del cuadro); la dirección gira por el arco más corto. Todo es función del tiempo del proyecto: la vista previa y el vídeo
dan el mismo fotograma.

## Escena por capas y satélites reales

Cada capa se enciende en el inspector (**Capas**, ES/EN) o por MCP (`viaje_al_espacio`, campo `capas`) y se anima en la
línea de tiempo con su **Entra/Sale** (segundos desde el inicio del viaje, fundido de 0,6 s). Sin el campo `capas`
(proyectos antiguos) se ve como antes, sin satélites reales. Código: `src/espacio/capas.ts` y `src/espacio/satelites.ts`.

| Sección | Capas |
|---|---|
| Tierra | Día y noche (terminador de la fecha), nubes VIIRS, luces Black Marble, atmósfera |
| Órbitas de referencia | LEO · MEO · GEO (cáscaras con brillo de limbo y anillo GEO), cinturones de Van Allen (opcional) |
| Satélites reales | Estaciones (ISS, Tiangong con nombre, estela y órbita), Starlink (completo, ~10 600 puntos), OneWeb, GPS, Galileo, GLONASS, BeiDou (con sus órbitas), geoestacionarios, meteorológicos, científicos |
| Cielo | Luna, estrellas |
| Textos | Etiquetas, título y leyenda viva (una fila por clase con los grupos a la vista y su número), reloj de simulación (fecha y hora UTC simuladas en el antetítulo; velocidad = «Reloj: minutos simulados por segundo») |

- **Datos**: TLE de **CelesTrak (celestrak.org), Dr. T.S. Kelso**, grupos GP `stations`, `starlink`, `oneweb`, `gps-ops`,
  `galileo`, `glo-ops`, `beidou`, `geo`, `weather`, `science`. El servidor los sirve en `GET /api/espacio/tle?grupo=…`
  con caché de 6 h (`servidor/datos/tle/`, CelesTrak pide no bajar más de cada ~2 h); sin conexión, la última copia, y si
  no, la fechada del repositorio (`public/espacio/tle/*.json`, campo `descargado`). La leyenda cita la fuente y la fecha.
- **Propagación**: SGP4 con `satellite.js` (MIT). TEME → ECEF con el GMST → EQJ con los ejes de la Tierra de la fecha.
  Los anillos se muestrean en TEME y se giran con la matriz del cuadro: no derivan respecto al satélite (realineación GMST).
- **Tierra**: desde el 08-11-2026 la orientación es la del ecuador y equinoccio de la fecha (precesión + nutación) girado
  por el tiempo sidéreo aparente (astronomy-engine). El modelo IAU anterior (W = 190,147° + 360,9856235°·d) dejaba el
  meridiano a 0,58° (~64 km en el ecuador) del real; lo detectó la prueba de la ISS.
- **Regiones** (ESA, «Types of orbits»): LEO 160–2000 km; MEO de navegación 19 100 km (GLONASS) – 23 222 km (Galileo);
  GEO 35 786 km. **Van Allen** (NASA, Van Allen Probes): interior ~640–9600 km, exterior ~13 500–58 000 km, sobre las
  líneas de un dipolo inclinado (polo geomagnético norte ≈ 80,8° N, 72,7° O; NOAA NCEI, IGRF) — representación ilustrativa.
- **Prueba**: `node --experimental-strip-types scripts/prueba-espacio-capas.mjs [puerto]` (en la puerta): ISS escena vs
  SGP4 (< 0,05°), meridianos vs `ObserverVector`, altura e inclinación de la ISS, anillos a < 40 km del satélite a +0/+6/+24 h,
  Starlink completo, GPS y GEO a su altura, capas animadas, textos ES/EN; en el navegador, la ISS en su píxel, capas que
  cambian el cuadro y leyenda sin el otro idioma. Capturas: `docs/img/espacio/despues/` (antes: `docs/img/espacio/antes/`).

## API para otras ramas (lanzamiento, estaciones)

Importa siempre desde `src/espacio/index.ts`.

```ts
import {posicionOrbital, periodo, efemerides, camaraEspacial, ORBITAS, type ElementosOrbitales, type ObjetoOrbital} from './espacio';

// 1. Elementos orbitales → posición (km, marco ecuatorial J2000 centrado en la Tierra; eje Z = polo norte).
const iss: ElementosOrbitales = {altitud: 400, i: 51.6, raan: 130, anomaliaMedia: 0, epoca: Date.parse('2026-11-04T12:00Z')};
const p = posicionOrbital(iss, Date.parse('2026-11-04T12:30Z')); // [x, y, z] km
periodo(iss) / 60; // 92,6 min

// 2. Efemérides de una fecha (km, EQJ, geocéntricas) y orientación IAU de Tierra, Luna y Marte.
const ef = efemerides(new Date('2026-11-04T12:00Z'));
ef.luna; ef.marte; ef.sol; ef.tierra /* {x: meridiano 0, y, z: polo} */;
puntoSuperficie(ef.tierra, lon, lat, RADIO_TIERRA + altitud); // lon/lat/altura → EQJ

// 3. Cámara espacial: pose en el segundo t de un elemento espacio ({pos, objetivo, arriba} en km, EQJ).
const {pose} = camaraEspacial(proyecto, elemento, t, ancho / alto);
```

Para pintar un objeto propio en órbita sin código nuevo, añádelo al elemento: `objetos: [{id, nombre: {es, en}, color,
elementos}]` (sale con su traza, su punto, su rótulo y su fila en la leyenda). Por MCP, el mismo campo en
`viaje_al_espacio`. La rama de estaciones puede pasar aquí ISS y Tiangong con sus elementos (de un TLE) y la de lanzamiento
usar `puntoSuperficie` para el sitio y `posicionOrbital` para la órbita de destino y el acoplamiento.

Tipos: `CamposEspacio` y `ObjetoOrbital` en `src/espacio/tipos.ts` (el elemento es `ElemEspacio` en `src/proyecto.ts`).

## Fuentes de cada número

| Dato | Valor | Fuente |
|---|---|---|
| Radio medio de la Tierra | 6371,0 km | NASA NSSDCA, Earth Fact Sheet |
| Radio ecuatorial (base de las altitudes) | 6378,137 km | NASA NSSDCA, Earth Fact Sheet |
| Radio medio de la Luna | 1737,4 km | NASA NSSDCA, Moon Fact Sheet |
| Semieje de la órbita lunar | 384 400 km | NASA NSSDCA, Moon Fact Sheet (0,3844·10⁶ km) |
| Radio medio de Marte | 3389,5 km | NASA NSSDCA, Mars Fact Sheet |
| Semieje de Marte | 1,52366231 UA | NASA NSSDCA, Mars Fact Sheet (elementos J2000) |
| Radio del Sol | 695 700 km | IAU 2015, resolución B3 |
| μ Tierra | 398 600,4418 km³/s² | IERS Conventions 2010 (NASA: 0,39860·10⁶) |
| μ Sol | 1,32712440018·10¹¹ km³/s² | IAU 2009 |
| UA | 149 597 870,7 km | IAU 2012, resolución B2 |
| LEO | por debajo de 2000 km | ESA, «Types of orbits» |
| LEO de ejemplo | 550 km, 53° | FCC SAT-MOD-20200417-00037 (primera capa de Starlink) — ilustrativa |
| ISS | ~400 km (370–460 km), 51,6° | NASA, «International Space Station» (reference); NASA Earth Observatory, «Catalog of Earth Satellite Orbits» (51,6397°) |
| GEO | 35 786 km (42 164 km desde el centro) | ESA, «Types of orbits»; NASA Earth Observatory |
| Transferencia a la Luna | Hohmann 185 km → 384 400 km, ≈ 5,0 días | Vallado, *Fundamentals of Astrodynamics*, alg. 36 (cálculo). Apolo tardó ~3 días (trayectoria más rápida) |
| Transferencia a Marte | Hohmann 1 → 1,524 UA, ≈ 259 días | Vallado, alg. 36 (cálculo) |
| Posiciones de Sol, Luna y Marte | por fecha | astronomy-engine 2.1.19 (VSOP87, NOVAS, modelos IAU/WGCCRE), comprobado contra JPL Horizons el 04-11-2026: distancias a < 0,01 % y direcciones a < 0,01° |
| Rotación de Tierra, Luna y Marte | por fecha | IAU WGCCRE 2015 vía astronomy-engine `RotationAxis` |
| Estrellas | 9096, hasta mag. ~6,5 | Yale Bright Star Catalogue, 5.ª ed. revisada (Hoffleit y Warren 1991), copia NASA HEASARC `heasarc_bsc5p` |

## Qué es ilustrativo (marcado así en pantalla o aquí)

- Las **transferencias** son trayectorias típicas de Hohmann (línea discontinua y «trayectoria típica» en el rótulo): el
  apogeo cae donde está la Luna en la fecha y el perihelio en la Tierra; no son la ventana de lanzamiento real de esa fecha
  ni la trayectoria de una misión.
- El **plano orbital** (nodo ascendente) de LEO e ISS es ilustrativo: la altura y la inclinación son reales, la posición
  del satélite en la órbita no (para eso, TLE + SGP4; lo hará la rama de estaciones).
- Propagación kepleriana pura (sin J2 ni rozamiento).
- La rotación de la Tierra en el marco J2000 usa el polo de la fecha (IAU) pero las órbitas se dibujan en el ecuador J2000:
  la diferencia (precesión, ~0,35° en 2026) no se ve.
- La textura de Marte (NASA 3D Resources) no trae metadatos de georreferencia: se asume centrada en 0° de longitud como el
  resto; **sin verificar**. A escala real Marte mide menos de un píxel en las paradas donde aparece.
- Las **nubes** son las reales de un día fijo (20-10-2026, VIIRS); no cambian con la fecha de la escena. El relieve está
  exagerado ×18 (a escala real no se vería desde órbita) y el halo de la atmósfera se dibuja con una altura de escala de
  ~22 km (la real es ~8 km: a escala sería menor que un píxel en el globo en 1080p).
- Los **satélites de muestra** (4 en LEO, 3 en GEO, la ISS) se mueven a su velocidad real multiplicada por `velocidad`
  (lo indica el título: «tiempo ×600 (1 s = 10 min)»); su posición en la órbita es ilustrativa.
- Las órbitas que no caben en el cuadro (GEO en el plano del globo) no se dibujan: entran al alejarse la cámara y la
  leyenda solo lista las que están a la vista. El tramo que pasa por detrás de la Tierra se pinta atenuado y punteado.
- Exactitud medida: la órbita de la ISS (400 km = 6,3 % del radio) se mide en píxeles en el plano del globo contra una
  proyección independiente (±2 %). Que salga más del limbo que ese 6,3 % es perspectiva: la cámara está a ~48 000 km y el
  limbo visible de la Tierra es más pequeño que su radio.
- Tamaño del Sol y de los planetas a escala real; los cuerpos menores que unos píxeles llevan un círculo (lo dice la leyenda).

## Texturas y licencias

Ver `docs/CREDITOS.md`. Todas de la NASA (sin copyright en EE. UU.; las directrices de uso de medios de la NASA piden
atribución y no usar sus logotipos):

| Fichero | Origen |
|---|---|
| `public/espacio/tierra-color-8192.webp` | NASA Blue Marble NG (GIBS `BlueMarble_NextGeneration`), 8192×4096 |
| `public/espacio/tierra-aux-4096.webp` | R nubes VIIRS 20-10-2026 (GIBS), G agua MODIS (GIBS), B luces Black Marble 2016 (GIBS `VIIRS_Black_Marble`) |
| `public/espacio/tierra-relieve-4096.webp` | Normal del relieve de AWS Terrain Tiles z4 (SRTM/GMTED/ETOPO1). Se regeneran las tres con `scripts/espacio/texturas-tierra.py` |
| `public/espacio/luna-lroc-2048.jpg` | NASA SVS «CGI Moon Kit» (LRO LROC WAC, `svs.gsfc.nasa.gov/4720`, `lroc_color_poles_2k.tif`) |
| `public/espacio/marte-nasa-1440.jpg` | NASA 3D Resources (`github.com/nasa/NASA-3D-Resources`, «Images and Textures/Mars/Mars.jpg») |
| `public/espacio/estrellas-bsc5.json` | Yale BSC5 vía NASA HEASARC (catálogo de dominio público) |
