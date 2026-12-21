# three-humo-suave · Humo, polvo y vapor que se funden con el suelo y las fachadas (23-12)

**Origen:** plan `docs/plan/three-brutal.md` (tarea 2). Las partículas (`particulas()` en `src/efectos-ataque.ts:515`,
nube del despegue de `src/mision-starship.ts`, polvo de `src/multitud.ts` y de `movimiento-unidades`, humo de
`src/dano-ciudad.ts`) son billboards que cortan el suelo y las fachadas en una recta: no leen la profundidad (las capas
comparten el búfer de MapLibre) y no hay «partículas suaves».

## Qué hacer
1. **Referentes**: `referencias/llamas/despegue-nube-ift5.jpg` y `despegue-columna-ift5.jpg` (contacto de la nube con
   la mesa y el suelo) y 2 vídeos de impacto o de polvo de vehículos de DVIDS (licencia por archivo en `FUENTES.md`),
   analizados fotograma a fotograma: cómo se apoya la base de la nube (sin borde, se ensancha y se aclara).
2. Fundido de cada fragmento de partícula por su distancia a la superficie que tiene detrás, sin leer el búfer de
   profundidad: (a) suelo = cota del terreno (`src/terreno-ciudad.ts`, `elevacion`) en el punto del fragmento; (b) en la
   ciudad, el mapa de alturas de los edificios que ya se construye para el agua (`src/ciudad-vida3d.ts:1711`,
   `mapaAlturas`); (c) mesa y torre de Starship, planos conocidos. Distancia de fundido proporcional al radio de la
   bocanada. Va en el sombreador común de las partículas (un `#define` por variante, nada de ramas de uniforme).
3. Los fotogramas sin partículas tienen que salir idénticos byte a byte.

## Criterio de aceptación (prueba nueva `scripts/prueba-humo-suave.mjs`, en la puerta)
- En la caja del sujeto «vapor/nube» (`fotos.json → sujetos`) del despegue y en un humo de impacto en una fachada, el
  detector de borde recto (`execution/detector_bache.py`) a lo largo del contacto queda en el rango del referente real;
  con `main` (malo conocido) falla.
- Fotogramas sin humo idénticos; coste del banco de llamas ≤ +5 % (`scripts/prueba-coste-exacto.mjs` en el mismo
  navegador).
- `prueba-llama-natural`, `prueba-blancos-filmicos` y el crítico del vídeo (`critico-video.mjs --fps=1` del reel
  Necoclí → ISS, t0–8) sin hallazgos nuevos. Lámina `docs/img/three-humo-suave.jpg` (antes · después · referente).

Coste estimado: 2 % del uso semanal (estimación).
