# Cables submarinos · Submarine cables (TeleGeography)

Capa temática del Editor (grupo «Cables submarinos», colección de **Capas de datos** de la barra izquierda) con el mapa
de cables submarinos de hoy de **TeleGeography** (Submarine Cable Map).

## Licencia — uso NO comercial

- Datos: **© TeleGeography — submarinecablemap.com**, licencia **CC BY-NC-SA 3.0**
  (https://creativecommons.org/licenses/by-nc-sa/3.0/). Pedidos expresamente por el usuario el 08-11-2026: es la tercera
  excepción a la regla «solo fuentes de uso libre» (lista blanca en `scripts/noche/verificar.mjs`, paso «Licencias»).
- **Atribución**: al añadir la capa, «© TeleGeography — submarinecablemap.com (CC BY-NC-SA 3.0)» entra sola en la línea de
  fuente del proyecto, que se ve en el mapa del editor y en el vídeo (ES y EN). No la quites mientras la capa esté puesta.
- **No comercial**: un vídeo con esta capa no puede monetizarse, usarse en publicidad ni en encargos pagados sin licencia
  comercial de TeleGeography. El panel, el inspector y la herramienta MCP lo avisan.
- **CompartirIgual**: los datos adaptados (`public/datos/cables-submarinos/`) siguen bajo CC BY-NC-SA 3.0; ver su
  `README.md` y `LICENSE`.

## Datos

| Archivo | Qué hay |
|---|---|
| `public/datos/cables-submarinos/cables.geojson` | 712 trazados (694 sistemas): `nombre`, `color` (de TeleGeography), `anio` (entrada en servicio, 1989–2030; 10 sin año), `planificado`, `km`, `propietarios`, `proveedores`, `paises` (ISO-3), `regiones`, `colorProp` (tono por primer propietario), `amarre` (etiquetas de filtro) |
| `public/datos/cables-submarinos/amarres.geojson` | 1899 puntos de amarre con al menos un cable: `nombre` (ciudad, nombre propio), `pais`, `cables`, `anio` (primer cable) |

Se regeneran con `node scripts/cables-submarinos/preparar.mjs <carpeta geojson> <caché de fichas>` (geometría del
24-05-2026 vía github.com/bilawalsidhu/gods-eye-view; fichas de `submarinecablemap.com/api/v3/cable/<id>.json`, 08-11-2026).
Coordenadas a 3 decimales (≈ 100 m).

**Límites**: solo cables en servicio o planificados (los retirados no están: para la historia 1850–2026 usa la colección
«Internet y cables»). Trazados esquemáticos de TeleGeography, no la ruta exacta por el fondo. 6 sistemas sin ficha
(sin año ni propietarios).

## Funciones

- **Color**: `estilo.colorPor` = `cable` (el de TeleGeography, por defecto), `anio` (rampa azul → turquesa → ámbar → coral;
  gris lo planificado; con leyenda por tramos) o `propietario`. Un color elegido a mano pinta todos igual.
- **Año**: `filtro.hasta` = solo lo que estaba en servicio ese año (líneas y amarres).
- **Región / país**: `filtro.amarres` = países ISO-3 o regiones (`europa`, `america-norte`, `caribe`, `america-sur`,
  `africa`, `oriente-medio`, `asia`, `oceania`; también por su nombre en español o inglés).
- **Resaltar**: `estilo.resaltar` = nombres de cable; el resto se apaga al 18 % y el elegido se dibuja más grueso y encima,
  con su nombre y año en la leyenda.
- **Puntos de amarre**: blanco roto, tamaño por nº de cables (las 600 mayores por defecto).
- **Inspector**: «Color por», «En servicio hasta», «Amarre: países (ISO-3) o regiones», «Resaltar cables»; ES/EN.
- **MCP**: `cables_submarinos({buscar?, anio?, amarres?, colorPor?, resaltar?, puntos?, quitar?})` (servidor/cables-submarinos.mjs);
  también `anadir_capas_de_datos({coleccion: 'cables-submarinos'})` y `anadir_capa` con los mismos filtros.
- **Chat**: «añade los cables submarinos» / «show submarine cables» (atajo sin API).

Prueba: `node scripts/prueba-cables-submarinos.mjs [puerto]` (en la puerta `scripts/noche/verificar.mjs`).
