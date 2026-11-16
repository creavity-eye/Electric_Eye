# Informe · domingo 16-11 · estilos a escala de región y ciudad

**Resumen.** Regla del usuario: «si sube el nivel, debe subir todo». Los 16 estilos se barrieron a z6–z17. Los arreglos de los
estilos de imagen y de los de noche están en `main` (`ec3238dd4`, repo TimothyArcher90/Electric_Eye) tras la puerta completa
en «TODO BIEN». Dos pruebas cayeron por carga (carga 8–9 en 4 CPU) y pasaron solas: el coste del agua viva y la carga de la
orilla.

## Logramos · Obtuvimos · Resolvimos · Falta
| # | Logramos | Obtuvimos | Resolvimos | Falta |
|---|---|---|---|---|
| 1 | Estilos de imagen nítidos a z10 (tierra, hipsométrico, coberturas, grabado, realista, documental) | Relieve de 30–38 m en lugar de imágenes de z5–7 ampliadas ×16–×64; «tierra» con la foto EOX graduada al Blue Marble (ΔE 18,8 → 16,1) | Borrón a z10 en 6 estilos (nitidez 3,1–6,3 frente al umbral 6,5); documental de Nueva York 6,49 → 6,76 | — |
| 2 | Noche a escala de región y ciudad (luces, noche, noche dramática) | Black Marble solo hasta su dato (z7); luz de cerca de OpenStreetMap con el color de las fotos de la ISS; suelo a la luz de la luna (ISS023-E-29061) | Nueva York quemada a blanco (77 % del cuadro), mancha amarilla en Marsella, borde recto de un píxel ampliado ×256 a z14 | A z10, lo encendido es el 2–10 % del cuadro frente al 9–17 % de la ISS: la tesela de z10 no trae las calles de barrio |
| 3 | Someras con borde definido | Fundido de ~8 px de tesela a escala de región y degradado entero a escala de ciudad | Halos celestes borrosos alrededor de islotes y bahías (hipsométrico, grabado, documental, noche) | — |
| 4 | Detector calibrado con referentes reales | EOX de Nueva York y Marsella a z10, grabado Dufour 1854, Black Marble del Congo, tierra a la luz de la luna | Falsos «liso/negro» de noche; el mar de carta ya no exime del borrón | — |
| 5 | Puerta que no se cae por carga | Las pruebas caídas se repiten solas al final y una vez; cada carril cuenta su propia prueba | Fusión rechazada con todo en verde («−2 … NO subir»); fallo real sigue contando | — |
| 6 | Fusión de las dos ramas sin perder nada | `c.oceano` devuelto a la orilla de la cobertura; prueba de a=/m= en los 16 estilos | Aros oscuros en la bahía de Nueva York (documental) tras el conflicto | — |

## Láminas
- `docs/img/estilos-z10-*.jpg`: antes · después · referente real de los 6 estilos de imagen a z10.
- `docs/img/estilos-noche-*.jpg`: foto de la ISS y Black Marble real · antes · después (Nueva York, Marsella, selva, Cusco).

## Barrido de los 16 estilos tras la fusión
16 estilos × 4 sitios (selva del Congo, Nueva York, Marsella, Cusco) × z6/z10/z14/z17 = 256 fotogramas, 34 min.
51 hallazgos, **8 altos** (antes de los arreglos del 15-11: 41 altos solo en los 13 estilos nuevos). Hojas: `docs/img/qa/2026-11-16/`.

| Estilo · sitio · z | Hallazgo alto | Juicio a ojo | Tarea |
|---|---|---|---|
| calles · selva · z10, z14, z17 | borrón (nitidez 0,4–2,7) | z14: retazos de relieve con huecos lisos (defecto); z17: relieve ampliado | `estilos-graficos-selva` |
| minimal · selva · z6, z10 | borrón (1,2–1,9; umbral 2) | papel casi blanco; salta a un grano oscuro a z14 | `estilos-graficos-selva` |
| coberturas · selva · z6 | liso 0,56 | verde plano sin relieve | `estilos-z6` |
| grabado · Cusco · z6 | trama 0,35 | hachuras repetidas como un sello | `estilos-z6` |
| satelite · Nueva York · z6 | borde recto 0,55 | parece la costa de Long Island: medir contra EOX | `estilos-z6` |

Los demás son medios y bajos: contraste lavado (p98−p2 0,21–0,28, sobre todo en la selva y en los estilos claros) y 1 PLANO (tierra, selva z17).

## No verificado aquí (solo en tu PC)
- La cuadrícula del golfo y los textos del reel en la RTX 4050 (sigue pendiente del informe del 15-11):

```
powershell -ExecutionPolicy Bypass -File C:\electric-eye\scripts\pc\render-revision.ps1
```

## Decisiones tomadas sin preguntar
- La puerta repite solas las pruebas caídas (`EE_PUERTA_SIN_REPETIR=1` lo desactiva). Revertir: `82d73b169`, `583290db0`.
- Documental con la cobertura a k 0,75 (antes 0,55–0,65). Revertir: `052361b5f`.

## Incidencias
- La primera puerta de la fusión dio «NO subir» con todo en verde (cuenta compartida entre carriles); corregido y probado.
- La espera de la puerta superó el tope de 2 h de una tarea en segundo plano; se relanzó la espera, no la puerta.
- No se pudo borrar la rama de respaldo `wip/integracion-estilos` en GitHub (403); ya está contenida en `main`.
