# fuentes-libres · Solo fuentes exactas y de uso libre (regla del usuario, 17-10)
Regla del usuario: «Solo fuentes 100 % exactas y que podamos usar; las que cobran o limitan el uso, no se ponen».
Valen: dominio público, CC0, CC BY, CC BY-SA, ODbL, GPL/MIT/OFL (software y letras) y datos oficiales de gobiernos de dominio público (EIA, CIA World Factbook, NOAA…).
No vale: NC (no comercial), ND, de pago, términos de servicio restrictivos, o fuente sin licencia publicada. Tampoco datos inferidos por nosotros presentados como hecho.
1. Eliminar la capa `cables-submarinos` (TeleGeography, CC BY-NC-SA): datos, catálogo, ATRIBUCIONES, chat, guía, MCP (buscar_infraestructura tipo cables), README, CHANGELOG, imágenes rutas-cables-*.
2. DeepStateMap (sin licencia abierta): quitar `ocupado-serie` y `frente-2026-10-13` y todo su uso (src/epocas.ts, mcp.mjs, guía, escenarios 01-mundo-2026, 11-ucrania-2026, 16-frente-ucrania, plantillas). Busca una fuente de licencia libre comprobada para el territorio ocupado / línea de frente (p. ej. un dataset CC BY o de dominio público con licencia explícita); si no existe con certeza, usa solo lo que sí es libre (Crimea/disputados de Natural Earth, dominio público) y reescribe los escenarios sin frente detallado, sin inventar. Regenera miniaturas de los escenarios tocados.
3. Ductos: quitar los 29 nombres identificados por extremos; quedarse solo con nombres que vienen en la propia fuente (GEM/OSM). `principal` = los que tienen nombre de la fuente.
4. Estrechos: cifras solo con fuente libre citada (CIA World Factbook, EIA); si no, sin cifra.
5. Escenarios: quitar las frases marcadas «confirmar antes de publicar» o sin fuente.
6. Añadir a scripts/noche/verificar.mjs una comprobación «Licencias»: falla si catalogo.json o ATRIBUCIONES.md contienen NC, ND o «sin licencia».
7. Barrido final: grep de licencias en todo el repo (retratos, texturas, sonidos, modelos, letras) y reporte de cualquier otra fuente dudosa (corrígela si es clara).

## Ampliación (usuario, 17-10): no quitar sin sustituir
«Todo eso lo podemos tener; busca todo, ya existe». Antes de quitar, buscar a fondo y conectar el sustituto libre:
cables → OpenStreetMap (ODbL, submarine=yes); frente de Ucrania → dataset con licencia libre explícita (Commons CC BY-SA,
GitHub CC BY/ODbL, términos de DeepStateMap si permiten uso con atribución); nombres/estado/capacidad de ductos → trackers
GGIT/GOIT de Global Energy Monitor (CC BY 4.0) cruzados por ProjectID; anchos de estrechos → CIA World Factbook/EIA
(dominio público). Solo se quita lo que tras búsqueda a fondo no tenga fuente libre, documentando qué se buscó.
