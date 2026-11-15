# Informe final · noches del 12 al 15-11 · Electric Eye

**Resumen.** Todo está en `main` de GitHub (TimothyArcher90/Electric_Eye, código al día en `b007f9555`). La puerta completa
pasa **137 de 137** («TODO BIEN») sobre `d9a4835e5`; después solo cambió el medidor del relevo, con su propia prueba de la
puerta en verde. El reel Necoclí → ISS pasa el crítico de vídeo en sus **4 variantes** (16:9 y 9:16, ES y EN): **0 hallazgos
altos y 0 medios**. La transición mapa → órbita, medida fotograma a fotograma, da **0 fallos** en las 4.

Lo único sin confirmar es lo que solo se ve con tu tarjeta gráfica (RTX 4050): el render de anoche se quedó al 37 %.

## 1. Qué mejoró

### Transición al espacio (mapa → órbita)
| Antes | Ahora | Cómo se comprobó | Commit |
|---|---|---|---|
| Velo gris en t38,5–39: el primer cuadro 3D era otra foto con otra luz (luz 0,28 → 0,14) | La 3D arranca con la misma foto y la misma luz del mapa y gira por el lado que ve tierra (luz 0,28 → 0,30) | Juez VELO 0,07 → 0,41 (16:9) | `7c2fb7119` |
| Caribe azul neón tras el relevo (saturación 0,55–0,65) | Mar nivelado por luminancia con tope (0,38–0,44; NASA ~0,40) | Juez 9:16 aprobado | `ea7174819` |
| Mar de la subida en azul tinta (21, 35, 53) | Aire de la columna sobre el agua: (47, 60, 76) frente a la foto de la ISS del mismo mar (47, 63, 78) | `medir_relevo` 3 → 0 fallos en cada formato | `6ee3eb8b5` |
| Nubes crema quemadas en el giro (t39,25, QUEMADO 1,50) | Nubes blancas a su luminancia (1,17) | Crítico t37–44 | `3f12affed` |
| Rectángulo de mar más claro en t38,5 (bloques del mosaico Sentinel-2) | El mar abierto usa el color de la Tierra global | Lámina `docs/img/relevo-mar-bloques-t38.jpg` | `e2e81dd99` |
| Saltos de luz del relevo (0,117 por 0,5 s en 16:9) | Cámara que mide la escena (fotómetro + adaptación de 2.º orden): ≤ 0,05 | `medir_relevo` | varios (13-11) |
| Medidor del relevo con falsos avisos al pasar el vídeo entero | El salto de luz cuenta el menor entre el cuadro y las clases; el mar se juzga desde el relevo | 20 casos de calibración (10 malos fallan, 10 buenos pasan) | `b007f9555` |

### Textos del reel (tu queja del 9:16 EN, t3,3)
| Antes | Ahora | Commit |
|---|---|---|
| «397 ft» pegado al título y encima del cohete y la torre; título «FROM NECOCLÍ TO THE / ISS» | Ningún texto tapa el cohete ni la torre; título en dos líneas equilibradas («FROM NECOCLÍ / TO THE ISS»); ≥ 18 px entre placas | `78149b68f` |
| El crítico no veía el texto sobre el sujeto | El crítico da «alta» si un texto cubre > 15 % del cohete o la torre y «media» si dos placas van pegadas; probado con tu fotograma exacto | `78149b68f` |

Lámina antes/después: `docs/img/textos-sujeto-916.jpg`.

### Imagen y mapas
| Mejora | Medida | Commit |
|---|---|---|
| Atlas nítido a escala de calle | Barrido global completo: 13 borrones → 0 (referentes: planos Sanborn de la Library of Congress) | `9f9cc62aa` |
| Barrido global en verde (12 biomas × 3 estilos) | 4/4 sin hallazgos (Pacífico con mar de fondo, Marsella atlas) | `180d64cca` |
| Pueblo de Necoclí sin «meseta crema» | Juez sin hallazgos en t22–34 en 16:9 y 9:16; Urabá conserva su contraste | `0a203abdd` |
| Mar de Marsella frente a la ortofoto IGN | Color R/B 0,25 (IGN 0,17–0,31); trama 0,13 (límite 0,18) | `28875330e`, `1c9b2ccae` |
| Caribe en planta frente al satélite | ΔE 11,0 → 2,9 | `4fb161dcd` |
| Cuadrícula del golfo (solo con tu GPU) | En mar abierto la tesela de costa no puede ser más clara ni más «orilla» que el mar abierto | `a0a8267e2` (falta verlo en el PC) |
| Llamas incandescentes | Núcleo blanco 0,00 → 0,54–0,75 (IFT-5: 0,61–0,99) | `c56b95790` |

### Rendimiento y fiabilidad
| Mejora | Medida | Commit |
|---|---|---|
| Coste del mar hiperreal | ×2,01 → ×1,75 la tierra (SwiftShader) con el mismo aspecto | `1c9b2ccae` |
| Pruebas de coste sin falsos fallos por carga | El coste propio es el mínimo de varias pasadas; los límites no cambian | `ed1c20e73`, `d9a4835e5` |
| Pruebas que esperan a su servidor 2 min (antes 30 s) | 28 pruebas; ya no fallan con la máquina cargada | `a57ff88f4` |
| Pastilla del render terminado | Forma corta «✅ N MB», no se corta a 1280 px | `7792d3453` |
| Imports `.ts` para node | 2 pruebas que no cargaban el módulo | `74a74dca2` |

## 2. Imágenes clave
- `docs/img/textos-sujeto-916.jpg`: textos antes/después (9:16, t3,3 y t12).
- `docs/img/relevo-cero.jpg`: transición mapa → órbita.
- `docs/img/relevo-mar-9x16.jpg`: mar tras el relevo.
- `docs/img/relevo-mar-bloques-t38.jpg`: primer cuadro 3D.
- `docs/img/atlas-nitido.jpg`: atlas a escala de calle.
- `docs/img/mar-cerca-marsella-z16.jpg`: mar de cerca frente a la IGN.

## 3. No verificado aquí (solo en tu PC)
- **Cuadrícula de recuadros claros en el golfo (t17 y t36,5–37,5).** Solo aparecía con tu RTX 4050. El arreglo (`a0a8267e2`) pasa todas las pruebas aquí, pero no se ha visto en tu GPU: el render de las 14:26 se canceló al 30 % y el de las 20:24 dejó de informar al 37 %.
- **Textos en el render real.** Aquí, 0 hallazgos en las 4 variantes; falta verlo en tu tarjeta.

Comando, sin cancelarlo (≈15–20 min; el informe sube solo a `wip/revision-pc`):

```
powershell -ExecutionPolicy Bypass -File C:\electric-eye\scripts\pc\render-revision.ps1
```

## 4. Decisiones tomadas sin preguntar
- Fundido de las olas a 3,5–7,5 px (antes 3–7). Con 4–8 px el coste bajaba más, pero la trama del mar fallaba. Revertir: `smoothstep(3.0, 7.0, …)` en `src/agua-viva.ts`.
- Las pruebas de coste (agua y llamas) cuentan el mínimo de varias pasadas, sin cambiar los límites. Revertir: `ed1c20e73`, `d9a4835e5`.
- El medidor del relevo usa el menor salto de luz entre el cuadro y las clases, y juzga el mar desde el relevo. Revertir: `b007f9555`.

## 5. Incidencias
- 13-11, 14:40–15:20 UTC: ventana de uso de 5 h agotada; reinicio de la máquina a las 15:20.
- 14-11: un commit con `-a` arrastró la salida de la puerta en marcha; deshecho en `e1058c200`. Desde entonces, solo commits con rutas explícitas.
- 15-11: dos puertas tardaron más de 2 h con la máquina cargada (la prueba de escala de piezas 3D, 37 min); la última pasó 137/137.
- PC: el circuito de latido del PC no responde desde el 12-11; el render se lanza a mano con el comando de arriba.

Detalle completo, fotograma a fotograma: `docs/diagnosticos/2026-11-13-noche-final.md`.
