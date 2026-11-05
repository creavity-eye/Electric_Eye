# Infraestructura espacial (fase 2 del espacio)

Pedido (04-11-2026): infraestructura aeroespacial de Rusia, Japón, Corea, China y EE. UU.; los puestos desde donde salen
los cohetes de todas las naciones, para monitorearlos; sus cohetes a 2026; la infraestructura de la URSS y de EE. UU. en
la Guerra Fría; todo simulable en el editor y separable en Objetos.

## Dónde está

| Qué | Dónde |
|---|---|
| Datos (fuente única) | `public/datos/espacio/infraestructura.json`, generado por `scripts/espacio/generar-infra.mjs` desde `scripts/espacio/ll2-instantanea.json` (Launch Library 2) y `servidor/espacio-infra-datos.mjs` (tablas revisadas a mano). Silueta del mapa: `public/datos/espacio/mundo.json` (Natural Earth 1:50m). |
| Actualizar | `node scripts/espacio/generar-infra.mjs --actualizar` (12 consultas a LL2; su límite gratuito es 15 por hora). |
| Editor | Pestaña **Cosmódromos / Spaceports** (`src/espacio-infra/panel.ts`): época Actual / Guerra Fría, buscar, nación, estado o tipo, mapa por estado, indicadores (monitor), detalle con cada plataforma, **Simular lanzamiento** (cohete a elegir) y **Ver en el mapa**; tabla de cohetes con **Ver en Objetos**. |
| Proyectos | `servidor/espacio-infra-proyecto.mjs` (el mismo para el panel y el MCP): `proyectoLanzamiento`, `proyectoPuerto`, `proyectoSitioGuerraFria`. |
| Lanzamiento con otro cohete | `src/mision-starship.ts` (`vehiculo`, `nombreVehiculo`, `altoMesa`): la misión de Starship existente con el modelo del cohete partido en etapa inferior y superior; separación en frío, sin captura. Elemento: `{tipo: 'lanzamiento', vehiculo: 'falcon-9', origen}` o `ataque` con `modo: 'lanzamiento'`. |
| Piezas 3D | `src/espacio-infra/cohetes3d.ts` → catálogo, grupo «Espacio: cohetes y plataformas» (`cohete-<clave>`, `plataforma-lanzamiento`, `torre-servicio`): aparecen en Objetos (tema Espacio) y en el selector de piezas del editor. |
| Chat y MCP | `infraestructura_espacial`, `ver_infraestructura`, `simular_lanzamiento_desde` (`servidor/espacio-infra.mjs`); guía en `servidor/chat.mjs`. |
| Prueba | `scripts/prueba-espacio-infra.mjs` (datos, coordenadas y fuentes, ES/EN, escala ±2 %) y `scripts/prueba-espacio-infra-panel.mjs` (panel con clic real, 16:9 y 9:16, ES/EN), en `scripts/noche/verificar.mjs`. |

## Qué entra

- **35 puertos y 83 plataformas** de 18 naciones o bloques: EE. UU. (Cabo Cañaveral, Kennedy, Vandenberg, Starbase,
  Wallops, Corn Ranch, Kodiak, lanzamiento desde avión), China (Jiuquan, Taiyuan, Xichang, Wenchang, Haiyang en el mar),
  Rusia (Baikonur, Plesetsk, Vostochni), Japón (Tanegashima, Uchinoura, Kii), Corea del Sur (Naro, plataforma marina de la
  ADD), Corea del Norte (Sohae, Tonghae), Europa (Kourou), India (Sriharikota, Kulasekarapattinam), Irán (Semnán,
  Shahrud), Israel (Palmajim), Nueva Zelanda (Rocket Lab, Mahia), Australia (Bowen), Noruega (Andøya), Suecia (Esrange),
  Reino Unido (SaxaVord), Brasil (Alcântara) y Omán (Etlaq).
- Por plataforma: nombre ES/EN, coordenada de LL2 (si dos plataformas comparten coordenada se marca «precisión de
  complejo»), estado, lanzamientos 2025 y 2026, último y próximo, cohetes. Estados: activa en 2026, activa en 2025,
  con lanzamientos programados, en construcción, sin lanzamientos en 2025–2026, inactiva. Lo que no tiene fecha oficial
  lleva **sin confirmar** (Sohae, Semnán, Shahrud, SLC-37 y SLC-14, LC-3 de Neutron…).
- **85 cohetes** (en servicio, en desarrollo, retirados) con alto, diámetro, fabricante, primer vuelo, lanzamientos
  2025–2026 y fuentes.
- **33 sitios de la Guerra Fría** (12 de la URSS, 21 de EE. UU.): plataformas históricas (sitio 1/5 de Gagarin, sitio 110
  del N1 y el Burán, LC-5, LC-14, LC-19, LC-34, LC-39A/B, SLC-6), cosmódromos y polígonos (Plesetsk, Kapustin Yar,
  White Sands, Wallops, Sary Shagán, Kwajalein, Johnston), campos de silos (Dombarovski, Uzhur, Kartaly, Tatíshchevo;
  Malmstrom, Minot, F. E. Warren, Grand Forks, Whiteman, Ellsworth), silos museo (Delta-09, Titan 571-7), radares y mando
  (Duga, Safeguard, Cheyenne Mountain), con años y lo que pasó allí. Coordenadas de Wikidata (CC0) o LL2; en los campos de
  silos, la de la base o la ciudad («precisión: zona»), no la de cada silo.

## Modelos 3D: cuáles y por qué

Regla: solo hay pieza si el alto y el diámetro tienen fuente y dos fuentes coinciden (±2 %) o los publica el fabricante.
El constructor escala los tramos para que el alto sea exactamente el de la fuente y usa su diámetro; la prueba lo mide en
3D (±2 %). La silueta (proporción entre tramos, carenado, aceleradores) es aproximada y así se dice.

**Con pieza (25):** Falcon 9, Falcon Heavy, Vulcan Centaur, New Glenn, SLS Block 1, Electron, Firefly Alpha, Larga
Marcha 5, Larga Marcha 8, Zhuque-2E, Zhuque-3, Soyuz-2, Protón-M, Nuri, Ariane 6, Vega-C, Spectrum, PSLV, LVM3, Eris,
N1, Mercury-Redstone y Saturno V; Starship y Minuteman III reutilizan sus piezas (Starship Block 2 de 123,1 m frente a
los 124,4 m del V3 según LL2: −1,0 %).

**Sin pieza (60), con su motivo en el panel:** una sola fuente para el alto (la mayoría de los Larga Marcha, H3, Angará,
GSLV, SSLV, Kinetica…), medidas sin comprobar (Ceres, Simorgh, Chollima-1, R-7, Vostok, Titan II…), fuentes que no
coinciden (Gravity-1: Wikidata da 2,94 m; Tsiklón-2: 39,7 o 35,5 m), en desarrollo (Neutron, Terran R, Larga Marcha 10,
Epsilon S…), el alto depende de la configuración (Atlas V) o la forma no es de cohete (transbordador espacial).

Plataforma de lanzamiento y torre de servicio: genéricas e **ilustrativas** (estimadas ±25 %), no de un puerto concreto.

## Simular un lanzamiento

Desde cada plataforma (panel o `simular_lanzamiento_desde`): el cohete de la plataforma si tiene pieza; si no, el primero
con pieza de su nación (y se avisa: «X sin modelo verificado»), o el que se elija. Rumbo típico con fuente donde la hay
(Starbase 97°, Vandenberg y Kodiak 180°, Cabo, Kennedy y Kourou 90°); en el resto, el este ilustrativo. El perfil de la
misión es el de Starship (tiempos, altitudes): la fuente del vídeo lo dice («perfil de misión simulado»).

## Años de la Guerra Fría: verificación (05-11-2026)

Cada sitio lleva `verificacion` {estado, url, nota} (panel: bajo el detalle, con enlace). Consultas reales: Wikidata SPARQL
(P571, P729, P580) y Launch Library 2 (primer/último lanzamiento por plataforma). Resultado de los 33: **9 confirmados**,
**4 corregidos** (Baikonur 200: 1977 → 1980; LC-19: 1959 → 1958; Sary Shagán: 1956 → 1958; LC-5: 1956 → 1955),
**5 parciales** (inicio confirmado, final sin verificar: Duga, LC-14, LC-34, Titan 571-7, Safeguard) y **15 sin verificar**
(campos de silos de ambos bloques, Baikonur 110, White Sands —Wikidata da 1948—, Minuteman NHS, Kwajalein, Johnston).
