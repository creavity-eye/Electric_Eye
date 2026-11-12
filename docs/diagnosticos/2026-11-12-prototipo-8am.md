# Prototipo 8:00 · 12-11-2026 (Necoclí → ISS)

**Base:** render del usuario en su PC (v1, commit 289487a0, hojas en `docs/revision-pc/2026-11-12-v1/` de la rama
`wip/revision-pc`) + crítica: cohete que crece sin sentido, cortes feos, no se ve la llegada del propulsor, Tierra
burda desde el espacio, imagen quemada y lejos de AI Telly.

## Logramos · Obtuvimos · Resolvimos · Falta

| | Detalle |
|---|---|
| **Logramos** | 1. Llegada del Super Heavy con torre y mesa en cuadro los 3 s antes de la captura (regla 7), sin corte entre encendido y captura. 2. Escala del cohete sin saltos (×4 en 1 s → ≤ ×1,41 en 0,5 s). 3. Tierra desde el espacio con la foto real VIIRS True Color del día: nubes, mar y tierra de verdad. 4. Nave del mismo tamaño en todo el tramo espacial 16:9 (15–19 % del ancho) y sobre la Tierra, nunca sobre negro. 5. Saturación al nivel de AI Telly (0,44 → 0,39; golfo 0,72 → 0,41) y aire por distancia (−0,04 → 0,34). |
| **Obtuvimos** | Crítico de vídeo (`scripts/qa/critico-video.mjs`): juzga el vídeo entero (cortes, vacío, escala, encuadre, texto, color). Reglas duras 11 y 12. Pruebas nuevas en la puerta: prueba-escala-cohete, prueba-estilo-aitelly, prueba-paridad-servidor, prueba-resumir-fuente, encuadre de la nave (tamaño y textos). |
| **Resolvimos** | Separación en caliente sin conos gigantes; nube de captura pequeña; fundido torre → espacio de 2 s → corte de 0,3 s; cuadros negros 43–53 s (61–76 % negro → 30–43 %); tiempos del vuelo 5 (separación T+2:41, captura ~T+6:55; NASASpaceFlight, Everyday Astronaut); mar somero del golfo sin bloques de teselas; crédito «SpaceX , NASA  and IDSS» → «SpaceX, NASA, IDSS». |
| **Falta** | Ver «Pendientes». |

## Pendientes

| Tarea | % uso semanal estimado | Valor |
|---|---|---|
| Bruma alta melocotón a contraluz (AI Telly: blanco azulada) | 1 % | • Aire como en las fotos reales |
| Propulsor diminuto en 24–25 s (la prueba node dice 18 %, el render 2–3 %) y punto blanco en t=20 | 1 % | • Regreso legible de principio a fin |
| Torre aún pequeña en 28–30 s (el propulsor a 5–9 km va a escala real) | 1 % | • Llegada clara desde el primer segundo |
| 9:16: nave de tamaño variable (8–22 %) y Tierra al 25 % del alto | 2 % | • Vertical al nivel del 16:9 |
| Tarjeta de cifra con tope de 5 s y que esquive la telemetría móvil | 1 % | • Sin textos pisados |
| Brillo del sol en el mar en un plano dedicado | 1 % | • Tierra como en la foto de la ISS |
| Legibilidad del cohete medida con su caja en pantalla (no por píxeles) | 1 % | • El crítico mide lo que el usuario ve |

## Pruebas de esta entrega

En verde: tsc, build, prueba-escala-cohete, prueba-regreso-propulsor, prueba-critico-starship, prueba-encuadre-orbita,
prueba-orbita-acople, prueba-idioma-orbita, prueba-espacio-real, prueba-resumir-fuente, prueba-legibilidad-rotulos,
prueba-lenguaje-grafico, prueba-render-rapido, prueba-cine-pelicula, prueba-estilo-aitelly, detector calibrado, paridad.
Crítico de vídeo del tramo espacial (38–64 s): 0 hallazgos altos.

**En rojo (sin aflojar el umbral):** prueba-perfil-luz en `region-uraba-16x9-es`: R/B de las luces de la tierra 0,89
(mínimo 1,10; AI Telly 0,96–1,03). No es la bruma fría (cambiarla no movió la cifra) ni el agua del golfo (excluida de
la medida). Causa aún sin localizar: se investiga y se arregla en la siguiente subida.

## No verificado aquí
1. El render en el PC del usuario (GPU real). Volver a sacar las hojas con el mismo comando de PowerShell.
2. Los bloques del mar del golfo: aquí no se reproducían; el arreglo cubre la causa del código (capa de agua al 35 % en
   aguas < 120 m).
