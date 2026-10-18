# reel-maestro · Fase 1: el mejor reel narrativo de mapas posible (MVP de 90 s)
Orden del usuario (18-10): «perfecciona al 100 % la creación de reels narrativos, pensado en 90 s: zonas seguras, letras,
texturas, duración de cada texto para que se lea lo que se debe leer, líneas, animaciones, 3D, mapas, avisos; claros,
concisos, que se entiendan. Domina el arte: foco/desenfoque, planos medios, zoom in/out, cenitales, toda la
cinematografía. Revisa, investiga, resuelve, testea hasta tener el mejor reel y MVP de reel posible».
Base ya en main: modo reel (docs/REELS-ESPECIFICACION.md, src/reel.ts, scripts/comprobar-reel.mjs).

Equipo (cada uno con su encargo y su rama; el coordinador revisa e integra):
1. **Investigación de lenguaje cinematográfico para reels de mapas** → docs/REELS-CINE.md: gramática de planos (general,
   medio, detalle, cenital, picado, travelling, órbita, zoom in/out, rack focus/desenfoque), ritmo por segundos en 90 s
   (gancho 0–3 s, desarrollo, giro, cierre/CTA), tiempo de lectura (palabras por segundo por tipo de texto, con fuente),
   jerarquía tipográfica, transiciones, sonido/ritmo de corte. Solo fuentes reales citadas; lo que sea criterio, marcado.
2. **Motor de cámara cinematográfica en 9:16** (src): biblioteca de planos con nombre (`plano_general`, `plano_medio`,
   `detalle`, `cenital`, `orbita`, `zoom_in`, `zoom_out`, `rack_focus` con profundidad de campo) que el chat/MCP y el
   editor pueden pedir; curvas de movimiento suaves; un movimiento por plano; sujeto centrado (§7).
3. **Tiempos de lectura automáticos**: cada texto (título, cartela, rótulo, subtítulo, aviso) dura en pantalla lo que
   tarda en leerse (mínimo y máximo por número de palabras), y el revisor avisa si algo dura menos o sobra.
4. **Plantilla de reel narrativo de 90 s** (estructura gancho–contexto–desarrollo–giro–cierre) + 3 reels de muestra
   completos (Irán, Taiwán, Ucrania) renderizados en 1080×1920, revisados fotograma a fotograma.
5. **Juez de calidad** (agente distinto del que produce): puntúa cada reel con una rúbrica (legibilidad, ritmo,
   cinematografía, claridad del mensaje, zonas seguras, 3D) y devuelve correcciones; se itera hasta nota ≥ 9 en todo.
Cierre: docs/img/reel-maestro-*.jpg/gif, vídeos en docs/video/ (≤ 8 MB), README sección «Reels».

## Pendientes heredados de reel-lectura (para los puntos 4–5)
Automatizar §6.4 puntos 3–5 de REELS-CINE: texto que no cruce de plano sin motivo, tope de palabras por plano, nada de
texto nuevo en los últimos 0,8 s. Probar el editor en navegador (botón «Duración de lectura», aviso del inspector).
