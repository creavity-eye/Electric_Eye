# Pendientes reales · auditoría independiente del 13-11-2026 (rama `auditor-entrega`)

**Qué se revisó.** El reel de referencia «De Necoclí a la ISS» en su versión completa de esta noche (commit `4989cadc`,
dist construido a las 02:48 UTC, color cálido + mar sin rectángulos + física del lanzamiento), **entero, 16:9 y 9:16**, a
1 fps (66 + 66 fotogramas, `scripts/qa/critico-video.mjs --fps=1 --escala=0.35`), mirados uno a uno con Read como director
de fotografía y medidos frente a los referentes del repositorio: AI Telly (`docs/referencias/ai-telly`, 551 fotogramas),
AI Telly «us-space-force» (`referencias/videos/us-space-force/medidas.json`) y las fotos de la NASA desde la ISS
(`docs/img/noche-espacio/referentes-nasa.jpg`). Además: `docs/noche/cola.md`, `docs/ROADMAP.md`, el último diagnóstico
(`docs/diagnosticos/2026-11-12-noche-final.md`), los «faltan…» de los aprendizajes de `CLAUDE.md`, los TODO/FIXME del código
(no hay ninguno real: todas las coincidencias son la palabra «TODO(S)» en comentarios), los MP4 de `docs/video/` y la rama
`wip/revision-pc` (render del PC del usuario).

**Veredicto de la versión actual.** El crítico de vídeo da **0 hallazgos** en 16:9 y en 9:16. El juez de entrega nuevo
(`node scripts/qa/juez-entrega.mjs`) la **RECHAZA**: títulos que saltan de sitio (16:9 t44 y t65; 9:16 t39) y, en 16:9, la
Tierra vista desde la órbita más azul que cualquier referente real (R/B 0,48 frente a NASA 0,55–0,78 y AI Telly 0,68–1,20).
A ojo hay más defectos que ninguna herramienta ve todavía (filas 3, 5, 6, 7 y 8 de la tabla): **el «ok» del crítico no
bastaba** (regla 11).

**Lámina de evidencias:** `docs/img/auditor-entrega-evidencias.jpg` (seis recortes: textos pisados en 9:16, título que salta,
corte seco a la órbita, limbo lavanda frente al de la NASA, la nave que frena tras separarse).

Leyenda de la columna «Esta noche»: **llamas** (fuego incandescente de cohetes), **render-fiable** (render ≤ 30 min que no
se cuelga, estado visible, coste por fotograma), **pueblo-necocli** (tejados reales), **mar-claro** (Mediterráneo y textura
cercana del agua). «—» = nadie la cubre. ★ = crítica (rebaja la calidad visible del reel o bloquea la entrega).

| # | Tarea | % del uso semanal estimado | Valor | Evidencia (archivo · fotograma · cifra) | Esta noche |
|---|---|---|---|---|---|
| 1 | Estrellas solo en 9:16 y con la Tierra iluminada en cuadro | 0,5 % | • Misma escena en los dos formatos • Exposición física: con la Tierra de día en cuadro la cámara no ve estrellas (fotos NASA) | 9:16 t44–t65 con campo de estrellas; 16:9 t44–t65 sin estrellas | — |
| 2 | ★ Títulos de paso fijos: que no salten cuando cambia el panel | 1 % | • El título se queda donde entra (AI Telly, «STEP N» quieto 3–4 s) • El juez lo veta ya | `fotos.json` 16:9: «PASO 5» y 46 → 154 (t43→t44), «Carga entregada» y 49 → 154 (t64→t65); 9:16: «PASO 4» y 290 → 537 (t38→t39). Juez: TEXTO-SALTO ×3 | — |
| 3 | Cierre del relato: «CARGA ENTREGADA» tras el contacto y un plano de cierre ≥ 3 s | 1 % | • El texto no se adelanta a la imagen • Final con remate (AI Telly: «RODS FROM GOD») | 16:9 t62: «CARGA ENTREGADA» con «Distancia: 7,7 m»; el vídeo acaba en t65, 1 s después de «ACOPLADOS» | — |
| 4 | Render y entrega: MP4 de la versión actual en el PC del usuario, con el juez pasado | 1 % (+ el PC del usuario) | • Lo que ve el usuario manda (aprendizaje 10-11) • Hoy no hay ningún MP4 de esta versión | Último render en el PC: `wip/revision-pc` `docs/revision-pc/2026-11-12-v1` (versión del 12-11). Los MP4 de `docs/video/` son de otra época: `reel-maestro-taiwan.mp4` 1080×1920 a **0,6 Mbps** (YouTube pide ≥ 8; máster 22), **67 % de fotogramas repetidos**, congelado 2,2 s, sin audio → juez RECHAZADO; `starship-mision.mp4` 1280×720, 15 fps, 0,9 Mbps | **render-fiable** (cadena de render); el render en el PC lo lanza el usuario con `scripts/pc/render-revision.ps1` |
| 5 | ★ Telemetría física: velocidad 0 en T+0, monótona tras la separación, cifras coherentes entre unidades | 1,5 % | • Datos verificables (regla madre) • Un espectador de SpaceX lo nota | 16:9 t3 «T+00:00 · 60 km/h», t4 «T+00:03 · 50 km/h»; t17 «5870 km/h» → t18 4940 → t20 «T+02:48 · 4590 km/h» (la nave del vuelo 5 ACELERA tras la separación en caliente; `ASC_DR` 140→161 s da 5140 km/h y 161→200 s 4250 km/h en `src/mision-starship.ts`); t10 «109 m ≈ 397 FT» (397 ft = 121 m); t40 «28 000 km/h ≈ 17 500 MPH» junto a «7,67 km/s» (= 27 612 km/h = 17 157 mph). `prueba-telemetria-fisica.mjs` solo vigila el propulsor | — |
| 6 | ★ 9:16 pierde contenido: encabezado del panel y cifra de velocidad orbital | 1,5 % | • El vertical cuenta lo mismo que el horizontal • Sin texto huérfano | 9:16 t39–t65: el panel empieza en el subtítulo (sin «INSERCIÓN EN ÓRBITA», «FASEO», «APROXIMACIÓN», «ALINEACIÓN», «ATRAQUE», «ACOPLADOS»; cajas «Altitud 400 km…» y «Distancia: 14 m…»); la cifra «28 000 km/h» de 16:9 t39–t42 no aparece en 9:16 | — |
| 7 | ★ 9:16: textos que pisan la telemetría + el crítico ciego a las placas de telemetría y cifras | 2 % | • Legible en el formato de redes • El crítico verá el próximo choque (hoy las placas de `src/mision-starship.ts` y las cifras no entran en `cajas` de `eeFotos`) | 9:16 t14–t17: «PASO 2 / SEPARACIÓN EN CALIENTE» encima de «STARSHIP · ASCENSO … 42–57 km» (ilegible 4 s); 9:16 t10–t13: la cifra «109/121 m» tapa «… km/h · 15–35 km»; `fotos.json` 9:16 t12: solo hay la caja «Fuentes…» | — |
| 8 | Plano muerto en la aproximación (16:9 t44–t53) y plano mediano 6 s | 2 % | • Ritmo de AI Telly (mediana 4 s, ≥ 1 cambio visual cada 6 s) • La ISS deja de ser un punto | 16:9 t45–t52: diferencia entre segundos 0,002–0,016 (casi nada cambia salvo la distancia del panel), nave quieta abajo a la izquierda y la ISS un punto entre corchetes hasta t51; crítico: «plano mediano 6.0 s» | — |
| 9 | Super Heavy de acero, no tubo de plástico blanco; propulsor sin reventar en la torre (9:16) | 2 % | • Material real (acero inoxidable con hollín tras el reingreso) • Regla 1: texturas reales | 16:9 t23–t27: cilindro blanco liso sin aletas visibles ni sombra; 9:16 t31–t35: el propulsor en la torre sale blanco reventado | — |
| 10 | Capas Three.js que aún leen la cámara en la proyección (`capa-ataques.ts`, `ciudad-vida3d.ts`) | 2 % | • Sin brillos blancos falsos en partículas y vida de calle | `CLAUDE.md`, aprendizaje 12-11 «Capas Three.js con la vista en la proyección»: «faltan capa-ataques.ts y ciudad-vida3d.ts» | — |
| 11 | Humo del despegue sin «bolas de algodón» crema | 2,5 % | • Nube de vapor y polvo como en IFT-5 (gris-blanca, con jirones y suelo) • Regla de humo del 11-11 | 16:9 t3–t6 y 9:16 t3–t7: racimo de esferas crema iguales alrededor de la mesa; la nube no se ensucia ni deja polvo en rachas | parcial (llamas: el fuego, no el humo) |
| 12 | ★ Plataforma de lanzamiento asentada en el terreno | 3 % | • Una base real: desbroce, accesos, tanques, sombra de contacto • Sin «losa pegada» sobre la selva | 16:9 t0, t29–t35; 9:16 t0, t31–t35: losa gris cuadrada directamente sobre las copas, sin claro, sin borde de tierra ni carretera de servicio realista; Starbase real: explanada de grava y tanques (`referencias/videos/videoplayback/ficha.md`) | — |
| 13 | Relieve arrugado y crestas amarillas en el ascenso y la caída | 3 % | • Tierra que pasa por foto aérea • Fuera la «hoja de aluminio arrugada» | 16:9 t9–t13 y t24–t26: crestas en rayas claras/oscuras y lomas amarillo crema; el crítico QUEMADO pasa (índice ≤ 1,42), pero a ojo no pasaría por foto (regla 10) | — |
| 14 | Starship en órbita con material real (losetas negras a barlovento, acero especular) | 3 % | • La nave más vista del vídeo deja de parecer de juguete | 16:9 t36–t53, 9:16 t36–t55: casco gris uniforme con bandas, sin el escudo térmico negro visible ni brillo duro de sol | — |
| 15 | ★ Tierra desde la órbita: color, textura y limbo como en las fotos de la NASA | 3 % | • El tramo espacial (30 de 66 s) pasa por imagen real • El juez lo veta hoy | Juez 16:9: espacio R/B 0,483 (NASA 0,55–0,78; AI Telly 0,68–1,20); 9:16 0,496. Limbo t57 RGB (80, 75, 142), (98, 90, 139) = lavanda; NASA (87, 152, 234), (107, 174, 245) = cian. Nubes en manchas blandas y océano sin detalle a 400 km (t39–t65) | — |
| 16 | Mar del golfo y del horizonte con textura y color de foto | 3 % | • El horizonte no se lee como arena • Agua con brillo y oleaje cercano | 16:9 t0–t4 y 9:16 t0–t2: franja de mar beige-caqui en el horizonte; 16:9 t27–t28: golfo verde azulado liso | parcial (mar-claro: textura cercana del agua) |
| 17 | Penacho del ascenso: fuego incandescente, no cono naranja opaco | 3 % | • Llama de metano-oxígeno a altura (clara, translúcida, expandida) | 16:9 t9–t17: cono naranja opaco de 3–5 longitudes de nave | **llamas** |
| 18 | Pueblo de Necoclí con tejados reales | 3 % | • Pueblo como en la ortofoto, no cuadrícula naranja | 16:9 t0–t4, t29; 9:16 t0, t29 | **pueblo-necocli** |
| 19 | ★ Transición Tierra → órbita continua (sin corte de la torre a la órbita) | 4 % | • Regla 16 de `directives/estilo-cine-realista.md`: suelo ↔ órbita sin corte • Falta el ascenso de la nave de T+2:48 a SECO | 16:9 t35 (propulsor capturado, selva) → t36 (nave ya en órbita, Tierra azul): corte seco sin atmósfera; el título «PASO 4» entra tarde y medio transparente (t38) | — |
| 20 | Pendientes del 12-11 que siguen abiertos: campos z17 en franjas, Pacífico sin GEBCO liso, prueba de ciudades > 3 min, compositor WebGL2 sin medir en la RTX 4050 | 6 % | • Barrido global sin baches • Puerta más rápida • Render más rápido en el PC | `docs/diagnosticos/2026-11-12-noche-final.md`, tabla «Pendientes» y «Barrido global (pendiente)» | parcial (mar-claro: Vieux Port) |
| 21 | Audio: música, efectos y voz (fase 2) | 8 % | • Un reel sin sonido no compite en redes • AI Telly y US Space Force llevan música y efectos todo el vídeo | Ningún MP4 de `docs/video/` tiene pista de audio (juez: AUDIO); `docs/noche/cola.md` «fase 2 (voz, música, narración EN)» | — |

**Total sin las cubiertas esta noche:** ≈ 47 % del uso semanal (≈ 21 % solo las ★ no cubiertas: filas 2, 5, 6, 7, 12, 15, 19).

## Ficha del juez de entrega sobre la versión actual (4989cadc / 500d5f14)
| Formato | Veredicto | Altos | Tierra (lum · contraste · R/B · sat) | Espacio (lum · contraste · R/B · sat) | Luces reventadas |
|---|---|---|---|---|---|
| 16:9 | **RECHAZADO** | TEXTO-SALTO t44 «PASO 5» (108 px), t65 «Carga entregada» (105 px); REFERENTE espacio R/B 0,483 < 0,55 | 0,340 · 0,532 · 1,224 · 0,263 (todo en rango) | 0,117 · 0,419 · **0,483** · 0,357 | 0,2 % |
| 9:16 | **RECHAZADO** | TEXTO-SALTO t39 «PASO 4» (247 px); espacio R/B 0,496 en el borde (medio) | 0,342 · 0,511 · 1,215 · 0,247 | 0,098 · 0,415 · **0,496** · 0,326 | 0,4 % |
Rangos: tierra = p25–p75 de 5 tramos de us-space-force (0,24–0,62 · 0,38–0,75 · 0,68–1,94 · 0,14–0,49); espacio = us-space-force
+ 4 fotos NASA (0,09–0,22 · 0,19–0,71 · 0,55–1,20 · 0,14–0,54). Calibración: el reel de main del 12-11 sale RECHAZADO
(38 altos: QUEMADO, COLOR, MAR, tierra sat 0,64), el MP4 de Taiwán de `docs/video` RECHAZADO (0,6 Mbps, 67 % repetidos), 16
planos aéreos de AI Telly y las fotos de la NASA sin veto (`scripts/qa/prueba-juez-entrega.py`, en la puerta).

## Lo que el juez de entrega mide ya (y lo que no)
- **Ya veta:** títulos que saltan (2), Tierra orbital fuera del rango de color de los referentes (15), bitrate, fps,
  resolución, duplicados, congelados y negros del MP4 (4), y todo lo del crítico (QUEMADO, MAR, ESCALA, ENCUADRE, TEXTO,
  COLOR, CORTE, VACIO).
- **Aún no lo ve ninguna herramienta (solo el ojo):** 5 (telemetría: necesita la tabla, no la imagen), 6 y 7 (las placas de
  telemetría y las cifras no salen en `cajas`: arreglar `eeFotos` es parte de la tarea 7), 3, 9, 11–14, 19. Cada una, al
  arreglarse, debe dejar su comprobación en `execution/juez_extra/` (contrato en `.claude/skills/entrega-video/SKILL.md`).

## Cómo se midió (reproducible)
```
flock /tmp/claude-0/chromium.lock node scripts/qa/critico-video.mjs scripts/cine-graficos/proyectos/necocli-iss.16x9.json --fps=1 --escala=0.35 --salida=.tmp/crit-16x9
python3 execution/juez_entrega.py .tmp/crit-16x9 --salida .tmp/juez-16x9      # ficha + hoja
python3 execution/juez_entrega.py --mp4 docs/video/reel-maestro-taiwan.mp4 --salida .tmp/juez-taiwan
```
Los fotogramas del crítico de esta auditoría son los del coordinador (`wt-cierre/.tmp/crit-f16` y `crit-f916`, mismo commit
y mismo dist), copiados para no repetir 2 × 10 min de Chromium con 5 agentes en la máquina.
