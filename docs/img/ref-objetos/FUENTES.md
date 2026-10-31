# Fotos de referencia para modelar objetos (Objetos / catálogo 3D)

Licencias comprobadas el 31-10-2026 en la página viva de cada archivo en Wikimedia Commons (plantilla de licencia de la página y API `extmetadata`).
Las copias aquí son miniaturas oficiales de Commons (el original completo dio 429 por límite de peticiones), salvo el SVG.

| Archivo local | Objeto | Commons | Licencia | Autor | Resolución local (original) |
|---|---|---|---|---|---|
| `reactor-tapa-vasija-nrc.jpg` | Tapa de la vasija de un reactor de agua a presión (PWR) con los manguitos de las barras de control | https://commons.wikimedia.org/wiki/File:Reactor_Vessel_head.jpg | Dominio público (obra del gobierno de EE. UU.) | U.S. NRC | 1280×1031 (1759×1417) |
| `candu-esquema.svg` | Esquema de un reactor CANDU (relevancia Cameco) | https://commons.wikimedia.org/wiki/File:CANDU_Reactor_Schematic.svg | CC BY-SA 2.5 | Inductiveload | vectorial (800×650 nominal) |
| `gpu-nvidia-tu104-die.jpg` | Die de GPU NVIDIA TU104 (GeForce RTX 2080, 12 nm) | https://commons.wikimedia.org/wiki/File:Nvidia@12nm@Turing@TU104@GeForce_RTX_2080@S_TAIWAN_1841A1_PKYN44.000_TU104-400-A1_DSC06278-DSC06349_-_ZS-retouched_(50914791771).jpg | CC0 | Fritzchens Fritz | 3840×2583 (5947×4000) |
| `tesla-optimus-jurvetson.jpg` | Robot humanoide Tesla Optimus | https://commons.wikimedia.org/wiki/File:Latest_Tesla_Optimus_Humanoid_Robot.jpg | CC BY 2.0 | Steve Jurvetson (Flickr) | 1920×2795 (2457×3577) |

## Otros candidatos (no descargados)
- PWR: `File:Pwr.jpg` (dominio público, U.S. AEC; solo 320×1181), `File:Wwer-1000-scheme.png` (CC BY-SA 3.0, Panther).
- GPU/chip: `File:2026-02-12 NVIDIA Quadro 400 HOF6313 RAW-Export.png` (CC BY-SA 4.0, PantheraLeo1359531, 4117×4117), `File:AMD3101E.jpg` (CC BY-SA 4.0, Mister rf).
- Optimus: `File:Optimus HK.jpg` (CC0, X120412, 3024×4032), `File:Tesla Bot 2023.jpg` (CC BY-SA 4.0, Premeditated).

## Sin verificar
- Que la licencia declarada por el subidor sea correcta en origen (p. ej. la foto de Jurvetson viene de Flickr; no se comprobó la revisión de Flickr ni el autor real de los candidatos CC0).
- Que la foto de la NRC sea efectivamente obra federal (así lo declara la página de Commons).
- Atribución obligatoria al usar: CC BY 2.0 (Jurvetson) y CC BY-SA 2.5 (Inductiveload; además compartir igual).

## Uso en el catálogo (src/objetos-tecnicos.ts)
| Pieza | Foto | Atribución en el pie de figura |
|---|---|---|
| `vasija-pwr` — vasija de un PWR Westinghouse de 4 lazos (vista en corte) | `reactor-tapa-vasija-nrc.jpg` | «U.S. NRC, dominio público» |
| `gpu-rtx-2080` — GeForce RTX 2080 (TU104) | `gpu-nvidia-tu104-die.jpg` | «Fritzchens Fritz, CC0» |
| `optimus-gen2` — Tesla Optimus Gen 2 (esquemático) | `tesla-optimus-jurvetson.jpg` | «Latest Tesla Optimus Humanoid Robot», Steve Jurvetson, CC BY 2.0 (https://creativecommons.org/licenses/by/2.0/) |

El esquema CANDU (CC BY-SA 2.5) no se usa en ninguna pieza todavía.

### Cifras y de dónde salen (leídas en la página original con curl el 31-10-2026)
- PWR: MIT OCW 22.06 (2010), lec06a, «Typical 4-loop reactor vessel parameters» y tabla del núcleo: 13,36 m de largo total, Ø interior 4,39 m, caras de tobera a 3,33 m (entrada) y 3,12 m (salida), 193 elementos 17×17 de 264 barras, paso 215 mm, 24 tubos guía, barrilete Ø 3,76/3,87 m, 3,66 m activos, 53 RCCA (+8 de longitud parcial). MHI «Major Systems»: espesor 216 mm (4 lazos). Wikipedia «Nuclear fuel»: elementos de ≈4 m. Las páginas de la NRC devuelven «Access Denied» a curl y no se usan.
- RTX 2080 FE: geektopia.es (datos de NVIDIA): 266,74 × 115,7 mm, 2 ranuras, TU104 de 545 mm², 8 GB GDDR6 / 256 bits, 225 W, 1×6 + 1×8 pines. Wikipedia «GeForce 20 series»: TU104 545 mm².
- Optimus: Wikipedia «Optimus (robot)»: 173 cm, manos de 11 GDL en la Gen 2. Robotics 24/7 (AI Day 2022): 28 actuadores. Masa y capacidad de batería no se dan: ninguna página consultada las confirma para la Gen 2.
- Proporción (±10–15 %) o esquemático: brida, tapa, Ø de toberas, internos, altura del barrilete y reparto de barras del PWR; PCB, sustrato, chips, VRM y disipador de la GPU; cuerpo e interior de Optimus.
