# reel-espacial-cero · Cero errores en la transición espacial del reel Necoclí → ISS

**Objetivo (petición del usuario):** «cero errores en la transición espacial». El juez de entrega debe dar APROBADO en las 4 variantes
(16:9 y 9:16, ES y EN) sin hallazgos altos, y los tres hallazgos abiertos se cierran con causa medida y prueba en la puerta.

## Hallazgos abiertos (del juez del PC, render 5, informe en `origin/wip/revision-pc`, y del 22-11)
1. **ESCALA ×3,3 en t32** (el sujeto cambia de tamaño dentro del plano). Aquí no se reprodujo: antes de tocar nada, reprodúcelo con
   los MISMOS datos que el PC (servidor con `EE_DATOS_GRANDES` sin GEBCO local, como en el aprendizaje del 17-11) y con la caja de
   sujetos de `fotos.json → sujetos`. Decide si es un defecto real (arreglo en la cámara o la escala de lectura) o un falso positivo del
   crítico (corrige `execution/critico_video.py` con su malo conocido y su bueno real en `scripts/critico/calibracion/`).
2. **QUEMADO 0,087 en t26** (umbral 0,085, marginal). Mide la tierra contra el Sentinel-2/ortofoto del sitio a la escala del plano
   (aprendizajes del 12-11 y 13-11) antes de tocar la curva; arregla la causa, no el umbral.
3. **Golfo de Urabá azul marino** en lugar de agua turbia (Sentinel-2 del golfo: lum 0,24, R/B 0,66; aprendizaje del 12-11). Mídelo con
   el MAR del crítico tras el cambio de batimetría a NOAA (9c278fad6).

## Cómo se cierra
- `node scripts/qa/critico-video.mjs scripts/cine-graficos/proyectos/necocli-iss.16x9.json --fps=1` y lo mismo para 9x16, y en EN.
- `npm run juez-entrega -- <proyecto.json>` en las 4 variantes: APROBADO.
- Revisión con Read plano a plano del tramo t14–t42 (subida y relevo mapa → órbita) con la lista de defectos escrita ANTES de dar el «bien».
- Lámina antes/después en `docs/img/reel-espacial-cero.jpg`.
- Cada arreglo, con su prueba enganchada en la puerta y su aprendizaje en CLAUDE.md.
- No se renderiza el MP4 aquí: el usuario lo renderiza en su PC (`scripts/pc/render-revision.ps1`).
