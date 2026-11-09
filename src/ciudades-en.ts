// Galería de ciudades en inglés (encargo F, parte 3): país, monumentos y nombre de la ciudad cuando la interfaz está en
// inglés. La ciudad ya trae `nombre_en` (public/data/ciudades.json); los monumentos con modelo 3D toman el nombre revisado
// del catálogo (src/catalogo3d-en.json) y el resto, esta tabla (nombre en inglés de uso común; los que ya son nombres
// propios en inglés o en el idioma local no están: se quedan igual).
import {NOMBRES_EN} from './catalogo3d-en';
import type {Ciudad, HitoCiudad} from './ciudades';

export const PAISES_EN: Record<string, string> = {
  Japón: 'Japan', 'Corea del Sur': 'South Korea', 'Corea del Norte': 'North Korea', 'Hong Kong (China)': 'Hong Kong (China)',
  Taiwán: 'Taiwan', Singapur: 'Singapore', Tailandia: 'Thailand', Filipinas: 'Philippines', Malasia: 'Malaysia', Pakistán: 'Pakistan',
  Bangladés: 'Bangladesh', Afganistán: 'Afghanistan', Irán: 'Iran', Irak: 'Iraq', 'Arabia Saudí': 'Saudi Arabia',
  'Emiratos Árabes Unidos': 'United Arab Emirates', Catar: 'Qatar', Líbano: 'Lebanon', Siria: 'Syria', Jordania: 'Jordan', Turquía: 'Türkiye',
  Azerbaiyán: 'Azerbaijan', Uzbekistán: 'Uzbekistan', Rusia: 'Russia', Ucrania: 'Ukraine', Bielorrusia: 'Belarus', Polonia: 'Poland',
  Alemania: 'Germany', Chequia: 'Czechia', Hungría: 'Hungary', Rumanía: 'Romania', Grecia: 'Greece', Italia: 'Italy', Francia: 'France',
  'Reino Unido': 'United Kingdom', Irlanda: 'Ireland', 'Países Bajos': 'Netherlands', Bélgica: 'Belgium', Suiza: 'Switzerland', España: 'Spain',
  Suecia: 'Sweden', Dinamarca: 'Denmark', Finlandia: 'Finland', Egipto: 'Egypt', 'R. D. del Congo': 'DR Congo', Sudáfrica: 'South Africa',
  Kenia: 'Kenya', Etiopía: 'Ethiopia', Marruecos: 'Morocco', Argelia: 'Algeria', Sudán: 'Sudan', 'Estados Unidos': 'United States',
  Canadá: 'Canada', México: 'Mexico', Perú: 'Peru', Brasil: 'Brazil', 'Nueva Zelanda': 'New Zealand',
};

/** Monumentos sin modelo 3D (o con nombre propio distinto en la ciudad): español → inglés. */
export const HITOS_EN: Record<string, string> = {
  'Torre de Tokio': 'Tokyo Tower', 'Cruce de Shibuya': 'Shibuya Crossing', 'Templo Sensō-ji': 'Sensō-ji Temple',
  'Edificio del Gobierno Metropolitano': 'Tokyo Metropolitan Government Building', 'Palacio Gyeongbokgung': 'Gyeongbokgung Palace',
  'Torre N de Seúl': 'N Seoul Tower', 'Cheong Wa Dae (Casa Azul)': 'Cheong Wa Dae (Blue House)', 'Plaza Kim Il-sung': 'Kim Il-sung Square',
  'Estadio Primero de Mayo (Rungrado)': 'May Day Stadium (Rungrado)', 'Ciudad Prohibida': 'Forbidden City', 'Plaza de Tiananmén': 'Tiananmen Square',
  'Sede de la CCTV': 'CCTV Headquarters', 'Estadio Nacional (Nido de Pájaro)': "National Stadium (Bird's Nest)", 'Torre Perla Oriental': 'Oriental Pearl Tower',
  'El Bund': 'The Bund', 'Centro Cívico de Shenzhen': 'Shenzhen Civic Center', 'Torre China Resources (Bahía de Shenzhen)': 'China Resources Tower (Shenzhen Bay)',
  'Pico Victoria': 'Victoria Peak', 'Torre del Reloj de Tsim Sha Tsui': 'Tsim Sha Tsui Clock Tower', 'Ópera de Cantón': 'Guangzhou Opera House',
  'Lago del Este': 'East Lake', 'Instituto de Virología (campus Zhengdian)': 'Wuhan Institute of Virology (Zhengdian campus)',
  'Memorial de Chiang Kai-shek': 'Chiang Kai-shek Memorial Hall', 'Palacio Presidencial': 'Presidential Office Building',
  'Museo del Palacio Nacional': 'National Palace Museum', 'Jardines de la Bahía (superárboles)': 'Gardens by the Bay (Supertrees)',
  'Mezquita Istiqlal': 'Istiqlal Mosque', 'Catedral de Yakarta': 'Jakarta Cathedral', 'Rotonda Hotel Indonesia': 'Hotel Indonesia Roundabout',
  'Gran Palacio': 'Grand Palace', 'Monumento a la Democracia': 'Democracy Monument', 'Fuerte Santiago': 'Fort Santiago', 'Parque Rizal': 'Rizal Park',
  'Palacio de Malacañán': 'Malacañang Palace', 'Torre de Kuala Lumpur': 'Kuala Lumpur Tower', 'Plaza Merdeka': 'Merdeka Square',
  'Mezquita Jamek': 'Jamek Mosque', 'Lago Hoàn Kiếm': 'Hoàn Kiếm Lake', 'Templo de la Literatura': 'Temple of Literature', 'Ópera de Hanói': 'Hanoi Opera House',
  'Torre Bitexco': 'Bitexco Financial Tower', 'Palacio de la Reunificación': 'Independence Palace', 'Oficina Central de Correos': 'Saigon Central Post Office',
  'Estación Chhatrapati Shivaji': 'Chhatrapati Shivaji Terminus', 'Hotel Taj Mahal Palace': 'Taj Mahal Palace Hotel', 'Mezquita Haji Ali': 'Haji Ali Dargah',
  'Puerta de la India': 'India Gate', 'Fuerte Rojo': 'Red Fort', 'Templo del Loto': 'Lotus Temple', 'Palacio de Bangalore': 'Bangalore Palace',
  'Jardín Botánico Lalbagh': 'Lalbagh Botanical Garden', 'Templo de Dakshineswar': 'Dakshineswar Kali Temple', 'Puente Howrah': 'Howrah Bridge',
  'Mezquita Tooba': 'Tooba Mosque', 'Puerto de Karachi': 'Port of Karachi', 'Monumento de Pakistán': 'Pakistan Monument', Parlamento: 'Parliament',
  'Fuerte de Lalbagh': 'Lalbagh Fort', 'Arg (palacio presidencial)': 'Arg (presidential palace)', 'Jardines de Babur': 'Gardens of Babur',
  'Palacio de Golestán': 'Golestan Palace', 'Gran Bazar': 'Grand Bazaar', 'Espadas de Qadisiya (Arco de la Victoria)': 'Swords of Qādisīyah (Victory Arch)',
  'Zona Verde (Zona Internacional)': 'Green Zone (International Zone)', 'Torre Al Faisaliyah': 'Al Faisaliyah Tower', 'Fuerte Masmak': 'Masmak Fort',
  'Distrito Financiero Rey Abdalá': 'King Abdullah Financial District', 'Marco de Dubái': 'Dubai Frame', 'Museo del Futuro': 'Museum of the Future',
  'Louvre Abu Dabi': 'Louvre Abu Dhabi', 'Museo Nacional de Qatar': 'National Museum of Qatar', 'Museo de Arte Islámico': 'Museum of Islamic Art',
  'Estadio de Lusail': 'Lusail Stadium', 'Torre de la Liberación': 'Liberation Tower', 'Torre Al Hamra': 'Al Hamra Tower', 'Gran Mezquita': 'Grand Mosque',
  'Muro de las Lamentaciones': 'Western Wall', 'Basílica del Santo Sepulcro': 'Church of the Holy Sepulchre', 'Torre de David': 'Tower of David',
  'Knéset': 'Knesset', 'Torre del Reloj de Jaffa': 'Jaffa Clock Tower', 'Plaza Rabin': 'Rabin Square', 'HaKirya (Ministerio de Defensa)': 'HaKirya (Ministry of Defence)',
  'Plaza de los Mártires': "Martyrs' Square", 'Silos del puerto (explosión de 2020)': 'Port grain silos (2020 explosion)',
  'Roca de la Paloma (Raouché)': 'Pigeon Rocks (Raouché)', 'Ciudadela de Damasco': 'Citadel of Damascus', 'Plaza de los Omeyas': 'Umayyad Square',
  'Monte Qasioun': 'Mount Qasioun', 'Ciudadela de Ammán': 'Amman Citadel', 'Mezquita del Rey Abdalá I': 'King Abdullah I Mosque',
  'Mezquita Azul': 'Blue Mosque', 'Palacio de Topkapi': 'Topkapı Palace', 'Torre de Gálata': 'Galata Tower', 'Palacio de Dolmabahçe': 'Dolmabahçe Palace',
  'Mezquita Kocatepe': 'Kocatepe Mosque', 'Castillo de Ankara': 'Ankara Castle', 'Gran Asamblea Nacional': 'Grand National Assembly',
  'Torre de la Doncella': "Maiden's Tower", 'Centro Heydar Aliyev': 'Heydar Aliyev Center', 'Palacio de los Shirvanshah': 'Palace of the Shirvanshahs',
  'Plaza Amir Timur': 'Amir Timur Square', 'Complejo Hast Imam': 'Hast Imam Complex', 'Plaza de la Independencia': 'Independence Square',
  'Plaza Roja': 'Red Square', 'Catedral de San Basilio': "St Basil's Cathedral", 'Torre Federación (Moscow City)': 'Federation Tower (Moscow City)',
  'Universidad Estatal de Moscú': 'Moscow State University', 'Catedral de Cristo Salvador': 'Cathedral of Christ the Saviour',
  'Catedral de San Isaac': "St Isaac's Cathedral", 'Fortaleza de Pedro y Pablo': 'Peter and Paul Fortress',
  'Plaza de la Independencia (Maidán)': 'Independence Square (Maidan)', 'Lavra de Kiev-Pechersk': 'Kyiv Pechersk Lavra', 'Rada Suprema': 'Verkhovna Rada',
  'Isla de las Lágrimas': 'Island of Tears', 'Castillo Real': 'Royal Castle', 'Plaza del Mercado (Ciudad Vieja)': 'Old Town Market Square',
  'Palacio de Wilanów': 'Wilanów Palace', 'Torre de televisión (Fernsehturm)': 'TV Tower (Fernsehturm)', 'Castillo de Praga': 'Prague Castle',
  'Reloj astronómico': 'Astronomical Clock', 'Casa Danzante': 'Dancing House', 'Palacio de Schönbrunn': 'Schönbrunn Palace', 'Palacio Belvedere': 'Belvedere Palace',
  'Bastión de los Pescadores': "Fisherman's Bastion", 'Castillo de Buda': 'Buda Castle', 'Plaza de los Héroes': "Heroes' Square",
  'Basílica de San Esteban': "St Stephen's Basilica", 'Ateneo Rumano': 'Romanian Athenaeum', 'Arco del Triunfo': 'Arch of Triumph',
  'Plaza de la Revolución': 'Revolution Square', 'Fortaleza de Kalemegdan': 'Belgrade Fortress (Kalemegdan)', 'Asamblea Nacional': 'National Assembly',
  'Torre Belgrado (Belgrade Waterfront)': 'Belgrade Tower (Belgrade Waterfront)', 'Parlamento (plaza Syntagma)': 'Parliament (Syntagma Square)',
  'Templo de Zeus Olímpico': 'Temple of Olympian Zeus', 'Estadio Panathinaikó': 'Panathenaic Stadium', 'Monte Licabeto': 'Mount Lycabettus',
  'Panteón': 'Pantheon', 'Fontana di Trevi': 'Trevi Fountain', 'Altar de la Patria': 'Altare della Patria', "Castillo de Sant'Angelo": "Castel Sant'Angelo",
  'Torre Montparnasse': 'Montparnasse Tower', 'Big Ben (Palacio de Westminster)': 'Big Ben (Palace of Westminster)', 'Torre de Londres': 'Tower of London',
  'Palacio de Buckingham': 'Buckingham Palace', 'Catedral de San Pablo': "St Paul's Cathedral", 'Castillo de Dublín': 'Dublin Castle',
  'Catedral de San Patricio': "St Patrick's Cathedral", 'Palacio Real (plaza Dam)': 'Royal Palace (Dam Square)', 'Casa de Ana Frank': 'Anne Frank House',
  'Estación Central': 'Central Station', 'Berlaymont (Comisión Europea)': 'Berlaymont (European Commission)', 'Parlamento Europeo': 'European Parliament',
  'Palacio de las Naciones (ONU)': 'Palace of Nations (UN)', 'Catedral de San Pedro': "St Peter's Cathedral", 'Palacio Real': 'Royal Palace',
  'Museo del Prado': 'Prado Museum', 'Puerta de Alcalá': 'Puerta de Alcalá', 'Cuatro Torres (Torre Cepsa)': 'Four Towers (Torre Cepsa)',
  'Estadio Santiago Bernabéu': 'Santiago Bernabéu Stadium', 'Catedral de Barcelona': 'Barcelona Cathedral', 'Monasterio de los Jerónimos': 'Jerónimos Monastery',
  'Plaza del Comercio': 'Commerce Square', 'Castillo de San Jorge': "St George's Castle", 'Museo Vasa': 'Vasa Museum', 'La Sirenita': 'The Little Mermaid',
  'Jardines Tivoli': 'Tivoli Gardens', 'Palacio de Amalienborg': 'Amalienborg Palace', 'Catedral Uspenski': 'Uspenski Cathedral',
  'Gran Pirámide de Guiza': 'Great Pyramid of Giza', 'Gran Esfinge': 'Great Sphinx', 'Plaza Tahrir': 'Tahrir Square', 'Torre de El Cairo': 'Cairo Tower',
  'Ciudadela de Saladino': 'Citadel of Saladin', 'Museo Egipcio': 'Egyptian Museum', 'Plaza Tafawa Balewa': 'Tafawa Balewa Square',
  'Palacio del Pueblo': "People's Palace", 'Bulevar del 30 de Junio': '30 June Boulevard', 'Estadio de los Mártires': 'Stade des Martyrs',
  'Torres de Orlando (Soweto)': 'Orlando Towers (Soweto)', 'Montaña de la Mesa': 'Table Mountain', 'Isla Robben': 'Robben Island',
  'Estadio de Ciudad del Cabo': 'Cape Town Stadium', 'Parque Uhuru': 'Uhuru Park', 'Plaza Meskel': 'Meskel Square',
  'Catedral de la Santísima Trinidad': 'Holy Trinity Cathedral', 'Plaza Mohammed V': 'Mohammed V Square', 'Antigua Medina': 'Old Medina',
  'Casba': 'Casbah', 'Nuestra Señora de África': 'Notre-Dame d\'Afrique', 'Confluencia de los Nilos (Al-Mogran)': 'Confluence of the Niles (Al-Mogran)',
  'Isla de Gorée': 'Gorée Island', 'Observatorio Griffith': 'Griffith Observatory', 'Muelle de Santa Mónica': 'Santa Monica Pier',
  '875 North Michigan (antiguo John Hancock)': '875 North Michigan (former John Hancock Center)', 'Pirámide Transamerica': 'Transamerica Pyramid',
  'Torre Coit': 'Coit Tower', 'Centro Espacial Johnson (NASA)': 'Johnson Space Center (NASA)', 'Puerto de Miami': 'PortMiami', Ayuntamiento: 'City Hall',
  'Zócalo (Catedral Metropolitana)': 'Zócalo (Metropolitan Cathedral)', 'Palacio de Bellas Artes': 'Palace of Fine Arts',
  'Castillo de Chapultepec': 'Chapultepec Castle', 'Castillo del Morro': 'Morro Castle', 'Catedral de La Habana': 'Havana Cathedral',
  'Plaza de Bolívar': 'Bolívar Square', 'Cerro de Monserrate': 'Monserrate', 'Museo del Oro': 'Gold Museum', 'Plaza Mayor': 'Main Square',
  'Palacio de Gobierno': 'Government Palace', 'Plaza Bolívar': 'Plaza Bolívar', 'Palacio de Miraflores': 'Miraflores Palace',
  'Cuartel de la Montaña': 'Cuartel de la Montaña', 'Palacio de La Moneda': 'La Moneda Palace', 'Plaza de Armas': 'Plaza de Armas',
  'Cerro San Cristóbal': 'San Cristóbal Hill', Obelisco: 'Obelisk', 'Congreso de la Nación': 'Palace of the Argentine National Congress',
  'Teatro Colón': 'Teatro Colón', 'Catedral de la Sé': 'São Paulo Cathedral', 'Edificio Itália': 'Edifício Itália', 'Parque Ibirapuera': 'Ibirapuera Park',
  'Pan de Azúcar': 'Sugarloaf Mountain', 'Estadio Maracaná': 'Maracanã Stadium', 'Playa de Copacabana': 'Copacabana Beach',
  'Museo del Mañana': 'Museum of Tomorrow', 'Palacio del Planalto': 'Planalto Palace', 'Palacio de la Alvorada': 'Alvorada Palace',
  'Torre de TV': 'TV Tower', 'Puente de la Bahía': 'Sydney Harbour Bridge', 'Torre de Sídney': 'Sydney Tower', 'Playa de Bondi': 'Bondi Beach',
  'Estación de Flinders Street': 'Flinders Street Station', 'Monte Eden (Maungawhau)': 'Mount Eden (Maungawhau)', 'Museo de Auckland': 'Auckland Museum',
  'Puente Rainbow': 'Rainbow Bridge',
};

const en = (s: string) => HITOS_EN[s] ?? s;

/** Nombre del monumento de una ciudad en inglés: el de la tabla, el del modelo 3D, el de Wikidata (nombre_en) o el mismo. */
export const hitoEnIngles = (h: HitoCiudad) => HITOS_EN[h.nombre] ?? (h.clave3d && NOMBRES_EN[h.clave3d]) ?? NOMBRES_EN[h.modelo] ?? h.nombre_en ?? en(h.nombre);

/** País de la ciudad en inglés. */
export const paisEnIngles = (c: Ciudad) => c.pais_nombre_en ?? (c.pais_nombre ? PAISES_EN[c.pais_nombre] ?? c.pais_nombre : c.pais);

/** Aviso de coordenadas de las ciudades de China continental (datos en español, src/ciudades.json) en inglés. */
export const avisoCoordenadasEn = (aviso?: string) => {
  if (!aviso) return aviso;
  const m = aviso.match(/^China continental: (\d+) de (\d+) hitos contrastados con OSM\/Wikidata \(WGS84\)(?:, (\d+) convertidos de GCJ-02)?; el resto, de memoria y posiblemente en GCJ-02 \(300–700 m de OSM\): incertidumbre (\d+) m\. Con teselas reales se ajustan solos a OSM \(src\/hitos-ajuste\.ts\)\.$/);
  if (!m) return aviso;
  return `Mainland China: ${m[1]} of ${m[2]} landmarks checked against OSM/Wikidata (WGS84)${m[3] ? `, ${m[3]} converted from GCJ-02` : ''}; ` +
    `the rest from memory and possibly in GCJ-02 (300–700 m off OSM): ${m[4]} m uncertainty. With real tiles they snap to OSM on their own.`;
};
