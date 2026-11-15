# Noche 12→13-11 y mañana del 13-11 · informe final

**Resumen.** Todo lo terminado está en `main` de GitHub (último commit `3df1c5590`, TimothyArcher90/Electric_Eye), con control
de calidad propio en cada subida (tsc, build, sus pruebas, juez/crítico y revisión a ojo de sus láminas). 15/15 pruebas de
navegador de lo cambiado hoy pasan sobre `main` (`.tmp/puerta-hoy.sh`). La puerta completa (~130 pruebas, 2–6 h) no se ha
corrido entera.

## Qué se hizo

| Tarea | Qué cambió | Cómo se comprobó | Commit |
|---|---|---|---|
| Relevo mapa → órbita (t38,5–39) | La 3D entra con la MISMA foto y luz del relieve del mapa, gira por el lado que ve tierra, niveles de cámara medidos | Juez VELO 16:9 0,07/0,23 → 0,41/0,30 · 9:16 0,05/0,09 → 0,36/0,28; luz mapa→3D 0,28→0,14 antes, 0,28→0,30 ahora | 7c2fb7119 |
| Mar tras el relevo (t39,5–41) | Agua de la Tierra 3D nivelada por luminancia (no por canal) y con tope de saturación | Saturación 0,55–0,65 → 0,38–0,44 (NASA ~0,40); 9:16 t39,5 VELO 0,22 → 0,31; juez 9:16 APROBADO | ea7174819 |
| Juez con cajas de sujeto | El motor exporta la caja en pantalla de cohete, torre, mesa y vapor; el juez del pueblo las excluye | Falso PUEBLO-CREMA en 16:9 t35,5 1,8 % → 0,0 %; la meseta crema real sigue cazándose | 3df1c5590 |
| Luz del ascenso | La franja de mar que refleja el cielo ya no cuenta como tierra en la medida del etalonaje | Contraste 0,38 → 0,44; luces R/B 1,07 → 1,12 | c56b95790 |
| Hora dorada en piezas 3D | El suelo se mide donde la película calibra la tierra | Suelo R/B 1,33 / 1,32, acero 1,09 | c56b95790 |
| Llamas incandescentes | Núcleo a blanco con canal de emisión | Núcleo 0,00 → 0,54–0,75 (IFT-5: 0,61–0,99) | c56b95790 |
| Mar de Marsella de cerca (z16) | Destellos y octavas a escala de calle | Fino 0,066 → 0,029 (IGN 0,015–0,028) | 28875330e |
| Caribe abierto en planta | La subida de luz del agua honda depende del ángulo de vista | ΔE frente a satélite 11,0 → 2,9; Marsella luz 0,12 (IGN 0,11–0,12) | 4fb161dcd |
| Ritmo del reel | Corte en acción a 9,5 s | Mediana de plano 5,75 → 4,5 s (objetivo 3–5); crítico 0 hallazgos | d3d5eb535 |
| Orden del repo | Caché de Python fuera de git | Ya no deja cambios tras cada prueba | 4ab9b02dd |
| Antes en la noche | Pueblo con tejados reales de OSM, mar Mediterráneo medido, órbita ×7 más rápida, render que se reanuda solo, rótulos 9:16 sin pisarse, plataforma asentada | Pruebas propias en la puerta | varios |

## Imágenes clave
- `docs/img/velo-relevo-v13-16x9.jpg`, `docs/img/velo-relevo-v13-9x16.jpg` (relevo antes/después)
- `docs/img/relevo-mar-16x9.jpg`, `docs/img/relevo-mar-9x16.jpg` (mar tras el relevo)
- `docs/img/mar-cerca-marsella-z16.jpg` (mar de cerca frente a la IGN)

## Render en el PC del usuario (revisión 20261113-1723, commit 91ef72ca6)
- Primer intento (14:30): se paró en 798/2280 («3 fotogramas seguidos esperaron en vano a que cargara el mapa»). Causa: 843 teselas z16 de cobertura tapaban en la cola única de MapLibre a las de la orilla (`/costa`, 0 peticiones). Arreglo en 91ef72ca6 (orilla primera en el estilo, cobertura al nivel del suelo: 843 → 23–46 teselas, espera por progreso) con `scripts/prueba-costa-carga.mjs`.
- Segundo intento (17:23): **LISTO, 2280/2280 fotogramas en 21 min 51 s, 0 errores**, 208 MB, RTX 4050 (511 ms por fotograma). Hojas de contacto en `wip/revision-pc` → `revisiones/20261113-1723/`.
- Revisión a ojo de las hojas: relevo mapa → órbita (t38–40) continuo, sin velo ni negro. Defectos que siguen: t27,5–28 el casco de Necoclí sale como bloque crema con tejados oscuros en rejilla (el PUEBLO-CREMA del juez); t39,1–39,3 destello naranja del Sol sobre el lago de Maracaibo y La Guajira muy saturada (menor).
- `wip/pueblo-final` (tope de gamma 1,15 → 1,3) NO se fusionó: arreglaba el juez pero bajaba el contraste de Urabá 0,40 → 0,36 (prueba-perfil-luz).

## Pendientes (de menor a mayor % del uso semanal)

| Tarea | % uso semanal | Valor |
|---|---|---|
| Saltos de luz pequeños t38→38,5 (9:16) y t40→40,5 | ~1,5 % | • Transición sin parpadeo de luz |
| Cuadrados oscuros en el mar junto a la costa (t27) | ~2 % | • Quita un bache visible en el plano de tierra |
| Puerta completa (~130 pruebas) | ~2 % | • Confirma que nada antiguo se rompió |
| Casco de Necoclí a ~8 km (t27, PUEBLO-CREMA real en 16:9) | ~3 % | • El juez deja de rechazar el 16:9 · pueblo creíble a media altura |
| Manto de nubes en t40 (hacia dónde mira la cámara) | ~3 % | • Plano de órbita como las fotos de la NASA |
| Cajas de sujeto para otros cohetes, la vista espacial y combates | ~4 % | • El juez y el crítico miden el sujeto real en todos los vídeos |

## Decisiones tomadas sin preguntar
- Se paró la puerta completa dos veces porque retenía el navegador 2–6 h; se sustituyó por las 15 pruebas de lo cambiado hoy. Revertir: correr `node scripts/noche/verificar.mjs`.
- Las cajas de sujeto van en `sujetos`, aparte de `cajas` de texto, para no contar un cohete como texto.
- El corte a 9,5 s se aplicó a los JSON del reel y al generador; el generador ya no reproduce el resto del proyecto, por eso no se regeneró.

## Incidencias (UTC)
- 14:40–15:20: ventana de uso de 5 h agotada; agentes reanudados al renovarse.
- 15:20: reinicio de la máquina.
- 16:30–18:18: un proceso de la puerta parada siguió corriendo fuera del candado y cargó la máquina (carga 12–14); localizado por su árbol de procesos y parado.

## Pueblo crema de t27,5: causa de fondo (23:20 UTC)
- A 8,6 m/px (la escala de t27,5) el tejido de main ya es MÁS oscuro que la ortofoto Esri (luz 0,39–0,41 frente a 0,475; L < 0,35: 26–36 % frente a 18 %). Oscurecer el tejido solo bajó la mancha de 1,67 % a 1,52 %, y el suelo dejaba de ser fiel.
- La causa está en el etalonaje de foto: en t27,5 la curva tiene una pendiente de ~×3 en los medios (0,325 → 0,55; 0,34 → 0,59). Con esa curva, la propia ortofoto real daría «crema» en el indicador del juez.
- Arreglo propuesto, sin hacer: proteger lo construido en la medida y la curva del etalonaje, como ya se protege el agua (`aguaSomera`), o limitar la pendiente local. Así no se toca el tope de gamma ni Urabá. Coste estimado: ~3 % del uso semanal.

## Cierre (14-11, 04:55 UTC)
- **Pueblo crema de t27,5 resuelto** (`5a0c5f9b6` + `0a203abdd`): tope de gamma por inclinación (`topeGamma`, 1,15 en planta, 1,3 en oblicuo). Juez PUEBLO-CREMA sin hallazgos en t22–34 en 16:9 y 9:16; Urabá 0,31 / 0,40; prueba-curva-foto lo vigila. Primero se probó subir `CIERRA_TOPE` y se midió contra un `dist/` sin reconstruir (error del coordinador, cazado por la puerta).
- **Puerta completa** (136 pruebas): 129 pasan a la primera. De los 7 fallos:
  - arreglados: juez de la Tierra orbital (`5054b3f38`: el filtro de «negro del espacio» dejaba fuera las fotos de la NASA), comprobación estática de teselas solapadas (regex antigua), luz de Urabá (el tope por inclinación);
  - por carga (pasan solas): coste de las llamas, carga de la orilla, catálogo de ciudades, agua viva;
  - **anterior a esta noche, sin arreglar:** barrido global rápido. Marsella atlas z17 da BACHE ya en `2624ec442` (12-11); Pacífico hiperreal (mar abierto liso a z6–17) da BACHE desde `623895e18` (fusión de `wip/mar-final`, 12-11: las olas más finas que unos píxeles se apagan). Bisecado; queda en pendientes.
- Pruebas de lo tocado pasan solas con `dist/` reconstruido: perfil-luz, estilo-aitelly, dorada-piezas3d, pueblo-real, cine-pelicula, agua-viva, costa-carga, hiperreal-bachas, curva-foto.
- Falta: render final en el PC con `0a203abdd` (el de 17:23 era del commit anterior al pueblo).

| Pendiente | % uso semanal | Valor |
|---|---|---|
| Cuadros claros en el mar junto a la costa (t17,2) | ~1 % | • Quita un parche visible en el ascenso |
| Reflejo naranja en Maracaibo y Guajira saturada (t39,2) | ~1 % | • Órbita sin colores raros |
| Barrido global: Pacífico liso y Marsella atlas z17 (BACHE, desde el 12-11) | ~2 % | • Puerta completa en verde<br>• Mar abierto con textura a escala de calle |
- 05:20 UTC · t17 con `main` actual (crítico local a 2 fps): el mar junto a la costa sale uniforme, sin los cuadros claros de la hoja del PC de las 17:23 (eran de carga en ese render; lo confirma o lo desmiente el render nuevo del PC). t39,25 (a 4 fps): QUEMADO 1,49 en un solo cuarto de segundo (La Guajira ocre y croma de amarillo-verdes 0,22 durante el giro); un tope de saturación por píxel en la tierra del relevo NO lo cambia (mismas cifras: es croma, no saturación HSV) y se descartó sin subir.
- 05:40 UTC · diagnóstico de t39,25 (QUEMADO 1,50): el 92 % de los píxeles «amarillo-verdes» que fijan la croma (0,22) NO son tierra: son la franja de bruma melocotón/crema de lo alto del cuadro, junto al horizonte, durante el giro (el crítico la cuenta como tierra porque rojo y verde ≥ azul). La Guajira aporta el 6 %. Por eso los dos arreglos sobre la tierra 3D no movieron la cifra. El arreglo correcto es el color del aire en el relevo (`tierra-real.ts`: `aire * aireRelevo` antes de `limboDiurno`, con la exposición del relevo): de día y con el Sol a ≥ 35° la bruma del horizonte es azul clara (NASA iss056e201248), no melocotón. Pendiente: ~1,5 % del uso semanal.
- 05:55 UTC · 3.er intento en t39,25 (descartado): blanquear lo claro (L 0,55–0,8) durante el relevo quita el QUEMADO pero deja La Guajira escarchada (desierto gris blanquecino) y el crítico pasa a ENCUADRE por la franja blanca en el borde. Cambia un defecto por otro: no sube. La franja crema es la nube/bruma del día sobreexpuesta por la exposición del relevo (224, 216, 169, sin textura); el arreglo de raíz es separar nube de suelo en esa exposición (bajar solo la de las nubes que entran con `nubesSubida`), no tocar el color de todo lo claro.
- 06:00 UTC · **t39,25 resuelto** (`3f12affed`): la capa de nubes del relevo se lleva a su luminancia (solo nubes, solo en el relevo). QUEMADO 1,50 → 1,17; La Guajira conserva su color; pasan prueba-sol-relevo (+ calibración), relevo-detalle, espacio-real y el crítico t37–44 en 16:9 y 9:16.
- `execution/medir_relevo.py` sobre t36–44 da en `main` antes de este cambio y después los mismos fallos, todos anteriores: MAR saturado 0,51–0,55 en t37,5–38 (mapa a > 100 km, antes del relevo), SALTO de tono R/B en t36,5–37,5 (subida del mapa) y t39 → 39,5 (giro de tierra cálida a mar: 0,87 → 0,66 en 16:9, 1,03 → 0,66 en 9:16), SALTO de luz t37 → 37,5 en 9:16 (0,077). Probado y descartado: comprimir la croma del agua del etalonaje según el zoom (cifras idénticas: ese mar no pasa por esa compresión). Siguiente paso medido: localizar con el modo diagnóstico de `src/agua-viva.ts` qué capa da el azul saturado a z≈8–9.

| Pendiente | % uso semanal | Valor |
|---|---|---|
| Transición: mar del mapa saturado (t37,5–38) y saltos de tono t36,5–37,5 / t39 → 39,5 | ~3 % | • Cero fallos de `medir_relevo` en la subida |
| Barrido global: Pacífico liso y Marsella atlas z17 | ~2 % | • Puerta completa en verde |

## Madrugada del 14-11 (con «sigue» del usuario)
| Tarea | Qué cambió | Cómo se comprobó | Commit |
|---|---|---|---|
| Barrido global en verde | Pacífico mar adentro con relieve ×3 y mar de fondo (z14–17); detector «regional» para océano de foto a z < 12; rayas no cuentan con mar de carta (atlas) | Barrido rápido 4/4 sin hallazgos (antes 4 BACHE); referentes Sentinel-2 10/20/40 m, EOX z6, plano Sanborn 1918 inclinado; agua-viva, hiperreal-bachas, mar-claro, costa-viva, cobertura-saturados, perfil-luz, aitelly | 180d64cca |
| Transición mapa → órbita | Aire de la columna sobre el agua en la subida del mapa (`aireMarOrbita`) y en el primer cuadro 3D (`marAire`), tope de saturación del mar desde el relevo, exposición del relevo 2,8 → 3,3; detector de tono por clases (tierra/mar/nube) calibrado con la foto real de Urabá y un fallo sintético | `medir_relevo` t36–44: 16:9 3 → 0 fallos, 9:16 3 → 0; mar t37,5–38 (21,35,53) → (47,60,76) frente a ISS054-E-44629 (47,63,78); prueba-sol-relevo (+17 casos de calibración), relevo-detalle, espacio-real, encuadre-orbita, perfil-luz, aitelly, curva-foto | 6ee3eb8b5 |
| Nubes del giro (t39,25) | Capa de nubes del relevo a su luminancia | QUEMADO 1,50 → 1,17 | 3f12affed |

Comprobación final sobre `main` (6ee3eb8b5): crítico del vídeo ENTERO a 1 fps — 9:16 TODO BIEN; 16:9 da 2 hallazgos que a 2 fps desaparecen (ESCALA t13: el penacho se ensancha con la altura, ×2,6 en 1 s y ×1,6 por medio segundo; CORTE t40: el giro de la cámara visto a 1 fotograma por segundo); juez del pueblo sin hallazgos en los dos formatos; prueba-render-rapido TODO BIEN.

Visto a ojo y sin arreglar: en t38,5 (primer cuadro 3D) un rectángulo de mar algo más claro arriba a la derecha. Ensanchar el fundido de las teselas de detalle no lo cambia: es un borde del propio mosaico de la foto (bloques del Sentinel-2 cloudless, como los del golfo en t27). Arreglo: igualar el color del agua de la tesela de detalle con la foto global en el borde (~1 %).
- **t38,5 resuelto** (`e2e81dd99`): el rectángulo de mar más claro del primer cuadro 3D eran bloques del mosaico Sentinel-2 cloudless (otro día) dentro de la foto del mapa que usa el relevo; en el mapa los tapa el agua viva, en la 3D no. Diagnosticado tiñendo las teselas de detalle (la de origen cubre todo el cuadro) y descartando la foto del día y las nubes globales. En mar abierto (máscara global de agua) manda el color de la Tierra global; orilla y tierra siguen con la foto del mapa. `medir_relevo` OK en los dos formatos, crítico TODO BIEN, prueba-sol-relevo (+ calibración), relevo-detalle y espacio-real pasan. Lámina: `docs/img/relevo-mar-bloques-t38.jpg`.

## Estado a las 6:15 Bogotá (14-11)
| Logramos | Obtuvimos | Resolvimos | Falta |
|---|---|---|---|
| Pueblo de Necoclí con la luz de la foto real | Juez sin hallazgos en t22–34 (16:9 y 9:16) | Último rechazo del juez | Render final en el PC del usuario |
| Transición mapa → órbita | `medir_relevo` t36–44: 0 fallos en 16:9 y 9:16; mar (47, 60, 76) frente a la ISS (47, 63, 78) | Mar azul tinta, saltos de tono y luz, nubes crema (t39,25), bloques del mosaico (t38,5) | — |
| Barrido global | 4/4 sin hallazgos | Pacífico liso (arte z14–17 + detector regional), Marsella atlas (rayas con mar de carta) | — |
| Vídeo entero | 9:16 TODO BIEN a 1 fps; 16:9 sin hallazgos a 2 fps | Juez de la Tierra orbital, prueba de teselas del agua | Puerta completa en marcha (22 ok, 1 fallo por tiempo con carga 8,7: costa-carga pieza-t27 20,6 s > 20 s; sola pasa) |

## Puerta completa del 14-11 (sobre main con todo lo de la noche)
- 131 de 136 a la primera. Arreglados: prueba-blancos-filmicos y prueba-salto-visual (import sin `.ts`, `74a74dca2`), prueba-agua-viva (coste del mar de fondo ×2,06 → ×1,89, `134dc7650`). Pasan solas, sin cambios: carga de la orilla (20,6 s con carga 8,7 → TODO BIEN sola) e Historia ES/EN (timeout con carga → 184 s sola). Barrido rápido 4/4 tras el último cambio.
- Error del coordinador: un commit del informe con `-a` arrastró el `dist/` y capturas de la puerta en marcha; deshecho en el commit siguiente (main consistente).

## Cierre (14-11, ~10:50 Bogotá)
- Atlas nítido fusionado (`9f9cc62aa`): barrido global completo del atlas 13 borrones → 0 (referentes Sanborn de la Library of Congress inclinados como la cámara); reel 16:9 y 9:16 sin hallazgos tras la fusión.
- Puerta completa final sobre main: 133 de 136. Llamas (1674 ms con carga) y UX final (timeout de 30 s con carga) pasan solas (837 ms; OK). Grano de suelo: la prueba medía la energía TOTAL de alta frecuencia en el cultivo atlas z17 y el grano isótropo nuevo del atlas la subía (49,9 > 3); ahora mide lo que dice vigilar, franjas = una dirección domina (razón entre 4 direcciones < 1,6): atlas 1,15 pasa y el cultivo con surcos 1,96 falla (calibrado).
- Render del PC versión 2 (commit f5de575cb): 2280/2280 en 16 min, sin errores. Pendiente sin hacer, por decisión del usuario: cuadrícula de recuadros claros en el mar del golfo en t17 y t36,5–37,5 que solo aparece en la GPU del PC (también estaba en el render del 13-11).

## Tarde del 14-11 (el usuario pidió terminar los pendientes)
- Cuadrícula de recuadros claros en el mar del golfo (t17 y t36,5–37,5, solo con la GPU del PC): en mar abierto (GEBCO ≥ 12–25 m y OSM agua) la distancia a la orilla y la exposición de la tesela de costa ya no bajan de las de mar abierto (`a0a8267e2`). Pasan mar-claro (calanques sin agua sobre tierra), costa-viva, islotes, agua-viva, hiperreal-bachas, perfil-luz y el crítico t14–40 en 16:9 y 9:16. **Sin confirmar en la GPU del PC:** el render de las 14:26 se canceló al 30 % (900/2280) y se lanzó otro, en inglés, que no sube informe; falta un render de `render-revision.ps1` con este commit.
- Puerta completa sobre `a0a8267e2`: 135 de 136. El fallo (prueba-ux-final, «Exportar» fuera de la barra) destapó un defecto real: la pastilla del render terminado no tenía forma corta y «✅ Listo · 0 MB» salía cortada en ES a 1280 px. Arreglado y la prueba espera a que la barra se asiente (`7792d3453`).
- **Puerta completa sobre `main` (con `a0a8267e2` y `7792d3453`): TODO BIEN, 136 de 136 a la primera** (15-11).
- Queda solo confirmar la cuadrícula del golfo en la GPU del PC con un render completo de `scripts/pc/render-revision.ps1`.
- Textos del reel (queja del usuario, 9:16 EN t3,3): ninguno tapa el cohete ni la torre ni va pegado a otro, título equilibrado, y el crítico lo mide (`78149b68f`; lámina `docs/img/textos-sujeto-916.jpg`). Vídeo entero a 2 fps en 16:9/9:16 × ES/EN: 0 hallazgos altos.
- Puerta completa sobre `78149b68f`: 136 de 137; el fallo (prueba-ux-editor, servidor que tardó > 30 s con carga 8) pasa sola y las 28 pruebas con esa espera ahora esperan 2 min.
- Puerta completa sobre `57260da6d`: 136 de 137. El fallo era el coste del agua hiperreal en SwiftShader (×2,01, límite ×2). Medido con la mediana de 3 rondas alternas, el commit anterior al del atlas también daba ×2,01: no era una regresión, sino el coste propio más el ruido. Arreglo de fondo (`1c9b2ccae`): cada octava del oleaje entra a partir de 3,5–7,5 px en lugar de 3–7 px (la de 3–3,5 px pasa a la estadística de destellos, como las más finas), y los senos y cosenos de los tres trenes son constantes. Resultado: ×1,75, con prueba-mar-claro en verde (Marsella z16 trama 0,132; con 4–8 px subía a 0,189 y fallaba) y prueba-hiperreal-bachas bien.
- Render en el PC 20261114-2024: dejó de informar al 37 % (847/2280, 20:34). No hay hojas: la comprobación de la cuadrícula del golfo y de los textos en la GPU real sigue pendiente de un render completo.
- Puerta completa sobre `1c9b2ccae` + compilación: 135 de 137. Los dos fallos eran medidas de tiempo que la carga de la puerta (2 pruebas a la vez) inflaba: agua viva ×2,00 (sola ×1,75) y llamas 1562 ms (solas 825). Arreglado en la medida, no en el límite: el coste propio es el mínimo de varias pasadas, porque la carga solo suma tiempo (`ed1c20e73`, `d9a4835e5`; agua ×1,78 con carga 6, llamas 916 ms).
- **Puerta completa sobre `d9a4835e5`: TODO BIEN, 137 de 137** (15-11).
