# Hoja de ruta de Electric Eye (23-10-2026)
Formato fijo: letra · tarea · % del uso semanal estimado (completa, alta calidad) · valor. Orden de menor a mayor %.

| | Tarea | % semanal (estimado) | Valor |
|---|---|---|---|
| A | Fuentes oficiales pendientes (población de Taiwán y cifras solo en prensa) | ~1 % | Ninguna cifra depende de prensa; credibilidad |
| B | Títulos que tapan nombres del mapa en estilos no atlas | ~1,5 % | Mapas limpios en todos los estilos |
| C | Editor más rápido tras la Demo | ~2 % | Trabajo más fluido |
| D | Encuadre 9:16 para países actuales | ~2,5 % | Reels sin medio cuadro vacío |
| E | Batallas 2: Gaugamela, Hastings, Waterloo | ~5 % | 4 batallas; plantilla probada |
| F | Inglés (parte 1 hecha 25-10: interfaz ES/EN; queda la parte 2, abajo) | ~4 % | Público en inglés; repo presentable |
| G | Datos con fuente automática (APIs + bloqueo de cifras sin fuente) | ~7 % | Exactitud a escala |
| H | Modo videojuego (fase 1 hecha 24-10: estilo «videojuego»; queda la fase 2, abajo) | ~10 % | Aspecto profesional estilo AI Telly |
| L | Cadenas de valor (fase 1 hecha 27-10: plantilla + semiconductores, iPhone y café; quedan uranio, Optimus, Starship, minería, commodities, Tesla, Meta, Microsoft, Google, NVIDIA, Broadcom) | ~1 % por cadena nueva (solo datos con fuente) | Explicar cadenas de suministro con mapa, piezas 3D y fuentes |
| K | **Fase 2 (electric_quick_Videos)**: producción por lotes, render en la nube, voz, música, subtítulos, publicación y métricas | ~45 % o más, en varias semanas (+ coste mensual de GPU en la nube) | De un vídeo a la vez a cientos, listos para publicar; mejora con datos reales |

## K · Fase 2 (electric_quick_Videos)

**Lotes (primera pieza, hecha 25-10-2026).** `node scripts/lotes/generar.mjs lote.csv [--salida carpeta] [--encolar]` y la
herramienta MCP `generar_lote` (ruta o filas). Cada fila (tema, plantilla, formato 16:9/9:16, idioma, titulo?, datos?
en JSON) sale de su plantilla probada; `datos` pide cifras a `dato_con_fuente` (con sello fuenteDato) o cambia textos.
Todos pasan `revisarProyecto` y llevan nota de dirección; los que no pasan quedan «con avisos» en `informe.md`/`informe.csv`.
`--encolar` manda los «listos» a la cola de render del PC (`/api/render/lote`, la misma que `scripts/encargar-lote.mjs`).
Ejemplo de 10 filas: `scripts/lotes/ejemplo.csv`. Prueba en la puerta: `scripts/lotes/prueba.mjs` (red simulada).
Código: `servidor/lotes.mjs`.

**Lo que queda de K.** Traducción real de textos por idioma (hoy solo se avisa), variar planos/geografía por tema (hoy
el tema cambia nombre, título y cifras, no los países de la plantilla), render en la nube, voz, música, subtítulos,
publicación y métricas.

## H · Modo videojuego
## F · Inglés

**Parte 1 (hecha, 25-10-2026).** Interfaz del editor bilingüe con el botón «EN / ES» de la barra (se pliega en «⋯ Más»;
se recuerda en este navegador, clave `electric-eye:idioma`). `src/i18n.ts`: diccionario español → inglés y patrones para
textos con cifras, aplicado sobre lo visible (texto, `title`, `placeholder`, `aria-label`) y sobre lo que se pinte después
(MutationObserver); volver a «ES» restaura los originales sin recargar. Cubre barra, menú «⋯ Más», paneles, herramientas,
campos del inspector, galería, ciudades, renders, chat y avisos. El código interno no se renombra. Prueba:
`scripts/prueba-idioma.mjs` (en la puerta).

**Parte 2 (hecha, 25-10-2026).**
- Chat en el idioma de la interfaz: el editor manda `idioma` con cada mensaje y `servidor/chat.mjs` (`notaDeIdioma`)
  pide respuestas en inglés y, en una pieza nueva, el vídeo en inglés (opción `idioma: 'en'`, textos de pantalla en
  inglés, distancias con `texto_en` de `medir`). Plantillas de pedido con `titulo_en`, `ejemplo_en`,
  `ejemplo_vertical_en` y variantes en inglés (`public/plantillas-chat.json`); sugerencias del chat con `data-texto-en`.
- Textos de vídeo en inglés con `opciones.idioma 'en'`: nombres del mapa con `nombre_en`/`name_en` (ya existía), años
  «BC/AD», fechas «JAN…DEC», créditos de épocas y frentes, «Source(s):», «Percentage of total», cifras con formato
  inglés y leyendas automáticas («and N more», «and occupied territory») (`src/epocas.ts`, `src/overlay.ts`).
- Galería: `titulo_en`, `subtitulo_en`, `tesis_en` en `public/escenarios/indice.json`; con «EN», el escenario se abre
  y se renderiza en inglés (`src/textos-video.ts` con la tabla `public/escenarios/textos-en.json`, 361 textos).
- Inspector: opciones de desplegables, avisos de lectura, ficha de pieza 3D y aviso de planos en `src/i18n.ts`.
- `README.en.md` con las mismas imágenes y enlace desde `README.md`.
- Pruebas: `scripts/prueba-idioma.mjs` (parte 2: chat, galería, escenario e inspector) y
  `scripts/plantillas/prueba-ingles.mjs` (plantilla «Attack by X on Y» en inglés; hoja `docs/img/plantilla-en-ataque.jpg`).

**Parte 3 (hecha, 26-10-2026).**
- Catálogo 3D en inglés: `nombre_en` de las 612 piezas en `src/catalogo3d-en.json` (generado por
  `scripts/generar-nombres-en.mjs` con terminología militar estándar —main battle tank, SSBN→«nuclear ballistic missile
  submarine», loitering munition…— y nombres de uso común de los monumentos; revisado a mano y conservado al regenerar),
  `grupo_en`, `ciudad_en` y `descripcion`/`descripcion_en` (tipo, país de origen, países que la usan y medidas;
  `src/catalogo3d-en.ts`). Van en `servidor/catalogo3d.json`; el índice de nombres encuentra también por el nombre inglés.
  Con «EN», el desplegable de modelos del inspector (grupos, nombres, ciudades) y la ficha de la pieza salen en inglés y
  se repintan al cambiar de idioma (evento `ee-idioma` de `src/i18n.ts`).
- Galería de ciudades: país y monumentos en inglés (`src/ciudades-en.ts`). Capas temáticas: `nombre_en`, `notas_en`,
  `fuente_en`, `licencia_en` en `public/data/tematicas/catalogo.json`; grupos y formas en el diccionario.
- Escenarios: `fuentes_en` y `avisos_en` en `public/escenarios/indice.json` (mismos puntos «·»; la hoja «Sources» los
  enseña con «EN»). `scripts/escenarios/generar.mjs` conserva los campos `_en` y avisa si el original cambió.
- Servidor MCP: con un proyecto en inglés (`opciones.idioma 'en'`), fallos y resultado de `revisar_proyecto`,
  puntuación de dirección, avisos de cámara y de herramientas salen en inglés (`servidor/mensajes-en.mjs`, un patrón por
  mensaje sobre el texto ya montado: las comprobaciones internas no cambian).
- Pruebas: `scripts/prueba-mensajes-en.mjs` (catálogo, capas, escenarios y 150+ mensajes de revisar_proyecto, en la
  puerta) y `scripts/prueba-idioma.mjs` parte 3 (desplegable de modelos, fichas del Leopard 2A7 y la Torre Eiffel,
  búsqueda «Iron Dome» y vuelta a «ES»).
- Pestaña Historia y batallas en inglés (26-10): textos de la pestaña por `src/i18n.ts` (diccionario y patrones con
  años), datos pintados en el idioma de la interfaz (nombres y bandos de las batallas en `public/batallas/batallas.json`,
  `ficha.en`; cargos de los líderes en `src/historia-en.ts`, 91 cargos; países del arsenal); una batalla abierta con «EN»
  entra como proyecto en inglés (`proyectoEnIngles`, la tabla `textos-en.json` con los textos de las 8 batallas y los
  `prefijo`/`sufijo` de las cifras). Prueba: `scripts/prueba-historia-en.mjs` (en la puerta, versión rápida ≤ 8 min: 3 batallas abiertas y vídeo de 2, Hastings en inglés y Zama en español; la completa con las 8, `npm run prueba-historia-en-completa`, para el QA nocturno).
- Historia rediseñada (26-10): batallas con datos (`public/batallas/batallas.json`, 8: Cannas, Gaugamela, Hastings,
  Waterloo, Maratón, Zama, Azincourt, Austerlitz) con buscador y filtro por época; «Abrir» deja el cabezal en el despliegue
  (antes quedaba en 0 s, sin nada a la vista); más batallas por prompt (herramienta `batalla_historica`) y ejércitos de época
  en formación dentro de un escenario (`ejercito_de_epoca`; ya no hay botones que suelten piezas apiladas). Hoja de
  capturas: `docs/img/historia-batallas.jpg`; ejército por prompt en formación: `docs/img/ejercito-prompt.jpg` (`scripts/hoja-ejercito-prompt.mjs`). Maratón, Zama, Azincourt y Austerlitz: 16:9 y 9:16 sin fallos y nota 10 (9:16 con `scripts/plantillas/vertical-batallas.mjs`; portadas con `scripts/portadas-render.mjs`); cifras en `servidor/datos/cifras-verificadas.json`.
- Vídeo en inglés: personajes y épocas (T3–T4, 26-10). Tarjeta de personaje con nombre inglés de Wikidata
  (`nombre_en` de los 1354 líderes de `public/data/personajes.json`), los 91 cargos con su forma inglesa estándar
  (`servidor/personajes.mjs`, CARGOS_EN: «President of the United States», «General Secretary of the CPSU»…), años con
  «and» / «since» y crédito «Photo of …»; rótulos de época con el nombre inglés de historical-basemaps («Holy Roman
  Empire», «Ottoman Empire») y regiones romanas (Gaul, Thrace, Pannonia); bandos de la leyenda (44 nuevos en
  `textos-en.json`), leyenda de coberturas y plano de detalle (partes, HUD) en inglés. En español, los dos cargos que
  salían en inglés («Reich Chancellor…», «Premier…») pasan al español. Prueba: `scripts/prueba-video-idiomas.mjs` (en la
  puerta en versión rápida, ~8 min; la completa, `npm run prueba-video-idiomas-completa`, para el QA nocturno; fotogramas `docs/img/video-en.jpg` / `docs/img/video-es.jpg`). Fotos de las tarjetas obligatorias si hay crédito
  (aviso rojo si no cargan), años auditados contra Wikidata, tarjetas que no tapan el lugar marcado y ciudades sin pisarse.
- Falta: narración (locución) y miniaturas de la galería en inglés; arsenales por país (`servidor/datos/arsenales.json`)
  y estilos importados; avisos poco frecuentes de herramientas sin patrón (salen en español).


**Fase 1 (hecha, 24-10-2026).** Estilo seleccionable «Videojuego (estrategia)» (`src/estilos.ts`, `src/proyecto.ts`,
`src/videojuego.ts`, `src/modelos3d.ts`), sin IA generativa: rampa de altitud de juego y relieve con sombras frías y luces
cálidas, relieve 3D exagerado ×2, cielo de día con bruma corta, tilt-shift de maqueta; cámara de estrategia (tomas en
planta → 52° en diagonal, también cuando lo pide el chat); piezas 3D con acabado de juego (sol cálido y duro, contraluz
fuerte, reflejos más vivos, tonos ACES). Elegible en el editor, el MCP, el chat y con «Estilo: videojuego». Prueba:
`scripts/prueba-videojuego.mjs` (en la puerta). Hojas antes/después: `docs/img/videojuego-naval.jpg` y
`docs/img/videojuego-ataque.jpg` (`scripts/videojuego/hoja.mjs`).

**Fase 2, primera tanda (hecha, 24-10-2026).** Cámara de estrategia también en el servidor MCP: los planos de
`planos_de_camara`, el `establecer` de ciudad y la plantilla de reel pasan por `tomasDeEstilo` (`servidor/videojuego.mjs`,
copia JS de `src/videojuego.ts`). Anillo de selección de juego bajo las unidades de tierra de un bando (filo luminoso y
halo de su color, materiales propios; no en buques, aviones, mercantes ni civiles), visible solo con el acabado
'videojuego' (`src/modelos3d.ts`, `crearAnilloJuego`). Prueba: `scripts/prueba-videojuego.mjs` (bloques 5 y 6). Hoja:
`docs/img/videojuego-ataque-fase2.jpg` (antes: `docs/img/videojuego-ataque.jpg`).

**Fase 2, segunda tanda (hecha, 24-10-2026).** Plano de héroe y holograma de juego: el plano de detalle (héroe con mar de
nubes y sol, holograma con contorno y rótulo 3D, ya en `src/plano-detalle.ts`) lleva con el estilo videojuego un bloom 2D
(`bloomJuego`: paso de brillos a ¼ y dos desenfoques sumados) y más halo de sol; sin tocar renderer ni materiales. Prueba:
bloque 7. Hoja: `docs/img/videojuego-ficha-tecnica.jpg`. Hoja de blindados (`hoja.mjs blindados`, carros en la estepa):
`docs/img/videojuego-blindados.jpg`. Arreglado: las piezas 3D iban a cota 0 y el relieve 3D (×2) las enterraba (anillo
invisible, carro velado); ahora se apoyan en `queryTerrainElevation`. El acabado de juego bajó de exposición (1,18 → 0,95,
sol 3,6 → 2,9): los carros salían lavados en blanco.

**Fase 2, tercera tanda (hecha, 25-10-2026).** El anillo de selección se pinta sin prueba de profundidad (antes que la
pieza): el relieve ya no tapa su arco trasero. Rayos X de juego (`RAYOSX_JUEGO` en `src/plano-detalle.ts`): con el estilo
videojuego y el modo 'rayosx', el fuselaje fantasma de F-15/F-16, carros (tanque, Abrams, Leopard, T-90) y Starship pasa a
cian de juego con filo de fresnel y barrido de escáner, más bloom; solo uniformes de su propio material (regla 22).
Prueba: bloques 7 y 8. Hojas naval y ataque regeneradas con la exposición nueva (`docs/img/videojuego-naval.jpg`,
`docs/img/videojuego-ataque.jpg`).

**Fase 2, cuarta tanda (hecha, 25-10-2026).** Hoja propia de los rayos X de juego (`hoja.mjs rayosx`: F-15, Leopard 2A7
y Tomahawk): el fantasma del F-15 se quemaba en cian a pantalla llena; filo de fresnel de juego y bloom de rayos X
rebajados. Rayos X de juego también en misiles (Tomahawk, Kalibr, Kinzhal). HUD térmico IR de juego: térmico virado a
verde de visor, trazo con brillo y fijación de blanco (corchetes que se cierran y giran, barra «FIJANDO %» y «LOCK»),
todo en 2D y por estilo (reglas 22 y 23). Prueba: bloques 9 y 10. Hojas: `docs/img/videojuego-rayosx.jpg` y
`docs/img/videojuego-ir.jpg` (`hoja.mjs ir`).

**Fase 2, quinta tanda (hecha, 25-10-2026).** HUD IR de juego con paleta térmica «ironbow» (negro → violeta → rojo →
amarillo → blanco) y curva 2,2 que oscurece el suelo: ya no tiñe todo de verde (el HUD sigue verde); se hace en 2D con una
tabla sobre el render en grises (`termicoIronbow`). «LOCK» al doble de cuerpo, con placa oscura y contorno. Rayos X de
misil: filo de contorno grueso solo en misiles (`MISIL_JUEGO`, uJ 2,4; el F-15 no cambia). Anillo de selección animado
(`pulsoAnilloJuego`: el halo late en tamaño y brillo) y barra de vida simple de cinco segmentos de pie al sur del anillo,
contragirada con la unidad; materiales propios (regla 22). Prueba: bloque 11. Hojas: `docs/img/videojuego-ir.jpg`,
`docs/img/videojuego-rayosx.jpg`, `docs/img/videojuego-blindados.jpg`.

**Fase 2, sexta tanda (hecha, 25-10-2026).** Rayos X de misil: halo cian 2D propio (`haloMisilJuego`, solo con
`MISIL_JUEGO`: brillos a ¼, teñidos de cian y sumados con dos desenfoques amplios); el Tomahawk ya se despega del fondo.
«LOCK» del HUD IR a cuerpo 92 (antes 54) con placa enmarcada y contorno grueso. Campo `vida` (0–1) por unidad (ficha
unidad y ruta con móvil) en el proyecto, el MCP (`vidaDe`: acepta 0–1 o porcentaje), el inspector y la capa: la barra de
vida llena sus cinco segmentos según el valor (el último a medias) y vira de verde a ámbar (≤ 60 %) y rojo (≤ 30 %)
(`segmentosVida`, `colorVida` en `src/videojuego.ts`); materiales propios (regla 22). Prueba: bloque 12. Hojas:
`docs/img/videojuego-rayosx.jpg`, `docs/img/videojuego-ir.jpg`, `docs/img/videojuego-blindados.jpg` (vidas variadas).

**Fase 2, séptima tanda (hecha, 25-10-2026).** Materiales de juego por pieza en carros, aviones y buques, solo con el
estilo videojuego: sombreado escalonado suave (cel: la luz directa difusa en 3 bandas por unidad con fundido 0,18; el
reflejo y el cielo intactos) y contorno de silueta invertida (copia de cada malla opaca con caras traseras empujadas por la
normal, 1,6 % del largo, tinta `#0B0F14`, sin sombra propia). Siempre sobre clones de los materiales de la copia
(privatizada antes) y conmutable: al volver al acabado de estudio, la pieza recupera sus materiales (regla 22)
(`claseJuego`, `materialCel`, `prepararJuego`, `ponerJuego` en `src/modelos3d.ts`; `escalonCel` y constantes en
`src/videojuego.ts`). Prueba: bloque 13. Hojas: `docs/img/videojuego-blindados.jpg`, `docs/img/videojuego-naval.jpg`.

**Fase 2, octava tanda (hecha, 25-10-2026).** Decorado de batalla: árboles (pino y copa) y casas low-poly instanciados
(`InstancedMesh`, un dibujo por tipo, máximo `MAX_DECORADO` = 1600 piezas) sobre el relieve, solo con el estilo videojuego
y zoom ≥ 9. Rejilla anclada al mundo con manchas de bosque y pueblos, nada en el agua (cota ≤ 1 m), nada a menos de 46 px
de una unidad o un rótulo; cada pieza apoyada en `queryTerrainElevation`. Capa propia `mm-decorado` bajo los rótulos del
mapa y bajo las piezas, con materiales, luces y renderer propios (regla 22) (`sembrarDecorado` en `src/videojuego.ts`,
`src/decorado.ts`, llamada en `src/capas.ts`). Prueba: bloque 14. Hoja: `docs/img/videojuego-blindados.jpg`.

**Fase 2, novena tanda (hecha, 25-10-2026).** Materiales de juego (cel + contorno, sobre clones, regla 22) también en
drones, helicópteros, lanzadores y blindados de ruedas y mercantes del catálogo: `claseJuego` (src/modelos3d.ts) suma las
clases `ruedas`, `dron` y `helicoptero` y trata `tipo: 'mercante'` como buque. Decorado: tejados en terracota apagada
(y pizarra en las casas de tono gris) y pueblos con ruido fractal de 3 octavas sobre un dominio desplazado (`fractal`
en `src/videojuego.ts`), sin manchas redondas a intervalos regulares. Prueba: bloque 15. Hojas:
`docs/img/videojuego-blindados.jpg` (ahora con Stryker, HIMARS, AH-64E, BTR-82A y Orlan-10), `docs/img/videojuego-naval.jpg`.

**Fase 2, décima tanda (hecha, 25-10-2026).** Contorno cerrado en aristas vivas: la copia de contorno usa una geometría
propia (comparte posiciones e índices) con normales suavizadas por posición (`normalContorno`, `normalesSuavizadas` en
`src/videojuego.ts`, `geometriaContorno` en `src/modelos3d.ts`); la malla y los materiales compartidos no se tocan
(regla 22). Decorado según la cobertura real del suelo con datos locales (`areas-urbanas.geojson` de Natural Earth y la
rejilla `bosques.geojson`, en public/data/tematicas; `indiceCobertura`, `coberturaEn`): casas solo en núcleos urbanos,
árboles en el bosque (más densos en bosque denso) y solo sotos dispersos en campo abierto; sin datos, el ruido de antes.
Prueba: bloque 16. Hoja: `docs/img/videojuego-blindados.jpg`.

**Fase 2, undécima tanda (hecha, 25-10-2026).** Texturas de juego por pieza, procedurales (sin texturas de terceros):
una DataTexture RGBA de 128² por clase (`texturaJuego` en `src/videojuego.ts`: rugosidad centrada, suciedad —polvo y
barro en tierra, chorretones de sal y óxido en buques— y ruido de desgaste; tileable y determinista), generada una vez y
compartida por clase (`texturaClase` en `src/modelos3d.ts`, 64 KB cada una, seis como mucho). Se aplica solo en los
clones cel del estilo videojuego (`materialCel`, triplanar en coordenadas de la malla, sin UV): varía la rugosidad,
ensucia más las caras que miran abajo y aclara parte de las aristas vivas (atributo `bordeJuego` = separación entre la
normal dura y la media, `bordesJuego`). Los materiales compartidos no se tocan (regla 22). Prueba: bloque 17. Hojas:
`docs/img/videojuego-blindados.jpg`, `docs/img/videojuego-naval.jpg`.

**Fase 2, tanda final (hecha, 25-10-2026).** Tinta en el costado del portaaviones aislada con fotos de cerca
(contorno apagado frente a cel apagado): era el contorno, no el color. El tope del grosor salía de la mayor medida de la
malla (3 % del largo del casco, más que su propio costado); ahora sale de la medida intermedia (`medio` en
`prepararJuego`), regla general para cualquier pieza larga y baja. Suciedad por altura real: atributos `posJuego` y
`norJuego` (posición y normal en coordenadas de la pieza, `ponerPieza` y `posicionesPieza`) y uniforme de cota de la
pieza; la suciedad es entera abajo y baja a `SUCIEDAD_ALTURA.arriba` en lo alto (`suciedadAltura`), y el término de
orientación lee z (arriba en las piezas; antes leía y, el largo, y ensuciaba la popa). Escala del triplanar igual para
todas las mallas y materiales de la pieza (coordenadas de la pieza; ya no la fija la primera malla de cada material).
Geometrías compartidas por mallas en sitios distintos pasan a una copia ligera que comparte los demás atributos; los
materiales compartidos no se tocan (regla 22). Prueba: bloque 18. Hojas: `docs/img/videojuego-naval.jpg`,
`docs/img/videojuego-blindados.jpg`.

**Multitudes de época (hecha, 02-11-2026; puntos 3–5 de `docs/noche/tareas/modo-videojuego.md`).** Con el estilo
videojuego, cada formación de época (falange, cohorte, piqueros, arqueros, mosqueteros, caballería; no carros, elefantes,
máquinas ni buques) lleva detrás el resto de su unidad: hasta 260 figuras low-poly por formación y 2400 en pantalla,
instanciadas (`src/multitud.ts`, unas 8 llamadas de dibujo para todo el campo) con el paso real entre hombres
(`planMultitud`, `PASO_MULTITUD` en `src/videojuego.ts`). Estados: quieta (respira), marcha (`velocidad` de la ruta) y
carga (en marcha a menos de 3 largos de un enemigo: corre, se inclina, se desordena). Los arqueros tiran voleas en arco
parabólico sobre la formación enemiga más cercana (`arcoFlecha`, `faseFlecha`); las masas en marcha o carga levantan polvo
(`edadPolvo`). Cámara de juego del choque: `orbitaChoque` (órbita baja a 70°). Desde zoom 9,5. Prueba: bloque 19 de
`scripts/prueba-videojuego.mjs`. Hojas: `hoja.mjs carga` (Azincourt con la carga francesa montada), `docs/img/videojuego-carga*.jpg`.

**Fase 2 (lo que queda).**
- Texturas: hecho (tandas PBR 2 y final). Nada pendiente.
- Decorado: la rejilla de bosques es gruesa (0,1°) y las áreas urbanas de Natural Earth engloban aglomeraciones enteras
  (en la estepa de la hoja de blindados todo cae en mancha urbana: casas muy densas); falta graduar densidad por tamaño
  del núcleo o usar datos más finos (p. ej. ESA WorldCover) si se descargan.
- Multitudes: la órbita del choque aún no la ofrece el chat ni el MCP (solo `orbitaChoque` en código y la hoja); las figuras
  no chocan cuerpo a cuerpo ni caen bajas; humo de pólvora para mosqueteros y artillería.


## Arsenal por país (fase 4 hecha 2026-10-25)
- Hecho: 30 países. Fase 3 añadió Italia, España, Australia, Grecia, Canadá, Indonesia, Vietnam, Argelia, Suecia y
  Emiratos Árabes Unidos (cotejados con el wikitexto de ejército, fuerza aérea y marina) y confirmó los 6 que seguían
  `verificado:false` con la página de cada sistema; ya no queda ninguno.
- Modelos 3D que faltan (hoy «≈»): T-64BV, Challenger 2, Leopard 2A4 / M60T, T-90S, Siper, S-300PS/PMU2/VM, F-4E, J-16,
  F-15J, destructor Choe Hyon, Pongae-5 (KN-06), Oliver Hazard Perry / Miecznik, Leopard 1A5BR, Gepard 1A2 / RBS 70,
  K1A1, MANSUP; y de la fase 3: Otomat/Teseo Mk2, Leopardo 2E, Leopard 2A6 HEL/2A4, FDI HN (Belharra), CF-188 Hornet,
  Leopard 2A6M/2A4M CAN, RBS 70 NG, Leopard 2A4/2RI, Starstreak/Skyshield, T-90S/T-54/T-55, Kh-35 Uran, T-90SA,
  Gripen C/D, Strv 122, RBS 15, F-16E/F Block 60, corbeta Baynunah.
- Fase 4 hecha: categorías opcionales helicoptero, submarino, dron y bombardero (`null` donde el país no las tiene;
  bombardero sólo EE. UU., Rusia y China), cotejadas con el wikitexto; capital de cada país en el JSON; lógica común en
  servidor/arsenales-nucleo.mjs y botón «Colocar arsenal de un país…» en el inspector vacío (prueba
  scripts/prueba-arsenal-editor.mjs en verificar.mjs).
- Pendiente: modelos 3D de la fase 4 que van como «≈»: MQ-9 Reaper/MQ-9B, RQ-4B Global Hawk, AH-1J/AH-1S Cobra,
  AH-64D (variante), Mi-24, AS565 Pantera/Fennec, Type 214/209 (Reis, Papanikolis, Nagapasa, Egipto), Agosta 90B,
  Upholder/Victoria, Hai Lung, IAI Heron I, Wing Loong I, CH-5. China dron (GJ-2/Wing Loong II) sigue `verificado:false`
  (la página de Wikipedia daba error por ritmo).

## K · Subtítulos (hecho 2026-10-26, primera pieza de la Fase 2)
- `servidor/subtitulos.mjs` (puro): de `p.narracion` o, sin ella, de títulos y cartelas con sus tiempos, saca subtítulos
  `.srt` y `.vtt` con las reglas de subtitulado: líneas ≤ 42 caracteres, ≤ 2 líneas con corte equilibrado (nunca tras
  «de», «la», «the», «of»…), ≥ 1 s, sin solapes; un borde a < 0,3 s de un corte de cámara se lleva al corte; los tramos
  largos se reparten en bloques en proporción a su texto. Idioma del proyecto (`opciones.idioma`; `Language: en` en el .vtt).
- Quemado en el render: `p.subtitulos` lo pinta `src/overlay.ts` (`pintarSubtitulos`), igual en editor, `eeFoto` y vídeo.
  Placa negra al 62 %, Inter seminegrita, centrados; 9:16 en la franja D de la rejilla (bajo la leyenda viva, por encima de
  la zona de la interfaz de la app); 16:9 abajo en el 58 % central, por encima de la línea de fuente (leyendas en las
  esquinas); con un título abajo en pantalla suben. Sin ffmpeg.
- Herramienta MCP `subtitulos` (quemar, video): guarda `.srt`/`.vtt` en `Salidas/Subtítulos/` o junto al .mp4.
- Lote: `encargarLote` acepta `subtitulos: true` por encargo (los genera y los quema). **Pendiente** cuando exista
  `servidor/lotes.mjs` (Fase 2, aún no está en main): llamar a `subtitularProyecto` como paso del lote y guardar el
  `.srt`/`.vtt` junto a cada .mp4 terminado.
- Prueba: `scripts/prueba-subtitulos.mjs` (en la puerta). Hoja: `docs/img/subtitulos-hoja.jpg` (`scripts/subtitulos/hoja.mjs`).
- Falta de K: voz, música, render en la nube, publicación y métricas; subtítulos palabra a palabra (karaoke) cuando haya
  voz con marcas de tiempo.

## Épocas hasta 2026 (hecho 2026-10-26)
- Historia → Épocas llega a 2026 (2000, 2008, 2011, 2014, 2026 desde Natural Earth con ocupaciones rayadas), botón
  «Usar estas fronteras de <año> en el mapa del proyecto» con editor y aviso, año grande y leyenda, ES/EN. Prueba:
  `scripts/prueba-epocas.mjs` (puerta, +11). Hoja: `docs/img/epocas-2026.jpg`. Falta: Donbás 2014-2022 (sin datos libres).

## Capa histórica en el editor (hecho 2026-10-27, rama mapas-historicos-editor)
- Panel «Capa histórica»: año libre o época por nombre (Paleolítico… Hoy), dice qué instantánea se ve (1750 → 1783),
  estilo político / solo fronteras / superpuesta con opacidad, nombres y ocupados, «Cambiar de año aquí» con fundido;
  globo y plano, 16:9 y 9:16, editor y render, ES/EN; MCP `capa_historica`. Datos nuevos: 1878, 1930, 5000/4000 a. C. y
  Paleolítico (costa −120 m de ETOPO 2022 y hielo de PaleoMIST, CC BY 4.0). Prueba `scripts/prueba-capa-historica.mjs`
  (puerta, +12). Hoja `docs/img/capa-historica.jpg`. Falta: 1750 exacto y 1940–44 (sin fuente libre), yacimientos y
  rutas de migración del Paleolítico (sin fuente libre confirmada). Detalle: `docs/epocas/CAPA-HISTORICA.md`.

## Ferrocarriles históricos 1804–hoy (hecho 2026-10-27, rama ferrocarriles-1804-1846)
- 20 piezas 3D de época con periodo, medidas y referencia de Commons (src/ferrocarriles-historicos.ts; grupos «Ferrocarriles
  históricos 1804–1846» y «1846–1900»), capas por año `ferrocarriles-1825-1846` (GB, CC BY + EE. UU., Atack) y
  `ferrocarriles-eeuu-1826-1911`, hitos mundiales (public/data/ferrocarriles/hitos-mundo.json), escenarios 19 «El nacimiento
  del ferrocarril 1804–1846» y 20 «El ferrocarril de 1825 a hoy» (16:9 y 9:16, ES/EN). Prueba `npm run prueba-ferrocarriles`.
  Hojas: docs/img/ferrocarriles-piezas.jpg, ferrocarriles-escenario.jpg, ferrocarriles-escenario-mundo.jpg. Fuentes y huecos:
  docs/ferrocarriles/FUENTES.md. Falta: SIG libre fechado de Alemania, Francia, Rusia y alta velocidad (OSM); piezas de
  1900–1950 y 1950–hoy (Shinkansen 0, TGV PSE) con referencia; coche de 1.ª del L&MR y túnel de Wapping (sin foto libre localizada).
## Batallas reconocibles por su lugar (hecho 2026-10-27, rama batallas-lugar)
- Las 8 batallas con suelo real (ESA WorldCover 2021 + ríos OSM), rótulos de ríos/costa/pueblos/colinas ES/EN, plano de
  situación con pin que acerca la cámara al campo, globo de situación y QID de Wikidata; Gaugamela y Zama «ubicación
  aproximada». Datos: `scripts/batallas-lugar.py`; aplicar: `scripts/aplicar-lugar-batallas.mjs`; hoja
  `docs/img/batallas-lugar.jpg` (`scripts/hoja-batallas-lugar.mjs`); prueba en `scripts/prueba-historia-en.mjs` (4a/4b).
## L · Cadenas de valor (fase 1 hecha 2026-10-27, rama cadenas-valor)
- Pestaña «Cadenas» (galería con portada, formato 16:9/9:16, idioma del vídeo ES/EN, «Abrir en el editor», «Esquema» y
  fuentes de cada cadena). Plantilla `servidor/cadenas.mjs`: `public/cadenas/<id>.json` (etapas, nodos con lugar, QID,
  pieza 3D, papel y fuente; flujos barco/avión/tren/camión/cable con fuente) → proyecto normal con eslabones por etapas,
  países, flechas en arco con vehículo, leyenda de etapas, cifra con su fuente y créditos. Modo esquema sin mapa
  (elemento `esquema`, `src/esquema.ts`): «Cómo se hace un chip» según ASML. MCP `cadena_de_valor` (lista, id, datos
  nuevos; lo que no tiene fuente no se pinta y vuelve en `sin_pintar`). Piezas con más detalle: fábrica de chips,
  portacontenedores, mina, centro de datos y terminal (`docs/img/cadenas-piezas-antes-despues.jpg`).
- Prueba `scripts/prueba-cadenas.mjs` (puerta, +13). Hoja `docs/img/cadenas-valor.jpg`.
- Siguiente cadena = un JSON más en `public/cadenas/` y su id en `indice.json` (y `node scripts/cadenas/hoja.mjs` para
  su portada). Falta: las 11 cadenas de la fase 2; flujos con cifras de volumen (comtrade/USGS) cuando haya fuente.

## Fase 1.2 · Cadenas de valor (supply chains) — aprobada 27-10-2026
Módulo «Cadenas de valor»: plantilla reutilizable (mapa + modo esquema), pestaña propia, chat/MCP `cadena_de_valor`, ES/EN,
16:9 y 9:16, cada nodo con fuente oficial (sin fuente no se pinta), piezas con más detalle y texturas.

| # | Cadena | Precisión esperada | % uso semanal estimado | Estado |
|---|---|---|---|---|
| 0 | Plantilla + pestaña + texturas/detalle de piezas | — | 3–4 % | 🔄 rama `cadenas-valor` |
| 1 | Semiconductores (TSMC) | Alta | 1–1,5 % | 🔄 piloto |
| 2 | iPhone (Apple) | Alta | 1 % | 🔄 piloto |
| 3 | Café | Alta | 0,7 % | 🔄 piloto |
| 4 | Uranio | Alta | 0,7 % | ⏳ |
| 5 | Minería | Alta | 0,7 % | ⏳ |
| 6 | Commodities | Alta | 0,7 % | ⏳ |
| 7 | NVIDIA | Alta | 1 % | ⏳ |
| 8 | Broadcom | Alta | 1 % | ⏳ |
| 9 | Meta (funcionamiento: centros de datos, cables) | Alta/media | 1 % | ⏳ |
| 10 | Microsoft | Alta/media | 1 % | ⏳ |
| 11 | Google | Alta/media | 1 % | ⏳ |
| 12 | Starship (SpaceX) | Media | 1 % | ⏳ |
| 13 | Ensamblaje de robots y vehículos Tesla | Media | 1 % | ⏳ |
| 14 | Robot Optimus | Baja (pocos datos públicos; «estimado») | 0,7 % | ⏳ |
| | **Total** | | **~16–19 %** | |

### Plan de gasto acordado (27-10): hasta 50 % del uso semanal
| Bloque | % | Cómo |
|---|---|---|
| Fase 1.2 · 14 cadenas de valor (incluye detalle y texturas de sus piezas) | 16–19 % | Agente «cadenas-valor»: plantilla + 3 piloto → revisión → 11 restantes en tandas de 3–4 |
| Texturas y detalle del resto del catálogo (militar, monumentos, ciudad, época) | 4–5 % | Agente «texturas-catalogo»: materiales PBR, geometría donde se ve, antes/después por familia |
| Margen para correcciones de revisión | ~1 % | — |
| Tope | 50 % semanal | Lectura de uso en cada hito; a 47 % solo se fusiona y se entrega |

### Añadidos 27-10 (trabajo continuo 24/7, tope 50 % semanal; solo información 100 % fiel con fuente)
| Rama | Tarea | % estimado | Estado |
|---|---|---|---|
| `ferrocarriles-1804-1846` | Ferrocarriles 1804–1846 (GB, EE. UU., Estados alemanes; contexto napoleónico y Congreso de Viena): locomotoras 3D fieles con fuente de museo, red por años, escenario ES/EN | ~4 % | 🔄 |
| `ferrocarril-historia` | Mapa ferroviario del mundo desde 1825 hasta hoy, animado por años (datos libres por país + OpenStreetMap actual; huecos documentados, nunca inventados) | ~4–5 % | ⏳ tras la anterior |
| `internet-historia` | Internet desde sus orígenes: cables telegráficos submarinos (1850–), ARPANET 1969, NSFNET, cables de fibra y centros de datos hasta hoy, con fuentes primarias | ~4 % | ⏳ |

### Calendario (hora Bogotá) — tope 50 % semanal hasta la renovación (dom 1-11, 16:00)
| Día | Trabajo | Entrega | % acumulado aprox. |
|---|---|---|---|
| Mar 27 (hoy) | Fusionar carpeta de salidas y L; cadenas: plantilla + 3 piloto (TSMC, iPhone, café); texturas con detalle visible; ferrocarriles 1804–1846 (fuentes y piezas) | Informe 20:00 | 30 % |
| Mié 28 | Revisar y fusionar las 3 cadenas piloto, texturas y ferrocarriles 1804–1846; arrancar cadenas 4–7 (uranio, minería, commodities, NVIDIA) | Informe 8:00 y 20:00 | 36 % |
| Jue 29 | Cadenas 8–11 (Broadcom, Meta, Microsoft, Google); ferrocarril de 1825 a hoy | Informe 8:00 y 20:00 | 42 % |
| Vie 30 | Cadenas 12–14 (Starship, ensamblaje Tesla, Optimus); internet desde sus orígenes | Informe 8:00 y 20:00 | 47 % |
| Sáb 31 | Solo revisión, fusión y entrega final (sin agentes nuevos) | Informe final 20:00 | ≤ 50 % |
| Dom 1-11 | Renovación del uso a las 16:00: se planifica la fase 2 (voz, música, narración EN) | — | 0 % |

### Decisión 27-10 · texturas (opción A)
- Rama `texturas-catalogo` NO se fusiona: efecto de sombreado casi invisible en blindados/buques/aviones y +7–61 % de coste por fotograma.
- Esta semana: las piezas de las cadenas de valor llevan su detalle completo (incluido en la fase 1.2).
- Semana del 2-11 (tras la renovación): detalle real pieza por pieza del resto del catálogo, empezando por blindados (geometría con normales por ángulo de arista, mallas de detalle instanciadas, referencias de Wikimedia Commons), 20 piezas más usadas · 8–15 % del uso semanal.

## Fase 1.3 · Movimientos de ejércitos y choques (antes de la fase 2) — anotada 27-10
Estilo de referencia: los mapas animados de batallas tipo «Kings and Generals» (inspiración de estilo, con recursos y datos propios; nada copiado).
- Desplazamiento de ejércitos por rutas reales (marchas, columnas, flancos), con fechas y fuente por movimiento.
- Choques: frentes que se encuentran, empuje y retroceso, envolvimientos, roturas de línea, retiradas y bajas con cifra y fuente.
- Escala estratégica (campañas por países) y táctica (campo de batalla), sobre la capa histórica del año.
- Unidades de época fieles (piezas de los ejércitos de época y de la fase 1.2), banderas y uniformes de su año.
- Bilingüe ES/EN, 16:9 y 9:16, verificado con capturas y prueba antes de subir.
- Alcance (27-10): ejércitos de TODAS las épocas (Antigüedad, Edad Media, Edad Moderna, napoleónica, guerras mundiales, Guerra Fría y actuales), 100 % fieles con fuente.
- Primer paso de la fase: estudiar a fondo los vídeos de Kings and Generals (análisis de estilo y estructura narrativa, sin copiar contenido) y escribir docs/estilo/batallas-estructura.md: contexto político → fuerzas y mandos → terreno → despliegue → fases del combate → desenlace y consecuencias; ritmo de cámara, escalas, iconografía de unidades, flechas de movimiento, choques y bajas. Esa estructura se vuelve la plantilla de todas las batallas.
- Coste estimado: 8–12 % del uso semanal (plantilla + 1 batalla por época como piloto); se hace tras la fase 1.2, con el uso renovado.
- Ferrocarriles: pendiente para la ronda de detalle de la semana del 2-11: Göltzschtal (pisos de arcos en volumen), Olive Mount (roca, no ladrillo), ténder de John Bull y DeWitt Clinton (con medidas de fuente).
