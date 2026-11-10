// Ciudades de Asia, África, Europa, Oriente Medio, América del Norte (EE. UU. y Canadá) y Oceanía que se añaden al catálogo a partir de Natural Earth (encargo «ciudades del mundo»,
// 09-11). Lo usa generar-catalogo.mjs, que las une a las ~100 ciudades hechas a mano de datos.mjs.
//
// Fuente: Natural Earth 10m populated places v5 (public/data/ciudades.geojson; dominio público), campos NAME, NAME_ES,
// NAME_EN, ADM0NAME, POP_MAX y ADM0CAP. POP_MAX es la población de la aglomeración urbana según las estimaciones de la ONU
// (World Urbanization Prospects) de hacia 2010–2015, la misma cifra y el mismo margen (±25 %) que ya usa el catálogo.
//
// Criterio (el del encargo):
//   · nivel «completa» (plano 2D, 3D y 3D de noche): toda capital nacional (ADM0CAP = 1, más las tres que Natural Earth
//     no marca: CAPITALES_EXTRA) y toda ciudad con POP_MAX ≥ 1 000 000;
//   · nivel «plano» (plano 2D y rótulo a escala urbana, sin 3D propio; segunda fase): POP_MAX de 300 000 a 999 999.
// Se descartan las que ya están en datos.mjs (mismo punto de Natural Earth o a menos de 20 km de su centro) y los puntos
// que no son capital a menos de 20 km de otro mayor ya elegido (barrios o ciudades dormitorio de la misma aglomeración,
// p. ej. Guiza junto a El Cairo o Howrah junto a Calcuta: Natural Earth ya cuenta su población en la mayor).
// Sin monumentos inventados: estas ciudades no traen hitos (la ciudad 3D sale con los edificios de OSM y su altura; los
// monumentos se añadirán en la segunda fase, con fuente).
import {readFileSync} from 'node:fs';

// Natural Earth (ADM0NAME) → [ISO-3, país en español, país en inglés, continente de la galería, aspecto de la ciudad 3D].
// Nombres de países en español según el Diccionario panhispánico de dudas (apéndice de países) y la Fundéu.
const E = 'Europa', A = 'Asia', M = 'Oriente Medio', F = 'África', N = 'América del Norte', O = 'Oceanía';
export const PAISES_MUNDO = {
  // Europa
  Albania: ['ALB', 'Albania', 'Albania', E, 'mediterranea'], Andorra: ['AND', 'Andorra', 'Andorra', E, 'mediterranea'],
  Austria: ['AUT', 'Austria', 'Austria', E, 'europa'], Belarus: ['BLR', 'Bielorrusia', 'Belarus', E, 'europa'],
  Belgium: ['BEL', 'Bélgica', 'Belgium', E, 'europa'], 'Bosnia and Herzegovina': ['BIH', 'Bosnia y Herzegovina', 'Bosnia and Herzegovina', E, 'europa'],
  Bulgaria: ['BGR', 'Bulgaria', 'Bulgaria', E, 'europa'], Croatia: ['HRV', 'Croacia', 'Croatia', E, 'mediterranea'],
  Cyprus: ['CYP', 'Chipre', 'Cyprus', E, 'mediterranea'], Czechia: ['CZE', 'Chequia', 'Czechia', E, 'europa'],
  Denmark: ['DNK', 'Dinamarca', 'Denmark', E, 'europa'], Estonia: ['EST', 'Estonia', 'Estonia', E, 'europa'],
  Finland: ['FIN', 'Finlandia', 'Finland', E, 'europa'], France: ['FRA', 'Francia', 'France', E, 'europa'],
  Germany: ['DEU', 'Alemania', 'Germany', E, 'europa'], Greece: ['GRC', 'Grecia', 'Greece', E, 'mediterranea'],
  Hungary: ['HUN', 'Hungría', 'Hungary', E, 'europa'], Iceland: ['ISL', 'Islandia', 'Iceland', E, 'europa'],
  Ireland: ['IRL', 'Irlanda', 'Ireland', E, 'europa'], Italy: ['ITA', 'Italia', 'Italy', E, 'mediterranea'],
  Kosovo: ['XKX', 'Kosovo', 'Kosovo', E, 'europa'], Latvia: ['LVA', 'Letonia', 'Latvia', E, 'europa'],
  Liechtenstein: ['LIE', 'Liechtenstein', 'Liechtenstein', E, 'europa'], Lithuania: ['LTU', 'Lituania', 'Lithuania', E, 'europa'],
  Luxembourg: ['LUX', 'Luxemburgo', 'Luxembourg', E, 'europa'], Malta: ['MLT', 'Malta', 'Malta', E, 'mediterranea'],
  Moldova: ['MDA', 'Moldavia', 'Moldova', E, 'europa'], Monaco: ['MCO', 'Mónaco', 'Monaco', E, 'mediterranea'],
  Montenegro: ['MNE', 'Montenegro', 'Montenegro', E, 'mediterranea'], Netherlands: ['NLD', 'Países Bajos', 'Netherlands', E, 'europa'],
  'North Macedonia': ['MKD', 'Macedonia del Norte', 'North Macedonia', E, 'europa'], Norway: ['NOR', 'Noruega', 'Norway', E, 'europa'],
  Poland: ['POL', 'Polonia', 'Poland', E, 'europa'], Portugal: ['PRT', 'Portugal', 'Portugal', E, 'mediterranea'],
  Romania: ['ROU', 'Rumanía', 'Romania', E, 'europa'], Russia: ['RUS', 'Rusia', 'Russia', E, 'europa'],
  'San Marino': ['SMR', 'San Marino', 'San Marino', E, 'mediterranea'], Serbia: ['SRB', 'Serbia', 'Serbia', E, 'europa'],
  Slovakia: ['SVK', 'Eslovaquia', 'Slovakia', E, 'europa'], Slovenia: ['SVN', 'Eslovenia', 'Slovenia', E, 'europa'],
  Spain: ['ESP', 'España', 'Spain', E, 'mediterranea'], Sweden: ['SWE', 'Suecia', 'Sweden', E, 'europa'],
  Switzerland: ['CHE', 'Suiza', 'Switzerland', E, 'europa'], Ukraine: ['UKR', 'Ucrania', 'Ukraine', E, 'europa'],
  'United Kingdom': ['GBR', 'Reino Unido', 'United Kingdom', E, 'europa'], Vatican: ['VAT', 'Ciudad del Vaticano', 'Vatican City', E, 'mediterranea'],
  // Asia
  Afghanistan: ['AFG', 'Afganistán', 'Afghanistan', A, 'arido'], Armenia: ['ARM', 'Armenia', 'Armenia', A, 'arido'],
  Azerbaijan: ['AZE', 'Azerbaiyán', 'Azerbaijan', A, 'arido'], Bangladesh: ['BGD', 'Bangladés', 'Bangladesh', A, 'tropical'],
  Bhutan: ['BTN', 'Bután', 'Bhutan', A, 'asia'], Brunei: ['BRN', 'Brunéi', 'Brunei', A, 'tropical'],
  Cambodia: ['KHM', 'Camboya', 'Cambodia', A, 'tropical'], China: ['CHN', 'China', 'China', A, 'asia'],
  'East Timor': ['TLS', 'Timor Oriental', 'Timor-Leste', A, 'tropical'], Georgia: ['GEO', 'Georgia', 'Georgia', A, 'europa'],
  'Hong Kong S.A.R.': ['HKG', 'Hong Kong (China)', 'Hong Kong (China)', A, 'asia'], India: ['IND', 'India', 'India', A, 'tropical'],
  Indonesia: ['IDN', 'Indonesia', 'Indonesia', A, 'tropical'], Japan: ['JPN', 'Japón', 'Japan', A, 'asia'],
  Kazakhstan: ['KAZ', 'Kazajistán', 'Kazakhstan', A, 'europa'], Kyrgyzstan: ['KGZ', 'Kirguistán', 'Kyrgyzstan', A, 'arido'],
  Laos: ['LAO', 'Laos', 'Laos', A, 'tropical'], 'Macau S.A.R': ['MAC', 'Macao (China)', 'Macao (China)', A, 'asia'],
  Malaysia: ['MYS', 'Malasia', 'Malaysia', A, 'asia'], Maldives: ['MDV', 'Maldivas', 'Maldives', A, 'tropical'],
  Mongolia: ['MNG', 'Mongolia', 'Mongolia', A, 'europa'], Myanmar: ['MMR', 'Birmania', 'Myanmar', A, 'tropical'],
  Nepal: ['NPL', 'Nepal', 'Nepal', A, 'asia'], 'North Korea': ['PRK', 'Corea del Norte', 'North Korea', A, 'asia'],
  Pakistan: ['PAK', 'Pakistán', 'Pakistan', A, 'arido'], Philippines: ['PHL', 'Filipinas', 'Philippines', A, 'tropical'],
  Singapore: ['SGP', 'Singapur', 'Singapore', A, 'asia'], 'South Korea': ['KOR', 'Corea del Sur', 'South Korea', A, 'asia'],
  'Sri Lanka': ['LKA', 'Sri Lanka', 'Sri Lanka', A, 'tropical'], Taiwan: ['TWN', 'Taiwán', 'Taiwan', A, 'asia'],
  Tajikistan: ['TJK', 'Tayikistán', 'Tajikistan', A, 'arido'], Thailand: ['THA', 'Tailandia', 'Thailand', A, 'tropical'],
  Turkmenistan: ['TKM', 'Turkmenistán', 'Turkmenistan', A, 'arido'], Uzbekistan: ['UZB', 'Uzbekistán', 'Uzbekistan', A, 'arido'],
  Vietnam: ['VNM', 'Vietnam', 'Vietnam', A, 'tropical'],
  // Oriente Medio (Asia occidental; la galería lo separa, como ya hacía)
  Bahrain: ['BHR', 'Baréin', 'Bahrain', M, 'arido'], Iran: ['IRN', 'Irán', 'Iran', M, 'arido'], Iraq: ['IRQ', 'Irak', 'Iraq', M, 'arido'],
  Israel: ['ISR', 'Israel', 'Israel', M, 'mediterranea'], Jordan: ['JOR', 'Jordania', 'Jordan', M, 'arido'],
  Kuwait: ['KWT', 'Kuwait', 'Kuwait', M, 'arido'], Lebanon: ['LBN', 'Líbano', 'Lebanon', M, 'mediterranea'],
  Oman: ['OMN', 'Omán', 'Oman', M, 'arido'], Palestine: ['PSE', 'Palestina', 'Palestine', M, 'arido'],
  Qatar: ['QAT', 'Catar', 'Qatar', M, 'arido'], 'Saudi Arabia': ['SAU', 'Arabia Saudí', 'Saudi Arabia', M, 'arido'],
  Syria: ['SYR', 'Siria', 'Syria', M, 'arido'], Turkey: ['TUR', 'Turquía', 'Türkiye', M, 'mediterranea'],
  'United Arab Emirates': ['ARE', 'Emiratos Árabes Unidos', 'United Arab Emirates', M, 'arido'], Yemen: ['YEM', 'Yemen', 'Yemen', M, 'arido'],
  // América del Norte (sin México ni el Caribe: Latinoamérica la lleva otra rama)
  'United States of America': ['USA', 'Estados Unidos', 'United States', N, 'norteamerica'], Canada: ['CAN', 'Canadá', 'Canada', N, 'norteamerica'],
  // Oceanía
  Australia: ['AUS', 'Australia', 'Australia', O, 'norteamerica'], 'New Zealand': ['NZL', 'Nueva Zelanda', 'New Zealand', O, 'norteamerica'],
  'Papua New Guinea': ['PNG', 'Papúa Nueva Guinea', 'Papua New Guinea', O, 'tropical'], Fiji: ['FJI', 'Fiyi', 'Fiji', O, 'tropical'],
  'Solomon Islands': ['SLB', 'Islas Salomón', 'Solomon Islands', O, 'tropical'], Vanuatu: ['VUT', 'Vanuatu', 'Vanuatu', O, 'tropical'],
  Samoa: ['WSM', 'Samoa', 'Samoa', O, 'tropical'], Tonga: ['TON', 'Tonga', 'Tonga', O, 'tropical'], Kiribati: ['KIR', 'Kiribati', 'Kiribati', O, 'tropical'],
  Tuvalu: ['TUV', 'Tuvalu', 'Tuvalu', O, 'tropical'], 'Marshall Islands': ['MHL', 'Islas Marshall', 'Marshall Islands', O, 'tropical'],
  'Federated States of Micronesia': ['FSM', 'Micronesia', 'Micronesia', O, 'tropical'], Palau: ['PLW', 'Palaos', 'Palau', O, 'tropical'],
  Nauru: ['NRU', 'Nauru', 'Nauru', O, 'tropical'],
  // África
  Algeria: ['DZA', 'Argelia', 'Algeria', F, 'mediterranea'], Angola: ['AGO', 'Angola', 'Angola', F, 'tropical'],
  Benin: ['BEN', 'Benín', 'Benin', F, 'tropical'], Botswana: ['BWA', 'Botsuana', 'Botswana', F, 'arido'],
  'Burkina Faso': ['BFA', 'Burkina Faso', 'Burkina Faso', F, 'arido'], Burundi: ['BDI', 'Burundi', 'Burundi', F, 'tropical'],
  Cameroon: ['CMR', 'Camerún', 'Cameroon', F, 'tropical'], 'Cape Verde': ['CPV', 'Cabo Verde', 'Cape Verde', F, 'tropical'],
  'Central African Republic': ['CAF', 'República Centroafricana', 'Central African Republic', F, 'tropical'], Chad: ['TCD', 'Chad', 'Chad', F, 'arido'],
  Comoros: ['COM', 'Comoras', 'Comoros', F, 'tropical'], 'Congo (Brazzaville)': ['COG', 'República del Congo', 'Republic of the Congo', F, 'tropical'],
  'Congo (Kinshasa)': ['COD', 'R. D. del Congo', 'DR Congo', F, 'tropical'], Djibouti: ['DJI', 'Yibuti', 'Djibouti', F, 'arido'],
  Egypt: ['EGY', 'Egipto', 'Egypt', F, 'arido'], 'Equatorial Guinea': ['GNQ', 'Guinea Ecuatorial', 'Equatorial Guinea', F, 'tropical'],
  Eritrea: ['ERI', 'Eritrea', 'Eritrea', F, 'arido'], eSwatini: ['SWZ', 'Esuatini', 'Eswatini', F, 'tropical'],
  Ethiopia: ['ETH', 'Etiopía', 'Ethiopia', F, 'tropical'], Gabon: ['GAB', 'Gabón', 'Gabon', F, 'tropical'],
  'The Gambia': ['GMB', 'Gambia', 'The Gambia', F, 'tropical'], Ghana: ['GHA', 'Ghana', 'Ghana', F, 'tropical'],
  Guinea: ['GIN', 'Guinea', 'Guinea', F, 'tropical'], 'Guinea Bissau': ['GNB', 'Guinea-Bisáu', 'Guinea-Bissau', F, 'tropical'],
  'Ivory Coast': ['CIV', 'Costa de Marfil', "Côte d'Ivoire", F, 'tropical'], Kenya: ['KEN', 'Kenia', 'Kenya', F, 'tropical'],
  Lesotho: ['LSO', 'Lesoto', 'Lesotho', F, 'arido'], Liberia: ['LBR', 'Liberia', 'Liberia', F, 'tropical'],
  Libya: ['LBY', 'Libia', 'Libya', F, 'arido'], Madagascar: ['MDG', 'Madagascar', 'Madagascar', F, 'tropical'],
  Malawi: ['MWI', 'Malaui', 'Malawi', F, 'tropical'], Mali: ['MLI', 'Malí', 'Mali', F, 'arido'],
  Mauritania: ['MRT', 'Mauritania', 'Mauritania', F, 'arido'], Mauritius: ['MUS', 'Mauricio', 'Mauritius', F, 'tropical'],
  Morocco: ['MAR', 'Marruecos', 'Morocco', F, 'arido'], Mozambique: ['MOZ', 'Mozambique', 'Mozambique', F, 'tropical'],
  Namibia: ['NAM', 'Namibia', 'Namibia', F, 'arido'], Niger: ['NER', 'Níger', 'Niger', F, 'arido'],
  Nigeria: ['NGA', 'Nigeria', 'Nigeria', F, 'tropical'], Rwanda: ['RWA', 'Ruanda', 'Rwanda', F, 'tropical'],
  'Sao Tome and Principe': ['STP', 'Santo Tomé y Príncipe', 'São Tomé and Príncipe', F, 'tropical'], Senegal: ['SEN', 'Senegal', 'Senegal', F, 'tropical'],
  Seychelles: ['SYC', 'Seychelles', 'Seychelles', F, 'tropical'], 'Sierra Leone': ['SLE', 'Sierra Leona', 'Sierra Leone', F, 'tropical'],
  Somalia: ['SOM', 'Somalia', 'Somalia', F, 'arido'], Somaliland: ['SOM', 'Somalilandia (Somalia)', 'Somaliland (Somalia)', F, 'arido'],
  'South Africa': ['ZAF', 'Sudáfrica', 'South Africa', F, 'norteamerica'], 'South Sudan': ['SSD', 'Sudán del Sur', 'South Sudan', F, 'tropical'],
  Sudan: ['SDN', 'Sudán', 'Sudan', F, 'arido'], Tanzania: ['TZA', 'Tanzania', 'Tanzania', F, 'tropical'],
  Togo: ['TGO', 'Togo', 'Togo', F, 'tropical'], Tunisia: ['TUN', 'Túnez', 'Tunisia', F, 'mediterranea'],
  Uganda: ['UGA', 'Uganda', 'Uganda', F, 'tropical'], Zambia: ['ZMB', 'Zambia', 'Zambia', F, 'tropical'],
  Zimbabwe: ['ZWE', 'Zimbabue', 'Zimbabwe', F, 'tropical'], 'Western Sahara': ['ESH', 'Sáhara Occidental', 'Western Sahara', F, 'arido'],
};

// Capitales que Natural Earth no marca con ADM0CAP (nombre_en de Natural Earth → país): Yuba (Sudán del Sur desde 2011),
// Dodoma (capital oficial de Tanzania; Dar es Salaam, la sede de hecho, entra por población) ; Hargeisa (Somalilandia
// no está reconocida) entra como ciudad, no como capital. Fuente: CIA World Factbook, «Capital» de cada país (edición 2025).
const CAPITALES_EXTRA = new Set(['Juba', 'Dodoma']);
// Capitales de Natural Earth que no son de un Estado de estos continentes o no son la capital actual.
const NO_CAPITAL = new Set(['Hargeysa', 'Hargeisa']);

// Nombres en español: los de Natural Earth (NAME_ES), salvo donde la Fundéu o el DPD recomiendan otra grafía.
export const NOMBRES_ES = {
  Dhaka: 'Daca', // Fundéu, «Daca, capital de Bangladés» (2017)
  Almaty: 'Almaty', // Fundéu, «Almaty, no Alma-Ata» (la ciudad recuperó su nombre kazajo en 1993)
  'Nur-Sultan': 'Astaná', // la capital volvió a llamarse Astaná en septiembre de 2022 (Fundéu, 2022)
  Kiev: 'Kiev', Chennai: 'Chennai', Kolkata: 'Calcuta', Mumbai: 'Bombay', Yangon: 'Rangún', Beijing: 'Pekín', Guangzhou: 'Cantón',
};
export const NOMBRES_EN = {'Nur-Sultan': 'Astana', Kiev: 'Kyiv'};

const km = (a, b) => {
  const r = Math.PI / 180;
  return Math.hypot((b[0] - a[0]) * r * Math.cos(((a[1] + b[1]) / 2) * r), (b[1] - a[1]) * r) * 6371;
};
const id = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Ciudades nuevas a partir de Natural Earth. `existentes`: las de datos.mjs (para no repetirlas). Devuelve entradas con el
 * formato de datos.mjs más `nivel` ('completa' | 'plano'), `capital` y `origen` (punto y cifra de Natural Earth).
 */
export const ciudadesMundo = (rutaNe, existentes) => {
  const ne = JSON.parse(readFileSync(rutaNe, 'utf8')).features;
  const cand = ne.map((f) => ({p: f.properties, en: f.geometry.coordinates}))
    .filter(({p}) => PAISES_MUNDO[p.pais])
    .map((x) => ({...x, capital: (x.p.capital === 1 && !NO_CAPITAL.has(x.p.nombre_en)) || CAPITALES_EXTRA.has(x.p.nombre_en)}))
    .filter((x) => x.capital || x.p.pob >= 300000)
    // Capitales primero (se quedan aunque estén junto a otra mayor: Ciudad del Vaticano), luego por población.
    .sort((a, b) => Number(b.capital) - Number(a.capital) || b.p.pob - a.p.pob);
  const ocupados = existentes.map((c) => c.centro);
  const ids = new Set(existentes.map((c) => c.id));
  const salida = [];
  const descartes = [];
  for (const x of cand) {
    const cerca = ocupados.find((o) => km(o, x.en) < (x.capital ? 3 : 20));
    if (cerca) {
      descartes.push(`${x.p.nombre_en} (${x.p.pais}, ${x.p.pob}): a ${km(cerca, x.en).toFixed(1)} km de una ciudad ya elegida`);
      continue;
    }
    const [iso, , , cont0] = PAISES_MUNDO[x.p.pais];
    // Rusia al este de los Urales (60° E) es Asia (Siberia y el Extremo Oriente).
    const continente = iso === 'RUS' && x.en[0] >= 60 ? A : cont0;
    const nombre_en = NOMBRES_EN[x.p.nombre_en] ?? x.p.nombre_en;
    const nombre = NOMBRES_ES[x.p.nombre_en] ?? x.p.nombre ?? nombre_en;
    let clave = id(nombre);
    if (ids.has(clave)) clave = `${clave}-${iso.toLowerCase()}`;
    ids.add(clave);
    ocupados.push(x.en);
    const nivel = x.capital || x.p.pob >= 1e6 ? 'completa' : 'plano';
    salida.push({
      id: clave, nombre, nombre_en, pais: iso, centro: x.en.map((v) => +v.toFixed(4)),
      // Plano 2D: z12 en las grandes (la aglomeración entera), z13 en las menores de 1 millón.
      zoom: x.p.pob >= 1e6 ? 12 : 13, rumbo: 0, inclinacion: 55, hitos: [], rios: [], puentes: [],
      nivel, capital: x.capital, continente_forzado: continente,
      origen: {fuente: 'Natural Earth 10m populated places', nombre: x.p.nombre_en, pais: x.p.pais, en: x.en, pob: x.p.pob},
    });
  }
  return {ciudades: salida, descartes};
};
