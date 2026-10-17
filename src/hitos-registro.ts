// Registro de monumentos en su sitio real: posición [lon, lat], rumbo del eje +y, radio de la huella y altura real, con
// sus alias. Sin dependencias (ni MapLibre ni Three.js): lo usan la capa de la ciudad 3D (src/hitos3d.ts), el catálogo
// de piezas 3D (src/catalogo3d.ts: los monumentos se colocan en su sitio con estas mismas coordenadas) y, a través de
// servidor/catalogo3d.json, el chat. Fuentes de posición y medidas: coordenadas de Wikipedia/OSM (grado decimal, ±10 m
// salvo nota); alturas oficiales de Wikipedia/CTBUH. Donde el rumbo o la posición no son seguros va «incierto» en la nota.
// Las posiciones de abajo son las de memoria; al cargar se aplican las correcciones contrastadas con OSM/Wikidata (WGS84)
// de src/hitos-precision.ts (generado por scripts/ciudades-2d/generar-catalogo.mjs; en China, conversión de GCJ-02).
// Informe: docs/diagnosticos/coordenadas-ciudades.md. En el PC, src/hitos-ajuste.ts los afina además contra las teselas.
import {PRECISION_REGISTRO} from './hitos-precision';

export type Hito = {
  nombre: string;
  ciudad: string;
  /** [lon, lat] del centro de la huella. */
  en: [number, number];
  /** Rumbo del eje +y del modelo (grados desde el norte, horario): la fachada principal o el eje largo. */
  rumbo: number;
  /** Radio de la huella en metros: los edificios de OSM a menos de esta distancia se ocultan. */
  radio: number;
  /** Altura real total en metros (escala el modelo por su caja). Sin ella se usa userData.metros del modelo. */
  alto?: number;
  /**
   * Metros de terreno que el modelo ya trae debajo (la roca de la Acrópolis: 70 m). Sin terreno 3D el modelo se apoya en
   * el suelo de la ciudad tal cual; con terreno 3D se hunde esa altura bajo el relieve del punto, para que su meseta
   * quede a ras del relieve real y la roca del modelo quede enterrada en la del terreno (si no, salía dos rocas apiladas).
   */
  incluyeTerreno?: number;
  nota?: string;
};

// Rejillas urbanas que fijan el rumbo de muchos edificios: Manhattan 29° (avenidas), Eixample de Barcelona 45°.
const MANHATTAN = 29;

export const HITOS: Record<string, Hito> = {
  // ── París ──
  'torre-eiffel': {nombre: 'Torre Eiffel', ciudad: 'París', en: [2.294481, 48.85837], rumbo: 133, radio: 95, alto: 330,
    nota: 'base cuadrada de 125 m alineada con el Campo de Marte (eje ≈133°, ±3°); 330 m con antenas (2022)'},
  'arco-triunfo': {nombre: 'Arco de Triunfo', ciudad: 'París', en: [2.295028, 48.873792], rumbo: 116, radio: 40, alto: 50,
    nota: '50 × 45 × 22 m; eje de los Campos Elíseos ≈116° (±2°)'},
  'notre-dame': {nombre: 'Notre-Dame', ciudad: 'París', en: [2.349902, 48.852968], rumbo: 112, radio: 75, alto: 96,
    nota: '128 m de largo; aguja 96 m (reconstruida 2024); eje ≈112° incierto ±3°'},
  'louvre-piramide': {nombre: 'Louvre y su pirámide', ciudad: 'París', en: [2.335549, 48.861202], rumbo: 26, radio: 130, alto: 35.8,
    nota: 'Cour Napoléon con las alas Richelieu y Denon (254 × 174 m); pirámide de 35,4 m en [2,335833, 48,861111]; eje histórico ' +
      '≈116° (+x del modelo), incierto ±5°'},
  'sacre-coeur': {nombre: 'Sacré-Cœur', ciudad: 'París', en: [2.343056, 48.886694], rumbo: 175, radio: 55, alto: 83,
    nota: 'fachada al sur (rumbo incierto ±5°); sobre Montmartre (usa el terreno 3D)'},
  // ── Nueva York ──
  'empire-state': {nombre: 'Empire State Building', ciudad: 'Nueva York', en: [-73.985664, 40.748441], rumbo: MANHATTAN, radio: 70,
    alto: 443, nota: 'parcela 129 × 57 m; 381 m a la azotea, 443 m con la antena; eje +y a lo largo de la Quinta Avenida'},
  'chrysler': {nombre: 'Chrysler Building', ciudad: 'Nueva York', en: [-73.975502, 40.751652], rumbo: MANHATTAN, radio: 45, alto: 319},
  'one-world-trade': {nombre: 'One World Trade Center', ciudad: 'Nueva York', en: [-74.013382, 40.712743], rumbo: MANHATTAN,
    radio: 50, alto: 541, nota: 'base cuadrada de 61 m; rumbo de la base incierto ±5°'},
  'flatiron': {nombre: 'Flatiron Building', ciudad: 'Nueva York', en: [-73.989723, 40.741112], rumbo: MANHATTAN, radio: 30, alto: 87},
  'estatua-libertad': {nombre: 'Estatua de la Libertad', ciudad: 'Nueva York', en: [-74.044502, 40.689247], rumbo: 325, radio: 35,
    alto: 93, nota: '93 m con pedestal; mira al sureste (el modelo mira a −y: rumbo 325, incierto ±10°); no oculta el fuerte estrellado'},
  'puente-brooklyn': {nombre: 'Puente de Brooklyn', ciudad: 'Nueva York', en: [-73.9969, 40.7061], rumbo: 46, radio: 60, alto: 84.3,
    nota: 'centro del vano de 486 m; eje Manhattan–Brooklyn ≈136° (+x del modelo, incierto ±3°); el tablero de OSM es una línea'},
  // ── Washington ──
  'capitolio': {nombre: 'Capitolio de los Estados Unidos', ciudad: 'Washington', en: [-77.009056, 38.889805], rumbo: 270,
    radio: 130, alto: 88, nota: '229 × 107 m; fachada este (−y del modelo); 88 m a la Estatua de la Libertad de la cúpula'},
  'casa-blanca': {nombre: 'Casa Blanca', ciudad: 'Washington', en: [-77.036548, 38.897684], rumbo: 0, radio: 95, alto: 23.6,
    nota: 'residencia ejecutiva 52 × 26 m (21 m a la cubierta, 23,6 m con el mástil) y las alas este y oeste (188 m en total); ' +
      'pórtico sur a −y'},
  'monumento-washington': {nombre: 'Monumento a Washington', ciudad: 'Washington', en: [-77.035278, 38.889484], rumbo: 270,
    radio: 20, alto: 169.3, nota: 'puerta al este (−y del modelo)'},
  'lincoln-memorial': {nombre: 'Monumento a Lincoln', ciudad: 'Washington', en: [-77.050176, 38.889258], rumbo: 270, radio: 50, alto: 30,
    nota: 'escalinata al este (−y del modelo)'},
  'pentagono': {nombre: 'Pentágono', ciudad: 'Washington', en: [-77.05587, 38.871325], rumbo: 0, radio: 250, alto: 23.5,
    nota: 'lado 281 m; centro de la caja del modelo (23 m al norte del centroide); rumbo del pentágono incierto ±5°'},
  // ── Chicago, Toronto, Seattle, San Francisco ──
  'willis-tower': {nombre: 'Willis Tower', ciudad: 'Chicago', en: [-87.635918, 41.878876], rumbo: 0, radio: 50, alto: 527,
    nota: '442 m a la azotea, 527 m con antenas'},
  'cn-tower': {nombre: 'CN Tower', ciudad: 'Toronto', en: [-79.387054, 43.642567], rumbo: 0, radio: 35, alto: 553.3},
  'space-needle': {nombre: 'Space Needle', ciudad: 'Seattle', en: [-122.3493, 47.6205], rumbo: 0, radio: 25, alto: 184},
  'transamerica': {nombre: 'Transamerica Pyramid', ciudad: 'San Francisco', en: [-122.402778, 37.7952], rumbo: 0, radio: 30, alto: 260},
  'golden-gate': {nombre: 'Golden Gate', ciudad: 'San Francisco', en: [-122.478255, 37.819929], rumbo: 258, radio: 40, alto: 227,
    nota: 'centro del vano; eje ≈348° (+x del modelo, incierto ±3°); el tablero de OSM es una línea y no se oculta'},
  // ── Latinoamérica ──
  'angel-independencia': {nombre: 'Ángel de la Independencia', ciudad: 'Ciudad de México', en: [-99.167667, 19.427028], rumbo: 240,
    radio: 22, alto: 45, nota: 'la Victoria mira al noreste, hacia el centro (−y del modelo; incierto ±20°)'},
  'torre-latinoamericana': {nombre: 'Torre Latinoamericana', ciudad: 'Ciudad de México', en: [-99.140556, 19.433889], rumbo: 0,
    radio: 25, alto: 182, nota: 'esquina de Madero y Eje Central; rumbo de la retícula incierto ±5°'},
  'obelisco-buenos-aires': {nombre: 'Obelisco', ciudad: 'Buenos Aires', en: [-58.381559, -34.603684], rumbo: 0, radio: 10, alto: 67.5},
  'cristo-redentor': {nombre: 'Cristo Redentor', ciudad: 'Río de Janeiro', en: [-43.2105, -22.951916], rumbo: 300, radio: 28,
    alto: 46.6, nota: '30 m + 8 m de pedestal sobre el mirador (46,6 m con las terrazas y la roca de la cumbre), en el ' +
      'Corcovado (710 m: usa el terreno 3D); mira al sureste (−y del modelo), rumbo incierto ±15°'},
  // ── Londres ──
  'big-ben': {nombre: 'Big Ben y Palacio de Westminster', ciudad: 'Londres', en: [-0.125053, 51.499538], rumbo: 265, radio: 140,
    alto: 98.5, nota: 'centro del palacio (273 × 135 m); Torre Elizabeth (96 m) en [-0,124625, 51,500729], al norte (+x del ' +
      'modelo); fachada al Támesis a −y; Torre Victoria 98,5 m; rumbo ±3°'},
  'london-eye': {nombre: 'London Eye', ciudad: 'Londres', en: [-0.118754, 51.503399], rumbo: 90, radio: 65, alto: 135,
    nota: 'eje de la rueda en [-0,119519, 51,503399]; el centro de la caja cae 53 m al este por el caballete; la rueda mira ' +
      'al río (−y del modelo): plano incierto ±10°'},
  'st-pauls': {nombre: 'Catedral de San Pablo', ciudad: 'Londres', en: [-0.098351, 51.513845], rumbo: 270, radio: 85, alto: 111,
    nota: 'fachada al oeste; eje incierto ±5°'},
  'the-shard': {nombre: 'The Shard', ciudad: 'Londres', en: [-0.0865, 51.5045], rumbo: 0, radio: 40, alto: 310},
  'tower-bridge': {nombre: 'Tower Bridge', ciudad: 'Londres', en: [-0.075406, 51.505456], rumbo: 275, radio: 60, alto: 65,
    nota: 'eje del puente ≈5° (+x del modelo, incierto)'},
  // ── Europa ──
  'coliseo': {nombre: 'Coliseo', ciudad: 'Roma', en: [12.492231, 41.89021], rumbo: 340, radio: 100, alto: 48,
    nota: 'elipse 189 × 156 m; eje mayor ≈70° (+x del modelo) incierto ±5°; el anillo exterior entero queda al norte (+y)'},
  'san-pedro': {nombre: 'Basílica de San Pedro', ciudad: 'Roma', en: [12.455612, 41.902195], rumbo: 270, radio: 200, alto: 136.6,
    nota: 'basílica (220 m) y plaza con la columnata (−y del modelo, al este); centro de la caja ajustado entre la cúpula ' +
      '[12,453389, 41,902167] y el obelisco [12,457222, 41,902222], ±15 m'},
  'torre-pisa': {nombre: 'Torre de Pisa', ciudad: 'Pisa', en: [10.396597, 43.722952], rumbo: 0, radio: 25, alto: 56.7,
    nota: 'inclinada hacia el sur (−y del modelo)'},
  'acropolis-partenon': {nombre: 'Acrópolis y Partenón', ciudad: 'Atenas', en: [23.726144, 37.971685], rumbo: 0, radio: 170,
    alto: 88.7, incluyeTerreno: 70, nota: 'centro de la caja del modelo, anclado en el Partenón [23,726641, 37,971532]; el modelo ' +
      'incluye la roca (70 m sobre la ciudad; con el terreno 3D se hunde esos 70 m: incluyeTerreno); eje del Partenón ≈ este–oeste (+x), incierto ±5°'},
  'sagrada-familia': {nombre: 'Sagrada Familia', ciudad: 'Barcelona', en: [2.174356, 41.403629], rumbo: 45, radio: 70, alto: 172.5,
    nota: 'manzana del Eixample (rejilla ≈45°); torre de Jesucristo 172,5 m'},
  'palacio-real-madrid': {nombre: 'Palacio Real', ciudad: 'Madrid', en: [-3.714312, 40.417952], rumbo: 180, radio: 85,
    nota: 'cuadrado de ≈135 m; fachada sur a la plaza de la Armería'},
  'puerta-alcala': {nombre: 'Puerta de Alcalá', ciudad: 'Madrid', en: [-3.68871, 40.41999], rumbo: 90, radio: 25, alto: 19.5},
  'puerta-brandeburgo': {nombre: 'Puerta de Brandeburgo', ciudad: 'Berlín', en: [13.377704, 52.516275], rumbo: 90, radio: 40, alto: 26},
  'reichstag': {nombre: 'Reichstag', ciudad: 'Berlín', en: [13.376198, 52.518623], rumbo: 270, radio: 80, alto: 47},
  'torre-tv-berlin': {nombre: 'Torre de Televisión', ciudad: 'Berlín', en: [13.409419, 52.520817], rumbo: 0, radio: 30, alto: 368},
  'atomium': {nombre: 'Atomium', ciudad: 'Bruselas', en: [4.341552, 50.894941], rumbo: 0, radio: 40, alto: 102},
  'san-basilio': {nombre: 'Plaza Roja: Kremlin y San Basilio', ciudad: 'Moscú', en: [37.621816, 55.752559], rumbo: 65, radio: 100,
    alto: 81, nota: 'pieza de conjunto anclada en la torre Spásskaya [37,62145, 55,75249]: la plaza corre a +x (≈155°) y el ' +
      'Kremlin queda a −y; San Basilio cae a ±40 m de su sitio [37,623056, 55,7525] y el interior del recinto está ' +
      'comprimido; el radio deja en pie el GUM'},
  'torre-spasskaya': {nombre: 'Torre Spásskaya', ciudad: 'Moscú', en: [37.62145, 55.75249], rumbo: 0, radio: 12, alto: 71,
    nota: 'posición ±15 m'},
  'moscu-city': {nombre: 'Moscow City', ciudad: 'Moscú', en: [37.5375, 55.7494], rumbo: 0, radio: 200, alto: 374,
    nota: 'distrito de rascacielos; posición ±50 m y disposición de las torres ±10 m; rumbo incierto'},
  'universidad-moscu': {nombre: 'Universidad Estatal de Moscú', ciudad: 'Moscú', en: [37.530887, 55.703297], rumbo: 0, radio: 120,
    alto: 240, nota: 'rumbo incierto'},
  'santa-sofia': {nombre: 'Santa Sofía', ciudad: 'Estambul', en: [28.980175, 41.008583], rumbo: 122, radio: 60, alto: 55,
    nota: 'eje hacia el ábside incierto ±5°'},
  'mezquita-azul': {nombre: 'Mezquita Azul', ciudad: 'Estambul', en: [28.976848, 41.005409], rumbo: 151, radio: 60, alto: 64,
    nota: 'orientada a la alquibla (≈151°, incierto); minaretes de 64 m'},
  // ── Oriente Medio y África ──
  'burj-khalifa': {nombre: 'Burj Khalifa', ciudad: 'Dubái', en: [55.274167, 25.197139], rumbo: 0, radio: 75, alto: 828,
    nota: 'planta en Y; rumbo de las alas incierto'},
  'burj-al-arab': {nombre: 'Burj al Arab', ciudad: 'Dubái', en: [55.1853, 25.1412], rumbo: 0, radio: 50, alto: 321},
  'kingdom-centre': {nombre: 'Kingdom Centre', ciudad: 'Riad', en: [46.6744, 24.7114], rumbo: 0, radio: 50, alto: 302,
    nota: 'posición ±50 m'},
  'torre-azadi': {nombre: 'Torre Azadí', ciudad: 'Teherán', en: [51.3376, 35.6997], rumbo: 90, radio: 35, alto: 45,
    nota: 'rumbo incierto'},
  'gran-piramide': {nombre: 'Gran Pirámide de Guiza', ciudad: 'El Cairo', en: [31.134202, 29.979175], rumbo: 0, radio: 140, alto: 138.5,
    nota: 'lado 230 m, alineada con los puntos cardinales (±0,1°); 146,6 m originales'},
  // ── Asia ──
  'tokyo-skytree': {nombre: 'Tokyo Skytree', ciudad: 'Tokio', en: [139.8107, 35.710063], rumbo: 0, radio: 40, alto: 634,
    nota: 'base triangular de 68 m de lado; rumbo incierto'},
  'torre-tokio': {nombre: 'Torre de Tokio', ciudad: 'Tokio', en: [139.745433, 35.658581], rumbo: 0, radio: 50, alto: 333},
  'ping-an': {nombre: 'Ping An Finance Centre', ciudad: 'Shenzhen', en: [114.0503, 22.5333], rumbo: 0, radio: 50, alto: 599,
    nota: 'posición ±100 m (incierta): revisar con el mapa real'},
  'shanghai-tower': {nombre: 'Shanghai Tower', ciudad: 'Shanghái', en: [121.5055, 31.2335], rumbo: 0, radio: 45, alto: 632},
  'swfc': {nombre: 'Shanghai World Financial Center', ciudad: 'Shanghái', en: [121.5025, 31.2347], rumbo: 0, radio: 40, alto: 492,
    nota: 'posición ±40 m'},
  'jin-mao': {nombre: 'Jin Mao', ciudad: 'Shanghái', en: [121.5013, 31.2376], rumbo: 0, radio: 40, alto: 421, nota: 'posición ±40 m'},
  'perla-oriente': {nombre: 'Torre Perla Oriental', ciudad: 'Shanghái', en: [121.499718, 31.239703], rumbo: 0, radio: 60, alto: 468},
  'tiananmen': {nombre: 'Puerta de Tiananmén', ciudad: 'Pekín', en: [116.391248, 39.907333], rumbo: 180, radio: 70, alto: 34.7},
  'cctv': {nombre: 'Sede de la CCTV', ciudad: 'Pekín', en: [116.4628, 39.9152], rumbo: 0, radio: 90, alto: 234,
    nota: 'posición ±50 m; rumbo incierto'},
  'lotte-world-tower': {nombre: 'Lotte World Tower', ciudad: 'Seúl', en: [127.1025, 37.5125], rumbo: 0, radio: 45, alto: 555},
  'n-seoul-tower': {nombre: 'N Seoul Tower', ciudad: 'Seúl', en: [126.988205, 37.551169], rumbo: 0, radio: 20, alto: 236,
    nota: 'sobre el monte Namsan (usa el terreno 3D)'},
  'taipei-101': {nombre: 'Taipei 101', ciudad: 'Taipéi', en: [121.564427, 25.033671], rumbo: 0, radio: 45, alto: 508},
  'petronas': {nombre: 'Torres Petronas', ciudad: 'Kuala Lumpur', en: [101.7116, 3.1579], rumbo: 0, radio: 70, alto: 452,
    nota: 'centro entre las dos torres; rumbo del eje que las une incierto'},
  'marina-bay-sands': {nombre: 'Marina Bay Sands', ciudad: 'Singapur', en: [103.8607, 1.2834], rumbo: 0, radio: 150, alto: 194,
    nota: 'rumbo incierto'},
  'taj-mahal': {nombre: 'Taj Mahal', ciudad: 'Agra', en: [78.042068, 27.175015], rumbo: 180, radio: 60, alto: 73,
    nota: 'entrada al sur; mausoleo sobre plataforma de 95 m'},
  'india-gate': {nombre: 'India Gate', ciudad: 'Nueva Delhi', en: [77.2295, 28.6129], rumbo: 90, radio: 25, alto: 42},
  // ── Oceanía ──
  'opera-sidney': {nombre: 'Ópera de Sídney', ciudad: 'Sídney', en: [151.215297, -33.856784], rumbo: 15, radio: 100, alto: 65,
    nota: 'eje ≈15° incierto'},
  'harbour-bridge': {nombre: 'Harbour Bridge', ciudad: 'Sídney', en: [151.210833, -33.852222], rumbo: 15, radio: 50, alto: 134,
    nota: 'eje ≈15° incierto; el tablero de OSM es una línea y no se oculta'},
  // ── Monumentos de src/monumentos-asia-africa.ts que no estaban (posiciones como en src/catalogo3d.ts) ──
  'palacio-imperial-tokio': {nombre: 'Palacio Imperial (Nijūbashi)', ciudad: 'Tokio', en: [139.7505, 35.68], rumbo: 0, radio: 110,
    alto: 30, nota: 'puente Nijūbashi y la puerta (35,6800, 139,7505); posición ±80 m, la misma en public/data/ciudades.json'},
  'bank-of-china': {nombre: 'Bank of China Tower', ciudad: 'Hong Kong', en: [114.161389, 22.279167], rumbo: 0, radio: 45, alto: 367.4},
  ryugyong: {nombre: 'Hotel Ryugyong', ciudad: 'Pionyang', en: [125.730833, 39.036667], rumbo: 0, radio: 90, alto: 330,
    nota: 'rumbo de las alas incierto'},
  'torre-milad': {nombre: 'Torre Milad', ciudad: 'Teherán', en: [51.375278, 35.744722], rumbo: 0, radio: 35, alto: 435},
  'cupula-de-la-roca': {nombre: 'Cúpula de la Roca', ciudad: 'Jerusalén', en: [35.235278, 31.778056], rumbo: 0, radio: 40, alto: 36.4},
};

/** Otras formas de llamar a los monumentos (sin acentos, en minúsculas). */
const ALIAS: Record<string, string> = {
  eiffel: 'torre-eiffel', 'eiffel-tower': 'torre-eiffel', 'arc-de-triomphe': 'arco-triunfo', 'arco-de-triunfo': 'arco-triunfo',
  'empire-state-building': 'empire-state', 'one-wtc': 'one-world-trade', 'statue-of-liberty': 'estatua-libertad',
  'estatua-de-la-libertad': 'estatua-libertad', capitol: 'capitolio', 'us-capitol': 'capitolio', 'white-house': 'casa-blanca',
  'washington-monument': 'monumento-washington', pentagon: 'pentagono', skytree: 'tokyo-skytree', 'tokyo-tower': 'torre-tokio',
  'ping-an-finance-centre': 'ping-an', 'ping-an-ifc': 'ping-an', colosseum: 'coliseo', 'st-peters': 'san-pedro',
  'brandenburger-tor': 'puerta-brandeburgo', fernsehturm: 'torre-tv-berlin', 'hagia-sophia': 'santa-sofia',
  'blue-mosque': 'mezquita-azul', 'giza': 'gran-piramide', 'piramide-keops': 'gran-piramide', 'oriental-pearl': 'perla-oriente',
  'sydney-opera-house': 'opera-sidney', 'christ-the-redeemer': 'cristo-redentor',
  // Claves de src/monumentos-asia-africa.ts que el registro llama de otra forma. (Cristo Rei, en Lisboa, no es el
  // Cristo Redentor de Río: sin alias.)
  'perla-oriental': 'perla-oriente', 'cctv-pekin': 'cctv', 'ciudad-prohibida-tiananmen': 'tiananmen',
  'piramides-giza': 'gran-piramide', 'puerta-de-la-india': 'india-gate', 'puente-bahia-sidney': 'harbour-bridge',
  // Claves de src/monumentos-america-europa.ts que el registro llama de otra forma (las demás coinciden).
  // (El Kremlin y la Plaza Roja tienen hito propio en el catálogo de ciudades: no se les da alias a San Basilio.)
  'big-ben-westminster': 'big-ben', westminster: 'big-ben', 'palacio-westminster': 'big-ben', 'kremlin-san-basilio': 'san-basilio',
  'brooklyn-bridge': 'puente-brooklyn', 'leaning-tower': 'torre-pisa',
  'torre-de-pisa': 'torre-pisa', 'space-needle-seattle': 'space-needle', 'angel-de-la-independencia': 'angel-independencia',
};

export const normalHito = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/[\s_]+/g, '-');
/** Clave canónica de un monumento (o null si no está en el registro). */
export const claveHito = (s: string): string | null => {
  const n = normalHito(s);
  return HITOS[n] ? n : ALIAS[n] && HITOS[ALIAS[n]] ? ALIAS[n] : null;
};

// Correcciones verificadas (src/hitos-precision.ts): el punto contrastado sustituye al de memoria.
for (const [k, v] of Object.entries(PRECISION_REGISTRO)) {
  if (v.en && HITOS[k]) HITOS[k] = {...HITOS[k], en: v.en};
}
