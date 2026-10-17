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

## Semana del 19-10 (tras renovarse el límite semanal el 18-10 a las 21:00 UTC)
Orden: combate-ciudad → bases-militares → rutas-infra → exportar-4k-reel → monumentos-mas (el más largo, por partes).
Ritmo: 2 agentes por ventana de sesión, ~2 ventanas al día, para repartir el 100 % semanal en 7 días. Cada tanda
programa la siguiente. Entrega estimada: viernes 23-10 (sin medir aún el consumo real por agente; se ajusta con datos).

## Medición del consumo (para dejar de estimar)
En cada tanda se apunta en `docs/noche/consumo.md` los tokens de cada agente (el aviso de fin de tarea los trae:
subagent_tokens) y la hora. Con un solo informe de uso del usuario antes y después de una tanda se calcula
«% semanal por millón de tokens» y el plan pasa a medirse en %, no en número de agentes.
