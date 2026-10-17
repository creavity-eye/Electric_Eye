# Cola de trabajo (modo nocturno y diurno)

Fuente de verdad de lo pendiente. La lee y actualiza el coordinador en cada despertar (`.claude/skills/modo-nocturno/SKILL.md`).
Cada tarea tiene su encargo completo en `docs/noche/tareas/<rama>.md` (+ reglas comunes en `_comun.md`), su rama y su
worktree `/tmp/claude-0/wt-<rama>`; el trabajo sin commit se respalda en GitHub como `wip/<rama>`.

Estados: ⏳ pendiente · 🔄 en marcha · ⏸ en pausa · 🔍 verificando/fusionando · ✅ en main (con commit) · ⛔ bloqueada (motivo).
Orden = prioridad. `qa-catalogo` siempre la última.

| Rama | Tarea | Estado | Agente (sesión actual) | Commit en main / nota |
|---|---|---|---|---|
| `ciudad-edificios` | Edificios 3D con sombras, fachadas y tejados | 🔄 | aa6e498c9f526f635 | |
| `ciudad-vida` | Vida de calle, suelo, agua y árboles | ✅ | | c548d2e (determinista; probado con OSM real de Florencia) |
| `starship-mision` | Starship: misión completa y profesional | ✅ | | 36f71c5 (2 pasadas) |
| `arsenal-aereo` | Helicópteros, drones y defensa antiaérea | 🔄 2.ª pasada | a59d7e791d7aef424 | 1.ª en main (54a24e8, 35 piezas); 2.ª: Tor-M2 y defensas distinguibles |
| `arsenal-naval` | Armadas por país | 🔄 2.ª pasada | a71f05900a52ac33d | 1.ª en main (1fa538c, 33 piezas); 2.ª: fidelidad Burke, fragatas, portaaviones, acabado |
| `hitos-ajuste` | Coordenadas exactas (GCJ-02 y auto-ajuste OSM) | ✅ | | b1e26fd (129 contrastados, 11 GCJ-02 convertidos, 14 sustituidos; pruebas 12/12, 13/13, MCP 7/7) |
| `arsenal-terrestre` | Fuerzas terrestres por país | ✅ | | e89ff2b (40 piezas, 2 pasadas) |
| `arsenal-misiles2` | Misiles por país (2.ª tanda) | ✅ | | 23cb395 (45 piezas, 2 pasadas) |
| `readme-final` | README visual, cuadro comparativo y vídeos | ✅ | | 31db780 (falta refrescar con las imágenes de las ramas de esta noche: lo hace qa-catalogo) |
| `qa-catalogo` | Prueba final de todo el catálogo en el editor | ⏳ | | después de todas las demás |

## Modo
- **A (día, por defecto):** máximo 3 agentes a la vez; al terminar uno, entra el siguiente de la cola.
- **D (noche, solo cuando el usuario lo pide):** todas las tareas en paralelo, despertador horario y reanudación
  automática tras agotarse los créditos. Ver la skill.

## Despertador activo
trig_01NUvPiRicve9sm9p6TiKH7a · cada hora en el minuto :18 · modo D desde el 17-10-2026 04:18 UTC (23:18 en Bogotá)