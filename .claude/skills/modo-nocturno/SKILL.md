---
name: modo-nocturno
description: Protocolo del modo nocturno de Electric Eye (y del modo diurno A): coordinar agentes en paralelo sobre la cola docs/noche/cola.md, despertador horario, reanudación automática tras agotarse los créditos o reiniciarse la sesión, puerta de calidad, fusión y subida a main, e informe de la mañana. Úsala cuando el usuario diga «modo nocturno», «modo D», «trabaja de noche», «toda la noche», «sigue con la cola», o cuando un despertador programado diga «MODO NOCTURNO».
---

# Modo nocturno · protocolo

Objetivo del usuario (literal): «trabajar full 100 % sin depender de mí; automático; outputs específicos, precisos y sin
errores; que funcione en todas las sesiones y no me deje atrasado». Nada de preguntas durante la noche: decidir con
criterio, dejar constancia y seguir. Regla del usuario: si algo está mal, se corrige en la misma tanda; nunca se entrega
una lista de «pendientes que el revisor ya detecta».

## Piezas (todas en el repo, sobreviven a cualquier sesión)
| Pieza | Para qué |
|---|---|
| `docs/noche/cola.md` | Fuente de verdad: tareas, orden, estado, agente, commit. Se actualiza y se sube en cada despertar. |
| `docs/noche/tareas/<rama>.md` + `_comun.md` | El encargo completo de cada agente (se pega tal cual en el prompt). |
| `docs/noche/estandares/*.md` | Estándares de calidad (armas, ciudades). |
| `scripts/noche/estado.mjs` | Estado de un vistazo: cola, worktrees, respaldos wip/*. |
| `scripts/noche/respaldar.sh` | Sube a GitHub (`wip/<rama>`) el trabajo sin commit de cada worktree, sin tocarlo. |
| `scripts/noche/verificar.mjs` | Puerta de calidad: tsc, build, catálogo 3D, sintaxis del servidor, revisión de la galería. «TODO BIEN» o no se sube. |

## Modos
- **A (día, por defecto):** máximo 3 agentes a la vez, en el orden de la cola.
- **D (noche):** SOLO cuando el usuario lo pide. Todas las tareas pendientes en paralelo + despertador horario.
  Termina cuando la cola queda vacía o el usuario escribe otra cosa.

## Activar el modo D (en cualquier sesión)
1. **Repo.** Si el repo no está clonado, clónalo (`TimothyArcher90/Electric_Eye`) en `/home/user/mapas-multimedia`.
   Después: `npm install` si falta `node_modules`, `git pull`.
2. **Estado.** Ejecuta `node scripts/noche/estado.mjs` y lee `docs/noche/cola.md`.
3. **Despertador horario, ANTES de lanzar nada.** Es lo que reanuda todo cuando se agotan los créditos o se reinicia la
   sesión: `create_trigger` (servidor claude-code-remote), ligado a ESTA sesión (sin `persistent_session_id` ni sesión nueva).
   - `cron_expression: '0 * * * *'`
   - `name: 'Modo nocturno: despertar'`
   - `initiation: 'human_request'`
   - `prompt: 'MODO NOCTURNO — despertar. Sigue .claude/skills/modo-nocturno/SKILL.md, sección «Cada despertar».'`

   Escribe su id en «Despertador activo» de la cola. Si ya hay uno activo (`list_triggers`), no crees otro.
   Por qué cada hora: un disparo que llega con los créditos agotados falla («USAGE_LIMIT_REACHED», comprobado el
   16-10-2026 con otra tarea programada del usuario); el siguiente, una hora después, reanuda. Zona horaria del usuario:
   America/Bogota (la de sus tareas programadas). Úsala para fechas y horas del informe.
4. **Lanzar** un agente en segundo plano (`Agent`, `run_in_background`) por cada tarea ⏳/⏸ de la cola, salvo `qa-catalogo`.
   - **Worktree.** `git worktree add -b <rama> /tmp/claude-0/wt-<rama> main` y enlace a `node_modules`. Si ya existe la rama
     o el worktree, se reutiliza. Si solo existe `origin/wip/<rama>`, se crea desde ella.
   - **Prompt.** Contenido de `docs/noche/tareas/_comun.md` + `docs/noche/tareas/<rama>.md` + «Tu worktree es …,
     tu rama …». En la cola, la tarea pasa a 🔄 con el id del agente.
5. Sube la cola (commit «Modo nocturno: arranque») y avisa al usuario en 3 líneas: qué corre y que reanuda solo.

## Presupuesto (leer el uso uno mismo)
Antes de lanzar o reanudar agentes: `list_events` de esta sesión con `kinds: ["rate_limit_event"]`; el último evento trae `five_hour` y `seven_day` (utilización y `resetsAt`). Aplica la regla de presupuesto de docs/noche/plan-jornada.md (línea lineal hasta la renovación con 3 % de reserva). Apunta cada lectura en docs/noche/consumo.md. Nunca le pidas al usuario un informe de uso.

## Cada despertar (despertador horario, aviso de agente terminado o reinicio de sesión)
1. **Respaldo.** `bash scripts/noche/respaldar.sh` (respalda todo lo sin commit en `wip/*`).
2. **Estado.** `node scripts/noche/estado.mjs` y comprobar los agentes de esta sesión.
3. **Por cada tarea 🔄/⏸:**
   - **Agente vivo y trabajando:** no hacer nada.
   - **Agente parado por límite de créditos** (error 429, «session limit»): `SendMessage` al agente («sigue desde donde te
     quedaste»). Si dice que no se puede reanudar, o el agente es de otra sesión, lanza uno NUEVO con el mismo encargo:
     continuará desde el worktree o desde `wip/<rama>`. Si los créditos siguen agotados, no hagas nada más y espera al
     siguiente despertar.
   - **Agente terminado con informe:** pasa a «Fusionar».
4. **Fusionar SIEMPRE con `set -o pipefail; bash scripts/noche/fusionar.sh <rama> "<mensaje>"`** y marcar ✅ en la cola SOLO si imprime «SUBIDO» (merge, catálogo y tabla regenerados, puerta de calidad, rechazo de enlaces simbólicos versionados como node_modules, commit del dist y push; si algo falla deshace y no sube nada). Pasos que automatiza: (una rama cada vez, en el orden de la cola, en `/home/user/mapas-multimedia` sobre `main` al día):
   1. `git merge --no-edit <rama>`. Ante conflictos, resolverlos conservando las dos partes; en `src/catalogo3d.ts` /
      `FAMILIAS`, añadir todas las líneas.
   2. `node scripts/noche/verificar.mjs`. Si falla: corregirlo tú mismo si es pequeño. Si no, devuelve el encargo al
      agente (o a uno nuevo) con el error exacto. NUNCA subir en rojo.
   3. Mira las imágenes nuevas del informe con Read. Si alguna no está al nivel pedido, devuélvela con la crítica concreta.
   4. Commit del dist (`git add -A dist servidor/catalogo3d.json`) con los trailers y `git push origin main`
      (reintento con espera 2-4-8-16 s si falla la red).
   5. En la cola: ✅ + hash. Commit y push de la cola.
   6. Arreglar en el momento los «pendientes» que el agente deja listados (imágenes viejas, enganches que faltan, avisos).
5. **Liberar plazas.** En modo A, si quedan menos de 3 en marcha, lanza la siguiente ⏳. Cuando todas las demás estén ✅,
   lanza `qa-catalogo`.
6. **Cola vacía** (todo ✅):
   1. Escribe el informe de la mañana `docs/diagnosticos/<AAAA-MM-DD>-noche-<n>.md` (formato abajo), súbelo y envía al
      usuario el informe y las 6–10 imágenes clave con `SendUserFile`.
   2. Borra el despertador (`delete_trigger`) y quita su id de la cola.
7. Nunca termines un despertar dejando trabajo terminado sin fusionar.

## Puerta de calidad (no negociable)
- `node scripts/noche/verificar.mjs` debe decir «TODO BIEN» en main antes de cada push.
- Las imágenes las mira el coordinador. Comparación con el «antes» cuando lo hay.
- Datos con fuente o incertidumbre marcada. Nada se presenta como verificado si no se ha probado. Lo que solo puede
  comprobarse en el PC del usuario (teselas reales, GPU) se dice así, una vez, en el informe.

## Seguridad operativa
- Nunca `pkill`/`killall` (ya mató shells de otros agentes). Matar solo PID concretos (`ps -eo pid,args | awk …`).
- El servidor principal usa el puerto 5174: no tocarlo. Cada agente usa su propio puerto.
- Temporales en `.tmp/` del worktree (en .gitignore), nunca en /tmp compartido.
- Commits en español con los trailers de la sesión actual. Solo se sube a `main` (y a `wip/*` los respaldos).

## Informe de la mañana (formato fijo)
1. **Resumen.** Una frase: cuántas tareas se cerraron, último commit de main y URL del repo.
2. **Tabla «Qué se hizo».** Tarea, qué cambió, cómo se comprobó, commit.
3. **Imágenes clave.** Rutas.
4. **No verificado aquí.** Lo que el usuario debe mirar en su PC; solo si existe.
5. **Decisiones tomadas sin preguntar.** Una línea cada una, con cómo revertirla.
6. **Incidencias.** Límite de créditos, reinicios, reintentos, con hora.

## Recursos compartidos entre agentes (aprendido la noche del 13-11)
- Chromium por turnos SIEMPRE con `bash scripts/noche/turno-chromium.sh <comando>` (usa `flock -o`: los hijos no heredan el candado). Nunca arrancar un servidor (Vite) dentro del turno. Si la cola no avanza con la carga ~0: `bash scripts/noche/turno-chromium.sh --quien` y matar ESE PID.
- Ventana de uso de 5 h: como máximo 4 agentes a la vez; al terminar uno se fusiona y se lanza el siguiente. Plazo de entrega de cada tanda ANTES del fin de su ventana (`list_events` → `rate_limit_event.five_hour.resetsAt`). Con 8 a la vez la ventana se agotó en ~1,5 h y la noche perdió 3 h.
- Worktrees ligeros (`git sparse-checkout set --no-cone '/*' '!/docs/img/' '!/dist/'`): 0,58 GB en vez de 1,2 GB; imágenes nuevas con `git add --sparse`.
