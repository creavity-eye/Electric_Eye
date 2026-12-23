# Consumo por agente (tokens del subagente, de los avisos de fin de tarea)

| Fecha (UTC) | Tarea | Tokens del agente | Nota |
|---|---|---|---|
| 17-10 ~10:50 | arsenal-huecos 1.ª | 633 304 | |
| 17-10 ~12:30 | rendimiento-3d | 545 261 | |
| 17-10 ~13:20 | arsenal-huecos 2.ª | 472 545 | |
| 17-10 ~14:10 | pulido-menor | 361 350 | |
| 16/17-10 noche | 10 tareas (media) | ~430 000 por agente | rango 250 k – 640 k |

Referencia de uso (informe del usuario): 17-10 14:24 UTC · sesión 87 % · semanal 81 %.
Para calibrar hace falta un segundo informe tras una tanda: % semanal gastado ÷ millones de tokens de esa tanda.

## Uso real leído de los eventos de límite (automático)
| Hora UTC | 5 h | Semanal | Agentes activos |
|---|---|---|---|
| 17-10 14:24 | 87 % | 81 % | 2 (informe del usuario) |
| 17-10 14:42 | 92 % | 81 % | 2 |
| 17-10 14:56 | 97 % | 82 % | 2 |
| 17-10 15:48 | 19 % | 84 % | 3 (ciudad-pulido fusionada; por encima de la línea 81,7 % → no se lanza escenarios-muestra) |
| 17-10 16:06 | 25 % | 85 % | 0 (las 3 tareas de hoy fusionadas; quedan ~12 puntos hasta el 97 % → ~12 h-agente opus; se sigue con 1 agente sonnet) |
| 17-10 17:17 | 32 % | 86 % | 1 sonnet (escenarios-muestra: 499 k tokens ≈ 1 punto semanal) |
| 17-10 17:32 | 34 % | 86 % | 2 sonnet (movimiento-unidades: 208 k tokens, <1 punto) |
| 17-10 18:11 | 44 % | 87 % | 2 sonnet (rutas-infra: 334 k tokens). Disco lleno: se borraron worktrees ya fusionados y temporales viejos (16 → 20 GB libres) |
| 17-10 19:05 | 62 % | 89 % | brasil-capas (opus) + exportar-4k-reel (sonnet); 9 tareas fusionadas hoy |
| 17-10 20:11 | 2 % | 91 % | despertar: brasil-capas (opus) y monumentos-mas (sonnet) vivos; frente-ucrania ⛔ esperando al usuario; no se lanza nada (quedan 6 puntos hasta el 97 %) |
| 17-10 21:12 | 4 % | 92 % | despertar: brasil-capas y monumentos-mas fusionadas; se lanza monumentos-faltan (sonnet) |
Calibración: ~2 % semanal/hora con 2 agentes opus.
| 19-10 00:47 UTC | 5 h 86 % (renueva 02:00) · semanal 10 % (línea ≈ 14 %) | modo D: se lanza pendientes-3d-2; reel-maestro 4 espera a reel-camara |

## 20-10 (noche)
- 02:51 UTC: semanal 48 %, sesión 76 % (se restablece ~03:00 UTC). Tope fijado por el usuario: 60 % semanal.
| 26-10 23:08 UTC | 5 h 16 % · semanal 13 % | noche fase 1: tope 25 %; 3 agentes |
| 27-10 00:16 UTC | 5 h 3 % · semanal 14 % | 3 agentes vivos; ramas con commits; nada fusionado aún |
| 27-10 07:15 UTC | semanal 22 % | tope de la noche cerca: no se lanzan agentes nuevos (qa-fase1 no arranca); se terminan y fusionan los 3 en marcha |
| 23-12 12:13 UTC | 5 h 4 % · semanal 50 % (renueva 27-12 21:00) | fase 2 tanda 1: 3 agentes; línea ≈ 11 %/día |
