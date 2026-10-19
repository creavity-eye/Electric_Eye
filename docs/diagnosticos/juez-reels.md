# Juez de calidad de los reels 9:16 (19-10-2026, modo nocturno)

Juez distinto del productor (rama `reel-juez`). Rúbrica: docs/REELS-CINE.md §10 (la que el encargo llama «§8»): seis
dimensiones de 0 a 10, aprobado con media ponderada ≥ 9 y ninguna dimensión < 9, sin redondear al alza.

## Método

- **Fotogramas**: `scripts/juez-reel.mjs` (nuevo) pinta en el RENDER (render.html, el motor de exportación) tres
  fotogramas por plano (inicio + 0,15 s, mitad y final − 0,15 s) y monta una hoja con las guías de la rejilla (franja B,
  tolerancia del centro óptico). Además mide cada segundo qué rótulos están en pantalla (`window.eeTextosReel`) y a qué
  distancia de su punto (`desvio`, nuevo en src/capas.ts): un rótulo falla si se ve menos del 90 % de su vida útil (la que
  pinta src/capas.ts, recortada a los cortes, menos fundidos) o si queda de media a más de 120 px de su punto (§5.4).
  `scripts/revisar-reel-camara.mjs --tres` hace lo mismo sin medir. `window.eeFotos` (src/render.ts) pinta varios
  fotogramas con un solo mapa: ~10× más rápido que un `eeFoto` por fotograma (40 s cada uno con la máquina cargada).
- **Estructura**: duraciones de plano, tipos de plano e inclinación leídos de la cámara de cada proyecto.
- Las hojas viven en `.tmp/juez-antes/` y `.tmp/juez-despues/` (no versionadas); las representativas, en docs/img/juez-*.jpg.

## Lo que encontré (antes) y cómo se corrigió

| # | Problema (evidencia) | Causa | Corrección |
|---|---|---|---|
| 1 | Rótulos «fantasma» a media opacidad durante buena parte de su tiempo: HIMARS en Frente de Ucrania (se veía ~1 s de 2,1, a t = 14,1 s al 37 %), Hezbolá/Milicias/Hutíes en Irán, Crimea en Ucrania 2026 | `vidaEnPlanos` (src/geo.ts) corta la vida de un elemento al corte de cámara si acaba < 1 s después; los cortes de ritmo del reel caían justo ahí | generar.mjs: si el recorte deja el rótulo por debajo de su tiempo de lectura (servidor/lectura.mjs), primero se adelanta su entrada dentro del plano y, si no cabe, se alarga hasta el corte siguiente |
| 2 | Rótulo lejos de su ficha: HIMARS a 0,3°, TOS-1A a 180–227 px, Leopard 2 a 45 km, Okinawa a 3° de la isla, VII Flota a 4,7° del portaaviones, Kajovka a ~90 km de la presa | colocación a mano en el guion para esquivar choques | generar.mjs: en 9:16 el rótulo de una ficha (emparejado por nombre y tiempo) va justo debajo de ella; el motor de rótulos lo aparta con línea guía si choca. Kajovka, bajo la diana de la presa; Torgau, bajo las hileras (estaba 2° al norte). Okinawa y VII Flota se quedan donde estaban: más cerca de lo que nombran, el encuadre se corre y Okinawa pisa el nombre de TAIWÁN (revisión de la galería). `v.junto: false` para los casos en que debajo no cabe (Leopard 2 a la izquierda de su ficha, Bohdana encima, Sky Bow III bajo el segundo lanzador) |
| 3 | Título de cierre «KILÓMETRO A KILÓMETRO» encima de la cifra «≈ 117 mil km²» (Frente de Ucrania, 30,6–33,8 s): solape de cajas = bloqueo de zonas seguras | la regla «la cifra entra cuando se va el título» solo miraba títulos de arriba | generar.mjs: con un título de cierre, primero la cifra con su tiempo de lectura y después el título |
| 4 | Rótulos descartados por el motor (nunca en pantalla): Leopard 2, Novorosíisk, Sky Bow III, Maniobras (Taiwán) | sitio sin hueco libre a ≤ 120 px | reubicados (Novorosíisk queda solo en 16:9: el puerto está fuera del cuadro vertical) |
| 5 | Malaca en el borde izquierdo y su rótulo a 290 px de su punto (El mundo en 2026) | encuadre del plano de Asia | centro del plano vertical [107,5, 12] |
| 6 | Cortes de ritmo como saltos de imagen (mismo encuadre girado ±20°): 1c→2a de casi todos los reels | `adaptarCamaraReel` parte los planos largos con un giro de rumbo | se quedan (ver «Decisiones») |
| 7 | Solo 3 tipos de plano en 8 reels; todos acababan con el mismo empuje lento | | cierre en `zoom_out`; un reel sin órbita convierte un trozo de ritmo en órbita suave (12°, ≤ 5°/s). Los 18 tienen ahora 4 tipos |

## Decisiones (con criterio, por escrito)

- **Cortes de ritmo: se quedan, con el giro de ±20°.** Partir los planos de 6 s en dos de 3 s es lo que pide §7.6 y da
  el ritmo de 3 s de media. Probé a cambiarlos por un corte de ESCALA (mismo centro, ×1,41 más abierto: match-cut de
  REELS-CINE §8), que se lee mejor que girar el mismo encuadre; pero la colocación de los rótulos de toda la galería está
  afinada para los encuadres girados y el cambio descolocaba 13 rótulos (13 avisos de la revisión de la galería: rótulos que
  pisan el nombre de su país, se pisan entre sí o caen bajo la leyenda). Con ±20° el corte cumple la horquilla de 15–45° que
  exige el propio revisor de cortes y la regla de no cambiar más de dos de zoom/inclinación/rumbo. El corte por escala
  queda como propuesta para cuando se recoloquen esos 13 rótulos. Probé también cerrar ×1,41 en vez de abrir: dejaba planos
  de un solo color (el Pacto de Varsovia llenando el cuadro en URSS contra EE. UU.).
- **Inclinación 50–55°: se queda.** Los rótulos son placas de cara a la cámara (`text-pitch-alignment: viewport`), así que
  no se deforman a 55°; el relieve y las piezas 3D (carros, lanzadores, buques) solo se leen con perspectiva: a 20–35° las
  fichas parecían pegatinas. Lo que cuesta es el horizonte del globo en los planos muy abiertos (El mundo, URSS contra
  EE. UU.), que cae en la franja prohibida de arriba (y < 290): sin texto, se acepta.

## Notas (rúbrica §10; antes = rama main 688d99c; después = esta rama)

L = legibilidad (20 %), R = ritmo (15 %), C = cinematografía (20 %), M = claridad del mensaje (20 %), Z = zonas seguras
(15 %), 3D (10 %). «medido» = hoja de 3 fotogramas por plano y medición de rótulos en el render; «estructura» = solo
cámara y tiempos (sin hoja de antes de ese reel).

| Reel | Antes L/R/C/M/Z/3D → global | Después L/R/C/M/Z/3D → global | Evidencia después |
|---|---|---|---|
| Frente de Ucrania | 7/9/9/9/**4**/9 → ≤ 6 (bloqueo: título sobre cifra) | **7**/9/9/9/9/9 → 8,6 (pendiente: Bohdana) | medido antes y después; HIMARS, Leopard 2 y TOS-1A junto a su ficha y enteros (docs/img/juez-frente-ucrania-*.jpg) |
| Irán | 7/9/9/9/9/9 → 8,6 | 9/9/9/9/9/9 → 9,0 | medido; Hutíes y Milicias ya no se funden en el corte (docs/img/juez-iran-*.jpg) |
| China contra EE. UU. | 9/9/7/9/9/9 → 8,6 | 9/9/9/9/9/9 → 9,0 | medido; 3 → 4 tipos de plano |
| El mundo en 2026 | 7/9/7/9/9/9 → 8,2 | 9/9/9/9/9/9 → 9,0 | medido; Malaca dentro del cuadro, 0 rótulos con fallo |
| URSS contra EE. UU. | 9/9/7/9/9/9 → 8,6 | 9/9/9/9/9/9 → 9,0 | medido; 3 → 4 tipos |
| Taiwán | — /9/9/9/9/9 | **7**/9/9/9/9/9 → 8,6 (pendiente) | medido; «Maniobras» no salía nunca (0/4 s) → en mar libre (docs/img/juez-taiwan-maniobras-despues.jpg) |
| Bloqueo de Taiwán | — /9/9/9/9/9 | 9/9/9/9/9/9 → 9,0 | medido; «Sky Bow III» no salía nunca → bajo el 2.º lanzador, con su lectura (docs/img/juez-bloqueo-taiwan-skybow-despues.jpg) |
| Guerra Fría 1945 | — /9/7/9/9/9 | 9/9/9/9/9/9 → 9,0 | medido; Torgau a 125 px → bajo las hileras (docs/img/juez-guerra-fria-1945-torgau-despues.jpg); 3 → 4 tipos |
| Ucrania 2026 | — /9/9/9/9/9 | 9/9/9/9/9/9 → 9,0 | medido; Novorosíisk (fuera del cuadro, 0/3 s) solo en 16:9; Kajovka bajo su diana |
| Ucrania 1945 | — /9/7/9/9/9 | 9/9/9/9/9/9 → 9,0 | medido; 3 → 4 tipos |
| Guerra Fría 1991 | — /9/7/9/9/9 | 9/9/9/9/9/9 → 9,0 | medido: 0 rótulos con fallo; 3 → 4 tipos |
| URSS 1991 | — /9/7/9/9/9 | 9/9/9/9/9/9 → 9,0 | medido: 0 rótulos con fallo; 3 → 4 tipos |
| Primera Guerra Mundial | — /9/7/9/9/9 | 9/9/9/9/9/9 → 9,0 | medido: 0 rótulos con fallo; 3 → 4 tipos |
| Ormuz y la flota | — /9/9/9/9/9 | 9/9/9/9/9/9 → 9,0 | medido: 1 rótulo a 63 px con línea guía (dentro de §5.4) |
| Vietnam 1956 | — /9/7/9/9/9 | 9/9/9/9/9/9 → 9,0 | estructura + revisión de la galería; 3 → 4 tipos (hoja después pendiente) |
| Segunda Guerra Mundial | — /9/9/9/9/9 | 9/9/9/9/9/9 → 9,0 | estructura + revisión de la galería (hoja después pendiente) |
| Corea en llamas | — /9/9/9/9/9 | 9/9/9/9/9/9 → 9,0 | estructura + revisión de la galería (hoja después pendiente) |
| Mar de China Meridional | — /9/9/9/9/9 | 9/9/9/9/9/9 → 9,0 | estructura + revisión de la galería (hoja después pendiente) |

«—» = sin hoja de antes de ese reel (la medición de antes se cortó para dejar CPU a la de después); el resto de
dimensiones de antes sale de la estructura (cámara, tiempos, tipos de plano).

Honestidad sobre la evidencia de «después»: las hojas y la medición de rótulos de después se hicieron con la versión
intermedia (cortes por escala). Al volver al giro de ±20° (ver «Decisiones») el encuadre de los planos partidos vuelve a
ser el de main, para el que estaban afinados los rótulos; la versión final está comprobada con la revisión de la galería
(0 avisos), scripts/comprobar-reel.mjs (fotogramas reales, lectura y leyenda), scripts/prueba-planos-cine.mjs y los
fotogramas clave de docs/img/juez-*-despues.jpg rehechos sobre la versión final. Las cuatro hojas de después que faltan
(Vietnam, Segunda Guerra Mundial, Corea, Mar de China) se cortaron cuando el navegador de render se cayó por memoria
(«Target crashed») con la verificación en paralelo: su nota es provisional.

**Pendiente comprobado en la versión final (10:50 UTC, sin tiempo para cerrarlo antes de la entrega de las 11:15):** al
volver al giro de ±20°, dos rótulos que había recolocado para la versión por escala vuelven a perder sitio en el render:
«Maniobras» en Taiwán (descartado a t = 20,5 s; el sitio original [121,78, 22,56] también se descarta) y «Bohdana» en
Frente de Ucrania (descartado a t = 15,5 s, visto a 13,8 s solo HIMARS y TOS-1A; TOS-1A queda a 199 px de su punto a
15,5 s). Probé las dos posiciones de main: la revisión de la galería vuelve a avisar de Bohdana/TOS-1A. Por eso Taiwán y
Frente de Ucrania quedan con L = 7 (rótulo que no se ve) y global 8,6: NO aprobados. Corrección propuesta: «Maniobras»
como subtítulo de pantalla (no rótulo de mapa) y «Bohdana» a la izquierda de su ficha, después de que salga HIMARS.

Criterios de nota usados:
- **Antes**: C = 7 en los 9 reels con solo 3 tipos de plano (§10.3: «menos de 4 tipos»);
  L = 7 donde había rótulos fantasma o descartados; Z = 4 (bloqueo) en Frente de Ucrania por el título encima de la cifra.
- **Después**: R = 9 y no 10 en todos: no hay voz ni música con que comprobar que los cortes caen en pulso (±66 ms, §10.2).
  C = 9 y no 10: 4 tipos de plano (no 5). 3D = 9: en Frente de Ucrania la cifra de 5,3–9,1 s tapa el techo de las fichas
  de carros 1–2 s (anomalía menor). Z = 9 donde un rótulo queda a 121–136 px de su punto (Torgau, 125 px de media).

## Fase B: los 3 reels de 90 s (rama `reel-plantilla`)

A las 09:30 UTC no estaban en main (origin/main en 6f127b6): juzgados primero en SOLO LECTURA desde
/tmp/claude-0/wt-reel-plantilla (commit 4612ba2). Llegaron a main en 0e7b726 (≈ 10:15) y se fusionaron en esta rama
(conflictos solo en dos proyectos generados, resueltos regenerando la galería con las correcciones de ambas ramas; los
`cruza: true` automáticos son títulos y cifras que siguen con la misma función tras un corte de ritmo: intencionados,
§6.4.3). Proyectos `scripts/reel-maestro/proyectos/{iran,taiwan,ucrania}.9x16.json` y sus hojas
`docs/img/reel-maestro-*-hoja.jpg` (UN fotograma por plano, no tres: la nota es provisional). Las correcciones quedan
como PROPUESTAS para esa rama.

| Reel (90 s, 27 planos, media 3,33 s, 3–4 s) | L | R | C | M | Z | 3D | Global | Veredicto |
|---|---|---|---|---|---|---|---|---|
| Irán | 9 | 9 | 7 | 9 | 9 | 9 | 8,6 | REHACER (C) |
| Taiwán | 9 | 9 | 7 | 9 | 9 | 7 | 8,4 | REHACER (C, 3D) |
| Ucrania | 9 | 9 | 7 | 9 | 9 | 9 | 8,6 | REHACER (C) |

Lo bueno: 8 tipos de plano con nombre, ritmo regular dentro de 3–4 s, gancho con pregunta en 0,2 s, cifras con fuente en
pantalla (Banco Mundial, EIA, DeepStateMap, Ministerio del Interior de Taiwán, BCG/SIA, Reuters), cierre con CTA.

Propuestas, por impacto:
1. **Los 6 planos `cenital` de cada reel van a 55° de inclinación** (t = 9, 18, 31,33, 44,67, 75,33 s): un cenital es en
   planta, 0° (REELS-CINE §3; servidor/planos-cine.mjs lo exime del mínimo de 50° del atlas). Etiqueta y función no casan:
   «movimiento doble/sin justificar» → C = 7. Cambio: `inclinacion: 0` en las tomas de esos planos (o el plano con otro
   nombre, `plano_medio`, si se quiere la perspectiva).
2. **Títulos de 72 px en mitad del desarrollo** (Irán 5, Taiwán 5, Ucrania 4; p. ej. «EE. UU. bombardea Fordo» 44,87 s,
   «Japón vigila de cerca» 51,53 s, «Dos líneas, frente a frente» 41,53 s): REELS-CINE §7 reserva el título para gancho
   y giro. Cambio: el del giro (58–72 s) se queda; los demás, a cartela/subtítulo de 40 px o rótulo.
3. **Taiwán, plano de Okinawa (≈ 45 s)**: banda blanca vertical con flechas a la derecha del cuadro y, en el de Hsinchu,
   un bloque gris extruido detrás del emblema de TSMC: geometría que parece rota (3D = 7). Verificar con tres fotogramas
   por plano (`node scripts/juez-reel.mjs` sirve con `--origen`) y quitar la capa que lo produce o abrir el plano.
4. **Irán, planos de Natanz, Fordo e Isfahán**: relieve naranja a sangre sin frontera ni costa a la vista: no se sabe dónde
   se está. Abrir ×1,4 (un nivel 0,5) para que entre el golfo o el Caspio.
5. Defectos que el coordinador ya conocía y que confirmo (sin corregir: la entrega era a las 11:15): «Ataques de Israel»
   sin rutas (Irán), cifras animadas a medio contar en las hojas (el fotograma cae durante el contador de 0,6 s: tomar
   la hoja al final del plano), línea de fuente de Taiwán en 4 líneas (sobra; cabe en 2 recortando a «Natural Earth ·
   Rutas: P. Benden · Min. Interior · BCG/SIA · Reuters · EPL»), aviso «Japón vigila de cerca» con fuente no listada.
6. Probé la propuesta 1 (`inclinacion: 0` en los planos `cenital` de scripts/reel-maestro/reels.mjs): los cenitales
   quedan en planta, pero el centrado del sujeto de `adaptarCamaraReel` deja 1 plano por reel fuera de x 540 ± 60 /
   y 760 ± 80 (Irán plano 18, Taiwán 4, Ucrania 7): el encaje está calculado con perspectiva. Revertido; hay que centrar
   con la inclinación real del plano antes de aplicarlo.
7. Hojas de un fotograma por plano: no permiten ver rótulos fantasma en los cortes (problema 1 de la Fase A, que estos
   reels heredan de `vidaEnPlanos`). Al fusionar esta rama, el arreglo de generar.mjs no les llega: la plantilla debería
   aplicar la misma regla (alargar hasta el corte siguiente si el recorte deja el texto por debajo de su lectura).

## Fase C: rehacer (rama `reel-rehacer`, 19-10)

Medido con `scripts/juez-reel.mjs --paso=0.5` (3 fotogramas por plano en la hoja: inicio, mitad, final; `window.eeFotos`).
Antes = proyectos de main (.tmp/antes); después = esta rama. Hojas: `docs/img/rehacer-{iran,taiwan,ucrania}-hoja.jpg`;
detalles: `docs/img/rehacer-iran-instalaciones.jpg` (Israel, Natanz, Fordo, Isfahán) y
`docs/img/rehacer-taiwan-tsmc-okinawa.jpg`.

| Reel | L | R | C | M | Z | 3D | Global antes | Global después |
|---|---|---|---|---|---|---|---|---|
| Irán | 9 | 9 | 7 → 9 | 9 | 9 | 9 | 8,6 | 9,0 |
| Taiwán | 9 | 9 | 7 → 9 | 9 | 9 | 7 → 9 | 8,4 | 9,0 |
| Ucrania | 9 | 9 | 7 → 9 | 9 | 9 | 9 | 8,6 | 9,0 |

- Cenitales: los 5 planos `cenital` de cada reel a 0° de inclinación, centrados con la inclinación real.
- Títulos de mitad del desarrollo → subtítulo/cartela (solo gancho y giro quedan como título).
- Okinawa: la franja blanca eran las rutas marítimas con flechas; el guion las apaga en ese tramo (`sinCapas`).
- Bloque gris tras TSMC: la sombra hexagonal de la ficha grande caía sobre el mar; las fichas grandes ya no proyectan sombra.
- Natanz/Fordo/Isfahán abiertos (entra el Caspio o el golfo); «Ataques de Israel» con rutas que no tachan Siria.
- «Japón vigila de cerca»: fuera (sin documento concreto). Cifras: la hoja toma el final del plano (contador terminado).
- Juez: 27 planos por reel, máx. 1 texto a la vez, 0 rótulos con fallo (antes y después).

Galería: `taiwan` 1 fallo («Maniobras» 43 %) → 0 (subtítulo de pantalla). `frente-ucrania` 3 fallos (T-90M 83 %,
Bohdana 0 %, TOS-1A con desvío) → 1: Bohdana 100 % desde 14,9 s, TOS-1A encima de su ficha 100 % (112 px).
Queda T-90M 83 % (una muestra de 6 en la pasada secuencial del juez; una sonda fotograma a fotograma lo ve en todas).
