# frente-ucrania · Frente de Ucrania: recuperarlo y buscar a fondo su fuente
Decisión del usuario (17-10): «usa esa información de todas maneras; eso debe estar en alguna parte, no buscaste bien».
1. Recuperar el frente y el territorio ocupado (DeepStateMap) que quitó fuentes-libres (commit b2cbcb3; datos y uso en
   `git show b2cbcb3^:<ruta>`): capas `ocupado-serie` y `frente-*`, escenario «El frente de Ucrania», plantillas y MCP,
   actualizados a la fecha más reciente disponible. Atribución visible «Frente: DeepStateMap (fecha)». Excepción
   documentada en ATRIBUCIONES («uso decidido por el usuario el 17-10-2026; términos: deepstatemap.live/license-en.html»)
   y en la puerta «Licencias» de verificar.mjs (lista blanca explícita para DeepStateMap, el resto de NC/ND sigue bloqueado).
2. Búsqueda exhaustiva de fuente libre equivalente (documentar cada intento con URL y licencia): OSM (relaciones de
   control/ocupación, `disputed`), Wikidata/Wikimedia Commons (datos tabulares y GeoJSON en Commons Data:, no solo SVG),
   Humanitarian Data Exchange (HDX/OCHA: «areas of control» Ucrania), ACLED, UNOSAT/UNITAR, Copernicus EMS, OpenStreetMap
   Ukraine, repos de GitHub (deepstate mirrors, «frontline geojson», «ukraine control map»), Kaggle (CC BY/CC0),
   Bellingcat, gobiernos (Ucrania: territorios ocupados oficiales por decreto — lista de hromadas del Ministerio de
   Reintegración, dominio público → polígonos con límites admin de geoBoundaries CC BY). Si aparece fuente libre con datos
   equivalentes, se usa esa como principal y DeepStateMap queda de contraste.
3. Escenarios afectados (mundo-2026, ucrania-2026, frente-ucrania) regenerados con miniaturas; imágenes revisadas.
