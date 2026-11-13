# Estilo de cine realista (objetivos medibles)
**Fuentes.** `referencias/videos/videoplayback/ficha.md` (Starbase, un solo plano de 380 s, cielo cubierto) y
`referencias/videos/us-space-force/ficha.md` (AiTelly, 84 cortes, hora dorada, órbita, infografía). Números de `medidas.json`
de cada carpeta, sacados con `python3 execution/medir_estilo_video.py <slug> --tramos <json>` (también mide imágenes sueltas con `--imagenes`).
**Para quién.** Electric Eye (mapas, espacio, catálogo 3D, reels) y el pipeline de Blender (rama `blender-cine`): cada fila es una especificación.

## Métricas (definición única, la misma para referente, render web y Blender)
- `lum`: luminancia Rec.709 media, 0–1. `contraste`: p95−p5 de luminancia. `R/B`: media R / media B (≈ temperatura; >1 cálido).
- `sat`: saturación HSV media. `sombra`: fracción de píxeles con lum < 0,15. `nitidez c/b`: varianza del laplaciano en el centro / en las franjas superior e inferior (>1,3 = fondo desenfocado).
- Ritmo: tiempos de corte por diferencia de fotogramas (`cortes-tiempos.json`).

## Perfiles de luz objetivo (rango = p25–p75 del referente)
| Perfil | lum | contraste | R/B | sat | sombra | Uso |
|---|---|---|---|---|---|---|
| Hora dorada / ocaso (tierra) | 0,30–0,45 | 0,45–0,70 | **1,25–1,60** (luces hasta 1,9) | 0,30–0,48 | 0,08–0,18 | combates, bases, guerras, vidas en exterior |
| Día de desierto | 0,50–0,62 | 0,64–0,70 | 1,10–1,40 | 0,18–0,35 | 0,02–0,07 | tanques, ataques diurnos |
| Cubierto neutro (fábrica, montaje) | 0,46–0,60 | 0,50–0,66 | 0,99–1,05 | 0,06–0,10 | 0,02–0,10 | historias de objetos, ingeniería |
| Mar de día | 0,26–0,57 | 0,38–0,63 | 0,71–0,99 | 0,14–0,29 | 0,04–0,30 | buques, puertos |
| Órbita (Tierra + sol duro) | 0,12–0,22 | 0,46–0,71 | 0,68–1,20 | 0,32–0,42 | 0,50–0,80 | espacio |
| Infografía (estudio/plano azul) | 0,32–0,51 | 0,15–0,46 | **< 0,40** | > 0,65 | ≈ 0 | explicaciones; debe distinguirse del registro real |

Situación medida hoy (comparaciones `referencias/videos/*/comparacion-*.jpg`): mapa hiperreal lum 0,21–0,23, **contraste 0,14–0,17**,
R/B 0,73–0,78 → plano, oscuro y frío frente a 0,45–0,73 y R/B 1,16 del referente. Tanque 3D: R/B 0,93 vs 1,46. Órbita: ya en rango
(lum 0,09, contraste 0,39, sombra 0,79) salvo saturación 0,31 vs 0,53.
**11-11 (rama estilo-luz, 2.ª versión tras revisión):** la 1.ª cumplía los números (contraste 0,53) pero parecía filtro HDR.
Ahora `etalonajeFoto` (`src/overlay.ts`) es una curva global suave con techo de contraste 0,48, agua casi intacta y suavizada,
luces ≤ 0,91 sin virar a amarillo. Necoclí/Urabá: lum 0,30–0,32, contraste 0,41–0,43, R/B 0,96–1,00, ΔE frente a la textura
base 11,5–15,0. Relieve con el sol real del lugar/fecha/hora (`src/sol-mapa.ts`). Puerta: `scripts/prueba-perfil-luz.mjs`
(+ `execution/naturalidad_foto.py`). Capturas frente a la textura base y a las teselas EOX reales: `docs/img/estilo-luz/`.

**11-11 (rama brutal-cine):** película final en los estilos de foto (`peliculaMapa`, `src/lente-mapa.ts`): curva fílmica por
canal tipo AgX (pie 0,018, hombro 0,70→0,95, luces muy altas desaturadas), balance de hora dorada solo con sol ≤ 16°
(R/B objetivo 1,0 + 0,52·k, agua protegida para que el mar no se embarre) y halation rojo-ámbar sobre lo que pasa de 0,78.
Urabá a 12°: R/B 0,95 → 1,28, contraste 0,43 → 0,49; a 20° sin viraje; atlas intacto. Pulso de cámara opcional por plano
(`Keyframe.pulso`: 'mano' ≤ 0,25°, 'dron' ≤ 0,14°, determinista). Puerta: `scripts/prueba-cine-pelicula.mjs`. Láminas: `docs/img/brutal/cine-*.jpg`.
**11-11 (rama brutal-mapas, «quiero más brutal»):** relieve con más presencia (sombra proyectada 0,72, oclusión solo en
barrancos con cielo < 0,8, opacidad +30 % en los 16 estilos, sombra honda 18/20/30: una sombra clara ACLARABA los bosques
oscuros del satélite y subía el p5). Regla 8 de nuevo completa: la bruma se funde en modo **pantalla** (levanta las
sombras lejanas, no apaga la nieve), V 4,5 km, techo 0,72 → contraste local a 5 km = 0,59 (`contrasteRestante`,
`prueba-relieve-luz.mjs` exige ≤ 0,60; gráficos 0,85–1). Satélite/Tierra: `nivelesFoto` (una recta igual en los 3 canales,
p2→0,025 y p95→0,98, ganancia ≤ 1,25) tras la bruma; Hiperreal: techo de contraste 0,58. Láminas y medidas:
`docs/img/mapas-nivel/brutal-*` (`scripts/laminas-brutal.mjs`).

**12-11 (rama estilo-aitelly, «todavía varios grados lejos de AI Telly»):** medidos 20 fotogramas aéreos de AI Telly
(`docs/referencias/ai-telly/` f_0013–15, 0166–0184, 0208–09, 0469–81, 0034, 0520) frente al ascenso de Necoclí (z8–13 a 50–58°).
`medir_estilo_video.py` mide ahora también `prof_lum` (tercio de arriba − tercio de abajo), `prof_contraste`, `sat_p90` y `viñeta`.
| Métrica | AI Telly aéreo p25–p75 | Necoclí antes (mediana) | Necoclí después |
|---|---|---|---|
| prof_lum (aire por distancia) | 0,15–0,44 | −0,04 | 0,34 |
| local (desv. en bloques de 16 px) | 0,033–0,065 | 0,069 | 0,036 |
| saturación media | 0,17–0,33 | 0,44 (golfo 0,72, p90 0,83) | 0,39 (golfo 0,41, p90 0,51) |
| contraste p95−p5 | 0,60–0,72 | 0,51 | 0,59 |
| lum | 0,39–0,63 | 0,28 | 0,32 |
| R/B de luces | 0,96–1,03 | 1,43 | 1,41 (hora dorada por diseño: prueba-cine-pelicula) |
Cambios: perspectiva aérea de los estilos de foto desde 30° (entera a 45°; antes desde 50°, así que a 50–58° casi no había
aire con cientos de km de horizonte) con tinte cálido más blanco ([244, 230, 210], R/B 1,16; la bruma melocotón + película dorada daba humo naranja
y mar pardo), y `cromaFoto` (`src/overlay.ts`, CPU y GPU): por encima de saturación 0,3 la croma de agua y verdes se
comprime hacia el gris de su luminancia (×0,5 como mucho; el orden de canales no cambia y lo que domina el rojo no se toca).
Puerta: `scripts/prueba-estilo-aitelly.mjs` (falla con `--carpeta=` sobre los fotogramas de antes). Pendiente: lum aún 0,32 (referente ≥ 0,39).
**12-11, 2.ª vuelta:** (a) el aire lejano de AI Telly (sexto superior de 17 planos aéreos) da R/B 0,85–0,96 y de cara al sol
1,01–1,05; nuestra bruma, pintada ANTES del etalonaje y de la película dorada (ganancia R/B hasta ×1,5), salía melocotón
(peor que el referente). En los estilos de foto la perspectiva va ahora DESPUÉS de la película (`perspectivaTrasPelicula`, ruta
clásica y compositor GL). El tinte depende de la hora, medido en los dos vídeos de AI Telly: de día (F-15) el aire da R/B
0,85–0,96; con sol bajo (us-space-force, 19 planos de hora dorada) 1,06–1,27, mediana 1,23, también de espaldas al sol. Frío
[200, 214, 228] (0,88), cálido [244, 228, 200] (1,22) y `calidoBase` 0,6 (de espaldas con sol bajo ≈ 1,07).
prueba-relieve-luz: sol bajo 1,08–1,27 de cara y ≥ 1,00 de espaldas, de día 0,85–0,96; prueba-estilo-aitelly: aire ≤ 1,27.
Una bruma blanco azulada en hora dorada dejaba la tierra de prueba-cine-pelicula en R/B 1,13 (< 1,25): el aire de la hora
dorada no es azul ni en el referente. (b) Urabá en rojo en prueba-perfil-luz (luces
0,84): bisección → 80931b27 (la capa de agua viva cubre el mar de 6–30 m con turquesa claro, L 0,3–0,55) y la protección
del agua del etalonaje solo reconocía agua oscura (L < 0,32): la curva levantaba el golfo como tierra. `aguaSomera`
(`src/overlay.ts`, también en el compositor GL) protege el cian claro (rojo el canal más bajo con 12 niveles de margen).

## Reglas
| # | Regla medible | Módulo que la implementa | Prueba que la mide | Dominios |
|---|---|---|---|---|
| 1 | **Sol físico bajo**: por defecto elevación 8–25° (hora dorada) según lugar/fecha/hora; sombras proyectadas ≥ 2× la altura del objeto; R/B y contraste dentro del perfil | `src/sol-ciudad.ts` (hoy fijo 218°/38°: pasar a efemérides), `src/espacio/efemerides.ts`, `src/plano-detalle.ts`, `src/ciudad-edificios3d.ts`; Blender: sol + cielo Nishita con elevación de la escena | nueva `prueba-perfil-luz.mjs` (usa `medir_estilo_video.py --imagenes` sobre fotogramas) + `prueba-hiperreal-luz.mjs` (dirección de sombra vs azimut) | combates, guerras, ataques, vidas |
| 2 | **Etalonaje en dos temperaturas**: luces cálidas (R/B ≥ 1,3) y sombras frías (R/B ≤ 0,9) en el mismo cuadro | `src/plano-detalle.ts` (postproceso), `src/estilos.ts` (capa de color del mapa); Blender: curva/LUT en el compositor | `prueba-perfil-luz.mjs`: R/B en p90 vs p10 de luminancia | todos |
| 3 | **Contraste mínimo 0,40** en todo fotograma real (el mapa hiperreal da 0,14) | `src/estilos.ts`, `servidor/hiperreal-teselas.mjs` (curva de teselas), `src/exportar.ts` | `prueba-hiperreal.mjs` + detector de zonas planas (regla 2026-11-10) | todos |
| 3b | **Sin quemar (12-11, queja del usuario)**: la TIERRA dentro del rango de los planos aéreos de AI Telly: saturación mediana ≈ 0,27 (0,22–0,40), croma de amarillo-verdes ≈ 0,08, paso-banda del relieve ≤ 0,06, luces con hombro largo (sin meseta en 0,84–0,86) y calor de hora dorada medido en la tierra (R/B 1,24–1,53), no en el cuadro con el mar: el calor se consigue QUITANDO azul (no subiendo rojo ni girando a ocre) y comprimiendo la croma después del calor; el TONO de la tierra se calibra con el Sentinel-2 del sitio (Urabá: ≥ 60 % de la tierra verde, G ≥ 1,05·R), no con AI Telly. Nada de saturación extra en la foto ni luces crema del sombreado | `src/overlay.ts` (cromaTierra, tono ocre OCRE_TIERRA), `src/lente-mapa.ts` (ganancias de hora dorada buscadas en la tierra ya con la curva; `tierraPelicula`: croma tras el calor), `src/estilos.ts` (capasHiperreal), `servidor/cobertura-teselas.mjs` (dosel, calles entre tejados, grano de manzana) | `execution/critico_video.py` QUEMADO (índice ≤ 1,42 por fotograma, mediana ≤ 1,2), `scripts/critico/prueba-critico-video.py` caso 6 y `scripts/critico/prueba-tono-satelite.py` | todos los de foto |
| 3c | **Blancos fílmicos (13-11)**: lo que EMITE luz (núcleo de llama, fuego, bola de explosión) llega a blanco como en una película o un sensor (hombro que comprime pero alcanza 1,0); la tierra, el agua y el cielo conservan el techo calibrado de la curva (1,0 → 0,875). Cada fuente emisiva escribe su marca en el alfa del lienzo (250/255, `#ifdef EMISION_MARCA` en su sombreador, mezcla MIN) y la película le sube la exposición ×2,2 según su luminancia (0,5→0,85) antes del hombro de techo 1,0; en la película 3D, lo que el tone mapping ya lleva a ≥ 0,93 | `src/lente-mapa.ts` (`emisionFilmica`, `hombroEmision`, FS y CPU), `src/compositor-gl.ts`, `src/lente-cine.ts`, `src/luz-piezas3d.ts` (pase de marca), `src/llama-incandescente.ts`, `src/efectos-ataque.ts` | `scripts/prueba-blancos-filmicos.mjs`; `execution/medir_blancos.py` (antes/después: núcleo, techo, QUEMADO, cambio fuera de la llama); juez `execution/juez_extra/llama.py` | todos los de foto |
| 4 | **Profundidad de campo**: generales nítidos; detalles y retratos con nitidez c/b ≥ 1,5; primer plano desenfocado en planos a ras de suelo | `src/proyecto.ts` (`rack_focus`, tilt-shift), `src/plano-detalle.ts`; Blender: cámara f/1,8–2,8, 50–100 mm en detalle | `prueba-planos-cine.mjs`: nitidez c/b por tipo de toma | objetos, vidas, combates |
| 5 | **Escala humana en cuadro**: todo plano general/medio de base, fábrica o ciudad lleva ≥ 1 persona o vehículo de tamaño real (1,75 m) | `src/multitud.ts`, `src/personaje.ts`, `src/kit-vehiculos.ts`, `src/catalogo3d.ts` | nueva comprobación en `prueba-planos-cine.mjs`: escena con figura humana visible > 6 px de alto | combates, objetos, vidas |
| 6 | **Materiales PBR con suciedad**: metal con churretes y manchas, hormigón con juntas y neumáticos, pintura con desgaste en cantos; varianza local > umbral en ≥ 90 % de la superficie | `acabadoPBR` en `src/plano-detalle.ts`, `src/modelos3d.ts`, `src/catalogo3d.ts`; Blender: AO + mapas de suciedad por curvatura | `prueba-miniaturas-objetos` + varianza local (detector de zonas planas) | objetos, combates |
| 7 | **Sombra de contacto** bajo todo objeto apoyado o flotando cerca del suelo | `src/plano-detalle.ts`, `src/ciudad-edificios3d.ts`; Blender: AO/contact shadows | fotograma con y sin sombras: diferencia > 3 % en la caja del objeto | todos |
| 8 | **Perspectiva aérea**: contraste a 5 km ≤ 60 % del de primer plano; niebla tintada al cielo | `src/estilos.ts` (fog), `src/espacio/atmosfera.ts`; Blender: volumen de mundo | nueva `prueba-niebla-distancia.mjs` | guerras, mapas |
| 9 | **Callout con línea guía en codo**: texto condensado ~3,5 % del alto, línea 1–2 px horizontal + diagonal hasta un punto sobre la pieza, entra trazándose en 0,3–0,5 s, no tapa la pieza | `src/reel.ts` (`rotulosFotograma`), `src/plano-detalle.ts`, `src/capas.ts` | `prueba-rotulos-estilos.mjs` + `prueba-textos-legibles.mjs` (solape = 0, punto dentro de la caja de la pieza) | todos |
| 10 | **Títulos de paso**: «PASO N / STEP N» + subtítulo, condensada negrita 7 % / 3,5 % del alto, 3–4 s, centrados arriba; numeración seguida | `src/reel.ts` (`LETRA_REEL.interTitulo`), `src/textos-video.ts`, `src/i18n.ts` | `prueba-subtitulos.mjs`, `prueba-idioma.mjs` (ES/EN sin mezclar), comprobación de secuencia 1..N | combates, ataques, hackeos |
| 11 | **Ritmo**: mediana de plano 3–5 s en acción y 6–15 s en explicación; ≥ 1 cambio visual (corte, rótulo o pieza nueva) cada 6 s; un plano continuo solo si la cámara se mueve y entra un rótulo cada ≤ 17 s | `servidor/direccion.mjs`, `servidor/guia-de-direccion.md`, `src/proyecto.ts` (tomas) | `prueba-director.mjs`, `scripts/juez-reel.mjs` (duración media/mediana de toma) | todos |
| 12 | **Cifras con doble unidad** y fuente: «10 km/s · 22 000 mph», «6,0 m · 20 ft»; la cifra se escribe mientras ocurre | `src/reel.ts`, `servidor/lectura.mjs`, `servidor/legibilidad.mjs` | `prueba-datos.mjs` (dato_con_fuente) + revisor de cifras | combates, objetos, espacio |
| 13 | **Rayos X / sección** para enseñar el interior (silos, motores, depósitos), con aviso «diseño supuesto» si no hay fuente | `RAYOSX_JUEGO` en `src/plano-detalle.ts`, `src/objetos-tecnicos.ts` | `prueba-videojuego.mjs` + texto de incertidumbre presente | objetos, combates, hackeos |
| 14 | **Montaje pieza a pieza** en plano continuo (las piezas entran volando con rótulo) | `src/objetos-tecnicos.ts`, `src/mision-starship.ts`, `src/catalogo3d.ts` | `prueba-planos-cine.mjs` (pieza nueva + rótulo cada ≤ 17 s) | historias de objetos |
| 15 | **Registros separados**: la infografía (R/B < 0,4, sat > 0,65) nunca se mezcla en el mismo plano con el registro real | `src/tematicas.ts`, `src/estilos.ts` | `prueba-perfil-luz.mjs` (un perfil por toma) | hackeos, explicaciones |
| 16 | **Transiciones continuas**: suelo↔órbita sin corte (13-11: el mapa se aleja de la torre hasta z7,6, la vista 3D lo releva con la MISMA cámara y vuela a la nave con pivote y distancia logarítmica; nunca un fundido de la torre a la órbita), *whip pan* con desenfoque de movimiento ≤ 0,3 s, *match cut* entre registros | `src/espacio/escena.ts`, `src/vista-espacial.ts`, `src/camara-orbita.ts` (`camaraSubida`), `src/mision-starship.ts` (`tramoSubidaMapa`), `src/planos-zoom.ts`; Blender: motion blur 180° | `prueba-planos-zoom.mjs`, `prueba-espacio-atmosfera.mjs`, `prueba-escala-cohete.mjs` (7), `prueba-encuadre-orbita.mjs` (9) | espacio, guerras |
| 17 | **Explosiones y humo con luz**: bola de fuego que ilumina el entorno (R/B > 1,5 en el destello), humo negro volumétrico que tapa el sol | `src/efectos-ataque.ts`, `src/efectos-combate.ts`; Blender: Mantaflow / volumen | captura antes/después: subida de lum local > 0,2 | combates, ataques |
| 18 | **HUD y retícula** solo como capa sobre imagen real o en registro infografía; corchetes que etiquetan blancos | `src/videojuego.ts`, `src/capa-ataques.ts` | `prueba-videojuego.mjs` | ataques, hackeos |

## Especificación para Blender (`blender-cine`)
Cámara: 24 mm generales a ras de suelo (0,2–1,7 m), 35–50 mm órbita, 85–100 mm detalle f/2; motion blur 180°. Luz: sol + cielo físico
según lugar/fecha (perfil de la tabla), AO activado, volumen de mundo para perspectiva aérea. Materiales: PBR con mapas de suciedad
por curvatura y oclusión. Etalonaje: comprobar cada render con `medir_estilo_video.py --imagenes` contra el perfil antes de entregar.

## Tabla priorizada
| Tarea | % del uso semanal estimado | Valor |
|---|---|---|
| `prueba-perfil-luz.mjs` sobre `medir_estilo_video.py` (perfiles de la tabla como umbrales) | 2 % | • convierte el estilo en puerta automática • sirve igual para web y Blender |
| Contraste mínimo 0,40 y curva cálida en el mapa hiperreal (reglas 2–3) | 3 % | • corrige el «plano y oscuro» medido (0,14) • efecto inmediato en todos los reels |
| Títulos de paso ES/EN (regla 10) | 3 % | • estructura clara en combates y hackeos • probado en dos idiomas |
| Callouts con línea en codo (regla 9) | 4 % | • explica piezas sin tapar • reutilizable en mapa, 3D y espacio |
| Cifras con doble unidad y fuente (regla 12) | 4 % | • fidelidad verificable • lectura internacional |
| Ritmo medido en el juez de reels (regla 11) | 5 % | • evita planos muertos • mediana 3–5 s como el referente |
| Sol físico por lugar/fecha y sombras largas (reglas 1, 7) | 8 % | • realismo de luz • sombras coherentes con el azimut |
| Profundidad de campo y primer plano desenfocado (regla 4) | 8 % | • sensación de cámara real • jerarquía visual |
| Escala humana en cuadro (regla 5) | 10 % | • tamaño comprensible • vida en bases, fábricas, ciudades |
| Suciedad PBR en el catálogo 3D (regla 6) | 15 % | • acaba con piezas planas • miniaturas mejores |
| Perfiles completos en Blender (luz, volumen, etalonaje) | 20 % | • calidad de referente en historias de objetos y combates |
