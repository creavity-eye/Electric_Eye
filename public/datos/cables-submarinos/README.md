# Cables submarinos · Submarine cables

**© TeleGeography — submarinecablemap.com**

| Archivo / File | Contenido / Contents |
|---|---|
| `cables.geojson` | 712 trazados de cable (694 sistemas): nombre, color de TeleGeography, año de entrada en servicio (`anio`), planificado, longitud (km), propietarios, proveedores, países (ISO-3) y regiones de amarre |
| `amarres.geojson` | 1899 puntos de amarre (landing points) con al menos un cable: ciudad, país ISO-3, nº de cables, año del primer cable |

## Licencia · Licence

Estos datos **NO** están bajo la licencia del resto de Electric Eye.
These data are **NOT** covered by the rest of Electric Eye's licence.

- **CC BY-NC-SA 3.0** — Creative Commons Reconocimiento-NoComercial-CompartirIgual 3.0 /
  Attribution-NonCommercial-ShareAlike 3.0 (https://creativecommons.org/licenses/by-nc-sa/3.0/).
- **Atribución obligatoria / Attribution required:** «© TeleGeography — submarinecablemap.com» (el editor la pone en el
  mapa y en la línea de fuente del vídeo / the editor shows it on the map and in the video's source line).
- **⚠ USO NO COMERCIAL / NON-COMMERCIAL USE ONLY.** Un vídeo o pieza con esta capa no puede usarse con fines comerciales
  (monetización, publicidad, encargos pagados) sin una licencia comercial de TeleGeography. Para uso comercial, quita la
  capa o licencia los datos a TeleGeography. / A video made with this layer may not be used commercially (monetisation,
  advertising, paid work) without a commercial licence from TeleGeography. For commercial use, remove the layer or license
  the data from TeleGeography.
- **CompartirIgual / ShareAlike:** las copias o adaptaciones de estos datos siguen bajo CC BY-NC-SA 3.0.
- Uso aprobado expresamente por el usuario el 08-11-2026 (excepción a la regla «solo fuentes de uso libre»).

## Origen · Source

- `https://www.submarinecablemap.com/api/v3/cable/cable-geo.json` y `…/landing-point/landing-point-geo.json`
  (copia del 24-05-2026 en https://github.com/bilawalsidhu/gods-eye-view, `src/data/local_data/telegeography_submarine_cables/`).
- Ficha de cada cable (año, propietarios, longitud, amarres): `https://www.submarinecablemap.com/api/v3/cable/<id>.json`, descargada el 08-11-2026.
- Cambios / Changes: coordenadas redondeadas a 3 decimales (≈ 100 m), países a ISO-3, regiones añadidas, color por
  propietario calculado del nombre del primer propietario. Script: `scripts/cables-submarinos/preparar.mjs`.
- Solo cables en servicio o planificados según TeleGeography (los retirados no figuran). Trazados esquemáticos de
  TeleGeography, no la ruta exacta por el fondo. 10 cables sin año de servicio en su ficha.
