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
