# Referentes del cielo físico (luz y reflejo de las piezas 3D)

Fotos de la NASA (Kennedy Space Center, Florida), **dominio público** (las imágenes de la NASA no llevan copyright en EE. UU.;
[política de uso](https://www.nasa.gov/nasa-brand-center/images-and-media/)), bajadas el 23-12-2026 de
[images.nasa.gov](https://images.nasa.gov) en su versión «medium» o «large» (1280 px), con sus metadatos EXIF
(`https://images-assets.nasa.gov/image/<id>/metadata.json`). Commons respondió 429 («robot policy») a toda petición esa
mañana, también con User-Agent propio; por eso se usaron estas en vez de las de Commons que pedía el encargo (regla 8).
Sirven para calibrar el cielo de Bruneton de `src/cielo-fisico.ts` (prueba `scripts/prueba-cielo-fisico.mjs`): la misma
pintura blanca al sol y a la sombra, el cielo y el vidrio. Las cajas de medida están en `execution/medir_cielo_fotos.py`.

| Archivo | Qué muestra | Original (id NASA) | Fecha y hora (EXIF, reloj de la cámara) | Sol (calculado, NOAA) |
|---|---|---|---|---|
| `dorada-vab-2017-02-07.jpg` | Edificio de Ensamblaje de Vehículos (VAB, panel de acero y aluminio pintado de blanco) al amanecer, caras al sol rasante; caja blanca del primer plano con su cara al antisol en sombra | [KSC-20170207-PH_SWW02_0002](https://images.nasa.gov/details/KSC-20170207-PH_SWW02_0002) | 7-2-2017 07:24:01 EST | azimut 108,9°, elevación 2,8° |
| `mediodia-vab-2017-09-27.jpg` | VAB a mediodía: cara sur blanca al sol y cara este con paneles blancos casi a la sombra (el sol le llega a 83°) | [KSC-20170927-PH_KLS01_0002](https://images.nasa.gov/details/KSC-20170927-PH_KLS01_0002) | 27-9-2017 12:59:02 EDT | 172,9°, 59,3° |
| `mediodia-vab-2020-10-27.jpg` | VAB a mediodía, cara de la bandera al sol | [KSC-20201027-PH-JBS02_0091](https://images.nasa.gov/details/KSC-20201027-PH-JBS02_0091) | 27-10-2020 12:06:12 EDT | 158,7°, 45,9° |
| `mediodia-sede-2017-03-17.jpg` | Sede del Central Campus en obra: muro cortina de antepechos claros y vidrio que refleja el cielo | [KSC-20170317-PH_KLS01_0019](https://images.nasa.gov/details/KSC-20170317-PH_KLS01_0019) | 17-3-2017 15:32:00 EDT | 229,7°, 48,6° |
| `dorada-vab-2022-01-19.jpg` | VAB «durante la salida del sol» (pie de la NASA), muy revelada: cielo casi negro azul (2, 20, 39) | [KSC-20220119-PH-CSH01_0011](https://images.nasa.gov/details/KSC-20220119-PH-CSH01_0011) | 19-1-2022 07:00:51 EST (el sol saldría a las 07:15: reloj adelantado o atrasado; sol ≤ ~5°) | — |

El lugar es el del edificio (VAB 28,5862° N, 80,6513° O; sede 28,525° N, 80,651° O); la hora, la del EXIF en la hora local de
la fecha (EST o EDT), sin corregir el reloj de la cámara: ±10 min de error dan ±2° de elevación a mediodía y ±1,5° al amanecer.

## Lo que enseñan (medido el 23-12-2026, `python3 execution/medir_cielo_fotos.py`; R/B en sRGB de 8 bits, como el fotograma)

| Medida | Ocaso (VAB 2017-02-07, sol 2,8°) | Mediodía (VAB 2017-09-27, sol 59°) | Otras |
|---|---|---|---|
| Cara al sol (pintura blanca) | **1,81** | **1,02** | VAB 2020: 1,02 · sede: 1,03 (antepechos) |
| Cara en sombra (misma pintura o neutra) | **1,03** (caja blanca, cara al antisol) | **0,87** (cara este) | VAB 2022 revelada: 0,66 (no se usa) |
| Cielo del cenit (R/B) | 0,65 | 0,40 | sede 0,52 · VAB 2020 0,05 (polarizador o revelado) |
| Vidrio del muro cortina (R/B) | — | — | sede, a 48,6°: **0,78** (oscuro, 37–44 de 255: refleja cielo y entorno) |

- La pintura del VAB no es neutra: al sol de mediodía da R/B 1,02. Los objetivos para una pintura neutra (la de la escena de
  prueba) se dividen por ella: ocaso 1,78 al sol y 1,03 a la sombra; mediodía 1,00 al sol y 0,85 a la sombra.
- **Al ocaso la cara en sombra de una pieza blanca es neutra (1,03), no azul**: con el sol a 3° la ve el cielo bajo del
  antisol, que aún es cálido, y el suelo. El «≤ 0,9» de la regla 2 de la directiva vale con el sol del mapa en hora dorada
  (6–10°); a 3° la foto real no lo cumple y la prueba la sigue a ella.
- **A mediodía la cara al sol es neutra y la sombra, fría (0,85)**: cielo azul arriba, suelo y vecinos al sol abajo.
- La foto de 2022 está revelada (cielo (2, 20, 39), cara al sol 2,14): se mide y se lista, pero no da objetivos.

`python3 execution/medir_estilo_video.py x --imagenes referencias/cielo/*.jpg` (cuadro entero, 640 × 360):

| Foto | Luz media | Contraste p95−p5 | R/B | Saturación | R/B luces (p90+) | R/B sombras (p10−) |
|---|---|---|---|---|---|---|
| dorada-vab-2017-02-07 | 0,45 | 0,60 | 0,86 | 0,28 | 1,17 | 1,30 |
| dorada-vab-2022-01-19 | 0,15 | 0,51 | 0,54 | 0,56 | 1,09 | 0,74 |
| mediodia-sede-2017-03-17 | 0,41 | 0,76 | 0,86 | 0,23 | 1,02 | 0,93 |
| mediodia-vab-2017-09-27 | 0,44 | 0,68 | 0,81 | 0,43 | 1,01 | 1,52 |
| mediodia-vab-2020-10-27 | 0,49 | 0,71 | 0,66 | 0,49 | 1,00 | 0,10 |

(Las «sombras» del cuadro entero son el suelo y el césped del primer plano, no las caras en sombra: por eso se miden cajas.)

## El aire de AI Telly (referencias/videos/us-space-force/ficha.md, `medidas.json`)

| Tramo | R/B del cuadro | Lo que dice del cielo |
|---|---|---|
| Base hora dorada 120–150 s | 1,26 (p75 1,68) | sol bajo: luces cálidas, sombras frías |
| Paso 4 ocaso 181–195 s | 1,44 (p75 1,94) | ocaso: todo el cuadro cálido |
| Buque de día 279–300 s | 0,91 | día: neutro algo frío |

Y, medido en el registro de aprendizajes (12-11), el aire lejano: R/B 0,85–0,96 de día y 1,06–1,27 en hora dorada.
El cielo físico da, en la cúpula de la escena de prueba: cenit B/R 2,2 con el sol a 40° (las fotos: 1,5–2,5 sin
polarizador) y horizonte hacia el sol R/B 1,7–3,3 con el sol a 10–2°.
