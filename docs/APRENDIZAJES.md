# Aprendizajes permanentes de Electric Eye

Reglas que salieron de errores reales. Se aplican a TODA historia (chat, plantilla, MCP, galería, agentes) y las hace
cumplir la verificación automática cuando es posible. Cada error nuevo que señale el usuario se corrige en general
(nunca solo para un mapa) y se añade aquí.

| # | Regla | De qué error salió |
|---|---|---|
| 1 | Nada se queda fijo sin motivo: país, rótulo, ruta, zona, ficha o capa viven solo en los tramos del guion que los tratan | «Rusia» realzado todo el reel del Ártico (19-10) |
| 2 | La leyenda (convenciones) solo muestra lo que se ve y es relevante en ese plano; nunca una entrada de algo fuera de cuadro | Pastilla «Rusia» con Japón en pantalla; «Irán» sobre Líbano (19-10). Se mide por identidad (los elementos de cada entrada), nunca por parecido de color: la ruta azul «era» el gris de Rusia. Toda pieza declara su `bando`; sin él, solo cuenta para una fila hecha a mano de su misma familia de color (servidor/bandos-leyenda.mjs) |
| 3 | Todo texto en pantalla dura al menos su tiempo de lectura (servidor/lectura.mjs) | Rótulo T-90M 1,7 s de 2,1 s; HIMARS 1 s de 2,1 s |
| 4 | Fuentes en una línea pequeña arriba a la izquierda; la lista completa queda en el proyecto | Caja de fuentes enorme bajo la leyenda (19-10) |
| 5 | Zonas seguras oficiales de TikTok/Meta: nada de texto en la columna de botones (x ≥ 780 desde y 840) | Zona de TikTok más estrecha que la de terceros |
| 6 | Solo fuentes de datos libres y exactas; cifra sin fuente no sale | Regla del usuario |
| 7 | La vista previa no baja su resolución (modo rendimiento recorta detalle, no píxeles) | Editor borroso (19-10) |
| 8 | Barra superior: nada se corta; «Chat» y «Exportar» siempre visibles | «Vídeo listo…» empujaba Exportar (19-10) |
| 9 | Una capa que se pone con un botón se ve al instante, también con el editor parado en 0 s | Rutas comerciales invisibles al pulsar (19-10) |
| 10 | Los vídeos finales los renderiza el usuario con su GPU; los agentes entregan proyectos y hojas de fotogramas | Render por software, ~16 s por fotograma |
| 11 | Una medida («≈ 480 km») va en el plano de lo que mide (pieza o línea de medida); nunca la traslada el ajuste de lectura a otro plano | Naval 9:16: «≈ 480 km» acababa en el último plano y parecía el largo de la ruta de los aviones (20-10) |
| 12 | En vertical, la zona de interés (cualquier zona resaltada, país de hoy o de época, medida por su forma real en cuadro; sin forma, ≥ 3 nombres) va centrada en y 760 ± 180 y no es una franja estrecha con media pantalla de relleno debajo | Elecciones 9:16: Europa arriba y medio cuadro de norte de África (20-10); épocas 9:16: el Imperio aqueménida arriba y no contaba por no ser un país de hoy (20-10); países de hoy 9:16 (24-10): China o Vietnam solos arriba con medio cuadro vacío pasaban por no llegar a 3 nombres |
| 13 | Un rótulo de objeto («Petroleros», «Portaaviones») solo sale con su objeto a la vista; recortar_vidas le devuelve la vida en el plano del rótulo | Explicador de Ormuz: «Petroleros» sobre mar vacío (20-10) |
| 14 | Nada mueve ni repinta un control de la barra mientras está en uso (desplegable abierto) ni mientras hay un botón pulsado (se reajusta al soltar); se prueba con clic real y CPU cargada (scripts/prueba-barra.mjs, scripts/prueba-menu-mas.mjs) | «Formato» y «Zona segura» no se dejaban usar: la barra se replegaba y los cerraba (20-10); todas las acciones del menú «⋯ Más» fallaban con una pulsación normal (20-10) |
| 15 | Un mapa de época no impone estilo (atlas por defecto) y sale limpio: rotula los protagonistas y sus vecinos inmediatos, en español, sin culturas sin estado; «Todos los nombres» es opcional | Épocas 20-10: «Bell-shaped burials culture», «White Sheep Turks» y decenas de pueblos rotulados; grabado obligatorio antes de 1900 |
| 16 | Un nombre automático tapado por un texto de la pieza se apaga entero (caja medida con sus líneas reales), en TODOS los estilos y con la letra de cada uno; el revisor lo avisa aparte | «CONGRESO DE VIENA» sobre «REINO DE LAS DOS SICILIAS» en tres líneas (20-10); en el hipsométrico «ÁFRICA» bajo «ROMA EN SU APOGEO» y ciudades bajo títulos: solo valía en el atlas (23-10) |
| 17 | El render espera a que estén los datos que pinta (fronteras del año), no a un reloj fijo | Bajo carga salían fronteras de otro año o ninguna (20-10) |
| 18 | Ningún icono queda como cuadro blanco: un marcador sin texto es solo su punto (rojo, con pulso), sin cartela, chip ni placa vacíos; el revisor de fotogramas falla ante cualquier cuadro blanco macizo | Batalla de Boyacá (20-10): los extremos de la ruta medida Tunja–Puente de Boyacá salían como cuadros blancos |
| 19 | Ninguna cifra en pantalla sale de memoria: se pide a una API abierta con dato_con_fuente (Banco Mundial, Wikidata, EIA, R4V, ACNUR) o está en servidor/datos/cifras-verificadas.json; las medidas sobre el mapa van en su lista de excepciones con motivo | El reel de Taiwán mostraba «96 % de energía importada» cuando el guion y el registro ya decían 95 % (24-10) |
| 20 | En el editor nada lee píxeles de un lienzo (getImageData, toDataURL) dentro de un clic o de un pintado: la lectura espera a todo el dibujo pendiente de la GPU. Se pide para un momento de reposo (requestIdleCallback) y se repinta con el valor leído; se mide con `scripts/medir-demo-editor.mjs` | Editor tras pulsar «Demo»: la lectura del color de los créditos (overlay.ts, luminanciaMedia) bloqueaba 6,6–16,7 s con la CPU cargada (24-10); diferida, 0,8–1,5 s |
| 21 | Las fronteras de época son del momento del hecho: si la instantánea más cercana es posterior a un cambio decisivo se pide una anterior (`epoca({fronteras})`) y la fuente lo aclara; un error de los datos de época se corrige en su preparación (`CORRECCIONES`), nunca se tapa en un mapa. Las cifras de una etiqueta no se parten entre líneas | Batallas 24-10: Gaugamela (331 a. C.) caía en las fronteras de 323, ya imperio de Alejandro; en 1815 Waterloo salía en el «Imperio austríaco» (historical-basemaps); «50 / 000–250 000» partido en la tarjeta de la cifra |
| 22 | Un estilo nuevo se registra en TODAS partes a la vez (tipo EstiloId, nombre, paleta, opciones, MCP, chat, «Estilo: …» del pedido) y un acabado 3D por estilo solo cambia luces, entorno y tonos de la escena, nunca los materiales compartidos entre piezas (los usan otras escenas: catálogo, monumentos) | Estilo videojuego, H fase 1 (24-10): el MCP tenía la lista de estilos copiada en tres sitios |
| 24 | En una cadena de valor, sin fuente {url, título, fecha} no hay nodo, flujo ni cifra: el validador no lo pinta y lo dice; una cifra de pronóstico sale «(estimado)»; un rol se escribe con lo que dice la fuente ("proveedor de Apple en Henan"), no con lo que «se sabe» | Cadenas de valor (27-10): la lista de proveedores de Apple da lugares pero no qué pieza hace cada uno | scripts/prueba-cadenas.mjs |
| 23 | Un efecto de imagen propio de un estilo (bloom, halo) se compone en 2D sobre el lienzo ya pintado y se activa por estilo y modo; no se mete en el renderer ni en materiales compartidos | Bloom del héroe/holograma de juego (H fase 2, 24-10) | scripts/prueba-videojuego.mjs (bloque 7) |
| 25 | En el reel (9:16), un rótulo, pin o columna que se alarga para que dé tiempo a leerlo solo cruza al plano siguiente si su punto queda allí en el encuadre seguro (columna útil y franja B del reel, o el cuadro con margen en 16:9) y fuera de la franja desenfocada al menos el 80 % de ese tramo; si no, se corta con el cambio de plano y la lectura se resuelve dentro de su plano (servidor/legibilidad.mjs, cruceInseguro; prueba: scripts/prueba-reel-90.mjs) | Reel de Taiwán 90 s (QA 03-11): «Kinmen» y «Matsu» alargados al plano siguiente con el punto fuera del cuadro; «Cierre del norte» y «GNL de Yong-An» en la franja desenfocada |
| 26 | Cada plano estrena al menos un protagonista: la plantilla de reel no da a un paso más planos que cosas que estrenar (título, rótulos, cartela, aviso, cierre, llamada, piezas), reparte cartela, aviso y rótulos en los planos libres y, si sobran planos, monta menos (nunca por encima de 4,5 s por plano) (servidor/plantilla-reel.mjs, repartirConEstreno) | QA 03-11: guiones con menos pasos que planos dejaban planos «sin estreno» |
| 27 | Todo marco de referencia o posición calculada (Tierra, satélites, cuerpos) se contrasta en una prueba con otra ruta de cálculo independiente y una tolerancia física (p. ej. < 0,05°); un modelo «aproximado» no se da por bueno sin medir su error | Tierra del espacio girada 0,58° (modelo IAU sin precesión) frente a SGP4 (08-11) |

## Cómo se hacen cumplir

- **Regla 1** — `servidor/vida-guion.mjs`. El revisor (`revisar_proyecto`) avisa «Vida: … elemento persistente sin
  motivo» cuando algo dura hasta el final (o > 60 % del vídeo) y cruza ≥ 3 planos seguidos sin que ningún texto de esos
  planos ni la `narracion` del proyecto lo nombre (sin acentos ni mayúsculas). `recortar_vidas` lo recorta a los planos
  que lo nombran; el chat la aplica en su paso de revisión. Protagonista de toda la pieza solo si el guion lo declara
  (`"fijo": true`, el país del título del gancho o un bloque de ≥ 3 países del mismo color). La plantilla de reel pasa
  la narración de sus pasos (`locucion`, `trata`) al proyecto; la galería (`scripts/escenarios/generar.mjs`, con la
  locución de cada plano) y los reels de 90 s (`scripts/reel-maestro/reels.mjs`) se generan ya recortados. Caso del
  Ártico reproducido en `scripts/reel-maestro/artico.mjs` (hojas `docs/img/vida-por-guion-artico-*.jpg`).
- **Regla 3** — `servidor/legibilidad.mjs`. Además de desde/hasta (`servidor/lectura.mjs`), cuenta lo que el motor pinta
  de verdad: la vida recortada al corte (`vidaEnPlanos`), sin sus fundidos, sin los trozos de < 0,5 s y solo en cuadro.
  `ajustarLectura` alarga hasta el corte siguiente, adelanta la entrada al inicio del plano o la pasa al plano donde se
  ve, sin traer fallos nuevos al revisor. Bloqueante en `scripts/noche/verificar.mjs` (galería y reels de 90 s) y
  probado en `scripts/prueba-vida-guion.mjs`.
- **Reglas 11–13** — `servidor/mcp.mjs` (revisarProyecto: «La medida … sale en el plano», «El rótulo … nombra … pero no
  está a la vista») y `servidor/planos-cine.mjs` (avisoRegion/regionDePlano en avisosReel; acercarRegiones lo corrige en
  adaptarCamaraReel: cambiar_formato, editor y galería). `servidor/vida-guion.mjs` (objetosConSuRotulo dentro de
  recortarVidas; formasDe nombra también por la pieza 3D). Como el ajuste de lectura solo acepta cambios sin fallos nuevos,
  ya no puede llevarse una medida lejos de lo que mide.
- **Reglas 15–17** — `scripts/epocas/limpiar_epocas.py` y `nombres_epoca.py` (nombres en español, `cultura`, vecinos `vec`
  de cada rótulo; los llama `scripts/preparar-historico.py`), `src/epocas.ts` (filtrarRotulos: protagonistas + vecinos,
  `opciones.nombresEpoca: 'todos'`; epocasListas), `src/main.ts` y `servidor/mcp.mjs` (la época no cambia el estilo),
  `src/capas.ts` (cajaRotuloPais con líneas), `servidor/mcp.mjs` (rotulosEpocaTapados en revisar_proyecto, «rotulos»),
  `src/exportar.ts` (esperarListo espera a epocasListas) y `servidor/zona-epoca.mjs` (regla 12 con la forma de la zona).
  Regla 16 fuera del atlas: `src/capas.ts` (rotulosAlBorde en todos los estilos, después de aplicarEpocas; cajaRotuloPlano
  con tamanoPaisPlanoPx de `src/estilos.ts`; ciudadesTapadas con la caja y las líneas de cada estilo) y `src/estilos.ts`
  (BORDE_PAIS y 'tapada' en las capas de país y ciudad de todos los estilos). Bloqueante: `scripts/prueba-rotulos-estilos.mjs`
  (6 estilos, 16:9 y 9:16, en `scripts/noche/verificar.mjs`).
- **Regla 18** — `src/estilos.ts` (CON_TEXTO: las capas de cartela de papel, halo, chip y placa solo pintan con texto) y
  `src/capas.ts` (texto del marcador recortado). `servidor/cuadros-blancos.mjs` detecta cuadros blancos macizos en un
  fotograma; lo usan `scripts/comprobar-reel.mjs` (fotogramas de la galería) y `scripts/prueba-cuadros-blancos.mjs`
  (caso Tunja 16:9 y 9:16 y plantillas ataque y ruta-comercial), los dos bloqueantes en `scripts/noche/verificar.mjs`.
- **Regla 12 (países de hoy)** — `servidor/zona-epoca.mjs` (zonaPaisHoy/zonaResaltada: contorno y rejilla interior de
  `public/data/paises.geojson`), `servidor/planos-cine.mjs` (regionDePlano mide la forma; acercarRegiones recentra en
  bucle y combina zoom + recentrado en planos sin sujeto; regionEsContexto: la región es contexto si siguen en cuadro las
  piezas de un plano anterior, p. ej. la flota de Ormuz tras un corte de ritmo). Lo usan el revisor y `cambiar_formato`
  (`servidor/mcp.mjs`, puntoPais.zona), la galería (`scripts/escenarios/generar.mjs`) y los reels de 90 s
  (`scripts/reel-maestro/reels.mjs`, ahora con lugarPais y un segundo encuadre tras recortar vidas).
  Pulido 9:16 (24-10): la zona se mide también por dónde se concentra, no solo por sus extremos: cada punto de la rejilla
  interior lleva su área (`peso`) y regionDePlano da el centroide de área (`masa`); avisoRegion exige masa en y 760 ± 180
  aunque la zona llene el cuadro de arriba abajo (China arriba con Hainán abajo pasaba en mar-china-meridional, plano 1) y
  acercarRegiones centra ese centroide. `anadir_elementos` vuelve a aplicar la regla en un reel cuando se añaden países
  después de la cámara (las hojas 9:16 de energía y ranking fallaban por eso) y corregirVidas (`recortar_vidas`,
  `plantilla_reel`) también, porque recortar vidas cambia lo resaltado (reel-90 fallaba). Prueba: `scripts/prueba-planos-cine.mjs`.
- **Batallas 9:16** — `scripts/plantillas/casos.mjs` (verticalBatalla): en vertical la formación se abre a lo alto y se
  abre ×1,4 (filas separadas, no un bloque; los textos no se mueven), el contexto va sin giro centrado entre capital y campo (la ruta cabe a lo
  alto) y el gancho puede ir a otro centro (`gancho9x16`) para que se vean los dos bandos y la leyenda diga los dos.
- **Pruebas de plantillas con la máquina cargada** — `scripts/plantillas/prueba.mjs`: el clic en la pestaña del editor
  espera hasta 10 min (los 30 s por defecto de Playwright mataban la prueba antes de hacer las hojas).

- **Regla 19** — `servidor/datos/conectores.mjs` (conectores con caché en disco `servidor/datos/cache/`, 30 días; si la fuente
  cae, sirve la caché con aviso; sin caché, error y nunca un número). Herramienta MCP `dato_con_fuente` en `servidor/mcp.mjs`
  (con `aplicar_a` pone valor y sello `fuenteDato`); el chat (`servidor/chat.mjs`) y guionista/verificador (`servidor/agentes.json`)
  la usan. `cifrasSinFuente` dentro de revisarProyecto: bloqueante para cifra, columna y barras de gráfico. Prueba con red
  simulada y 3 plantillas: `scripts/prueba-datos.mjs` (en `scripts/noche/verificar.mjs`; `--red` consulta las APIs reales,
  con `NODE_USE_ENV_PROXY=1` detrás de un proxy). R4V (portal de ACNUR, situación 39) devolvía datos vacíos el 24-10-2026.
- **Regla 21** — `servidor/mcp.mjs` (herramienta `epoca`, parámetro `fronteras`; los países pintados llevan ese año) y
  `src/epocas.ts` (fronterasDe: el elemento época carga y pinta las fronteras pedidas, la esquina dice su año). Datos:
  `scripts/epocas_antiguas.py` (CORRECCIONES y corregir, aplicadas por `scripts/preparar-historico.py --antiguos <dir> [años]`;
  1815: Bélgica en el Reino Unido de los Países Bajos, Acta final del Congreso de Viena). Cifras sin partir: `src/overlay.ts`
  (geometriaCifra pega los grupos de miles y el «≈»). Probado con las variantes Gaugamela, Hastings y Waterloo de la
  plantilla «Batalla histórica» (`scripts/plantillas/casos.mjs`, nota ≥ 9 en 16:9 y 9:16, bloqueantes en
  `scripts/noche/verificar.mjs` y `scripts/plantillas/comprobar-plantillas.mjs`).
- **Regla 22** — `scripts/prueba-videojuego.mjs` (en `scripts/noche/verificar.mjs`): el estilo videojuego en EstiloId,
  NOMBRES_ESTILO, PALETAS, OPCIONES_DE_ESTILO, las tres listas de `servidor/mcp.mjs`, el chat y `servidor/estilo-pedido.mjs`;
  acabado 3D en `src/modelos3d.ts` (ACABADOS_3D/aplicarAspecto3d: luces por nombre, entorno y tone mapping de la escena).
- **Una batalla concreta se cuenta con SUS tropas, no con «lo más parecido del catálogo»** (24-10, piezas-batallas). Hastings
  salía con falanges hoplitas por muro de escudos, Gaugamela con carros egipcios por carros falcados y Waterloo con
  mosqueteros de tricornio por la línea británica de 1815: el espectador entendido lo ve al instante. Regla general: si una
  plantilla o un caso necesita una pieza «parecida», se hace la pieza propia en `src/ejercitos-antiguos.ts` (con sus
  fuentes en `nota`) y se añade al registro; nunca se deja el sustituto con un comentario. Nuevas: `muro-de-escudos`,
  `carro-falcado`, `coraceros`, `infanteria-de-linea` (hoja: `docs/img/ejercitos-batallas.jpg`).
- **Un aviso que salta en los planos que el propio director genera a propósito es un fallo del aviso, no de la plantilla**
  (24-10, c-shaders). Las tres batallas (Gaugamela, Hastings, Waterloo) ya avisaban en main de zoom rápido en `zoom_in` /
  `zoom_out` y de inclinación baja (38°) en el campo de batalla del 9:16. Regla general en `avisosCamara`
  (`servidor/direccion.mjs`): los planos `zoom_in`/`zoom_out` no avisan de velocidad de zoom, y a escala local
  (`CAMARA.zoomLocal` = 10) no se exige la inclinación mínima del atlas. Y medir antes de optimizar: el pico de
  `getProgramParameter`/`texSubImage2D` tras la Demo no se reprodujo en 3 mediciones (mediana 0,2 s), así que no se tocó.
- **Una regla de cámara de estilo tiene que vivir en cada sitio que monta tomas, no solo en el editor** (24-10,
  h-videojuego-2). La cámara de estrategia de la fase 1 solo se aplicaba al elegir el estilo en el editor o el chat: los
  planos que monta el MCP (`planos_de_camara`, `establecer` de ciudad, plantilla de reel) salían en planta con el estilo
  videojuego. Ahora `servidor/videojuego.mjs` (`tomasDeEstilo`) envuelve los tres `montarPlanos` del MCP; es copia JS de
  `src/videojuego.ts` porque el servidor corre sin compilar, y la prueba exige que las dos copias den lo mismo. Y lo que
  depende del acabado (el anillo de selección) se crea siempre con materiales propios y se enciende en `render` según
  `aspecto`: la caché de piezas no se rehace al cambiar de estilo.
- **Una marca de suelo sobre relieve exagerado se pinta sin prueba de profundidad, antes que la pieza** (25-10,
  h-videojuego-4). Con el relieve ×2 el arco trasero del anillo de selección quedaba bajo la ladera; subirlo lo despegaba
  del suelo. `depthTest: false` en sus dos materiales propios y `renderOrder` −4: el anillo se ve entero y la pieza,
  pintada después y con profundidad, sigue encima. Y un efecto de estilo sobre una escena cacheada (rayos X de juego en
  `src/plano-detalle.ts`) se aplica con uniformes del material propio en cada fotograma, no al construir la escena: la
  misma escena sirve a todos los estilos (bloque 8 de `scripts/prueba-videojuego.mjs`).

- **Vite sin vigilancia sirve módulos viejos** (25-10, h-videojuego-5). En el contenedor el límite de inotify tumba Vite
  (ENOSPC por las teselas de `relieve/`); arrancarlo con `server.watch: null` funciona, pero entonces no se entera de las
  ediciones: hay que reiniciarlo antes de cada hoja o la hoja sale igual que antes. Y la hoja de rayos X lo mostró: el
  fantasma de juego a pantalla completa (caza de cerca) se quemaba; los efectos de juego se calibran en el plano más
  cercano, no en el de la pieza entera.

- **Pulidos del 25-10 (decorado, GIF, Gaugamela 9:16)**. (1) Un polígono urbano de Natural Earth no es «todo casas»: los
  de una ciudad grande (Donetsk, ~380 km²) engloban campo entre barrios, y llenarlos al 90 % convertía la estepa del Donbás
  en un pueblo. La densidad sale del tamaño del núcleo (`densidadUrbana(km2)`, de 0,25 a 0,9) y el ruido de pueblos abre
  claros dentro del polígono. (2) Un GIF de README a 3 fps se lee como diapositivas: mejor un recorte de 7–12 s a 8–10 fps
  (≤ 1,5 MB) con lo más vistoso que la pieza entera. (3) En 9:16 no caben a lo alto la tarjeta de la cifra, dos ejércitos y
  una nota de bajas que, por ser el sujeto del plano, tiene que ir en y ≈ 760: abrir la formación solo empujaba las piezas
  bajo la tarjeta. Se resolvió quitando un elemento (la nota pasa a la etiqueta de la cifra) en vez de seguir moviendo
  cámara y piezas; si hay que mover tres cosas para que quepan, sobra una.

- (H, quinta tanda) Un `filter` de canvas no hace mapas de color: para una paleta térmica (ironbow) hay que pasar el render
  en grises por una tabla con `getImageData`, en un lienzo aparte y solo en el estilo que la usa. Con curva 1,5 el suelo
  seguía naranja: hace falta ~2,2 para que lo templado caiga al violeta y lo caliente destaque. Para engrosar el filo de
  una pieza fina sin quemar las grandes, escalar el uniforme por pieza (misiles) en vez de subir el shader para todas.
- (H, sexta tanda) Para que una pieza fina (misil) se lea en cian, un bloom general no basta: hay que teñir sus brillos y
  sumarlos con desenfoques amplios solo para esa familia (halo 2D por pieza, sin tocar materiales). Una función pura que
  importa la capa 3D (`segmentosVida`) va en un módulo sin dependencias de navegador (`src/videojuego.ts`) para poder
  probarla en Node: `src/modelos3d.ts` no se carga fuera de Vite.
- (H, undécima tanda) Texturas de juego sin UV ni descargas: DataTexture procedural tileable (ruido de valor periódico,
  el periodo debe ser entero en cada eje o aparece costura; centrar la rugosidad en su media) muestreada en triplanar con
  la posición local de la malla, inyectada en el mismo `onBeforeCompile` del clon cel tras `normal_fragment_maps`
  (ahí ya existen `diffuseColor` y `roughnessFactor`, y aún no se han usado). Una textura por clase en un Map de módulo,
  fuera de las propiedades del material, para que liberar una pieza no la destruya. Los bordes gastados salen de la
  separación entre normal dura y normal media (las mismas `normalesSuavizadas` del contorno) como atributo inerte.
- (H, tanda PBR 2) Un detalle procedural pensado para verse de cerca se convierte en camuflaje cuando la pieza ocupa
  pocos píxeles (buques de la hoja naval): medir en el shader los píxeles por mosaico con `1 / length(fwidth(coord))`
  y fundir la muestra a la media de cada canal (calculada al generar la textura) por debajo de ~14 px y entera por
  encima de ~56 px; también el relieve, que si no parpadea. El relieve (abolladuras y remaches en el canal A) va sin
  `normalMap`/`bumpMap` ni tangentes: gradiente de pantalla `dFdx/dFdy` de la altura sobre `normal` tras
  `normal_fragment_maps`, como el `perturbNormalArb` de three.js (`faceDirection` y `vViewPosition` ya existen ahí).
  Ojo: el «camuflaje» de los buques NO venía de la textura (pintarlas de rojo plano lo dejaba igual), sino del contorno
  de silueta invertida: a grosor fijo, las partes pequeñas de cubierta lo derramaban sobre ella. Se arregla limitando el
  grosor a una fracción de cada malla y alejando la tinta de la cámara 2× su grosor (pierde contra la superficie vecina,
  sigue en la silueta). Antes de tocar un shader, aislar la causa con una prueba de color plano.
- (H, séptima tanda) Un sombreado cel sobre MeshStandardMaterial sin reescribir el shader: en `onBeforeCompile`, tras
  `lights_fragment_end`, escalar `reflectedLight.directDiffuse` por banda/luminancia (con `customProgramCacheKey` propio
  para no mezclar programas). Siempre sobre clones: privatizar la copia antes, guardar los originales y conmutar al cambiar
  de estilo, y mantener al día la lista de opacidades (i.mats). El contorno de silueta invertida debe ir marcado
  `sinSombra`/`propio`, o entra en la silueta proyectada y en los fundidos.
- (H, octava tanda) Decorado instanciado sobre relieve: sembrar en una rejilla anclada al mundo (celda en px de mundo a
  zoom entero) para que no «nade» al mover la cámara; acotar por número de instancias ensanchando la celda; resembrar cada
  30 fotogramas aunque la vista no cambie, porque `queryTerrainElevation` da null hasta que llegan las teselas. Para que no
  tape rótulos, la capa custom va antes del primer `symbol` del estilo (y así también bajo las piezas 3D).
- (H, novena tanda) Al pasar de ruido de valor a fractal (media de octavas) baja la varianza: hay que bajar los umbrales
  (pueblo 0,72→0,63, bosque 0,55→0,52) o el decorado se queda a la mitad. Medir piezas por tipo antes y después en la
  misma vista. Desplazar el dominio con otro ruido grueso rompe la cadencia regular de las manchas.
- (H, décima tanda) El contorno por silueta invertida se abre en las aristas vivas porque cada cara se empuja por su
  normal dura. Arreglo barato: geometría propia de la copia de contorno (comparte posición e índice) con un atributo
  `normalContorno` = media de normales por posición cuantizada; la malla original no se toca (regla 22). Para cobertura
  del suelo bastan los GeoJSON locales (areas-urbanas, bosques) con índice de cajas por celda de 1°: casas solo en lo
  urbano elimina las casas sueltas del campo.
- (H, tanda final) Para aislar un defecto de juego (tinta frente a color), fotografiar la pieza de cerca tres veces:
  normal, sin contornos y sin clones cel; donde desaparece la mancha está el culpable. El tope del contorno debe salir de
  la medida intermedia de la malla, no de la mayor: en cascos largos y bajos la mayor es el largo y el tope no frena
  nada. Las piezas tienen z arriba (y es el largo): todo lo que dependa de «arriba/abajo» debe leer z en coordenadas de
  la pieza, no de la malla; para eso, atributos propios en coordenadas de la pieza, separando las geometrías compartidas
  por mallas en sitios distintos con una copia ligera.
- (Arsenal por país, fase 1) El «equipo principal» de un país no es el más moderno sino el que más pesa en servicio hoy
  (Rusia: T-72B3 más que T-90M; China: J-16 más que J-20; Turquía: KAAN aún no sirve). El índice
  `servidor/datos/arsenales.json` guarda el nombre real y la pieza del catálogo por separado: si la pieza es un sustituto
  lleva `aprox` + `falta`, y sin fuente primaria `verificado: false`. Así el mapa nunca coloca un arma que el país no tiene
  sin avisar, y la prueba `scripts/prueba-arsenales.mjs` falla si una clave deja de existir en el catálogo.

- **Modelos que faltaban al arsenal por país (T-64BV, Challenger 2, Type 96A, J-16, F-4E, S-300PS), 2026-10-25.** Antes
  de modelar una pieza nueva, buscar a qué constructor aprobado se parece y parametrizarlo: el J-16 es `flanker(true, true)`
  (Su-30 sin canards, PL-15/PL-10 y gris chino), el S-300PS es el chasis del S-400 con contenedores más finos y la cabina
  F2K, y los tres carros salen de `cascoSovietico` / `cascoOccidental` con su torre, tren y blindaje propios. Lo que
  distingue a cada uno a simple vista (ruedas pequeñas del T-64, cajón TOGS del Challenger 2, flecha FY-4 del Type 96A,
  diedro de las puntas y anhedro del estabilizador del F-4) es lo que hay que clavar. Al estrenar pieza, quitar su nombre
  de los sinónimos de la pieza «aprox» que la sustituía (el Challenger 3 tenía «challenger 2») y, en
  servidor/datos/arsenales.json, cambiar `pieza` y borrar `falta`/`aprox`. Hoja: scripts/modelos-faltan/capturar.mjs
  (Vite propio en el 5793) → docs/img/arsenal-modelos-faltan.jpg; cámara desde proa (az 40) para que se vea el frente.
- (Arsenal por país, fase 2) Para cotejar en línea basta el wikitexto (`index.php?title=…&action=raw`, User-Agent
  genérico, 2 s entre peticiones): muchas «List of active …» son redirecciones (`#REDIRECT`) o meros `{{Excerpt}}` y una
  página inexistente devuelve la página HTML «Wikimedia Error»; hay que seguir la redirección a mano y, si el arma no sale
  en la lista, ir a la página del arma (Tomahawk, Storm Shadow) o de la rama (fuerza aérea, defensa aérea). Lo que no
  aparece en ninguna página citada se queda `verificado: false` en vez de inventar una fuente.

## Modelos que faltaban, tanda 2 (2026-10-25)
- Antes de modelar una «falta», mira si la pieza ya existe como variante por país: el F-15J ya salía de `f-15` con `crear('JPN')`
  (sin depósitos conformes); bastó una clave propia `f-15j` que la envuelve y mover el sinónimo. Lo mismo vale para cascos
  compartidos: `casco1` sirve al Leopard 1A5 y al Gepard (mismo chasis real).
- Un casquete de esfera con `thetaLength` pequeño y escalado a 0,5 desaparece en la hoja: para antenas de radar planas
  (Gepard) usa una caja fina; revisa siempre la hoja a ojo antes de dar la pieza por buena.
- Cuidado con los sinónimos genéricos: «gepard» ya era la fragata Gepard 3.9, así que el antiaéreo va con «flakpanzer gepard»/«gepard 1a2».
- (Arsenal por país, fase 3, 2026-10-25) Una «Wikimedia Error» de ~1,9 KB también sale por limitación de ritmo, no sólo
  por página inexistente: reintentar con pausa antes de darla por perdida. Para confirmar un `verificado:false` lo eficaz
  es la página del propio sistema y su lista de operadores (Leopard 2, Storm Shadow → Arabia Saudí, Harpoon → Canadá,
  Kh-35 → Vietnam), no más páginas de ramas. Muchos ejércitos medianos usan variantes antiguas de modelos que sí tenemos
  (Leopard 2A4/2A6, CF-188, Gripen C/D, F-16 Block 60): van como `aprox` con la variante en `falta`.
## Modelos que faltaban, lote 3 (Gripen C, Strv 122, Leopard 2A6, Kh-35, RBS 15) — 2026-10-25
- Una variante cercana se saca mejor parametrizando el constructor existente (`leopard2a7(p, '2a6' | 'strv122')`, `gripen(p, true)`) que copiándolo: el Gripen C es el E con el tramo delante del ala comprimido (función `F(y)`), y las claves de `memo` deben cambiar con la variante o se reutiliza la geometría del otro.
- En misiles con alas en X, `metros` es la caja (envergadura × cos 45°), no la envergadura publicada: Kh-35 1,33 m → 0,95 m; si no, `normalizar` deforma el cuerpo.

- (Arsenal por país, fase 4, 2026-10-25) Las categorías que no todo país tiene (helicóptero, submarino, dron, bombardero)
  van en `opcionales` y con `null` explícito donde no hay: así la prueba distingue «no lo tiene» de «se nos olvidó». La
  lógica que elige las piezas vive en un módulo sin node:fs (servidor/arsenales-nucleo.mjs) para que el editor importe
  el JSON y use exactamente la misma que la herramienta MCP; la capital va en el JSON porque el navegador no tiene
  capitalDe. Un botón que crea elementos no debe dejar uno seleccionado si se espera repetirlo (el inspector cambia y el
  botón desaparece). Las «#REDIRECT» con barra (Upholder/Victoria-class submarine) también hay que seguirlas a mano.

## Aproximaciones del arsenal (2): puestos de tiro sobre trípode y submarinos por configuración (2026-10-25)
- Antes de modelar una «falta», mirar los sinónimos: el T-90SA argelino y el T-90S vietnamita ya eran la pieza `t-90s`
  (sinónimo «t-90sa»); basta apuntar el arsenal a ella, no hace falta geometría nueva.
- En la hoja, las piezas casi tan altas como largas (trípodes MANPADS) se salen del encuadre con la distancia fija de los
  vehículos: la cámara se aleja con el alto normalizado (`max(1.55, alto*2.6)`).
- Los submarinos convencionales nuevos (Agosta 90B, Hai Lung) salen de `KIT_NAVAL.submarinoCfg` con solo sus medidas.
## 2026-10-25 · Piezas «≈» del arsenal: variantes antes que piezas nuevas
- Leopard 2A6/2E, F-16 Block 60 y CF-188 salen casi gratis reutilizando el constructor hermano del mismo módulo
  (cascoOccidental + cunas + canon L55; familiaF16 con cft/espina; secciones del fa18 acortadas). Buscar primero el
  constructor hermano y cambiar solo lo que delata la variante (cuñas, depósitos conformes, falsa cabina, tomas en D).
- Un sinónimo genérico («hornet», «f-18») debe apuntar a la variante más extendida, no a la última pieza creada; y no
  repetir sinónimos entre piezas («growler» ya era del S-400).
- Hoja con Vite propio (scripts/modelos-aprox/capturar.mjs, puerto 5794): en buques la cámara necesita ~2,4 × el largo
  normalizado o se corta la proa; los que vuelan sin suelo (userData.vuela).
- (Helicópteros y submarinos que faltaban, 2026-10-25) AH-64D, AH-1J/S, Mi-24D, AS565 Panther, Type 209/1400, Type 214 y
  Victoria salen en src/armas-helis-subs.ts sin herramientas nuevas: `KIT_AEREO.tandem` sirve también para helicópteros
  sin tren de ruedas (`ruedas: []` y patines o tren recogido a mano) y `KIT_NAVAL.submarinoCfg` cubre los SSK alemanes y
  británicos con solo cambiar eslora, radio, vela y planos de proa. Al estrenar el AH-64D se quitaron «ah-64d», «longbow» y
  «saraf» de los sinónimos del AH-64E. Una marina nueva (Grecia) necesita su ESQUEMA y su enseña en ENSENAS_EXTRA, o la
  bandera del mástil sale gris. Hoja: scripts/helis-subs/capturar.mjs (Vite propio en el 5817) → docs/img/arsenal-helis-subs.jpg;
  los `metros` del registro se copian de la medida que imprime la hoja (con rotores), no de la ficha.
## Modelos que faltaban, tanda 4 (2026-10-25)
- Baynunah, Choe Hyon, S-300VM, Pongae-5 y Siper salieron casi enteros de los kits existentes (`kit`/`casco` navales,
  `camion`/`paquete`/`orugas` de defensa): antes de escribir geometría nueva, compón con lo que ya hay.
- Un país nuevo en la marina necesita su `ESQUEMAS` y su caso en `dibujarEnsena` (ARE, PRK); si no, cae en gris de
  EE. UU. y bandera por defecto sin avisar.
- En la hoja, los lanzadores con paquete izado en vertical miden casi lo mismo de alto que de largo: la cámara a 1,8
  (pensada para carros) los corta; usa ≈ 2,8 y revisa la hoja a ojo. Las `metros` del catálogo, las que da `capturar.mjs`.
- Cuando no hay cotas oficiales (Choe Hyon, KN-06, Siper), dilo en el comentario («estimado sobre fotos, ±10 %»).
- Tanda 5 (T-55, Skyshield): antes de modelar, busca la clave en `servidor/catalogo3d.json` de main y de las ramas
  `aprox-arsenal*`: Leopard 2A4 (también el griego, idéntico), K9, Krab y Caesar ya existían. Al registrar con un
  reemplazo por texto, comprueba que el patrón casa (`assert old in s`): un registro que no entra deja la hoja colgada
  sin error (`crear` indefinido) y el catálogo con el mismo número de piezas. Varios agentes comparten la máquina:
  espera a que no haya `chrome` en `ps -eo comm` antes de lanzar `capturar.mjs`.
## Lotes (encargo K, primera pieza, 2026-10-25)
- Un lote parte de las plantillas ya probadas (`scripts/plantillas/proyectos/<id>.<16x9|9x16>.json`), no de cero: así cada
  fila hereda cámara, leyenda y lectura revisadas y solo cambian tema, título, textos y cifras.
- Nada se descarta en silencio: plantilla que no existe → «error» con la lista de las que hay; revisarProyecto con fallos,
  cifra cuya fuente no responde o idioma ≠ es sin traducir → «con avisos» (el proyecto se escribe igual). Solo «listo»
  se encola. El informe (informe.md/.csv) dice nota y avisos por fila.
- Importar `servidor/mcp.mjs` desde un script abre su transporte stdio: el script tiene que acabar con `process.exit`.
  La lógica del lote vive en `servidor/lotes.mjs` con revisar/evaluar inyectados para no crear una importación circular.
## Prueba del menú «⋯ Más» intermitente con carga (2026-10-25)
- Causa: la prueba, no la app. Tras Demo, Nuevo y Abrir esperaba 1,5 s fijos y daba por hecha la acción; con la CPU
  cargada «Nuevo» aún estaba guardando en «Trabajos» antes de preguntar (9 elementos), Abrir caía con el editor ocupado
  (sin diálogo de archivo) y el clic inicial en el editor agotaba 30 s. Sola siempre pasaba.
- Arreglo: esperas por condición (proyecto vacío, proyecto cargado = el guardado, descarga, diálogo) con `libre()` antes
  de cada acción y un reintento por acción que el informe deja escrito («tras reintento; intento 1: …»). Con 3 pruebas en
  paralelo: antes 2 de 3 rojas; después 5 de 6 verdes sin necesitar reintento y la sexta murió por OOM del cgroup
  («Target crashed»): más de 2 Chromium con SwiftShader no caben en 16 GB. Para cargar la máquina usa 2, no 3.
- Regla: en pruebas de interfaz nunca `waitForTimeout` como prueba de que algo pasó; espera a lo que tiene que pasar.
- Drones que faltaban (MQ-9A, RQ-4B, IAI Heron, Wing Loong I, CH-5): con el ayudante `male()` de
  src/armas-aereo-defensa.ts un MALE de hélice propulsora sale en ~15 líneas; lo que los distingue a simple vista es la
  cola (Y del Reaper, V invertida del Wing Loong I, H con vigas del Heron, V abierta con góndola dorsal del Global Hawk)
  y la altura del ala (alta en el CH-5). `metros` se pone con lo medido por la hoja (en vuelo, sin tren: el alto sale
  menor que el de la ficha). Al estrenar pieza, mover sus sinónimos («reaper», «heron») desde la genérica o la hermana
  que los acaparaba. Hoja: scripts/drones-faltan/capturar.mjs (Vite propio en el 5794) → docs/img/arsenal-drones-faltan.jpg.

- (Pestaña «Historia», 2026-10-26) Lo que solo se alcanza desde el chat o desde un inspector escondido, para el usuario
  «no existe»: cada capacidad nueva necesita una entrada visible en la barra. La pestaña (src/historia.ts) es solo
  interfaz: las acciones son funciones de main.ts sacadas de sus botones (`colocarArsenal`, `anadirPersonaje`,
  `usarEpoca`), así el inspector, el desplegable «Época» y la pestaña hacen exactamente lo mismo. Los proyectos de prueba
  de plantillas (scripts/plantillas/proyectos) y sus miniaturas (docs/img) se sirven con `import.meta.glob` (perezoso
  para el JSON, `?url` para las imágenes): sin copiar archivos a public/. En las pruebas con Playwright y el mapa WebGL
  por software detrás de una capa, `click` puede quedarse esperando «visible/estable» con el elemento visible: centrar
  con scrollIntoView y, si a los 4 s no entra, clic forzado en el mismo sitio (scripts/prueba-historia.mjs). Los rótulos
  de las épocas están en `properties.nombre` de los puntos `tipo: 'rotulo'`, no en `es`.

- (Pestaña «Historia» 2, 2026-10-26) Una vista previa de época a mundo entero no sirve para la Antigüedad: el
  Mediterráneo ocupa una esquina. Encuadre automático (src/historia.ts, `encuadreEpoca`): antes de 1500, la ventana de
  70°×40° con más rótulos de Estados (sin `cultura`) — da el Mediterráneo y Oriente Próximo en el 200 a. C. y Mesopotamia
  y Egipto en el 3000 a. C.—; desde 1500 el mundo, porque los mapas traen cientos de pueblos menudos (Australia, América)
  que ganan cualquier recuento. Contar por área tampoco vale (ganan Siberia y los Han). Solo se reencuadra al cambiar de
  instantánea, para que mover el año no tire el zoom del usuario. Portadas de batalla: la hoja de 6 fotogramas en una
  tarjeta de 240 px es ilegible; un solo fotograma recortado de esa misma hoja ya revisada (scripts/portadas-batallas.py,
  el 4.º, la maniobra, sin el rótulo de tiempo) es barato y no exige volver a renderizar. La rama f-ingles-3 no entra
  limpia sobre pestana-historia (conflictos en scripts/noche/verificar.mjs, docs/APRENDIZAJES.md y dist/): los textos de
  la pestaña siguen solo en español hasta fusionarla.
- (Subtítulos, K, 2026-10-26) Los subtítulos quemados se pintan en el overlay del propio motor (no con ffmpeg): así salen
  iguales en el editor, en `eeFoto` y en el vídeo, sin depender de un programa externo en Windows. Su sitio no se elige a
  ojo: en 9:16 la única franja libre es la D de la rejilla (bajo la leyenda viva y por encima de la interfaz de la app);
  en 16:9, el centro de abajo por encima de la fuente, estrecho (58 %) para no pisar leyendas de esquina. Un título de
  abajo en pantalla los manda arriba. La narración de las plantillas repite a menudo el texto de pantalla: los subtítulos
  son más útiles con una narración de verdad (locución).
## Interfaz en inglés sin renombrar código (encargo F, parte 1) — 2026-10-25

- Con cientos de textos repartidos por `main.ts`, `galeria.ts`, `chat.ts`… la vía barata y completa es traducir lo que se
  ve, no el código: diccionario con el texto exacto en español (sin espacios de borde) + patrones para los que llevan
  cifras, aplicado a nodos de texto y a `title`/`placeholder`/`aria-label`, y un MutationObserver para lo que se pinta
  después (inspector, avisos, menú «⋯ Más»). Así no se toca ninguna lógica ni ningún id.
- Guardar por nodo el par {original, traducido}: si el editor repinta el nodo con otra cosa, lo nuevo es el original; así
  se vuelve a «ES» en caliente y el observador no entra en bucle (lo que él mismo escribe ya coincide y se ignora).
- Lo que es contenido (escenarios, ciudades, piezas del catálogo, nombre del proyecto, lo que escribe el usuario) no va
  en el diccionario: se traduce aparte (parte 2), si no el editor cambiaría los textos del vídeo sin que nadie lo pida.
- La prueba busca español por letras (áéíóúñ¿¡) y palabras que no existen en inglés; el propio botón de idioma no debe
  decir «Español» con la interfaz en inglés (lo pillaba la prueba).

## Inglés en el vídeo, el chat y la galería (encargo F, parte 2) — 2026-10-25

- El idioma del vídeo es del proyecto (`opciones.idioma`), no de la interfaz: el overlay lo lee en `pintarOverlay` y
  lo pasa a lo que escribe él mismo (fuente, unidades, años, fechas, créditos). Así un proyecto en inglés renderiza en
  inglés aunque el servidor de render abra la página en español.
- El contenido (escenarios) se traduce aparte, con una tabla español → inglés y patrones de fechas, al abrir o encargar
  con «EN»; el diccionario de la interfaz no debe tocar el lienzo ni los datos.
- Las pruebas con `vite preview` en un puerto fijo pueden hablar con el servidor de OTRA copia que ya lo ocupa
  (`--strictPort` falla y el `fetch` responde igual): con varias copias trabajando, usar un puerto poco común y comprobar
  que la página es la propia (en la prueba salía `lang="es"` con el inglés guardado).
- Antes de añadir entradas al diccionario, buscar duplicados: una clave repetida en un objeto literal rompe `tsc`.

## Datos y mensajes del servidor en inglés (encargo F, parte 3) — 2026-10-26

- 612 nombres de piezas no se traducen uno a uno: casi todos son «designación (descriptor)». Una tabla de ~120
  descriptores con la terminología estándar (main battle tank, loitering munition, SSBN…) más una de nombres enteros
  (monumentos, civiles, época) los cubre; el generador marca lo que aún parece español y conserva lo ya revisado.
- La descripción de una pieza se compone (tipo, origen, usuarios, medidas): cero frases sueltas que mantener y sale
  igual en español e inglés.
- Mensajes del servidor: traducir el texto ya montado con un patrón por mensaje, no tocar quien lo escribe. Algunas
  comprobaciones comparan esos textos (evaluarDireccion busca «representa un reclamo o disputa»): cambiarlos rompería
  la puntuación. La prueba recorre los proyectos de la galería y uno hecho con fallos a propósito y exige patrón para
  cada mensaje.
- Datos que se pintan ya en su idioma (selector de modelos, galería de ciudades) no los toca el diccionario: necesitan
  repintarse al cambiar de idioma → evento `ee-idioma` en `cambiarIdioma`.
- Un generador que reescribe un JSON con campos traducidos a mano (indice.json de escenarios) los borraba: debe
  conservar los `_en` y avisar si cambió el original.


## Piezas nuevas sin nombre en inglés rompen la puerta (26-10)
- Síntoma: «Interfaz en inglés» y «Datos del servidor en inglés» fallan tras añadir piezas: el nombre_en salía igual al español.
- Causa: `src/catalogo3d-en.json` solo se rellenaba a mano con `generar-nombres-en.mjs`; las ramas de piezas no lo corrían.
- Arreglo general: `npm run build` ahora genera catálogo → nombres en inglés (sale con 1 si queda español) → catálogo otra vez.
  Así ninguna pieza nueva llega a main sin nombre en inglés. Los paréntesis descriptivos van sin gentilicio («misil antibuque»,
  no «misil antibuque brasileño»): el país ya lo dice la descripción.

## Historia: «Abrir» no enseñaba nada y datos sin traducir (26-10)
- Síntoma: «Abrir» una batalla cargaba el proyecto pero el usuario veía el mapa vacío; con «EN», la pestaña y el vídeo de
  las batallas seguían en español (nombres, bandos, cargos, rótulos, « horas», «7.000–»).
- Causa: el cabezal quedaba en 0 s (el título aún sin entrar, sin piezas); la prueba solo miraba que el proyecto se
  cargara, no que se viera. Los datos (batallas, cargos) se pintaban como texto suelto que el diccionario no conoce, y
  `proyectoEnIngles` no traducía `prefijo`/`sufijo` de las cifras.
- Arreglo general: abrir una pieza en un segundo donde pasa algo (`abrirProyecto(datos, momento)`) y probar lo VISIBLE
  (cabezal, piezas vivas, cámara sobre el campo, atlas cargado). Datos en dos idiomas en su JSON (`ficha.es/en`) y
  pintados con `data-no-traducir` + repintado con `ee-idioma`. Piezas de época nunca sueltas en el centro: en formación
  (`ejercito_de_epoca`) o dentro de una batalla de la plantilla.

- Un ejército «por prompt» se prueba por su geometría, no por si entró: `revisarFormacion` (servidor/batallas.mjs) exige
  ≥ 0,7 km entre cualquier par de piezas y cada pieza mirando a su enemigo, y la prueba comprueba también que el detector
  SÍ marca un ejército apilado (si no, una prueba que nunca falla no vale nada). Hoja: docs/img/ejercito-prompt.jpg.
- Con la máquina cargada (swiftshader, carga 15+), `cambiar_formato` dentro de `scripts/plantillas/prueba.mjs` se colgaba
  >15 min tras montar el 16:9; abrir el 16:9 guardado en un editor nuevo y pasarlo a 9:16 tarda 10–20 s
  (`scripts/plantillas/vertical-batallas.mjs`). No editar archivos que vite vigila (servidor/*.mjs importados por src)
  mientras corre una generación: recarga la página y la prueba muere con «Execution context was destroyed».
- La leyenda de bandos pinta el campo `bando` de cada elemento: en inglés hay que traducirlo también (todos a la vez,
  así los elementos siguen casando con su fila). «Normandos» y «Coalición» salían en español.
- `document.querySelector('[data-vista=historia]')` devuelve el `<body>` cuando esa vista está abierta (body lleva
  `data-vista`): una prueba que lee «la pestaña» leía la página entera.
## Vídeo en EN/ES: personajes y épocas (T3–T4, 26-10)
- Un texto que el render saca de DATOS (cargo de un líder, nombre de una entidad de época, bando de la leyenda, clase de
  cobertura, parte de una pieza) no pasa por la tabla de textos de pantalla: hay que buscarlo en cada sitio que pinta.
  La prueba buena no mira el proyecto, mira el fotograma: envolver `fillText`/`strokeText` y leer los rótulos de MapLibre
  con `queryRenderedFeatures` + su `text-field` (scripts/prueba-video-idiomas.mjs).
- Los rótulos de época iban siempre con `['get', 'nombre']` (español) aunque el proyecto fuera inglés: el id de
  historical-basemaps ya ES el nombre inglés estándar; basta copiarlo a `nombre_en` al cargar y cambiar el `text-field`
  cuando cambia el idioma (la capa se crea una vez por mapa).
- Guardar el inglés en el elemento (personaEn) cuando se crea, y traducir al pintar lo que se puede derivar (cargo por
  tabla, años por patrón): así una tarjeta editada a mano en español no arrastra un inglés viejo (al editar el nombre se
  borra personaEn) y las tarjetas antiguas se resuelven por Q-id con el catálogo precargado antes del primer fotograma.
- El «inglés suelto» en un vídeo en español también viene de los datos: Wikidata tenía un cargo solo con etiqueta inglesa
  («Reich Chancellor in the Weimar Republic»). Corregirlo en el generador (CARGO_CORTO) y en el JSON, y al pintar para
  proyectos ya guardados.
- La prueba encontró tres fallos más (27-10): la fuente se pinta en MAYÚSCULAS sin logo (buscar el crédito sin distinguir
  mayúsculas); «(Public domain)» de Commons salía en inglés en un vídeo en español (ahora «dominio público» al generar el
  crédito y al pintar proyectos viejos); y el cargo del catálogo empieza en minúscula («primer ministro…»): en la tarjeta va
  con mayúscula. Mirar el fotograma destapó otro: varias tarjetas a la vez se pisaban; ahora cada una esquiva las ya
  pintadas y su línea sale del borde que mira al ancla.
- Revisión del fotograma (27-10): el idioma estaba bien y el plano no. (1) Tarjetas con silueta y «Photo of Joseph
  Stalin» en la fuente: una tarjeta con foto o crédito nunca pinta la silueta; si la foto no carga, aviso rojo «FOTO NO
  CARGADA» (la prueba lo exige con una foto rota). (2) «Truman, since 1945» venía de la prueba escrita a mano: las tarjetas
  de prueba salen ahora del catálogo (`datosTarjeta(p, {anio})`, también en `anadir_personaje` con `anio`: el cargo de ese
  año, Stalin en 1945 presidía el Consejo de Comisarios). Los 1354 personajes se auditaron contra Wikidata
  (`scripts/personajes/auditar_wikidata.py`): coinciden salvo 5 cargos y un nacimiento imposible, corregidos en `scripts/personajes/coherencia.mjs`
  (nadie lleva «desde» si murió o ya tiene sucesor). (3) Con personajes, del mapa base solo quedan las ciudades de las
  anclas, y ninguna ciudad pisa a otra (gana la capital de más rango, orden fijo). (4) Las tarjetas esquivan los lugares
  marcados (Yalta) y las anclas de las demás.

## Épocas hasta 2026 y un botón que se entienda (26-10)
- Síntoma: Historia → Épocas acababa en 1994 y «Usar en el proyecto» no decía qué hacía ni se veía el resultado.
- Causa: historical-basemaps (la fuente) acaba en 1994 para el editor; el botón era genérico y el aviso hablaba de «época».
- Arreglo: instantáneas 2000/2008/2011/2014/2026 desde Natural Earth deshaciendo cambios reales con fecha
  (`scripts/preparar-epocas-recientes.py`); lo ocupado (Crimea, Ucrania ocupada) va como entidad propia «ocupada» con
  `parte` = Ucrania, nunca dentro de Rusia. Botón con el año («Usar estas fronteras de 1815 en el mapa del proyecto»),
  año grande y leyenda en la vista previa, editor abierto y aviso «Fronteras de 1815 aplicadas…».
- Regla: un botón que cambia el proyecto dice qué cambia y, al pulsarlo, se ve el cambio. Para datos recientes, preferir
  la serie libre oficial (Perelik/OCHA) a la excepción DeepStateMap. Prueba: `scripts/prueba-epocas.mjs`.

- Segunda vuelta (27-10): aplicar la época no bastaba; el editor quedaba igual (solo se pintan los países del proyecto).
  El botón activa `opciones.politicaEpoca`: cada estado del año con su color, lo ocupado rayado con leyenda también en el
  vídeo, fronteras gruesas con extremos planos y sin ciudades de hoy. La prueba mide colores distintos en el lienzo del
  editor (≥ 6), no solo que existan entidades. Trampa: `addImage` dentro de crear capas vuelve a llamar a aplicarEpocas
  (reentrada → «Source already exists»): guardia `creandoCapas`. Y polígonos inválidos tras simplificar (Ucrania menos
  lo ocupado) pintaban una cuña: `reparar()` con make_valid al final de preparar-epocas-recientes.py.
- Nombres en el mapa político (27-10): la decisión por plano (epocaCabeEnPlano) dejaba sin nombre a FRANCIA u OTOMANO;
  en modo político manda la colisión de la capa, los vecinos entran un nivel de zoom antes y su tamaño va por zoom y
  rango (a vista de mundo el del atlas era enorme y echaba al resto). La prueba cuenta nombres visibles en el render
  (gancho `eeRotulosEpoca` con `eePruebaEpocas`) y exige FRANCIA, IMPERIO OTOMANO y REINO UNIDO en 1815.
- Nombres del mapa político, versión buena (27-10): ni la colisión de MapLibre ni la decisión por plano sirven para
  «cada estado con su nombre dentro». Se colocan a mano (`nombresPoliticos`): polígono recortado al cuadro en píxeles,
  polo de inaccesibilidad (polylabel) y rejilla de respaldo, tamaño por área reducido hasta caber (dos líneas si hace
  falta), si no cabe a 8,5 px no se pone; aire entre cajas, nunca al borde ni bajo la leyenda. La prueba lee las cajas
  (`eeNombresPoliticos`) y falla con solapes, cajas fuera de su estado o cortadas, y espera a que se vaya el velo.

## Capa histórica: una época como capa de trabajo (27-10)
- Síntoma: el usuario quería «mapas de cualquier época como opción del editor»; lo que había (desplegable «Época»,
  Historia → Épocas) funcionaba en globo y plano, pero el cambio de año a mitad de vídeo solo existía por chat, la leyenda
  «Fronteras de <año>» se quedaba en el año de la pieza todo el vídeo y en 9:16 no salía; 1750 se pintaba con 1783 sin decirlo.
- Arreglo general: panel propio (`src/capa-historica.ts`) que reutiliza las instantáneas y los elementos `epoca` y solo
  añade un gancho después de `aplicarEpocas` (superpuesta, nombres, ocupados, Paleolítico) que deshace lo que toca; la
  leyenda lee el año que manda en t (`epocasEn`) y en reel entra en la leyenda única.
- Regla: un año sin datos se guarda como la instantánea que se ve (1783), nunca como el pedido, y la interfaz y el chat
  lo dicen («se muestra 1783, la más cercana a 1750»). Una época sin estados (Paleolítico) se muestra con lo que sí tiene
  fuente (costa a −120 m, hielo) y lo demás no se pinta.
- Trampas: (1) un polígono de medio mundo con agujeros (tierra emergida alrededor de Asia) lo triangula mal earcut en el
  globo: celdas de 5° y los bordes como líneas aparte, si no se ven las rectas de las celdas; `fill-antialias: false` en
  rellenos partidos, si no se ven costuras. (2) En Playwright, `evaluate(() => map.jumpTo(...))` devuelve el mapa entero y
  revienta la memoria de Node: devolver nada. (3) `vite preview --strictPort` en un puerto que ya ocupa una copia anterior
  muere y la prueba habla con la otra copia: comprobar que el servidor propio sigue vivo (`servidor.exitCode`).
  (4) `render.html` no deja `eeMapa` tras `eeFoto`; para medir varios fotogramas, `eeFotos` con `eeTextosReel` cambiado
  para que devuelva lo que se quiere medir de cada uno.

- Un proyecto con año (Yalta, `epoca: 1945`) rotula los países con su nombre de entonces (URSS / USSR, no RUSIA) y la
  tarjeta lleva la bandera de los años de su mandato (`banderaDeEpoca`: Rusia 1922–1991 → bandera soviética). La prueba
  de idiomas lo exige en el caso de Yalta.
- Una prueba de navegador que la puerta corta por tiempo (spawnSync con timeout manda SIGTERM) dejaba vivos su vite
  preview y su Chromium (encontrados huérfanos en 6706 y 6718 tras cortes): esos procesos siguen comiendo CPU y puertos
  en las pruebas siguientes. prueba-video-idiomas.mjs cierra navegador y servidor al recibir SIGTERM/SIGINT; y en la
  puerta corre la versión rápida (~8 min), la completa queda para el QA nocturno.
- «Element is not visible» en #his-usar-epoca (puerta, 27-10): no era la pestaña, era el clic. El handler de «Usar estas
  fronteras» bloqueaba la página 11–13 s en `getImageData` de un lienzo de 16×16 (trama del rayado y diente del frente,
  src/epocas.ts): un lienzo 2D acelerado espera a vaciar la cola de la GPU y, con el mapa WebGL por software detrás, eso
  tarda. Playwright agotaba sus 4 s, el clic sí llegaba (la vista pasaba al editor) y el reintento encontraba Historia
  oculta. Todo lienzo que se lee con getImageData va con `{willReadFrequently: true}` (ya lo decía capas.ts, lienzoCv).
  Medido con el perfilador de CDP sobre el clic: de 11 534 ms a 352 ms.
- Una prueba de la puerta que crece con los datos (8 batallas × 2 idiomas × vídeo) pasa de 30 min y la puerta la corta:
  en la puerta una versión rápida y FIJA (≤ 8 min) y la completa como `npm run …-completa` para el QA nocturno; y cerrar
  navegador y servidor también en SIGTERM.
  En prueba-historia-en la espera del velo «Cargando…» miraba solo hidden/display y el velo se apaga con opacidad 0:
  agotaba 90 s en cada «Abrir» (1132 s → 377 s al esperar con el mismo criterio con el que luego se comprueba).
- Ejército por prompt (docs/img/ejercito-prompt.jpg): con la cámara de lado y 1 km entre bloques las 3 legiones eran una
  línea fina y los rótulos sueltos (texto libre) se iban lejos. Ahora: legión en triplex acies (`lineas: 3`, un bloque
  por legión, 1,8 km entre bloques), cartela pegada a cada bloque (`rotulo`, etiqueta de la pieza), cámara desde detrás
  del ejército con el frente a lo ancho, el Aufidus y la capa histórica. La hoja falla si entre dos bloques vecinos no
  se ve terreno o una cartela queda a > 110 px de su bloque (o más cerca de otro).

## Rigor histórico en vídeos de época: banderas y nombres (27-10)
- Síntoma: en Yalta 1945 la ficha de Stalin llevaba una «bandera soviética» (roja con estrella amarilla junto al asta) que a
  24 px era la china; y el mapa de 1945 solo rotulaba DINAMARCA, TURQUÍA, IRAK y URSS (sin Reino Unido, Francia, Alemania…).
- Causa: (1) el emblema que distingue la bandera (hoz, martillo, estrella hueca) se había quitado «porque no se lee»; lo que
  queda es justo lo que comparte con otra. (2) Sin países en la historia, los nombres de época dependían de la colisión de
  MapLibre y de la decisión por plano (rango, franja nítida, paneles): a zoom 2 casi todo caía. Y Alemania en 1945 viene en
  cuatro zonas de ocupación: ningún trozo tenía sitio para un nombre.
- Arreglo: emblema exagerado pero fiel (Commons, dominio público, citado en src/banderas.ts) y `banderaDeEpoca` por año:
  Imperio alemán, Gran Bretaña 1707, Francia borbónica, Italia de Saboya, II República, China 1912/1928; Alemania 1933–1945
  sin bandera (convención neutral: ni esvástica ni una bandera falsa). Nombres: un año sin protagonistas usa la colocación
  a mano de `nombresPoliticos`, esquivando tarjetas, título, fuente y chinchetas (`paneles` desde capas.ts); zonas de
  Alemania unidas solo para el nombre; abreviatura de uso corriente (U.K.) como último recurso.
- Regla: una bandera pequeña se juzga contra la que más se le parece, medido (coincidencia de lo amarillo a 24 px:
  `scripts/prueba-banderas-epoca.mjs`, < 1 min, hoja en docs/img/banderas-epoca.jpg). Un mapa de un año nombra sus estados
  grandes visibles; la prueba de idiomas exige Reino Unido, Francia y Alemania en Yalta 1945 y que ningún nombre pise una
  tarjeta u otro nombre.

## Ferrocarriles de época: cada pieza con su periodo y su fuente (27-10)
- Síntoma posible (prevenido): un vídeo de 1830 con vía de traviesas de madera y carril de doble cabeza (1838+), o una red
  «alemana de 1840» dibujada a mano; y piezas 3D «a ojo» sin referencia comparable.
- Regla: toda pieza ferroviaria (src/ferrocarriles-historicos.ts) lleva `periodo` [desde, hasta], `fuente` de medidas con url y
  `referencia` de Commons con licencia y archivo guardado (docs/img/ref-ferrocarriles/); la hoja
  docs/img/ferrocarriles-piezas.jpg la pone al lado de la pieza para compararlas. Sin referencia libre, no se modela (se
  quitaron el coche de 1.ª del L&MR y el túnel de Wapping). Un escenario que use una pieza fuera de su periodo falla
  (`anio` del elemento o la época vigente), con control negativo dentro de la prueba: `npm run prueba-ferrocarriles` (< 2 s).
- Líneas: solo con datos libres y fechados (año en cada tramo, fuente de la fecha y de la geometría, licencia). Si una red
  no tiene SIG libre fechado (Estados alemanes, Francia, Rusia, alta velocidad sin OSM accesible) se marca solo el hito
  con su fecha y se dice en pantalla («Sin trazado libre: solo las ciudades»). La red de 1851 sirve de geometría para
  líneas anteriores solo si el camino más corto entre sus estaciones no da un rodeo (> 1,6 × la recta): si lo da, no se dibuja.
- La capa crece por años con `filtro.hasta` (campo `anio` del catálogo de capas); la época del escenario puede pedir
  otras fronteras (`fronteras`), que el generador de escenarios ahora conserva (antes se perdía).
- Ronda de detalle (27-10): las ruedas de las piezas ferroviarias tenían la llanta girada 90° respecto a los radios (de lado
  se veía una estrella sin aro) y los tímpanos de los viaductos eran del ancho del vano + pila con el arco igual de ancho
  (las enjutas no existían). Se ven solo con una vista LATERAL: la hoja ahora pone cada pieza a 3/4 y de lado, en estudio
  (fondo neutro, suelo con sombra suave, luz de tres puntos), junto a su referencia. Un tablero largo de una sola caja no se
  dobla con la planta curva: se parte por vanos.
## Batallas reconocibles por su lugar (27-10)
- Síntoma: las 8 batallas estaban en sus coordenadas reales pero el campo se pintaba igual en todas (crema/arena del
  atlas, sin un nombre): el espectador no sabía si estaba en Apulia, Bélgica o Irak.
- Causa: el atlas pinta la tierra de un solo color a cualquier zoom y sus capas de relieve/cobertura llegan a z7
  (~1,2 km/px): a escala de batalla (z11–12,6) no queda nada propio del sitio. Las coordenadas sí estaban bien (Wikidata
  P625: Cannas 2,1 km, Waterloo 0,5 km, el resto < 0,2 km; Gaugamela 28 km del punto de Wikidata, sitio discutido).
- Arreglo general: un lugar es datos, no estilo. `scripts/batallas-lugar.py` saca por batalla (a) la cobertura real del
  suelo (ESA WorldCover 10 m, leída por rangos del bucket abierto, a 30 m/px, colores de paisaje, lo urbano de hoy
  sustituido por lo de alrededor) con los ríos de OSM trazados, como imagen anclada (`opciones.suelo`, capa
  `suelo-real` del atlas que solo se ve de z8,5–10 hacia dentro); (b) rótulos de ríos, costa, pueblos y colinas de OSM y
  Natural Earth en ES/EN, discretos (sin placa, cursiva azul el agua); (c) el QID y la nota de sitio incierto. El plano de
  situación (5–9 s) se queda quieto con el pin en el mapa del año y luego la cámara se acerca al campo; un globo de
  situación acompaña el campo. Se aplica igual a los proyectos guardados y a `batalla_historica` (`aplicarLugar`).
- Trampas: (1) una fuente `image` de MapLibre marca su tesela «cargada» al subir la textura DENTRO de painter.render; el
  render del vídeo no dibuja hasta que todo está cargado → nunca llegaba a 'load' (180 s y error). Subirla antes
  (`prepararImagenes` en exportar.ts). (2) Un río en Nominatim puede ser el polígono del cauce (natural=water): pedir
  `category=waterway` y la relación entera; sus caminos no llevan la etiqueta. (3) Recortar una línea quitando puntos
  une tramos con rectas falsas: partirla. (4) Un rótulo «en su sitio real» puede caer bajo las piezas (la colina de
  Cannas): se mide en pantalla en los planos del campo (16:9 y 9:16) y se descarta si nunca entra o pisa una pieza
  (`scripts/hoja-batallas-lugar.mjs --medir`).
- Regla: el sitio incierto se dice en pantalla («Ubicación aproximada»), en créditos y en la ficha; nunca se inventa un
  punto «más exacto». La cobertura es la de hoy (2021): se dice en créditos.
## Cadenas de valor: datos con fuente y una plantilla que no se toca (27-10)
- Regla: la cadena es un JSON; el código no sabe de chips ni de café. Todo lo que cambia (estado de una planta, cuotas,
  cosechas) va con la fecha de su fuente, y un pronóstico (USDA 2026/27) va marcado `estimado`. Si la fuente solo da
  la provincia (lista de proveedores de Apple: «Henan»), el rótulo dice la provincia; no se afina con lo que «todo el
  mundo sabe». Una ruta une dos lugares con fuente y su trazado se declara ilustrativo en la línea de fuentes.
- Trampas: (1) un vehículo 3D en la cabeza de una ruta acorta la línea dos esloras, y a escala de mundo eso son miles
  de km: el vehículo va en un elemento aparte que se va al llegar y la línea entera se queda. (2) Rótulos de nodos que
  viven toda la pieza se pisan en el plano general (Apple y NVIDIA a 15 km): el rótulo vive solo en su etapa y los
  nodos a < 120 px se agrupan en uno («Apple / NVIDIA · EE. UU.»). (3) En 9:16 rótulo de etapa y cifra comparten
  cabecera: van uno detrás de otro. (4) Una pieza que vuela viene centrada en z = 0: en un banco de pruebas con suelo,
  el suelo tapa media pieza (parecía un avión roto); y con tijera en un solo lienzo la tijera recorta también el mapa
  de sombras. (5) Varios Chromium a la vez (una captura en segundo plano que aún no había terminado) duplican el tiempo
  de todo: comprobar que el anterior acabó antes de lanzar otro.
  (6) En las pruebas, `[data-vista=X]` casa primero con el `<body>` (lleva `data-vista` con la pestaña activa): el clic
  caía en mitad de la página. Selector de la pestaña: `#pestanas [data-vista=X]`, y esperar a `body[data-vista]`.
  (7) El revisor proyectaba sin repetir el mundo: en una vista centrada en el Pacífico daba California por fuera de
  cuadro. `proyectar` (servidor/reencuadre.mjs) y `enPantalla`/`seVe` (servidor/mcp.mjs) usan la copia más cercana.
  (8) Un nombre de país apagado (`ocultarRotulos`, `etiquetasPaises: false`) no se puede tachar: el revisor ya no avisa.
  (9) En 9:16 un continente a lo ancho no cabe en la franja del sujeto: un plano por grupo de eslabones cercanos, y en el
  plano final solo lo que cae en la franja. Con eso, los 16 proyectos de las 3 cadenas (16:9/9:16, ES/EN, mapa/esquema)
  salen sin avisos de revisar_proyecto, y la prueba lo exige.
  (10) Nivel de detalle por zoom (feedback del usuario, 27-10): una pieza 3D a escala de mundo es una mancha gris. Un nodo
  es `forma: 'simbolo'`: pictograma de atlas (placa del color de la etapa, icono de línea, sombra, lienzo ×4 para 4K) hasta
  z 6,2 y fundido con la pieza 3D hasta z 7,4 (src/capas.ts, SIMBOLO_ZOOM). En 16:9 cada etapa con sitio concreto
  acaba en un plano de ciudad (corte + acercamiento a z 8,2) donde se ve la pieza. Pictogramas a < 44 px se reparten a lo
  ancho para no pisarse. Antes/después: docs/img/cadenas-lod-antes-despues.jpg.

## Salidas: D primero aunque el config diga la local (27-10)

- Síntoma: en Windows los vídeos acababan en `C:\electric-eye\salidas\2026-10-24 · Hastings` con el disco D presente.
  Causa: `electric-eye.config.json` (o `EE_SALIDAS`) tenía la carpeta local (`./salidas`, guardada al elegir carpeta o
  tras un respaldo) y el config iba antes que D; además la preferida se calculaba una sola vez al arrancar.
- Regla: en Windows D tiene prioridad. La carpeta local de C en cualquier forma (relativa, `/` o `\`, mayúsculas,
  barra final) cuenta como «sin elegir»; solo una ruta explícita en otro sitio sustituye a D. La carpeta efectiva se
  recalcula en cada guardado (`servidor/salidas.mjs`): D falla → C con aviso; D vuelve → D otra vez.
- Regla: dónde se guarda se ve siempre (indicador fijo en el editor, consola al arrancar, `guardado_en` en
  `esperar_render`). Un respaldo silencioso parece un fallo.
- Prueba: `scripts/prueba-salidas.mjs` (win32 y disco D simulados, < 1 s), en la puerta.
- El indicador tiene su franja (24 px reservados: body y vistas fijas acaban encima); una caja flotante tapaba
  títulos de tarjetas. `scripts/prueba-indicador-salidas.mjs` comprueba que no se cruza con nada visible en
  Escenarios, Historia y Editor a 1280 y 1920 (≈ 1 min).
- Segunda vuelta (puerta, lotes): abrir el plano de situación y poner rótulos de lugar hacía que revisar_proyecto viera
  solapes («WATERLOO» sobre «≈ 20 km», «Llega Blücher» sobre «Waterloo»), rótulos de más de 4 s y reglas del reel rotas.
  Arreglo general (`aplicarLugar(p, b, revisarProyecto)`): (1) al abrir el plano se conserva la composición de la
  plantilla (el centro y la distancia se alejan del pin en la misma proporción y el paneo se escala igual); (2) cada rótulo
  de lugar tiene ventanas de ≤ 4 s en tramos medidos; si revisar_proyecto lo nombra se prueba la siguiente o se quita;
  (3) en el reel nada de zoom añadido (un movimiento por plano, ≤ 1,5×/s): el acercamiento es el corte; el centro del
  plano se reajusta por búsqueda hasta que el sujeto vuelve a x 540, y 760; (4) los rótulos de lugar no cuentan como sujeto
  del plano (planos-cine.mjs). Regla: lo que se añade a una plantilla revisada pasa por revisar_proyecto en las 8 × 2 y por
  scripts/lotes/prueba.mjs antes de subir.

## Documentos que todas las ramas tocan (27-10)
- Síntoma: casi todas las fusiones fallaban por conflicto en docs/APRENDIZAJES.md (cada rama añade su lección al final).
- Arreglo general: `.gitattributes` con `merge=union` para APRENDIZAJES, ROADMAP, cola y consumo: git une ambas versiones sin conflicto.

## La puerta debe deshacer ante CUALQUIER fallo (27-10)
- Síntoma: un paso intermedio de scripts/noche/fusionar.sh (generar-tabla-catalogo3d) falló y, con `set -e`, el script salió sin llamar a `deshacer`: main local quedó con la fusión a medias.
- Arreglo: `trap 'deshacer …' ERR` justo después de definir `deshacer`, así todo error inesperado deja main como estaba.
- Tercera vuelta (puerta, prueba-historia): tras «Abrir» Cannas el editor dejaba de dar fotogramas 30–56 s y el clic en
  la pestaña Historia agotaba los 30 s (en main, 12–24 s). Causa (perfil de CDP): el globo de situación se dibujaba en un
  lienzo de GPU y se copiaba al overlay del editor (lienzo de CPU, willReadFrequently): cada copia y la lectura de los
  créditos (getImageData, 23–43 s) esperaban a la GPU, ocupada por el mapa por software. Arreglo: el lienzo del globo
  también en CPU, y la lectura de los créditos espera a que el mapa quede quieto ('idle'). Medido (clic en Historia
  tras abrir Cannas, 3 veces): main 6–26 s, la rama 4–14 s. Regla (ya escrita para getImageData): todo lienzo que se
  copia a uno de CPU o se lee, con willReadFrequently.

## Capas animadas: estado por pieza, no expresiones con el tiempo (01-11)

- Animar miles de líneas con una expresión que lleve el progreso como literal (`['get','k']` contra `prog`) obliga a
  MapLibre a rehacer las teselas en el trabajador en cada fotograma. Con `setFeatureState` (ids numéricos en la fuente) y
  pintura que lee `['feature-state', …]` no se rehace nada: se manda solo el estado que cambia (cuantizado a 0,05). Solo
  las piezas que avanzan se recortan en JS a una fuente aparte (`-rev`). Prueba: `scripts/prueba-capas-animadas.mjs`.
- Al comparar fotogramas «el mismo segundo en un mapa nuevo», la leyenda y los rótulos (regla 2 y 16) dependen del
  cuadro anterior: se compara con la misma secuencia previa, como el vídeo, que va de cuadro en cuadro.
- Una red densa no lleva chispa en cada punta ni el halo de un cable: salen manchas redondas sueltas.

## Órbita del choque sin cielo y cartelas sin solaparse (QA fase 1, 03-11)
- A 68° la bruma y el cielo claros del estilo videojuego asomaban arriba como banda: cielo, horizonte y bruma van del
  color del campo (src/estilos.ts). Regla: en estilos con cámara baja, lo lejano se funde con el suelo, nunca con un cielo claro.
- Los rótulos del mapa esquivan las tarjetas de cifra midiéndolas en el propio segundo (también en su fundido), no solo
  las que el overlay ya registró. En vertical la tarjeta de cifra se aparta del globo de situación de arriba (a lo
  ancho; si no cabe, debajo): `globoArriba` en src/overlay.ts. Hojas: docs/img/videojuego-carga-qa*.jpg.
- El chat no lleva listas escritas a mano de cosas del catálogo: los estilos salen de servidor/catalogo-estilos.mjs
  (prueba-chat-estilos en la puerta). Los textos de la pastilla de render siguen el idioma (prueba-idioma).

## Escala real de las piezas 3D: nunca agrandar un modelo (03-11)

- Petición del usuario: todo objeto grande y realista a escala real frente al mundo, ±2 %, para vídeos de calidad.
  Síntoma: las unidades medían ~70 px en pantalla a cualquier zoom (un caza tan largo como un portaaviones; carros «a la
  mitad» junto a buques), los misiles el 6 % del alcance (80 km), la Starship ×35 con mínimos en píxeles.
- Regla (docs/ESCALA-REAL.md, src/escala-real.ts): ficha `metros` → `metrosPorUnidad` (medido en la pieza construida) ×
  `meterInMercatorCoordinateUnits()` en su latitud. Lo que no llega a 9 px se ve como marcador plano; para leerlo,
  ficha/icono o cámara. El modo exagerado existe solo con `opciones.piezasNoAEscala` («no a escala» en la interfaz).
- Trampas: (1) no corregir a ciegas ancho/alto contra la ficha: cada fuente mide distinto (techo de torre o periscopios,
  retrovisores, tren fuera, ala de geometría variable, misil erguido). Solo envergadura y manga se ajustan; lo demás se
  informa. (2) Medir la pieza en su forma final: dos antenas a los lados de la torre suman el ancho de la torre si se mira
  la extensión de vértices; se mide la unión de tramos de los triángulos por franja. (3) Nada de `Math.max(px, …)` en una
  pieza: la prueba `scripts/prueba-escala-real.mjs` mide todo el catálogo en el mapa a 26° y 60° N.
## Idioma total: red de seguridad ES/EN (04-11)
- Síntoma: con la interfaz en inglés seguían saliendo «Sin título», «Tema claro / oscuro», «Título»/«Texto» en los
  elementos nuevos, la ciudad del desplegable en español, los controles de MapLibre en inglés con la interfaz en español,
  confirmaciones en español… Cada prueba de idioma miraba una zona; lo demás quedaba sin mirar.
- Causa: el diccionario de la interfaz solo traduce nodos de texto y atributos del DOM. No llega a: textos de CSS
  (`::after`), `confirm()`/`alert()`, valores de `<input>`, controles de librerías (MapLibre trae su inglés), datos que
  se pintan sin pasar por él (buscador, ciudades) ni a lo que el código CREA en el proyecto (nombre y texto de un
  elemento nuevo: eso es contenido del vídeo y va en el idioma del vídeo).
- Arreglo general: `scripts/prueba-idioma-total.mjs` (en la puerta) recorre todo con clics reales en ES y en EN, crea un
  elemento de cada tipo con su herramienta, lee inspector, vista previa y fotogramas del render, y falla con el texto y su
  sitio. Firmas por idioma en `scripts/firmas-idioma.mjs`: palabras que no existen en el otro idioma y, para las tildes,
  un léxico (las palabras con tilde que usa la interfaz y los nombres de país/ciudad que cambian en inglés), así
  «Saint-Étienne» o «Mataró» no saltan y «Ríos» o «México» sí. Los nombres propios que pinta el código llevan
  `data-propio="…"` y se quitan antes de mirar (el resto del texto se revisa igual).
- Revisión estática (`scripts/idioma-estatico.mjs`): cada `avisar()`, `confirm()`, `textContent:`, `title:`, rótulo de
  control (`cNum('…')`) y tabla `NOMBRE_*` con español tiene que tener inglés en `src/i18n.ts`. Así el aviso de un error
  que ninguna prueba provoca tampoco sale en español. Las plantillas `${…}` se prueban con el singular y la rama vacía.
- Para traducir un texto dinámico, un patrón en `PATRONES`; dentro de un patrón, `traducirAlIngles` (no `traducirTexto`,
  que en español devuelve el original y rompe la revisión estática).
- (espacio, pulido) `eoimages.gsfc.nasa.gov` (Visible Earth) corta la conexión desde el proxy; las mismas capas NASA
  (Blue Marble NG, Black Marble, máscara de agua MODIS, VIIRS True Color de un día) salen de NASA GIBS por WMS
  (`gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi`, 4096×4096 por petición: dos mitades para 8192×4096). Halo de
  atmósfera con `BackSide`: la normal del fragmento es la de la cara trasera (el lado nocturno si el Sol está detrás de la
  cámara); el color del limbo se calcula con el rayo de vista (punto de máxima aproximación), no con esa normal.

## Clic de prueba que repite sobre un botón ya pulsado (Historia, 08-11)
- `pulsar` hacía `click({timeout: 4000})` y, si fallaba, un clic forzado. Con la máquina cargada el primer clic SÍ llegaba
  («Abrir» se desactiva y la vista pasa al editor) pero Playwright agotaba la espera; el clic forzado caía sobre un botón
  oculto/desactivado y la prueba fallaba con el proyecto ya abierto. Regla: antes de repetir un clic, mirar si el primero
  hizo efecto (botón desactivado o ya no visible); las comprobaciones de después siguen siendo las que deciden.

## Capas automáticas que tapan la foto del Hiperreal (Necoclí → ISS, 10-11)
- El plano de ciudad automático (OSM) pintaba a z ≥ 10,4 un fondo de tierra opaco (el verde del Hiperreal pasado a gris
  por `sueloCiudad`) y el agua de OSM en azul liso: el ascenso del Starship salía como un mapa vectorial beige y azul, sin
  foto. Además, sin GEBCO local (7,5 GB, casi nunca en el PC del usuario) el mar era un velo liso, y la viñeta con
  smoothstep dibujaba un anillo de Mach alrededor del centro. Regla: cualquier capa que se añada «para todos los estilos»
  debe preguntar si el estilo es de foto (`ESTILOS_FOTO`) y no poner rellenos planos encima; toda fuente de datos del
  estilo tiene reserva en línea (o aviso claro), nunca un color liso en silencio; las curvas de viñeta, C2 (smootherstep).
  Prueba: `scripts/prueba-hiperreal-bachas.mjs` (zonas lisas a toda escala).

## El cohete «crece de pronto» y la llegada no se ve (12-11)
- Síntoma (vídeo «De Necoclí a la ISS» en el PC del usuario): la pila pasaba de pequeña a una aguja enorme en ~1 s, un
  corte a z9,2 la hacía ×21 frente al golfo, el Super Heavy volvía como un punto y el corte a la torre llegaba con él ya
  capturado. Causas: (1) el factor de lectura entraba entre 1,5 y 4 km de altura, que el reloj del vídeo recorre en ~1 s
  (×8 en un segundo); (2) cortes con salto de 4,4 niveles de zoom y giros de 158° (salto de eje); (3) el encendido de
  aterrizaje se seguía a z11 (el factor ya apagado bajo 1,5 km: 1 % del cuadro) y la captura era otro plano.
- Regla: el tamaño en pantalla lo da la cámara. Dentro de un plano, ≤ ×1,41 en 0,5 s; el factor entra en escala
  logarítmica de altura (1,5–30 km, `factorLectura`); en la bajada del propulsor la cámara se acerca (z13 → z17) a la vez
  que el factor se apaga, y la captura sigue en el mismo plano. Cortes en acción, giro 25–75°, salto de zoom ≤ 1,5.
  El tope de cabeceo del seguimiento pasa en rampa con la altura (`topeSeguimiento`), no a escalón en 3 km.
- Prueba: `scripts/prueba-escala-cohete.mjs` (cámara y factor reales, 30 fps, 16:9 y 9:16; exige que la ventana
  antigua sí daba el salto) y el crítico de vídeo (`scripts/qa/critico-video.mjs`) en el tramo 0–40 s.
- El render del PC venía de un plan del CHAT (otra escaleta, EN): arreglar solo el proyecto de muestra no basta. El motor
  (servidor/regreso-propulsor.mjs) lo corrige en todo plan: `ascensoVisible` (seguimiento de la pila desde el despegue,
  al cargar el proyecto del chat) y, con torre, encendido de aterrizaje + captura en UN plano que sigue al propulsor
  (también en el editor y el render). Siguiendo al propulsor en la captura, z16,8–16,95: torre 40–46 % del alto, entera.
  La nube de la captura, baja y breve (~2 s): en el IFT-5 los motores se apagan al quedar en los palillos.
