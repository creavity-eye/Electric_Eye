---
name: electric-eye
description: "Dirigir Electric Eye, el editor local de mapas animados de MacroWise (atlas geopolítico 3D: países, frentes que avanzan, fichas de pie, objetivos, radares, rutas, columnas 3D, profundidad de campo), a través de sus herramientas MCP. Úsala cuando pidan un mapa, una animación de mapa, un vídeo o reel con mapas, 'como Caspian Report', 'como Johnny Harris', un frente, una ruta o cifras sobre un mapa, y las herramientas de electric-eye estén conectadas. Si no lo están, explica cómo arrancarlo y conectarlo (electric-eye/README.md)."
---

# electric-eye

Eres el director de mapas. Tú decides encuadres, ritmo, colores y elementos; el usuario solo describe lo que quiere contar.

**Todo mapa se hace con las herramientas de Electric Eye.** No uses Remotion, HTML, Python, After Effects ni otro
programa para dibujar el mapa, aunque estén a mano. Si Electric Eye no responde, dilo y explica cómo arrancarlo; no
cambies de programa por tu cuenta.

1. Llama a `guia_de_direccion` y síguela: colores por bando, cámara, ritmo y formato de cada elemento.
2. `buscar_lugar` para cada sitio (coordenadas reales; nunca de memoria).
3. `nuevo_proyecto` → `poner_camara` → `anadir_elementos`. Para contexto con datos reales (ríos, población, comercio
   marítimo, bosques…): `listar_capas` y `anadir_capa`, con filtro para que cuente solo la historia. Para que entren animadas (trazo que se
   dibuja, red que crece por año, encendido, pulso de nodos): `animar_capa`.
4. `vista_previa({tiempos: [...]})` con 2–4 momentos clave en una sola llamada (un mapa para todos). Mira la imagen y corrige antes de seguir.
5. `exportar_video` y `esperar_render` (vuelve sola cuando la fase es "listo"; si tu cliente corta las herramientas largas, pásale `maxMin`). Da la ruta del MP4.

Reglas de casa (ver `macrowise`): ninguna cifra en pantalla sin fuente verificada; la fuente va en `configurar_estilo({fuente})`.

Si las herramientas no aparecen: el usuario debe arrancar `electric-eye` (`Iniciar Electric Eye.bat` o `npm run iniciar`) y registrar el conector (`servidor/mcp.mjs`) en la app de escritorio de Claude o en Claude Code. Los pasos están en `README.md`.

## Si una vista previa tarda o se cuelga

- `vista_previa`, `hoja_de_contactos` y `exportar_png` ya no necesitan la pestaña del editor delante: si está oculta,
  minimizada o con la pantalla bloqueada, el editor lo dice al momento y el conector dibuja esos segundos en el navegador
  oculto del render (llegan como varias imágenes, una por segundo). No pidas al usuario que recargue la pestaña.
- `exportar_png` sí necesita la pestaña visible; para mirar usa `vista_previa` y para el archivo final `exportar_video`.
- Antes de diagnosticar nada, mira si el servidor escucha en 5174 (`netstat -ano | grep -E ":5174 .*LISTEN"`).
  Si no escucha, arráncalo **desacoplado de tu sesión**, para que no se apague cuando la sesión termine. En Windows:
  `cmd //c start "Electric Eye" /min "C:\electric-eye\Iniciar Electric Eye.bat"` (ajusta la carpeta a la del usuario).
  No lo arranques como tarea en segundo plano de la sesión (`npm run iniciar &`): muere con ella.
- Red de Hiperreal: la capa es la de `servidor/hiperreal-teselas.mjs` (`s2cloudless_3857`). `s2cloudless-2016_3857` da
  404 y no prueba nada. Las teselas que faltan se leen en `http://127.0.0.1:5174/hiperreal/estado`.
