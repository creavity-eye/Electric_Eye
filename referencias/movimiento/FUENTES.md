# Referentes del desenfoque de movimiento (obturador)

Descargados el 23-12-2026 de la NASA Image and Video Library (los vídeos de la NASA no llevan derechos de autor:
[normas de uso](https://www.nasa.gov/nasa-brand-center/images-and-media/)). Se miden con
`execution/medir_obturacion.py`; la prueba es `scripts/prueba-movimiento.mjs`.

| Archivo | Qué es | Original |
|---|---|---|
| `perfiles-barrido-ksc.png` | 120 fotogramas seguidos (35,0–39,0 s, 30 fps, 1920 × 1080) reducidos a su perfil de columnas (media de las filas 760–1075, PNG de 16 bits = luminancia × 256): barrido horizontal de la cámara sobre la fachada del VAB, quieto → hasta 25 px por fotograma → quieto | [Helicopter Heritage Flight (Huey and H-135)](https://images.nasa.gov/details/KSC-20201027-MH-GEB01_0001-Helicopter_Heritage_Flight-3261542), NASA/KSC, 27-10-2020, `~large.mp4` |
| `barrido-ksc-quieto.jpg`, `barrido-ksc-movido.jpg` | Fotograma 5 (quieto) y 40 (barrido de 24 px por fotograma) del mismo tramo, a 960 px | el mismo |
| `barrido-ksc-borde-1a1.png` | Recorte a tamaño real del borde de la franja gris en el fotograma 40: estela de 12 px | el mismo |
| `rotor-h135-ksc.jpg` | Rotor principal del EC135/H135 (N425NA) a 67,0 s: cada pala sale como un abanico translúcido | el mismo |
| `cola-uh1-ksc.png` | Rotor de cola del UH-1H (N418NA) a 70,6 s, de frente: las franjas de las palas salen como arcos casi completos | el mismo |

Consultados y descartados: el vídeo de DVIDS «Black Hawk Conducts Scheduled Operations» (1028586, Commons) es de cámara
de acción con obturación rapidísima (las palas salen casi nítidas: obturador de ~1/1000 s, estroboscópico); el seguimiento
del Artemis I desde el sitio de prensa (NASA) no tiene barridos de más de 4 px por fotograma; el vídeo del IFT-5 de
Commons dio «429 Too Many Requests» al descargarlo.

## Lo que enseñan (medido, 23-12-2026)

| Medida | Valor | Cómo |
|---|---|---|
| Fracción de obturación de la cámara de la NASA en Kennedy | **0,514 (185°)** | Borde recto barrido: escalón ⊗ caja(L) ⊗ gauss(σ = 1,08 px medida en los fotogramas quietos); L = 0,514 × desplazamiento en 37 fotogramas con 15–25 px por fotograma (L/d 0,44–0,58) |
| Ancho angular de una pala del H135 borrosa | mediana 34,7° (p25–p75 29–48°) | Predicho con s = 0,514 y 395 rpm de ficha (79° por fotograma): 40,6°. El disco se ve muy de canto (elipse 350 × 160 px, perspectiva): es un orden de magnitud |
| Rotor de cola del UH-1H | arcos casi cerrados con huecos | 1654 rpm → 331° por fotograma; con s ≈ 0,5 cada pala barre ~165°: las dos casi cierran el círculo, como se ve |
| Velocidad de punta de pala | 211–248 m/s | EC135 395 rpm × 5,1 m; UH-60 258 rpm × 8,18 m; UH-1H 324 rpm × 7,32 m (cola 1654 rpm × 1,295 m: 224 m/s). Cifras de ficha técnica de cada tipo, ±3 % según el régimen del rotor |

Regla que se saca: el vídeo real se rueda a ~180° (estela = la mitad del desplazamiento de cada fotograma), las palas de un
rotor real dan vueltas a su velocidad de punta (~220 m/s) y a 30 fps eso es un abanico de ~40°, no una pala nítida que
gira despacio. Nuestro obturador (`src/obturador.ts`) usa 180° y `PUNTA_PALA_MS` = 220.
