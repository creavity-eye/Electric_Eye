# Auditoría visual · 2026-10-18

Solo detección (nada corregido). Navegador Chromium con SwiftShader, editor en desarrollo (Vite) sobre la rama `auditoria-visual`.
Tamaños: 1920×1080, 1600×900, 1366×768, 1280×720. Trabajos y Renders con datos simulados (sin servidor local). Además de mirar cada captura se
midió por DOM: scroll horizontal del documento, elementos fuera de pantalla y textos con recorte.

Cobertura: Escenarios (galería, scroll y hoja «Renderizar»), Ciudades, Renders, Trabajos, Exportar vídeo (ventana de progreso forzada),
menú «⋯ Más», Demo, Inspector con elemento, Chat y Editor a 1600×900 y en los otros tres tamaños.
«Nuevo» (confirmación nativa), «Abrir» (selector de archivos) y «Guardar» (descarga) no abren ventana propia del editor y no se pudieron capturar.

Sin defectos en: Escenarios (tarjetas, miniaturas, filtros 16:9/9:16 y hoja de render), Renders (barras, botones), ventana Trabajos,
ventana Exportar vídeo, menú «⋯ Más» (todas las acciones alcanzables), barra superior. Sin scroll horizontal del documento en ningún tamaño.
Los títulos largos con «…» (Renders, Ciudades) son recortes intencionados con puntos suspensivos y no se cuentan.

## Tabla de defectos

| # | Pantalla | Tamaño / tiempo | Defecto | Gravedad | Captura |
|---|---|---|---|---|---|
| 1 | Editor · vista previa Reel (los 4 escenarios) | Irán 6,6/17,6/28,6/39,6 s; Taiwán, Ormuz y Ucrania en los 4 tiempos | Una caja blanca vacía (con texto fantasma) asoma por detrás de la insignia de fecha de arriba a la izquierda («2024», «JUN 2025», «2026», «17 OCT 2026»): dos rótulos solapados | Alta | `docs/img/auditoria-reel-iran.jpg`, `auditoria-reel-taiwan.jpg`, `auditoria-reel-ormuz.jpg`, `auditoria-reel-ucrania.jpg` |
| 2 | Editor · vista previa Reel | Taiwán 27,3 s; Ormuz 16,4 y 26,7 s | La leyenda cambia de sitio entre tiempos: de abajo-izquierda pasa al centro-derecha (Taiwán 27,3 s, Ormuz 26,7 s) o sube unos 40 px (Ormuz 16,4 s). En Taiwán 27,3 s aparece además una segunda leyenda («Rutas marítimas») arriba a la derecha | Alta | `auditoria-reel-taiwan.jpg`, `auditoria-reel-ormuz.jpg` |
| 3 | Editor · vista previa Reel | Irán 39,6 s; Taiwán 37,8 s; Ormuz 36,9 s; Ucrania 31,5 s | El rótulo de cierre (EL ESCUDO, ROTO; EL ESTRECHO DE TAIWÁN; 34 KILÓMETROS DE AGUA; KILÓMETRO A KILÓMETRO) se pisa con la línea de fuentes de abajo; en Taiwán y Ucrania la línea de fuentes tiene dos renglones y queda tapada en parte | Media | `auditoria-reel-iran.jpg`, `auditoria-reel-taiwan.jpg`, `auditoria-reel-ucrania.jpg` |
| 4 | Editor · vista previa Reel | Irán 17,6/28,6/39,6 s; Taiwán 6,3/16,8 s; Ormuz 36,9 s | La línea de fuentes (blanco fino sobre mar o papel claros) casi no se lee: contraste insuficiente | Media | `auditoria-reel-iran.jpg`, `auditoria-reel-taiwan.jpg` |
| 5 | Editor · panel izquierdo (Estilo) | 1600, 1366 y 1280 | Los nombres de estilo se parten a mitad de palabra: «Docume/ntal», «Geopolíti/co», «Realista (montañ/as)», «Atlas 3D (geopolíti/co)» | Media | `auditoria-editor-1280.jpg` |
| 6 | Editor · panel izquierdo | 1366×768 y 1280×720 | Al abrir el editor «Herramientas» y «Elementos» quedan fuera de la vista, bajo Estilo (el panel mide 1129 px de alto en 632 visibles); hace falta desplazarlo | Media | `auditoria-editor-1280.jpg` |
| 7 | Editor · línea de tiempo | 1600×900 (5 de 8 pistas), 1366 y 1280 (4 de 8) | Solo caben 3 a 5 pistas y la última se ve cortada por la mitad («Ficha 2»); el resto exige desplazar la lista | Media | `auditoria-editor-1600.jpg` |
| 8 | Editor · barra superior | 1600, 1366 y 1280 | El campo del nombre recorta el texto («Demo — El Gc», «Demo — El (» a 1280) y el selector de formato muestra «16:9 · 10» en lugar de «16:9 · 1080p» | Baja | `auditoria-editor-1600.jpg`, `auditoria-editor-1280.jpg` |
| 9 | Editor · panel Chat | 1600, 1366 y 1280 | El desplegable «Plantillas» se queda en «Plantill…» o «Plai» | Baja | `auditoria-editor-1600.jpg`, `auditoria-editor-1280.jpg` |
| 10 | Editor · Inspector (Ruta, «Unidad que viaja») | 1920 a 1280 | La lista de unidades corta el texto por la derecha («Sky Sabre / Land Ceptor (lanzador d…») y el cuadro queda cortado por abajo | Baja | `auditoria-inspector-1366.jpg` |
| 11 | Ciudades · tarjetas | 1280×720 | Recortes: «Emiratos Árabes Unidos», «Oriente Medio» y varios monumentos 3D se cortan por el borde de la tarjeta; a 1920–1366 solo se corta un monumento («3D Iglesia del Salvador…») | Baja | `auditoria-ciudades-1280.jpg` |
| 12 | Editor · vista previa Reel | Irán 6,6 s | La vista previa muestra la píldora «Cargando el atlas…» mientras ya hay mapa (puede ser el estado de carga de teselas; no se repitió con más espera) | Baja | `auditoria-reel-iran.jpg` |

## Notas

- Los controles de zoom, la insignia «Relieve: …» y la escala de 300 km son del editor y no salen en el vídeo: no se cuentan como solapes.
- La galería a 1920 y 1600 deja columna central estrecha con mucho margen vacío; no es un defecto, solo mucho aire.
- La leyenda desaparece cuando entra el rótulo de cierre en los 4 escenarios; parece intencionado.
- Detalle de reproducción: scripts temporales en `.tmp/` (no versionados), puerto 5731.
