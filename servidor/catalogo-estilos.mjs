// Catálogo de estilos de mapa: una sola fuente para el selector del editor (src/estilos.ts, NOMBRES_ESTILO), el enum
// del conector (servidor/mcp.mjs) y lo que el chat responde a «¿qué estilos tienes?» (servidor/chat.mjs). Antes el chat
// llevaba una lista escrita a mano con 7 de los 15 (qa-fase1): un estilo nuevo se añade aquí y sale en los tres.

/** id, nombre en el editor (es/en) y para qué sirve (es/en). El orden es el del selector. */
export const CATALOGO_ESTILOS = [
  {id: 'atlas', es: 'Atlas 3D (geopolítico)', en: '3D Atlas (geopolitical)',
    dEs: 'el de siempre: atlas geopolítico 3D con fronteras, al estilo CaspianReport', dEn: 'the default: 3D geopolitical atlas with borders, CaspianReport style'},
  {id: 'documental', es: 'Documental (papel)', en: 'Documentary (paper)',
    dEs: 'tonos de papel, sobrio, para reportaje', dEn: 'paper tones, sober, for reportage'},
  {id: 'geopolitico', es: 'Geopolítico (relieve)', en: 'Geopolitical (relief)',
    dEs: 'político con relieve sombreado', dEn: 'political map with shaded relief'},
  {id: 'realista', es: 'Realista (montañas)', en: 'Realistic (mountains)',
    dEs: 'relieve realista que marca las montañas', dEn: 'realistic relief that shows the mountains'},
  {id: 'noche', es: 'Noche', en: 'Night',
    dEs: 'mapa oscuro', dEn: 'dark map'},
  {id: 'luces', es: 'Tierra de noche (luces)', en: 'Earth at night (lights)',
    dEs: 'la Tierra de noche con las luces de las ciudades', dEn: 'the Earth at night with city lights'},
  {id: 'minimal', es: 'Minimal', en: 'Minimal',
    dEs: 'limpio, casi sin detalle', dEn: 'clean, almost no detail'},
  {id: 'satelite', es: 'Satélite', en: 'Satellite',
    dEs: 'imagen de satélite', dEn: 'satellite imagery'},
  {id: 'calles', es: 'Calles (OSM)', en: 'Streets (OSM)',
    dEs: 'callejero de OpenStreetMap, para ciudades', dEn: 'OpenStreetMap street map, for cities'},
  {id: 'hipsometrico', es: 'Hipsométrico clásico', en: 'Classic hypsometric',
    dEs: 'atlas clásico de relieve por altitud', dEn: 'classic atlas tinted by altitude', imagen: true},
  {id: 'tierra', es: 'Tierra real (Blue Marble)', en: 'Real Earth (Blue Marble)',
    dEs: 'foto real de la Tierra', dEn: 'real photo of the Earth', imagen: true},
  {id: 'noche-dramatica', es: 'Noche dramática', en: 'Dramatic night',
    dEs: 'relieve azulado y luces de las ciudades', dEn: 'bluish relief and city lights', imagen: true},
  {id: 'coberturas', es: 'Coberturas del suelo', en: 'Land cover',
    dEs: 'bosques, cultivos, desiertos y hielo (ESA WorldCover)', dEn: 'forests, crops, deserts and ice (ESA WorldCover)', imagen: true},
  {id: 'grabado', es: 'Grabado (papel antiguo)', en: 'Engraving (old paper)',
    dEs: 'lámina antigua en sepia', dEn: 'antique sepia plate', imagen: true},
  {id: 'videojuego', es: 'Videojuego (estrategia)', en: 'Video game (strategy)',
    dEs: 'mapa de estrategia en tiempo real: relieve 3D exagerado, colores de juego, cámara a 52°',
    dEn: 'real-time strategy map: exaggerated 3D relief, game colours, 52° camera'},
  {id: 'hiperreal', es: 'Hiperreal (mar vivo)', en: 'Hyperreal (living sea)',
    dEs: 'foto real de la Tierra con el fondo marino de GEBCO en degradado continuo y agua viva con reflejo del sol',
    dEn: 'real photo of the Earth with GEBCO seafloor in a continuous gradient and living water with sun glint', imagen: true},
];

export const IDS_ESTILO = CATALOGO_ESTILOS.map((e) => e.id);

/** La lista completa para el texto de sistema del chat (los ids son los de configurar_estilo({estilo})). */
export const listaEstilosChat = () => CATALOGO_ESTILOS.map((e) =>
  `«${e.id}» = ${e.es} / ${e.en}: ${e.dEs}${e.imagen ? ' (sin fronteras)' : ''}`).join('; ');
