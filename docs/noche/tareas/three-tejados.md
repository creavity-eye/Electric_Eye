# three-tejados · Tejados con la forma del dato (reserva 25-12)

**Reserva**: entra el 25-12 si una tarea de la tanda 3 cae o termina pronto; si no, la siguiente sesión. Plan
`docs/plan/three-brutal.md` (tarea 10).

**Origen:** los edificios se leen de OpenMapTiles (`render_height`, `render_min_height`, `colour`, `hide_3d`), que **no**
trae `roof:shape`. Los tejados salen de reglas por región (`src/edificios-geometria.ts`: faldones por desplazamiento,
caja orientada, mansarda de París): la silueta del casco antiguo no es la real.

## Qué hacer
1. Dato: `roof:shape`, `roof:height`, `roof:direction`/`roof:orientation` de OSM
   ([Simple 3D Buildings](https://wiki.openstreetmap.org/wiki/Simple_3D_Buildings),
   [`roof:shape`](https://wiki.openstreetmap.org/wiki/Key:roof:shape)) o de [Overture buildings](https://docs.overturemaps.org/guides/buildings)
   (ODbL, `roof_shape`, `roof_height`, `roof_direction`), servido por el servidor como teselas propias por zona (caché
   en `datos-grandes`, como las demás), con atribución ODbL.
2. Geometría por forma (flat, gabled, hipped, half-hipped, pyramidal, mansard, dome, onion, skillion, gambrel, round)
   unida a los faldones actuales; sin dato, la regla de hoy.

## Criterio de aceptación (prueba nueva `scripts/prueba-tejados.mjs`, en la puerta)
- Florencia y París: % de edificios con `roof:shape` en el dato que salen con esa forma ≥ 95 %; altura de cumbrera =
  `roof:height` ± 0,5 m.
- **Referente**: 2 fotos aéreas oblicuas reales (Commons) del mismo barrio: la silueta de tejados coincide (lámina
  `docs/img/three-tejados.jpg` antes · después · foto).
- `prueba-rendimiento-ciudades` sin regresión de triángulos > 15 %; licencias en la puerta.

Coste estimado: 6 % del uso semanal (estimación).
