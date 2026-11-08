// Datos del catálogo 3D en inglés (encargo F, parte 3): nombre, grupo, ciudad y una descripción corta de cada pieza, en
// español y en inglés. Los nombres salen de src/catalogo3d-en.json (generado por scripts/generar-nombres-en.mjs y revisado
// a mano); la descripción se compone con el tipo, el país de origen, los países que la usan y las medidas reales, así no
// hay 600 frases sueltas que mantener. Lo usan el selector de modelos del inspector (src/main.ts), el servidor
// (servidor/catalogo3d.json: nombre_en, descripcion, descripcion_en) y la galería de ciudades.
import NOMBRES from './catalogo3d-en.json';

export const NOMBRES_EN: Record<string, string> = NOMBRES;

/** Rótulos de grupo del selector (src/catalogo3d.ts, campo `grupo`). */
export const GRUPOS_EN: Record<string, string> = {
  'Espacio: cohetes y plataformas': 'Space: rockets and pads',
  'Defensa antiaérea': 'Air defence', 'Lanzadores de misiles': 'Missile launchers', Misiles: 'Missiles',
  'Blindados y carros': 'Armour and tanks', Buques: 'Warships', Submarinos: 'Submarines', Aviones: 'Aircraft',
  'Helicópteros': 'Helicopters', Drones: 'Drones', 'Ejércitos de época: Antigüedad': 'Historical armies: Antiquity',
  'Ejércitos de época: Edad Media': 'Historical armies: Middle Ages', 'Ejércitos de época: Edad Moderna': 'Historical armies: Early Modern period',
  'Estandartes de época': 'Historical standards', 'Monumentos de Asia, Oriente Medio, África y Oceanía': 'Landmarks of Asia, the Middle East, Africa and Oceania',
  'Monumentos de América y Europa': 'Landmarks of the Americas and Europe', 'Un icono por ciudad: Asia': 'One icon per city: Asia',
  'Un icono por ciudad: Oriente Medio y África': 'One icon per city: Middle East and Africa', 'Un icono por ciudad: Europa': 'One icon per city: Europe',
  'Un icono por ciudad: América y Oceanía': 'One icon per city: the Americas and Oceania', 'Un icono por ciudad: las que faltaban': 'One icon per city: the rest',
  'Ciudad, tecnología y espacio': 'City, technology and space', 'Energía e infraestructura': 'Energy and infrastructure', Transporte: 'Transport',
  'Kit urbano': 'Urban kit', Espacio: 'Space', 'Genéricas (color del bando)': 'Generic (side colour)', 'Barcos mercantes': 'Merchant ships',
  'Ferrocarriles históricos 1804–1846': 'Historic railways 1804–1846', 'Ferrocarriles históricos 1846–1900': 'Historic railways 1846–1900',
  'Ferrocarriles 1900–2026': 'Railways 1900–2026', 'Objetos técnicos': 'Technical objects', 'Estaciones espaciales': 'Space stations',
};

export const FAMILIAS_EN: Record<string, string> = {militar: 'Military', civil: 'Civil', monumento: 'Landmarks'};

/** País de origen: [español, inglés]. */
export const PAISES: Record<string, [string, string]> = {
  RUS: ['Rusia', 'Russia'], CHN: ['China', 'China'], USA: ['Estados Unidos', 'the United States'], ISR: ['Israel', 'Israel'],
  PRK: ['Corea del Norte', 'North Korea'], IRN: ['Irán', 'Iran'], IND: ['India', 'India'], DEU: ['Alemania', 'Germany'],
  PAK: ['Pakistán', 'Pakistan'], UKR: ['Ucrania', 'Ukraine'], TWN: ['Taiwán', 'Taiwan'], GBR: ['Reino Unido', 'the United Kingdom'],
  FRA: ['Francia', 'France'], NOR: ['Noruega', 'Norway'], KOR: ['Corea del Sur', 'South Korea'], JPN: ['Japón', 'Japan'],
  TUR: ['Turquía', 'Türkiye'], SWE: ['Suecia', 'Sweden'], ITA: ['Italia', 'Italy'], ESP: ['España', 'Spain'], POL: ['Polonia', 'Poland'],
  BRA: ['Brasil', 'Brazil'], IDN: ['Indonesia', 'Indonesia'], CAN: ['Canadá', 'Canada'], AUS: ['Australia', 'Australia'],
  ARE: ['Emiratos Árabes Unidos', 'the United Arab Emirates'], NLD: ['Países Bajos', 'the Netherlands'], SGP: ['Singapur', 'Singapore'],
  EGY: ['Egipto', 'Egypt'], GRC: ['Grecia', 'Greece'], CHE: ['Suiza', 'Switzerland'], DNK: ['Dinamarca', 'Denmark'],
  MYS: ['Malasia', 'Malaysia'], SAU: ['Arabia Saudí', 'Saudi Arabia'], MEX: ['México', 'Mexico'], VAT: ['Vaticano', 'Vatican City'],
  THA: ['Tailandia', 'Thailand'], VNM: ['Vietnam', 'Vietnam'], BGD: ['Bangladés', 'Bangladesh'], AFG: ['Afganistán', 'Afghanistan'],
  SYR: ['Siria', 'Syria'], JOR: ['Jordania', 'Jordan'], NGA: ['Nigeria', 'Nigeria'], COD: ['R. D. del Congo', 'DR Congo'],
  ZAF: ['Sudáfrica', 'South Africa'], ETH: ['Etiopía', 'Ethiopia'], IRQ: ['Irak', 'Iraq'], KWT: ['Kuwait', 'Kuwait'], QAT: ['Catar', 'Qatar'],
  LBN: ['Líbano', 'Lebanon'], AZE: ['Azerbaiyán', 'Azerbaijan'], UZB: ['Uzbekistán', 'Uzbekistan'], KEN: ['Kenia', 'Kenya'],
  MAR: ['Marruecos', 'Morocco'], DZA: ['Argelia', 'Algeria'], BLR: ['Bielorrusia', 'Belarus'], HUN: ['Hungría', 'Hungary'],
  AUT: ['Austria', 'Austria'], SRB: ['Serbia', 'Serbia'], ROU: ['Rumanía', 'Romania'], IRL: ['Irlanda', 'Ireland'], PRT: ['Portugal', 'Portugal'],
  FIN: ['Finlandia', 'Finland'], CZE: ['Chequia', 'Czechia'], CUB: ['Cuba', 'Cuba'], PER: ['Perú', 'Peru'], COL: ['Colombia', 'Colombia'],
  VEN: ['Venezuela', 'Venezuela'], NZL: ['Nueva Zelanda', 'New Zealand'], PHL: ['Filipinas', 'the Philippines'], SDN: ['Sudán', 'Sudan'],
  SEN: ['Senegal', 'Senegal'],
};

/** Ciudades de los monumentos (campo `ciudad`): nombre inglés cuando cambia. */
export const CIUDADES_EN: Record<string, string> = {
  Tokio: 'Tokyo', Shanghái: 'Shanghai', Pekín: 'Beijing', Taipéi: 'Taipei', Seúl: 'Seoul', Pionyang: 'Pyongyang', Singapur: 'Singapore',
  Dubái: 'Dubai', Riad: 'Riyadh', Teherán: 'Tehran', Jerusalén: 'Jerusalem', Estambul: 'Istanbul', 'El Cairo': 'Cairo', 'Nueva Delhi': 'New Delhi',
  Sídney: 'Sydney', 'Nueva York': 'New York', 'Arlington (Washington)': 'Arlington (Washington)', París: 'Paris', Londres: 'London',
  'Ciudad de México': 'Mexico City', 'Río de Janeiro': 'Rio de Janeiro', Roma: 'Rome', 'Ciudad del Vaticano': 'Vatican City', Berlín: 'Berlin',
  Moscú: 'Moscow', Atenas: 'Athens', Cantón: 'Guangzhou', Yakarta: 'Jakarta', Calcuta: 'Kolkata', Hanói: 'Hanoi', 'Ciudad Ho Chi Minh': 'Ho Chi Minh City',
  Daca: 'Dhaka', Bombay: 'Mumbai', Damasco: 'Damascus', Ammán: 'Amman', Kinsasa: 'Kinshasa', 'Ciudad del Cabo': 'Cape Town', 'Adís Abeba': 'Addis Ababa',
  'Abu Dabi': 'Abu Dhabi', Bagdad: 'Baghdad', Kuwait: 'Kuwait City', Bakú: 'Baku', Taskent: 'Tashkent', Johannesburgo: 'Johannesburg', Argel: 'Algiers',
  Kiev: 'Kyiv', Varsovia: 'Warsaw', 'San Petersburgo': 'Saint Petersburg', Viena: 'Vienna', Belgrado: 'Belgrade', Bucarest: 'Bucharest', Dublín: 'Dublin',
  Ginebra: 'Geneva', Lisboa: 'Lisbon', Estocolmo: 'Stockholm', Ámsterdam: 'Amsterdam', Copenhague: 'Copenhagen', Praga: 'Prague', 'Los Ángeles': 'Los Angeles',
  'La Habana': 'Havana', Bogotá: 'Bogotá', Brasilia: 'Brasília', Jartum: 'Khartoum',
};

/** Qué es cada tipo: [español, inglés]. */
const TIPOS: Record<string, [string, string]> = {
  defensa: ['Sistema de defensa antiaérea', 'Air defence system'], lanzador: ['Lanzador de misiles', 'Missile launcher'],
  misil: ['Misil', 'Missile'], blindado: ['Vehículo blindado', 'Armoured vehicle'], buque: ['Buque de guerra', 'Warship'],
  submarino: ['Submarino', 'Submarine'], avion: ['Avión militar', 'Military aircraft'], helicoptero: ['Helicóptero militar', 'Military helicopter'],
  dron: ['Dron', 'Drone'], infanteria: ['Formación de infantería de época', 'Historical infantry formation'],
  caballeria: ['Caballería de época', 'Historical cavalry'], maquina: ['Máquina de guerra de época', 'Historical war machine'],
  fortificacion: ['Fortificación de época', 'Historical fortification'], estandarte: ['Estandarte de época', 'Historical standard'],
  monumento: ['Monumento', 'Landmark'], ciudad: ['Pieza de ciudad', 'City piece'], energia: ['Energía e infraestructura', 'Energy and infrastructure'],
  transporte: ['Transporte', 'Transport'], urbano: ['Pieza del kit urbano', 'Urban kit piece'], espacio: ['Pieza espacial', 'Space piece'],
  mercante: ['Barco mercante', 'Merchant ship'],
};

type DatosPieza = {clave: string; nombre: string; nombre_en?: string; grupo_en?: string; familia: string; tipo: string; grupo: string; origen?: string; paises: string[];
  metros?: [number, number, number]; diametro?: number; ciudad?: string; generica?: boolean; bando?: boolean; epoca?: string; pintura: boolean};

const num = (x: number, en: boolean) => {
  const s = String(+x.toFixed(x > 0 && x < 1 ? 2 : 1));
  return en ? s : s.replace('.', ',');
};

/** Descripción corta de una pieza en español o en inglés (ficha del inspector y del servidor). */
export function describirPieza3d(p: DatosPieza, en: boolean): string {
  let [tes, ten] = TIPOS[p.tipo] ?? ['Pieza', 'Piece'];
  // El paréntesis descriptivo del nombre dice mejor qué es («(carro de combate)» → «Main battle tank»).
  const que = (n?: string) => n?.match(/\(([a-záéíóúñ0-9][^()]*)\)$/)?.[1].split(',')[0];
  const qes = que(p.nombre), qen = que(p.nombre_en);
  if (p.familia === 'militar' && !p.epoca && !p.bando && qes && qen && !/^\d{4}$|^s\. /.test(qes)) [tes, ten] = [qes, qen];
  if (p.familia === 'civil') [tes, ten] = [`Pieza civil (${p.grupo.toLowerCase()})`, `Civil piece (${(p.grupo_en ?? p.grupo).toLowerCase()})`];
  const partes: string[] = [];
  const pais = p.origen ? PAISES[p.origen] : undefined;
  if (p.familia === 'monumento') {
    const ciudad = p.ciudad ? (en ? CIUDADES_EN[p.ciudad] ?? p.ciudad : p.ciudad) : '';
    partes.push(en ? `Landmark${ciudad ? ` in ${ciudad}` : ''}${pais ? ` (${pais[1].replace(/^the /, '')})` : ''}, placed at its real location`
      : `Monumento${ciudad ? ` de ${ciudad}` : ''}${pais ? ` (${pais[0]})` : ''}, en su sitio real`);
    if (p.metros) partes.push(en ? `${num(p.metros[2], en)} m tall` : `${num(p.metros[2], en)} m de alto`);
  } else {
    partes.push(en ? `${ten}${pais ? ` from ${pais[1]}` : ''}` : `${tes}${pais ? ` de ${pais[0]}` : ''}`);
    const usan = p.paises.length;
    if (usan > 1) partes.push(en ? `in service with ${usan} countries` : `en servicio en ${usan} países`);
    if (p.metros && p.diametro) partes.push(en ? `${String(+p.diametro.toFixed(2))} m in diameter and ${num(p.metros[2], en)} m tall (${num(p.metros[0], en)} m at its widest)`
      : `${String(+p.diametro.toFixed(2)).replace(".", ",")} m de diámetro y ${num(p.metros[2], en)} m de alto (${num(p.metros[0], en)} m en su parte más ancha)`);
    else if (p.metros) partes.push(en ? `${p.metros.map((m) => num(m, en)).join(' × ')} m (length × width × height)`
      : `${p.metros.map((m) => num(m, en)).join(' × ')} m (largo × ancho × alto)`);
    if (p.pintura) partes.push(en ? 'paint changes with the country' : 'la pintura cambia con el país');
    else if (p.generica || p.bando) partes.push(en ? 'takes the colour of its side' : 'toma el color del bando');
  }
  return `${partes.join('; ')}.`.replace(/^./, (c) => c.toUpperCase());
}
