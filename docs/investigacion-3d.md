# Cómo mejorar los modelos 3D procedurales de Three.js (r186) para que se vean realistas en pequeño sobre un mapa MapLibre (render offline, posible SwiftShader)

## Nota sobre las fuentes (léela primero)
- En esta sesión la red solo dejaba pasar **GitHub**. threejs.org, maplibre.org, Poly Haven, Sketchfab y los demás devolvían 403 o fallaban por DNS.
- **[Leído]**: lo saqué de código fuente que descargué y leí: three.js en el tag `r186` (raw.githubusercontent.com/mrdoob/three.js/r186/...), MapLibre GL JS rama `main` y los README de NASA y de glTF-Transform. Es lo más fiable del informe.
- **[Búsqueda]**: lo saqué del resumen que devuelve el buscador web. **No abrí la página**. Pongo la URL que dio el buscador para que la puedas comprobar.
- **[Propio]**: es criterio técnico mío, sin fuente detrás. Trátalo como hipótesis y valídalo con un render de prueba.

---

## 1. Recomendaciones por prioridad

Para cada una indico **impacto en lo que se ve** y **esfuerzo**.

### P1. Iluminación por entorno con `RoomEnvironment` + `PMREMGenerator`. Impacto ALTO, esfuerzo BAJO
- **Por qué**: un modelo pequeño solo con luz direccional y ambiental queda plano. Con iluminación por entorno (IBL), los metales y la pintura reflejan algo y el volumen se entiende incluso a 40 px.
- **Cómo**:
  ```js
  import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; // sigma = desenfoque en radianes
  pmrem.dispose(); // solo hace falta un generador; se libera al acabar
  ```
  - Firma: `fromScene(scene, sigma=0, near=0.1, far=100, {size=256, position})`.
  - Para controlar la intensidad usa `scene.environmentIntensity` (por ejemplo 0.6–1.0).
  - Los mapas MapLibre suelen tener cielo neutro, así que **`RoomEnvironment` basta y no hace falta descargar nada**.
- **Cuándo usar un HDRI**: si quieres reflejos de cielo y sol creíbles (barcos, Starship), usa un HDRI de 1k de Poly Haven (CC0):
  ```js
  new HDRLoader().load('x_1k.hdr', t => { t.mapping = THREE.EquirectangularReflectionMapping; scene.environment = t; });
  ```
  Es lo mismo que hace `webgl_materials_car.html`. En pequeño la diferencia frente a `RoomEnvironment` es menor **[Propio]**.
- **SwiftShader**: el PMREM se genera una sola vez al iniciar, así que el coste por fotograma es casi nulo.
- **Fuentes [Leído]**:
  - https://raw.githubusercontent.com/mrdoob/three.js/r186/examples/jsm/environments/RoomEnvironment.js
  - https://raw.githubusercontent.com/mrdoob/three.js/r186/src/extras/PMREMGenerator.js
  - https://raw.githubusercontent.com/mrdoob/three.js/r186/examples/webgl_materials_car.html

### P2. Tone mapping y espacio de color dentro del custom layer de MapLibre. Impacto ALTO, esfuerzo BAJO
- **Qué funciona [Leído, `WebGLRenderer.js` r186]**: el tone mapping se aplica **dentro del shader de cada material**, siempre que se cumplan dos condiciones:
  - el material tiene `toneMapped: true`;
  - se renderiza a pantalla (`_currentRenderTarget === null`).
  
  En un custom layer, three dibuja en el framebuffer del mapa con `_currentRenderTarget === null`. Por tanto `renderer.toneMapping` y `renderer.outputColorSpace = SRGBColorSpace` (este último ya es el valor por defecto) **sí funcionan** y **solo afectan a tus objetos, no al mapa base**.
- **Cuál elegir**:
  - `THREE.NeutralToneMapping` con `toneMappingExposure` de 1.0 a 1.2. Mantiene los colores de la paleta (banderas, colores de bando).
  - `ACESFilmicToneMapping` con exposición en torno a 0.85, como en el ejemplo del coche. Da más contraste pero oscurece y desvía el tono en los brillos.
  - `AgXToneMapping` si el fuego y los emisivos se ven amarillos o magenta. Es menos saturado, así que necesitarás subir el contraste.
- **Constantes en r186 [Leído]**: `NoToneMapping=0` … `ACESFilmic=4`, `AgX=6`, `Neutral=7`.
- **Comparativa entre operadores [Búsqueda]**:
  - https://discourse.threejs.org/t/tone-mapping-overview/75204
  - https://discourse.threejs.org/t/is-agx-tonemapping-implemented-correctly/60609
- **Patrón del estado GL compartido**:
  ```js
  render(gl, args) {
    camera.projectionMatrix = new THREE.Matrix4().fromArray(args.defaultProjectionData.mainMatrix).multiply(modelMatrix);
    renderer.resetState();          // ANTES de render: limpia la caché de estado de three
    renderer.render(scene, camera);
    map.triggerRepaint();           // solo si se anima
  }
  // al crear: new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true }); renderer.autoClear = false;
  ```
  - **Qué dice MapLibre [Leído, `custom_style_layer.ts`]**: el layer solo puede suponer el estado de blending y de profundidad. El blend del mapa es `gl.blendFunc(ONE, ONE_MINUS_SRC_ALPHA)`, que espera **alfa premultiplicado**. Three fija su propio blending por material después de `resetState()`, así que normalmente no hay problema. Pero si un objeto transparente se ve con halo o demasiado claro sobre el mapa, prueba `material.premultipliedAlpha = true` **[Propio]**.
  - `renderingMode: '3d'` comparte el depth buffer con el mapa, incluido el terreno.
  - **`resetState()` en r186 [Leído]**: pone `_currentRenderTarget = null`, `state.reset()` y `bindingStates.reset()`. **No toca `toneMapping`**: ese valor vive en el renderer, no en el estado GL.
  - Google recomienda llamar a `resetState()` en un contexto compartido **[Búsqueda]**: https://developers.google.com/maps/documentation/javascript/webgl/webgl-overlay-view
- **Trampa importante [Leído, `WebGLOutput.js` r186]**: no uses la nueva vía `new WebGLRenderer({ outputBufferType: HalfFloatType })` + `renderer.setEffects([...])` dentro del custom layer. La pasada final pinta un quad a pantalla completa con `depthTest: false` y sin blending transparente, así que **taparía el mapa**.

### P3. Materiales PBR bien calibrados (ver tabla de la sección 2). Impacto ALTO, esfuerzo BAJO
- **Regla general**: `metalness` 0 o 1, sin valores intermedios salvo para metal pintado o sucio. La variación va en `roughness`. Lo dice la documentación de Unreal **[Búsqueda]**: https://dev.epicgames.com/documentation/en-us/unreal-engine/physically-based-materials-in-unreal-engine
- **Pintura de coche**: `MeshPhysicalMaterial({ color, metalness: 1.0, roughness: 0.5, clearcoat: 1.0, clearcoatRoughness: 0.03 })`, tal cual en el ejemplo oficial **[Leído]**.
  - Para pintura sólida no metalizada recomiendo `metalness: 0`, `roughness` en torno a 0.4 y el mismo clearcoat **[Propio]**.
- **Cristal (cabinas, ventanillas)**:
  - El ejemplo oficial usa `MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.25, roughness: 0, transmission: 1.0 })` **[Leído]**.
  - **No uses `transmission` en pequeño ni con SwiftShader**: obliga a una pasada extra de render a textura. Usa un vidrio opaco oscuro (`color 0x1a2430`, `metalness 0`, `roughness 0.05`, con un poco de clearcoat), que con el entorno ya da el brillo **[Propio]**.

### P4. AO horneado en vertex colors y desgaste de bordes. Impacto ALTO en pequeño, esfuerzo MEDIO
- **Lo que hay publicado [Búsqueda]**: lo habitual es hornear AO en Blender y exportar a glTF. Con AO horneado sigues necesitando luces o un mapa de entorno.
  - https://discourse.threejs.org/t/how-would-i-begin-to-bake-lighting-ao-into-vertex-color-data/48689
- **Versión procedural barata para geometría propia [Propio]**:
  - Al construir cada pieza, multiplica el color del vértice por un factor de altura: `ao = mix(0.55, 1.0, smoothstep(0, h*0.35, y))` (bajos y uniones más oscuros).
  - Añade un factor por pieza: cascos y uniones al 0.7; superestructuras al 1.0.
  - Pon `geometry.setAttribute('color', …)` y `vertexColors: true` en el material.
  - Con `mergeGeometries` (BufferGeometryUtils r186) junta todo en una sola malla con un solo material: menos draw calls y AO en el mismo pase.
- **Desgaste de bordes [Propio]**:
  - Tras `toCreasedNormals(geometry, Math.PI/3)` (existe en BufferGeometryUtils r186), aclara un 10–15 % los vértices de las aristas vivas.
  - En vista lejana esto da el mismo resultado que un bisel con highlight.
- **Fuente [Leído]**: https://raw.githubusercontent.com/mrdoob/three.js/r186/examples/jsm/utils/BufferGeometryUtils.js

### P5. Biseles con `RoundedBoxGeometry`. Impacto MEDIO-ALTO, esfuerzo BAJO
- **Por qué**: los bordes perfectamente afilados no reciben reflejos especulares. Un bisel pequeño hace que la arista "brille", y eso define la silueta.
- **Cómo**: `new RoundedBoxGeometry(w, h, d, segments=2, radius=0.1)`. Para casetas, chasis, contenedores y edificios usa `radius` entre un 3 y un 8 % del lado menor y `segments` 2.
- **Fuente [Leído]**: https://raw.githubusercontent.com/mrdoob/three.js/r186/examples/jsm/geometries/RoundedBoxGeometry.js

### P6. Texturas en canvas y repetición con instancing. Impacto MEDIO, esfuerzo MEDIO
- **Texturas en canvas [Propio]**: usa un `CanvasTexture` de 256–512 px por familia de objeto. Ejemplos:
  - cubierta de portaaviones con líneas de pista y número;
  - fachada con rejilla de ventanas;
  - paneles de fuselaje.
  
  Aplica `texture.colorSpace = SRGBColorSpace` y `anisotropy = renderer.capabilities.getMaxAnisotropy()`.
  - Para el relieve, no pintes un normal map: usa `bumpMap` con la misma canvas en gris. Es más barato y basta en pequeño.
- **Instancing para ventanas, contenedores, aerogeneradores y vagones [Propio]**: usa `InstancedMesh` con `setMatrixAt` y `setColorAt` para variar el color por instancia. Una ciudad de miles de ventanas queda en un solo draw call, lo que es crítico con SwiftShader.
- **Ventanas iluminadas de noche [Propio]**: `emissiveMap` desde la misma canvas, con un `emissiveIntensity` animable.
- **Calcomanías (decals)**: existe `DecalGeometry(mesh, position, orientation, size)` **[Leído]**. Para un modelo procedural pequeño **es más barato pintar las marcas en la canvas o usar un plano con `polygonOffset`** **[Propio]**.

### P7. Efectos de cohetes, misiles e Iron Dome sin post-proceso. Impacto ALTO para la narrativa, esfuerzo MEDIO
- **Llama o tobera [Propio]**:
  - Dos conos anidados con `MeshBasicMaterial`, `blending: AdditiveBlending`, `depthWrite: false`, `transparent: true` y `toneMapped: false`:
    - núcleo casi blanco `#fff3d0`;
    - envolvente naranja `#ff7a1a` con opacidad 0.5.
  - Escala aleatoria del 5–10 % por fotograma (parpadeo determinista con semilla, porque el render es offline).
  - Un sprite aditivo grande y tenue en la tobera hace de "bloom" falso.
- **Estela de humo como ribbon**:
  - Buffer circular de posiciones recientes y una malla en tira orientada a cámara.
  - Ancho que crece con la edad y alfa que cae con la edad.
  - Blending normal (gris o blanco) para el humo y aditivo para el tramo caliente cercano.
  - La idea de ribbon con aditivo y de texturizar repitiendo por distancia sale de documentación de motores de juego **[Búsqueda]**:
    - https://docs.runicgames.com/wiki/Missile_Particles_and_Ribbons.html
    - https://docs.unity3d.com/2022.1/Documentation/Manual/PartSysTrailsModule.html
  - Alternativa ya hecha: `Line2` + `LineMaterial` de three (líneas con grosor en píxeles) **[Leído, existen en r186]**. Como mide en píxeles, va bien en pequeño.
- **Humo como partículas [Búsqueda]**: sprites que suben, crecen y pierden opacidad. Ojo: three ordena por objeto, no por partícula.
  - https://discourse.threejs.org/t/how-to-make-3d-smoke/34520
  - El "soft particles" (fundido con la profundidad) necesita un depth texture, que no es práctico en el custom layer. Mejor sprites pequeños **[Propio]**.
- **Explosión [Propio]**:
  - Destello: sprite aditivo blanco-amarillo, de 0 a 1.5× y fundido en 6–10 fotogramas.
  - Bola de fuego: esfera con emisivo naranja que se va oscureciendo.
  - Anillo de onda expansiva: `RingGeometry` horizontal con un `ShaderMaterial` cuyo alfa sea `smoothstep` sobre la distancia UV, radio animado y `depthWrite: false`.
  - Unos pocos sprites oscuros de humo residual.
- **Aspecto Iron Dome [Búsqueda + Propio]**:
  - Las fuentes confirman rayas luminosas y explosiones en el aire de noche. **No confirman** la forma exacta de las estelas: https://amp.cbc.ca/lite/story/1.1219839
  - Para un vídeo vale esta convención **[Propio]**:
    - trayectorias curvas, de Bézier cuadrática hacia el punto de intercepción;
    - estela blanca brillante (aditiva) que se desvanece en 2–4 s;
    - destello y lluvia de fragmentos naranjas al interceptar.
- **Bloom real (`UnrealBloomPass`) [Leído + Propio]**:
  - El ejemplo selectivo usa dos `EffectComposer`, capas (`BLOOM_SCENE`), oscurece los materiales que no deben brillar y mezcla al final con `OutputPass`. Eso **no encaja bien en un custom layer**: los composers renderizan a texturas sin el depth del mapa y su pase final sobrescribe el canvas.
  - Si se necesita, la opción viable es:
    1. En `prerender()`, renderizar solo los emisivos a un `WebGLRenderTarget` de baja resolución y aplicarles `UnrealBloomPass`.
    2. En `render()`, dibujar un quad a pantalla completa con `AdditiveBlending`, `depthTest: false` y esa textura.
  - Con SwiftShader el coste es alto. **Recomiendo primero los sprites de halo falsos.**
  - Fuente: https://raw.githubusercontent.com/mrdoob/three.js/r186/examples/webgl_postprocessing_unreal_bloom_selective.html

### P8. Sombras y anclaje al suelo. Impacto MEDIO-ALTO, esfuerzo BAJO
- **Sombra de mancha (blob) [Propio, recomendado a escala mapa]**:
  - Un `PlaneGeometry` bajo cada vehículo con una textura radial negra hecha en canvas, de opacidad 0.35–0.5.
  - `depthWrite: false`, con `polygonOffset` o elevado unos centímetros.
  - Para aviones y misiles en vuelo, la mancha se proyecta en el suelo: se hace más pequeña y difusa con la altura y se desplaza en la dirección del sol. Da muy bien la sensación de altitud.
- **Sombras de contacto**: el ejemplo oficial renderiza la profundidad desde abajo con una ortográfica a un RT de 512² y la difumina con `HorizontalBlurShader`/`VerticalBlurShader` **[Leído]**. Es caro por objeto, así que **solo merece la pena para un "hero" estático** (presa, central, edificio) y horneado una vez.
  - Fuente: https://raw.githubusercontent.com/mrdoob/three.js/r186/examples/webgl_shadow_contact.html
- **Shadow maps [Propio]**:
  - A escala mapa la cámara de sombra tendría que cubrir kilómetros, con resolución pobre y acné.
  - En el custom layer no recibe sombra el terreno del mapa, solo tu propio plano receptor transparente (`ShadowMaterial`).
  - Úsalos solo en primeros planos y con frustum ajustado al objeto.
- **Rendimiento en SwiftShader**: con SwiftShader una escena 3D pesada puede tardar unos 24 s por captura. Con Mesa llvmpipe (`--use-angle=gl`) bajó a unos 6 s **[Búsqueda]**. Cuenta cada pasada extra (sombras, RTs).
  - https://microlink.io/blog/webgl-without-a-gpu

### P9. Legibilidad en pequeño. Impacto ALTO, esfuerzo BAJO
- **Silueta [Búsqueda, genérico, sin fuente específica de mapas]**: el objeto tiene que reconocerse solo por su contorno. Quita detalle interior que no ayude y asegura un contraste fuerte con el fondo, del orden de dos pasos de diafragma.
  - https://binus.ac.id/bandung/dkv/2025/11/04/the-power-of-silhouette-designing-readable-characters-in-motion/
  - **No encontré desgloses de motion design específicos de CaspianReport o de mapas documentales.**
- **Pautas concretas [Propio]**:
  1. **Exagera la escala** entre 3× y 50× según el zoom, con un factor dependiente del zoom: `scale = base * 2^(refZoom - zoom)` acotado. Así el objeto mantiene un tamaño en pantalla de unos 40–120 px.
  2. **Exagera los rasgos que identifican**: isla y cubierta del portaaviones, cañón del tanque (+20–30 % de largo), alas del avión, aletas de rejilla de Starship.
  3. **Luz de contorno (rim light)**: una `DirectionalLight` desde detrás de la cámara y a contraluz, intensidad 0.5–1.0 y color frío. Alternativa con un shader Fresnel en `onBeforeCompile`, que añade `emissive += rimColor * pow(1 - dot(N, V), 3)`. Separa objetos oscuros de un mar oscuro.
  4. **Contraste de valor con el fondo**: sobre mar azul oscuro, gris naval claro. Sobre desierto, verde oliva oscuro. Ajusta el color por escena, no solo por tipo de objeto.
  5. **Contorno fino (outline)** opcional: casco invertido con `side: BackSide` escalado un 2–4 % y negro, o del color del bando. Es muy barato y muy legible.
  6. **Estela o rastro** (de barco o misil): comunica movimiento y rumbo mejor que el propio modelo.
  7. **Antialias**: con render offline, renderiza a 2× y reduce con ffmpeg. Es más barato y más limpio que MSAA en SwiftShader.

### P10. Sustituir piezas procedurales por glTF de calidad. Impacto ALTO, esfuerzo MEDIO
- **Carga**: `GLTFLoader` + `setDRACOLoader()` o `setMeshoptDecoder()` (ambos existen en r186) **[Leído]**.
- **Optimización con glTF-Transform [Leído]**:
  - Todo de una vez: `gltf-transform optimize in.glb out.glb --texture-compress webp`
  - Solo geometría con Draco: `gltf-transform draco in.glb out.glb --method edgebreaker`
  - Geometría y animación con Meshopt: `gltf-transform meshopt in.glb out.glb --level medium`
  - Reducir texturas: `gltf-transform resize in.glb out.glb --width 1024 --height 1024`
  - Fuente: https://raw.githubusercontent.com/donmccurdy/glTF-Transform/main/README.md
- **Objetivo para objetos pequeños en mapa [Propio]**:
  - menos de 20–50 k triángulos y texturas de 512–1024 px;
  - **menos de 1–3 MB por GLB** tras la compresión;
  - simplifica con `gltf-transform simplify` antes de comprimir. Los escaneos del Smithsonian suelen pesar decenas de MB y hay que simplificarlos mucho.
- **Recomendación de uso [Propio]**: meshopt para cargar rápido, porque el decodificador es ligero. Prioriza glTF para aviones, barcos y satélites concretos (F-35, Nimitz, Starship), donde la identidad visual importa. Mantén lo procedural para piezas genéricas (camiones, edificios, aerogeneradores).

---

## 2. Presets de materiales

Formato: `MeshStandardMaterial` / `MeshPhysicalMaterial`. Los colores están en sRGB; three los convierte con `color.set()` en r152 y posteriores.

| Material | color | metalness | roughness | extras | Fuente |
|---|---|---|---|---|---|
| Pintura de coche metalizada | color del coche | 1.0 | 0.5 | clearcoat 1.0, clearcoatRoughness 0.03 | **[Leído]** ejemplo del coche |
| Pintura de coche sólida | color del coche | 0.0 | 0.35–0.45 | clearcoat 0.8–1.0, clearcoatRoughness 0.05 | [Propio] |
| Gris naval (casco y superestructura) | `#7d858c` (Haze Gray aprox.); casco bajo flotación `#7a2e24` | 0.0 (es pintura) | 0.55–0.7 | vertex AO; cubierta `#4a4f54` con roughness 0.8 | [Propio] (los tonos exactos son aproximados) |
| Acero desnudo | `#8a8d90` | 1.0 | 0.35–0.5 | — | [Propio] |
| Aluminio (fuselaje sin pintar, satélite) | `#e9ebec` | 1.0 | 0.25–0.4 | — | color de Unreal (0.913, 0.921, 0.925) **[Búsqueda]**; roughness [Propio] |
| Acero inoxidable (Starship) | `#c9ccd0` | 1.0 | 0.2–0.3 | anisotropy 0.3–0.5 opcional | [Propio] |
| Pintura militar mate (tanque, oliva o arena) | `#4b5320` / `#c2b280` | 0.0 | 0.8–0.9 | desgaste de bordes en vertex colors | [Propio] |
| Hormigón (presa, central, búnker) | `#a3a19b` (≈0.51 de intensidad) | 0.0 | 0.85–0.95 | bumpMap de canvas con ruido | intensidad de Unreal **[Búsqueda]**; roughness [Propio] |
| Caucho (neumáticos, orugas) | `#1c1c1c` | 0.0 | 0.5–0.6 (gastado 0.8) | — | Roblox **[Búsqueda]**: https://create.roblox.com/docs/en-us/art/modeling/material-reference |
| Vidrio (versión cara) | `#ffffff` | 0.25 | 0.0 | transmission 1.0 | **[Leído]** ejemplo del coche; **no recomendado** con SwiftShader |
| Vidrio (versión barata) | `#1a2430` | 0.0 | 0.05 | clearcoat 0.5 | [Propio] |
| Panel solar | `#1b2a4a` | 0.2 | 0.25 | canvas con rejilla de células; clearcoat 0.6 | [Propio] |
| Fibra de vidrio blanca (palas de aerogenerador) | `#f2f2f0` | 0.0 | 0.4 | — | [Propio] |
| Lámina dorada MLI (satélite) | `#c8a040` | 1.0 | 0.35 | bumpMap con arrugas de canvas | [Propio] |
| Llama, tobera, destello | `#ffd9a0` / `#ff7a1a` | — | — | `MeshBasicMaterial`, AdditiveBlending, `toneMapped: false`, `depthWrite: false` | [Propio] |

---

## 3. Mejores fuentes de assets 3D gratuitos

| Fuente | Qué ofrece | Licencia y matices |
|---|---|---|
| **NASA 3D Resources** (GitHub `nasa/NASA-3D-Resources`, science.nasa.gov/3d-resources, nasa3d.arc.nasa.gov) | Satélites, cohetes, naves, ISS. Algunos modelos en GLB | El README dice "free and without copyright" **[Leído]**, pero remite a las *NASA Images and Media Usage Guidelines*. Hay limitaciones de marca y de endorsement: **no uses el logo de la NASA ni des a entender que respalda el vídeo** (lo menciona la búsqueda; la guía exacta no la leí). |
| **Smithsonian 3D** (3d.si.edu) | Escaneos de aviones históricos, cápsulas y artefactos. glTF/OBJ | Lo marcado como **CC0** es de uso libre **[Búsqueda]**. **No todo el catálogo es CC0**: filtra por CC0. Son modelos muy pesados que hay que simplificar. |
| **Poly Haven** (polyhaven.com) | **HDRIs**, texturas PBR y algunos modelos (glTF) | **CC0**, uso comercial sin atribución. No puedes reclamar la autoría ni relicenciar **[Búsqueda]**: https://docs.polyhaven.com/en/faq. Ideal para HDRIs de 1k. |
| **Kenney** (kenney.nl) | Car Kit (más de 40 coches y camiones), City Kits (Suburban, Commercial, Industrial, Roads), etc. glTF | **CC0**, atribución opcional **[Búsqueda]**: https://kenney-assets.itch.io/car-kit. Estilo low-poly de juguete: hay que cambiar los materiales para que se vean realistas. |
| **Quaternius** (quaternius.com) | Packs low-poly: naves, barcos, vehículos, Ultimate Space Kit | En general **CC0** **[Búsqueda]**. **Caveat**: el Ultimate Space Kit aparece como CC-BY en Sketchfab y como CC0 en la descripción. Comprueba en quaternius.com. |
| **Sketchfab** (modelos descargables) | La mayor variedad: buques de guerra concretos, cazas, tanques, Iron Dome, Starship | Cada modelo tiene su licencia: CC0, CC-BY (atribución obligatoria), **CC-BY-NC** (prohibida para un canal monetizado de YouTube), CC-BY-ND (sin modificar), CC-BY-SA, o Standard (sin atribución) **[Búsqueda]**: https://help.sketchfab.com/en/articles/16152215-crediting-users-for-3d-model-downloads. Prevalece la licencia con la que lo descargaste. **Evita NC y ND**. Guarda una captura de la licencia. |
| **Khronos glTF-Sample-Assets** (GitHub) | Modelos de prueba, no de temática militar | Licencia por modelo. Útil solo para validar el pipeline [Propio]. |

**Avisos legales [Propio]**:
- Los modelos de armas o vehículos de marcas (Tesla, Boeing, Lockheed) pueden tener temas de marca o diseño protegido aunque el archivo sea CC.
- En contexto informativo o documental el riesgo suele ser bajo, pero **no lo he verificado jurídicamente**.
- Mantén un `CREDITS.md` con URL, autor y licencia de cada asset CC-BY y añade los créditos en la descripción del vídeo.

---

## 4. Plan de implantación sugerido (orden)
1. P2 + P1: tone mapping Neutral, `outputColorSpace` y `RoomEnvironment` con PMREM. Unos 30 minutos y es la mayor ganancia.
2. P3: presets de material centralizados en una función `mat(tipo, color)`.
3. P9: escala por zoom, rim light, contorno opcional y blob shadows (P8).
4. P5 + P4: biseles, AO en vertex colors y desgaste de bordes en los generadores procedurales.
5. P7: efectos de cohete, misil, explosión e Iron Dome con aditivos, `Line2` o ribbons y halos falsos.
6. P6: canvas textures e instancing para ciudades, puertos y trenes.
7. P10: los glTF "hero" de NASA, Smithsonian y Sketchfab CC0 o CC-BY, optimizados con gltf-transform.
8. Antes de entregar, valida en SwiftShader:
   - mide los ms por fotograma;
   - comprueba el renderer con `WEBGL_debug_renderer_info`;
   - si es lento, prueba llvmpipe.

## 5. Lo que queda sin certeza
- Los valores exactos de physicallybased.info: no pude abrir la web.
- Las reglas exactas de las NASA Media Usage Guidelines.
- Si todos los modelos de Quaternius son CC0.
- Cómo se ven de verdad las estelas de Iron Dome.
- Si `premultipliedAlpha` hace falta en tu caso concreto.
- El rendimiento real de un bloom en `prerender` con SwiftShader.
- Las recomendaciones marcadas [Propio] son criterio técnico, no tienen fuente: valídalas con renders de prueba.
