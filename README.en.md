<div align="center">

# ⚡ Electric Eye

**Animated geopolitics maps, directed by talking.**
You write what you want to tell; Claude builds the map in 3D, reviews it and exports the video.

[Español](README.md) · **English**

[![Build](https://github.com/TimothyArcher90/Electric_Eye/actions/workflows/compilar.yml/badge.svg)](https://github.com/TimothyArcher90/Electric_Eye/actions/workflows/compilar.yml)
![MIT licence](https://img.shields.io/badge/licence-MIT-6b5b4b)
![Windows · macOS · Linux](https://img.shields.io/badge/Windows%20·%20macOS%20·%20Linux-Edge%20or%20Chrome-8c5a3c)
![MapLibre + Three.js](https://img.shields.io/badge/MapLibre%20%2B%20Three.js-3D-5c844e)
![Claude](https://img.shields.io/badge/directed%20by-Claude-cb8c5b)

<img src="public/marca/logo.svg" alt="" width="96"><br><br>
<img src="docs/img/portada.jpg" alt="Electric Eye: 3D atlas map with military pieces" width="100%">

</div>

Electric Eye is a local editor for animated maps in the style of geopolitics documentaries, with
**[CaspianReport](https://www.youtube.com/@CaspianReport)** as its main reference: tilted 3D atlas, engraved relief,
terraced sea, countries that light up, advancing front lines, **tokens, plinths, ships, tanks, aircraft and drones in
real 3D**, maritime traffic, hatching for disputed areas, titles and archive footage in an old TV frame. It exports MP4
(16:9 or 9:16 Reel) and PNG.

**It is directed from its chat.** You open Electric Eye, write the piece and Claude builds it in front of you, reviews
it with previews, exports it in the background and runs a quality check on the video.

**The interface is bilingual.** The «EN / ES» button in the top bar (inside «⋯ More» on narrow screens) switches the
whole editor to English; the chat then answers in English, the request templates and suggestions come in English, and
a new piece (or a gallery scenario opened in English) is made in English: map names (`name_en`), titles, labels,
legends, sources and figures. The internal code keeps its Spanish names.

## What's new (24-10-2026)

- **Historical battles**: the «Historical battle» template brings **Cannae (216 BC), Gaugamela (331 BC), Hastings
  (1066) and Waterloo (1815)**, scored 10 in 16:9 and 9:16: selectable period borders, encirclements with ancient
  arrows and figures from the classical sources marked with «≈».
- **Period pieces**: 26 3D pieces tinted with their side's colour (Antiquity, Middle Ages, early modern period and
  standards) plus this week's new ones: shield wall, scythed chariot, cuirassiers and British line infantry.
- **Data with an automatic source**: no on-screen figure comes from memory. The MCP tool `dato_con_fuente` asks an open
  API (World Bank, Wikidata, EIA, R4V, UNHCR) and returns figure, source and date; the reviewer blocks a figure without
  a registered source.
- **9:16 framing of countries, eras and characters**: the vertical camera frames the real shape of the area, and there
  are 16:9 and 9:16 sheets of period maps and of five leaders («Leader profile» template).

<table>
<tr>
<td colspan="2"><img src="docs/img/plantilla-batalla-historica-16x9.jpg" alt="Cannae, 216 BC, in the Historical battle template"></td>
</tr>
<tr><td colspan="2" align="center"><sub>Cannae in 16:9: encirclement, figures from Polybius and Livy with «≈»</sub></td></tr>
<tr>
<td width="50%"><img src="docs/img/piezas-batallas-waterloo-16x9-antes-despues.jpg" alt="Waterloo before and after the period pieces"></td>
<td width="50%"><img src="docs/img/piezas-batallas-hastings-16x9-antes-despues.jpg" alt="Hastings before and after the period pieces"></td>
</tr>
<tr>
<td align="center"><sub>Waterloo: cuirassiers and line infantry</sub></td>
<td align="center"><sub>Hastings: shield wall</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/piezas-batallas-gaugamela-16x9-antes-despues.jpg" alt="Gaugamela before and after the period pieces"></td>
<td width="50%"><img src="docs/img/ejercitos-batallas.jpg" alt="Period armies on the map"></td>
</tr>
<tr>
<td align="center"><sub>Gaugamela: scythed chariot</sub></td>
<td align="center"><sub>Period pieces tinted with their side's colour</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/d-vertical/iran-despues.jpg" alt="Iran in 9:16 with the new framing and the EIA figure"></td>
<td width="50%"><img src="docs/img/personaje-cinco-9x16.jpg" alt="Five leaders in 9:16"></td>
</tr>
<tr>
<td align="center"><sub>Iran 9:16: framing with the shape of the country and a sourced figure (EIA)</sub></td>
<td align="center"><sub>Leader profile in 9:16</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/epoca-muestra-9x16.jpg" alt="Period map in 9:16"></td>
<td width="50%"><img src="docs/img/plantilla-batalla-historica-9x16.jpg" alt="Cannae in 9:16"></td>
</tr>
<tr>
<td align="center"><sub>Period map in 9:16</sub></td>
<td align="center"><sub>Cannae in 9:16, more top-down</sub></td>
</tr>
</table>

## What's new (18-10-2026)

- **Second full test, after round 5**: all **547 pieces** of the catalogue (80 new monuments included) placed again one
  by one in the editor (0 console errors, 0 NaN, sizes consistent with their metres, per-country paint and rotors), plus
  the five new scenarios in 16:9 and 9:16, Brazil without flat faces, routes, cables, pipelines, straits and bases, the
  Ukrainian front, urban combat, Florence and Paris at night and end-to-end chat requests
  ([piece-by-piece report](docs/diagnosticos/qa-catalogo-2.md), in Spanish).

<table>
<tr>
<td width="50%"><img src="docs/img/qa-catalogo-2-extremos.jpg" alt="Brazil without flat faces, routes, cables, pipelines, straits, bases and Ukrainian front"></td>
<td width="50%"><img src="docs/img/qa-catalogo-2-escenarios-ormuz-flota.jpg" alt="Hormuz scenario in 16:9 and 9:16"></td>
</tr>
<tr>
<td align="center"><sub>Brazil (zoom 2, 58° tilt), routes, bases and front: no warnings or console errors</sub></td>
<td align="center"><sub>New scenarios in 16:9 and 9:16 with the render engine</sub></td>
</tr>
</table>

## What's new (17-10-2026)

- **3D catalogue of 547 pieces**: helicopters, drones and air defences with spinning rotors; navies, land forces and
  missiles of each country (Arleigh Burke Flight III, Ford, Juan Carlos I, K9, VT-4, CV90, silos and TELs…), painted
  in the colours of whoever uses them ([Arsenal by country](#arsenal-by-country) · [full table](docs/CATALOGO-3D.md)).
- **3D city with real buildings**: shadows from the real sun, façades with windows, shaped roofs, golden hour and night;
  and **street life**: traffic, pedestrians, ground, water and trees ([Cities](#cities)).
- **Test of the whole catalogue in the editor**: the pieces placed one by one (427 in the first pass; 547 in the
  second) on the map (construction, size against their metres, per-country paint and rotor spin) and three end-to-end
  chat requests without warnings ([report](docs/diagnosticos/qa-catalogo.md)).

## What's new (16-10-2026)

- **Single 3D catalogue** (274 pieces that day): arsenal by country (aircraft, armour, ships, missiles and defences
  painted by user), 60 monuments in place, civil economy and a 49-piece urban kit. They are requested by name in the
  chat ([3D catalogue](#3d-catalogue)).
- **100 cities in 2D and 3D** and a **Cities** tab: «map of Paris» or «Tokyo in 3D» go down from the atlas to the real
  streets, with the professional 3D city (regional façades, trees, quays and monuments) ([Cities](#cities)).
- **Full Starship mission** at map scale: lift-off, hot staging, tower catch, re-entry and splashdown, with a
  **tracking camera** at the vehicle's altitude and a 30 s video ([Starship](#starship)).
- **Strikes and interception**: ballistic, cruise, impact and Iron Dome with its Tamirs, with a new video of Iran's
  attack on Israel rendered by the engine itself ([Strikes and interception](#strikes-and-interception)).
- **18 scenarios ready to open**, in 16:9 and 9:16, five of them new with real 3D pieces from each side:
  *Taiwan blockade*, *Hormuz*, *The Ukrainian front*, *Korea* and *South China Sea* ([Scenario gallery](#scenario-gallery)).
- **Bloc colours**: communist crimson and Western blue, three shades each; China always in red and Russia leaves red
  on 26-12-1991 ([Bloc colours](#bloc-colours)).
- **Eras with historical borders** (from 3000 BC to 1994, 46 snapshots; «Era» selector in the bar) with an animated
  transition between years, and the Ukrainian front with DeepStateMap data (up to 17-10-2026) and a free-source series
  (Ukraine's official Perelik + OCHA) for contrast.
- **Stable focus and labels**: names are decided once per shot, fade in and out, stay inside their country and outside
  the blurred area; only the capitals of the story.
- **Faster render**: the map is drawn once per frame (4–5 times less time per frame without a graphics card, same
  pixels) and a **Draft** button (720p, no supersampling) to review before the final render.
- **Faster chat**: render wait without polling loops, batched previews, delivery at the 2nd version if it already
  passes and **fast mode** («do it fast»: one version and, if needed, one fix).
- **Reviewer with a direction score** from 0 to 10 and three to-dos per version; detects clipped labels in every text.

Details in the [changelog](CHANGELOG.md) and in the
[report of the third night](docs/diagnosticos/2026-10-16-noche-3.md) (in Spanish).

## Request templates

The chat's «Templates» drop-down (public/plantillas-chat.json) fills the box with a sample request, in Spanish or in
English depending on the interface language (fields `titulo_en`, `ejemplo_en`, `ejemplo_vertical_en`); the chat receives
each recipe in its instructions and the connector serves it with `plantillas_de_pedido`. Besides attack, naval, front,
city and Starship there are five with 16:9 and 9:16 versions, fillable fields and named cinema shots: trade route /
chokepoint (Bab el-Mandeb and the detour around the Cape), before / after (Poland 1938 → 1945), country ranking
(military spending, SIPRI), humanitarian crisis / displacement (Venezuelan exodus, R4V) and resources and energy
(Russian gas, Global Energy Monitor). End-to-end test: `node scripts/plantillas/prueba-plantillas-a.mjs` (sheets in
docs/img/plantilla-<id>-{16x9,9x16}.jpg). A template made in English:
`docs/img/plantilla-en-ataque.jpg` (`node scripts/plantillas/prueba-ingles.mjs`).

## 90-second narrative reels

`plantilla_reel` (connector and chat; «🎬 90-second reel» button in the editor's chat; servidor/plantilla-reel.mjs)
builds a 90 s 9:16 reel with the structure of docs/REELS-CINE.md §4: hook 0–3 s, context 3–18, development 18–58,
twist 58–72, consequence 72–82 and close 82–90, in 27 cinema shots (servidor/planos-cine.mjs) and with every on-screen
text shown for as long as it takes to read. The reviewer also checks (§6.4, points 3–5) that no on-screen text crosses
a shot without reason, that each shot carries at most 3 on-screen words per second and that nothing new enters in the
last 0.8 s. Samples (scripts/reel-maestro/, one frame per shot):

![Iran](docs/img/reel-maestro-iran-hoja.jpg)
![Taiwan](docs/img/reel-maestro-taiwan-hoja.jpg)
![Ukraine](docs/img/reel-maestro-ucrania-hoja.jpg)

## Scenario gallery

The editor's **Scenarios** tab opens any of these pieces in 16:9 or 9:16, ready to edit or render. Each one comes with
its sources and verification notes ([`public/escenarios/indice.json`](public/escenarios/indice.json)). With the
interface in English, titles and summaries are shown in English and the scenario opens (and renders) in English, with
its on-screen texts taken from [`public/escenarios/textos-en.json`](public/escenarios/textos-en.json).

<table>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/mundo-2026-h.jpg" alt="The world in 2026" width="260"><br><sub>01</sub> <b>The world in 2026</b><br><sub>Five straits hold up world trade</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/urss-vs-eeuu-h.jpg" alt="USSR vs the US" width="260"><br><sub>02</sub> <b>USSR vs the US</b><br><sub>Forty years of standoff, 1947–1991</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/china-vs-eeuu-h.jpg" alt="China vs the US" width="260"><br><sub>03</sub> <b>China vs the US</b><br><sub>The battle for the western Pacific</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/iran-h.jpg" alt="Iran" width="260"><br><sub>04</sub> <b>Iran</b><br><sub>The broken shield and the key to Hormuz</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/taiwan-h.jpg" alt="Taiwan" width="260"><br><sub>05</sub> <b>Taiwan</b><br><sub>≈ 133 km of water</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/guerra-fria-1945-h.jpg" alt="Europe, 1945" width="260"><br><sub>06</sub> <b>Europe, 1945</b><br><sub>Where the war stopped, another began</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/primera-guerra-mundial-h.jpg" alt="1914" width="260"><br><sub>07</sub> <b>1914</b><br><sub>The war no one knew how to stop</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/segunda-guerra-mundial-h.jpg" alt="1939–1945" width="260"><br><sub>08</sub> <b>1939–1945</b><br><sub>The war that was decided in the East</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/vietnam-1956-h.jpg" alt="Vietnam, 1956" width="260"><br><sub>09</sub> <b>Vietnam, 1956</b><br><sub>The elections that never came</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/ucrania-1945-h.jpg" alt="Ukraine, 1945" width="260"><br><sub>10</sub> <b>Ukraine, 1945</b><br><sub>The borders the war drew</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/ucrania-2026-h.jpg" alt="Ukraine, 2026" width="260"><br><sub>11</sub> <b>Ukraine, 2026</b><br><sub>A war by the kilometre</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/guerra-fria-1991-h.jpg" alt="The Cold War, 1991" width="260"><br><sub>12</sub> <b>The Cold War, 1991</b><br><sub>The year it ended</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/urss-1991-h.jpg" alt="The Soviet Union, 1991" width="260"><br><sub>13</sub> <b>The Soviet Union, 1991</b><br><sub>Fifteen republics, one last year</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/bloqueo-taiwan-h.jpg" alt="Taiwan blockade" width="260"><br><sub>14</sub> <b>Taiwan blockade · <i>new</i></b><br><sub>How the island would be sealed off, piece by piece</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/ormuz-flota-h.jpg" alt="Hormuz" width="260"><br><sub>15</sub> <b>Hormuz · <i>new</i></b><br><sub>The fleet, the drones and the oil passage</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="public/escenarios/mini/frente-ucrania-h.jpg" alt="The Ukrainian front" width="260"><br><sub>16</sub> <b>The Ukrainian front · <i>new</i></b><br><sub>Tanks, artillery and drones in the Donbas</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/corea-fuego-h.jpg" alt="Korea" width="260"><br><sub>17</sub> <b>Korea · <i>new</i></b><br><sub>Missiles in the north, tanks and artillery in the south</sub></td>
<td align="center" width="33%"><img src="public/escenarios/mini/mar-china-meridional-h.jpg" alt="South China Sea" width="260"><br><sub>18</sub> <b>South China Sea · <i>new</i></b><br><sub>Reefs, bases and ships in dispute</sub></td>
</tr>
</table>

<p align="center">
<img src="public/escenarios/mini/bloqueo-taiwan-v.jpg" alt="Taiwan blockade (9:16)" width="120">
<img src="public/escenarios/mini/ormuz-flota-v.jpg" alt="Hormuz (9:16)" width="120">
<img src="public/escenarios/mini/frente-ucrania-v.jpg" alt="The Ukrainian front (9:16)" width="120">
<img src="public/escenarios/mini/corea-fuego-v.jpg" alt="Korea (9:16)" width="120">
<img src="public/escenarios/mini/mar-china-meridional-v.jpg" alt="South China Sea (9:16)" width="120">
<img src="public/escenarios/mini/ucrania-2026-v.jpg" alt="Ukraine, 2026 (9:16)" width="120">
<img src="public/escenarios/mini/iran-v.jpg" alt="Iran (9:16)" width="120">
<img src="public/escenarios/mini/taiwan-v.jpg" alt="Taiwan (9:16)" width="120">
<img src="public/escenarios/mini/vietnam-1956-v.jpg" alt="Vietnam, 1956 (9:16)" width="120">
</p>

<p align="center"><sub>Some vertical versions (9:16 Reel). The thumbnails are the Spanish renders.</sub></p>

### Scenarios with 3D pieces from each side

Five new pieces use the catalogue's arsenal with **their country's paint** (Chinese Type 055 and Fujian, Taiwanese
F-16V and Hai Kun, the IRGC fast-boat swarm, Leopard 2, Bradley, HIMARS and Bohdana facing T-90M, TOS-1A, Iskander and
Lancet, KN-23 and Hwasong-18 facing K2, K9 and KM-SAM, Philippine FA-50 and BrahMos…). Positions are schematic (no army
publishes its deployments) and every on-screen figure is measured on the repository's data or carries its source.
Reviewer without warnings and direction score 10/10 in the 36 new projects; frames checked one by one in 16:9 and 9:16:

<img src="docs/img/escenarios-muestra-bloqueo-taiwan.jpg" alt="Taiwan blockade: missiles, naval cordon, J-20 facing F-16V, Sky Bow and Hai Kun" width="100%">
<img src="docs/img/escenarios-muestra-ormuz-flota.jpg" alt="Hormuz: traffic, IRGC swarm, Shahed and Kheibar Shekan, US fleet" width="100%">
<img src="docs/img/escenarios-muestra-corea-fuego.jpg" alt="Korea: KN-23 and Hwasong-18, K2 and K9, KM-SAM" width="100%">
<img src="docs/img/escenarios-muestra-mar-china-meridional.jpg" alt="South China Sea: reefs, Type 055, FA-50 and BrahMos, Gepard and destroyer" width="100%">

### The Cold War, 1991

<img src="docs/img/guerra-fria-1991.gif" alt="The Cold War, 1991: from the Wall to the dissolution of the USSR" width="100%">

From the Berlin Wall (9-11-1989) to the dissolution of the USSR (26-12-1991): eras with historical borders, bloc colours
and Russia in grey-brown after the dissolution. Frames of the piece at 2.5 · 6 · 9 · 12 · 18 · 24 · 30 · 33 s:

<img src="docs/img/guerra-fria-1991-secuencia.jpg" alt="Frame sequence of The Cold War, 1991" width="100%">

### Bloc colours

<img src="docs/img/colores-de-bloque.png" alt="Electric Eye bloc colours" width="100%">

In the Cold War and in any bloc piece, **reds against blues**, not orange and green: the darkest shade is the power, the
middle one its allies and the light one its sphere of influence. Cuba, North Korea, Vietnam and Laos go in
`comunista_aliado`. The conflict colours (`adversario`, `aliado`, `bloque`) and the greys remain for the other pieces.
Full table in the [direction guide](servidor/guia-de-direccion.md) (in Spanish).

## Pieces made from the chat

Everything shown here came out of the platform itself: a prompt in the chat → the agent team directs → background
render → quality check. The exact prompts are in [Sample prompts](#sample-prompts). These videos were rendered on a
machine **without a graphics card**, at 1280×720 and 15 fps; on a PC with a graphics card they come out at 1920×1080
and 30 fps.

| | |
|:---:|:---:|
| <img src="docs/img/iran.gif" width="100%"><br>**Iran at war** | <img src="docs/img/venezuela.gif" width="100%"><br>**Venezuela: the siege** |
| <img src="docs/img/guerrillas.gif" width="100%"><br>**The guerrilla war** | <img src="docs/img/malaca.gif" width="100%"><br>**The Strait of Malacca** |

<details>
<summary><b>Full-resolution frames</b></summary>

<img src="docs/img/iran.jpg" width="100%">
<img src="docs/img/venezuela.jpg" width="100%">
<img src="docs/img/guerrillas.jpg" width="100%">
<img src="docs/img/malaca.jpg" width="100%">

</details>

### How you work

<img src="docs/img/editor.jpg" alt="Electric Eye editor with the chat" width="100%">

The editor with a piece open: styles on the left, the map in the centre, the timeline at the bottom and the **chat with
Claude** on the right. Each piece saves itself in its dated folder; the **Projects** button lists them:

<img src="docs/img/editor-trabajos.jpg" alt="Previous projects panel" width="100%">

### Earth at night

<img src="docs/img/tierra-de-noche.jpg" alt="Venezuela at night, before and after a blackout" width="100%">

**Earth at night (lights)** style: NASA's Black Marble mosaic (VIIRS, 2016, the last cloud-free global one served
openly) and city lights according to their population. The **blackout** turns off a country's lights with a fade. Top,
Venezuela lit; bottom, the same shot after the blackout (Electric Eye's own lights; online, Black Marble is added).

### Relief that does not move

<img src="docs/img/relieve-antes-despues.jpg" alt="Relief before and after" width="100%">

Before (left), when the camera came closer the relief stretched into blotches that seemed to move. Now (right) a fixed
relief at twice the resolution is used with a single level of detail on screen, checked frame by frame.

## 3D catalogue

<p align="center"><img src="docs/img/catalogo-3d-giro.gif" alt="Spinning pieces of the 3D catalogue: F-35, Kheibar Shekan, Merkava, Fujian, Su-57 and Eiffel Tower" width="100%"></p>

**547 3D pieces** in a single catalogue (`src/catalogo3d.ts`), the same for the editor, the render and the chat:
aircraft, helicopters, drones, armour, ships, submarines, missiles, launchers and air defences of every country,
monuments in their real position, energy, transport, city and a complete urban kit. They are all built in the browser
from the public dimensions of each class, and the military ones carry the paint of the country that uses them:
camouflage, roundels and flag. The full table, with country of origin, users and real dimensions of each piece, is in
**[docs/CATALOGO-3D.md](docs/CATALOGO-3D.md)**.

| Family | Pieces | | Family | Pieces |
|---|---:|---|---|---:|
| Aircraft | 32 | | Monuments | 140 |
| Helicopters and drones | 24 | | Urban kit | 49 |
| Armour and tanks | 68 | | Energy and infrastructure | 16 |
| Ships and submarines | 69 | | Transport and merchant ships | 17 |
| Missiles and launchers | 73 | | City, technology and space | 23 |
| Air defence | 24 | | Generic (side colour) | 12 |
| | | | **Total** | **547** |

All of them have been tested one by one in the real editor: that they build without errors, that their size on the map
follows their metres, that the paint changes with the country and that the rotors spin
([first test](docs/diagnosticos/qa-catalogo.md) · [second, with all 547](docs/diagnosticos/qa-catalogo-2.md)):

<table>
<tr>
<td width="50%"><img src="docs/img/qa-catalogo-02.jpg" alt="Contact sheet of the catalogue in the editor"></td>
<td width="50%"><img src="docs/img/qa-catalogo-pintura.jpg" alt="The same piece with the paint of five countries"></td>
</tr>
<tr>
<td align="center"><sub>Contact sheet: each piece on the map, with its size measured in pixels</sub></td>
<td align="center"><sub>Paint by country: the same piece with five countries</sub></td>
</tr>
</table>

**How to ask for them.** In the chat it is enough to name them, in English or Spanish, with the country if it matters.
Claude looks them up in the catalogue (`buscar_modelos_3d`) and places them with their paint:

```text
Iran's attack on Israel with Shahed, Kheibar and Iron Dome; Israeli F-35s responding.
Tokyo in 3D at night.
A Chinese Fujian aircraft carrier and two Type 055 destroyers in the Taiwan Strait.
A column of Polish Leopard 2A7s heading east; a Ukrainian HIMARS firing.
The Eiffel Tower and the Arc de Triomphe on the map of Paris.
```

### Arsenal by country

<table>
<tr>
<td width="50%"><img src="docs/img/arsenal-aereo.jpg" alt="Helicopters, drones and air defence"></td>
<td width="50%"><img src="docs/img/arsenal-naval-paises.jpg" alt="Navies by country"></td>
</tr>
<tr>
<td align="center"><sub><b>Helicopters, drones and air defence</b>: Apache, Ka-52, Chinook, TB2, Akıncı, Pantsir, Tor, NASAMS… (spinning rotors)</sub></td>
<td align="center"><sub><b>Navies by country</b>: Ford, Arleigh Burke III, Juan Carlos I, Cavour, Visby, Ohio, Columbia, Dolphin…</sub></td>
</tr>
<tr>
<td><img src="docs/img/arsenal-terrestre-paises.jpg" alt="Land forces by country"></td>
<td><img src="docs/img/arsenal-misiles-paises.jpg" alt="Missiles of each country"></td>
</tr>
<tr>
<td align="center"><sub><b>Land forces by country</b>: tanks, infantry fighting vehicles, howitzers and rocket launchers</sub></td>
<td align="center"><sub><b>Missiles of each country</b>: Agni-5, Shaheen-3, Jericho 3, Sarmat, Minuteman III, Fattah-1, Storm Shadow…</sub></td>
</tr>
</table>

<table>
<tr>
<td width="25%"><img src="docs/img/arsenal-aereo-detalle-apache.jpg" alt="Apache of six countries"></td>
<td width="25%"><img src="docs/img/arsenal-aereo-detalle-drones.jpg" alt="Drones"></td>
<td width="25%"><img src="docs/img/arsenal-aereo-detalle-rusia.jpg" alt="Ka-52, Mi-28NM, Pantsir and Tor"></td>
<td width="25%"><img src="docs/img/arsenal-aereo-detalle-defensa.jpg" alt="Air defence"></td>
</tr>
<tr>
<td align="center"><sub>AH-64E Apache · six countries</sub></td>
<td align="center"><sub>TB2, Akıncı, Wing Loong II, Heron TP</sub></td>
<td align="center"><sub>Ka-52, Mi-28NM, Pantsir-S1 and Tor-M2 · Russia</sub></td>
<td align="center"><sub>Air defence of twelve countries</sub></td>
</tr>
<tr>
<td><img src="docs/img/arsenal-naval-paises-detalle-arleigh-burke-iii.jpg" alt="Arleigh Burke Flight III"></td>
<td><img src="docs/img/arsenal-naval-paises-detalle-burke-perfil.jpg" alt="Arleigh Burke in profile"></td>
<td><img src="docs/img/arsenal-naval-paises-detalle-ford.jpg" alt="Gerald R. Ford"></td>
<td><img src="docs/img/arsenal-naval-paises-detalle-juan-carlos-i.jpg" alt="Juan Carlos I"></td>
</tr>
<tr>
<td align="center"><sub>Arleigh Burke Flight III · US</sub></td>
<td align="center"><sub>The Burke in profile: mast, SPY-6 and VLS</sub></td>
<td align="center"><sub>Gerald R. Ford aircraft carrier</sub></td>
<td align="center"><sub>Juan Carlos I · Spain</sub></td>
</tr>
<tr>
<td><img src="docs/img/arsenal-naval-paises-detalle-submarinos.jpg" alt="Submarines"></td>
<td><img src="docs/img/arsenal-terrestre-paises-detalle-vt4-cv90.jpg" alt="VT-4 and CV90"></td>
<td><img src="docs/img/arsenal-terrestre-paises-detalle-obuses.jpg" alt="Howitzers"></td>
<td><img src="docs/img/arsenal-terrestre-paises-detalle-lanzacohetes.jpg" alt="Rocket launchers"></td>
</tr>
<tr>
<td align="center"><sub>Submarines: Ohio, Columbia, Arihant, Dolphin…</sub></td>
<td align="center"><sub>VT-4 and CV90</sub></td>
<td align="center"><sub>Self-propelled howitzers</sub></td>
<td align="center"><sub>Multiple rocket launchers</sub></td>
</tr>
<tr>
<td><img src="docs/img/arsenal-misiles-paises-detalle-tel.jpg" alt="TEL launchers"></td>
<td><img src="docs/img/arsenal-misiles-paises-detalle-silo.jpg" alt="Minuteman III silo"></td>
<td><img src="docs/img/arsenal-misiles-paises-detalle-iran.jpg" alt="Iran's missiles"></td>
<td><img src="docs/img/catalogo-3d-iran-israel.jpg" alt="Iran–Israel"></td>
</tr>
<tr>
<td align="center"><sub>TEL launchers of intercontinental missiles</sub></td>
<td align="center"><sub>Minuteman III silo with its launcher</sub></td>
<td align="center"><sub>Iran's missiles in flight</sub></td>
<td align="center"><sub>The pieces in a scene: Iran–Israel</sub></td>
</tr>
</table>

<table>
<tr>
<td width="50%"><img src="docs/img/arsenal-misiles.jpg" alt="Missiles, launchers and air defence"></td>
<td width="50%"><img src="docs/img/piezas-basicas-misiles.jpg" alt="Kheibar Shekan, Hwasong-18 and DF-26"></td>
</tr>
<tr>
<td align="center"><sub><b>Missiles and air defence</b>: S-400, Patriot, THAAD, Arrow 3, Iskander, HIMARS…</sub></td>
<td align="center"><sub><b>New missiles</b>: Kheibar Shekan, Hwasong-18 and DF-26 with their launchers</sub></td>
</tr>
</table>

<table>
<tr>
<td width="25%"><img src="docs/img/arsenal-misiles-detalle-s400.jpg" alt="S-400"></td>
<td width="25%"><img src="docs/img/arsenal-misiles-detalle-patriot.jpg" alt="Patriot"></td>
<td width="25%"><img src="docs/img/arsenal-misiles-detalle-hwasong.jpg" alt="Hwasong-17 and DF-41"></td>
<td width="25%"><img src="docs/img/arsenal-misiles-detalle-iran.jpg" alt="Shahab-3 and Fateh-110"></td>
</tr>
<tr>
<td align="center"><sub>S-400 and 92N6E radar · Russia</sub></td>
<td align="center"><sub>Patriot PAC-3 · US and Germany</sub></td>
<td align="center"><sub>Hwasong-17 and DF-41</sub></td>
<td align="center"><sub>Shahab-3 and Fateh-110 · Iran</sub></td>
</tr>
</table>

<table>
<tr>
<td width="50%"><img src="docs/img/arsenal-blindados.jpg" alt="Tanks and armoured vehicles"></td>
<td width="50%"><img src="docs/img/arsenal-buques.jpg" alt="Ships and submarines"></td>
</tr>
<tr>
<td align="center"><sub><b>Armour</b>: Leopard 2A7, T-90M, T-14 Armata, Type 99A, K2, Merkava…</sub></td>
<td align="center"><sub><b>Ships and submarines</b>: Fujian, Kuznetsov, Queen Elizabeth, Type 055, Borei…</sub></td>
</tr>
</table>

<table>
<tr>
<td width="25%"><img src="docs/img/arsenal-blindados-detalle-merkava.jpg" alt="Merkava Mk IV"></td>
<td width="25%"><img src="docs/img/arsenal-blindados-detalle-t90m-type99a.jpg" alt="T-90M and Type 99A"></td>
<td width="25%"><img src="docs/img/arsenal-buques-detalle-type-055.jpg" alt="Type 055"></td>
<td width="25%"><img src="docs/img/arsenal-buques-detalle-queen-elizabeth.jpg" alt="HMS Queen Elizabeth"></td>
</tr>
<tr>
<td align="center"><sub>Merkava Mk IV · Israel</sub></td>
<td align="center"><sub>T-90M and Type 99A</sub></td>
<td align="center"><sub>Type 055 destroyer · China</sub></td>
<td align="center"><sub>Queen Elizabeth · United Kingdom</sub></td>
</tr>
</table>

<table>
<tr>
<td width="50%"><img src="docs/img/arsenal-aviones-occidente.jpg" alt="Western and allied aircraft"></td>
<td width="50%"><img src="docs/img/arsenal-aviones-oriente.jpg" alt="Aircraft of Russia, China and others"></td>
</tr>
<tr>
<td align="center"><sub><b>West and allies</b>: F-35, F-22, F-15, Rafale, Typhoon, Gripen, B-21…</sub></td>
<td align="center"><sub><b>East</b>: Su-57, Su-35, J-20, J-35, Tu-160, H-6K, JF-17…</sub></td>
</tr>
</table>

<table>
<tr>
<td width="25%"><img src="docs/img/arsenal-aviones-occidente-detalle-f35.jpg" alt="F-35 of the US, Israel and Japan"></td>
<td width="25%"><img src="docs/img/arsenal-aviones-occidente-detalle-rafale.jpg" alt="Rafale of France, India and Egypt"></td>
<td width="25%"><img src="docs/img/arsenal-aviones-oriente-detalle-su57.jpg" alt="Su-57"></td>
<td width="25%"><img src="docs/img/arsenal-aviones-oriente-detalle-mig29.jpg" alt="MiG-29 of six countries"></td>
</tr>
<tr>
<td align="center"><sub>F-35 · US, Israel, Japan</sub></td>
<td align="center"><sub>Rafale · France, India, Egypt</sub></td>
<td align="center"><sub>Su-57 · Russia</sub></td>
<td align="center"><sub>MiG-29 · six air forces</sub></td>
</tr>
</table>

<img src="docs/img/piezas-basicas-f35-paises.jpg" alt="F-35 with the paint of nine countries" width="100%">

<p align="center"><sub>One F-35 with the paint of nine countries: US, Israel, Japan, South Korea, United Kingdom, Australia, Netherlands, Canada and Switzerland.</sub></p>

**More detail in the original pieces.** The tank, the aircraft carrier and the fighter were rebuilt with the proportions
of their real class (left, before; right, now):

<table>
<tr>
<td width="33%"><img src="docs/img/3d-comparacion-tanque.jpg" alt="Tank before and after"></td>
<td width="33%"><img src="docs/img/3d-comparacion-portaaviones.jpg" alt="Aircraft carrier before and after"></td>
<td width="33%"><img src="docs/img/3d-comparacion-avion.jpg" alt="F-35 before and after"></td>
</tr>
<tr>
<td><img src="docs/img/3d-detalle-tanque.jpg" alt="Abrams-type tank with TUSK armour"></td>
<td><img src="docs/img/3d-detalle-portaaviones-cubierta.jpg" alt="Deck and island of the aircraft carrier"></td>
<td><img src="docs/img/3d-detalle-avion.jpg" alt="F-35-type fighter"></td>
</tr>
<tr>
<td align="center"><sub>Abrams-type tank with TUSK armour</sub></td>
<td align="center"><sub>Nimitz: angled deck, island and aircraft</sub></td>
<td align="center"><sub>F-35-type fighter with nozzle and canopy</sub></td>
</tr>
</table>

They are used with judgement: at most 6 military pieces at a time and only if they explain something. For more detail
any `.glb` can be added (see [Own 3D models](#own-3d-models)).

### Strikes and interception

<p align="center"><img src="docs/img/catalogo-3d-iran-israel.gif" alt="Iran–Israel: Kheibar and Shahed, Iron Dome and the F-35I response" width="100%"></p>

<p align="center"><sub>«Iran's attack on Israel with Shahed, Kheibar and Iron Dome», built with the chat's tools and rendered with the project's engine without a graphics card (15 s, 1280 × 720). <a href="docs/video/catalogo-3d-iran-israel.mp4">MP4 video</a>.</sub></p>

<table>
<tr>
<td width="50%"><img src="docs/img/ataques-efectos.jpg" alt="Strike effects"></td>
<td width="50%"><img src="docs/img/cupula-de-hierro.jpg" alt="Iron Dome"></td>
</tr>
<tr>
<td align="center"><sub><b>Strikes</b>: arcing ballistic, sea-skimming cruise, impact with shock wave and interception</sub></td>
<td align="center"><sub><b>Iron Dome</b>: incoming salvo, Tamir launches and interceptions</sub></td>
</tr>
</table>

#### Combat in the city

With `ciudad: true` a strike (ballistic, cruise, intercepted, impact or dome salvo) falls on the 3D city at street
scale: the impact snaps to the façade of the building closest to the target and leaves a hole, soot, a fire that lights
up the façades at night and a smoke column that drifts with the wind (`radio`, `viento`; in salvos, `sistema` `cupula`
or `patriot`). Tested with synthetic data of Kyiv, Tehran and Tel Aviv (with the real tiles it runs on the user's PC).

<p align="center"><img src="docs/img/combate-ciudad-impacto-kiev.gif" alt="Impact in Kyiv at night" width="49%"> <img src="docs/img/combate-ciudad-salva-tel-aviv.gif" alt="Salvo and several interceptions over Tel Aviv" width="49%"></p>

<p align="center"><img src="docs/img/combate-ciudad-teheran-dia-t14.jpg" alt="Cruise missile impact in Tehran by day" width="49%"> <img src="docs/img/combate-ciudad-kiev-noche-t14.jpg" alt="Night fire in Kyiv" width="49%"></p>

<img src="docs/img/catalogo-3d-iran-israel.jpg" alt="Four shots of the Iran–Israel example" width="100%">

<p align="center"><sub>The four shots of the example: Kheibar and Shahed from Iran, Iranian launchers, Israel's defences and the F-35I response.</sub></p>

### Civil economy

<table>
<tr>
<td width="50%"><img src="docs/img/civil-energia.jpg" alt="Energy and infrastructure"></td>
<td width="50%"><img src="docs/img/civil-transporte.jpg" alt="Transport and logistics"></td>
</tr>
<tr>
<td align="center"><sub><b>Energy</b>: nuclear, thermal, offshore wind, solar, refinery, platform, LNG, pipelines</sub></td>
<td align="center"><sub><b>Transport</b>: lorries, trains, aircraft, gantry cranes, LNG carriers, cruise ship, electric car</sub></td>
</tr>
<tr>
<td><img src="docs/img/civil-ciudad.jpg" alt="City, technology, space, farming and mining"></td>
<td><img src="docs/img/civil-ciudad-detalle-vehiculos.jpg" alt="Combine harvester, mining truck and tractor"></td>
</tr>
<tr>
<td align="center"><sub><b>City and technology</b>: skyscrapers, data centres, chip factories, satellites, rockets</sub></td>
<td align="center"><sub><b>Farming and mining</b>: combine harvester, mining truck and tractor</sub></td>
</tr>
</table>

**Improved basic pieces**, with the detail you see when the camera comes close:

<table>
<tr>
<td width="33%"><img src="docs/img/piezas-basicas-crucero-despues.jpg" alt="Cruise ship"></td>
<td width="33%"><img src="docs/img/piezas-basicas-terminal-despues.jpg" alt="Container terminal"></td>
<td width="33%"><img src="docs/img/piezas-basicas-plataforma-despues.jpg" alt="Oil platform"></td>
</tr>
<tr>
<td align="center"><sub>Cruise ship: bow, bridge and forecastle</sub></td>
<td align="center"><sub>Container terminal with RTG cranes</sub></td>
<td align="center"><sub>Oil platform</sub></td>
</tr>
<tr>
<td><img src="docs/img/piezas-basicas-locomotora-despues.jpg" alt="Diesel-electric locomotive"></td>
<td><img src="docs/img/piezas-basicas-metanero-despues.jpg" alt="LNG carrier"></td>
<td><img src="docs/img/piezas-basicas-silos-despues.jpg" alt="Grain silos"></td>
</tr>
<tr>
<td align="center"><sub>Diesel-electric locomotive</sub></td>
<td align="center"><sub>LNG carrier (Moss)</sub></td>
<td align="center"><sub>Silos, elevator and grain truck</sub></td>
</tr>
</table>

### Starship

**`lanzamiento`** element: the full Starship mission at map scale, with phases that can be removed or moved (lift-off,
Max-Q, hot staging, booster catch by the tower, orbit, re-entry and splashdown) and telemetry next to each vehicle.
With the **tracking camera** (`seguir: 'starship' | 'propulsor'` in a shot, or the `seguir_vehiculo` shot from the chat)
the camera travels with the vehicle at its altitude and the map stays below: staging at 67 km and re-entry at 70 km are
seen close up in the editor itself and in the video.

<img src="docs/img/starship-mision.gif" alt="Starship mission in 30 s: lift-off, Max-Q, staging, catch, orbit, re-entry and splashdown" width="100%">

<sub>30 s at 1280 × 720 with the render engine ([MP4](docs/video/starship-mision.mp4); `node scripts/starship-mision/video.mjs`).</sub>

<img src="docs/img/starship-mision-mapa.jpg" alt="Starship mission at map scale in nine shots" width="100%">

<img src="docs/img/starship-mision-despegue.jpg" alt="Starship lift-off: the flame comes out of the cloud" width="100%">
<img src="docs/img/starship-mision-separacion.jpg" alt="Max-Q, hot staging and boostback burn with the tracking camera" width="100%">
<img src="docs/img/starship-mision-captura.jpg" alt="Super Heavy comes back and the tower catches it" width="100%">
<img src="docs/img/starship-mision-reingreso.jpg" alt="Re-entry with plasma, final flip and splashdown in the Indian Ocean" width="100%">

<sub>All shots come from the real editor. Model detail (hexagonal tiles, hinged flaps, 33 Raptors with skirt and bells,
grid fins, hot-staging ring with vents, chopsticks with rails):</sub>

<img src="docs/img/starship-mision-modelos.jpg" alt="Detail of Starship, Super Heavy and the launch tower" width="100%">

### Cities

**100 cities** with a recommended framing, 452 landmarks and their bridges. «Map of Paris» goes from the atlas to the
real OpenStreetMap streets with the same colours; «Tokyo in 3D» (or «Tokyo in 3D at night») raises the buildings and
monuments and flies at street scale.

<img src="docs/img/ciudades-mapa-mundo.jpg" alt="The 100 cities of the catalogue" width="100%">

<table>
<tr>
<td width="33%"><img src="docs/img/ciudades-2d-transicion.jpg" alt="From the atlas to the street map"></td>
<td width="33%"><img src="docs/img/ciudades-2d-documental.jpg" alt="Map of Paris"></td>
<td width="33%"><img src="docs/img/ciudades-2d-noche.jpg" alt="Street map at night"></td>
</tr>
<tr>
<td align="center"><sub>From the atlas to the city map</sub></td>
<td align="center"><sub>2D map: streets, river, parks and bridges</sub></td>
<td align="center"><sub>2D map at night</sub></td>
</tr>
</table>

**Professional 3D city**: façades, roofs and heights with each region's palette, streets with pavements and markings,
squares, water with quays, trees in parks and avenues, and monuments with their halo of light.

**Real buildings and street life**: every OpenStreetMap building with the shadow of its city's real sun, façades with
windows, shaped roofs (zinc, tiles, flat roofs), golden hour and night with lit windows; at street level, moving
traffic, pedestrians, ground, water and trees.

<table>
<tr>
<td width="50%"><img src="docs/img/ciudad-pro-antes-paris.jpg" alt="Paris in 3D, before"></td>
<td width="50%"><img src="docs/img/ciudad-edificios-paris-cerca.jpg" alt="Paris in 3D with buildings"></td>
</tr>
<tr>
<td align="center"><sub>Paris, before: plain blocks</sub></td>
<td align="center"><sub>Paris, now: buildings with shadows, façades and zinc roofs; Champ de Mars and Eiffel Tower</sub></td>
</tr>
<tr>
<td><img src="docs/img/ciudad-edificios-florencia-cerca.jpg" alt="Florence in 3D with buildings"></td>
<td><img src="docs/img/ciudad-edificios-florencia-dorada.jpg" alt="Florence at golden hour"></td>
</tr>
<tr>
<td align="center"><sub>Florence: tiles, the Arno and its bridges</sub></td>
<td align="center"><sub>Florence at golden hour</sub></td>
</tr>
<tr>
<td><img src="docs/img/ciudad-edificios-paris-noche.jpg" alt="Paris at night with lit windows"></td>
<td><img src="docs/img/ciudad-edificios-nueva-york.jpg" alt="New York in 3D"></td>
</tr>
<tr>
<td align="center"><sub>Paris at night: lit windows and street lighting</sub></td>
<td align="center"><sub>New York: skyscrapers at their real height</sub></td>
</tr>
<tr>
<td><img src="docs/img/ciudad-vida-antes-cerca.jpg" alt="Street before street life"></td>
<td><img src="docs/img/ciudad-vida-cerca.jpg" alt="Street with life"></td>
</tr>
<tr>
<td align="center"><sub>At street level, before</sub></td>
<td align="center"><sub>At street level, now: traffic, pavements, trees and water</sub></td>
</tr>
<tr>
<td><img src="docs/img/ciudad-vida-florencia.jpg" alt="Florence with street life"></td>
<td><img src="docs/img/ciudad-vida-noche.jpg" alt="Paris at night with street life"></td>
</tr>
<tr>
<td align="center"><sub>Florence with its ground, water and trees</sub></td>
<td align="center"><sub>Paris at night: traffic with headlights and street lighting</sub></td>
</tr>
</table>

<img src="docs/img/ciudad-pro-galeria.jpg" alt="Cities tab of the editor" width="100%">

<p align="center"><sub><b>Cities</b> tab: the 100 cities with flag, population and monuments; each one opens as 2D map, 3D or 3D at night.</sub></p>

**60 monuments** in their real position, which light up with the 3D city:

<table>
<tr>
<td width="50%"><img src="docs/img/monumentos-america-europa.jpg" alt="Monuments of America and Europe"></td>
<td width="50%"><img src="docs/img/monumentos-asia-africa.jpg" alt="Monuments of Asia, the Middle East, Africa and Oceania"></td>
</tr>
<tr>
<td align="center"><sub><b>America and Europe</b>: 33 monuments</sub></td>
<td align="center"><sub><b>Asia, the Middle East, Africa and Oceania</b>: 27 monuments</sub></td>
</tr>
</table>

<table>
<tr>
<td width="25%"><img src="docs/img/monumentos-america-europa-paris-londres.jpg" alt="Paris and London"></td>
<td width="25%"><img src="docs/img/monumentos-america-europa-nueva-york.jpg" alt="New York"></td>
<td width="25%"><img src="docs/img/monumentos-asia-africa-japon.jpg" alt="Japan, Korea and Taiwan"></td>
<td width="25%"><img src="docs/img/monumentos-asia-africa-oriente.jpg" alt="Middle East"></td>
</tr>
<tr>
<td align="center"><sub>Paris and London</sub></td>
<td align="center"><sub>New York</sub></td>
<td align="center"><sub>Tokyo, Seoul, Pyongyang and Taipei</sub></td>
<td align="center"><sub>Middle East</sub></td>
</tr>
</table>

**Urban kit** of 49 pieces for street-level scenes: houses of each region, streets, crossings and bridges, furniture,
facilities and light traffic.

<img src="docs/img/kit-urbano.jpg" alt="Complete urban kit" width="100%">

<table>
<tr>
<td width="50%"><img src="docs/img/kit-urbano-escena-calle.jpg" alt="Street scene by day"></td>
<td width="50%"><img src="docs/img/kit-urbano-escena-noche.jpg" alt="Street scene at night"></td>
</tr>
<tr>
<td align="center"><sub>Street scene by day</sub></td>
<td align="center"><sub>The same street at night</sub></td>
</tr>
<tr>
<td><img src="docs/img/kit-urbano-viviendas.jpg" alt="Houses by region"></td>
<td><img src="docs/img/kit-urbano-casa-corte.jpg" alt="Cutaway house"></td>
</tr>
<tr>
<td align="center"><sub>Houses by region</sub></td>
<td align="center"><sub>Cutaway house with its interiors</sub></td>
</tr>
</table>

## A team of agents behind each piece

The chat is the **director** and coordinates four agents: 🎬 **scriptwriter** (outline: what is seen, when and why),
🔍 **fact-checker** (real places, units true to reality, no invented figures), 🎥 **camera operator** (documentary
shots and framing) and ✅ **quality control**, which scores each piece before exporting it:

| Colouring | Likeness to CaspianReport | Professionalism | Does it fulfil the brief? | Economy (is every element key?) |
|:---:|:---:|:---:|:---:|:---:|
| 1–10 | 1–10 | 1–10 | 1–10 | 1–10 |

It also gives a **direction score** from 0 to 10 and three «to-dos» that the next version must solve. It only exports
with everything ≥ 8 (or after 3 correction rounds); if the 2nd version already passes, it is delivered there. The chat
ends with a **quality report**. With **«do it fast»** or «draft» the team is skipped: a single version and a fix only if
the review sees a visible defect. More in [docs/AGENTES.md](docs/AGENTES.md) (in Spanish).

## What it does

| | |
|---|---|
| 🌃 **Earth at night** | City lights (NASA Black Marble + population) and animated blackouts. |
| 🗺️ **Documentary atlas** | Palette measured on the reference, fixed relief (no "boiling" when zooming in), sea in 8 depth terraces, coasts without stroke, serif labels lying on the map and only for the countries of the story. |
| 🔎 **Stable focus and labels** | Names fixed per shot and faded, inside their country (or abbreviated), outside the blurred band and the Reel's button area; only the capitals of the story. |
| 🕰️ **Eras** | Borders and names from 3000 BC to 1994 (46 snapshots, engraving style before 1900, «approximate borders»), with a fade between years; date label, sides legend and archive grading. |
| 🟥🟦 **Bloc colours** | Communists in crimson and the West in blue, three shades each; colour changes fade without a flash. |
| 🧊 **3D pieces** | Tokens, plinths and [547 pieces](docs/CATALOGO-3D.md) with the dimensions of their real classes and each country's paint, with light and shadow. Aircraft, drones and missiles fly along their route facing their heading. |
| 🏙️ **Cities** | 100 cities: 2D OpenStreetMap street map, 3D city with its monuments and a street-level urban kit. |
| 🎥 **Documentary camera** | Chained shots (establish, push in, orbit, drift, follow route, pull out) with speed limits and a continuous path; it never goes dead. |
| ⚔️ **Conflict** | Countries by side, fronts that sweep a country or advance with real data (DeepStateMap), real disputed territories, 3D attack arrows, pulsing targets, radars, hatching for disputed or guerrilla areas, focus that darkens the rest. |
| 🚢 **Trade** | Maritime traffic: dozens of 3D tankers, container ships and freighters moving along a corridor, each direction on its side. |
| 📼 **Archive and data** | Photo cut-outs in an old TV frame, paper or clean; bar charts; 3D columns. |
| 🎬 **Finish** | Depth of field, vignette, warm grading, glow on routes, optional motion blur, titles in Oswald. |
| ⚡ **Render** | In the background ("order and forget"), with the graphics card and hardware encoder; the map is drawn once per frame; 720p **draft** to review; quality check of every video. |
| 📱 **Formats** | 16:9, 9:16 Reel (safe zone), 4:5, 1:1, 4K. |
| 🌐 **Languages** | Spanish and English interface («EN / ES»); pieces in English with map names from `name_en`. |

## Quick start (Windows)

1. Download the project: green **Code → Download ZIP** button, and unzip it into `D:\electric-eye` (or clone it).
2. Double-click **`Instalar Electric Eye.bat`**. It installs whatever is missing (Node.js, dependencies), connects
   Claude and creates the **Electric Eye** icon on the desktop.
3. Open **Electric Eye** from the icon. On the right is the **💬 Chat**: write your piece. For English, press **EN** in
   the top bar.

The icon looks for updates every time it opens. Videos are saved in **`D:\Electric Eye (Carpeta Madre)\Salidas`**, one
folder per map (`2026-10-12 · El bloqueo de Taiwán`) with `Title · versión 1.mp4`, `versión 2`… and
`Proyecto (abrir en Electric Eye).mapa.json`.

> **You need** Edge or Chrome, and **Claude Code** signed in with your Claude account (the installer guides you) or an
> `ANTHROPIC_API_KEY`. A graphics card speeds up the render a lot.

## Chat: request templates

The **Templates** drop-down in the chat header fills the box with a sample request you can edit (change the country,
the city or the region) before sending it; with the interface in English, the titles and requests are in English.
Claude also recognises the request written your own way and follows the template's recipe (shots, the country's 3D
pieces and style), so it comes out faster and always the same.

| Template | Requests it recognises | What it builds |
|---|---|---|
| Attack by X on Y | «Iran's attack on Israel», «Russia attacks Ukraine» | X's real missiles, Y's real defences, impact and interception |
| Naval deployment in Z | «US fleet in the Caribbean», «naval blockade» | The country's ships in formation, aircraft from their bases |
| Front line in region R | «front line in Ukraine» | Front with real data (Ukraine) or hatched territory, tokens on both sides |
| City C at night / in 3D | «Tokyo in 3D at night», «map of Paris» | Catalogue city with OpenStreetMap streets and buildings |
| Starship launch | «Starship launch with re-entry» | Full mission: lift-off, Max-Q, staging, return, re-entry and splashdown |

Each template appears twice in the drop-down, **· 16:9** and **· 9:16**, with its sample request per format. In the JSON
it also has `campos` (what the user fills in), `gancho` (what happens in the first 3 s: zoom_in with the title at
0.2 s) and `formatos` (framing and texts of each format: 9:16 is built in 16:9 and converted with `cambiar_formato`,
which reframes by focus and respects the safe zone). `plantilla_reel` now accepts 30 to 120 s.

The recipes live in `public/plantillas-chat.json`; add an entry and it appears by itself in the drop-down and in the
chat's instructions. End-to-end test: `node scripts/qa-catalogo/prueba-plantillas.mjs` (5 requests with the connector,
«Sin fallos» and direction score ≥ 9). Test of the templates in both formats:
`PUERTO=<vite port> node scripts/plantillas/prueba.mjs [id …]` (sheets in `docs/img/plantilla-<id>-{16x9,9x16}.jpg`,
projects in `scripts/plantillas/proyectos/`).

## Sample prompts

The four of the [pieces made from the chat](#pieces-made-from-the-chat), as they were written in the chat (in Spanish;
in English the chat works the same way):

<details open>
<summary><b>Iran at war</b></summary>

```text
With Electric Eye, make a 20-second 16:9 piece about the war in Iran. Title: 'IRAN AT WAR', subtitle 'Missiles, drones and the Strait of Hormuz'. Focus on Iran, with Iran in orange and Israel in green. Camera shots: establish over the Middle East, push in to Iran, slow orbit over the Persian Gulf and pull out at the end. Show: missiles and Shahed drones leaving Iran towards Israel (routes with the 3D units flying); Israeli aircraft towards Natanz and Isfahan and US bombers towards Fordo, marked as targets; a US aircraft carrier and two destroyers in 3D in the Arabian Sea, near the Gulf of Oman; 3D tanker traffic through the Strait of Hormuz. Add the locator map. No figures. If you doubt any fact, choose the most prudent option, mark it as illustrative in the footer and carry on without asking me. Review with a preview and export it.
```
</details>

<details>
<summary><b>Venezuela: the siege</b></summary>

```text
With Electric Eye, make a 20-second 16:9 piece about a war in Venezuela. Title: 'VENEZUELA: THE SIEGE', subtitle 'Naval deployment in the Caribbean'. Focus on Venezuela, with Venezuela in orange and the United States in green. Camera shots: establish over the Caribbean, push in to the Venezuelan coast, follow the aircraft route and pull out at the end. Show: a US aircraft carrier, destroyers and a submarine in 3D off the coast; aircraft leaving Puerto Rico towards the Venezuelan coast; attack arrows towards Caracas and Puerto Cabello, marked as targets; Venezuelan 3D tanks defending the coast. Add the locator map. No figures. If you doubt any fact, choose the most prudent option, mark it as illustrative in the footer and carry on without asking me. Review with a preview and export it.
```
</details>

<details>
<summary><b>The guerrilla war</b></summary>

```text
With Electric Eye, make a 20-second 16:9 piece about the guerrilla factions in Venezuela. Title: 'THE GUERRILLA WAR', subtitle 'ELN and FARC dissidents'. Focus on Venezuela and Colombia. Camera shots: establish over the Colombia–Venezuela border, push in to Apure, slow orbit and pull out at the end. Show with hatching: ELN area in Zulia and Táchira in red; FARC dissident area in Apure and Amazonas in dark green; an area disputed between both in Apure, with stripes of both colours; 3D plinths of each faction in its area; short attacks between factions in the disputed area; the Bolívar mining arc marked as a funding area. Label ELN and FARC DISSIDENTS. Add the locator map. No figures. If you doubt any fact, choose the most prudent option, mark it as illustrative in the footer and carry on without asking me. Review with a preview and export it.
```
</details>

<details>
<summary><b>The Strait of Malacca</b></summary>

```text
With Electric Eye, make a 20-second 16:9 piece about the trade flow through the Strait of Malacca. Title: 'THE STRAIT OF MALACCA', subtitle 'The artery of Asian trade'. Camera shots: establish over South-East Asia, push in to the strait, slow orbit over Singapore and pull out at the end to see the whole. Show 3D ship traffic (tankers, container ships and freighters) in both directions: one corridor from the Indian Ocean through the Strait of Malacca to Singapore, another from Singapore through the South China Sea towards China and another towards the Sunda Strait. Highlight Malaysia, Singapore and Indonesia. Label the Strait of Malacca and Singapore. Add the locator map. No figures. If you doubt any fact, choose the most prudent option, mark it as illustrative in the footer and carry on without asking me. Review with a preview and export it.
```
</details>

**Formula**: format and duration · topic · title and subtitle · sides and colours · camera shots · what is seen, in
order · "Review with a preview and export it". Afterwards you can ask for *"now the Reel version"*.

> The maps show what the prompt asks for. Figures, areas of control and facts are the responsibility of whoever writes
> the prompt: Electric Eye does not put figures on screen without a source.

## Will whoever downloads it get the same result?

With the same **project** (`.mapa.json`) and the same version, **yes**: the data, the relief, the fonts and the models
are inside the repository and the render is deterministic. With the same **prompt**, the piece may vary, because Claude
does not always answer the same way. Details and how to share an exact project:
[docs/REPRODUCIBILIDAD.md](docs/REPRODUCIBILIDAD.md) (in Spanish).

## How it works

```mermaid
flowchart LR
  U([You]) -- prompt --> C[💬 Editor chat]
  C -- Claude Code + MCP --> M[electric-eye connector]
  M -- commands --> P[Local bridge :5175]
  P --> E[Editor :5174<br/>MapLibre + Three.js]
  E -- preview --> M
  E -- order --> R[Background render<br/>Edge/Chrome with GPU]
  R --> Q{Quality check}
  Q -- no jumps --> S[(salidas/*.mp4)]
  Q -- jumps --> C
```

| File | What it does |
|---|---|
| `servidor/mcp.mjs` | MCP connector: the tools Claude directs with (camera shots, elements, preview, export) |
| `servidor/guia-de-direccion.md` | Direction rules Claude reads (colours, pace, camera, formats) |
| `servidor/chat.mjs` | Editor chat (Claude Code in non-interactive mode); answers in the interface language |
| `servidor/render.mjs` | Background render with the graphics card (and drafts) |
| `src/galeria.ts` | Scenarios, Editor and Renders tabs; reads `public/escenarios/indice.json` |
| `src/i18n.ts` | Bilingual interface (Spanish → English dictionary applied to what is visible) |
| `src/textos-video.ts` | Gallery scenarios in English (on-screen texts and map in English) |
| `src/modelos3d.ts` | 3D pieces (Three.js in a MapLibre layer) |
| `src/catalogo3d.ts` | Single 3D catalogue: names, countries, dimensions; copied to `servidor/catalogo3d.json` and [docs/CATALOGO-3D.md](docs/CATALOGO-3D.md) |
| `src/capas.ts` | Project → map layers (countries, fronts, routes, traffic, hatching, focus) |
| `src/camara.ts` | Continuous camera path (monotone Hermite) |
| `src/estilos.ts` | Map styles and measured palettes |
| `src/exportar.ts` | Deterministic render, MP4 encoding and quality check |
| `scripts/analizar-video.py` | Frame-by-frame analysis of any video |

## Documentation

The documentation is in Spanish:

- [Electric Eye and Caspian Report](docs/CASPIAN-REPORT.md): what was taken from the reference and what Electric Eye adds.
- [Roadmap](docs/HOJA-DE-RUTA.md): what is missing and how to work professionally.
- [Agent team](docs/AGENTES.md): who does what and how each piece is scored.
- [Reproducibility](docs/REPRODUCIBILIDAD.md): the same result on another computer.
- [Direction guide](servidor/guia-de-direccion.md): every element and its fields.
- [3D catalogue](docs/CATALOGO-3D.md): every piece with country of origin, users and real dimensions.
- [Reference fact sheet](referencias/caspian-report-ficha.md): the reverse engineering of the Atlas style.
- [Advanced use](docs/USO-AVANZADO.md): manual install, connecting the Claude app, manual editing, shortcuts.
- [Credits and licences](docs/CREDITOS.md) · [How to contribute](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

### Own 3D models

Put `.glb` files in `public/modelos/` and a list `public/modelos/lista.json`:

```json
{"tanque": {"archivo": "mi-tanque.glb", "giro": 0}}
```

They replace the model with the same name. `giro` (degrees) corrects where the nose points. CC0 libraries: Kenney and
Quaternius.

## Licence

Code under [MIT](LICENSE). Data, fonts and libraries with their own licences: [docs/CREDITOS.md](docs/CREDITOS.md).
Electric Eye is not affiliated with CaspianReport.

---

> **Note on the chat pieces.** The four pieces were generated with the chat as is and show what the platform does,
> including its imperfections (quality control did not give any of them an 8 in everything in three rounds; its fixes
> are already applied to the engine). The guerrilla areas, targets and deployments are **illustrative**: confirm them
> with sources before publishing.
