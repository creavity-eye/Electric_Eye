# Electric Eye y Caspian Report

Electric Eye nace para hacer mapas en el registro visual de los documentales de geopolítica, con
[CaspianReport](https://www.youtube.com/@CaspianReport) como referencia principal. El estilo **Atlas** se construyó
midiendo fotogramas de un vídeo suyo (*Why America keeps losing wars*) con herramientas de ingeniería inversa: paleta,
relieve, batimetría, rótulos, óptica y piezas. La ficha completa, con cada valor marcado como medido, observado o
inferido, está en [`referencias/caspian-report-ficha.md`](../referencias/caspian-report-ficha.md).

> Electric Eye no está afiliado a CaspianReport. No sabemos con qué programa hace sus mapas: lo compatible con lo
> visto es After Effects con un plugin de mapas o Blender, pero no se puede comprobar desde los fotogramas. Aquí se
> reproduce el **lenguaje visual**, no su herramienta.

## Qué se tomó de la referencia y cómo lo hace Electric Eye

| En la referencia | En Electric Eye | Estado |
|---|---|---|
| Atlas "antiguo": tierra crema `#F2DFCF`, relieve grabado solo en montaña | Paleta medida y relieve fijo pre-calculado (sin "hervor" al acercar) | ✅ |
| Mar en terrazas por profundidad, costa sin trazo | Batimetría de Natural Earth en 8 escalones (0–6000 m), costas sin línea | ✅ |
| Protagonista naranja `#CB8C5B`, aliado verde `#5C844E`, bloque rojo `#C74227` | Colores por bando (`adversario`, `aliado`, `bloque`) | ✅ |
| País que "sobresale" con borde oscuro | Resaltado con canto oscuro y sombra | ✅ |
| Barrido de control territorial | Elemento `territorio` (frente que avanza) | ✅ |
| Rótulos con serifa, espaciados, tumbados sobre el mapa | Cinzel en perspectiva; solo los países de la historia | ✅ |
| Cámara inclinada 45–60°, deriva lenta y continua | Trayectoria continua (Hermite monótona) y planos de documental | ✅ |
| Desenfoque de profundidad arriba, viñeta, etalonaje cálido | Óptica en el render final | ✅ |
| Fichas hexagonales de pie con sombra | Fichas 3D de verdad, con canto y cara impresa | ✅ (en 3D) |
| Soldados de pie sobre bases hexagonales formando un frente | Peanas 3D | ✅ (en 3D) |
| Barcos y aviones blancos con sombra y banderita | Modelos 3D con luz, sombra y color del bando | ✅ (en 3D) |
| Anillos de objetivo que laten, círculos de radar | Zonas `objetivo` y `radar` | ✅ |
| Archivo en marco de televisor antiguo | `recorte` (CRT, papel o limpio) | ✅ (fotos; vídeo pendiente) |
| Gráficos de barras marrones | `grafico` | ✅ |

## Lo que añade Electric Eye por encima de la referencia

- **Se dirige hablando**: escribes la pieza en el chat y Claude la monta, la revisa con vistas previas y la exporta.
- **Control de calidad automático** de cada vídeo (saltos, parpadeos) con corrección guiada.
- **Tráfico marítimo** con decenas de barcos 3D circulando por corredores (estrechos, rutas comerciales).
- **Foco**: oscurece todo menos los países de la historia.
- **Tramas** para zonas en disputa o con presencia de guerrilla (una o dos tintas).
- **Drones y misiles en 3D** que vuelan por su ruta con sombra en el suelo.
- **Reel 9:16 y horizontal 16:9** con zona segura y cámara adaptada.

## Otros referentes que se están incorporando

| Referente | Qué aporta | En Electric Eye |
|---|---|---|
| Johnny Harris / Vox | Mapas con textura de papel, foco en una región, zooms largos | Foco, planos `acercar` / `alejar`, recortes en papel |
| shipmap.org (Kiln + UCL EI) | Tráfico marítimo animado sobre batimetría | Elemento `trafico` |
| Mapas de control de ISW | Control, disputa y zonas de operación con tramas | `territorio` y `zona` con `trama` |
| Cartografía de documental (GEOlayers) | Planos de cámara con límites de velocidad, deriva continua | `planos_de_camara` |

Lo que falta para acercarse más está en la [hoja de ruta](HOJA-DE-RUTA.md).
