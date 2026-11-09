# UX 1 · Editor (rama `ux-editor`)
Objetivo: que el editor se sienta profesional, claro y sin fricción para hacer un reel de mapa, en ES y EN.
Alcance: barra superior (pestañas, fps, zona segura, formato, Exportar vídeo, menú «⋯ Más»), panel de elementos y pistas, inspector de cada tipo (país, ficha, ruta, zona, texto, columna 3D, plano de detalle, espacio), línea de tiempo, vista previa y exportación.
Método:
1. Recorre la app con Chromium real (render y editor) a 1280, 1440 y 1920 px, y en 9:16. Capturas en docs/img/ux-editor/antes-*.png.
2. Lista los problemas con criterio de UX (jerarquía visual, alineación, espaciado, contraste AA, estados vacíos, foco y teclado, textos cortados, idioma mezclado, botones sin efecto, flujos con pasos de más). Prioriza por impacto.
3. Corrige todo lo detectado con cambios generales (CSS por tokens, componentes), sin romper pruebas: barra, idioma, menú «Más», nombres tapados.
4. Capturas después (docs/img/ux-editor/despues-*.png) y tabla antes/después. Añade o amplía pruebas para lo que arregles.
