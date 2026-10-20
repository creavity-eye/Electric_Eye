"""Nombres en español y «culturas sin estado» de las épocas (historical-basemaps, GPL-3.0).

Lo usan scripts/preparar-historico.py (al generar) y scripts/epocas/limpiar_epocas.py (sobre los mundo_*.geojson ya
generados). Orden: tabla de preparar-historico/epocas_antiguas → Natural Earth → TABLA de aquí → reglas (patrones «Kingdom
of X», «X culture», «X (UK)»…). Lo que queda sin traducir son endónimos (pueblos de Australia, América…) que en español
se escriben igual.

cultura(en) = True: cultura arqueológica o modo de vida sin estado («Bell-shaped burials culture», «Hunters-gatherers»).
No se rotula salvo que se pida (opción «Todos los nombres»), ni se puede elegir como protagonista sin querer.
"""
import re

TABLA = {
    # Lugares y estados con exónimo español
    'Africa': 'África', 'Algiers': 'Argel', 'Bosnia-Herzegovina': 'Bosnia y Herzegovina', 'Corsica': 'Córcega',
    'Crete': 'Creta', 'Geneva': 'Ginebra', 'Genoa': 'Génova', 'Hamburg': 'Hamburgo', 'Lombardy': 'Lombardía',
    'Muscat': 'Mascate', 'Mascat': 'Mascate', 'Maskat': 'Mascate', 'Nejd': 'Néyed', 'Palatinate': 'Palatinado',
    'Thai Kingdoms': 'Reinos tai', 'Thai': 'Tai', 'Zululand': 'Zululandia', 'Zulu': 'Zulúes', 'Brunswick': 'Brunswick',
    'Electoral Hesse': 'Hesse Electoral', 'Grand Duchy of Hesse': 'Gran Ducado de Hesse', 'Lübeck': 'Lübeck',
    'Bremen': 'Bremen', 'Oldenburg': 'Oldemburgo', 'Holstein': 'Holstein', 'Schleswig': 'Schleswig', 'Nassau': 'Nassau',
    'Mecklenburg-Schwerin': 'Mecklemburgo-Schwerin', 'Mecklenburg-Strelitz': 'Mecklemburgo-Strelitz', 'Baden': 'Baden',
    'Württemberg': 'Wurtemberg', 'Lippe-Detmold': 'Lippe-Detmold', 'Schaumburg-Lippe': 'Schaumburg-Lippe', 'Anhalt': 'Anhalt',
    'Waldeck': 'Waldeck', 'Hohenzollern': 'Hohenzollern', 'Modena': 'Módena', 'Parma': 'Parma', 'Lucca': 'Luca',
    'Massa': 'Massa', 'San Marino': 'San Marino', 'Franche-Comté': 'Franco Condado', 'Milano (Austria)': 'Milán (Austria)',
    'Republic of Kraków': 'República de Cracovia', 'Republic of the Seven Zenden': 'República de los Siete Décimos',
    'Orange Free State': 'Estado Libre de Orange', 'Transvaal': 'Transvaal', 'Natal': 'Natal', 'Basutoland': 'Basutolandia',
    'Griqualand West': 'Griqualandia Occidental', 'Cape Colony': 'Colonia del Cabo', 'Madagascar': 'Madagascar',
    'Malagasy': 'Malgaches', 'Mozambique': 'Mozambique', 'Portuguese East Africa': 'África Oriental Portuguesa',
    'Spanish Guinea': 'Guinea Española', 'British Guiana': 'Guayana Británica', 'Dutch Guiana': 'Guayana Neerlandesa',
    'Dutch Brazil': 'Brasil neerlandés', 'Dutch Formosa': 'Formosa neerlandesa', 'Dutch settlements': 'Asentamientos neerlandeses',
    'British American colonies': 'Trece Colonias', 'English territory': 'Territorio inglés', 'Mosquito Coast': 'Costa de los Mosquitos',
    'Kingdom of Hawaii': 'Reino de Hawái', 'Kō Hawaiʻi Paeʻāina (Hawaiian Kingdom)': 'Reino de Hawái', 'Kuril Islands': 'Islas Kuriles',
    'New South Wales': 'Nueva Gales del Sur', 'Quebec': 'Quebec', 'Luisiana': 'Luisiana', 'South Carolina': 'Carolina del Sur',
    'Sultanate of Zanzibar': 'Sultanato de Zanzíbar', 'Zanzibar': 'Zanzíbar', 'Sokoto Caliphate': 'Califato de Sokoto',
    'Tukular Caliphate': 'Imperio tuculor', 'Fulani Empire': 'Imperio fulani', 'Wassoulou Empire': 'Imperio de Wassoulou',
    'First Samori Empire': 'Imperio de Samori', 'Second Samori Empire': 'Imperio de Samori', 'Great Zimbabwe': 'Gran Zimbabue',
    'Hausa States': 'Estados hausa', 'Mossi States': 'Estados mossi', 'Borgu States': 'Estados de Borgu', 'Dahomey': 'Dahomey',
    'Gold Coast (GB)': 'Costa de Oro (R. U.)', 'Ethiopian Highland Peoples': 'Pueblos de las tierras altas de Etiopía',
    'Abyssinia': 'Abisinia', 'Somalia': 'Somalia', 'Yemen': 'Yemen', 'Hadramaut': 'Hadramaut', 'Persia': 'Persia',
    'Kwarezm': 'Corasmia', 'Khiva Khanate': 'Kanato de Jiva', 'Bokhara Khanate': 'Kanato de Bujará', 'Bukara Khanate': 'Kanato de Bujará',
    'Quazaq Khanate': 'Kanato kazajo', 'central Asian khanates': 'Kanatos de Asia central', 'Oirat Confederation': 'Confederación oirata',
    'Oghuz Turks': 'Turcos oğuz', 'Oghuz': 'Oğuz', 'Turcik tribes': 'Tribus túrquicas', 'Emirate of the White Sheep Turks': 'Aq Qoyunlu',
    'Emirate of Tiflis': 'Emirato de Tiflis', 'Beylik of Aydin': 'Beylicato de Aydın', 'Shirvan': 'Shirván', 'Derbent': 'Derbent',
    'Caucasian Alans': 'Alanos del Cáucaso', 'Bashkirs': 'Baskires', 'Karelians': 'Carelios', 'Mordvinians': 'Mordovos',
    'Permians': 'Permios', 'Veps': 'Vepsios', 'Ests': 'Estonios', 'Curonians': 'Curonios', 'Kurs': 'Curonios',
    'Polanes': 'Polanos', 'Polyanians': 'Polanos', 'Severians': 'Severianos', 'Kryvichs': 'Krívichos', 'Proto-Slavs': 'Protoeslavos',
    'Bulgars': 'Búlgaros', 'Alamans': 'Alamanes', 'Turingians': 'Turingios', 'Heruli': 'Hérulos', 'Skirii': 'Esciros',
    'Boii': 'Boyos', 'Samnites': 'Samnitas', 'Sabini': 'Sabinos', 'Scots': 'Escotos', 'Chuds': 'Chudes', 'Komi': 'Komis',
    'Khanty': 'Jantis', 'Nenets': 'Nenets', 'Samoyèdes': 'Samoyedos', 'Koryaks': 'Koriakos', 'Chukchi': 'Chukchis',
    'Yukagir': 'Yukaguires', 'Itelmen': 'Itelmenos', 'Koreans': 'Coreanos', 'Paleo-Koreans': 'Paleocoreanos',
    'Khitans': 'Kitanos', 'Tibetans': 'Tibetanos', 'Tibeto-Burmanese': 'Tibetano-birmanos', 'Burmese': 'Birmanos',
    'Burmese kingdoms': 'Reinos birmanos', 'Malays': 'Malayos', 'Malay': 'Malayos', 'Papuans': 'Papúes', 'Papuan': 'Papúes',
    'Maoris': 'Maoríes', 'Maori': 'Maoríes', 'Māori': 'Maoríes', 'Ainus': 'Ainus', 'Semites': 'Semitas', 'Cushites': 'Cusitas',
    'Sikhs': 'Imperio sij', 'Rajputs': 'Rajputs', 'Rajput kingdoms': 'Reinos rajputs', 'Rajput Clans and Small States': 'Clanes y estados rajputs',
    'Mahratta states': 'Estados maratas', 'Maratha': 'Marathas', "Nizam's Dominions": 'Dominios del Nizam',
    'Hindu kingdoms and republics': 'Reinos y repúblicas hindúes', 'Hindu states': 'Estados hindúes', 'minor Hindu kingdoms': 'Reinos hindúes menores',
    'minor Hindu and Buddhist kingdoms': 'Reinos hindúes y budistas menores', 'minor Hindu and Buddhist states': 'Estados hindúes y budistas menores',
    'minor states': 'Estados menores', 'minor states under Indian influence': 'Estados de influencia india',
    'Islamic and Hindu states': 'Estados islámicos e hindúes', 'Islamic city-states': 'Ciudades-estado islámicas', 'Islamic states': 'Estados islámicos',
    'Malaysian Islamic states': 'Estados islámicos malayos', 'city-states': 'Ciudades-estado', 'Laotian states': 'Estados laosianos',
    'Shan states': 'Estados shan', 'Mon States': 'Estados mon', 'Mon state': 'Estado mon', 'Sinhalese kingdom': 'Reino cingalés',
    'Sinhalese kingdoms': 'Reinos cingaleses', 'Kashmir and Ladakh': 'Cachemira y Ladakh', 'Kingdom of Kashmir': 'Reino de Cachemira',
    'Punjab': 'Panyab', 'Bengal': 'Bengala', 'Orissa': 'Orissa', 'Rajastan': 'Rajastán', 'Sindh': 'Sind', 'Gandhāra': 'Gandhara',
    'Post-Ming Warlords': 'Caudillos tras los Ming', 'Sixteen Kingdoms': 'Dieciséis Reinos', 'Northern Liang': 'Liang del Norte',
    'Southern Xiongnu': 'Xiongnu del Sur', 'Toba Wei': 'Wei del Norte', 'Han Zhao': 'Han Zhao', 'Sinic': 'Pueblos chinos',
    'Nan-Zhao': 'Nanzhao', 'Nan Chao': 'Nanzhao', 'Nan-Yue': 'Nanyue', 'Min-Yue': 'Minyue', 'Ruanruan': 'Rouran',
    'Chen-La': 'Chenla', 'Annam': 'Annam', 'Siam': 'Siam', 'Kingdom of Pagan': 'Reino de Pagan', 'Pagan': 'Pagan',
    'Kingdom of Sukhotai': 'Reino de Sukhothai', 'Taiwanese Tribes': 'Tribus de Taiwán', 'Imperial Japan (Fujiwara)': 'Japón imperial (Fujiwara)',
    'Sasanian dependencies': 'Dependencias sasánidas', 'Kushan Principalities': 'Principados kushanes', 'Saka Kingdom': 'Reino saka',
    'Suren Kingdom': 'Reino de Suren', 'Kingdom of Syphax': 'Reino de Sifax', 'Kingdom of Zunbil': 'Reino de los Zunbil',
    'Kingdom of Kapisa': 'Reino de Kapisa', 'Kingdom of Sind': 'Reino de Sind', 'Zhangzhung Kingdom': 'Reino de Zhangzhung',
    'Anatolian tribes': 'Tribus de Anatolia', 'state societies and Aramaean kingdoms': 'Estados y reinos arameos',
    'Andean states and chiefdoms': 'Estados y jefaturas andinos', 'Mesoamerican city-states and chiefdoms': 'Ciudades-estado mesoamericanas',
    'Maya states': 'Estados mayas', 'Maya': 'Mayas', 'Chimú Empire': 'Imperio chimú', 'Toltec Empire': 'Imperio tolteca',
    'Zapotec Empire': 'Imperio zapoteca', 'Mixtec Empire': 'Imperio mixteco', 'Mexihcah (Triple Alliance)': 'Triple Alianza mexica',
    'Veracruz civilization': 'Cultura de Veracruz', 'Tuʻi Tonga Empire': 'Imperio de Tonga', 'Champa City States': 'Ciudades-estado de Champa',
    'Chalukya Empire': 'Imperio Chalukya', 'Western Chalukyas': 'Chalukyas occidentales', 'Western Gangas': 'Gangas occidentales',
    'Kong Empire': 'Imperio de Kong', 'Wadai Empire': 'Imperio de Wadai', 'Merina Kingdom': 'Reino merina', 'Dendi Kingdom': 'Reino dendi',
    'Lopburi Kingdom': 'Reino de Lopburi', 'Maitraka Kingdom': 'Reino maitraka', 'Middag Kingdom': 'Reino de Middag',
    'Kingdom of Gala': 'Reino de Gala', 'Sultanate of Damagaram': 'Sultanato de Damagaram', 'Sultanate of Utetera': 'Sultanato de Utetera',
    'Soomra Emirate': 'Emirato soomra', 'Rift Valley States': 'Estados del valle del Rift', 'Ato trading confederacy': 'Confederación comercial ato',
    'Pallava state': 'Estado pallava', 'Pandya state': 'Estado pandya', 'Rashtrakuta state': 'Estado rashtrakuta', 'Pyu state': 'Estado pyu',
    'Abipones': 'Abipones', 'Aboriginal Tasmanians': 'Aborígenes de Tasmania', 'Aboriginal tribes': 'Tribus aborígenes',
    'Iron Age chieftainships': 'Jefaturas de la Edad del Hierro', 'East Getaes': 'Getas orientales', 'West Getaes': 'Getas occidentales',
    'Coast Salish': 'Salish de la costa', 'East Java': 'Java oriental', 'Crete (Ottoman)': 'Creta (otomana)',
    'Lake Segozerskoye': 'Lago Segózero', 'Lake Vygozero': 'Lago Vygózero', 'Salmon River': 'Río Salmon', 'Pit River': 'Río Pit',
    'Delagoa Bay': 'Bahía de Delagoa', 'Ibadites': 'Ibadíes', 'Guanches': 'Guanches', 'Mandes': 'Mandés', 'Azandes': 'Azande',
    'Tuaregs': 'Tuaregs', 'Tupis': 'Tupíes', 'Saces': 'Sacas', 'Yuezhi': 'Yuezhi', 'Sabirs': 'Sabires', 'Akatziri': 'Akatziros',
    'Blemmyes': 'Blemios', 'Bithynia': 'Bitinia', 'Pergamon': 'Pérgamo', 'Armorica': 'Armórica', 'Vasconia': 'Vasconia',
    'Dumnonia': 'Dumnonia', 'Northumbria': 'Northumbria', 'Wessex': 'Wessex', 'Essex': 'Essex', 'Kent': 'Kent',
    'Finnmark': 'Finnmark', 'Suomi': 'Finlandia', 'Corsica (Genoa)': 'Córcega (Génova)', 'Algeria (FR)': 'Argelia (Francia)',
}

# Culturas arqueológicas (sin estado): se nombran por un yacimiento o un rasgo, no son un país.
CULTURAS = {'Afanasevo', 'Andronovo', 'Beaker', 'Cycladic', 'Minoan', 'Jōmon', 'Yayoi', 'Namazga', 'Sintashta', 'Únětice',
            'Anasazi', 'Mogollon', 'Thule', 'Dorset', 'Adena', 'Hopewell', 'Hallstatt', 'Natufian', 'Mon-Khmer', 'Sinic',
            'Austro-Asiatic rice cultures', 'Urnfield cultures', 'N. European Bronze Age cultures', 'Iron Age chieftainships',
            'Proto-Slavs', 'Papuan', 'Papuans', 'Semites', 'Cushites', 'Tibeto-Burmanese', 'Paleo-Koreans', 'Hunters-gatherers',
            'Veracruz civilization'}
_CULTURA = re.compile(r'\b(cultures?|pottery|burials|hunters?|gatherers|farmers|fishers|fichers|foraging|pastoralists|pastoral|'
                      r'nomads?|nomadic|marine mammal|shellfish|neolithic|megalith|Bronze Age|hunter-gatherers|civilization)\b', re.I)

_SUFIJO = {'UK': 'R. U.', 'GB': 'R. U.', 'FR': 'Francia', 'Spain': 'España', 'Portugal': 'Portugal', 'Netherlands': 'Países Bajos',
           'Dutch': 'Países Bajos', 'Danemark': 'Dinamarca', 'Austria': 'Austria', 'Egypt': 'Egipto', 'Ottoman': 'otomano',
           'Indian princely state': 'estado principesco', 'territory': 'territorio', 'Reservation': 'reserva'}
_PREFIJOS = [('Grand Duchy of ', 'Gran Ducado de '), ('Duchy of ', 'Ducado de '), ('Principality of ', 'Principado de '),
             ('Kingdom of ', 'Reino de '), ('Emirate of ', 'Emirato de '), ('Sultanate of ', 'Sultanato de '),
             ('Khanate of ', 'Kanato de '), ('Republic of ', 'República de '), ('Beylik of ', 'Beylicato de '),
             ('County of ', 'Condado de '), ('Caliphate of ', 'Califato de '), ('Empire of ', 'Imperio de ')]
_SUFIJOS = [(' Empire', 'Imperio '), (' Kingdom', 'Reino '), (' Khanate', 'Kanato '), (' Caliphate', 'Califato '),
            (' Emirate', 'Emirato '), (' Sultanate', 'Sultanato '), (' Confederation', 'Confederación '),
            (' Confederacy', 'Confederación '), (' States', 'Estados '), (' states', 'Estados '), (' state', 'Estado '),
            (' kingdoms', 'Reinos '), (' Culture', 'Cultura '), (' culture', 'Cultura '), (' tribes', 'Tribus '),
            (' Tribes', 'Tribus ')]
_PUNTOS = {'North': 'del Norte', 'South': 'del Sur', 'East': 'del Este', 'West': 'del Oeste', 'Northern': 'del Norte',
           'Southern': 'del Sur', 'Eastern': 'oriental', 'Western': 'occidental', 'Upper': 'Alto', 'Lower': 'Bajo'}


def traducir(en):
    """Nombre español de un nombre de historical-basemaps que no está en las tablas de preparar-historico."""
    if not en:
        return ''
    en = en.strip()
    if en in TABLA:
        return TABLA[en]
    m = re.match(r'^(.*\S)\s*\(([^()]*)\)$', en)
    if m and m.group(2) in _SUFIJO:
        return f'{traducir(m.group(1))} ({_SUFIJO[m.group(2)]})'
    for a, b in _PREFIJOS:
        if en.startswith(a):
            return b + traducir(en[len(a):])
    for a, b in _SUFIJOS:
        if en.endswith(a) and len(en) > len(a):
            base = en[:-len(a)].strip()
            return b + (base[0].lower() + base[1:] if b.startswith('Cultura') and base.split()[0] in ('Plain', 'Brushed') else base)
    # «Bell-shaped burials culture» y demás culturas sin el patrón anterior: nombre descriptivo genérico.
    m = re.match(r'^(Western|Eastern|Northern|Southern|Upper|Lower|North|South|East|West) (.+)$', en)
    if m and not re.search(r'[ʼ’\'ʔ]', en):
        base = traducir(m.group(2))
        return f'{_PUNTOS[m.group(1)]} {base}' if m.group(1) in ('Upper', 'Lower') else f'{base} {_PUNTOS[m.group(1)]}'
    return en


# Culturas cuyo nombre se traduce por su rasgo (la regla genérica dejaría el inglés).
TABLA.update({
    'Bell-shaped burials culture': 'Cultura de las tumbas acampanadas', 'Plain-Pottery culture': 'Cultura de la cerámica lisa',
    'Plain pottery culture': 'Cultura de la cerámica lisa', 'Brushed Pottery culture': 'Cultura de la cerámica cepillada',
    'Brushed pottery culture': 'Cultura de la cerámica cepillada', 'Catacomb culture': 'Cultura de las catacumbas',
    'Gandhara grave culture': 'Cultura de las tumbas de Gandhara', 'Proto-Scythian culture': 'Cultura protoescita',
    'Proto-Thai cultures': 'Culturas prototai', 'Proto-Tibetan cultures': 'Culturas prototibetanas', 'Late Jomon culture': 'Jōmon tardío',
    'La Tène culture': 'Cultura de La Tène', 'Poverty point culture': 'Cultura de Poverty Point', 'Urnfield cultures': 'Campos de urnas',
    'N. European Bronze Age cultures': 'Bronce nórdico', 'Austro-Asiatic rice cultures': 'Arroceros austroasiáticos',
    'Iron Age megalith cultures': 'Megalitos de la Edad del Hierro', 'Hunters-gatherers': 'Cazadores-recolectores',
    'Desert hunter-gatherers': 'Cazadores del desierto', 'Caribbean hunter-gatherers': 'Cazadores del Caribe',
    'Tasmanian hunter-gatherers': 'Cazadores de Tasmania', 'Archaic Amerindian hunter-gatherers': 'Cazadores amerindios arcaicos',
    'Mesoamerican hunter-gatherers and maïze farmers': 'Cazadores y agricultores mesoamericanos', 'Maize farmers': 'Agricultores de maíz',
    'Papuan neolithic farmers': 'Agricultores neolíticos papúes', 'Shellfish gatherers': 'Mariscadores',
    'Patagonian shellfish and marine mammal hunters': 'Cazadores marinos de la Patagonia',
    'Plateau fichers and hunter gatherers': 'Pescadores y cazadores de la meseta',
    'North American Pacific foraging, hunting and fishing peoples': 'Pueblos del Pacífico norteamericano',
    'Eastern Masurian culture': 'Cultura de Masuria oriental', 'Western Masurian culture': 'Cultura de Masuria occidental',
    'Pomeranian culture': 'Cultura pomerania', 'Sambian-Nothangian culture': 'Cultura de Sambia-Natangia',
})


def cultura(en):
    """Cultura arqueológica o modo de vida sin estado (no se rotula por defecto)."""
    en = (en or '').strip()
    return en in CULTURAS or bool(_CULTURA.search(en))
