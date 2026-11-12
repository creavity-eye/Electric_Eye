# Uso avanzado

Instalación a mano, conexión con la app de Claude o Claude Code, herramientas del conector y edición a mano. Para
empezar basta el [inicio rápido del README](../README.es.md#inicio-rápido-windows).

## 0. Instalación automática (recomendada)

Doble clic en **`Instalar Electric Eye.bat`**. Instala Node.js si falta, las dependencias, conecta Electric Eye con la
app de escritorio de Claude y con Claude Code, crea el acceso directo **Electric Eye** en el escritorio y lo arranca.
Al terminar, cierra y vuelve a abrir la app de Claude.

Desde entonces, el icono **Electric Eye** del escritorio hace todo cada vez: busca actualizaciones, reinicia el editor
si ya estaba abierto y abre la pestaña en el navegador.

O pídeselo a Claude Code en tu PC: *"Clona https://github.com/TimothyArcher90/Electric_Eye en D:\electric-eye y
ejecuta `Instalar Electric Eye.bat`"*.

## 1. Instalar y arrancar a mano

Necesitas Node.js 20 o superior y Chrome o Edge.

- **Windows:** doble clic en `Iniciar Electric Eye.bat` (se actualiza con `git pull` y la primera vez instala dependencias).
- **Cualquier sistema:** `npm install` y luego `npm run iniciar`.

Se abre `http://127.0.0.1:5174`. Deja esa pestaña abierta: es donde se renderiza. El indicador **● Claude** de la
barra superior se pone verde cuando el chat está conectado.

## 2. Conectar el chat de Claude

### App de escritorio de Claude (recomendado)

Edita el archivo de configuración de la app:

- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "electric-eye": {
      "command": "node",
      "args": ["D:\\electric-eye\\servidor\\mcp.mjs"]
    }
  }
}
```

Cambia la ruta por la de tu carpeta y reinicia la app. En un chat nuevo verás las herramientas de Electric Eye.

### Claude Code

```bash
claude mcp add electric-eye -- node "D:\electric-eye\servidor\mcp.mjs"
```

> El chat de claude.ai en el navegador no puede llegar a tu ordenador: para dirigir el editor usa la app de escritorio
> o Claude Code. El modelo sigue siendo Claude en la nube; lo único local es el conector y el editor.

## 3. Pedir una pieza

Ejemplos de órdenes:

- "Mapa de 20 s en 16:9: Irán en naranja, frente verde que entra en Irak desde el sur, flota en el golfo de Omán,
  objetivo que late sobre Bandar Abbas y título 'El estrecho de Ormuz'. Cámara baja hacia Ormuz."
- "Ahora sácame la versión Reel" (pasa a 9:16, adapta la cámara, revisa y exporta).
- "Pon columnas 3D con la producción de petróleo de Arabia Saudí, Irak e Irán (te paso las cifras)."
- "Exporta el vídeo."

Claude sigue `servidor/guia-de-direccion.md` (colores por bando, ritmo, cámara, formatos) y revisa cada pieza con
vistas previas antes de exportar.

### Dónde se guardan los archivos

Por defecto, en Windows con disco D: **`D:\Electric Eye (Carpeta Madre)\Salidas`** (una carpeta por mapa con sus vídeos, PNG y proyecto; lo del esquema antiguo se mueve solo a `D:\Electric Eye (Carpeta Madre)\Antiguo`); si no hay disco D,
en `salidas/` dentro de la carpeta de Electric Eye. Para cambiarla, pídeselo al chat ("guarda las salidas en
E:\Videos\Mapas") o edita `electric-eye.config.json` (`{"salidas": "..."}`). La variable `EE_SALIDAS` tiene prioridad.

Si la carpeta de salidas deja de responder (un USB en D: que falla o se desconecta), Electric Eye no se cae: lo
comprueba en cada guardado, guarda en `salidas/` dentro de la carpeta del programa (`C:\electric-eye\salidas`) y lo
avisa en la ventana negra, en `/salud` y al chat (`carpeta_de_salida`). Cuando D: vuelve, la usa sola otra vez.

### Cola de render (varios vídeos seguidos)

- `GET http://127.0.0.1:5174/api/render/cola`: el que se está haciendo, los que esperan (con `empiezaEn` y `restante`
  en segundos) y los últimos terminados (con su ruta o su error). Desde el chat: `cola_de_render`.
- `POST /api/render/lote` con `{"proyectos": [{"proyecto": {...}, "anchoCss": 960, "carpeta": "Escenarios/01 El mundo en 2026"}]}`
  encola varios. Con `carpeta` (o `"escenario": {"n": 1, "titulo": "El mundo en 2026"}`) el vídeo se guarda en
  `<salidas>\Escenarios\01 El mundo en 2026\El mundo en 2026 · Horizontal.mp4` (o `· Vertical`).
- Atajo: `node scripts/encargar-lote.mjs <carpeta con NN-id.16x9.json y NN-id.9x16.json> [--solo 01,04] [--ver]`.
- Un render que no avanza en 120 s (15 min si el PC no tiene tarjeta gráfica) se corta solo y la cola sigue; también
  si 3 fotogramas seguidos se quedan esperando al mapa (sin internet). Cancelar funciona también mientras se prepara.

### Calidad y velocidad del render (12-11)

- **Composición en la GPU, una sola pasada WebGL2 (EXPERIMENTAL, solo con `?compositorGL=1`)** (`src/compositor-gl.ts`): profundidad de campo, bruma, perspectiva
  aérea, niveles, etalonajes, película, halation, viñeta y grano corren en sombreadores sobre el cuadro, que sube una vez
  a la tarjeta y baja una vez. Medido en SwiftShader (12-11): a 960×540 da la misma imagen (diferencia media ≤ 0,45/255)
  pero a 1920×1080 tardó ×12 la ruta del lienzo 2D y su modo de calidad (coma flotante y tramado) dio un error de WebGL,
  así que NO va por defecto hasta medirlo en una GPU real.
  `?renderClasico=1` vuelve a la ruta de antes (referencia de `npm`/`node scripts/prueba-render-rapido.mjs`).
- **Calidad al techo en el vídeo final**: supermuestreo ×2 siempre (también sin tarjeta; solo lo baja el tope de memoria
  a 4K largo), anisotropía máxima y filtrado trilineal en toda textura con mipmaps (`src/filtrado.ts`) y bitrate de 0,35 bits
  por píxel (1080p/30 ≈ 22 Mbps, 4K/60 = 160 Mbps; `bitrateAlto` en `src/formatos.ts`).
- **Borrador rápido** (botón «Borrador rápido»): 720p, ≤ 30 fps, sin desenfoque de movimiento, sin profundidad de campo
  y sin supermuestreo. Es solo para revisar ritmo y encuadre; el vídeo final no cambia.
- Medir: `node scripts/perfil-render.mjs proyecto.json 0 30` con `?perfil=1` lista cada etapa (`cm.*`; con `compositorGL=1`, `cm.gl.*`).

La API solo acepta peticiones del propio editor (`127.0.0.1:5174` y `localhost:5174`) o de programas locales sin
origen; otra web abierta en el navegador recibe un 403. Para `npm run dev` añade su origen con
`EE_ORIGENES=http://localhost:5173`. Prueba de todo esto sin tarjeta gráfica ni red: `npm run prueba-servidor`.

Para no ocupar el disco C, pon también la carpeta de Electric Eye en D: (por ejemplo `D:\electric-eye`): ahí quedan
`node_modules` y la caché.

### Herramientas del conector

| Herramienta | Qué hace |
|---|---|
| `guia_de_direccion` | Reglas de estilo y formato de cada elemento |
| `buscar_lugar` | Países, ciudades y mares con coordenadas reales (sin conexión) |
| `nuevo_proyecto` / `configurar_estilo` | Formato, duración, fps, estilo y ajustes |
| `cambiar_formato` | Pasa la pieza a Reel (9:16) u horizontal (16:9) adaptando la cámara |
| `planos_de_camara` | Planos de documental encadenados: establecer, acercar, alejar, órbita, deriva, seguir ruta |
| `poner_camara` | Keyframes de cámara por lugar o coordenadas |
| `anadir_elementos` / `editar_elemento` / `borrar_elementos` | País, frente, ficha 3D, peana, unidad, pin, ruta, texto, zona, trama, foco, tráfico, título, columna 3D, recorte, gráfico |
| `ver_estado` | Lo que hay ahora en el editor |
| `vista_previa` | Renderiza un fotograma (o varios con `tiempos`, en un solo mapa) y se lo enseña a Claude |
| `exportar_png` / `exportar_video` / `estado_exportacion` / `esperar_render` | Archivos finales en `salidas/`; `esperar_render` vuelve cuando el vídeo está listo |
| `cola_de_render` | Vídeos encargados: en marcha, en cola (cuándo empiezan) y terminados |
| `guardar_proyecto` / `abrir_proyecto` | Proyectos `.mapa.json` |
| `carpeta_de_salida` | Consulta o cambia dónde se guardan los archivos |

## 4. Editar a mano

| Paso | Qué haces |
|---|---|
| Encuadre | Botones **▭ Horizontal** (16:9) y **▯ Reel** (9:16) arriba, o el selector de formato (4K, 4:5, 1:1, 4:3). Al cambiar de orientación la cámara se adapta sola, y en Reel aparece la guía de zona segura (tecla `G`). |
| Estilo | **Atlas 3D** por defecto; también Documental, Geopolítico, Realista (montañas), Noche, Minimal, Satélite y Calles. **Ajustes del estilo**: globo, relieve, terreno 3D, ríos, mares, provincias, grano, viñeta, profundidad y etalonaje. |
| Cámara | Navega (arrastrar mueve; clic derecho o Ctrl + arrastrar gira e inclina) y pulsa **K** para fijar un keyframe. |
| Elementos | País, Frente, Ficha, 3D, Ruta, Pin, Texto, Zona y Título. Cada uno tiene su barra en la línea de tiempo. |
| Exportar | **Exportar vídeo** (MP4 con H.264 si el navegador lo soporta, si no VP9/AV1) y **Capturar PNG**. |

Atajos: `Espacio` reproducir · `K` keyframe · `←/→` fotograma (con `Shift`, 1 s) · `Supr` borrar · `Ctrl+Z / Ctrl+Y`
deshacer y rehacer · `Esc` cancelar · `G` guías de zona segura. El botón ◐ cambia entre tema claro y oscuro.

**Copiar el estilo de una referencia:** `referencias/README.md` (proceso) y `referencias/caspian-report-ficha.md`
(ingeniería inversa de la referencia de la que sale el estilo Atlas 3D). **Estilo → Importar estilo…** carga un JSON
con paleta, rampa de altitud, rótulos y opciones.

