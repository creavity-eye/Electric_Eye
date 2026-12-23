---
name: entrega-video
description: Protocolo por defecto para hacer y ENTREGAR cualquier vídeo o reel de Electric Eye (lanzamientos, órbita, guerras, ciudades, plantillas, 16:9 y 9:16, ES/EN) — referentes medidos antes de construir, construir, crítico de vídeo y juez de entrega con veto, render en el PC del usuario con un comando, lectura del informe que sube a wip/revision-pc y veredicto. Úsala SIEMPRE que se vaya a dar por bueno, subir o enseñar un vídeo, cuando el usuario diga «entrega», «renderiza», «¿está listo el reel?», «revisa el vídeo», o al cerrar una tarea que cambie lo que se ve en un vídeo. También sirve de plantilla para el bucle de calidad de otros procesos (mapas, ciudades, combates).
---

# Entrega de vídeo · protocolo (13-11-2026)

Por qué existe: el 12-11 se dio por bueno un reel con el cohete que crecía de golpe, cortes secos y planos negros; el 13-11
el crítico de vídeo dio **0 hallazgos** a una versión con textos pisados en 9:16, títulos que saltaban, la nave que frenaba
tras separarse y un corte seco de la torre a la órbita (`docs/noche/pendientes-reales.md`). Un vídeo de Electric Eye solo
se entrega cuando pasa TODOS los pasos de abajo, en orden. Reglas de `CLAUDE.md` que este protocolo aplica: 4 (referentes
siempre), 7 (cero omisión), 8 (resolver, no quejarse), 9 (subir con control de calidad), 10 (juez absoluto), 11 (evaluador
más duro que el autor) y 12 (cada aprendizaje = regla + herramienta + prueba).

Antes de empezar: lee `docs/APRENDIZAJES.md` y el registro de aprendizajes de `CLAUDE.md`. Mide `uptime`; toda ejecución con
navegador va con `flock /tmp/claude-0/chromium.lock …` y en tu propio puerto (nunca el 5174).

## Paso 0 · Referentes medidos ANTES de construir
| Qué | Comando | Umbral / salida |
|---|---|---|
| Elegir el referente real del tipo de plano (transmisión de SpaceX, fotos NASA, AI Telly, satélite del sitio) | `ls referencias/videos/ docs/referencias/`; ficha en `referencias/videos/<slug>/ficha.md` | Sin referente no se cierra (regla 4) |
| Si el usuario trae un vídeo/foto nuevo | `python3 execution/extraer_fotogramas.py <video> --nombre <slug> --fps 1` y leer TODAS las hojas con Read (`directives/referencias-video.md`) | `ficha.md` rellena: planos, luz, ritmo, rótulos |
| Medirlo | `python3 execution/medir_estilo_video.py <slug> --tramos tramos.json` (o `--imagenes a.jpg …`) | `medidas.json`: lum, contraste, R/B, sat, sombra por tramo. Es lo que el juez usa de rango |
| Tono de la tierra | satélite del MISMO sitio (Sentinel-2), no el referente de estilo (`scripts/critico/prueba-tono-satelite.py`) | — |

Si falla (no hay referente del tipo de plano): búscalo (NASA, ESA, Wikimedia Commons, transmisión oficial) y mídelo; nunca
construyas a ojo.

## Paso 1 · Construir
El proyecto vive en `scripts/cine-graficos/proyectos/<id>.<formato>.json` (o lo crea el chat/MCP). Siempre los dos formatos
(16:9 y 9:16) y los dos idiomas. Cada cambio general (cámara, rótulos, agua, color) se prueba en node antes de renderizar
(p. ej. `scripts/prueba-encuadre-orbita.mjs`, `scripts/prueba-telemetria-fisica.mjs`).

## Paso 2 · Crítico de vídeo + juez de entrega (local, SwiftShader)
| Paso | Comando exacto | Pasa si |
|---|---|---|
| 2a. Build del worktree | `npm run build` (o `--dist=<dist de otro worktree del mismo commit>`) | sin errores |
| 2b. Juez sobre el vídeo ENTERO, 16:9 | `flock /tmp/claude-0/chromium.lock node scripts/qa/juez-entrega.mjs scripts/cine-graficos/proyectos/<id>.16x9.json --puerto=<tu puerto> --salida=.tmp/juez-16x9` | «Juez de entrega: APROBADO» |
| 2c. Igual en 9:16 | `… <id>.9x16.json … --salida=.tmp/juez-9x16` | APROBADO |
| 2d. Si ya tienes los fotogramas del crítico | `node scripts/qa/juez-entrega.mjs <proyecto> --carpeta=<salida del crítico>` | (no vuelve a renderizar) |
| 2e. MIRAR con Read, plano a plano, contra el referente | `.tmp/juez-*/mirar-NN.jpg` (9 fotogramas por hoja, 3 por fila, con su segundo) y `.tmp/juez-*/hoja.jpg` (hallazgos en rojo/ámbar) | Escribe la lista de defectos ANTES de decir «bien»: escala, encuadre, rótulos (¿alguno pisa la telemetría?), cortes, color, luz, sombras, texturas, transiciones, ritmo |

El juez (`execution/juez_entrega.py`) reúne y **veta** (cualquier «alta» = RECHAZADO):
- Crítico (`execution/critico_video.py`): CORTE (plano < 1,5 s), VACIO (> 55 % negro liso), ESCALA (sujeto ×2,5 en un plano
  o penacho > 22 %), ENCUADRE, TEXTO (cajas que se pisan, > 4 bloques), COLOR (sat. foto > 0,55, vídeo > 0,40), QUEMADO
  (índice de tierra > 1,42; mediana > 1,2), MAR (agua < 0,18 de luz con tierra de día, R/B > 0,55, bloques rectos), SUJETO.
- Referentes medidos, por registro: **tierra** dentro de p25–p75 de us-space-force (lum 0,24–0,62, contraste 0,38–0,75,
  R/B 0,68–1,94, sat 0,14–0,49); **espacio** dentro de us-space-force + fotos NASA (lum 0,09–0,22, contraste 0,19–0,71,
  R/B 0,55–1,20, sat 0,14–0,54). Fuera > 10 % del ancho del rango = alta; en el borde = media. Luces reventadas ≤ 2 %.
- TEXTO-SALTO: un título quieto que salta > 50 px (en 1080) de un segundo a otro.
- NEGRO/CONGELADO (≥ 2 s idénticos a 1 fps); RITMO (≥ 9 s sin cambio visual ni texto nuevo: media).
- `execution/juez_extra/*.py`: umbrales de otros agentes (ver «Añadir un umbral»).
- **Cada género con su vara** (`execution/genero_estilo.py`, por el `estilo` del proyecto): todo lo de arriba de foto
  (referentes de AI Telly, COLOR, QUEMADO, MAR, VELO, luces reventadas, SUJETO por luz, PUEBLO-CREMA, MAR-GRIS/TRAMA) solo
  en hiperreal, satélite y tierra (y en noche, que aún no tiene rango propio). Una **carta** (atlas, documental, minimal…)
  se juzga contra la cartografía real de `scripts/qa/calibracion-lavado.json` (luz media y p98−p2), LAVADO (p98−p2 < 0,12)
  y SUJETO-CARTA (ΔE ≥ 10 a lo largo del trazo del misil que anota el motor, a escala 1: `juez-entrega.mjs` renderiza las
  cartas a resolución de entrega). Lo que queda sin juzgar lo lista la ficha. Sin estilo (carpeta suelta, MP4 sin proyecto) cae en foto.

Si falla: arregla la CAUSA general (módulo, no el proyecto), vuelve a 2b. Si el juez veta algo que a ojo está bien, compara
con el referente real lado a lado: si el referente también caería, el umbral está mal → corrígelo con un caso nuevo en
`scripts/qa/prueba-juez-entrega.py` (que falle antes y pase después). Si ves un defecto que el juez no ve, añádelo al juez en
la misma tanda (regla 11).

## Paso 3 · Subir (regla 9)
`npx tsc --noEmit` · tus pruebas · `python3 scripts/qa/prueba-juez-entrega.py` · `node scripts/noche/verificar.mjs` (lo
corre el coordinador) → commit en tu rama → respaldo `git push origin <rama>:wip/<rama>` → fusión a `main` con `dist/`.

## Paso 4 · Render en el PC del usuario (GPU real: lo que ve el usuario manda)
- El usuario, en PowerShell normal (no dentro de Claude Code), una sola línea:
  `powershell -ExecutionPolicy Bypass -File C:\electric-eye\scripts\pc\render-revision.ps1`
  (otro proyecto: `-Proyecto scripts\cine-graficos\proyectos\<id>.9x16.json`). Hace `git pull`, arranca el servidor,
  renderiza, sigue el avance cada 30 s y sube a `wip/revision-pc/revisiones/<AAAAMMDD-HHMM>/`: `estado.txt` (fase, error,
  duración, MB, RAM, GPU), `servidor.log`, `sonda.json` (códec, tamaño, fps, duración, bitrate, audio y faststart del MP4
  real, con `scripts/qa/sonda-mp4.mjs`: node + mediabunny, sin ffmpeg), `juez.log`, las hojas de la revisión automática
  y, si el PC tiene Python (numpy, Pillow, scipy) + ffmpeg, `juez/ficha.md`, `juez/hoja.jpg` y `juez/mirar-NN.jpg` del juez
  sobre el MP4 real. La sonda y la ficha las deja `scripts/pc/juez-revision.ps1`, que `render-revision.ps1` llama al
  terminar, justo después de copiar la carpeta «Revisión»:
  `& "$Repo\scripts\pc\juez-revision.ps1" -Repo $Repo -Mp4 $e.ruta -Dest $dest -Proyecto $Proyecto`.
  Si esa línea no está en `render-revision.ps1` (compruébalo con grep), añádela: sin ella el PC no sube `sonda.json`.
- Pídeselo al usuario con esa línea exacta y el commit que debe renderizar. No esperes mirando: a los 15 min sin subida,
  plan B (regla 8): render local del tramo crítico en SwiftShader (`node scripts/qa/juez-entrega.mjs … --desde=… --hasta=…`)
  y sigue con lo demás.

## Paso 5 · Leer el informe del PC y dar el veredicto
```
git fetch origin wip/revision-pc
git ls-tree -r --name-only origin/wip/revision-pc revisiones/ | tail      # la última carpeta
git show origin/wip/revision-pc:revisiones/<sello>/estado.txt
git show origin/wip/revision-pc:revisiones/<sello>/juez.log
git show origin/wip/revision-pc:revisiones/<sello>/juez/ficha.md           # si el PC corrió el juez
git show origin/wip/revision-pc:revisiones/<sello>/sonda.json > .tmp/sonda.json
python3 execution/juez_entrega.py --sonda .tmp/sonda.json --proyecto <proyecto.json>   # especificación del MP4 real
git show origin/wip/revision-pc:revisiones/<sello>/juez/mirar-00.jpg > .tmp/pc-mirar-00.jpg   # (o las hojas de la revisión) y MÍRALAS con Read
```
| Comprobación | Umbral |
|---|---|
| `fase: listo`, sin `error` | si no: leer `servidor.log`, arreglar de raíz, pedir otro render |
| Duración del render | ≤ 30 min para 66 s (objetivo de render-fiable) |
| MP4 | h264/hevc · yuv420p · tamaño y fps del proyecto · duración ± 0,5 s · bitrate ≥ YouTube (1080p: 8 Mbps a ≤ 30 fps, 12 a 60; 4K: 35/53) y cerca del máster (0,35 bpp, 20–100 Mbps, `src/formatos.ts`) · faststart · ≤ 10 % de fotogramas repetidos · ningún congelado > 1 s |
| Imagen en GPU | la hoja del PC frente a la local: si difieren (mar, luz, sombras), manda la del PC → nueva tarea |

**Veredicto** (en la tabla del informe: Logramos · Obtuvimos · Resolvimos · Falta): «APROBADO» solo con juez local APROBADO
en 16:9 y 9:16 + render del PC listo y con la especificación + hojas del PC miradas con Read sin defectos a la pregunta
«¿pasaría por una imagen real o profesional?». Si no, «RECHAZADO: motivos» con fotograma y cifra, y cada motivo se convierte
en tarea (`docs/noche/cola.md` / `docs/noche/pendientes-reales.md`).

## Añadir un umbral al juez (otros agentes)
Un archivo `execution/juez_extra/<tema>.py` que reciba la carpeta de fotogramas (con `fotos.json`) como primer argumento e
imprima JSON: `{"hallazgos": [{"gravedad": "alta"|"media", "tipo": "LLAMA", "t": 12.0, "texto": "penacho opaco: …"}]}`.
Calíbralo con un malo conocido y su referente real en tu propia prueba de la puerta. El juez lo suma solo.

## Cómo aplicar este bucle a otro proceso (mapas, ciudades, combates…)
El bucle es siempre el mismo: **referente medido → construir → crítico automático + juez con veto → mirar con Read contra el
referente → render/captura en la máquina del usuario → informe → veredicto → cada defecto nuevo vuelve como herramienta y
prueba**. Para otro proceso, rellena esta tabla y crea su `SKILL.md` copiando la estructura de esta:
| Pieza | Vídeo (esta skill) | Mapa / estilo | Ciudad 3D | Combate / ataque |
|---|---|---|---|---|
| Referente real | AI Telly, transmisión SpaceX, NASA | ortofoto/Sentinel-2 del sitio, atlas impreso | foto aérea y a pie de calle del sitio | vídeo real del sistema, AI Telly us-space-force |
| Medida del referente | `medir_estilo_video.py` | `medir_estilo_video.py --imagenes`, `scripts/critico/prueba-tono-satelite.py` | `medir_estilo_video.py --imagenes` | `medir_estilo_video.py` |
| Crítico automático | `scripts/qa/critico-video.mjs` | `execution/detector_bache.py`, `scripts/qa/global.mjs` (12 biomas × 3 estilos) | `scripts/prueba-brutal-ciudades.mjs` | `scripts/prueba-particulas.mjs`, crítico de vídeo |
| Juez con veto | `scripts/qa/juez-entrega.mjs` | `python3 execution/juez_entrega.py <carpeta>` sobre capturas con `fotos.json` (registro tierra) | idem sobre las capturas de la prueba | idem sobre el vídeo del combate |
| Máquina del usuario | `scripts/pc/render-revision.ps1` | circuito del PC (`execution/circuito/pedir.py`, rama `wip/circuito-pc`) | idem | `render-revision.ps1 -Proyecto …` |
| Prueba de la puerta | `scripts/qa/prueba-juez-entrega.py` | la del crítico del proceso | la del proceso | la del proceso |
Reglas para el proceso nuevo: (1) el rango del juez sale de un archivo de medidas del referente, nunca de una constante a
ojo; (2) un malo conocido (versión vieja en git o captura del usuario) debe salir RECHAZADO y el referente real APROBADO en
su prueba; (3) lo que el usuario vea y el juez no, entra al juez en la misma tanda.
