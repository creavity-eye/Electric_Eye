# Catálogo 3D

<!-- Generado por scripts/generar-tabla-catalogo3d.mjs desde servidor/catalogo3d.json: no editar a mano. -->

Las **688 piezas 3D** de Electric Eye, una tabla por familia. Todas se construyen en el navegador
(Three.js, sin archivos de modelo) a partir de las medidas públicas de cada clase. **Medidas** es largo × ancho × alto
en metros (en los aviones, largo × envergadura × alto; en los monumentos, la planta y la altura). **Usuarios** son los
países que la usan: al pedirla con un país, sale con su camuflaje, escarapelas y bandera (salvo las piezas sin marcas
nacionales en el original, como varios misiles de crucero o la Cúpula de Hierro, iguales para todos: 50 piezas).

Todas se han probado una a una en el editor (construcción, tamaño frente a sus metros, pintura por país y giro de
rotores). Última pasada, con las 547 (18-10-2026): [docs/diagnosticos/qa-catalogo-2.md](diagnosticos/qa-catalogo-2.md); la primera, con 427: [qa-catalogo.md](diagnosticos/qa-catalogo.md).

Se piden en el chat por su nombre, su clave o un sinónimo («Kheibar», «Cúpula de Hierro», «F-35 japonés», «Torre
Eiffel»). Herramientas del MCP: `buscar_modelos_3d` y `anadir_elementos` (ver la [guía de dirección](../servidor/guia-de-direccion.md)).

| Familia | Piezas |
|---|---:|
| [Aviones](#aviones) | 38 |
| [Helicópteros](#helicópteros) | 16 |
| [Drones](#drones) | 17 |
| [Blindados y carros](#blindados-y-carros) | 79 |
| [Buques](#buques) | 53 |
| [Submarinos](#submarinos) | 25 |
| [Lanzadores de misiles](#lanzadores-de-misiles) | 27 |
| [Misiles](#misiles) | 50 |
| [Defensa antiaérea](#defensa-antiaérea) | 32 |
| [Ejércitos de época: Antigüedad](#ejércitos-de-época-antigüedad) | 9 |
| [Ejércitos de época: Edad Media](#ejércitos-de-época-edad-media) | 8 |
| [Ferrocarriles históricos 1804–1846](#ferrocarriles-históricos-18041846) | 21 |
| [Ferrocarriles históricos 1846–1900](#ferrocarriles-históricos-18461900) | 8 |
| [Ferrocarriles 1900–2026](#ferrocarriles-19002026) | 6 |
| [Ejércitos de época: Edad Moderna](#ejércitos-de-época-edad-moderna) | 8 |
| [Estandartes de época](#estandartes-de-época) | 5 |
| [Genéricas (color del bando)](#genéricas-color-del-bando) | 12 |
| [Barcos mercantes](#barcos-mercantes) | 3 |
| [Energía e infraestructura](#energía-e-infraestructura) | 16 |
| [Transporte](#transporte) | 14 |
| [Ciudad, tecnología y espacio](#ciudad-tecnología-y-espacio) | 19 |
| [Objetos técnicos](#objetos-técnicos) | 3 |
| [Estaciones espaciales](#estaciones-espaciales) | 1 |
| [Espacio](#espacio) | 4 |
| [Espacio: cohetes y plataformas](#espacio-cohetes-y-plataformas) | 25 |
| [Kit urbano](#kit-urbano) | 49 |
| [Monumentos de América y Europa](#monumentos-de-américa-y-europa) | 33 |
| [Monumentos de Asia, Oriente Medio, África y Oceanía](#monumentos-de-asia-oriente-medio-áfrica-y-oceanía) | 27 |
| [Un icono por ciudad: Asia](#un-icono-por-ciudad-asia) | 18 |
| [Un icono por ciudad: Oriente Medio y África](#un-icono-por-ciudad-oriente-medio-y-áfrica) | 22 |
| [Un icono por ciudad: Europa](#un-icono-por-ciudad-europa) | 21 |
| [Un icono por ciudad: América y Oceanía](#un-icono-por-ciudad-américa-y-oceanía) | 15 |
| [Un icono por ciudad: las que faltaban](#un-icono-por-ciudad-las-que-faltaban) | 4 |
| **Total** | **688** |

## Aviones

<p align="center"><img src="img/arsenal-aviones-occidente.jpg" alt="Aviones" width="49%"> <img src="img/arsenal-aviones-oriente.jpg" alt="Aviones" width="49%"> <img src="img/arsenal-huecos-detalle-aviones.jpg" alt="Aviones" width="49%"></p>

Cazas, bombarderos y apoyo, con la pintura de cada fuerza aérea. 38 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Su-57 (caza furtivo) | `su-57` | Rusia | Rusia | 20,1 × 14,1 × 4,6 |
| Su-35 (caza) | `su-35` | Rusia | Rusia, China, Egipto, Irán | 21,9 × 15,3 × 5,9 |
| Su-30 (caza biplaza) | `su-30` | Rusia | Rusia, India, China, Argelia, Vietnam, Indonesia, Malasia, Kazajistán, Bielorrusia, Venezuela, Myanmar, Armenia | 21,9 × 14,7 × 6,4 |
| MiG-29 (caza) | `mig-29` | Rusia | Rusia, Corea del Norte, India, Argelia, Polonia, Ucrania, Egipto, Irán, Siria, Serbia, Perú, Kazajistán, Myanmar, Bielorrusia | 17,32 × 11,36 × 4,73 |
| Tu-160 (bombardero estratégico) | `tu-160` | Rusia | Rusia | 54,1 × 55,7 × 13,1 |
| J-16 (caza biplaza) | `j-16` | China | China | 21,9 × 14,7 × 6,36 |
| J-20 (caza furtivo) | `j-20` | China | China | 20,4 × 13 × 4,45 |
| J-10C (caza) | `j-10c` | China | China, Pakistán | 16,9 × 9,75 × 5,43 |
| J-35 (caza furtivo) | `j-35` | China | China, Pakistán | 17,3 × 11,5 × 4,8 |
| H-6K (bombardero) | `h-6k` | China | China | 34,8 × 33 × 10,36 |
| JF-17 Thunder (caza) | `jf-17` | Pakistán | Pakistán, Myanmar, Nigeria, Azerbaiyán | 14,93 × 9,45 × 4,77 |
| HAL Tejas (caza ligero) | `tejas` | India | India | 13,2 × 8,2 × 4,4 |
| F-14 Tomcat iraní (interceptor)<br><sub>F-14 Tomcat de la fuerza aérea iraní (los únicos en servicio).</sub> | `f-14-irn` | Estados Unidos | Irán | 19,1 × 19,55 × 4,88 |
| F-15 Eagle (EX/SA/I/J/K, caza pesado) | `f-15` | Estados Unidos | Estados Unidos, Arabia Saudí, Israel, Japón, Corea del Sur, Catar, Singapur, Indonesia | 19,43 × 13,05 × 5,65 |
| F-15J Eagle (caza de superioridad aérea, Japón) | `f-15j` | Japón | Japón | 19,43 × 13,05 × 5,63 |
| F-16 Block 70 Viper (caza polivalente) | `f-16` | Estados Unidos | Estados Unidos, Israel, Turquía, Egipto, Polonia, Taiwán, Corea del Sur, Indonesia, Tailandia, Pakistán, Grecia, Singapur, Marruecos, Jordania, Ucrania | 15,06 × 9,45 × 4,88 |
| F-16I Sufa (caza de ataque) | `f-16i` | Estados Unidos | Israel | 15,06 × 9,45 × 5,09 |
| F-16E/F Block 60 Desert Falcon (caza polivalente) | `f-16-block60` | Estados Unidos | Emiratos Árabes Unidos | 15,06 × 9,45 × 5,09 |
| CF-188 / F/A-18A-D Hornet clásico (caza) | `cf-188` | Estados Unidos | Canadá, España, Australia, Finlandia, Suiza, Kuwait, Malasia, Estados Unidos | 17,07 × 12,31 × 4,66 |
| F-35 Lightning II (caza furtivo) | `f-35` | Estados Unidos | Estados Unidos, Israel, Japón, Corea del Sur, Reino Unido, Italia, Australia, Países Bajos, Noruega, Dinamarca, Polonia, Bélgica, Suiza, Finlandia, Singapur, Alemania, Canadá | 15,7 × 10,7 × 4,38 |
| F/A-18E/F Super Hornet (caza embarcado) | `fa-18` | Estados Unidos | Estados Unidos, Australia, Kuwait | 18,31 × 13,62 × 4,88 |
| F-22 Raptor (caza furtivo) | `f-22` | Estados Unidos | Estados Unidos | 18,9 × 13,6 × 5,1 |
| Rafale (caza polivalente) | `rafale` | Francia | Francia, India, Egipto, Indonesia, Grecia, Catar, Croacia, Emiratos Árabes Unidos, Serbia | 15,27 × 10,9 × 5,34 |
| Eurofighter Typhoon (caza polivalente) | `typhoon` | Alemania | Alemania, Reino Unido, Italia, España, Arabia Saudí, Austria, Omán, Kuwait, Catar, Turquía | 15,96 × 10,95 × 5,28 |
| JAS 39 Gripen E (caza ligero) | `gripen` | Suecia | Suecia, Brasil, Tailandia, Hungría, Chequia, Sudáfrica | 15,2 × 8,6 × 4,5 |
| JAS 39 Gripen C/D (caza ligero) | `gripen-c` | Suecia | Suecia, Hungría, Chequia, Tailandia, Sudáfrica | 14,1 × 8,4 × 4,5 |
| KF-21 Boramae (caza 4,5 gen.) | `kf-21` | Corea del Sur | Corea del Sur, Indonesia | 16,9 × 11,2 × 4,7 |
| TF KAAN (caza furtivo) | `kaan` | Turquía | Turquía, Indonesia | 21 × 14 × 6 |
| Mitsubishi F-2 (caza de ataque) | `f-2` | Japón | Japón | 15,52 × 11,13 × 4,96 |
| B-2 Spirit (bombardero furtivo) | `b-2` | Estados Unidos | Estados Unidos | 21 × 52,4 × 5,18 |
| B-21 Raider (bombardero furtivo) | `b-21` | Estados Unidos | Estados Unidos | 16,5 × 40 × 4 |
| KC-46 Pegasus (avión cisterna) | `kc-46` | Estados Unidos | Estados Unidos, Japón, Israel | 50,5 × 48,1 × 15,9 |
| E-7 Wedgetail (alerta temprana) | `e-7` | Estados Unidos | Australia, Corea del Sur, Turquía, Reino Unido | 33,6 × 35,8 × 12,5 |
| M-346 Master (entrenador y caza ligero) | `m-346` | Italia | Italia, Israel, Singapur, Polonia, Grecia, Catar, Azerbaiyán, Turkmenistán, Nigeria | 11,49 × 9,72 × 4,76 |
| FA-50 Fighting Eagle (caza ligero) | `fa-50` | Corea del Sur | Corea del Sur, Polonia, Filipinas, Irak, Indonesia, Tailandia, Malasia | 13,14 × 9,45 × 4,82 |
| KC-390 Millennium (transporte y cisterna) | `kc-390` | Brasil | Brasil, Portugal, Hungría, Países Bajos, Austria, Suecia, Chequia, Eslovaquia, Corea del Sur | 35,2 × 35,05 × 11,84 |
| A-29 Super Tucano (ataque ligero) | `a-29` | Brasil | Brasil, Colombia, Chile, Ecuador, República Dominicana, Indonesia, Filipinas, Nigeria, Líbano, Portugal | 11,38 × 11,14 × 3,97 |
| F-4E Phantom II (caza bombardero) | `f-4e` | Estados Unidos | Irán, Turquía, Grecia | 19,2 × 11,7 × 5 |

## Helicópteros

<p align="center"><img src="img/arsenal-aereo.jpg" alt="Helicópteros" width="49%"> <img src="img/arsenal-aereo-detalle-apache.jpg" alt="Helicópteros" width="49%"></p>

Helicópteros de ataque, utilitarios y de carga, con la pintura de cada ejército y las insignias en el botalón. 16 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| AH-64E Apache Guardian (helicóptero de ataque) | `ah-64e` | Estados Unidos | Estados Unidos, Israel, Reino Unido, Japón, Corea del Sur, India, Egipto, Arabia Saudí, Países Bajos, Grecia, Taiwán, Catar, Polonia, Emiratos Árabes Unidos, Kuwait, Marruecos, Australia, Indonesia | 17,32 × 14,63 × 5,32 |
| Ka-52 Alligator (helicóptero de ataque) | `ka-52` | Rusia | Rusia, Egipto | 14,9 × 14,5 × 5,8 |
| Mi-28NM Havoc (helicóptero de ataque) | `mi-28nm` | Rusia | Rusia, Argelia, Irak | 20,22 × 17,2 × 7,01 |
| Mi-17 / Mi-8 (helicóptero de transporte) | `mi-17` | Rusia | Rusia, India, China, Pakistán, Indonesia, Vietnam, Egipto, Kazajistán, Bielorrusia, Argelia, Irak, México, Perú | 23,49 × 21,29 × 6,55 |
| Z-10 (helicóptero de ataque) | `z-10` | China | China, Pakistán | 15,58 × 13 × 5,35 |
| Z-20 (helicóptero utilitario) | `z-20` | China | China | 18,09 × 16,36 × 5,8 |
| UH-60 Black Hawk (helicóptero utilitario) | `uh-60` | Estados Unidos | Estados Unidos, Israel, Turquía, Japón, Corea del Sur, Taiwán, Arabia Saudí, Egipto, Australia, Polonia, Brasil, Colombia, México, Tailandia, Suecia, Emiratos Árabes Unidos | 18,05 × 16,36 × 5,8 |
| CH-47F Chinook (helicóptero de carga) | `ch-47` | Estados Unidos | Estados Unidos, Reino Unido, Australia, Japón, Corea del Sur, India, Países Bajos, España, Egipto, Arabia Saudí, Turquía, Italia, Canadá, Grecia | 30,49 × 18,31 × 6,4 |
| T129 ATAK (helicóptero de ataque) | `t129` | Turquía | Turquía, Pakistán, Filipinas | 13,77 × 11,9 × 4,5 |
| Tiger (helicóptero de ataque) | `tiger` | Francia | Francia, Alemania, España, Australia | 14,97 × 13 × 4,95 |
| LCH Prachand (helicóptero de ataque ligero) | `lch-prachand` | India | India | 15,5 × 13,3 × 5,1 |
| A129 Mangusta (helicóptero de ataque)<br><sub>AW249 Fenice (el sucesor, en entrega desde 2025) usa este modelo del A129/AW129 Mangusta hasta tener pieza propia.</sub> | `a129-mangusta` | Italia | Italia | 14,29 × 11,9 × 3,35 |
| AH-64D Apache Longbow (helicóptero de ataque) | `ah-64d` | Estados Unidos | Israel, Japón, Grecia, Países Bajos, Singapur, Kuwait, Emiratos Árabes Unidos, Egipto | 17,32 × 14,63 × 5,32 |
| AH-1J/S Cobra (helicóptero de ataque) | `ah-1j` | Estados Unidos | Irán, Japón, Pakistán | 16,3 × 13,41 × 4,42 |
| Mi-24D Hind (helicóptero de asalto) | `mi-24d` | Rusia | Polonia, Corea del Norte, Rusia, Ucrania, Argelia, Vietnam | 20,7 × 17,3 × 5,78 |
| AS565 Panther (helicóptero utilitario) | `as565-panther` | Francia | Brasil, Francia, Israel, Indonesia, México, Arabia Saudí, Emiratos Árabes Unidos | 13,42 × 11,94 × 3,27 |

## Drones

<p align="center"><img src="img/arsenal-aereo-detalle-drones.jpg" alt="Drones" width="49%"> <img src="img/arsenal-aereo-detalle-rusia.jpg" alt="Drones" width="49%"></p>

Drones armados y de vigilancia, municiones merodeadoras y el dron naval Sea Baby. 17 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Bayraktar TB2 (dron armado) | `bayraktar-tb2` | Turquía | Turquía, Ucrania, Azerbaiyán, Catar, Polonia, Marruecos, Pakistán, Etiopía, Nigeria, Kuwait, Indonesia | 6,5 × 12 × 1,8 |
| Bayraktar Akıncı (dron de ataque pesado) | `akinci` | Turquía | Turquía, Pakistán, Azerbaiyán, Arabia Saudí | 12,2 × 20,03 × 2,79 |
| Wing Loong II (dron armado) | `wing-loong-2` | China | China, Emiratos Árabes Unidos, Arabia Saudí, Egipto, Pakistán, Nigeria | 11,08 × 20,33 × 2,72 |
| MQ-9A Reaper (dron armado) | `mq-9` | Estados Unidos | Estados Unidos, Reino Unido, Francia, Italia, España, Países Bajos, Polonia, Bélgica, Taiwán, India, Marruecos, Japón | 11,22 × 20 × 3,06 |
| RQ-4B Global Hawk (dron de reconocimiento estratégico) | `rq-4b` | Estados Unidos | Estados Unidos, Japón, Corea del Sur | 14,46 × 39,9 × 3,7 |
| IAI Heron (dron MALE) | `heron-1` | Israel | Israel, India, Turquía, Azerbaiyán, Brasil, Marruecos, Singapur, Grecia, Ecuador | 8,71 × 16,6 × 2,27 |
| Wing Loong I (dron armado) | `wing-loong-1` | China | China, Egipto, Emiratos Árabes Unidos, Arabia Saudí, Kazajistán, Uzbekistán, Nigeria, Pakistán | 9,12 × 14 × 2 |
| CH-5 Caihong (dron armado pesado) | `ch-5` | China | China, Argelia | 11,23 × 21 × 2,99 |
| CH-4 Caihong (dron armado) | `ch-4` | China | China, Irak, Arabia Saudí, Egipto, Jordania, Pakistán, Argelia | 8,55 × 18 × 2,3 |
| Mohajer-6 (dron armado) | `mohajer-6` | Irán | Irán, Rusia, Venezuela, Etiopía, Sudán | 5,71 × 10 × 1,84 |
| Orlan-10 (dron de reconocimiento) | `orlan-10` | Rusia | Rusia, Bielorrusia | 1,9 × 3,1 × 0,6 |
| Lancet-3 (munición merodeadora) | `lancet` | Rusia | Rusia | 1,76 × 0,72 × 0,72 |
| Heron TP / Eitan (dron MALE) | `heron-tp` | Israel | Israel, Alemania, India, Grecia, Marruecos | 13,59 × 26 × 3,41 |
| Hermes 900 (dron MALE) | `hermes-900` | Israel | Israel, Suiza, Brasil, Chile, Colombia, México, Tailandia, Azerbaiyán, Filipinas | 8,49 × 15 × 1,87 |
| Switchblade 600 (munición merodeadora) | `switchblade-600` | Estados Unidos | Estados Unidos, Ucrania, Taiwán | 1,34 × 1,04 × 0,29 |
| MQ-28 Ghost Bat (dron de combate) | `mq-28` | Australia | Australia | 11,7 × 7,3 × 2,5 |
| Watchkeeper WK450 (dron táctico) | `watchkeeper` | Reino Unido | Reino Unido | 6,5 × 10,95 × 2,2 |

## Blindados y carros

<p align="center"><img src="img/arsenal-blindados.jpg" alt="Blindados y carros" width="49%"> <img src="img/arsenal-terrestre-paises.jpg" alt="Blindados y carros" width="49%"> <img src="img/arsenal-huecos-detalle-artilleria.jpg" alt="Blindados y carros" width="49%"></p>

Carros de combate, vehículos de combate de infantería y artillería autopropulsada. 79 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Leopard 2A7 (carro de combate) | `leopard-2a7` | Alemania | Alemania, España, Polonia, Hungría, Catar, Países Bajos, Dinamarca, Suecia, Finlandia, Noruega, Canadá, Grecia, Turquía, Singapur, Ucrania, Lituania | 10,97 × 3,77 × 3 |
| T-90M (carro de combate) | `t-90m` | Rusia | Rusia, India, Argelia, Egipto, Azerbaiyán, Vietnam, Irak, Turkmenistán | 9,63 × 3,78 × 2,22 |
| T-14 Armata (carro de combate) | `t-14` | Rusia | Rusia | 10,8 × 3,5 × 3,3 |
| T-72B3 (carro de combate) | `t-72b3` | Rusia | Rusia, Bielorrusia, Ucrania | 9,53 × 3,59 × 2,23 |
| Type 99A (carro de combate) | `type-99a` | China | China | 11 × 3,5 × 2,4 |
| K2 Black Panther (carro de combate) | `k2` | Corea del Sur | Corea del Sur, Polonia | 10,8 × 3,6 × 2,4 |
| Merkava Mk IV (carro de combate) | `merkava-4` | Israel | Israel | 9,04 × 3,72 × 2,66 |
| Leclerc (carro de combate) | `leclerc` | Francia | Francia, Emiratos Árabes Unidos, Jordania | 9,87 × 3,71 × 2,53 |
| Challenger 3 (carro de combate) | `challenger-3` | Reino Unido | Reino Unido | 11,5 × 3,5 × 2,5 |
| Challenger 2 (carro de combate) | `challenger-2` | Reino Unido | Reino Unido, Ucrania, Omán | 11,55 × 3,52 × 2,49 |
| Leopard 2A6 (carro de combate) | `leopard-2a6` | Alemania | Alemania, Grecia, Canadá, España, Países Bajos, Portugal, Finlandia, Ucrania | 10,97 × 3,75 × 3 |
| Stridsvagn 122 (carro de combate) | `strv-122` | Suecia | Suecia, Ucrania | 9,97 × 3,75 × 3 |
| T-64BV (carro de combate) | `t-64bv` | Ucrania | Ucrania, Rusia | 9,23 × 3,42 × 2,17 |
| Type 96A (carro de combate) | `type-96a` | China | China | 9,33 × 3,37 × 2,29 |
| K1A1 (carro de combate) | `k1a1` | Corea del Sur | Corea del Sur | 9,67 × 3,6 × 2,25 |
| Leopard 1A5 (carro de combate) | `leopard-1a5` | Alemania | Brasil, Chile, Grecia, Ucrania | 9,54 × 3,37 × 2,61 |
| Leopard 2A4 (carro de combate) | `leopard-2a4` | Alemania | Turquía, Grecia, España, Chile, Polonia, Finlandia, Singapur, Indonesia, Canadá, Portugal | 9,67 × 3,75 × 2,79 |
| M60T Sabra (carro de combate) | `m60t` | Turquía | Turquía | 9,4 × 3,63 × 3,05 |
| T-90S Bhishma (carro de combate) | `t-90s` | Rusia | India, Argelia, Azerbaiyán, Turkmenistán, UGA | 9,53 × 3,78 × 2,23 |
| Type 10 (carro de combate) | `type-10` | Japón | Japón | 9,42 × 3,24 × 2,3 |
| Altay (carro de combate) | `altay` | Turquía | Turquía | 10,3 × 3,9 × 2,6 |
| Arjun Mk1A (carro de combate) | `arjun-mk1a` | India | India | 10,64 × 3,86 × 2,32 |
| Chonma-216 (carro de combate, silueta genérica) | `chonma-216` | Corea del Norte | Corea del Norte | 10 × 3,5 × 2,4 |
| Zulfiqar-3 (carro de combate) | `zulfiqar-3` | Irán | Irán | 9,6 × 3,6 × 2,5 |
| M2A3 Bradley (vehículo de combate de infantería) | `m2-bradley` | Estados Unidos | Estados Unidos, Arabia Saudí, Ucrania, Croacia, Líbano | 6,55 × 3,61 × 2,98 |
| BMP-3 (vehículo de combate de infantería) | `bmp-3` | Rusia | Rusia, Emiratos Árabes Unidos, Kuwait, Indonesia, Argelia, Venezuela, Azerbaiyán, Turkmenistán, Chipre | 7,14 × 3,15 × 2,3 |
| Boxer 8×8 (blindado de ruedas) | `boxer` | Alemania | Alemania, Países Bajos, Lituania, Australia, Reino Unido | 7,93 × 2,99 × 2,37 |
| K9 Thunder (obús autopropulsado) | `k9-thunder` | Corea del Sur | Corea del Sur, Polonia, India, Turquía, Finlandia, Noruega, Estonia, Egipto, Australia, Rumanía, Vietnam | 12 × 3,4 × 2,73 |
| T-54B / T-55 (carro de combate) | `t-55` | Rusia | Vietnam, Egipto, Siria, Irak, Irán, Corea del Norte, LAO, KHM, Myanmar, CUB, AGO, Etiopía, Serbia, Ucrania, Rusia | 9,42 × 3,5 × 2,73 |
| Al-Khalid (carro de combate) | `al-khalid` | Pakistán | Pakistán | 10,07 × 3,5 × 2,3 |
| VT-4 (carro de combate) | `vt-4` | China | Tailandia, Pakistán, Nigeria | 10,1 × 3,5 × 2,3 |
| Karrar (carro de combate) | `karrar` | Irán | Irán | 9,6 × 3,7 × 2,3 |
| C1 Ariete (carro de combate) | `ariete` | Italia | Italia | 9,67 × 3,6 × 2,5 |
| ZTZ-15 / Type 15 (carro ligero) | `ztz-15` | China | China, Bangladés | 9,2 × 3,3 × 2,5 |
| Kaplan MT / Harimau (carro medio) | `kaplan-mt` | Turquía | Turquía, Indonesia | 9,2 × 3,2 × 2,7 |
| M10 Booker (carro de apoyo) | `m10-booker` | Estados Unidos | Estados Unidos | 9,4 × 3,4 × 2,9 |
| Centauro II (cazacarros 8×8) | `centauro-ii` | Italia | Italia, Brasil | 9,9 × 3,12 × 2,7 |
| CV90 (vehículo de combate de infantería) | `cv90` | Suecia | Suecia, Noruega, Dinamarca, Finlandia, Países Bajos, Estonia, Suiza, Chequia, Eslovaquia, Lituania, Ucrania | 6,55 × 3,1 × 2,7 |
| Pizarro / ASCOD (vehículo de combate de infantería) | `pizarro` | España | España, Austria | 6,83 × 3,15 × 2,65 |
| AS21 Redback (vehículo de combate de infantería) | `redback` | Corea del Sur | Australia | 7,4 × 3,6 × 3,3 |
| ZBD-04A (vehículo de combate de infantería) | `zbd-04a` | China | China | 7,2 × 3,2 × 2,5 |
| AMPV M1283 (transporte blindado) | `ampv` | Estados Unidos | Estados Unidos | 6,9 × 3,6 × 2,9 |
| Namer (transporte blindado pesado) | `namer` | Israel | Israel | 7,45 × 3,75 × 2,7 |
| ACV-15 (vehículo de combate de infantería) | `acv-15` | Turquía | Turquía, Malasia, Filipinas, Emiratos Árabes Unidos, Jordania | 5,26 × 2,82 × 2,62 |
| BMPT Terminator (vehículo de apoyo a carros) | `bmpt` | Rusia | Rusia, Argelia, Kazajistán | 7,2 × 3,46 × 3,37 |
| KTO Rosomak (blindado 8×8) | `rosomak` | Polonia | Polonia | 7,7 × 2,8 × 2,9 |
| VBTP-MR Guarani (blindado 6×6) | `guarani` | Brasil | Brasil, Argentina, Filipinas | 6,91 × 2,7 × 2,34 |
| Pindad Anoa (blindado 6×6) | `anoa` | Indonesia | Indonesia | 6 × 2,5 × 2,2 |
| LAV 6.0 (blindado 8×8) | `lav-6` | Canadá | Canadá, Arabia Saudí | 7 × 2,8 × 3 |
| CM-34 Yunpao (blindado 8×8) | `cm-34` | Taiwán | Taiwán | 7 × 2,7 × 3 |
| M1126 Stryker (blindado 8×8) | `stryker` | Estados Unidos | Estados Unidos, Tailandia, Ucrania | 6,95 × 2,72 × 2,64 |
| Eitan (blindado 8×8) | `eitan` | Israel | Israel | 8 × 3 × 2,8 |
| BTR-82A (blindado 8×8) | `btr-82a` | Rusia | Rusia, Bielorrusia, Kazajistán, Siria | 7,65 × 2,9 × 2,8 |
| Kozak-2 (blindado MRAP 4×4) | `kozak-2` | Ucrania | Ucrania | 6 × 2,5 × 2,7 |
| AHS Krab (obús autopropulsado) | `krab` | Polonia | Polonia, Ucrania | 12,05 × 3,58 × 3,1 |
| 2S19 Msta-S (obús autopropulsado) | `msta-s` | Rusia | Rusia, Bielorrusia, Ucrania, Venezuela, Georgia, Etiopía, Azerbaiyán | 11,92 × 3,58 × 2,99 |
| M109A7 Paladin (obús autopropulsado, familia M109) | `m109a7` | Estados Unidos | Estados Unidos, Arabia Saudí, Egipto, Taiwán, Tailandia, Brasil, Grecia | 9,7 × 3,6 × 3,3 |
| T-155 Fırtına (obús autopropulsado) | `t-155-firtina` | Turquía | Turquía, Azerbaiyán | 12 × 3,4 × 2,73 |
| M1989 Koksan (cañón autopropulsado de 170 mm) | `koksan` | Corea del Norte | Corea del Norte, Irán | 12,5 × 3,3 × 3 |
| Archer FH77BW L52 (obús sobre ruedas) | `archer` | Suecia | Suecia, Reino Unido, Ucrania | 14,1 × 3 × 3,3 |
| 2S22 Bohdana (obús sobre ruedas) | `bohdana` | Ucrania | Ucrania | 12 × 2,6 × 3,4 |
| PCL-181 (obús sobre ruedas) | `pcl-181` | China | China, Pakistán, Etiopía | 10,5 × 2,55 × 3,4 |
| Ajax (vehículo de exploración) | `ajax` | Reino Unido | Reino Unido | 7,62 × 3,35 × 3 |
| SPz Puma (vehículo de combate de infantería) | `puma` | Alemania | Alemania | 7,6 × 3,9 × 3,6 |
| PzH 2000 (obús autopropulsado) | `pzh-2000` | Alemania | Alemania, Italia, Países Bajos, Grecia, Lituania, Croacia, Hungría, Ucrania, Catar | 11,67 × 3,58 × 3,4 |
| K21 (vehículo de combate de infantería) | `k21` | Corea del Sur | Corea del Sur | 6,9 × 3,4 × 2,6 |
| Borsuk (vehículo de combate de infantería) | `borsuk` | Polonia | Polonia | 7,6 × 3,6 × 3,4 |
| Bionix II (vehículo de combate de infantería) | `bionix-2` | Singapur | Singapur | 6,9 × 2,7 × 2,6 |
| Hunter AFV (vehículo de combate de infantería) | `hunter-afv` | Singapur | Singapur | 6,9 × 3,4 × 3,3 |
| Ramses II (carro de combate) | `ramses-ii` | Egipto | Egipto | 9,2 × 3,3 × 2,4 |
| Type 16 MCV (cazacarros 8×8) | `type-16-mcv` | Japón | Japón | 8,45 × 2,98 × 2,87 |
| VBM Freccia (vehículo de combate 8×8) | `freccia` | Italia | Italia | 8,56 × 2,99 × 3,18 |
| VBCI (vehículo de combate 8×8) | `vbci` | Francia | Francia, Catar | 7,6 × 2,98 × 3 |
| VBMR Griffon (transporte blindado 6×6) | `griffon` | Francia | Francia, Bélgica | 7,8 × 2,5 × 3,4 |
| Bushmaster (vehículo protegido 4×4) | `bushmaster` | Australia | Australia, Países Bajos, Reino Unido, Japón, Indonesia, Ucrania, Nueva Zelanda, Fiyi | 7,18 × 2,48 × 2,65 |
| Hawkei (vehículo ligero protegido 4×4) | `hawkei` | Australia | Australia | 5,7 × 2,5 × 2,3 |
| Fahd (transporte blindado 4×4) | `fahd` | Egipto | Egipto, Argelia, Kuwait, Sudán | 6 × 2,45 × 2,1 |
| CAESAR (obús sobre camión) | `caesar` | Francia | Francia, Arabia Saudí, Indonesia, Tailandia, Dinamarca, Chequia, Bélgica, Lituania, Ucrania, Marruecos, Estonia, Armenia | 10 × 2,55 × 3,7 |
| M1 Abrams (carro de combate) | `m1-abrams` | Estados Unidos | Estados Unidos, Arabia Saudí, Egipto, Kuwait, Irak, Australia, Polonia, Marruecos, Taiwán, Ucrania | 9,77 × 3,66 × 2,44 |

## Buques

<p align="center"><img src="img/arsenal-naval-paises.jpg" alt="Buques" width="49%"> <img src="img/arsenal-naval-paises-detalle-arleigh-burke-iii.jpg" alt="Buques" width="49%"> <img src="img/arsenal-huecos-detalle-type45-type26.jpg" alt="Buques" width="49%"></p>

Portaaviones, destructores, fragatas y corbetas, con su número de casco y bandera. 53 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Type 055 Renhai (destructor) | `type-055` | China | China | 180 × 20 × 42 |
| Type 052D Luyang III (destructor) | `type-052d` | China | China | 157 × 17 × 38 |
| Almirante Gorshkov (fragata) | `gorshkov` | Rusia | Rusia | 135 × 16 × 34 |
| FREMM (fragata) | `fremm` | Francia | Francia, Italia, Egipto, Marruecos, Indonesia | 142 × 19,7 × 36 |
| Clase Maya (destructor Aegis) | `maya` | Japón | Japón | 170 × 21 × 52 |
| Sejong el Grande KDX-III (destructor Aegis) | `sejong` | Corea del Sur | Corea del Sur | 165,9 × 21,4 × 54 |
| Clase Hobart (destructor Aegis) | `hobart` | Australia | Australia | 146,7 × 18,6 × 46 |
| Sa'ar 6 (corbeta) | `saar-6` | Alemania | Israel | 90 × 13,5 × 26 |
| IRIS Jamaran (fragata Moudge) | `jamaran` | Irán | Irán | 94 × 11,1 × 25 |
| Fujian Type 003 (portaaviones) | `fujian` | China | China | 316 × 76 × 60 |
| Almirante Kuznetsov (portaaviones) | `kuznetsov` | Rusia | Rusia | 305 × 72 × 61 |
| Queen Elizabeth (portaaviones) | `queen-elizabeth` | Reino Unido | Reino Unido | 284 × 73 × 56 |
| Charles de Gaulle (portaaviones) | `charles-de-gaulle` | Francia | Francia | 261,5 × 64,4 × 50 |
| INS Vikrant (portaaviones) | `vikrant` | India | India | 262 × 62 × 52 |
| Kaga, clase Izumo (portaaviones ligero) | `kaga` | Japón | Japón | 248 × 38 × 48 |
| TCG Anadolu (buque de asalto) | `anadolu` | Turquía | Turquía | 231 × 32 × 45 |
| Arleigh Burke Flight III (destructor) | `arleigh-burke-iii` | Estados Unidos | Estados Unidos | 155,3 × 20,1 × 48 |
| USS Gerald R. Ford (portaaviones) | `ford` | Estados Unidos | Estados Unidos | 337 × 78 × 62 |
| Visakhapatnam / Kolkata (destructor) | `visakhapatnam` | India | India | 163 × 17,4 × 45 |
| PNS Tughril, Type 054A/P (fragata) | `tughril` | China | Pakistán | 134,1 × 16 × 38 |
| Tamandaré, MEKO A-100 (fragata) | `tamandare` | Brasil | Brasil | 107,2 × 15,95 × 32 |
| Juan Carlos I (buque de proyección estratégica) | `juan-carlos-i` | España | España | 230,8 × 32 × 50 |
| Álvaro de Bazán F-100 (fragata Aegis) | `alvaro-de-bazan` | España | España | 146,7 × 18,6 × 48 |
| Cavour (portaaviones) | `cavour` | Italia | Italia | 244 × 39 × 52 |
| HMAS Canberra (buque de asalto) | `canberra-lhd` | España | Australia | 230,8 × 32 × 50 |
| Clase Visby (corbeta furtiva) | `visby` | Suecia | Suecia | 72,7 × 10,4 × 17 |
| Tuo Chiang (corbeta catamarán) | `tuo-chiang` | Taiwán | Taiwán | 60,4 × 14 × 20 |
| Gamal Abdel Nasser, clase Mistral (buque de asalto) | `gamal-abdel-nasser` | Francia | Egipto, Francia | 199 × 32 × 46 |
| Al Riyadh, F3000S (fragata) | `al-riyadh` | Francia | Arabia Saudí | 133 × 17,2 × 38 |
| Clase Baynunah (corbeta) | `baynunah` | Emiratos Árabes Unidos | Emiratos Árabes Unidos | 71,3 × 11 × 22 |
| Clase Choe Hyon (destructor) | `choe-hyon` | Corea del Norte | Corea del Norte | 144 × 17,5 × 44 |
| Clase Ada, MILGEM (corbeta) | `milgem-ada` | Turquía | Turquía, Ucrania | 99,56 × 14,4 × 30 |
| Clase Halifax (fragata) | `halifax` | Canadá | Canadá | 134,2 × 16,4 × 40 |
| Gepard 3.9 (fragata) | `gepard-39` | Rusia | Vietnam, Rusia | 102,2 × 13,1 × 30 |
| Martadinata, SIGMA 10514 (fragata) | `martadinata` | Países Bajos | Indonesia | 105,11 × 14,02 × 31 |
| HTMS Chakri Naruebet (portaaviones ligero) | `chakri-naruebet` | España | Tailandia | 182,65 × 27,5 × 42 |
| MEKO A-200AN (fragata) | `meko-a200` | Alemania | Argelia, Egipto | 121 × 16,34 × 34 |
| Enjambre de lanchas rápidas del CGRI | `enjambre-irgc` | Irán | Irán | 77 × 56 × 4 |
| Magura V5 (dron naval) | `magura-v5` | Ucrania | Ucrania | 5,5 × 1,5 × 1,2 |
| Sea Baby (dron naval) | `sea-baby` | Ucrania | Ucrania | 6,2 × 2,01 × 1,99 |
| Type 45 Daring (destructor) | `type-45` | Reino Unido | Reino Unido | 152,4 × 21,2 × 40 |
| Type 26 City (fragata) | `type-26` | Reino Unido | Reino Unido | 149,9 × 20,8 × 40 |
| Clase Hunter (fragata) | `hunter` | Australia | Australia | 151,4 × 20,8 × 40 |
| Clase Horizon (fragata antiaérea) | `horizon` | Francia | Francia, Italia | 152,87 × 20,3 × 42 |
| F125 Baden-Württemberg (fragata) | `f125` | Alemania | Alemania | 149,52 × 18,8 × 40 |
| Clase Mogami (fragata furtiva) | `mogami` | Japón | Japón | 133 × 16,3 × 34 |
| Izumo (portahelicópteros)<br><sub>Izumo como portahelicópteros (proa trapezoidal); el Kaga, ya convertido para F-35B, es la pieza kaga.</sub> | `izumo` | Japón | Japón | 248 × 38 × 48 |
| Trieste (buque de asalto anfibio) | `trieste` | Italia | Italia | 245 × 36 × 50 |
| Clase Formidable (fragata) | `formidable` | Singapur | Singapur | 114,8 × 16,3 × 32 |
| KCR-60M Sampari (lancha lanzamisiles) | `kcr-60` | Indonesia | Indonesia | 59,8 × 8,1 × 17 |
| Molniya, proyecto 12418 (corbeta lanzamisiles) | `molniya` | Rusia | Vietnam, Rusia | 56,9 × 10,2 × 20 |
| FDI Belharra / Amiral Ronarc'h / Kimon (fragata) | `fdi` | Francia | Francia, Grecia | 121,6 × 17,7 × 38 |
| Clase Miecznik (fragata) | `miecznik` | Polonia | Polonia | 138,7 × 19,75 × 40 |

## Submarinos

<p align="center"><img src="img/arsenal-naval-paises-detalle-submarinos.jpg" alt="Submarinos" width="100%"></p>

Submarinos nucleares y convencionales. 25 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Borei (submarino nuclear lanzamisiles) | `borei` | Rusia | Rusia | 170 × 13,5 × 13 |
| Type 094 Jin (submarino nuclear lanzamisiles) | `type-094` | China | China | 137 × 11 × 11 |
| Clase Astute (submarino nuclear de ataque) | `astute` | Reino Unido | Reino Unido | 97 × 11,3 × 11 |
| Clase Sinpo (submarino lanzamisiles) | `sinpo` | Corea del Norte | Corea del Norte | 67 × 6,6 × 9 |
| Clase Kilo 636 (submarino convencional) | `kilo` | Rusia | Rusia, China, India, Irán, Vietnam, Argelia | 73,8 × 9,9 × 12 |
| Clase Ohio (submarino nuclear lanzamisiles) | `ohio` | Estados Unidos | Estados Unidos | 170,7 × 12,8 × 14 |
| Clase Columbia (submarino nuclear lanzamisiles) | `columbia` | Estados Unidos | Estados Unidos | 171 × 13,1 × 14 |
| INS Arihant (submarino nuclear lanzamisiles) | `arihant` | India | India | 111,6 × 11 × 12 |
| Riachuelo, Scorpène (submarino convencional) | `riachuelo` | Francia | Brasil, India, Chile, Malasia | 71,6 × 6,2 × 11 |
| S-80 Isaac Peral (submarino convencional) | `s-80` | España | España | 80,8 × 7,3 × 12 |
| Clase Collins (submarino convencional) | `collins` | Australia | Australia | 77,4 × 7,8 × 12 |
| Clase Gotland (submarino AIP) | `gotland` | Suecia | Suecia | 60,4 × 6,2 × 10 |
| Hai Kun (submarino convencional) | `hai-kun` | Taiwán | Taiwán | 70 × 8 × 12 |
| Clase Taigei (submarino convencional) | `taigei` | Japón | Japón | 84 × 9,1 × 13 |
| KSS-III Dosan Ahn Changho (submarino) | `kss-iii` | Corea del Sur | Corea del Sur | 83,5 × 9,6 × 13 |
| Clase Dolphin (submarino convencional) | `dolphin` | Alemania | Israel | 68,6 × 6,8 × 11 |
| Clase Ghadir (minisubmarino) | `submarino-ghadir` | Irán | Irán | 29 × 2,75 × 5,5 |
| Suffren, clase Barracuda (submarino nuclear de ataque) | `suffren` | Francia | Francia | 99,5 × 8,8 × 13 |
| Type 212A (submarino AIP) | `type-212a` | Alemania | Alemania, Italia | 56 × 6,8 × 11 |
| Clase Invincible, Type 218SG (submarino AIP) | `invincible-218sg` | Alemania | Singapur | 70 × 6,3 × 11 |
| Type 209/1400 (submarino convencional) | `type-209` | Alemania | Egipto, Indonesia, Turquía, Grecia, Corea del Sur, India, Brasil, Colombia, Perú, Chile, Ecuador | 62 × 6,2 × 11 |
| Type 214 (submarino AIP) | `type-214` | Alemania | Turquía, Grecia, Corea del Sur, Portugal | 65 × 6,3 × 12 |
| Clase Victoria / Upholder (submarino convencional) | `victoria` | Reino Unido | Canadá | 70,26 × 7,6 × 13 |
| Agosta 90B / clase Khalid (submarino convencional) | `agosta-90b` | Francia | Pakistán, Francia | 67,57 × 6,8 × 12,3 |
| Clase Hai Lung (submarino convencional) | `hai-lung` | Países Bajos | Taiwán | 66,92 × 8,4 × 14 |

## Lanzadores de misiles

<p align="center"><img src="img/arsenal-misiles-paises-detalle-tel.jpg" alt="Lanzadores de misiles" width="49%"> <img src="img/arsenal-terrestre-paises-detalle-lanzacohetes.jpg" alt="Lanzadores de misiles" width="49%"></p>

Lanzadores móviles (TEL) de misiles balísticos y cohetes. 27 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Iskander-M (lanzador 9P78-1) | `iskander` | Rusia | Rusia, Bielorrusia, Armenia, Argelia | 13,3 × 3,6 × 8,9 |
| DF-41 (lanzador 16×16) | `df-41` | China | China | 22,3 × 3,3 × 4,4 |
| Hwasong-17 (lanzador de 11 ejes) | `hwasong-17-tel` | Corea del Norte | Corea del Norte | 28 × 3,6 × 4,6 |
| Shahab-3 (lanzador) | `shahab-3-tel` | Irán | Irán | 19,4 × 2,9 × 17,9 |
| Fateh-110 (lanzador) | `fateh-110-tel` | Irán | Irán | 9,8 × 2,9 × 10,2 |
| HIMARS M142 | `himars` | Estados Unidos | Estados Unidos, Polonia, Ucrania, Australia, Taiwán, Singapur, Rumanía, Estonia, Lituania, Letonia, Marruecos, Italia | 7,2 × 2,9 × 3,4 |
| Kheibar Shekan (lanzador) | `kheibar-shekan-tel` | Irán | Irán | 10,8 × 3,48 × 10,9 |
| Hwasong-18 (lanzador de 9 ejes) | `hwasong-18-tel` | Corea del Norte | Corea del Norte | 24,9 × 4,23 × 5,45 |
| DF-26 (lanzador 12×12) | `df-26-tel` | China | China | 19 × 4,03 × 5,35 |
| Shaheen-III (lanzador de 8 ejes) | `shaheen-3-tel` | Pakistán | Pakistán | 24,53 × 4,13 × 5,43 |
| Agni-V (lanzador con contenedor) | `agni-5-tel` | India | India | 30,58 × 4,08 × 5,27 |
| Neptune (lanzador USPU-360) | `neptune-lanzador` | Ucrania | Ucrania | 12,43 × 3,48 × 5,37 |
| Hsiung Feng III (lanzador costero) | `hsiung-feng-3-lanzador` | Taiwán | Taiwán | 10,23 × 3,48 × 5,21 |
| Hyunmoo-5 (lanzador de 9 ejes) | `hyunmoo-5-tel` | Corea del Sur | Corea del Sur | 21,88 × 4,13 × 5,43 |
| Tayfun (lanzador) | `tayfun-tel` | Turquía | Turquía | 11,9 × 3,48 × 5,74 |
| Yars (lanzador MZKT-79221) | `yars-tel` | Rusia | Rusia | 23,73 × 4,13 × 5,51 |
| Minuteman III (lanzamiento desde silo) | `minuteman-3-silo` | Estados Unidos | Estados Unidos | 22 × 15 × 18,5 |
| Dark Eagle (lanzador) | `dark-eagle-tel` | Estados Unidos | Estados Unidos | 21,68 × 3,54 × 5,27 |
| DF-17 (lanzador 10×10) | `df-17-tel` | China | China | 15,21 × 3,88 × 5,39 |
| KN-23 (lanzador 8×8) | `kn-23-tel` | Corea del Norte | Corea del Norte | 11,75 × 3,78 × 5,39 |
| TOS-1A Solntsepyok (lanzacohetes termobárico) | `tos-1a` | Rusia | Rusia, Argelia, Arabia Saudí, Irak, Azerbaiyán, Kazajistán, Armenia | 9,5 × 3,6 × 2,6 |
| K239 Chunmoo (lanzacohetes múltiple) | `chunmoo` | Corea del Sur | Corea del Sur, Emiratos Árabes Unidos, Arabia Saudí, Noruega | 11 × 2,9 × 3,3 |
| Homar-K (lanzacohetes múltiple) | `homar-k` | Polonia | Polonia | 11,2 × 2,55 × 3,4 |
| Pinaka (lanzacohetes múltiple) | `pinaka` | India | India, Armenia | 12 × 2,9 × 3,3 |
| ASTROS II (lanzacohetes múltiple) | `astros-ii` | Brasil | Brasil, Arabia Saudí, Irak, Malasia, Indonesia | 9,5 × 2,9 × 3,3 |
| PHL-16 (lanzacohetes de gran calibre) | `phl-16` | China | China | 12 × 3 × 3,4 |
| KN-25 (lanzacohetes de 600 mm) | `kn-25` | Corea del Norte | Corea del Norte | 12,5 × 2,9 × 3,6 |

## Misiles

<p align="center"><img src="img/arsenal-misiles-paises.jpg" alt="Misiles" width="49%"> <img src="img/arsenal-misiles-paises-detalle-iran.jpg" alt="Misiles" width="49%"></p>

Misiles balísticos, de crucero e hipersónicos; vuelan por su ruta orientados al rumbo. 50 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Tomahawk (misil de crucero) | `tomahawk` | Estados Unidos | Estados Unidos, Reino Unido, Australia, Japón, Países Bajos | 5,64 × 2,67 × 0,6 |
| Kalibr 3M-14 (misil de crucero) | `kalibr` | Rusia | Rusia | 6,26 × 3,08 × 0,62 |
| Kh-47M2 Kinzhal (misil hipersónico) | `kinzhal` | Rusia | Rusia | 7,32 × 1,7 × 1,7 |
| DF-21D (balístico antibuque) | `df-21d` | China | China, Arabia Saudí | 10,9 × 1,56 × 1,56 |
| Fateh-110 (misil balístico)<br><sub>Haj Qasem y Zolfaghar usan este modelo (misiles iraníes de combustible sólido de la familia Fateh); Kheibar Shekan tiene pieza propia.</sub> | `fateh-110` | Irán | Irán, Siria | 8,98 × 1,56 × 1,56 |
| Hwasong-17 (misil intercontinental) | `hwasong-17` | Corea del Norte | Corea del Norte | 24,9 × 2,5 × 2,5 |
| BrahMos (misil de crucero supersónico) | `brahmos` | India | India, Rusia, Filipinas | 8,68 × 1,5 × 1,5 |
| Kheibar Shekan (misil balístico) | `kheibar-shekan` | Irán | Irán | 10,6 × 0,89 × 0,89 |
| Hwasong-18 (misil intercontinental) | `hwasong-18` | Corea del Norte | Corea del Norte | 24,6 × 2,08 × 2 |
| DF-26 (misil balístico de alcance intermedio) | `df-26` | China | China | 14,3 × 1,4 × 1,43 |
| Taurus KEPD 350 (misil de crucero) | `taurus` | Alemania | Alemania, España, Corea del Sur | 5,17 × 2,06 × 0,75 |
| Shaheen-III (misil balístico de alcance medio) | `shaheen-3` | Pakistán | Pakistán | 19,6 × 1,61 × 1,61 |
| Babur (misil de crucero) | `babur` | Pakistán | Pakistán | 6,33 × 2,6 × 0,86 |
| Agni-V (misil intercontinental) | `agni-5` | India | India | 17,85 × 2 × 2,03 |
| Prithvi-II (misil balístico) | `prithvi-2` | India | India | 8,78 × 1,79 × 1,79 |
| R-360 Neptune (misil de crucero) | `neptune` | Ucrania | Ucrania | 5,13 × 0,95 × 0,95 |
| Hsiung Feng III (misil antibuque) | `hsiung-feng-3` | Taiwán | Taiwán | 6,18 × 0,79 × 0,79 |
| Storm Shadow / SCALP EG (misil de crucero) | `storm-shadow` | Reino Unido | Reino Unido, Francia, Italia, Arabia Saudí, Emiratos Árabes Unidos, Catar, Egipto, Grecia, India, Ucrania | 5,15 × 3 × 0,72 |
| Exocet MM40 (misil antibuque) | `exocet` | Francia | Francia, Brasil, Argentina, Chile, Perú, Grecia, Egipto, Marruecos, Emiratos Árabes Unidos, Catar, Arabia Saudí, Omán, Indonesia, Malasia, Pakistán, India | 5,86 × 0,81 × 0,81 |
| Otomat Mk2 / Teseo (misil antibuque) | `otomat` | Italia | Italia, Egipto, Arabia Saudí, Perú, Venezuela, Nigeria, KEN, LBY, Bangladés, Irak | 4,46 × 1,19 × 1,19 |
| MANSUP (misil antibuque) | `mansup` | Brasil | Brasil | 5,7 × 1,1 × 1,1 |
| NSM (misil antibuque) | `nsm` | Noruega | Noruega, Polonia, Estados Unidos, España, Australia, Alemania, Países Bajos, Reino Unido, Canadá, Letonia, Rumanía, Malasia, Bélgica, Dinamarca, Nueva Zelanda | 4 × 1,4 × 0,6 |
| Hyunmoo-5 (misil balístico) | `hyunmoo-5` | Corea del Sur | Corea del Sur | 16,32 × 1,6 × 1,63 |
| Tipo 12 mejorado (misil de crucero) | `type-12-mejorado` | Japón | Japón | 9,1 × 2,8 × 1,2 |
| Tayfun (misil balístico) | `tayfun` | Turquía | Turquía | 6,62 × 0,98 × 0,98 |
| Sejjil (misil balístico de alcance medio) | `sejjil` | Irán | Irán | 18,28 × 1,93 × 1,93 |
| Emad (misil balístico) | `emad` | Irán | Irán | 15,75 × 2,9 × 2,9 |
| Fattah-1 (misil hipersónico) | `fattah-1` | Irán | Irán | 12,15 × 0,86 × 0,86 |
| Khorramshahr-4 (misil balístico) | `khorramshahr-4` | Irán | Irán | 13,22 × 1,53 × 1,53 |
| Paveh (misil de crucero) | `paveh` | Irán | Irán | 7,5 × 3 × 1,32 |
| Jericho III (misil intercontinental) | `jericho-3` | Israel | Israel | 15,8 × 1,59 × 1,6 |
| RS-24 Yars (misil intercontinental) | `yars` | Rusia | Rusia | 22,9 × 1,9 × 1,93 |
| RS-28 Sarmat (misil intercontinental pesado) | `sarmat` | Rusia | Rusia | 36,05 × 3 × 3 |
| 3M22 Zircon (misil hipersónico) | `zircon` | Rusia | Rusia | 9,1 × 1,44 × 1,44 |
| Kh-101 (misil de crucero) | `kh-101` | Rusia | Rusia | 7,45 × 3 × 1,17 |
| Minuteman III (misil intercontinental) | `minuteman-3` | Estados Unidos | Estados Unidos | 18,5 × 1,67 × 1,7 |
| LGM-35 Sentinel (misil intercontinental) | `sentinel` | Estados Unidos | Estados Unidos | 18,32 × 1,7 × 1,73 |
| Dark Eagle (misil hipersónico) | `dark-eagle` | Estados Unidos | Estados Unidos | 10,18 × 1,03 × 1,03 |
| ATACMS (misil balístico táctico) | `atacms` | Estados Unidos | Estados Unidos, Ucrania, Polonia, Corea del Sur, Taiwán, Grecia, Turquía, Rumanía, Baréin, Estonia, Marruecos, Emiratos Árabes Unidos | 4,06 × 1 × 1 |
| PrSM (misil balístico de precisión) | `prsm` | Estados Unidos | Estados Unidos, Australia | 4,02 × 0,6 × 0,6 |
| JASSM-ER (misil de crucero furtivo) | `jassm-er` | Estados Unidos | Estados Unidos, Australia, Polonia, Finlandia, Japón, Países Bajos, Corea del Sur | 4,31 × 2,4 × 0,92 |
| Kh-35 Uran (misil antibuque) | `kh-35` | Rusia | Rusia, Vietnam, India, Argelia, Indonesia, Myanmar | 4,4 × 0,95 × 0,95 |
| RBS 15 Mk3 (misil antibuque) | `rbs-15` | Suecia | Suecia, Finlandia, Alemania, Polonia, Croacia, Tailandia | 4,33 × 1 × 1 |
| AGM-84 Harpoon (misil antibuque) | `harpoon` | Estados Unidos | Estados Unidos, Reino Unido, Japón, Corea del Sur, Australia, Canadá, Arabia Saudí, Egipto, Israel, Turquía, Taiwán, India, Pakistán, España, Alemania, Países Bajos, Grecia, Dinamarca, Singapur, Tailandia, Emiratos Árabes Unidos, Catar, Portugal, Chile, Brasil, México | 3,88 × 0,65 × 0,65 |
| SM-6 (misil antiaéreo y antibuque) | `sm-6` | Estados Unidos | Estados Unidos, Japón, Australia, Corea del Sur, Alemania, Países Bajos | 6,65 × 1,12 × 1,12 |
| DF-17 (misil con planeador hipersónico) | `df-17` | China | China | 11,18 × 1,6 × 0,98 |
| DF-5C (misil intercontinental pesado) | `df-5c` | China | China | 33,2 × 4 × 4 |
| YJ-21 (misil antibuque hipersónico) | `yj-21` | China | China | 9,14 × 1,12 × 1,12 |
| KN-23 (misil balístico) | `kn-23` | Corea del Norte | Corea del Norte, Rusia | 7,62 × 1,29 × 1,29 |
| Interceptor Tamir (Cúpula de Hierro) | `tamir` | Israel | Israel, Estados Unidos | 3 × 0,16 × 0,16 |

## Defensa antiaérea

<p align="center"><img src="img/arsenal-aereo-detalle-defensa.jpg" alt="Defensa antiaérea" width="49%"> <img src="img/cupula-de-hierro.jpg" alt="Defensa antiaérea" width="49%"></p>

Lanzadores y radares de defensa antiaérea y antimisil. 32 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| S-400 Triumf (lanzador 5P85SM2) | `s-400` | Rusia | Rusia, China, India, Turquía, Bielorrusia | 13,2 × 3,6 × 9,4 |
| S-300PS / PMU (lanzador 5P85S) | `s-300` | Rusia | Ucrania, Rusia, Bielorrusia, Irán, Grecia, Bulgaria, Eslovaquia, Armenia, Azerbaiyán, Kazajistán, China, Vietnam, Argelia, Egipto, Venezuela, Siria | 12,7 × 3,6 × 8,9 |
| Radar 92N6E (S-400) | `radar-92n6` | Rusia | Rusia, China, India, Turquía, Bielorrusia | 13 × 3,6 × 6,7 |
| HQ-9 (lanzador) | `hq-9` | China | China, Pakistán, Turkmenistán, Uzbekistán | 13,4 × 3,6 × 8,9 |
| Patriot PAC-3 (lanzador M903) | `patriot` | Estados Unidos | Estados Unidos, Alemania, Japón, Arabia Saudí, Polonia, Israel, Corea del Sur, Taiwán, Ucrania, España, Países Bajos, Grecia, Rumanía, Suecia, Suiza, Emiratos Árabes Unidos, Catar, Kuwait, Baréin | 17,9 × 2,9 × 5,2 |
| Radar Patriot AN/MPQ-65 | `radar-patriot` | Estados Unidos | Estados Unidos, Alemania, Japón, Arabia Saudí, Polonia, Israel, Corea del Sur, Taiwán, Ucrania, España, Países Bajos, Grecia, Rumanía, Suecia, Suiza, Emiratos Árabes Unidos, Catar, Kuwait, Baréin | 16,3 × 2,9 × 5,6 |
| THAAD (lanzador) | `thaad` | Estados Unidos | Estados Unidos, Arabia Saudí, Emiratos Árabes Unidos, Corea del Sur | 12,4 × 2,9 × 7,2 |
| Arrow 3 (lanzador) | `arrow-3` | Israel | Israel, Alemania | 17,6 × 3,1 × 8,9 |
| Gepard 1A2 (antiaéreo autopropulsado) | `gepard-1a2` | Alemania | Brasil, Ucrania, Rumanía, Catar, Jordania | 7,68 × 3,71 × 3,29 |
| Oerlikon Skyshield 35 mm (cañón antiaéreo) | `skyshield` | Suiza | Indonesia, Pakistán, Suiza | 5,8 × 3,31 × 2,69 |
| Pantsir-S1 (cañones y misiles antiaéreos) | `pantsir-s1` | Rusia | Rusia, Emiratos Árabes Unidos, Siria, Argelia, Irak, Serbia | 10,75 × 3,8 × 5,27 |
| Tor-M2 (defensa antiaérea de corto alcance) | `tor-m2` | Rusia | Rusia, Bielorrusia, Egipto, Irán, China | 7,76 × 3,52 × 5,52 |
| Buk-M2 (lanzador TELAR 9A317) | `buk-m2` | Rusia | Rusia, Bielorrusia, Ucrania, Egipto, Siria, Vietnam, Azerbaiyán | 8,96 × 3,26 × 5,24 |
| S-300VM Antey-2500 (lanzador 9A83M) | `s-300vm` | Rusia | Rusia, Egipto, Venezuela, Bielorrusia | 11,84 × 3,4 × 10,75 |
| Pongae-5 / KN-06 (lanzador) | `pongae-5` | Corea del Norte | Corea del Norte | 10,29 × 3,44 × 8,74 |
| Siper Blok 1 (lanzador) | `siper` | Turquía | Turquía | 12,58 × 3,48 × 8,81 |
| NASAMS (lanzador) | `nasams` | Noruega | Noruega, Estados Unidos, Finlandia, España, Países Bajos, Lituania, Indonesia, Australia, Ucrania, Catar, Taiwán, Hungría, Omán, Egipto | 8,99 × 3,48 × 5,28 |
| IRIS-T SLM (lanzador) | `iris-t-slm` | Alemania | Alemania, Ucrania, Egipto, Eslovenia, Estonia, Letonia, Suiza, Austria, Bulgaria | 11,04 × 3,48 × 5,37 |
| SAMP/T Mamba (lanzador) | `samp-t` | Francia | Francia, Italia, Ucrania, Singapur, Dinamarca | 12,22 × 3,48 × 7,59 |
| Honda de David (lanzador) | `davids-sling` | Israel | Israel, Finlandia | 10,84 × 3,48 × 6,16 |
| Bavar-373 (lanzador) | `bavar-373` | Irán | Irán | 13,02 × 3,54 × 9,21 |
| Khordad-15 (lanzador) | `khordad-15` | Irán | Irán | 10,45 × 3,48 × 6,69 |
| KM-SAM Cheongung (lanzador) | `km-sam` | Corea del Sur | Corea del Sur, Emiratos Árabes Unidos, Arabia Saudí, Irak | 11,54 × 3,48 × 6,69 |
| Sky Bow III / Tien Kung III (lanzador) | `sky-bow-3` | Taiwán | Taiwán | 10,85 × 3,48 × 6,35 |
| Akash (lanzador) | `akash` | India | India, Armenia | 7,38 × 3,41 × 4,58 |
| HQ-22 (lanzador) | `hq-22` | China | China, Serbia | 13,8 × 3,94 × 8,62 |
| Sky Sabre / Land Ceptor (lanzador de CAMM) | `sky-sabre` | Reino Unido | Reino Unido | 10,2 × 2,55 × 4,6 |
| Poprad con misiles Piorun (defensa antiaérea)<br><sub>Piorun es el misil (también portátil); la pieza es el vehículo Poprad con cuatro Piorun.</sub> | `poprad` | Polonia | Polonia | 6,9 × 2,5 × 3,5 |
| RBS 70 / RBS 70 NG (puesto de tiro antiaéreo) | `rbs-70` | Suecia | Suecia, Brasil, Canadá, Australia, Chequia, Finlandia, Letonia, Lituania, Noruega, Pakistán, Singapur, Tailandia, IRL, Ucrania, Indonesia, Emiratos Árabes Unidos | 1,83 × 1,5 × 1,6 |
| Starstreak LML (lanzador antiaéreo ligero) | `starstreak` | Reino Unido | Indonesia, Reino Unido, Tailandia, Sudáfrica, Ucrania | 1,7 × 1,6 × 1,7 |
| Cúpula de Hierro (lanzador) | `cupula-lanzador` | Israel | Israel, Estados Unidos | 9,5 × 8,1 × 1,3 |
| Cúpula de Hierro (radar EL/M-2084) | `cupula-radar` | Israel | Israel, Estados Unidos | 8,8 × 7,6 × 5,9 |

## Ejércitos de época: Antigüedad

<p align="center"><img src="img/ejercitos-tierra.jpg" alt="Ejércitos de época: Antigüedad" width="49%"> <img src="img/ejercitos-mar.jpg" alt="Ejércitos de época: Antigüedad" width="49%"></p>

Formaciones, carros, elefantes, máquinas y barcos de la Antigüedad; se tiñen con el color del bando. Las formaciones son fragmentos representativos (la nota dice cuántos hombres). 9 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Falange hoplita (Grecia antigua)<br><sub>Fragmento de 10 × 8 hombres (8 de fondo: Tucídides 5.68), a ≈ 0,9 m por hombre en orden cerrado (Asclepiódoto 4); aspis de 0,9 m, dory de 2,1–2,7 m. Una falange real tenía cientos de hombres de frente.</sub> | `falange-hoplita` | Grecia | — | 8,4 × 9,6 × 2,8 |
| Legión romana (cohorte)<br><sub>Cohorte de 480 hombres: 6 centurias de 80 (Pseudo-Higino, Vegecio); cada centuria a 1 figura ≈ 7 hombres, con su centurión y su signum. Separación por hombre ≈ 1,8 m (Polibio 18.30; discutida: incierta ±30 %).</sub> | `cohorte-romana` | Italia | — | 22 × 31 × 3,3 |
| Caballería antigua (turma, 30 jinetes)<br><sub>Turma de 30 jinetes en 3 filas de 10 (Polibio 6.25); caballos de ≈ 1,45–1,5 m a la cruz (talla de la época, menor que hoy).</sub> | `caballeria-antigua` | Italia | — | 9 × 14 × 3,3 |
| Arqueros (Antigüedad)<br><sub>Fragmento de 8 × 4 en orden abierto (≈ 1,3 m por hombre); arco compuesto de ≈ 1,2 m.</sub> | `arqueros-antiguos` | Grecia | — | 5,6 × 10 × 1,9 |
| Carro de guerra (Egipto, Imperio Nuevo)<br><sub>Carros de Tutankamón (Museo Egipcio de El Cairo): ruedas de 6 radios de ≈ 0,9 m, eje de ≈ 2,3 m; auriga y arquero. Largo con los caballos ≈ 4,4 m (incierto ±10 %).</sub> | `carro-de-guerra` | Egipto | — | 4,4 × 2,4 × 2,1 |
| Elefante de guerra (con torre)<br><sub>Elefante asiático macho: 2,5–3 m a la cruz (Shoshani y Tassy, 1996); torre de madera con dos tiradores (seléucidas, Pirro). Los de Aníbal eran africanos de bosque, más pequeños (≈ 2,4 m): incierto.</sub> | `elefante-de-guerra` | India | — | 6 × 2 × 4,6 |
| Balista romana (torsión)<br><sub>Proporciones de Vitruvio (10.10) y reconstrucciones de D. Baatz y A. Wilkins; tamaño de una balista de campaña (incierto ±20 %).</sub> | `balista-romana` | Italia | — | 2,3 × 2,2 × 1,9 |
| Trirreme (Atenas, s. V a. C.)<br><sub>Reconstrucción Olympias (1987; Coates, Platis y Shaw): 36,9 × 5,45 m, 170 remeros en 3 órdenes, espolón de bronce. Mástil de ≈ 11 m estimado (los trirremes lo arriaban para combatir).</sub> | `trirreme` | Grecia | — | 36,9 × 5,45 × 12,2 |
| Carro falcado persa (Gaugamela, 331 a. C.)<br><sub>Hoces de ≈ 0,9 m en los ejes y bajo la caja (Jenofonte, Anábasis 1.8.10), un auriga acorazado y cuatro caballos (Ciropedia 6.1.29–30 y 6.1.51), punta de lanza y cuchillas en el yugo en Gaugamela (Diodoro 17.53). Darío llevó ≈ 200 (Arriano 3.8.6). Ruedas de ≈ 1 m (Persépolis; incierto ±15 %).</sub> | `carro-falcado` | Irán | — | 5,1 × 4,2 × 2,1 |

## Ejércitos de época: Edad Media

<p align="center"><img src="img/ejercitos-bandos.jpg" alt="Ejércitos de época: Edad Media" width="100%"></p>

Caballeros, piqueros, arqueros largos, trabuquete, castillo, drakkar y coca; color del bando. 8 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Caballeros (carga de lanzas, s. XIII)<br><sub>Fragmento de 6 × 2 jinetes con lanza calada, gran yelmo y gualdrapa; caballos de guerra de ≈ 1,5 m a la cruz (estudios osteológicos de A. Ameen y otros, 2021).</sub> | `caballeros` | Francia | — | 7,2 × 8,4 × 4,6 |
| Infantería con picas (cuadro suizo o schiltron)<br><sub>Fragmento de 10 × 6; picas de 4,5–5,5 m (Hall, «Weapons and Warfare in Renaissance Europe»), 4 filas caladas.</sub> | `piqueros` | Suiza | — | 9,8 × 9,6 × 5,4 |
| Arqueros largos ingleses<br><sub>Arcos de 1,87–2,11 m (los del Mary Rose, 1545); estacas de 6 pies (Gesta Henrici Quinti). Fragmento de 10 × 3.</sub> | `arqueros-largos` | Reino Unido | — | 5,2 × 13,5 × 2,2 |
| Trabuquete de contrapeso<br><sub>Reconstrucción del castillo de Warwick (2005): 18 m con el brazo alzado; brazo de 15 m en relación ≈ 1:4,5 (P. Chevedden). Proporciones del bastidor estimadas (±15 %).</sub> | `trabuquete` | Francia | — | 11,5 × 3,6 × 18 |
| Castillo (lienzo de muralla con torres)<br><sub>Genérico (s. XII–XIII): lienzos de 11 m y torres de 17 m como en Caernarfon o Carcasona; no reproduce un castillo concreto.</sub> | `castillo-muralla` | Francia | — | 8 × 59 × 21 |
| Drakkar vikingo (Skuldelev 2)<br><sub>Skuldelev 2 (Museo de Barcos Vikingos de Roskilde): ≈ 30 × 3,8 m, 60 remos. La cabeza de dragón y la vela a franjas son reconstrucciones (inciertas).</sub> | `drakkar` | Dinamarca | — | 30 × 3,8 × 13,2 |
| Coca hanseática (coca de Bremen)<br><sub>Coca de Bremen de 1380 (Deutsches Schiffahrtsmuseum): 23,27 × 7,62 m, puntal 4,26 m. Mástil ≈ 25 m (réplica Ubena von Bremen; incierto ±10 %).</sub> | `coca` | Alemania | — | 23,3 × 7,6 × 27 |
| Muro de escudos anglosajón (Hastings, 1066)<br><sub>Fragmento de 12 × 4 a ≈ 0,6 m por hombre (escudos de 0,8–0,9 m solapados; separación incierta ±20 %): huscarles con cota de malla, casco de nasal, escudo redondo o de cometa y hacha danesa en la primera fila, el fyrd con lanza detrás (Tapiz de Bayeux, escenas 51–52). El dragón de Wessex, como en el Tapiz.</sub> | `muro-de-escudos` | Reino Unido | — | 5,6 × 8 × 3,4 |

## Ferrocarriles históricos 1804–1846

<p align="center"><img src="img/ferrocarriles-piezas.jpg" alt="Ferrocarriles históricos 1804–1846" width="100%"></p>

Locomotoras, vagones, vías, puentes, viaductos, trincheras y estaciones de 1804–1846, cada una con su periodo y su referencia de museo o Commons. 21 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Locomotora de Penydarren (Trevithick, 1804) | `loco-penydarren-1804` | Reino Unido | Reino Unido | 4,8 × 2,3 × 3,9 |
| Puffing Billy (Hedley, 1813) | `loco-puffing-billy-1813` | Reino Unido | Reino Unido | 4,9 × 1,9 × 4,3 |
| Locomotion No. 1 (1825) | `loco-locomotion-1825` | Reino Unido | Reino Unido | 4 × 1,85 × 4 |
| Rocket (Stephenson, 1829) | `loco-rocket-1829` | Reino Unido | Reino Unido | 6,6 × 1,9 × 4,6 |
| Planet (Stephenson, 1830) | `loco-planet-1830` | Reino Unido | Reino Unido | 4,4 × 1,9 × 3,7 |
| John Bull (1831) | `loco-john-bull-1831` | Estados Unidos | Estados Unidos | 8,7 × 2 × 3,8 |
| DeWitt Clinton (1831) | `loco-dewitt-clinton-1831` | Estados Unidos | Estados Unidos | 6,4 × 2 × 4,5 |
| Locomotora «Best Friend» de Charleston (1830) | `loco-best-friend-1830` | Estados Unidos | Estados Unidos | 4,5 × 1,8 × 4,1 |
| Adler (Núremberg–Fürth, 1835) | `loco-adler-1835` | Alemania | Alemania | 7,62 × 1,9 × 3,9 |
| Vagón de carbón «chaldron» (S&DR, 1825) | `vagon-chaldron-1825` | Reino Unido | Reino Unido | 2,7 × 1,45 × 2,2 |
| Coche diligencia del Mohawk & Hudson (1831) | `coche-diligencia-mohawk-1831` | Estados Unidos | Estados Unidos | 3 × 1,6 × 2,2 |
| Vía de placas de fundición (tranvía, 1804) | `via-placas-1804` | Reino Unido | Reino Unido | 6 × 3,2 × 0,5 |
| Vía de 1825–1835: carril de vientre de pez sobre bloques de piedra | `via-vientre-pez-1825` | Reino Unido | Reino Unido | 6 × 3,2 × 0,5 |
| Vía de 1838–1860: carril de doble cabeza en cojinetes sobre traviesas de madera | `via-doble-cabeza-1840` | Reino Unido | Reino Unido | 6 × 3,2 × 0,5 |
| Puente del Skerne (1825) | `puente-skerne-1825` | Reino Unido | Reino Unido | 24 × 7,5 × 9,2 |
| Viaducto de Sankey (1830) | `viaducto-sankey-1830` | Reino Unido | Reino Unido | 181 × 8,5 × 22,5 |
| Trinchera de Olive Mount (1830) | `trinchera-olive-mount-1830` | Reino Unido | Reino Unido | 60 × 24 × 21 |
| Estación de Liverpool Road (Mánchester, 1830) | `estacion-liverpool-road-1830` | Reino Unido | Reino Unido | 50 × 22 × 14 |
| Viaducto Thomas (B&O, 1835) | `viaducto-thomas-1835` | Estados Unidos | Estados Unidos | 186,5 × 9 × 19,5 |
| Lion (LMR nº 57, 1838) | `loco-lion-1838` | Reino Unido | Reino Unido | 8,7 × 2,1 × 3,5 |
| Furness nº 3 «Old Coppernob» (Bury, 1846) | `loco-coppernob-1846` | Reino Unido | Reino Unido | 9 × 2,1 × 3,7 |

## Ferrocarriles históricos 1846–1900

<p align="center"><img src="img/ferrocarriles-piezas.jpg" alt="Ferrocarriles históricos 1846–1900" width="49%"> <img src="img/ferrocarriles-piezas-1851-2026.jpg" alt="Ferrocarriles históricos 1846–1900" width="49%"></p>

Locomotoras e infraestructura de 1846–1900 (viaducto del Göltzschtal, 1851; Jupiter de Promontory, 1868; Stirling Single, 1870), con periodo y referencia. 8 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Viaducto del Göltzschtal (1851) | `viaducto-goltzschtal-1851` | Alemania | Alemania | 574 × 10 × 80 |
| Jupiter (Central Pacific nº 60, 1868) | `loco-jupiter-1868` | Estados Unidos | Estados Unidos | 16,25 × 2,3 × 4,9 |
| GNR nº 1 «Stirling Single» (1870) | `loco-stirling-single-1870` | Reino Unido | Reino Unido | 15,9 × 2,4 × 4,1 |
| Crampton nº 80 «Le Continent» (1852) | `loco-crampton-1852` | Francia | Francia | 12,5 × 2,6 × 4,2 |
| The General (Western & Atlantic, 1855) | `loco-general-1855` | Estados Unidos | Estados Unidos | 14,5 × 2,7 × 4,7 |
| Little Wonder (doble Fairlie, 1869) | `loco-little-wonder-1869` | Reino Unido | Reino Unido | 6,5 × 1,9 × 2,8 |
| Locomotora Shay de engranajes (Lima, desde 1880) | `loco-shay-1880` | Estados Unidos | Estados Unidos | 9,5 × 2,6 × 4 |
| LNWR nº 790 «Hardwicke» (1892) | `loco-hardwicke-1892` | Reino Unido | Reino Unido | 13,41 × 2,4 × 4,2 |

## Ferrocarriles 1900–2026

<p align="center"><img src="img/ferrocarriles-piezas-1851-2026.jpg" alt="Ferrocarriles 1900–2026" width="49%"> <img src="img/ferrocarriles-piezas-1851-2026-detalle.jpg" alt="Ferrocarriles 1900–2026" width="49%"></p>

Vapor tardío (Mallard), eléctrica (GG1), diésel (EMD F7) y alta velocidad (Shinkansen serie 0, TGV Sud-Est, CR400AF Fuxing), cada una junto a su foto de referencia de Commons, con periodo y fuente. 6 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| PRR GG1 (eléctrica, 1934) | `loco-gg1-1934` | Estados Unidos | Estados Unidos | 24,23 × 3,2 × 5,6 |
| LNER A4 nº 4468 «Mallard» (1938) | `loco-mallard-1938` | Reino Unido | Reino Unido | 21,7 × 2,8 × 4,1 |
| EMD F7 A (diésel, 1949) | `loco-emd-f7-1949` | Estados Unidos | Estados Unidos | 15,6 × 3,25 × 4,7 |
| Shinkansen serie 0 (1964) | `tren-shinkansen-serie-0-1964` | Japón | Japón | 50,6 × 3,38 × 4 |
| TGV Sud-Est (1981) | `tren-tgv-sud-est-1981` | Francia | Francia | 41,15 × 2,81 × 5,4 |
| CR400AF «Fuxing» (2017) | `tren-fuxing-cr400af-2017` | China | China | 52,75 × 3,36 × 5,5 |

## Ejércitos de época: Edad Moderna

<p align="center"><img src="img/ejercitos-flechas.jpg" alt="Ejércitos de época: Edad Moderna" width="100%"></p>

Tercios, mosqueteros, cañón Gribeauval, galeón, navío de línea e infantería napoleónica; color del bando. 8 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Tercio (picas y mangas de arcabuceros)<br><sub>Fragmento: cuadro de picas de 8 × 8 con dos mangas de 4 × 5 arcabuceros y la cruz de Borgoña. Un tercio tenía ≈ 1.500–3.000 hombres (Ordenanza de Génova, 1536); picas de ≈ 5 m.</sub> | `tercio` | España | — | 9 × 19,5 × 6,2 |
| Mosqueteros en línea (s. XVII–XVIII)<br><sub>Tres filas (la primera rodilla en tierra), 0,85 m por hombre; mosquete de ≈ 1,5 m. Fragmento de 12 × 3.</sub> | `mosqueteros` | Francia | — | 3,6 × 10,4 × 2 |
| Cañón de campaña de 12 libras (Gribeauval)<br><sub>Sistema Gribeauval (1765): tubo de 12 libras de 2,29 m y ruedas de ≈ 1,45 m; largo con la flecha ≈ 4,2 m (±10 %).</sub> | `canon-de-campana` | Francia | — | 4,2 × 1,9 × 1,75 |
| Galeón español (s. XVI)<br><sub>Tipo de la réplica Galeón Andalucía (Fundación Nao Victoria, 2010): eslora 49 m, manga 10 m. Altura de arboladura estimada (35–42 m: incierta).</sub> | `galeon` | España | — | 49 × 10 × 42 |
| Navío de línea (HMS Victory)<br><sub>HMS Victory (National Museum of the Royal Navy): 69,34 m de eslora total, manga 15,8 m, palo mayor 62,5 m; 104 cañones en tres puentes con la librea de Nelson. Vale para el Santísima Trinidad hasta tener pieza propia.</sub> | `navio-de-linea` | Reino Unido | — | 69,3 × 15,8 × 64 |
| Infantería napoleónica (columna de ataque)<br><sub>Columna de división de un batallón de ≈ 840 hombres (Reglamento de 1791) a 1 figura ≈ 6 hombres, con chacó y fusil Charleville (1,52 m) y el águila con la bandera modelo 1804.</sub> | `infanteria-napoleonica` | Francia | — | 6,5 × 8,6 × 3,2 |
| Coraceros franceses (1815)<br><sub>Fragmento de un escuadrón a dos filas, 8 × 2 rodilla con rodilla (≈ 1 m por jinete; Ordenanza de 1804): casco de acero con cimera de latón y crin, coraza, casaca azul y espada recta An XIII (hoja de 0,97 m); caballos de 1,55–1,60 m.</sub> | `coraceros` | Francia | — | 6,6 × 8,6 × 4,1 |
| Infantería de línea británica (1815, dos filas)<br><sub>Fragmento de 16 × 2 a 0,56 m por hombre (22 pulgadas: Dundas, 1792); Wellington formaba a dos filas. Chacó «Belgic» de 1812, casaca roja, pantalón gris y mosquete Brown Bess India Pattern (1,40 m) con bayoneta; la bandera del Rey.</sub> | `infanteria-de-linea` | Reino Unido | — | 3,6 × 9,5 × 3 |

## Estandartes de época

<p align="center"><img src="img/ejercitos-estandartes.jpg" alt="Estandartes de época" width="100%"></p>

SPQR, cuervo vikingo, pendón medieval, cruz de Borgoña y águila napoleónica, como fichas sobre el mapa. 5 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Estandarte SPQR (vexillum y águila)<br><sub>Vexillum de paño rojo con SPQR bajo el águila (aquila); ≈ 3 m de alto (relieves de la Columna Trajana).</sub> | `estandarte-spqr` | Italia | — | 0,9 × 0,9 × 3,3 |
| Águila napoleónica con bandera (1804)<br><sub>Águila de bronce dorado de Thomire sobre bandera modelo 1804 (rombo blanco con «Empereur Napoléon»).</sub> | `aguila-napoleonica` | Francia | — | 0,9 × 0,9 × 3 |
| Estandarte del cuervo (vikingo)<br><sub>Hrafnsmerki: descrito en la Crónica Anglosajona (878) y en sagas; ningún original conservado (aspecto incierto).</sub> | `estandarte-cuervo` | Dinamarca | — | 0,9 × 0,9 × 3,4 |
| Pendón medieval (cruz)<br><sub>Pendón de paño con cruz (genérico: el color, el del bando).</sub> | `pendon-medieval` | Francia | — | 0,9 × 0,9 × 3,8 |
| Bandera de la cruz de Borgoña (tercios)<br><sub>Aspa roja de troncos nudosos sobre blanco, enseña de los ejércitos de la Monarquía Hispánica (s. XVI–XVIII).</sub> | `bandera-borgona` | España | — | 0,9 × 0,9 × 3,8 |

## Genéricas (color del bando)

<p align="center"><img src="img/catalogo-3d.jpg" alt="Genéricas (color del bando)" width="100%"></p>

Piezas de siempre, pintadas con el color del bando; ceden ante una pieza de país con el mismo nombre. 12 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Portaaviones (clase Nimitz) | `portaaviones` | Estados Unidos | Estados Unidos | 333 × 77 × 60 |
| Destructor (clase Arleigh Burke) | `destructor` | Estados Unidos | Estados Unidos, Japón, Corea del Sur, España, Australia | 155 × 20 × 45 |
| Buque de guerra genérico (destructor) | `barco` | — | — | 155 × 20 × 45 |
| Submarino (clase Virginia) | `submarino` | Estados Unidos | Estados Unidos | 115 × 10 × 10 |
| Carro de combate (tipo M1A2 Abrams) | `tanque` | Estados Unidos | Estados Unidos, Polonia, Australia, Arabia Saudí, Egipto, Irak, Kuwait, Marruecos, Ucrania, Taiwán | 9,8 × 3,7 × 2,4 |
| Carro de combate (Abrams sin kit urbano) | `tanque-sep` | Estados Unidos | Estados Unidos | 9,8 × 3,7 × 2,4 |
| Caza furtivo (tipo F-35)<br><sub>Caza genérico (proporciones de un F-35A) para cuando no importa el modelo; el F-35 con pintura por país es la pieza f-35.</sub> | `avion` | Estados Unidos | Estados Unidos, Israel, Reino Unido, Italia, Países Bajos, Noruega, Dinamarca, Australia, Japón, Corea del Sur, Polonia, Bélgica, Finlandia, Suiza, Alemania, Singapur, Chequia | 15,7 × 10,7 × 4,4 |
| Helicóptero de ataque (tipo AH-64 Apache) | `helicoptero` | Estados Unidos | Estados Unidos, Israel, Reino Unido, Países Bajos, Japón, Corea del Sur, Taiwán, Egipto, Arabia Saudí, Emiratos Árabes Unidos, Catar, India, Grecia, Indonesia, Polonia, Kuwait, Marruecos | 17,7 × 14,6 × 4,6 |
| Dron MQ-9 Reaper | `dron-ala` | Estados Unidos | Estados Unidos, Reino Unido, Francia, Italia, España, Países Bajos, Polonia, India, Taiwán, Marruecos | 11 × 20 × 3,8 |
| Dron kamikaze Shahed-136 (Geran-2) | `shahed` | Irán | Irán, Rusia, Yemen | 3,5 × 2,5 × 0,6 |
| Misil de crucero genérico (tipo Tomahawk) | `misil` | — | — | 5,6 × 2,7 × 0,6 |
| Cuadricóptero (dron pequeño) | `dron` | — | — | 0,9 × 0,9 × 0,3 |

## Barcos mercantes

<p align="center"><img src="img/3d-detalle-petrolero.jpg" alt="Barcos mercantes" width="100%"></p>

Petroleros, portacontenedores y graneleros del tráfico marítimo. 3 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Petrolero VLCC | `petrolero` | — | — | 330 × 60 × 30 |
| Portacontenedores | `portacontenedores` | — | — | 366 × 51 × 40 |
| Granelero (Panamax) | `granelero` | — | — | 228 × 32 × 30 |

## Energía e infraestructura

<p align="center"><img src="img/civil-energia.jpg" alt="Energía e infraestructura" width="100%"></p>

Centrales, renovables, petróleo y gas, redes y puentes. 16 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Presa hidroeléctrica | `represa` | — | — | 800 × 600 × 249,2 |
| Central nuclear | `central-nuclear` | — | — | 425 × 365 × 270,5 |
| Central térmica de carbón | `central-termica` | — | — | 445 × 365 × 266,6 |
| Aerogenerador | `aerogenerador` | — | — | 130,2 × 40,1 × 194,8 |
| Aerogenerador marino | `aerogenerador-marino` | — | — | 191 × 33,7 × 271,7 |
| Parque eólico marino | `parque-eolico-marino` | — | — | 788,9 × 284,5 × 206,8 |
| Planta solar fotovoltaica | `planta-solar` | — | — | 405 × 305 × 13,5 |
| Refinería | `refineria` | — | — | 477,6 × 385 × 116,3 |
| Plataforma petrolera | `plataforma-petrolera` | — | — | 126,9 × 101,2 × 105,1 |
| Terminal de GNL | `terminal-gnl` | — | — | 470 × 432 × 60,6 |
| Metanero (GNL) | `metanero` | — | — | 288 × 49 × 52,4 |
| Esferas de gas | `tanques-esfericos` | — | — | 145 × 105 × 21 |
| Oleoducto | `oleoducto` | — | — | 160 × 14 × 5,6 |
| Gasoducto (compresión) | `gasoducto` | — | — | 160,2 × 155 × 39,5 |
| Línea de alta tensión | `torre-alta-tension` | — | — | 260,1 × 34 × 53,4 |
| Puente atirantado | `puente-atirantado` | — | — | 1020 × 56 × 196,9 |

## Transporte

<p align="center"><img src="img/civil-transporte.jpg" alt="Transporte" width="100%"></p>

Carretera, ferrocarril, aviación y puertos. 14 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Camión de carga (53 pies) | `camion-carga` | — | — | 22,2 × 2,6 × 4,1 |
| Camión cisterna | `camion-cisterna` | — | — | 19,6 × 2,55 × 3,9 |
| Tren de mercancías | `tren-mercancias` | — | — | 103 × 3,1 × 4,7 |
| Tren de alta velocidad | `tren-alta-velocidad` | — | — | 80,5 × 3,38 × 3,6 |
| Avión de pasajeros | `avion-pasajeros` | — | — | 73,9 × 64,8 × 18,5 |
| Avión de pasajeros (en tierra) | `avion-pasajeros-tierra` | — | — | 73,9 × 64,8 × 18,5 |
| Avión de carga | `avion-carga` | — | — | 76,3 × 68,4 × 19,4 |
| Grúa pórtico (STS) | `grua-portico` | — | — | 121 × 30 × 82 |
| Terminal de contenedores | `terminal-contenedores` | — | — | 300 × 140 × 86 |
| Metanero GNL (Moss) | `metanero-moss` | — | — | 288 × 49 × 50 |
| Crucero | `crucero` | — | — | 330 × 42 × 65 |
| Coche eléctrico | `coche-electrico` | — | — | 4,69 × 1,85 × 1,44 |
| Pickup eléctrico | `pickup-electrico` | — | — | 5,68 × 2,03 × 1,79 |
| Autobús eléctrico | `autobus` | — | — | 12 × 2,55 × 3,3 |

## Ciudad, tecnología y espacio

<p align="center"><img src="img/civil-ciudad.jpg" alt="Ciudad, tecnología y espacio" width="100%"></p>

Ciudad, industria tecnológica, satélites, campo y minería. 19 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Skyline urbano | `skyline` | — | — | 303,8 × 220 × 623,1 |
| Edificio residencial | `edificio-residencial` | — | — | 80 × 36 × 53,1 |
| Hospital | `hospital` | — | — | 230 × 170 × 62,8 |
| Centro de datos | `centro-datos` | — | — | 400 × 250 × 36,3 |
| Fábrica de chips | `fabrica-chips` | — | — | 420 × 301 × 53,2 |
| Gigafábrica | `gigafabrica` | — | — | 1160 × 520 × 36,3 |
| Campus tecnológico | `campus-tecnologico` | — | — | 752,3 × 660 × 21,3 |
| Satélite de internet | `satelite-internet` | — | — | 13,1 × 2,8 × 0,4 |
| Satélite GPS | `satelite-gps` | — | — | 19,2 × 4,3 × 3,3 |
| Constelación de satélites | `constelacion` | — | — | 73,8 × 40,1 × 3,4 |
| Estación terrena | `estacion-terrena` | — | — | 70 × 50 × 17,1 |
| Cohete reutilizable | `cohete` | — | — | 34 × 34 × 76,7 |
| Primera etapa aterrizada | `cohete-aterrizado` | — | — | 48 × 48 × 51,8 |
| Silos de grano | `silos` | — | — | 110 × 80 × 50,5 |
| Tractor | `tractor` | — | — | 6,2 × 3,1 × 3,7 |
| Cosechadora | `cosechadora` | — | — | 11,4 × 10,7 × 4,5 |
| Mina a cielo abierto | `mina` | — | — | 2137,7 × 1580,5 × 279 |
| Camión minero | `camion-minero` | — | — | 15,5 × 10 × 7,8 |
| Aeropuerto | `aeropuerto` | — | — | 420 × 290 × 93,5 |

## Objetos técnicos

<p align="center"></p>

Vasija de un PWR Westinghouse de 4 lazos, tarjeta GeForce RTX 2080 y robot humanoide Optimus, con su fuente y su foto de referencia (pestaña Objetos). 3 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Vasija de presión de un PWR (Westinghouse, 4 lazos) | `vasija-pwr` | Estados Unidos | — | 6,66 × 6,66 × 13,36 |
| Tarjeta gráfica GeForce RTX 2080 (GPU TU104) | `gpu-rtx-2080` | Estados Unidos | — | 0,27 × 0,12 × 0,04 |
| Robot humanoide Tesla Optimus (Gen 2) | `optimus-gen2` | Estados Unidos | — | 0,6 × 0,3 × 1,73 |

## Estaciones espaciales

<p align="center"></p>

Estación Espacial Internacional con el modelo oficial de NASA (IGOAL), medida contra NASA ±2 %, con licencia y puertos de acoplamiento (docs/ESTACIONES.md). 1 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Estación Espacial Internacional (ISS) | `iss` | — | — | 109 × 73 × 30,5 |

## Espacio

<p align="center"><img src="img/starship-mision-despegue.jpg" alt="Espacio" width="49%"> <img src="img/starship-mision-captura.jpg" alt="Espacio" width="49%"></p>

Starship y Super Heavy con su torre de lanzamiento. 4 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Super Heavy (primera etapa) | `super-heavy` | Estados Unidos | Estados Unidos | 9 × 9 × 72,3 |
| Starship (nave) | `starship` | Estados Unidos | Estados Unidos | 9 × 9 × 52,1 |
| Starship + Super Heavy | `starship-completo` | Estados Unidos | Estados Unidos | 9 × 9 × 124,4 |
| Torre de lanzamiento (Mechazilla) | `torre-lanzamiento` | Estados Unidos | Estados Unidos | 90 × 65,4 × 146 |

## Espacio: cohetes y plataformas

<p align="center"></p>

Cohetes a escala real con fuente (alto y diámetro ±2 %), plataforma y torre de servicio genéricas; ver docs/INFRAESTRUCTURA-ESPACIAL.md. 25 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Falcon 9 Block 5 (cohete) | `cohete-falcon-9` | Estados Unidos | Estados Unidos | 5,2 × 5,2 × 70 |
| Falcon Heavy (cohete) | `cohete-falcon-heavy` | Estados Unidos | Estados Unidos | 12,2 × 5,2 × 70 |
| Vulcan Centaur (cohete) | `cohete-vulcan` | Estados Unidos | Estados Unidos | 8,7 × 5,42 × 61,6 |
| New Glenn (cohete) | `cohete-new-glenn` | Estados Unidos | Estados Unidos | 7,03 × 7,03 × 98 |
| SLS Block 1 (Sistema de Lanzamiento Espacial) | `cohete-sls` | Estados Unidos | Estados Unidos | 16,91 × 8,43 × 98 |
| Electron (cohete) | `cohete-electron` | Estados Unidos | Estados Unidos | 1,2 × 1,2 × 18 |
| Firefly Alpha (cohete) | `cohete-firefly-alpha` | Estados Unidos | Estados Unidos | 2 × 2 × 29,48 |
| Larga Marcha 5 (cohete) | `cohete-cz-5` | China | China | 9,36 × 9,36 × 57 |
| Larga Marcha 8 / 8A (cohete) | `cohete-cz-8` | China | China | 8,05 × 4,2 × 50,34 |
| Zhuque-2E (cohete) | `cohete-zhuque-2e` | China | China | 3,36 × 3,36 × 49,5 |
| Zhuque-3 (cohete) | `cohete-zhuque-3` | China | China | 5,2 × 5,2 × 76,6 |
| Soyuz-2 (2.1a / 2.1b) | `cohete-soyuz-2` | Rusia | Rusia | 6,57 × 6,57 × 46,3 |
| Protón-M (cohete) | `cohete-proton-m` | Rusia | Rusia | 7,4 × 6,62 × 53 |
| Nuri (KSLV-II) | `cohete-nuri` | Corea del Sur | Corea del Sur | 3,51 × 3,51 × 47,2 |
| Ariane 6 (62 / 64) | `cohete-ariane-6` | Francia | Francia | 12,2 × 5,42 × 63 |
| Vega-C (cohete) | `cohete-vega-c` | Francia | Francia | 3,41 × 3,41 × 34,8 |
| Spectrum (cohete) | `cohete-spectrum` | Francia | Francia | 2,01 × 2,01 × 28 |
| PSLV (cohete) | `cohete-pslv` | India | India | 4,9 × 4,38 × 44 |
| LVM3 (GSLV Mk III) | `cohete-lvm3` | India | India | 10,9 × 5 × 43,5 |
| Eris (cohete) | `cohete-eris` | Australia | Australia | 2,01 × 2,01 × 25 |
| N1 (cohete lunar) | `cohete-n1` | Rusia | Rusia | 17,05 × 17,05 × 105 |
| Mercury-Redstone (cohete) | `cohete-mercury-redstone` | Estados Unidos | Estados Unidos | 1,89 × 1,89 × 25,41 |
| Saturno V (cohete) | `cohete-saturn-v` | Estados Unidos | Estados Unidos | 10,14 × 10,14 × 110,6 |
| Plataforma de lanzamiento (genérica) | `plataforma-lanzamiento` | — | — | 120 × 90 × 60,4 |
| Torre de servicio umbilical (genérica) | `torre-servicio` | — | — | 23,5 × 13 × 80 |

## Kit urbano

<p align="center"><img src="img/kit-urbano.jpg" alt="Kit urbano" width="100%"></p>

Viviendas por región, calles, puentes, mobiliario, equipamientos y tráfico ligero para escenas a pie de calle. 49 piezas.

| Pieza | Clave | País de origen | Usuarios | Medidas (m) |
|---|---|---|---|---|
| Casa suburbana (EE. UU.) | `casa-suburbana-eeuu` | — | — | 35 × 31,2 × 10,4 |
| Casas adosadas europeas | `casa-adosada-europea` | — | — | 22 × 15,3 × 10,5 |
| Casa mediterránea | `casa-mediterranea` | — | — | 18,2 × 16,2 × 9,7 |
| Casa japonesa | `casa-japonesa` | — | — | 24,2 × 20,9 × 9,3 |
| Bloque soviético de paneles | `bloque-paneles` | — | — | 70 × 35,9 × 29,1 |
| Edificio haussmanniano (París) | `edificio-haussmann` | — | — | 26,7 × 23,8 × 24,2 |
| Brownstones de Nueva York | `brownstone-nueva-york` | — | — | 23,2 × 19,5 × 16,5 |
| Torre residencial asiática | `torre-residencial-asia` | — | — | 70 × 64 × 129 |
| Asentamiento informal | `asentamiento-informal` | — | — | 33,7 × 28 × 9,2 |
| Villa de Oriente Medio | `villa-oriente-medio` | — | — | 34,6 × 29,5 × 13,3 |
| Casa en corte con interiores | `casa-corte` | — | — | 17,9 × 13,4 × 8,8 |
| Puerta (detalle) | `puerta-detalle` | — | — | 4,6 × 3 × 3,9 |
| Ventana (detalle) | `ventana-detalle` | — | — | 2,8 × 1,2 × 3 |
| Calle con aceras | `calle` | — | — | 30 × 21,5 × 9 |
| Cruce con semáforos | `cruce` | — | — | 44 × 44 × 9 |
| Glorieta | `rotonda` | — | — | 75 × 75 × 14,3 |
| Enlace de autopista | `enlace-autopista` | — | — | 160 × 140 × 11,5 |
| Río con malecón | `rio-malecon` | — | — | 80 × 78,6 × 17,2 |
| Puente de vigas | `puente-viga` | — | — | 100 × 95 × 17,9 |
| Puente de arcos de piedra | `puente-arco` | — | — | 110 × 98,4 × 17,2 |
| Puente colgante | `puente-colgante` | — | — | 532,4 × 220 × 99,8 |
| Puente basculante | `puente-basculante` | — | — | 106,4 × 100 × 37,4 |
| Boca de túnel | `boca-tunel` | — | — | 110 × 92,1 × 38,7 |
| Esclusa de canal | `esclusa` | — | — | 160 × 48,5 × 23,4 |
| Muelle fluvial con gabarra | `muelle-fluvial` | — | — | 71,9 × 51,4 × 16,1 |
| Farola | `farola` | — | — | 2,4 × 0,5 × 8,4 |
| Semáforo | `semaforo` | — | — | 6,8 × 0,5 × 6,5 |
| Señal de tráfico | `senal` | — | — | 0,7 × 0,1 × 3 |
| Parada de autobús | `parada-autobus` | — | — | 7 × 3,4 × 3,2 |
| Banco | `banco` | — | — | 1,8 × 0,6 × 0,9 |
| Árbol | `arbol` | — | — | 10,7 × 9,9 × 13,9 |
| Boca de metro | `boca-metro` | — | — | 13 × 9 × 8,4 |
| Quiosco de prensa | `quiosco` | — | — | 5 × 4 × 3,8 |
| Buzón de correos | `buzon` | — | — | 0,6 × 0,5 × 1,3 |
| Hidrante | `hidrante` | — | — | 0,4 × 0,4 × 0,9 |
| Coche | `coche` | — | — | 4,8 × 2,2 × 1,5 |
| Taxi amarillo de Nueva York | `taxi-nueva-york` | — | — | 4,8 × 2,2 × 1,8 |
| Taxi negro de Londres | `taxi-londres` | — | — | 4,7 × 2,1 × 2 |
| Autobús urbano | `autobus-urbano` | — | — | 12,5 × 3,2 × 3,2 |
| Tranvía | `tranvia` | — | — | 32,2 × 2,5 × 5,4 |
| Metro elevado | `metro-elevado` | — | — | 61,4 × 9,8 × 13,1 |
| Bicicleta | `bicicleta` | — | — | 1,9 × 0,6 × 1,1 |
| Peatones | `peatones` | — | — | 6,7 × 4 × 1,9 |
| Escuela | `escuela` | — | — | 79,4 × 61,6 × 14,1 |
| Comisaría | `comisaria` | — | — | 56,9 × 44,6 × 24,7 |
| Parque de bomberos | `bomberos` | — | — | 50 × 40 × 19,8 |
| Supermercado | `supermercado` | — | — | 88,6 × 84,8 × 12,6 |
| Gasolinera | `gasolinera` | — | — | 64,3 × 55,1 × 12,1 |
| Centro comercial | `centro-comercial` | — | — | 180 × 165 × 18,7 |

## Monumentos de América y Europa

<p align="center"><img src="img/monumentos-america-europa.jpg" alt="Monumentos de América y Europa" width="100%"></p>

En su posición real; se encienden con la ciudad 3D. 33 piezas.

| Pieza | Clave | País | Ciudad | Medidas (m) |
|---|---|---|---|---|
| Empire State Building | `empire-state` | Estados Unidos | Nueva York | 130 × 58 × 443,2 |
| One World Trade Center | `one-wtc` | Estados Unidos | Nueva York | 62 × 62 × 541,3 |
| Edificio Chrysler | `chrysler` | Estados Unidos | Nueva York | 62 × 51 × 318,9 |
| Estatua de la Libertad | `estatua-libertad` | Estados Unidos | Nueva York | 93,9 × 93 × 92,9 |
| Puente de Brooklyn | `puente-brooklyn` | Estados Unidos | Nueva York | 1132,3 × 47 × 84,3 |
| Capitolio | `capitolio` | Estados Unidos | Washington | 229 × 108 × 88 |
| Monumento a Washington | `monumento-washington` | Estados Unidos | Washington | 124 × 124 × 169 |
| Casa Blanca | `casa-blanca` | Estados Unidos | Washington | 188 × 44,8 × 23,6 |
| Lincoln Memorial | `lincoln-memorial` | Estados Unidos | Washington | 92 × 83,2 × 30 |
| Pentágono | `pentagono` | Estados Unidos | Arlington (Washington) | 454,7 × 432,4 × 23,5 |
| Torre Eiffel | `torre-eiffel` | Francia | París | 126,8 × 126,8 × 330 |
| Arco de Triunfo | `arco-triunfo` | Francia | París | 46,6 × 27,1 × 50 |
| Notre-Dame | `notre-dame` | Francia | París | 54 × 132,2 × 96 |
| Louvre y su pirámide | `louvre-piramide` | Francia | París | 254,3 × 174 × 35,8 |
| Big Ben y Westminster | `big-ben-westminster` | Reino Unido | Londres | 273,5 × 134,9 × 98,5 |
| Tower Bridge | `tower-bridge` | Reino Unido | Londres | 270,6 × 56 × 65 |
| London Eye | `london-eye` | Reino Unido | Londres | 130,8 × 129,6 × 135,9 |
| The Shard | `the-shard` | Reino Unido | Londres | 64 × 58 × 309,6 |
| Puente Golden Gate | `golden-gate` | Estados Unidos | San Francisco | 2066 × 92 × 227 |
| Space Needle | `space-needle` | Estados Unidos | Seattle | 68 × 68 × 184,4 |
| Torre Latinoamericana | `torre-latinoamericana` | México | Ciudad de México | 35,6 × 39,6 × 182 |
| Ángel de la Independencia | `angel-independencia` | México | Ciudad de México | 44 × 44 × 45,3 |
| CN Tower | `cn-tower` | Canadá | Toronto | 61,4 × 56,4 × 553,3 |
| Cristo Redentor | `cristo-redentor` | Brasil | Río de Janeiro | 54 × 46 × 46,7 |
| Coliseo | `coliseo` | Italia | Roma | 207 × 174 × 48 |
| San Pedro del Vaticano | `san-pedro` | Ciudad del Vaticano | Ciudad del Vaticano | 276 × 504,9 × 136,6 |
| Sagrada Família | `sagrada-familia` | España | Barcelona | 65,2 × 117,8 × 172,5 |
| Puerta de Brandeburgo | `puerta-brandeburgo` | Alemania | Berlín | 66 × 33,6 × 26 |
| Reichstag | `reichstag` | Alemania | Berlín | 138,4 × 119,2 × 47,2 |
| Kremlin y San Basilio | `kremlin-san-basilio` | Rusia | Moscú | 205,5 × 222,4 × 80,9 |
| Moscow City | `moscu-city` | Rusia | Moscú | 340 × 260 × 374 |
| Acrópolis y Partenón | `acropolis-partenon` | Grecia | Atenas | 382,8 × 191,4 × 88,7 |
| Torre de Pisa | `torre-pisa` | Italia | Pisa | 44 × 44 × 56,7 |

## Monumentos de Asia, Oriente Medio, África y Oceanía

<p align="center"><img src="img/monumentos-asia-africa.jpg" alt="Monumentos de Asia, Oriente Medio, África y Oceanía" width="100%"></p>

En su posición real; se encienden con la ciudad 3D. 27 piezas.

| Pieza | Clave | País | Ciudad | Medidas (m) |
|---|---|---|---|---|
| Torre de Tokio | `tokyo-tower` | Japón | Tokio | 83 × 83 × 332,9 |
| Tokyo Skytree | `tokyo-skytree` | Japón | Tokio | 72 × 64 × 634 |
| Palacio Imperial (Nijūbashi) | `palacio-imperial-tokio` | Japón | Tokio | 220 × 113 × 30 |
| Shanghai Tower | `shanghai-tower` | China | Shanghái | 156 × 104 × 632 |
| Torre de la Perla Oriental | `perla-oriental` | China | Shanghái | 104 × 104 × 468 |
| Jin Mao | `jin-mao` | China | Shanghái | 110 × 88 × 420,5 |
| Ping An Finance Center | `ping-an` | China | Shenzhen | 120 × 90 × 599,1 |
| Sede de la CCTV | `cctv-pekin` | China | Pekín | 200 × 190 × 234 |
| Tiananmen (Ciudad Prohibida) | `ciudad-prohibida-tiananmen` | China | Pekín | 150 × 90 × 34,7 |
| Bank of China Tower | `bank-of-china` | China | Hong Kong | 96 × 80 × 367,4 |
| Taipei 101 | `taipei-101` | Taiwán | Taipéi | 110 × 110 × 508 |
| Lotte World Tower | `lotte-world-tower` | Corea del Sur | Seúl | 190 × 145 × 554,5 |
| Hotel Ryugyong | `ryugyong` | Corea del Norte | Pionyang | 187 × 168 × 330 |
| Torres Petronas | `petronas` | Malasia | Kuala Lumpur | 192 × 110 × 451,9 |
| Marina Bay Sands | `marina-bay-sands` | Singapur | Singapur | 120 × 360 × 204 |
| Burj Khalifa | `burj-khalifa` | Emiratos Árabes Unidos | Dubái | 236 × 236 × 828 |
| Burj Al Arab | `burj-al-arab` | Emiratos Árabes Unidos | Dubái | 230 × 240 × 321 |
| Kingdom Centre | `kingdom-centre` | Arabia Saudí | Riad | 210 × 140 × 302,3 |
| Torre Azadi | `torre-azadi` | Irán | Teherán | 100 × 72 × 45 |
| Torre Milad | `torre-milad` | Irán | Teherán | 65 × 65 × 435 |
| Cúpula de la Roca | `cupula-de-la-roca` | Israel | Jerusalén | 90 × 84 × 36,4 |
| Santa Sofía | `santa-sofia` | Turquía | Estambul | 98 × 82 × 70 |
| Pirámides de Guiza | `piramides-giza` | Egipto | El Cairo | 1120 × 1200 × 138,5 |
| Taj Mahal | `taj-mahal` | India | Agra | 120 × 150 × 73 |
| Puerta de la India | `puerta-de-la-india` | India | Nueva Delhi | 53 × 57 × 42 |
| Ópera de Sídney | `opera-sidney` | Australia | Sídney | 187 × 237 × 67 |
| Puente de la Bahía | `puente-bahia-sidney` | Australia | Sídney | 180 × 1150 × 134 |

## Un icono por ciudad: Asia

<p align="center"><img src="img/monumentos-mas-asia.jpg" alt="Un icono por ciudad: Asia" width="100%"></p>

El monumento más reconocible de ciudades de Asia que no tenían ninguno (castillos, torres, mezquitas, mausoleos); medidas con su fuente e incertidumbre en el código. 18 piezas.

| Pieza | Clave | País | Ciudad | Medidas (m) |
|---|---|---|---|---|
| Castillo de Osaka | `castillo-osaka` | Japón | Osaka | 44 × 38 × 57 |
| Torre Juche | `torre-juche` | Corea del Norte | Pionyang | 52 × 52 × 170 |
| Arco del Triunfo de Pionyang | `arco-triunfo-pionyang` | Corea del Norte | Pionyang | 54 × 35 × 61 |
| Templo del Cielo (Salón de las Oraciones) | `templo-cielo` | China | Pekín | 92 × 92 × 44 |
| Torre de Cantón | `torre-canton` | China | Cantón | 92 × 92 × 601 |
| Torre de la Grulla Amarilla | `torre-grulla-amarilla` | China | Wuhan | 48 × 48 × 59 |
| Monumento Nacional (Monas) | `monas` | Indonesia | Yakarta | 80 × 80 × 132 |
| Wat Arun | `wat-arun` | Tailandia | Bangkok | 78 × 78 × 70 |
| Qutb Minar | `qutub-minar` | India | Delhi | 32 × 32 × 74 |
| Victoria Memorial | `victoria-memorial` | India | Calcuta | 120 × 96 × 60 |
| Mazar-e-Quaid | `mazar-e-quaid` | Pakistán | Karachi | 96 × 96 × 43 |
| Mezquita Faisal | `mezquita-faisal` | Pakistán | Islamabad | 210 × 210 × 83 |
| Mausoleo de Ho Chi Minh | `mausoleo-ho-chi-minh` | Vietnam | Hanói | 90 × 80 × 29 |
| Landmark 81 | `landmark-81` | Vietnam | Ciudad Ho Chi Minh | 80 × 64 × 480 |
| Catedral de Notre-Dame de Saigón | `catedral-notre-dame-saigon` | Vietnam | Ciudad Ho Chi Minh | 60 × 139 × 61 |
| Vidhana Soudha | `vidhana-soudha` | India | Bangalore | 250 × 150 × 50 |
| Jatiya Sangsad Bhaban (Parlamento) | `jatiya-sangsad-bhaban` | Bangladés | Daca | 300 × 260 × 33 |
| Puerta de la India (Bombay) | `puerta-india-bombay` | India | Bombay | 60 × 34 × 30 |

## Un icono por ciudad: Oriente Medio y África

<p align="center"><img src="img/monumentos-mas-oriente-africa.jpg" alt="Un icono por ciudad: Oriente Medio y África" width="100%"></p>

Mezquitas, torres y monumentos de ciudades de Oriente Medio y África; se encienden con la ciudad 3D. 22 piezas.

| Pieza | Clave | País | Ciudad | Medidas (m) |
|---|---|---|---|---|
| Palacio Darul Aman | `palacio-darul-aman` | AFG | Kabul | 160 × 100 × 55 |
| Gran Mezquita de los Omeyas | `mezquita-omeya` | Siria | Damasco | 200 × 150 × 80 |
| Teatro romano de Ammán | `teatro-romano-amman` | Jordania | Ammán | 140 × 110 × 17 |
| Teatro Nacional de Nigeria | `teatro-nacional-lagos` | Nigeria | Lagos | 200 × 170 × 31 |
| Torre de Limete | `torre-limete` | COD | Kinsasa | 52 × 52 × 213 |
| Castillo de Buena Esperanza | `castillo-buena-esperanza` | Sudáfrica | Ciudad del Cabo | 230 × 230 × 22 |
| Centro de Conferencias de la Unión Africana | `sede-union-africana` | Etiopía | Adís Abeba | 210 × 150 × 102 |
| Gran Mezquita Sheikh Zayed | `mezquita-sheikh-zayed` | Emiratos Árabes Unidos | Abu Dabi | 260 × 230 × 118 |
| Mezquita de Al-Kadhimiya | `mezquita-kadhimiya` | Irak | Bagdad | 120 × 100 × 45 |
| Monumento al Mártir (Al-Shaheed) | `monumento-martir-bagdad` | Irak | Bagdad | 120 × 120 × 42 |
| Torres de Kuwait | `torres-kuwait` | Kuwait | Kuwait | 210 × 90 × 188 |
| Torre Doha | `torre-doha` | Catar | Doha | 68 × 68 × 239 |
| Torres Azrieli | `torres-azrieli` | Israel | Tel Aviv | 190 × 90 × 190 |
| Mezquita Mohammad al-Amin | `mezquita-mohammad-al-amin` | Líbano | Beirut | 130 × 130 × 79 |
| Flame Towers | `flame-towers` | Azerbaiyán | Bakú | 190 × 90 × 182 |
| Atakule | `atakule` | Turquía | Ankara | 60 × 60 × 126 |
| Torre de televisión de Taskent | `torre-tv-tashkent` | Uzbekistán | Taskent | 68 × 68 × 377 |
| Centro Internacional de Conferencias Kenyatta | `kicc` | KEN | Nairobi | 130 × 100 × 107 |
| Torre Hillbrow | `torre-hillbrow` | Sudáfrica | Johannesburgo | 60 × 60 × 270 |
| Mezquita Hassan II | `mezquita-hassan-ii` | Marruecos | Casablanca | 260 × 190 × 212 |
| Monumento a los Mártires (Maqam Echahid) | `maqam-echahid` | Argelia | Argel | 110 × 110 × 93 |
| Gran Mezquita de Argel | `gran-mezquita-argel` | Argelia | Argel | 360 × 260 × 267 |

## Un icono por ciudad: Europa

<p align="center"><img src="img/monumentos-mas-europa.jpg" alt="Un icono por ciudad: Europa" width="100%"></p>

Catedrales, palacios, torres y puentes de capitales y ciudades de Europa; se encienden con la ciudad 3D. 21 piezas.

| Pieza | Clave | País | Ciudad | Medidas (m) |
|---|---|---|---|---|
| Catedral de Santa Sofía | `santa-sofia-kiev` | Ucrania | Kiev | 130 × 70 × 76 |
| Monumento Madre Patria | `madre-patria` | Ucrania | Kiev | 110 × 90 × 103 |
| Palacio de la Cultura y la Ciencia | `palacio-cultura` | Polonia | Varsovia | 190 × 160 × 238 |
| Biblioteca Nacional de Bielorrusia | `biblioteca-nacional-bielorrusia` | Bielorrusia | Minsk | 180 × 140 × 88 |
| Lakhta Center | `lakhta-center` | Rusia | San Petersburgo | 104 × 104 × 463 |
| Iglesia del Salvador sobre la Sangre Derramada | `salvador-sangre-derramada` | Rusia | San Petersburgo | 100 × 70 × 53 |
| Palacio de Invierno (Hermitage) | `hermitage` | Rusia | San Petersburgo | 280 × 264 × 46 |
| Parlamento de Hungría | `parlamento-budapest` | Hungría | Budapest | 320 × 190 × 103 |
| Noria del Prater (Riesenrad) | `noria-prater` | Austria | Viena | 100 × 70 × 65 |
| Catedral de San Esteban | `catedral-san-esteban` | Austria | Viena | 152 × 90 × 139 |
| Templo de San Sava | `templo-san-sava` | Serbia | Belgrado | 150 × 150 × 82 |
| Palacio del Parlamento | `palacio-parlamento-bucarest` | Rumanía | Bucarest | 330 × 310 × 85 |
| The Spire | `spire-dublin` | IRL | Dublín | 40 × 40 × 121 |
| Jet d'Eau | `jet-eau` | Suiza | Ginebra | 210 × 90 × 142 |
| Torre de Belém | `torre-belem` | Portugal | Lisboa | 70 × 60 × 43 |
| Cristo Rei | `cristo-rei` | Portugal | Lisboa | 80 × 80 × 119 |
| Ayuntamiento de Estocolmo | `ayuntamiento-estocolmo` | Suecia | Estocolmo | 170 × 133 × 106 |
| Rijksmuseum | `rijksmuseum` | Países Bajos | Ámsterdam | 170 × 140 × 50 |
| Palacio de Christiansborg | `christiansborg` | Dinamarca | Copenhague | 200 × 150 × 107 |
| Catedral de Helsinki | `catedral-helsinki` | Finlandia | Helsinki | 130 × 130 × 60 |
| Puente de Carlos | `puente-carlos` | Chequia | Praga | 580 × 90 × 52 |

## Un icono por ciudad: América y Oceanía

<p align="center"><img src="img/monumentos-mas-america.jpg" alt="Un icono por ciudad: América y Oceanía" width="100%"></p>

Rascacielos, templos y obras de ciudades de América y Oceanía; se encienden con la ciudad 3D. 15 piezas.

| Pieza | Clave | País | Ciudad | Medidas (m) |
|---|---|---|---|---|
| Letrero de Hollywood | `letrero-hollywood` | Estados Unidos | Los Ángeles | 160 × 48 × 23 |
| U.S. Bank Tower | `us-bank-tower` | Estados Unidos | Los Ángeles | 80 × 80 × 317 |
| JPMorgan Chase Tower | `jpmorgan-chase-tower` | Estados Unidos | Houston | 130 × 130 × 308 |
| Canada Place | `canada-place` | Canadá | Vancouver | 480 × 140 × 93 |
| Capitolio de La Habana | `capitolio-habana` | CUB | La Habana | 230 × 150 × 92 |
| Huaca Pucllana | `huaca-pucllana` | Perú | Lima | 220 × 166 × 25 |
| Torre Colpatria | `torre-colpatria` | Colombia | Bogotá | 80 × 60 × 215 |
| Torres de Parque Central | `torres-parque-central` | Venezuela | Caracas | 380 × 120 × 228 |
| Gran Torre Santiago | `gran-torre-santiago` | — | Santiago | 160 × 120 × 302 |
| MASP | `masp` | Brasil | São Paulo | 110 × 80 × 16 |
| Edificio Copan | `edificio-copan` | Brasil | São Paulo | 190 × 94 × 116 |
| Catedral de Brasilia | `catedral-brasilia` | Brasil | Brasilia | 160 × 160 × 44 |
| Congreso Nacional | `congreso-nacional-brasil` | Brasil | Brasilia | 300 × 178 × 102 |
| Eureka Tower | `eureka-tower` | Australia | Melbourne | 70 × 70 × 317 |
| Sky Tower | `sky-tower` | Nueva Zelanda | Auckland | 80 × 70 × 329 |

## Un icono por ciudad: las que faltaban

<p align="center"><img src="img/monumentos-mas-faltan.jpg" alt="Un icono por ciudad: las que faltaban" width="100%"></p>

Manila, Jartum, Dakar y Miami: el monumento más reconocible de cada una, en su posición real; se encienden con la ciudad 3D. 4 piezas.

| Pieza | Clave | País | Ciudad | Medidas (m) |
|---|---|---|---|---|
| Monumento a Rizal | `monumento-rizal` | Filipinas | Manila | 26 × 24 × 13 |
| Hotel Corinthia (el Huevo) | `hotel-corinthia-jartum` | Sudán | Jartum | 150 × 108 × 78 |
| Monumento al Renacimiento Africano | `renacimiento-africano` | SEN | Dakar | 96 × 68 × 52 |
| Freedom Tower | `freedom-tower` | Estados Unidos | Miami | 86 × 62 × 80 |

---

Medidas sin dato (—): piezas de conjunto (una central, un aeropuerto, un tramo de oleoducto) que se dibujan a
tamaño de mapa y no a escala de una clase concreta.
