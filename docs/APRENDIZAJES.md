# Aprendizajes permanentes de Electric Eye

Reglas que salieron de errores reales. Se aplican a TODA historia (chat, plantilla, MCP, galería, agentes) y las hace
cumplir la verificación automática cuando es posible. Cada error nuevo que señale el usuario se corrige en general
(nunca solo para un mapa) y se añade aquí.

| # | Regla | De qué error salió |
|---|---|---|
| 1 | Nada se queda fijo sin motivo: país, rótulo, ruta, zona, ficha o capa viven solo en los tramos del guion que los tratan | «Rusia» realzado todo el reel del Ártico (19-10) |
| 2 | La leyenda (convenciones) solo muestra lo que se ve y es relevante en ese plano; nunca una entrada de algo fuera de cuadro | Pastilla «Rusia» con Japón en pantalla; «Irán» sobre Líbano (19-10). Se mide por identidad (los elementos de cada entrada), nunca por parecido de color: la ruta azul «era» el gris de Rusia. Toda pieza declara su `bando`; sin él, solo cuenta para una fila hecha a mano de su misma familia de color (servidor/bandos-leyenda.mjs) |
| 3 | Todo texto en pantalla dura al menos su tiempo de lectura (servidor/lectura.mjs) | Rótulo T-90M 1,7 s de 2,1 s; HIMARS 1 s de 2,1 s |
| 4 | Fuentes en una línea pequeña arriba a la izquierda; la lista completa queda en el proyecto | Caja de fuentes enorme bajo la leyenda (19-10) |
| 5 | Zonas seguras oficiales de TikTok/Meta: nada de texto en la columna de botones (x ≥ 780 desde y 840) | Zona de TikTok más estrecha que la de terceros |
| 6 | Solo fuentes de datos libres y exactas; cifra sin fuente no sale | Regla del usuario |
| 7 | La vista previa no baja su resolución (modo rendimiento recorta detalle, no píxeles) | Editor borroso (19-10) |
| 8 | Barra superior: nada se corta; «Chat» y «Exportar» siempre visibles | «Vídeo listo…» empujaba Exportar (19-10) |
| 9 | Una capa que se pone con un botón se ve al instante, también con el editor parado en 0 s | Rutas comerciales invisibles al pulsar (19-10) |
| 10 | Los vídeos finales los renderiza el usuario con su GPU; los agentes entregan proyectos y hojas de fotogramas | Render por software, ~16 s por fotograma |
