# Electric Eye · instrucciones para agentes (CLAUDE.md = AGENTS.md = GEMINI.md)

> Estos tres archivos son SIEMPRE idénticos. Edita CLAUDE.md y ejecuta `python3 execution/sincronizar_instrucciones.py`;
> la puerta de calidad falla si difieren (`--comprobar`).

## REGLA MADRE (nunca olvidarla)
**Electric Eye es un simulador de la vida humana: en la Tierra, en el espacio y donde haga falta.** Todo lo que se construye
(mapas, combates, guerras, ataques, hackeos, historias de individuos, de objetos, vidas de escritores, de ingenieros,
cualquier vida humana) debe sentirse REAL: verificable con fuentes y fiel a cómo se ve el mundo.

## Reglas duras de calidad visual (10-11)
1. **Texturas reales**: fotografía/satélite/PBR con fuente; nunca colores planos, manchas ni bachas de color.
   Tampoco colores imposibles (salida de píxeles saturada, nunca `Uint8Array` que da la vuelta), texturas que tejen malla
   ni la clase de 10 m de WorldCover en rejilla a escala de calle (`scripts/prueba-cobertura-saturados.mjs`, 12-11).
2. **Luz (lux)**: iluminación física coherente (sol según fecha/hora/lugar, exposición, atmósfera); nada «de estudio» falso.
3. **Sombras**: toda pieza 3D y relieve proyecta y recibe sombras coherentes con su luz.
4. **Referentes siempre**: antes de construir, buscar referentes reales (vídeo, foto, documental, transmisión oficial),
   analizarlos fotograma a fotograma (`directives/referencias-video.md`) y aplicar lo aprendido. Sin referente, no se cierra.
5. **Cada input del usuario (vídeo, foto, captura) es material de trabajo, no adorno**: revisarlo a fondo (fotograma a
   fotograma), entender sus variables (luz, cámara, materiales, ritmo, datos), operar con él, y HIPERMEJORAR el proceso:
   lo aprendido se convierte en regla general, herramienta y prueba, y se aplica a TODO lo demás, no solo al caso.
6. **Starship**: en TODO lanzamiento de Starship se ve el regreso del Super Heavy (fase 1): separación, boostback,
   reentrada, aterrizaje y captura en la torre (`directives/starship.md`).

7. **CERO OMISIÓN**: todo error que rebaje calidad es crítico; se atiende y se resuelve con prueba (que fallaba antes y pasa
   después, enganchada en la puerta). Sin lanzadera no hay Starship: torre y mesa en escena desde el encendido hasta la captura.

8. **Resolver, no quejarse (regla dura del usuario, 11-11)**: ante un fallo (recurso caído, PC apagado, prueba roja, máquina
   cargada) se busca en el acto la alternativa y se sigue: render local en SwiftShader si el PC no responde, otra fuente si
   un dato falla, arreglo de raíz si una prueba falla. Al usuario se le informa de lo resuelto, nunca de lo que «no se pudo»
   sin haber agotado alternativas. Prohibido esperar horas a un recurso: a los 15 min sin respuesta, plan B.

9. **Subir siempre a main, con control de calidad (regla del usuario, 11-11)**: toda mejora sube a `main` en cuanto pasa
   su control de calidad: `tsc`, build, sus pruebas propias, el detector de baches y la revisión con Read de sus
   fotogramas con juicio duro. Sin ese control no sube. La puerta completa corre después y lo que falle se arregla en la
   siguiente subida. Nunca dejar mejoras aprobadas horas en ramas `wip/*` sin subir.

10. **Juez absoluto, no relativo (11-11, error del coordinador: aprobó un mar de trama repetida «porque era mejor que el
   liso»)**: cada fotograma se juzga lado a lado contra un referente REAL (foto, satélite, atlas impreso o vídeo), nunca
   solo contra la versión anterior. Pregunta obligatoria: «¿esto pasaría por una imagen real o profesional?». Si no, no
   sube. El detector incluye periodicidad (trama repetida), borrón, rayas y bache; un «ok» del detector no basta.

11. **Evaluador más duro que el autor (regla DURA del usuario, 12-11; error del coordinador: dio por bueno un reel con
   el cohete que crecía de golpe, cortes secos, el regreso del propulsor ilegible y planos negros en el espacio)**: ningún
   vídeo se aprueba mirando fotogramas sueltos. Se revisa ENTERO como lo ve el espectador con
   `node scripts/qa/critico-video.mjs <proyecto.json> --fps=1` (cortes y planos < 1,5 s, cuadros vacíos, saltos de escala
   del sujeto dentro del plano, penacho desmesurado, textos que se pisan o saturan) y después a ojo, plano a plano, contra
   AI Telly / Caspian Report / la transmisión real, con la lista de defectos escrita ANTES de decir «bien». Un «ok» del
   crítico no basta; un hallazgo alto bloquea la subida. Si el usuario ve un defecto que el evaluador no vio, el evaluador
   se amplía con ese caso en la misma tanda.

12. **Cada aprendizaje es ADN del proyecto (regla DURA del usuario, 12-11)**: todo aprendizaje que dé un mejor output
   (un error del usuario, un defecto cazado, un umbral medido, un referente analizado) se aplica en la misma tanda y queda
   como regla dura aquí + herramienta o comprobación en `execution/`/`scripts/` + prueba enganchada en la puerta que
   falle si se olvida. Un aprendizaje solo escrito en el registro no cuenta: si no tiene prueba, no está aprendido.
   Antes de cada tarea se releen estas reglas y el registro, y se aplican todas, no solo las del caso.

## Arquitectura de 3 capas
- **Directivas** (`directives/`): SOPs en Markdown: qué hacer, entradas, herramientas, salidas, casos extremos.
- **Orquestación** (el agente): lee directivas, llama herramientas en orden, maneja errores, actualiza directivas.
- **Ejecución** (`execution/` en Python y `scripts/` en Node): herramientas deterministas, probadas, rápidas.
  Antes de escribir un script, revisa si ya existe. Claves en `.env` (nunca en git). Intermedios en `.tmp/`.
- Ciclo de auto-corrección: corrige → actualiza la herramienta → pruébala → actualiza la directiva → registra el aprendizaje.
  Si algo gasta créditos de pago, consulta antes.

## Aprendizajes del agente (mejora continua)
> En cada ciclo (tarea terminada, error resuelto, patrón descubierto) y en cada cambio de un Markdown de instrucciones,
> añade aquí un aprendizaje NO trivial, más reciente arriba: `- **AAAA-MM-DD — Tema:** qué. **Por qué importa:** cómo aplicarlo.`
> Si supera ~25 entradas, consolida o promuévelas a `docs/APRENDIZAJES.md` (reglas largas de reels/mapas/chat) o a la directiva.

### Registro de aprendizajes
- **2026-11-12 — «Quemado» era saturación, no luces:** el usuario vio el reel «quemado, ultrabrillante, sin distinguir el cohete»; las luces no estaban reventadas (canal > 0,97 en 0,3 %), pero la saturación media era 0,46 de mediana (0,72 en t24) frente a 0,26 en los 551 fotogramas de AI Telly (p75 0,40). **Por qué importa:** todo etalonaje se mide en saturación además de luz y R/B; `execution/critico_video.py` (COLOR) falla con fotogramas > 0,55 o mediana del vídeo > 0,40; la legibilidad del cohete NO se puede medir por píxeles (la máscara mezcla tierra clara y penacho): falta que el motor exporte su caja en pantalla.
- **2026-11-12 — Antes de arreglar, mirar main; y medir cada textura sola:** dos agentes atacaron a la vez las motas cian de Boca Chica (era `Uint8Array` dando la vuelta al pasar de 255, no la paleta de humedal); el segundo rebasó y solo añadió lo que faltaba: la capa de grano de los estilos gráficos aún pintaba tejados opacos de 10 m («Minecraft» junto a Starbase), la textura `aerial_mud_1` (trazos rectos) + su copia girada 90° tejía una malla de tela en toda la marisma y una textura que se repite cada < 48 px en pantalla es una retícula. **Por qué importa:** `git fetch` de main antes de empezar y antes de subir; toda salida de píxeles en `Uint8ClampedArray`; cada textura del grano se prueba SOLA por clase contra malla y los bordes de clase contra rejilla, en 10 estilos × 6 biomas (`scripts/prueba-cobertura-saturados.mjs`).
- **2026-11-12 — El vídeo se juzga entero, no por fotogramas:** el barrido de fotogramas sueltos (cazar) y las láminas aprobaron un reel que el usuario vio malo al instante en su PC: el tamaño del cohete saltaba entre planos, el corte del golfo a la torre era seco, el propulsor volvía como un punto y de 43 a 53 s el cuadro era negro. **Por qué importa:** todo reel pasa por `scripts/qa/critico-video.mjs` (a 1 fps como mínimo; mide planos, vacío, escala y texto con `execution/critico_video.py`) antes de enseñarse, y cada defecto que el usuario encuentre se convierte en una medida nueva del crítico.
- **2026-11-12 — Rótulos que siguen a la escena van después de los títulos:** la etiqueta «ISS · 50 km» se pintaba con el HUD, ANTES de los títulos, sin reservar sitio, y «STEP 5» caía encima (16:9 y 9:16); y el limbo diurno salía salmón porque la bruma rasante de Bruneton enrojece con el Sol alto. **Por qué importa:** todo rótulo pegado a un objeto móvil se coloca al final del fotograma con `sitioEtiquetaMarcador` (`src/reel.ts`: encima/debajo/lados sin pisar reservas), así el título no salta; y el aire de día se corrige con `limboDiurno` (azul con el Sol alto, naranja solo al terminador) y se mide con `execution/medir_limbo.py` (B/R ≥ 1,2).
- **2026-11-12 — Un Uint8Array no recorta, da la vuelta:** las motas cian/azules de las marismas de Boca Chica en atlas eran arena clara ×1,14 que pasaba de 255 y volvía a 0 en el rojo; y los bordes de clase de 10 m salían en escalera a z17–18. **Por qué importa:** toda escritura de color a `Uint8Array` va con `Math.min(255, …)` (o `Uint8ClampedArray`); toda clase/máscara más gruesa que ~2,5 px de pantalla se pinta por fracción en ventana con centro deformado por ruido global (sin escalones ni costuras), y los colores de agua se miden contra la ortofoto (Vieux Port ≈ 19, 32, 33), no a ojo.
- **2026-11-12 — Una carga fallida no se guarda para siempre:** la ISS salió con 0 % de píxeles en la puerta cargada porque `precargarEstaciones` guardaba la promesa de un .glb que falló una vez; sola pasaba. Y ojo: `git stash` es COMPARTIDO entre worktrees (un `stash pop` saca el de otro agente). **Por qué importa:** toda descarga de un recurso pesado (modelos, teselas) reintenta y olvida el fallo; la prueba simula el corte (`page.route` → `abort`) en vez de esperar a que la carga lo provoque; en worktrees, nunca `git stash`.
- **2026-11-12 — Agrandar para leer no agranda el mundo:** el factor de lectura de la pila en vuelo (×60 a 15 km) se colaba en la nube del suelo (tortita crema de ~40 km sobre el golfo), una estela ensanchada a 10 px con alfa entero era un tubo blanco opaco y WorldCover pintaba tejados sobre medio Vieux Port (pantalanes = «construido»). **Por qué importa:** todo mínimo en píxeles conserva la cantidad (alfa × ancho real / ancho pintado), lo del suelo lleva el factor de la plataforma y a escala de ciudad el agua la manda OSM (`recortarMarOsm`); y todas las placas de texto salen de `src/lenguaje-grafico.ts` (una tinta, cifra en el registro del título, cifras sin partir).
- **2026-11-12 — Cámara espacial anclada a lo que filma:** en el reel Necoclí → ISS los planos se medían desde el origen (la ISS) y al aparecer la nave a 50 km la cámara quedaba en medio de la nada (cuadros negros), un paso en línea recta entre planos sacaba la nave del cuadro y la cámara a contraluz dejaba las alas de la ISS grises. Lo que lo arregla es general: todo plano relativo al objeto que sigue, transiciones alrededor de un pivote (slerp + distancia logarítmica, primero alejarse y luego desplazarse), encuadre medido proyectando la caja en pantalla y el Sol a la espalda como en las fotos de la NASA. **Por qué importa:** toda cámara nueva se prueba en node recorriendo el tramo entero (`scripts/prueba-encuadre-orbita.mjs`: objeto en cuadro, sin saltos, bajo los rótulos) antes de renderizar; y un render con «Context Lost» en consola no vale (mapa congelado): una página por variante.
- **2026-11-12 — Capas Three.js con la vista en la proyección:** el Empire State y la Torre Colpatria salían como una columna negra con un cono blanco porque la capa de monumentos metía toda la cámara en `projectionMatrix` con la vista en la identidad: el sombreador ponía el ojo en el pie del monumento y el Fresnel a ras de fachada quemaba. **Por qué importa:** toda capa a medida que use brillo especular, barniz o vidrio debe situar la cámara (`matrixWorld` = traslación al ojo, como `src/ciudad-edificios3d.ts` y ahora `src/hitos3d.ts`); ya lo hacen todas con `situarCamara()` de `src/camara-capa3d.ts` (`modelos3d`, `arboles3d`, `decorado`, `multitud`; prueba `scripts/prueba-camara-capas3d.mjs`: una pieza en sombra salía con un brillo blanco de sol); faltan `capa-ataques.ts` y `ciudad-vida3d.ts` (sus partículas y su `PANTALLA.matriz` leen `projectionMatrix`: cambiar con prueba propia). Y de noche, la luz de ventanas por debajo del píxel se decide celda a celda (grano de foto), nunca como media repartida por el muro (columnas grises).
- **2026-11-12 — Composición en una sola pasada WebGL2 y unidades de textura:** pasar a la GPU una cadena de etapas del lienzo 2D (blur(), getImageData/putImageData) da la MISMA imagen si se respeta su aritmética (8 bits entre etapas, alfa premultiplicado, degradados en el centro del píxel, fuera del cuadro transparente o borde repetido); la primera versión caía en silencio a la ruta clásica porque crear o subir una textura la ataba en la unidad activa y el pase leía y escribía la misma textura (bucle de realimentación); y en SwiftShader a 1920×1080 el sombreador con bucles largos fue ×12 más lento que el lienzo 2D, así que queda opcional (`?compositorGL=1`) hasta medirlo en una GPU real. **Por qué importa:** en WebGL toda creación/subida va en una unidad de trabajo aparte (15) y la prueba exige que el compositor siga activo (`compositorGLActivo`), no solo que la imagen coincida; la calidad final (coma flotante, tablas interpoladas, tramado) se mide aparte del modo exacto (`scripts/prueba-render-rapido.mjs`).
- **2026-11-12 — Nunca un relleno repetido sobre el mar:** el `fill-pattern` ee-mar-oleaje se leía como baldosas «de videojuego de los 90»; el agua va en GPU (`src/agua-viva.ts`: hiperreal con cielo reflejado según la pendiente de cada ola, estilos gráficos en modo carta con isobatas GEBCO y papel no periódico). **Por qué importa:** `execution/detector_bache.py` mide ahora la trama (prominencia de la autocorrelación) en TODO el cuadro y la puerta la calibra con `malo-trama-*`; un mar plano no se arregla con trama sino con datos (batimetría) o luz.
- **2026-11-11 — Renders en máquina saturada:** con carga 12–18 en 4 CPU, una sola ciudad 3D a 640×360 en render.html superó 6 min y no dio ningún fotograma. **Por qué importa:** las láminas y la verificación visual se encolan al PC con GPU (`execution/circuito/pedir.py crear --receta … --commit <sha>`, antes=main y después=rama) y la prueba local de ciudades corre por defecto con 1 ciudad a baja resolución; medir `uptime` antes de lanzar Chromium.
- **2026-11-11 — Suelo cercano sin camuflaje:** el respaldo sin imagen alta usaba ruido de valor o una textura repetida para el bosque y desde un dron se leía como camuflaje. Lo que lo vuelve real es geometría con luz: copas como cúpulas sobre una rejilla girada y deformada, iluminadas con el sol real (`s=azimut,elevación` en la tesela), con sombra proyectada y claros oscuros (`dosel()` en `servidor/cobertura-teselas.mjs`). **Por qué importa:** todo detalle procedimental de superficie se prueba en varios biomas por su respuesta al sol y por no repetirse (`scripts/prueba-pulido-starship.mjs`), no con una foto de un solo sitio.
- **2026-11-11 — Barrido global (12 biomas × 3 estilos × z6–17):** el detector de baches dio «OK» a fotogramas malos (borrón a z17, rayas, polígonos grises, ríos beige); los fallos reales eran de causa general: coordenadas de textura con escala por fila (rayas), relieve apagado a escala de calle (láminas lisas), cobertura sobreescalada y usos OSM opacos (color plano), mancha de Natural Earth tosca a z10, foto sin relevo pasado su resolución. **Por qué importa:** revisar SIEMPRE a ojo además del detector; toda capa se prueba en selva, desierto, polo, océano y ciudad, no solo en Necoclí (`scripts/qa/global.mjs`, `cazar.mjs --global`).
- **2026-11-11 — Escalas de lectura compartidas:** si una pieza se agranda para leerse (cámara de seguimiento), todo lo que la acompaña (torre, mesa, propulsor al volver) usa EL MISMO factor; si no, el cohete despega de un suelo vacío. **Por qué importa:** nunca un `legible()` solo para el vehículo; textos con zonas seguras reservadas (`src/reel.ts`) y prueba de solapamiento.
- **2026-11-11 — Humo sin «bolas»:** una bocanada = disco con textura; por mucho que se iluminen, en grupo se leen como bolas. Lo que da volumen es erosionar cada bocanada con ruido 3D deformado (fBm «hinchado»), girarla por semilla, autosombrearla hacia el sol y rellenar el volumen (no una cáscara); y en suelo, polvo en rachas desiguales, nunca un anillo parejo. **Por qué importa:** todo humo, polvo o estela nuevo usa `particulas()`/`trazaEstela()` de `src/efectos-ataque.ts` (ya traen el ruido) y se revisa en `scripts/particulas-todo/` con lámina antes/después; un cohete que no es Starship usa su despegue y aterrizaje reales (`src/efectos-lanzamiento.ts`).
- **2026-11-11 — Costa a escala de ciudad:** la orilla sale de la distancia con signo al mar de OSM precalculada por tesela con margen 3×3 (`servidor/costa-teselas.mjs`), nunca de GEBCO; la espuma se modula con el «fetch» medio en 16 direcciones (no con el máximo en ventana: espigones y dársenas salían con rompiente por las dos caras) y todo efecto más fino que ~3 px en pantalla se promedia o se apaga (si no, es un trazo o grano). **Por qué importa:** cualquier efecto de borde (costa, ríos, frentes) necesita campo de distancia sin costuras + exposición + umbral en píxeles; prueba `scripts/prueba-costa-viva.mjs`.
- **2026-11-11 — Planitud medible y acabado sin UV:** la sonda de planitud (superficie con acabado, sombra, PBR, colores, triángulos) mostró que las piezas más planas eran las genéricas que no pasaban por el adaptador del arsenal; un sombreador procedimental en metros reales (atributo `apPos`) da paneles, remaches y suciedad a todas sin texturas ni UV y sobrevive a clonado y fusión. **Por qué importa:** medir antes de retocar a ojo (`scripts/prueba-acabado-piezas.mjs`) y enganchar las mejoras en el catálogo, no pieza a pieza; en máquina cargada, probar con página mínima y Vite sin watcher (`watch: null`), nunca con el editor entero.
- **2026-11-11 — Hora dorada sin embarrar el mar:** un viraje global a R/B 1,3 volvía el mar marrón oliva (lámina `docs/img/brutal/cine-dorada.jpg`). **Por qué importa:** todo viraje de color protege el agua (azul ≥ rojo) y se mide sobre el cuadro entero con `scripts/prueba-cine-pelicula.mjs`; los estilos gráficos nunca reciben película.
- **2026-11-11 — Contraste p95−p5 y superficies blancas:** al dar relieve a la nieve, el p95 baja aunque la imagen mejore (glaciar plano y quemado → modelado); una luz dorada de lum 0,9 APAGA lo que ya está a 1 y una sombra de lum 0,17 ACLARA bosques más oscuros. **Por qué importa:** sombras de relieve más oscuras que el suelo más oscuro, bruma en modo pantalla y niveles de cámara (recta, sin curva) en vez de rebajar el relieve para cumplir la métrica.
- **2026-11-10 — Referentes medidos, no a ojo:** AiTelly (hora dorada R/B 1,25–1,6, contraste 0,45–0,7, mediana de plano 4 s) frente a nuestro mapa hiperreal (contraste 0,14, R/B 0,75) mostró que «plano y frío» es medible. **Por qué importa:** todo referente se mide con `execution/medir_estilo_video.py` y sus perfiles (`directives/estilo-cine-realista.md`) son umbrales de prueba para web y Blender.
- **2026-11-10 — Lo que se ve en el PC del usuario manda:** las capturas en Chromium sin GPU dieron «bien», pero su render real salió con mapa plano y manchas. **Por qué importa:** cada entrega visual debe incluir una prueba que detecte zonas planas/manchas y un aviso visible si faltan datos (p. ej. `$EE_DATOS_GRANDES/hiperreal`), nunca un plano silencioso.
- **2026-11-10 — Cuellos de botella:** con 4 CPU, dos puertas o un agente con Chromium junto a la puerta la vuelven 5× más lenta y dan «Target crashed». **Por qué importa:** una sola puerta a la vez, unir ramas en una sola fusión y repetir solas las pruebas caídas antes de culpar al código.
- **2026-11-10 — Pruebas que fallan por carga:** Cadenas, Cosmódromos, Historia ES/EN y rendimiento de ciudades fallaron en la puerta y pasaron solas. **Por qué importa:** medir carga (`uptime`) antes de diagnosticar; los límites de tiempo deben ser holgados.
- **2026-11-10 — Inputs del usuario:** los vídeos de referencia se entregan para operarlos y aprender, no para archivarlos. **Por qué importa:** con cada input: extraer fotogramas, analizar variables, comparar lado a lado con nuestro resultado, convertirlo en reglas+pruebas y aplicarlo a todos los dominios.
<!-- Agrega nuevas entradas arriba de esta línea. -->

## Reglas del proyecto
- **Antes de cualquier cambio de reels, mapas o chat: leer y cumplir `docs/APRENDIZAJES.md`** (errores reales convertidos en reglas generales).

- Cola de trabajo pendiente: `docs/noche/cola.md` (fuente de verdad). Encargos completos en `docs/noche/tareas/`.
- **Modo nocturno / modo D / «trabaja toda la noche»**: seguir `.claude/skills/modo-nocturno/SKILL.md` al pie de la letra
  (despertador horario, reanudación automática tras agotarse créditos o reiniciarse la sesión, puerta de calidad, informe).
- **Modo diurno (A, por defecto)**: máximo 3 agentes en paralelo, en el orden de la cola.
- Antes de cada push a `main`: `node scripts/noche/verificar.mjs` debe decir «TODO BIEN»; después `npm run build` ya
  dejó `dist/` al día y se sube con el resto (dist/ está versionado).
- Nunca `pkill`/`killall`; el puerto 5174 es del servidor principal (`servidor/iniciar.mjs`).
- Regla del usuario: «corrige todo / déjalo al 100 %» = corregir todo lo detectado en la misma tanda, verificar y subir;
  sin preguntas ni justificaciones.
- Regla del usuario (23-10): los pendientes se presentan SIEMPRE en tabla «Tarea · % del uso semanal estimado para hacerla completa y con alta calidad · Valor (en viñetas)», ordenada de menor a mayor %; el usuario decide la prioridad.
- Regla del usuario (23-10): al terminar CADA actividad, informar en tabla: Logramos · Obtuvimos · Resolvimos · Falta. Hoja de ruta en docs/ROADMAP.md (letras A…K).
- Regla del usuario (27-10): todo lo que se haga va con el máximo detalle y texturas posible — atractivo, preciso y 100 % fiel a la realidad (fuentes). Nunca piezas planas o genéricas si se puede mejorar.
- Regla del usuario (27-10): todo debe poder generarse en inglés y en español; todos los textos en ambos idiomas y las pruebas comprueban que no se mezclan.
- Regla DURA del usuario (10-11): si un proceso es cuello de botella (puerta lenta, agente parado, recurso agotado), no esperar: diagnosticarlo y resolverlo en el acto (agentes, unir ramas en una sola puerta, liberar CPU/memoria/disco) y continuar sin pedir permiso.
- **Al añadir o cambiar una pieza 3D del catálogo** (`src/catalogo3d.ts`): `npm run miniaturas-objetos` (rehace solo las
  que faltan o cuya ficha cambió; arranca su propio Vite si no hay uno; `--todas` o claves sueltas si cambió la geometría)
  y subir `public/objetos/miniaturas/`. La puerta (`npm run prueba-miniaturas-objetos`) falla si falta alguna o está vacía.
