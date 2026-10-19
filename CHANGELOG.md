# Historial de cambios

Electric Eye se actualiza solo (el icono hace `git pull` al abrirse). Aquí está lo que ha ido cambiando, de lo más
reciente a lo más antiguo.

## 2026-10-19 · Reels narrativos de 90 s y cierre de pendientes 3D (noche del 18 al 19)

- **Reel de 90 s**: plantilla gancho–contexto–desarrollo–giro–cierre (herramienta `plantilla_reel`, chat y botón «🎬 Reel de 90 s»), con tiempos
  de lectura automáticos y 3 reels de muestra (Irán, Taiwán, Ucrania) en `docs/video/reel-maestro-*.mp4`. (`0e7b726`)
- **Planos de cine en 9:16**: plano general, medio, detalle, cenital, órbita, zoom y foco selectivo; el sujeto se pinta en y = 760, sobre la
  leyenda fija; desplegable «Plano de cine» en el editor. Los 18 reels de la galería revisados plano a plano. (`f64a0e9`)
- **Juez de calidad**: rúbrica de REELS-CINE; 16 de 18 reels de la galería a 9,0; los rótulos que cortaba un cambio de plano conservan su
  tiempo de lectura; el rótulo de cada ficha va bajo ella. Informe en `docs/diagnosticos/juez-reels.md`. (`4e719c1`)
- **Revisor**: avisa del texto que cruza de plano sin motivo, del exceso de palabras por plano y del texto nuevo en los últimos 0,8 s.
- **Editor**: «Duración de lectura», «Empezar aquí» y «Terminar aquí» ya refrescan el inspector.
- **3D**: combate en ciudad sobre OSM real con relieve y edificio de impacto determinista; humo con volumen; ruedas y orugas que giran
  (agrupadas para dibujar menos); Dakar rehecho; posiciones y rumbos de monumentos según OSM; medidor de fluidez con modo rendimiento;
  Starship a 179 km de ~15 min a ~1 min por fotograma; escalón de la batimetría junto al Misisipi quitado. (`3396514`, `b98ae77`, `16a7861`)

## 2026-10-18 · Segunda prueba completa del catálogo y de lo fusionado el 17-10 (qa-catalogo-2)

- **547 piezas probadas una a una en el editor** (80 monumentos nuevos, arsenal por país, huecos del arsenal, niveles de detalle): 0 errores de
  consola, 0 NaN, tamaño coherente con sus metros, pintura por país y rotores. Informe pieza a pieza en `docs/diagnosticos/qa-catalogo-2.md`;
  hojas de contacto `docs/img/qa-catalogo-01..10.jpg`.
- **De punta a punta**: las 5 plantillas del chat y 3 pedidos (Irán–Israel con Shahed, Kheibar y Cúpula de Hierro; Tokio en 3D de noche; Starship con
  reingreso y cámara de seguimiento) sin avisos y con dirección ≥ 9; los escenarios de Taiwán, Ormuz, frente de Ucrania, Corea y mar de China en 16:9 y
  9:16 (0 avisos, 0 errores); Brasil a zoom 2 e inclinación 58° sin caras planas; rutas, cables, ductos, estrechos y bases; Florencia y París de noche; combate urbano.
- **La prueba se afinó**, no el producto: falsos positivos de «cambia sola» (ruido del mapa base, drones de hélice pequeña, MQ-28 a reacción) y un pedido
  de Starship con títulos a mitad de vídeo (8,4 → 9,2). Nuevos `scripts/qa-catalogo/escenarios.mjs` y `extremos.mjs`.
- README y `docs/CATALOGO-3D.md` con la cifra real (547) y las imágenes nuevas.
- Sin verificar aquí por falta de GPU: Florencia con relieve 3D y la óptica del banco de la ciudad (más de 15 min por fotograma).

## 2026-10-17 · El frente de Ucrania vuelve (decisión del usuario) y búsqueda de fuente libre

Decisión del usuario: «usa esa información de todas maneras; eso debe estar en alguna parte, no buscaste bien».

- **Vuelve DeepStateMap**, actualizado al **17-10-2026**: `ocupado-serie` (2024-07-08, 2025-01-02, 2026-01-01 y 2026-10-17), `frente-2026-10-17`
  (1 181 km de línea), la herramienta `frente_con_datos`, la plantilla del chat y el escenario **El frente de Ucrania** (la galería vuelve a 18).
  Atribución visible «Frente: DeepStateMap (17-10-2026)». Excepción documentada en `public/ATRIBUCIONES.md` (uso decidido por el usuario
  el 17-10-2026; términos: deepstatemap.live/license-en.html). Datos y método: `scripts/frente-ucrania/preparar.py`.
- **Fuente libre encontrada: el Perelik oficial de Ucrania** (orden n.º 376/2025 del Ministerio de Desarrollo, redacción de 26-05-2026 con
  cambios hasta el 16-07-2026) con el gazetteer de OCHA (CC BY-IGO): estado de 4 009 localidades ocupadas con fechas de inicio y fin. Serie
  `ocupado-oficial` y línea `frente-oficial-2026-07-16` (`scripts/frente-ucrania/preparar-oficial.py`); seleccionable con
  `frente_con_datos({datos: 'ocupado-oficial'})`. Coincide al 95–97 % con DeepStateMap pero tiene retraso (16-07-2026) y menos resolución
  (la línea se desvía hasta 15–25 km en algunos tramos): queda de contraste y no sustituye a DeepStateMap en el escenario.
- **Mejor pista libre aún por bajar: VIINA 2.0** (Univ. de Michigan, ODbL), control territorial diario por localidad; sus datos están en
  Git LFS y no se pudieron bajar desde la sesión. Toda la búsqueda (23 fuentes, con URL y licencia): `docs/FUENTES-FRENTE-UCRANIA.md`.
- Escenarios *Mundo 2026*, *Ucrania 2026* y *El frente de Ucrania* regenerados con el frente (36 proyectos) y sus miniaturas rehechas.

## 2026-10-17 · Solo fuentes libres

Regla: solo datos exactos y de uso libre (dominio público, CC0, CC BY, CC BY-SA, ODbL, GPL/MIT/OFL); fuera lo que cobra, limita el uso o no publica licencia.

- **Cables submarinos**: ya no son de TeleGeography (CC BY-NC-SA, solo uso no comercial) sino de **OpenStreetMap (ODbL)**, leídos de Open Infrastructure Map con `scripts/rutas-infra/bajar-cables-osm.py`. Solo los cables con nombre en OSM y que van por el mar (≈ 180): cobertura parcial, sin propietarios ni año; no valen para contar «cuántos cruzan una zona».
- **Frente de Ucrania**: eliminadas las series de DeepStateMap (`ocupado-serie`, `frente-2026-10-13`: sus términos limitan el uso de los datos) y la herramienta `frente_con_datos`. No existe dataset con licencia libre comprobada: los escenarios *Mundo 2026* y *Ucrania 2026* se rehacen sin línea de frente (Ucrania con sus fronteras y los territorios en disputa de Natural Earth) y se retira el escenario *El frente de Ucrania* (la galería queda en 17).
- **Ductos**: fuera los 29 nombres deducidos por sus extremos; solo llevan nombre los que lo traen en su propia fuente (GEM/OSM); `principal` = con nombre y ≥ 800 km.
- **Estrechos**: cifras solo de la EIA y la CIA World Factbook (dominio público), cada una con su fuente en la propiedad `fuente_cifra`; Suez, Taiwán y Gibraltar sin cifra.
- **Escenarios**: quitadas las frases «confirmar antes de publicar» o sin fuente (90 % del referéndum ucraniano, 700 km del frente occidental, superficie del mar de China, «frontera más vigilada»…); las cifras que quedan llevan fuente (CIA, EIA, UNCTAD) o dicen «medido sobre el mapa».
- `scripts/noche/verificar.mjs` tiene una comprobación nueva, «Licencias»: falla si el catálogo o ATRIBUCIONES.md citan NC, ND, «no comercial», «sin licencia», DeepStateMap o TeleGeography.

## 2026-10-17 · Combate en ciudades 3D

- **Elemento `ataque` con `ciudad: true`** («impacto en Kiev con un Iskander»; modos balístico, crucero, interceptado, impacto y
  cúpula): medidas reales en metros (el vuelo es la aproximación final, ~7 s, desde el rumbo del origen), impacto ajustado a la
  fachada del edificio más cercano al destino (capa `building` de las teselas, a menos de 120 m) y a una altura según su alto.
  Opciones: `radio` (m, 28), `viento` (° desde el norte, 70) y, en cúpula, `sistema` `cupula` o `patriot`.
- **Daño en los edificios** (`src/ciudad-edificios3d.ts`, `src/dano-ciudad.ts`): hueco con losas de forjado, anillo de hormigón
  saltado, hollín que sube por la fachada, brasas y, de noche, la luz del incendio sobre las fachadas cercanas. Es función del
  tiempo del proyecto (determinista en vídeo) y admite hasta 6 impactos a la vez.
- **Efectos** (`src/efectos-combate.ts`): bola de fuego en la fachada, onda de choque, escombros en parábola, polvo, llamas y una
  columna de humo de ~60 s que sube y se tuerce con el viento; LOD por tamaño en pantalla. Salvas contra una batería (Cúpula de
  Hierro o Patriot) con varias intercepciones casi simultáneas y estelas cruzadas; uno de cada cinco cohetes cae en la ciudad.
- Editor (inspector del ataque), chat/MCP (`ciudad`, `radio`, `viento`, `sistema`) y revisor (avisa si la ciudad 3D está apagada).
- Banco: `scripts/ciudades-3d` con `?lugar=kiev|telaviv|teheran&combate=…` (datos sintéticos) y `scripts/combate-ciudad/capturar.mjs`.
  Sin recursos externos: todo procedural, sin texturas ni sonidos de terceros.
## 2026-10-17 · Bases militares reales

- **Capa `bases-militares`** (grupo Defensa): 1.806 bases de Wikidata (CC0) con coordenadas, país, tipo y operador tal como los declara
  Wikidata (aéreas, navales, de misiles, terrestres y «base militar» sin más). Icono por tipo (avión, ancla, misil, tanque, estrella) con la
  banderita del país que la opera; sin zona ni país solo salen las de más peso. **Es una selección por relevancia, no un censo**; el operador
  falta en la mitad de las bases y se dice; no trae efectivos.
- **MCP y chat**: `buscar_bases({operador, zona, pais, tipo, solo_extranjeras})` («bases de EE. UU. en el Golfo», «bases rusas en Siria») y
  `anadir_capa` con `filtro.operadores`. Más zonas: Europa del Este, Siria, península de Corea, mar de China Oriental.
- Se quitaron a mano (nunca se añadió nada a mano) campos de la Segunda Guerra Mundial y bases ya cerradas que Wikidata aún da por activas, y las
  extranjeras con pocas páginas. `scripts/bases-militares/preparar.mjs` rehace la capa; `scripts/bases-militares/ejemplos.mjs`, las imágenes
  `docs/img/bases-militares-*.jpg`.

## 2026-10-17 · Rutas e infraestructura: cables submarinos, oleoductos, gasoductos y estrechos

- **Cuatro capas nuevas** del catálogo (`anadir_capa`): `cables-submarinos` (sustituidos después por los de OpenStreetMap, ODbL; ver la entrada de arriba), `gasoductos` y `oleoductos` (trazados de Global Energy Monitor, CC BY 4.0; por defecto solo los
  «principal»: Nord Stream, TurkStream, Fuerza de Siberia, TANAP, TAP, BTC, CPC, ESPO, Petroline, Trans-Alaska…, el resto como
  «red») y `estrechos` (Ormuz, Malaca, Suez, Bab el-Mandeb, Panamá, Taiwán, Gibraltar, Bósforo, Mancha). Tintas propias y luz
  que corre por las líneas. Los ductos no traen estado ni capacidad y se dice en sus notas.
- **Chat y MCP**: `buscar_infraestructura({tipo, zona})` (cuántos cables cruzan el mar Rojo, nombres, km, propietarios) y
  `anadir_capa({capa, zona})` con zonas por nombre («mar rojo», «golfo pérsico», «mediterráneo»…).
- `scripts/preparar-tematicas.mjs` clona los repos fijando el commit; `scripts/rutas-infra/ejemplos.mjs` rehace las imágenes de
  `docs/img/rutas-*.jpg`.

## 2026-10-17 · Escenarios de muestra con el arsenal 3D

- **Cinco escenarios nuevos** en la galería (14–18), cada uno en 16:9 y 9:16: *Bloqueo de Taiwán* (Type 055, Fujian, J-20,
  DF-17 frente a F-16V, Hai Kun y Sky Bow III), *Ormuz* (enjambre de lanchas del CGRI, Shahed y Kheibar Shekan frente a
  Arleigh Burke y Ford), *El frente de Ucrania* (Leopard 2, Bradley, HIMARS y Bohdana frente a T-90M, TOS-1A, Iskander y
  Lancet, sobre la línea de DeepStateMap del 13-10-2026), *Corea* (KN-23 y Hwasong-18 frente a K2, K9 y KM-SAM) y *Mar de
  China Meridional* (Type 055/052D, FA-50, BrahMos, Gepard y un destructor de EE. UU.). Piezas con la pintura de su país;
  posiciones esquemáticas y dichas en pantalla; cifras medidas sobre los datos (distancias entre arrecifes y costas, Seúl a
  la frontera, longitud del frente) o con su fuente. Revisor sin avisos y nota de dirección 10/10.
- `scripts/escenarios/generar.mjs`: elemento `{tipo: 'modelo'}` (pieza del catálogo validada, con aviso si el país no la
  usa) y rutas con móvil del catálogo (`movil` + `paisMovil`).
- Corrección en *Ucrania, 2026*: las hileras de soldados estaban cambiadas de lado de la línea de frente (la rusa caía en
  el lado ucraniano y al revés); ahora cada hilera va en su lado.

## 2026-10-17 · Starship terminada: cámara de seguimiento, primeros planos en el editor y vídeo

- **Cámara de seguimiento** («chase cam», `src/camara.ts`): una toma con `seguir: 'starship' | 'propulsor'` (o
  `camara: 'seguir', objetivo: …`; en el inspector, «Cámara: sigue a Starship / a Super Heavy») hace que todo su plano
  mire al vehículo a su altitud, con el zoom, el rumbo y la inclinación de las tomas. Usa la elevación del centro de
  MapLibre (el centro deja de pegarse al suelo), es una función del tiempo (vista previa y vídeo, el mismo fotograma) y
  el nivel de detalle del relieve se fija con el zoom del suelo, no con el del vehículo (sin juntas de teselas). En el
  chat: plano `seguir_vehiculo` de `planos_de_camara` o `seguir` en `poner_camara`; `revisar_proyecto` avisa de una
  cámara que sigue a un lanzamiento que no existe y cuenta el reingreso seguido de cerca como plano del Índico.
- **Primeros planos desde el editor real**: separación en caliente (~67 km), encendido de vuelta del propulsor,
  reingreso con plasma (~70 km) y giro final, con el mapa debajo (antes salían del banco 3D sin mapa). Hojas
  `docs/img/starship-mision-{despegue,separacion,captura,reingreso}.jpg`.
- **Despegue**: la nube se abre alrededor del chorro (hueco que crece hacia abajo, del largo de la llama) y su borde se
  tiñe del fuego: la llama se ve salir de la nube en vez de perderse en ella.
- **Lectura**: placas de telemetría junto a la silueta del vehículo (no encima) en los primeros planos; placas e hitos
  siempre dentro del cuadro y fuera de la franja de abajo (la de los textos del proyecto). De cerca no se pinta la
  franja de plasma de escala de mapa y la estela ionizada arranca sin aro; el filo de la cáscara de plasma se difumina.
- **Modelos** (`src/modelos-nuevos.ts`, hoja `docs/img/starship-mision-modelos.jpg`): Raptor con labio, interior
  tostado y bota térmica en los 13 centrales; los 20 exteriores en sus copas; faldón con largueros, labio y rejillas;
  escudo de motores con juntas; aletas de rejilla en celosía de chapas cruzadas con su actuador; anillo de separación en
  caliente con 24 montantes y ventanas huecas que brillan durante la separación; pernos de captura; alerones con
  bisagra, carenado, herrajes y losetas hexagonales, que se mueven en el reingreso y se pliegan en el giro final; torre
  con raíles del carro, cabrestantes y cables, raíles de captura con carros amortiguadores y cilindros hidráulicos en
  los palillos.
- **Vídeo de 30 s** de la misión completa con el motor del render (`scripts/starship-mision/video.mjs`):
  `docs/video/starship-mision.mp4` y `docs/img/starship-mision.gif` en el README.

## 2026-10-17 · Ciudad 3D pulida: puentes, tráfico, relieve y tejados

- **Sin barra azul sobre el Arno**: los arroyos y desagües que OSM lleva hasta el eje del río van ahora bajo el agua.
- **Tráfico continuo**: los coches pasan de un tramo al siguiente por el cruce (recto, giros, vuelta en los fondos de
  saco) sin crecer ni menguar; pelotones que esperan en rojo y salen en verde, con **semáforos** del kit urbano en los
  cruces y su foco según la fase.
- **Puentes en volumen** (`src/ciudad-puentes.ts`): tablero con grosor, rampas, pretiles y pilas con tajamares; de piedra
  en arcos en los centros históricos, de viga o atirantado si es largo; el **Ponte Vecchio** con sus tiendas encima.
- **Ciudad sobre el relieve 3D**: edificios Three.js, puentes, árboles y vida de calle se apoyan en el terreno; ya no
  vuelven las extrusiones planas de MapLibre al activar el relieve.
- **Tejados**: las huellas enrevesadas llevan tejado a aguas sobre su caja orientada (en la tesela del Duomo, de 129
  azoteas con dibujo de teja a 1).
- **Sombra de los edificios** sobre coches, autobuses, peatones y copas de árbol.
- **Sin tirones al entrar en una ciudad**: la vida de calle y los árboles se plantan por trozos de ~16 ms por fotograma
  (`src/trozos.ts`); en el vídeo, de una vez antes del fotograma, con el mismo resultado.
- Capturas antes/después en `docs/img/ciudad-pulido-*.jpg`.

## 2026-10-17 · Pulido menor del arsenal

- **Lanzacohetes de camión** (Chunmoo, Homar-K, Pinaka, ASTROS II, PHL-16): las bocas de los contenedores, a ras del
  final de la plataforma (quedaban 0,45 m por delante). `docs/img/pulido-menor-chunmoo.jpg`.
- **Ascensores de cubierta en su sitio real**: Juan Carlos I y Canberra (proa a estribor ante la isla, popa en crujía),
  Mistral (principal a popa, auxiliar tras la isla) y Chakri Naruebet (en crujía ante la isla y en el borde de popa),
  con sus medidas y fuentes en el código. `docs/img/pulido-menor-ascensores.jpg`.
- **Banderas derechas**: las enseñas de popa de los 258 buques y submarinos llevan la vaina y el cantón junto al asta;
  las insignias de los aviones orientales ya no dejan una copia espejada en la cara opuesta de derivas y alas (el
  damero polaco salía al revés), y las derivas dobles llevan su insignia interior del derecho. Prueba automática en
  `scripts/qa-catalogo/banderas.mjs` (2366 calcos en 239 piezas, ninguno de lado ni espejado).
  `docs/img/pulido-menor-banderas.jpg`.
- **Fragata Halifax**: la chimenea sigue en crujía; no hay prueba clara de que vaya desplazada y la incertidumbre queda
  escrita en el código. `docs/img/pulido-menor-halifax.jpg`.

## 2026-10-17 · Prueba de todo el catálogo en el editor

- **Las 427 piezas, una a una en el editor** (`scripts/qa-catalogo/`): construcción sin errores ni NaN, tamaño frente a
  sus metros, pintura por país y giro de rotores; hojas de contacto `docs/img/qa-catalogo-*.jpg` e informe pieza a pieza
  en [`docs/diagnosticos/qa-catalogo.md`](docs/diagnosticos/qa-catalogo.md).
- **Rotores**: el helicóptero, el cuadricóptero, el MQ-9 y el Shahed genéricos ya giran en el mapa, como los del arsenal.
- **Tamaño coherente**: alas volantes y drones se escalan por su mayor dimensión en planta (el B-2 salía más ancho que un
  destructor); las piezas civiles, por la dimensión que normaliza el modelo; los drones navales ya no igualan a una
  corbeta; carro genérico, cuadricóptero, Shahed y grúa pórtico, a su escala.
- **Pintura**: los misiles con bandera llevan la del país que los usa; los que no tienen marcas nacionales dejan de
  prometer una pintura por país.
- **Chat**: «Tokio en 3D de noche» enciende la ciudad 3D con las ventanas (también en el buscador del editor) y el
  bando de un país ya no se pierde al añadirlo. Tres pedidos de punta a punta por el MCP, sin avisos.
- **Vídeo Irán–Israel**: en el plano de Israel las piezas, más grandes, ya no tapan «PALESTINA» ni «ISRAEL».
- **README** al día: 427 piezas, armadas, fuerzas terrestres, misiles, helicópteros y drones por país, y la ciudad 3D
  con edificios y vida de calle.

## 2026-10-16 · Catálogo 3D, arsenal por país y ciudades (README visual)

- **Catálogo 3D único** (`src/catalogo3d.ts` → `servidor/catalogo3d.json`): 274 piezas para el editor, el render y el
  chat, con país de origen, usuarios, medidas reales y sinónimos. Cuadro comparativo completo, una tabla por familia,
  en [`docs/CATALOGO-3D.md`](docs/CATALOGO-3D.md), generado por `scripts/generar-tabla-catalogo3d.mjs` (lo llama
  `npm run build`).
- **Arsenal por país**: 28 aviones, 18 blindados, 21 buques y submarinos, 12 misiles, 9 lanzadores y 9 defensas
  antiaéreas, cada uno con la pintura de los países que lo usan (camuflaje, escarapelas, bandera y número de casco).
  Nuevos Kheibar Shekan, Hwasong-18 y DF-26 con sus lanzadores; el F-35 con la pintura de cada usuario.
- **Monumentos**: 60 en su posición real (33 de América y Europa, 27 de Asia, Oriente Medio, África y Oceanía), que se
  encienden con la ciudad 3D.
- **Kit urbano**: 49 piezas para escenas a pie de calle (viviendas por región, calles, cruces, puentes, mobiliario,
  equipamientos y tráfico ligero), con imágenes de día y de noche.
- **Ciudades en 2D y 3D**: 100 ciudades con plano de calles de OpenStreetMap y ciudad 3D con sus monumentos; en el
  README, la ciudad 3D profesional (Florencia, París, Nueva York, de día y de noche) y la pestaña Ciudades.
- **Piezas básicas mejoradas**: crucero, terminal de contenedores, grúa pórtico, plataforma petrolera, locomotora,
  metanero, silos, ambulancia y lanzamiento de Starship, con el detalle que se ve al acercar la cámara.
- **README visual**: sección *Catálogo 3D* con rejillas de imágenes (arsenal, ataques e interceptación, economía
  civil, Starship, ciudades con la ciudad 3D profesional, monumentos y kit urbano), un GIF con el giro de seis piezas
  emblemáticas (`scripts/catalogo-3d/giro.mjs`) y el vídeo del ejemplo Irán–Israel renderizado con el motor del
  proyecto sin tarjeta gráfica (`scripts/catalogo-3d/video-iran-israel.mjs`): 15 s a 1280 × 720 en
  `docs/video/catalogo-3d-iran-israel.mp4` (añadido con `git add -f`, porque `*.mp4` está en `.gitignore`) y GIF de
  600 px y 5,4 MB para el README.

## 2026-10-17 · Ciudad 3D: edificios de verdad a escala de calle

- **Nuevo renderizador de edificios** (`src/ciudad-edificios3d.ts`, capa Three.js): desde z 14,3–14,7 releva por
  fundido a las extrusiones planas de MapLibre (que siguen para lo lejano). Lee la capa `building` de las teselas de
  OpenMapTiles ya cargadas (render_height, render_min_height, hide_3d, colour), respeta el ocultado bajo monumentos y
  construye una malla fusionada por tesela en un worker (`src/edificios-geometria.ts`, `src/edificios-trabajador.ts`).
- **Sombras reales**: sol direccional con mapa de sombras PCF suave ajustado al encuadre (encajado a la rejilla de
  texeles: no tiembla), sobre la calle y entre edificios. Sol de media tarde por defecto; en Opciones, «Sol de la
  ciudad» con hora (posición solar real para la latitud) u **hora dorada** (velo cálido sobre el suelo, sombras largas).
- **Fachadas procedurales** en el sombreador: ventanas por planta con marco, vidrio con reflejo del cielo, cortinas,
  persianas venecianas (Mediterráneo), balcones de forja (París), impostas y cornisa, planta baja con escaparates,
  rótulos y portales, toldos; ladrillo, sillería, hormigón y muro cortina. Paleta por `ciudadAspecto` y tono propio de
  cada edificio con semilla fija. Medianeras ciegas donde un edificio asoma sobre su vecino.
- **Cubiertas con forma** (esqueleto recto truncado): mansardas de zinc con buhardillas y chimeneas (París), tejados de
  teja a dos y cuatro aguas (aguas cortadas en las medianeras), azoteas con pretil, casetones, máquinas y depósitos de
  agua (Nueva York), coronación en las torres. Polígono enrevesado: azotea con pretil.
- **Oclusión ambiental** horneada (pie de fachada, esquinas interiores) y halo de contacto en el suelo.
- **Noche**: ventanas encendidas al azar con semilla fija, cálidas y frías; comercios iluminados; farolas lavando el pie
  de las fachadas. Todo determinista para el vídeo: el render espera a que estén todas las teselas.

## 2026-10-16 · Starship, segunda pasada

- Telemetría y hitos en **placa del atlas** (tinta oscura con filo claro y letra crema, como `mm-placa`), legibles en
  1080p (dato a 26 px, hitos a 22 px), una placa por vehículo, sin solaparse entre ellas ni salirse del cuadro.
- La nave sola tiene su propio mínimo (≥ 72 px de alto) desde la separación: en órbita, reingreso y amerizaje se ve la
  nave, no un punto. Halo de plasma (≥ 150 px), estela ionizada y franja más anchos; salpicadura con **anillo de
  espuma** y bola de fuego con mínimos en píxeles (en la vista del mundo entero, sólo la marca del hito).
- En planos amplios (zoom < 5) con una misión en curso se apagan las ciudades del mapa base: quedan la traza y los hitos.
- Cono de condensación del Max-Q más visible (sombreado gris azulado sobre el mar claro).
- Primeros planos de despegue, Max-Q, captura y amerizaje con el **editor real**; la separación (~67 km) y el reingreso
  (~74 km) siguen en el banco 3D, porque la cámara del mapa no puede acercarse a esa altura.

## 2026-10-16 · Misión de Starship completa

- **Nuevo elemento `lanzamiento`** (`{tipo: 'lanzamiento', modelo: 'starship', origen, fases, desde}`, o `ataque` con
  `modo: 'lanzamiento'`; `src/mision-starship.ts`): despegue, Max-Q, separación en caliente, regreso del propulsor
  (captura por los palillos de la torre o amerizaje con explosión), nave a órbita, reingreso y amerizaje en el Índico.
  Cada fase se puede quitar o mover a su segundo de vídeo (`{fase, en}`); el resto se recoloca solo.
- **Más detalle**: nube de lanzamiento volumétrica (1.400 bocanadas instanciadas, ordenadas por profundidad y con luz
  y sombra del sol, lóbulos, polvo y deriva con el viento), columna de escape en tres capas (núcleo blanco con
  diamantes de choque, llama naranja y halo) y 33 llamas en primer plano, estela de grosor variable que se abre con la
  altura y se retuerce con el viento, cono de condensación en el Max-Q, chorros por el anillo de separación en
  caliente con destello y anillo de humo, palillos que se cierran sobre el propulsor, plasma rosa y naranja en la panza
  con estela ionizada, giro final con encendido, salpicadura y explosión.
- **Escala de mapa**: trayectoria real aproximada (vuelos 5 y 6) sobre la Tierra que gira; traza en el suelo punteada
  en pantalla con los hitos (Max-Q, MECO, separación, captura, SECO, reingreso, amerizaje), recorrido del propulsor en
  ámbar, plomada de la nave al suelo y telemetría (velocidad, altitud, reloj T+) junto a cada vehículo. Mínimos en
  píxeles para planos de 120 a 700 km. Tira en `docs/img/starship-mision-mapa.jpg` y primeros planos en
  `docs/img/starship-mision-{despegue,separacion,captura,reingreso}.jpg` (banco en `scripts/starship-mision/`).

## 2026-10-16 · Ciudades reales en 2D

- **Catálogo de 100 ciudades** (`public/data/ciudades.json`, `src/ciudades.ts`): Tokio, Shenzhen, Pekín, París, Nueva
  York, Washington, El Cairo, São Paulo…, con encuadre recomendado (centro, zoom, rumbo, inclinación), 452 hitos con
  coordenadas y clave de modelo 3D (`torre-eiffel`, `empire-state`, `capitolio`, `tokyo-skytree`, `ping-an`…), altura
  e incertidumbre en metros, ríos y 95 puentes, y población de Natural Earth con año (~2015) y margen (±25 %). Mapa de
  las 100 en `docs/img/ciudades-mapa-mundo.jpg`.
- **Plano de ciudad** (opción «Plano de ciudad» del estilo, `src/ciudad2d.ts`): al acercarse a zoom ~11 el atlas pasa
  a calles reales de OpenStreetMap (teselas de OpenFreeMap) con sus mismos colores: calles por jerarquía con borde,
  autopistas, tren, ríos y costa, parques, edificios planos, puentes resaltados y nombres de calles, barrios y lugares.
  A escala de país no cambia nada. Necesita internet.
- Selector **Ciudad** en el editor (con **Plano 2D / 3D**) y herramienta **`ciudad({nombre, modo})`** para Claude:
  «plano de París» enciende el plano; «Tokio en 3D» enciende además la ciudad 3D (edificios OSM y monumentos) y vuela
  a escala de calle (zoom 15, 60°) sobre su monumento principal. En el buscador del editor vale escribir «plano de
  París» o «Tokio en 3D» y pulsar Intro. Monta el plano de establecimiento y devuelve los hitos con su incertidumbre;
  la línea de fuente lleva «© OpenStreetMap contributors» una sola vez (y `revisar_proyecto` lo exige con OSM).
- **Plano 2D y ciudad 3D juntos**: comparten la fuente de teselas (una sola descarga); el plano va debajo de la 3D, que
  lo releva entre z12,4 y 13,2, y los nombres de calles quedan encima.
- Coordenadas de memoria con su incertidumbre: en China continental (posible desfase GCJ-02) cada punto lleva ≥ 800 m
  y un aviso. 58 hitos enlazados con el registro de monumentos 3D (`clave3d`).
- Los monumentos de Asia, Oriente Medio, África y Oceanía (`src/monumentos-asia-africa.ts`) ya se cargan en la ciudad
  3D (el registro solo aceptaba funciones, no `{crear}`), con alias para sus claves; fuera el alias erróneo
  `cristo-rei` → Cristo Redentor.

## 2026-10-16 · Juegos de letra por tema

- **Letra de los rótulos de la pieza según el tema** (`configurar_estilo({tipografia})` o el selector «Letra» del
  editor): `clasica` (Tinos, la Times del atlas; la de siempre), `editorial` (Source Serif 4), `moderna` (Inter) y
  `tecnologia` (Space Grotesk). Cambia los textos libres (y su variante cursiva) y las cartelas de papel; los países y
  las capitales siguen en la Times. Elegidas entre 15 candidatas OFL con fotogramas reales
  (`docs/img/tipografias-muestra.jpg`), con el mismo ancho que la Tinos para no descolocar la galería.
- Los glifos traen ahora los operadores matemáticos (≈, −, ≤) en las letras que los tienen.

## 2026-10-16 · Galería revisada pieza a pieza

- **Las 13 piezas, en 16:9 y 9:16, revisadas fotograma a fotograma**: colores de bloque coherentes (la RSS de Ucrania
  en carmesí sobre el resto de la URSS, la Polonia soviética y el avance a Berlín en rojo, Malasia e Indonesia fuera
  del bloque chino), encuadres que no dejan fuera al protagonista (Irán, Israel, Corea y Vietnam, Moscú en vertical),
  fichas de líderes y de TSMC más pequeñas, y unos 30 rótulos que salían cortados, borrosos o pisados.
- **Rusia deja de ser comunista el 26-12-1991**: en Guerra Fría 1991, URSS 1991 y URSS contra EE. UU. pasa a gris
  pardo (`neutro`) tras la disolución: el rojo desaparece del mapa.
- Guerra Fría 1991: el nombre «RDA» ya no sigue sobre la Alemania reunificada.
- En vertical, el rótulo de un pin baja lo justo según el zoom y ya no cae encima del punto.
- **El revisor ve más rótulos cortados**: ahora mira todos los textos (también los que duran más de 12 s) en los momentos
  en que su punto está en cuadro, y tolera menos borde. Con eso aparecieron 7 cortes reales en la galería (Malaca,
  Oder-Neisse, Suez, Ormuz, «Cae el Muro», «Golpe fallido», «Éxodo al sur»), ya corregidos; 0 falsos positivos en las
  26 piezas.

- **Modo rápido con red**: una versión, y una corrección solo si la revisión ve un defecto visible (antes entregaba
  sabiendo que había un rótulo cortado).
- La leyenda de las capas temáticas se aparta mientras está el título de arriba (en un reel lo tapaba).
- El revisor mide la caja entera del rótulo: un texto con su punto justo en el borde del cuadro ya no se escapa.
- Auditoría final: los nombres de época se recalculan al cambiar de año en el mismo plano, la capital del plano ya no
  aparece de golpe al acercar, un borrador ya no gasta una de las 3 versiones y `esperar_render` ya no se queda en
  bucle cuando no hay ningún render.

## 2026-10-16 · Render más rápido y borrador rápido

- **El mapa se dibuja una sola vez por fotograma** (antes 4–5 veces, y 15–40 al cambiar de plano): mientras llegan
  teselas el mapa prepara los datos pero no pinta. Sin transiciones de 300 ms en los fundidos de épocas y capas temáticas,
  y sin reenviar al mapa datos que no han cambiado. Los fotogramas del vídeo salen idénticos píxel a píxel; medido sin
  tarjeta gráfica, cada fotograma tarda 4–5 veces menos y el arranque, 4 veces menos.
- **Borrador rápido** (botón junto a «Exportar vídeo» y `borrador` en `exportar_video`): 720p, ≤ 30 fps, sin desenfoque
  de movimiento ni supermuestreo, para revisar la pieza antes del render final. Se guarda como «Título · borrador N.mp4».
- La estimación del tiempo de render separa las medidas del motor anterior (más lento) y las de los borradores.
- `scripts/perfil-render.mjs`: qué se lleva el tiempo de cada fotograma (página del render con `?perfil=1`).

## 2026-10-15/16 · Foco, rótulos estables, Guerra Fría en rojo y azul, encargos más rápidos

**Foco y estabilidad (nada aparece de golpe)**
- Los nombres de los países vecinos se deciden **una vez por plano** y quedan fijos: ya no «bailan» con la cámara.
- Nombres, vecinos y ciudades **entran y salen fundiéndose** (0,45 s); en un corte de cámara cambian con el corte.
- **Ciudades con foco:** solo las capitales de los países de la historia, si caben enteras todo el plano y no pisan su
  nombre. Nada de capitales sueltas por el borde.
- **Franja nítida:** ningún nombre en la zona desenfocada de arriba o abajo; en 9:16 respeta la zona de botones.
- **Nombres dentro de su país** (GUATEMALA ya no cruza sobre Belice ni Honduras); si no cabe, más pequeño, abreviado
  (EAU) o sin nombre ese plano.
- **Cambio de color sin destello:** el color viejo se funde con el nuevo (URSS → repúblicas independientes).
- **Épocas:** un solo punto de nombre por país (RUSIA salía dos veces), nombres que no se pisan ni se cortan, nombre
  en crema sobre rellenos oscuros.

**Colores de bloque**
- Bandos nuevos: `comunista`, `comunista_aliado`, `comunista_esfera` (carmesí profundo, carmesí medio, rosa
  empolvado) y `occidente`, `occidente_aliado`, `occidente_esfera` (azul marino, medio y claro). China siempre en rojo.
- Aplicados a las 13 piezas de la galería.

**Galería**
- Dos escenarios nuevos: **La Guerra Fría, 1991** y **La Unión Soviética, 1991** (16:9 y 9:16).
- Europa 1945 sin nombres de zona repetidos.

**Chat y revisor**
- Territorios reclamados reales (capa «Territorios en disputa», búsqueda en español e inglés), nunca un círculo.
- Lo prometido en el plan tiene que salir en pantalla o explicarse.
- **Nota de dirección de 0 a 10** y 3 «deberes» por versión; la siguiente versión debe atacarlos.
- **Encargos más rápidos:** `esperar_render` (sin consultas en bucle), vistas previas en lote, entrega en la 2.ª
  versión si ya cumple (nota ≥ 8, sin fallos) y **modo rápido** («hazlo rápido», «borrador»: una sola versión).
- Auditoría: fundidos atascados al repintar el mismo segundo, cachés que sobrevivían a un cambio de estilo, render
  fallido que dejaba al chat sin salida, búsquedas por subcadena demasiado amplias.

## 2026-10-14 · Épocas y frentes con datos

- **Fronteras por época** (1914, 1920, 1938, 1945, 1956, 1960, 1994) con nombres en español: elemento `epoca`, `epoca` en
  el proyecto y en países y territorios. Transición animada entre dos años (fundido cruzado de fronteras y rótulos).
- **Frente con datos**: territorio ocupado de Ucrania en cuatro fechas (DeepStateMap) que avanza de una a otra, con línea
  de frente fina y dentado sutil; Ucrania con Crimea (`dejure`).
- **Rótulo de fecha**, **leyenda de bandos** automática y **etalonaje de archivo** (sepia suave, grano mínimo).
- Herramientas MCP `epoca` y `frente_con_datos`. Datos y licencias GPL-3.0 en `public/data/historico/`.

## 2026-10-12 · Tierra de noche, relieve nítido y MapLibre 6

- **Estilo "Tierra de noche (luces)"**: mosaico Black Marble de la NASA (VIIRS 2016, el último global sin nubes
  servido en abierto) y luces propias de las ciudades según su población (funcionan sin conexión).
- **Apagón** (`apagon`): las luces de un país se apagan con fundido y pueden volver.
- **Relieve nítido** al acercar (nivel 7) y un solo nivel de detalle en pantalla: las montañas no "se mueven".
- **MapLibre 6.13**: elimina la vulnerabilidad crítica que avisaba `npm audit`.
- Arranque limpio, trabajos guardados en su propia carpeta con fecha (`salidas/trabajos/`), panel **Trabajos**,
  logo propio, sin avisos DEP0190.

## 2026-10-10 · Piezas 3D, cámara de documental y equipo de agentes

- **Modelos con proporciones reales** (Nimitz, Arleigh Burke, Virginia, VLCC, portacontenedores, granelero, carro tipo
  Abrams, caza tipo F-35, Apache, MQ-9, Shahed-136, misil), con sus colores reales y uso sobrio (máx. 6 a la vez).
- **Equipo de agentes** en el chat: guionista, verificador, camarógrafo y control de calidad con rúbrica de 5
  criterios; informe de calidad al terminar. Hoja de contactos para revisar la pieza entera.
- **Mapa de situación** (globo en una esquina), **cifras animadas**, estelas de barcos, piezas 3D en una sola pasada.

- **Modelos 3D de verdad** (Three.js) sobre el mapa, con luz y sombra: tanque, destructor, portaaviones, submarino,
  petrolero, portacontenedores, caza, helicóptero, drones (cuadricóptero, ala fija, Shahed, enjambre) y misil. Las
  fichas hexagonales y las peanas también son piezas 3D.
- **Render con la tarjeta gráfica**: comprueba que el navegador dibuja con la GPU y, si cae a software, prueba otra
  configuración. Pide la tarjeta potente y el codificador de vídeo por hardware. El chat dice qué tarjeta se usó.
- **Planos de cámara** (`planos_de_camara`): establecer, acercar, alejar, órbita, deriva y seguir ruta, con límites de
  velocidad. La cámara nunca se queda muerta tras la última toma.
- **Foco** (oscurece todo menos la historia), **tramas** (zonas en disputa o con guerrilla) y **tráfico marítimo**
  (decenas de barcos 3D por un corredor, en ambos sentidos). Resplandor en las rutas.
- Drones, unidades que viajan por rutas, flechas de ataque en 3D.
- Recortes de archivo en marco de televisor antiguo y gráficos de barras.
- Relieve fijo y mar en terrazas, como los mapas de Caspian Report (se acabó el "hervor" al acercar la cámara).
- Peanas con soldados de pie y unidades blancas con banderita.

## 2026-10-09 · Chat dentro del editor y render en segundo plano

- **Chat con Claude dentro de Electric Eye**, con tiempo, modificaciones y tiempo de render.
- **Render en segundo plano** ("encargar y olvidar"): no hace falta tener la pestaña abierta.
- **Control de calidad** de cada vídeo (saltos y parpadeos) y `scripts/analizar-video.py`.
- Cámara continua (grúa de cine), desenfoque de movimiento opcional, fotograma de calentamiento.
- Siluetas propias, flechas de ataque, tipografía Oswald e Inter.
- Reel (9:16) y horizontal (16:9) con zona segura.
- Instalador para Windows, icono que se actualiza solo, arranque robusto (puertos ocupados, discos D:).
- El editor se recarga solo cuando hay una versión nueva.

## 2026-10-08 · Primera versión

- Editor de mapas animados con cámara por keyframes y exportación MP4.
- Estilos Atlas 3D (a partir de la ingeniería inversa de Caspian Report), Realista, Documental y otros.
- Conector MCP para dirigir el editor desde Claude.
