# estilos-imagen-z10 · Estilos de imagen a escala de región y ciudad (z8–z13)

Regla del usuario: «si sube el nivel, debe subir todo». El hiperreal y el atlas ya pasan el barrido global a z6/10/14/17;
los demás estilos no (barrido de los 16 estilos del 15-11, `.tmp/qa-estilos` en el árbol principal y
`docs/img/qa/2026-11-15/global-*.jpg`).

## Qué falla (medido, z10, detector `execution/detector_bache.py`, umbral de nitidez 6,5)
| Estilo | Casos con borrón a z10 (nitidez del detalle) | Causa probable (sin medir aún) |
|---|---|---|
| tierra | Nueva York 5,14 · Marsella 4,76 | imagen base `img-tierra` llega a z6: a z10 se amplía ×16 (suelo pardo liso, sin ciudad); agua de polígonos toscos de borde recto |
| hipsometrico | selva 3,05 · Cusco 5,71 | `img-hipsometrico` llega a z6 |
| coberturas | selva 3,44 (liso/mancha/rayas) | `img-coberturas` llega a z7 |
| grabado | selva 6,11 · Marsella 5,98 · Cusco 4,51 (+ trama a z6 en Cusco) | `img-grabado` llega a z5 |
| realista | selva 4,91 · Cusco 6,06 | `dem-sombra` (color-relief) llega a z5 |
| documental | Nueva York 6,3 | — |

YA DESCARTADO por medida (no repetir): bajar con zoom la opacidad de `relieve-fijo` (nitidez idéntica en los 44 casos) y
el desenfoque de lente (`desenfoque: 0` da la misma nitidez). El borrón está en el contenido del suelo.

## Qué hacer
1. Por estilo, localiza la capa que pinta el suelo a z10 (modo diagnóstico: `EE_GLOBAL_OPC='{"…":false}'` apaga piezas;
   o tiñe capas) y MIDE antes de cambiar nada (docs/APRENDIZAJES.md, CLAUDE.md 13-11 «medir el sospechoso»).
2. Regla de los datos (CLAUDE.md 14-11 atlas nítido): toda capa raster se sirve al nivel que la vista pide; si su dato no
   da para más, se ATENÚA y entra otra fuente de más resolución con el aspecto del estilo (p. ej. «tierra» con la foto
   EOX del hiperreal o la cobertura WorldCover graduadas a su paleta; los gráficos con la cobertura del suelo y la luz
   del relieve de 30 m que ya existen). Nada de pintar a ojo: cada color se mide contra un referente real a la misma escala.
3. Agua a z10 en «tierra»: polígonos de borde recto → orilla real (OSM / costa viva) como hace el hiperreal.
4. Referente real por estilo y escala (CLAUDE.md regla 10): foto/satélite o mapa impreso de la misma zona y zoom, medido
   por el MISMO detector (y en la misma geometría inclinada, `execution/inclinar_referente.py`).

## Cómo medir (rápido: solo z10, 1 fotograma por caso)
```
npm run build
EE_GLOBAL_T=4 EE_GLOBAL_ESTILOS=tierra,hipsometrico,coberturas,grabado,realista,documental \
EE_GLOBAL_SITIOS=selva-congo,marsella,nueva-york,cusco \
bash scripts/noche/turno-chromium.sh node scripts/qa/cazar.mjs --global --puerto=<tuyo> --sin-hojas --informe=.tmp/qa
```
Los fotogramas quedan en `/tmp/ee-bache-<pid>/`. Al final, el barrido completo (z6/10/14/17, con hojas) de estos estilos
y los 12 sitios, sin regresiones a z6, z14 ni z17.

## Hecho cuando
- 0 hallazgos altos de borrón/bache a z10 en estos estilos y los 4 sitios, revisados a ojo contra su referente (lámina
  antes/después en `docs/img/estilos-z10-*.jpg`), sin romper z6/z14/z17 ni las pruebas de la puerta.
- Cada arreglo general con su prueba en la puerta que falle con el código anterior (regla 12) y su aprendizaje en CLAUDE.md
  (sincronizar con `python3 execution/sincronizar_instrucciones.py`).
