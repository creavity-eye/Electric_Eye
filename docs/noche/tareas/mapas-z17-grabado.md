# mapas-z17-grabado · Marsella minimal z17 sin rayas y grabado con líneas como el real

1. **Marsella minimal z17:** rayas 5,35 (umbral 5; Positron real 3,7). Ya estaba en main antes del 23-11. Diagnostica qué
   capa carga un eje de la FFT (quítalas una a una en el render real con `page.route(…abort)` / `EE_GLOBAL_OPC`) y arregla
   la causa sin bajar el umbral; barrido de minimal en los 4 sitios a z10/14/17 sin hallazgos altos nuevos.
2. **Grabado:** separación 5,0 px frente a 4,75 del Baluarte de 1893 y líneas algo más finas y largas
   (`scripts/generar-grabado.py` modo `jl`, `execution/medir_grabado.py`); acércalo sin perder tono, papel ni coherencia,
   con la costura entre teselas a 1,000 y el peso de las teselas razonable (≤ ~80 MB en git).
Pruebas: `scripts/prueba-grabado-trazos.py`, `scripts/prueba-minimal-positron.mjs` (o la que corresponda) que fallen antes.
Lámina `docs/img/mapas-z17-grabado.jpg` contra Positron real y el Baluarte. Sin puerta completa (la pasa el coordinador).
Aprendizaje en CLAUDE.md con su prueba.
