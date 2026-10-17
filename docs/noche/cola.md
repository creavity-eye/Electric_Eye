# Cola de trabajo (modo nocturno y diurno)

Fuente de verdad de lo pendiente. La lee y actualiza el coordinador en cada despertar (`.claude/skills/modo-nocturno/SKILL.md`).
Cada tarea tiene su encargo completo en `docs/noche/tareas/<rama>.md` (+ reglas comunes en `_comun.md`), su rama y su
worktree `/tmp/claude-0/wt-<rama>`; el trabajo sin commit se respalda en GitHub como `wip/<rama>`.

Estados: ⏳ pendiente · 🔄 en marcha · ⏸ en pausa · 🔍 verificando/fusionando · ✅ en main (con commit) · ⛔ bloqueada (motivo).
Orden = prioridad. `qa-catalogo` siempre la última.

| Rama | Tarea | Estado | Agente (sesión actual) | Commit en main / nota |
|---|---|---|---|---|
| `ciudad-edificios` | Edificios 3D con sombras, fachadas y tejados | 🔄 | aa6e498c9f526f635 | |
| `ciudad-vida` | Vida de calle, suelo, agua y árboles | 🔄 | ab201e94719166ba0 | |
| `starship-mision` | Starship: misión completa y profesional | ✅ | | 36f71c5 (2 pasadas) |
| `arsenal-aereo` | Helicópteros, drones y defensa antiaérea | 🔄 | a59d7e791d7aef424 | reanudado en modo D (17-10, 04:19 UTC) |
| `arsenal-naval` | Armadas por país | 🔄 | a71f05900a52ac33d | reanudado en modo D (17-10, 04:19 UTC) |
| `hitos-ajuste` | Coordenadas exactas (GCJ-02 y auto-ajuste OSM) | 🔄 | a3d1ea9ecebc03a7a | reanudado en modo D (17-10, 04:19 UTC) |
| `arsenal-terrestre` | Fuerzas terrestres por país | 🔄 | a1b6717c8ac7f1cfc | reanudado en modo D (17-10, 04:19 UTC) |
| `arsenal-misiles2` | Misiles por país (2.ª tanda) | 🔄 | a8a9e7cd598e99e99 | reanudado en modo D (17-10, 04:19 UTC) |
| `readme-final` | README visual, cuadro comparativo y vídeos | ✅ | | 31db780 (falta refrescar con las imágenes de las ramas de esta noche: lo hace qa-catalogo) |
| `qa-catalogo` | Prueba final de todo el catálogo en el editor | ⏳ | | después de todas las demás |

## Modo
- **A (día, por defecto):** máximo 3 agentes a la vez; al terminar uno, entra el siguiente de la cola.
- **D (noche, solo cuando el usuario lo pide):** todas las tareas en paralelo, despertador horario y reanudación
  automática tras agotarse los créditos. Ver la skill.

## Despertador activo
trig_01NUvPiRicve9sm9p6TiKH7a · cada hora en el minuto :18 · modo D desde el 17-10-2026 04:18 UTC (23:18 en Bogotá)