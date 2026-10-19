# Modo reel: especificación sobre 1080x1920 (9:16)

Fecha de investigación: 2026-10-18. Proyecto: Electric Eye.

## 0. Honestidad sobre las fuentes

- NO se pudo abrir ninguna página oficial de TikTok, Meta ni YouTube. Todas las cifras de zonas seguras vienen de TERCEROS (herramientas y blogs), que citan a las plataformas pero no las enlazan. Se marcan [T] (tercero) o [D] (decisión de diseño de Electric Eye, sin fuente).
- Las plataformas publican zonas seguras sobre todo para ANUNCIOS; para contenido orgánico no hay cifra oficial. [T]
- Los terceros se contradicen (ver tabla 1). Por eso la rejilla usa la UNIÓN conservadora: el margen más grande de las tres plataformas.
- No se encontró ninguna fuente fiable sobre rejilla, leyenda, nº de rótulos ni duración de plano en canales de mapas (Caspian Report, Johnny Harris). Esos apartados son [D] y deben validarse con prueba en móvil real.

## 1. Zonas seguras halladas (1080x1920)

| Plataforma | Superior | Inferior | Lateral | Columna de botones | Tipo de fuente |
|---|---|---|---|---|---|
| TikTok (Socialync, que dice escalar la plantilla de anuncios 720x1280) | 240 | 660 | 120 | 180 px de ancho, desde y=840 | [T] medido |
| TikTok (Poster.ly) | 160 | 480 | 120 | no indica | [T] |
| Reels (Socialync/Hopper: Meta daría % en su Ads Guide) | 14% = 269 | 35% = 672 | 6% = 65 | zona inferior derecha ~40% (Hopper) | [T] cita a Meta |
| Reels (First Pier) | 108 | 320 | 60 izq / 120 der | no indica | [T] |
| Shorts (un comprobador) | 288 | 672 | 48 izq / 192 der | derecha 192 | [T] |
| Shorts (otra guía) | 120 | 300 | 96 der | derecha | [T] |
| Shorts (otra) | 380 | 380 | 60 / 120 | derecha | [T] |
| Universal (picc.co) | área central 900x1400 centrada | | | | [T] |

Unión conservadora adoptada [D]: superior 290, inferior 672 (cubre Reels 35%, Shorts 672 y TikTok 660), lateral izquierdo 120, lateral derecho 120, y 192 a la derecha dentro de la banda de botones (y 840 a 1248).

## 2. Rejilla (px, origen arriba a la izquierda)

El mapa va a sangre completa (0,0)-(1080,1920) como fondo. SOLO el texto, la leyenda y los iconos obedecen la caja segura.

- Caja segura de texto: x 120 a 960, y 290 a 1248 (840 x 958).
- Banda de botones: x 888 a 1080, y 840 a 1248. Ningún texto puede invadirla (a esa altura el borde derecho útil es x=888).
- Franja A, cabecera: y 290 a 470 (180 px). Fecha + título.
- Franja B, mapa y rótulos: y 470 a 1050 (580 px). Centro óptico del sujeto: y=760.
- Franja C, leyenda FIJA: y 1060 a 1200 (140 px).
- Franja D, fuente: y 1206 a 1248 (42 px).
- Prohibido texto en y 0 a 290 y y 1248 a 1920 (solo mapa, degradado oscuro opcional).

## 3. Hueco FIJO de la leyenda

- Rectángulo x 120, y 1060, ancho 760 (hasta x=880, fuera de la banda de botones), alto 140.
- Posición idéntica en TODOS los planos del reel: no se anima, no se mueve, solo cambia su contenido con fundido de 200 ms [D].
- Fondo: negro al 60% de opacidad, radio 16 px, relleno interno 20 px. Contenido: máximo 3 entradas (muestra de color 36x36 + texto 36 px).
- Ningún rótulo, cartela ni elemento del mapa puede cubrir este rectángulo; el motor de colocación lo trata como obstáculo duro.

## 4. Tamaños de letra por tipo de texto

Contexto de fuentes [T]: los blogs de subtítulos (Blitzcut, OpenClip) recomiendan 60 a 75 px como punto óptimo, suelo de 48 a 55 px para subtítulos principales, 36 px como mínimo absoluto y ~7 a 9% de la altura (60 a 80 px). Nada oficial. Los valores siguientes son [D], dentro de esas horquillas cuando el espacio lo permite.

| Tipo | Tamaño | Peso | Notas |
|---|---|---|---|
| Fecha | 40 px | semibold, mayúsculas, tracking +4% | 1 línea, franja A |
| Título | 72 px, interlínea 80 | bold | máx. 2 líneas, máx. 28 caracteres por línea |
| Rótulo (país, ciudad, frente) | 44 px (mínimo 40) | semibold | contorno/halo 6 px o píldora, contraste >= 4.5:1 |
| Cartela (dato con cifra) | cifra 64 px + texto 40 px | bold / regular | caja máx. 520 x 150 px |
| Leyenda | 36 px (mínimo 34) | regular | texto de la leyenda fija |
| Fuente | 22 px | una línea, sin placa, blanco al 70 % con sombra suave; solo nombres («Fuentes: …», «y otras» si no cabe); la lista completa queda en el proyecto | crédito discreto (decisión del usuario, 19-10) |

Nada por debajo de 30 px salvo la línea de fuente (22 px). Trazo de glifo mínimo 4 px a 44 px.

## 5. Reglas de colocación y colisión de rótulos

1. Todo rótulo vive dentro de la franja B y de la caja segura (x 120 a 960; x 120 a 888 si y >= 840).
2. Cada rótulo tiene caja delimitadora con relleno de 16 px. Dos cajas nunca se solapan; separación mínima 24 px.
3. Orden de prioridad al resolver colisión: cartela > rótulo de sujeto principal > rótulos secundarios. El de menor prioridad se desplaza; si no cabe, se descarta (nunca se encoge bajo 40 px).
4. Desplazamiento permitido: hasta 120 px desde el ancla, con línea guía de 3 px si dista más de 40 px del punto.
5. Un rótulo no puede tapar el sujeto principal del plano (el país o frente resaltado); distancia mínima de 24 px.
6. Posiciones candidatas por ancla, en este orden: derecha, izquierda, arriba, abajo.
7. Un rótulo nunca cruza el borde de la caja segura; si el ancla está fuera, el rótulo se ancla al borde con línea guía.
8. Los rótulos aparecen escalonados 150 ms entre sí y permanecen estáticos mientras la cámara no se mueve; con cámara en movimiento se fijan a pantalla, no al mapa, durante el movimiento.

## 6. Máximo de rótulos simultáneos [D]

- Máximo 4 elementos de texto en el mapa a la vez (rótulos + cartelas), sin contar fecha, título, leyenda ni fuente.
- Máximo 1 cartela por plano.
- Máximo 18 palabras de texto en mapa por plano (se lee en 2,5 a 4 s a ritmo móvil).
- Sin fuente de apoyo; es el límite razonable para 580 px de alto con texto de 44 px. Validar con espectadores.

## 7. Reglas de cámara

Origen: mapa horizontal 16:9 (1920x1080). Un recorte vertical 9:16 de esa imagen mide 607x1080 (31,6% del ancho), luego hay que decidir qué región se muestra; el mapa se REENCUADRA, no se reescala entero. Práctica general (no documentada en canales concretos) [D]:

1. Encuadre: el sujeto principal centrado en y=760, ocupando entre 55% y 85% del ancho útil (462 a 714 px de 840).
2. Un país o región alargado en horizontal se muestra rotando 0 grados, con zoom al tramo clave y panorámica de ida; no se gira el mapa por defecto.
3. Zoom máx. 1,5x por segundo entre planos; ease-in-out (cubic) en todo movimiento.
4. Panorámica máx. 25% del ancho de pantalla (270 px) por segundo.
5. Un solo movimiento de cámara por plano (zoom o panorámica, no ambos), salvo el gancho.
6. Duración de plano: 2,5 a 4 s (media 3 s), mínima 2 s [D].
7. Gancho: en t=0 a 2 s ya deben estar visibles el título y un movimiento o cambio visual. TikTok for Business aconseja presentar la propuesta de contenido en los primeros 3 s [T, cita secundaria, no verificada]. Se adopta 2 s por margen.
8. Planos ancla al inicio: arranque con el plano más espectacular (zoom desde el globo o frente en movimiento), no con un plano de contexto.
9. Horizonte/rotación: sin inclinación salvo mapas 3D; en 3D, inclinación máx. 55 grados para que los rótulos de la franja B no se deformen.
10. El encuadre final mantiene la caja segura libre de bordes: ningún borde del mapa (mar vacío o negro) visible en pantalla completa.

## 8. Lista de comprobación automática (qué medir y umbral)

| # | Medición | Umbral |
|---|---|---|
| 1 | Todo rectángulo de texto dentro de x 120 a 960, y 290 a 1248 | 100%, 0 px de exceso |
| 2 | Texto con y entre 840 y 1248 no pasa de x=888 | 0 px de invasión |
| 3 | Tamaño de letra en px sobre 1080x1920 | >= 40 rótulo, >= 36 leyenda, >= 30 fuente |
| 4 | Solape entre cajas de texto (con relleno 16 px) | 0 px2, separación >= 24 px |
| 5 | Posición de la leyenda frente a (120,1060,760x140) | desviación 0 px en todos los fotogramas |
| 6 | Nada del mapa-texto tapa la leyenda | 0 px2 de solape |
| 7 | Elementos de texto en mapa simultáneos | <= 4 (cartelas <= 1) |
| 8 | Palabras de texto en mapa por plano | <= 18 |
| 9 | Contraste texto/fondo medido en fotograma | >= 4.5:1 |
| 10 | Duración de cada plano | 2,0 a 4,5 s |
| 11 | Gancho: título visible y cambio visual en 0 a 2 s | sí, ambos; diferencia de fotograma > 5% entre t=0 y t=2 |
| 12 | Velocidad de panorámica | <= 270 px/s |
| 13 | Factor de zoom por segundo | <= 1,5x |
| 14 | Sujeto principal centrado | centro dentro de +/-80 px de y=760 y +/-60 px de x=540 |
| 15 | Bordes del mapa/negro visibles | 0 px |
| 16 | Líneas de título | <= 2, <= 28 caracteres por línea |
| 17 | Resolución y relación de aspecto de salida | 1080x1920, 9:16 exacto, 30 fps |

Fallos 1 a 8 y 15 bloquean el renderizado; 9 a 14 y 16 avisan. Los umbrales de #7, #8, #10, #12 y #13 son [D] y deben calibrarse tras pruebas en móvil.

## 9. Fuentes

Todas consultadas el 2026-10-18 vía búsqueda web; ninguna es oficial de plataforma.

- Socialync, TikTok safe zones: https://www.socialync.io/tools/safe-zones/tiktok (no abrió en recuperación directa; cifras del resumen de búsqueda)
- Socialync, Instagram Reels: https://www.socialync.io/tools/safe-zones/instagram-reels
- Poster.ly, TikTok: https://www.poster.ly/tools/tiktok-safe-zone-checker
- Poster.ly, YouTube Shorts: https://www.poster.ly/tools/youtube-shorts-safe-zone-checker
- Hopper HQ, Reels 2026: https://www.hopperhq.com/blog/instagram-reel-size/
- First Pier, Instagram: https://www.firstpier.com/resources/instagram-ad-safe-zones
- Adsmurai, safe zones: https://www.adsmurai.com/en/articles/social-media-ad-design-safe-zones-and-templates
- Adapty Post, safe zones 2026: https://adaptlypost.com/blog/social-media-safe-zones-2026-complete-guide
- picc.co, 900x1400 universal: https://explore.picc.co/safe-zone-templates-social-media-videos/
- Billo, Meta Ads safe zones: https://billo.app/blog/meta-ads-safe-zones
- Blitzcut, tamaño de subtítulos: https://blitzcutai.com/blog/best-caption-size-tiktok-2026
- OpenClip, estilo de subtítulos: https://openclip.app/guides/caption-styling-guide
- Teleprompter.com, regla de 3 s en TikTok (cita TikTok for Business): https://teleprompter.com/blog/tiktok-3-second-rule

Lagunas: sin fuente sobre prácticas de canales de mapas en vertical; sin documentación oficial de zonas seguras orgánicas; sin cifras verificadas sobre duración de plano ni nº de rótulos.
