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

### Cifras y de dónde salen (comprobadas el 31-10-2026 con búsqueda web; las páginas no se pudieron abrir desde esta sesión)
- PWR: Ø interior 173 in y 193 elementos (NRC, manual de formación de plantas Westinghouse de 4 lazos); espesor 216 mm (MHI, «Major Systems», clase 4 lazos; TVA da ≈9,4 in en Watts Bar 2); 13,36 m de largo total (MIT 22.06, Westinghouse 4 lazos); 57 RCCA (NRC, especificaciones técnicas de Watts Bar 2); 17×17, 264 barras, 24 tubos guía, paso 21,5 cm (NRC AP1000 / MIT 22.251 / configuración de Braidwood); 3,66 m de combustible (arXiv 1709.06937). Barrilete: WNN da ≈10 m (Watts Bar 2); el modelo lo deja en 9 m para que quepa en el fondo. Toberas, brida, tapa, internos y reparto de las 57 barras: proporción / esquemático (±15 %).
- RTX 2080 FE: 266,74 × 115,7 mm, dos ranuras, 225 W, 8 GB (ficha geektopia con datos de NVIDIA); TU104 «gut 550 mm²» (PCGH) — el modelo usa 545 mm², cifra de NVIDIA no comprobada en vivo. Sustrato, chips, VRM, conectores (8+6 pines) y disipador: proporción (±15 %).
- Optimus: 173 cm, 28 actuadores estructurales, 2,3 kWh (Tesla AI Day 2022, vía robotics247/Wikipedia); Gen 2 10 kg menos y manos de 11 GDL (Tesla, dic. 2023, vía prensa). Interior esquemático.
