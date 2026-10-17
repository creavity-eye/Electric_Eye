# Ciudades reales · contexto común (léelo entero)

## Qué pide el usuario
Ciudades reales en el mapa, con exactitud: edificios, calles, autopistas, ríos y sus puentes, parques, vías de tren,
monumentos, y todos los elementos 3D que componen una ciudad (casas, edificios por región, calles, cruces, semáforos,
farolas, puentes, interiores de casa, puertas, ventanas…). Unas 100 ciudades principales del mundo (Tokio, Shenzhen,
París, Nueva York, Washington…). Versión 3D y, como mínimo, mapa 2D real de cada una.

## Restricciones técnicas (importantes)
- Este servidor de desarrollo solo llega a GitHub (raw.githubusercontent.com). openfreemap.org, OSM/Overpass, Geofabrik,
  Protomaps, Sketchfab, etc. están BLOQUEADOS aquí, pero el PC del usuario sí tiene internet.
- El editor ya usa el estilo vectorial de OpenFreeMap (`src/estilos.ts`, `calles: 'https://tiles.openfreemap.org/styles/liberty'`):
  teselas del planeta con el esquema OpenMapTiles (datos OpenStreetMap). Capas útiles: `building` (con `render_height`,
  `render_min_height`, `colour`, `hide_3d`), `transportation` (class motorway/trunk/primary…, `brunnel`=bridge/tunnel, rail),
  `transportation_name`, `water`, `waterway`, `park`, `landuse`, `landcover`, `aeroway`, `poi`, `place`.
  El esquema está en GitHub: https://raw.githubusercontent.com/openmaptiles/openmaptiles/master/layers/<capa>/<capa>.yaml
  (léelo para usar los nombres de campos exactos).
- Como aquí no se pueden bajar teselas reales, prueba con datos sintéticos que imiten el esquema (GeoJSON local) y deja
  claro en el informe qué está verificado aquí y qué solo podrá verificarse en el PC del usuario. No inventes que funciona.
- Atribución obligatoria donde se usen datos OSM: «© OpenStreetMap contributors» (+ OpenFreeMap / OpenMapTiles).
- Medidas de monumentos y edificios: reales, con fuente o con la incertidumbre marcada en un comentario.

## Nivel de calidad 3D
El del tractor, la cosechadora y el camión minero de `src/modelos-civiles-ciudad.ts` (imagen
`docs/img/civil-ciudad-detalle-vehiculos.jpg`; utilidades `perfil()`, `ruedaReal()` y el kit `src/kit-vehiculos.ts`):
siluetas fieles, biseles, normales suaves, texturas de lienzo con semilla fija, oclusión en color de vértice, detalles que
identifican la pieza. Ejes: x derecha, y adelante, z arriba; construido en metros, normalizado a largo 1 con
`userData.metros`. Materiales nuevos por pieza, geometrías y texturas compartidas.

## Reglas
- Trabaja SOLO en tu worktree; sin push; nunca pkill/killall; el puerto 5174 es de otros. Mata solo tus PID.
- `npx tsc --noEmit -p .` y `npm run build` deben pasar. No hagas commit de dist/.
- Banco de pruebas propio en `scripts/<tu-tema>/` con vite en tu puerto; imágenes en `docs/img/<tu-tema>*.jpg`. Míralas con
  ojo crítico e itera. Chromium: /opt/pw-browsers/chromium, args ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'].
- Commit en español, comentarios en el estilo del repo, terminando con:
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01X7ngWhTgCHWH4KjAfksNdX
- Informe final en español, conciso: qué hiciste, tablas, imágenes, qué está verificado y qué no, hash del commit.
