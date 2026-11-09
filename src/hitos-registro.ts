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
  'space-needle': {nombre: 'Space Needle', ciudad: 'Seattle', en: [-122.3493, 47.6205], rumbo: 0, radio: 25, alto: 184,
    nota: 'planta de revolución (simétrica): el rumbo no cambia nada, se deja 0 a propósito'},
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
    nota: 'inclinada hacia el sur (−y del modelo); planta de revolución (simétrica): el rumbo no cambia nada, se deja 0 a propósito'},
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
  'torre-tv-berlin': {nombre: 'Torre de Televisión', ciudad: 'Berlín', en: [13.409419, 52.520817], rumbo: 0, radio: 30, alto: 368,
    nota: 'planta de revolución (simétrica): el rumbo no cambia nada, se deja 0 a propósito'},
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
  'perla-oriente': {nombre: 'Torre Perla Oriental', ciudad: 'Shanghái', en: [121.499718, 31.239703], rumbo: 0, radio: 60, alto: 468,
    nota: 'planta de revolución (simétrica): el rumbo no cambia nada, se deja 0 a propósito'},
  'tiananmen': {nombre: 'Puerta de Tiananmén', ciudad: 'Pekín', en: [116.391248, 39.907333], rumbo: 180, radio: 70, alto: 34.7},
  'cctv': {nombre: 'Sede de la CCTV', ciudad: 'Pekín', en: [116.4628, 39.9152], rumbo: 0, radio: 90, alto: 234,
    nota: 'posición ±50 m; rumbo incierto'},
  'lotte-world-tower': {nombre: 'Lotte World Tower', ciudad: 'Seúl', en: [127.1025, 37.5125], rumbo: 0, radio: 45, alto: 555},
  'n-seoul-tower': {nombre: 'N Seoul Tower', ciudad: 'Seúl', en: [126.988205, 37.551169], rumbo: 0, radio: 20, alto: 236,
    nota: 'sobre el monte Namsan (usa el terreno 3D); planta de revolución (simétrica): el rumbo no cambia nada, se deja 0 a propósito'},
  'taipei-101': {nombre: 'Taipei 101', ciudad: 'Taipéi', en: [121.564427, 25.033671], rumbo: 1, radio: 45, alto: 508,
    nota: 'rumbo 1° del contorno de OSM en OpenFreeMap (scripts/monumentos-mas/rumbos.mjs: lados de OSM; planta casi cuadrada, ±90°)'},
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
  'torre-milad': {nombre: 'Torre Milad', ciudad: 'Teherán', en: [51.375278, 35.744722], rumbo: 3, radio: 35, alto: 435,
    nota: 'rumbo 3° del contorno de OSM en OpenFreeMap (scripts/monumentos-mas/rumbos.mjs: lados de OSM; planta casi cuadrada, ±90°)'},
  'cupula-de-la-roca': {nombre: 'Cúpula de la Roca', ciudad: 'Jerusalén', en: [35.235278, 31.778056], rumbo: 0, radio: 40, alto: 36.4},
  // ── Un icono por ciudad (src/monumentos-mas-*.ts): posición del catálogo de ciudades (public/data/ciudades.json), ajustada al centro de la
  //    caja del modelo; medidas con su fuente y su incertidumbre en el comentario de cada pieza ──
  // ── Osaka ──
  'castillo-osaka': {nombre: 'Castillo de Osaka', ciudad: 'Osaka', en: [135.5259, 34.6873], rumbo: 5, radio: 50, alto: 54.8,
    nota: 'posición la del catálogo de ciudades, ±60 m; torre del homenaje (reconstrucción de 1931) sobre la base de piedra; rumbo 5° del contorno de OSM en OpenFreeMap (scripts/monumentos-mas/rumbos.mjs: lados de OSM; planta casi cuadrada, ±90°)'},
  // ── Pionyang ──
  'torre-juche': {nombre: 'Torre Juche', ciudad: 'Pionyang', en: [125.7677, 39.0175], rumbo: 0, radio: 40, alto: 170,
    nota: 'posición la del catálogo de ciudades, ±100 m; rumbo incierto'},
  'arco-triunfo-pionyang': {nombre: 'Arco del Triunfo de Pionyang', ciudad: 'Pionyang', en: [125.7543, 39.043], rumbo: 0, radio: 40, alto: 60,
    nota: 'posición la del catálogo de ciudades, ±150 m; rumbo incierto'},
  // ── Pekín ──
  'templo-cielo': {nombre: 'Templo del Cielo (Salón de las Oraciones)', ciudad: 'Pekín', en: [116.4066, 39.8822], rumbo: 0, radio: 55, alto: 38,
    nota: 'posición la del catálogo de ciudades, ±60 m; Salón de las Oraciones por las Buenas Cosechas con las tres terrazas; rumbo incierto; planta de revolución (simétrica): el rumbo no cambia nada, se deja 0 a propósito'},
  // ── Cantón ──
  'torre-canton': {nombre: 'Torre de Cantón', ciudad: 'Cantón', en: [113.319145, 23.109015], rumbo: 0, radio: 60, alto: 600,
    nota: 'posición de OSM (way 584204634, man_made=tower, WGS84) y del centro de sus partes en las teselas de OpenFreeMap, ±10 m (antes ' +
      'la del catálogo de ciudades, a ~620 m); rumbo incierto (cintura elíptica girada en altura)'},
  // ── Wuhan ──
  'torre-grulla-amarilla': {nombre: 'Torre de la Grulla Amarilla', ciudad: 'Wuhan', en: [114.297043, 30.547084], rumbo: 20, radio: 35, alto: 51.4,
    nota: 'posición de OSM (way 81641900, building=tower, height=51,4; WGS84), ±10 m (antes la del catálogo de ciudades, a ~480 m); ' +
      'rumbo 20° de los lados de su contorno de OSM en OpenFreeMap (planta casi cuadrada, ±90°; scripts/monumentos-mas/rumbos.mjs)'},
  // ── Yakarta ──
  monas: {nombre: 'Monumento Nacional (Monas)', ciudad: 'Yakarta', en: [106.8272, -6.1754], rumbo: 0, radio: 45, alto: 132,
    nota: 'posición la del catálogo de ciudades, ±60 m; rumbo incierto'},
  // ── Bangkok ──
  'wat-arun': {nombre: 'Wat Arun', ciudad: 'Bangkok', en: [100.4889, 13.7437], rumbo: 71, radio: 45, alto: 70,
    nota: 'posición la del catálogo de ciudades, ±60 m; prang central de ≈70 m y cuatro menores; rumbo 71° del contorno de OSM en OpenFreeMap (scripts/monumentos-mas/rumbos.mjs: lados de OSM; planta casi cuadrada, ±90°)'},
  // ── Hanói ──
  'mausoleo-ho-chi-minh': {nombre: 'Mausoleo de Ho Chi Minh', ciudad: 'Hanói', en: [105.8346, 21.0368], rumbo: 0, radio: 35, alto: 29,
    nota: 'posición contrastada con OSM/Wikidata (OSM way/37625751 (Q874234)); fachada principal al sur (plaza Ba Dinh); rumbo incierto; alto del modelo (29 m medidos; la ficha cita 21.6 m)'},
  // ── Ciudad Ho Chi Minh ──
  'landmark-81': {nombre: 'Landmark 81', ciudad: 'Ciudad Ho Chi Minh', en: [106.7218, 10.7949], rumbo: 0, radio: 45, alto: 461.2,
    nota: 'posición contrastada con OSM/Wikidata (OSM way/622296615 (Q18640924)); rumbo incierto'},
  'catedral-notre-dame-saigon': {nombre: 'Catedral de Notre-Dame de Saigón', ciudad: 'Ciudad Ho Chi Minh', en: [106.699, 10.779896], rumbo: 0, radio: 45, alto: 58.6,
    nota: 'posición contrastada con OSM/Wikidata (OSM way/801950766 (Q428129)); centro de la caja del modelo a 11 m del punto del catálogo; fachada de las dos torres al sur (−y del modelo); rumbo incierto ±10°'},
  // ── Bombay ──
  'puerta-india-bombay': {nombre: 'Puerta de la India (Bombay)', ciudad: 'Bombay', en: [72.8347, 18.922], rumbo: 322, radio: 25, alto: 26,
    nota: 'posición la del catálogo de ciudades, ±60 m; el arco central mira al mar: eje de su contorno de OSM en OpenFreeMap a 142° (scripts/monumentos-mas/rumbos.mjs), el frente (−y) hacia el sureste, ±5°'},
  // ── Delhi ──
  'qutub-minar': {nombre: 'Qutb Minar', ciudad: 'Delhi', en: [77.1855, 28.5245], rumbo: 0, radio: 18, alto: 72.5,
    nota: 'posición la del catálogo de ciudades, ±60 m; torre cilíndrica: el rumbo no importa; planta de revolución (simétrica): el rumbo no cambia nada, se deja 0 a propósito'},
  // ── Bangalore ──
  'vidhana-soudha': {nombre: 'Vidhana Soudha', ciudad: 'Bangalore', en: [77.5907, 12.9791], rumbo: 0, radio: 120, alto: 46,
    nota: 'posición la del catálogo de ciudades, ±60 m; granito; rumbo incierto'},
  // ── Calcuta ──
  'victoria-memorial': {nombre: 'Victoria Memorial', ciudad: 'Calcuta', en: [88.3426, 22.544845], rumbo: 0, radio: 65, alto: 56.4,
    nota: 'posición contrastada con OSM/Wikidata (Wikidata P625 (Q1356352)); centro de la caja del modelo a 5 m del punto del catálogo; entrada monumental al norte; rumbo incierto ±5°'},
  // ── Karachi ──
  'mazar-e-quaid': {nombre: 'Mazar-e-Quaid', ciudad: 'Karachi', en: [67.041, 24.8754], rumbo: 83, radio: 55, alto: 43,
    nota: 'posición contrastada con OSM/Wikidata (Wikidata P625 (Q2571455)); rumbo 83° del contorno de OSM en OpenFreeMap (scripts/monumentos-mas/rumbos.mjs: lados de OSM; planta casi cuadrada, ±90°)'},
  // ── Islamabad ──
  'mezquita-faisal': {nombre: 'Mezquita Faisal', ciudad: 'Islamabad', en: [73.0379, 33.7295], rumbo: 0, radio: 110, alto: 79,
    nota: 'posición contrastada con OSM/Wikidata (OSM relation/12715128 (Q500983)); sala de tienda beduina y cuatro alminares; rumbo incierto'},
  // ── Daca ──
  'jatiya-sangsad-bhaban': {nombre: 'Jatiya Sangsad Bhaban (Parlamento)', ciudad: 'Daca', en: [90.3786, 23.7626], rumbo: 0, radio: 100, alto: 33,
    nota: 'posición la del catálogo de ciudades, ±60 m; rumbo incierto'},
  // ── Kabul ──
  'palacio-darul-aman': {nombre: 'Palacio Darul Aman', ciudad: 'Kabul', en: [69.108944, 34.464799], rumbo: 0, radio: 70, alto: 55,
    nota: 'posición la del catálogo de ciudades, ±30 m; alto del modelo estimado (torre central); rumbo incierto'},
  // ── Bagdad ──
  'mezquita-kadhimiya': {nombre: 'Mezquita de Al-Kadhimiya', ciudad: 'Bagdad', en: [44.3381, 33.38], rumbo: 0, radio: 60, alto: 42,
    nota: 'posición contrastada con OSM/Wikidata (OSM way/1245988816 (Q154116)); rumbo incierto'},
  'monumento-martir-bagdad': {nombre: 'Monumento al Mártir (Al-Shaheed)', ciudad: 'Bagdad', en: [44.4404, 33.3438], rumbo: 0, radio: 60, alto: 40,
    nota: 'posición la del catálogo de ciudades, ±150 m; rotación irrelevante'},
  // ── Abu Dabi ──
  'mezquita-sheikh-zayed': {nombre: 'Gran Mezquita Sheikh Zayed', ciudad: 'Abu Dabi', en: [54.4747, 24.4128], rumbo: 0, radio: 130, alto: 107,
    nota: 'posición la del catálogo de ciudades, ±60 m; sala de oraciones al norte del patio; rumbo incierto'},
  // ── Doha ──
  'torre-doha': {nombre: 'Torre Doha', ciudad: 'Doha', en: [51.531, 25.322], rumbo: 0, radio: 40, alto: 238,
    nota: 'posición la del catálogo de ciudades, ±400 m; torre cilíndrica: el rumbo no importa; planta de revolución (simétrica): el rumbo no cambia nada, se deja 0 a propósito'},
  // ── Kuwait ──
  'torres-kuwait': {nombre: 'Torres de Kuwait', ciudad: 'Kuwait', en: [48.0026, 29.3895], rumbo: 0, radio: 100, alto: 187,
    nota: 'posición la del catálogo de ciudades, ±60 m; torres alineadas de oeste a este; rumbo incierto'},
  // ── Tel Aviv ──
  'torres-azrieli': {nombre: 'Torres Azrieli', ciudad: 'Tel Aviv', en: [34.792, 32.0745], rumbo: 0, radio: 90, alto: 187,
    nota: 'posición la del catálogo de ciudades, ±60 m; orden y rumbo de las tres torres incierto'},
  // ── Beirut ──
  'mezquita-mohammad-al-amin': {nombre: 'Mezquita Mohammad al-Amin', ciudad: 'Beirut', en: [35.506369, 33.894969], rumbo: 0, radio: 70, alto: 72,
    nota: 'posición la del catálogo de ciudades, ±30 m; rumbo incierto'},
  // ── Damasco ──
  'mezquita-omeya': {nombre: 'Gran Mezquita de los Omeyas', ciudad: 'Damasco', en: [36.3066, 33.5116], rumbo: 175, radio: 100, alto: 80,
    nota: 'posición la del catálogo de ciudades, ±60 m; sala de oraciones al sur del patio; rumbo 175° del contorno de OSM en OpenFreeMap (scripts/monumentos-mas/rumbos.mjs: eje largo de OSM; sentido de la fachada ±180°)'},
  // ── Ammán ──
  'teatro-romano-amman': {nombre: 'Teatro romano de Ammán', ciudad: 'Ammán', en: [35.9395, 31.951757], rumbo: 0, radio: 60, alto: 17.6,
    nota: 'posición la del catálogo de ciudades, ±60 m; centro de la caja del modelo a 6 m del punto del catálogo; graderío hacia el sur sobre la ladera; alto del modelo estimado; rumbo incierto'},
  // ── Ankara ──
  atakule: {nombre: 'Atakule', ciudad: 'Ankara', en: [32.857, 39.886], rumbo: 0, radio: 30, alto: 125,
    nota: 'posición la del catálogo de ciudades, ±120 m; torre de fuste cilíndrico: el rumbo no importa'},
  // ── Bakú ──
  'flame-towers': {nombre: 'Flame Towers', ciudad: 'Bakú', en: [49.826458, 40.359956], rumbo: 49, radio: 100, alto: 182,
    nota: 'posición la del catálogo de ciudades, ±84 m; centro de la caja del modelo a 4 m del punto del catálogo; las tres torres se disponen de oeste a este (orden y rumbo estimados); rumbo 49° del contorno de OSM en OpenFreeMap (scripts/monumentos-mas/rumbos.mjs: eje largo de OSM; sentido de la fachada ±180°)'},
  // ── Taskent ──
  'torre-tv-tashkent': {nombre: 'Torre de televisión de Taskent', ciudad: 'Taskent', en: [69.285, 41.346], rumbo: 0, radio: 40, alto: 375,
    nota: 'posición la del catálogo de ciudades, ±150 m; torre de fuste cilíndrico: el rumbo no importa'},
  // ── San Petersburgo ──
  'lakhta-center': {nombre: 'Lakhta Center', ciudad: 'San Petersburgo', en: [30.1782, 59.9871], rumbo: 75, radio: 40, alto: 462,
    nota: 'posición contrastada con OSM/Wikidata (OSM relation/18102137 (Q4255374)); rumbo 75° del contorno de OSM en OpenFreeMap (scripts/monumentos-mas/rumbos.mjs: lados de OSM; planta casi cuadrada, ±90°)'},
  'salvador-sangre-derramada': {nombre: 'Iglesia del Salvador sobre la Sangre Derramada', ciudad: 'San Petersburgo', en: [30.3289, 59.94], rumbo: 0, radio: 50, alto: 53,
    nota: 'posición la del catálogo de ciudades, ±60 m; campanario al oeste, ábsides al este; rumbo incierto ±10°; alto del modelo (53 m medidos; la ficha cita 81 m)'},
  hermitage: {nombre: 'Palacio de Invierno (Hermitage)', ciudad: 'San Petersburgo', en: [30.3146, 59.939692], rumbo: 0, radio: 120, alto: 47.5,
    nota: 'posición contrastada con OSM/Wikidata (OSM relation/8092294 (Q132783)); centro de la caja del modelo a 12 m del punto del catálogo; fachada principal al sur, a la plaza del Palacio (con la Columna de Alejandro); rumbo incierto ±15°'},
  // ── Kiev ──
  'santa-sofia-kiev': {nombre: 'Catedral de Santa Sofía', ciudad: 'Kiev', en: [30.5144, 50.4529], rumbo: 0, radio: 70, alto: 76,
    nota: 'posición la del catálogo de ciudades, ±60 m; ábsides al este; rumbo incierto ±10°'},
  'madre-patria': {nombre: 'Monumento Madre Patria', ciudad: 'Kiev', en: [30.5631, 50.4265], rumbo: 0, radio: 40, alto: 102,
    nota: 'posición la del catálogo de ciudades, ±60 m; estatua de frente al sur; rumbo incierto ±15°; rumbo 0 a propósito: el contorno de OSM (54°, cada 90°) es la plataforma, no la estatua, y no hay fuente libre fiable del sentido de la mirada'},
  // ── Minsk ──
  'biblioteca-nacional-bielorrusia': {nombre: 'Biblioteca Nacional de Bielorrusia', ciudad: 'Minsk', en: [27.646, 53.931], rumbo: 0, radio: 70, alto: 88,
    nota: 'posición la del catálogo de ciudades, ±150 m; poliedro sobre zócalo; rumbo incierto; alto del modelo (88 m medidos; la ficha cita 72.6 m)'},
  // ── Varsovia ──
  'palacio-cultura': {nombre: 'Palacio de la Cultura y la Ciencia', ciudad: 'Varsovia', en: [21.0067, 52.2318], rumbo: 0, radio: 100, alto: 237,
    nota: 'posición la del catálogo de ciudades, ±60 m; patio de honor abierto al sur; rumbo incierto ±10°'},
  // ── Praga ──
  'puente-carlos': {nombre: 'Puente de Carlos', ciudad: 'Praga', en: [14.4114, 50.0865], rumbo: 0, radio: 60, alto: 52,
    nota: 'posición la del catálogo de ciudades, ±60 m; eje este-oeste con la torre de la Ciudad Vieja a la derecha (+x); rumbo ±5°'},
  // ── Viena ──
  'noria-prater': {nombre: 'Noria del Prater (Riesenrad)', ciudad: 'Viena', en: [16.3958, 48.2166], rumbo: 13, radio: 40, alto: 64.75,
    nota: 'posición la del catálogo de ciudades, ±60 m; plano de la rueda en x-z (eje norte-sur); rumbo incierto; rumbo 13°: eje largo del contorno de OSM en OpenFreeMap a 103° (scripts/monumentos-mas/rumbos.mjs), el plano de la rueda casi este-oeste como dice esta nota, ±10°'},
  'catedral-san-esteban': {nombre: 'Catedral de San Esteban', ciudad: 'Viena', en: [16.373116, 48.2085], rumbo: 36, radio: 70, alto: 136.4,
    nota: 'posición la del catálogo de ciudades, ±60 m; centro de la caja del modelo a 1 m del punto del catálogo; nave al este y fachada al oeste: eje de su contorno de OSM en OpenFreeMap a 126° (scripts/monumentos-mas/rumbos.mjs), coro hacia el estesureste, ±5°'},
  // ── Budapest ──
  'parlamento-budapest': {nombre: 'Parlamento de Hungría', ciudad: 'Budapest', en: [19.0457, 47.5071], rumbo: 270, radio: 150, alto: 96,
    nota: 'posición la del catálogo de ciudades, ±60 m; fachada del Danubio al este (−y del modelo); rumbo ±5°'},
  // ── Bucarest ──
  'palacio-parlamento-bucarest': {nombre: 'Palacio del Parlamento', ciudad: 'Bucarest', en: [26.0875, 44.4275], rumbo: 4, radio: 160, alto: 84,
    nota: 'posición la del catálogo de ciudades, ±60 m; fachada principal al sur; rumbo 4° del contorno de OSM en OpenFreeMap (scripts/monumentos-mas/rumbos.mjs: lados de OSM, el más cercano a la orientación de la nota)'},
  // ── Belgrado ──
  'templo-san-sava': {nombre: 'Templo de San Sava', ciudad: 'Belgrado', en: [20.4686, 44.7981], rumbo: 0, radio: 80, alto: 82,
    nota: 'posición la del catálogo de ciudades, ±60 m; rumbo incierto'},
  // ── Dublín ──
  'spire-dublin': {nombre: 'The Spire', ciudad: 'Dublín', en: [-6.2603, 53.3498], rumbo: 0, radio: 8, alto: 120,
    nota: 'posición contrastada con OSM/Wikidata (OSM way/96578181 (Q1134365)); aguja: el rumbo no importa; planta de revolución (simétrica): el rumbo no cambia nada, se deja 0 a propósito'},
  // ── Ámsterdam ──
  rijksmuseum: {nombre: 'Rijksmuseum', ciudad: 'Ámsterdam', en: [4.8852, 52.36], rumbo: 0, radio: 100, alto: 49,
    nota: 'posición la del catálogo de ciudades, ±60 m; fachada principal al sur (jardín); rumbo incierto'},
  // ── Ginebra ──
  'jet-eau': {nombre: 'Jet d’Eau', ciudad: 'Ginebra', en: [6.155287, 46.207014], rumbo: 315, radio: 30, alto: 140,
    nota: 'posición la del catálogo de ciudades, ±60 m; centro de la caja del modelo a 45 m del punto del catálogo; el chorro cae 45 m al este del centro de la caja; escollera hacia el suroeste (rumbo incierto ±20°)'},
  // ── Lisboa ──
  'torre-belem': {nombre: 'Torre de Belém', ciudad: 'Lisboa', en: [-9.2159, 38.6916], rumbo: 0, radio: 30, alto: 43,
    nota: 'posición la del catálogo de ciudades, ±60 m; baluarte hacia el norte (el río), torre a la orilla; rumbo incierto ±15°; alto del modelo (43 m medidos; la ficha cita 35 m)'},
  'cristo-rei': {nombre: 'Cristo Rei', ciudad: 'Lisboa', en: [-9.1711, 38.6786], rumbo: 0, radio: 22, alto: 110,
    nota: 'posición la del catálogo de ciudades, ±60 m; fachada principal al sur; rumbo incierto'},
  // ── Estocolmo ──
  'ayuntamiento-estocolmo': {nombre: 'Ayuntamiento de Estocolmo', ciudad: 'Estocolmo', en: [18.0548, 59.327648], rumbo: 173, radio: 90, alto: 106,
    nota: 'posición la del catálogo de ciudades, ±60 m; centro de la caja del modelo a 17 m del punto del catálogo; patio abierto al lago al sur; rumbo 173° del contorno de OSM en OpenFreeMap (scripts/monumentos-mas/rumbos.mjs: eje largo de OSM; sentido de la fachada ±180°)'},
  // ── Copenhague ──
  christiansborg: {nombre: 'Palacio de Christiansborg', ciudad: 'Copenhague', en: [12.579053, 55.675716], rumbo: 0, radio: 100, alto: 106,
    nota: 'posición la del catálogo de ciudades, ±68 m; rumbo incierto'},
  // ── Helsinki ──
  'catedral-helsinki': {nombre: 'Catedral de Helsinki', ciudad: 'Helsinki', en: [24.9522, 60.1704], rumbo: 0, radio: 60, alto: 62,
    nota: 'posición la del catálogo de ciudades, ±60 m; escalinata al sur, a la plaza del Senado; altura a la cruz del modelo (la ficha cita 80 m)'},
  // ── Lagos ──
  'teatro-nacional-lagos': {nombre: 'Teatro Nacional de Nigeria', ciudad: 'Lagos', en: [3.369492, 6.476477], rumbo: 0, radio: 100, alto: 31,
    nota: 'posición de OSM (way 217574079, amenity=theatre, Nominatim 09-11), ±20 m (antes la del catálogo de ciudades, a ~840 m al este, ' +
      'en un descampado); planta circular: el rumbo no importa'},
  // ── Kinsasa ──
  'torre-limete': {nombre: 'Torre de Limete', ciudad: 'Kinsasa', en: [15.345467, -4.374384], rumbo: 0, radio: 30, alto: 210,
    nota: 'posición de OSM (way 57890331, man_made=tower, Place Échangeur), ±15 m (antes la del catálogo de ciudades, a ~1,7 km); ' +
      'torre de fuste cilíndrico: el rumbo no importa; planta de revolución (simétrica): el rumbo no cambia nada, se deja 0 a propósito'},
  // ── Johannesburgo ──
  'torre-hillbrow': {nombre: 'Torre Hillbrow', ciudad: 'Johannesburgo', en: [28.049, -26.1906], rumbo: 0, radio: 30, alto: 269,
    nota: 'posición la del catálogo de ciudades, ±60 m; torre de fuste cilíndrico: el rumbo no importa; planta de revolución (simétrica): el rumbo no cambia nada, se deja 0 a propósito'},
  // ── Ciudad del Cabo ──
  'castillo-buena-esperanza': {nombre: 'Castillo de Buena Esperanza', ciudad: 'Ciudad del Cabo', en: [18.4276, -33.9258], rumbo: 4, radio: 115, alto: 22,
    nota: 'posición la del catálogo de ciudades, ±60 m; puerta al norte; alto del modelo (torre de la campana); rumbo 4° del contorno de OSM en OpenFreeMap (scripts/monumentos-mas/rumbos.mjs: lados de OSM; planta casi cuadrada, ±90°)'},
  // ── Nairobi ──
  kicc: {nombre: 'Centro Internacional de Conferencias Kenyatta', ciudad: 'Nairobi', en: [36.8231, -1.2889], rumbo: 0, radio: 60, alto: 105,
    nota: 'posición la del catálogo de ciudades, ±60 m; torre al oeste y sala cónica al este del conjunto; rumbo incierto'},
  // ── Adís Abeba ──
  'sede-union-africana': {nombre: 'Centro de Conferencias de la Unión Africana', ciudad: 'Adís Abeba', en: [38.7449, 9.0049], rumbo: 0, radio: 100, alto: 99.9,
    nota: 'posición la del catálogo de ciudades, ±150 m; rumbo incierto'},
  // ── Casablanca ──
  'mezquita-hassan-ii': {nombre: 'Mezquita Hassan II', ciudad: 'Casablanca', en: [-7.6327, 33.6083], rumbo: 3, radio: 130, alto: 210,
    nota: 'posición contrastada con OSM/Wikidata (OSM relation/6002963 (Q41346)); alminar al noroeste de la sala; rumbo 3° del contorno de OSM en OpenFreeMap (scripts/monumentos-mas/rumbos.mjs: eje largo de OSM; sentido de la fachada ±180°)'},
  // ── Argel ──
  'maqam-echahid': {nombre: 'Monumento a los Mártires (Maqam Echahid)', ciudad: 'Argel', en: [3.07, 36.746], rumbo: 0, radio: 55, alto: 92,
    nota: 'posición la del catálogo de ciudades, ±300 m; tres hojas a 120°; rumbo incierto'},
  'gran-mezquita-argel': {nombre: 'Gran Mezquita de Argel', ciudad: 'Argel', en: [3.138, 36.734], rumbo: 0, radio: 180, alto: 265,
    nota: 'posición la del catálogo de ciudades, ±300 m; alminar al sureste del patio; rumbo incierto'},
  // ── Los Ángeles ──
  'letrero-hollywood': {nombre: 'Letrero de Hollywood', ciudad: 'Los Ángeles', en: [-118.3217, 34.134082], rumbo: 0, radio: 30, alto: 23,
    nota: 'posición la del catálogo de ciudades, ±60 m; centro de la caja del modelo a 2 m del punto del catálogo; letras de cara al sur; rumbo incierto ±10°; sobre el monte Lee (usa el terreno 3D)'},
  'us-bank-tower': {nombre: 'U.S. Bank Tower', ciudad: 'Los Ángeles', en: [-118.2541, 34.0511], rumbo: 0, radio: 45, alto: 310,
    nota: 'posición contrastada con OSM/Wikidata (OSM way/23973401 (Q57900)); rumbo incierto'},
  // ── Houston ──
  'jpmorgan-chase-tower': {nombre: 'JPMorgan Chase Tower', ciudad: 'Houston', en: [-95.363889, 29.760556], rumbo: 0, radio: 45, alto: 305,
    nota: 'posición la del catálogo de ciudades, ±30 m; rumbo incierto'},
  // ── Vancouver ──
  'canada-place': {nombre: 'Canada Place', ciudad: 'Vancouver', en: [-123.110862, 49.2888], rumbo: 148, radio: 100, alto: 90,
    nota: 'posición la del catálogo de ciudades, ±60 m; centro de la caja del modelo a 10 m del punto del catálogo; muelle de 400 m hacia el noreste; rumbo 148° del contorno de OSM en OpenFreeMap (scripts/monumentos-mas/rumbos.mjs: eje largo de OSM; sentido de la fachada ±180°)'},
  // ── La Habana ──
  'capitolio-habana': {nombre: 'Capitolio de La Habana', ciudad: 'La Habana', en: [-82.3594, 23.1352], rumbo: 259, radio: 120, alto: 92,
    nota: 'posición la del catálogo de ciudades, ±60 m; eje largo de su contorno de OSM en OpenFreeMap a 169° (casi norte-sur, scripts/monumentos-mas/rumbos.mjs): la fachada con la escalinata (−y) mira al este, al Paseo del Prado (antes, de memoria, «al sur»), ±5°'},
  // ── Bogotá ──
  'torre-colpatria': {nombre: 'Torre Colpatria', ciudad: 'Bogotá', en: [-74.07, 4.6113], rumbo: 0, radio: 45, alto: 196,
    nota: 'posición la del catálogo de ciudades, ±120 m; rumbo incierto'},
  // ── Lima ──
  'huaca-pucllana': {nombre: 'Huaca Pucllana', ciudad: 'Lima', en: [-77.0337, -12.110927], rumbo: 0, radio: 110, alto: 25,
    nota: 'posición la del catálogo de ciudades, ±120 m; centro de la caja del modelo a 3 m del punto del catálogo; rampa de acceso al sur; rumbo incierto ±15°'},
  // ── Caracas ──
  'torres-parque-central': {nombre: 'Torres de Parque Central', ciudad: 'Caracas', en: [-66.900747, 10.498325], rumbo: 20, radio: 175, alto: 225,
    nota: 'punto medio entre la Torre Oeste (OSM way 601178803, [-66,901993, 10,498769]) y la Torre Este (way 601165340, ' +
      '[-66,899503, 10,497881]), ±20 m (antes el del catálogo de ciudades, a ~270 m); las torres, a 290 m una de otra, en el eje +x ' +
      'del modelo (rumbo 110° → rumbo del +y 20°, ±3°)'},
  // ── Santiago de Chile ──
  'gran-torre-santiago': {nombre: 'Gran Torre Santiago', ciudad: 'Santiago de Chile', en: [-70.6064, -33.417], rumbo: 0, radio: 45, alto: 300,
    nota: 'posición contrastada con OSM/Wikidata (OSM way/1179710949 (Q1542408)); rumbo incierto'},
  // ── São Paulo ──
  masp: {nombre: 'MASP', ciudad: 'São Paulo', en: [-46.6559, -23.5614], rumbo: 0, radio: 55, alto: 14,
    nota: 'posición la del catálogo de ciudades, ±60 m; vano libre de 74 m a lo largo de la avenida Paulista; rumbo incierto ±10°'},
  'edificio-copan': {nombre: 'Edificio Copan', ciudad: 'São Paulo', en: [-46.6445, -23.5465], rumbo: 0, radio: 80, alto: 115,
    nota: 'posición contrastada con OSM/Wikidata (OSM way/8100248 (Q632566)); planta en S; rumbo incierto ±10°'},
  // ── Brasilia ──
  'catedral-brasilia': {nombre: 'Catedral de Brasilia', ciudad: 'Brasilia', en: [-47.8756, -15.7983], rumbo: 0, radio: 60, alto: 40,
    nota: 'posición la del catálogo de ciudades, ±60 m; planta circular: el rumbo no importa; planta de revolución (simétrica): el rumbo no cambia nada, se deja 0 a propósito'},
  'congreso-nacional-brasil': {nombre: 'Congreso Nacional', ciudad: 'Brasilia', en: [-47.8641, -15.799721], rumbo: 0, radio: 150, alto: 100,
    nota: 'posición la del catálogo de ciudades, ±60 m; centro de la caja del modelo a 9 m del punto del catálogo; cúpulas al sur y torres al norte; rumbo incierto ±10°'},
  // ── Melbourne ──
  'eureka-tower': {nombre: 'Eureka Tower', ciudad: 'Melbourne', en: [144.9645, -37.8215], rumbo: 0, radio: 40, alto: 297.3,
    nota: 'posición la del catálogo de ciudades, ±60 m; rumbo incierto'},
  // ── Auckland ──
  'sky-tower': {nombre: 'Sky Tower', ciudad: 'Auckland', en: [174.7622, -36.8484], rumbo: 0, radio: 40, alto: 328,
    nota: 'posición la del catálogo de ciudades, ±60 m; fuste cilíndrico: el rumbo no importa; planta de revolución (simétrica): el rumbo no cambia nada, se deja 0 a propósito'},
  // ── Las que faltaban (src/monumentos-mas-faltan.ts): posiciones contrastadas con OSM (Nominatim, WGS84) ──
  'monumento-rizal': {nombre: 'Monumento a Rizal', ciudad: 'Manila', en: [120.977011, 14.581793], rumbo: 90, radio: 25, alto: 12.7,
    nota: 'posición contrastada con OSM (relation/18787903, Q7339077: el pilón en [120,977026, 14,581793]); el centro de la caja del modelo ' +
      'cae 1,6 m al sur del pilón; fachada con la estatua al oeste (−y del modelo), orientación incierta'},
  'hotel-corinthia-jartum': {nombre: 'Hotel Corinthia (el Huevo)', ciudad: 'Jartum', en: [32.513525, 15.606518], rumbo: 76, radio: 60, alto: 77,
    nota: 'posición contrastada con OSM (node/6010786251, el hotel; Wikipedia 15°36′23″N 32°30′49″E), ±30 m; el río queda al norte (+y del modelo), ' +
      '; el zócalo y la marquesina se reducen a una losa; rumbo 76° del contorno de OSM en OpenFreeMap (scripts/monumentos-mas/rumbos.mjs: eje largo de OSM; sentido de la fachada ±180°)'},
  'renacimiento-africano': {nombre: 'Monumento al Renacimiento Africano', ciudad: 'Dakar', en: [-17.494947, 14.72214], rumbo: 90, radio: 40, alto: 49,
    incluyeTerreno: 3, nota: 'posición contrastada con OSM (way/164457299, Q470763: el zócalo en [-17,494965, 14,72214]); sobre la colina de ' +
      'Les Mamelles (≈ 100 m: usa el terreno 3D); mira al oeste, al Atlántico (−y del modelo), rumbo incierto ±20°'},
  'freedom-tower': {nombre: 'Freedom Tower', ciudad: 'Miami', en: [-80.189714, 25.780312], rumbo: 270, radio: 60, alto: 79,
    nota: 'posición contrastada con OSM (way/290629021, Q1453542), ±15 m; fachada principal al este, a Biscayne Boulevard (−y del modelo), ' +
      'rumbo incierto ±5°'},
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
  // Hitos del catálogo de ciudades con modelo en src/monumentos-asia-africa.ts bajo otra clave.
  'hotel-ryugyong': 'ryugyong', 'banco-china-hk': 'bank-of-china', 'cupula-roca': 'cupula-de-la-roca', 'puerta-india-delhi': 'india-gate',
  partenon: 'acropolis-partenon',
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
