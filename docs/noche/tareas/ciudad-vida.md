# ciudad-vida · Vida de calle, suelo, agua y árboles
Estándar: docs/noche/estandares/ciudades.md. Mismo veredicto del usuario que ciudad-edificios (la ciudad no es atractiva). Diagnóstico: nada a escala humana, suelo beige vacío, calles como bandas lisas, árboles como bolitas iguales, río sin reflejos.
Tarea (NO toques edificios): módulo propio (p. ej. src/ciudad-vida3d.ts), custom layer Three.js instanciado, solo a zoom de calle (≥ ~15), desde las capas OpenMapTiles transportation, water, waterway, park, landuse, landcover y poi.
1. Tráfico instanciado (coche, taxi, autobús de src/kit-urbano.ts en bajo detalle) en su carril y sentido según la clase de vía, semilla fija, opcionalmente en movimiento determinista con el tiempo del vídeo; taxis amarillos en Nueva York.
2. Calzada: pasos de cebra en cruces, marcas de carril, aceras con bordillo, farolas (encendidas de noche).
3. Agua: reflejo de cielo/edificios, ondas deterministas, muelles; barcos (bateaux-mouches en el Sena, barcazas en ríos anchos).
4. Suelo por landuse/landcover (nunca beige vacío), plazas enlosadas, vías de tren con traviesas.
5. Árboles (mejorar src/arboles3d.ts): especies y tamaños por región (plátano, pino, ciprés, palmera), tono variable, luz y sombra de contacto.
6. Peatones diminutos solo muy cerca. 7. Noche: faros, luces traseras, farolas, reflejos.
8. Rendimiento y determinismo como en ciudad-edificios.
Prueba: Florencia real y París sintético (scripts/ciudades-3d/). Capturas docs/img/ciudad-vida-*.jpg (encuadre del usuario, cruce y río a z16,5, Florencia, noche).
