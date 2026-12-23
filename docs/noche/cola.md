# Cola de trabajo (modo nocturno y diurno)

Fuente de verdad de lo pendiente. La lee y actualiza el coordinador en cada despertar (`.claude/skills/modo-nocturno/SKILL.md`).
Cada tarea tiene su encargo completo en `docs/noche/tareas/<rama>.md` (+ reglas comunes en `_comun.md`), su rama y su
worktree `/tmp/claude-0/wt-<rama>`; el trabajo sin commit se respalda en GitHub como `wip/<rama>`.

Estados: ⏳ pendiente · 🔄 en marcha · ⏸ en pausa · 🔍 verificando/fusionando · ✅ en main (con commit) · ⛔ bloqueada (motivo).
Orden = prioridad. `qa-catalogo` siempre la última.

| Rama | Tarea | Estado | Agente (sesión actual) | Commit en main / nota |
|---|---|---|---|---|
| `brasil-capas` | URGENTE: capas que no corresponden sobre Brasil | ✅ | | df8f77c (mar, batimetría, temáticas, Antártida y mapas históricos sin caras planas; comprobación de teselas en la puerta) |
| `reel-adaptado` | URGENTE: reels 9:16 adaptados al formato (rótulos cortados, leyenda diminuta, encuadre) + interfaz cortada | ✅ | | 2439e27 (modo reel: leyenda fija, rótulos sin cortes ni solapes, comprobación automática; interfaz a 1920/1366/1280; 12 defectos de la auditoría) |
| `ciudad-edificios` | Edificios 3D con sombras, fachadas y tejados | ✅ | | f8e3754 (probado con OSM real de Florencia; fps con GPU sin medir) |
| `ciudad-vida` | Vida de calle, suelo, agua y árboles | ✅ | | c548d2e (determinista; probado con OSM real de Florencia) |
| `starship-mision` | Starship: misión completa y profesional | ✅ | | 36f71c5 (2 pasadas) |
| `arsenal-aereo` | Helicópteros, drones y defensa antiaérea | ✅ | | 2d7972d (35 piezas, 2 pasadas; giro de rotores a comprobar en qa-catalogo) |
| `arsenal-naval` | Armadas por país | ✅ | | 862ab5f (33 piezas, 3 pasadas) |
| `hitos-ajuste` | Coordenadas exactas (GCJ-02 y auto-ajuste OSM) | ✅ | | b1e26fd (129 contrastados, 11 GCJ-02 convertidos, 14 sustituidos; pruebas 12/12, 13/13, MCP 7/7) |
| `arsenal-terrestre` | Fuerzas terrestres por país | ✅ | | e89ff2b (40 piezas, 2 pasadas) |
| `arsenal-misiles2` | Misiles por país (2.ª tanda) | ✅ | | 23cb395 (45 piezas, 2 pasadas) |
| `readme-final` | README visual, cuadro comparativo y vídeos | ✅ | | 31db780 (falta refrescar con las imágenes de las ramas de esta noche: lo hace qa-catalogo) |
| `qa-catalogo` | Prueba final de todo el catálogo en el editor | ✅ | | 59fa716 (427 piezas: 381 ok, 46 corregidas, 0 pendientes) |
| `ciudad-pulido` | Ciudad 3D: barra del Arno, coches estables, puentes en volumen, edificios con relieve, tejados | ✅ | | 640a45f (puentes en volumen, relieve, tejados, sombra en coches, plantación por trozos) |
| `arsenal-huecos` | Sistemas propios de los países con menos cobertura | ✅ | | 2f307f2 (40 piezas con m1-abrams por país, 2 pasadas; 467 en total) |
| `rendimiento-3d` | Draw calls, LOD y medida de fluidez | ✅ | | 11c1dd4 (draw calls de piezas 33 989 → 9 311; Florencia z15 9,6 M → 4,7 M triángulos; `npm run medir-3d -- --ab` en tu PC) |
| `pulido-menor` | Chunmoo, Halifax, ascensores, banderas, pendientes de informes | ✅ | | 16e0df2 (Starship pasó a starship-final; plantación por partes de la vida de calle pasó a ciudad-pulido) |
| `starship-final` | Starship: llama visible, cámara de seguimiento, modelos, vídeo | ✅ | | 84cd29d (cámara de seguimiento en el editor, llama visible, modelos detallados, vídeo 30 s MP4+GIF) |
| `plantillas-chat` | Plantillas de pedido en el chat y el editor | ✅ | | eab370e (5 plantillas; prueba 5/5 sin fallos, notas 9,2–10) |
| `escenarios-muestra` | Escenarios de galería con el arsenal nuevo | ✅ | | de4d613 (5 escenarios ×2 formatos: Taiwán, Ormuz, Ucrania, Corea, mar de China Meridional; nota 10) |
| `movimiento-unidades` | Polvo, estelas y columnas en movimiento | ✅ | | 22e0e9b (polvo y cabeceo en blindados, estelas y postquemador en aviones, columnas en ruta) |
| `fuentes-libres` | Solo fuentes exactas y de uso libre (quitar cables NC, DeepStateMap, nombres inferidos) | ✅ | | b2cbcb3 (cables OSM ODbL, sin DeepStateMap, nombres solo de fuente, cifras EIA/CIA, puerta «Licencias») |
| `combate-ciudad` | Efectos de combate en ciudades 3D | ✅ | | b6cca55 combate urbano: impacto en fachada, incendio, humo con viento, salvas Cúpula/Patriot |
| `bases-militares` | Bases militares reales con fuente | ✅ | | 59945aa (1 806 bases Wikidata CC0, iconos por tipo y bandera del operador, buscar_bases) |
| `monumentos-mas` | Un monumento 3D por cada una de las 100 ciudades | ✅ | | 618d30d (76 monumentos, 96/100 ciudades; faltan Manila, Jartum, Dakar y Miami → tras la renovación) |
| `exportar-4k-reel` | 4K/60 fps y formatos de reel vertical | ✅ | | dcfb226 (4K/60 con nivel AVC 5.2, reel 9:16 4K, zonas seguras, leyenda fuera del foco en vertical) |
| `rutas-infra` | Rutas marítimas, oleoductos y cables submarinos | ✅ | | 91fb638 (510 cables, 1 813 ductos, 9 estrechos, buscar_infraestructura; cables sustituidos por OSM/ODbL en fuentes-libres) |
| `frente-ucrania` | Frente de Ucrania: recuperar (DeepStateMap, decisión del usuario) y búsqueda exhaustiva de fuente libre | ✅ | | 752c477 + excepción aprobada por el usuario el 18-10 (DeepStateMap 17-10-2026; serie oficial libre de contraste; 23 fuentes documentadas) |
| `monumentos-faltan` | Manila, Jartum, Dakar y Miami + revisar piezas con extruirG | ✅ | | eb86e74 (Rizal, Corinthia, Renacimiento Africano, Freedom Tower: 100/100 ciudades) |
| `reel-camara` | Reglas de cámara del modo reel (§7 de REELS-ESPECIFICACION: sujeto centrado, un movimiento por plano) y revisión de los 18 escenarios 9:16 + miniaturas | ✅ | aa4e2af2d120f5d12 | SUBIDO f64a0e9 (planos de cine 9:16, centro y=760, 18 reels revisados, 36 miniaturas; HIMARS 1 de 2,1 s y rótulos lejanos → juez) |
| `reel-maestro` | Fase 1: reel narrativo de 90 s perfecto (cinematografía, tiempos de lectura, plantilla, juez de calidad) | ✅ | | puntos 1 y 3 en main; 2 = reel-camara; 4 (plantilla 90 s + 3 reels) en cuanto se fusione reel-camara; 5 (juez ≥ 9) después |
| `pendientes-3d` | Todo lo pendiente en 3D + barrido de lo que falte | ✅ | a636fe8ca6c752212 | SUBIDO 3396514 |
| `pendientes-3d-2` | Restos de pendientes-3d: escalón de batimetría y lentitud de Starship a gran altura, precisión de Cantón, rumbos, coste de ruedas, determinismo del impacto | ✅ | a800d1cbf46e3d903 | SUBIDO b98ae77 (Starship 179 km 886→69 s, hitos ±10–20 m, ruedas agrupadas, impacto determinista) |
| `pendientes-3d-3` | Lo que quedó de pendientes-3d-2: escalón de batimetría a 156 km, giro de ruedas visible en captura, Torre de Limete 2D a 1674 m, orugas/ejes por encima del 10 % | ✅ | a800d1cbf46e3d903 | SUBIDO 16a7861 (escalón quitado, giro comprobado, Limete; ruedas +10–24 % frente a ruedas fijas: bajar más exige giro en sombreador, para decidir con el usuario) |
| `reel-plantilla` | reel-maestro punto 4: plantilla de 90 s + §6.4 puntos 3–5 + prueba del editor; los 3 reels (Irán, Taiwán, Ucrania) tras incorporar reel-camara | ✅ | aff3e839c30d60c7b | SUBIDO 0e7b726 (plantilla 90 s, revisor §6.4, editor, 3 reels; vídeos a 10 fps interpolados → re-render con GPU) |
| `reel-juez` | reel-maestro punto 5: juez de calidad (rúbrica REELS-CINE §8, ≥ 9 en todo) sobre los 18 reels 9:16 y luego los 3 de 90 s; corrige HIMARS y rótulos lejanos | ✅ | af6fbc74027bc8ff6 | SUBIDO (16/18 reels a 9,0; Taiwán y Frente de Ucrania 8,6; reels de 90 s juzgados REHACER → reel-rehacer) |
| `reel-rehacer` | Aplicar el veredicto del juez: 3 reels de 90 s (cenitales, títulos→cartelas, Okinawa/TSMC, Natanz–Isfahán ×1,4, rutas de Israel, cifras, fuente de Taiwán, Japón) y «Maniobras»/«Bohdana»/TOS-1A en la galería, hasta ≥ 9 | ✅ | af1dae5d1c9ccbb81 | SUBIDO 0c814ac (3 reels de 90 s a 9,0; galería: T-90M al 83 % en frente-ucrania) |
| `ruedas-sombreador` | Giro de ruedas y orugas en el sombreador para bajar las llamadas de dibujo (+10–24 % hoy) | ✖ | | DESCARTADA por el usuario (19-10) |
| `fase2-quick-videos` | Fase 2: repo electric_quick_Videos (opción B) — SOLO cuando todo Electric Eye esté ✅ | ⏳ | | ver docs/fase2/DECISION.md |
| `qa-catalogo-2` | Repetir la prueba final del catálogo + README con lo nuevo | ✅ | | c4f746f (547 piezas ok, 0 pendientes; escenarios 16:9 y 9:16, plantillas, Brasil, rutas, bases verificados; leyenda sin duplicados) |

| `noche-plantillas` | Plantillas al 100 %: naval/elecciones/explicador, reel 90 s ≥ 9, cifras verificadas, prueba de punta a punta | ✅ | | SUBIDO 14061caf (16 plantillas ≥ 9 en 16:9 y 9:16, reel 90 s Taiwán 8→10, revisor: medidas, encuadre vertical, rótulo con su pieza) |
| `noche-estilos` | 5 estilos probados en el editor, leyenda vs Cali, grabado, pesos, «Estilo:» en el chat | ✅ | | SUBIDO 6e2d0436 (selector 50/50, leyenda nunca pisa rótulos, aguada en grabado, coberturas 43→36 MB, «Estilo:» en el chat) |
| `noche-editor` | Repaso del editor: barra, rutas, leyenda viva, vista previa, reintento, Bohdana, rendimiento | ✅ | | SUBIDO 9baac6b5 (desplegables 90/90 con carga, Bohdana, botón de rutas, prueba de reintento, −730 kB al arrancar) |
| `epocas` | Mapas de épocas pasadas: fuentes de fronteras (desde qué año, licencias), selector «Época», plantilla «Imperio que crece» | ✅ | | SUBIDO 3b0f1f63 (selector Época desde 3000 a. C., plantilla Imperio que crece 9,6) |
| `personajes` | Líderes de los siglos XX y XXI: Wikidata + retratos con licencia libre, herramienta «Personaje», plantilla «Perfil de líder» | ✅ | | SUBIDO 84e6db78 (1354 líderes, 1199 retratos libres, Perfil de líder 9,6) |
| `ejercitos-antiguos` | Piezas 3D de época: Antigüedad, Edad Media, Edad Moderna | ✅ | | SUBIDO 7d4be2e6 (26 piezas de época, estandartes, flecha antigua, Cannas) |
| `texturas-pro` | Texturizado profesional de todas las piezas: 1) militar, 2) cohetes, 3) infraestructura civil | ✅ | | SUBIDO da75ea8f (plano de detalle: héroe, holograma, rayos X, HUD IR, PBR) |
| `reels-90-mejorar` | Reels de 90 s Irán y Ucrania a ≥ 9; Elecciones 9:16 | ✖ | | DESCARTADA por el usuario (20-10) |
| `epocas-2` | Pulir épocas: traducir nombres, rótulos pisados, 9:16, año vs fuente, espera del render | ✅ | | SUBIDO 9cd92661 |
| `ingles` | Electric Eye bilingüe (interfaz + vídeos) y repo/README en inglés | 📅 | | PROGRAMADA domingo 25-10 (decisión del usuario); no antes |
| `cifras-fuente` | Cifras verificadas en línea + datos con fuente automática (plataforma) | ✅ | | SUBIDO ee6de0ff (verificación en línea; módulo de datos pendiente) |
| `texturas-pro-2` | Pulir el plano de detalle a nivel AI Telly + plantilla «Ficha técnica» | ✅ | | SUBIDO 00e146f5 (rayos X M61 con tambor y cinta, héroe con cargas) |
| `menu-mas` | Menú «⋯ Más»: 8 botones arreglados + prueba con clic humano | ✅ | | SUBIDO 0402b036 (pendiente aparte: editor bloqueado ~15 s tras la Demo con CPU cargada) |
| `puntos-ruta` | Extremos de ruta como cuadros blancos → puntos rojos animados (vídeo de Tunja) + revisor | ✅ | | SUBIDO a70135ae |
| `arreglos-menores` | Nombres cortados 9:16, tarjeta sobre el país, rótulos de barcos, ficha enorme a zoom 10, barra a 1920, editor lento tras la Demo | ✅ | | SUBIDO 81d97774 (5 de 6; editor lento tras la Demo → plano-detalle-4 punto 5) |
| `texturas-pro-3` | Cerrar el plano de detalle (héroe, holograma, IR, Starship, plantilla Ficha técnica) + tarjeta de personaje sin tapar el país | ✅ | | SUBIDO ee358c4f (héroe 70 %, HUD IR; holograma, rayos X, Ficha técnica pendientes → plano-detalle-4) |
| `plano-detalle-4` | Holograma, rayos X, Starship, plantilla «Ficha técnica» | ✅ | | SUBIDO 0e8685dc (Ficha técnica nota 10) |
| `modo-videojuego` | Aspecto de videojuego en el motor (luz, sombras, texturas, multitudes, animación, cámara) | ✅ | | d81a33a7 (multitudes por formación, órbita del choque a 68°) |
| `batallas` | Plantilla «Batalla histórica»: parte 1 Cannas, parte 2 Gaugamela, Hastings, Waterloo | ✅ | | en main |

Plan de la jornada (por tandas, según los límites de uso): docs/noche/plan-jornada.md

## Modo
- **A (día, por defecto):** máximo 3 agentes a la vez; al terminar uno, entra el siguiente de la cola.
- **D (noche, solo cuando el usuario lo pide):** todas las tareas en paralelo, despertador horario y reanudación
  automática tras agotarse los créditos. Ver la skill.

## Despertador activo
`trig_012SrMLUMZFVXZd2djpk4YnT` (cada hora, desde el 23-12 12:14 UTC; fase 2 · Three.js).
Modo día y noche (20-10): despertador cada hora. Tope 80 % semanal y 1 agente hasta el sábado 24-10 08:00 Bogotá; ese día se quema lo que quede. Plan: docs/noche/plan-semana.md.
## Noche 26→27-10 · Fase 1 (plan: docs/noche/plan-noche-2026-10-27.md)
Despertador activo: ninguno (el de la fusión 29, trig_01S1sWHatbboJUE2p1MUmP77, borrado el 30-11 al subir e81647803)

| Rama | Tarea | Estado | Agente | Commit en main / nota |
|---|---|---|---|---|
| `historia-en` | Batallas que se abren, en JSON, ≥8, por prompt; ejércitos por prompt en formación; Historia EN/ES | ✅ | a5e1a37b524c7b289 | b201bcd2 |
| `personajes-epocas-en` | Personajes, épocas y textos del render EN/ES + prueba de vídeo bilingüe | ✅ | afd3003e311f88d14 | 620767bc (vídeo EN/ES, fotos y años de Wikidata, URSS en 1945, clic de épocas sin bloqueo) |
| `epocas-2026` | Épocas hasta 2026 y botón claro | ✅ | a20b4c98a534345fc | cf802b5f (mapa político del año, ocupados rayados, nombres en la parte visible; prueba-epocas) |
| `mapas-historicos-editor` | P2 fase 1: capa histórica en el editor (globo y plano, navegable, cualquier época del Paleolítico a hoy —1750, 1800, 1945…—, precisa y con fuente; cambio de año por keyframe, chat/MCP, ES/EN) | ✅ | ae65324b13cdde6f9 | a84ecbe7 |
| `qa-fase1` | Recorrido completo EN/ES como el usuario, 3 vídeos reales revisados | 🔍 | | rama `qa-fase1` (sin fusionar): 7 pestañas ES/EN sin errores de consola; reel 90 s, batalla videojuego con órbita del choque y grabación de Objetos revisados; 11 defectos corregidos (textos EN, puente, contraste AA, batalla EN por MCP); abiertos: lectura de rótulos entre cortes en la plantilla de 90 s, estimación sin GPU, banda clara en el horizonte a 68° |

## Fase 1.2 · Cadenas de valor (supply chains) — aprobada 27-10-2026
Módulo «Cadenas de valor»: plantilla reutilizable (mapa + modo esquema), pestaña propia, chat/MCP `cadena_de_valor`, ES/EN,
16:9 y 9:16, cada nodo con fuente oficial (sin fuente no se pinta), piezas con más detalle y texturas.

| # | Cadena | Precisión esperada | % uso semanal estimado | Estado |
|---|---|---|---|---|
| 0 | Plantilla + pestaña + texturas/detalle de piezas | — | 3–4 % | 🔄 rama `cadenas-valor` |
| 1 | Semiconductores (TSMC) | Alta | 1–1,5 % | 🔄 piloto |
| 2 | iPhone (Apple) | Alta | 1 % | 🔄 piloto |
| 3 | Café | Alta | 0,7 % | 🔄 piloto |
| 4 | Uranio | Alta | 0,7 % | ✅ |
| 5 | Minería | Alta | 0,7 % | ✅ |
| 6 | Commodities | Alta | 0,7 % | ✅ |
| 7 | NVIDIA | Alta | 1 % | ✅ |
| 8 | Broadcom | Alta | 1 % | ✅ |
| 9 | Meta (funcionamiento: centros de datos, cables) | Alta/media | 1 % | ✅ |
| 10 | Microsoft | Alta/media | 1 % | ✅ |
| 11 | Google | Alta/media | 1 % | ✅ |
| 12 | Starship (SpaceX) | Media | 1 % | ✅ |
| 13 | Ensamblaje de robots y vehículos Tesla | Media | 1 % | ✅ |
| 14 | Robot Optimus | Baja (pocos datos públicos; «estimado») | 0,7 % | ✅ 59a3a3f5 (marcada «estimado») |
| | **Total** | | **~16–19 %** | |

### Plan de gasto acordado (27-10): hasta 50 % del uso semanal
| Bloque | % | Cómo |
|---|---|---|
| Fase 1.2 · 14 cadenas de valor (incluye detalle y texturas de sus piezas) | 16–19 % | Agente «cadenas-valor»: plantilla + 3 piloto → revisión → 11 restantes en tandas de 3–4 |
| Texturas y detalle del resto del catálogo (militar, monumentos, ciudad, época) | 4–5 % | Agente «texturas-catalogo»: materiales PBR, geometría donde se ve, antes/después por familia |
| Margen para correcciones de revisión | ~1 % | — |
| Tope | 50 % semanal | Lectura de uso en cada hito; a 47 % solo se fusiona y se entrega |

### Añadidos 27-10 (trabajo continuo 24/7, tope 50 % semanal; solo información 100 % fiel con fuente)
| Rama | Tarea | % estimado | Estado |
|---|---|---|---|
| `ferrocarriles-1804-1846` | Ferrocarriles 1804–1846 (GB, EE. UU., Estados alemanes; contexto napoleónico y Congreso de Viena): locomotoras 3D fieles con fuente de museo, red por años, escenario ES/EN | ~4 % | 🔄 |
| `ferrocarril-historia` | Mapa ferroviario del mundo desde 1825 hasta hoy, animado por años (datos libres por país + OpenStreetMap actual; huecos documentados, nunca inventados) | ~4–5 % | 🔄 otro agente en la rama `ferro-huecos` |
| `internet-historia` | Internet desde sus orígenes: cables telegráficos submarinos (1850–), ARPANET 1969, NSFNET, cables de fibra y centros de datos hasta hoy, con fuentes primarias | ~4 % | ✅ 2ea69221 |

### Calendario (hora Bogotá) — tope 50 % semanal hasta la renovación (dom 1-11, 16:00)
| Día | Trabajo | Entrega | % acumulado aprox. |
|---|---|---|---|
| Mar 27 (hoy) | Fusionar carpeta de salidas y L; cadenas: plantilla + 3 piloto (TSMC, iPhone, café); texturas con detalle visible; ferrocarriles 1804–1846 (fuentes y piezas) | Informe 20:00 | 30 % |
| Mié 28 | Revisar y fusionar las 3 cadenas piloto, texturas y ferrocarriles 1804–1846; arrancar cadenas 4–7 (uranio, minería, commodities, NVIDIA) | Informe 8:00 y 20:00 | 36 % |
| Jue 29 | Cadenas 8–11 (Broadcom, Meta, Microsoft, Google); ferrocarril de 1825 a hoy | Informe 8:00 y 20:00 | 42 % |
| Vie 30 | Cadenas 12–14 (Starship, ensamblaje Tesla, Optimus); internet desde sus orígenes | Informe 8:00 y 20:00 | 47 % |
| Sáb 31 | Solo revisión, fusión y entrega final (sin agentes nuevos) | Informe final 20:00 | ≤ 50 % |
| Dom 1-11 | Renovación del uso a las 16:00: se planifica la fase 2 (voz, música, narración EN) | — | 0 % |

### Decisión 27-10 · texturas (opción A)
- Rama `texturas-catalogo` NO se fusiona: efecto de sombreado casi invisible en blindados/buques/aviones y +7–61 % de coste por fotograma.
- Esta semana: las piezas de las cadenas de valor llevan su detalle completo (incluido en la fase 1.2).
- Semana del 2-11 (tras la renovación): detalle real pieza por pieza del resto del catálogo, empezando por blindados (geometría con normales por ángulo de arista, mallas de detalle instanciadas, referencias de Wikimedia Commons), 20 piezas más usadas · 8–15 % del uso semanal.

## Fase 1.3 · Movimientos de ejércitos y choques (antes de la fase 2) — anotada 27-10
Estilo de referencia: los mapas animados de batallas tipo «Kings and Generals» (inspiración de estilo, con recursos y datos propios; nada copiado).
- Desplazamiento de ejércitos por rutas reales (marchas, columnas, flancos), con fechas y fuente por movimiento.
- Choques: frentes que se encuentran, empuje y retroceso, envolvimientos, roturas de línea, retiradas y bajas con cifra y fuente.
- Escala estratégica (campañas por países) y táctica (campo de batalla), sobre la capa histórica del año.
- Unidades de época fieles (piezas de los ejércitos de época y de la fase 1.2), banderas y uniformes de su año.
- Bilingüe ES/EN, 16:9 y 9:16, verificado con capturas y prueba antes de subir.
- Alcance (27-10): ejércitos de TODAS las épocas (Antigüedad, Edad Media, Edad Moderna, napoleónica, guerras mundiales, Guerra Fría y actuales), 100 % fieles con fuente.
- Primer paso de la fase: estudiar a fondo los vídeos de Kings and Generals (análisis de estilo y estructura narrativa, sin copiar contenido) y escribir docs/estilo/batallas-estructura.md: contexto político → fuerzas y mandos → terreno → despliegue → fases del combate → desenlace y consecuencias; ritmo de cámara, escalas, iconografía de unidades, flechas de movimiento, choques y bajas. Esa estructura se vuelve la plantilla de todas las batallas.
- Coste estimado: 8–12 % del uso semanal (plantilla + 1 batalla por época como piloto); se hace tras la fase 1.2, con el uso renovado.
- Ferrocarriles: pendiente para la ronda de detalle de la semana del 2-11: Göltzschtal (pisos de arcos en volumen), Olive Mount (roca, no ladrillo), ténder de John Bull y DeWitt Clinton (con medidas de fuente).

## Fase 3 · Cine realista (10-11, petición del usuario)
Referentes medidos: `referencias/videos/*/ficha.md` y `directives/estilo-cine-realista.md`. Regla madre: simulador de la vida humana.

| Rama | Tarea | Estado | Agente | Nota |
|---|---|---|---|---|
| `blender-cine` | **Blender en el proceso**: Electric Eye dirige (datos, guion, cámara) y Blender renderiza el final en el PC del usuario (RTX 4050 6 GB). Perfil final EEVEE ≤3 s/fotograma (reel 60 s en ≤1,5 h), Cycles solo para planos héroe; `Medir render.bat`; paquete Starship «Necoclí → ISS» (10 s y completo) | 🔄 | sesión 10-11 | Decisión de adoptarlo: tras ver el fotograma lado a lado (referente · navegador · Blender) |
| `espacio-real` | Captura cercana del Super Heavy en la torre, sin nave doble, sin tono salmón, ES y 9:16 | 🔄 | sesión 10-11 | |
| `estilo-luz` | Prueba de perfil de luz + etalonaje cálido y contrastado del hiperreal + relieve con sombras | 🔄 | sesión 10-11 | |
| `cine-graficos` | Títulos de paso ES/EN, rótulos con línea guía en codo, cifras con doble unidad y fuente, ritmo de planos en el juez | ⏳ | | Se lanza en cuanto quede plaza (máx. 3 agentes) |
| `cine-3d` | Sol físico y sombras largas en 3D, desenfoque de cámara, personas a escala, suciedad PBR en el catálogo | ⏳ | | Se decide tras la prueba de Blender (si Blender entra, se hace allí) |

## Domingo 16-11 · estilos a escala de región y ciudad (rutina «Domingo: mejoras de calidad visual»)
| Rama | Tarea | Estado | Agente | Commit en main / nota |
|---|---|---|---|---|
| `estilos-imagen-z10` | 6 estilos de imagen nítidos a z10 (tierra, hipsométrico, coberturas, grabado, realista, documental) | ✅ | | ec3238dd4 (fusión conjunta) |
| `estilos-noche-z10` | Noche a escala de región y ciudad (luces, noche, noche dramática) | ✅ | | ec3238dd4 (fusión conjunta) |
| `estilos-graficos-selva` | calles y minimal fuera de la ciudad (selva, z6–z17) | ✅ | | f21344ba5 (5 altos → 0; relieve 30 m, WorldCover, ríos OSM; queda: calles en la selva más oscura que Liberty, aldeas sin rótulo en minimal) |
| `estilos-z6` | coberturas, grabado y satélite a z6 | ✅ | | f21344ba5 (3 altos → 0; grabado por la pendiente, trama 0,35 → 0,09; queda: grabado menos denso que Baluarte 1893, +41 MB de teselas z6) |
| `mejoras-imagen` | Contraste «lavado» por género en los 16 estilos + noche encendida a z10 (fracción de la ISS) | ✅ | | 199a74ead (~40 LAVADO falsos fuera con 140 referentes; agua de minimal = Positron; Nueva York de noche 2,0 → 7,2 % encendido; queda: atlas/documental de NY a z10 frente a NatGeo, satélite/tierra en la selva ×0,5 de oscuros, noche como puntos ámbar) |
| `pc-juez-golfo` | Juez del PC en UTF-8 + fotogramas a tamaño completo + cuadrícula del golfo solo en la GPU (t17 y t37) | ✅ | | fda435498 (juez UTF-8, fotogramas del PC, agua y costa con muestreadores propios; puerta TODO BIEN, 2 repetidas solas por carga) |
| `cartografia-rotulos` | Aldeas en minimal, hidrografía OSM en los estilos vectoriales, cartografía de Nueva York a z10 frente a National Geographic | ✅ | | d2894ce61 (lugares de OSM, hidrografía y red troncal en las cartas) |
| `foto-noche` | Satélite/tierra en la selva a la luz de la foto real; noche como grano de puntos ámbar/LED a la fracción de la ISS | ✅ | | d2894ce61 (foto con su luz real; noche como grano de farolas) |
| `pulido-final` | Grabado más denso, mar de Nuuk a z17, costes de llama/agua, cámara situada en capa-ataques y ciudad-vida3d, teselas del grabado fuera de git | ✅ | | 3420b81d4 (cámara situada, coste exacto, dem sin tierra falsa, grabado más denso; Nuuk y grabado final pendientes) |
| `starship-vuelo15` | Vuelos reales de Starship con datos con fuente (vuelo 15), regreso de la nave y lanzamiento desde cualquier sitio | ⏸ | | diseño escrito; espera decisión del usuario |
| `nuuk-grabado-marsella` | Franjas del mar de Nuuk a z17 (luz del relieve sobre tierra de NE pintada de mar), grabado con líneas equiespaciadas (Jobard–Lefer), rayas de Marsella minimal z17 (previas) | ✅ | | d75a40de1 (franjas de Nuuk por la luz del relieve, pantalanes de Marsella, grabado Jobard–Lefer); noche-encendido también en d75a40de1 |
| `golfo-gpu-2` | Cuadrícula del golfo que SIGUE en la RTX 4050 (render 5 del PC, f1a4df7af) + hallazgos del juez del PC (23 % repetidos, congelado t56, escala t32, mar t10, relieve t26) | ✅ | 9c278fad6 | causa: el PC sin GEBCO local caía a Terrarium de AWS (agua de SRTM junto a la costa); respaldo NOAA ETOPO 2022. Falta confirmarlo con el render del PC |
| `jarkov-marsella-z17` | Járkov satélite/Tierra z17 (borrón 5,85/5,89 < 6,5) y Marsella minimal z17 (rayas 5,18 > 5) | ✅ | c5a9f7461 | Járkov z17 10,35/10,16; Marsella minimal rayas 4,01 |
| `reel-espacial-cero` | Cero errores en la transición espacial: ESCALA t32, QUEMADO t26, golfo azul marino; juez APROBADO en las 4 variantes | ✅ 67bffc156 (fusión conjunta fusion-23) | | |
| `noche-luz-iss` | Noche de ciudad: fracción encendida, sodio de los tonos medios y grano frente a la ISS, en el navegador | ✅ 67bffc156 (fusión conjunta fusion-23) | | |
| `jarkov-nuuk-real` | Járkov z17 con surcos por parcela y mar de Nuuk como Bing aéreo (juez absoluto) | ✅ e81647803 (fusión conjunta fusion-29) | | Járkov z17 sin pinceladas (borrón de campo calibrado con Esri real), agua de puerto de Tierra con el tono de la foto |
| `render-pc-robusto` | El render del reel termina en el PC (RTX 4050): peticiones sin cola en t40–50, página caída en t30–40, 2.ª página que no debía abrirse | ✅ 67bffc156 (fusión conjunta fusion-23) | | |
| `reel-pc-cierre` | Juez del PC: tasa del MP4 6,5 Mbps, trama del mar t72–74 y nave bajo el panel en t47–48 | ✅ e81647803 (fusión conjunta fusion-29) | | codificador de CPU con QP medido, MAR-TRAMA coherente, nave e ISS fuera de los rótulos, horizonte sin salto; falta el render del PC |
| `noche-blanco` | Blanco de la noche dramática 2,5 % → como ISS035 (6 %) sin placa quemada | ✅ e81647803 (fusión conjunta fusion-29) | | blanco de Midtown como luz (chispas con su mancha): 0,93 × ISS035, Midtown 0,51 × |
| `mapas-z17-grabado` | Marsella minimal z17 sin rayas y grabado con separación como el Baluarte | ✅ e81647803 (fusión conjunta fusion-29) | | Marsella minimal z17 re-medida en 4,02 (ya arreglada); grabado sep 4,75 y largo 23 px |

## Fase 2 · Three.js brutal (23–25-12, petición del usuario del 21-12)
Plan, inventario, fuentes y tabla priorizada: `docs/plan/three-brutal.md`. Tandas de 3 agentes; una fusión conjunta y una puerta por día.

| Rama | Tarea | Estado | Agente | Nota |
|---|---|---|---|---|
| `three-cielo-fisico` | Cielo de Bruneton como luz y reflejo (PMREM) de todas las piezas 3D; fuera RoomEnvironment y degradado | 🔄 | agente (23-12 12:15 UTC) | 23–25-12 · tanda 1 (23-12) |
| `three-humo-suave` | Humo, polvo y vapor fundidos con suelo y fachadas (partículas suaves sin búfer de profundidad) | ✔ listo para fusión (368688b27) | agente (23-12 12:15 UTC) | 23–25-12 · tanda 1 (23-12) |
| `three-movimiento` | Desenfoque de movimiento con N adaptativo, acumulación en coma flotante y jitter subpíxel en las capas 3D | ✔ listo para fusión (c2389f624) | agente (23-12 12:15 UTC) | Obturador de 180° con N adaptativo y coma flotante; opción (coste ×2,19 > ×1,6, no por defecto) |
| `three-nube-despegue` | Nube del despegue como la del IFT-5: encendida por la llama junto a la mesa, sombras y volutas (juez absoluto sobre three-humo-suave) | 🔄 | agente (23-12 13:30 UTC) | 23–25-12 · tanda 1 (añadida) |
| `three-renderer-unico` | Un renderer para las 8 capas 3D del mapa (idéntico byte a byte) + sol y sombra comunes (piezas con el sol real) | ⏳ | | 23–25-12 · tanda 2 (24-12); base de three-sombras-csm |
| `three-materiales-cc0` | Texturas reales CC0 (ambientCG/Poly Haven) con hex-tiling en fachadas, tejados, suelo y metal | ⏳ | | 23–25-12 · tanda 2 (24-12) |
| `three-ao-piezas` | Oclusión ambiental horneada por vértice en las piezas del catálogo + miniaturas | ⏳ | | 23–25-12 · tanda 2 (24-12) |
| `three-sombras-csm` | Cascadas de sombra en planos oblicuos de ciudad | ⏳ | | 23–25-12 · tanda 3 (25-12); requiere three-renderer-unico en main |
| `three-ao-detalle` | AO en pantalla (GTAO/N8AO) en el plano de detalle, hoy a 0 en los 5 perfiles | ⏳ | | 23–25-12 · tanda 3 (25-12) |
| `three-gente-paso` | Personas con ciclo de paso medido en vídeo real (vida de calle y multitudes) | ⏳ | | 23–25-12 · tanda 3 (25-12) |
| `three-tejados` | Tejados con la forma del dato (OSM/Overture roof:shape) | ⏳ | | 23–25-12 · reserva del 25-12 |

## Tanda del 21-12 (fusión conjunta `fusion-21-12`)
| Rama | Estado | Nota |
|---|---|---|
| `midtown-chispas` | ✅ | Midtown con el volumen no residencial de GHSL (blanco ×1,08 de ISS035) |
| `motas-limbo` | ✅ | Limbo sin motas (fwidth) + juez MOTAS-LIMBO + estrellas esperadas en la precarga |
| `grabado-crestas` | ✅ | Crestas en costura y picos en cono con la cima en blanco |
| `readme-publico` | ✅ | README público en inglés, archivos de comunidad, láminas EN |
| `plan-threejs` | ✅ | Plan y encargos del 23–25-12 |
| `jarkov-campo` | ⏸ | Revelado de la foto EOX (`898b70ea9`): Járkov z14 mejora (sin malva), pero el juez absoluto del coordinador lo frena: la selva sale oliva clara (luz 0,29 frente a 0,195 de Esri), Nuuk con rocas amarillas y Járkov z17 lavado (luz 0,47 frente a 0,35). Retomar: limitar el revelado a la croma (no a la luz) o por bioma, y volver a juzgar contra Esri/Bing |
