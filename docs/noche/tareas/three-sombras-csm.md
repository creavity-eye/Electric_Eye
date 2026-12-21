# three-sombras-csm · Cascadas de sombra para los planos oblicuos de ciudad (25-12)

**Requiere** `three-renderer-unico` en `main` (sol y mapa de sombras comunes). Plan `docs/plan/three-brutal.md` (tarea 7).

**Origen:** el mapa de sombras de los edificios es uno de 4096 encajado al suelo visible
(`src/ciudad-edificios3d.ts:1311–1330`). En planos a 45–75° de inclinación (reels de ciudad, plataforma de Starship) el
suelo visible mide kilómetros y el texel cerca de la cámara es grande: borde de sombra blando y escalonado en primer
plano (a medir: ancho del borde en píxeles antes del cambio).

## Qué hacer
1. Medir primero: texel de la sombra en metros y su huella en píxeles en primer plano y al fondo, en 3 planos reales
   (Florencia z16,5 a 60°, despegue de Starship, combate urbano de `scripts/combate-ciudad`).
2. 3 cascadas con reparto práctico (λ ≈ 0,5) solo cuando la inclinación pasa de 35° (en planta, el mapa único de hoy),
   cada una encajada a su rejilla de texeles (que no tiemble), fundido entre cascadas y radio PCF por cascada. Usar el
   addon [`CSM`](https://threejs.org/docs/pages/CSM.html) de three r186 solo si convive con la fachada propia
   (`onBeforeCompile`); si no, cascadas propias en el fragmento común de sombra del renderer único.
3. Coste: 3 pasadas de sombra; con `#define` por variante, sin ramas de uniforme.

## Criterio de aceptación (prueba nueva `scripts/prueba-sombras-oblicuo.mjs`, en la puerta)
- **Referente físico**: el sol mide 0,53°, la penumbra real mide ≈ distancia al obstáculo × 0,0093; más 2 fotos
  oblicuas reales de calle con sol (Commons) para el aspecto del borde.
- Ancho del borde de sombra (10–90 %) en primer plano ≤ max(2 px, penumbra física proyectada) y menor que en `main`
  (malo conocido).
- Temblor del borde entre fotogramas seguidos con la cámara en marcha lenta ≤ 0,25 px; sin costura visible entre
  cascadas (salto de luz ≤ 2 niveles a lo largo de la frontera).
- Coste ≤ +35 % por fotograma en SwiftShader en Florencia z16,5; idéntico en dos pasadas; `prueba-render-tramos` igual.
- Lámina `docs/img/three-csm.jpg` (antes · después · foto real).

Coste estimado: 4 % del uso semanal (estimación).
