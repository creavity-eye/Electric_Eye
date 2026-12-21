# three-materiales-cc0 · Texturas reales CC0 sin repetición en fachadas, tejados, suelo y metal (24-12)

**Origen:** plan `docs/plan/three-brutal.md` (tarea 5). Regla 1: texturas reales con fuente. Hoy no hay ni un
`sampler2D` en `src/ciudad-edificios3d.ts`, `src/edificios-geometria.ts`, `src/arboles3d.ts`, `src/hitos3d.ts` ni en el
acabado del catálogo (`src/modelos3d.ts`): el muro es color + ruido. Las ventanas procedurales están bien y se quedan.

## Qué hacer
1. **Fuentes solo CC0**: [ambientCG](https://ambientcg.com) y [Poly Haven](https://polyhaven.com/license). Nada de webs de
   «texturas gratis» con licencias propias. 10–14 materiales a 1K (color, normal, rugosidad; AO si la trae): ladrillo,
   revoco/estuco, sillería, hormigón, teja cerámica, pizarra, zinc, grava de azotea, asfalto, losas de acera, hormigón
   de plataforma, acero pintado, óxido. En `public/texturas/cc0/` (WebP o JPEG, ≤ 25 MB en total) con
   `FUENTES.md` (URL, autor, licencia, fecha) y entrada en `public/ATRIBUCIONES.md`; la puerta «Licencias» debe pasar.
2. `src/materiales-reales.ts` (módulo nuevo, para que el conflicto con `three-renderer-unico` sea mínimo): lectura en
   coordenadas del mundo (fachada: u a lo largo del muro y v en altura, como ya hacen las ventanas; piezas: `apPos`
   triplanar) con **hex-tiling** ([Mikkelsen, JCGT 2022](https://jcgt.org/published/0011/03/05/paper.pdf)) para que no
   haya trama, escala física (un ladrillo ≈ 0,24 × 0,07 m) y fundido al tono medio actual cuando el texel mide menos de
   ~1 px (a z15 el color medio no cambia). El color de la textura modula el de la paleta del aspecto de ciudad; no la
   sustituye. Variante por `#define` (sin ramas de uniforme).
3. Calibrar el color medio de cada textura contra el color de la paleta que ya se mide contra la ortofoto (aprendizaje
   «un pueblo es datos»): ninguna ciudad cambia de color, solo gana grano.

## Criterio de aceptación (prueba nueva `scripts/prueba-materiales-cc0.mjs`, en la puerta)
- **Referentes**: 4 fotos oblicuas reales (Commons) de fachadas de ladrillo, revoco y vidrio y de un tejado de teja, a
  la escala de un plano de calle (z17–18, 45–60°), en `referencias/materiales/`.
- Varianza local de la fachada (ventanas de 8 px, fuera de los vanos) 0,8–1,25 × la del referente del mismo tipo;
  trama (`execution/detector_bache.py`, periodicidad) ≤ 0,15; malo conocido: la misma textura sin hex-tiling ≥ 0,3.
- A z15 el color medio por fachada cambia ≤ 2 niveles frente a `main`.
- Coste ≤ ×1,25 en SwiftShader en Florencia z16,5 (`npm run medir-3d`, mismo navegador, A/B).
- `prueba-cobertura-saturados`, `prueba-rendimiento-ciudades`, `prueba-miniaturas-objetos` pasan.
- Lámina `docs/img/three-materiales.jpg` (antes · después · foto real) revisada con Read: «¿pasaría por una foto?».

Coste estimado: 6 % del uso semanal (estimación).
