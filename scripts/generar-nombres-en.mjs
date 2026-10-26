#!/usr/bin/env node
// Nombres en inglés de las piezas del catálogo 3D (encargo F, parte 3). Lee servidor/catalogo3d.json y escribe
// src/catalogo3d-en.json ({clave: nombre_en}), que src/catalogo3d.ts carga como `nombre_en`. Traduce el paréntesis
// descriptivo («(carro de combate)» → «(main battle tank)») con la tabla DESCRIPTORES y los nombres enteros que no son
// designaciones (monumentos, piezas civiles, ejércitos de época) con NOMBRES. Las entradas que ya están en el JSON se
// conservan (están revisadas a mano): solo se añaden las piezas nuevas. Si alguna sale con palabras en español, lo dice y
// sale con código 1 para que se añada a la tabla. Uso: node scripts/generar-nombres-en.mjs [--rehacer]
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = join(RAIZ, 'src', 'catalogo3d-en.json');

/** Paréntesis descriptivos: terminología militar estándar en inglés (glosario OTAN / Jane's). */
export const DESCRIPTORES = {
  'lanzador': 'launcher', 'cañón antiaéreo': 'anti-aircraft gun', 'misil de crucero': 'cruise missile', 'misil hipersónico': 'hypersonic missile',
  'balístico antibuque': 'anti-ship ballistic missile', 'misil balístico': 'ballistic missile',
  'misil intercontinental': 'ICBM', 'misil de crucero supersónico': 'supersonic cruise missile',
  'misil balístico de alcance intermedio': 'intermediate-range ballistic missile',
  'misil balístico de alcance medio': 'medium-range ballistic missile', 'lanzador con contenedor': 'canister launcher',
  'misil antibuque': 'anti-ship missile', 'lanzador costero': 'coastal launcher', 'misil intercontinental pesado': 'heavy ICBM',
  'lanzamiento desde silo': 'silo launch', 'misil balístico táctico': 'tactical ballistic missile',
  'misil balístico de precisión': 'precision strike missile', 'misil de crucero furtivo': 'stealth cruise missile',
  'misil antiaéreo y antibuque': 'surface-to-air and anti-ship missile', 'misil con planeador hipersónico': 'hypersonic glide vehicle missile',
  'misil antibuque hipersónico': 'hypersonic anti-ship missile', 'carro de combate': 'main battle tank',
  'antiaéreo autopropulsado': 'self-propelled anti-aircraft gun', 'carro de combate, silueta genérica': 'main battle tank, generic silhouette',
  'vehículo de combate de infantería': 'infantry fighting vehicle', 'blindado de ruedas': 'wheeled armoured vehicle',
  'obús autopropulsado': 'self-propelled howitzer', 'carro ligero': 'light tank', 'carro medio': 'medium tank',
  'carro de apoyo': 'fire-support tank', 'transporte blindado': 'armoured personnel carrier',
  'transporte blindado pesado': 'heavy armoured personnel carrier', 'vehículo de apoyo a carros': 'tank support fighting vehicle',
  'obús autopropulsado, familia M109': 'self-propelled howitzer, M109 family',
  'cañón autopropulsado de 170 mm': '170 mm self-propelled gun', 'obús sobre ruedas': 'wheeled self-propelled howitzer',
  'lanzacohetes termobárico': 'thermobaric rocket launcher', 'lanzacohetes múltiple': 'multiple rocket launcher',
  'lanzacohetes de gran calibre': 'long-range multiple rocket launcher', 'lanzacohetes de 600 mm': '600 mm rocket launcher',
  'destructor': 'destroyer', 'fragata': 'frigate', 'destructor Aegis': 'Aegis destroyer', 'corbeta': 'corvette',
  'fragata Moudge': 'Moudge-class frigate', 'portaaviones': 'aircraft carrier', 'portaaviones ligero': 'light aircraft carrier',
  'buque de asalto': 'amphibious assault ship', 'submarino nuclear lanzamisiles': 'nuclear ballistic missile submarine',
  'submarino nuclear de ataque': 'nuclear attack submarine', 'submarino lanzamisiles': 'ballistic missile submarine',
  'submarino convencional': 'diesel-electric submarine', 'buque de proyección estratégica': 'landing helicopter dock',
  'fragata Aegis': 'Aegis frigate', 'corbeta furtiva': 'stealth corvette', 'submarino AIP': 'AIP submarine',
  'corbeta catamarán': 'catamaran corvette', 'submarino': 'submarine', 'minisubmarino': 'midget submarine',
  'dron naval': 'naval drone', 'caza furtivo': 'stealth fighter', 'caza': 'fighter', 'caza biplaza': 'two-seat fighter',
  'bombardero estratégico': 'strategic bomber', 'bombardero': 'bomber', 'caza ligero': 'light fighter',
  'interceptor': 'interceptor', 'EX/SA/I/J/K, caza pesado': 'EX/SA/I/J/K, heavy fighter',
  'caza de superioridad aérea, Japón': 'air superiority fighter, Japan', 'caza polivalente': 'multirole fighter',
  'caza de ataque': 'strike fighter', 'caza embarcado': 'carrier-based fighter', 'caza 4,5 gen.': '4.5-generation fighter',
  'bombardero furtivo': 'stealth bomber', 'avión cisterna': 'aerial refuelling tanker', 'alerta temprana': 'airborne early warning',
  'helicóptero de ataque': 'attack helicopter', 'helicóptero de transporte': 'transport helicopter',
  'helicóptero utilitario': 'utility helicopter', 'helicóptero de carga': 'heavy-lift helicopter',
  'helicóptero de ataque ligero': 'light attack helicopter', 'dron armado': 'armed drone', 'dron de ataque pesado': 'heavy strike drone',
  'dron de reconocimiento estratégico': 'strategic reconnaissance drone', 'dron MALE': 'MALE drone', 'dron armado pesado': 'heavy armed drone',
  'dron de reconocimiento': 'reconnaissance drone', 'munición merodeadora': 'loitering munition',
  'cañones y misiles antiaéreos': 'gun-missile air defence system', 'defensa antiaérea de corto alcance': 'short-range air defence system',
  'vehículo de exploración': 'reconnaissance vehicle', 'vehículo de combate 8×8': '8×8 fighting vehicle',
  'transporte blindado 6×6': '6×6 armoured personnel carrier', 'vehículo protegido 4×4': '4×4 protected vehicle',
  'vehículo ligero protegido 4×4': '4×4 light protected vehicle', 'transporte blindado 4×4': '4×4 armoured personnel carrier',
  'obús sobre camión': 'truck-mounted howitzer', 'lanzador de CAMM': 'CAMM launcher', 'defensa antiaérea': 'air defence system',
  'fragata antiaérea': 'air-defence frigate', 'fragata furtiva': 'stealth frigate', 'portahelicópteros': 'helicopter carrier',
  'buque de asalto anfibio': 'amphibious assault ship', 'lancha lanzamisiles': 'missile boat', 'corbeta lanzamisiles': 'missile corvette',
  'entrenador y caza ligero': 'trainer and light fighter', 'transporte y cisterna': 'transport and tanker', 'ataque ligero': 'light attack',
  'caza bombardero': 'fighter-bomber', 'dron de combate': 'combat drone', 'dron táctico': 'tactical drone',
  'helicóptero de asalto': 'assault helicopter', 'blindado 8×8': '8×8 armoured vehicle', 'blindado 6×6': '6×6 armoured vehicle',
  'blindado MRAP 4×4': '4×4 MRAP vehicle', 'cazacarros 8×8': '8×8 tank destroyer', 'lanzador de 11 ejes': '11-axle launcher',
  'lanzador de 9 ejes': '9-axle launcher', 'lanzador de 8 ejes': '8-axle launcher',
};

/** Nombres enteros (monumentos, civiles, época, genéricas): nombre en inglés de uso común. */
export const NOMBRES = {
  // Defensa y lanzadores con texto propio
  'Radar 92N6E (S-400)': '92N6E radar (S-400)', 'Radar Patriot AN/MPQ-65': 'Patriot AN/MPQ-65 radar',
  'HIMARS M142': 'M142 HIMARS', 'Kaga, clase Izumo (portaaviones ligero)': 'Kaga, Izumo class (light aircraft carrier)',
  'Clase Maya (destructor Aegis)': 'Maya class (Aegis destroyer)', 'Sejong el Grande KDX-III (destructor Aegis)': 'Sejong the Great KDX-III (Aegis destroyer)',
  'Tipo 12 mejorado (misil de crucero)': 'Type 12 improved (cruise missile)', 'Enjambre de lanchas rápidas del CGRI': 'IRGC fast attack craft swarm',
  'F-14 Tomcat iraní (interceptor)': 'Iranian F-14 Tomcat (interceptor)', 'Honda de David (lanzador)': "David's Sling (launcher)",
  'Poprad con misiles Piorun (defensa antiaérea)': 'Poprad with Piorun missiles (air defence system)',
  'Molniya, proyecto 12418 (corbeta lanzamisiles)': 'Molniya, Project 12418 (missile corvette)',
  'Suffren, clase Barracuda (submarino nuclear de ataque)': 'Suffren, Barracuda class (nuclear attack submarine)',
  'Clase Invincible, Type 218SG (submarino AIP)': 'Invincible class, Type 218SG (AIP submarine)',
  'Gamal Abdel Nasser, clase Mistral (buque de asalto)': 'Gamal Abdel Nasser, Mistral class (amphibious assault ship)',
  'Cúpula de Hierro (lanzador)': 'Iron Dome (launcher)', 'Cúpula de Hierro (radar EL/M-2084)': 'Iron Dome (EL/M-2084 radar)',
  'Interceptor Tamir (Cúpula de Hierro)': 'Tamir interceptor (Iron Dome)',
  'Almirante Gorshkov (fragata)': 'Admiral Gorshkov (frigate)', 'Almirante Kuznetsov (portaaviones)': 'Admiral Kuznetsov (aircraft carrier)',
  // Genéricas
  'Portaaviones (clase Nimitz)': 'Aircraft carrier (Nimitz class)', 'Destructor (clase Arleigh Burke)': 'Destroyer (Arleigh Burke class)',
  'Buque de guerra genérico (destructor)': 'Generic warship (destroyer)', 'Submarino (clase Virginia)': 'Submarine (Virginia class)',
  'Petrolero VLCC': 'VLCC oil tanker', 'Portacontenedores': 'Container ship', 'Granelero (Panamax)': 'Bulk carrier (Panamax)',
  'Carro de combate (tipo M1A2 Abrams)': 'Main battle tank (M1A2 Abrams type)', 'Carro de combate (Abrams sin kit urbano)': 'Main battle tank (Abrams without urban kit)',
  'Caza furtivo (tipo F-35)': 'Stealth fighter (F-35 type)', 'Helicóptero de ataque (tipo AH-64 Apache)': 'Attack helicopter (AH-64 Apache type)',
  'Dron MQ-9 Reaper': 'MQ-9 Reaper drone', 'Dron kamikaze Shahed-136 (Geran-2)': 'Shahed-136 kamikaze drone (Geran-2)',
  'Misil de crucero genérico (tipo Tomahawk)': 'Generic cruise missile (Tomahawk type)', 'Cuadricóptero (dron pequeño)': 'Quadcopter (small drone)',
  // Ejércitos de época
  'Falange hoplita (Grecia antigua)': 'Hoplite phalanx (ancient Greece)', 'Legión romana (cohorte)': 'Roman legion (cohort)',
  'Caballería antigua (turma, 30 jinetes)': 'Ancient cavalry (turma, 30 riders)', 'Arqueros (Antigüedad)': 'Archers (Antiquity)',
  'Carro de guerra (Egipto, Imperio Nuevo)': 'War chariot (Egypt, New Kingdom)', 'Elefante de guerra (con torre)': 'War elephant (with tower)',
  'Balista romana (torsión)': 'Roman ballista (torsion)', 'Trirreme (Atenas, s. V a. C.)': 'Trireme (Athens, 5th century BC)',
  'Caballeros (carga de lanzas, s. XIII)': 'Knights (lance charge, 13th century)',
  'Infantería con picas (cuadro suizo o schiltron)': 'Pike infantry (Swiss square or schiltron)', 'Arqueros largos ingleses': 'English longbowmen',
  'Trabuquete de contrapeso': 'Counterweight trebuchet', 'Castillo (lienzo de muralla con torres)': 'Castle (curtain wall with towers)',
  'Drakkar vikingo (Skuldelev 2)': 'Viking longship (Skuldelev 2)', 'Coca hanseática (coca de Bremen)': 'Hanseatic cog (Bremen cog)',
  'Tercio (picas y mangas de arcabuceros)': 'Tercio (pike square with arquebusier sleeves)', 'Mosqueteros en línea (s. XVII–XVIII)': 'Musketeers in line (17th–18th century)',
  'Cañón de campaña de 12 libras (Gribeauval)': '12-pounder field gun (Gribeauval)', 'Galeón español (s. XVI)': 'Spanish galleon (16th century)',
  'Navío de línea (HMS Victory)': 'Ship of the line (HMS Victory)', 'Infantería napoleónica (columna de ataque)': 'Napoleonic infantry (attack column)',
  'Muro de escudos anglosajón (Hastings, 1066)': 'Anglo-Saxon shield wall (Hastings, 1066)',
  'Carro falcado persa (Gaugamela, 331 a. C.)': 'Persian scythed chariot (Gaugamela, 331 BC)', 'Coraceros franceses (1815)': 'French cuirassiers (1815)',
  'Infantería de línea británica (1815, dos filas)': 'British line infantry (1815, two ranks)',
  'Estandarte SPQR (vexillum y águila)': 'SPQR standard (vexillum and eagle)', 'Águila napoleónica con bandera (1804)': 'Napoleonic eagle with flag (1804)',
  'Estandarte del cuervo (vikingo)': 'Raven banner (Viking)', 'Pendón medieval (cruz)': 'Medieval banner (cross)',
  'Bandera de la cruz de Borgoña (tercios)': 'Cross of Burgundy flag (tercios)',
  // Monumentos
  'Torre de Tokio': 'Tokyo Tower', 'Palacio Imperial (Nijūbashi)': 'Imperial Palace (Nijūbashi)', 'Torre de la Perla Oriental': 'Oriental Pearl Tower',
  'Sede de la CCTV': 'CCTV Headquarters', 'Tiananmen (Ciudad Prohibida)': 'Tiananmen (Forbidden City)', 'Hotel Ryugyong': 'Ryugyong Hotel',
  'Torres Petronas': 'Petronas Towers', 'Torre Azadi': 'Azadi Tower', 'Torre Milad': 'Milad Tower', 'Cúpula de la Roca': 'Dome of the Rock',
  'Santa Sofía': 'Hagia Sophia', 'Pirámides de Guiza': 'Pyramids of Giza', 'Puerta de la India': 'India Gate', 'Ópera de Sídney': 'Sydney Opera House',
  'Puente de la Bahía': 'Sydney Harbour Bridge', 'Edificio Chrysler': 'Chrysler Building', 'Estatua de la Libertad': 'Statue of Liberty',
  'Puente de Brooklyn': 'Brooklyn Bridge', 'Capitolio': 'United States Capitol', 'Monumento a Washington': 'Washington Monument',
  'Casa Blanca': 'White House', 'Pentágono': 'The Pentagon', 'Torre Eiffel': 'Eiffel Tower', 'Arco de Triunfo': 'Arc de Triomphe',
  'Louvre y su pirámide': 'Louvre and its pyramid', 'Big Ben y Westminster': 'Big Ben and Westminster', 'Puente Golden Gate': 'Golden Gate Bridge',
  'Torre Latinoamericana': 'Torre Latinoamericana', 'Ángel de la Independencia': 'Angel of Independence', 'Cristo Redentor': 'Christ the Redeemer',
  'Coliseo': 'Colosseum', 'San Pedro del Vaticano': "St Peter's Basilica", 'Puerta de Brandeburgo': 'Brandenburg Gate',
  'Kremlin y San Basilio': "Kremlin and St Basil's Cathedral", 'Acrópolis y Partenón': 'Acropolis and Parthenon', 'Torre de Pisa': 'Leaning Tower of Pisa',
  'Castillo de Osaka': 'Osaka Castle', 'Torre Juche': 'Juche Tower', 'Arco del Triunfo de Pionyang': 'Arch of Triumph (Pyongyang)',
  'Templo del Cielo (Salón de las Oraciones)': 'Temple of Heaven (Hall of Prayer)', 'Torre de Cantón': 'Canton Tower',
  'Torre de la Grulla Amarilla': 'Yellow Crane Tower', 'Monumento Nacional (Monas)': 'National Monument (Monas)',
  'Mezquita Faisal': 'Faisal Mosque', 'Mausoleo de Ho Chi Minh': 'Ho Chi Minh Mausoleum', 'Catedral de Notre-Dame de Saigón': 'Notre-Dame Cathedral of Saigon',
  'Jatiya Sangsad Bhaban (Parlamento)': 'Jatiya Sangsad Bhaban (Parliament)', 'Puerta de la India (Bombay)': 'Gateway of India (Mumbai)',
  'Palacio Darul Aman': 'Darul Aman Palace', 'Gran Mezquita de los Omeyas': 'Umayyad Mosque', 'Teatro romano de Ammán': 'Roman Theatre of Amman',
  'Teatro Nacional de Nigeria': 'National Theatre of Nigeria', 'Torre de Limete': 'Limete Tower', 'Castillo de Buena Esperanza': 'Castle of Good Hope',
  'Centro de Conferencias de la Unión Africana': 'African Union Conference Centre', 'Gran Mezquita Sheikh Zayed': 'Sheikh Zayed Grand Mosque',
  'Mezquita de Al-Kadhimiya': 'Al-Kadhimiya Mosque', 'Monumento al Mártir (Al-Shaheed)': 'Martyr\'s Memorial (Al-Shaheed)',
  'Torres de Kuwait': 'Kuwait Towers', 'Torre Doha': 'Doha Tower', 'Torres Azrieli': 'Azrieli Towers', 'Mezquita Mohammad al-Amin': 'Mohammad Al-Amin Mosque',
  'Torre de televisión de Taskent': 'Tashkent TV Tower', 'Centro Internacional de Conferencias Kenyatta': 'Kenyatta International Convention Centre',
  'Torre Hillbrow': 'Hillbrow Tower', 'Mezquita Hassan II': 'Hassan II Mosque', 'Monumento a los Mártires (Maqam Echahid)': 'Martyrs\' Memorial (Maqam Echahid)',
  'Gran Mezquita de Argel': 'Great Mosque of Algiers', 'Catedral de Santa Sofía': "St Sophia's Cathedral", 'Monumento Madre Patria': 'Motherland Monument',
  'Palacio de la Cultura y la Ciencia': 'Palace of Culture and Science', 'Biblioteca Nacional de Bielorrusia': 'National Library of Belarus',
  'Iglesia del Salvador sobre la Sangre Derramada': 'Church of the Saviour on Spilled Blood', 'Palacio de Invierno (Hermitage)': 'Winter Palace (Hermitage)',
  'Parlamento de Hungría': 'Hungarian Parliament Building', 'Noria del Prater (Riesenrad)': 'Prater Ferris Wheel (Riesenrad)',
  'Catedral de San Esteban': "St Stephen's Cathedral", 'Templo de San Sava': 'Church of Saint Sava', 'Palacio del Parlamento': 'Palace of the Parliament',
  'Torre de Belém': 'Belém Tower', 'Ayuntamiento de Estocolmo': 'Stockholm City Hall', 'Palacio de Christiansborg': 'Christiansborg Palace',
  'Catedral de Helsinki': 'Helsinki Cathedral', 'Puente de Carlos': 'Charles Bridge', 'Letrero de Hollywood': 'Hollywood Sign',
  'Capitolio de La Habana': 'Capitol of Havana', 'Torres de Parque Central': 'Parque Central Towers', 'Edificio Copan': 'Copan Building',
  'Catedral de Brasilia': 'Cathedral of Brasília', 'Congreso Nacional': 'National Congress of Brazil', 'Monumento a Rizal': 'Rizal Monument',
  'Hotel Corinthia (el Huevo)': 'Corinthia Hotel (the Egg)', 'Monumento al Renacimiento Africano': 'African Renaissance Monument',
  // Ciudad, tecnología, energía, transporte y kit urbano
  'Skyline urbano': 'City skyline', 'Edificio residencial': 'Residential building', 'Hospital': 'Hospital', 'Centro de datos': 'Data centre',
  'Fábrica de chips': 'Chip fab', 'Gigafábrica': 'Gigafactory', 'Campus tecnológico': 'Tech campus', 'Satélite de internet': 'Internet satellite',
  'Satélite GPS': 'GPS satellite', 'Constelación de satélites': 'Satellite constellation', 'Estación terrena': 'Ground station',
  'Cohete reutilizable': 'Reusable rocket', 'Primera etapa aterrizada': 'Landed first stage', 'Silos de grano': 'Grain silos', 'Tractor': 'Tractor',
  'Cosechadora': 'Combine harvester', 'Mina a cielo abierto': 'Open-pit mine', 'Camión minero': 'Mining haul truck', 'Aeropuerto': 'Airport',
  'Presa hidroeléctrica': 'Hydroelectric dam', 'Central nuclear': 'Nuclear power plant', 'Central térmica de carbón': 'Coal-fired power station',
  'Aerogenerador': 'Wind turbine', 'Aerogenerador marino': 'Offshore wind turbine', 'Parque eólico marino': 'Offshore wind farm',
  'Planta solar fotovoltaica': 'Solar PV plant', 'Refinería': 'Oil refinery', 'Plataforma petrolera': 'Oil platform', 'Terminal de GNL': 'LNG terminal',
  'Metanero (GNL)': 'LNG carrier', 'Esferas de gas': 'Gas storage spheres', 'Oleoducto': 'Oil pipeline', 'Gasoducto (compresión)': 'Gas pipeline (compressor station)',
  'Línea de alta tensión': 'High-voltage power line', 'Puente atirantado': 'Cable-stayed bridge', 'Camión de carga (53 pies)': 'Semi-trailer truck (53 ft)',
  'Camión cisterna': 'Tanker truck', 'Tren de mercancías': 'Freight train', 'Tren de alta velocidad': 'High-speed train', 'Avión de pasajeros': 'Airliner',
  'Avión de pasajeros (en tierra)': 'Airliner (on the ground)', 'Avión de carga': 'Cargo aircraft', 'Grúa pórtico (STS)': 'Ship-to-shore gantry crane (STS)',
  'Terminal de contenedores': 'Container terminal', 'Metanero GNL (Moss)': 'LNG carrier (Moss type)', 'Crucero': 'Cruise ship', 'Coche eléctrico': 'Electric car',
  'Pickup eléctrico': 'Electric pickup truck', 'Autobús eléctrico': 'Electric bus', 'Casa suburbana (EE. UU.)': 'Suburban house (US)',
  'Casas adosadas europeas': 'European terraced houses', 'Casa mediterránea': 'Mediterranean house', 'Casa japonesa': 'Japanese house',
  'Bloque soviético de paneles': 'Soviet panel block', 'Edificio haussmanniano (París)': 'Haussmann building (Paris)',
  'Brownstones de Nueva York': 'New York brownstones', 'Torre residencial asiática': 'Asian residential tower', 'Asentamiento informal': 'Informal settlement',
  'Villa de Oriente Medio': 'Middle Eastern villa', 'Casa en corte con interiores': 'House cutaway with interiors', 'Puerta (detalle)': 'Door (detail)',
  'Ventana (detalle)': 'Window (detail)', 'Calle con aceras': 'Street with pavements', 'Cruce con semáforos': 'Intersection with traffic lights',
  'Glorieta': 'Roundabout', 'Enlace de autopista': 'Motorway interchange', 'Río con malecón': 'River with embankment', 'Puente de vigas': 'Beam bridge',
  'Puente de arcos de piedra': 'Stone arch bridge', 'Puente colgante': 'Suspension bridge', 'Puente basculante': 'Bascule bridge', 'Boca de túnel': 'Tunnel portal',
  'Esclusa de canal': 'Canal lock', 'Muelle fluvial con gabarra': 'River quay with barge', 'Farola': 'Street light', 'Semáforo': 'Traffic light',
  'Señal de tráfico': 'Traffic sign', 'Parada de autobús': 'Bus stop', 'Banco': 'Bench', 'Árbol': 'Tree', 'Boca de metro': 'Metro entrance',
  'Quiosco de prensa': 'Newsstand', 'Buzón de correos': 'Postbox', 'Hidrante': 'Fire hydrant', 'Coche': 'Car', 'Taxi amarillo de Nueva York': 'New York yellow cab',
  'Taxi negro de Londres': 'London black cab', 'Autobús urbano': 'City bus', 'Tranvía': 'Tram', 'Metro elevado': 'Elevated railway', 'Bicicleta': 'Bicycle',
  'Peatones': 'Pedestrians', 'Escuela': 'School', 'Comisaría': 'Police station', 'Parque de bomberos': 'Fire station', 'Supermercado': 'Supermarket',
  'Gasolinera': 'Petrol station', 'Centro comercial': 'Shopping centre', 'Super Heavy (primera etapa)': 'Super Heavy (first stage)',
  'Starship (nave)': 'Starship (ship)', 'Torre de lanzamiento (Mechazilla)': 'Launch tower (Mechazilla)',
};

/** Prefijos de clase de buque: «Clase Astute» → «Astute class». */
const clase = (s) => s.replace(/^Clase ([^(,]+?)( \(|,|$)/, '$1 class$2');

export const nombreEn = (nombre) => {
  if (NOMBRES[nombre]) return NOMBRES[nombre];
  const m = nombre.match(/^(.*?) \(([^()]*)\)$/);
  if (m && DESCRIPTORES[m[2]]) return `${clase(m[1])} (${DESCRIPTORES[m[2]]})`;
  const l = m?.[2].match(/^lanzador (.+)$/);
  if (m && l) return `${clase(m[1])} (${l[1]} launcher)`;
  return clase(nombre);
};

// Palabras que delatan español sin traducir (las designaciones y nombres propios no cuentan).
const ESPANOL = /\b(de|del|la|el|los|las|con|y|misil|lanzador|carro|caza|buque|torre|puente|palacio|mezquita|catedral|clase|dron|helicóptero|submarino|fragata|corbeta|avión|blindado|obús|vehículo|transporte|Catedral|Torre|Palacio|Puente|Mezquita|Clase)\b|[áéíóúñ¿¡]/;
const PERMITIDOS = /Arc de Triomphe|Sagrada Família|Belém|Fırtına|Akıncı|Nijūbashi|Brasília|Pucllana|Ángel|Copan|Latinoamericana|Família|Guarani|Gotland|Tamandaré|Riachuelo|Scorpène|Álvaro de Bazán|Juan Carlos|Isaac Peral|Torre Colpatria|Gran Torre Santiago|Torre Latinoamericana|Parque Central|Huaca|Cristo Rei|Sagrada|Pizarro|Moscow|Al-Kadhimiya|Al-Amin|Abdel|Ho Chi|Notre-Dame|de Gaulle|Bank|Marina|MASP|Darul|Hai Kun|Tuo Chiang|Kaplan|Harimau|Kozak|Pongae|Siper|Ramses|Bavar|Khordad|Sky Bow|Tien Kung|Hunter|Ajax|Fahd|Bushmaster|Hawkei|Eitan|Namer|Ariete|Al-Khalid|Karrar|Zulfiqar|Chonma|Altay|Sabra|Bhishma|Leclerc|Arjun|Ghadir|Dolphin|Taigei|Dosan|Halifax|Martadinata|Chakri|Ada|MILGEM|Choe Hyon|Baynunah|Riyadh|Moudge|Jamaran|Visby|Collins|Canberra|Cavour|Sinpo|Arihant|Tughril|Vikrant|Kuznetsov|Gorshkov|Hobart|Anadolu|Mogami|Trieste|Formidable|Sampari|Molniya|Suffren|Invincible|Victoria|Upholder|Izumo|Daring|City|Horizon|Württemberg/;

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cat = JSON.parse(readFileSync(join(RAIZ, 'servidor', 'catalogo3d.json'), 'utf8'));
  const previo = !process.argv.includes('--rehacer') && existsSync(SALIDA) ? JSON.parse(readFileSync(SALIDA, 'utf8')) : {};
  const salida = {};
  const dudosos = [];
  for (const p of cat.piezas) {
    const en = previo[p.clave] ?? nombreEn(p.nombre);
    salida[p.clave] = en;
    if (ESPANOL.test(en.replace(PERMITIDOS, '')) && !previo[p.clave]) dudosos.push(`${p.clave}: ${p.nombre} → ${en}`);
  }
  writeFileSync(SALIDA, `${JSON.stringify(salida, null, 1)}\n`);
  console.log(`src/catalogo3d-en.json: ${Object.keys(salida).length} nombres (${Object.keys(salida).length - Object.keys(previo).length} nuevos).`);
  if (dudosos.length) {
    console.error(`Revisa (parecen español):\n${dudosos.join('\n')}`);
    process.exitCode = 1;
  }
}
