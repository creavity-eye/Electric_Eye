# Circuito de prueba en el PC · SOP

**Para qué.** En la nube no hay GPU: los efectos (WebGL del navegador, Blender EEVEE/Cycles) se prueban a ciegas con
SwiftShader. El PC del usuario (Windows, Dell G15: RTX 4050 6 GB, Ryzen 7 7840HS, 32 GB; repo en `C:\electric-eye`;
salidas en `E:\ELECTRIC EYE MEJORA\OUTPUTS`) renderiza con GPU real lo que la nube pide y devuelve los fotogramas y las
medidas **sin intervención manual**, por GitHub (no hace falta abrir puertos ni que el PC esté encendido al pedir).

## Protocolo (`execution/circuito/protocolo.py`)
| Dirección | Rama | Contenido |
|---|---|---|
| nube → PC | `circuito/peticiones` | `circuito/peticiones/<id>.json`: código (rama y/o commit), proyecto (`ruta` en el repo o `receta` en línea), `tiempos` (s), `formato` 16:9/9:16, `idioma` es/en, `motores` (`navegador` con `ancho`; `blender` con `perfil` borrador/final/heroe, `codigo` y `proyecto` propios, `opcional`), `metricas`, `limite_mb` (10) |
| PC → nube | `circuito/resultados/<id>` (huérfana, 1 commit) | `resultado.json` (estado ok/parcial/error, máquina, GPU de `nvidia-smi`, por motor: commit, s/fotograma, VRAM pico, renderer WebGL, fotogramas con métricas de `execution/medir_estilo_video.py`), `<motor>-t<SSS.s>.jpg` (q85, ≤ 1920 px; baja calidad/tamaño hasta caber), `log.txt` |
Hecho = existe la rama de resultado en origin (el PC no guarda estado; reintentar = borrar esa rama).

## Cómo pido (nube)
1. Empuja el código a probar (p. ej. `git push origin HEAD:wip/<tema>`); por defecto la petición usa el `HEAD` actual.
2. `python3 execution/circuito/pedir.py crear --plantilla execution/circuito/peticiones/necocli-iss.json --esperar 30`
   o a medida: `--proyecto <ruta> --tiempos 5,12 --formato 9:16 --motor navegador --motor blender:borrador --rama R`.
3. Sin `--esperar`: `pedir.py estado <id>` y `pedir.py traer <id>` (→ `.tmp/circuito/<id>/`). `pedir.py lista`.
4. Mira los JPG (Read) y compara las métricas con el perfil de luz de `directives/estilo-cine-realista.md`. Si el
   renderer WebGL dice SwiftShader o la GPU sale vacía, la medida no vale (driver/Chrome del PC): dilo.

## Qué hace el PC (`execution/circuito/ejecutor.ps1` → `ejecutor.py`)
- Tarea programada `ElectricEyeCircuito` (al iniciar sesión, oculta): cada 2 min actualiza su propio código desde
  `origin/wip/circuito-pc` (o `main`), hace `ls-remote`, y por cada petición sin resultado:
  worktree propio en `%LOCALAPPDATA%\ElectricEyeCircuito\arbol-N` (nunca toca `C:\electric-eye`), `npm ci` solo si
  cambió el lock, Vite en el puerto 5391 (nunca 5174), Chrome/Edge instalado con `--use-angle=d3d11` (GPU real),
  `window.eeFotosCine`; Blender: `exportar_escena.py` → `blender -b … --perfil`. Muestra VRAM cada 1 s.
- Logs y copia de cada resultado: `E:\ELECTRIC EYE MEJORA\OUTPUTS\circuito\` (`ejecutor.log`, `<id>\`).
- Errores (commit inexistente, JSON roto, npm, Vite, Blender) se empujan como `estado: error` con el log: nunca
  silencio. Un motor `opcional` sin paquete/Blender queda «omitido» y no estropea el resto.
- Instalar: `execution\circuito\Instalar circuito.bat [repo]`; quitar: `Desinstalar circuito.bat`;
  ver: `ejecutor.ps1 -Estado`; un ciclo a mano: `ejecutor.ps1 -UnaVez`.

## Si el PC no responde
- `pedir.py --esperar` sale con código 3 tras el plazo. No esperes más: sigue con lo demás y deja la petición en la
  rama (el PC la atenderá al encenderse; las peticiones no caducan). Anota en el informe «pendiente de GPU: <id>».
- Si al volver hay `estado: error`, lee `log.txt` del resultado, corrige y pide de nuevo con otro id.
- Si nada responde en horas con el PC encendido: pedir al usuario `ejecutor.ps1 -Estado` (tarea, último log).

## Comprobación
`python3 scripts/prueba-circuito.py` (en `scripts/noche/verificar.mjs`): repos git temporales, render falso, sin red
ni GPU; valida petición → resultado, 9:16, límite de tamaño, errores reportados, no repetir y árbol del usuario intacto.

## Texto para pegar en el Claude del PC (instalación)
1. cd C:\electric-eye && git fetch origin && git worktree add C:\electric-eye-circuito origin/wip/circuito-pc (sin tocar C:\electric-eye).
2. Comprobar python (py -3), node, git con push, Chrome o Edge, nvidia-smi y Blender.
3. C:\electric-eye-circuito\execution\circuito\"Instalar circuito.bat" C:\electric-eye
4. powershell -ExecutionPolicy Bypass -File "%LOCALAPPDATA%\ElectricEyeCircuito\codigo\ejecutor.ps1" -UnaVez
5. Verificar la rama circuito/resultados/necocli-iss-gpu-1 y E:\ELECTRIC EYE MEJORA\OUTPUTS\circuito\ejecutor.log; corregir en execution/circuito/ y subir a wip/circuito-pc si hay errores.
6. Dejar activa la tarea ElectricEyeCircuito (ejecutor.ps1 -Estado).
