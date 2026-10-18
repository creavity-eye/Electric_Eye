# reel-adaptado · URGENTE: los reels 9:16 no están adaptados al formato
Captura del usuario (editor, Formato «9:16 · Reel», escenario Irán, t=33 s, zoom 4,4): el rótulo «AL UDEID (BARÉIN)» sale
cortado contra el borde izquierdo; la leyenda es diminuta e ilegible; el encuadre es el del horizontal recortado (mapa
desfasado, el foco no está centrado); textos y tarjetas no respetan el ancho ni la zona segura. «Las versiones de reels no
están adaptadas a ese formato, sino desfasadas».
Arreglar en el MOTOR (no escenario a escenario), para cualquier proyecto en 9:16 (y 4:5, 1:1):
1. Ningún rótulo, tarjeta, placa, leyenda o fecha puede salirse del cuadro ni de la zona segura: colocación con colisión y
   ajuste al ancho (partir en líneas, reducir hasta un mínimo legible, o mover al lado libre con línea guía).
2. Tamaños de texto, leyenda y fichas proporcionados al formato vertical (legibles en un móvil: mínimo equivalente a ~28 px
   de alto de letra en 1080×1920 para leyenda, ~40 px para rótulos).
3. Cámara: cada plano en vertical encuadra el MISMO foco que en horizontal (países/objetivos/rutas del plano dentro del
   cuadro útil), recalculando centro y zoom para 9:16, no solo restando zoom.
4. Revisar las 18 versiones 9:16 de la galería (public/escenarios/*.9x16.json) con fotogramas en todos los planos; regenerar
   las que lo necesiten y sus miniaturas. Revisor (revisar_proyecto) debe avisar de cualquier elemento fuera de cuadro/zona.
5. Imágenes antes/después de Irán 9:16 en t≈33 s (la vista de la captura) y de 3 escenarios más.
6. INTERFAZ CORTADA (mismo mensaje del usuario, 18-10): a ~1920 px de ancho la barra superior se sale por la derecha
   (el último botón «Ch…» cortado), el panel derecho y la línea de tiempo no caben, la vista previa 9:16 queda pequeña.
   La interfaz del editor debe caber entera en 1920×1080, 1600×900, 1366×768 y 1280×720: barra superior que se ajusta
   (agrupar/menú «más»), paneles que encogen, nada cortado ni con scroll horizontal. Capturas del editor a esos 4 tamaños.

## Continuación (18-10, tras interrupción): etapas 2 y 3 + auditoría
Etapa 1 (motor de reels) ya en main (e0eaafa). Falta:
- Etapa 2: interfaz completa a 1920×1080, 1600×900, 1366×768, 1280×720 — todas las pantallas (Escenarios/galería, Ciudades,
  Editor, Renders, paneles Trabajos, Abrir, Guardar, Nuevo, Demo, inspector, chat, línea de tiempo): nada cortado ni
  solapado, sin scroll horizontal, barra superior con menú «más» si no cabe. Capturas antes/después.
- Etapa 3: en 9:16 el foco debe ocupar la altura útil (en Irán t≈33 s la mitad inferior quedaba vacía); revisión de los 18
  escenarios 9:16 plano a plano y miniaturas regeneradas.
- Auditoría: antes de corregir, recorre todo lo anterior con ojo de editor profesional y apunta cada defecto en
  docs/diagnosticos/auditoria-visual-2026-10-18.md (dónde, formato, defecto, gravedad, captura); al final, todos corregidos.

## Exigencia del usuario (18-10, 3 capturas .tmp/usuario-reel-65/66/67.png, Irán 9:16 en el editor)
«Las convenciones (leyenda) saltan de un lugar a otro, no se quedan fijas. Ponlas en un lugar seguro para TikTok e
Instagram. Los textos tampoco se adaptan (salen cortados: «EZBOLÁ», «A: CAE ASAD (DIC. 2024)» pisando «MILICIAS EN IRAK»).
Que no dependa de mí. El reel es una especialidad distinta al horizontal: configuración propia. No lo arruines.»
→ MODO REEL dedicado (no una adaptación del horizontal):
- Leyenda FIJA durante todo el vídeo en un hueco reservado de la zona segura (se quita la elección de hueco por plano de
  la tarea 4K: en vertical la leyenda no se mueve nunca); el mapa se encuadra dejando libre ese hueco.
- Rejilla vertical fija de 9:16: franja superior (fecha/título), franja central (mapa y rótulos), franja inferior
  reservada (leyenda + fuente) por encima de la interfaz de TikTok/Instagram/Shorts.
- Rótulos: siempre enteros dentro de la franja central; si no caben, se parten, encogen hasta un mínimo legible o se
  convierten en cartela apilada; jamás se solapan entre sí (colisión real con medida del texto).
- Comprobación automática que falle si cualquier texto sale cortado, se solapa o la leyenda cambia de posición entre planos.
- Verificar en el EDITOR (vista previa) y en el render, en Irán y los 18 escenarios.
