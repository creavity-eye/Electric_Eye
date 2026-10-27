<div align="center">

# ⚡ Electric Eye

**Mapas animados de geopolítica, dirigidos hablando.**
Escribes lo que quieres contar; Claude monta el mapa en 3D, lo revisa y exporta el vídeo.

**Español** · [English](README.en.md)

[![Compilar](https://github.com/TimothyArcher90/Electric_Eye/actions/workflows/compilar.yml/badge.svg)](https://github.com/TimothyArcher90/Electric_Eye/actions/workflows/compilar.yml)
![Licencia MIT](https://img.shields.io/badge/licencia-MIT-6b5b4b)
![Windows · macOS · Linux](https://img.shields.io/badge/Windows%20·%20macOS%20·%20Linux-Edge%20o%20Chrome-8c5a3c)
![MapLibre + Three.js](https://img.shields.io/badge/MapLibre%20%2B%20Three.js-3D-5c844e)
![Claude](https://img.shields.io/badge/dirigido%20por-Claude-cb8c5b)

<img src="public/marca/logo.svg" alt="" width="96"><br><br>
<img src="docs/img/portada.jpg" alt="Electric Eye: mapa de atlas en 3D con piezas militares" width="100%">

</div>

Electric Eye es un editor local de mapas animados en el registro de los documentales de geopolítica, con
**[CaspianReport](https://www.youtube.com/@CaspianReport)** como referencia principal: atlas inclinado en 3D, relieve
grabado, mar en terrazas, países que se iluminan, frentes que avanzan, **fichas, peanas, buques, tanques, aviones y
drones en 3D de verdad**, tráfico marítimo, tramas de zonas en disputa, títulos y archivo en marco de televisor
antiguo. Exporta MP4 (16:9 o Reel 9:16) y PNG.

**Se dirige desde su chat.** Abres Electric Eye, escribes la pieza y Claude la construye delante de ti, la revisa con
vistas previas, la exporta en segundo plano y pasa un control de calidad al vídeo.

## Novedades (24-10-2026)

- **Batallas históricas**: la plantilla «Batalla histórica» trae **Cannas (216 a. C.), Gaugamela (331 a. C.), Hastings
  (1066) y Waterloo (1815)**, con nota 10 en 16:9 y 9:16: fronteras de época elegibles, envolvimientos con flechas
  antiguas y cifras de las fuentes clásicas marcadas con «≈».
- **Piezas de época**: 26 piezas 3D teñidas con el bando (Antigüedad, Edad Media, Edad Moderna y estandartes) más las
  nuevas de esta semana: muro de escudos, carro falcado, coraceros e infantería de línea británica.
- **Datos con fuente automática**: ninguna cifra en pantalla sale de memoria. La herramienta MCP `dato_con_fuente` la pide
  a una API abierta (Banco Mundial, Wikidata, EIA, R4V, ACNUR) y devuelve cifra, fuente y fecha; el revisor bloquea una
  cifra sin fuente registrada.
- **Encuadre 9:16 de países, épocas y personajes**: la cámara vertical encuadra con la forma real de la zona, y hay
  hojas 16:9 y 9:16 de mapas de época y de cinco líderes (plantilla «Perfil de líder»).

<table>
<tr>
<td colspan="2"><img src="docs/img/plantilla-batalla-historica-16x9.jpg" alt="Cannas, 216 a. C., en la plantilla Batalla histórica"></td>
</tr>
<tr><td colspan="2" align="center"><sub>Cannas en 16:9: envolvimiento, cifras de Polibio y Livio con «≈»</sub></td></tr>
<tr>
<td width="50%"><img src="docs/img/piezas-batallas-waterloo-16x9-antes-despues.jpg" alt="Waterloo antes y después de las piezas de época"></td>
<td width="50%"><img src="docs/img/piezas-batallas-hastings-16x9-antes-despues.jpg" alt="Hastings antes y después de las piezas de época"></td>
</tr>
<tr>
<td align="center"><sub>Waterloo: coraceros e infantería de línea</sub></td>
<td align="center"><sub>Hastings: muro de escudos</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/piezas-batallas-gaugamela-16x9-antes-despues.jpg" alt="Gaugamela antes y después de las piezas de época"></td>
<td width="50%"><img src="docs/img/ejercitos-batallas.jpg" alt="Ejércitos de época en el mapa"></td>
</tr>
<tr>
<td align="center"><sub>Gaugamela: carro falcado</sub></td>
<td align="center"><sub>Piezas de época teñidas con el bando</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/d-vertical/iran-despues.jpg" alt="Irán en 9:16 con el encuadre nuevo y la cifra de la EIA"></td>
<td width="50%"><img src="docs/img/personaje-cinco-9x16.jpg" alt="Cinco líderes en 9:16"></td>
</tr>
<tr>
<td align="center"><sub>Irán 9:16: encuadre con la forma del país y cifra con fuente (EIA)</sub></td>
<td align="center"><sub>Perfil de líder en 9:16</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/epoca-muestra-9x16.jpg" alt="Mapa de época en 9:16"></td>
<td width="50%"><img src="docs/img/plantilla-batalla-historica-9x16.jpg" alt="Cannas en 9:16"></td>
</tr>
<tr>
<td align="center"><sub>Mapa de época en 9:16</sub></td>
<td align="center"><sub>Cannas en 9:16, más cenital</sub></td>
</tr>
</table>

## Novedades (18-10-2026)

- **Segunda prueba completa, tras la ronda 5**: las **547 piezas** del catálogo (80 monumentos nuevos incluidos) colocadas de
  nuevo una a una en el editor (0 errores de consola, 0 NaN, tamaños coherentes con sus metros, pintura por país y rotores),
  más los cinco escenarios nuevos en 16:9 y 9:16, Brasil sin caras planas, rutas, cables, ductos, estrechos y bases, el frente
  de Ucrania, el combate urbano, Florencia y París de noche y los pedidos de chat de punta a punta
  ([informe pieza a pieza](docs/diagnosticos/qa-catalogo-2.md)).

<table>
<tr>
<td width="50%"><img src="docs/img/qa-catalogo-2-extremos.jpg" alt="Brasil sin caras planas, rutas, cables, ductos, estrechos, bases y frente de Ucrania"></td>
<td width="50%"><img src="docs/img/qa-catalogo-2-escenarios-ormuz-flota.jpg" alt="Escenario de Ormuz en 16:9 y 9:16"></td>
</tr>
<tr>
<td align="center"><sub>Brasil (zoom 2, inclinación 58°), rutas, bases y frente: sin avisos ni errores de consola</sub></td>
<td align="center"><sub>Escenarios nuevos en 16:9 y 9:16 con el motor del render</sub></td>
</tr>
</table>

## Novedades (17-10-2026)

- **Catálogo 3D de 547 piezas**: helicópteros, drones y defensas antiaéreas con rotores que giran; armadas, fuerzas
  terrestres y misiles de cada país (Arleigh Burke Flight III, Ford, Juan Carlos I, K9, VT-4, CV90, silos y TEL…), con
  la pintura de quien los usa ([Arsenal por país](#arsenal-por-país) · [cuadro completo](docs/CATALOGO-3D.md)).
- **Ciudad 3D con edificios de verdad**: sombras del sol real, fachadas con ventanas, tejados con forma, hora dorada y
  noche; y **vida de calle**: tráfico, peatones, suelo, agua y árboles ([Ciudades](#ciudades)).
- **Prueba de todo el catálogo en el editor**: las piezas colocadas una a una (427 en la primera pasada; 547 en la segunda) sobre el mapa (construcción, tamaño
  frente a sus metros, pintura por país y giro de rotores) y tres pedidos de chat de punta a punta sin avisos
  ([informe](docs/diagnosticos/qa-catalogo.md)).

## Novedades (16-10-2026)

- **Catálogo 3D único** (274 piezas ese día): arsenal por país (aviones, blindados, buques, misiles y defensas con la
  pintura de quien los usa), 60 monumentos en su sitio, economía civil y un kit urbano de 49 piezas. Se piden por su
  nombre en el chat ([Catálogo 3D](#catálogo-3d)).
- **100 ciudades en 2D y 3D** y pestaña **Ciudades**: «plano de París» o «Tokio en 3D» bajan del atlas a las calles
  reales, con la ciudad 3D profesional (fachadas por región, árboles, muelles y monumentos) ([Ciudades](#ciudades)).
- **Misión de Starship completa** a escala de mapa: despegue, separación en caliente, captura por la torre, reingreso y
  amerizaje, con **cámara de seguimiento** a la altitud del vehículo y un vídeo de 30 s ([Starship](#starship)).
- **Ataques e interceptación**: balístico, crucero, impacto y Cúpula de Hierro con sus Tamir, con un vídeo nuevo del
  ataque de Irán a Israel renderizado por el propio motor ([Ataques e interceptación](#ataques-e-interceptación)).
- **18 escenarios listos para abrir**, en 16:9 y 9:16, con cinco nuevos que usan piezas 3D reales de cada bando:
  *Bloqueo de Taiwán*, *Ormuz*, *El frente de Ucrania*, *Corea* y *Mar de China Meridional* ([Galería de escenarios](#galería-de-escenarios)).
- **Colores de bloque**: carmesí comunista y azul occidental, con tres tonos cada uno; China siempre en rojo y Rusia
  deja el rojo el 26-12-1991 ([Colores de bloque](#colores-de-bloque)).
- **Épocas con fronteras históricas** (de 3000 a. C. a 1994, 46 instantáneas; selector «Época» en la barra) con transición animada entre años, y
  frente de Ucrania con datos de DeepStateMap (hasta el 17-10-2026) y una serie de fuente libre (Perelik oficial de Ucrania + OCHA) de contraste.
- **Foco y rótulos estables**: los nombres se deciden una vez por plano, entran y salen con fundido, quedan dentro de
  su país y fuera de la zona desenfocada; solo las capitales de la historia.
- **Render más rápido**: el mapa se pinta una vez por fotograma (4–5 veces menos de tiempo por fotograma sin tarjeta
  gráfica, mismos píxeles) y botón **Borrador** (720p, sin supermuestreo) para revisar antes del render final.
- **Chat más rápido**: espera del render sin consultas en bucle, vistas previas en lote, entrega en la 2.ª versión si
  ya cumple y **modo rápido** («hazlo rápido»: una versión y, si hace falta, una corrección).
- **Revisor con nota de dirección** de 0 a 10 y tres deberes por versión; detecta rótulos cortados en todos los textos.

Detalle en el [historial de cambios](CHANGELOG.md) y en el
[informe de la tercera noche](docs/diagnosticos/2026-10-16-noche-3.md).

## Plantillas de pedido

El desplegable «Plantillas» del chat (public/plantillas-chat.json) rellena el cuadro con un pedido de ejemplo; el chat
recibe cada receta en sus instrucciones y el conector la da con `plantillas_de_pedido`. Además de ataque, naval,
frente, ciudad y Starship hay cinco con versión 16:9 y 9:16, campos rellenables y planos de cine con nombre: ruta
comercial / cuello de botella (Bab el-Mandeb y el desvío por el Cabo), antes / después (Polonia 1938 → 1945), ranking de
países (gasto militar, SIPRI), crisis humanitaria / desplazamiento (éxodo venezolano, R4V) y recursos y energía (gas
ruso, Global Energy Monitor). Prueba de punta a punta: `node scripts/plantillas/prueba-plantillas-a.mjs` (hojas en
docs/img/plantilla-<id>-{16x9,9x16}.jpg).

## Reels narrativos de 90 s

`plantilla_reel` (conector y chat; botón «🎬 Reel de 90 s» del chat del editor; servidor/plantilla-reel.mjs) monta un
reel 9:16 de 90 s con la estructura de docs/REELS-CINE.md §4: gancho 0–3 s, contexto 3–18, desarrollo 18–58, giro
58–72, consecuencia 72–82 y cierre 82–90, en 27 planos de cine (servidor/planos-cine.mjs) y con cada texto en pantalla lo
que tarda en leerse. El revisor comprueba además (§6.4, puntos 3–5) que ningún texto de pantalla cruce de plano sin
motivo, que cada plano lleve como mucho 3 palabras de pantalla por segundo y que nada nuevo entre en los últimos 0,8 s.
Muestras (scripts/reel-maestro/, un fotograma por plano):

![Irán](docs/img/reel-maestro-iran-hoja.jpg)
![Taiwán](docs/img/reel-maestro-taiwan-hoja.jpg)
![Ucrania](docs/img/reel-maestro-ucrania-hoja.jpg)

## Galería de escenarios

La pestaña **Escenarios** del editor abre cualquiera de estas piezas en 16:9 o 9:16, lista para editar o
renderizar. Cada una trae sus fuentes y sus avisos de verificación
([`public/escenarios/indice.json`](public/escenarios/indice.json)).

<table>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/mundo-2026-h.jpg" alt="El mundo en 2026" width="260"><br><sub>01</sub> <b>El mundo en 2026</b><br><sub>Cinco estrechos sostienen el comercio mundial</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/urss-vs-eeuu-h.jpg" alt="URSS contra EE. UU." width="260"><br><sub>02</sub> <b>URSS contra EE. UU.</b><br><sub>Cuarenta años de pulso, 1947–1991</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/china-vs-eeuu-h.jpg" alt="China contra EE. UU." width="260"><br><sub>03</sub> <b>China contra EE. UU.</b><br><sub>La batalla por el Pacífico occidental</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/iran-h.jpg" alt="Irán" width="260"><br><sub>04</sub> <b>Irán</b><br><sub>El escudo roto y la llave de Ormuz</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/taiwan-h.jpg" alt="Taiwán" width="260"><br><sub>05</sub> <b>Taiwán</b><br><sub>130 kilómetros de agua</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/guerra-fria-1945-h.jpg" alt="Europa, 1945" width="260"><br><sub>06</sub> <b>Europa, 1945</b><br><sub>Donde se paró la guerra empezó otra</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/primera-guerra-mundial-h.jpg" alt="1914" width="260"><br><sub>07</sub> <b>1914</b><br><sub>La guerra que nadie supo parar</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/segunda-guerra-mundial-h.jpg" alt="1939–1945" width="260"><br><sub>08</sub> <b>1939–1945</b><br><sub>La guerra que se decidió en el Este</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/vietnam-1956-h.jpg" alt="Vietnam, 1956" width="260"><br><sub>09</sub> <b>Vietnam, 1956</b><br><sub>Las elecciones que nunca llegaron</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/ucrania-1945-h.jpg" alt="Ucrania, 1945" width="260"><br><sub>10</sub> <b>Ucrania, 1945</b><br><sub>Las fronteras que dibujó la guerra</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/ucrania-2026-h.jpg" alt="Ucrania, 2026" width="260"><br><sub>11</sub> <b>Ucrania, 2026</b><br><sub>Una guerra por kilómetros</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/guerra-fria-1991-h.jpg" alt="La Guerra Fría, 1991" width="260"><br><sub>12</sub> <b>La Guerra Fría, 1991</b><br><sub>El año en que terminó</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/urss-1991-h.jpg" alt="La Unión Soviética, 1991" width="260"><br><sub>13</sub> <b>La Unión Soviética, 1991</b><br><sub>Quince repúblicas, un último año</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/bloqueo-taiwan-h.jpg" alt="Bloqueo de Taiwán" width="260"><br><sub>14</sub> <b>Bloqueo de Taiwán · <i>nuevo</i></b><br><sub>Cómo se cerraría la isla, pieza a pieza</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/ormuz-flota-h.jpg" alt="Ormuz" width="260"><br><sub>15</sub> <b>Ormuz · <i>nuevo</i></b><br><sub>La flota, los drones y el paso del petróleo</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/frente-ucrania-h.jpg" alt="El frente de Ucrania" width="260"><br><sub>16</sub> <b>El frente de Ucrania · <i>nuevo</i></b><br><sub>Carros, artillería y drones en el Donbás</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/corea-fuego-h.jpg" alt="Corea" width="260"><br><sub>17</sub> <b>Corea · <i>nuevo</i></b><br><sub>Misiles al norte, carros y artillería al sur</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/mar-china-meridional-h.jpg" alt="Mar de China Meridional" width="260"><br><sub>18</sub> <b>Mar de China Meridional · <i>nuevo</i></b><br><sub>Arrecifes, bases y buques en disputa</sub></td>
</tr>
</table>

<p align="center">
<img src="public/escenarios/mini/bloqueo-taiwan-v.jpg" alt="Bloqueo de Taiwán (9:16)" width="120">
<img src="public/escenarios/mini/ormuz-flota-v.jpg" alt="Ormuz (9:16)" width="120">
<img src="public/escenarios/mini/frente-ucrania-v.jpg" alt="El frente de Ucrania (9:16)" width="120">
<img src="public/escenarios/mini/corea-fuego-v.jpg" alt="Corea (9:16)" width="120">
<img src="public/escenarios/mini/mar-china-meridional-v.jpg" alt="Mar de China Meridional (9:16)" width="120">
<img src="public/escenarios/mini/ucrania-2026-v.jpg" alt="Ucrania, 2026 (9:16)" width="120">
<img src="public/escenarios/mini/iran-v.jpg" alt="Irán (9:16)" width="120">
<img src="public/escenarios/mini/taiwan-v.jpg" alt="Taiwán (9:16)" width="120">
<img src="public/escenarios/mini/vietnam-1956-v.jpg" alt="Vietnam, 1956 (9:16)" width="120">
</p>

<p align="center"><sub>Algunas versiones verticales (Reel 9:16).</sub></p>

### Escenarios con piezas 3D de cada bando

Cinco piezas nuevas usan el arsenal del catálogo con la **pintura de su país** (Type 055 y Fujian chinos, F-16V y Hai Kun
taiwaneses, el enjambre de lanchas del CGRI, Leopard 2, Bradley, HIMARS y Bohdana frente a T-90M, TOS-1A, Iskander y Lancet, KN-23 y Hwasong-18 frente a K2, K9 y KM-SAM, FA-50 y BrahMos filipinos…). Las posiciones son esquemáticas (ningún
ejército publica sus despliegues) y cada cifra de pantalla está medida sobre los datos del repositorio o lleva su fuente.
Revisor sin avisos y nota de dirección 10/10 en los 36 proyectos nuevos; fotogramas revisados uno a uno en 16:9 y 9:16:

<img src="docs/img/escenarios-muestra-bloqueo-taiwan.jpg" alt="Bloqueo de Taiwán: misiles, cerco naval, J-20 frente a F-16V, Sky Bow y Hai Kun" width="100%">
<img src="docs/img/escenarios-muestra-ormuz-flota.jpg" alt="Ormuz: tráfico, enjambre del CGRI, Shahed y Kheibar Shekan, flota de EE. UU." width="100%">
<img src="docs/img/escenarios-muestra-corea-fuego.jpg" alt="Corea: KN-23 y Hwasong-18, K2 y K9, KM-SAM" width="100%">
<img src="docs/img/escenarios-muestra-mar-china-meridional.jpg" alt="Mar de China Meridional: arrecifes, Type 055, FA-50 y BrahMos, Gepard y destructor" width="100%">

### La Guerra Fría, 1991

<img src="docs/img/guerra-fria-1991.gif" alt="La Guerra Fría, 1991: del Muro a la disolución de la URSS" width="100%">

Del Muro de Berlín (9-11-1989) a la disolución de la URSS (26-12-1991): épocas con fronteras históricas, colores de
bloque y Rusia en gris pardo tras la disolución. Fotogramas de la pieza a 2,5 · 6 · 9 · 12 · 18 · 24 · 30 · 33 s:

<img src="docs/img/guerra-fria-1991-secuencia.jpg" alt="Secuencia de fotogramas de La Guerra Fría, 1991" width="100%">

### Colores de bloque

<img src="docs/img/colores-de-bloque.png" alt="Colores de bloque de Electric Eye" width="100%">

En la Guerra Fría y en cualquier pieza de bloques, **rojos frente a azules**, no naranja y verde: el tono más oscuro
es la potencia, el medio sus aliados y el claro su esfera de influencia. Cuba, Corea del Norte, Vietnam y Laos van en
`comunista_aliado`. Los colores de conflicto (`adversario`, `aliado`, `bloque`) y los grises siguen para el resto de
piezas. Tabla completa en la [guía de dirección](servidor/guia-de-direccion.md).

## Piezas hechas desde el chat

Todo lo que aparece aquí salió de la propia plataforma: un prompt en el chat → el equipo de agentes dirige → render
en segundo plano → control de calidad. Los prompts exactos están en [Prompts de ejemplo](#prompts-de-ejemplo).
Estos vídeos se renderizaron en una máquina **sin tarjeta gráfica**, a 1280×720 y 15 fps; en un PC con tarjeta
gráfica salen a 1920×1080 y 30 fps.

| | |
|:---:|:---:|
| <img src="docs/img/iran.gif" width="100%"><br>**Irán en guerra** | <img src="docs/img/venezuela.gif" width="100%"><br>**Venezuela: el asedio** |
| <img src="docs/img/guerrillas.gif" width="100%"><br>**La guerra de las guerrillas** | <img src="docs/img/malaca.gif" width="100%"><br>**El estrecho de Malaca** |

<details>
<summary><b>Fotogramas a resolución completa</b></summary>

<img src="docs/img/iran.jpg" width="100%">
<img src="docs/img/venezuela.jpg" width="100%">
<img src="docs/img/guerrillas.jpg" width="100%">
<img src="docs/img/malaca.jpg" width="100%">

</details>

### Así se trabaja

<img src="docs/img/editor.jpg" alt="Editor de Electric Eye con el chat" width="100%">

El editor con una pieza abierta: estilos a la izquierda, el mapa en el centro, la línea de tiempo abajo y el **chat
con Claude** a la derecha. Cada pieza se guarda sola en su carpeta con fecha; el botón **Trabajos** las lista:

<img src="docs/img/editor-trabajos.jpg" alt="Panel de trabajos anteriores" width="100%">

### Tierra de noche

<img src="docs/img/tierra-de-noche.jpg" alt="Venezuela de noche, antes y después de un apagón" width="100%">

Estilo **Tierra de noche (luces)**: el mosaico Black Marble de la NASA (VIIRS, 2016, el último global sin nubes que
se sirve en abierto) y las luces de las ciudades según su población. El **apagón** apaga las luces de un país con
fundido. Arriba, Venezuela iluminada; abajo, el mismo plano tras el apagón (luces propias de Electric Eye; con
conexión se suma el Black Marble).

### Relieve que no se mueve

<img src="docs/img/relieve-antes-despues.jpg" alt="Relieve antes y después" width="100%">

Antes (izquierda), al acercar la cámara el relieve se estiraba en manchas que parecían moverse. Ahora (derecha) se
usa un relieve fijo del doble de resolución con un solo nivel de detalle en pantalla, verificado fotograma a
fotograma.

## Catálogo 3D

<!-- PIEZAS-3D -->

<p align="center"><img src="docs/img/catalogo-3d-giro.gif" alt="Giro de piezas del catálogo 3D: F-35, Kheibar Shekan, Merkava, Fujian, Su-57 y Torre Eiffel" width="100%"></p>

**547 piezas 3D** en un solo catálogo (`src/catalogo3d.ts`), el mismo para el editor, el render y el chat: aviones,
helicópteros, drones, blindados, buques, submarinos, misiles, lanzadores y defensas antiaéreas de cada país, monumentos en su posición real,
energía, transporte, ciudad y un kit urbano completo. Todas se construyen en el navegador a partir de las medidas
públicas de cada clase, y las militares llevan la pintura del país que las usa: camuflaje, escarapelas y bandera. El
cuadro completo, con país de origen, usuarios y medidas reales de cada pieza, está en
**[docs/CATALOGO-3D.md](docs/CATALOGO-3D.md)**.

| Familia | Piezas | | Familia | Piezas |
|---|---:|---|---|---:|
| Aviones | 32 | | Monumentos | 140 |
| Helicópteros y drones | 24 | | Kit urbano | 49 |
| Blindados y carros | 68 | | Energía e infraestructura | 16 |
| Buques y submarinos | 69 | | Transporte y mercantes | 17 |
| Misiles y lanzadores | 73 | | Ciudad, tecnología y espacio | 23 |
| Defensa antiaérea | 24 | | Genéricas (color del bando) | 12 |
| | | | **Total** | **547** |

Todas se han probado una a una en el editor real: que se construyan sin errores, que su tamaño en el mapa siga a sus
metros, que la pintura cambie con el país y que los rotores giren
([primera prueba](docs/diagnosticos/qa-catalogo.md) · [segunda, con las 547](docs/diagnosticos/qa-catalogo-2.md)):

<table>
<tr>
<td width="50%"><img src="docs/img/qa-catalogo-02.jpg" alt="Hoja de contacto del catálogo en el editor"></td>
<td width="50%"><img src="docs/img/qa-catalogo-pintura.jpg" alt="La misma pieza con la pintura de cinco países"></td>
</tr>
<tr>
<td align="center"><sub>Hoja de contacto: cada pieza sobre el mapa, con su tamaño medido en píxeles</sub></td>
<td align="center"><sub>Pintura por país: la misma pieza con cinco países</sub></td>
</tr>
</table>

**Cómo se piden.** En el chat basta con nombrarlas, en español o en inglés, con el país si importa. Claude las busca
en el catálogo (`buscar_modelos_3d`) y las coloca con su pintura:

```text
Ataque de Irán a Israel con Shahed, Kheibar y Cúpula de Hierro; F-35 israelíes respondiendo.
Tokio en 3D de noche.
Un portaaviones chino Fujian y dos destructores Type 055 en el estrecho de Taiwán.
Columna de Leopard 2A7 polacos hacia el este; un HIMARS ucraniano disparando.
La Torre Eiffel y el Arco del Triunfo en el plano de París.
```

### Arsenal por país

<table>
<tr>
<td width="50%"><img src="docs/img/arsenal-aereo.jpg" alt="Helicópteros, drones y defensa antiaérea"></td>
<td width="50%"><img src="docs/img/arsenal-naval-paises.jpg" alt="Armadas por país"></td>
</tr>
<tr>
<td align="center"><sub><b>Helicópteros, drones y defensa antiaérea</b>: Apache, Ka-52, Chinook, TB2, Akıncı, Pantsir, Tor, NASAMS… (rotores que giran)</sub></td>
<td align="center"><sub><b>Armadas por país</b>: Ford, Arleigh Burke III, Juan Carlos I, Cavour, Visby, Ohio, Columbia, Dolphin…</sub></td>
</tr>
<tr>
<td><img src="docs/img/arsenal-terrestre-paises.jpg" alt="Fuerzas terrestres por país"></td>
<td><img src="docs/img/arsenal-misiles-paises.jpg" alt="Misiles de cada país"></td>
</tr>
<tr>
<td align="center"><sub><b>Fuerzas terrestres por país</b>: carros, vehículos de infantería, obuses y lanzacohetes</sub></td>
<td align="center"><sub><b>Misiles de cada país</b>: Agni-5, Shaheen-3, Jericho 3, Sarmat, Minuteman III, Fattah-1, Storm Shadow…</sub></td>
</tr>
</table>

<table>
<tr>
<td width="25%"><img src="docs/img/arsenal-aereo-detalle-apache.jpg" alt="Apache de seis países"></td>
<td width="25%"><img src="docs/img/arsenal-aereo-detalle-drones.jpg" alt="Drones"></td>
<td width="25%"><img src="docs/img/arsenal-aereo-detalle-rusia.jpg" alt="Ka-52, Mi-28NM, Pantsir y Tor"></td>
<td width="25%"><img src="docs/img/arsenal-aereo-detalle-defensa.jpg" alt="Defensa antiaérea"></td>
</tr>
<tr>
<td align="center"><sub>AH-64E Apache · seis países</sub></td>
<td align="center"><sub>TB2, Akıncı, Wing Loong II, Heron TP</sub></td>
<td align="center"><sub>Ka-52, Mi-28NM, Pantsir-S1 y Tor-M2 · Rusia</sub></td>
<td align="center"><sub>Defensa antiaérea de doce países</sub></td>
</tr>
<tr>
<td><img src="docs/img/arsenal-naval-paises-detalle-arleigh-burke-iii.jpg" alt="Arleigh Burke Flight III"></td>
<td><img src="docs/img/arsenal-naval-paises-detalle-burke-perfil.jpg" alt="Arleigh Burke de perfil"></td>
<td><img src="docs/img/arsenal-naval-paises-detalle-ford.jpg" alt="Gerald R. Ford"></td>
<td><img src="docs/img/arsenal-naval-paises-detalle-juan-carlos-i.jpg" alt="Juan Carlos I"></td>
</tr>
<tr>
<td align="center"><sub>Arleigh Burke Flight III · EE. UU.</sub></td>
<td align="center"><sub>El Burke de perfil: mástil, SPY-6 y VLS</sub></td>
<td align="center"><sub>Portaaviones Gerald R. Ford</sub></td>
<td align="center"><sub>Juan Carlos I · España</sub></td>
</tr>
<tr>
<td><img src="docs/img/arsenal-naval-paises-detalle-submarinos.jpg" alt="Submarinos"></td>
<td><img src="docs/img/arsenal-terrestre-paises-detalle-vt4-cv90.jpg" alt="VT-4 y CV90"></td>
<td><img src="docs/img/arsenal-terrestre-paises-detalle-obuses.jpg" alt="Obuses"></td>
<td><img src="docs/img/arsenal-terrestre-paises-detalle-lanzacohetes.jpg" alt="Lanzacohetes"></td>
</tr>
<tr>
<td align="center"><sub>Submarinos: Ohio, Columbia, Arihant, Dolphin…</sub></td>
<td align="center"><sub>VT-4 y CV90</sub></td>
<td align="center"><sub>Obuses autopropulsados</sub></td>
<td align="center"><sub>Lanzacohetes múltiples</sub></td>
</tr>
<tr>
<td><img src="docs/img/arsenal-misiles-paises-detalle-tel.jpg" alt="Lanzadores TEL"></td>
<td><img src="docs/img/arsenal-misiles-paises-detalle-silo.jpg" alt="Silo de Minuteman III"></td>
<td><img src="docs/img/arsenal-misiles-paises-detalle-iran.jpg" alt="Misiles de Irán"></td>
<td><img src="docs/img/catalogo-3d-iran-israel.jpg" alt="Irán–Israel"></td>
</tr>
<tr>
<td align="center"><sub>Lanzadores TEL de misiles intercontinentales</sub></td>
<td align="center"><sub>Silo de Minuteman III con su lanzador</sub></td>
<td align="center"><sub>Misiles de Irán en vuelo</sub></td>
<td align="center"><sub>Las piezas en una escena: Irán–Israel</sub></td>
</tr>
</table>

<table>
<tr>
<td width="50%"><img src="docs/img/arsenal-misiles.jpg" alt="Misiles, lanzadores y defensa antiaérea"></td>
<td width="50%"><img src="docs/img/piezas-basicas-misiles.jpg" alt="Kheibar Shekan, Hwasong-18 y DF-26"></td>
</tr>
<tr>
<td align="center"><sub><b>Misiles y defensa antiaérea</b>: S-400, Patriot, THAAD, Arrow 3, Iskander, HIMARS…</sub></td>
<td align="center"><sub><b>Nuevos misiles</b>: Kheibar Shekan, Hwasong-18 y DF-26 con sus lanzadores</sub></td>
</tr>
</table>

<table>
<tr>
<td width="25%"><img src="docs/img/arsenal-misiles-detalle-s400.jpg" alt="S-400"></td>
<td width="25%"><img src="docs/img/arsenal-misiles-detalle-patriot.jpg" alt="Patriot"></td>
<td width="25%"><img src="docs/img/arsenal-misiles-detalle-hwasong.jpg" alt="Hwasong-17 y DF-41"></td>
<td width="25%"><img src="docs/img/arsenal-misiles-detalle-iran.jpg" alt="Shahab-3 y Fateh-110"></td>
</tr>
<tr>
<td align="center"><sub>S-400 y radar 92N6E · Rusia</sub></td>
<td align="center"><sub>Patriot PAC-3 · EE. UU. y Alemania</sub></td>
<td align="center"><sub>Hwasong-17 y DF-41</sub></td>
<td align="center"><sub>Shahab-3 y Fateh-110 · Irán</sub></td>
</tr>
</table>

<table>
<tr>
<td width="50%"><img src="docs/img/arsenal-blindados.jpg" alt="Carros de combate y blindados"></td>
<td width="50%"><img src="docs/img/arsenal-buques.jpg" alt="Buques y submarinos"></td>
</tr>
<tr>
<td align="center"><sub><b>Blindados</b>: Leopard 2A7, T-90M, T-14 Armata, Type 99A, K2, Merkava…</sub></td>
<td align="center"><sub><b>Buques y submarinos</b>: Fujian, Kuznetsov, Queen Elizabeth, Type 055, Borei…</sub></td>
</tr>
</table>

<table>
<tr>
<td width="25%"><img src="docs/img/arsenal-blindados-detalle-merkava.jpg" alt="Merkava Mk IV"></td>
<td width="25%"><img src="docs/img/arsenal-blindados-detalle-t90m-type99a.jpg" alt="T-90M y Type 99A"></td>
<td width="25%"><img src="docs/img/arsenal-buques-detalle-type-055.jpg" alt="Type 055"></td>
<td width="25%"><img src="docs/img/arsenal-buques-detalle-queen-elizabeth.jpg" alt="HMS Queen Elizabeth"></td>
</tr>
<tr>
<td align="center"><sub>Merkava Mk IV · Israel</sub></td>
<td align="center"><sub>T-90M y Type 99A</sub></td>
<td align="center"><sub>Destructor Type 055 · China</sub></td>
<td align="center"><sub>Queen Elizabeth · Reino Unido</sub></td>
</tr>
</table>

<table>
<tr>
<td width="50%"><img src="docs/img/arsenal-aviones-occidente.jpg" alt="Aviones occidentales y aliados"></td>
<td width="50%"><img src="docs/img/arsenal-aviones-oriente.jpg" alt="Aviones de Rusia, China y otros"></td>
</tr>
<tr>
<td align="center"><sub><b>Occidente y aliados</b>: F-35, F-22, F-15, Rafale, Typhoon, Gripen, B-21…</sub></td>
<td align="center"><sub><b>Oriente</b>: Su-57, Su-35, J-20, J-35, Tu-160, H-6K, JF-17…</sub></td>
</tr>
</table>

<table>
<tr>
<td width="25%"><img src="docs/img/arsenal-aviones-occidente-detalle-f35.jpg" alt="F-35 de EE. UU., Israel y Japón"></td>
<td width="25%"><img src="docs/img/arsenal-aviones-occidente-detalle-rafale.jpg" alt="Rafale de Francia, India y Egipto"></td>
<td width="25%"><img src="docs/img/arsenal-aviones-oriente-detalle-su57.jpg" alt="Su-57"></td>
<td width="25%"><img src="docs/img/arsenal-aviones-oriente-detalle-mig29.jpg" alt="MiG-29 de seis países"></td>
</tr>
<tr>
<td align="center"><sub>F-35 · EE. UU., Israel, Japón</sub></td>
<td align="center"><sub>Rafale · Francia, India, Egipto</sub></td>
<td align="center"><sub>Su-57 · Rusia</sub></td>
<td align="center"><sub>MiG-29 · seis fuerzas aéreas</sub></td>
</tr>
</table>

<img src="docs/img/piezas-basicas-f35-paises.jpg" alt="F-35 con la pintura de nueve países" width="100%">

<p align="center"><sub>Un mismo F-35 con la pintura de nueve países: EE. UU., Israel, Japón, Corea del Sur, Reino Unido, Australia, Países Bajos, Canadá y Suiza.</sub></p>

**Más detalle en las piezas de siempre.** El carro, el portaaviones y el caza se rehicieron con las proporciones de
su clase real (izquierda, antes; derecha, ahora):

<table>
<tr>
<td width="33%"><img src="docs/img/3d-comparacion-tanque.jpg" alt="Carro antes y después"></td>
<td width="33%"><img src="docs/img/3d-comparacion-portaaviones.jpg" alt="Portaaviones antes y después"></td>
<td width="33%"><img src="docs/img/3d-comparacion-avion.jpg" alt="F-35 antes y después"></td>
</tr>
<tr>
<td><img src="docs/img/3d-detalle-tanque.jpg" alt="Carro tipo Abrams con blindaje TUSK"></td>
<td><img src="docs/img/3d-detalle-portaaviones-cubierta.jpg" alt="Cubierta e isla del portaaviones"></td>
<td><img src="docs/img/3d-detalle-avion.jpg" alt="Caza tipo F-35"></td>
</tr>
<tr>
<td align="center"><sub>Carro tipo Abrams con blindaje TUSK</sub></td>
<td align="center"><sub>Nimitz: cubierta en ángulo, isla y aviones</sub></td>
<td align="center"><sub>Caza tipo F-35 con tobera y cabina</sub></td>
</tr>
</table>

Se usan con criterio: máximo 6 piezas militares a la vez y solo si explican algo. Para más detalle se puede añadir
cualquier `.glb` (ver [Modelos propios](#modelos-3d-propios)).

### Ataques e interceptación

<p align="center"><img src="docs/img/catalogo-3d-iran-israel.gif" alt="Irán–Israel: Kheibar y Shahed, Cúpula de Hierro y respuesta de los F-35I" width="100%"></p>

<p align="center"><sub>«Ataque de Irán a Israel con Shahed, Kheibar y Cúpula de Hierro», montado con las herramientas del chat y renderizado con el motor del proyecto sin tarjeta gráfica (15 s, 1280 × 720). <a href="docs/video/catalogo-3d-iran-israel.mp4">Vídeo MP4</a>.</sub></p>

<table>
<tr>
<td width="50%"><img src="docs/img/ataques-efectos.jpg" alt="Efectos de ataque"></td>
<td width="50%"><img src="docs/img/cupula-de-hierro.jpg" alt="Cúpula de Hierro"></td>
</tr>
<tr>
<td align="center"><sub><b>Ataques</b>: balístico en arco, crucero rasante, impacto con onda de choque e interceptación</sub></td>
<td align="center"><sub><b>Cúpula de Hierro</b>: salva entrante, lanzamiento de los Tamir e intercepciones</sub></td>
</tr>
</table>

#### Combate en la ciudad

Con `ciudad: true` un ataque (balístico, crucero, interceptado, impacto o salva de cúpula) cae sobre la ciudad 3D a escala de
calle: el impacto se ajusta a la fachada del edificio más cercano al destino y deja un hueco, hollín, fuego que de noche ilumina
las fachadas y una columna de humo que deriva con el viento (`radio`, `viento`; en las salvas, `sistema` `cupula` o `patriot`).
Probado con datos sintéticos de Kiev, Teherán y Tel Aviv (con las teselas reales sale en el PC del usuario).

<p align="center"><img src="docs/img/combate-ciudad-impacto-kiev.gif" alt="Impacto en Kiev de noche" width="49%"> <img src="docs/img/combate-ciudad-salva-tel-aviv.gif" alt="Salva y varias intercepciones sobre Tel Aviv" width="49%"></p>

<p align="center"><img src="docs/img/combate-ciudad-teheran-dia-t14.jpg" alt="Impacto de crucero en Teherán de día" width="49%"> <img src="docs/img/combate-ciudad-kiev-noche-t14.jpg" alt="Incendio nocturno en Kiev" width="49%"></p>

<img src="docs/img/catalogo-3d-iran-israel.jpg" alt="Cuatro planos del ejemplo Irán–Israel" width="100%">

<p align="center"><sub>Los cuatro planos del ejemplo: Kheibar y Shahed desde Irán, lanzadores iraníes, defensas de Israel y respuesta de los F-35I.</sub></p>

### Economía civil

<table>
<tr>
<td width="50%"><img src="docs/img/civil-energia.jpg" alt="Energía e infraestructura"></td>
<td width="50%"><img src="docs/img/civil-transporte.jpg" alt="Transporte y logística"></td>
</tr>
<tr>
<td align="center"><sub><b>Energía</b>: nuclear, térmica, eólica marina, solar, refinería, plataforma, GNL, oleoductos</sub></td>
<td align="center"><sub><b>Transporte</b>: camiones, trenes, aviones, grúas pórtico, metaneros, crucero, coche eléctrico</sub></td>
</tr>
<tr>
<td><img src="docs/img/civil-ciudad.jpg" alt="Ciudad, tecnología, espacio, campo y minería"></td>
<td><img src="docs/img/civil-ciudad-detalle-vehiculos.jpg" alt="Cosechadora, camión minero y tractor"></td>
</tr>
<tr>
<td align="center"><sub><b>Ciudad y tecnología</b>: rascacielos, centros de datos, fábricas de chips, satélites, cohetes</sub></td>
<td align="center"><sub><b>Campo y minería</b>: cosechadora, camión minero y tractor</sub></td>
</tr>
</table>

**Piezas básicas mejoradas**, con el detalle que se ve al acercar la cámara:

<table>
<tr>
<td width="33%"><img src="docs/img/piezas-basicas-crucero-despues.jpg" alt="Crucero"></td>
<td width="33%"><img src="docs/img/piezas-basicas-terminal-despues.jpg" alt="Terminal de contenedores"></td>
<td width="33%"><img src="docs/img/piezas-basicas-plataforma-despues.jpg" alt="Plataforma petrolera"></td>
</tr>
<tr>
<td align="center"><sub>Crucero: proa, puente y castillo</sub></td>
<td align="center"><sub>Terminal de contenedores con grúas RTG</sub></td>
<td align="center"><sub>Plataforma petrolera</sub></td>
</tr>
<tr>
<td><img src="docs/img/piezas-basicas-locomotora-despues.jpg" alt="Locomotora diésel-eléctrica"></td>
<td><img src="docs/img/piezas-basicas-metanero-despues.jpg" alt="Metanero GNL"></td>
<td><img src="docs/img/piezas-basicas-silos-despues.jpg" alt="Silos de grano"></td>
</tr>
<tr>
<td align="center"><sub>Locomotora diésel-eléctrica</sub></td>
<td align="center"><sub>Metanero GNL (Moss)</sub></td>
<td align="center"><sub>Silos, elevador y camión de grano</sub></td>
</tr>
</table>

### Starship

Elemento **`lanzamiento`**: la misión completa de Starship a escala de mapa, con fases que se pueden quitar o mover
(despegue, Max-Q, separación en caliente, captura del propulsor por la torre, órbita, reingreso y amerizaje) y
telemetría junto a cada vehículo. Con la **cámara de seguimiento** (`seguir: 'starship' | 'propulsor'` en una toma, o el
plano `seguir_vehiculo` desde el chat) la cámara va con el vehículo a su altitud y el mapa queda debajo: la separación a
67 km y el reingreso a 70 km se ven de cerca en el propio editor y en el vídeo.

<img src="docs/img/starship-mision.gif" alt="Misión de Starship: despegue, Max-Q y separación en caliente (los 12 primeros segundos)" width="100%">

<sub>30 s a 1280 × 720 con el motor del render ([MP4](docs/video/starship-mision.mp4); `node scripts/starship-mision/video.mjs`).</sub>

<img src="docs/img/starship-mision-mapa.jpg" alt="Misión de Starship a escala de mapa en nueve planos" width="100%">

<img src="docs/img/starship-mision-despegue.jpg" alt="Despegue de Starship: la llama sale de la nube" width="100%">
<img src="docs/img/starship-mision-separacion.jpg" alt="Max-Q, separación en caliente y encendido de vuelta con la cámara de seguimiento" width="100%">
<img src="docs/img/starship-mision-captura.jpg" alt="Super Heavy vuelve y la torre lo atrapa" width="100%">
<img src="docs/img/starship-mision-reingreso.jpg" alt="Reingreso con plasma, giro final y amerizaje en el Índico" width="100%">

<sub>Todos los planos salen del editor real. Detalle de los modelos (losetas hexagonales, alerones con bisagra, 33 Raptor
con faldón y copas, aletas de rejilla, anillo de separación en caliente con ventanas, palillos con raíles):</sub>

<img src="docs/img/starship-mision-modelos.jpg" alt="Detalle de Starship, Super Heavy y la torre de lanzamiento" width="100%">

### Ciudades

**100 ciudades** con encuadre recomendado, 452 hitos y sus puentes. «Plano de París» pasa del atlas a las calles
reales de OpenStreetMap con los mismos colores; «Tokio en 3D» (o «Tokio en 3D de noche») levanta los edificios y los
monumentos y vuela a escala de calle.

<img src="docs/img/ciudades-mapa-mundo.jpg" alt="Las 100 ciudades del catálogo" width="100%">

<table>
<tr>
<td width="33%"><img src="docs/img/ciudades-2d-transicion.jpg" alt="Del atlas al plano"></td>
<td width="33%"><img src="docs/img/ciudades-2d-documental.jpg" alt="Plano de París"></td>
<td width="33%"><img src="docs/img/ciudades-2d-noche.jpg" alt="Plano de noche"></td>
</tr>
<tr>
<td align="center"><sub>Del atlas al plano de la ciudad</sub></td>
<td align="center"><sub>Plano 2D: calles, río, parques y puentes</sub></td>
<td align="center"><sub>Plano 2D de noche</sub></td>
</tr>
</table>

**Ciudad 3D profesional**: fachadas, tejados y alturas con la paleta de cada región, calles con acera y marcas,
plazas, agua con muelles, árboles en parques y avenidas, y monumentos con su halo de luz.

**Edificios de verdad y vida de calle**: cada edificio de OpenStreetMap con sombra del sol real de su ciudad,
fachadas con ventanas, tejados con forma (zinc, tejas, azoteas), hora dorada y noche con las ventanas encendidas; a pie
de calle, tráfico que circula, peatones, suelo, agua y árboles.

<table>
<tr>
<td width="50%"><img src="docs/img/ciudad-pro-antes-paris.jpg" alt="París en 3D, antes"></td>
<td width="50%"><img src="docs/img/ciudad-edificios-paris-cerca.jpg" alt="París en 3D con edificios"></td>
</tr>
<tr>
<td align="center"><sub>París, antes: bloques lisos</sub></td>
<td align="center"><sub>París, ahora: edificios con sombras, fachadas y tejados de zinc; Campo de Marte y Torre Eiffel</sub></td>
</tr>
<tr>
<td><img src="docs/img/ciudad-edificios-florencia-cerca.jpg" alt="Florencia en 3D con edificios"></td>
<td><img src="docs/img/ciudad-edificios-florencia-dorada.jpg" alt="Florencia a la hora dorada"></td>
</tr>
<tr>
<td align="center"><sub>Florencia: tejas, el Arno y sus puentes</sub></td>
<td align="center"><sub>Florencia a la hora dorada</sub></td>
</tr>
<tr>
<td><img src="docs/img/ciudad-edificios-paris-noche.jpg" alt="París de noche con ventanas encendidas"></td>
<td><img src="docs/img/ciudad-edificios-nueva-york.jpg" alt="Nueva York en 3D"></td>
</tr>
<tr>
<td align="center"><sub>París de noche: ventanas encendidas y alumbrado</sub></td>
<td align="center"><sub>Nueva York: rascacielos con su altura real</sub></td>
</tr>
<tr>
<td><img src="docs/img/ciudad-vida-antes-cerca.jpg" alt="Calle antes de la vida de calle"></td>
<td><img src="docs/img/ciudad-vida-cerca.jpg" alt="Calle con vida"></td>
</tr>
<tr>
<td align="center"><sub>A pie de calle, antes</sub></td>
<td align="center"><sub>A pie de calle, ahora: tráfico, aceras, árboles y agua</sub></td>
</tr>
<tr>
<td><img src="docs/img/ciudad-vida-florencia.jpg" alt="Florencia con vida de calle"></td>
<td><img src="docs/img/ciudad-vida-noche.jpg" alt="París de noche con vida de calle"></td>
</tr>
<tr>
<td align="center"><sub>Florencia con su suelo, agua y árboles</sub></td>
<td align="center"><sub>París de noche: tráfico con faros y alumbrado</sub></td>
</tr>
</table>

<img src="docs/img/ciudad-pro-galeria.jpg" alt="Pestaña Ciudades del editor" width="100%">

<p align="center"><sub>Pestaña <b>Ciudades</b>: las 100 ciudades con bandera, población y monumentos; cada una se abre en Plano 2D, 3D o 3D de noche.</sub></p>

**60 monumentos** en su posición real, que se encienden con la ciudad 3D:

<table>
<tr>
<td width="50%"><img src="docs/img/monumentos-america-europa.jpg" alt="Monumentos de América y Europa"></td>
<td width="50%"><img src="docs/img/monumentos-asia-africa.jpg" alt="Monumentos de Asia, Oriente Medio, África y Oceanía"></td>
</tr>
<tr>
<td align="center"><sub><b>América y Europa</b>: 33 monumentos</sub></td>
<td align="center"><sub><b>Asia, Oriente Medio, África y Oceanía</b>: 27 monumentos</sub></td>
</tr>
</table>

<table>
<tr>
<td width="25%"><img src="docs/img/monumentos-america-europa-paris-londres.jpg" alt="París y Londres"></td>
<td width="25%"><img src="docs/img/monumentos-america-europa-nueva-york.jpg" alt="Nueva York"></td>
<td width="25%"><img src="docs/img/monumentos-asia-africa-japon.jpg" alt="Japón, Corea y Taiwán"></td>
<td width="25%"><img src="docs/img/monumentos-asia-africa-oriente.jpg" alt="Oriente Medio"></td>
</tr>
<tr>
<td align="center"><sub>París y Londres</sub></td>
<td align="center"><sub>Nueva York</sub></td>
<td align="center"><sub>Tokio, Seúl, Pionyang y Taipéi</sub></td>
<td align="center"><sub>Oriente Medio</sub></td>
</tr>
</table>

**Kit urbano** de 49 piezas para escenas a pie de calle: viviendas de cada región, calles, cruces y puentes,
mobiliario, equipamientos y tráfico ligero.

<img src="docs/img/kit-urbano.jpg" alt="Kit urbano completo" width="100%">

<table>
<tr>
<td width="50%"><img src="docs/img/kit-urbano-escena-calle.jpg" alt="Escena de calle de día"></td>
<td width="50%"><img src="docs/img/kit-urbano-escena-noche.jpg" alt="Escena de calle de noche"></td>
</tr>
<tr>
<td align="center"><sub>Escena de calle de día</sub></td>
<td align="center"><sub>La misma calle de noche</sub></td>
</tr>
<tr>
<td><img src="docs/img/kit-urbano-viviendas.jpg" alt="Viviendas por región"></td>
<td><img src="docs/img/kit-urbano-casa-corte.jpg" alt="Casa en corte"></td>
</tr>
<tr>
<td align="center"><sub>Viviendas por región</sub></td>
<td align="center"><sub>Casa en corte con sus interiores</sub></td>
</tr>
</table>

## Un equipo de agentes detrás de cada pieza

El chat es el **director** y coordina a cuatro agentes: 🎬 **guionista** (escaleta: qué se ve, cuándo y por qué),
🔍 **verificador** (lugares reales, unidades fieles a la realidad, ninguna cifra inventada), 🎥 **camarógrafo**
(planos de documental y encuadre) y ✅ **control de calidad**, que puntúa cada pieza antes de exportarla:

| Coloración | Parecido con CaspianReport | Profesionalismo | ¿Resuelve el encargo? | Economía (¿cada elemento es clave?) |
|:---:|:---:|:---:|:---:|:---:|
| 1–10 | 1–10 | 1–10 | 1–10 | 1–10 |

Además pone una **nota de dirección** de 0 a 10 y tres «deberes» que la siguiente versión debe resolver. Solo se
exporta con todo ≥ 8 (o tras 3 rondas de corrección); si la 2.ª versión ya cumple, se entrega ahí. El chat termina
con un **informe de calidad**. Con **«hazlo rápido»** o «borrador» se salta el equipo: una sola versión y una
corrección solo si la revisión ve un defecto visible.
Más en [docs/AGENTES.md](docs/AGENTES.md).

## Qué hace

| | |
|---|---|
| 🌃 **Tierra de noche** | Luces de las ciudades (NASA Black Marble + población) y apagones animados. |
| 🗺️ **Atlas de documental** | Paleta medida en la referencia, relieve fijo (sin "hervor" al acercar), mar en 8 terrazas de profundidad, costas sin trazo, rótulos con serifa tumbados sobre el mapa y solo de los países de la historia. |
| 🔎 **Foco y rótulos estables** | Nombres fijos por plano y con fundido, dentro de su país (o abreviados), fuera de la franja desenfocada y de la zona de botones del Reel; solo las capitales de la historia. |
| 🕰️ **Épocas** | Fronteras y nombres de 3000 a. C. a 1994 (46 instantáneas, estilo grabado antes de 1900, «fronteras aproximadas»), con fundido entre años; rótulo de fecha, leyenda de bandos y etalonaje de archivo. |
| 🟥🟦 **Colores de bloque** | Comunistas en carmesí y Occidente en azul, tres tonos cada uno; el cambio de color se funde sin destello. |
| 🧊 **Piezas en 3D** | Fichas, peanas y [274 piezas](docs/CATALOGO-3D.md) con las medidas de sus clases reales y la pintura de cada país, con luz y sombra. Los aviones, drones y misiles vuelan por su ruta orientados al rumbo. |
| 🏙️ **Ciudades** | 100 ciudades: plano de calles 2D de OpenStreetMap, ciudad 3D con sus monumentos y kit urbano a pie de calle. |
| 🎥 **Cámara de documental** | Planos encadenados (establecer, acercar, órbita, deriva, seguir ruta, alejar) con límites de velocidad y trayectoria continua; nunca se queda muerta. |
| ⚔️ **Conflicto** | Países por bando, frentes que barren un país o avanzan con datos reales (DeepStateMap), territorios en disputa reales, flechas de ataque en 3D, objetivos que laten, radares, tramas de zonas en disputa o con guerrilla, foco que oscurece el resto. |
| 🚢 **Comercio** | Tráfico marítimo: decenas de petroleros, portacontenedores y cargueros 3D circulando por un corredor, cada sentido por su lado. |
| 📼 **Archivo y datos** | Recortes de foto en marco de televisor antiguo, papel o limpio; gráficos de barras; columnas 3D. |
| 🎬 **Acabado** | Desenfoque de profundidad, viñeta, etalonaje cálido, resplandor en rutas, desenfoque de movimiento opcional, títulos en Oswald. |
| ⚡ **Render** | En segundo plano ("encargar y olvidar"), con la tarjeta gráfica y codificador por hardware; el mapa se pinta una vez por fotograma; **borrador** a 720p para revisar; control de calidad de cada vídeo. |
| 📱 **Formatos** | 16:9, Reel 9:16 (zona segura), 4:5, 1:1, 4K. |

## Inicio rápido (Windows)

1. Descarga el proyecto: botón verde **Code → Download ZIP**, y descomprímelo en `D:\electric-eye` (o clónalo).
2. Doble clic en **`Instalar Electric Eye.bat`**. Instala lo que falte (Node.js, dependencias), conecta Claude y crea
   el icono **Electric Eye** en el escritorio.
3. Abre **Electric Eye** desde el icono. A la derecha está el **💬 Chat**: escribe tu pieza.

El icono busca actualizaciones cada vez que se abre. Los vídeos quedan en **`D:\Electric Eye (Carpeta Madre)\Salidas`**, una carpeta por mapa (`2026-10-12 · El bloqueo de Taiwán`) con `Título · versión 1.mp4`, `versión 2`… y `Proyecto (abrir en Electric Eye).mapa.json`.

### Dónde se guardan los vídeos (carpeta de salidas)

- **Por defecto, siempre D:** `D:\Electric Eye (Carpeta Madre)\Salidas`. Se comprueba en **cada** guardado (vídeo, PNG,
  proyecto, carpeta «Revisión» y lotes).
- **Si D no está o no deja escribir**, se guarda en `C:\electric-eye\salidas` y se avisa; cuando D vuelve, se usa sola
  otra vez.
- **Siempre a la vista:** en la franja fina de abajo (todas las vistas, sin tapar nada), «Guardando en: …» (o «D no disponible: guardando en …») con
  el botón **Abrir carpeta**; la ventana negra lo dice al arrancar y el chat lo dice al terminar cada render.
- **Para usar otra carpeta**, pon su ruta en `electric-eye.config.json` (`{"salidas": "E:\\Vídeos\\Mapas"}`), en la
  variable `EE_SALIDAS` o pídeselo al chat. La carpeta local de C (`./salidas`, `C:\electric-eye\salidas`) en el config
  **no** tapa a D: solo una ruta en otro disco u otra carpeta la sustituye.

> **Necesitas** Edge o Chrome, y **Claude Code** iniciado con tu cuenta de Claude (el instalador te guía) o una
> `ANTHROPIC_API_KEY`. Una tarjeta gráfica acelera mucho el render.

## Chat: plantillas de pedido

El desplegable **Plantillas** de la cabecera del chat rellena el cuadro con un pedido de ejemplo que puedes editar
(cambia el país, la ciudad o la región) antes de enviarlo. Claude reconoce además el pedido escrito a tu manera y sigue
la receta de la plantilla (planos, piezas 3D del país y estilo), así que sale más rápido y siempre igual.

| Plantilla | Pedidos que reconoce | Qué monta |
|---|---|---|
| Ataque de X a Y | «ataque de Irán a Israel», «Rusia ataca a Ucrania» | Misiles reales de X, defensas reales de Y, impacto e interceptación |
| Despliegue naval en Z | «flota de EE. UU. en el Caribe», «bloqueo naval» | Buques del país en formación, aviones desde sus bases |
| Frente en la región R | «frente en Ucrania» | Frente con datos reales (Ucrania) o territorio con trama, fichas a ambos lados |
| Ciudad C de noche / en 3D | «Tokio en 3D de noche», «plano de París» | Ciudad del catálogo con calles y edificios de OpenStreetMap |
| Lanzamiento de Starship | «lanzamiento de Starship con reingreso» | Misión completa: despegue, Max-Q, separación, regreso, reingreso y amerizaje |

Cada plantilla sale en el desplegable dos veces, **· 16:9** y **· 9:16**, con su pedido de ejemplo por formato. En el JSON
lleva además `campos` (lo que rellena el usuario), `gancho` (qué pasa en los primeros 3 s: zoom_in con el título en
0,2 s) y `formatos` (encuadre y textos de cada formato: en 9:16 se monta en 16:9 y se pasa con `cambiar_formato`, que
reencuadra por foco y respeta la zona segura). `plantilla_reel` acepta ahora de 30 a 120 s. Seis plantillas nuevas (90 s,
explicador de 30 s, línea de tiempo, perfil de país, elecciones, catástrofe) esperan en `scripts/plantillas/pendientes.json`
hasta que su prueba dé nota ≥ 9 sin fallos en los dos formatos; entonces pasan al desplegable.

Las recetas viven en `public/plantillas-chat.json`; añade una entrada y aparece sola en el desplegable y en las
instrucciones del chat. Prueba de punta a punta: `node scripts/qa-catalogo/prueba-plantillas.mjs` (5 pedidos con el
conector, «Sin fallos» y nota de dirección ≥ 9). Prueba de las 11 en los dos formatos: `PUERTO=<puerto de vite> node scripts/plantillas/prueba.mjs [id …]`
(hojas en `docs/img/plantilla-<id>-{16x9,9x16}.jpg`, proyectos en `scripts/plantillas/proyectos/`).

## Prompts de ejemplo

Los cuatro de las [piezas hechas desde el chat](#piezas-hechas-desde-el-chat), tal cual se escribieron en el chat:

<details open>
<summary><b>Irán en guerra</b></summary>

```text
Con Electric Eye, haz una pieza de 20 segundos en 16:9 sobre la guerra en Irán. Título: 'IRÁN EN GUERRA', subtítulo 'Misiles, drones y el estrecho de Ormuz'. Foco en Irán, con Irán en naranja e Israel en verde. Cámara con planos: establecer sobre Oriente Medio, acercar a Irán, órbita lenta sobre el Golfo Pérsico y alejar al final. Muestra: misiles y drones Shahed saliendo de Irán hacia Israel (rutas con las unidades 3D volando); aviones de Israel hacia Natanz e Isfahán y bombarderos de EE. UU. hacia Fordo, marcados como objetivos; un portaaviones y dos destructores de EE. UU. en 3D en el mar Arábigo, cerca del golfo de Omán; tráfico de petroleros 3D por el estrecho de Ormuz. Añade el mapa de situación. Sin cifras. Si dudas de algún hecho, elige lo más prudente, márcalo como ilustrativo en el pie y sigue sin preguntarme. Revisa con vista previa y expórtalo.
```
</details>

<details>
<summary><b>Venezuela: el asedio</b></summary>

```text
Con Electric Eye, haz una pieza de 20 segundos en 16:9 sobre una guerra en Venezuela. Título: 'VENEZUELA: EL ASEDIO', subtítulo 'Despliegue naval en el Caribe'. Foco en Venezuela, con Venezuela en naranja y Estados Unidos en verde. Cámara con planos: establecer sobre el Caribe, acercar a la costa venezolana, seguir la ruta de los aviones y alejar al final. Muestra: un portaaviones, destructores y un submarino de EE. UU. en 3D frente a la costa; aviones que salen de Puerto Rico hacia la costa venezolana; flechas de ataque hacia Caracas y Puerto Cabello, marcados como objetivos; tanques venezolanos en 3D defendiendo la costa. Añade el mapa de situación. Sin cifras. Si dudas de algún hecho, elige lo más prudente, márcalo como ilustrativo en el pie y sigue sin preguntarme. Revisa con vista previa y expórtalo.
```
</details>

<details>
<summary><b>La guerra de las guerrillas</b></summary>

```text
Con Electric Eye, haz una pieza de 20 segundos en 16:9 sobre las facciones guerrilleras en Venezuela. Título: 'LA GUERRA DE LAS GUERRILLAS', subtítulo 'ELN y disidencias de las FARC'. Foco en Venezuela y Colombia. Cámara con planos: establecer sobre la frontera colombo-venezolana, acercar a Apure, órbita lenta y alejar al final. Muestra con trama (rayado): zona del ELN en Zulia y Táchira en rojo; zona de disidencias de las FARC en Apure y Amazonas en verde oscuro; una zona en disputa entre ambas en Apure, con rayas de los dos colores; peanas 3D de cada facción en su zona; ataques cortos entre facciones en la zona en disputa; el arco minero de Bolívar marcado como zona de financiación. Rotula ELN y DISIDENCIAS FARC. Añade el mapa de situación. Sin cifras. Si dudas de algún hecho, elige lo más prudente, márcalo como ilustrativo en el pie y sigue sin preguntarme. Revisa con vista previa y expórtalo.
```
</details>

<details>
<summary><b>El estrecho de Malaca</b></summary>

```text
Con Electric Eye, haz una pieza de 20 segundos en 16:9 sobre el flujo comercial por el estrecho de Malaca. Título: 'EL ESTRECHO DE MALACA', subtítulo 'La arteria del comercio de Asia'. Cámara con planos: establecer sobre el sudeste asiático, acercar al estrecho, órbita lenta sobre Singapur y alejar al final para ver el conjunto. Muestra tráfico de barcos 3D (petroleros, portacontenedores y cargueros) en ambos sentidos: un corredor desde el océano Índico por el estrecho de Malaca hasta Singapur, otro desde Singapur por el mar de China Meridional rumbo a China y otro hacia el estrecho de la Sonda. Resalta Malasia, Singapur e Indonesia. Rotula el estrecho de Malaca y Singapur. Añade el mapa de situación. Sin cifras. Si dudas de algún hecho, elige lo más prudente, márcalo como ilustrativo en el pie y sigue sin preguntarme. Revisa con vista previa y expórtalo.
```
</details>

**Fórmula**: formato y duración · tema · título y subtítulo · bandos y colores · planos de cámara · qué se ve, en
orden · "Revisa con vista previa y expórtalo". Después puedes pedir *"ahora la versión Reel"*.

> Los mapas muestran lo que el prompt pide. Las cifras, zonas de control y hechos son responsabilidad de quien escribe
> el prompt: Electric Eye no pone cifras sin fuente.

## ¿Quien lo descargue tendrá el mismo resultado?

Con el mismo **proyecto** (`.mapa.json`) y la misma versión, **sí**: los datos, el relieve, las tipografías y los
modelos van dentro del repositorio y el render es determinista. Con el mismo **prompt**, la pieza puede variar,
porque Claude no responde siempre igual. Detalles y cómo compartir un proyecto exacto:
[docs/REPRODUCIBILIDAD.md](docs/REPRODUCIBILIDAD.md).

## Cómo funciona

```mermaid
flowchart LR
  U([Tú]) -- prompt --> C[💬 Chat del editor]
  C -- Claude Code + MCP --> M[Conector electric-eye]
  M -- órdenes --> P[Puente local :5175]
  P --> E[Editor :5174<br/>MapLibre + Three.js]
  E -- vista previa --> M
  E -- encargo --> R[Render en segundo plano<br/>Edge/Chrome con GPU]
  R --> Q{Control de calidad}
  Q -- sin saltos --> S[(salidas/*.mp4)]
  Q -- saltos --> C
```

| Archivo | Qué hace |
|---|---|
| `servidor/mcp.mjs` | Conector MCP: las herramientas con las que Claude dirige (planos de cámara, elementos, vista previa, exportar) |
| `servidor/guia-de-direccion.md` | Reglas de dirección que lee Claude (colores, ritmo, cámara, formatos) |
| `servidor/chat.mjs` | Chat del editor (Claude Code en modo no interactivo) |
| `servidor/render.mjs` | Render en segundo plano con la tarjeta gráfica (y borradores) |
| `src/galeria.ts` | Pestañas Escenarios, Editor y Renders; lee `public/escenarios/indice.json` |
| `src/modelos3d.ts` | Piezas 3D (Three.js en una capa de MapLibre) |
| `src/catalogo3d.ts` | Catálogo 3D único (274 piezas): nombres, países, medidas; lo copian `servidor/catalogo3d.json` y [docs/CATALOGO-3D.md](docs/CATALOGO-3D.md) |
| `src/capas.ts` | Proyecto → capas del mapa (países, frentes, rutas, tráfico, tramas, foco) |
| `src/camara.ts` | Trayectoria de cámara continua (Hermite monótona) |
| `src/estilos.ts` | Estilos de mapa y paletas medidas |
| `src/exportar.ts` | Render determinista, codificación MP4 y control de calidad |
| `scripts/analizar-video.py` | Análisis fotograma a fotograma de cualquier vídeo |

## Documentación

- [Electric Eye y Caspian Report](docs/CASPIAN-REPORT.md): qué se tomó de la referencia y qué añade Electric Eye.
- [Hoja de ruta](docs/HOJA-DE-RUTA.md): qué falta y cómo trabajar de forma profesional.
- [Equipo de agentes](docs/AGENTES.md): quién hace qué y cómo se evalúa cada pieza.
- [Reproducibilidad](docs/REPRODUCIBILIDAD.md): mismo resultado en otro ordenador.
- [Guía de dirección](servidor/guia-de-direccion.md): todos los elementos y sus campos.
- [Catálogo 3D](docs/CATALOGO-3D.md): las 274 piezas con país de origen, usuarios y medidas reales.
- [Ficha técnica de la referencia](referencias/caspian-report-ficha.md): la ingeniería inversa del estilo Atlas.
- [Uso avanzado](docs/USO-AVANZADO.md): instalación a mano, conectar la app de Claude, edición a mano, atajos.
- [Créditos y licencias](docs/CREDITOS.md) · [Cómo contribuir](CONTRIBUTING.md) · [Historial de cambios](CHANGELOG.md)

### Modelos 3D propios

Pon archivos `.glb` en `public/modelos/` y una lista `public/modelos/lista.json`:

```json
{"tanque": {"archivo": "mi-tanque.glb", "giro": 0}}
```

Sustituyen al modelo del mismo nombre. `giro` (grados) corrige hacia dónde mira el morro. Bancos con licencia CC0:
Kenney y Quaternius.

## Licencia

Código bajo [MIT](LICENSE). Datos, tipografías y librerías con sus licencias: [docs/CREDITOS.md](docs/CREDITOS.md).
Electric Eye no está afiliado a CaspianReport.

---

> **Nota sobre las piezas del chat.** Las cuatro piezas se generaron con el chat tal cual y muestran lo que hace la plataforma,
> incluidas sus imperfecciones (el control de calidad no dio un 8 en todo a ninguna en tres rondas; sus correcciones
> ya están aplicadas al motor). Las zonas de guerrilla, objetivos y despliegues son **ilustrativos**: confírmalos con
> fuentes antes de publicar.
