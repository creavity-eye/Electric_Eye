# texturas-pro-2 · pulir el plano de detalle hasta nivel AI Telly
Partir de lo que hay en main (src/plano-detalle.ts, docs/img/plano-detalle-referencia.jpg) y de docs/referencias/ANALISIS-AI-TELLY.md.
1. Defectos: resalte de `parte: canon` demasiado grande en el F-15 (debe abarcar solo el cañón); antes/después regenerados con el acabado final.
2. Calidad: nubes con volumen (capas con iluminación y sombra propia, no sprites planos); modelos de héroe con más detalle (cargas bajo las alas, misiles, insignias, cabina con piloto); interior de rayos X menos esquemático en F-15 y Starship; HUD IR con imagen térmica más rica (tierra con textura, calor del motor).
3. Acabado PBR también en las piezas sobre el mapa cuando la cámara está cerca (umbral de zoom), medido en rendimiento.
4. Plantilla de pedido «Ficha técnica» (héroe → holograma → rayos X → IR → vuelta al mapa) en 16:9 y 9:16, nota ≥ 9.
5. Catálogo visual regenerado y QA del catálogo sin piezas rotas.
Comparar cada captura con fotogramas concretos de la referencia, lado a lado.
