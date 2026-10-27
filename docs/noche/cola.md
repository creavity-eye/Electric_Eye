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
| `reel-maestro` | Fase 1: reel narrativo de 90 s perfecto (cinematografía, tiempos de lectura, plantilla, juez de calidad) | ⏳ | | puntos 1 y 3 en main; 2 = reel-camara; 4 (plantilla 90 s + 3 reels) en cuanto se fusione reel-camara; 5 (juez ≥ 9) después |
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
| `modo-videojuego` | Aspecto de videojuego en el motor (luz, sombras, texturas, multitudes, animación, cámara) | ⏳ | | tras ejercitos-antiguos |
| `batallas` | Plantilla «Batalla histórica»: parte 1 Cannas, parte 2 Gaugamela, Hastings, Waterloo | 🔄 | | parte 1 en marcha |

Plan de la jornada (por tandas, según los límites de uso): docs/noche/plan-jornada.md

## Modo
- **A (día, por defecto):** máximo 3 agentes a la vez; al terminar uno, entra el siguiente de la cola.
- **D (noche, solo cuando el usuario lo pide):** todas las tareas en paralelo, despertador horario y reanudación
  automática tras agotarse los créditos. Ver la skill.

## Despertador activo
Modo día y noche (20-10): despertador cada hora. Tope 80 % semanal y 1 agente hasta el sábado 24-10 08:00 Bogotá; ese día se quema lo que quede. Plan: docs/noche/plan-semana.md.
## Noche 26→27-10 · Fase 1 (plan: docs/noche/plan-noche-2026-10-27.md)
Despertador activo: trig_017Z6UPk9gR3K47GZkPBr4CK · entrega trig_01S7kCxpgdBBTLq2NefUq9Rr (13:00 UTC)

| Rama | Tarea | Estado | Agente | Commit en main / nota |
|---|---|---|---|---|
| `historia-en` | Batallas que se abren, en JSON, ≥8, por prompt; ejércitos por prompt en formación; Historia EN/ES | 🔄 | aff57c6effa210ebc | |
| `personajes-epocas-en` | Personajes, épocas y textos del render EN/ES + prueba de vídeo bilingüe | ✅ | afd3003e311f88d14 | 620767bc (vídeo EN/ES, fotos y años de Wikidata, URSS en 1945, clic de épocas sin bloqueo) |
| `epocas-2026` | Épocas hasta 2026 y botón claro | ✅ | a20b4c98a534345fc | cf802b5f (mapa político del año, ocupados rayados, nombres en la parte visible; prueba-epocas) |
| `mapas-historicos-editor` | P2 fase 1: capa histórica en el editor (globo y plano, navegable, cualquier época del Paleolítico a hoy —1750, 1800, 1945…—, precisa y con fuente; cambio de año por keyframe, chat/MCP, ES/EN) | 🔄 | ae65324b13cdde6f9 | pedido del usuario 27-10 |
| `qa-fase1` | Recorrido completo EN/ES como el usuario, 3 vídeos reales revisados | ⏳ | | tras las 3 anteriores |
