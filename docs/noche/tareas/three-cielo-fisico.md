# three-cielo-fisico · El cielo de Bruneton ilumina y se refleja en todas las piezas 3D (23-12)

**Origen:** plan `docs/plan/three-brutal.md` (tarea 1). Hoy el reflejo de las piezas del catálogo es un estudio
(`RoomEnvironment` en `src/modelos3d.ts:797`), el de los hitos una cúpula con degradado (`src/entorno-cielo.ts`) y los
colores del sol y del cielo de las piezas son constantes (`luzPiezas` en `src/luz-piezas3d.ts`). La atmósfera física de
Bruneton ya está en el repo con tablas precalculadas (`src/espacio/atmosfera.ts`, `@takram/three-atmosphere` 0.19.1,
MIT), pero solo la usa el globo. Regla 2 (luz física, nada «de estudio») y regla 1 de `directives/estilo-cine-realista.md`.

## Qué hacer (general, para todo sitio, fecha y hora)
1. **Referentes antes de construir** (regla 4): 3 fotos reales con licencia libre (Wikimedia Commons) de muro cortina y
   acero al sol a mediodía y en hora dorada, con fecha/hora/lugar conocidos o deducibles; mide con
   `execution/medir_estilo_video.py --imagenes` el R/B de luces y sombras y el color del cielo reflejado. Guárdalas en
   `referencias/cielo/` con `FUENTES.md`. Añade el aire medido de AI Telly (`referencias/videos/us-space-force/ficha.md`).
2. Un módulo `src/cielo-fisico.ts` que, con las tablas de Bruneton y el sol del fotograma (`sol-ciudad.ts`,
   `solEnLugar`, `solMapa`), pinte una cúpula de radiancia del cielo (cielo + horizonte + disco del sol + suelo con el
   albedo medio de la tesela) y la filtre con PMREM. Uno por renderer y por cambio de sol > 1° (como `entorno-cielo.ts`),
   sin `if` de uniforme caros (SwiftShader). Sustituye `RoomEnvironment` y la cúpula de degradado en piezas, hitos y
   edificios (vidrio de las fachadas: su reflejo de cielo también). El estudio queda solo para miniaturas y estilos de
   infografía (`estudio`, regla 15).
3. La luz directa y la de relleno de `luzPiezas` salen de la misma atmósfera: color del sol por transmitancia a esa
   elevación e irradiancia del cielo; de noche, luna o nada (sin «estudio»). La película del mapa no cambia.
4. Determinismo: tablas fijas, ninguna dependencia del reloj; el mismo fotograma dos veces da la misma imagen.

## Criterio de aceptación (prueba nueva `scripts/prueba-cielo-fisico.mjs`, en la puerta)
- Entorno: cenit con B/R ≥ 1,25 con el sol a 40°; horizonte hacia el sol con R/B ≥ 1,1 con el sol ≤ 10°; continuidad
  (al mover el sol 1° el color medio del entorno cambia < 2 niveles).
- En una escena de prueba (edificio de vidrio y acero + tanque, Florencia o Nueva York): en hora dorada cara al sol
  R/B ≥ 1,3 y cara en sombra R/B ≤ 0,9 (regla 2 de la directiva) y dentro de ±0,1 de lo medido en las fotos reales;
  a mediodía, sombras frías y luces neutras como en las fotos.
- Malo conocido: con `RoomEnvironment` (main) la prueba falla.
- Siguen pasando `prueba-camara-capas3d`, `prueba-perfil-luz`, `prueba-cine-pelicula`, `prueba-miniaturas-objetos`.
- Lámina `docs/img/three-cielo.jpg` (antes · después · foto real) revisada con Read.

Coste estimado: 3 % del uso semanal (estimación). Sin puerta completa (la pasa el coordinador en la fusión del día).
