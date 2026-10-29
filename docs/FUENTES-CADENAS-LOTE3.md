# Fuentes de las cadenas de valor — lote 3 (petróleo, Broadcom, Google, Meta)

Cada eslabón, cifra y flujo de `public/cadenas/petroleo.json`, `broadcom.json`, `google.json` y `meta.json` se comprobó
leyendo la página real con `curl` el **29 oct 2026**. Lo que no se pudo confirmar se quitó (no se pinta). Las coordenadas
son las del lugar real (sede o dirección de la fuente; Ghawar y Ras Tanura, coordenadas de sus fichas en Wikipedia).

## Verificado: URL · fecha consultada · cita textual breve

| Cadena | Dato | URL | Consultada | Cita textual |
|---|---|---|---|---|
| Petróleo | Ghawar, mayor campo convencional; 58,32 mil M bbl de reservas (estimadas) | saudipedia.com/en/ghawar-oil-field | 2026-10-29 | «the largest conventional oil field in the world»; «Its reserves are estimated at 58.32 billion barrels» |
| Petróleo | Ras Tanura: refinería de 550 000 b/d y terminal de embarque | meed.com/aramco-shuts-ras-tanura-refinery-following-drone-strike (2 mar 2026) | 2026-10-29 | «a refining capacity of 550,000 barrels a day (b/d)»; «exported from the nearby Ras Tanura shipping terminal» |
| Petróleo | Ormuz: 20 M b/d en 2024; Arabia Saudí 38 % del crudo | eia.gov/todayinenergy/detail.php?id=65504 (16 jun 2025) | 2026-10-29 | «In 2024, oil flow through the strait averaged 20 million barrels per day»; «Saudi Arabia accounted for 38% of total Hormuz crude flows» |
| Petróleo | Destinos: China, India, Japón, Corea del Sur = 69 % | eia.gov/todayinenergy/detail.php?id=65504 | 2026-10-29 | «China, India, Japan, and South Korea were the top destinations … a combined 69% of all Hormuz crude oil and condensate flows in 2024» |
| Broadcom | Sede en Palo Alto; ingresos 63 887 M$; software 42 % | sec.gov 10-K FY2025 (avgo-20251102.htm, 18 dic 2025) | 2026-10-29 | «We are headquartered in Palo Alto, California»; «Total net revenue $ 63,887»; «Infrastructure software 42» |
| Broadcom | TSMC fabrica ~95 % de sus obleas | mismo 10-K | 2026-10-29 | «approximately 95% of the wafers manufactured by our CMs were produced by TSMC» |
| Broadcom | Encapsulado y prueba: TSMC, ASE, Foxconn, Amkor, SPIL | mismo 10-K | 2026-10-29 | «assembly and test operations, including TSMC, Advanced Semiconductor Engineering, Inc., Foxconn Technology Group, Amkor Technology, Inc. and Siliconware Precision Industries» |
| Broadcom | Almacén principal en Malasia; ventas en Penang | mismo 10-K | 2026-10-29 | «our primary warehouse is located in Malaysia»; «title and control transfer in Penang, Malaysia» |
| Broadcom | 5 mayores clientes finales ≈ 40 % | mismo 10-K | 2026-10-29 | «top five end customers … accounted for approximately 40% of our net revenue for fiscal year 2025» |
| Broadcom | TSMC en Hsinchu; ASE en Kaohsiung (direcciones) | data.sec.gov/submissions/CIK0001046179.json · CIK0001122411.json | 2026-10-29 | «NO. 8, LI-HSIN ROAD 6, HSINCHU SCIENCE PARK»; «26, CHIN 3RD RD., NANZIH DISTRICT, KAOHSIUNG» |
| Google | TPU, aceleradores propios | cloud.google.com/tpu | 2026-10-29 | «Tensor Processing Units (TPUs) are custom accelerators» |
| Google | Sede en Mountain View | data.sec.gov/submissions/CIK0001652044.json | 2026-10-29 | «1600 AMPHITHEATRE PARKWAY, MOUNTAIN VIEW» |
| Google | Centros de datos The Dalles, Council Bluffs, Hamina | google.com/about/datacenters/locations/ | 2026-10-29 | «The Dalles, Oregon»; «Council Bluffs, Iowa»; «Hamina, Finland» |
| Google | Dunant Virginia Beach ↔ Saint-Hilaire-de-Riez, 250 Tbps | cloud.google.com/blog/…/googles-dunant-subsea-cable-is-now-ready-for-service (feb 2021) | 2026-10-29 | «between Virginia Beach in the U.S. and Saint-Hilaire-de-Riez on the French Atlantic coast»; «250 terabits per second (Tbps)» |
| Meta | Sede en Menlo Park | data.sec.gov/submissions/CIK0001326801.json | 2026-10-29 | «1 META WAY, MENLO PARK» |
| Meta | Prineville $2 bn+ (2010), Luleå 8,7 bn SEK+ (2011), Odense 10 bn DKK+ (2017) | datacenters.atmeta.com/all-locations/ | 2026-10-29 | «Prineville $2 billion+ investment 2010 break ground»; «Luleå 8.7 billion+ SEK investment 2011»; «Odense 10 billion+ DKK investment 2017» |

## No se pinta (sin confirmar en página viva)

- **Petróleo:** refinerías concretas de Europa y la cuota europea de Ormuz (la página de la IEA devuelve 403 a `curl`);
  el tramo Ghawar → Ras Tanura (la fuente no dice el medio: oleoducto, que la plantilla no tiene); cifras de Aramco
  (aramco.com no responde a `curl`).
- **Broadcom:** clientes hiperescaladores con lugar (el 10-K no los nombra) y medio de transporte entre TSMC, ASE y
  Penang (el 10-K no lo dice): sin flujos. VMware va en la cifra (software 42 %), sin pin propio (el 10-K no da sede).
- **Google:** que TSMC fabrique las TPU (Google no lo publica); Curie (la página no nombra el extremo de EE. UU.) y
  Equiano (solo «Portugal» y «South Africa», sin lugar); usuarios de Android/Search.
- **Meta:** 2Africa (la página de Meta da 37 000 km y 23 países pero no los puntos de amarre; la de Equinix devuelve
  403); proveedores de Reality Labs (Goertek, Luxshare: Meta no los publica).
