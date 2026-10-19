# Plan por tandas · sábado 17 → domingo 18-10-2026

**Límites (informe del usuario, 14:24 UTC):** sesión 87 % (se renueva a las 15:00 UTC, cada ~5 h); **semanal 81 %**
(se renueva el domingo 18-10 a las 21:00 UTC = 16:00 Bogotá). Lo que manda es el semanal: queda ~19 % para ~30 h.
**Regla:** máximo 2 agentes a la vez, una tanda por ventana de sesión, el coordinador no relee imágenes grandes salvo
para aprobar, tareas mecánicas con modelo ligero (sonnet). Reserva: no lanzar trabajo nuevo en la tanda 6 si algo
quedó a medias; entonces se cierra lo abierto. Lo que no quepa pasa a la semana siguiente (no se fuerza).

| Tanda | Ventana UTC (Bogotá) | Trabajo | Modelo |
|---|---|---|---|
| 1 | ahora–15:00 (–10:00) | Siguen `starship-final` y `ciudad-pulido` hasta el corte de sesión | opus |
| 2 | 15:00–20:00 (10:00–15:00) | Reanudar y terminar `starship-final` y `ciudad-pulido`; revisar y fusionar | opus |
| 3 | 20:00–01:00 (15:00–20:00) | `plantillas-chat` (sugerencia 7) + `qa-catalogo-2` (prueba final + README) | sonnet |
| 4 | 01:00–06:00 (20:00–01:00) | `escenarios-muestra` (sugerencia 1: Taiwán, Ormuz, Ucrania; Corea y Mar de China si alcanza) | opus |
| 5 | 06:00–11:00 (01:00–06:00) | `movimiento-unidades` (sugerencia 2: carros con polvo, estelas de buques y aviones, columnas) | opus |
| 6 | 11:00–16:00 (06:00–11:00) | Cierre: fusionar lo abierto, QA rápido de lo nuevo, informe | sonnet |

**Entrega:** domingo 18-10, **12:00 Bogotá (17:00 UTC)**, con informe en docs/diagnosticos/2026-10-18-jornada.md.
**Semana siguiente (tras el 18-10 21:00 UTC):** efectos de combate en ciudad (3), bases militares reales (4), más
monumentos (5), 4K/60 fps y presets de reel (6), rutas marítimas/oleoductos/cables (8).
Cada tanda la arranca un aviso programado (send_later) en esta sesión; si los créditos están agotados, el aviso falla y
la siguiente tanda retoma lo pendiente.

## Tramo 2: MVP completo para el lunes 19-10 (desde la renovación semanal del domingo 21:00 UTC)
Con el límite semanal renovado (100 %) se trabaja en modo nocturno (despertador horario + reanudación) con
alcance **MVP** de cada tarea (lo mínimo completo, probado y usable; lo extra, después):

| Tanda | Ventana UTC (Bogotá) | Trabajo |
|---|---|---|
| 7 | dom 21:00–02:00 (16:00–21:00) | combate-ciudad, bases-militares, rutas-infra (3 agentes) + despertador horario |
| 8 | lun 02:00–07:00 (21:00–02:00) | exportar-4k-reel, monumentos-mas (capitales de los 30 países primero) + segundas pasadas |
| 9 | lun 07:00–12:00 (02:00–07:00) | cierre: fusionar todo, qa-catalogo-3 rápido, README, informe |

**Entrega del MVP completo: lunes 19-10, 08:00 Bogotá (13:00 UTC)**, informe en docs/diagnosticos/2026-10-19-mvp.md.
MVP por tarea: combate-ciudad = impacto con fuego/humo/daño + salvas e intercepciones, en una ciudad; bases =
~150 bases principales con fuente en Golfo, Mar de China, Europa del Este, Corea y Mediterráneo; rutas = estrechos
clave, ~20 oleoductos/gasoductos principales y cables con fuente; 4K/reel = exportación 4K/60 y preset 9:16 con
zonas seguras; monumentos = icono 3D en las capitales de los 30 países que no lo tengan.

## Presupuesto automático (sin depender del usuario)
El coordinador lee el uso real él mismo: `list_events` (servidor claude-code-remote) de esta sesión con
`kinds: ["rate_limit_event"]` → último evento → `unifiedWindows.five_hour.utilization` y `seven_day.utilization`
(+ `resetsAt`). Calibración medida el 17-10: 14:24 → 14:56 UTC, semanal 81 % → 82 % con 2 agentes ≈ **2 % semanal
por hora con 2 agentes** (~1 %/h por agente); se recalcula en cada tanda y se apunta en docs/noche/consumo.md.

Regla en CADA tanda y despertar, antes de lanzar o reanudar agentes:
1. Línea de presupuesto semanal = lineal desde (17-10 14:24 UTC, 81 %) hasta (18-10 21:00 UTC, 97 %): se deja un
   3 % de reserva. Tras la renovación del domingo, nueva línea desde (18-10 21:00, 0 %) hasta (19-10 13:00, 60 %).
2. Si el uso semanal real va **por encima** de la línea: no se lanza nada nuevo; solo se fusiona lo terminado.
   Si va >4 puntos por encima: se pausan los agentes (TaskStop; su trabajo queda en el worktree y en wip/*).
3. Si va **por debajo**: se lanza lo siguiente de la cola (máx. 2 agentes; 3 tras la renovación).
4. Si `five_hour` ≥ 0,95: no se lanza nada; se espera a su `resetsAt` (la siguiente tanda retoma).
5. Lo que no quepa en el sábado se mueve al tramo del domingo; el MVP del lunes tiene prioridad sobre las
   sugerencias 1 y 2 (escenarios y movimiento) si hay que recortar.

## Noche del 19-10 (modo D, activado 00:50 UTC por el usuario)
Objetivo: dejar Electric Eye entero en ✅ antes de la Fase 2. Orden y dependencias:

| Paso | Tarea | Cuándo |
|---|---|---|
| 1 | `reel-camara` (en marcha) → fusionar tras revisar las hojas de planos | en cuanto entregue |
| 2 | `pendientes-3d-2` (restos de 3D) | ya, en paralelo |
| 3 | `reel-maestro` punto 4: plantilla de 90 s + reels Irán, Taiwán, Ucrania (y §6.4 puntos 3–5, prueba del editor) | al fusionarse reel-camara |
| 4 | `reel-maestro` punto 5: juez de calidad distinto del productor, iterar hasta ≥ 9 en todo | al terminar el 3 |
| 5 | `qa-catalogo-3` rápido + README «Reels» + informe docs/diagnosticos/2026-10-19-noche.md | cola vacía |

Presupuesto: línea semanal 18-10 21:00 (0 %) → 19-10 13:00 (60 %); ventana de 5 h ≥ 95 % = no se lanza nada.
Máximo 3 agentes. `fase2-quick-videos` NO se lanza esta noche (decisión del usuario: tras revisar Electric Eye).

### Reparto de la noche por ventanas de 5 h (usuario vuelve 19-10 07:00 Bogotá = 12:00 UTC)
| Ventana UTC | Uso | Trabajo |
|---|---|---|
| 00:50–02:00 | 87 % → máx. 95 % | solo los 2 agentes en marcha (reel-camara, pendientes-3d-2); nada nuevo |
| 02:00–07:00 | ventana nueva | fusionar reel-camara y pendientes-3d-2; lanzar reel-maestro 4 (+ 2.º agente: los 3 reels en paralelo si da la línea); ritmo ≤ 18 %/h |
| 07:00–10:30 | ventana nueva | reel-maestro 5 (juez ≥ 9) e iteraciones; correcciones que salgan |
| 10:30 | tarea programada | cierre: fusionar todo, qa-catalogo-3 (sonnet), README «Reels», CHANGELOG |
| 11:30 | tarea programada | informe docs/diagnosticos/2026-10-19-noche.md + envío al usuario |
Regla dentro de cada ventana: no superar la línea lineal hasta el 95 % al final de la ventana; si se va por encima, no se lanza nada nuevo.
