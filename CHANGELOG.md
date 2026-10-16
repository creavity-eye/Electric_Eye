# Historial de cambios

Electric Eye se actualiza solo (el icono hace `git pull` al abrirse). Aquí está lo que ha ido cambiando, de lo más
reciente a lo más antiguo.

## 2026-10-16 · Render más rápido y borrador rápido

- **El mapa se dibuja una sola vez por fotograma** (antes 4–5 veces, y 15–40 al cambiar de plano): mientras llegan
  teselas el mapa prepara los datos pero no pinta. Sin transiciones de 300 ms en los fundidos de épocas y capas temáticas,
  y sin reenviar al mapa datos que no han cambiado. Los fotogramas del vídeo salen idénticos píxel a píxel; medido sin
  tarjeta gráfica, cada fotograma tarda 4–5 veces menos y el arranque, 4 veces menos.
- **Borrador rápido** (botón junto a «Exportar vídeo» y `borrador` en `exportar_video`): 720p, ≤ 30 fps, sin desenfoque
  de movimiento ni supermuestreo, para revisar la pieza antes del render final. Se guarda como «Título · borrador N.mp4».
- La estimación del tiempo de render separa las medidas del motor anterior (más lento) y las de los borradores.
- `scripts/perfil-render.mjs`: qué se lleva el tiempo de cada fotograma (página del render con `?perfil=1`).

## 2026-10-14 · Épocas y frentes con datos

- **Fronteras por época** (1914, 1920, 1938, 1945, 1956, 1960, 1994) con nombres en español: elemento `epoca`, `epoca` en
  el proyecto y en países y territorios. Transición animada entre dos años (fundido cruzado de fronteras y rótulos).
- **Frente con datos**: territorio ocupado de Ucrania en cuatro fechas (DeepStateMap) que avanza de una a otra, con línea
  de frente fina y dentado sutil; Ucrania con Crimea (`dejure`).
- **Rótulo de fecha**, **leyenda de bandos** automática y **etalonaje de archivo** (sepia suave, grano mínimo).
- Herramientas MCP `epoca` y `frente_con_datos`. Datos y licencias GPL-3.0 en `public/data/historico/`.

## 2026-10-12 · Tierra de noche, relieve nítido y MapLibre 6

- **Estilo "Tierra de noche (luces)"**: mosaico Black Marble de la NASA (VIIRS 2016, el último global sin nubes
  servido en abierto) y luces propias de las ciudades según su población (funcionan sin conexión).
- **Apagón** (`apagon`): las luces de un país se apagan con fundido y pueden volver.
- **Relieve nítido** al acercar (nivel 7) y un solo nivel de detalle en pantalla: las montañas no "se mueven".
- **MapLibre 6.13**: elimina la vulnerabilidad crítica que avisaba `npm audit`.
- Arranque limpio, trabajos guardados en su propia carpeta con fecha (`salidas/trabajos/`), panel **Trabajos**,
  logo propio, sin avisos DEP0190.

## 2026-10-10 · Piezas 3D, cámara de documental y equipo de agentes

- **Modelos con proporciones reales** (Nimitz, Arleigh Burke, Virginia, VLCC, portacontenedores, granelero, carro tipo
  Abrams, caza tipo F-35, Apache, MQ-9, Shahed-136, misil), con sus colores reales y uso sobrio (máx. 6 a la vez).
- **Equipo de agentes** en el chat: guionista, verificador, camarógrafo y control de calidad con rúbrica de 5
  criterios; informe de calidad al terminar. Hoja de contactos para revisar la pieza entera.
- **Mapa de situación** (globo en una esquina), **cifras animadas**, estelas de barcos, piezas 3D en una sola pasada.

- **Modelos 3D de verdad** (Three.js) sobre el mapa, con luz y sombra: tanque, destructor, portaaviones, submarino,
  petrolero, portacontenedores, caza, helicóptero, drones (cuadricóptero, ala fija, Shahed, enjambre) y misil. Las
  fichas hexagonales y las peanas también son piezas 3D.
- **Render con la tarjeta gráfica**: comprueba que el navegador dibuja con la GPU y, si cae a software, prueba otra
  configuración. Pide la tarjeta potente y el codificador de vídeo por hardware. El chat dice qué tarjeta se usó.
- **Planos de cámara** (`planos_de_camara`): establecer, acercar, alejar, órbita, deriva y seguir ruta, con límites de
  velocidad. La cámara nunca se queda muerta tras la última toma.
- **Foco** (oscurece todo menos la historia), **tramas** (zonas en disputa o con guerrilla) y **tráfico marítimo**
  (decenas de barcos 3D por un corredor, en ambos sentidos). Resplandor en las rutas.
- Drones, unidades que viajan por rutas, flechas de ataque en 3D.
- Recortes de archivo en marco de televisor antiguo y gráficos de barras.
- Relieve fijo y mar en terrazas, como los mapas de Caspian Report (se acabó el "hervor" al acercar la cámara).
- Peanas con soldados de pie y unidades blancas con banderita.

## 2026-10-09 · Chat dentro del editor y render en segundo plano

- **Chat con Claude dentro de Electric Eye**, con tiempo, modificaciones y tiempo de render.
- **Render en segundo plano** ("encargar y olvidar"): no hace falta tener la pestaña abierta.
- **Control de calidad** de cada vídeo (saltos y parpadeos) y `scripts/analizar-video.py`.
- Cámara continua (grúa de cine), desenfoque de movimiento opcional, fotograma de calentamiento.
- Siluetas propias, flechas de ataque, tipografía Oswald e Inter.
- Reel (9:16) y horizontal (16:9) con zona segura.
- Instalador para Windows, icono que se actualiza solo, arranque robusto (puertos ocupados, discos D:).
- El editor se recarga solo cuando hay una versión nueva.

## 2026-10-08 · Primera versión

- Editor de mapas animados con cámara por keyframes y exportación MP4.
- Estilos Atlas 3D (a partir de la ingeniería inversa de Caspian Report), Realista, Documental y otros.
- Conector MCP para dirigir el editor desde Claude.
