# Cazador de errores (QA automático)

Objetivo: que un agente encuentre los errores visibles **antes** que el usuario («Starship desde Bogotá a zoom 12 no
muestra la ciudad»). Corre el motor real de render (`render.html` → `window.eeFotos`, el mismo que hace los vídeos).

## Uso

```
npm run build                                  # el cazador sirve dist/
node scripts/qa/cazar.mjs --rapida             # puerta: 6 casos, 8 fotogramas, < 10 min; sale 1 si hay hallazgos altos
node scripts/qa/cazar.mjs                      # completo, cada noche (~180 proyectos, ~850 fotogramas)
node scripts/qa/cazar.mjs --solo=bogota        # reproducir un caso (expresión sobre el id)
```

Opciones: `--puerto=N`, `--dist=carpeta`, `--fotos=N`, `--sin-hojas`, `--tope=s` (por caso), `--informe=dir`.
Salida: `docs/qa/<fecha>-cazador.md` (+ `.json` con todas las medidas) y hojas en `docs/img/qa/<fecha>/<caso>.jpg`
(la rápida escribe en `.tmp/qa/`). En la hoja: cajas rojas = texto cortado/solapado; círculo magenta = ciudad que no se ve.

## Casos (`scripts/qa/casos.mjs`)

1. Plantillas del chat: los proyectos montados por su receta (`scripts/plantillas/proyectos`, 16:9 y 9:16, variantes de batalla).
2. Escenarios de la galería en 16:9/9:16 y ES/EN (`proyectoEnIngles`, como la galería en inglés).
3. Matriz de 16 sitios (capitales, costa, desierto, montaña, islas, ártico y dos pueblos fuera del catálogo: Necoclí,
   San Pedro de Atacama) en combinaciones de formato × idioma × estilo (atlas / hiperreal), y las plantillas Starship y
   Ciudad trasladadas a esos sitios (`trasladar`).

## Detectores (`scripts/qa/detectores.mjs`)

| Código | Qué mide | Gravedad |
|---|---|---|
| NEGRO / VACIO | luminancia media < 0,04 o desviación < 0,02 | alta |
| SIN_CIUDAD | ciudad ≥ 500 000 hab. en cuadro a zoom ≥ 10,5 y el mapa no pinta NADA urbano (calles, edificios, usos de OSM) a su alrededor; no aplica a estilos de imagen (hiperreal, satélite, tierra). Se cuenta en el mapa, no en píxeles: el relieve da tanto «detalle» como una ciudad | alta |
| PLANO | zoom ≥ 9 y > 80 % de las celdas 8×8 sin detalle | media |
| CORTADO | caja de texto del motor (eeTextosReel) fuera del cuadro > 4 px o recortada | alta |
| SOLAPE / SOLAPE_MAPA | cajas que se pisan > 20 %; nombre del mapa visible bajo un texto de la pieza (regla 16) | media |
| IDIOMA | firmas de `scripts/firmas-idioma.mjs` en textos del overlay y nombres de países/mares/épocas | alta |
| FUERA | texto o pin vivo (a media vida) con su punto fuera del cuadro | media |
| LAVADO | p98 − p2 < 0,3 (baja; < 0,25 media), o saturación < 0,045 en estilos de color con p98 − p2 < 0,45; no cuenta el mar abierto (≥ 85 % del cuadro en tono de agua) | media/baja |
| BLANCO | cuadro blanco macizo (`servidor/cuadros-blancos.mjs`, regla 18) | alta |
| CONSOLA / CUELGUE / LENTO | errores de página, caso sin respuesta, > 240 s por fotograma | alta/alta/media |

Los umbrales se ajustan en `UMBRAL`, nunca para un caso. Un falso positivo se corrige en el detector con su motivo.
