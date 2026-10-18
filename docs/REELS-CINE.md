# Lenguaje cinematográfico para reels de mapas (1080x1920, 90 s)

Fecha de investigación: 2026-10-18. Proyecto: Electric Eye. Complemento de `docs/REELS-ESPECIFICACION.md` (en adelante ESPEC): NO lo contradice. Todo umbral de ESPEC (caja segura, leyenda fija, 4 elementos de texto, 18 palabras por plano, plano de 2,0 a 4,5 s, zoom <= 1,5x/s, panorámica <= 270 px/s, inclinación <= 55 grados, un movimiento por plano, sujeto en y=760) manda sobre este documento.

## 0. Honestidad sobre las fuentes

Etiquetas: **[F]** = hay fuente con URL (sección 12); **[F-2]** = la cifra sale de un resumen de búsqueda o de un tercero que cita la fuente primaria, que NO se pudo abrir; **[C]** = criterio de Electric Eye, sin fuente; hay que validarlo con espectadores en móvil real.

- WebFetch no pudo abrir (fallo DNS) ni la guía inglesa de Netflix ni las directrices de la BBC. Esas cifras son [F-2].
- No existe fuente fiable sobre cuántos segundos dura un plano ni qué rejilla usan canales de mapas como Caspian Report o Johnny Harris (ya lo decía ESPEC §0). Toda la gramática de planos de mapa de aquí es [C] apoyada en principios generales de montaje [F].
- Lo medible con fuente sólida es poco: velocidad de lectura (Brysbaert 2019), prioridad de criterios de corte (Murch), tendencia de longitud de plano (Cutting), contraste (WCAG) y duraciones de movimiento de interfaz (Material).

## 1. Principios de montaje que gobiernan todo [F + C]

1. Prioridad de decisión en cada corte (Murch, «Regla de seis»): emoción 51 %, historia 23 %, ritmo 10 %, trayectoria de la mirada 7 %, plano bidimensional de pantalla 5 %, espacio tridimensional 4 %. Los porcentajes son del propio Murch y él mismo los presenta como orientativos; sirven como ORDEN de sacrificio: si hay conflicto, se cede primero el espacio 3D y se protege la emoción/historia. [F-2: nofilmschool, premiumbeat]
2. Aplicación al mapa [C]: «emoción» = tensión o sorpresa del dato; «historia» = cada plano responde una pregunta que dejó el anterior; «trayectoria de la mirada» = el sujeto del plano siguiente aparece donde ya miraba el ojo (centro y=760 de ESPEC §7.1).
3. Un plano = una idea = un movimiento = una lectura. Si hace falta dos movimientos, son dos planos (ESPEC §7.5).
4. La longitud media de plano en el cine ha bajado de 8-10 s (años 60) a 3-4 s (2005) según un resumen divulgativo [F-2], y la serie de Cutting et al. (2010, 2011) documenta la tendencia a planos más cortos [F]. Ese rango (3-4 s) coincide con el 2,5 a 4 s de ESPEC §7.6, pero no prueba nada para reels de mapas: es solo contexto.

## 2. Parámetros de cámara: definiciones

Para que el motor y el juez hablen igual:

- **Zoom relativo (Z)**: Z = 1,00 es el plano general del reel (el sujeto ocupa el 55 % del ancho útil de 840 px, es decir 462 px, límite inferior de ESPEC §7.1). Z = 1,54 lo lleva al 85 % (714 px). Más de Z = 1,54 solo en `detalle`, donde el sujeto es un fragmento (frontera, ciudad) y no el país completo.
- **Inclinación (pitch)**: grados respecto a la vertical; 0 = cenital (mirada al suelo), máximo 55 (ESPEC §7.9).
- **Rumbo (bearing)**: 0 = norte arriba. Por defecto 0 (ESPEC §7.2). Solo `orbita` lo cambia.
- **Duración** en segundos, incluida la entrada y salida de la curva; plano entre 2,0 y 4,5 s (ESPEC §7.6 y #10).
- **Curva**: `ease-in-out cubic` = cubic-bezier(0.65, 0, 0.35, 1) por defecto (ESPEC §7.3). Variantes [C]: `salida-suave` (0, 0, 0.2, 1) para llegadas con asentamiento; `entrada-suave` (0.4, 0, 1, 1) solo para salidas. Las duraciones de movimiento «enfático» de Material (200 ms salida, 400 ms entrada, 500 ms movimiento en pantalla) son el único dato con fuente sobre curvas largas/cortas [F-2]; aquí se escalan a cámara [C].
- **Profundidad de campo (DoF)**: simulada por desenfoque gaussiano de lo que no es sujeto, en px de radio sobre 1080x1920; 0 = todo nítido. Rango de trabajo 0 a 10 px; por encima, los rótulos del fondo pierden legibilidad [C]. Con inclinación >= 35 grados se añade un degradado de desenfoque «tilt-shift» arriba y abajo de la franja B (el sujeto queda nítido en el plano focal) [C].
- **Velocidades límite**: zoom <= 1,5x/s; panorámica <= 270 px/s (ESPEC #12, #13). Valores recomendados de esta guía están por debajo, a propósito: el límite es el techo, no el objetivo.

## 3. Biblioteca de planos con parámetros [C]

Todos mantienen el sujeto en (x=540, y=760) al final del movimiento (ESPEC #14). «Z ini → Z fin» es el zoom relativo. Rack = cambio de foco.

| Plano (nombre del motor) | Función narrativa | Z ini → fin | Inclinación | Rumbo | Duración | Curva | DoF fondo (px) | Movimiento único |
|---|---|---|---|---|---|---|---|---|
| `plano_general` | Situar: país/región entera, qué parte del mundo | 1,00 → 1,08 (empuje lento) | 0 a 20 | 0 | 3,0 a 4,5 | ease-in-out cubic | 0 | Empuje de 8 % |
| `plano_medio` | Sujeto + vecinos que explican el conflicto | 1,25 → 1,40 | 15 a 35 | 0 | 2,5 a 4,0 | ease-in-out cubic | 2 a 3 en lo que no es sujeto | Empuje o panorámica corta (<= 150 px/s) |
| `detalle` | Un punto: ciudad, estrecho, base, frontera | 1,80 → 2,40 | 25 a 45 | 0 | 2,0 a 3,5 | salida-suave | 4 a 6 | Empuje de 33 % |
| `cenital` | Geometría pura: frentes, áreas, rutas, cifras | 1,00 → 1,20 | 0 | 0 | 3,0 a 4,5 | ease-in-out cubic | 0 | Empuje o panorámica horizontal <= 120 px/s |
| `picado` | Dominio/amenaza: ver el territorio «desde arriba» con relieve y 3D | 1,15 → 1,35 | 40 a 55 | 0 a +-10 | 3,0 a 4,5 | ease-in-out cubic | 3 a 5, más tilt-shift | Basculación (la inclinación varía <= 10 grados) |
| `orbita` | Revelar volumen 3D (columnas, relieve): máximo 1 por reel de 90 s | 1,25 constante | 40 a 55 constante | ±25 a lo largo del plano, <= 8 grados/s | 3,5 a 4,5 | lineal con 0,4 s de arranque suave | 3 | Solo rumbo |
| `zoom_in` | Acercar del contexto al foco; «aprieta» la tensión | 1,00 → 1,60 | 0 a 30 | 0 | 3,0 a 4,5 | ease-in-out cubic | 0 → 5 (desenfoque crece al final) | Zoom <= 1,3x/s |
| `zoom_out` | Revelar escala: lo local es parte de algo mayor | 1,80 → 1,00 | 20 → 0 | 0 | 3,0 a 4,5 | ease-in-out cubic | 5 → 0 | Zoom <= 1,3x/s |
| `rack_focus` | Cambiar la atención del sujeto A al B sin mover cámara | 1,30 fijo | 20 a 40 | 0 | 2,5 a 3,5 | ease-in-out; cruce de foco entre 40 % y 70 % del tiempo | A: 0 → 8; B: 8 → 0 | Solo el foco |
| `travelling` | Seguir una ruta/frente de A a B | 1,35 fijo | 20 a 40 | 0 (la ruta se orienta con el camino, no con el mapa) | 3,0 a 4,5 | ease-in-out; velocidad constante en el tramo central | 2 | Panorámica <= 200 px/s |

Reglas de uso:

- Zoom in/out: usar `zoom_in` para ir de causa a lugar (tensión creciente) y `zoom_out` para ir del lugar al sistema (consecuencia, escala). No encadenar dos del mismo sentido: el tercero se percibe como mareo [C].
- Un `plano_general` o `cenital` estático a Z constante no se admite: con ESPEC §7.5 hay un movimiento por plano; el empuje de 8 % evita la imagen congelada.
- `detalle` y `rack_focus` son los únicos planos que pueden tener DoF > 5 px.
- `orbita`: el rumbo no puede dejar un rótulo ilegible; los rótulos van fijos a pantalla durante el movimiento (ESPEC §5.8). Máximo 1 por reel.
- `picado`: respeta el tope de 55 grados de ESPEC §7.9. A pitch > 45 los rótulos de la franja B se acercan a la deformación: preferir cartelas planas en pantalla.
- Cambio de plano a plano: no cambiar a la vez Z, pitch y rumbo en más de dos de los tres (evita saltos «imposibles») [C].
- El foco se usa como puntuación: desenfocar lo accesorio ANTES de que aparezca el texto del sujeto, no después [C].

## 4. Estructura de 90 s, con segundos [C]

Referencia de ritmo: 28 planos de media 3,2 s. Todos los textos respetan la sección 6 y la caja segura de ESPEC. «T» = título; «Ct» = cartela; «R» = rótulo; «Av» = aviso.

| Bloque | Segundos | Planos | Intención | Cámara recomendada | Texto | Carga de información |
|---|---|---|---|---|---|---|
| 1. Gancho | 0,0 a 3,0 | 1 (3,0 s) | Promesa/pregunta; imagen más espectacular | `zoom_in` desde el globo o frente en movimiento; diferencia > 5 % entre t=0 y t=2 (ESPEC #11) | T (<= 8 palabras) en t=0,2 s; fecha | Una sola idea |
| 2. Contexto | 3,0 a 18,0 | 5 (3,0 s) | Dónde y por qué importa | `plano_general` → `plano_medio` → `cenital` → `plano_medio` → `detalle` | 1 R por plano; 1 Ct | 2 datos máximo |
| 3. Desarrollo | 18,0 a 58,0 | 12 (media 3,3 s) | Mecánica del asunto: frentes, rutas, cifras, actores | Alternar `cenital` / `plano_medio` / `detalle` / `travelling`; 1 `picado`; 1 `orbita` | 1 a 3 R y 1 Ct por plano | Una novedad por plano; Ct cada 2-3 planos |
| 4. Giro | 58,0 a 72,0 | 4 (3,5 s) | Lo que cambia la lectura: contradicción, dato inesperado | `zoom_out` (revelar escala) y `rack_focus` (cambio de sujeto); pausa visual de 0,5 s antes (menos texto) | Av/Ct de máximo impacto | Un solo hecho; el plano más calmado precede al giro |
| 5. Consecuencia | 72,0 a 82,0 | 3 (3,3 s) | Qué implica | `plano_medio` → `cenital` → `zoom_out` | 1 R + 1 Ct | 1 dato |
| 6. Cierre y CTA | 82,0 a 90,0 | 2 (4,0 s) | Conclusión y llamada | `plano_general` con empuje lento (el mismo encuadre que el gancho, cierra el bucle) | Frase de cierre (<= 8 palabras) + CTA (<= 6 palabras) | Sin datos nuevos |

Hitos por segundo (fotogramas a 30 fps): gancho listo t=0,2 s; título legible a t=0,8 s; primer dato a t=3 s; segundo dato a t=6 s; no hay planos de 4,5 s antes de t=10 s (arranque rápido); la mayor pausa visual cae en t=56 a 58 s (antes del giro); el cierre arranca a t=82 s y el último segundo es estático salvo el empuje. [C]

Las 5 etapas del encargo son: gancho (0 a 3 s), desarrollo (3 a 58 s = contexto + desarrollo), giro (58 a 72 s), cierre/CTA (72 a 90 s = consecuencia + cierre). Se detallan en 6 filas para el motor.

Variante de 60 s (si se pidiera): multiplicar tiempos de contexto/desarrollo por 0,55 y mantener gancho (3 s) y cierre (6 s) [C].

## 5. Ritmo de corte [F + C]

- Longitud media por bloque: gancho 3,0 s; contexto 3,0 s; desarrollo 3,3 s; giro 3,5 s; consecuencia 3,3 s; cierre 4,0 s. Rango permitido por plano: 2,0 a 4,5 s (ESPEC #10).
- Curva de ritmo: «rápido-sostenido-respiro-rápido-respiro». Desviación estándar de duraciones <= 0,6 s para no parecer arbitrario; ningún par de planos consecutivos con diferencia > 1,5 s salvo antes del giro [C].
- Cortar en la pausa de la voz o en el pulso de la música, con tolerancia de 2 fotogramas (66 ms) [C]. Con música a 100 BPM (pulso 0,6 s) los planos de 3,0 y 3,6 s son 5 y 6 pulsos; con 110 BPM (0,545 s), 6 pulsos = 3,27 s [C, aritmética].
- Murch: el ritmo pesa el 10 % de un corte; cede ante la emoción y la historia [F-2]. Si un dato necesita 4,2 s de lectura, el plano dura 4,2 s aunque rompa el pulso.
- Regla de las dos sacudidas: nunca dos cambios fuertes (corte + cambio de Z > 0,5 + texto nuevo) en menos de 1,0 s [C].
- Bucle: el último fotograma enlaza con el primero (mismo encuadre general) para repetir sin salto [C].

## 6. Tiempos de lectura [F + C]

### 6.1 Datos con fuente

- Lector adulto en inglés, lectura silenciosa: 238 wpm en no ficción (3,97 palabras/s), 260 wpm en ficción; horquilla habitual 175 a 300 wpm. Metaanálisis de 190 estudios y 18 573 participantes. Brysbaert, 2019, Journal of Memory and Language 109. [F]
- Lectura en voz alta: 183 wpm (3,05 palabras/s), 77 estudios. [F]
- BBC (directrices de subtitulado): 160 a 180 wpm recomendado (2,67 a 3,0 palabras/s), aproximadamente 0,3 s por palabra (4 palabras = 1,2 s). [F-2]
- Netflix, inglés: máximo 20 caracteres/s adultos y 17 niños; máximo 2 líneas de 42 caracteres; los espacios y la puntuación cuentan. [F-2] Netflix, materiales suplementarios: duración mínima 5/6 s (0,833 s) y máxima 7 s por subtítulo. [F-2]
- Otras lenguas de la guía de Netflix usan 13 a 22 cps según el idioma (chino 9, coreano 12): la velocidad depende del idioma. [F-2] El español no tiene cifra propia hallada; se asume la del inglés + 10 % de tiempo por palabras más largas [C].

### 6.2 Modelo de duración

duración = t_base + palabras / v, limitada entre mín. y máx.; con palabras = nº de palabras (una cifra con unidad cuenta como 2); t_base = tiempo para localizar el texto y empezar a leer; el fundido de entrada y salida (200 ms) NO cuenta como tiempo de lectura (se suma aparte).

La lectura en el mapa compite con el mapa (el ojo salta entre texto y cartografía), por eso las velocidades son más lentas que la lectura sostenida de 238 wpm: se usa 160 a 180 wpm de la BBC como techo y menos para texto numérico [C].

| Tipo de texto | Palabras típicas | v (pal./s) | t_base (s) | Mínimo (s) | Máximo (s) | Observaciones |
|---|---|---|---|---|---|---|
| Fecha | 1 a 3 | 3,0 | 0,5 | 1,5 | 4,5 | Entra con el título; puede permanecer todo el plano |
| Título | 3 a 8 (<= 2 líneas x 28 caracteres) | 3,0 | 0,8 | 2,0 | 4,5 | Visible en t=0 a 2 s (ESPEC §7.7) |
| Rótulo (país, ciudad, frente) | 1 a 3 | 3,5 | 0,5 | 1,2 | 4,0 | Escalonado 150 ms entre rótulos (ESPEC §5.8); sin hacer esperar: no entra después de 70 % del plano |
| Cartela (cifra + texto) | 4 a 10 | 2,5 | 1,0 | 2,0 | 4,5 | La cifra se lee en 0,8 a 1,2 s; las cifras de 5 o más dígitos tardan más: +0,3 s [C] |
| Subtítulo / narración en pantalla | 4 a 9 por línea; <= 2 líneas | 2,8 (170 wpm) | 0,3 | 1,0 (Netflix pide 0,83 s) | 4,5 (Netflix permite 7 s; en un plano de 4,5 s no cabe más) | <= 28 caracteres por línea y <= 20 cps con espacios [F-2/C] |
| Aviso (advertencia, aclaración) | 5 a 12 | 2,5 | 1,0 | 2,0 | 4,0 | Un aviso por plano; no coincide con cartela [C] |
| Leyenda (fija) | 1 a 3 entradas de 1 a 3 palabras | 3,5 | 0,5 | 2,0 por contenido | Todo el plano | Cambia con fundido de 200 ms; no se anima (ESPEC §3) |
| Fuente | 3 a 6 | no se exige leer | 0 | 1,5 | Todo el plano | Nunca cuenta como «texto a leer» |
| CTA final | 3 a 6 | 3,0 | 0,8 | 2,5 | 5,0 (se admite sobre el último plano del bloque) | Está en la caja segura |

Ejemplos (cálculo a partir del modelo [C]):

- Título de 6 palabras: 0,8 + 6/3,0 = 2,8 s (dentro de 2,0 a 4,5).
- Cartela «2 400 km de frontera»: 4 palabras contando la cifra como 2 → 1,0 + 4/2,5 = 2,6 s.
- Aviso de 10 palabras: 1,0 + 10/2,5 = 5,0 s → supera el máximo de 4,0: recortar a 8 palabras (4,2 s) y limitar a 4,0 s, o dividir.
- Rótulo de 2 palabras: 0,5 + 2/3,5 = 1,07 → sube al mínimo, 1,2 s.

### 6.3 Presupuesto por plano

Plano de 3,0 s con subtítulo: 0,3 + n/2,8 <= 3,0 - 0,4 (fundidos) → n <= 7 palabras a leer. Por eso, el texto que HAY QUE LEER (título + cartela + aviso + subtítulo) es <= 9 palabras en un plano de 3 s y <= 12 en uno de 4,5 s [C]. El tope de 18 palabras de ESPEC §6 solo es defendible si el resto son rótulos de 1 palabra que se reconocen sin leerse.

### 6.4 Comprobación para el revisor

1. Cada texto: duración >= mínimo de su tipo (si no, «dura menos de lo que tarda en leerse»).
2. Cada texto: duración <= máximo de su tipo (si no, «sobra»; el aviso lo mide el revisor).
3. Duración del texto <= duración del plano + 0,5 s solo si el texto sigue en el plano siguiente con la misma función.
4. Palabras que hay que leer por plano (título + cartela + aviso + subtítulo) <= 9 en 3 s (escalar: 3 pal./s x segundos disponibles, menos 1 s).
5. Texto nuevo no entra en los últimos 0,8 s de un plano (no da tiempo a leerlo) salvo el del siguiente plano si el corte lo hace persistir.

## 7. Jerarquía tipográfica [F + C]

Tamaños de ESPEC §4 (no se cambian). Esta sección añade el ORDEN de atención y reglas de uso.

| Nivel | Elemento | Tamaño / peso (ESPEC) | Cuándo es el foco | Reglas de esta guía |
|---|---|---|---|---|
| 1 | Título | 72 px bold, interlínea 80, <= 2 líneas, <= 28 caracteres por línea | Gancho y giro | Un solo título en pantalla; sin título en medio del desarrollo |
| 2 | Cifra de la cartela | 64 px bold | Dato clave del plano | Una cifra por plano; unidades en 40 px regular |
| 3 | Rótulo | 44 px semibold, mín. 40 | Reconocer sujeto | Mayúscula inicial; sin versalitas; halo 6 px o píldora |
| 4 | Fecha | 40 px semibold, mayúsculas, tracking +4 % | Contexto temporal | Siempre en la misma franja A |
| 5 | Texto de cartela | 40 px regular | Explica la cifra | <= 8 palabras |
| 6 | Leyenda | 36 px regular | Consulta | Posición fija (ESPEC §3) |
| 7 | Fuente | 30 px, 80 % opacidad | No se lee en el visionado | Mínimo absoluto (ESPEC §4) |

- Razón entre niveles contiguos >= 1,2 (72/64 = 1,125 se compensa con la diferencia de peso y posición: título en franja A, cifra en franja B) [C].
- Un solo foco de atención por plano: el elemento más grande no debe competir con otro de nivel contiguo en la misma zona; si coinciden título y cartela, el título se retira (fundido de salida) antes de que entre la cartela [C].
- Contraste texto/fondo >= 4,5:1 (ESPEC #9). WCAG 2.2 SC 1.4.3 exige 4,5:1 para texto normal y 3:1 para texto grande (>= 24 px regular o 18,66 px negrita) [F-2]; se mantiene 4,5:1 siempre porque el fondo del mapa cambia. La cifra de 64 px y el título de 72 px podrían pasar con 3:1, pero NO se baja el umbral de ESPEC.
- Longitud de línea <= 28 caracteres (título) y <= 28 (subtítulo) frente a los 42 de Netflix, porque 840 px a 44 px dan unos 30 caracteres [C].
- Cifras tabulares (misma anchura) para que no «baile» la cifra al animarla [C].
- Aparición: título en fundido de 200 ms; rótulos con deslizamiento de <= 24 px y fundido de 200 ms, escalonados 150 ms (ESPEC §5.8); cifra con contador de <= 0,6 s [C].
- Orden de lectura: de arriba abajo y de izquierda a derecha; el texto nuevo aparece en el sentido en que el ojo ya iba [C].

## 8. Transiciones [C, con fuentes parciales]

| Transición | Cuándo | Duración | Observaciones |
|---|---|---|---|
| Corte directo | Por defecto, entre planos con la misma idea | 0 | Murch: la mayoría de los cortes son invisibles si respetan emoción e historia [F-2] |
| Corte con continuidad de zoom (match-cut de escala) | `zoom_in` → `detalle`; `zoom_out` → `plano_general` | 0 | El sujeto del plano siguiente está en el mismo punto (540, 760) |
| Fundido cruzado | Cambio de tema o de bloque (contexto → desarrollo, giro → consecuencia) | 300 a 500 ms | Duraciones de movimiento «estándar» de Material: 300 ms; «enfático» 400 a 500 ms [F-2] |
| Fundido de texto | Entrada/salida de todos los textos y de la leyenda | 200 ms (ESPEC §3) | No cuenta en el tiempo de lectura |
| Desenfoque-a-enfoque | Entre `rack_focus` y el siguiente plano | 400 ms de foco | Ver sección 3 |
| Pausa visual (negro o mapa sin texto) | Antes del giro (t=56 a 58 s) | 0,5 s | Subraya el giro [C] |
| Fundido a negro | Solo al final si no hay bucle | 400 ms | Normalmente se prefiere el bucle |
| NO USAR | Barridos, deslizamientos, giros 3D, transiciones de plantilla | | Compiten con la cámara y rompen «un movimiento por plano» |

Reglas: máximo 3 fundidos cruzados en 90 s; el movimiento de cámara del plano que sale continúa hasta el corte (sin parar antes de la transición); texto y leyenda nunca cruzan una transición sin su propio fundido [C].

## 9. Sonido y música (ritmo de corte) [C + F-2]

- Sin fuente específica para mapas. Principios: voz clara primero, música unos 12 a 18 dB por debajo de la voz mientras habla [C]; los reels se ven sin sonido, así que NINGUNA información crítica va solo en audio: todo lo que la voz dice y es esencial también aparece en pantalla [C].
- Efectos (whoosh, golpe) en los cortes de giro, no en todos; 1 efecto cada 8 s como máximo [C].
- Silencio de 0,5 s antes del giro.

## 10. Rúbrica de 0 a 10 para el juez de calidad

Instrucciones: el juez es un agente distinto del que produce. Para cada dimensión: aplicar las comprobaciones automáticas (ESPEC §8) y revisar fotogramas (mínimo 1 por plano más 3 por segundo en el gancho). La nota de la dimensión se toma del tramo cuyas condiciones se cumplen todas; NO se redondea al alza. Las dimensiones 1 a 6 coinciden con las del encargo del reel; la 7 es opcional.

Nota global = media ponderada: legibilidad 20 %, ritmo 15 %, cinematografía 20 %, claridad del mensaje 20 %, zonas seguras 15 %, 3D 10 %. Aprobado: global >= 9,0 Y ninguna dimensión < 9,0. Bloqueo: si falla cualquier comprobación 1 a 8 o 15 de ESPEC §8, zonas seguras <= 4 y global <= 6, sin discusión.

### 10.1 Legibilidad (20 %)

| Nota | Condiciones (todas) |
|---|---|
| 10 | Cada texto cumple el mínimo y máximo de su tipo (§6); contraste >= 4,5:1 en todos los fotogramas medidos; tamaños >= ESPEC #3; nunca hay más de 9 palabras a leer en 3 s; ningún texto entra en los últimos 0,8 s del plano |
| 9 | Igual, con <= 1 texto que dura entre 80 y 100 % de su mínimo |
| 7 | 2 a 3 textos cortos de tiempo o con contraste 3 a 4,5:1 en algún fotograma |
| 5 | Hay textos que no se alcanzan a leer en un visionado normal, o tamaño < 40 px en rótulos |
| 3 o menos | Texto ilegible, tapado por el mapa, o < 30 px |

### 10.2 Ritmo (15 %)

| Nota | Condiciones |
|---|---|
| 10 | Todos los planos en 2,0 a 4,5 s; media 3,0 a 3,6 s; desviación <= 0,6 s; estructura de §4 con tolerancia de +-2 s; pausa antes del giro; respeta la regla de las dos sacudidas; los cortes caen en pausas de voz o pulsos (+-66 ms) |
| 9 | Igual, con 1 plano fuera de rango (<= 0,3 s) o 1 corte fuera de pulso |
| 7 | Media entre 2,6 y 4,0 s; 2 o 3 desvíos |
| 5 | Monótono (todos los planos iguales) o con un plano > 5 s |
| 3 o menos | Dos o más planos < 1,5 s o ritmo caótico |

### 10.3 Cinematografía (20 %)

| Nota | Condiciones |
|---|---|
| 10 | Cada plano tiene función (§3) y UN movimiento; sujeto en y=760 +-80 y x=540 +-60; variedad: al menos 5 tipos de plano en 90 s; no se repiten 3 planos seguidos del mismo tipo; zoom in/out alternados con sentido narrativo; DoF solo donde se justifica; velocidades dentro de ESPEC #12 y #13 con margen del 20 % |
| 9 | Igual, con 1 plano mal encuadrado (<= 120 px) o 1 repetición |
| 7 | Hay un movimiento doble sin justificar, o menos de 4 tipos de plano |
| 5 | El encuadre no sigue al sujeto o hay saltos de escala sin continuidad |
| 3 o menos | Movimientos mareantes (zoom > 1,5x/s o rumbo > 8 grados/s) o bordes de mapa visibles |

### 10.4 Claridad del mensaje (20 %)

| Nota | Condiciones |
|---|---|
| 10 | Un espectador que ve el reel sin sonido puede decir, en una frase, qué ocurre, dónde, cuándo y por qué importa; gancho con promesa clara en 0 a 2 s (ESPEC #11); cada plano aporta 1 idea nueva; el giro se percibe; cierre sin información nueva; fuentes visibles |
| 9 | Falla una de las cuatro preguntas (qué/dónde/cuándo/por qué) pero se deduce del contexto |
| 7 | El giro no se entiende a la primera o hay planos redundantes |
| 5 | El espectador no sabe de qué va tras 15 s |
| 3 o menos | Datos sin fuente, cifras que contradicen el mapa o el título |

### 10.5 Zonas seguras (15 %)

| Nota | Condiciones |
|---|---|
| 10 | Cumple 100 % de ESPEC §8 #1 a #8, #15 y #16: 0 px de exceso; leyenda fija a 0 px de desviación; banda de botones libre; separación >= 24 px entre cajas; 17 de 17 comprobaciones |
| 9 | #1 a #8 y #15 a 0 px; 1 aviso en #9 a #14 o #16 |
| 7 | #1 a #8 y #15 a 0 px; 2 a 3 avisos |
| 5 | Excesos <= 12 px en un texto |
| 3 o menos | Texto fuera de caja, en banda de botones, o cubriendo la leyenda (bloqueo: global <= 6) |

### 10.6 3D (10 %)

| Nota | Condiciones |
|---|---|
| 10 | Inclinación <= 55 grados; los rótulos no se deforman; la profundidad ayuda a leer (columnas, relieve) y no tapa texto; sin parpadeo ni cruces de geometría; DoF coherente con el plano focal; el 3D se usa en la parte que lo justifica |
| 9 | Igual, con una anomalía menor en <= 3 fotogramas |
| 7 | 3D decorativo (no aporta) o sombras/textura que se ven artificiales |
| 5 | El 3D tapa información o deforma rótulos |
| 3 o menos | Inclinación > 55 grados, parpadeo, geometría rota |
| N/A | Si el reel es sólo 2D, se reparte el 10 % entre cinematografía (5 %) y legibilidad (5 %) |

### 10.7 Formato de la devolución del juez

1. Tabla: dimensión, nota, evidencia (segundo y fotograma).
2. Lista de correcciones ordenada por impacto: [plano / segundo] → causa → cambio exacto (parámetro y valor).
3. Veredicto: APROBADO / REHACER; el productor reitera hasta que todas las dimensiones sean >= 9.
4. Se prohíbe aprobar con «pendientes»: lo detectado se corrige en la misma ronda.

## 11. Mapeo con las comprobaciones de ESPEC

| Aspecto de esta guía | Comprobación automática de ESPEC |
|---|---|
| Duración de plano | #10 |
| Velocidad de panorámica | #12 |
| Zoom por segundo | #13 |
| Sujeto centrado | #14 |
| Bordes de mapa | #15 |
| Texto en el mapa | #7 y #8 |
| Contraste | #9 |
| Tiempos de lectura (§6) | NUEVA: dura >= mín. y <= máx. por tipo |
| Función de cada plano (§3) y estructura (§4) | NUEVA (la evalúa el juez) |
| Pausa antes del giro y 3 fundidos máximo | NUEVA (juez) |

## 12. Fuentes (consultadas el 2026-10-18 vía búsqueda web)

- Brysbaert, M. (2019). How many words do we read per minute? A review and meta-analysis of reading rate. Journal of Memory and Language 109: https://www.Gwern.net/doc/psychology/linguistics/2019-brysbaert.pdf
- Resumen en la BPS: https://www.bps.org.uk/research-digest/most-comprehensive-review-date-finds-average-persons-reading-speed-slower
- Netflix, guía de subtítulos suplementarios y mercadotecnia (mínimo 5/6 s, máximo 7 s): https://backlothelp.netflix.com/hc/en-us/articles/115000239632-Timed-Text-Style-Guide-Supplementals-Marketing-Assets
- Netflix, guía rumana (17 y 13 cps), hindi (22 y 18), chino simplificado (9 y 7), coreano (12 y 9): https://backlothelp.netflix.com/hc/en-us/articles/220294068-Romanian-Timed-Text-Style-Guide ; https://backlothelp.netflix.com/hc/en-us/articles/115003196707 ; https://backlothelp.netflix.com/hc/en-us/articles/215986007-Chinese-Simplified-Timed-Text-Style-Guide ; https://backlothelp.netflix.com/hc/en-us/articles/216001127
- Netflix, cómo se mide la velocidad (espacios y puntuación cuentan): https://backlothelp.netflix.com/hc/en-us/articles/115001352212-How-is-reading-speed-measured-Do-punctuation-and-spaces-count
- Inglés 20 cps / 42 caracteres / 2 líneas, solo vía terceros (la guía inglesa no se pudo abrir): https://www.3playmedia.com/?p=15170
- BBC Subtitle Guidelines, 160 a 180 wpm, solo vía terceros: https://clevercast.com/bbc-subtitling-guidelines ; https://convertaudiototext.com/blog/subtitle-styling-best-practices
- Murch, Regla de seis: https://nofilmschool.com/2016/11/6-rules-good-cutting-according-oscar-winning-editor-walter-murch ; https://www.premiumbeat.com/blog/when-and-where-to-make-the-cut-inspired-by-walter-murchs-in-the-blink-of-an-eye/ ; https://www.theseus.fi/handle/10024/341190
- Cutting, DeLong, Nothelfer (2010), Attention and the Evolution of Hollywood Film, Psychological Science: https://pmc.ncbi.nlm.nih.gov/articles/PMC3485803/ ; resumen: https://www.sciencedaily.com/releases/2010/02/100223121435.htm
- Material Design, duración y curvas: https://m1.material.io/motion/duration-easing.html ; https://api.flutter.dev/flutter/material/Easing-class.html
- WCAG 2.2, SC 1.4.3: https://www.w3.org/WAI/WCAG22/UNDERSTANDING/ ; https://tabnav.com/academy/wcag/success-criterion-1.4.3
- Zonas seguras (contexto adicional a ESPEC §9): https://www.remotion.dev/elements/overlays/social-safe-zones/ ; https://moda.app/resources/sizes/instagram-reel ; https://houseofmarketers.com/guide-to-safe-zones-tiktok-facebook-instagram-stories-reels/

Lagunas declaradas: sin cifra oficial de duración de plano en reels ni en canales de mapas; sin cifra de lectura en español para texto superpuesto en mapas; sin estudio sobre retención de reels cartográficos. Todo [C] debe calibrarse con una prueba de lectura con 5 espectadores en móvil.
