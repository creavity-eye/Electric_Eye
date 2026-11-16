# estilos-z6 · estilos a escala de continente (z6): coberturas, grabado y satélite

Barrido de los 16 estilos del 16-11 (`docs/img/qa/2026-11-16/global-selva-congo-coberturas.jpg`, `global-cusco-grabado.jpg`,
`global-nueva-york-satelite.jpg`; informe `docs/diagnosticos/2026-11-16-estilos-region.md`).

## Qué falla (medido)
| Estilo | Sitio | z | Hallazgo |
|---|---|---|---|
| coberturas | selva del Congo | 6 | liso 0,56, mancha plana 0,30: verde plano sin relieve (a z10 ya hay relieve) |
| grabado | Cusco | 6 | trama 0,35 (límite 0,18): las hachuras se repiten como un sello en vez de seguir el relieve |
| satelite | Nueva York | 6 | borde recto 0,55: a ojo parece la costa de Long Island (¿falso positivo?) |

## Qué hacer
1. Referentes reales PRIMERO (reglas 4, 10), medidos con el MISMO detector (`execution/detector_bache.py`):
   - coberturas: un mapa de cobertura real a escala de continente (ESA WorldCover/Copernicus o un atlas impreso) con su
     sombreado; si el relieve real del Congo a z6 es casi plano, que el detector lo sepa con ese referente.
   - grabado: un grabado/litografía real con hachuras a escala de continente o región (Dufour 1854 ya está en la
     calibración a z10; busca uno de los Andes o equivalente, dominio público) — las hachuras reales siguen las líneas de
     máxima pendiente y cambian de largo y densidad con ella; nunca se repiten con periodo fijo.
   - satélite: la misma vista con EOX/Blue Marble real; si la costa recta es real, calibra el detector (caso `sano-*`).
2. Arregla en su origen y en general (todo sitio y todo estilo que comparta la capa): relieve a z6 en coberturas,
   hachuras orientadas por el relieve y sin periodo en grabado. Mira las láminas a z6, z10, z14 y z17 (sin regresión).
3. Cada arreglo general con su prueba en la puerta que falle con el código anterior (regla 12) y su aprendizaje en CLAUDE.md
   (sincroniza AGENTS.md y GEMINI.md con `python3 execution/sincronizar_instrucciones.py`).

## Cómo medir
```
npm run build
EE_GLOBAL_T=1,4,7,10 EE_GLOBAL_ESTILOS=coberturas,grabado,satelite EE_GLOBAL_SITIOS=selva-congo,marsella,nueva-york,cusco \
bash scripts/noche/turno-chromium.sh node scripts/qa/cazar.mjs --global --puerto=<tuyo> --informe=.tmp/qa
```

## Hecho cuando
- 0 hallazgos altos en esos 3 estilos × 4 sitios × 4 zooms (o demostrados reales con su referente en la calibración);
  láminas antes · después · referente real en `docs/img/estilos-z6-*.jpg` revisadas con Read.
