# estilos-noche-z10 · Estilos de noche a escala de región y ciudad (z8–z17)

Regla del usuario: «si sube el nivel, debe subir todo». Barrido de los 16 estilos del 15-11 (`docs/img/qa/2026-11-15/`,
`global-*-luces.jpg`, `-noche.jpg`, `-noche-dramatica.jpg`).

## Qué falla (medido)
| Estilo | Hallazgos |
|---|---|
| luces | Nueva York z10: borrón 1,84 — las luces de la NASA (Black Marble, fuente `img-luces` hasta z6 y `luces` hasta z8) salen como manchas amarillas enormes y Manhattan blanco sin luz; selva del Congo: NEGRO a z6/z10 y PLANO a z10–17; Cusco: NEGRO a z6 |
| noche | selva z6/z10: liso/mancha; Nueva York z6: liso/mancha/borde recto |
| noche-dramatica | selva z10–17: PLANO/liso/mancha/borrón; Nueva York, Marsella y Cusco z10: borrón 5,8–6,4; Marsella z14: borde recto |

## Qué hacer
1. Referentes reales PRIMERO (regla 4 y 10): fotos nocturnas de la ISS (NASA Gateway to Astronaut Photography, dominio
   público) de Nueva York, Marsella/costa mediterránea y una zona sin luces (selva, Andes), y el propio Black Marble a su
   resolución (~500 m/px). Mídelos con el MISMO detector (`execution/detector_bache.py`, `execution/critico_video.py --medir`).
2. Una zona sin luces de noche ES oscura (la selva del Congo de noche es casi negra en Black Marble): si el referente real
   da NEGRO/PLANO, se calibra el detector con ese referente (`scripts/qa/referencias-detector`, `sano-*`) en lugar de
   pintar luces que no existen; si el referente tiene relieve/luna visibles, el arte tiene que tenerlos.
3. Luces más allá de su dato (z10+): no ampliar Black Marble ×8–×500. Atenuarlo con el zoom y que la luz salga de datos
   de más resolución con fuente: huella urbana y calles de OSM (ya hay ciudad de noche con ventanas en
   `src/ciudad-edificios3d.ts`/`ciudadNoche`, y mancha urbana Natural Earth), calibrada en color y brillo con las fotos
   de la ISS de la misma ciudad.
4. Bordes rectos y manchas (noche z6 Nueva York, noche-dramatica z14 Marsella): localizar la capa (diagnóstico por capas
   con `EE_GLOBAL_OPC`) y arreglarla en su origen.

## Cómo medir
```
npm run build
EE_GLOBAL_T=1,4,7,10 EE_GLOBAL_ESTILOS=luces,noche,noche-dramatica EE_GLOBAL_SITIOS=selva-congo,marsella,nueva-york,cusco \
bash scripts/noche/turno-chromium.sh node scripts/qa/cazar.mjs --global --puerto=<tuyo> --informe=.tmp/qa
```

## Hecho cuando
- 0 hallazgos altos en estos 3 estilos × 4 sitios × 4 zooms, o los que queden demostrados como «así es la realidad» con su
  referente real medido y añadido a la calibración del detector; láminas antes/después junto a la foto de la ISS
  (`docs/img/estilos-noche-*.jpg`), revisadas a ojo.
- Cada arreglo general con su prueba en la puerta que falle con el código anterior (regla 12) y su aprendizaje en CLAUDE.md.
