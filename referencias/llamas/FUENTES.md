# Referentes de llamas de cohete (Starship / Super Heavy)

Recortes reducidos (≤ 700 px) de fotos y vídeos con licencia libre de Wikimedia Commons, para medir las llamas con
`execution/medir_llama.py` (tabla `referentes.json`; prueba `scripts/prueba-llama-natural.mjs`). Descargados el
13-11-2026. Atribución obligatoria (CC BY / CC BY-SA): autor, licencia y enlace.

| Archivo | Qué muestra | Original | Autor | Licencia |
|---|---|---|---|---|
| `aterrizaje-ift5-jurvetson.jpg` | Encendido de aterrizaje del Super Heavy (IFT-5, 13-10-2024): llama deshilachada, núcleo blanco, halo naranja; fuego por el costado de la sección de motores | [File:SpaceX Starship landing burn IFT-5.jpg](https://commons.wikimedia.org/wiki/File:SpaceX_Starship_landing_burn_IFT-5.jpg) | Steve Jurvetson | CC BY 2.0 |
| `aterrizaje-torre-ift5.jpg` | Últimos metros hasta los palillos: chorro estrecho blanco-amarillo cortado por el brazo | [File:SpaceX Starship landing IFT-5 01.jpg](https://commons.wikimedia.org/wiki/File:SpaceX_Starship_landing_IFT-5_01.jpg) | Steve Jurvetson | CC BY 2.0 |
| `captura-secuencia-ift5.jpg` | Captura: llama en jirones bajo el propulsor y nube de vapor iluminada de naranja por ella | [File:Starship5-booster-return-sequence.jpg](https://commons.wikimedia.org/wiki/File:Starship5-booster-return-sequence.jpg) | Montaje de Bech con fotos de Steve Jurvetson | CC BY 2.0 |
| `ascenso-rosa-ift5.jpg` | Ascenso a gran altura: núcleo blanco con estrella en las toberas y penacho translúcido rosado | [File:SpaceX IFT-5 Launch (54063581561).jpg](https://commons.wikimedia.org/wiki/File:SpaceX_IFT-5_Launch_(54063581561).jpg) | Steve Jurvetson | CC BY 2.0 |
| `despegue-columna-ift5.jpg` | Despegue: columna de 33 Raptor casi blanca y de bordes rectos sobre la mesa; la nube de vapor alrededor se tiñe de amarillo-naranja con la luz de la llama | [File:Liftoff of SpaceX IFT-5 (54064037095).jpg](https://commons.wikimedia.org/wiki/File:Liftoff_of_SpaceX_IFT-5_(54064037095).jpg) | Steve Jurvetson | CC BY 2.0 |
| `penacho-altura-ift5.jpg` | Penacho a gran altura (aire enrarecido): núcleo blanco en las toberas y penacho enorme, abierto y translúcido gris-azulado | [File:Booster Plume of SpaceX IFT-5 (54062708072).jpg](https://commons.wikimedia.org/wiki/File:Booster_Plume_of_SpaceX_IFT-5_(54062708072).jpg) | Steve Jurvetson | CC BY 2.0 |
| `despegue-nube-ift5.jpg` | Despegue: la nube de vapor junto a la columna, encendida de amarillo-naranja por la llama | [File:Liftoff of SpaceX IFT-5 (54064037095).jpg](https://commons.wikimedia.org/wiki/File:Liftoff_of_SpaceX_IFT-5_(54064037095).jpg) | Steve Jurvetson | CC BY 2.0 |
| `encendido-ift5.jpg` | Encendido en la mesa: columna saturada y nube iluminada por la llama, torre y mesa teñidas | [File:SpaceX Ignition (54063834163).jpg](https://commons.wikimedia.org/wiki/File:SpaceX_Ignition_(54063834163).jpg) | Steve Jurvetson | CC BY 2.0 |
| `separacion-caliente-ift5.jpg` | Separación en caliente vista desde abajo: anillo de fuego naranja alrededor del destello blanco de los Raptor de la nave | [File:SpaceX Starship hot staging IFT-5.jpg](https://commons.wikimedia.org/wiki/File:SpaceX_Starship_hot_staging_IFT-5.jpg) | Steve Jurvetson | CC BY 2.0 |
| `serie-ift5-despegue/` y `serie-ift5-aterrizaje/` | 24 fotogramas seguidos (1 s a 24 fps, 480p) del despegue (t = 15 s del vídeo) y del encendido de aterrizaje (t = 39,5 s): parpadeo y cambio de forma | [File:SpaceX Starship integrated flight test -5 - launch and catch - 13 October 2024.webm](https://commons.wikimedia.org/wiki/File:SpaceX_Starship_integrated_flight_test_-5_-_launch_and_catch_-_13_October_2024.webm) | Anne Toal (YouTube @annetoal6) | CC BY 3.0 |
| `serie-ift3-ascenso/` | 15 fotogramas (uno de cada dos, 1 s del vídeo a media velocidad) del ascenso del IFT-3 desde Isla Blanca: penacho rosado translúcido | [File:Starship IFT-3 Liftoff.webm](https://commons.wikimedia.org/wiki/File:Starship_IFT-3_Liftoff.webm) | jackyuan08 | CC BY 3.0 |

Otras fotos consultadas (no recortadas aquí): `Starship Booster Return on Final Approach (54063904149).jpg`,
`Starship Booster Landing on Mechzilla (54064036815).jpg`, `SpaceX Ignition (54063834163).jpg` (nube de vapor
iluminada por la llama al encenderse), `SpaceX Starship landing burn sonic boom IFT-5.jpg` — todas de Steve Jurvetson,
CC BY 2.0, categoría [Booster landing of SpaceX Starship integrated flight test 5](https://commons.wikimedia.org/wiki/Category:Booster_landing_of_SpaceX_Starship_integrated_flight_test_5).

## Lo que enseñan (medido, 13-11-2026)

| Medida | Rango real | Qué significa |
|---|---|---|
| Temblor del borde (desvío del contorno frente a su versión suavizada, / ancho) | 0,032–0,094 | El borde se deshilacha a toda escala; un cono de malla da < 0,02 |
| Núcleo casi blanco junto a la tobera (fracción, primer 30 %) | 0,09–0,99 | El chorro satura la cámara: blanco, no amarillo |
| Spearman posición–CCT | −1,0…+0,07 | Se enfría hacia la cola (blanco → amarillo → naranja) |
| 1 − IoU entre fotogramas seguidos (24–30 fps) | 0,10–0,21 | La forma cambia en cada fotograma |
| CV del flujo luminoso (sin tendencia) | 0,023–0,27 | La luz parpadea en banda ancha (sin periodo fijo) |
| Bordes rectos | hasta 0,97 en el despegue | La columna de 33 Raptor al nivel del mar es recta: no se juzga |
| Luz derramada (calidez cerca − lejos) | −0,06…+0,14 | La nube o el humo junto a la llama se tiñen de su color (despegue, captura) |

Física (con fuente): al nivel del mar el chorro sale sobreexpandido y forma diamantes de choque cerca de la tobera; con
la altitud la presión ambiente baja y el penacho se abre y se vuelve translúcido (en los IFT, rosado: ver
`ascenso-rosa-ift5.jpg` y la serie del IFT-3). Los diamantes no se distinguen en estas fotos del despegue (núcleo
saturado); por eso van tenues y solo cerca de la tobera a baja altura.

## Nube del despegue (23-12, `nube-despegue.json`, `execution/medir_nube.py`)

Contornos de la nube marcados a mano (±10 px de borde, ±15 px el punto de la llama) en `encendido-ift5.jpg`,
`despegue-nube-ift5.jpg` y `despegue-columna-ift5.jpg` (Jurvetson, CC BY 2.0; la mesa y la losa quitadas). Medidas sobre
la luz Y' de la nube (`python3 execution/medir_nube.py --referentes`):

| Medida | encendido | despegue-nube | despegue-columna |
|---|---|---|---|
| p5 / p50 / p95 de la luz | 0,39 / 0,52 / 0,93 | 0,27 / 0,66 / 0,98 | 0,70 / 0,92 / 1,00 |
| Rango p95 − p5 | 0,54 | 0,70 | 0,30 |
| Incandescente (Y' ≥ 0,7, R/B ≥ 1,35, sat ≥ 0,25) | 0,20 | 0,38 | 0,51 |
| Sombra (Y' < 0,45) | 0,23 | 0,26 | 0,00 (columna de vapor, sin sombra) |
| R/B · saturación | 1,10 · 0,18 | 1,72 · 0,42 | 1,56 · 0,36 |

Lo que enseñan: la nube junto a la mesa está encendida por la llama (amarillo-naranja casi blanco) y lejos y en su
sombra es gris parda; la nube que queda entre la cámara y la mesa puede ir gris delante del resplandor (encendido:
cerca − lejos −0,06). La altura de la nube no se mide con fiabilidad en estas fotos (teleobjetivo, la nube delante de la
mesa): ~25–45 m sobre la losa a los 2–5 s, con ±50 %.
