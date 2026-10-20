# noche-editor · repaso completo del editor y del flujo
Objetivo: comprobar en el editor real (Playwright, tu propio puerto; nunca el 5174) todo lo hecho estos días que no se probó a mano, y corregir lo que falle.
1. Barra superior en anchos 1280, 1440, 1920: nada cortado; menú «⋯ Más»; píldora de render «✅ Listo · MB 📂 ✕».
2. Capa «⇄ Rutas comerciales»: aparece, se quita, sale en el render, en varios mapas.
3. Leyenda viva y vida por guion: elementos solo cuando el guion los nombra (probar historia de Rusia «La ruta que abre el hielo» y 3 más); fuente en una línea pequeña arriba a la izquierda.
4. Vista previa nítida (sin desenfoque) en modo rendimiento.
5. Reintento de render (simular fallo de teselas) y fases en galería.
6. Rótulo Bohdana visible su tiempo completo de lectura (1,25 s) — regla general de lectura.
7. Rendimiento: tiempo de arranque del editor y de la vista previa; optimizar lo que sobre sin cambiar el resultado.
No renderizar vídeos finales (los renderiza el usuario en su PC).
