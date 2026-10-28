# Historial de novedades (español)

Novedades fechadas que antes abrían el README. Historial técnico completo: [CHANGELOG.md](../CHANGELOG.md). README en inglés: [README.md](../README.md) · resumen en español: [README.es.md](../README.es.md).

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
<td colspan="2"><img src="img/plantilla-batalla-historica-16x9.jpg" alt="Cannas, 216 a. C., en la plantilla Batalla histórica"></td>
</tr>
<tr><td colspan="2" align="center"><sub>Cannas en 16:9: envolvimiento, cifras de Polibio y Livio con «≈»</sub></td></tr>
<tr>
<td width="50%"><img src="img/piezas-batallas-waterloo-16x9-antes-despues.jpg" alt="Waterloo antes y después de las piezas de época"></td>
<td width="50%"><img src="img/piezas-batallas-hastings-16x9-antes-despues.jpg" alt="Hastings antes y después de las piezas de época"></td>
</tr>
<tr>
<td align="center"><sub>Waterloo: coraceros e infantería de línea</sub></td>
<td align="center"><sub>Hastings: muro de escudos</sub></td>
</tr>
<tr>
<td width="50%"><img src="img/piezas-batallas-gaugamela-16x9-antes-despues.jpg" alt="Gaugamela antes y después de las piezas de época"></td>
<td width="50%"><img src="img/ejercitos-batallas.jpg" alt="Ejércitos de época en el mapa"></td>
</tr>
<tr>
<td align="center"><sub>Gaugamela: carro falcado</sub></td>
<td align="center"><sub>Piezas de época teñidas con el bando</sub></td>
</tr>
<tr>
<td width="50%"><img src="img/d-vertical/iran-despues.jpg" alt="Irán en 9:16 con el encuadre nuevo y la cifra de la EIA"></td>
<td width="50%"><img src="img/personaje-cinco-9x16.jpg" alt="Cinco líderes en 9:16"></td>
</tr>
<tr>
<td align="center"><sub>Irán 9:16: encuadre con la forma del país y cifra con fuente (EIA)</sub></td>
<td align="center"><sub>Perfil de líder en 9:16</sub></td>
</tr>
<tr>
<td width="50%"><img src="img/epoca-muestra-9x16.jpg" alt="Mapa de época en 9:16"></td>
<td width="50%"><img src="img/plantilla-batalla-historica-9x16.jpg" alt="Cannas en 9:16"></td>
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
  ([informe pieza a pieza](diagnosticos/qa-catalogo-2.md)).

<table>
<tr>
<td width="50%"><img src="img/qa-catalogo-2-extremos.jpg" alt="Brasil sin caras planas, rutas, cables, ductos, estrechos, bases y frente de Ucrania"></td>
<td width="50%"><img src="img/qa-catalogo-2-escenarios-ormuz-flota.jpg" alt="Escenario de Ormuz en 16:9 y 9:16"></td>
</tr>
<tr>
<td align="center"><sub>Brasil (zoom 2, inclinación 58°), rutas, bases y frente: sin avisos ni errores de consola</sub></td>
<td align="center"><sub>Escenarios nuevos en 16:9 y 9:16 con el motor del render</sub></td>
</tr>
</table>

## Novedades (17-10-2026)

- **Catálogo 3D de 547 piezas**: helicópteros, drones y defensas antiaéreas con rotores que giran; armadas, fuerzas
  terrestres y misiles de cada país (Arleigh Burke Flight III, Ford, Juan Carlos I, K9, VT-4, CV90, silos y TEL…), con
  la pintura de quien los usa ([Arsenal por país](../README.es.md#arsenal-por-país) · [cuadro completo](CATALOGO-3D.md)).
- **Ciudad 3D con edificios de verdad**: sombras del sol real, fachadas con ventanas, tejados con forma, hora dorada y
  noche; y **vida de calle**: tráfico, peatones, suelo, agua y árboles ([Ciudades](../README.es.md#ciudades)).
- **Prueba de todo el catálogo en el editor**: las piezas colocadas una a una (427 en la primera pasada; 547 en la segunda) sobre el mapa (construcción, tamaño
  frente a sus metros, pintura por país y giro de rotores) y tres pedidos de chat de punta a punta sin avisos
  ([informe](diagnosticos/qa-catalogo.md)).

## Novedades (16-10-2026)

- **Catálogo 3D único** (274 piezas ese día): arsenal por país (aviones, blindados, buques, misiles y defensas con la
  pintura de quien los usa), 60 monumentos en su sitio, economía civil y un kit urbano de 49 piezas. Se piden por su
  nombre en el chat ([Catálogo 3D](../README.es.md#catálogo-3d)).
- **100 ciudades en 2D y 3D** y pestaña **Ciudades**: «plano de París» o «Tokio en 3D» bajan del atlas a las calles
  reales, con la ciudad 3D profesional (fachadas por región, árboles, muelles y monumentos) ([Ciudades](../README.es.md#ciudades)).
- **Misión de Starship completa** a escala de mapa: despegue, separación en caliente, captura por la torre, reingreso y
  amerizaje, con **cámara de seguimiento** a la altitud del vehículo y un vídeo de 30 s ([Starship](../README.es.md#starship)).
- **Ataques e interceptación**: balístico, crucero, impacto y Cúpula de Hierro con sus Tamir, con un vídeo nuevo del
  ataque de Irán a Israel renderizado por el propio motor ([Ataques e interceptación](../README.es.md#ataques-e-interceptación)).
- **18 escenarios listos para abrir**, en 16:9 y 9:16, con cinco nuevos que usan piezas 3D reales de cada bando:
  *Bloqueo de Taiwán*, *Ormuz*, *El frente de Ucrania*, *Corea* y *Mar de China Meridional* ([Galería de escenarios](../README.es.md#galería-de-escenarios)).
- **Colores de bloque**: carmesí comunista y azul occidental, con tres tonos cada uno; China siempre en rojo y Rusia
  deja el rojo el 26-12-1991 ([Colores de bloque](../README.es.md#colores-de-bloque)).
- **Épocas con fronteras históricas** (de 3000 a. C. a 1994, 46 instantáneas; selector «Época» en la barra) con transición animada entre años, y
  frente de Ucrania con datos de DeepStateMap (hasta el 17-10-2026) y una serie de fuente libre (Perelik oficial de Ucrania + OCHA) de contraste.
- **Foco y rótulos estables**: los nombres se deciden una vez por plano, entran y salen con fundido, quedan dentro de
  su país y fuera de la zona desenfocada; solo las capitales de la historia.
- **Render más rápido**: el mapa se pinta una vez por fotograma (4–5 veces menos de tiempo por fotograma sin tarjeta
  gráfica, mismos píxeles) y botón **Borrador** (720p, sin supermuestreo) para revisar antes del render final.
- **Chat más rápido**: espera del render sin consultas en bucle, vistas previas en lote, entrega en la 2.ª versión si
  ya cumple y **modo rápido** («hazlo rápido»: una versión y, si hace falta, una corrección).
- **Revisor con nota de dirección** de 0 a 10 y tres deberes por versión; detecta rótulos cortados en todos los textos.

Detalle en el [historial de cambios](../CHANGELOG.md) y en el
[informe de la tercera noche](diagnosticos/2026-10-16-noche-3.md).

