# pendientes-3d-2 · lo que pendientes-3d dejó sin cerrar

Partes del informe de pendientes-3d (commit 3396514 en main). Cierra cada punto con prueba e imagen; lo que solo se
pueda comprobar con GPU, déjalo medido aquí y marcado «a medir en el PC».

1. **Starship, batimetría lejana:** escalón con forma de tesela en las bandas de batimetría lejanas a 156 km
   (`docs/img/p3d-despues-starship-alto-17_5.jpg`). Encuentra la causa (nivel de detalle/zoom de tesela mezclado en el
   plano lejano) y quítalo. Antes/después.
2. **Starship a 179 km tarda ~25 min por fotograma en SwiftShader** (a 156 km, ~3 min). Perfila (qué capa o pasada se
   dispara: plano lejano, sombras, teselas de relieve, niebla) y corrige la causa. Mide antes y después.
3. **Precisión de Cantón:** `src/hitos-precision.ts` es generado; regenéralo con su script para que la Torre de Cantón
   (posición corregida en f8c7d79) no quede con 800 m de margen.
4. **Rumbos:** de los 94 monumentos con rumbo 0, orienta los que tengan dirección conocida y verificable (fachada
   principal documentada, eje de la escalinata, foto aérea de fuente libre). Torres de planta redonda: se quedan en 0 y
   se dejan marcadas como «simétricas». Madre Patria y noria del Prater: decide con la fuente más fiable y deja nota.
5. **Coste de las ruedas:** mide con `npm run medir-3d` (o el banco equivalente) las ~12 llamadas de dibujo extra por
   vehículo con ruedas. Si pasa de un 10 % en una columna de 20 vehículos, agrúpalas (instancias/fusión de geometría).
6. **Determinismo del impacto en ciudad:** el edificio elegido no debe depender del encuadre del primer fotograma.
   Elige el edificio con la huella OSM más cercana al blanco (por datos, no por lo que esté cargado en pantalla) y
   comprueba que dos renders con encuadres distintos dan el mismo edificio.

Cierre: docs/img/p3d2-*.jpg, verificar.mjs TODO BIEN, informe con tabla y lo que queda «a medir en el PC».
