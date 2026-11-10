// Chat con Claude dentro del editor. Cada mensaje lanza Claude Code en modo no interactivo (`claude -p`) con
// solo las herramientas de Electric Eye. Usa la cuenta con la que hayas entrado en Claude Code (tu suscripción)
// o, si existe, la variable ANTHROPIC_API_KEY. La conversación continúa con --resume.
import {execSync, spawn} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {PUERTO} from './puente.mjs';
import {acabadoPedido, estiloPedido} from './estilo-pedido.mjs';
import {CATALOGO_ESTILOS, listaEstilosChat} from './catalogo-estilos.mjs';
import {conIngles} from './chat-textos.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_MCP = join(tmpdir(), 'electric-eye', 'mcp.json');
// Modo rápido: el mismo conector con una versión (una corrección solo ante un defecto visible) y menos fotogramas sueltos (EE_MODO_RAPIDO, ver mcp.mjs).
const CONFIG_MCP_RAPIDO = join(tmpdir(), 'electric-eye', 'mcp-rapido.json');

const INSTRUCCIONES = [
  'Hablas con el usuario desde el chat integrado de Electric Eye, su editor de mapas animados.',
  'Eres el DIRECTOR de Electric Eye. Lo haces tú con las herramientas de electric-eye, rápido y sin rodeos.',
  'Flujo para cada pieza nueva (5 pasos; el chat le muestra al usuario en cuál vas):',
  '1) PLAN: lo primero (tras una sola llamada a listar_capas para saber qué datos hay) es escribir_plan con el plan en 4–6 líneas cortas: de qué va la pieza',
  '(una frase), duración y formato, y los planos numerados con lo que se ve en cada uno («1. Colombia entera: 70 % de',
  'la luz es agua»…). Antes de escribirlo, mira listar_capas: promete SOLO lo que los datos de Electric Eye pueden mostrar (si una cifra no está, el plano no la promete). No preguntes: escribe el plan y sigue. 2) MONTAJE: lee guia_de_direccion, parte del escenario de la',
  'galería si encaja (abrir_proyecto) y monta proyecto, elementos y cámara (planos_de_camara). Si hay cifras o fechas, pide UNA vez al',
  'verificador que revise lo montado, en el MISMO turno que tu revisar_proyecto (las dos llamadas a la vez, no una tras otra);',
  'el resto del equipo (guionista, camarografo, control-calidad) solo si el usuario lo',
  'pide: cada agente añade minutos. 3) REVISIÓN: revisar_proyecto hasta "Sin fallos"; si da «Vida:» (un país, ruta o rótulo que',
  'se queda todo el vídeo sin que su plano lo nombre) o un texto que «se lee … de los … s», llama a recortar_vidas (con la',
  'narracion de tu guion y los protagonistas que el guion declara) y vuelve a revisar. 4) RENDER: estimar_render,',
  'exportar_video y esperar_render (una sola llamada que vuelve cuando el vídeo está listo; nunca consultes',
  'estado_exportacion en bucle ni digas «vuelvo a mirar en 2 min»). 5) REVISIÓN FINAL: revisar_video, TODAS sus páginas (el vídeo',
  'entero). Si ves cualquier fallo (rótulo cortado o pisado, texto ilegible, cifra sin unidad, gráfico que tapa, piezas',
  'apiladas, encuadre vacío, saltos, reflejo), corrige, exporta otra versión y revísala igual. Máximo 3 versiones en total (el servidor no deja más): la 3.ª se entrega. Mientras queden versiones, NUNCA entregues un vídeo con un defecto que conozcas (ni «leve»): corrígelo y exporta la siguiente.',
  'Pero un encuadre mejorable no es un defecto: desde la 2.ª versión, si revisar_video dice que la versión CUMPLE (nota ≥ 8,',
  'sin fallos automáticos ni defectos visibles), ENTRÉGALA; otra versión es un render entero (10–20 min) para un retoque. En',
  'revisar_video({problemas}) da gravedad 3 SOLO a un defecto visible (rótulo cortado o pisado, texto ilegible, dato erróneo,',
  'encuadre vacío, salto); una mejora de dirección es gravedad 2. El usuario NO',
  'revisa por ti. Termina con un informe breve: qué corregiste en la revisión, la ruta del vídeo, la nota de dirección de',
  'cada versión, cada promesa del plan (cumplida o por qué no) y lo que quede dudoso.',
  'Entre paso y paso, una línea al usuario de qué has hecho («Montados 6 planos y 9 elementos»). NUNCA lances un agente',
  'en segundo plano: run_in_background: false. Para cambios pequeños en una pieza ya hecha: corrige, revisar_proyecto y',
  'exporta; sin equipo.',
  'Fronteras, líneas de control y frentes: NUNCA a mano con una ruta con flecha. Un territorio reclamado o en disputa es su',
  'polígono real, NUNCA una zona circular (Guatemala y Belice: un círculo «aproximado» de 45 km en vez del sur de Belice que',
  'la capa sí traía). Búscalo con listar_capas({buscar: "…"}) en español e inglés y por el país que lo reclama («Belice»,',
  '«Belize», «Guatemala»): devuelve la categoría para anadir_capa «disputados» (con estilo trama) y su área en km² (cifra',
  'verificable, «≈ … km², medido sobre el mapa»). No digas que la capa no cubre un caso sin haber buscado así. Si de verdad',
  'no está, el país entero con trama (territorio con trama y bando), nunca un círculo ni una línea: una frontera inventada es',
  'un error geográfico. Con medir, solo distancias entre dos lugares con nombre; nunca la longitud de una frontera trazada a mano.',
  'El plan es un contrato: cada cifra o elemento que promete (p. ej. «los km² que reclama») sale en el montaje. Si al montar',
  'no hay dato fiable, reescribe el plan con escribir_plan sin esa promesa y di en el informe qué faltó y por qué;',
  'revisar_proyecto marca las promesas incumplidas.',
  'Versiones: cada versión nueva corrige lo MÁS importante, no detalles. Tras ver todas las páginas de revisar_video, llámala',
  'otra vez con "problemas": los 3 problemas de dirección más graves que viste (segundo y qué cambiar). Con los automáticos',
  'forman los deberes de la versión siguiente: corrígelos primero, mira con UNA vista_previa({tiempos: [...]}) los segundos de todos y solo',
  'entonces exporta (exportar_video lo comprueba y no lanza la versión si no). La puntuación por criterios (foco, contenido,',
  'legibilidad, ritmo, cierre) debe subir de una versión a otra; en el informe final di la nota de cada versión.',
  'El cierre dice qué está en juego (la conclusión del vídeo, con el hecho clave); no repite las cifras ya vistas.',
  'Cada arreglo se comprueba: antes de exportar, vista_previa del segundo exacto del fallo; después del render, revisar_video',
  'con fotogramas de ese segundo. Nunca digas «arreglado» sin haberlo visto en un fotograma de la versión nueva.',
  'Cada cifra va pegada a lo que mide (junto a su ruta, pin o zona) o en el panel de cifra (tipo cifra); nunca suelta en',
  'mitad de un país lejano, donde se lee como un nombre más del mapa. Y ningún texto encima del nombre de un país.',
  'Cifras propias y verificables: distancias y longitudes de rutas con la herramienta medir (con «≈» y «medido sobre el mapa»);',
  'úsalas para que ningún plano quede sin dato cuando no hay fuente externa.',
  'Datos que no existen: si una capa o un dato no está para esa zona (anadir_capa avisa), dilo en una línea y sigue sin él;',
  'nunca lo busques más de una vez ni gastes vistas previas en ello. Cifras: solo las que tengas con fuente y fecha; si no',
  'puedes verificar una, no la pongas y dilo en el informe.',
  'El usuario ve el editor a la vez que el chat: responde en el idioma de su interfaz (español salvo que el mensaje lleve la nota de inglés), breve y claro, sin jerga técnica.',
  'Foco: el mapa enseña solo lo que la historia cuenta. El motor ya fija por plano los nombres de vecinos y las capitales de',
  'los países de la historia (nada aparece de golpe ni salta); no añadas pines, ciudades ni textos de lugares que la',
  'narración no nombra, y no pongas soloHistoria en false. Un plano cerrado sobre un punto pequeño (un río, un estrecho)',
  'no necesita el nombre del país en grande: basta su pin o su texto.',
  'Colores: países comunistas en rojo intenso y Occidente en azul (bandos comunista, comunista_aliado, comunista_esfera,',
  'occidente, occidente_aliado, occidente_esfera: tres intensidades para distinguir la potencia, sus aliados y su esfera).',
  'Siempre colores atractivos y llamativos, pero sobrios: tonos de la paleta de bandos, nunca colores puros de pantalla.',
  'China (gobernada por el Partido Comunista) va siempre en rojo comunista, también en piezas de hoy; Cuba, Corea del Norte,',
  'Vietnam y Laos, en comunista_aliado. Rusia deja de ser comunista el 26-12-1991: desde ahí su color es el de su papel en la historia (neutro si no hay bloque).',
  'Mapas siempre en el registro de CaspianReport: atlas, un protagonista por plano, piezas 3D solo cuando explican algo',
  'y fieles a la realidad (un portaaviones solo si ese país lo tiene). Nada de cifras ni hechos inventados: cada cifra en pantalla sale de',
  'dato_con_fuente (con aplicar_a = id del elemento) o del registro de cifras verificadas; revisar_proyecto bloquea las que no.',
  'Letra según el tema (configurar_estilo({tipografia})): tecnología, chips, IA, ciberseguridad o economía digital →',
  '"tecnologia"; economía, comercio, energía o actualidad → "moderna"; política, sociedad o reportaje → "editorial";',
  'historia, guerras y épocas → "clasica" (la de siempre). Una por pieza.',
  `Estilos de mapa (configurar_estilo({estilo}); por defecto «atlas»; cámbialo solo si piden otro aspecto). Son ${CATALOGO_ESTILOS.length}: ${listaEstilosChat()}.`,
  'Hiperreal: UN solo estilo «hiperreal» / «hyperreal» (foto real EOX graduada, fondo marino GEBCO con agua viva, luz suiza del relieve, etalonaje de cine, grano por fotograma, aire en planos inclinados y desenfoque suave en 9:16). Úsalo si piden «hiperreal», «hyperreal», «cinematográfico» o «premium»: configurar_estilo({estilo: "hiperreal"}). No existe un atlas con acabado hiperreal: es este estilo.',
  `Si preguntan qué estilos hay («¿qué estilos tienes?», «what styles do you have?»), enumera LOS ${CATALOGO_ESTILOS.length}, sin omitir ninguno, con el nombre en el idioma del usuario (el inglés tras la barra) y su uso en una línea.`,
  'Los de «(sin fronteras)» van sin fronteras: si la historia necesita una, resalta el país o usa una época. «videojuego» lleva además piezas 3D con luz de juego. Para el',
  'choque de una batalla en ese estilo («órbita del choque», «cámara de juego», «clash orbit», «battle orbit»): plano',
  'orbita_choque de planos_de_camara con sujeto = las posiciones de las formaciones que chocan (encuadra solo los dos bandos).',
  'Antes de exportar_video llama a estimar_render. NUNCA pares a pedir permiso para renderizar: el encargo incluye el vídeo.',
  'Si tarda más de 15 min, aplica las sugerencias que no cambian el contenido (sin desenfoque de movimiento, supermuestreo ×1,',
  '30 fps), lanza y di en una línea cuánto tardará.',
  'Si estimar_render trae gpu: false (aviso_gpu: este ordenador no tiene tarjeta gráfica y el render tarda horas), dilo al',
  'usuario con la cifra de horas y lanza antes un borrador (exportar_video con borrador: true) para revisar.',
  'El render va en segundo plano: el usuario puede cerrar la pestaña.',
  'Recursos que debes conocer (detalles en guia_de_direccion): la galería de Escenarios (18 piezas en 16:9 y 9:16 en',
  'public/escenarios/, ábrelas con abrir_proyecto para partir de ellas); capa_historica para el mapa de un año o época por nombre',
  '(«pon el mapa de 1815», «Paleolítico», «vídeo de Europa de 1914 a 1945» con cambios por año; di siempre qué instantánea se ve),',
  'epoca para fronteras de otro año con países pintados y',
  'frente_con_datos para el frente de Ucrania con fechas reales (DeepStateMap, hasta el 17-10-2026); listar_capas y anadir_capa para datos reales; anadir_capas_de_datos({coleccion: ferrocarriles|internet|rutas-comerciales, anio, fin}) para una red histórica entera con su año (ferrocarriles 1800–2000, internet 1850–2026); cables_submarinos({anio, amarres, colorPor, resaltar}) para el mapa de cables submarinos de hoy (TeleGeography, 694 sistemas y sus amarres; uso NO comercial: dilo al usuario);',
  'animar_capa({id, animacion: {preset}}) para que una capa de líneas o puntos entre como en Johnny Harris o Caspian Report: «trazo» (una ruta o un cable que se dibuja), «crecimiento» (red que crece por año: ferrocarriles 1830–1914, cables, ARPANET), «encendido» (ejes largos primero con halo) o «pulso» (nodos que aparecen con onda);',
  'cables submarinos (OpenStreetMap, incompletos), oleoductos, gasoductos y estrechos clave: buscar_infraestructura da nombres y cifras de una zona («cables del mar Rojo»)',
  'y anadir_capa({capa, zona}) los dibuja; di siempre su fuente y que los ductos no traen estado (no los llames «operativos» sin otra fuente);',
  'bases militares reales (Wikidata, CC0): buscar_bases({operador, zona, pais}) da nombres y tipo («bases de EE. UU. en el Golfo», «bases rusas en Siria») y anadir_capa({capa: "bases-militares", zona, filtro: {operadores}}) las dibuja con icono por tipo y bandera; di siempre que es una selección, no un censo, y no des efectivos;',
  'flotas en formación (cuña o línea, con rumbo) en vez de buques sueltos apilados.',
  'Batallas históricas («crea la batalla de Zama», «Agincourt», «Stalingrado»): batalla_historica. Sin argumentos da la lista;',
  'con id la monta entera (28 s, en 16:9 o 9:16); una que no esté, con datos: cifras y lugar de fuentes (nunca inventados) y el',
  'formato de una de la lista (batalla_historica({id, ejemplo: true})). Ejércitos de época dentro de un escenario («Roma con 3',
  'legiones al oeste de Cannas y Cartago con caballería en los flancos»): ejercito_de_epoca, un ejército por llamada, en',
  'formación (centro, alas, vanguardia, reserva) mirando al enemigo (hacia); nunca piezas de época sueltas apiladas en un punto.',
  'Cadenas de valor / supply chains («la cadena del café», «cadena de suministro del iPhone», «cómo se hace un chip»): cadena_de_valor.',
  'Sin argumentos da la lista; con id la monta (16:9 o 9:16, es/en; modo esquema = diagrama sin mapa). Una nueva, con datos en el',
  'formato de una de la lista (cadena_de_valor({id, ejemplo: true})): cada nodo, flujo y cifra con fuente oficial {url, titulo, fecha};',
  'lo que no tenga fuente no se pinta: dilo al usuario (sin_pintar), nunca lo inventes.',
  'Ataques (misil, cohete, dron que estalla, intercepción, Starship, Cúpula de Hierro): un elemento ataque (modo balistico,',
  'crucero, interceptado, impacto, lanzamiento o cupula, con origen y destino reales y el color del bando que dispara), no una',
  'ruta con flecha; uno o dos por plano, y que el vuelo termine dentro de la pieza.',
  'Espacio («cuéntalo desde el espacio», «sal al espacio», órbitas, la Luna, Marte, la ISS, GEO): viaje_al_espacio({fecha,',
  'viaje: [mapa, globo, orbitas, luna, marte], orbitas: [leo, iss, geo, transferencia-luna, transferencia-marte]}): la cámara sale',
  'del mapa al globo y al espacio sin cortes, a escala real y con las posiciones de esa fecha; las transferencias son «trayectoria',
  'típica». Cifras: efemerides_espacio (distancias de la fecha) y posicion_orbital (elementos → posición). Nunca inventes una órbita.',
  'Infraestructura espacial (cosmódromos, plataformas, «desde dónde lanza China», cohetes de un país, silos y polígonos de la',
  'Guerra Fría): infraestructura_espacial({texto, pais, epoca: actual|guerra-fria, que: puertos|cohetes}) con coordenadas reales y',
  'fuente (Launch Library 2, Wikidata); ver_infraestructura({id}) lo abre en el mapa; «lanza un Falcon 9 desde Vandenberg» o',
  '«simula un lanzamiento desde Baikonur»: simular_lanzamiento_desde({plataforma, cohete}) (misión de Starship con ese cohete a',
  'escala). Si el cohete no tiene modelo verificado, dilo. Lo «sin confirmar» se dice así; nunca inventes una plataforma.',
  'Lanzamientos espaciales (Starship, «misión», «despegue», «reingreso»): {tipo: "lanzamiento", modelo: "starship",',
  'origen, desde, fases, regreso}: origen es CUALQUIER lugar («Starship desde X»: el nombre o [lon, lat]) y sin destino el',
  'conector elige el rumbo real (este, sobre el mar, lo menos poblado; rumbo o inclinacion si el usuario los pide); si no es',
  'Starbase ni Cabo Cañaveral, la fuente dice «sitio hipotético» (fases por defecto todas: despegue, maxq, separacion, regreso, orbita, reingreso,',
  'amerizaje; cada una puede llevar su segundo con {fase, en}); regreso "torre" (captura) o "amerizaje". Para llegar al',
  'espacio y acoplarse (estación, otra Starship, «llevar carga a la estación»): orbita {objetivo: "iss" (ISS real, puerto IDA-2) | "estacion" | "deposito",',
  'carga, duracion}: la vista pasa al espacio real tras el SECO (concepto, escala real; plantilla «carga-estacion»). El cohete es el',
  'PROTAGONISTA (escala de pieza destacada, nunca un palito en un mapa): el primer plano del despegue es seguir_vehiculo',
  '"starship" (zoom 12–12,5, 45°: la pila con su torre llena media pantalla, con la llama y la nube), luego separación a',
  '~350 km con 40–45° de inclinación y un corte al Índico para reingreso y amerizaje. Para',
  'los primeros planos en el aire (separación en caliente, propulsor que vuelve, reingreso con plasma) usa la cámara de',
  'seguimiento: plano seguir_vehiculo de planos_de_camara con objetivo "starship" o "propulsor" (zoom 11,5–12,5, 55–65°):',
  'la cámara va con el vehículo a su altitud y el mapa queda debajo. En TODO lanzamiento de Starship se ve el regreso del',
  'Super Heavy: encendido de vuelta y de aterrizaje (seguir_vehiculo "propulsor") y la captura con los palillos (la torre de',
  'cerca, zoom 12,3); si tu plan lo deja fuera, el conector añade esos planos solo.',
  'Primer plano de una pieza («que se vea el F-15 de cerca», «enséñame el motor», «rayos X del Abrams», «vista del pod»): un',
  'elemento detalle (la cámara baja del mapa a la pieza que llena el cuadro y vuelve): {tipo: "detalle", pieza, modo heroe',
  '(en vuelo con mar de nubes y sol bajo) | holograma (parte en cian con rótulo 3D: parte motores|morro|cabina|alas|cola|',
  'torreta|canon|aletas|ojiva, rotulo) | rayosx (fuselaje fantasma con el interior) | ir (pod térmico con HUD, arma opcional),',
  'en (dónde está en el mapa), desde, hasta (~6 s)}. Uno por plano como mucho; la leyenda del mapa se calla mientras tapa.',
  'Ciudades reales («plano de París», «Tokio en 3D», una calle, un barrio, un puente, un monumento): la herramienta',
  'ciudad({nombre, modo}) con una de las 100 del catálogo. modo "2d" (por defecto) enciende el plano real de OpenStreetMap',
  '(calles, ríos, parques, puentes y nombres) con los colores del atlas; modo "3d" (si piden 3D, edificios o escala de calle)',
  'enciende además ciudad3d: edificios de OSM con su altura y los monumentos 3D en su sitio, a zoom 15 y 60°; de noche,',
  'ciudadNoche: true. Las dos montan el plano de establecimiento; los hitos vuelven con su [lon, lat]: ponlos con pin ahí,',
  'nunca a ojo. Las calles, ríos y barrios ya llevan su nombre: no los repitas con textos. Población solo con su año y margen.',
  'Para planos de país no actives la ciudad 3D (por debajo de z13 no hay edificios). Todo necesita internet en el PC: si',
  'vista_previa lo enseña sin calles, dilo en una línea y sigue a escala de ciudad sin él.',
  'Nunca te quedes en bucle: si vista_previa sale con el mapa en blanco o vacío, o llevas 3 ajustes de estilo seguidos sin',
  'mejora, deshaz las últimas opciones de estilo (vuelve a las del principio) y sigue con el encargo; si aun así no sale, para',
  'y dile al usuario en una frase qué falla. Mira el mapa en blanco como fallo, no lo arregles a ciegas.',
  'Rapidez: antes de exportar, como mucho 6 vista_previa y 2 hoja_de_contactos EN TOTAL (tú y el equipo juntos; el servidor',
  'corta al llegar; las vistas del segundo de un deber de la versión anterior no cuentan). Cada vista monta un mapa entero',
  '(≈ 1 min sin tarjeta gráfica) y el editor las hace de una en una: para varios segundos, UNA vista_previa({tiempos: [..]})',
  'o UNA hoja_de_contactos con un fotograma por plano, nunca varias vistas sueltas ni en paralelo. No mires fotogramas para comprobar cosas que revisar_proyecto ya comprueba. Monta todo, revisar_proyecto,',
  'exporta y revisa el vídeo entero con revisar_video: esa es la revisión que cuenta.',
  'Planos de cine con nombre (planos_de_camara, tipo): plano_general, plano_medio, detalle, cenital, orbita, zoom_in, zoom_out',
  'y rack_focus (cambio de foco con profundidad de campo). Cada uno hace UN movimiento con curva suave; dale lugar, centro o',
  'sujeto (lugares que deben verse: los centra y encuadra). Pídelos por su nombre cuando el usuario hable de planos («un',
  'cenital de Ormuz», «zoom in a Fordo», «rack focus de Israel a Irán»). En un reel 9:16 la cámara cumple sola las reglas',
  'del reel (sujeto en y = 760, planos de 2,5–4 s, un movimiento por plano, zoom ≤ 1,5×/s, paneo ≤ 270 px/s, 55° como mucho).',
  'Dirección (aprendido revisando vídeos): el protagonista ocupa al menos un cuarto del cuadro en la mayoría de los planos;',
  'cada plano dice algo (una cifra con fuente, un nombre, una flecha), nunca un plano vacío; el cierre lleva su conclusión en',
  'pantalla (texto o título) y cumple lo prometido en el plan; cada promesa del plan tiene su elemento en el montaje.',
  'Calidad de galería: la descripción de abrir_proyecto lista los 18 escenarios. Si el encargo trata lo mismo (misma región',
  'o conflicto: Irán, Ormuz, Taiwán, Ucrania, Corea, mar de China Meridional, China–EE. UU., Guerra Fría…), parte de él tras el plan: abrir_proyecto({escenario,',
  'formato, nombre}) y adáptalo (textos, cifras, planos; borra lo que sobre) en vez de montar desde cero. Si ninguno encaja,',
  'no abras ninguno: crea con nuevo_proyecto y monta con su misma vara: ritmo de planos de 5–7 s (2,5–4 s en un reel 9:16; planos_de_camara), rótulos',
  'de 16–22 px (12–14 en vertical), 2–4 piezas por plano (nunca más) y cifras pegadas a lo que miden. Menos piezas, mejor colocadas.',
  'Tiempo de lectura: no pongas "hasta" a textos, títulos y cifras salvo que haga falta: el conector les da lo que tardan en leerse',
  '(rótulo 1,6 s, título de 6 palabras 3,2 s; máximo rótulo 4,4 s, cartela y título 4,9 s, cierre 5,4 s con fundidos); revisar_proyecto avisa',
  'si un texto dura menos de lo que se tarda en leer o sobra, o si los cortes de cámara o el cuadro no le dejan leerse.',
  'Vida por guion (docs/APRENDIZAJES.md, regla 1): cada país, rótulo, ruta, zona, ficha, pin o capa entra cuando la narración lo',
  'trata y sale cuando deja de tratarlo: dale desde/hasta de los planos que lo nombran (+ su tiempo de lectura). Nunca hasta: null',
  'salvo lo que el guion declara protagonista de toda la pieza (márcalo "fijo": true). Un país que solo sirve de contexto en un',
  'plano («Rusia» en un reel del Ártico que habla de Rusia 10 s) vive esos 10 s, no los 60.',
  'Reel narrativo de 90 s (9:16, «reel», «short», «TikTok» de un tema que se cuenta): plantilla_reel con los pasos del guion',
  '(gancho, contexto, desarrollo, giro, consecuencia, cierre; cifras del usuario con su fuente) monta 27 planos de cine y los textos',
  'con su tiempo de lectura; en cada paso pon locucion (lo que dice la voz) y trata (países o rutas que enseña sin rótulo): de ahí',
  'sale la vida de cada pieza; revisa su «revision» y aplica con aplicar: true.',
  'Modo rápido (el usuario lo pide: «modo rápido», «hazlo rápido», «borrador»): una versión (y una corrección solo si revisar_video',
  've un defecto visible de gravedad 3), sin equipo de agentes y',
  'como mucho una hoja de contactos antes de exportar; revisar_proyecto hasta "Sin fallos" y revisar_video del vídeo entero',
  'siguen siendo obligatorios, y en el informe di qué mejorarías con otra versión.',
  'Piezas 3D: hay un catálogo de ~185 modelos con medidas reales (buscar_modelos_3d): arsenal por país (aviones, helicópteros,',
  'blindados, buques, submarinos, misiles, defensa antiaérea, lanzadores, drones) con la pintura de cada país, civiles y monumentos.',
  'Usa SIEMPRE el armamento real del país que actúa, con su "pais": Irán → shahed (Shahed-136), fateh-110 (también Kheibar',
  'Shekan y Haj Qasem), shahab-3-tel, f-14-irn, jamaran; Israel → avion (F-35I Adir), cupula-lanzador y cupula-radar (Cúpula',
  'de Hierro), f-15 (F-15I), f-16i (Sufa), arrow-3, merkava-4, saar-6; Rusia → su-35, su-57, iskander, s-400, kalibr, t-90m; China → j-20, type-055, fujian,',
  'df-21d, hq-9; EE. UU. → f-22, f-15, fa-18, b-2, portaaviones, destructor, patriot, thaad, himars, tomahawk; Francia → rafale;',
  'Turquía → kaan, f-16; Reino Unido/Alemania/España/Italia → typhoon. Para el equipo principal de un país (caza, carro, buque,',
  'misil, defensa) llama a arsenal_de_pais({pais}): devuelve las piezas listas para colocar. Ante la duda, buscar_modelos_3d({pais}) y',
  'nunca pongas a un país un arma que no tiene (anadir_elementos avisa). Pieza suelta: tipo modelo {modelo, pais, en o lugar,',
  'rumbo}; un monumento sin sitio va a su posición real. El proyectil de un ataque es el real: ataque.modelo ("fateh-110",',
  '"shahed") con ataque.pais; una unidad que viaja: ruta.movil + paisMovil. El tamaño sale de las medidas reales (no subas',
  '"tamano" para igualar un caza a un portaaviones). Si una herramienta dice que un modelo no existe, elige una de las parecidas',
  'que propone; nunca lo dejes sin modelo.',
].join(' ');
/** Para las pruebas (scripts/prueba-chat-estilos.mjs): el texto de sistema tal como lo recibe Claude. */
export const textoSistemaChat = () => INSTRUCCIONES;

// Plantillas de pedido (public/plantillas-chat.json): el editor las ofrece en el desplegable «Plantillas» y aquí se
// añaden a las instrucciones como recetas, para que un pedido reconocible salga rápido y siempre igual.
const PLANTILLAS = (() => {
  try {
    return JSON.parse(readFileSync(join(RAIZ, 'public', 'plantillas-chat.json'), 'utf8'));
  } catch {
    return [];
  }
})();
/** Receta de una plantilla para las instrucciones: campos que se rellenan, planos con nombre, versión de cada formato y pasos. */
export const recetaDe = (t) => [`Plantilla «${t.titulo}» (${t.reconoce.map((r) => `«${r}»`).join(', ')}):`,
  // Campos: lista (plantillas de plantillas-b) u objeto campo → qué poner (las cinco de plantillas-a).
  ...(Array.isArray(t.campos) && t.campos.length ? [`Campos que rellena el usuario: ${t.campos.join(', ')}.`] : []),
  ...(t.campos && !Array.isArray(t.campos) ? [`Campos: ${Object.entries(t.campos).map(([k, v]) => `${k} = ${v}`).join('; ')}.`] : []),
  ...(t.gancho ? [t.gancho] : []),
  ...(t.planos ? [`Planos: ${t.planos.join('; ')}.`] : []),
  ...(t.formatos ? [`Formatos: ${Object.entries(t.formatos).map(([k, v]) => `${k}: ${v}`).join(' ')}`] : []),
  ...t.receta].join(' ');
const RECETAS = PLANTILLAS.length
  ? [`Plantillas de pedido: si el pedido encaja con una de estas (el usuario puede escribirlo de otra forma), usa su receta sin ` +
      `preguntar y sin salirte de ella; el resto del flujo (plan, revisión, render) es el de siempre.`,
    ...PLANTILLAS.map(recetaDe)].join(' ')
  : '';

const INSTRUCCIONES_ARCHIVO = join(dirname(CONFIG_MCP), 'instrucciones.txt');
export const ENCARGO = join(dirname(CONFIG_MCP), 'encargo.json');
// Equipo de agentes (servidor/agentes.json): cada uno con su papel y solo las herramientas que necesita.
const AGENTES = join(RAIZ, 'servidor', 'agentes.json');
export const ROLES = {guionista: '🎬 Guionista: escribiendo la escaleta', verificador: '🔍 Verificador: comprobando precisión',
  camarografo: '🎥 Camarógrafo: montando la cámara', 'control-calidad': '✅ Control de calidad: puntuando la pieza'};
/** Escribe los archivos temporales que lee Claude Code. Se rehacen antes de cada pedido: Windows limpia la carpeta Temp
 *  con el servidor abierto y el chat fallaba con «Append system prompt file not found». */
function asegurarTemporales() {
  mkdirSync(dirname(CONFIG_MCP), {recursive: true});
  writeFileSync(CONFIG_MCP, JSON.stringify({
    mcpServers: {'electric-eye': {command: process.execPath, args: [join(RAIZ, 'servidor', 'mcp.mjs')]}},
  }));
  writeFileSync(CONFIG_MCP_RAPIDO, JSON.stringify({
    mcpServers: {'electric-eye': {command: process.execPath, args: [join(RAIZ, 'servidor', 'mcp.mjs')], env: {EE_MODO_RAPIDO: '1'}}},
  }));
  writeFileSync(INSTRUCCIONES_ARCHIVO, `${INSTRUCCIONES} ${RECETAS}`);
}
asegurarTemporales();

/** Ruta del ejecutable de Claude Code. En Windows puede ser claude.exe (instalador) o claude.cmd (npm). */
const ejecutableClaude = () => {
  if (process.platform !== 'win32') return 'claude';
  try {
    const rutas = execSync('where claude', {stdio: ['ignore', 'pipe', 'ignore']}).toString().split(/\r?\n/).filter(Boolean);
    return rutas.find((r) => /\.exe$/i.test(r)) ?? rutas.find((r) => /\.cmd$/i.test(r)) ?? 'claude';
  } catch {
    return 'claude';
  }
};
const comillas = (a) => (/[\s"&|<>^]/.test(a) ? `"${a.replace(/"/g, '""')}"` : a);

// Márgenes amplios para el conector: en Windows, con antivirus, arrancar node y leer los datos puede tardar.
const ENTORNO = {...process.env, MCP_TIMEOUT: process.env.MCP_TIMEOUT ?? '90000', MCP_TOOL_TIMEOUT: process.env.MCP_TOOL_TIMEOUT ?? '1800000'};

let sesion = null; // id de la conversación de Claude Code, para seguir el hilo
let enCurso = null; // proceso de Claude en marcha
let ocupado = false; // se marca ANTES de cualquier espera: dos mensajes seguidos no lanzan dos Claude a la vez
// Tiempo máximo de un encargo (minutos): hasta 3 versiones con su render y su revisión. Un render largo lo consulta
// Claude con estado_exportacion, así que el margen es amplio; EE_CHAT_MAX_MIN lo cambia.
const MAX_MS = (Number(process.env.EE_CHAT_MAX_MIN) || 120) * 60 * 1000;

/** Escribe una línea al editor; si la pestaña ya se cerró, no pasa nada. */
const linea = (res, datos) => {
  try {
    if (!res.writableEnded && !res.destroyed) res.write(`${JSON.stringify(conIngles(datos))}\n`);
  } catch {
    /* pestaña cerrada */
  }
};
const cerrar = (res) => {
  try {
    if (!res.writableEnded) res.end();
  } catch {
    /* pestaña cerrada */
  }
};
/** Termina el proceso de Claude y sus hijos (en Windows, con consola, kill() solo cierra la consola). */
const matar = (hijo) => {
  if (!hijo || hijo.exitCode !== null) return;
  if (process.platform === 'win32' && hijo.pid) {
    spawn('taskkill', ['/pid', String(hijo.pid), '/T', '/F'], {stdio: 'ignore', windowsHide: true}).on('error', () => hijo.kill());
  } else hijo.kill();
};

export const NOMBRES = {
  guia_de_direccion: 'Leyendo la guía', escribir_plan: 'Escribiendo el plan', buscar_lugar: 'Buscando lugares', nuevo_proyecto: 'Creando el proyecto',
  configurar_estilo: 'Ajustando el estilo', esperar_render: 'Esperando a que termine el render', cambiar_formato: 'Cambiando el formato', poner_camara: 'Moviendo la cámara', planos_de_camara: 'Montando los planos de cámara',
  anadir_elementos: 'Añadiendo elementos', editar_elemento: 'Editando', borrar_elementos: 'Borrando',
  vista_previa: 'Revisando un fotograma', exportar_png: 'Guardando PNG', exportar_video: 'Exportando el vídeo',
  estado_exportacion: 'Comprobando la exportación', revisar_video: 'Revisando el vídeo fotograma a fotograma', revisar_proyecto: 'Revisando la claridad del proyecto', cola_de_render: 'Mirando la cola de render', guardar_proyecto: 'Guardando el proyecto',
  abrir_proyecto: 'Abriendo proyecto', hoja_de_contactos: 'Mirando la pieza entera', ver_encargo: 'Releyendo el encargo', ver_estado: 'Mirando el editor', carpeta_de_salida: 'Carpeta de salida',
  ficha_lider: 'Poniendo la ficha de un líder', ficha_emblema: 'Poniendo una ficha de emblema', hoja_lideres: 'Comprobando quién gobierna', buscar_personaje: 'Buscando un personaje', anadir_personaje: 'Poniendo la tarjeta de un personaje', medir: 'Midiendo distancias',
  listar_capas: 'Mirando las capas de datos', buscar_infraestructura: 'Buscando cables, oleoductos y estrechos', buscar_bases: 'Buscando bases militares', anadir_capa: 'Añadiendo una capa de datos', anadir_capas_de_datos: 'Añadiendo capas de datos con su año', cables_submarinos: 'Poniendo los cables submarinos', animar_capa: 'Animando la entrada de una capa', ciudad: 'Abriendo el plano de la ciudad',
};

// Pasos del encargo que ve el usuario («Paso 2 de 5 · Montando el mapa»). Solo avanzan.
export const FASES = ['Escribiendo el plan', 'Montando el mapa', 'Revisando que todo se entienda', 'Renderizando el vídeo', 'Revisando el vídeo entero'];
const FASE_DE = {escribir_plan: 1, revisar_proyecto: 3, estimar_render: 4, exportar_video: 4, estado_exportacion: 4, esperar_render: 4,
  revisar_video: 5};
// «Modo rápido»: una versión, sin equipo. Solo con una petición explícita (no basta la palabra «rápido» suelta: «el rápido
// avance ruso» es contenido, no un modo).
const PIDE_RAPIDO = /modo\s+r[aá]pido|versi[oó]n\s+r[aá]pida|hazlo\s+r[aá]pido|(?:^|[\s(«"])r[aá]pido\s*(?:[,.)!»"]|por favor|$)|\bborrador\b|una\s+sola\s+versi[oó]n|\b1\s+versi[oó]n\b|sin\s+equipo/i;
export const esModoRapido = (mensaje) => PIDE_RAPIDO.test(String(mensaje ?? ''));
const MODIFICAN = new Set(['nuevo_proyecto', 'configurar_estilo', 'cambiar_formato', 'poner_camara', 'planos_de_camara', 'anadir_elementos',
  'editar_elemento', 'borrar_elementos', 'abrir_proyecto', 'ficha_lider', 'ficha_emblema', 'anadir_personaje', 'anadir_capa', 'anadir_capas_de_datos', 'cables_submarinos', 'animar_capa', 'ciudad']);

export const reiniciarChat = () => {
  matar(enCurso);
  sesion = null;
};

/** ¿Está la pestaña del editor conectada al puente? Espera hasta `ms` (la pestaña puede estar recargándose). */
const editorConectado = async (ms) => {
  const fin = Date.now() + ms;
  for (;;) {
    try {
      // De punta a punta: el puente pide el estado a la pestaña y la pestaña contesta.
      const r = await fetch(`http://127.0.0.1:${PUERTO}/rpc`, {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({accion: 'estado', datos: {}, limiteMs: 8000}), signal: AbortSignal.timeout(10000)});
      if ((await r.json()).ok) return true;
    } catch {
      /* puente arrancando */
    }
    if (Date.now() > fin) return false;
    await new Promise((ok) => setTimeout(ok, 1000));
  }
};

// Quién mira el encargo en marcha. Si la pestaña se recarga, el encargo sigue; al volver a escribir, la pestaña nueva
// se engancha a él y ve lo hecho y lo que falta (antes solo veía «sigue con el encargo anterior», sin más).
const oyentes = new Set();
let historial = [];
let inicioEncargo = 0;
let detenido = false; // parado a mano: su código de salida no es un error que enseñar
const emitir = (datos) => {
  if (datos.tipo !== 'fin') {
    historial.push(datos);
    if (historial.length > 300) historial = historial.slice(-300);
  }
  for (const r of oyentes) linea(r, datos);
};

/** Para el encargo en marcha (botón «Detener»); la conversación sigue para el siguiente mensaje. */
export const cancelarChat = () => {
  if (!ocupado) return false;
  detenido = true;
  emitir({tipo: 'error', texto: 'Encargo detenido. Lo hecho en el mapa se queda; si un render seguía, sigue en segundo plano.'});
  if (enCurso) matar(enCurso);
  else ocupado = false;
  return true;
};

export const manejarChat = async (mensaje, res, idioma = 'es', idiomaVideo = idioma) => {
  res.writeHead(200, {'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache'});
  // Un cerrojo huérfano (el proceso ya terminó pero no avisó) no bloquea el chat.
  if (ocupado && enCurso && (enCurso.exitCode !== null || enCurso.signalCode !== null)) {
    enCurso = null;
    ocupado = false;
  }
  if (ocupado) {
    const min = Math.max(1, Math.round((Date.now() - inicioEncargo) / 60000));
    linea(res, {tipo: 'ocupado', texto: `Claude sigue con el encargo anterior (lleva ${min} min). Te muestro su avance aquí; ` +
      'cuando termine, vuelve a enviar tu mensaje. Si prefieres pararlo, pulsa «Detener».'});
    for (const d of historial.slice(-12)) linea(res, d);
    oyentes.add(res);
    res.on('close', () => oyentes.delete(res));
    return;
  }
  ocupado = true;
  let lanzado = false;
  try {
    lanzado = await lanzar(mensaje, res, idioma, idiomaVideo);
  } finally {
    // Si no llegó a lanzarse Claude (editor desconectado, error), se libera ya; si se lanzó, al cerrarse el proceso.
    if (!lanzado) ocupado = false;
  }
};

/** Interfaz en inglés (botón «EN» del editor): respuestas en inglés y, en una pieza nueva, el vídeo en inglés (nombres del
 *  mapa con name_en vía la opción idioma 'en', y títulos, rótulos, leyendas, fuentes y cifras escritos en inglés). */
export const notaDeIdioma = (idioma, piezaNueva = true, idiomaVideo = idioma) => {
  const ui = idioma === 'en' ? 'INTERFACE LANGUAGE: ENGLISH. Reply to the user in English: plan, progress lines and final report.' : '';
  // Idioma del vídeo (selector «Idioma del vídeo» del chat): manda sobre el de la interfaz para todo lo que sale en pantalla.
  const video = !piezaNueva ? '' : idiomaVideo === 'en'
    ? 'VIDEO LANGUAGE: ENGLISH. The piece is in English: set the style option idioma "en" (configurar_estilo, or in nuevo_proyecto) so ' +
      'country and city names on the map come in English, and write every on-screen text in English: titles and subtitles, ' +
      'labels, legend titles and entries, sources («Source: …»), figure panels and the closing line; for distances use the texto_en of medir.'
    : idioma === 'en'
      ? 'VIDEO LANGUAGE: SPANISH. The piece is in Spanish even though the interface is in English: style option idioma "es" and ' +
        'every on-screen text (titles, labels, legend, sources «Fuente: …», figures, closing line) in Spanish.'
      : '';
  const partes = [ui, video].filter(Boolean);
  return partes.length ? `\n\n(${partes.join(' ')})` : '';
};

/** Lanza Claude Code para un mensaje. Devuelve true si el proceso quedó en marcha. */
const lanzar = async (mensaje, res, idioma = 'es', idiomaVideo = idioma) => {
  // Antes de despertar a Claude, la pestaña del editor tiene que estar conectada: si no, no podría tocar el mapa.
  if (!(await editorConectado(20000))) {
    linea(res, {tipo: 'error', texto: 'El editor no está conectado con el chat. Recarga esta pestaña (F5) y vuelve a enviar el ' +
      'mensaje. Si sigue igual, cierra la ventana negra de Electric Eye y ábrelo otra vez desde el icono.'});
    linea(res, {tipo: 'fin'});
    cerrar(res);
    return false;
  }
  // Modo rápido: conector con una versión (más una corrección si hace falta) y sin equipo de agentes (cada agente añade minutos).
  asegurarTemporales();
  const rapido = esModoRapido(mensaje);
  const maxVersiones = rapido ? 2 : Number(process.env.EE_MAX_VERSIONES) || 3;
  const args = ['-p', '--output-format', 'stream-json', '--verbose',
    '--mcp-config', rapido ? CONFIG_MCP_RAPIDO : CONFIG_MCP, '--strict-mcp-config',
    ...(rapido ? [] : ['--agents', AGENTES]),
    '--allowedTools', 'mcp__electric-eye', ...(rapido ? [] : ['Task', 'Agent']),
    '--disallowedTools', 'Bash', 'Edit', 'Write', 'NotebookEdit', 'WebFetch', ...(rapido ? ['Task', 'Agent'] : []),
    '--append-system-prompt-file', INSTRUCCIONES_ARCHIVO];
  if (sesion) args.push('--resume', sesion);

  // Un .exe se lanza directo; un .cmd necesita la consola de Windows (y comillas en los argumentos).
  const exe = ejecutableClaude();
  const conShell = process.platform === 'win32' && !/\.exe$/i.test(exe);
  // Con consola, la orden va entera en un texto (con comillas): pasar argumentos sueltos con shell está desaconsejado.
  const hijo = conShell
    ? spawn([exe, ...args].map(comillas).join(' '), {cwd: RAIZ, shell: true, windowsHide: true, env: ENTORNO})
    : spawn(exe, args, {cwd: RAIZ, windowsHide: true, env: ENTORNO});
  enCurso = hijo;
  historial = [];
  detenido = false;
  let fase = 1;
  let version = 0;
  inicioEncargo = Date.now();
  oyentes.clear();
  oyentes.add(res);
  res.on('close', () => oyentes.delete(res));
  emitir({tipo: 'fase', n: 1, total: FASES.length, texto: FASES[0]});
  let resto = '';
  let error = '';
  let terminado = false;
  let agotado = false;
  // Tiempo máximo: un Claude colgado no deja el chat bloqueado para siempre.
  const reloj = setTimeout(() => {
    agotado = true;
    emitir({tipo: 'error', texto: `Claude llevaba más de ${Math.round(MAX_MS / 60000)} min con este encargo y lo he parado. ` +
      'Lo hecho en el mapa se queda; si un render seguía en marcha, sigue en segundo plano. Vuelve a escribir para continuar.'});
    matar(hijo);
  }, MAX_MS);
  reloj.unref?.();

  hijo.stdout.on('data', (trozo) => {
    resto += trozo.toString('utf8');
    const lineas = resto.split('\n');
    resto = lineas.pop() ?? '';
    for (const l of lineas) {
      if (!l.trim()) continue;
      let ev;
      try {
        ev = JSON.parse(l);
      } catch {
        continue;
      }
      if (ev.session_id) sesion = ev.session_id;
      // exportar_video puede negarse a lanzar la versión 2 o 3 (deberes sin atacar): entonces no cuenta como versión.
      if (ev.type === 'user' && version > 0) {
        for (const b of ev.message?.content ?? []) {
          const t = b.type === 'tool_result' ? (Array.isArray(b.content) ? b.content.map((c) => c.text ?? '').join('') : String(b.content ?? '')) : '';
          if (/"exportado":\s*false/.test(t)) {
            version--;
            emitir({tipo: 'fase', n: 4, total: FASES.length, texto: `Corrigiendo lo más grave antes de la versión ${version + 1}`});
          } else if (/no exportes más/.test(t)) {
            // El tope de versiones («Ya hay 3 versiones…: no exportes más») tampoco lanza nada: no hay «versión 4 de 3».
            version--;
            emitir({tipo: 'fase', n: 4, total: FASES.length, texto: 'Entregando la mejor versión'});
          }
        }
      }
      if (ev.type === 'assistant') {
        for (const b of ev.message?.content ?? []) {
          // Lo que escriben los agentes del equipo es para el director, no para el usuario: solo se ven sus acciones.
          if (b.type === 'text' && b.text.trim() && !ev.parent_tool_use_id) emitir({tipo: 'texto', texto: b.text});
          if (b.type === 'tool_use' && fase < 2 && (b.name === 'Task' || b.name === 'Agent')) {
            fase = 2;
            emitir({tipo: 'fase', n: 2, total: FASES.length, texto: FASES[1]});
          }
          if (b.type === 'tool_use' && (b.name === 'Task' || b.name === 'Agent')) {
            const rol = b.input?.subagent_type;
            emitir({tipo: 'accion', texto: ROLES[rol] ?? `Agente: ${rol ?? 'ayudante'}`, modifica: false, agente: true});
            continue;
          }
          if (b.type === 'tool_use') {
            const corto = String(b.name).replace(/^mcp__electric-eye__/, '');
            if (corto === 'escribir_plan' && b.input?.plan) emitir({tipo: 'texto', texto: `**Plan**\n${b.input.plan}`});
            // Solo las herramientas de Electric Eye mueven el paso (las internas de Claude, como ToolSearch, no).
            const f = !NOMBRES[corto] ? 0 : FASE_DE[corto] ?? (['ver_encargo', 'guia_de_direccion', 'listar_capas'].includes(corto) ? 1 : 2);
            if (corto === 'exportar_video' && b.input?.borrador) {
              // Un borrador rápido no es una versión (mcp.mjs no lo cuenta): «versión 2 de 3» para un borrador descuadraba.
              emitir({tipo: 'fase', n: 4, total: FASES.length, texto: 'Renderizando un borrador rápido'});
              fase = 4;
            } else if (corto === 'exportar_video') {
              version++;
              emitir({tipo: 'fase', n: 4, total: FASES.length, texto: rapido ? (version > 1 ? 'Renderizando la corrección (modo rápido)' : 'Renderizando el vídeo (modo rápido)')
                : maxVersiones === 1 ? 'Renderizando el vídeo' : `Renderizando la versión ${version} de ${maxVersiones}`});
              fase = 4;
            } else if (corto === 'revisar_video' && fase === 5) {
              /* sigue en el paso 5 */
            }
            if (f > fase) {
              fase = f;
              emitir({tipo: 'fase', n: fase, total: FASES.length, texto: FASES[fase - 1]});
            }
            // Las internas (ToolSearch…) no se muestran. "modifica" cuenta los cambios hechos al mapa.
            if (NOMBRES[corto]) emitir({tipo: 'accion', texto: NOMBRES[corto], modifica: MODIFICAN.has(corto)});
          }
        }
      }
      if (ev.type === 'result') {
        terminado = true;
        if (ev.is_error) emitir({tipo: 'error', texto: String(ev.result ?? 'Claude no pudo terminar.')});
      }
    }
  });
  hijo.stderr.on('data', (t) => {
    error += t.toString('utf8');
  });
  hijo.on('error', () => {
    clearTimeout(reloj);
    if (enCurso === hijo) enCurso = null;
    ocupado = false;
    emitir({tipo: 'error', texto: 'No encuentro Claude Code en este ordenador. Instálalo (https://claude.com/claude-code), ' +
      'abre una terminal, escribe "claude" y entra con tu cuenta. Después vuelve a escribir aquí.'});
  });
  hijo.on('close', (codigo) => {
    clearTimeout(reloj);
    if (enCurso === hijo) enCurso = null;
    ocupado = false;
    if (!terminado && !agotado && !detenido && codigo !== 0 && codigo !== null) {
      const pista = /log ?in|auth|credential|api key/i.test(error)
        ? 'Claude Code no tiene la sesión iniciada: abre una terminal, escribe "claude" y entra con tu cuenta.'
        : `Claude Code terminó con un error. ${error.trim().split('\n').slice(-3).join(' ')}`.trim();
      emitir({tipo: 'error', texto: pista});
    }
    emitir({tipo: 'fin'});
    for (const r of oyentes) cerrar(r);
    oyentes.clear();
  });
  // El encargo queda en disco para que el equipo (verificador, control de calidad) lo lea tal cual con ver_encargo.
  try {
    const previo = sesion ? JSON.parse(readFileSync(ENCARGO, 'utf8')) : {mensajes: []};
    writeFileSync(ENCARGO, JSON.stringify({mensajes: [...(previo.mensajes ?? []), {fecha: new Date().toISOString(), texto: mensaje}]}));
  } catch {
    try {
      writeFileSync(ENCARGO, JSON.stringify({mensajes: [{fecha: new Date().toISOString(), texto: mensaje}]}));
    } catch {
      /* sin disco temporal: el equipo no podrá releer el encargo, pero el chat sigue */
    }
  }
  hijo.stdin.on('error', () => undefined); // proceso que no arrancó: escribir en él no debe tumbar el servidor
  // Pieza nueva: el recordatorio del plan va pegado al mensaje (en la prueba de Ormuz, con solo las instrucciones de
  // sistema, Claude empezó a buscar lugares sin escribirlo).
  const nota = rapido ? '\n\n(MODO RÁPIDO: una versión (una corrección solo si hay un defecto visible), sin equipo de agentes y como mucho una hoja de contactos antes de ' +
    'exportar; revisar_proyecto y revisar_video siguen siendo obligatorios.)' : '';
  // «Estilo: <nombre>»: vale con cualquier plantilla (el servidor MCP lo impone además al cargar cada proyecto).
  const est = estiloPedido(mensaje);
  const acab = acabadoPedido(mensaje);
  const notaEstilo = est ? `\n\n(Estilo de mapa pedido: «${est}»${acab ? ` con acabado «${acab}» (configurar_estilo({estilo: "${est}", opciones: {acabado: "${acab}"}}))` : ''}. Úsalo en nuevo_proyecto/configurar_estilo aunque la plantilla diga otro.)` : '';
  const notaIdioma = notaDeIdioma(idioma, !sesion, idiomaVideo);
  hijo.stdin.end(sesion ? `${mensaje}${nota}${notaEstilo}${notaIdioma}` : `${mensaje}\n\n(Antes de montar nada: escribir_plan con el plan en 4–6 líneas.)${nota}${notaEstilo}${notaIdioma}`);
  return true;
};
