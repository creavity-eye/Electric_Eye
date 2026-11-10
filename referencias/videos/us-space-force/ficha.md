# Ficha · us-space-force (AiTelly: «How the U.S. Space Force jams a satellite» / Golden Dome / Rods from God)

| Campo | Valor |
|---|---|
| Duración | 769,6 s (12 min 50 s) · 16:9 · ~24–30 fps |
| Autoría | AiTelly (marca amarilla «◎AiTELLY» abajo a la derecha todo el vídeo; «ANIMATED BY HUMANS» en el arranque) |
| Herramienta | Blender (making-of a 74–78 s: nodos, timeline con audio) |
| Uso | Solo estudio de estilo |
| Material revisado | 26 hojas (780 fotogramas a 1 fps) + los 84 cortes (mosaicos de 12) y 3 cortes a resolución completa (0002, 0015, 0021) |
| Medidas | `medidas.json` (por fotograma y por tramo) y `cortes-tiempos.json` (tiempo de cada corte, emparejado con las hojas) — `python3 execution/medir_estilo_video.py us-space-force --tramos …` |

## Ritmo (medido)
- 84 cortes duros detectados → duración media 9,0 s, **mediana 4,0 s**, p25–p75 = 3–9 s. El detector no ve fundidos ni cambios de
  plano «gráficos» (rótulos que sustituyen al plano): contando a ojo en las hojas hay ~1 cambio visual cada 3–5 s en la narración.
- Ráfagas rápidas (2–3 s) en acción (585–644 s: 20 cortes en 60 s) frente a planos largos de explicación (patrocinio 330–393 s, 0 cortes).
- Estructura: avance-resumen (0–30 s, 20 planos de 1–2 s con lo mejor) → título (79–81 s) → 4 PASOS numerados (STEP 1–4) → 3 FASES (PHASE 1–3) → remate («RODS FROM GOD», 753 s).

## Plano a plano (tiempo de hoja: hoja n = (n−1)·30 s)
| Tiempo | Qué se ve | Cámara / lente / movimiento | Rótulos / gráficos |
|---|---|---|---|
| 0–3 s | Satélite asesino entre basura espacial, láseres | Órbita, ~35 mm, Tierra curva abajo | «ANIMATED BY HUMANS» |
| 4–8 s | Base en el desierto al ocaso, antenas; Meadowlands y Bounty Hunter | Contrapicado a ras de suelo, ~24 mm | «STEP 4 / TARGETED EMISSION», callouts «MEADOWLANDS», «BOUNTY HUNTER» con línea guía |
| 9–16 s | Soldado (plano medio), Chinook, soldados sobre maqueta gris | Plano medio 50 mm; cámara en mano | «MISSION DELTA 3», «EXTRACTION» (letra cinética amarilla) |
| 16–29 s | Anillos de RF, satélite interferido, gráfica señal/ruido, Tierra con banderas chinas, lanzamientos | Mezcla de escalas | «RECEIVED SIGNAL», «NOISE FLOOR», «SPECTRUM DOMINANCE» |
| 30–47 s | Etapa en órbita, satélite asesino explota (esfera amarilla), láser sobre misil | Seguimiento lateral | «DIRECTED-ENERGY WEAPONS», callouts «KILLER SATELLITE», «COMMS SATELLITE», «FLIGHT CONTROL SYSTEMS» |
| 48–59 s | Mapa gris de Rusia/China en rojo con cúpulas geodésicas; Tierra nocturna con malla hexagonal | Mapa 2,5D picado; luego órbita | «RUSSIA», «CHINA», «THE GOLDEN DOME», «FOUR DISTINCT STAGES» con números 1–4 |
| 60–78 s | «Rods from God»; making-of en Blender | Macro rasante | — |
| 79–119 s | Diorama de estudio azul liso: antenas, banderas, tanque de juguete; conos de haz rayados | Plano general fijo → *dolly-in* al tanque | «HOW THE U.S SPACE FORCE JAM A SAT» (letra espaciada) |
| 119–127 s | El tanque pasa del estudio al **desierto real** (transición por *match*) y explota | Contrapicado a ras de suelo, 24 mm | — |
| 127–140 s | Base al anochecer: **hierba en primer plano desenfocada con luciérnagas/bokeh**; soldados en contraluz; soldado en plano medio | Cámara a 20 cm del suelo; 85 mm en el retrato | «MISSION DELTA 3 / U.S. SPACE FORCE ELECTROMAGNETIC» arriba-derecha |
| 141–149 s | Antena Bounty Hunter, campo de antenas | Contrapicado; *push-in* | «STEP 1 / SURVEILLANCE» centrado arriba; callouts con línea guía |
| 148–155 s | Espectro electromagnético sobre fondo cian | Gráfico 3D | «ELECTROMAGNETIC SPECTRUM», «ENEMY'S COORDINATES» |
| 155–169 s | Tanque en roca, cadenas en primer plano; jefe de carro con casco | Ras de suelo, 18–24 mm; plano medio | «STEP 2 / CHARACTERIZATION»; HUD verde: «RADIO FREQUENCY», «SUPPRESS THE SIGNAL» |
| 170–179 s | Sala de mando: tres operadores, consolas | Contrapicado frontal, luz de pantallas | «STEP 3 / COMMAND AUTHORIZATION» |
| 181–195 s | Remolque de antena al ocaso; cable que brilla rojo por el suelo | Ras de suelo, sol de cara | «STEP 4 / TARGETED EMISSION», callout «MEADOWLANDS», gráfica «ENEMY RADIO-FREQUENCY» |
| 195–235 s | Tierra foto-real, satélite chino, onda roja, anillos de blanco en EE. UU. | Órbita, 35–50 mm | «SPECTRUM DOMINANCE», «MULTIPLE FREQUENCY BANDS», «NON-KINETIC» (letra gigante) |
| 233–261 s | Destructor, retícula sobre satélite, cubierta, SM-3 en rayos X; pizarra con tiza | Picado/ras de agua | «SM 3 RIM-161», «USA-193 SATELLITE», «PHASE 1 DETECTION – FIRE CONTROL» (tiza) |
| 254–300 s | Consola, radar de alerta (pirámide truncada), globo holográfico, pantallas, haz de radar, **barridos (*whip pan*) con desenfoque de movimiento** | Mezcla | «LAUNCH COMMAND», coordenadas en pantalla |
| 300–329 s | MK-41 VLS en rayos X, interceptor multietapa, lanzamiento | Sección; contrapicado | «MK-41 VLS», «PHASE 2», «MULTI-STAGE INTERCEPTOR», «ABOUT 6.5 SECONDS» (la cifra se escribe mientras sube), «SPACE BASED SENSORS», «100–1000 OS SATELLITE» |
| 330–393 s | Patrocinio (trench.io) — fuera de estilo | — | — |
| 394–420 s | Ascenso de la etapa entre nubes, Tierra curva; capas de la atmósfera | Seguimiento; plano lejano | «STAGE 2 MK 10», «TROPOSPHERE … EXOSPHERE» |
| 420–449 s | Separación, kill vehicle | Negro con rejilla | «PHASE 3», «TERMINAL INTERCEPTION OR KINETIC KILL», «HIT-TO-KILL MECHANISM», «TARGET ACQUISITION», «LONG-WAVE INFRARED SEEKER» |
| 450–510 s | Kill vehicle con propulsores amarillos, impacto | Órbita, macro | «ATTITUDE CONTROL SYSTEM», «KINETIC IMPACT», «10 KM/S», «22,000 MPH», «LIGHTWEIGHT EXO-ATMOSPHERIC PROJECTILE», «KINETIC WARHEAD», «LONG-WAVE INFRARED» |
| 510–600 s | Aproximación, destello, nube de restos; **corte en rayos X** del buscador (cian/rojo) | Macro, órbita | — |
| 600–660 s | HUD de seguimiento, mosaico de cámaras, basura espacial, láser desde el buque | Ráfagas de 2–3 s | — |
| 648–682 s | Bandas de onda; «SATELLITE»/«DEBRIS» con corchetes | Gráfico | «WAVEBAND 1/2», «6.2 MILES/SECOND», «10 KM/S», «RUDDER», «FIN» |
| 700–740 s | Centro de masas, vector de impacto amarillo, impacto (blanco total) | Órbita | «CENTER OF MASS» |
| 742–753 s | Plano azul (blueprint): varilla 20 ft frente a poste, búnker | Isométrica | «20 FEET / 6.0 METERS», «1 FOOT / 0.3 METERS», «UNDERGROUND BUNKER», «RODS FROM GOD» |
| 754–770 s | Patrocinio | — | — |

## Luz (medida, mediana de cada tramo; `medidas.json`)
| Tramo | Lum. media | Contraste p95−p5 | R/B | Saturación | Fracción sombra (<0,15) |
|---|---|---|---|---|---|
| Base hora dorada 120–150 s | 0,33 | 0,46 | 1,26 (p75 1,68) | 0,45 | 0,13 |
| Paso 4 ocaso 181–195 s | 0,34 | 0,56 | 1,44 (p75 1,94) | 0,34 | 0,10 |
| Desierto/tanque 120–127 s | 0,58 | 0,66 | 1,22 | 0,26 | 0,04 |
| Buque de día 279–300 s | 0,39 | 0,58 | 0,91 | 0,24 | 0,10 |
| Espacio/órbita 195–235 s | 0,16 | 0,68 | 0,74 | 0,37 | 0,71 |
| Kill vehicle 450–480 s | 0,12 | 0,46 | 0,95 | 0,15 | 0,84 |
| Diorama azul 79–119 s | 0,49 | 0,38 | 0,31 | 0,70 | 0,00 |
| Plano azul 742–750 s | 0,34 | 0,26 | 0,16 | 0,86 | 0,00 |
- Tierra: sol bajo a contraluz o rasante (hora dorada/ocaso), cielo con nubes dramáticas, tono cálido (R/B 1,2–1,9) en luces y frío en sombras.
- Sombras: corte 0002 a contraluz, sombras de las antenas hacia la cámara y más largas que la antena → sol a ~10–20° de elevación; corte 0021 tormenta con luz rasante lateral.
- Espacio: un solo sol duro, terminador, atmósfera cian en el limbo, negro profundo (>70 % del cuadro bajo 0,15), satélites con especular metálico fuerte.

## Texturas y materiales
- Uniformes con camuflaje real (patrón digital), cascos, cajas de munición verde oliva con cantos gastados, hangares de chapa ondulada, grava y roca con detalle.
- Tanque con barro, desgaste en cadenas, decalques; satélites con MLI dorado/plateado y paneles con celdas.
- Excepción deliberada: diorama azul liso y blueprint (registro «infografía»), que se separan del registro real por color (R/B < 0,4, sat > 0,7).

## Atmósfera y profundidad de campo
- Primer plano desenfocado (hierba, cadenas) y bokeh en luces (127–129 s, 155–157 s); retratos con fondo desenfocado (~85 mm f/2).
- Perspectiva aérea en montañas al fondo; nubes volumétricas en el ascenso; motion blur en barridos.

## Rótulos y gráficos
- Títulos de paso: «STEP N» en condensada negrita (tipo Bebas/Oswald) ~7 % del alto + subtítulo en condensada fina ~3,5 %, centrado arriba, blanco con sombra suave; duran 3–4 s.
- Callouts: texto condensado en cursiva blanca sobre una **línea guía en codo** (horizontal + diagonal al objeto), 1–2 px, fundido + trazo animado de ~0,4 s (corte 0015: punto amarillo en el extremo).
- Cifras grandes con unidad doble (10 KM/S + 22,000 MPH; 20 FEET + 6.0 METERS).
- Cortes en rayos X/sección para el interior (VLS, SM-3, buscador) y HUD con retícula y corchetes que etiquetan blancos.
- Marca de agua constante; el texto nunca pisa la marca.

## Transiciones
- Corte duro dominante; *whip pan* con desenfoque de movimiento (296–300 s); *match cut* estudio→desierto (119 s); destello blanco a blanco (735 s); continuidad suelo→órbita (Tierra entera → zoom a Norteamérica con blancos).

## Lo aprovechable para Electric Eye
Hora dorada medida (R/B 1,25–1,45), escala humana en cada base, títulos de paso numerados, callouts con línea en codo, rayos X para interiores, cifras con doble unidad, ritmo mediano 4 s, separación clara entre registro «real» y registro «infografía».
