# Batimetría: revisión de los 61 escalones quitados (commit d5cf34d)

`scripts/preparar-oceano.mjs --escalones` quitó 61 vértices de `public/data/terrazas.geojson`; solo se había revisado el del
Misisipi. Aquí están los 61, agrupados en 40 zonas (vecinos a < 4°), con antes/después.

**Capturas**: `docs/img/cierre-batimetria-1.jpg` … `-7.jpg` (Z1–Z40 por orden de longitud, 6 zonas por hoja; izquierda el
original, derecha el resultado FINAL tras afinar; círculo rojo = vértice candidato). Render propio con matplotlib de los mismos
GeoJSON (terrazas + países 50m), no del motor WebGL de la app: muestra la geometría, no el sombreado del talud.

## Veredicto
- La mayoría (Z3–Z18, Z21–Z29, Z31–Z36) son peldaños de costura: tramos rectos pegados a la rejilla de 5° (lat 10,008; 0,026;
  -15,04; -50,03; -55,02; -60,70; -69,96…) o puntas de 1 vértice. Quitarlos es correcto.
- **Mal quitados (restaurados):**
  - Antimeridiano (Z37 179,61° 61,95° N; Z38 179,92° 51,44° N; Z39; Z40): el tramo era el cierre del anillo junto a ±180°. En Z38
    quitarlo tiraba una diagonal de ~0,8° a través del talud de las Aleutianas. Regla nueva: ningún extremo con |lon| ≥ 179,5°.
  - Montes submarinos pequeños (Z2 -174° 49,25° N; Z19 -28° 58,39° N) y Z20, Z30: el anillo perdía > 10 % de su área (Z2 y Z19
    quedaban en media luna). Regla nueva: si el anillo cambia de área > 10 %, se deja.
- Resultado: 51 vértices quitados (antes 61). El del Misisipi (Z16) sigue quitado.

## Los 61 (lon, lat, prof m, estado final)
| lon | lat | prof | estado |
|---|---|---|---|
| -179.391 | 84.328 | 2000 | quitado |
| -174.087 | 49.258 | 5000 | **restaurado** |
| -173.472 | 49.248 | 5000 | **restaurado** |
| -169.152 | 10.008 | 5000 | quitado |
| -168.912 | 10.008 | 5000 | quitado |
| -165.378 | 27.77 | 5000 | quitado |
| -165.271 | 19.877 | 5000 | quitado |
| -164.544 | -60.648 | 4000 | quitado |
| -164.04 | -69.96 | 4000 | quitado |
| -163.728 | -69.96 | 4000 | quitado |
| -144.871 | -15.039 | 2000 | quitado |
| -144.508 | -14.231 | 2000 | quitado |
| -144.448 | -15.038 | 2000 | quitado |
| -140.088 | -38.225 | 5000 | quitado |
| -140.084 | -38.019 | 5000 | quitado |
| -131.981 | -21.938 | 3000 | quitado |
| -131.736 | -69.912 | 4000 | quitado |
| -131.28 | -69.912 | 4000 | quitado |
| -118.512 | 80.064 | 2000 | quitado |
| -114.931 | -45.434 | 3000 | quitado |
| -114.72 | -45.432 | 3000 | quitado |
| -112.861 | 0.026 | 4000 | quitado |
| -112.216 | 0.027 | 4000 | quitado |
| -110.627 | 20.271 | 3000 | quitado |
| -89.947 | 28.541 | 200 | quitado |
| -89.943 | 28.275 | 200 | quitado |
| -76.02 | 24.783 | 1000 | quitado |
| -62.922 | 34.907 | 5000 | quitado |
| -62.649 | 34.902 | 5000 | quitado |
| -28.006 | 58.393 | 2000 | **restaurado** |
| -27.535 | 58.397 | 2000 | **restaurado** |
| -24.403 | -30.085 | 5000 | **restaurado** |
| -14.925 | 75.494 | 200 | quitado |
| -14.869 | -50.032 | 4000 | quitado |
| -14.553 | -50.038 | 4000 | quitado |
| -13.761 | 75.505 | 200 | quitado |
| -13.32 | -9.984 | 2000 | quitado |
| -13.32 | -9.768 | 2000 | quitado |
| -9.497 | 78.641 | 200 | quitado |
| 0.02 | -15.524 | 5000 | quitado |
| 0.024 | -15.312 | 5000 | quitado |
| 8.16 | -60.698 | 5000 | quitado |
| 8.448 | -60.696 | 5000 | quitado |
| 54.564 | 79.033 | 200 | quitado |
| 64.537 | 74.715 | 200 | quitado |
| 104.308 | -55.025 | 4000 | quitado |
| 104.688 | -55.018 | 4000 | quitado |
| 120.318 | 12.974 | 2000 | **restaurado** |
| 127.271 | -53.136 | 4000 | quitado |
| 127.512 | -53.136 | 4000 | quitado |
| 134.466 | -1.341 | 200 | quitado |
| 149.374 | -49.917 | 4000 | quitado |
| 149.821 | -49.915 | 4000 | quitado |
| 155.057 | 78.97 | 200 | quitado |
| 159.108 | 79.001 | 200 | quitado |
| 178.873 | 74.959 | 200 | quitado |
| 179.321 | 74.956 | 200 | quitado |
| 179.612 | 61.953 | 200 | **restaurado** |
| 179.921 | 51.438 | 1000 | **restaurado** |
| 179.954 | -29.795 | 1000 | **restaurado** |
| 179.96 | -18.744 | 1000 | **restaurado** |
