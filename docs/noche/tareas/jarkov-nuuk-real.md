# jarkov-nuuk-real · Campo de Járkov y mar de Nuuk a escala de calle como la foto real

**Objetivo:** que Satélite y Tierra a z14–17 pasen por foto real (juez absoluto, regla 10), no solo por el detector.

## Abierto (medido, aprendizajes del 17-11 y 22-11)
1. **Járkov z17, campo**: beige y moteado (EOX de verano + grano de suelo de roca) frente al verde con líneas de siembra por parcela de
   Esri. Faltan surcos orientados por parcela (orientación de las lindes de OSM/parcela, medida en una ventana fija del mundo como
   en `servidor/pueblo-teselas.mjs`, nunca en la tesela de salida) y el color del cultivo medido en la foto del sitio.
2. **Nuuk z17, mar**: sale el doble de claro que Bing aéreo (luz 0,11 frente a 0,05: reflejo del cielo a 45°); el agua fiel
   (`pesoAguaFiel`) debe acercarse a (1, 13, 23) de Bing sin romper Marsella ni Urabá (peso 0).
3. **Grabado** (si queda tiempo): trazos algo más finos y largos (sep 5,0 frente a 4,75 del Baluarte de 1893).

## Cómo se mide
- Fotograma en el navegador con el cazador (`--fotogramas` relativa a la raíz) junto a Esri/Bing del mismo encuadre
  (`execution/referentes_contraste.py`, inclinado con `execution/inclinar_referente.py`).
- Pruebas: `scripts/prueba-suelo-foto-nitido.mjs`, `scripts/prueba-agua-satelite.mjs`, `scripts/prueba-tejido-zoom.mjs`; barrido de los
  estilos que comparten el dato (regla del 22-11).
- Lámina `docs/img/jarkov-nuuk-real.jpg`.
