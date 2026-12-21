# three-ao-piezas · Oclusión ambiental horneada por vértice en el catálogo (24-12)

**Origen:** plan `docs/plan/three-brutal.md` (tarea 6). Las piezas del catálogo (`src/catalogo3d.ts`, constructores
procedurales) tienen acabado PBR y sombra de contacto, pero ninguna oclusión propia: pasos de rueda, bajos del chasis,
juntas de torreta, celosía de la torre de lanzamiento y cubiertas de buques se ven igual de iluminados que el techo.
No hay AO en pantalla en el mapa (las capas comparten el búfer de MapLibre), así que la vía es hornearla.

## Qué hacer
1. `src/ao-vertices.ts` (módulo nuevo): al construir una pieza (plantilla, antes de clonar), por vértice, visibilidad del
   hemisferio con K direcciones fijas (Hammersley, sin azar: determinista) contra la propia pieza con un BVH
   ([three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh); confirma su licencia MIT en el repo antes de añadirlo
   a `package.json`) o, si no compensa, con mapas de profundidad desde K direcciones en la GPU. Atributo `aAO` que
   multiplica SOLO la luz indirecta (cielo/IBL y relleno), no el sol directo.
2. Caché por clave de pieza + hash de su ficha (igual que las miniaturas); las copias comparten el atributo. Presupuesto:
   mediana ≤ 30 ms y máximo ≤ 200 ms por pieza (si no, menos rayos o vértices de una malla simplificada). Piezas con
   pivotes animados (rotores, torretas): AO de cada parte por separado.
3. Regenerar las miniaturas (`npm run miniaturas-objetos -- --todas`) con UN Chromium; si se estima > 2 h, lo hace el
   coordinador por la noche.

## Criterio de aceptación (prueba nueva `scripts/prueba-ao-piezas.mjs`, en la puerta)
- **Referentes**: fotos reales (DVIDS/Commons, licencia en `referencias/ao/FUENTES.md`) de 3 piezas del catálogo
  (un carro, un camión lanzador, la torre de Starbase): razón de luz bajos/techo y paso de rueda/flanco a la sombra.
- En esas piezas, la misma razón medida en la miniatura y en el plano de detalle dentro de ±25 % del referente; factor
  de AO medio en cavidades ≤ 0,6 y en techos ≥ 0,9; malo conocido: sin AO (main) fuera de rango.
- Dos construcciones dan el mismo `aAO` (determinismo); tiempo de construcción dentro del presupuesto en las 688 piezas.
- `prueba-acabado-piezas`, `prueba-miniaturas-objetos` y `prueba-camara-capas3d` pasan. Lámina
  `docs/img/three-ao-piezas.jpg` (antes · después · foto real).

Coste estimado: 4 % del uso semanal (estimación), más la regeneración de miniaturas.
