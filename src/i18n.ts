// Interfaz bilingüe ES/EN (encargo F, parte 1). El código interno sigue en español: no se renombra nada. La traducción
// se hace sobre lo que se ve: cada texto, «title», «placeholder» y «aria-label» de la página se busca en el diccionario
// (texto exacto, sin espacios de los bordes) o en los patrones (textos con cifras o nombres), y se cambia en su sitio.
// Un MutationObserver traduce también lo que se pinta después (inspector, galería, avisos, menú «⋯ Más»).
// Volver a español restaura el texto original de cada nodo (guardado al traducirlo), sin recargar.
// El idioma se recuerda en este navegador (localStorage, clave «electric-eye:idioma»); sin almacenamiento, español.
// Contenido del proyecto y datos (nombres de escenarios, ciudades, piezas del catálogo, plantillas) NO se traducen aquí:
// eso es la parte 2 del encargo F (docs/ROADMAP.md).

export type Idioma = 'es' | 'en';
const CLAVE = 'electric-eye:idioma';

/** Español → inglés. Solo textos de interfaz (barra, menú «⋯ Más», paneles, inspector, galería, renders, avisos). */
export const DICCIONARIO: Record<string, string> = {
  // Viaje al espacio (src/espacio/, inspector del elemento «espacio»).
  'Espacio': 'Space', 'Viaje al espacio': 'Trip to space',
  'Viaje al espacio desde la vista actual: la cámara sube del mapa al globo y sigue a las órbitas, la Luna o Marte, a escala real y con las posiciones de la fecha. Elige paradas y órbitas en el inspector.':
    'Trip to space from the current view: the camera rises from the map to the globe and on to the orbits, the Moon or Mars, to real scale and with the positions for the date. Choose stops and orbits in the inspector.',
  'Fecha y hora (UTC)': 'Date and time (UTC)',
  'Fija dónde están el Sol, la Luna y Marte y la línea del día y la noche.': 'Sets where the Sun, the Moon and Mars are, and the day–night line.',
  'Paradas de la cámara': 'Camera stops', 'Órbitas': 'Orbits',
  'Mapa (punto de partida)': 'Map (starting point)', 'Globo terrestre': 'Globe', 'Órbitas de la Tierra': 'Earth orbits',
  'Tierra y Luna': 'Earth and Moon', 'Tierra y Marte': 'Earth and Mars',
  'Órbita baja · por debajo de 2000 km': 'Low Earth orbit · below 2,000 km', 'ISS · ~400 km · 51,6°': 'ISS · ~400 km · 51.6°',
  'Geoestacionaria · 35 786 km': 'Geostationary · 35,786 km', 'A la Luna · trayectoria típica · ~5 días': 'To the Moon · typical trajectory · ~5 days',
  'A Marte · Hohmann, trayectoria típica · ~259 días': 'To Mars · Hohmann, typical trajectory · ~259 days',
  'Viaje entre paradas (s)': 'Travel between stops (s)', 'Pausa en cada parada (s)': 'Pause at each stop (s)',
  'Tiempo simulado (min por segundo)': 'Simulated time (min per second)', 'Rótulos': 'Labels',
  'Ajustar la duración al viaje': 'Fit the duration to the trip',
  // Capas animadas (src/anim-capas.ts, inspector de una capa de líneas o puntos).
  'Animación de entrada': 'Entrance animation', 'Sin animación': 'No animation', 'Preset': 'Preset',
  'Empieza (s)': 'Starts (s)', 'Curva': 'Easing', 'Orden': 'Order',
  '0 % = todas las piezas a la vez; 100 % = una tras otra.': '0 % = all pieces at once; 100 % = one after another.',
  'Desde el año': 'From year', 'Hasta el año': 'To year', '0 = los años de los datos.': '0 = the years in the data.',
  'Onda al aparecer': 'Ripple on appearing', 'Encendido (halo al dibujarse)': 'Ignition (glow while drawing)',
  'Color del encendido': 'Ignition colour', 'Cian': 'Cyan', 'Brasa': 'Ember', '▶ Ver la animación': '▶ Preview the animation', 'Quitar animación': 'Remove animation',
  'Los puntos aparecen con un salto y una onda. Se ve igual en la vista previa y en el vídeo.':
    'Points pop in with a bounce and a ripple. The preview looks exactly like the video.',
  'El trazo se dibuja de origen a destino, la red crece y cada línea se enciende al dibujarse. Se ve igual en la vista previa y en el vídeo.':
    'Each stroke draws itself from origin to destination, the network grows and every line glows as it is drawn. The preview looks exactly like the video.',
  'Trazo': 'Stroke', 'Crecimiento por año': 'Growth by year', 'Encendido': 'Ignition', 'Pulso de nodos': 'Node pulse',
  'Por año de apertura': 'By opening year', 'Por largo (ejes primero)': 'By length (trunks first)', 'A lo largo del trazado': 'Along the path',
  'Barrido geográfico': 'Geographic sweep',
  // Grupos y formas de las capas temáticas (src/tematicas.ts).
  Agua: 'Water', Población: 'Population', Economía: 'Economy', Naturaleza: 'Nature', Clima: 'Climate', Conflicto: 'Conflict',
  Infraestructura: 'Infrastructure', Defensa: 'Defence', 'Ferrocarriles 1800–2000': 'Railways 1800–2000', Burbujas: 'Bubbles', Flujos: 'Flows',
  // Barra superior
  'Conexión con el chat de Claude': 'Connection to the Claude chat',
  'Conectado: el chat de Claude puede dirigir este editor': 'Connected: the Claude chat can drive this editor',
  'Sin conexión con el chat de Claude': 'Not connected to the Claude chat',
  'Versión del editor': 'Editor version',
  'Secciones': 'Sections',
  'Escenarios': 'Scenarios',
  'Ciudades': 'Cities',
  'Editor': 'Editor',
  'Renders': 'Renders',
  'Escenarios listos para abrir o renderizar': 'Ready-made scenarios to open or render',
  'Las ciudades del catálogo: plano 2D, 3D o 3D de noche': 'The catalogue cities: 2D map, 3D or 3D at night',
  'Editor del mapa': 'Map editor',
  'Cola de vídeos': 'Video queue',
  'Nuevo': 'New',
  'Abrir': 'Open',
  'Guardar': 'Save',
  'Trabajos': 'Projects',
  'Demo': 'Demo',
  'Proyecto nuevo': 'New project',
  'Abrir proyecto (.json)': 'Open project (.json)',
  'Guardar proyecto (.json)': 'Save project (.json)',
  'Trabajos anteriores, con fecha y hora': 'Previous projects, with date and time',
  'Cargar el proyecto de ejemplo': 'Load the sample project',
  'Orientación': 'Orientation',
  '▭ Horizontal': '▭ Landscape',
  '▯ Reel': '▯ Reel',
  'Horizontal 16:9 (YouTube)': 'Landscape 16:9 (YouTube)',
  'Vertical 9:16 (Reels, TikTok, Shorts)': 'Vertical 9:16 (Reels, TikTok, Shorts)',
  'Formato': 'Format',
  'Formato y resolución del vídeo exportado': 'Format and resolution of the exported video',
  'Objetos': 'Objects',
  'Objetos: despieza cualquier objeto, míralo en rayos X y grábalo': 'Objects: take any object apart, X-ray it and record it',
  '16:9 · Full HD (1080p)': '16:9 · Full HD (1080p)',
  '9:16 · Reel Full HD': '9:16 · Reel Full HD',
  '4:5 · Feed de Instagram': '4:5 · Instagram feed',
  '1:1 · Cuadrado': '1:1 · Square',
  '4:3 · Inserto (TV)': '4:3 · Insert (TV)',
  'Zona segura': 'Safe zone',
  'Márgenes del vídeo vertical que no deben llevar texto (los tapa la interfaz de Reels/TikTok/Shorts). Fuentes y estado de verificación en src/formatos.ts':
    'Margins of the vertical video that must not carry text (the Reels/TikTok/Shorts interface covers them). Sources and verification status in src/formatos.ts',
  'Zona segura: márgenes sin texto que tapan los botones de la red social (vídeo vertical)':
    'Safe zone: text-free margins covered by the social network buttons (vertical video)',
  'Estándar (Electric Eye)': 'Standard (Electric Eye)',
  'Universal (todas las redes)': 'Universal (all networks)',
  'Criterio propio de Electric Eye (overlay.ts), medido sobre capturas de Reels/TikTok; no es una cifra oficial. (no verificada en la página oficial)':
    'Electric Eye\'s own criterion (overlay.ts), measured on Reels/TikTok screenshots; not an official figure. (not verified on the official page)',
  'Meta Ads Guide según guías de terceros (14 % arriba, 35 % abajo, 6 % lados de 1080×1920); la página oficial de Meta Business Help Center (consultada 17-10-2026) confirma la regla de bordes libres pero no da cifras. (no verificada en la página oficial)':
    'Meta Ads Guide according to third-party guides (14 % top, 35 % bottom, 6 % sides of 1080×1920); the official Meta Business Help Center page (checked 17-10-2026) confirms the clear-edges rule but gives no figures. (not verified on the official page)',
  'Máximo de las cifras publicadas por terceros para Meta y TikTok (consultadas 17-10-2026); ninguna es oficial verificada. (no verificada en la página oficial)':
    'Maximum of the figures published by third parties for Meta and TikTok (checked 17-10-2026); none is officially verified. (not verified on the official page)',
  'Fotogramas por segundo': 'Frames per second',
  'Época': 'Era',
  'Hoy': 'Today',
  'Fronteras de otro año (historical-basemaps, GPL-3.0; fronteras aproximadas). Antes de 1900 el mapa pasa al estilo grabado':
    'Borders of another year (historical-basemaps, GPL-3.0; approximate borders). Before 1900 the map switches to the engraving style',
  'Época: fronteras y nombres de ese año en toda la pieza': 'Era: borders and names of that year across the whole piece',
  '💬 Chat': '💬 Chat',
  'Pídele el mapa a Claude por escrito (pestaña Claude del panel derecho)': 'Ask Claude for the map in writing (Claude tab of the right panel)',
  'Cambiar entre tema claro y oscuro': 'Switch between light and dark theme',
  'Capturar PNG': 'Capture PNG',
  'Capturar el fotograma actual a resolución final': 'Capture the current frame at final resolution',
  'Borrador rápido': 'Quick draft',
  'Vídeo rápido para revisar antes del render final: 720p, 30 fps, sin desenfoque de movimiento, profundidad de campo ni supermuestreo':
    'Quick video to review before the final render: 720p, 30 fps, no motion blur, depth of field or supersampling',
  'Exportar vídeo': 'Export video',
  'Renderizar vídeo': 'Render video',
  '⋯ Más': '⋯ More',
  'Más acciones (las que no caben en la barra)': 'More actions (those that do not fit in the bar)',
  'Sin título': 'Untitled',
  // Controles de MapLibre (LOCALE_MAPLIBRE, más abajo), con el texto original de MapLibre en inglés.
  'Mapa': 'Map', 'Arrastra para girar el mapa; clic para volver al norte': 'Drag to rotate map, click to reset north',
  'Mostrar u ocultar la atribución': 'Toggle attribution', 'Comentarios sobre el mapa': 'Map feedback', 'Pantalla completa': 'Enter fullscreen',
  'Salir de pantalla completa': 'Exit fullscreen', 'Activar globo': 'Enable globe', 'Desactivar globo': 'Disable globe',
  'Activar relieve': 'Enable terrain', 'Desactivar relieve': 'Disable terrain', 'Logo de MapLibre': 'MapLibre logo',
  'Buscar mi ubicación': 'Find my location', 'Ubicación no disponible': 'Location not available',
  'Ctrl + rueda para hacer zoom en el mapa': 'Use Ctrl + scroll to zoom the map', '⌘ + rueda para hacer zoom en el mapa': 'Use ⌘ + scroll to zoom the map',
  'Dos dedos para mover el mapa': 'Use two fingers to move the map',
  'Rutas comerciales': 'Trade routes',
  'Datos de las ciudades: © OpenStreetMap contributors · OpenMapTiles · OpenFreeMap (necesitan internet). Población: Natural Earth (aglomeración, ±25 %). Las miniaturas se guardan en este navegador la primera vez que abres cada ciudad.':
    'City data: © OpenStreetMap contributors · OpenMapTiles · OpenFreeMap (internet needed). Population: Natural Earth (urban area, ±25 %). Thumbnails are stored in this browser the first time you open each city.',
  // Textos que encontró la revisión estática (scripts/idioma-estatico.mjs): ayudas del inspector, Trabajos, versión.
  'A escala de calle (zoom 15,5–17, ciudad 3D activa): el vuelo es la aproximación final, el impacto se ajusta al edificio más cercano al destino y deja hollín, fuego y humo persistente.':
    'At street scale (zoom 15.5–17, 3D city on): the flight is the final approach, the impact snaps to the building closest to the target and leaves soot, fire and lingering smoke.',
  'Fases (despegue, maxq, separacion, regreso, orbita, reingreso, amerizaje) y sus segundos: desde el chat o el JSON («fases»). Por defecto, todas: unos 64 s.':
    'Phases (despegue, maxq, separacion, regreso, orbita, reingreso, amerizaje: liftoff, max-Q, separation, boostback, orbit, re-entry, splashdown) and their seconds: from the chat or the JSON («fases»). By default, all of them: about 64 s.',
  'Origen, destino, defensa y apogeo se fijan desde el chat o el JSON del proyecto.': 'Origin, target, defence and apogee are set from the chat or the project JSON.',
  'La cámara baja del mapa a la pieza a través de un velo de nubes y vuelve al terminar. Las texturas PBR (paneles, rugosidad, suciedad) se ven en este primer plano.':
    'The camera drops from the map to the piece through a veil of clouds and comes back at the end. The PBR textures (panels, roughness, dirt) show in this close-up.',
  'Diagrama de flujo a pantalla completa (sin mapa). Ilustraciones: oblea, litografia, grabado, deposicion, implante, corte, encapsulado, prueba, mineral, fabrica, barco, avion, montaje, tienda, cafeto, tostado, taza.':
    'Full-screen flow diagram (no map). Illustrations (their keys): oblea (wafer), litografia (lithography), grabado (etching), deposicion (deposition), implante (implant), corte (dicing), encapsulado (packaging), prueba (test), mineral (ore), fabrica (factory), barco (ship), avion (plane), montaje (assembly), tienda (shop), cafeto (coffee plant), tostado (roasting), taza (cup).',
  'No hay catálogo de capas (public/data/tematicas/catalogo.json).': 'There is no layer catalogue (public/data/tematicas/catalogo.json).',
  'Marca una capa para añadirla desde el tiempo actual (se revela en 2 s). Su fuente y licencia pasan a la línea de fuente del vídeo. Haz clic en la capa en la lista para ajustar color, filtro y estilo.':
    'Tick a layer to add it from the current time (it reveals over 2 s). Its source and licence go to the video\'s source line. Click the layer in the list to adjust colour, filter and style.',
  'Letra: la del estilo': 'Font: the style\'s own', 'Cargando…': 'Loading…', 'Aún no hay trabajos guardados.': 'No saved projects yet.',
  'No pude leer los trabajos (¿está el servidor de Electric Eye en marcha?).': 'I could not read the projects (is the Electric Eye server running?).',
  'desconocido (el servidor de render no responde)': 'unknown (the render server is not responding)',
  'Al abrir desde el icono, Electric Eye se actualiza solo desde GitHub.': 'When opened from the icon, Electric Eye updates itself from GitHub.',
  '(vacía)': '(empty)', 'Cargando mapa': 'Loading map', 'Precargando teselas': 'Preloading tiles', 'Cerrando archivo': 'Closing file', 'fotogramas': 'frames', 'Pasos (texto; …)': 'Steps (text; …)', 'Ritmo (s por paso)': 'Pace (s per step)',
  // Tipos de elemento (NOMBRE_TIPO de src/main.ts y nombres por defecto de src/proyecto.ts).
  'Gráfico': 'Chart', 'Tráfico': 'Traffic', 'Situación': 'Situation', 'Cifra': 'Figure', 'Apagón': 'Blackout',
  'Capa temática': 'Thematic layer', 'Capa': 'Layer', 'Frente con datos': 'Front line with data', 'Rótulo de fecha': 'Date label',
  'Leyenda de bandos': 'Sides legend', 'Plano de detalle': 'Close-up',
  // Planos con nombre (servidor/planos-cine.mjs, PLANOS_CINE).
  'Plano general': 'Wide shot', 'Plano medio': 'Medium shot', 'Cenital': 'Top-down', 'Órbita': 'Orbit', 'Cambio de foco': 'Rack focus',
  // Confirmaciones (confirm): no pasan por el DOM, se traducen con t() al llamarlas (prueba-idioma-total).
  '¿Empezar un proyecto nuevo?': 'Start a new project?',
  '¿Empezar un proyecto nuevo? El actual está guardado en «Trabajos».': 'Start a new project? The current one is saved in «Projects».',
  'No pude guardar el proyecto actual en «Trabajos» (¿está abierta la ventana de Electric Eye?).':
    'I could not save the current project in «Projects» (is the Electric Eye window open?).',
  'Aceptar: lo descargo como archivo .json y empiezo uno nuevo.': 'OK: I download it as a .json file and start a new one.',
  'Cancelar: sigo con este.': 'Cancel: I keep working on this one.',
  '¿Exportar igualmente?': 'Export anyway?',
  // Panel izquierdo
  'Buscar lugar': 'Find a place',
  'País, ciudad, mar…': 'Country, city, sea…',
  'Ciudad': 'City',
  'Plano 2D': '2D map', '3D de noche': '3D at night',
  'Plano 2D o ciudad 3D': '2D map or 3D city',
  'Plano de ciudad: calles, ríos, parques, puentes y nombres de OpenStreetMap con los colores del estilo':
    'City map: OpenStreetMap streets, rivers, parks, bridges and names in the style colours',
  'Ciudad 3D: edificios de OpenStreetMap con su altura y monumentos 3D (a escala de calle, zoom 15)':
    '3D city: OpenStreetMap buildings at their height and 3D landmarks (street scale, zoom 15)',
  'Vuela a una ciudad del catálogo y enciende el plano de ciudad (2D) o la ciudad 3D. En «Buscar lugar» vale también «plano de París» o «Tokio en 3D»':
    'Fly to a catalogue city and turn on the city map (2D) or the 3D city. «Find a place» also accepts «Paris city map» or «Tokyo in 3D»',
  'Ir a una ciudad…': 'Go to a city…',
  'Estilo': 'Style',
  'Ajustes del estilo': 'Style settings',
  'Capa histórica': 'Historical layer',
  'Capas de datos': 'Data layers', 'Capas de datos ↑': 'Data layers ↑',
  'Un clic las pone en el mapa y en la línea de tiempo. O pídelo al chat: «añade los ferrocarriles de 1900».':
    'One click puts them on the map and in the timeline. Or ask the chat: “add the railways in 1900”.',
  'Fronteras y nombres de otra época. Trenes, cables y rutas con año:': 'Borders and names of another era. Railways, cables and routes by year:',
  'Importar estilo…': 'Import style…',
  'Herramientas': 'Tools',
  'Elementos': 'Elements',
  'Aún no hay elementos. Elige una herramienta y haz clic en el mapa.': 'No elements yet. Pick a tool and click on the map.',
  'Aquí aparecerá cada elemento con su barra de tiempo. Añade uno con una herramienta, una capa de datos o el chat.': 'Each element will appear here with its time bar. Add one with a tool, a data layer or the chat.',
  'Atlas 3D (geopolítico)': '3D Atlas (geopolitical)',
  'Documental (papel)': 'Documentary (paper)',
  'Geopolítico (relieve)': 'Geopolitical (relief)',
  'Realista (montañas)': 'Realistic (mountains)',
  'Tierra de noche (luces)': 'Earth at night (lights)',
  'Calles (OSM)': 'Streets (OSM)',
  'Noche': 'Night',
  'Satélite': 'Satellite',
  'Hipsométrico clásico': 'Classic hypsometric',
  'Noche dramática': 'Dramatic night',
  'Tierra real (Blue Marble)': 'Real Earth (Blue Marble)',
  'Coberturas del suelo': 'Land cover',
  'Grabado (papel antiguo)': 'Engraving (old paper)',
  'Videojuego (estrategia)': 'Video game (strategy)',
  'Globo 3D': '3D globe',
  'Terreno 3D': '3D terrain',
  'Ciudad 3D (edificios OSM, desde z13)': '3D city (OSM buildings, from z13)',
  'Ciudad de noche': 'City at night',
  'Sol de la ciudad: media tarde': 'City sun: mid-afternoon',
  'Sol: hora dorada': 'Sun: golden hour',
  'Nombres de países': 'Country names',
  'Solo rótulos de la historia': 'Story labels only',
  'Época: todos los nombres': 'Era: all names',
  'Época: mapa político (estados en color)': 'Era: political map (states in colour)',
  'Desenfoque de movimiento (obturador de 180°, render ×1–15 según el movimiento; ×2,2 de media)': 'Motion blur (180° shutter, render ×1–15 depending on motion; ×2.2 on average)',
  'Piezas en 3D (unidades, fichas, peanas)': '3D pieces (units, tokens, bases)',
  'Piezas 3D destacadas (no a escala)': 'Enlarged 3D pieces (not to scale)',
  'Plano de ciudad (calles OSM al acercarse)': 'City map (OSM streets when zoomed in)',
  'Color: Crema (original)': 'Colour: Cream (original)',
  'Color: Pizarra': 'Colour: Slate',
  'Color: Oliva': 'Colour: Olive',
  'Color: Terracota': 'Colour: Terracotta',
  'Color: Marfil y azul': 'Colour: Ivory and blue',
  'Letra: Clásica (Times)': 'Font: Classic (Times)',
  'Letra: Editorial (Source Serif)': 'Font: Editorial (Source Serif)',
  'Letra: Moderna (Inter)': 'Font: Modern (Inter)',
  'Letra: Tecnología (Space Grotesk)': 'Font: Tech (Space Grotesk)',
  'Grano': 'Grain',
  'Viñeta': 'Vignette',
  'Profundidad': 'Depth of field',
  'Etalonaje': 'Colour grade',
  'Altura 3D': '3D height',
  // Herramientas
  'Navegar': 'Navigate',
  'País': 'Country',
  'Frente': 'Front',
  'Ficha': 'Token',
  'Pieza 3D': '3D piece',
  'Detalle': 'Close-up',
  'Ruta': 'Route',
  'Pin': 'Pin',
  'Texto': 'Text',
  'Zona': 'Zone',
  'Título': 'Title',
  'Personaje': 'Leader',
  'Capas': 'Layers',
  'Arrastra para mover. Clic derecho + arrastrar (o Ctrl + arrastrar) para girar e inclinar. Rueda para zoom.':
    'Drag to move. Right-click + drag (or Ctrl + drag) to rotate and tilt. Wheel to zoom.',
  'Haz clic en un país para resaltarlo desde el tiempo actual.': 'Click a country to highlight it from the current time.',
  'Haz clic en un país: el color avanzará sobre él como un frente (control territorial).':
    'Click a country: the colour will advance over it like a front line (territorial control).',
  'Haz clic para plantar una ficha hexagonal de pie (soldado, avión, barco, retrato…).':
    'Click to place a standing hexagonal token (soldier, plane, ship, portrait…).',
  'Haz clic para poner un modelo 3D (arsenal por país, civil o monumento) y elígelo en el inspector: búscalo por nombre, país o tipo.':
    'Click to place a 3D model (arsenal by country, civilian or landmark) and pick it in the inspector: search by name, country or type.',
  'Haz clic donde está la pieza: la cámara baja del mapa a ella (héroe con nubes y sol, holograma, rayos X o vista IR) y vuelve.':
    'Click where the piece is: the camera dives from the map to it (hero shot with clouds and sun, hologram, X-ray or IR view) and returns.',
  'Haz clic para levantar una columna 3D (cifras, presencia, producción). Inclina la cámara para verla.':
    'Click to raise a 3D column (figures, presence, production). Tilt the camera to see it.',
  'Haz clic para añadir puntos. Doble clic o Intro para terminar. Esc para cancelar.':
    'Click to add points. Double-click or Enter to finish. Esc to cancel.',
  'Haz clic donde quieras el pin. Toma el nombre de la ciudad más cercana.': 'Click where you want the pin. It takes the name of the nearest city.',
  'Haz clic para colocar un texto sobre el mapa (mares, regiones, cifras).': 'Click to place text on the map (seas, regions, figures).',
  'Haz clic para marcar un área circular (radio en km).': 'Click to mark a circular area (radius in km).',
  'Añade un rótulo en pantalla (no se mueve con el mapa).': 'Adds an on-screen caption (does not move with the map).',
  'Busca un líder (1900–hoy): su tarjeta con retrato libre, cargo, años y bandera entra junto a su capital. Con una tarjeta elegida, haz clic en el mapa para anclarla en otro sitio.':
    'Search for a leader (1900–today): their card with a free portrait, office, years and flag appears next to their capital. With a card selected, click the map to anchor it elsewhere.',
  'Catálogo de capas temáticas (ríos, población, comercio, bosques, clima…): marca las que entran en la pieza.':
    'Catalogue of thematic layers (rivers, population, trade, forests, climate…): tick the ones that go into the piece.',
  'Rutas comerciales marítimas con flechas animadas (Paul Benden, CC BY 4.0; trazado de 2012, contexto, no tráfico actual). Clic para ponerlas o quitarlas.':
    'Maritime trade routes with animated arrows (Paul Benden, CC BY 4.0; 2012 layout, context, not current traffic). Click to add or remove them.',
  // Panel derecho
  'Panel derecho': 'Right panel',
  'Inspector': 'Inspector',
  '💬 Claude': '💬 Claude',
  'Proyecto': 'Project',
  'Fuente en pantalla': 'On-screen font',
  'Logo en pantalla (PNG con transparencia)': 'On-screen logo (transparent PNG)',
  'Opacidad': 'Opacity',
  'Quitar logo': 'Remove logo',
  'Datos: Natural Earth · Relieve: Mapzen/Joerd, AWS Terrain Tiles': 'Data: Natural Earth · Relief: Mapzen/Joerd, AWS Terrain Tiles',
  'Datos: Natural Earth · Sentinel-2 cloudless – https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016), CC BY 4.0 · Batimetría: GEBCO_2025 Grid (GEBCO Compilation Group 2025), dominio público · Relieve: Mapzen/Joerd, AWS Terrain Tiles':
    'Data: Natural Earth · Sentinel-2 cloudless – https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016), CC BY 4.0 · Bathymetry: GEBCO_2025 Grid (GEBCO Compilation Group 2025), public domain · Relief: Mapzen/Joerd, AWS Terrain Tiles',
  'Batimetría: GEBCO_2025 Grid (GEBCO Compilation Group 2025), dominio público':
    'Bathymetry: GEBCO_2025 Grid (GEBCO Compilation Group 2025), public domain',
  'Cómo se trabaja': 'How it works',
  '1. Busca un lugar o navega el mapa (arrastrar = mover, clic derecho + arrastrar = girar e inclinar).':
    '1. Find a place or navigate the map (drag = move, right-click + drag = rotate and tilt).',
  '2. Pulsa': '2. Press',
  'para guardar la vista como keyframe. Mueve el cabezal y repite: la cámara viaja entre keyframes.':
    'to save the view as a keyframe. Move the playhead and repeat: the camera travels between keyframes.',
  '3. Añade países, rutas, fichas, zonas, textos y títulos con las herramientas. Cada uno entra en el cabezal y tiene su barra en la línea de tiempo; el cabezal avanza hasta que se ve entero.':
    '3. Add countries, routes, tokens, zones, texts and titles with the tools. Each one enters at the playhead and has its bar on the timeline; the playhead moves forward until it is fully visible.',
  'renderiza fotograma a fotograma, sin saltos, a la resolución elegida.': 'renders frame by frame, without jumps, at the chosen resolution.',
  'Keyframe de cámara': 'Camera keyframe',
  'Personajes': 'Leaders',
  'Capas temáticas': 'Thematic layers',
  'Arsenal por país': 'Arsenal by country', Historia: 'History', Cadenas: 'Supply chains', 'Cosmódromos': 'Spaceports',
  'Infraestructura espacial: puertos, plataformas y cohetes de todas las naciones, y la Guerra Fría': 'Space infrastructure: spaceports, pads and rockets of every nation, plus the Cold War',
  'Cadenas de valor: de las materias primas al cliente, con fuentes': 'Supply chains: from raw materials to customers, with sources',
  'Esquema (sin mapa)': 'Diagram (no map)',
  'Épocas, batallas, personajes, ejércitos de época y arsenales por país': 'Eras, battles, historical figures, period armies and arsenals by country',
  'Colocar arsenal de un país…': 'Place a country\'s arsenal…',
  'Una pieza 3D por categoría, en fila junto a la capital (cada una sale en la lista de elementos). «≈» = pieza parecida (el modelo exacto falta en el catálogo). Fuente: servidor/datos/arsenales.json.':
    'One 3D piece per category, in a row next to the capital (each one appears in the element list). «≈» = similar piece (the exact model is missing from the catalogue). Source: servidor/datos/arsenales.json.',
  'Buscar: F-35, Shahed, Irán, portaaviones, Burj…': 'Search: F-35, Shahed, Iran, aircraft carrier, Burj…',
  // Inspector: campos
  'Alcance (×)': 'Range (×)', 'Altura (km)': 'Height (km)', 'Ancho (0–1)': 'Width (0–1)', 'Ancho de la flecha (km)': 'Arrow width (km)',
  'Animación': 'Animation', 'Aparece (s)': 'Appears (s)', 'Arma (HUD)': 'Weapon (HUD)', 'Año (a. C. en negativo)': 'Year (BC as negative)',
  'Años': 'Years', 'Bajada (s)': 'Descent (s)', 'Bandera (ISO-3)': 'Flag (ISO-3)', 'Bandera (país, ISO-3: IRQ, USA…)': 'Flag (country, ISO-3: IRQ, USA…)',
  'Bando (leyenda)': 'Side (legend)', 'Barras (etiqueta: valor; …)': 'Bars (label: value; …)', 'Batería': 'Battery', 'Borde': 'Border',
  'Borde discontinuo': 'Dashed border', 'Borde fino': 'Thin border', 'Borrar': 'Delete', 'Buscar': 'Search', 'Cargo': 'Office',
  'Cielo': 'Sky', 'Color': 'Colour', 'Color del bando': 'Side colour', 'Combate urbano (daño en los edificios)': 'Urban combat (building damage)',
  'Con Crimea (fronteras reconocidas)': 'With Crimea (recognised borders)',
  'Corte: empieza un plano nuevo (salta aquí sin viajar)': 'Cut: starts a new shot (jumps here without travelling)',
  'Crece en (s)': 'Grows in (s)', 'Cubre (%)': 'Covers (%)', 'Cursiva': 'Italic', 'Curva hacia aquí': 'Curve towards here', 'Cámara': 'Camera',
  'Dentado': 'Serrated', 'Desaparece (s)': 'Disappears (s)', 'Discontinua': 'Dashed', 'Duplicar': 'Duplicate', 'Duración de lectura': 'Reading time',
  'Empezar aquí': 'Start here', 'Espaciado': 'Spacing', 'Etiqueta': 'Label', 'Filete y años': 'Rule and years',
  // Cables submarinos (inspector de las capas de TeleGeography).
  '© TeleGeography — submarinecablemap.com · CC BY-NC-SA 3.0 · Uso no comercial': '© TeleGeography — submarinecablemap.com · CC BY-NC-SA 3.0 · Non-commercial use',
  'Color por': 'Colour by', 'Color de cada cable': 'Each cable’s colour', 'Año de entrada en servicio': 'Year in service', 'Propietario': 'Owner',
  'En servicio hasta (año, 0 = todos)': 'In service by (year, 0 = all)', 'Amarre: países (ISO-3) o regiones': 'Landing: countries (ISO-3) or regions',
  'Resaltar cables (nombres, separados por comas)': 'Highlight cables (names, comma-separated)', 'Cables submarinos': 'Submarine cables',
  'Filtro: caja (O, S, E, N)': 'Filter: box (W, S, E, N)', 'Filtro: países (ISO-3, separados por comas)': 'Filter: countries (ISO-3, comma-separated)',
  'Flecha': 'Arrow', 'Flechas': 'Arrows', 'Fondo': 'Background', 'Forma': 'Shape', 'Fundido (s)': 'Fade (s)', 'Giro (°)': 'Rotation (°)',
  'Grosor': 'Thickness', 'Icono (silueta)': 'Icon (silhouette)', 'Inclinación': 'Tilt', 'Ir a la vista': 'Go to view', 'Latido': 'Heartbeat',
  'Leyenda': 'Legend', 'Líder: nombre (la imagen es su foto)': 'Leader: name (the image is their photo)', 'Línea de frente': 'Front line',
  'Marcador': 'Marker', 'Marco': 'Frame', 'Mayúsculas': 'Upper case', 'Modo': 'Mode', 'Nombre': 'Name', 'Parte': 'Part',
  'País de la pintura (ISO-3)': 'Country of the fill (ISO-3)', 'Pie de foto': 'Caption', 'Posición': 'Position', 'Propulsor': 'Booster',
  'Pulso': 'Pulse', 'Quitar': 'Remove', 'Quitar imagen': 'Remove image', 'Radio (km)': 'Radius (km)', 'Radio (m)': 'Radius (m)',
  'Radio mayor (px)': 'Outer radius (px)', 'Rampa': 'Ramp', 'Rayado': 'Hatched', 'Recorre las fechas en (s)': 'Runs through the dates in (s)',
  'Revelado (s)': 'Reveal (s)', 'Ritmo (s)': 'Pace (s)', 'Rotular las entidades del año': 'Label the entities of the year', 'Rumbo': 'Bearing',
  'Rumbo (°)': 'Bearing (°)', 'Rótulo 3D': '3D label', 'Rótulo con la fecha': 'Date label', 'Rótulo de emblema (fondo blanco: U.S. ARMY…)': 'Emblem label (white background: U.S. ARMY…)',
  'Rótulo encima': 'Label on top', 'Rótulos (las N mayores)': 'Labels (the N largest)', 'Solo las N mayores (0 = todas)': 'Only the N largest (0 = all)',
  'Subtítulo': 'Subtitle', 'Tamaño': 'Size', 'Tamaño de la unidad': 'Unit size', 'Tarda (s)': 'Takes (s)', 'Tarjeta': 'Card', 'Telemetría': 'Telemetry',
  'Terminar aquí': 'End here', 'Texto (vacío = año de la época o fecha del frente)': 'Text (empty = era year or front date)', 'Tiempo (s)': 'Time (s)',
  // Llegada a órbita y acoplamiento (src/main.ts, inspector del lanzamiento).
  'Llegada a órbita': 'Arrival in orbit', 'No (reingreso y amerizaje)': 'No (re-entry and splashdown)',
  'Acoplarse a una estación (concepto)': 'Dock with a station (concept)', 'Acoplarse a otra Starship (concepto)': 'Dock with another Starship (concept)',
  'Carga (rótulo)': 'Cargo (label)', 'Tramo espacial (s)': 'Space segment (s)',
  'Tras el SECO el vídeo pasa al espacio: Tierra curva con atmósfera, estrellas y Sol; inserción, faseo, aproximación, alineación, atraque y acoplados, a escala real y con la marca «Concepto».':
    'After SECO the video cuts to space: curved Earth with atmosphere, stars and Sun; insertion, phasing, approach, alignment, docking and docked, at true scale and marked «Concept».',
  'Tiempo de trazo (s)': 'Draw time (s)', 'Tipo': 'Type', 'Traza e hitos': 'Track and milestones', 'Unidad': 'Unit', 'Usar vista actual': 'Use current view',
  'Vida (0–1, barra del estilo videojuego)': 'Health (0–1, video game style bar)', 'Viento (° desde el norte)': 'Wind (° from north)', 'Vuelo (s)': 'Flight (s)',
  'Vuelo: alejar a mitad de trayecto': 'Flight: zoom out halfway', 'Vuelta (s)': 'Return (s)', 'Zoom': 'Zoom', '…o imagen (retrato, logo)': '…or image (portrait, logo)',
  '…o texto corto': '…or short text', 'Área': 'Area', 'Objetivo (anillos)': 'Target (rings)', 'Radar / alcance': 'Radar / range', 'Ficha de pie': 'Standing token',
  'Unidad 3D (modelo del catálogo)': '3D unit (catalogue model)', 'Dirección del avance (330°)': 'Direction of advance (330°)',
  '↑ Norte': '↑ North', '→ Este': '→ East', '↓ Sur': '↓ South', '← Oeste': '← West',
  'Recta (sigue los puntos)': 'Straight (follows the points)', 'Arco (curva de flecha)': 'Arc (arrow curve)', 'Geodésica (gran círculo)': 'Geodesic (great circle)',
  'Flecha de ataque (3D)': 'Attack arrow (3D)', 'Flecha de maniobra antigua': 'Ancient manoeuvre arrow', 'Unidad que viaja (modelo 3D)': 'Travelling unit (3D model)',
  '— Ninguna —': '— None —', 'Columna': 'Column', 'Columna 3D': '3D column', 'Rótulo': 'Caption', 'Objetivo': 'Target', 'Radar': 'Radar',
  // Línea de tiempo y modales
  'Duración (s)': 'Duration (s)',
  '◆ Keyframe': '◆ Keyframe',
  'Seguir cámara': 'Follow camera',
  'Navega el mapa, pulsa': 'Navigate the map, press',
  'para fijar la cámara. Arrastra los rombos para mover keyframes.': 'to set the camera. Drag the diamonds to move keyframes.',
  '🎥 Cámara': '🎥 Camera',
  'Ir al inicio (Inicio)': 'Go to start (Home)',
  'Reproducir / pausa (Espacio)': 'Play / pause (Space)',
  'Añadir keyframe de cámara con la vista actual (K)': 'Add a camera keyframe with the current view (K)',
  'Cargando el atlas…': 'Loading the atlas…',
  'Exportando': 'Exporting',
  'Cancelar': 'Cancel',
  'Cerrar': 'Close',
  'Trabajos anteriores': 'Previous projects',
  'Cada pieza se guarda sola, con su vídeo, en su carpeta de': 'Each piece saves itself, with its video, in its folder in',
  '(una carpeta por mapa: vídeos «versión 1, 2…» y el proyecto). Pulsa una para abrirla.': '(one folder per map: videos «version 1, 2…» and the project). Click one to open it.',
  // Chat
  'Chat con Claude': 'Chat with Claude',
  'Plantillas': 'Templates',
  'Plantillas de pedido': 'Request templates',
  'Idioma del vídeo': 'Video language', 'Español': 'Spanish', 'Inglés': 'English',
  'Idioma de los textos del vídeo (independiente del idioma de la interfaz)': 'Language of the video texts (independent of the interface language)',
  'Vídeo: ES': 'Video: ES',
  'Vídeo: EN': 'Video: EN',
  'Rellena el chat con un pedido de ejemplo que puedes editar': 'Fills the chat with a sample request you can edit',
  'Nueva': 'New',
  'Empezar una conversación nueva': 'Start a new conversation',
  'Escribe lo que quieres… (Enter envía, Shift+Enter salta línea)': 'Type what you want… (Enter sends, Shift+Enter new line)',
  'Enviar': 'Send',
  'Detener': 'Stop',
  'Deteniendo…': 'Stopping…',
  'Dime qué mapa quieres. Por ejemplo:': 'Tell me what map you want. For example:',
  'Lo verás montarse aquí al lado.': 'You will see it being built right here.',
  '"Reel de 15 s sobre Taiwán: China en naranja, tres flotas rodeando la isla y un objetivo rojo sobre Taipéi. Título: EL BLOQUEO. Expórtalo."':
    '"15-second reel about Taiwan: China in orange, three fleets surrounding the island and a red target over Taipei. Title: THE BLOCKADE. Export it."',
  '🚢 Bloqueo de Taiwán': '🚢 Taiwan blockade',
  '🚢 Bloqueo de Taiwán · 9:16': '🚢 Taiwan blockade · 9:16', '🛰️ Ormuz hiperreal · 16:9': '🛰️ Hyperreal Hormuz · 16:9', '🚀 Necoclí → ISS': '🚀 Necoclí → ISS',
  '⚔️ Frente en Ucrania': '⚔️ Front line in Ukraine',
  '🛢️ Estrecho de Ormuz': '🛢️ Strait of Hormuz',
  '🎬 Reel de 90 s': '🎬 90-second reel',
  'Conversación nueva. ¿Qué mapa hacemos?': 'New conversation. What map shall we make?',
  // Galería, ciudades y renders
  'Piezas listas, con sus fuentes. Ábrelas para ajustarlas o renderízalas tal cual.': 'Ready-made pieces, with their sources. Open them to adjust or render them as they are.',
  'Servidor de render sin conexión': 'Render server offline',
  'Servidor de render listo': 'Render server ready',
  'Renderizar': 'Render',
  'Renderizar todos': 'Render all',
  'Renderizar todos los escenarios': 'Render all scenarios',
  'Fuentes': 'Sources',
  'Abrir ▾': 'Open ▾',
  '▭ Horizontal 16:9': '▭ Landscape 16:9',
  '▯ Vertical 9:16': '▯ Vertical 9:16',
  'Formatos': 'Formats',
  'Horizontal 1920×1080': 'Landscape 1920×1080',
  'Horizontal': 'Landscape',
  'Vertical': 'Vertical',
  'Encarga todos los escenarios en los formatos elegidos; antes te digo cuánto tardará': 'Orders every scenario in the chosen formats; I tell you how long it will take first',
  'Abrir en el editor': 'Open in the editor',
  'Versión vertical 9:16': 'Vertical version 9:16',
  'Fuentes y datos por verificar': 'Sources and data to verify',
  'Por verificar antes de publicar': 'To verify before publishing',
  'Abrir en el editor para ajustarlo': 'Open in the editor to adjust it',
  'Hacer el vídeo tal cual (antes te digo cuánto tardará)': 'Make the video as it is (I tell you how long it will take first)',
  'El servidor de render no responde.': 'The render server is not responding.',
  'El servidor de render no responde. Abre Electric Eye con «Iniciar Electric Eye» y vuelve a intentarlo.': 'The render server is not responding. Start Electric Eye with «Iniciar Electric Eye» and try again.',
  'El servidor no responde.': 'The server is not responding.',
  'El servidor no responde: no puedo abrir la carpeta.': 'The server is not responding: I cannot open the folder.',
  'Abrir carpeta de salidas': 'Open output folder',
  'Guardando en:': 'Saving to:',
  'D no disponible: guardando en': 'D not available: saving to',
  'Abrir carpeta': 'Open folder',
  'Carpeta de salidas: sin conexión con el servidor': 'Output folder: no connection to the server',
  'No pude abrir la carpeta de salidas.': 'I could not open the output folder.',
  'Sin conexión con el servidor de render': 'No connection to the render server',
  'Abre Electric Eye con «Iniciar Electric Eye» (deja abierta la ventana negra) y vuelve a esta pestaña. Los vídeos se guardan en la carpeta de salidas.':
    'Start Electric Eye with «Iniciar Electric Eye» (leave the black window open) and come back to this tab. Videos are saved in the output folder.',
  'D:\\Electric Eye (Carpeta Madre)\\Salidas, o la que se haya elegido': 'D:\\Electric Eye (Carpeta Madre)\\Salidas, or the one chosen',
  'Elige un escenario y pulsa Renderizar, o usa «Exportar vídeo» en el editor.': 'Pick a scenario and press Render, or use «Export video» in the editor.',
  'No hay vídeos en la cola': 'No videos in the queue',
  'Ver escenarios': 'See scenarios',
  'En cola': 'Queued', 'Preparando': 'Preparing', 'Renderizando': 'Rendering', 'Guardando': 'Saving', 'Listo': 'Done', 'Error': 'Error',
  'Cancelado': 'Cancelled', 'Rechazado': 'Rejected', 'Reintentando (corte de red)': 'Retrying (network drop)', 'Cancelar este vídeo': 'Cancel this video',
  'Encargando…': 'Ordering…', 'Tiempo estimado': 'Estimated time', 'Se guarda en': 'Saved in', 'Vídeo': 'Video', 'Vídeos': 'Videos', 'Metraje': 'Footage',
  'Salidas\\Escenarios\\ (una carpeta por escenario)': 'Salidas\\Escenarios\\ (one folder per scenario)',
  'Se hacen de uno en uno, en segundo plano: puedes seguir trabajando o cerrar la pestaña. El avance está en la pestaña Renders.':
    'They are made one at a time, in the background: you can keep working or close the tab. Progress is in the Renders tab.',
  'Se hacen de uno en uno, en segundo plano: puedes seguir trabajando o cerrar la pestaña.': 'They are made one at a time, in the background: you can keep working or close the tab.',
  'No encuentro los escenarios.': 'I cannot find the scenarios.',
  'Buscar ciudad': 'Search city', 'Buscar ciudad, país o monumento…': 'Search city, country or landmark…', 'Continente': 'Continent', 'Todas': 'All',
  'Cargando ciudades…': 'Loading cities…', 'Ninguna ciudad con ese filtro.': 'No city matches that filter.', 'No pude cargar el catálogo de ciudades.': 'I could not load the city catalogue.',
  'Población sin dato': 'Population unknown', 'Europa': 'Europe', 'Asia': 'Asia', 'África': 'Africa', 'Oceanía': 'Oceania', 'Oriente Medio': 'Middle East',
  'América Latina': 'Latin America', 'América del Norte': 'North America',
  'Ciudad 3D de noche: ventanas encendidas y alumbrado': '3D city at night: lit windows and street lights',
  'Edificios con su altura y monumentos 3D, a escala de calle': 'Buildings at their height and 3D landmarks, at street scale',
  'Plano de calles, ríos, parques y puentes de OpenStreetMap': 'OpenStreetMap map of streets, rivers, parks and bridges',
  'Capitales y grandes ciudades con su plano real de OpenStreetMap. Ábrelas en plano 2D o en 3D, de día o de noche; las marcadas «solo plano» tendrán 3D propio en una segunda fase.':
    'Capitals and large cities with their real OpenStreetMap map. Open them as a 2D map or in 3D, by day or by night; those marked “2D map only” will get their own 3D in a second phase.',
  'Solo plano': '2D map only',
  'Solo plano 2D por ahora (menos de 1 millón de hab. y no capital nacional): su 3D propio llega en la segunda fase': '2D map only for now (under 1 million people and not a national capital): its own 3D comes in the second phase',
  'Población: Natural Earth (aglomeración, ±25 %). Las miniaturas se guardan en este navegador la primera vez que abres cada ciudad.':
    'Population: Natural Earth (urban area, ±25 %). Thumbnails are saved in this browser the first time you open each city.',
  // Inspector (parte 2): opciones de desplegables, etiquetas y avisos que faltaban
  'Nada con ese nombre': 'Nothing with that name',
  'La de la capa': "The layer's own", 'Ámbar': 'Amber', 'Arena': 'Sand', 'Azul': 'Blue',
  'Militar': 'Military',
  'Civil': 'Civil',
  'Monumentos': 'Monuments',
  'Resultados': 'Results',
  '«≈» = pieza parecida (el modelo exacto falta en el catálogo). Fuente: servidor/datos/arsenales.json.': '«≈» = similar piece (the exact model is missing from the catalogue). Source: servidor/datos/arsenales.json.',
  'Modelo 3D': '3D model',
  'Ficha hexagonal': 'Hexagonal token',
  'Peana': 'Plinth',
  'Del color': 'Same colour',
  'Blanco': 'White',
  'Suave': 'Smooth',
  'Crucero (ritmo fijo)': 'Cruise (steady pace)',
  'Lineal': 'Linear',
  'Acelera': 'Speeds up',
  'Frena': 'Slows down',
  'Libre (centro de la toma)': 'Free (centre of the shot)',
  'Sigue a Starship': 'Follows Starship',
  'Sigue a Super Heavy': 'Follows Super Heavy',
  'Línea': 'Line',
  'Ninguna': 'None',
  'Punto': 'Dot',
  'Capital': 'Capital',
  'Papel': 'Paper',
  'Halo': 'Halo',
  'Hexágono': 'Hexagon',
  'Cilindro': 'Cylinder',
  'Prisma': 'Prism',
  'Misil balístico': 'Ballistic missile',
  'Misil de crucero': 'Cruise missile',
  'Interceptado': 'Intercepted',
  'Sólo impacto': 'Impact only',
  'Misión de Starship': 'Starship mission',
  'Cúpula de Hierro': 'Iron Dome',
  'Proyectil (modelo 3D)': 'Projectile (3D model)',
  'Cohete genérico': 'Generic rocket',
  'Patriot PAC-3': 'Patriot PAC-3',
  'el impacto se ajusta al edificio más cercano al destino y deja hollín, fuego y humo persistente.': 'the impact snaps to the building closest to the target and leaves soot, fire and lingering smoke.',
  'Captura en la torre': 'Tower catch',
  'Amerizaje y explosión': 'Splashdown and explosion',
  'segundos: desde el chat o el JSON («fases»). Por defecto, todas: unos 64 s.': 'seconds: from the chat or the JSON («fases»). By default, all of them: about 64 s.',
  'Héroe (cielo, nubes y sol)': 'Hero (sky, clouds and sun)',
  'Holograma de una parte': 'Hologram of a part',
  'Rayos X (interior)': 'X-ray (interior)',
  'Pod de puntería IR': 'IR targeting pod',
  'Pieza': 'Piece',
  'Mar de nubes': 'Sea of clouds',
  'Atardecer': 'Sunset',
  'Despejado': 'Clear',
  'Las texturas PBR (paneles, rugosidad, suciedad) se ven en este primer plano.': 'PBR textures (panels, roughness, dirt) show in this close-up.',
  'Televisor (CRT)': 'TV set (CRT)',
  'Limpio': 'Clean',
  'Izquierda': 'Left',
  'Derecha': 'Right',
  'Centro': 'Centre',
  'Arriba': 'Top',
  'Abajo': 'Bottom',
  'Dos épocas seguidas se funden en el tiempo de «Fundido».': 'Two consecutive eras blend over the «Fade» time.',
  'Arriba a la izquierda': 'Top left',
  'Arriba a la derecha': 'Top right',
  'Abajo a la izquierda': 'Bottom left',
  'Abajo a la derecha': 'Bottom right',
  'Hacia el centro': 'Towards the centre',
  'A la derecha': 'To the right',
  'A la izquierda': 'To the left',
  'Sin retrato con licencia libre: silueta neutra (nunca una foto sin licencia ni generada).': 'No freely licensed portrait: neutral silhouette (never an unlicensed or generated photo).',
  'Sin ancla: va abajo a la izquierda. Con la herramienta Personaje, haz clic en el mapa para anclarla.': 'No anchor: it goes bottom left. With the Leader tool, click on the map to anchor it.',
  'Mostrar': 'Show',
  'Ocultar': 'Hide',
  'Busca por nombre; añade un año («Churchill 1942») para el mandato de entonces.': 'Search by name; add a year («Churchill 1942») for the term at that time.',
  'Churchill, Roosevelt, Mao, Lula…': 'Churchill, Roosevelt, Mao, Lula…',
  'Sin retrato libre: silueta': 'No free portrait: silhouette',
  'Nombre en inglés': 'Name in English',
  'Nadie con ese nombre en el catálogo.': 'Nobody by that name in the catalogue.',
  'Jefes de Estado y de Gobierno de los países principales desde 1900 (Wikidata). Retratos solo de Wikimedia Commons con licencia libre (dominio público, CC0, CC BY, CC BY-SA); sin ella, silueta. Busca por nombre; añade un año («Churchill 1942») para el mandato de entonces.':
    'Heads of state and government of the main countries since 1900 (Wikidata). Portraits only from Wikimedia Commons with a free licence (public domain, CC0, CC BY, CC BY-SA); without one, a silhouette. Search by name; add a year («Churchill 1942») for the term at that time.',
  'Su fuente y licencia pasan a la línea de fuente del vídeo. Haz clic en la capa en la lista para ajustar color, filtro y estilo.': 'Its source and licence go to the video\'s source line. Click the layer in the list to adjust colour, filter and style.',
  'Pintar como': 'Draw as',
  'Guiones que avanzan': 'Moving dashes',
  'Fluir (guiones que avanzan)': 'Flow (moving dashes)',
  'Guiones': 'Dashes',
  'Partículas': 'Particles',
  'Verde': 'Green',
  'Granate': 'Maroon',
  'Térmica': 'Thermal',
  'Lluvia': 'Rain',
  'Relieve': 'Relief',
  'Colorear países': 'Colour countries',
  'Ríos': 'Rivers',
  'Mares': 'Seas',
  'Provincias': 'Provinces',
  'Con una tarjeta elegida, haz clic en el mapa para anclarla en otro sitio.': 'With a card selected, click on the map to anchor it somewhere else.',
  'Líneas': 'Lines',
  'Áreas': 'Areas',
  'Mapa de calor': 'Heat map',
  'Filtro: categorías (categoria)': 'Filter: categories (categoria)',
  'Valor mínimo (importancia)': 'Minimum value (importance)',
  'Muestra el color de cada bando: pon «bando» en los países, territorios y frentes.': 'Shows the colour of each side: set «bando» on countries, territories and fronts.',
  'Buque de guerra genérico (destructor)': 'Generic warship (destroyer)',
  'Cuadricóptero (dron pequeño)': 'Quadcopter (small drone)',
  'Misil de crucero genérico (tipo Tomahawk)': 'Generic cruise missile (Tomahawk type)',
  // Avisos
  'Ahí no hay ningún país.': 'There is no country there.',
  'Cancelando la exportación…': 'Cancelling the export…',
  'Capturando…': 'Capturing…',
  'El borrador rápido necesita el servidor local (Iniciar Electric Eye). Usa «Exportar vídeo».': 'The quick draft needs the local server (Iniciar Electric Eye). Use «Export video».',
  'Elige primero un personaje en el panel (busca por nombre).': 'First pick a leader in the panel (search by name).',
  'Ese archivo no es un estilo válido (necesita "nombre" y "base").': 'That file is not a valid style (it needs "nombre" and "base").',
  'Ese archivo no es un proyecto válido.': 'That file is not a valid project.',
  'No pude abrir ese trabajo.': 'I could not open that project.',
  'No pude cargar el índice de lugares. Vuelve a intentarlo en un momento.': 'I could not load the place index. Try again in a moment.',
  'Una ruta necesita al menos dos puntos.': 'A route needs at least two points.',
  // Pestaña Historia (src/historia.ts). Los datos (batallas, cargos, piezas, países) los pinta historia.ts en cada idioma.
  'Fronteras de cualquier época, batallas listas para abrir, líderes y arsenales por país. Los ejércitos de época se piden al chat, en formación.':
    'Borders of any era, battles ready to open, leaders and arsenals by country. Period armies are requested from the chat, in formation.',
  'Secciones de Historia': 'History sections',
  'Épocas': 'Eras', 'Batallas': 'Battles',
  'Año': 'Year', 'Año (negativo = antes de Cristo; no hay año 0)': 'Year (negative = BC; there is no year 0)',
  'Año (negativo = a. C.)': 'Year (negative = BC)',
  'Usar en el proyecto': 'Use in the project',
  'Pone esta época en toda la pieza (como el desplegable «Época» de la barra) y abre el editor':
    'Sets this era for the whole piece (like the «Era» menu in the top bar) and opens the editor',
  'Vista previa de las fronteras: rueda o +/− para acercar, arrastrar para desplazar':
    'Border preview: wheel or +/− to zoom, drag to pan',
  'Acercar': 'Zoom in', 'Alejar': 'Zoom out', 'Encuadrar la región con las entidades de ese año': 'Frame the region with that year\'s entities',
  'Mundo entero': 'Whole world', 'Cargando fronteras…': 'Loading borders…',
  'No se pudieron cargar las fronteras de ese año.': 'The borders of that year could not be loaded.',
  'Plantilla «Batalla histórica»: mapa de época, despliegue con piezas de época, maniobra y desenlace con las cifras de las fuentes. Ábrela y edítala.':
    '«Historical battle» template: period map, deployment with period pieces, manoeuvre and outcome with the figures from the sources. Open it and edit it.',
  'Horizontal (YouTube)': 'Landscape (YouTube)',
  'Jefes de Estado y de Gobierno desde 1900 (Wikidata). Retratos solo con licencia libre de Wikimedia Commons; sin ella, silueta. Añade un año («Churchill 1942») para el cargo de entonces.':
    'Heads of state and government since 1900 (Wikidata). Portraits only with a free licence from Wikimedia Commons; without one, a silhouette. Add a year («Churchill 1942») for the office held then.',
  'Churchill, De Gaulle, Mao, Perón…': 'Churchill, de Gaulle, Mao, Nehru…',
  'Buscar personaje': 'Search leader', 'Catálogo no disponible': 'Catalogue not available',
  'Añadir al proyecto': 'Add to project', 'Añadir': 'Add', '✓ Añadido': '✓ Added', '✓ Colocado': '✓ Placed',
  'Añade su tarjeta en el cabezal del editor, anclada a la capital de su país':
    'Adds their card at the editor\'s playhead, anchored to their country\'s capital',
  'Buscar batalla o bando…': 'Search battle or side…', 'Buscar batalla': 'Search battle',
  'Ninguna batalla con ese filtro.': 'No battle matches that filter.', 'Cargando batallas…': 'Loading battles…',
  'Pedir otra batalla al chat': 'Ask the chat for another battle',
  'Escribe el pedido en el chat de Claude: monta la batalla con batalla_historica':
    'Writes the request in the Claude chat: it builds the battle with batalla_historica',
  '¿Otra batalla? El chat la monta con la misma plantilla y cifras de fuentes.': 'Another battle? The chat builds it with the same template and sourced figures.',
  'Sin proyecto revisado todavía: pídesela al chat': 'No reviewed project yet: ask the chat for it',
  'Antigüedad': 'Antiquity', 'Edad Media': 'Middle Ages', 'Edad Moderna': 'Early Modern period',
  'Una pieza 3D por categoría (caza, carro, buque, misil, defensa y, si los tiene, helicóptero, submarino, dron y bombardero), en fila junto a la capital y con la pintura del país. «≈» = pieza parecida.':
    'One 3D piece per category (fighter, tank, warship, missile, air defence and, if it has them, helicopter, submarine, drone and bomber), in a row next to the capital and in the country\'s paint. «≈» = similar piece.',
  'Colocar arsenal': 'Place arsenal',
  'Fronteras: historical-basemaps (GPL-3.0) y Natural Earth (dominio público). Personajes: Wikidata y Wikimedia Commons. Arsenales: servidor/datos/arsenales.json. Batallas: public/batallas/batallas.json (fuente de cada cifra en la batalla).':
    'Borders: historical-basemaps (GPL-3.0) and Natural Earth (public domain). Leaders: Wikidata and Wikimedia Commons. Arsenals: servidor/datos/arsenales.json. Battles: public/batallas/batallas.json (source of each figure in the battle).',
  // Historia → Épocas (src/historia.ts).
  'Elige un año y mira cómo eran las fronteras del mundo. El botón «Usar estas fronteras…» pone esas fronteras en el mapa de tu proyecto: los países se pintan y se rotulan como en ese año, y se abre el editor.':
    'Pick a year and see what the world\'s borders looked like. The «Use these borders…» button puts those borders on your project map: countries are painted and labelled as in that year, and the editor opens.',
  'Usar estas fronteras en el mapa del proyecto': 'Use these borders in the project map',
  'Pone las fronteras de este año en toda la pieza (lo mismo que el desplegable «Época» de la barra) y abre el editor para que veas el resultado':
    'Puts this year\'s borders across the whole piece (the same as the «Era» drop-down in the bar) and opens the editor so you can see the result',
  'Estado o territorio de ese año': 'State or territory in that year',
  'Ocupado o disputado': 'Occupied or disputed',
  'Vista previa: tu proyecto no cambia hasta que pulses el botón.': 'Preview: your project does not change until you press the button.',
};

/**
 * Textos de los controles de MapLibre (zoom, brújula, «Map» del lienzo): por defecto vienen en inglés; el mapa del
 * editor se crea con estos en español y el diccionario los pasa al inglés como cualquier otro «title»/«aria-label».
 */
export const LOCALE_MAPLIBRE: Record<string, string> = {
  'Map.Title': 'Mapa', 'NavigationControl.ZoomIn': 'Acercar', 'NavigationControl.ZoomOut': 'Alejar',
  'NavigationControl.ResetBearing': 'Arrastra para girar el mapa; clic para volver al norte',
  'AttributionControl.ToggleAttribution': 'Mostrar u ocultar la atribución', 'AttributionControl.MapFeedback': 'Comentarios sobre el mapa',
  'FullscreenControl.Enter': 'Pantalla completa', 'FullscreenControl.Exit': 'Salir de pantalla completa',
  'GlobeControl.Enable': 'Activar globo', 'GlobeControl.Disable': 'Desactivar globo',
  'TerrainControl.Enable': 'Activar relieve', 'TerrainControl.Disable': 'Desactivar relieve',
  'Marker.Title': 'Marcador', 'Popup.Close': 'Cerrar', 'LogoControl.Title': 'Logo de MapLibre',
  'GeolocateControl.FindMyLocation': 'Buscar mi ubicación', 'GeolocateControl.LocationNotAvailable': 'Ubicación no disponible',
  'CooperativeGesturesHandler.WindowsHelpText': 'Ctrl + rueda para hacer zoom en el mapa',
  'CooperativeGesturesHandler.MacHelpText': '⌘ + rueda para hacer zoom en el mapa',
  'CooperativeGesturesHandler.MobileHelpText': 'Dos dedos para mover el mapa',
};

/** «500 a. C.» → «500 BC», «100 d. C.» → «AD 100» (años dentro de textos con patrón). */
const anioEn = (a: string) => a.replace(/(\d+) a\. C\./g, '$1 BC').replace(/(\d+) d\. C\./g, 'AD $1');

/** Textos con cifras o nombres: [patrón en español, cómo se dice en inglés]. */
const PATRONES: [RegExp, (...m: string[]) => string][] = [
  // Inspector del viaje al espacio (src/main.ts, caso 'espacio').
  [/^El viaje completo dura ([\d,]+) s\. Tamaños y distancias a escala real; las transferencias son trayectorias típicas\. Fuentes en docs\/ESPACIO\.md\.$/,
    (_, d) => `The full trip lasts ${d.replace(',', '.')} s. Sizes and distances to real scale; the transfers are typical trajectories. Sources in docs/ESPACIO.md.`],
  // Avisos con datos (revisión estática, scripts/idioma-estatico.mjs).
  [/^No se pudo descargar el retrato de (.+?) \((.*)\): va con silueta\.$/, (_, n, e) => `Could not download the portrait of ${n} (${e}): it uses a silhouette.`],
  [/^(.+) no tiene retrato con licencia libre en Wikimedia Commons: va con silueta neutra\.$/, (_, n) => `${n} has no freely licensed portrait on Wikimedia Commons: it uses a neutral silhouette.`],
  [/^Llevar a su sitio real \((.*)\)$/, (_, c) => `Move to its real location (${c})`],
  // Plano con nombre aplicado: «Órbita de 2.0 a 6.0 s · notas» (notas de servidor/planos-cine.mjs, generarPlanoCine).
  [/^(.+?) de ([\d.]+) a ([\d.]+) s((?: · .*)?)$/, (_, n, a, b, notas) => `${traducirAlIngles(n)} from ${a} to ${b} s${notas ? ` · ${traducirAlIngles(notas.slice(3))}` : ''}`],
  [/^(\w+) en ([\d.]+) s: ([\d.]+) s de plano; en el reel van de 2,5 a 4 s \(§7\.6\)\. Pártelo o acórtalo\.(.*)$/,
    (_, t, a, d, resto) => `${t} at ${a} s: ${d} s shot; in a reel they last 2.5 to 4 s (§7.6). Split or shorten it.${resto ? ` ${traducirAlIngles(resto.trim())}` : ''}`],
  [/^(\w+) en ([\d.]+) s: inclinación (\d+)° → (\d+)° \(en el reel, como mucho 55°: §7\.9\)\.(.*)$/,
    (_, t, a, i, m, resto) => `${t} at ${a} s: tilt ${i}° → ${m}° (in a reel, 55° at most: §7.9).${resto ? ` ${traducirAlIngles(resto.trim())}` : ''}`],
  [/^(\w+) en ([\d.]+) s: ([\d.,]+) niveles en ([\d.]+) s pasan de 1,5× por segundo \(§7\.3\); lo dejo en ([\d.,]+)\.(.*)$/,
    (_, t, a, n, d, m, resto) => `${t} at ${a} s: ${n} levels in ${d} s exceed 1.5× per second (§7.3); I set it to ${m}.${resto ? ` ${traducirAlIngles(resto.trim())}` : ''}`],
  [/^(\w+) en ([\d.]+) s: paneo de ([\d.]+) px\/s → ([\d.,]+) \(pico ≤ 270 px\/s, §7\.4\)\.(.*)$/,
    (_, t, a, v, m, resto) => `${t} at ${a} s: pan of ${v} px/s → ${m} (peak ≤ 270 px/s, §7.4).${resto ? ` ${traducirAlIngles(resto.trim())}` : ''}`],
  [/^(\w+) en ([\d.]+) s: giro de ([\d.]+)°\/s → ([\d.,]+) \(pico ≤ ([\d.]+)°\/s\)\.(.*)$/,
    (_, t, a, v, m, p, resto) => `${t} at ${a} s: turn of ${v}°/s → ${m} (peak ≤ ${p}°/s).${resto ? ` ${traducirAlIngles(resto.trim())}` : ''}`],
  [/^Vídeo guardado: (.+)$/, (_, r) => `Video saved: ${r}`],
  [/^(.+) en este ordenador$/, (_, d) => `${d} on this computer`],
  [/^(\d+) vídeos? encargados?\. Puedes seguir el avance en Renders\.$/, (_, n) => `${n} video${n === '1' ? '' : 's'} ordered. You can follow the progress in Renders.`],
  [/^(\d+) vídeos? no entr(?:ó|aron) en la cola: (.*)$/, (_, n, e) => `${n} video${n === '1' ? '' : 's'} did not get into the queue: ${e}`],
  [/^(.+): entra en (.+) y se ve entero en (.+); el cabezal está ahí\.$/, (_, c, a, b) => `${c}: comes in at ${a} and is fully visible at ${b}; the playhead is there.`],
  [/^Formato (\d+×\d+) · cámara reencuadrada: (\d+) planos? con su foco en cuadro(?:, inclinación ([+-]?\d+)°)?$/,
    (_, f, n, i) => `Format ${f} · camera reframed: ${n} shot${n === '1' ? '' : 's'} with their focus in frame${i ? `, tilt ${i}°` : ''}`],
  [/^Vídeo listo \((\w+), ([\d.]+) MB, (\d+) s\)$/, (_, c, m, t) => `Video ready (${c}, ${m} MB, ${t} s)`],
  [/^Línea de fuente del vídeo: (.*)$/, (_, f) => `Video source line: ${f === '(vacía)' ? '(empty)' : f}`],
  [/^Claude está exportando (\d+×\d+) · (\d+) fps$/, (_, f, n) => `Claude is exporting ${f} · ${n} fps`],
  [/^v (.+) · ⚠️ hay versión nueva \((.+)\): cierra la ventana negra y abre el icono$/, (_, a, b) => `v ${a} · ⚠️ new version available (${b}): close the black window and open the icon`],
  [/^Escalonado \((\d+) %\)$/, (_, n) => `Stagger (${n} %)`],
  [/^(⚠ )?Lectura \((.+?), (\d+) palabras?\): mínimo ([\d,]+) s(?:, máximo ([\d,]+) s)?, más ([\d,]+) s de fundidos\. (?:Ahora: ([\d,]+) s\.|El texto (.*)\.)$/,
    (_, av, tipo, n, min, max, fun, ahora, mal) => {
      const num = (x: string) => x.replace(',', '.');
      const TIPOS: Record<string, string> = {'título': 'title', 'fecha': 'date', 'rótulo': 'label', 'cartela': 'caption card', 'subtítulo': 'subtitle',
        'aviso': 'notice', 'leyenda': 'legend', 'cierre': 'closing line', 'tarjeta de personaje': 'leader card'};
      const tp = TIPOS[tipo] ?? tipo;
      let fin = ahora ? `Now: ${num(ahora)} s.` : '';
      if (mal) {
        let m2 = mal.match(/^dura menos de lo que tarda en leerse \(([\d,]+) s de ([\d,]+) s\)$/);
        if (m2) fin = `The text lasts less than it takes to read (${num(m2[1])} s of ${num(m2[2])} s).`;
        else if ((m2 = mal.match(/^es largo para un .+: no se lee en ([\d,]+) s; recórtalo o divídelo$/))) fin = `The text is long for a ${tp}: it cannot be read in ${num(m2[1])} s; shorten or split it.`;
        else if ((m2 = mal.match(/^sobra: ([\d,]+) s de lectura y el máximo es ([\d,]+) s$/))) fin = `The text is too long on screen: ${num(m2[1])} s of reading and the maximum is ${num(m2[2])} s.`;
        else fin = `The text ${mal}.`;
      }
      return `${av ?? ''}Reading (${tp}, ${n} word${n === '1' ? '' : 's'}): minimum ${num(min)} s${max ? `, maximum ${num(max)} s` : ''}, plus ${num(fun)} s of fades. ${fin}`;
    }],
  [/^Dirección del barrido \((-?\d+)°\)$/, (_, g) => `Sweep direction (${g}°)`],
  [/^Filtro: categorías(?: \((.+)\))?$/, (_, c) => `Filter: categories${c ? ` (${c})` : ''}`],
  [/^Valor mínimo(?: \((.+)\))?$/, (_, c) => `Minimum value${c ? ` (${c === 'importancia' ? 'importance' : c})` : ''}`],
  [/^(.+?) · ([\d.]+(?: × [\d.]+)* m)(?: · origen (\w+))?(?: · usan: ([^·]+?))?( · pintura del país| · color del bando)?((?: · .*)?)$/,
    (_, n, m, o, u, pint, resto) => `${traducirAlIngles(n)} · ${m}${o ? ` · origin ${o}` : ''}${u ? ` · used by: ${u}` : ''}${pint ? (pint.includes('país') ? ' · country paint' : ' · side colour') : ''}${resto ?? ''}`],
  [/^Dirección del avance \((-?\d+)°\)$/, (_, g) => `Direction of advance (${g}°)`],
  [/^Pieza genérica «(.+)»\.$/, (_, x) => `Generic piece «${x}».`],
  [/^⚠ «(.+)» no es ninguna pieza del catálogo 3D: se ve la figura plana\.$/, (_, x) => `⚠ «${x}» is not a piece of the 3D catalogue: the flat figure is shown.`],
  [/^País de la pintura \(ISO-3; usan: (.+)\)$/, (_, u) => `Country of the paint (ISO-3; used by: ${u})`],
  // Historia → Épocas.
  [/^Usar estas fronteras de (.+) en el mapa del proyecto$/, (_, a) => `Use these ${anioEn(a)} borders in the project map`],
  [/^Fronteras de (.+) aplicadas al mapa del proyecto$/, (_, a) => `${anioEn(a)} borders applied to the project map`],
  [/^(.+) → fronteras de (.+)$/, (_, a, b) => `${anioEn(a)} → borders of ${anioEn(b)}`],
  [/^(.+): (\d+) entidades con nombre\. Fronteras aproximadas\.$/, (_, a, n) => `${anioEn(a)}: ${n} named entities. Approximate borders.`],
  [/^De (.+) a (\d+)\. Hasta 1994: historical-basemaps \(GPL-3\.0\); de 2000 a 2026: Natural Earth \(dominio público\) con los cambios de cada año\. Entre dos instantáneas se usa la más cercana\. Lo ocupado o disputado \(Crimea, territorios ocupados de Ucrania, Kosovo\) va rayado, no como parte de otro país\.$/,
    (_, a, b) => `From ${anioEn(a)} to ${b}. Up to 1994: historical-basemaps (GPL-3.0); 2000 to 2026: Natural Earth (public domain) with each year's changes. Between two snapshots the closest one is used. Occupied or disputed land (Crimea, occupied territories of Ukraine, Kosovo) is hatched, not shown as part of another country.`],
  [/^Entidad: (.+) · fronteras de (.+)$/, (_, x, a) => `Entity: ${x} · borders of ${anioEn(a)}`],
  [/^Fronteras de (.+?) \(hay de (.+?) a (.+?); la más cercana\)\. ?(.*)$/,
    (_, a, b, c, resto) => `Borders of ${anioEn(a)} (available from ${anioEn(b)} to ${anioEn(c)}; the closest one).${resto ? ` ${traducirAlIngles(resto)}` : ''}`],
  [/^Plano (.+?) \((.+?)\) va de zoom ([\d.]+) a ([\d.]+): más de 2 niveles en un solo plano y el relieve del final sale borroso\. Pon un corte \(keyframe con «Corte»\) donde se acerca\.$/,
    (_, pl, t, a, b) => `Shot ${pl} (${t}) goes from zoom ${a} to ${b}: more than 2 levels in a single shot and the relief at the end comes out blurred. Put a cut (keyframe with «Cut») where it zooms in.`],
  [/^(.*) fps · Auto \(calidad\)$/, (_, f) => `${f} fps · Auto (quality)`],
  [/^(.*) fps · Auto \(rendimiento\)$/, (_, f) => `${f} fps · Auto (performance)`],
  [/^(.*) fps · Calidad$/, (_, f) => `${f} fps · Quality`],
  [/^(.*) fps · Rendimiento$/, (_, f) => `${f} fps · Performance`],
  [/^([\d—.,]+) fps · Auto$/, (_, f) => `${f} fps · Auto`],
  [/^Fluidez de la vista previa: (.*?), p95 (\d+) ms por fotograma, (\d+) % de tirones(?: · ([^]*?))?\.\nClic: Auto → Calidad → Rendimiento\. Rendimiento baja las sombras y el detalle de la ciudad 3D solo en la vista previa; el vídeo sale siempre con todo\.$/,
    (_, a, b, c, d) => `Preview smoothness: ${a}, p95 ${b} ms per frame, ${c} % stutter${d ? ` · ${d}` : ''}.\nClick: Auto → Quality → Performance. Performance lowers shadows and 3D city detail in the preview only; the video always comes out with everything.`],
  [/^Renderizar todos · (\d+) vídeos?$/, (_, n) => `Render all · ${n} video${n === '1' ? '' : 's'}`],
  [/^Renderizar (\d+) vídeos?$/, (_, n) => `Render ${n} video${n === '1' ? '' : 's'}`],
  [/^Renderizar «(.*)»$/, (_, x) => `Render «${x}»`],
  [/^Abrir (.*) en 3D$/, (_, x) => `Open ${x} in 3D`],
  [/^Vídeo listo: (.*)$/, (_, x) => `Video ready: ${x}`],
  [/^≈ (\d+) min$/, (_, x) => `≈ ${x} min`],
  [/^(\d+) d\. C\.$/, (_, a) => `AD ${a}`],
  [/^(\d+) a\. C\.$/, (_, a) => `${a} BC`],
  [/^Sol: (\d+:\d\d)$/, (_, h) => `Sun: ${h}`],
  [/^(\d+) puntos?\.$/, (_, n) => `${n} point${n === '1' ? '' : 's'}.`],
  [/^Código ISO: (\w+)$/, (_, c) => `ISO code: ${c}`],
  [/^El color avanza sobre (.+?) como un frente\. Úsalo para mostrar quién gana terreno\.$/, (_, c) => `The colour advances over ${c} like a front line. Use it to show who is gaining ground.`],
  [/^(.*) · zoom ([\d.]+) · rumbo (-?\d+)° · incl\. (\d+)°$/, (_, a, z, r, i) => `${a} · zoom ${z} · bearing ${r}° · tilt ${i}°`],
  [/^Abierto: (.*)$/, (_, x) => `Opened: ${x}`],
  [/^Estilo aplicado: (.*)$/, (_, x) => `Style applied: ${x}`],
  [/^PNG (\d+×\d+) listo$/, (_, x) => `PNG ${x} ready`],
  [/^Abierto «(.*)»\. Si había otro proyecto, Ctrl\+Z lo recupera\.$/, (_, x) => `Opened «${x}». If there was another project, Ctrl+Z brings it back.`],
  [/^No pude abrir «(.*)»: (.*)$/, (_, x, e) => `I could not open «${x}»: ${e}`],
  [/^Solo entraron (\d+) de (\d+) vídeos: el servidor dejó de responder\.$/, (_, a, b) => `Only ${a} of ${b} videos went in: the server stopped responding.`],
  [/^⚠ Lectura \((\w+), (\d+) palabras?\): mínimo ([\d,]+) s, máximo ([\d,]+) s, más ([\d,]+) s de fundidos\. (.*)$/,
    (_, tipo, n, a, b, c, resto) => `⚠ Reading (${DICCIONARIO[tipo[0].toUpperCase() + tipo.slice(1)]?.toLowerCase() ?? tipo}, ${n} word${n === '1' ? '' : 's'}): minimum ${a} s, maximum ${b} s, plus ${c} s of fades. ${traducirAlIngles(resto)}`],
  [/^El texto dura menos de lo que tarda en leerse \(([\d,]+) s de ([\d,]+) s\)\.$/, (_, a, b) => `The text lasts less than it takes to read (${a} s of ${b} s).`],
  [/^Lectura \((\w+), (\d+) palabras?\): mínimo ([\d,]+) s, máximo ([\d,]+) s, más ([\d,]+) s de fundidos\. (.*)$/,
    (_, tipo, n, a, b, c, resto) => `Reading (${tipo}, ${n} word${n === '1' ? '' : 's'}): minimum ${a} s, maximum ${b} s, plus ${c} s of fades. ${resto}`],
  // Pestaña Historia (src/historia.ts): textos con años y cifras.
  [/^Fronteras aproximadas de (.+?) a (.+?) \(historical-basemaps, GPL-3\.0\)\. Se muestra la instantánea con datos más cercana al año elegido\.$/,
    (_, a, b) => `Approximate borders from ${anioEn(a)} to ${anioEn(b)} (historical-basemaps, GPL-3.0). The snapshot with data closest to the chosen year is shown.`],
  [/^(.+?) → fronteras de (.+)$/, (_, a, b) => `${anioEn(a)} → borders of ${anioEn(b)}`],
  [/^(.+?): (\d+) entidades con nombre\. Fronteras aproximadas\.$/, (_, a, n) => `${anioEn(a)}: ${n} named entities. Approximate borders.`],
  [/^Carga (.+) en el editor \((.+)\)$/, (_, x, f) => `Loads ${x} in the editor (${f})`],
  [/^(\d+) líderes en el catálogo$/, (_, n) => `${n} leaders in the catalogue`],
  [/^Retrato: (.+)$/, (_, l) => `Portrait: ${l}`],
  [/^(\d+) países$/, (_, n) => `${n} countries`],
];

let idioma: Idioma = 'es';
try {
  const v = localStorage.getItem(CLAVE);
  if (v === 'en' || v === 'es') idioma = v;
} catch {
  /* sin almacenamiento: español */
}

export const idiomaActual = (): Idioma => idioma;

/** Traduce un texto suelto (sin espacios de borde) al idioma actual; si no lo conoce, lo deja igual. */
export function traducirTexto(es: string): string {
  return idioma === 'es' ? es : traducirAlIngles(es);
}

/** El inglés de un texto de interfaz (diccionario o patrón), sea cual sea el idioma actual; si no lo conoce, igual. */
export function traducirAlIngles(es: string): string {
  const d = DICCIONARIO[es];
  if (d !== undefined) return d;
  for (const [re, f] of PATRONES) {
    const m = es.match(re);
    if (m) return f(...m);
  }
  return es;
}

/** Para código que pinta textos: t('Guardar') → «Save» en inglés. */
export const t = traducirTexto;

// Originales de cada nodo traducido, para volver a español sin recargar. Junto al original se guarda lo que se puso:
// si el nodo cambia a otra cosa (lo repinta el editor), lo nuevo pasa a ser el original.
const textos = new WeakMap<Text, {es: string; en: string}>();
const atributos = new WeakMap<Element, Record<string, {es: string; en: string}>>();
const ATRIBUTOS = ['title', 'placeholder', 'aria-label'];
const tocados = new Set<WeakRef<Text | Element>>();

const conBordes = (v: string, f: (s: string) => string) => {
  const m = v.match(/^(\s*)([^]*?)(\s*)$/);
  if (!m || !m[2]) return v;
  const n = f(m[2]);
  return n === m[2] ? v : m[1] + n + m[3];
};

const excluido = (n: Node) => {
  const e = n.nodeType === 1 ? (n as Element) : n.parentElement;
  return Boolean(e?.closest('script, style, textarea, [data-no-traducir]'));
};

function traducirNodo(n: Text) {
  const v = n.nodeValue ?? '';
  const previo = textos.get(n);
  if (previo && v === (idioma === 'en' ? previo.en : previo.es)) return;
  const es = previo && v === previo.en ? previo.es : v;
  const en = conBordes(es, traducirTexto);
  if (en === es && !previo) return;
  textos.set(n, {es, en});
  tocados.add(new WeakRef(n));
  if (tocados.size > 20000) for (const r of tocados) { const x = r.deref(); if (!x || !x.isConnected) tocados.delete(r); }
  const nuevo = idioma === 'en' ? en : es;
  if (n.nodeValue !== nuevo) n.nodeValue = nuevo;
}

function traducirAtributos(e: Element) {
  for (const a of ATRIBUTOS) {
    const v = e.getAttribute(a);
    if (v == null) continue;
    const reg = atributos.get(e) ?? {};
    const previo = reg[a];
    if (previo && v === (idioma === 'en' ? previo.en : previo.es)) continue;
    const es = previo && v === previo.en ? previo.es : v;
    const en = conBordes(es, traducirTexto);
    if (en === es && !previo) continue;
    reg[a] = {es, en};
    if (!atributos.has(e)) { atributos.set(e, reg); tocados.add(new WeakRef(e)); }
    const nuevo = idioma === 'en' ? en : es;
    if (v !== nuevo) e.setAttribute(a, nuevo);
  }
}

// Un «textarea» guarda lo que escribe el usuario (no se traduce), pero su «placeholder» y su «title» sí.
const esCaja = (n: Node) => n.nodeType === 1 && (n as Element).tagName === 'TEXTAREA' && !(n as Element).closest('[data-no-traducir]');

function recorrer(raiz: Node) {
  if (esCaja(raiz)) { traducirAtributos(raiz as Element); return; }
  if (excluido(raiz)) return;
  if (raiz.nodeType === 3) { traducirNodo(raiz as Text); return; }
  if (raiz.nodeType !== 1 && raiz.nodeType !== 9) return;
  if (raiz.nodeType === 1) traducirAtributos(raiz as Element);
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => {
      if (esCaja(n)) { traducirAtributos(n as Element); return NodeFilter.FILTER_REJECT; }
      return n.nodeType === 1 && (n as Element).matches('script, style, textarea, [data-no-traducir]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  let n: Node | null;
  while ((n = w.nextNode())) {
    if (n.nodeType === 3) traducirNodo(n as Text);
    else traducirAtributos(n as Element);
  }
}

let observador: MutationObserver | null = null;

/** Arranca la traducción de la página (llamar una vez, al cargar). */
export function iniciarIdioma(): void {
  document.documentElement.lang = idioma;
  const boton = document.getElementById('b-idioma');
  const pintarBoton = () => {
    if (!boton) return;
    boton.textContent = idioma === 'es' ? 'EN' : 'ES';
    boton.setAttribute('aria-label', idioma === 'es' ? 'Cambiar la interfaz a inglés' : 'Switch the interface to Spanish');
    boton.title = idioma === 'es' ? 'Idioma de la interfaz: cambiar a inglés' : 'Interface language: switch to Spanish';
  };
  boton?.setAttribute('data-no-traducir', '');
  pintarBoton();
  boton?.addEventListener('click', () => {
    cambiarIdioma(idioma === 'es' ? 'en' : 'es');
    pintarBoton();
  });
  recorrer(document.body);
  observador = new MutationObserver((cambios) => {
    for (const c of cambios) {
      if (c.type === 'characterData') traducirNodo(c.target as Text);
      else if (c.type === 'attributes') { if (esCaja(c.target) || !excluido(c.target)) traducirAtributos(c.target as Element); }
      else c.addedNodes.forEach(recorrer);
    }
  });
  observador.observe(document.body, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATRIBUTOS});
}

/** Cambia el idioma en caliente, lo recuerda en este navegador y repinta todo lo visible. */
export function cambiarIdioma(nuevo: Idioma): void {
  if (nuevo === idioma) return;
  idioma = nuevo;
  document.documentElement.lang = idioma;
  try {
    localStorage.setItem(CLAVE, idioma);
  } catch {
    /* sin almacenamiento: vale para esta sesión */
  }
  // Lo ya traducido vuelve a su original (o al revés); lo nuevo se traduce recorriendo la página.
  for (const ref of [...tocados]) {
    const n = ref.deref();
    if (!n || !n.isConnected) { tocados.delete(ref); continue; }
    if (n.nodeType === 3) {
      const r = textos.get(n as Text);
      if (r) (n as Text).nodeValue = idioma === 'en' ? r.en : r.es;
    } else {
      const reg = atributos.get(n as Element) ?? {};
      for (const [a, r] of Object.entries(reg)) (n as Element).setAttribute(a, idioma === 'en' ? r.en : r.es);
    }
  }
  recorrer(document.body);
  // Quien pinta datos con su propio texto en inglés (catálogo 3D, capas, ciudades, galería) se repinta con esto.
  window.dispatchEvent(new CustomEvent('ee-idioma', {detail: idioma}));
}
