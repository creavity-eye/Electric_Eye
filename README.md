<div align="center">

<img src="public/marca/logo.svg" alt="" width="88">

# Electric Eye

**Documentary-style animated maps, directed by chatting with Claude.**
Describe the story you want to tell. Claude builds the 3D map, reviews it frame by frame and renders the video.

**English** · [Español](README.es.md) · [Changelog](CHANGELOG.md) · [Dated release notes (ES)](docs/CHANGELOG.es.md)

[![Build](https://github.com/creavity-eye/Electric_Eye/actions/workflows/compilar.yml/badge.svg)](https://github.com/creavity-eye/Electric_Eye/actions/workflows/compilar.yml)
![MIT licence](https://img.shields.io/badge/licence-MIT-6b5b4b)
![Windows · macOS · Linux](https://img.shields.io/badge/Windows%20·%20macOS%20·%20Linux-Edge%20or%20Chrome-8c5a3c)
![MapLibre + Three.js](https://img.shields.io/badge/MapLibre%20%2B%20Three.js-3D-5c844e)
![3D catalogue](https://img.shields.io/badge/3D%20catalogue-688%20pieces-8c5a3c)
![Directed by Claude](https://img.shields.io/badge/directed%20by-Claude%20%2B%20MCP-cb8c5b)

<img src="docs/img/mision-orbita-en.gif" alt="One continuous shot: the Super Heavy booster is caught by the tower, the camera climbs from the map to a 3D Earth and flies to Starship in orbit" width="100%">

<sub>Rendered with Electric Eye from a one-line prompt: <i>"Starship launch from Necoclí to the ISS, 16:9, in English"</i>.</sub>

<img src="docs/img/iran.gif" alt="Animated map: Iran in focus, missiles and drones flying towards Israel as 3D units" width="100%">

</div>

Electric Eye is a local editor for animated maps in the visual language of geopolitics documentaries, with
[CaspianReport](https://www.youtube.com/@CaspianReport) as its main style reference: a tilted 3D atlas with fixed
engraved relief, a terraced sea, countries that light up, advancing front lines, 3D tokens, ships, tanks, aircraft and
drones, maritime traffic, hatched disputed zones, titles and archive footage. It renders MP4 (16:9 or 9:16 Reel) and PNG.

Everything can be driven from the built-in **chat**: you write the piece, Claude assembles it in front of you through
the Electric Eye MCP tools, checks previews, fixes what the reviewer flags and exports the video in the background.
The interface is bilingual (ES / EN), and the language of the video is chosen separately.

> Electric Eye is not affiliated with CaspianReport. Maps show what the prompt asks for: check facts, control zones
> and figures before publishing. On-screen figures must come with a registered source (see
> [Data you can trust](#data-you-can-trust)).

## Who it is for

- **YouTube and short-form creators** making geopolitics, history, space or economics explainers (the
  CaspianReport / Johnny Harris / RealLifeLore kind of map), in 16:9 and as 9:16 Reels, Shorts or TikToks.
- **Journalists and newsrooms** who need a sourced map of a front line, an attack or a supply route, fast.
- **Teachers and students**: eras, battles, railways and the internet animated on a real globe.
- **Space fans**: a full Starship mission, from any launch site on Earth to the ISS, at true scale.
- **Developers**: an MCP server with 51 tools, a deterministic MapLibre + Three.js renderer and a 688-piece
  procedural 3D catalogue you can reuse.

If Electric Eye is useful to you, **star the repository** — it helps other creators find it.

## What you can make

Type what you want in plain language (English or Spanish) and Claude builds it on the map. Every row is a real
feature you can use today; the column on the right is the MCP tool Claude calls, if you prefer to drive it yourself.

| You ask for… | You get | Tool |
|---|---|---|
| "Missiles from Iran towards Israel, carrier in the Arabian Sea" | A geopolitics map: countries by side, 3D attack arrows, units, ships, aircraft, drones, front lines, targets | `anadir_elementos` |
| "Front line in Ukraine, March 2022 to today" | A front that advances with real dated data (DeepStateMap) | `frente_con_datos` |
| "Starship launch from Necoclí to the ISS" | A full space mission from the launch pad to orbit, with booster return and tower catch, orbital insertion and docking | `plantillas_de_pedido` |
| "Tokyo in 3D at night" | One of 100 cities in 2D or 3D from OpenStreetMap, with real sun shadows, golden hour, night and street life | `ciudad` |
| "The Battle of Waterloo" / "Europe in 1914" | Historic eras, borders, battles and period armies at their real locations | `epoca`, `batalla_historica`, `ejercito_de_epoca` |
| "The iPhone supply chain" | Where every part is mined, made and assembled, each node with its source | `cadena_de_valor` |
| "Railways 1850–1900" / "Undersea cables" | Animated history of railways (1804–2026) and the internet (1850–2026) | `capa_historica` |
| "Show me an F-35 taken apart" | Any of 688 3D pieces (army, navy, air force, space, industry) exploded with labelled parts | `buscar_modelos_3d` |
| "GDP of Brazil on screen" | A figure fetched from an open API with source and date — never from memory | `dato_con_fuente` |
| "Now the 9:16 version, in English, with subtitles" | MP4 in 16:9, 9:16 Reel, 4K, 4:5, 1:1 or 4:3, Spanish or English, burned-in subtitles | `cambiar_formato`, `subtitulos`, `exportar_video` |

Every map can use any of the **16 map styles** (from a 3D atlas to hyperreal satellite, engraving, night lights or a
strategy-game look) — see [Map styles](#map-styles).

## What you need

| | Needed | Notes |
|---|---|---|
| Computer | Windows, macOS or Linux | Windows has a one-click installer |
| Browser | Chrome or Edge | Videos render inside the browser |
| Node.js | 20 or newer | The Windows installer adds it for you |
| Claude | [Claude Code](https://docs.anthropic.com/en/docs/claude-code) signed in, or an `ANTHROPIC_API_KEY` | Needed for the chat; the editor and its tools work without it |
| Graphics card | Optional | Rendering is much faster with one |
| Disk | ~3 GB for the code and data | +8.5 GB only for the optional Hyperreal seafloor data |

Everything is free and open source ([MIT](LICENSE)); the map data are open data (see
[Data sources and licences](#data-sources-and-licences)). Go to [Quick start](#quick-start) to install.

## Contents

- [Who it is for](#who-it-is-for) · [What you can make](#what-you-can-make) · [What you need](#what-you-need)
- [Feature tour](#feature-tour)
  - [Animated atlas maps](#animated-atlas-maps) · [Scenarios home](#scenarios-home) · [History](#history-eras-battles-and-armies)
  - [Supply chains](#supply-chains) · [Historic railways](#historic-railways-18042026) · [Internet](#internet-18502026) · [3D catalogue](#3d-catalogue) · [Objects](#objects-take-any-piece-apart)
  - [Cities](#cities) · [Space missions](#space-missions-from-the-launch-pad-to-orbit) · [Map styles](#map-styles) · [Video output](#video-output) · [Claude chat and MCP tools](#claude-chat-and-mcp-tools)
  - [Quality gate](#quality-gate) · [Data you can trust](#data-you-can-trust)
- [Quick start](#quick-start) · [Example prompts](#example-prompts) · [Architecture](#architecture)
- [Data sources and licences](#data-sources-and-licences) · [Roadmap](#roadmap) · [Documentation](#documentation) · [License](#license)

---

## Feature tour

### Animated atlas maps

The core of Electric Eye is a MapLibre atlas with a Three.js layer on top, styled after documentary maps.

- **Atlas look**: palette measured on the reference, relief that stays fixed when the camera zooms (no "boiling"),
  sea in depth terraces, serif labels laid on the map, and labels only for the countries in the story. Labels are
  decided once per shot, fade in and out, stay inside their country and out of the blurred band.
- **Conflict layer**: countries by side, front lines that sweep a country or advance with real data (DeepStateMap
  for Ukraine), disputed territories, 3D attack arrows, pulsing targets, radars, hatched zones (disputed areas,
  guerrilla zones), and a focus mask that darkens the rest of the world.
- **Routes and trade**: animated routes with 3D aircraft, drones and missiles oriented to their heading; maritime
  traffic (tankers, container ships, bulk carriers) in both directions of a corridor; submarine cables, pipelines,
  straits and military bases from OpenStreetMap.
- **Data graphics**: 3D columns, bar charts, archive photos in an old-TV, paper or clean frame.
- **Documentary camera**: chained shots (establish, push in, orbit, drift, follow route, pull out) on a continuous,
  speed-limited trajectory.
- **Styles**: atlas, *Earth at night* (NASA Black Marble city lights with animated blackouts), dramatic night,
  satellite and streets (optional, online), with depth of field, vignette, warm grade and route glow.

<table>
<tr>
<td width="50%"><img src="docs/img/plantilla-frente-16x9.jpg" alt="Front-line template: Ukraine front advancing, shot by shot"></td>
<td width="50%"><img src="docs/img/escenarios-muestra-bloqueo-taiwan.jpg" alt="Taiwan blockade scenario with 3D ships and aircraft of each side"></td>
</tr>
<tr>
<td align="center"><sub>Front-line template, frame by frame</sub></td>
<td align="center"><sub>Taiwan blockade: real 3D units of each side</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/malaca.gif" alt="Maritime traffic through the Strait of Malacca"></td>
<td width="50%"><img src="docs/img/guerra-fria-1991.gif" alt="The Cold War in 1991: bloc colours changing as the USSR dissolves"></td>
</tr>
<tr>
<td align="center"><sub>Shipping lanes through the Strait of Malacca</sub></td>
<td align="center"><sub>Cold War 1991: bloc colours fade as the USSR dissolves</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/rutas-cables-mundo.jpg" alt="Submarine cables named in OpenStreetMap"></td>
<td width="50%"><img src="docs/img/tierra-de-noche.jpg" alt="Earth at night style: Venezuela blackout"></td>
</tr>
<tr>
<td align="center"><sub>Submarine cables from OpenStreetMap</sub></td>
<td align="center"><sub><i>Earth at night</i>: city lights and blackouts</sub></td>
</tr>
<tr>
<td colspan="2"><img src="docs/img/relieve-antes-despues.jpg" alt="Relief before and after: fixed engraved relief"></td>
</tr>
<tr><td colspan="2" align="center"><sub>Fixed engraved relief (right) instead of relief that shimmers while zooming (left)</sub></td></tr>
</table>

### Scenarios home

The home screen is a thematic gallery of ready-to-open pieces. Each scenario comes in 16:9 and 9:16, with Spanish and
English titles, a thesis, its sources and its known gaps, and a **Create video ES / EN** button.

- **20 scenarios** today, from *The world in 2026* and *Taiwan blockade* to *The Cold War, 1991* and *The railway from
  1825 to today*, plus the historic battles and supply chains, grouped in **8 themes**: current geopolitics, front lines
  and defence, Cold War, history and world wars, historic battles, railways and transport, supply chains, map eras and
  cities.
- **Instant search in Spanish and English** by title, place, theme and year, and **filters** by theme, era, format and
  language.
- A **detail panel** per scenario: sources, warnings ("approximate borders", data gaps) and one-click opening in the
  editor.

<img src="docs/img/escenarios-busqueda-en.gif" alt="Scenarios home in English: typing &quot;railway&quot; ranks the two railway scenarios first and highlights the match" width="100%">
<img src="docs/img/inicio-escenarios/en-claro-1920-3-filtrada.png" alt="Scenarios home: one-click era presets under More filters" width="100%">

### History: eras, battles and armies

- **Historical basemaps**: borders and names from 3000 BC to 2026 (plus a Palaeolithic coastline), with an engraved
  look before 1900, a large year label and an animated cross-fade between years. The *Historical layer* panel accepts a
  free year or an era by name, and can be drawn as a political map, borders only or an overlay. Exposed to Claude as
  the MCP tools `epoca` and `capa_historica`.
- **Battles at their real place**: Cannae, Gaugamela, Hastings, Waterloo, Marathon, Zama, Agincourt and Austerlitz,
  with real land cover (ESA WorldCover), rivers and villages (OpenStreetMap), a locator map and globe, Wikidata IDs,
  and an explicit *approximate location* label where the site is uncertain. Figures from classical sources carry "≈".
  MCP tool: `batalla_historica`.
- **Period armies by prompt**: 3D period pieces (antiquity, middle ages, early modern, standards) tinted with each
  side's colour, placed with `ejercito_de_epoca`.
- **Bloc colours**: communist crimson and Western blue with three shades each; Russia leaves red on 26-12-1991.

<table>
<tr>
<td colspan="2"><img src="docs/img/plantilla-batalla-historica-16x9.jpg" alt="Cannae, 216 BC, in the Historic battle template"></td>
</tr>
<tr><td colspan="2" align="center"><sub>Cannae, 216 BC: envelopment, period armies and figures from Polybius and Livy marked "≈"</sub></td></tr>
<tr>
<td width="50%"><img src="docs/img/batallas-lugar.jpg" alt="Battles on their real terrain with rivers and villages"></td>
<td width="50%"><img src="docs/img/epoca-muestra-16x9-grabado.jpg" alt="Historical basemap in engraved style"></td>
</tr>
<tr>
<td align="center"><sub>Battles on their real ground (land cover, rivers, villages)</sub></td>
<td align="center"><sub>Historical basemaps, engraved style</sub></td>
</tr>
</table>

### Supply chains

A reusable **supply-chain template**: each chain is a JSON file of stages, nodes and flows, and every node carries a
place, a Wikidata ID, a 3D piece, its role and **its source**. Anything without a source is not drawn and is reported
back as `sin_pintar` ("not painted").

- **15 chains**, each in 16:9 and 9:16, Spanish and English: semiconductors (TSMC), the iPhone, coffee, uranium,
  Cameco (CCJ), NVIDIA, copper, oil (Ghawar → Ras Tanura → Hormuz), Broadcom, Google, Meta, Microsoft, Starship,
  Tesla and Optimus.
- **Every figure is checked on a live primary page** (SEC filings, USGS, WNA, EIA, company sites) with the URL, the
  date consulted and a short verbatim quote; what cannot be confirmed is left out (`sin_pintar`). Flows the sources
  do not state are labelled as illustrative.
- **Pins stay on their real places**: a test fails if any pin ends up more than one pictogram (60 px) from its true
  position in any shot.
- Stage-by-stage links, highlighted countries, arcing flows with a vehicle (ship, plane, train, truck, cable),
  stage legend and sourced figures.
- **Level of detail by zoom**: at world or region scale a node is an atlas pictogram; at city scale it blends into
  its detailed 3D piece (chip fab, container ship, mine, data centre, terminal).
- **Diagram mode** without a map, e.g. *How a chip is made*, after ASML.
- Its own **Chains** tab, and the MCP tool `cadena_de_valor` (list, open by id, or build a new chain from data).

<table>
<tr>
<td width="50%"><img src="docs/img/cadena-iphone-en.gif" alt="iPhone supply chain in English, 16:9: supplier pictograms on the world map, then a zoom to the 3D factory"></td>
<td width="50%"><img src="docs/img/cadenas-valor.jpg" alt="Chips, iPhone and coffee chains: editor, renders and diagram mode"></td>
</tr>
<tr>
<td align="center"><sub>The iPhone chain (English, 16:9): pictograms on the map, then the zoom to the 3D factory</sub></td>
<td align="center"><sub>The three pilot chains in the editor, 16:9, 9:16 and diagram mode</sub></td>
</tr>
<tr>
<td colspan="2"><img src="docs/img/cadenas-piezas-antes-despues.jpg" alt="Supply-chain 3D pieces before and after the detail pass"></td>
</tr>
<tr><td colspan="2" align="center"><sub>Detailed supply-chain pieces: fab, container ship, aircraft, mine, data centre, terminal</sub></td></tr>
<tr><td colspan="2"><img src="docs/img/cadenas-valor-lote2.jpg" alt="Uranium, Cameco, NVIDIA and copper chains: editor and ES/EN renders"></td></tr>
<tr><td colspan="2" align="center"><sub>Uranium, Cameco (CCJ), NVIDIA and copper: editor and ES/EN renders in 16:9 and 9:16</sub></td></tr>
</table>

### Historic railways 1804–2026

**Railways 1800–2000 layers** (Editor → Thematic layers): a year slider (1800–2000) with era buttons (1830, 1870, 1914,
1945, 2000) and ▶ to advance the year during the video filters every layer at once; the legend reads *Railways in
1914*. Two subgroups are kept visually apart: **exact, section by section** (solid lines: Great Britain, the United
States 1826–1916, Galicia and Austrian Silesia 1847–1914) and **open, line-level dates on today's route** (dashed:
Japan, Germany, France, Italy, Spain; Wikidata opening dates + OpenStreetMap geometry, ODbL). Regions without a free
dated source are listed in the panel as visible gaps.

<img src="docs/img/ferrocarriles-1800-2000.jpg" alt="Railways 1800–2000 layers: editor and renders in 1830, 1870, 1914, 1950 and 2000, ES and EN" width="100%">

- **Dated networks**: Great Britain 1825–1846 (built on the open 1851 network, CC BY), the United States 1826–1911
  (Jeremy Atack's historical GIS), today's network (Natural Earth) and **high-speed lines 1964–2026** with official
  opening dates.
- **Milestones with a source**, from Trevithick's Penydarren locomotive (1804) and the Stockton & Darlington (1825)
  to today.
- **28 period 3D pieces** (1804–2026), each with its period, measurements and a cited visual reference (museum or
  Wikimedia Commons).
- Two scenarios: *The birth of the railway 1804–1846* and *The railway from 1825 to today*, in 16:9 and 9:16, ES/EN.
- **Chile and the Trans-Siberian, section by section** (dashed, open layer): four Chilean lines dated by Wikidata
  (Tacna–Arica 1856, Arica–La Paz 1913, Longitudinal Norte 1914, Rucapequén–Concepción 1916) and the Trans-Siberian
  cut into dated sections from Omsk–Ob (1895) eastwards, each with its first-traffic and permanent-service year
  (Russian Wikipedia construction table, CC BY-SA 4.0; OpenStreetMap route, ODbL).
- **Canada 1836–1990**: 1,418 dated segments with construction *and* abandonment year, from the University of Toronto
  Cartography Office's *Historical Canadian Railroads* (Borealis, DOI
  [10.5683/SP2/UCCFVQ](https://doi.org/10.5683/SP2/UCCFVQ)).
  > ⚠️ **Non-commercial licence.** This layer is **CC BY-NC-SA 4.0**: do not use it in commercial or monetised videos
  > without permission from the University of Toronto, and share derivatives under the same licence. The panel shows
  > a *Non-commercial licence (NC)* warning under the layer title and the video credit names the source and licence.
  > It is the only NC source in the project, added as a documented exception; every other NC/ND source stays blocked.
- Where no free, dated GIS exists (e.g. German states and France before 1846), lines are **not drawn**; the gaps are
  listed in [docs/ferrocarriles/FUENTES.md](docs/ferrocarriles/FUENTES.md).

<table>
<tr>
<td colspan="2"><img src="docs/img/ferrocarril-1825-hoy-en.gif" alt="The railway from 1825 to today in English: a moment of each shot as the network grows from 1825 to 2026" width="100%"></td>
</tr>
<tr><td colspan="2" align="center"><sub><i>The railway from 1825 to today</i> (English, 16:9): the network growing, shot by shot, to 2026</sub></td></tr>
<tr>
<td colspan="2"><img src="docs/img/ferrocarriles-escenario-mundo.jpg" alt="The railway from 1825 to today, 16:9 and 9:16"></td>
</tr>
<tr><td colspan="2" align="center"><sub><i>The railway from 1825 to today</i>, 16:9 and 9:16</sub></td></tr>
<tr>
<td colspan="2"><img src="docs/img/ferrocarriles-detalle-antes-despues.jpg" alt="Railway 3D pieces before and after the detail pass, each next to its reference photo"></td>
</tr>
<tr><td colspan="2" align="center"><sub>3D locomotives and trains 1851–2026 next to their reference photos</sub></td></tr>
<tr>
<td colspan="2"><img src="docs/img/ferrocarriles-canada-1915.jpg" alt="Canada's railways in 1915 from the University of Toronto dataset, with the CC BY-NC-SA 4.0 credit at the bottom"></td>
</tr>
<tr><td colspan="2" align="center"><sub>Canada in 1915 (University of Toronto, <b>CC BY-NC-SA 4.0, non-commercial</b>): the credit line goes into the video</sub></td></tr>
</table>

### Internet 1850–2026

**Internet layers** (Editor → Thematic layers), with the same year slider: submarine telegraph trunk cables 1851–1903,
ARPANET 1969–1977 and submarine fibre 1988–2025, each dated and cited, with year labels on the main cables and a
legend in the video (*Network in 1902*). Cable routes are schematic, drawn along sea corridors between the landing
points the source names.

- **ARPANET nodes 1969–1977** from BBN's *ARPANET Completion Report* (public domain): the four nodes of December 1969,
  then the dated maps of 1974–1977 (figs. 12–15) with 20 new nodes and dated closures.
- **ARPANET links of December 1969 and June 1970** (figs. 5–6), drawn only where the figure reads without doubt.
- **11 fibre trunk cables outside the Atlantic**, each with its year and source: TPC-5CN, FLAG, Southern Cross,
  SEA-ME-WE 3, 4 and 5, APCN 2, Unity, FASTER, AAE-1 and 2Africa.
- Listed as gaps in the panel: ARPANET 1978–1983 and later links, the hundreds of other fibre cables, real cable routes
  and data centres ([docs/internet/FUENTES.md](docs/internet/FUENTES.md)).

<img src="docs/img/internet-arpanet-1975.jpg" alt="ARPANET in 1975 over the United States: BBN nodes as red dots, with the legend Network in 1975" width="100%">


### 3D catalogue

**688 3D pieces**, all built in the browser with Three.js from the public measurements of each class (no model files
needed). Asked for with a country, a piece comes in that country's camouflage, roundels and flag. Helicopter rotors
and drone propellers spin; aircraft, drones and missiles fly along their route.

| Family | Pieces | Family | Pieces |
|---|---:|---|---:|
| Aircraft | 38 | Period armies and standards | 30 |
| Helicopters | 16 | Historic railways | 35 |
| Drones | 17 | Generic (side colour) | 12 |
| Armour and tanks | 79 | Merchant ships, energy, transport | 33 |
| Warships | 53 | City, technology and space (incl. rockets, pads, ISS) | 49 |
| Submarines | 25 | Urban kit | 49 |
| Missile launchers | 27 | Monuments | 60 |
| Missiles | 50 | One landmark per city | 80 |
| Air defence | 32 | Technical objects | 3 |
| | | **Total** | **688** |

Full table with origin, operators and real measurements: [docs/CATALOGO-3D.md](docs/CATALOGO-3D.md). Claude finds
pieces by name, key or synonym ("Kheibar", "Iron Dome", "Japanese F-35", "Eiffel Tower") with `buscar_modelos_3d`,
and a country's real arsenal with `arsenal_de_pais`.

<table>
<tr>
<td width="50%"><img src="docs/img/catalogo-3d-giro.gif" alt="F-35 rotating, built in the browser"></td>
<td width="50%"><img src="docs/img/arsenal-aviones-occidente.jpg" alt="Western combat aircraft in the catalogue"></td>
</tr>
<tr>
<td align="center"><sub>Every piece is built in the browser from real measurements</sub></td>
<td align="center"><sub>Western combat aircraft with national markings</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/combate-ciudad-salva-tel-aviv.gif" alt="Missile salvo and interception over a 3D city"></td>
<td width="50%"><img src="docs/img/starship-mision.gif" alt="Full Starship mission with tracking camera"></td>
</tr>
<tr>
<td align="center"><sub>Attacks and interception over a 3D city</sub></td>
<td align="center"><sub>A full Starship mission with a tracking camera</sub></td>
</tr>
</table>

### Objects: take any piece apart

The **Objects** tab turns any piece into an explainer: take it apart, X-ray it, name its parts and record the video.
It has three modes.

- **3D catalogue**: any of the 688 pieces in an exploded view (slider or *Take apart*), with **X-ray**, a choice of
  look and a chip per **assembly** with its part count; click a part or an assembly to light it up and name it, then
  **Record video** in 16:9 or 9:16 (WebM, saved to Downloads). Assemblies carry the real names of each system, checked
  against public sources: the M1A2 Abrams (TUSK side skirts, AGT1500 engine deck, M256 120 mm gun, CITV…), the
  F-16 Block 70, the Arleigh Burke, the F-35, the Patriot (M903 launcher and AN/MPQ-65 radar), Iron Dome (launcher and
  EL/M-2084 radar), the USS Gerald R. Ford and Starship + Super Heavy (with its Raptor engines), all in English and
  Spanish.
- **Anatomy exact**: the 35 historic railway pieces, the 3 technical objects and Starship + Super Heavy, the Abrams,
  the F-16 and the Arleigh Burke redrawn as true isometric figures, where every primitive of the 3D model becomes a
  solid of the Anatomy kit at its real size. Hover to take it apart, arrows go assembly by assembly, Escape
  reassembles; *To the map* drops the piece into a project.
- **Anatomy figures**: ready-made Anatomy figures (Raptor 2 engine on its test stand, desk computer, arcade cabinet, ripple tank, dial indicator, push button) in **13 styles**:
  Original, Blueprint, Caspian night, Sepia atlas, Neon tech, Industrial steel, Editorial, X-ray, Military olive,
  Nuclear energy, Ink engraving, MacroWise brand and Pastel.

**Technical objects** (new family): a **PWR reactor pressure vessel** (Westinghouse 4-loop) in cutaway, a **GeForce
RTX 2080** graphics card (TU104 GPU) and a **Tesla Optimus Gen 2** humanoid, drawn as a schematic. Figures are checked
against NRC, MIT, NVIDIA and other cited sources; whatever is a proportion from photos is labelled as such.

> **Credit.** *Anatomy exact* and *Anatomy figures* are built with the **Anatomy kit** by
> [wheresryan22](https://github.com/wheresryan22/anatomy) (MIT licence), copied unchanged into
> [src/anatomy-kit](src/anatomy-kit) with its [licence](src/anatomy-kit/LICENSE).

<table>
<tr>
<td width="50%"><img src="docs/img/objetos-catalogo-3d.jpg" alt="Objects tab, 3D catalogue mode: Stephenson's Rocket with its assembly chips and the Record video button"></td>
<td width="50%"><img src="docs/img/objetos-vasija-pwr.jpg" alt="Anatomy exact: PWR reactor pressure vessel taken apart into its 11 named assemblies"></td>
</tr>
<tr>
<td align="center"><sub>3D catalogue: assemblies, X-ray and recording</sub></td>
<td align="center"><sub>Anatomy exact: a PWR vessel taken apart, 11 named assemblies</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/objetos-abrams-conjuntos.jpg" alt="Anatomy exact: M1A2 Abrams with its 15 real assembly names"></td>
<td width="50%"><img src="docs/img/objetos-anatomy-figuras.jpg" alt="Anatomy figures: Raptor 2 engine on its test stand with the 13 style buttons"></td>
</tr>
<tr>
<td align="center"><sub>The Abrams with the real names of its assemblies</sub></td>
<td align="center"><sub>Anatomy figures in 13 styles</sub></td>
</tr>
</table>

### Cities

**100 cities** in 2D and 3D: "map of Paris" or "Tokyo in 3D at night" drops from the atlas to real streets.
2D street plans and 3D buildings come from OpenStreetMap, with facades with windows, shaped roofs, real sun shadows,
golden hour and night, street life (traffic, pedestrians, trees, water) and each city's landmarks. MCP tool: `ciudad`.

<img src="docs/img/ciudad-pro-paris-noche.jpg" alt="Paris in 3D at night" width="100%">

### Space missions: from the launch pad to orbit

A Starship mission is one continuous shot from the ground to the International Space Station, with no cut:

- **Launch and ascent** from any place on Earth (the pad is set into the real terrain, with real sun shadows), with
  flight telemetry (time, speed, altitude) computed from a physical model anchored to SpaceX test flights.
- **Hot staging and the Super Heavy return**: boostback, re-entry, landing burn and the catch by the tower arms — in
  every Starship launch, as in the real flights.
- **From the map to orbit with one camera**: the map pulls away from the tower, hands over to a real 3D Earth (NASA
  Blue Marble, the day's clouds, city lights, physically based atmosphere) and flies to the ship until engine
  cut-off and orbital insertion at ~27 600 km/h.
- **Rendezvous and docking** with the ISS following NASA's approach (R-bar arrival, 200 m keep-out sphere, docking
  at the Harmony port), with the real star catalogue (Yale BSC5) behind it.
- Each version is checked by an automatic **delivery judge** that vetoes cuts, jumps in scale, unreadable text, washed
  or burnt colour, flames without a white core and more, against measured real references.

<img src="docs/img/espacio-mision-en.jpg" alt="A Starship mission in one shot: launch, booster catch, climb from the map to orbit, and docking with the ISS" width="100%">

### Map styles

Sixteen styles, all with real data underneath (relief, bathymetry, land cover, OpenStreetMap), switchable at any time
with `configurar_estilo`:

| Style | Looks like |
|---|---|
| 3D Atlas (geopolitical) | The default documentary atlas: fixed engraved relief, terraced sea, serif labels |
| Documentary (paper) | Printed paper map with soft relief |
| Geopolitical (relief) | Strong relief for borders and front lines |
| Realistic (mountains) | Natural colours with sharp 30 m terrain shading |
| Classic hypsometric | Altitude tints, like a school atlas |
| Land cover | ESA WorldCover forests, crops, cities and wetlands |
| Engraving (old paper) | 19th-century engraved relief, hatched line by line |
| Minimal | Clean grey cartography (Positron-like) |
| Streets (OSM) | OpenStreetMap street map |
| Satellite | Sentinel-2 cloudless imagery |
| Real Earth (Blue Marble) | NASA Blue Marble colours |
| Hyperreal | Satellite photo with living water, real seafloor (GEBCO), waves and sun glint |
| Night | Moonlit Earth |
| Earth at night (lights) | NASA Black Marble city lights, refined with street and building data |
| Dramatic night | Sodium-orange city lights with white office cores, as in the 2013 ISS photos of New York |
| Video game (strategy) | Strategy-game look |

<img src="docs/img/estilos-16-en.jpg" alt="The same place (Marseille) in the 16 map styles" width="100%">

### Video output

- **Formats**: 16:9 and Reel 9:16 (with the app-UI safe zone respected), plus 4K, 9:16 4K, 4:5, 1:1 and 4:3. `cambiar_formato`
  reframes a 16:9 project for 9:16 by focus.
- **Video language ES / EN**, independent of the interface language: map names and every on-screen text follow it.
- **Burned-in subtitles** (`subtitulos`): `.srt` and `.vtt` synced to the shots, ≤ 42 characters per line, ≤ 2 lines,
  no overlaps; burned on a legible plate placed clear of legends (16:9) or in the free band under the legend (9:16).
- **Background rendering** with the GPU and hardware encoder, a 720p **draft** mode, a render queue and batches
  (`generar_lote`).
- **Output folder**: one folder per map with `Title · version 1.mp4`, `version 2`… and the project file. By default
  it is the `salidas/` folder inside Electric Eye (on Windows, `D:\Electric Eye (Carpeta Madre)\Salidas` when a D:
  drive exists). Choose another one with `electric-eye.config.json` (`{"salidas": "/path/to/videos"}`), the
  `EE_SALIDAS` variable or the `carpeta_de_salida` tool. If the folder cannot be written, it falls back to the local
  one and says so.

<img src="docs/img/subtitulos-hoja.jpg" alt="Burned-in subtitles in 16:9 and 9:16, in English and Spanish" width="100%">

### Claude chat and MCP tools

The chat panel runs Claude Code in non-interactive mode against the Electric Eye MCP server
([`servidor/mcp.mjs`](servidor/mcp.mjs)). The same server can be connected to the Claude desktop app or to Claude Code
(see [docs/USO-AVANZADO.md](docs/USO-AVANZADO.md)). A **Templates** menu fills the chat with editable requests
(attack from X on Y, naval deployment, front line, city at night, Starship launch, historic battle…), each in 16:9 and
9:16.

<details>
<summary><b>All MCP tools (51)</b></summary>

| Area | Tools |
|---|---|
| Project | `nuevo_proyecto`, `abrir_proyecto`, `guardar_proyecto`, `ver_estado`, `escribir_plan`, `configurar_estilo`, `cambiar_formato`, `guia_de_direccion` |
| Places and data | `buscar_lugar`, `medir`, `buscar_infraestructura`, `buscar_bases`, `frente_con_datos`, `dato_con_fuente` |
| Camera | `poner_camara`, `planos_de_camara` |
| Elements | `anadir_elementos`, `editar_elemento`, `borrar_elementos`, `listar_capas`, `anadir_capa`, `animar_capa`, `buscar_modelos_3d`, `arsenal_de_pais` |
| Templates | `plantillas_de_pedido`, `plantilla_reel`, `cadena_de_valor`, `ciudad` |
| History | `epoca`, `capa_historica`, `batalla_historica`, `ejercito_de_epoca` |
| People | `ficha_lider`, `ficha_emblema`, `hoja_lideres`, `buscar_personaje`, `anadir_personaje`, `recortar_vidas` |
| Review | `vista_previa`, `hoja_de_contactos`, `revisar_proyecto`, `revisar_video` |
| Output | `subtitulos`, `exportar_png`, `exportar_video`, `estimar_render`, `estado_exportacion`, `esperar_render`, `ver_encargo`, `cola_de_render`, `generar_lote`, `carpeta_de_salida` |

</details>

### Quality gate

The chat acts as a director coordinating four roles: scriptwriter, fact-checker, camera operator and quality control
([docs/AGENTES.md](docs/AGENTES.md)). Each version is scored 1–10 on colour, resemblance to the reference,
professionalism, whether it answers the brief and economy, plus a director's grade 0–10 and three to-dos for the next
version. It exports when everything is ≥ 8 (or after three rounds). `revisar_proyecto` blocks, among others:

- **overlapping text**: no text may cover another (e.g. a title over a map label) — a blocking error;
- **reading time**: every text must stay on screen for at least 3 s;
- clipped labels, and **figures without a registered source**.

`revisar_video` then checks the rendered MP4 (jumps, shimmering relief, glare) and returns every frame on contact sheets. Say "do it fast" or "draft" to skip
the team: one version, one fix only if the review sees a visible defect.

### Data you can trust

No on-screen figure comes from memory. `dato_con_fuente` fetches a figure from an open API (World Bank, Wikidata, EIA,
R4V, UNHCR) and returns value, source and date; the reviewer blocks a figure without one. Front lines come from
DeepStateMap, with an open-licence series as a cross-check ([docs/FUENTES-FRENTE-UCRANIA.md](docs/FUENTES-FRENTE-UCRANIA.md)).
Supply-chain nodes, railway lines, milestones and battle sites each carry their source, and what has none is left out
and listed as a gap.

## Quick start

**Windows (recommended)**

1. Download the project (**Code → Download ZIP**) and unzip it to `D:\electric-eye`, or clone it.
2. Double-click **`Instalar Electric Eye.bat`**. It installs what is missing (Node.js, dependencies), connects Claude
   and creates the **Electric Eye** desktop icon.
3. Open **Electric Eye** from the icon. The chat is on the right: write your piece.

The icon checks for updates every time it opens.

**Any system (manual)**

Requires Node.js 20+ and Chrome or Edge.

```bash
git clone --depth 1 https://github.com/creavity-eye/Electric_Eye.git   # --depth 1: skips the long history
cd Electric_Eye
npm install
npm run iniciar
```

The editor opens at `http://127.0.0.1:5174`. Keep that tab open: it is where videos render. The **● Claude**
indicator turns green when the chat is connected. You need **Claude Code** signed in with your Claude account, or an
`ANTHROPIC_API_KEY`. A graphics card speeds up rendering a lot. To use the tools from the Claude desktop app instead,
register `servidor/mcp.mjs` as an MCP server ([docs/USO-AVANZADO.md](docs/USO-AVANZADO.md)).

**Hyperreal style: seafloor data (optional, one command)**

```bash
npm run preparar-hiperreal            # add --borrar-crudo to delete the 7.5 GB source file when done
```

Downloads the official GEBCO_2025 grid (7.5 GB, public domain) and builds the bathymetry tiles the **Hyperreal**
style uses (z0–7, ~0.7 GB). It shows progress and can be resumed: if it stops, run it again. Needs Python 3 (it installs
numpy, h5py and Pillow if missing) and ~8.5 GB free while it runs. Time: 10–40 min download + ~25 min processing.
Data go to `datos-grandes/` next to the code (ignored by git) or to the folder in `EE_DATOS_GRANDES`. Without them the
style still works, with the photo's own sea. Spanish details in [docs/MAPA-HIPERREAL.md](docs/MAPA-HIPERREAL.md).

## Example prompts

```text
With Electric Eye, make a 20-second 16:9 piece about the war in Iran. Title: 'IRAN AT WAR', subtitle 'Missiles,
drones and the Strait of Hormuz'. Focus on Iran, Iran in orange and Israel in green. Camera: establish over the Middle
East, push in to Iran, slow orbit over the Persian Gulf, pull out at the end. Show missiles and Shahed drones flying
from Iran towards Israel, a US carrier and two destroyers in 3D in the Arabian Sea, and 3D tanker traffic through
Hormuz. No figures. Video in English. Review with previews and export it.
```

```text
Open the iPhone supply chain in 9:16, video in English, and export it with burned-in subtitles.
```

```text
The Battle of Waterloo at its real location, 16:9, with period armies for each side. Then the Reel version.
```

**Formula**: format and length · topic · title and subtitle · sides and colours · camera shots · what appears, in
order · "review with previews and export it". Afterwards: *"now the Reel version"*.

## Architecture

```mermaid
flowchart LR
  U([You]) -- prompt --> C[Editor chat]
  C -- Claude Code + MCP --> M[electric-eye MCP server]
  M -- commands --> P[Local bridge :5175]
  P --> E[Editor :5174<br/>MapLibre + Three.js]
  E -- previews --> M
  E -- job --> R[Background render<br/>Edge/Chrome with GPU]
  R --> Q{Quality check}
  Q -- ok --> S[(Salidas/*.mp4)]
  Q -- issues --> C
```

| Path | Role |
|---|---|
| `servidor/mcp.mjs` | MCP server: the tools Claude directs with |
| `servidor/guia-de-direccion.md` | Directing rules Claude reads (colours, pacing, camera, formats) |
| `servidor/chat.mjs` · `servidor/render.mjs` | Editor chat (Claude Code, non-interactive) · background GPU render |
| `servidor/cadenas.mjs` · `servidor/subtitulos.mjs` | Supply-chain template · subtitle generation |
| `src/galeria.ts` · `src/galeria-catalogo.ts` | Scenarios home: themes, search, filters |
| `src/capas.ts` · `src/camara.ts` · `src/estilos.ts` | Project → map layers · continuous camera path · measured styles |
| `src/modelos3d.ts` · `src/catalogo3d.ts` | 3D pieces (Three.js layer in MapLibre) · the 688-piece catalogue |
| `src/exportar.ts` | Deterministic render, MP4 encoding and quality check |

Same project file (`.mapa.json`) + same version = same video on another machine: data, relief, fonts and models ship
in the repository and the render is deterministic ([docs/REPRODUCIBILIDAD.md](docs/REPRODUCIBILIDAD.md)). The same
*prompt* may give a different piece, because Claude does not always answer the same way.

## Data sources and licences

| Data | Source | Licence |
|---|---|---|
| Countries, borders, cities, rivers, bathymetry, today's railways | [Natural Earth](https://www.naturalearthdata.com) | Public domain |
| Relief and 3D terrain | Terrarium (Mapzen) on [AWS Open Data](https://registry.opendata.aws/terrain-tiles/) | Open, with attribution |
| Night lights | NASA Black Marble (VIIRS) via NASA GIBS | NASA data, free with attribution |
| Satellite (optional, online) | Sentinel-2 cloudless by [EOX](https://s2maps.eu) | CC BY 4.0 |
| Streets, cities, cables, pipelines, bases, battle-site rivers and villages | OpenStreetMap (via OpenFreeMap / Overpass) | ODbL |
| Land cover (styles and battles) | ESA WorldCover 2021 | CC BY 4.0 |
| Seafloor (Hyperreal style) | [GEBCO_2025](https://www.gebco.net) grid; NOAA NCEI ETOPO 2022 as fallback | Public domain |
| Built-up volume for city lights at night | GHSL GHS-BUILT-V R2023A (European Commission JRC) | CC BY 4.0 |
| 3D Earth from orbit | NASA Blue Marble and Black Marble, NASA GIBS (VIIRS) for the day's clouds | NASA data, free with attribution |
| Stars | Yale Bright Star Catalogue (BSC5) | Public domain |
| Satellites | CelesTrak orbital elements (Dr. T.S. Kelso) | Free with attribution |
| Historical borders, Palaeolithic coast and ice | See [docs/epocas/FUENTES.md](docs/epocas/FUENTES.md) (incl. ETOPO 2022, PaleoMIST CC BY 4.0) | Per source |
| Railways | 1851 GB network (UK Data Service, CC BY), J. Atack US railroads GIS (cited as requested), official high-speed dates, Wikidata + OpenStreetMap open lines (CC0 / ODbL), Trans-Siberian sections (ru.wikipedia, CC BY-SA 4.0) | [docs/ferrocarriles/FUENTES.md](docs/ferrocarriles/FUENTES.md) |
| Canada railways 1836–1990 | University of Toronto, *Historical Canadian Railroads* (DOI 10.5683/SP2/UCCFVQ) | **CC BY-NC-SA 4.0 — non-commercial** |
| Internet | BBN *ARPANET Completion Report* (public domain); cable years and landings from Wikipedia | [docs/internet/FUENTES.md](docs/internet/FUENTES.md) |
| Isometric figures | [Anatomy kit](https://github.com/wheresryan22/anatomy) by wheresryan22 | MIT |
| Ukraine front | DeepStateMap; open series for cross-check | [docs/FUENTES-FRENTE-UCRANIA.md](docs/FUENTES-FRENTE-UCRANIA.md) |
| Live figures | World Bank, Wikidata, EIA, R4V, UNHCR APIs | Per source |
| Fonts | Google Fonts (Oswald, Inter, Noto Sans, Cinzel, EB Garamond, Tinos…) | SIL OFL |
| Libraries | MapLibre GL JS (BSD-3), Three.js (MIT), Mediabunny (MPL-2.0), MCP SDK (MIT), Playwright (Apache-2.0) | As stated |

The 3D models are original geometry made for this project. Natural Earth draws one version of disputed borders; flag
it on screen when the border is the topic. Full list: [docs/CREDITOS.md](docs/CREDITOS.md) and
[public/ATRIBUCIONES.md](public/ATRIBUCIONES.md).

## Roadmap

From [docs/ROADMAP.md](docs/ROADMAP.md) (Spanish), high level:

- **Supply chains, phase 2**: uranium, mining, commodities, NVIDIA, Broadcom, Meta, Microsoft, Google, Starship and
  Tesla — each only with sourced data.
- **Army movements and clashes** on the map, before phase 2.
- **English, part 2**: real translation of every per-language text.
- **Video-game style, phase 2**.
- **Phase 2 production (quick videos)**: cloud rendering, voice-over, music, word-level subtitles, publishing and
  metrics on top of the existing batch generator.
- Remaining data gaps: dated open GIS for German, French and Russian railways; Donbas 2014–2022; some official figures
  still only in the press.

## Documentation

- [Advanced use](docs/USO-AVANZADO.md): manual install, connecting the Claude app, hand editing, shortcuts
- [Directing guide](servidor/guia-de-direccion.md): every element and its fields
- [3D catalogue](docs/CATALOGO-3D.md) · [Agent team](docs/AGENTES.md) · [Reproducibility](docs/REPRODUCIBILIDAD.md)
- [Electric Eye and CaspianReport](docs/CASPIAN-REPORT.md) · [Reference style sheet](referencias/caspian-report-ficha.md)
- [Credits and licences](docs/CREDITOS.md) · [Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md) · [Dated release notes (ES)](docs/CHANGELOG.es.md)

Most in-depth documents are in Spanish.

**Your own 3D models**: put `.glb` files in `public/modelos/` and list them in `public/modelos/lista.json`
(`{"tanque": {"archivo": "my-tank.glb", "giro": 0}}`); they replace the built-in model of the same name. CC0 sources:
Kenney and Quaternius.

## License

Code under the [MIT License](LICENSE) © 2026 MacroWise. Data, fonts and libraries keep their own licences
([docs/CREDITOS.md](docs/CREDITOS.md)).
