"""Épocas antiguas (3000 a. C. – 1900) para scripts/preparar-historico.py --antiguos <historical-basemaps/geojson>.

Fuente: aourednik/historical-basemaps (GPL-3.0), commit da7a4b7 (2026-09-15): world_bc3000 … world_1900. Los años a. C. se
guardan en negativo (mundo_-500.geojson = 500 a. C.; no hay año 0). Fronteras de escala mundial y, en la Antigüedad, muy
aproximadas (el propio proyecto lo avisa: «work in progress»); la línea de fuente lo dice («fronteras aproximadas»).

NOMBRES_ANTIGUOS: nombres en español de las entidades de Eurasia, África del Norte y América precolombina más grandes (las
demás quedan con el nombre de la fuente). REGIONES: nombres de época (Hispania, Galia…) que no son una entidad de la fuente
sino rótulos de región; la posición es el centro aproximado de la región histórica (±200 km), solo para el rótulo.
"""

ANIOS_ANTIGUOS = [-5000, -4000, -3000, -2000, -1500, -1000, -700, -500, -400, -323, -300, -200, -100, -1, 100, 200, 300, 400, 500, 600,
                  700, 800, 900, 1000, 1100, 1200, 1279, 1300, 1400, 1492, 1500, 1530, 1600, 1650, 1700, 1715, 1783, 1800,
                  1815, 1878, 1880, 1900, 1930]


# Errores de la fuente que se corrigen al preparar (comprobados con fuentes de la época; se avisan aquí, no en silencio).
# 1815: historical-basemaps deja a Bélgica dentro del Imperio austríaco (son los Países Bajos austríacos de antes de 1795) y
# el Reino Unido de los Países Bajos sin nombre. El Congreso de Viena (Acta final, 9-6-1815, arts. 65–66) los unió en el
# Reino Unido de los Países Bajos: la parte del Imperio austríaco al oeste de 6,5° E pasa a ese reino (Waterloo cae en él).
CORRECCIONES = {
    1815: [
        {'renombrar': {'sujeto': 'United Kingdom of Netherlands', 'nombre': 'United Kingdom of the Netherlands'}},
        {'mover': {'de': 'Austrian Empire', 'a': 'United Kingdom of the Netherlands', 'caja': (2.0, 49.3, 6.5, 51.6)}},
    ],
}


def corregir(anio, feats):
    """feats: lista de (en, geometría, sujeto, parte). Aplica CORRECCIONES[anio]."""
    from shapely.geometry import box
    for c in CORRECCIONES.get(anio, []):
        if 'renombrar' in c:
            r = c['renombrar']
            feats = [((r['nombre'] if (s == r['sujeto'] and not (en or '').strip()) else en), g, s, p) for en, g, s, p in feats]
        if 'mover' in c:
            m = c['mover']
            caja = box(*m['caja'])
            nuevos = []
            for en, g, s, p in feats:
                if en == m['de']:
                    g = g.buffer(0)
                    trozo = g.intersection(caja)
                    if not trozo.is_empty:
                        nuevos.append((m['a'], trozo, m['a'], None))
                        g = g.difference(caja)
                nuevos.append((en, g, s, p))
            feats = nuevos
    return feats


def archivo_origen(anio):
    return f'world_bc{-anio}.geojson' if anio < 0 else f'world_{anio}.geojson'


NOMBRES_ANTIGUOS = {
    # Antigüedad
    'Achaemenid Empire': 'Imperio aqueménida', 'Assyria': 'Asiria', 'Babylonia': 'Babilonia', 'Egypt': 'Egipto',
    'Elam': 'Elam', 'Hittites': 'Hititas', 'Urartu': 'Urartu', 'Phrygians': 'Frigios', 'Canaan': 'Canaán',
    'Kingdom of David and Solomon': 'Reino de Israel', 'Judea': 'Judea', 'Arameans': 'Arameos', 'Ur': 'Ur',
    'Hurrian Kingdoms': 'Reinos hurritas', 'Indus valley civilization': 'Civilización del Indo', 'Kush': 'Kush',
    'Kushites': 'Kushitas', 'Meroe': 'Meroe', 'Kerma': 'Kerma', 'Carthage': 'Cartago', 'Carthaginian Empire': 'Imperio cartaginés',
    'Greek city-states': 'Ciudades griegas', 'Greek colonies': 'Colonias griegas', 'Etrurians': 'Etruscos', 'Sabines': 'Sabinos',
    'Roman Republic': 'República romana', 'Rome': 'Roma', 'Roman Empire': 'Imperio romano',
    'Western Roman Empire': 'Imperio romano de Occidente', 'Eastern Roman Empire': 'Imperio romano de Oriente',
    'Rome (Constantinus)': 'Roma (Constantino)', 'Rome (Diocletianus)': 'Roma (Diocleciano)', 'Rome (Galerius)': 'Roma (Galerio)',
    'Rome (Maximian)': 'Roma (Maximiano)', 'Empire of Alexander': 'Imperio de Alejandro', 'Macedon and Hellenic League': 'Macedonia y Liga helénica',
    'Seleucid Kingdom': 'Imperio seléucida', 'Ptolemaic Kingdom': 'Egipto ptolemaico', 'Kingdom of Antigonus': 'Reino de Antígono',
    'Kingdom of Kassander': 'Reino de Casandro', 'Kingdom of Lysimachus': 'Reino de Lisímaco', 'Parthia': 'Partia',
    'Parthian Empire': 'Imperio parto', 'Sasanian Empire': 'Imperio sasánida', 'Bactria': 'Bactriana', 'Numidia': 'Numidia',
    'Mauretania': 'Mauritania', 'Mauri': 'Mauros', 'Dacia': 'Dacia', 'Dacians': 'Dacios', 'Thrace': 'Tracia',
    'Odrysian Kingdom': 'Reino odrisio', 'Illyrians': 'Ilirios', 'Celts': 'Celtas', 'Celtiberians': 'Celtíberos',
    'Celtic kingdoms': 'Reinos celtas', 'Germanic tribes': 'Pueblos germánicos', 'Scythians': 'Escitas', 'Sarmates': 'Sármatas',
    'Cimerians': 'Cimerios', 'Colchis': 'Cólquida', 'Armenia': 'Armenia', 'Cappadocia': 'Capadocia', 'Atropatene': 'Atropatene',
    'Caucasian Albania': 'Albania caucásica', 'Bosporan Kingdom': 'Reino del Bósforo', 'Bosporian Kingdom': 'Reino del Bósforo',
    'Nabatean Kingdom': 'Reino nabateo', 'Saba': 'Saba', 'Himyarite Kingdom': 'Reino himyarita', 'Axum': 'Aksum',
    'Mauryan Empire': 'Imperio Maurya', 'Gupta Empire': 'Imperio Gupta', 'Kushan Empire': 'Imperio kushán', 'Xiongnu': 'Xiongnu',
    'Han Empire': 'Imperio Han', 'Han': 'Imperio Han', 'Qin': 'Qin', 'Zhou states': 'Estados Zhou', 'Gojoseon': 'Gojoseon',
    'Huns': 'Hunos', 'Hunnic Empire': 'Imperio huno', 'Alans': 'Alanos', 'Goths': 'Godos', 'Visigoths': 'Visigodos',
    'Ostrogoths': 'Ostrogodos', 'Vandals': 'Vándalos', 'Suebi': 'Suevos', 'Franks': 'Francos', 'Burgundians': 'Burgundios',
    'Saxons': 'Sajones', 'Anglo-Saxons': 'Anglosajones', 'Picts': 'Pictos', 'Gepids': 'Gépidos', 'Berbers': 'Bereberes',
    'Berber Tribes': 'Tribus bereberes', 'Slavs': 'Eslavos', 'Slavic tribes': 'Pueblos eslavos', 'Slavonic tribes': 'Pueblos eslavos',
    'Balts': 'Bálticos', 'Baltic tribes': 'Pueblos bálticos', 'Finns': 'Finlandeses', 'Arabs': 'Árabes', 'Arabia': 'Arabia',
    'Bedouins': 'Beduinos',
    # Edad Media
    'Byzantine Empire': 'Imperio bizantino', 'Visigothic Kingdom': 'Reino visigodo', 'Frankish Kingdom': 'Reino franco',
    'Carolingian Empire': 'Imperio carolingio', 'West Francia': 'Francia Occidental', 'East Francia': 'Francia Oriental',
    'Neustria': 'Neustria', 'Holy Roman Empire': 'Sacro Imperio Romano Germánico', 'Umayyad Caliphate': 'Califato omeya',
    'Abbasid Caliphate': 'Califato abasí', 'Fatimid Caliphate': 'Califato fatimí', 'Caliphate of Córdoba': 'Califato de Córdoba',
    'Emirate of Córdoba': 'Emirato de Córdoba', 'Almohad Caliphate': 'Califato almohade', 'Almoravid dynasty': 'Imperio almorávide',
    'Idrisid Caliphate': 'Idrisíes', 'Aghlabid Emirate': 'Aglabíes', 'Emirate of Sicily': 'Emirato de Sicilia',
    'Asturias': 'Reino de Asturias', 'León': 'Reino de León', 'Castile': 'Castilla', 'Castilla': 'Castilla', 'Castille': 'Castilla',
    'Aragón': 'Aragón', 'Navarre': 'Navarra', 'Granada': 'Reino nazarí de Granada', 'Portugal': 'Portugal', 'Basques': 'Vascos',
    'United Kingdom of the Netherlands': 'Reino Unido de los Países Bajos', 'Kingdom of France': 'Reino de Francia', 'England': 'Inglaterra', 'Scotland': 'Escocia', 'Welsh': 'Galeses',
    'Kingdom of Ireland': 'Reino de Irlanda', 'Irlanda': 'Irlanda', 'England and Ireland': 'Inglaterra e Irlanda',
    'Angevin Empire': 'Imperio angevino', 'Britany': 'Bretaña', 'Burgandy': 'Borgoña', 'Comté de Toulouse': 'Condado de Tolosa',
    'Papal States': 'Estados Pontificios', 'Venice': 'República de Venecia', 'Venetia': 'Venecia', 'Florence': 'Florencia',
    'Milan': 'Milán', 'Naples': 'Reino de Nápoles', 'Sicily': 'Sicilia', 'Sardinia': 'Cerdeña', 'Lombard duchies': 'Ducados lombardos',
    'Lombard principalities': 'Principados lombardos', 'Duchy of Benevento': 'Ducado de Benevento', 'Tuscany': 'Toscana',
    'Savoy': 'Saboya', 'Swiss Confederation': 'Confederación Suiza', 'Bavaria': 'Baviera', 'Swabia': 'Suabia',
    'Duchy of Swabia': 'Ducado de Suabia', 'Thuringia': 'Turingia', 'Saxony': 'Sajonia', 'Brandenburg': 'Brandeburgo',
    'Prussia': 'Prusia', 'Prussians': 'Prusianos', 'Pomerania': 'Pomerania', 'Teutonic Knights': 'Orden Teutónica',
    'Great Moravia': 'Gran Moravia', 'Moravians': 'Moravos', 'Czechs': 'Checos', 'Kingdom of Hungary': 'Reino de Hungría',
    'Hungary': 'Hungría', 'Magyars': 'Magiares', 'Imperial Hungary': 'Hungría imperial', 'Poland': 'Polonia',
    'Poland-Lithuania': 'Polonia-Lituania', 'Polish–Lithuanian Commonwealth': 'República de las Dos Naciones',
    'Lithuania': 'Lituania', 'Kievan Rus': 'Rus de Kiev', 'Kyivan Rus': 'Rus de Kiev', "Rus' Khaganate": 'Jaganato de la Rus',
    'Principality of Kyiv': 'Principado de Kiev', 'Novgorod': 'Nóvgorod', 'Principality of Novgorod': 'República de Nóvgorod',
    'Principality of Polotsk': 'Principado de Pólotsk', 'Principality of Vladimir-Suzdal': 'Vladímir-Súzdal',
    'Principality of Galicia-Volhynia': 'Galitzia-Volinia', 'Grand Duchy of Moscow': 'Gran Ducado de Moscú',
    'Tsardom of Muscovy': 'Zarato ruso', 'Other Rus Principalities': 'Otros principados rusos', 'Ryazan': 'Riazán', 'Pskov': 'Pskov',
    'Khazars': 'Jázaros', 'Volga Bulgars': 'Búlgaros del Volga', 'Bulgar Khanate': 'Kanato búlgaro', 'Danube Bulgars': 'Búlgaros del Danubio',
    'Bulgaria': 'Bulgaria', 'Pechenegs': 'Pechenegos', 'Cuman-Kipchak confederation': 'Cumanos', 'Cuman Khanates': 'Cumanos',
    'Avars': 'Ávaros', 'Croatian kingdom': 'Reino de Croacia', 'Croatia': 'Croacia', 'Serbia': 'Serbia', 'Raška': 'Rascia',
    'Bosnia': 'Bosnia', 'Principality of Wallachia': 'Valaquia', 'Moldova': 'Moldavia', 'Trebizond': 'Imperio de Trebisonda',
    'Georgian Kingdom': 'Reino de Georgia', 'Kingdom of Georgia': 'Reino de Georgia', 'Georgia': 'Georgia',
    'Norsemen': 'Nórdicos', 'Northmen': 'Nórdicos', 'Danes': 'Daneses', 'Swedes': 'Suecos', 'Swedes and Goths': 'Suecos y gautas',
    'Geats': 'Gautas', 'Kingdom of Norway': 'Reino de Noruega', 'Norway': 'Noruega', 'Denmark': 'Dinamarca', 'Sweden': 'Suecia',
    'Kalmar Union': 'Unión de Kalmar', 'Denmark-Norway': 'Dinamarca-Noruega', 'Icelandic Commonwealth': 'Estado Libre Islandés',
    'Iceland': 'Islandia', 'Frisians': 'Frisones', 'Mercia': 'Mercia', 'Sámi': 'Sami', 'Saami': 'Sami', 'Sami': 'Sami', 'Samis': 'Sami',
    'Seljuk Empire': 'Imperio selyúcida', 'Seljuk Caliphate': 'Imperio selyúcida', 'Ottoman Empire': 'Imperio otomano',
    'Mamluke Sultanate': 'Sultanato mameluco', 'Mongol Empire': 'Imperio mongol', 'Golden Horde': 'Horda de Oro',
    'Khanate of the Golden Horde': 'Horda de Oro', 'Blue Horde': 'Horda Azul', 'White Horde': 'Horda Blanca', 'Ilkhanate': 'Iljanato',
    'Chagatai Khanate': 'Kanato de Chagatai', 'Great Khanate': 'Gran Kanato', 'Timurid Empire': 'Imperio timúrida',
    'Timurid Emirates': 'Emiratos timúridas', 'Crimean Khanate': 'Kanato de Crimea', 'Kazan Khanate': 'Kanato de Kazán',
    'Astrakhan Khanate': 'Kanato de Astracán', 'Khanate of Sibir': 'Kanato de Siberia', 'Nogai Horde': 'Horda de Nogái',
    'Göktürks': 'Göktürks', 'Western Gokturk Khaganate': 'Jaganato túrquico occidental', 'Uyghurs': 'Uigures',
    'Khwarazmian dynasty': 'Imperio corasmio', 'Ghaznavid Emirate': 'Gaznávidas', 'Samanid Empire': 'Samánidas',
    'Buyid Emirate': 'Búyidas', 'Buyid dynasty': 'Búyidas', 'Buwayhid Emirates': 'Búyidas', 'Saffarids': 'Safáridas',
    'Kara Khitai Khaganate': 'Kara Kitai', 'Karkhanids': 'Karajánidas', 'Hafsid Caliphate': 'Hafsíes', 'Merinides': 'Benimerines',
    'Zayyanid Caliphate': 'Zayyaníes', 'Abdelouadides': 'Zayyaníes', 'Wattasid Caliphate': 'Wattasíes', 'Watassid Morocco': 'Marruecos wattasí',
    'Sultanate of Delhi': 'Sultanato de Delhi', 'Tibetan Empire': 'Imperio tibetano', 'Tufan Empire': 'Imperio tibetano',
    'Tibet': 'Tíbet', 'Sui Empire': 'Imperio Sui', 'Tang Empire': 'Imperio Tang', 'Song Empire': 'Imperio Song', 'Liao': 'Liao',
    'Jin Empire': 'Imperio Jin', 'Xixia': 'Xia occidental', 'Ming Empire': 'Imperio Ming', 'Ming Chinese Empire': 'Imperio Ming',
    'Qing Empire': 'Imperio Qing', 'Manchu Empire': 'Imperio Qing', 'Goryeo': 'Goryeo', 'Silla': 'Silla', 'Koguryo': 'Goguryeo',
    'Paekche': 'Baekje', 'Balhae': 'Balhae', 'Korea': 'Corea', 'Yamato': 'Yamato', 'Imperial Japan': 'Japón imperial',
    'Japan': 'Japón', 'Shogun Japan (Kamakura)': 'Japón (shogunato Kamakura)', 'Tokugawa shogunate': 'Shogunato Tokugawa',
    'Japan (Warring States)': 'Japón (Sengoku)', 'Khmer Empire': 'Imperio jemer', 'Champa': 'Champa', 'Đại Việt': 'Đại Việt',
    'Srivijaya Empire': 'Srivijaya', 'Ayutthaya': 'Ayutthaya', 'Chola Empire': 'Imperio Chola', 'Vijayanagara': 'Vijayanagara',
    'Mughal Empire': 'Imperio mogol', 'Maratha Confederacy': 'Confederación maratha', 'Safavid Empire': 'Imperio safávida',
    'Persia': 'Persia', 'Empire of Ghana': 'Imperio de Ghana', 'Mali': 'Imperio de Malí', 'Songhai': 'Imperio songhai',
    'Kanem-Bornu': 'Kanem-Bornu', 'Ethiopia': 'Etiopía', 'Makkura': 'Makuria', 'Alwa': 'Alodia', 'Nobatia': 'Nobatia',
    # América
    'Inca Empire': 'Imperio inca', 'Aztec Empire': 'Imperio azteca',
    # Áreas culturales grandes (la fuente no las da como estados)
    'Khoisan': 'Joisanes', 'Saharan pastoral nomads': 'Nómadas del Sáhara', 'Saharan Nomadic Tribes': 'Nómadas del Sáhara',
    'Australian aboriginal hunter-gatherers': 'Aborígenes australianos', 'Paleo-Siberian hunter-gatherers': 'Paleosiberianos',
    'West African cereal farmers': 'Agricultores de África occidental', 'Arctic marine mammal hunters': 'Cazadores árticos',
    'Proto-Altaic pastoralists': 'Pastores protoaltaicos', 'Savanna hunter-gatherers': 'Cazadores de la sabana',
    'Manioc farmers': 'Cultivadores de mandioca', 'Subarctic forest hunter-gatherers': 'Cazadores del bosque subártico',
    'Amazon hunter-gatherers': 'Cazadores amazónicos', 'Finno-Ugric taiga hunter-gatherers': 'Finoúgrios de la taiga',
    'Plain bison hunters': 'Cazadores de bisontes', 'Bantu peoples': 'Pueblos bantúes', 'Bantu': 'Bantúes',
    'Eastern North American hunter-gatherers': 'Cazadores del este de Norteamérica', 'Siberians': 'Siberianos',
    'Kimek-Kipchak khaganate': 'Jaganato kimek-kipchak', 'Iranian pastoralists': 'Pastores iranios',
    'Tuareg Nomadic Tribes': 'Tuaregs', 'Tuaregs': 'Tuaregs', 'Touareg': 'Tuaregs', 'Arabian pastoral nomads': 'Nómadas de Arabia',
    'Andean hunter-gatherers': 'Cazadores andinos', 'Pampas cultures': 'Culturas de la Pampa', 'Mongols': 'Mongoles',
    'Ethiopian highland farmers': 'Agricultores de Etiopía', 'Tungus': 'Tunguses', 'Tungusic Tribes': 'Tunguses',
    'Dravidians': 'Drávidas', 'Hindu kingdoms': 'Reinos hindúes', 'Vedic Aryans': 'Arios védicos', 'Austronesians': 'Austronesios', 'Maya city-states': 'Ciudades mayas', 'Maya chiefdoms and states': 'Estados mayas',
    'Huari Empire': 'Imperio wari', 'Tiahuanaco Empire': 'Tiahuanaco',
    # Edad Moderna
    'Spain': 'España', 'France': 'Francia', 'Austrian Empire': 'Imperio austríaco', 'Austria Hungary': 'Austria-Hungría',
    'Habsburg Netherlands': 'Países Bajos de los Habsburgo', 'Austrian Netherlands': 'Países Bajos austríacos',
    'Dutch Republic': 'Provincias Unidas', 'Netherlands': 'Países Bajos', 'Batavian Republic': 'República Bátava',
    'Helvetic Republic': 'República Helvética', 'Kingdom of Sardinia': 'Reino de Cerdeña', 'Sardinia-Piedmont': 'Piamonte-Cerdeña',
    'Kingdom of the Two Sicilies': 'Reino de las Dos Sicilias', 'Russian Empire': 'Imperio ruso', 'Hanover': 'Hannover',
    'United Kingdom': 'Reino Unido', 'United Kingdom of Great Britain and Ireland': 'Reino Unido', 'Sweden–Norway': 'Suecia-Noruega',
    'Germany': 'Alemania', 'Italy': 'Italia', 'Greece': 'Grecia', 'Romania': 'Rumanía', 'Montenegro': 'Montenegro',
    'Belgium': 'Bélgica', 'Switzerland': 'Suiza', 'Luxembourg': 'Luxemburgo', 'Morocco': 'Marruecos', 'Algeria': 'Argelia',
    'Tunis': 'Túnez', 'Tunisia': 'Túnez', 'Tripolitania': 'Tripolitania', 'Cyrenaica': 'Cirenaica', 'Afghanistan': 'Afganistán',
    'Viceroyalty of New Spain': 'Virreinato de Nueva España', 'Viceroyalty of Peru': 'Virreinato del Perú',
    'Viceroyalty of New Granada': 'Virreinato de Nueva Granada', 'Viceroyalty of the Río de la Plata': 'Virreinato del Río de la Plata',
    'Viceroyalty of Brazil': 'Virreinato del Brasil', 'Portuguese Brazil': 'Brasil portugués', 'Kingdom of Brazil': 'Reino del Brasil',
    'United Provinces of the Río de la Plata': 'Provincias Unidas del Río de la Plata', 'United States of America': 'Estados Unidos',
    'United States': 'Estados Unidos', 'Mexico': 'México', 'British Raj': 'Raj británico',
    'British East India Company': 'Compañía Británica de las Indias Orientales', 'Dutch East Indies': 'Indias Orientales Neerlandesas',
    'Rupert\'s Land': 'Tierra de Rupert', 'Cape Colony': 'Colonia del Cabo', 'Luisiana': 'Luisiana',
}

# Nombres de época: rótulos de región (no entidades de la fuente). (nombre, lon, lat, desde, hasta): años inclusive.
# Provincias y regiones romanas del Alto Imperio; las posiciones son el centro aproximado de la región (para el rótulo).
REGIONES = [
    ('Hispania', -4.0, 40.0, -200, 400), ('Galia', 2.5, 46.5, -100, 400), ('Britania', -1.8, 52.6, 100, 400),
    ('Italia', 12.6, 42.6, -200, 400), ('Germania', 10.5, 51.5, -100, 400), ('Dacia', 24.5, 46.0, 100, 200),
    ('Panonia', 18.5, 46.6, 100, 400), ('Tracia', 25.8, 42.2, 100, 400), ('Asia Menor', 32.5, 39.0, -100, 400),
    ('Siria', 37.5, 34.8, -100, 400), ('Egipto', 30.8, 27.0, -100, 400), ('África', 9.6, 35.3, -100, 400),
    ('Mauritania', -4.5, 33.8, 100, 400), ('Mesopotamia', 43.5, 34.0, 100, 300),
    ('Al-Ándalus', -4.5, 38.0, 800, 1200),
]


def rotulos_region(anio):
    """Puntos de rótulo de región de ese año (mismos campos que los de entidad)."""
    out = []
    for nombre, lon, lat, desde, hasta in REGIONES:
        if desde <= anio <= hasta:
            out.append({'type': 'Feature', 'properties': {'tipo': 'rotulo', 'id': f'region:{nombre}', 'nombre': nombre,
                        'region': 1, 'area': 3e5, 'holgura': 500, 'min_label': 2.7, 'rank': 5},
                        'geometry': {'type': 'Point', 'coordinates': [lon, lat]}})
    return out
