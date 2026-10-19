# Rumbos pendientes (monumentos con rumbo 0)

Generado con `node scripts/monumentos-mas/rumbos.mjs` (contorno de OSM en las teselas de OpenFreeMap) el 19-10-2026.
Ninguno de estos tiene una huella de OSM que case con el modelo (área ×0,4–×2,5 y misma forma) ni otra fuente libre que
fije el sentido de la fachada sin adivinar, así que se dejan en 0. Las torres de planta de revolución llevan en su nota
«simétrica» (el rumbo no cambia nada). Decisiones aparte: noria del Prater a 13° (OSM, coincide con la nota) y Madre Patria
en 0 (el contorno de OSM es la plataforma, no la estatua).

Para orientar uno: una fuente verificable (plano oficial, foto aérea libre o un contorno de OSM del edificio, no de la
parcela) y el eje del modelo (+y, rumbo desde el norte en sentido horario); se apunta en su nota de src/hitos-registro.ts.

| Clave | Modelo (m) | OSM (m) | Motivo |
|---|---|---|---|
| `casa-blanca` | 188×44.8 | 52×34 | huella distinta (OSM 1754 m², modelo 8422 m²) |
| `cn-tower` | 61.4×56.4 | 21×18 | huella distinta (OSM 376 m², modelo 3463 m²) |
| `space-needle` | 68×68 | 38×37 | simétrica (0 a propósito) |
| `the-shard` | 64×58 | 17×16 | huella distinta (OSM 270 m², modelo 3712 m²) |
| `torre-pisa` | 44×44 | 16×16 | simétrica (0 a propósito) |
| `acropolis-partenon` | 382.8×191.4 | 73×34 | huella distinta (OSM 2498 m², modelo 73268 m²) |
| `moscu-city` | 340×260 | 138×77 | huella distinta (OSM 10680 m², modelo 88400 m²) |
| `burj-khalifa` | 236×236 | 159×139 | huella distinta (OSM 22119 m², modelo 55696 m²) |
| `burj-al-arab` | 230×240 | 105×71 | huella distinta (OSM 7446 m², modelo 55200 m²) |
| `kingdom-centre` | 210×140 | 280×273 | huella distinta (OSM 76418 m², modelo 29400 m²) |
| `tokyo-skytree` | 72×64 | 337×91 | huella distinta (OSM 30840 m², modelo 4608 m²) |
| `ping-an` | 120×90 | 76×76 | forma distinta (alargada / cuadrada) |
| `shanghai-tower` | 156×104 | 93×91 | forma distinta (alargada / cuadrada) |
| `jin-mao` | 110×88 | null | sin edificio en OSM |
| `lotte-world-tower` | 190×145 | 71×71 | huella distinta (OSM 5052 m², modelo 27550 m²) |
| `marina-bay-sands` | 120×360 | 61×51 | huella distinta (OSM 3085 m², modelo 43200 m²) |
| `palacio-imperial-tokio` | 220×113 | null | sin edificio en OSM |
| `bank-of-china` | 96×80 | 53×53 | huella distinta (OSM 2844 m², modelo 7680 m²) |
| `cupula-de-la-roca` | 90×84 | 49×49 | huella distinta (OSM 2423 m², modelo 7560 m²) |
| `torre-juche` | 52×52 | 34×15 | huella distinta (OSM 498 m², modelo 2704 m²) |
| `arco-triunfo-pionyang` | 54×35 | null | sin edificio en OSM |
| `templo-cielo` | 92×92 | 29×28 | simétrica (0 a propósito) |
| `torre-canton` | 92×92 | 77×58 | forma distinta (alargada / cuadrada) |
| `mausoleo-ho-chi-minh` | 90×80 | 41×36 | huella distinta (OSM 1486 m², modelo 7200 m²) |
| `landmark-81` | 80×64 | 123×118 | huella distinta (OSM 14535 m², modelo 5120 m²) |
| `catedral-notre-dame-saigon` | 60×139 | 89×34 | huella distinta (OSM 3017 m², modelo 8340 m²) |
| `qutub-minar` | 32×32 | null | simétrica (0 a propósito) |
| `vidhana-soudha` | 250×150 | 24×12 | huella distinta (OSM 293 m², modelo 37500 m²) |
| `victoria-memorial` | 120×96 | 104×78 | forma distinta (alargada / cuadrada) |
| `mezquita-faisal` | 210×210 | 280×162 | forma distinta (alargada / cuadrada) |
| `jatiya-sangsad-bhaban` | 300×260 | 147×138 | huella distinta (OSM 20265 m², modelo 78000 m²) |
| `palacio-darul-aman` | 160×100 | 51×35 | huella distinta (OSM 1766 m², modelo 16000 m²) |
| `mezquita-kadhimiya` | 120×100 | 200×136 | forma distinta (alargada / cuadrada) |
| `monumento-martir-bagdad` | 120×120 | null | sin edificio en OSM |
| `mezquita-sheikh-zayed` | 260×230 | 242×183 | forma distinta (alargada / cuadrada) |
| `torre-doha` | 68×68 | null | simétrica (0 a propósito) |
| `torres-kuwait` | 210×90 | 15×14 | huella distinta (OSM 212 m², modelo 18900 m²) |
| `torres-azrieli` | 190×90 | 42×38 | huella distinta (OSM 1588 m², modelo 17100 m²) |
| `mezquita-mohammad-al-amin` | 130×130 | 66×62 | huella distinta (OSM 4084 m², modelo 16900 m²) |
| `teatro-romano-amman` | 140×110 | 95×64 | huella distinta (OSM 6109 m², modelo 15400 m²) |
| `torre-tv-tashkent` | 68×68 | null | sin edificio en OSM |
| `salvador-sangre-derramada` | 100×70 | 58×39 | huella distinta (OSM 2267 m², modelo 7000 m²) |
| `santa-sofia-kiev` | 130×70 | 64×44 | huella distinta (OSM 2828 m², modelo 9100 m²) |
| `madre-patria` | 110×90 | 135×122 | OSM da 54° (cada 90°) y la nota fija otra orientación: se deja |
| `biblioteca-nacional-bielorrusia` | 180×140 | 167×162 | forma distinta (alargada / cuadrada) |
| `palacio-cultura` | 190×160 | 266×180 | forma distinta (alargada / cuadrada) |
| `puente-carlos` | 580×90 | null | sin edificio en OSM |
| `templo-san-sava` | 150×150 | 15×1 | huella distinta (OSM 14 m², modelo 22500 m²) |
| `spire-dublin` | 40×40 | 2×1 | simétrica (0 a propósito) |
| `torre-belem` | 70×60 | 44×28 | huella distinta (OSM 1234 m², modelo 4200 m²) |
| `cristo-rei` | 80×80 | null | sin edificio en OSM |
| `catedral-helsinki` | 130×130 | 61×60 | huella distinta (OSM 3692 m², modelo 16900 m²) |
| `teatro-nacional-lagos` | 200×170 | null | sin edificio en OSM |
| `torre-limete` | 52×52 | 139×138 | simétrica (0 a propósito) |
| `torre-hillbrow` | 60×60 | 34×32 | simétrica (0 a propósito) |
| `sede-union-africana` | 210×150 | null | sin edificio en OSM |
| `maqam-echahid` | 110×110 | null | sin edificio en OSM |
| `gran-mezquita-argel` | 360×260 | 168×162 | huella distinta (OSM 27286 m², modelo 93600 m²) |
| `letrero-hollywood` | 160×48 | null | sin edificio en OSM |
| `us-bank-tower` | 80×80 | 68×49 | forma distinta (alargada / cuadrada) |
| `jpmorgan-chase-tower` | 130×130 | 49×48 | huella distinta (OSM 2374 m², modelo 16900 m²) |
| `torre-colpatria` | 80×60 | null | sin edificio en OSM |
| `huaca-pucllana` | 220×166 | 20×14 | huella distinta (OSM 284 m², modelo 36520 m²) |
| `gran-torre-santiago` | 160×120 | 234×194 | forma distinta (alargada / cuadrada) |
| `edificio-copan` | 190×94 | 133×43 | huella distinta (OSM 5757 m², modelo 17860 m²) |
| `catedral-brasilia` | 160×160 | 57×57 | simétrica (0 a propósito) |
| `congreso-nacional-brasil` | 300×178 | 201×89 | huella distinta (OSM 17910 m², modelo 53400 m²) |
| `eureka-tower` | 70×70 | 106×76 | forma distinta (alargada / cuadrada) |
| `sky-tower` | 80×70 | 40×39 | simétrica (0 a propósito) |
