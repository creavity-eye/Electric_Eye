# Capa histórica: mapas de cualquier época como capa del editor (27-10-2026)

Petición del usuario: «añadir capas de mapas históricos para trabajar: un terreno puntual en una época puntual, como opción
dentro del editor; que cada mapa tenga proyección y se pueda navegar; mapas de cualquier época de la humanidad en los
vídeos; que complemente lo ya hecho, no lo rompa». Ampliación: «misma calidad visual que los mapas actuales; cada época tal
cual y precisa (Paleolítico, 1750, 1800, 1945)». Referencia: el render «Fronteras de 1815» (Historia → Épocas).

## 1. Auditoría de lo que había en main (a397ed2d)

Reproducida con el motor real (`render.html`, `eeFoto`) por `scripts/epocas/auditar-capa-historica.mjs`; capturas en
`.tmp/capa-historica/auditoria/` (no versionadas) y leídas una a una.

| Pregunta | Resultado en main | Prueba |
|---|---|---|
| ¿Funciona con el globo (`opciones.globo`)? | **Sí.** Rellenos, fronteras, rayado y nombres colocados sobre la parte visible del globo (1815 a z 2,2: 12 nombres; 1945 inclinado 45°: 15). A vista de mundo (z 0,8) solo cabe «IMPERIO RUSO»: el tamaño mínimo (8,5 px) deja fuera el resto, correcto pero pobre. | `globo-1815`, `globo-mundo-1815`, `globo-inclinado-1945` |
| ¿Y con Mercator (plano)? | **Sí** (10 nombres en 1815 a z 3,3). | `plano-1815` |
| ¿Se navega (zoom, giro, inclinación) sin romper rellenos, rayado o nombres? | **Sí.** Los nombres se recolocan en cada cambio de cámara (`nombresPoliticos` usa centro, zoom, rumbo e inclinación en su clave); la inclinación no deforma rellenos. | `plano-inclinado-1815` (rumbo 25°, 50°) |
| ¿Funciona en reel 9:16? | **A medias.** Mapa y nombres bien, pero **sin leyenda «Fronteras de 1815»**: en reel la leyenda va a la leyenda única (`leyendaReel`) y la del mapa político no le pasaba sus filas. | `reel-plano-1815`, `reel-globo-1945` |
| ¿Se puede cambiar de año a mitad de vídeo? | **Los datos sí, la interfaz no.** Varios elementos `epoca` con `desde`/`fundido` ya se funden (1914 → 1920 → 1945), pero: (a) no había forma visible de crearlos (solo chat/MCP `epoca`); (b) la leyenda del mapa político leía `p.epoca` y decía «Fronteras de 1914» todo el vídeo, o no salía si la pieza no tenía año base. | lectura de `pintarEpocas` y `epocasEn` |
| ¿Se combina con frentes, fichas, rutas, ciudades 3D? | **Sí.** Países resaltados, rutas y fichas van en sus capas, encima de la época; el frente con datos usa la fuente `mm-epoca-extra`. Ciudad 3D: la época apaga las ciudades de hoy (por diseño) pero no los edificios 3D, que son de escala de calle (z ≥ 13), donde la época no aporta. | caso `combinada-1945` |
| ¿Cualquier año? | Instantánea más cercana (1750 → 1783) **sin decirlo** en el desplegable «Época» (solo en un año «propio» que viniera de fuera). | `src/main.ts`, `etiquetaEpoca` |
| ¿Épocas sin estados (Paleolítico)? | **No había nada.** Lo más antiguo era 3000 a. C. | — |

## 2. Qué se ha hecho

**Panel «Capa histórica»** (columna izquierda del editor, bajo «Estilo»; `src/capa-historica.ts`, `pintarPanelCapa`):

- «Mostrar la capa histórica» (activa / quita).
- **Época por nombre**: Paleolítico (Último Máximo Glacial), Neolítico, Edad del Bronce, Antigüedad clásica, Imperio romano,
  Edad Media, Era de los descubrimientos, 1750, 1800, Congreso de Viena, Primera Guerra Mundial, Entreguerras, fin de la
  Segunda Guerra Mundial, Guerra Fría, Hoy. Cada opción dice qué instantánea usa («1750 → 1783»).
- **Año libre** (cualquier año, −5000…2026): se usa la instantánea más cercana y el panel lo dice: «Se muestra 1783, la
  instantánea más cercana a 1750 (la fuente no tiene fronteras de 1750)». La pieza guarda **1783**, no 1750: el vídeo nunca
  presenta una frontera de otro año como si fuera la pedida (la leyenda dice «Fronteras de 1783»).
- **Estilo**: político en color (el de «Fronteras de 1815»), solo fronteras, o superpuesta sobre el mapa actual con
  **opacidad** (los estados translúcidos y las fronteras de hoy tenues debajo, para comparar).
- **Mostrar nombres** y **mostrar ocupados (rayado)**; sin ocupados, la leyenda quita también su fila.
- **Cambiar de año aquí**: en el segundo del cabezal, el tramo que manda acaba y empieza el nuevo año con fundido de 1 s
  (vídeos de evolución 1914 → 1920 → 1945). El panel lista los tramos («0 s: 1914 → 4.0 s: 1920 → 8.0 s: 1945»). Si el
  cabezal está en un tramo, cambiar el año cambia ese tramo («en este plano»).
- Bilingüe: el panel se pinta en el idioma de la interfaz (evento `ee-idioma`); en el vídeo, el idioma del proyecto
  (nombres `nombre_en` de las épocas, leyenda y créditos en inglés).

**Mapa** (gancho `aplicarCapaHistorica`, llamado en `src/capas.ts` justo después de `aplicarEpocas`): superpuesta,
nombres y ocupados se aplican sobre lo que pinta `aplicarEpocas` sin reescribirlo; lo que toca lo devuelve al quitar la capa.
Igual en globo y plano, editor y render, 16:9 y 9:16 (es la misma tubería que el resto del mapa).

**Leyenda**: «Fronteras de <año>» sigue al año que manda en cada segundo (antes, al de la pieza) y en reel entra en la
leyenda única. Cambio en `src/epocas.ts` (`pintarEpocas`, bloque «Mapa político de la época»).

**Chat y MCP**: herramienta `capa_historica` (`servidor/mcp.mjs`): `anio` (año o nombre de época), `estilo`, `opacidad`,
`nombres`, `ocupados`, `cambios: [{anio, desde, fundido}]` y `quitar`. «Pon el mapa de 1815» → `{anio: 1815}`; «haz un vídeo
de Europa de 1914 a 1945» → `{anio: 1914, cambios: [{anio: 1920, desde: 4}, {anio: 1945, desde: 8}]}` y cámara sobre Europa.
La respuesta incluye `avisos` («No hay fronteras de 1750: se muestra 1783…», con su versión en inglés en
`servidor/mensajes-en.mjs`). El chat (`servidor/chat.mjs`) la conoce y debe decir siempre qué instantánea se ve.

## 3. Datos añadidos

| Año | Qué | Fuente | Licencia |
|---|---|---|---|
| 1878 | Congreso de Berlín (Balcanes tras la guerra ruso-turca) | historical-basemaps `world_1878` | GPL-3.0 |
| 1930 | Entreguerras | historical-basemaps `world_1930` | GPL-3.0 |
| 5000 y 4000 a. C. | Culturas neolíticas (no estados: van como `cultura`, sin nombre en el mapa político) | historical-basemaps `world_bc5000`, `world_bc4000` | GPL-3.0 |
| Paleolítico (≈ 20 000 años) | Tierra emergida con el mar a −120 m (Beringia, Doggerland, Sondalandia, Sahul) | NOAA ETOPO 2022 60″ bedrock, doi:10.25921/fd45-gt74 | Dominio público |
| Paleolítico | Mantos de hielo a los 20 ka (Laurentino-Cordillerano, Euroasiático, Antártico, Patagónico) | Gowan et al. 2021, PaleoMIST 1.0, *Nature Communications* 12:1199; datos PANGAEA doi:10.1594/PANGAEA.905800 (`margins/<región>/20000.gmt`) | CC BY 4.0 |

Se generan con `python3 scripts/preparar-historico.py --antiguos <historical-basemaps/geojson> -5000 -4000 1878 1930` y
`python3 scripts/epocas/preparar-paleolitico.py <ETOPO_2022_v1_60s_N90W180_bed.tif> <ice_reconstruction/margins>` (que llama
a `scripts/epocas/rejilla-paleo.mjs`: rellenos en celdas de 5°, sin ellas earcut pintaba un triángulo sobre la India).

**Nivel del mar**: −120 m es el valor redondo y conservador (Clark et al. 2009, *Science* 325:710); Lambeck et al. 2014
(*PNAS* 111:15296) da −125/−134 m entre 21 y 20 ka. No se corrige el rebote isostático: la costa en plataformas llanas es
aproximada (±10–30 km), y bajo los mantos de hielo manda el hielo. El Caspio se excluye (es un lago: no bajó con el mar)
y al sur de 60° S no se mide tierra emergida (el lecho antártico está hundido por el hielo).

**No se pinta** (sin fuente libre fiable comprobada): yacimientos y rutas de migración. Candidatas para una tarea futura:
ROAD (ROCEEH Out of Africa Database; licencia por confirmar) y Pleiades (CC BY 3.0, pero solo Antigüedad). No se inventa.

## 4. Huecos de datos conocidos

- **Años sin instantánea**: 1750 (hay 1715 y 1783), 1850–1877, 1940–1944 (guerra: 1938 y 1945), 1970–1993. Fuentes libres
  posibles: **CShapes 2.0** (ETH, fronteras con fecha exacta desde 1886; licencia de los datos sin confirmar, ver
  `docs/epocas/FUENTES.md`) y **Natural Earth** + cambios con fecha (ya usado para 2000–2026). historical-basemaps
  (commit `da7a4b7`, 15-09-2026) no tiene 1750: ningún año entre 1715 y 1783.
- **Regiones vacías o de «cultura»**: antes de 1500, gran parte de América, África subsahariana, Siberia y Oceanía son
  áreas culturales o están vacías en la fuente (no estados). Se pintan en tono apagado y sin nombre en el mapa político.
- **Prehistoria anterior a 5000 a. C.**: historical-basemaps trae 123 000, 10 000 y 8000 a. C. con áreas de homínidos y
  culturas (no estados ni costa del momento); no se usan: el Paleolítico de la capa es geográfico (costa y hielo), que es
  lo que se puede mostrar con precisión.
- **Nombres**: los de 1878/1930 que no estaban en la tabla salen como en Natural Earth o en inglés (p. ej. culturas
  neolíticas en inglés). Ampliar `NOMBRES_ANTIGUOS` en `scripts/epocas_antiguas.py`.

## 5. Verificación

`node scripts/prueba-capa-historica.mjs [puerto] [hoja.jpg] [--completo] [--video]` (necesita `npm run build`). Falla si en
globo no hay rellenos de color, si el cambio de año por plano no ocurre (1914 → 1920 → 1945, por el año que manda y por
nombres que distinguen cada año), si los nombres se pisan, se salen o se cortan, si 1750 no dice que se muestra 1783, si el
Paleolítico no pinta tierra emergida y hielo, o si el panel no sale en inglés. Sin el panel (build de main) falla al abrir.
En la puerta (`scripts/noche/verificar.mjs`, puerto `PUERTO_BASE + 12`) va en su versión corta; `--completo --video` hace
la hoja `docs/img/capa-historica.jpg` y el vídeo `.tmp/capa-historica/capa-historica-1914-1945.mp4`.
