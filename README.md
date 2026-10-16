<div align="center">

# ⚡ Electric Eye

**Mapas animados de geopolítica, dirigidos hablando.**
Escribes lo que quieres contar; Claude monta el mapa en 3D, lo revisa y exporta el vídeo.

[![Compilar](https://github.com/TimothyArcher90/Electric_Eye/actions/workflows/compilar.yml/badge.svg)](https://github.com/TimothyArcher90/Electric_Eye/actions/workflows/compilar.yml)
![Licencia MIT](https://img.shields.io/badge/licencia-MIT-6b5b4b)
![Windows · macOS · Linux](https://img.shields.io/badge/Windows%20·%20macOS%20·%20Linux-Edge%20o%20Chrome-8c5a3c)
![MapLibre + Three.js](https://img.shields.io/badge/MapLibre%20%2B%20Three.js-3D-5c844e)
![Claude](https://img.shields.io/badge/dirigido%20por-Claude-cb8c5b)

<img src="public/marca/logo.svg" alt="" width="96"><br><br>
<img src="docs/img/portada.jpg" alt="Electric Eye: mapa de atlas en 3D con piezas militares" width="100%">

</div>

Electric Eye es un editor local de mapas animados en el registro de los documentales de geopolítica, con
**[CaspianReport](https://www.youtube.com/@CaspianReport)** como referencia principal: atlas inclinado en 3D, relieve
grabado, mar en terrazas, países que se iluminan, frentes que avanzan, **fichas, peanas, buques, tanques, aviones y
drones en 3D de verdad**, tráfico marítimo, tramas de zonas en disputa, títulos y archivo en marco de televisor
antiguo. Exporta MP4 (16:9 o Reel 9:16) y PNG.

**Se dirige desde su chat.** Abres Electric Eye, escribes la pieza y Claude la construye delante de ti, la revisa con
vistas previas, la exporta en segundo plano y pasa un control de calidad al vídeo.

## Novedades (16-10-2026)

- **13 escenarios listos para abrir**, en 16:9 y 9:16, con dos nuevos: *La Guerra Fría, 1991* y *La Unión Soviética,
  1991*. Las 13 piezas se revisaron fotograma a fotograma ([Galería de escenarios](#galería-de-escenarios)).
- **Colores de bloque**: carmesí comunista y azul occidental, con tres tonos cada uno; China siempre en rojo y Rusia
  deja el rojo el 26-12-1991 ([Colores de bloque](#colores-de-bloque)).
- **Épocas con fronteras históricas** (1914, 1920, 1938, 1945, 1956, 1960, 1994) con transición animada entre años, y
  frente de Ucrania con datos de DeepStateMap.
- **Foco y rótulos estables**: los nombres se deciden una vez por plano, entran y salen con fundido, quedan dentro de
  su país y fuera de la zona desenfocada; solo las capitales de la historia.
- **Render más rápido**: el mapa se pinta una vez por fotograma (4–5 veces menos de tiempo por fotograma sin tarjeta
  gráfica, mismos píxeles) y botón **Borrador** (720p, sin supermuestreo) para revisar antes del render final.
- **Chat más rápido**: espera del render sin consultas en bucle, vistas previas en lote, entrega en la 2.ª versión si
  ya cumple y **modo rápido** («hazlo rápido»: una versión y, si hace falta, una corrección).
- **Revisor con nota de dirección** de 0 a 10 y tres deberes por versión; detecta rótulos cortados en todos los textos.

Detalle en el [historial de cambios](CHANGELOG.md) y en el
[informe de la tercera noche](docs/diagnosticos/2026-10-16-noche-3.md).

## Galería de escenarios

La pestaña **Escenarios** del editor abre cualquiera de estas piezas en 16:9 o 9:16, lista para editar o
renderizar. Cada una trae sus fuentes y sus avisos de verificación
([`public/escenarios/indice.json`](public/escenarios/indice.json)).

<table>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/mundo-2026-h.jpg" alt="El mundo en 2026" width="260"><br><sub>01</sub> <b>El mundo en 2026</b><br><sub>Cinco estrechos sostienen el comercio mundial</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/urss-vs-eeuu-h.jpg" alt="URSS contra EE. UU." width="260"><br><sub>02</sub> <b>URSS contra EE. UU.</b><br><sub>Cuarenta años de pulso, 1947–1991</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/china-vs-eeuu-h.jpg" alt="China contra EE. UU." width="260"><br><sub>03</sub> <b>China contra EE. UU.</b><br><sub>La batalla por el Pacífico occidental</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/iran-h.jpg" alt="Irán" width="260"><br><sub>04</sub> <b>Irán</b><br><sub>El escudo roto y la llave de Ormuz</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/taiwan-h.jpg" alt="Taiwán" width="260"><br><sub>05</sub> <b>Taiwán</b><br><sub>130 kilómetros de agua</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/guerra-fria-1945-h.jpg" alt="Europa, 1945" width="260"><br><sub>06</sub> <b>Europa, 1945</b><br><sub>Donde se paró la guerra empezó otra</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/primera-guerra-mundial-h.jpg" alt="1914" width="260"><br><sub>07</sub> <b>1914</b><br><sub>La guerra que nadie supo parar</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/segunda-guerra-mundial-h.jpg" alt="1939–1945" width="260"><br><sub>08</sub> <b>1939–1945</b><br><sub>La guerra que se decidió en el Este</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/vietnam-1956-h.jpg" alt="Vietnam, 1956" width="260"><br><sub>09</sub> <b>Vietnam, 1956</b><br><sub>Las elecciones que nunca llegaron</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/ucrania-1945-h.jpg" alt="Ucrania, 1945" width="260"><br><sub>10</sub> <b>Ucrania, 1945</b><br><sub>Las fronteras que dibujó la guerra</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/ucrania-2026-h.jpg" alt="Ucrania, 2026" width="260"><br><sub>11</sub> <b>Ucrania, 2026</b><br><sub>Una guerra por kilómetros</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/guerra-fria-1991-h.jpg" alt="La Guerra Fría, 1991" width="260"><br><sub>12</sub> <b>La Guerra Fría, 1991 · <i>nuevo</i></b><br><sub>El año en que terminó</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/urss-1991-h.jpg" alt="La Unión Soviética, 1991" width="260"><br><sub>13</sub> <b>La Unión Soviética, 1991 · <i>nuevo</i></b><br><sub>Quince repúblicas, un último año</sub></td>
</tr>
</table>

<p align="center">
<img src="public/escenarios/mini/guerra-fria-1991-v.jpg" alt="La Guerra Fría, 1991 (9:16)" width="120">
<img src="public/escenarios/mini/urss-1991-v.jpg" alt="La Unión Soviética, 1991 (9:16)" width="120">
<img src="public/escenarios/mini/ucrania-2026-v.jpg" alt="Ucrania, 2026 (9:16)" width="120">
<img src="public/escenarios/mini/iran-v.jpg" alt="Irán (9:16)" width="120">
<img src="public/escenarios/mini/taiwan-v.jpg" alt="Taiwán (9:16)" width="120">
<img src="public/escenarios/mini/vietnam-1956-v.jpg" alt="Vietnam, 1956 (9:16)" width="120">
</p>

<p align="center"><sub>Algunas versiones verticales (Reel 9:16).</sub></p>

### La Guerra Fría, 1991

<img src="docs/img/guerra-fria-1991.gif" alt="La Guerra Fría, 1991: del Muro a la disolución de la URSS" width="100%">

Del Muro de Berlín (9-11-1989) a la disolución de la URSS (26-12-1991): épocas con fronteras históricas, colores de
bloque y Rusia en gris pardo tras la disolución. Fotogramas de la pieza a 2,5 · 6 · 9 · 12 · 18 · 24 · 30 · 33 s:

<img src="docs/img/guerra-fria-1991-secuencia.jpg" alt="Secuencia de fotogramas de La Guerra Fría, 1991" width="100%">

### Colores de bloque

<img src="docs/img/colores-de-bloque.png" alt="Colores de bloque de Electric Eye" width="100%">

En la Guerra Fría y en cualquier pieza de bloques, **rojos frente a azules**, no naranja y verde: el tono más oscuro
es la potencia, el medio sus aliados y el claro su esfera de influencia. Cuba, Corea del Norte, Vietnam y Laos van en
`comunista_aliado`. Los colores de conflicto (`adversario`, `aliado`, `bloque`) y los grises siguen para el resto de
piezas. Tabla completa en la [guía de dirección](servidor/guia-de-direccion.md).

## Piezas hechas desde el chat

Todo lo que aparece aquí salió de la propia plataforma: un prompt en el chat → el equipo de agentes dirige → render
en segundo plano → control de calidad. Los prompts exactos están en [Prompts de ejemplo](#prompts-de-ejemplo).
Estos vídeos se renderizaron en una máquina **sin tarjeta gráfica**, a 1280×720 y 15 fps; en un PC con tarjeta
gráfica salen a 1920×1080 y 30 fps.

| | |
|:---:|:---:|
| <img src="docs/img/iran.gif" width="100%"><br>**Irán en guerra** | <img src="docs/img/venezuela.gif" width="100%"><br>**Venezuela: el asedio** |
| <img src="docs/img/guerrillas.gif" width="100%"><br>**La guerra de las guerrillas** | <img src="docs/img/malaca.gif" width="100%"><br>**El estrecho de Malaca** |

<details>
<summary><b>Fotogramas a resolución completa</b></summary>

<img src="docs/img/iran.jpg" width="100%">
<img src="docs/img/venezuela.jpg" width="100%">
<img src="docs/img/guerrillas.jpg" width="100%">
<img src="docs/img/malaca.jpg" width="100%">

</details>

### Así se trabaja

<img src="docs/img/editor.jpg" alt="Editor de Electric Eye con el chat" width="100%">

El editor con una pieza abierta: estilos a la izquierda, el mapa en el centro, la línea de tiempo abajo y el **chat
con Claude** a la derecha. Cada pieza se guarda sola en su carpeta con fecha; el botón **Trabajos** las lista:

<img src="docs/img/editor-trabajos.jpg" alt="Panel de trabajos anteriores" width="100%">

### Piezas 3D

<!-- PIEZAS-3D -->

<img src="docs/img/catalogo-3d.jpg" alt="Catálogo de piezas 3D" width="100%">

Portaaviones clase Nimitz (cubierta en ángulo, isla a estribor) · destructor Arleigh Burke · submarino Virginia ·
petrolero VLCC · portacontenedores · granelero · carro de combate tipo Abrams · caza tipo F-35 · helicóptero tipo
Apache · MQ-9 Reaper · Shahed-136 · misil. Construidos en metros a partir de las medidas públicas de cada clase, con
sus colores reales (el bando solo en la bandera). Se usan con criterio: máximo 6 piezas militares a la vez y solo si
explican algo. Para más detalle se puede añadir cualquier `.glb` (ver [Modelos propios](#modelos-3d-propios)).

### Tierra de noche

<img src="docs/img/tierra-de-noche.jpg" alt="Venezuela de noche, antes y después de un apagón" width="100%">

Estilo **Tierra de noche (luces)**: el mosaico Black Marble de la NASA (VIIRS, 2016, el último global sin nubes que
se sirve en abierto) y las luces de las ciudades según su población. El **apagón** apaga las luces de un país con
fundido. Arriba, Venezuela iluminada; abajo, el mismo plano tras el apagón (luces propias de Electric Eye; con
conexión se suma el Black Marble).

### Relieve que no se mueve

<img src="docs/img/relieve-antes-despues.jpg" alt="Relieve antes y después" width="100%">

Antes (izquierda), al acercar la cámara el relieve se estiraba en manchas que parecían moverse. Ahora (derecha) se
usa un relieve fijo del doble de resolución con un solo nivel de detalle en pantalla, verificado fotograma a
fotograma.

## Un equipo de agentes detrás de cada pieza

El chat es el **director** y coordina a cuatro agentes: 🎬 **guionista** (escaleta: qué se ve, cuándo y por qué),
🔍 **verificador** (lugares reales, unidades fieles a la realidad, ninguna cifra inventada), 🎥 **camarógrafo**
(planos de documental y encuadre) y ✅ **control de calidad**, que puntúa cada pieza antes de exportarla:

| Coloración | Parecido con CaspianReport | Profesionalismo | ¿Resuelve el encargo? | Economía (¿cada elemento es clave?) |
|:---:|:---:|:---:|:---:|:---:|
| 1–10 | 1–10 | 1–10 | 1–10 | 1–10 |

Además pone una **nota de dirección** de 0 a 10 y tres «deberes» que la siguiente versión debe resolver. Solo se
exporta con todo ≥ 8 (o tras 3 rondas de corrección); si la 2.ª versión ya cumple, se entrega ahí. El chat termina
con un **informe de calidad**. Con **«hazlo rápido»** o «borrador» se salta el equipo: una sola versión y una
corrección solo si la revisión ve un defecto visible.
Más en [docs/AGENTES.md](docs/AGENTES.md).

## Qué hace

| | |
|---|---|
| 🌃 **Tierra de noche** | Luces de las ciudades (NASA Black Marble + población) y apagones animados. |
| 🗺️ **Atlas de documental** | Paleta medida en la referencia, relieve fijo (sin "hervor" al acercar), mar en 8 terrazas de profundidad, costas sin trazo, rótulos con serifa tumbados sobre el mapa y solo de los países de la historia. |
| 🔎 **Foco y rótulos estables** | Nombres fijos por plano y con fundido, dentro de su país (o abreviados), fuera de la franja desenfocada y de la zona de botones del Reel; solo las capitales de la historia. |
| 🕰️ **Épocas** | Fronteras y nombres de 1914, 1920, 1938, 1945, 1956, 1960 y 1994, con fundido entre años; rótulo de fecha, leyenda de bandos y etalonaje de archivo. |
| 🟥🟦 **Colores de bloque** | Comunistas en carmesí y Occidente en azul, tres tonos cada uno; el cambio de color se funde sin destello. |
| 🧊 **Piezas en 3D** | Fichas, peanas y 14 unidades con las proporciones de las clases reales, con luz y sombra. Los aviones, drones y misiles vuelan por su ruta orientados al rumbo. |
| 🎥 **Cámara de documental** | Planos encadenados (establecer, acercar, órbita, deriva, seguir ruta, alejar) con límites de velocidad y trayectoria continua; nunca se queda muerta. |
| ⚔️ **Conflicto** | Países por bando, frentes que barren un país o avanzan con datos reales (DeepStateMap), territorios en disputa reales, flechas de ataque en 3D, objetivos que laten, radares, tramas de zonas en disputa o con guerrilla, foco que oscurece el resto. |
| 🚢 **Comercio** | Tráfico marítimo: decenas de petroleros, portacontenedores y cargueros 3D circulando por un corredor, cada sentido por su lado. |
| 📼 **Archivo y datos** | Recortes de foto en marco de televisor antiguo, papel o limpio; gráficos de barras; columnas 3D. |
| 🎬 **Acabado** | Desenfoque de profundidad, viñeta, etalonaje cálido, resplandor en rutas, desenfoque de movimiento opcional, títulos en Oswald. |
| ⚡ **Render** | En segundo plano ("encargar y olvidar"), con la tarjeta gráfica y codificador por hardware; el mapa se pinta una vez por fotograma; **borrador** a 720p para revisar; control de calidad de cada vídeo. |
| 📱 **Formatos** | 16:9, Reel 9:16 (zona segura), 4:5, 1:1, 4K. |

## Inicio rápido (Windows)

1. Descarga el proyecto: botón verde **Code → Download ZIP**, y descomprímelo en `D:\electric-eye` (o clónalo).
2. Doble clic en **`Instalar Electric Eye.bat`**. Instala lo que falte (Node.js, dependencias), conecta Claude y crea
   el icono **Electric Eye** en el escritorio.
3. Abre **Electric Eye** desde el icono. A la derecha está el **💬 Chat**: escribe tu pieza.

El icono busca actualizaciones cada vez que se abre. Los vídeos quedan en **`D:\Electric Eye (Carpeta Madre)\Salidas`**, una carpeta por mapa (`2026-10-12 · El bloqueo de Taiwán`) con `Título · versión 1.mp4`, `versión 2`… y `Proyecto (abrir en Electric Eye).mapa.json`.

> **Necesitas** Edge o Chrome, y **Claude Code** iniciado con tu cuenta de Claude (el instalador te guía) o una
> `ANTHROPIC_API_KEY`. Una tarjeta gráfica acelera mucho el render.

## Prompts de ejemplo

Los cuatro de las [piezas hechas desde el chat](#piezas-hechas-desde-el-chat), tal cual se escribieron en el chat:

<details open>
<summary><b>Irán en guerra</b></summary>

```text
Con Electric Eye, haz una pieza de 20 segundos en 16:9 sobre la guerra en Irán. Título: 'IRÁN EN GUERRA', subtítulo 'Misiles, drones y el estrecho de Ormuz'. Foco en Irán, con Irán en naranja e Israel en verde. Cámara con planos: establecer sobre Oriente Medio, acercar a Irán, órbita lenta sobre el Golfo Pérsico y alejar al final. Muestra: misiles y drones Shahed saliendo de Irán hacia Israel (rutas con las unidades 3D volando); aviones de Israel hacia Natanz e Isfahán y bombarderos de EE. UU. hacia Fordo, marcados como objetivos; un portaaviones y dos destructores de EE. UU. en 3D en el mar Arábigo, cerca del golfo de Omán; tráfico de petroleros 3D por el estrecho de Ormuz. Añade el mapa de situación. Sin cifras. Si dudas de algún hecho, elige lo más prudente, márcalo como ilustrativo en el pie y sigue sin preguntarme. Revisa con vista previa y expórtalo.
```
</details>

<details>
<summary><b>Venezuela: el asedio</b></summary>

```text
Con Electric Eye, haz una pieza de 20 segundos en 16:9 sobre una guerra en Venezuela. Título: 'VENEZUELA: EL ASEDIO', subtítulo 'Despliegue naval en el Caribe'. Foco en Venezuela, con Venezuela en naranja y Estados Unidos en verde. Cámara con planos: establecer sobre el Caribe, acercar a la costa venezolana, seguir la ruta de los aviones y alejar al final. Muestra: un portaaviones, destructores y un submarino de EE. UU. en 3D frente a la costa; aviones que salen de Puerto Rico hacia la costa venezolana; flechas de ataque hacia Caracas y Puerto Cabello, marcados como objetivos; tanques venezolanos en 3D defendiendo la costa. Añade el mapa de situación. Sin cifras. Si dudas de algún hecho, elige lo más prudente, márcalo como ilustrativo en el pie y sigue sin preguntarme. Revisa con vista previa y expórtalo.
```
</details>

<details>
<summary><b>La guerra de las guerrillas</b></summary>

```text
Con Electric Eye, haz una pieza de 20 segundos en 16:9 sobre las facciones guerrilleras en Venezuela. Título: 'LA GUERRA DE LAS GUERRILLAS', subtítulo 'ELN y disidencias de las FARC'. Foco en Venezuela y Colombia. Cámara con planos: establecer sobre la frontera colombo-venezolana, acercar a Apure, órbita lenta y alejar al final. Muestra con trama (rayado): zona del ELN en Zulia y Táchira en rojo; zona de disidencias de las FARC en Apure y Amazonas en verde oscuro; una zona en disputa entre ambas en Apure, con rayas de los dos colores; peanas 3D de cada facción en su zona; ataques cortos entre facciones en la zona en disputa; el arco minero de Bolívar marcado como zona de financiación. Rotula ELN y DISIDENCIAS FARC. Añade el mapa de situación. Sin cifras. Si dudas de algún hecho, elige lo más prudente, márcalo como ilustrativo en el pie y sigue sin preguntarme. Revisa con vista previa y expórtalo.
```
</details>

<details>
<summary><b>El estrecho de Malaca</b></summary>

```text
Con Electric Eye, haz una pieza de 20 segundos en 16:9 sobre el flujo comercial por el estrecho de Malaca. Título: 'EL ESTRECHO DE MALACA', subtítulo 'La arteria del comercio de Asia'. Cámara con planos: establecer sobre el sudeste asiático, acercar al estrecho, órbita lenta sobre Singapur y alejar al final para ver el conjunto. Muestra tráfico de barcos 3D (petroleros, portacontenedores y cargueros) en ambos sentidos: un corredor desde el océano Índico por el estrecho de Malaca hasta Singapur, otro desde Singapur por el mar de China Meridional rumbo a China y otro hacia el estrecho de la Sonda. Resalta Malasia, Singapur e Indonesia. Rotula el estrecho de Malaca y Singapur. Añade el mapa de situación. Sin cifras. Si dudas de algún hecho, elige lo más prudente, márcalo como ilustrativo en el pie y sigue sin preguntarme. Revisa con vista previa y expórtalo.
```
</details>

**Fórmula**: formato y duración · tema · título y subtítulo · bandos y colores · planos de cámara · qué se ve, en
orden · "Revisa con vista previa y expórtalo". Después puedes pedir *"ahora la versión Reel"*.

> Los mapas muestran lo que el prompt pide. Las cifras, zonas de control y hechos son responsabilidad de quien escribe
> el prompt: Electric Eye no pone cifras sin fuente.

## ¿Quien lo descargue tendrá el mismo resultado?

Con el mismo **proyecto** (`.mapa.json`) y la misma versión, **sí**: los datos, el relieve, las tipografías y los
modelos van dentro del repositorio y el render es determinista. Con el mismo **prompt**, la pieza puede variar,
porque Claude no responde siempre igual. Detalles y cómo compartir un proyecto exacto:
[docs/REPRODUCIBILIDAD.md](docs/REPRODUCIBILIDAD.md).

## Cómo funciona

```mermaid
flowchart LR
  U([Tú]) -- prompt --> C[💬 Chat del editor]
  C -- Claude Code + MCP --> M[Conector electric-eye]
  M -- órdenes --> P[Puente local :5175]
  P --> E[Editor :5174<br/>MapLibre + Three.js]
  E -- vista previa --> M
  E -- encargo --> R[Render en segundo plano<br/>Edge/Chrome con GPU]
  R --> Q{Control de calidad}
  Q -- sin saltos --> S[(salidas/*.mp4)]
  Q -- saltos --> C
```

| Archivo | Qué hace |
|---|---|
| `servidor/mcp.mjs` | Conector MCP: las herramientas con las que Claude dirige (planos de cámara, elementos, vista previa, exportar) |
| `servidor/guia-de-direccion.md` | Reglas de dirección que lee Claude (colores, ritmo, cámara, formatos) |
| `servidor/chat.mjs` | Chat del editor (Claude Code en modo no interactivo) |
| `servidor/render.mjs` | Render en segundo plano con la tarjeta gráfica (y borradores) |
| `src/galeria.ts` | Pestañas Escenarios, Editor y Renders; lee `public/escenarios/indice.json` |
| `src/modelos3d.ts` | Piezas 3D (Three.js en una capa de MapLibre) |
| `src/capas.ts` | Proyecto → capas del mapa (países, frentes, rutas, tráfico, tramas, foco) |
| `src/camara.ts` | Trayectoria de cámara continua (Hermite monótona) |
| `src/estilos.ts` | Estilos de mapa y paletas medidas |
| `src/exportar.ts` | Render determinista, codificación MP4 y control de calidad |
| `scripts/analizar-video.py` | Análisis fotograma a fotograma de cualquier vídeo |

## Documentación

- [Electric Eye y Caspian Report](docs/CASPIAN-REPORT.md): qué se tomó de la referencia y qué añade Electric Eye.
- [Hoja de ruta](docs/HOJA-DE-RUTA.md): qué falta y cómo trabajar de forma profesional.
- [Equipo de agentes](docs/AGENTES.md): quién hace qué y cómo se evalúa cada pieza.
- [Reproducibilidad](docs/REPRODUCIBILIDAD.md): mismo resultado en otro ordenador.
- [Guía de dirección](servidor/guia-de-direccion.md): todos los elementos y sus campos.
- [Ficha técnica de la referencia](referencias/caspian-report-ficha.md): la ingeniería inversa del estilo Atlas.
- [Uso avanzado](docs/USO-AVANZADO.md): instalación a mano, conectar la app de Claude, edición a mano, atajos.
- [Créditos y licencias](docs/CREDITOS.md) · [Cómo contribuir](CONTRIBUTING.md) · [Historial de cambios](CHANGELOG.md)

### Modelos 3D propios

Pon archivos `.glb` en `public/modelos/` y una lista `public/modelos/lista.json`:

```json
{"tanque": {"archivo": "mi-tanque.glb", "giro": 0}}
```

Sustituyen al modelo del mismo nombre. `giro` (grados) corrige hacia dónde mira el morro. Bancos con licencia CC0:
Kenney y Quaternius.

## Licencia

Código bajo [MIT](LICENSE). Datos, tipografías y librerías con sus licencias: [docs/CREDITOS.md](docs/CREDITOS.md).
Electric Eye no está afiliado a CaspianReport.

---

> **Nota sobre las piezas del chat.** Las cuatro piezas se generaron con el chat tal cual y muestran lo que hace la plataforma,
> incluidas sus imperfecciones (el control de calidad no dio un 8 en todo a ninguna en tres rondas; sus correcciones
> ya están aplicadas al motor). Las zonas de guerrilla, objetivos y despliegues son **ilustrativos**: confírmalos con
> fuentes antes de publicar.
