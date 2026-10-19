// Catálogo de ~100 ciudades: fuente de verdad de public/data/ciudades.json (lo genera generar-catalogo.mjs).
//
// Coordenadas [lon, lat] en WGS84. Procedencia: valores de referencia de Wikipedia/Wikidata y OpenStreetMap tal y
// como los conoce el autor, SIN verificar en línea desde este servidor (OSM y Wikidata están bloqueados aquí). Por eso
// cada hito lleva su incertidumbre (inc, en metros): 60 m por defecto (monumentos muy conocidos: el punto cae en el
// edificio), y 150–800 m donde el dato es menos seguro. El centro de cada ciudad se contrasta con Natural Earth
// (public/data/ciudades.geojson) en generar-catalogo.mjs, que avisa si se separa más de 8 km.
// Estos valores se quedan como están (de memoria): generar-catalogo.mjs los contrasta con OSM/Wikidata en WGS84
// (scripts/ciudades-2d/referencias/), convierte los de China que siguen el patrón GCJ-02 y sustituye los que caen fuera
// de su incertidumbre; el resultado (y la evidencia) va a ciudades.json y docs/diagnosticos/coordenadas-ciudades.md.
// Población: POP_MAX de Natural Earth (aglomeración urbana, estimaciones de la ONU de hacia 2010–2015), no se
// inventa aquí.
//
// Formato compacto:
//   C(id, nombre, nombre_en, ISO-3, [lon, lat], zoom, rumbo, inclinacion, hitos, rios, puentes, extra?)
//   H(modelo, nombre, lon, lat, altura_m?, inc_m?)  — 'modelo' es la clave del modelo 3D del hito (kebab-case)
//   R(nombre, lon, lat)                              — un punto sobre el río (o el agua principal) dentro de la ciudad
//   P(nombre, lon, lat, inc_m?)                      — puente: punto medio del tablero
export const H = (modelo, nombre, lon, lat, altura_m = null, inc = 60) => ({modelo, nombre, en: [lon, lat],
  ...(altura_m ? {altura_m} : {}), inc_m: inc});
export const R = (nombre, lon, lat) => ({nombre, en: [lon, lat]});
export const P = (nombre, lon, lat, inc = 80) => ({nombre, en: [lon, lat], inc_m: inc});
export const C = (id, nombre, nombre_en, pais, centro, zoom, rumbo, inclinacion, hitos, rios = [], puentes = [], extra = {}) =>
  ({id, nombre, nombre_en, pais, centro, zoom, rumbo, inclinacion, hitos, rios, puentes, ...extra});

export const CIUDADES = [
  // ── Asia oriental ──────────────────────────────────────────────────────────────────────────────────────────────
  C('tokio', 'Tokio', 'Tokyo', 'JPN', [139.7671, 35.6812], 12, 0, 55, [
    H('tokyo-skytree', 'Tokyo Skytree', 139.8107, 35.7101, 634),
    H('torre-tokio', 'Torre de Tokio', 139.7454, 35.6586, 333),
    H('palacio-imperial-tokio', 'Palacio Imperial (Nijūbashi)', 139.7505, 35.6800, null, 80), // el puente Nijūbashi, el mismo punto que src/hitos-registro.ts
    H('cruce-shibuya', 'Cruce de Shibuya', 139.7005, 35.6595),
    H('senso-ji', 'Templo Sensō-ji', 139.7967, 35.7148),
    H('gobierno-metropolitano-tokio', 'Edificio del Gobierno Metropolitano', 139.6917, 35.6896, 243),
  ], [R('Sumida', 139.7993, 35.7090)], [P('Puente Rainbow', 139.7633, 35.6365, 150)]),
  C('osaka', 'Osaka', 'Osaka', 'JPN', [135.5000, 34.6900], 12, 0, 55, [
    H('castillo-osaka', 'Castillo de Osaka', 135.5259, 34.6873),
    H('umeda-sky', 'Umeda Sky Building', 135.4906, 34.7053, 173),
    H('tsutenkaku', 'Tsūtenkaku', 135.5063, 34.6525, 103),
    H('abeno-harukas', 'Abeno Harukas', 135.5136, 34.6459, 300),
  ], [R('Yodo', 135.4800, 34.7150), R('Ōkawa', 135.5140, 34.6930)]),
  C('seul', 'Seúl', 'Seoul', 'KOR', [126.9780, 37.5665], 11.5, 0, 55, [
    H('gyeongbokgung', 'Palacio Gyeongbokgung', 126.9770, 37.5796),
    H('n-seoul-tower', 'Torre N de Seúl', 126.9882, 37.5512, 236),
    H('lotte-world-tower', 'Lotte World Tower', 127.1025, 37.5126, 555),
    H('cheong-wa-dae', 'Cheong Wa Dae (Casa Azul)', 126.9748, 37.5866),
    H('ddp', 'Dongdaemun Design Plaza', 127.0095, 37.5665),
  ], [R('Han', 126.9800, 37.5180)], [P('Puente Banpo', 126.9960, 37.5146, 200), P('Puente Hangang', 126.9590, 37.5170, 200)]),
  C('pionyang', 'Pionyang', 'Pyongyang', 'PRK', [125.7540, 39.0190], 12.5, 0, 55, [
    H('hotel-ryugyong', 'Hotel Ryugyong', 125.7306, 39.0365, 330, 120),
    H('torre-juche', 'Torre Juche', 125.7677, 39.0175, 170, 100),
    H('plaza-kim-il-sung', 'Plaza Kim Il-sung', 125.7536, 39.0194, null, 100),
    H('arco-triunfo-pionyang', 'Arco del Triunfo', 125.7543, 39.0430, 60, 150),
    H('estadio-rungrado', 'Estadio Primero de Mayo (Rungrado)', 125.7756, 39.0496, null, 150),
  ], [R('Taedong', 125.7620, 39.0230)], [P('Puente Taedong', 125.7580, 39.0245, 400)]),
  C('pekin', 'Pekín', 'Beijing', 'CHN', [116.3975, 39.9087], 12, 0, 55, [
    H('ciudad-prohibida', 'Ciudad Prohibida', 116.3972, 39.9169),
    H('plaza-tiananmen', 'Plaza de Tiananmén', 116.3975, 39.9055),
    H('templo-cielo', 'Templo del Cielo', 116.4066, 39.8822),
    H('cctv', 'Sede de la CCTV', 116.4636, 39.9149, 234, 100),
    H('china-zun', 'CITIC Tower (China Zun)', 116.4600, 39.9130, 528, 150),
    H('estadio-nido', 'Estadio Nacional (Nido de Pájaro)', 116.3966, 39.9929),
  ]),
  C('shanghai', 'Shanghái', 'Shanghai', 'CHN', [121.4900, 31.2397], 13, -30, 55, [
    H('shanghai-tower', 'Torre de Shanghái', 121.5055, 31.2335, 632),
    H('perla-oriente', 'Torre Perla Oriental', 121.4997, 31.2397, 468),
    H('swfc', 'Shanghai World Financial Center', 121.5076, 31.2346, 492),
    H('jin-mao', 'Torre Jin Mao', 121.5055, 31.2370, 421),
    H('el-bund', 'El Bund', 121.4903, 31.2400, null, 150),
  ], [R('Huangpu', 121.4950, 31.2350)], [P('Puente Nanpu', 121.4990, 31.2010, 300), P('Puente Lupu', 121.4780, 31.1880, 300)]),
  C('shenzhen', 'Shenzhen', 'Shenzhen', 'CHN', [114.0579, 22.5431], 12.5, 0, 55, [
    H('ping-an', 'Ping An Finance Center', 114.0555, 22.5333, 599, 100),
    H('kk100', 'KK100', 114.1092, 22.5422, 442, 150),
    H('centro-civico-shenzhen', 'Centro Cívico de Shenzhen', 114.0580, 22.5440, null, 150),
    H('china-resources-shenzhen', 'Torre China Resources (Bahía de Shenzhen)', 113.9440, 22.5137, 393, 250),
  ], [R('Shenzhen (frontera con Hong Kong)', 114.1000, 22.5270)], [P('Puente de la Bahía de Shenzhen', 113.9700, 22.4900, 800)]),
  C('hong-kong', 'Hong Kong', 'Hong Kong', 'HKG', [114.1650, 22.2850], 13, 0, 58, [
    H('icc', 'International Commerce Centre', 114.1603, 22.3033, 484),
    H('ifc2', 'Two International Finance Centre', 114.1589, 22.2855, 412),
    H('banco-china-hk', 'Torre del Banco de China', 114.1614, 22.2793, 367),
    H('pico-victoria', 'Pico Victoria', 114.1450, 22.2759, null, 150),
    H('torre-reloj-tsim-sha-tsui', 'Torre del Reloj de Tsim Sha Tsui', 114.1694, 22.2934),
  ], [R('Puerto Victoria', 114.1700, 22.2880)], [P('Puente Tsing Ma', 114.0740, 22.3510, 200)]),
  C('canton', 'Cantón', 'Guangzhou', 'CHN', [113.3245, 23.1200], 12.5, 0, 55, [
    H('torre-canton', 'Torre de Cantón', 113.3245, 23.1064, 600),
    H('ctf-guangzhou', 'CTF Finance Centre', 113.3250, 23.1206, 530, 120),
    H('ifc-guangzhou', 'Guangzhou IFC', 113.3234, 23.1170, 440, 120),
    H('opera-canton', 'Ópera de Cantón', 113.3260, 23.1164, null, 120),
  ], [R('Río de las Perlas', 113.3250, 23.1110)], [P('Puente Liede', 113.3367, 23.1112, 400)]),
  C('wuhan', 'Wuhan', 'Wuhan', 'CHN', [114.3055, 30.5928], 12, 0, 55, [
    H('torre-grulla-amarilla', 'Torre de la Grulla Amarilla', 114.3020, 30.5466, 51, 100),
    H('lago-este-wuhan', 'Lago del Este', 114.3700, 30.5600, null, 800),
    H('instituto-virologia-wuhan', 'Instituto de Virología (campus Zhengdian)', 114.2600, 30.3760, null, 800),
  ], [R('Yangtsé', 114.2900, 30.5600), R('Han', 114.2700, 30.5700)], [P('Primer Puente del Yangtsé', 114.2870, 30.5520, 200)]),
  C('taipei', 'Taipéi', 'Taipei', 'TWN', [121.5300, 25.0400], 12.5, 0, 55, [
    H('taipei-101', 'Taipei 101', 121.5645, 25.0340, 508),
    H('memorial-chiang-kai-shek', 'Memorial de Chiang Kai-shek', 121.5219, 25.0349),
    H('palacio-presidencial-taipei', 'Palacio Presidencial', 121.5119, 25.0401),
    H('museo-palacio-nacional', 'Museo del Palacio Nacional', 121.5485, 25.1024, null, 120),
    H('grand-hotel-taipei', 'Grand Hotel', 121.5262, 25.0782, null, 120),
  ], [R('Tamsui', 121.5050, 25.0600), R('Keelung', 121.5400, 25.0750)]),
  // ── Sudeste asiático ───────────────────────────────────────────────────────────────────────────────────────────
  C('singapur', 'Singapur', 'Singapore', 'SGP', [103.8540, 1.2870], 13.5, 0, 58, [
    H('marina-bay-sands', 'Marina Bay Sands', 103.8607, 1.2834, 200),
    H('merlion', 'Merlion', 103.8545, 1.2868),
    H('jardines-bahia', 'Jardines de la Bahía (superárboles)', 103.8636, 1.2816),
    H('singapore-flyer', 'Singapore Flyer', 103.8631, 1.2893, 165),
    H('esplanade', 'Esplanade', 103.8555, 1.2898),
  ], [R('Singapur', 103.8490, 1.2875)], [P('Puente Helix', 103.8603, 1.2875), P('Puente Cavenagh', 103.8521, 1.2866)]),
  C('yakarta', 'Yakarta', 'Jakarta', 'IDN', [106.8272, -6.1754], 12.5, 0, 55, [
    H('monas', 'Monumento Nacional (Monas)', 106.8272, -6.1754, 132),
    H('mezquita-istiqlal', 'Mezquita Istiqlal', 106.8311, -6.1702),
    H('catedral-yakarta', 'Catedral de Yakarta', 106.8333, -6.1691),
    H('bundaran-hi', 'Rotonda Hotel Indonesia', 106.8230, -6.1950, null, 100),
    H('autograph-tower', 'Autograph Tower (Thamrin Nine)', 106.8215, -6.1985, 383, 250),
  ], [R('Ciliwung', 106.8400, -6.2000)]),
  C('bangkok', 'Bangkok', 'Bangkok', 'THA', [100.5018, 13.7563], 12.5, 0, 55, [
    H('gran-palacio-bangkok', 'Gran Palacio', 100.4913, 13.7500),
    H('wat-arun', 'Wat Arun', 100.4889, 13.7437),
    H('wat-pho', 'Wat Pho', 100.4930, 13.7465),
    H('mahanakhon', 'King Power Mahanakhon', 100.5283, 13.7234, 314),
    H('monumento-democracia', 'Monumento a la Democracia', 100.5018, 13.7567),
  ], [R('Chao Phraya', 100.4940, 13.7450)], [P('Puente Rama VIII', 100.4990, 13.7710, 150), P('Puente Memorial', 100.4977, 13.7397, 150)]),
  C('manila', 'Manila', 'Manila', 'PHL', [120.9842, 14.5995], 12.5, 0, 55, [
    H('intramuros', 'Intramuros', 120.9750, 14.5896, null, 200),
    H('fuerte-santiago', 'Fuerte Santiago', 120.9706, 14.5953, null, 100),
    H('parque-rizal', 'Parque Rizal', 120.9796, 14.5826, null, 150),
    H('monumento-rizal', 'Monumento a Rizal', 120.9770, 14.5818, 13, 30), // pilón: OSM relation/18787903 (Q7339077)
    H('palacio-malacanan', 'Palacio de Malacañán', 120.9947, 14.5939, null, 120),
  ], [R('Pasig', 120.9800, 14.5960)], [P('Puente Jones', 120.9773, 14.5965, 150), P('Puente Quezon', 120.9843, 14.5973, 200)]),
  C('kuala-lumpur', 'Kuala Lumpur', 'Kuala Lumpur', 'MYS', [101.7000, 3.1500], 13, 0, 55, [
    H('petronas', 'Torres Petronas', 101.7119, 3.1579, 452),
    H('torre-kl', 'Torre de Kuala Lumpur', 101.7038, 3.1528, 421),
    H('merdeka-118', 'Merdeka 118', 101.7004, 3.1414, 679, 100),
    H('plaza-merdeka', 'Plaza Merdeka', 101.6936, 3.1478),
    H('masjid-jamek', 'Mezquita Jamek', 101.6956, 3.1489),
  ], [R('Klang (confluencia con el Gombak)', 101.6957, 3.1488)]),
  C('hanoi', 'Hanói', 'Hanoi', 'VNM', [105.8542, 21.0285], 12.5, 0, 55, [
    H('lago-hoan-kiem', 'Lago Hoàn Kiếm', 105.8524, 21.0287),
    H('mausoleo-ho-chi-minh', 'Mausoleo de Ho Chi Minh', 105.8346, 21.0368),
    H('templo-literatura', 'Templo de la Literatura', 105.8355, 21.0293),
    H('opera-hanoi', 'Ópera de Hanói', 105.8575, 21.0243),
    H('landmark-72', 'Keangnam Landmark 72', 105.7838, 21.0170, 336, 150),
  ], [R('Rojo', 105.8650, 21.0400)], [P('Puente Long Biên', 105.8600, 21.0430, 150), P('Puente Nhật Tân', 105.8240, 21.0960, 500)]),
  C('ho-chi-minh', 'Ciudad Ho Chi Minh', 'Ho Chi Minh City', 'VNM', [106.7009, 10.7769], 13, 0, 55, [
    H('landmark-81', 'Landmark 81', 106.7218, 10.7949, 461, 100),
    H('bitexco', 'Torre Bitexco', 106.7044, 10.7716, 262),
    H('palacio-reunificacion', 'Palacio de la Reunificación', 106.6953, 10.7770),
    H('catedral-notre-dame-saigon', 'Catedral de Notre-Dame de Saigón', 106.6990, 10.7798),
    H('correos-saigon', 'Oficina Central de Correos', 106.7000, 10.7800),
  ], [R('Saigón', 106.7080, 10.7750)], [P('Puente Ba Son', 106.7120, 10.7840, 300)]),
  // ── Asia meridional ────────────────────────────────────────────────────────────────────────────────────────────
  C('bombay', 'Bombay', 'Mumbai', 'IND', [72.8340, 18.9400], 12.5, 0, 55, [
    H('puerta-india-bombay', 'Puerta de la India', 72.8347, 18.9220),
    H('csmt', 'Estación Chhatrapati Shivaji', 72.8355, 18.9398),
    H('hotel-taj-mahal-palace', 'Hotel Taj Mahal Palace', 72.8333, 18.9217),
    H('haji-ali', 'Mezquita Haji Ali', 72.8090, 18.9827, null, 100),
    H('antilia', 'Antilia', 72.8105, 18.9682, 173, 150),
  ], [R('Mar Arábigo (bahía de Back Bay)', 72.8180, 18.9450)], [P('Puente marítimo Bandra-Worli', 72.8170, 19.0380, 300)],
  {nota: 'Centro en el sur histórico (Fort/Colaba); Natural Earth sitúa el punto de la aglomeración más al norte.'}),
  C('delhi', 'Delhi', 'Delhi', 'IND', [77.2195, 28.6250], 12, 0, 55, [
    H('puerta-india-delhi', 'Puerta de la India', 77.2295, 28.6129),
    H('fuerte-rojo', 'Fuerte Rojo', 77.2410, 28.6562),
    H('qutub-minar', 'Qutb Minar', 77.1855, 28.5245, 73),
    H('templo-loto', 'Templo del Loto', 77.2588, 28.5535),
    H('rashtrapati-bhavan', 'Rashtrapati Bhavan', 77.1994, 28.6143),
    H('jama-masjid', 'Jama Masjid', 77.2334, 28.6507),
  ], [R('Yamuna', 77.2500, 28.6200)], [P('Signature Bridge', 77.2380, 28.7050, 200)]),
  C('bangalore', 'Bangalore', 'Bengaluru', 'IND', [77.5946, 12.9716], 12.5, 0, 55, [
    H('vidhana-soudha', 'Vidhana Soudha', 77.5907, 12.9791),
    H('palacio-bangalore', 'Palacio de Bangalore', 77.5921, 12.9988, null, 120),
    H('lalbagh', 'Jardín Botánico Lalbagh', 77.5848, 12.9507, null, 200),
    H('ub-city', 'UB City', 77.5960, 12.9716, null, 150),
  ]),
  C('calcuta', 'Calcuta', 'Kolkata', 'IND', [88.3500, 22.5700], 12.5, 0, 55, [
    H('victoria-memorial', 'Victoria Memorial', 88.3426, 22.5448),
    H('templo-dakshineswar', 'Templo de Dakshineswar', 88.3576, 22.6550, null, 120),
    H('edificio-escritores', 'Writers\' Building', 88.3487, 22.5730, null, 120),
    H('puente-howrah', 'Puente Howrah', 88.3468, 22.5851, 82),
  ], [R('Hugli', 88.3450, 22.5800)], [P('Puente Howrah (Rabindra Setu)', 88.3468, 22.5851), P('Vidyasagar Setu', 88.3304, 22.5574, 150)]),
  C('karachi', 'Karachi', 'Karachi', 'PAK', [67.0300, 24.8600], 12, 0, 55, [
    H('mazar-e-quaid', 'Mazar-e-Quaid', 67.0410, 24.8754, null, 100),
    H('frere-hall', 'Frere Hall', 67.0310, 24.8476, null, 150),
    H('masjid-e-tooba', 'Mezquita Tooba', 67.0657, 24.8186, null, 400),
    H('puerto-karachi', 'Puerto de Karachi', 66.9800, 24.8350, null, 800),
  ]),
  C('islamabad', 'Islamabad', 'Islamabad', 'PAK', [73.0700, 33.7100], 12, 0, 55, [
    H('mezquita-faisal', 'Mezquita Faisal', 73.0379, 33.7295),
    H('monumento-pakistan', 'Monumento de Pakistán', 73.0686, 33.6932),
    H('parlamento-pakistan', 'Parlamento', 73.0985, 33.7300, null, 200),
    H('centaurus', 'The Centaurus', 73.0518, 33.7076, null, 150),
  ]),
  C('daca', 'Daca', 'Dhaka', 'BGD', [90.4000, 23.7400], 12, 0, 55, [
    H('jatiya-sangsad-bhaban', 'Jatiya Sangsad Bhaban (Parlamento)', 90.3786, 23.7626),
    H('fuerte-lalbagh', 'Fuerte de Lalbagh', 90.3880, 23.7190, null, 120),
    H('ahsan-manzil', 'Ahsan Manzil', 90.4060, 23.7086, null, 120),
    H('shaheed-minar', 'Shaheed Minar', 90.3964, 23.7271, null, 120),
  ], [R('Buriganga', 90.4000, 23.7020)]),
  C('kabul', 'Kabul', 'Kabul', 'AFG', [69.1723, 34.5281], 12, 0, 55, [
    H('palacio-darul-aman', 'Palacio Darul Aman', 69.1206, 34.4648, null, 120),
    H('arg-kabul', 'Arg (palacio presidencial)', 69.1700, 34.5330, null, 250),
    H('jardines-babur', 'Jardines de Babur', 69.1575, 34.5032, null, 200),
  ], [R('Kabul', 69.1700, 34.5180)]),
  // ── Oriente Próximo y Asia central ─────────────────────────────────────────────────────────────────────────────
  C('teheran', 'Teherán', 'Tehran', 'IRN', [51.3890, 35.6892], 11.5, 0, 55, [
    H('torre-azadi', 'Torre Azadi', 51.3380, 35.6997, 45),
    H('torre-milad', 'Torre Milad', 51.3753, 35.7448, 435),
    H('palacio-golestan', 'Palacio de Golestán', 51.4205, 35.6800),
    H('gran-bazar-teheran', 'Gran Bazar', 51.4220, 35.6740, null, 200),
  ], [], [P('Puente Tabiat', 51.4210, 35.7540, 150)]),
  C('bagdad', 'Bagdad', 'Baghdad', 'IRQ', [44.3900, 33.3150], 12, 0, 55, [
    H('monumento-martir-bagdad', 'Monumento al Mártir (Al-Shaheed)', 44.4404, 33.3438, null, 150),
    H('espadas-qadisiya', 'Espadas de Qadisiya (Arco de la Victoria)', 44.3850, 33.3040, null, 400),
    H('mezquita-kadhimiya', 'Mezquita Al-Kadhimiya', 44.3381, 33.3800, null, 150),
    H('zona-verde', 'Zona Verde (Zona Internacional)', 44.3900, 33.3050, null, 800),
  ], [R('Tigris', 44.3950, 33.3200)], [P('Puente Al-Jumhuriya', 44.3995, 33.3150, 500), P('Puente 14 de Julio (colgante)', 44.3820, 33.3000, 600)]),
  C('riad', 'Riad', 'Riyadh', 'SAU', [46.6800, 24.7000], 11.5, 0, 55, [
    H('kingdom-centre', 'Kingdom Centre', 46.6741, 24.7113, 302),
    H('al-faisaliyah', 'Torre Al Faisaliyah', 46.6853, 24.6903, 267),
    H('fuerte-masmak', 'Fuerte Masmak', 46.7135, 24.6312),
    H('kafd', 'Distrito Financiero Rey Abdalá', 46.6400, 24.7650, null, 500),
    H('at-turaif', 'At-Turaif (Diriyah)', 46.5730, 24.7340, null, 200),
  ], [], [], {nota: 'Centro en el eje de Olaya (Kingdom Centre); Natural Earth sitúa el punto en el centro histórico, 8 km al sureste.'}),
  C('dubai', 'Dubái', 'Dubai', 'ARE', [55.2744, 25.1972], 12.5, 0, 55, [
    H('burj-khalifa', 'Burj Khalifa', 55.2744, 25.1972, 828),
    H('burj-al-arab', 'Burj al Arab', 55.1853, 25.1412, 321),
    H('palm-jumeirah', 'Palm Jumeirah', 55.1390, 25.1124, null, 500),
    H('marco-dubai', 'Marco de Dubái', 55.3004, 25.2354, 150),
    H('museo-futuro', 'Museo del Futuro', 55.2822, 25.2192),
  ], [R('Creek de Dubái', 55.3100, 25.2500)]),
  C('abu-dabi', 'Abu Dabi', 'Abu Dhabi', 'ARE', [54.3773, 24.4539], 12, 0, 55, [
    H('mezquita-sheikh-zayed', 'Gran Mezquita Sheikh Zayed', 54.4747, 24.4128),
    H('palacio-emirates', 'Emirates Palace', 54.3172, 24.4614),
    H('louvre-abu-dabi', 'Louvre Abu Dabi', 54.3982, 24.5336),
    H('qasr-al-watan', 'Qasr Al Watan', 54.3053, 24.4621, null, 120),
  ], [], [P('Puente Sheikh Zayed', 54.4237, 24.4640, 500)]),
  C('doha', 'Doha', 'Doha', 'QAT', [51.5310, 25.2854], 12.5, 0, 55, [
    H('museo-nacional-qatar', 'Museo Nacional de Qatar', 51.5490, 25.2870, null, 120),
    H('museo-arte-islamico', 'Museo de Arte Islámico', 51.5389, 25.2953, null, 120),
    H('torre-doha', 'Torre Doha', 51.5310, 25.3220, 238, 400),
    H('estadio-lusail', 'Estadio de Lusail', 51.4904, 25.4207, null, 200),
  ]),
  C('kuwait', 'Kuwait', 'Kuwait City', 'KWT', [47.9783, 29.3759], 12.5, 0, 55, [
    H('torres-kuwait', 'Torres de Kuwait', 48.0026, 29.3895, 187),
    H('torre-liberacion', 'Torre de la Liberación', 47.9940, 29.3730, 372, 300),
    H('al-hamra', 'Torre Al Hamra', 47.9930, 29.3790, 413, 300),
    H('gran-mezquita-kuwait', 'Gran Mezquita', 47.9750, 29.3705, null, 300),
  ]),
  C('jerusalen', 'Jerusalén', 'Jerusalem', 'ISR', [35.2345, 31.7767], 13.5, 0, 55, [
    H('cupula-roca', 'Cúpula de la Roca', 35.2354, 31.7780),
    H('muro-lamentaciones', 'Muro de las Lamentaciones', 35.2342, 31.7767),
    H('santo-sepulcro', 'Basílica del Santo Sepulcro', 35.2296, 31.7784),
    H('torre-david', 'Torre de David', 35.2280, 31.7762),
    H('knesset', 'Knéset', 35.2053, 31.7767),
  ], [], [], {nota: 'Estatus disputado: la Ciudad Vieja está en Jerusalén Este (territorio ocupado según la ONU). ISO-3 ISR solo como referencia práctica.'}),
  C('tel-aviv', 'Tel Aviv', 'Tel Aviv', 'ISR', [34.7818, 32.0853], 12.5, 0, 55, [
    H('torres-azrieli', 'Torres Azrieli', 34.7920, 32.0745),
    H('torre-reloj-jaffa', 'Torre del Reloj de Jaffa', 34.7562, 32.0549),
    H('plaza-rabin', 'Plaza Rabin', 34.7810, 32.0810),
    H('kirya', 'HaKirya (Ministerio de Defensa)', 34.7860, 32.0730, null, 300),
  ], [R('Yarkon', 34.7900, 32.1000)]),
  C('beirut', 'Beirut', 'Beirut', 'LBN', [35.5018, 33.8938], 13, 0, 55, [
    H('plaza-martires-beirut', 'Plaza de los Mártires', 35.5070, 33.8960),
    H('silos-puerto-beirut', 'Silos del puerto (explosión de 2020)', 35.5180, 33.9010, null, 150),
    H('mezquita-mohammad-al-amin', 'Mezquita Mohammad al-Amin', 35.5060, 33.8955),
    H('roca-paloma', 'Roca de la Paloma (Raouché)', 35.4700, 33.8900, null, 150),
  ]),
  C('damasco', 'Damasco', 'Damascus', 'SYR', [36.2900, 33.5130], 12.5, 0, 55, [
    H('mezquita-omeya', 'Mezquita de los Omeyas', 36.3066, 33.5116),
    H('ciudadela-damasco', 'Ciudadela de Damasco', 36.3020, 33.5115),
    H('plaza-omeya', 'Plaza de los Omeyas', 36.2860, 33.5130, null, 250),
    H('monte-qasioun', 'Monte Qasioun', 36.2830, 33.5450, null, 800),
  ], [R('Barada', 36.2950, 33.5130)]),
  C('amman', 'Ammán', 'Amman', 'JOR', [35.9300, 31.9540], 13, 0, 55, [
    H('ciudadela-amman', 'Ciudadela de Ammán', 35.9345, 31.9545),
    H('teatro-romano-amman', 'Teatro romano', 35.9395, 31.9517),
    H('mezquita-rey-abdala', 'Mezquita del Rey Abdalá I', 35.9130, 31.9620, null, 120),
    H('jordan-gate', 'Jordan Gate Towers', 35.8790, 31.9650, null, 400),
  ]),
  C('estambul', 'Estambul', 'Istanbul', 'TUR', [28.9784, 41.0082], 12.5, 0, 55, [
    H('santa-sofia', 'Santa Sofía', 28.9802, 41.0086),
    H('mezquita-azul', 'Mezquita Azul', 28.9768, 41.0054),
    H('palacio-topkapi', 'Palacio de Topkapi', 28.9834, 41.0115),
    H('torre-galata', 'Torre de Gálata', 28.9741, 41.0256, 67),
    H('palacio-dolmabahce', 'Palacio de Dolmabahçe', 29.0006, 41.0391),
  ], [R('Bósforo', 29.0100, 41.0400), R('Cuerno de Oro', 28.9650, 41.0280)],
  [P('Puente de los Mártires del 15 de Julio (del Bósforo)', 29.0360, 41.0450, 150), P('Puente de Gálata', 28.9730, 41.0200),
    P('Puente Fatih Sultan Mehmet', 29.0600, 41.0910, 200)]),
  C('ankara', 'Ankara', 'Ankara', 'TUR', [32.8597, 39.9334], 12, 0, 55, [
    H('anitkabir', 'Anıtkabir', 32.8369, 39.9254),
    H('mezquita-kocatepe', 'Mezquita Kocatepe', 32.8606, 39.9165),
    H('castillo-ankara', 'Castillo de Ankara', 32.8640, 39.9410),
    H('atakule', 'Atakule', 32.8570, 39.8860, 125, 120),
    H('gran-asamblea-turquia', 'Gran Asamblea Nacional', 32.8510, 39.9110, null, 250),
  ]),
  C('baku', 'Bakú', 'Baku', 'AZE', [49.8500, 40.3800], 12.5, 0, 55, [
    H('flame-towers', 'Flame Towers', 49.8293, 40.3594, 182),
    H('torre-doncella', 'Torre de la Doncella', 49.8373, 40.3661),
    H('centro-heydar-aliyev', 'Centro Heydar Aliyev', 49.8678, 40.3961),
    H('palacio-shirvanshah', 'Palacio de los Shirvanshah', 49.8336, 40.3667),
  ]),
  C('tashkent', 'Taskent', 'Tashkent', 'UZB', [69.2790, 41.3110], 12, 0, 55, [
    H('plaza-amir-timur', 'Plaza Amir Timur', 69.2797, 41.3111, null, 100),
    H('torre-tv-tashkent', 'Torre de televisión', 69.2850, 41.3460, 375, 150),
    H('hast-imam', 'Complejo Hast Imam', 69.2370, 41.3380, null, 300),
    H('plaza-independencia-tashkent', 'Plaza de la Independencia', 69.2720, 41.3040, null, 300),
  ]),
  // ── Europa ─────────────────────────────────────────────────────────────────────────────────────────────────────
  C('moscu', 'Moscú', 'Moscow', 'RUS', [37.6173, 55.7558], 12, 0, 55, [
    H('kremlin', 'Kremlin', 37.6175, 55.7520),
    H('plaza-roja', 'Plaza Roja', 37.6208, 55.7539),
    H('san-basilio', 'Catedral de San Basilio', 37.6231, 55.7525),
    H('torre-federacion', 'Torre Federación (Moscow City)', 37.5379, 55.7496, 374),
    H('universidad-moscu', 'Universidad Estatal de Moscú', 37.5302, 55.7033, 240),
    H('cristo-salvador', 'Catedral de Cristo Salvador', 37.6055, 55.7446),
  ], [R('Moscova', 37.6200, 55.7490)], [P('Puente Bolshoi Moskvoretski', 37.6266, 55.7484), P('Puente Patriarshi', 37.6080, 55.7430), P('Puente de Crimea', 37.6000, 55.7340, 200)]),
  C('san-petersburgo', 'San Petersburgo', 'Saint Petersburg', 'RUS', [30.3141, 59.9386], 12.5, 0, 55, [
    H('hermitage', 'Palacio de Invierno (Hermitage)', 30.3146, 59.9398),
    H('catedral-san-isaac', 'Catedral de San Isaac', 30.3061, 59.9341),
    H('fortaleza-pedro-pablo', 'Fortaleza de Pedro y Pablo', 30.3166, 59.9500),
    H('salvador-sangre-derramada', 'Iglesia del Salvador sobre la Sangre Derramada', 30.3289, 59.9400),
    H('lakhta-center', 'Lakhta Center', 30.1782, 59.9871, 462),
  ], [R('Nevá', 30.3200, 59.9450)], [P('Puente del Palacio', 30.3085, 59.9415), P('Puente de la Trinidad', 30.3270, 59.9490)]),
  C('kiev', 'Kiev', 'Kyiv', 'UKR', [30.5241, 50.4501], 12, 0, 55, [
    H('maidan', 'Plaza de la Independencia (Maidán)', 30.5241, 50.4501),
    H('santa-sofia-kiev', 'Catedral de Santa Sofía', 30.5144, 50.4529),
    H('lavra-pechersk', 'Lavra de Kiev-Pechersk', 30.5571, 50.4344),
    H('madre-patria', 'Monumento Madre Patria', 30.5631, 50.4265, 102),
    H('rada-suprema', 'Rada Suprema', 30.5367, 50.4473),
  ], [R('Dniéper', 30.5700, 50.4500)], [P('Puente Paton', 30.5800, 50.4230, 200), P('Puente del Metro', 30.5600, 50.4420, 250)]),
  C('minsk', 'Minsk', 'Minsk', 'BLR', [27.5615, 53.9045], 12, 0, 55, [
    H('plaza-independencia-minsk', 'Plaza de la Independencia', 27.5470, 53.8960, null, 120),
    H('biblioteca-nacional-bielorrusia', 'Biblioteca Nacional', 27.6460, 53.9310, null, 150),
    H('isla-lagrimas', 'Isla de las Lágrimas', 27.5560, 53.9090, null, 200),
  ], [R('Svislach', 27.5600, 53.9080)]),
  C('varsovia', 'Varsovia', 'Warsaw', 'POL', [21.0122, 52.2297], 12.5, 0, 55, [
    H('palacio-cultura', 'Palacio de la Cultura y la Ciencia', 21.0067, 52.2318, 237),
    H('castillo-real-varsovia', 'Castillo Real', 21.0141, 52.2479),
    H('plaza-mercado-varsovia', 'Plaza del Mercado (Ciudad Vieja)', 21.0122, 52.2497),
    H('palacio-wilanow', 'Palacio de Wilanów', 21.0903, 52.1650, null, 120),
  ], [R('Vístula', 21.0300, 52.2400)], [P('Puente Świętokrzyski', 21.0330, 52.2400, 250), P('Puente Poniatowski', 21.0430, 52.2330, 250)]),
  C('berlin', 'Berlín', 'Berlin', 'DEU', [13.4050, 52.5200], 12.5, 0, 55, [
    H('puerta-brandeburgo', 'Puerta de Brandeburgo', 13.3777, 52.5163),
    H('reichstag', 'Reichstag', 13.3761, 52.5186),
    H('torre-tv-berlin', 'Torre de televisión (Fernsehturm)', 13.4094, 52.5208, 368),
    H('checkpoint-charlie', 'Checkpoint Charlie', 13.3904, 52.5075),
    H('east-side-gallery', 'East Side Gallery', 13.4397, 52.5050, null, 200),
  ], [R('Spree', 13.4000, 52.5170)], [P('Oberbaumbrücke', 13.4457, 52.5019)]),
  C('praga', 'Praga', 'Prague', 'CZE', [14.4213, 50.0875], 13, 0, 55, [
    H('castillo-praga', 'Castillo de Praga', 14.4005, 50.0905),
    H('reloj-astronomico', 'Reloj astronómico', 14.4207, 50.0870),
    H('casa-danzante', 'Casa Danzante', 14.4141, 50.0755),
    H('puente-carlos', 'Puente de Carlos', 14.4114, 50.0865),
  ], [R('Moldava', 14.4130, 50.0850)], [P('Puente de Carlos', 14.4114, 50.0865)]),
  C('viena', 'Viena', 'Vienna', 'AUT', [16.3738, 48.2082], 12.5, 0, 55, [
    H('catedral-san-esteban', 'Catedral de San Esteban', 16.3731, 48.2085),
    H('palacio-schonbrunn', 'Palacio de Schönbrunn', 16.3122, 48.1845),
    H('hofburg', 'Hofburg', 16.3656, 48.2066),
    H('noria-prater', 'Noria del Prater', 16.3958, 48.2166),
    H('palacio-belvedere', 'Palacio Belvedere', 16.3809, 48.1915),
  ], [R('Danubio', 16.4100, 48.2300), R('Canal del Danubio', 16.3800, 48.2150)], [P('Reichsbrücke', 16.4130, 48.2280, 200)]),
  C('budapest', 'Budapest', 'Budapest', 'HUN', [19.0402, 47.4979], 12.5, 0, 55, [
    H('parlamento-budapest', 'Parlamento', 19.0457, 47.5071),
    H('bastion-pescadores', 'Bastión de los Pescadores', 19.0347, 47.5022),
    H('castillo-buda', 'Castillo de Buda', 19.0396, 47.4962),
    H('plaza-heroes', 'Plaza de los Héroes', 19.0778, 47.5150),
    H('basilica-san-esteban', 'Basílica de San Esteban', 19.0540, 47.5009),
  ], [R('Danubio', 19.0450, 47.4990)], [P('Puente de las Cadenas', 19.0436, 47.4989), P('Puente Isabel', 19.0487, 47.4907), P('Puente Margarita', 19.0464, 47.5141)]),
  C('bucarest', 'Bucarest', 'Bucharest', 'ROU', [26.1025, 44.4268], 12, 0, 55, [
    H('palacio-parlamento-bucarest', 'Palacio del Parlamento', 26.0875, 44.4275),
    H('ateneo-rumano', 'Ateneo Rumano', 26.0973, 44.4413),
    H('arco-triunfo-bucarest', 'Arco del Triunfo', 26.0784, 44.4672),
    H('plaza-revolucion-bucarest', 'Plaza de la Revolución', 26.0970, 44.4395, null, 100),
  ], [R('Dâmbovița', 26.1000, 44.4300)]),
  C('belgrado', 'Belgrado', 'Belgrade', 'SRB', [20.4570, 44.8125], 12.5, 0, 55, [
    H('kalemegdan', 'Fortaleza de Kalemegdan', 20.4500, 44.8231),
    H('templo-san-sava', 'Templo de San Sava', 20.4686, 44.7981),
    H('asamblea-nacional-serbia', 'Asamblea Nacional', 20.4650, 44.8117),
    H('torre-belgrado', 'Torre Belgrado (Belgrade Waterfront)', 20.4500, 44.8080, 168, 400),
  ], [R('Sava', 20.4450, 44.8100), R('Danubio', 20.4600, 44.8300)], [P('Puente Gazela', 20.4400, 44.7980, 300), P('Puente Ada', 20.4220, 44.7920, 300)]),
  C('atenas', 'Atenas', 'Athens', 'GRC', [23.7275, 37.9800], 13, 0, 55, [
    H('partenon', 'Partenón (Acrópolis)', 23.7265, 37.9715),
    H('parlamento-grecia', 'Parlamento (plaza Syntagma)', 23.7366, 37.9755),
    H('templo-zeus-olimpico', 'Templo de Zeus Olímpico', 23.7331, 37.9693),
    H('estadio-panathinaiko', 'Estadio Panathinaikó', 23.7411, 37.9683),
    H('licabeto', 'Monte Licabeto', 23.7430, 37.9819),
  ]),
  C('roma', 'Roma', 'Rome', 'ITA', [12.4830, 41.8960], 13, 0, 55, [
    H('coliseo', 'Coliseo', 12.4922, 41.8902),
    H('san-pedro', 'Basílica de San Pedro (Vaticano)', 12.4534, 41.9022),
    H('panteon-roma', 'Panteón', 12.4769, 41.8986),
    H('fontana-trevi', 'Fontana di Trevi', 12.4833, 41.9009),
    H('altar-patria', 'Altar de la Patria', 12.4828, 41.8946),
    H('castel-sant-angelo', 'Castillo de Sant\'Angelo', 12.4663, 41.9031),
  ], [R('Tíber', 12.4740, 41.8960)], [P('Puente Sant\'Angelo', 12.4667, 41.9015), P('Puente Sisto', 12.4710, 41.8925)]),
  C('paris', 'París', 'Paris', 'FRA', [2.3400, 48.8580], 12.5, -20, 55, [
    H('torre-eiffel', 'Torre Eiffel', 2.2945, 48.8584, 330),
    H('arco-triunfo', 'Arco de Triunfo', 2.2950, 48.8738, 50),
    H('notre-dame', 'Notre-Dame', 2.3499, 48.8530),
    H('louvre-piramide', 'Museo del Louvre', 2.3364, 48.8606),
    H('sacre-coeur', 'Sacré-Cœur', 2.3431, 48.8867),
    H('torre-montparnasse', 'Torre Montparnasse', 2.3220, 48.8421, 210),
  ], [R('Sena', 2.3300, 48.8600)], [P('Pont Neuf', 2.3413, 48.8571), P('Puente Alejandro III', 2.3136, 48.8638), P('Puente de Bir-Hakeim', 2.2875, 48.8556)]),
  C('londres', 'Londres', 'London', 'GBR', [-0.1100, 51.5072], 12.5, 0, 55, [
    H('big-ben', 'Big Ben (Palacio de Westminster)', -0.1246, 51.5007, 96),
    H('torre-londres', 'Torre de Londres', -0.0759, 51.5081),
    H('london-eye', 'London Eye', -0.1196, 51.5033, 135),
    H('the-shard', 'The Shard', -0.0865, 51.5045, 310),
    H('palacio-buckingham', 'Palacio de Buckingham', -0.1419, 51.5014),
    H('st-pauls', 'Catedral de San Pablo', -0.0984, 51.5138),
  ], [R('Támesis', -0.1000, 51.5080)], [P('Tower Bridge', -0.0754, 51.5055), P('Puente de Westminster', -0.1218, 51.5008),
    P('Puente del Milenio', -0.0985, 51.5095), P('London Bridge', -0.0877, 51.5079)]),
  C('dublin', 'Dublín', 'Dublin', 'IRL', [-6.2603, 53.3480], 13, 0, 55, [
    H('trinity-college', 'Trinity College', -6.2546, 53.3438),
    H('spire-dublin', 'The Spire', -6.2603, 53.3498, 120),
    H('castillo-dublin', 'Castillo de Dublín', -6.2675, 53.3429),
    H('catedral-san-patricio', 'Catedral de San Patricio', -6.2715, 53.3395),
    H('guinness-storehouse', 'Guinness Storehouse', -6.2867, 53.3419),
  ], [R('Liffey', -6.2650, 53.3460)], [P('Ha\'penny Bridge', -6.2631, 53.3463), P('Puente O\'Connell', -6.2592, 53.3473), P('Puente Samuel Beckett', -6.2412, 53.3470)]),
  C('amsterdam', 'Ámsterdam', 'Amsterdam', 'NLD', [4.8950, 52.3700], 13, 0, 55, [
    H('palacio-real-amsterdam', 'Palacio Real (plaza Dam)', 4.8913, 52.3731),
    H('rijksmuseum', 'Rijksmuseum', 4.8852, 52.3600),
    H('casa-ana-frank', 'Casa de Ana Frank', 4.8840, 52.3752),
    H('estacion-central-amsterdam', 'Estación Central', 4.9003, 52.3791),
  ], [R('IJ', 4.9000, 52.3830), R('Amstel', 4.9020, 52.3620)], [P('Magere Brug', 4.9020, 52.3634)]),
  C('bruselas', 'Bruselas', 'Brussels', 'BEL', [4.3600, 50.8450], 12.5, 0, 55, [
    H('grand-place', 'Grand-Place', 4.3524, 50.8467),
    H('atomium', 'Atomium', 4.3417, 50.8949, 102),
    H('manneken-pis', 'Manneken Pis', 4.3500, 50.8450),
    H('berlaymont', 'Berlaymont (Comisión Europea)', 4.3820, 50.8434),
    H('parlamento-europeo', 'Parlamento Europeo', 4.3750, 50.8386, null, 120),
  ]),
  C('ginebra', 'Ginebra', 'Geneva', 'CHE', [6.1450, 46.2050], 13, 0, 55, [
    H('jet-eau', 'Jet d\'Eau', 6.1557, 46.2073),
    H('palacio-naciones', 'Palacio de las Naciones (ONU)', 6.1404, 46.2266),
    H('catedral-san-pedro-ginebra', 'Catedral de San Pedro', 6.1484, 46.2011),
    H('cern', 'CERN (Meyrin)', 6.0532, 46.2338, null, 200),
  ], [R('Ródano', 6.1430, 46.2050), R('Lago Lemán', 6.1700, 46.2200)], [P('Puente del Mont-Blanc', 6.1490, 46.2065)]),
  C('madrid', 'Madrid', 'Madrid', 'ESP', [-3.7038, 40.4168], 12.5, 0, 55, [
    H('palacio-real-madrid', 'Palacio Real', -3.7143, 40.4179),
    H('museo-prado', 'Museo del Prado', -3.6921, 40.4138),
    H('puerta-alcala', 'Puerta de Alcalá', -3.6887, 40.4199),
    H('cuatro-torres', 'Cuatro Torres (Torre Cepsa)', -3.6890, 40.4770, 248, 150),
    H('estadio-bernabeu', 'Estadio Santiago Bernabéu', -3.6883, 40.4531),
  ], [R('Manzanares', -3.7200, 40.4100)], [P('Puente de Segovia', -3.7213, 40.4148), P('Puente de Toledo', -3.7180, 40.3990, 120)]),
  C('barcelona', 'Barcelona', 'Barcelona', 'ESP', [2.1734, 41.3900], 12.5, -45, 55, [
    H('sagrada-familia', 'Sagrada Familia', 2.1744, 41.4036, 172),
    H('park-guell', 'Park Güell', 2.1527, 41.4145),
    H('casa-batllo', 'Casa Batlló', 2.1650, 41.3916),
    H('torre-glories', 'Torre Glòries', 2.1897, 41.4036, 144),
    H('camp-nou', 'Camp Nou', 2.1228, 41.3809),
    H('catedral-barcelona', 'Catedral de Barcelona', 2.1763, 41.3840),
  ], [], [], {nota: 'rumbo −45°: alinea la cuadrícula del Ensanche con la pantalla.'}),
  C('lisboa', 'Lisboa', 'Lisbon', 'PRT', [-9.1393, 38.7150], 12.5, 0, 55, [
    H('torre-belem', 'Torre de Belém', -9.2159, 38.6916),
    H('monasterio-jeronimos', 'Monasterio de los Jerónimos', -9.2065, 38.6979),
    H('plaza-comercio', 'Plaza del Comercio', -9.1366, 38.7076),
    H('castillo-san-jorge', 'Castillo de San Jorge', -9.1334, 38.7139),
    H('cristo-rei', 'Cristo Rei', -9.1711, 38.6786, 110),
  ], [R('Tajo', -9.1500, 38.6950)], [P('Puente 25 de Abril', -9.1772, 38.6894), P('Puente Vasco da Gama', -9.0410, 38.7570, 400)]),
  C('estocolmo', 'Estocolmo', 'Stockholm', 'SWE', [18.0686, 59.3293], 12.5, 0, 55, [
    H('palacio-real-estocolmo', 'Palacio Real', 18.0716, 59.3268),
    H('ayuntamiento-estocolmo', 'Ayuntamiento', 18.0548, 59.3275),
    H('museo-vasa', 'Museo Vasa', 18.0915, 59.3280),
    H('gamla-stan', 'Gamla Stan', 18.0710, 59.3250, null, 200),
  ], [R('Lago Mälaren / Saltsjön', 18.0750, 59.3240)]),
  C('copenhague', 'Copenhague', 'Copenhagen', 'DNK', [12.5683, 55.6761], 12.5, 0, 55, [
    H('sirenita', 'La Sirenita', 12.5993, 55.6929),
    H('tivoli', 'Jardines Tivoli', 12.5681, 55.6737),
    H('nyhavn', 'Nyhavn', 12.5910, 55.6798),
    H('amalienborg', 'Palacio de Amalienborg', 12.5931, 55.6840),
    H('christiansborg', 'Palacio de Christiansborg', 12.5799, 55.6761),
  ], [R('Puerto de Copenhague', 12.5900, 55.6750)], [P('Knippelsbro', 12.5880, 55.6730, 120)]),
  C('helsinki', 'Helsinki', 'Helsinki', 'FIN', [24.9384, 60.1699], 13, 0, 55, [
    H('catedral-helsinki', 'Catedral de Helsinki', 24.9522, 60.1704),
    H('catedral-uspenski', 'Catedral Uspenski', 24.9600, 60.1685),
    H('suomenlinna', 'Suomenlinna', 24.9875, 60.1454, null, 300),
    H('estacion-central-helsinki', 'Estación Central', 24.9414, 60.1710),
  ]),
  // ── África ─────────────────────────────────────────────────────────────────────────────────────────────────────
  C('el-cairo', 'El Cairo', 'Cairo', 'EGY', [31.2357, 30.0444], 12, 0, 55, [
    H('piramide-keops', 'Gran Pirámide de Guiza', 31.1342, 29.9792, 139),
    H('esfinge', 'Gran Esfinge', 31.1376, 29.9753),
    H('plaza-tahrir', 'Plaza Tahrir', 31.2357, 30.0444),
    H('torre-cairo', 'Torre de El Cairo', 31.2243, 30.0459, 187),
    H('ciudadela-saladino', 'Ciudadela de Saladino', 31.2610, 30.0287),
    H('museo-egipcio', 'Museo Egipcio', 31.2336, 30.0478),
  ], [R('Nilo', 31.2300, 30.0450)], [P('Puente Qasr al-Nil', 31.2297, 30.0434), P('Puente 6 de Octubre', 31.2300, 30.0530, 250)]),
  C('lagos', 'Lagos', 'Lagos', 'NGA', [3.3958, 6.4550], 12, 0, 55, [
    H('teatro-nacional-lagos', 'Teatro Nacional', 3.3770, 6.4760, null, 200),
    H('eko-atlantic', 'Eko Atlantic', 3.4100, 6.4100, null, 800),
    H('plaza-tafawa-balewa', 'Plaza Tafawa Balewa', 3.3990, 6.4500, null, 300),
  ], [R('Laguna de Lagos', 3.4000, 6.4700)], [P('Third Mainland Bridge', 3.4000, 6.5000, 800), P('Puente Carter', 3.3870, 6.4650, 400),
    P('Puente Lekki-Ikoyi', 3.4380, 6.4450, 400)]),
  C('kinsasa', 'Kinsasa', 'Kinshasa', 'COD', [15.3070, -4.3150], 12, 0, 55, [
    H('palacio-pueblo-kinsasa', 'Palacio del Pueblo', 15.2970, -4.3260, null, 500),
    H('boulevard-30-junio', 'Bulevar del 30 de Junio', 15.3100, -4.3100, null, 500),
    H('estadio-martires', 'Estadio de los Mártires', 15.3020, -4.3340, null, 500),
    H('torre-limete', 'Torre de Limete', 15.345467, -4.374384, 210, 15), // OSM way 57890331 (man_made=tower), como src/hitos-registro.ts
  ], [R('Congo', 15.3000, -4.2950)]),
  C('johannesburgo', 'Johannesburgo', 'Johannesburg', 'ZAF', [28.0473, -26.2041], 12.5, 0, 55, [
    H('carlton-centre', 'Carlton Centre', 28.0478, -26.2057, 223),
    H('torre-hillbrow', 'Torre Hillbrow', 28.0490, -26.1906, 269),
    H('constitution-hill', 'Constitution Hill', 28.0420, -26.1890, null, 150),
    H('torres-orlando', 'Torres de Orlando (Soweto)', 27.9290, -26.2550, null, 400),
  ], [], [P('Puente Nelson Mandela', 28.0410, -26.1960, 150)]),
  C('ciudad-del-cabo', 'Ciudad del Cabo', 'Cape Town', 'ZAF', [18.4241, -33.9249], 12, 0, 55, [
    H('montana-mesa', 'Montaña de la Mesa', 18.4039, -33.9628, null, 300),
    H('waterfront-va', 'V&A Waterfront', 18.4197, -33.9036),
    H('isla-robben', 'Isla Robben', 18.3667, -33.8067, null, 300),
    H('castillo-buena-esperanza', 'Castillo de Buena Esperanza', 18.4276, -33.9258),
    H('estadio-ciudad-cabo', 'Estadio de Ciudad del Cabo', 18.4113, -33.9035),
  ]),
  C('nairobi', 'Nairobi', 'Nairobi', 'KEN', [36.8219, -1.2921], 12.5, 0, 55, [
    H('kicc', 'Centro Internacional de Conferencias Kenyatta', 36.8231, -1.2889),
    H('parlamento-kenia', 'Parlamento', 36.8190, -1.2890, null, 200),
    H('uhuru-park', 'Parque Uhuru', 36.8170, -1.2900, null, 300),
    H('britam-tower', 'Britam Tower', 36.8070, -1.2970, 200, 400),
  ]),
  C('addis-abeba', 'Adís Abeba', 'Addis Ababa', 'ETH', [38.7578, 9.0200], 12, 0, 55, [
    H('meskel-square', 'Plaza Meskel', 38.7613, 9.0105, null, 120),
    H('catedral-santisima-trinidad-addis', 'Catedral de la Santísima Trinidad', 38.7643, 9.0305, null, 150),
    H('sede-union-africana', 'Sede de la Unión Africana', 38.7449, 9.0049, null, 150),
  ]),
  C('casablanca', 'Casablanca', 'Casablanca', 'MAR', [-7.6100, 33.5900], 12.5, 0, 55, [
    H('mezquita-hassan-ii', 'Mezquita Hassan II', -7.6327, 33.6083, 210),
    H('twin-center', 'Casablanca Twin Center', -7.6320, 33.5860, 115, 400),
    H('plaza-mohammed-v', 'Plaza Mohammed V', -7.6190, 33.5920, null, 300),
    H('medina-casablanca', 'Antigua Medina', -7.6170, 33.6030, null, 300),
  ]),
  C('argel', 'Argel', 'Algiers', 'DZA', [3.0588, 36.7538], 12.5, 0, 55, [
    H('maqam-echahid', 'Monumento a los Mártires (Maqam Echahid)', 3.0700, 36.7460, 92, 300),
    H('gran-mezquita-argel', 'Gran Mezquita de Argel', 3.1380, 36.7340, 265, 300),
    H('casba-argel', 'Casba', 3.0600, 36.7850, null, 300),
    H('notre-dame-africa', 'Nuestra Señora de África', 3.0400, 36.8010, null, 300),
  ]),
  C('jartum', 'Jartum', 'Khartoum', 'SDN', [32.5330, 15.5950], 12, 0, 55, [
    H('al-mogran', 'Confluencia de los Nilos (Al-Mogran)', 32.5050, 15.6100, null, 500),
    H('palacio-presidencial-jartum', 'Palacio Presidencial', 32.5340, 15.6110, null, 400),
    H('hotel-corinthia-jartum', 'Hotel Corinthia (el Huevo)', 32.5135, 15.6065, 77, 40), // OSM node/6010786251; el punto anterior caía a 1,3 km
  ], [R('Nilo Azul', 32.5400, 15.6100), R('Nilo Blanco', 32.4950, 15.5900)], [P('Puente de Tuti', 32.5200, 15.6140, 500)]),
  C('dakar', 'Dakar', 'Dakar', 'SEN', [-17.4500, 14.6928], 12.5, 0, 55, [
    H('renacimiento-africano', 'Monumento al Renacimiento Africano', -17.4950, 14.7221, 49, 40), // OSM way/164457299 (Q470763)
    H('isla-goree', 'Isla de Gorée', -17.3980, 14.6670, null, 200),
    H('palacio-presidencial-dakar', 'Palacio Presidencial', -17.4370, 14.6670, null, 400),
  ]),
  // ── América del Norte ──────────────────────────────────────────────────────────────────────────────────────────
  C('nueva-york', 'Nueva York', 'New York', 'USA', [-73.9851, 40.7589], 12.5, 29, 55, [
    H('empire-state', 'Empire State Building', -73.9857, 40.7484, 443),
    H('estatua-libertad', 'Estatua de la Libertad', -74.0445, 40.6892, 93),
    H('one-world-trade', 'One World Trade Center', -74.0134, 40.7127, 541),
    H('chrysler', 'Edificio Chrysler', -73.9755, 40.7516, 319),
    H('central-park', 'Central Park', -73.9654, 40.7829, null, 500),
    H('times-square', 'Times Square', -73.9855, 40.7580),
  ], [R('Hudson', -74.0150, 40.7500), R('East River', -73.9700, 40.7400)],
  [P('Puente de Brooklyn', -73.9969, 40.7061), P('Puente de Manhattan', -73.9908, 40.7075), P('Puente George Washington', -73.9527, 40.8517),
    P('Puente Verrazzano', -74.0446, 40.6066)], {nota: 'rumbo 29°: alinea la cuadrícula de Manhattan con la pantalla.'}),
  C('washington', 'Washington', 'Washington, D.C.', 'USA', [-77.0230, 38.8895], 13, 0, 55, [
    H('capitolio', 'Capitolio', -77.0091, 38.8899, 88),
    H('casa-blanca', 'Casa Blanca', -77.0365, 38.8977),
    H('monumento-washington', 'Monumento a Washington', -77.0353, 38.8895, 169),
    H('lincoln-memorial', 'Monumento a Lincoln', -77.0502, 38.8893),
    H('pentagono', 'Pentágono', -77.0563, 38.8719),
  ], [R('Potomac', -77.0550, 38.8800)], [P('Puente Memorial de Arlington', -77.0558, 38.8875), P('Puentes de la calle 14', -77.0430, 38.8770, 250)]),
  C('los-angeles', 'Los Ángeles', 'Los Angeles', 'USA', [-118.2500, 34.0500], 11.5, 0, 55, [
    H('letrero-hollywood', 'Letrero de Hollywood', -118.3217, 34.1341),
    H('observatorio-griffith', 'Observatorio Griffith', -118.3004, 34.1184),
    H('wilshire-grand', 'Wilshire Grand Center', -118.2592, 34.0502, 335),
    H('us-bank-tower', 'U.S. Bank Tower', -118.2541, 34.0511, 310),
    H('walt-disney-concert-hall', 'Walt Disney Concert Hall', -118.2498, 34.0553),
    H('muelle-santa-monica', 'Muelle de Santa Mónica', -118.4973, 34.0094),
  ], [R('Los Ángeles', -118.2280, 34.0450)], [P('Viaducto de la calle Sexta', -118.2280, 34.0410, 150)]),
  C('chicago', 'Chicago', 'Chicago', 'USA', [-87.6298, 41.8800], 13, 0, 55, [
    H('willis-tower', 'Willis Tower', -87.6359, 41.8789, 442),
    H('cloud-gate', 'Cloud Gate', -87.6233, 41.8827),
    H('navy-pier', 'Navy Pier', -87.6051, 41.8917),
    H('trump-chicago', 'Trump International Hotel & Tower', -87.6267, 41.8889, 423),
    H('875-north-michigan', '875 North Michigan (antiguo John Hancock)', -87.6232, 41.8988, 344),
  ], [R('Chicago', -87.6300, 41.8880)], [P('Puente DuSable (Michigan Avenue)', -87.6245, 41.8886)]),
  C('san-francisco', 'San Francisco', 'San Francisco', 'USA', [-122.4194, 37.7849], 12.5, 0, 55, [
    H('golden-gate', 'Puente Golden Gate', -122.4783, 37.8199, 227),
    H('alcatraz', 'Alcatraz', -122.4230, 37.8267),
    H('salesforce-tower', 'Salesforce Tower', -122.3969, 37.7897, 326),
    H('transamerica', 'Pirámide Transamerica', -122.4028, 37.7952, 260),
    H('torre-coit', 'Torre Coit', -122.4058, 37.8024),
  ], [R('Bahía de San Francisco', -122.3900, 37.8100)], [P('Golden Gate', -122.4783, 37.8199), P('Bay Bridge', -122.3778, 37.7983, 150)]),
  C('houston', 'Houston', 'Houston', 'USA', [-95.3698, 29.7604], 12, 0, 55, [
    H('jpmorgan-chase-tower', 'JPMorgan Chase Tower', -95.3640, 29.7590, 305, 120),
    H('astrodome', 'Astrodome / NRG Park', -95.4107, 29.6847, null, 150),
    H('centro-espacial-johnson', 'Centro Espacial Johnson (NASA)', -95.0930, 29.5593, null, 300),
  ], [R('Buffalo Bayou', -95.3700, 29.7640)]),
  C('miami', 'Miami', 'Miami', 'USA', [-80.1918, 25.7700], 12.5, 0, 55, [
    H('south-beach', 'South Beach (Ocean Drive)', -80.1300, 25.7800, null, 400),
    H('puerto-miami', 'Puerto de Miami', -80.1650, 25.7780, null, 400),
    H('kaseya-center', 'Kaseya Center', -80.1870, 25.7814, null, 150),
    H('freedom-tower', 'Freedom Tower', -80.1897, 25.7803, 79, 30), // OSM way/290629021 (Q1453542)
  ], [R('Bahía Vizcaína', -80.1700, 25.7700), R('Miami', -80.1950, 25.7710)], [P('MacArthur Causeway', -80.1640, 25.7860, 400)]),
  C('toronto', 'Toronto', 'Toronto', 'CAN', [-79.3832, 43.6500], 13, -17, 55, [
    H('cn-tower', 'CN Tower', -79.3871, 43.6426, 553),
    H('rogers-centre', 'Rogers Centre', -79.3891, 43.6414),
    H('ayuntamiento-toronto', 'Ayuntamiento', -79.3839, 43.6534),
    H('casa-loma', 'Casa Loma', -79.4094, 43.6780),
    H('first-canadian-place', 'First Canadian Place', -79.3817, 43.6487, 298),
  ], [R('Lago Ontario', -79.3800, 43.6350)]),
  C('vancouver', 'Vancouver', 'Vancouver', 'CAN', [-123.1207, 49.2827], 12.5, 0, 55, [
    H('stanley-park', 'Stanley Park', -123.1443, 49.3043, null, 500),
    H('canada-place', 'Canada Place', -123.1110, 49.2888),
    H('harbour-centre', 'Harbour Centre', -123.1117, 49.2847, 147),
    H('science-world', 'Science World', -123.1036, 49.2734),
  ], [R('False Creek', -123.1200, 49.2700), R('Burrard Inlet', -123.1100, 49.2920)],
  [P('Puente Lions Gate', -123.1386, 49.3150), P('Puente de Granville', -123.1300, 49.2720, 150)]),
  // ── América Latina ─────────────────────────────────────────────────────────────────────────────────────────────
  C('ciudad-de-mexico', 'Ciudad de México', 'Mexico City', 'MEX', [-99.1500, 19.4300], 12, 0, 55, [
    H('zocalo', 'Zócalo (Catedral Metropolitana)', -99.1332, 19.4326),
    H('palacio-bellas-artes', 'Palacio de Bellas Artes', -99.1413, 19.4352),
    H('angel-independencia', 'Ángel de la Independencia', -99.1677, 19.4270, 45),
    H('torre-latinoamericana', 'Torre Latinoamericana', -99.1406, 19.4339, 182),
    H('castillo-chapultepec', 'Castillo de Chapultepec', -99.1815, 19.4204),
    H('torre-reforma', 'Torre Reforma', -99.1747, 19.4234, 246),
  ]),
  C('la-habana', 'La Habana', 'Havana', 'CUB', [-82.3600, 23.1350], 13, 0, 55, [
    H('capitolio-habana', 'Capitolio', -82.3594, 23.1352),
    H('castillo-morro-habana', 'Castillo del Morro', -82.3567, 23.1503),
    H('plaza-revolucion-habana', 'Plaza de la Revolución', -82.3843, 23.1229),
    H('catedral-habana', 'Catedral de La Habana', -82.3518, 23.1415),
    H('malecon', 'Malecón', -82.3740, 23.1420, null, 400),
  ], [R('Bahía de La Habana', -82.3450, 23.1380)]),
  C('bogota', 'Bogotá', 'Bogotá', 'COL', [-74.0720, 4.6100], 12.5, 0, 55, [
    H('plaza-bolivar-bogota', 'Plaza de Bolívar', -74.0761, 4.5981),
    H('monserrate', 'Cerro de Monserrate', -74.0566, 4.6058, null, 150),
    H('torre-colpatria', 'Torre Colpatria', -74.0700, 4.6113, 196, 120),
    H('museo-oro', 'Museo del Oro', -74.0721, 4.6018),
  ]),
  C('lima', 'Lima', 'Lima', 'PER', [-77.0350, -12.0700], 12, 0, 55, [
    H('plaza-mayor-lima', 'Plaza Mayor', -77.0300, -12.0453),
    H('palacio-gobierno-peru', 'Palacio de Gobierno', -77.0300, -12.0446, null, 100),
    H('huaca-pucllana', 'Huaca Pucllana', -77.0337, -12.1109, null, 120),
    H('larcomar', 'Larcomar (Miraflores)', -77.0300, -12.1320, null, 200),
  ], [R('Rímac', -77.0300, -12.0420)]),
  C('caracas', 'Caracas', 'Caracas', 'VEN', [-66.9100, 10.5000], 12.5, 0, 55, [
    H('plaza-bolivar-caracas', 'Plaza Bolívar', -66.9146, 10.5060, null, 120),
    H('palacio-miraflores', 'Palacio de Miraflores', -66.9210, 10.5050, null, 400),
    H('torres-parque-central', 'Torres de Parque Central', -66.9000, 10.5000, 225, 400),
    H('cuartel-montana', 'Cuartel de la Montaña', -66.9300, 10.5100, null, 500),
  ], [R('Guaire', -66.8900, 10.4950)]),
  C('santiago', 'Santiago de Chile', 'Santiago', 'CHL', [-70.6400, -33.4400], 12, 0, 55, [
    H('palacio-moneda', 'Palacio de La Moneda', -70.6540, -33.4429),
    H('gran-torre-santiago', 'Gran Torre Santiago (Costanera)', -70.6064, -33.4170, 300),
    H('plaza-armas-santiago', 'Plaza de Armas', -70.6506, -33.4378),
    H('cerro-san-cristobal', 'Cerro San Cristóbal', -70.6330, -33.4250, null, 400),
  ], [R('Mapocho', -70.6400, -33.4320)]),
  C('buenos-aires', 'Buenos Aires', 'Buenos Aires', 'ARG', [-58.3816, -34.6037], 12.5, 0, 55, [
    H('obelisco-buenos-aires', 'Obelisco', -58.3816, -34.6037, 67),
    H('casa-rosada', 'Casa Rosada', -58.3703, -34.6081),
    H('congreso-argentino', 'Congreso de la Nación', -58.3925, -34.6097),
    H('teatro-colon', 'Teatro Colón', -58.3831, -34.6011),
    H('la-bombonera', 'La Bombonera', -58.3648, -34.6356),
  ], [R('Río de la Plata', -58.3500, -34.5900)], [P('Puente de la Mujer', -58.3653, -34.6081)]),
  C('sao-paulo', 'São Paulo', 'São Paulo', 'BRA', [-46.6400, -23.5550], 12, 0, 55, [
    H('masp', 'MASP (Avenida Paulista)', -46.6559, -23.5614),
    H('catedral-se', 'Catedral de la Sé', -46.6340, -23.5509),
    H('edificio-italia', 'Edificio Itália', -46.6436, -23.5455, 168),
    H('edificio-copan', 'Edificio Copan', -46.6445, -23.5465),
    H('parque-ibirapuera', 'Parque Ibirapuera', -46.6573, -23.5874, null, 300),
  ], [R('Pinheiros', -46.6950, -23.6000), R('Tietê', -46.6300, -23.5150)], [P('Puente Octávio Frias de Oliveira', -46.6955, -23.6111, 150)]),
  C('rio-de-janeiro', 'Río de Janeiro', 'Rio de Janeiro', 'BRA', [-43.1900, -22.9300], 12, 0, 55, [
    H('cristo-redentor', 'Cristo Redentor', -43.2105, -22.9519, 38),
    H('pan-de-azucar', 'Pan de Azúcar', -43.1566, -22.9488),
    H('maracana', 'Estadio Maracaná', -43.2302, -22.9122),
    H('copacabana', 'Playa de Copacabana', -43.1822, -22.9711, null, 400),
    H('museo-manana', 'Museo del Mañana', -43.1797, -22.8944),
  ], [R('Bahía de Guanabara', -43.1600, -22.8900)], [P('Puente Río-Niterói', -43.1500, -22.8700, 800)]),
  C('brasilia', 'Brasilia', 'Brasília', 'BRA', [-47.8800, -15.7950], 12.5, 0, 55, [
    H('congreso-nacional-brasil', 'Congreso Nacional', -47.8641, -15.7998),
    H('catedral-brasilia', 'Catedral de Brasilia', -47.8756, -15.7983),
    H('palacio-planalto', 'Palacio del Planalto', -47.8609, -15.7990),
    H('palacio-alvorada', 'Palacio de la Alvorada', -47.8256, -15.7932, null, 120),
    H('torre-tv-brasilia', 'Torre de TV', -47.8922, -15.7905, 224),
  ], [R('Lago Paranoá', -47.8300, -15.8000)], [P('Puente JK', -47.8300, -15.8230, 300)]),
  // ── Oceanía ────────────────────────────────────────────────────────────────────────────────────────────────────
  C('sidney', 'Sídney', 'Sydney', 'AUS', [151.2093, -33.8650], 13, 0, 55, [
    H('opera-sidney', 'Ópera de Sídney', 151.2153, -33.8568),
    H('harbour-bridge', 'Puente de la Bahía', 151.2108, -33.8523, 134),
    H('torre-sidney', 'Torre de Sídney', 151.2090, -33.8705, 309),
    H('bondi', 'Playa de Bondi', 151.2743, -33.8915, null, 300),
  ], [R('Puerto Jackson', 151.2200, -33.8530)], [P('Puente de la Bahía (Harbour Bridge)', 151.2108, -33.8523), P('Puente Anzac', 151.1860, -33.8690, 120)]),
  C('melbourne', 'Melbourne', 'Melbourne', 'AUS', [144.9631, -37.8136], 13, 0, 55, [
    H('federation-square', 'Federation Square', 144.9690, -37.8180),
    H('eureka-tower', 'Eureka Tower', 144.9645, -37.8215, 297),
    H('mcg', 'Melbourne Cricket Ground', 144.9834, -37.8200),
    H('flinders-street', 'Estación de Flinders Street', 144.9671, -37.8183),
  ], [R('Yarra', 144.9650, -37.8200)], [P('Puente Princes', 144.9680, -37.8195), P('Puente West Gate', 144.8970, -37.8300, 300)]),
  C('auckland', 'Auckland', 'Auckland', 'NZL', [174.7633, -36.8485], 12.5, 0, 55, [
    H('sky-tower', 'Sky Tower', 174.7622, -36.8484, 328),
    H('monte-eden', 'Monte Eden (Maungawhau)', 174.7640, -36.8770, null, 150),
    H('museo-auckland', 'Museo de Auckland', 174.7778, -36.8604),
  ], [R('Puerto de Waitematā', 174.7600, -36.8350)], [P('Puente del Puerto de Auckland', 174.7460, -36.8290, 200)]),
];
