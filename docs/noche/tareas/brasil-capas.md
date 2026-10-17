# brasil-capas · URGENTE: capas que no corresponden sobre Brasil
Captura del usuario (editor, zoom 2, inclinación 58°, Atlántico): sobre Brasil y el Atlántico ecuatorial aparece un
polígono claro de bordes rectos que tapa el relieve y la tierra de Brasil y se extiende sobre el mar (caras planas, aristas
rectas hacia el Caribe y el Atlántico). Brasil debe verse como el resto de continentes, perfecto.
Encontrar la capa culpable (terrazas/batimetría, tierra, relieve, rellenos de país, máscara, regiones, disputados, zona de
algún escenario…), la causa raíz (polígono mal cerrado, orientación de anillos, antimeridiano, simplificación, agujeros,
geometría inválida en los datos de dist/public/data, orden de capas) y corregirla en el origen (script de preparación +
datos regenerados), no con un parche visual. Comprobar que no pasa lo mismo en otros países/zonas (barrido de validez
de geometrías de todas las capas: auto-intersecciones, anillos invertidos, polígonos gigantes). Imágenes antes/después
de Brasil a la misma vista y a 2–3 vistas más (Sudamérica cerca, globo), en 16:9 y 9:16.
