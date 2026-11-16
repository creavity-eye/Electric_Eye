# estilos-graficos-selva · «calles» y «minimal» fuera de la ciudad (selva del Congo, z6–z17)

Barrido de los 16 estilos del 16-11 tras fusionar los estilos de región (`docs/img/qa/2026-11-16/global-selva-congo-calles.jpg`,
`-minimal.jpg`; datos en el informe `docs/diagnosticos/2026-11-16-estilos-region.md`).

## Qué falla (medido)
| Estilo | z | Hallazgo |
|---|---|---|
| calles | 10 | borrón: nitidez 2,66 (umbral 6,5), mancha plana 0,17 |
| calles | 14 | borrón 0,73 · y A OJO: retazos rectangulares de relieve con huecos lisos entre ellos (teselas de sombreado que faltan o un recorte por tesela) |
| calles | 17 | borrón 0,41: solo el relieve ampliado, sin nada más |
| minimal | 6 | borrón 1,17 (umbral de minimal 2) |
| minimal | 10 | borrón 1,85, mancha plana 0,28 |
| minimal | 10 → 14 | A OJO: salta de un papel casi blanco a un grano de selva oscuro y saturado (no es el mismo estilo) |

## Qué hacer
1. Referentes reales PRIMERO (reglas 4, 10): OpenFreeMap «liberty» y «positron» (o la tesela vectorial de OSM con su estilo)
   del MISMO punto y zooms, inclinados como la cámara (`execution/inclinar_referente.py`), medidos con el MISMO detector
   (`execution/detector_bache.py`). Si un mapa de calles real de la selva sin calles ES liso, se calibra el detector con ese
   referente y su malo conocido (`scripts/qa/referencias-detector`, `execution/prueba_detector_global.py`), no se pinta lo
   que no existe. Mira antes que la referencia descargada no sea una tesela de error (aprendizaje 15-11).
2. Los retazos de relieve de «calles» a z14 son un defecto seguro: localiza la capa (`EE_GLOBAL_OPC`, capas una a una) y
   arréglalo en su origen (teselas que no cargan, minzoom/maxzoom, recorte por solapes `src/teselas-solape.ts`).
3. A escala de calle sin ciudad, un estilo gráfico necesita datos con fuente a su escala (cobertura, relieve de 30 m, ríos
   y pistas de OSM), no el relieve de z12 ampliado; y el tono de «minimal» debe ser coherente de z6 a z17.
4. Cada arreglo general con su prueba en la puerta que falle con el código anterior (regla 12) y su aprendizaje en CLAUDE.md
   (sincroniza AGENTS.md y GEMINI.md con `python3 execution/sincronizar_instrucciones.py`).

## Cómo medir
```
npm run build
EE_GLOBAL_T=1,4,7,10 EE_GLOBAL_ESTILOS=calles,minimal EE_GLOBAL_SITIOS=selva-congo,marsella,nueva-york,cusco \
bash scripts/noche/turno-chromium.sh node scripts/qa/cazar.mjs --global --puerto=<tuyo> --informe=.tmp/qa
```

## Hecho cuando
- 0 hallazgos altos en calles y minimal × 4 sitios × 4 zooms (o demostrados reales con su referente en la calibración), sin
  regresión en Nueva York, Marsella y Cusco; láminas antes · después · referente real en `docs/img/estilos-graficos-selva-*.jpg`
  revisadas con Read.
