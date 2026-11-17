# starship-vuelo15 · Vuelos reales de Starship con datos y lanzamiento desde cualquier sitio

**Estado:** diseño escrito el 17-11-2026. Pendiente de que el usuario decida cuándo lanzarlo (no lanzar sin su visto bueno).
**Coste estimado:** ~12–16 % del uso semanal (estimación, no medida).

## Objetivo
Que cualquier lanzamiento de Starship en Electric Eye salga de un **perfil de vuelo con fuente** (no de tiempos fijos en el
código), que el vuelo 15 se pueda reproducir tal como fue y que se pueda lanzar desde cualquier punto del mundo con física
coherente, marcando lo hipotético como hipotético.

## Situación actual (leída en el código)
- `src/mision-starship.ts` lleva el perfil fijo de los vuelos 5 y 6 (MECO T+2:36, separación T+2:41, captura ~T+6:55, `HITOS_MISION`).
- La nave nunca vuelve: no hay desorbitado, reentrada, giro ni captura de la nave.
- El propulsor siempre se captura (regla 6 de CLAUDE.md, `directives/starship.md`); no existe el caso «captura abortada → desvío al golfo».

## Datos del vuelo 15 (fuente: Wikipedia, «Starship flight 15», consultada el 16-11-2026)
Hay que contrastarlos con la fuente primaria (retransmisión y página de SpaceX) antes de rotularlos. Ninguno está verificado
todavía contra la retransmisión.

| Hito | Tiempo / dato |
|---|---|
| Despegue | 13-11-2026 22:47:36 UTC, OLP-2 Starbase, Booster 22 + Ship 42 (Bloque 3) |
| Max-Q | T+0:58 |
| MECO / separación en caliente | T+2:19 / T+2:21 |
| Encendido de retorno | T+2:26–3:02 (32 de 33 motores) |
| Encendido de aterrizaje del propulsor | T+6:10–6:35; captura abortada, desvío al golfo y destrucción |
| SECO | T+8:09 |
| Encendido de inserción orbital | T+26:10–26:30; órbita 276 × 278 km, 30,5° |
| Despliegue de 26 Starlink V3 | T+35:01 → T+1:17:40 |
| Desorbitado | T+21:35:57 |
| Reentrada | T+22:10:46 |
| Encendido de aterrizaje / giro | T+22:32:16 / T+22:32:18 |
| Captura de la nave | T+22:32:28 en OLP-2 (14-11 21:20:08 UTC): primera nave recuperada desde órbita |
| Próximo | Vuelo 16 previsto con Ship 43 / Booster 23 desde LC-39A (sin fecha confirmada) |

Nota: el usuario mencionó «hoy, 16 de noviembre»; no se encontró ningún lanzamiento ese día. El más reciente era el del 13-11.

## Trabajo (7 piezas)
1. **Perfiles de vuelo como datos con fuente:** `data/starship/vuelos/<n>.json` (hitos, telemetría, sitio, resultado y una fuente por cada
   campo). `src/mision-starship.ts` los lee; los vuelos 5 y 6 actuales pasan a ser datos. Una prueba falla si un hito no tiene fuente.
2. **Resultado del propulsor por vuelo:** captura o desvío/amerizaje. Sigue la regla 6: el regreso SIEMPRE se ve; lo que cambia es el final
   (vuelo 15: aborto, desvío al golfo y destrucción).
3. **Telemetría real:** velocidad y altitud leídas fotograma a fotograma de la retransmisión de SpaceX
   (`directives/referencias-video.md`). Se usan como anclas de `velocidadNave`, que sigue siendo monótona en el ascenso propulsado.
   Sin dato leído, no se rotula.
4. **Órbita y carga:** órbita de 276 × 278 km a 30,5° y despliegue de los Starlink V3 (dispensador «Pez»), con escala y tiempo comprimido
   rotulado.
5. **Regreso de la nave:** desorbitado, reentrada con plasma, planeo de panza, giro, encendido y captura en la torre. La torre y la mesa
   están en escena desde la reentrada hasta la captura (regla 7).
6. **Lanzar desde cualquier sitio:** inclinación ≥ |latitud|, azimut físico (`sin az = cos i / cos lat`), zona de caída del propulsor
   y del anillo sobre el mar si existe, y aviso cuando el sitio no permite la órbita pedida. Los sitios reales (Starbase OLP-1 y OLP-2,
   LC-39A, SLC-37) llevan su torre medida; un sitio inventado lleva el rótulo «hipotético» en ES y en EN. Se valida con la `Prueba`
   de geometría en node.
7. **Reel «Vuelo 15»:** en 16:9 y 9:16, ES y EN. Pasa por `.claude/skills/entrega-video/SKILL.md`: crítico, juez con veto y render en el PC.

## Pruebas (en la puerta)
- `scripts/prueba-perfil-vuelo.mjs`: cada hito con fuente; tiempos crecientes; la velocidad es monótona en el ascenso; el vuelo 15 da 276 × 278 km.
- `scripts/prueba-sitio-lanzamiento.mjs`: azimut e inclinación en 6 sitios (incluidos 2 hipotéticos y uno imposible, que debe dar aviso).
- `scripts/prueba-regreso-nave.mjs`: torre en escena desde la reentrada hasta la captura; la nave dentro del cuadro en el giro.

## Fuera de alcance
Sin modelo de arrastre de la reentrada a escala CFD: el perfil sale de los hitos con fuente. No se inventa un dato que no se publicó.
