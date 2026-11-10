# Render cine (Blender) · SOP

**Para qué.** Planos héroe y reels con calidad de referente (AiTelly: hora dorada, sombras largas, PBR con suciedad,
bruma, volumétricos) que el navegador no alcanza. El proyecto de Electric Eye se exporta como **paquete de escena** y se
renderiza en el PC del usuario (Dell G15: RTX 4050 6 GB, Ryzen 7 7840HS, 32 GB) con Blender 4.2+ / 5.x.
Objetivos de luz y medida: `directives/estilo-cine-realista.md` (perfil «hora dorada» por defecto).

## Flujo
1. App: **Exportar vídeo → «Render cine (Blender)»** (ES/EN) → `POST /api/render/cine` (`servidor/render-cine.mjs`) →
   `execution/blender/exportar_escena.py` escribe el paquete en `E:\ELECTRIC EYE MEJORA\OUTPUTS\render-cine\<proyecto>\`
   (si no hay E:, en `<salidas>/render-cine`). Manual:
   `python3 execution/blender/exportar_escena.py proyecto.json --salida <carpeta> [--tramos 0-5,27-32] [--fps 24] [--tiempos 12]`.
2. PC del usuario: doble clic en **`Render cine.bat`** (busca `blender.exe` en PATH, `%BLENDER%`, Program Files, Steam;
   GPU OptiX → CUDA → HIP; PNG por fotograma y MP4 con ffmpeg si está). **`Medir render.bat`**: 3 fotogramas
   (despegue 12 s, captura 31 s, vista alta 40 s) en «borrador» y «final» → `OUTPUTS\render-cine\benchmark.txt`
   (s/fotograma, VRAM pico vía `nvidia-smi`, estimación de 10 s y 60 s).
3. Revisar con `python3 execution/blender/comparar.py out.jpg ref.jpg@x,y,w,h navegador.jpg blender.png` (métricas
   lum/contraste/R-B/sat/sombra de `execution/medir_estilo_video.py`) contra el perfil de luz antes de entregar.

## Perfiles (`--perfil`)
| Perfil | Motor | Uso | Objetivo en RTX 4050 1080p |
|---|---|---|---|
| `final` (defecto) | EEVEE Next: 64 TAA, sombras suaves (sol 0,53°), GI rápida + AO, trazado de pantalla, volumétricos ligeros, motion blur 180°, AgX | reels completos | ≤ 3 s/fotograma → 60 s a 24 fps ≤ 1,2 h |
| `borrador` | EEVEE 16 muestras, sin trazado | revisar ritmo/encuadre | ≤ 1 s/fotograma |
| `heroe` | Cycles (OptiX + denoiser OptiX, adaptativo) | planos cortos (≤ 5 s) | 20–60 s/fotograma (estimado) |
`--bruma-volumetrica` (solo Cycles): bruma de altura como volumen real; por defecto la perspectiva aérea va en el shader.

## Qué construye (`escena_blender.py`)
- **Terreno real** con LOD: parche amplio (hasta 260 km, foto EOX z10–12, DEM z10–11) + parche de detalle de 12 km
  (EOX z15–16, DEM z14) fundido en el borde; curvatura terrestre; detalle procedimental (ruido macro 90 m / micro 3 m,
  relieve) para que de cerca no se vea el píxel de 10 m. Presupuesto VRAM: 2 texturas ≤ 8K (≈ 0,5 GB) + ~0,5 M vértices.
- **Plataforma en tierra firme**: el exportador comprueba con el DEM (Terrarium z14) 550 m de tierra alrededor
  (huella 250 m + margen 300 m, como `servidor/sitio-tierra.mjs`) y si no, la mueve al punto válido más cercano.
- **Océano**: color real de Sentinel-2 (sedimentos, someros) dentro del parche, mar profundo fuera, dos trenes de olas,
  espuma de rompiente en la banda de costa, reflejo Fresnel del cielo. La tierra siempre ≥ 1,2 m sobre la lámina.
- **Cielo físico** (Nishita / dispersión múltiple) con **sol real** (NOAA, ±0,1°) para lugar, fecha y hora; sin `fecha`
  en el proyecto, **hora dorada** de hoy (sol a 12° por la tarde). Lámpara solar con temperatura según elevación.
- **Perspectiva aérea** en los shaders (1 − e^(−d/38 km), color de bruma cálido hacia el sol) y **cúmulos** volumétricos
  (46 cubos de ruido, proyectan sombra).
- **Starship** (Super Heavy 71 m + nave 50 m, 9 m, 33 Raptor), **torre Mechazilla** (146 m, celosía, palillos a 102 m,
  brazo QD), mesa OLM a 20 m, granja de tanques, explanada de hormigón. PBR: acero 304L con anillos de soldadura cada
  1,83 m, chorretones de escarcha y hollín abajo; losetas hexagonales; hormigón con juntas. GLB del catálogo se importan.
- **Vuelo**: pila → separación (17 s) → regreso y **captura** del Super Heavy entre los palillos (31 s), llama metalox
  volumétrica (1400–3300 K) con luz puntual, nube de vapor del diluvio que crece.
- **Cámara**: el mismo encuadre que MapLibre (fov 36,87°, distancia por zoom, rumbo e inclinación), DOF f/2,8 en
  detalle y f/8 en general, motion blur 180°, planos de recorte dinámicos (EEVEE).
- **Etalonaje** (numpy, igual en Blender 4 y 5): AgX Medium High Contrast, dos temperaturas (luces cálidas, sombras
  frías), bloom, viñeta −18 %, grano fino.

## Fuentes de imagen y licencias
| Fuente | Resolución | Licencia | Uso aquí |
|---|---|---|---|
| EOX Sentinel-2 cloudless 2016 | 10 m | CC BY 4.0 (atribución) | **Sí** (por defecto) |
| Terrarium (AWS Open Data) | ~30 m tierra / batimetría ETOPO-GEBCO | abierta, atribución | **Sí** (relieve) |
| Copernicus Sentinel-2 L2A (escenas recientes) | 10 m | libre y gratuita (Copernicus) | posible (más reciente, con nubes) |
| USGS NAIP | 0,6 m, solo EE. UU. | dominio público | posible para sitios en EE. UU. (Starbase, Cabo) |
| PNOA (España) | 0,25 m | CC BY 4.0 | posible para España |
| Planet NICFI (trópicos) | 4,8 m | **no comercial** | no para reels monetizados |
| Maxar Open Data | 0,3 m | CC BY-NC 4.0 | no comercial |
| Esri World Imagery, Google, Bing | < 1 m | ToS prohíben descarga/caché para render | **No** |
Atribución obligatoria en el vídeo (LEEME.txt del paquete la trae).

## Reglas
- No romper el render del navegador: el paquete es una salida más. La puerta (`scripts/prueba-render-cine.mjs`) valida el
  paquete sin red ni Blender (terreno sintético) y, si hay `bpy`, construye la escena entera sin renderizar.
- Aquí (sin GPU) EEVEE corre en llvmpipe (paquetes `libegl1 libgl1-mesa-dri`): sirve para ver, no para medir tiempos.
- Cada render se mide contra el perfil antes de enseñarlo; nada de fotos «planas»: si contraste < 0,40 o R/B < 1,2 en
  hora dorada, se corrige la luz, no el texto del informe.
