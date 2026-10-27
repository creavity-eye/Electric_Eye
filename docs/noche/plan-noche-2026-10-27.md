# Plan de la noche · 26→27-10-2026 · Fase 1 completa

Entrega: **martes 27-10, 8:00 Bogotá (13:00 UTC)**. Fase 2 (K3 voz/música, F2 narración en inglés) NO entra esta noche.

## Objetivo
Que todo lo de la fase 1 funcione **visto por el usuario**, no solo en las pruebas: vídeo perfecto en inglés y en español,
pestaña Historia útil (batallas que se abren, ejércitos por prompt, épocas hasta 2026).

## Presupuesto (uso semanal)
- Lectura 26-10 23:08 UTC: semanal **13 %** (renueva 01-11 21:00 UTC), ventana de 5 h al 16 %.
- Tope de la noche: **25 % semanal** a las 13:00 UTC (≈ +12 %). Calibración previa: ~2 %/h con 2 agentes.
- Regla: con 3 agentes a la vez hasta que terminen; no se lanza un agente nuevo si el uso pasa de 22 %. A partir de
  24 % solo se fusiona y se escribe el informe.
- Cada despertar apunta la lectura en `docs/noche/consumo.md`.

## Tareas y orden
| # | Rama | Qué | Prueba que lo demuestra |
|---|---|---|---|
| 1 | `historia-en` | Batallas: arreglar «Abrir» (reproducido como lo ve el usuario), batallas en JSON, ≥ 8 verificadas, buscador por época, crear batallas por prompt. Quitar «Ejércitos… Añadir»: ejércitos por prompt en formación, nunca apilados. Pestaña y textos de vídeo de batallas en EN/ES | `prueba-historia` falla si «Abrir» no muestra la batalla; overlay sin español en EN; hoja `docs/img/historia-batallas.jpg` |
| 2 | `personajes-epocas-en` | Personajes, épocas, imperios y textos fijos del render en EN/ES | `prueba-video-idiomas`: los 18 escenarios + personajes + épocas en EN y ES, sin mezcla; 2 fotogramas en `docs/img/` |
| 3 | `epocas-2026` | Épocas hasta 2026 (Natural Earth + cambios reales), botón claro que aplica y lleva al editor | `prueba-epocas`: 2026 existe y el botón aplica fronteras; hoja `docs/img/epocas-2026.jpg` |
| 4 | `qa-fase1` | Recorrido completo como el usuario, en EN y ES: abrir cada pestaña, abrir 3 batallas, pedir un ejército por chat, aplicar épocas 1815/2026, renderizar 3 vídeos reales y revisar fotogramas | Informe con capturas; todo defecto se corrige en la misma tanda |

Tareas 1–3 en paralelo (ya en marcha). 4 empieza cuando 1–3 estén en main.

## Cómo se trabaja cada tarea
1. El agente reproduce primero lo que ve el usuario (Playwright a 1280 y 1920, un solo Chromium a la vez).
2. Corrige, escribe la prueba y la hace fallar antes del arreglo y pasar después (prueba que entiende).
3. Mira sus capturas (Read) y repite hasta que se vean bien.
4. Push a su rama. El coordinador revisa las capturas y fusiona con `scripts/noche/fusionar.sh` (puerta «TODO BIEN»).
5. Si la puerta falla: se lee el fallo, se arregla la causa general (no el síntoma) y se apunta la lección en
   `docs/APRENDIZAJES.md`.

## Despertares
Despertador horario «Modo nocturno: despertar» (ver cola). Cada hora: respaldo `wip/*`, estado, consumo, reanudar
agentes parados, fusionar lo terminado. Si el contenedor se reinicia, se relanza desde los worktrees o `wip/<rama>`.

## Entrega de la mañana
`docs/diagnosticos/2026-10-27-noche.md` + 6–10 capturas: batallas abiertas (EN/ES), ejército por prompt en formación,
épocas 1815 y 2026, fotogramas de vídeo EN/ES. Tablas: Logramos · Obtuvimos · Resolvimos · Falta, y pendientes
(Tarea · % · Valor). Consumo real de la noche.
