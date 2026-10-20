# noche-plantillas · plantillas al 100 %
Objetivo: todas las plantillas del desplegable (public/plantillas-chat.json) perfectas en 16:9 y 9:16, comprobadas de punta a punta.
1. Corregir lo que el revisor no marcaba, con regla GENERAL (que el revisor lo detecte en adelante para cualquier historia):
   - Naval 9:16: el rótulo «≈ 480 km» acaba en el último plano, no junto a la flota → un rótulo de distancia/medida debe mostrarse en el plano de su elemento.
   - Elecciones 9:16: encuadre desplazado al sur (mucho norte de África) → encuadre de la zona de interés centrado en vertical.
   - Explicador: rótulo «Petroleros» sin barcos a la vista → un rótulo de unidad/objeto solo con su objeto en cuadro.
2. Reel de 90 s (Taiwán, nota 8): rehacer su guion en scripts/reel-maestro/guiones.mjs hasta ≥ 9 (planos con un solo título, > 5 piezas, títulos a mitad) y meterlo en el desplegable.
3. Cifras: verificar contra la fuente primaria TODAS las cifras de las 15 plantillas (R4V, SIPRI, EIA, GEM, USGS/AFAD, INE, Parlamento Europeo…). Las aproximadas: cifra exacta con fecha de corte o «≈» con fuente explícita.
4. Prueba de punta a punta en el editor real (Playwright, tu propio puerto): cada plantilla del desplegable → chat → proyecto → vista previa en 16:9 y 9:16; ninguna falla; hojas de fotogramas actualizadas en docs/img/.
5. Notas ≥ 9 en todas; lecciones nuevas a docs/APRENDIZAJES.md.
