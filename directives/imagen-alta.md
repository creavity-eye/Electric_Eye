# Imagen de satélite de alta resolución (z15–19)

**Qué:** en los planos cercanos (despegue y captura de Starship, ciudad) el estilo Hiperreal monta una capa de imagen de
alta resolución por encima de la foto EOX (que solo llega a z14). Entra suave entre z14,8 y z15,6.

**Proveedor (decisión del usuario, 11-11): Esri World Imagery SOLO por el endpoint autenticado de ArcGIS Location
Platform** (`ibasemaps-api.arcgis.com/.../World_Imagery/MapServer/tile/{z}/{y}/{x}?token=…`) con la clave `ESRI_API_KEY`
en `.env`. Las teselas públicas sin autenticar NO valen para reels comerciales (licencia verificada): no se usan.
- **Sin clave**: la capa no se monta y se usa el respaldo procedimental sobre ESA WorldCover; el editor avisa una vez
  («Falta la clave de Esri…») en proyectos Hiperreal que llegan a z ≥ 15.
- Configurable en `.env` (nunca en git; plantilla en `.env.ejemplo`): `EE_IMAGEN_ALTA=esri|mapbox|url|ninguno`,
  `ESRI_API_KEY`, `EE_IMAGEN_ALTA_CLAVE` (otros proveedores), `EE_IMAGEN_ALTA_URL`, `EE_IMAGEN_ALTA_CREDITO`.
- Servidor: `servidor/imagen-alta.mjs` (`/imagen-alta/{z}/{x}/{y}.jpg`, `/imagen-alta/estado`). Caché en
  `$EE_DATOS_GRANDES/imagen-alta/<proveedor>/` (fuera del repositorio).
- Sin red o si el proveedor falla: 204 y queda la foto EOX con el detalle procedimental de ESA WorldCover
  (`servidor/cobertura-teselas.mjs`, mezcla suave de clases). Nunca un plano liso.

**Atribución obligatoria** en la línea de fuente del vídeo cuando algún plano llega a z ≥ 15 (`src/overlay.ts`):
- ES: «Imagen: Esri, Maxar, Earthstar Geographics y comunidad GIS»
- EN: «Imagery: Esri, Maxar, Earthstar Geographics and the GIS User Community»

**Uso comercial:** publicar o monetizar reels con imagen de Esri exige revisar los términos de uso de Esri (cuenta de
ArcGIS y su licencia de contenido; el uso del endpoint público tiene límites). Antes de un uso comercial, confirmar la
licencia o cambiar `EE_IMAGEN_ALTA` a un proveedor con licencia propia.

**Prueba:** `scripts/prueba-critico-starship.mjs` (Esri por defecto, `ninguno` la apaga, plantilla de URL, `.env` en
`.gitignore`, crédito ES/EN). Verificación visual: circuito del PC (`execution/circuito/pedir.py`), t=0 y t=31–33 del
reel Necoclí con suelo nítido.
