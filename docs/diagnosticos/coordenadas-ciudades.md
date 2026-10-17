# Coordenadas de ciudades y monumentos: contraste con fuentes WGS84

Generado por `node scripts/ciudades-2d/generar-catalogo.mjs`: no editar a mano.

## Fuentes

- **OpenStreetMap** (WGS84): respuesta de Overpass del 2026-09-27 con los elementos etiquetados `wikidata=Q…`,
  © OpenStreetMap contributors, ODbL-1.0. Archivo `content/earth/structures/evidence/osm-features.json` del repositorio
  [bendyline/molen](https://github.com/bendyline/molen/tree/510ebeb93f989add79b1f538ed23103b052f1787) (commit fijo).
- **Wikidata P625** (WGS84, CC0-1.0): `content/earth/structures/evidence/wikidata-details.json` del mismo commit.
- Extracto usado: `scripts/ciudades-2d/referencias/wgs84.json` (lo genera `referencias/extraer.mjs`); enlaces hito → Qxxx
  revisados a mano en `referencias/correspondencias.mjs`.
- Conversión GCJ-02 ↔ WGS84: `scripts/ciudades-2d/gcj02.mjs`, según [googollee/eviltransform](https://github.com/googollee/eviltransform)
  (BSD-2-Clause); pruebas con sus puntos de referencia en `scripts/ciudades-2d/prueba-gcj02.mjs`.
- Centros de ciudad: contrastados con Natural Earth (`public/data/ciudades.geojson`), como antes.

En China continental Wikidata coincide con OSM (los dos en WGS84: separación de 4–64 m en los edificios con los dos datos),
así que una referencia solo de Wikidata vale también allí.

## Reglas (`referencias/contrastar.mjs`)

- Referencia: centroide del elemento de OSM (edificio antes que parcela; el más pequeño) o, sin OSM, la P625 de Wikidata.
  Si OSM y Wikidata se separan más de 150 m, la referencia es dudosa y no se toca nada.
- China continental (CHN): si el punto está a < 150 m de la referencia pasada a GCJ-02 y a menos del 40 % de la distancia a
  la referencia WGS84 (> 150 m), es GCJ-02 y se convierte con la inversa iterativa. Sin ese patrón, no se convierte.
- Dentro de su incertidumbre o del recinto de referencia: confirmado, no se mueve (la incertidumbre baja). Fuera (y sin
  patrón GCJ-02): se sustituye por la referencia.

## Resumen

- Puntos contrastados: 148 (catálogo de ciudades y registro 3D).
- Confirmados: 117 · convertidos de GCJ-02: 11 · sustituidos por la referencia: 14 · referencia dudosa (sin tocar): 6.
- Movidos: 25; desplazamiento mediano 477 m, máximo 1069 m.
- Hitos de China continental sin referencia (siguen con 800 m y los ajusta el auto-ajuste en el PC): 9.

## Puntos movidos

| Punto | Estado | Antes [lon, lat] | Después [lon, lat] | Movido (m) | Dist. a la referencia (m) | inc_m | Fuente | Evidencia |
|---|---|---|---|---:|---|---|---|---|
| `registro:ping-an` | sustituido | 114.050300, 22.533300 | 114.050355, 22.536640 | 371 | 371 → 0 | 100 → 36 | OSM way/535860513 · Q1077308 «Ping An Finance Centre» | a 371 m de la referencia, fuera de su incertidumbre (100 m); no sigue el patrón GCJ-02 |
| `registro:shanghai-tower` | gcj02 | 121.505500, 31.233500 | 121.501072, 31.235520 | 477 | 482 → 7 | 100 → 32 | Wikidata P625 · Q18547 «Shanghai Tower» | a 482 m de la referencia y a 7 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `registro:swfc` | sustituido | 121.502500, 31.234700 | 121.503040, 31.236577 | 215 | 215 → 0 | 100 → 30 | OSM way/10691100 · Q80852 «Shanghai World Financial Center» | a 215 m de la referencia, fuera de su incertidumbre (100 m); no sigue el patrón GCJ-02 |
| `registro:perla-oriente` | gcj02 | 121.499718, 31.239703 | 121.495269, 31.241703 | 478 | 489 → 21 | 100 → 46 | OSM way/40778038 · Q223207 «Oriental Pearl Tower» | a 489 m de la referencia y a 21 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `registro:cctv` | gcj02 | 116.462800, 39.915200 | 116.456640, 39.913859 | 546 | 440 → 113 | 100 → 138 | OSM relation/7820447 · Q754321 «China Media Group Guanghua Road Office Area» | a 440 m de la referencia y a 113 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `osaka:umeda-sky` | sustituido | 135.490600, 34.705300 | 135.489722, 34.705278 | 80 | 80 → 0 | 60 → 30 | Wikidata P625 · Q1151808 «Umeda Sky Building» | a 80 m de la referencia, fuera de su incertidumbre (60 m) |
| `pekin:ciudad-prohibida` | gcj02 | 116.397200, 39.916900 | 116.390958, 39.915499 | 555 | 549 → 102 | 60 → 127 | OSM relation/9511883 · Q80290 «Forbidden City» | a 549 m de la referencia y a 102 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `pekin:cctv` | gcj02 | 116.463600, 39.914900 | 116.457442, 39.913561 | 546 | 495 → 53 | 100 → 78 | OSM relation/7820447 · Q754321 «China Media Group Guanghua Road Office Area» | a 495 m de la referencia y a 53 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `pekin:china-zun` | sustituido | 116.460000, 39.913000 | 116.460278, 39.911389 | 181 | 181 → 0 | 150 → 30 | Wikidata P625 · Q197833 «China Zun» | a 181 m de la referencia, fuera de su incertidumbre (150 m); no sigue el patrón GCJ-02 |
| `pekin:estadio-nido` | gcj02 | 116.396600, 39.992900 | 116.390349, 39.991496 | 555 | 563 → 11 | 60 → 36 | OSM way/152301551 · Q133525 «Beijing National Stadium» | a 563 m de la referencia y a 11 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `shanghai:shanghai-tower` | gcj02 | 121.505500, 31.233500 | 121.501072, 31.235520 | 477 | 482 → 7 | 60 → 32 | Wikidata P625 · Q18547 «Shanghai Tower» | a 482 m de la referencia y a 7 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `shanghai:perla-oriente` | gcj02 | 121.499700, 31.239700 | 121.495251, 31.241699 | 478 | 487 → 22 | 60 → 47 | OSM way/40778038 · Q223207 «Oriental Pearl Tower» | a 487 m de la referencia y a 22 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `shanghai:swfc` | gcj02 | 121.507600, 31.234600 | 121.503180, 31.236626 | 477 | 486 → 14 | 60 → 39 | OSM way/10691100 · Q80852 «Shanghai World Financial Center» | a 486 m de la referencia y a 14 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `shanghai:jin-mao` | sustituido | 121.505500, 31.237000 | 121.501406, 31.237251 | 390 | 390 → 0 | 60 → 33 | OSM way/376075961 · Q80813 «Jin Mao Tower» | a 390 m de la referencia, fuera de su incertidumbre (60 m); no sigue el patrón GCJ-02 |
| `shenzhen:ping-an` | gcj02 | 114.055500, 22.533300 | 114.050396, 22.536032 | 606 | 646 → 68 | 100 → 93 | OSM way/535860513 · Q1077308 «Ping An Finance Centre» | a 646 m de la referencia y a 68 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `shenzhen:kk100` | sustituido | 114.109200, 22.542200 | 114.101581, 22.545706 | 874 | 874 → 0 | 150 → 30 | OSM way/164033632 · Q1470046 «Kingkey 100» | a 874 m de la referencia, fuera de su incertidumbre (150 m); no sigue el patrón GCJ-02 |
| `canton:ctf-guangzhou` | sustituido | 113.325000, 23.120600 | 113.320556, 23.120278 | 456 | 456 → 0 | 120 → 30 | Wikidata P625 · Q168575 «CTF Finance Centre» | a 456 m de la referencia, fuera de su incertidumbre (120 m); no sigue el patrón GCJ-02 |
| `canton:ifc-guangzhou` | gcj02 | 113.323400, 23.117000 | 113.317991, 23.119609 | 625 | 670 → 74 | 120 → 99 | OSM way/184738716 · Q1043438 «Guangzhou International Finance Center» | a 670 m de la referencia y a 75 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `kabul:palacio-darul-aman` | sustituido | 69.120600, 34.464800 | 69.108944, 34.464799 | 1069 | 1069 → 0 | 120 → 30 | Wikidata P625 · Q902222 «Darul Aman Palace» | a 1069 m de la referencia, fuera de su incertidumbre (120 m) |
| `beirut:mezquita-mohammad-al-amin` | sustituido | 35.506000, 33.895500 | 35.506369, 33.894969 | 68 | 68 → 0 | 60 → 30 | Wikidata P625 · Q1942724 «Mohammad Al-Amin Mosque» | a 68 m de la referencia, fuera de su incertidumbre (60 m) |
| `ankara:castillo-ankara` | sustituido | 32.864000, 39.941000 | 32.865000, 39.941667 | 113 | 113 → 0 | 60 → 30 | Wikidata P625 · Q206225 «Ankara Castle» | a 113 m de la referencia, fuera de su incertidumbre (60 m) |
| `baku:flame-towers` | sustituido | 49.829300, 40.359400 | 49.826458, 40.359920 | 248 | 248 → 0 | 60 → 84 | OSM way/340060268 · Q80499 «Flame Towers» | a 248 m de la referencia, fuera de su incertidumbre (60 m) |
| `copenhague:christiansborg` | sustituido | 12.579900, 55.676100 | 12.579053, 55.675716 | 68 | 68 → 0 | 60 → 68 | OSM way/25992657 · Q940733 «Christiansborg Palace» | a 68 m de la referencia, fuera de su incertidumbre (60 m) |
| `houston:jpmorgan-chase-tower` | sustituido | -95.364000, 29.759000 | -95.363889, 29.760556 | 173 | 173 → 0 | 120 → 30 | Wikidata P625 · Q935919 «JPMorgan Chase Tower» | a 173 m de la referencia, fuera de su incertidumbre (120 m) |
| `brasilia:palacio-alvorada` | sustituido | -47.825600, -15.793200 | -47.822175, -15.792772 | 370 | 370 → 0 | 120 → 30 | Wikidata P625 · Q2330391 «Palácio da Alvorada» | a 370 m de la referencia, fuera de su incertidumbre (120 m) |

## Todos los contrastes

| Punto | Estado | Antes [lon, lat] | Después [lon, lat] | Movido (m) | Dist. a la referencia (m) | inc_m | Fuente | Evidencia |
|---|---|---|---|---:|---|---|---|---|
| `registro:louvre-piramide` | confirmado | 2.335549, 48.861202 | 2.335549, 48.861202 | 0 | 41 → 41 | 100 → 66 | OSM relation/3262297 · Q1075988 «Louvre Palace» | a 41 m de la referencia (incertidumbre 100 m; recinto de ±287 m) |
| `registro:empire-state` | confirmado | -73.985664, 40.748441 | -73.985664, 40.748441 | 0 | 15 → 15 | 100 → 40 | Wikidata P625 · Q9188 «Empire State Building» | a 15 m de la referencia (incertidumbre 100 m) |
| `registro:chrysler` | confirmado | -73.975502, 40.751652 | -73.975502, 40.751652 | 0 | 31 → 31 | 100 → 56 | Wikidata P625 · Q11274 «Chrysler Building» | a 31 m de la referencia (incertidumbre 100 m) |
| `registro:one-world-trade` | confirmado | -74.013382, 40.712743 | -74.013382, 40.712743 | 0 | 30 → 30 | 100 → 55 | Wikidata P625 · Q11245 «One World Trade Center» | a 30 m de la referencia (incertidumbre 100 m) |
| `registro:willis-tower` | confirmado | -87.635918, 41.878876 | -87.635918, 41.878876 | 0 | 16 → 16 | 100 → 41 | OSM way/380868216 · Q29294 «Willis Tower» | a 16 m de la referencia (incertidumbre 100 m) |
| `registro:transamerica` | confirmado | -122.402778, 37.795200 | -122.402778, 37.795200 | 0 | 8 → 8 | 100 → 33 | Wikidata P625 · Q216865 «Transamerica Pyramid» | a 8 m de la referencia (incertidumbre 100 m) |
| `registro:angel-independencia` | confirmado | -99.167667, 19.427028 | -99.167667, 19.427028 | 0 | 5 → 5 | 100 → 30 | Wikidata P625 · Q928541 «Angel of Independence» | a 5 m de la referencia (incertidumbre 100 m) |
| `registro:cristo-redentor` | confirmado | -43.210500, -22.951916 | -43.210500, -22.951916 | 0 | 4 → 4 | 100 → 30 | OSM node/4919986733 · Q79961 «Christ the Redeemer» | a 4 m de la referencia (incertidumbre 100 m) |
| `registro:the-shard` | confirmado | -0.086500, 51.504500 | -0.086500, 51.504500 | 0 | 11 → 11 | 100 → 36 | OSM way/31110737 · Q18536 «The Shard» | a 11 m de la referencia (incertidumbre 100 m) |
| `registro:coliseo` | confirmado | 12.492231, 41.890210 | 12.492231, 41.890210 | 0 | 8 → 8 | 100 → 33 | Wikidata P625 · Q10285 «Colosseum» | a 8 m de la referencia (incertidumbre 100 m) |
| `registro:palacio-real-madrid` | confirmado | -3.714312, 40.417952 | -3.714312, 40.417952 | 0 | 14 → 14 | 100 → 39 | OSM relation/30399 · Q171517 «Royal Palace of Madrid» | a 14 m de la referencia (incertidumbre 100 m; recinto de ±111 m) |
| `registro:santa-sofia` | confirmado | 28.980175, 41.008583 | 28.980175, 41.008583 | 0 | 18 → 18 | 100 → 43 | OSM way/109862851 · Q12506 «Hagia Sophia» | a 18 m de la referencia (incertidumbre 100 m) |
| `registro:mezquita-azul` | confirmado | 28.976848, 41.005409 | 28.976848, 41.005409 | 0 | 17 → 17 | 100 → 42 | OSM relation/18055570 · Q80541 «Sultan Ahmed Mosque» | a 17 m de la referencia (incertidumbre 100 m) |
| `registro:burj-khalifa` | confirmado | 55.274167, 25.197139 | 55.274167, 25.197139 | 0 | 9 → 9 | 100 → 34 | Wikidata P625 · Q12495 «Burj Khalifa» | a 9 m de la referencia (incertidumbre 100 m) |
| `registro:kingdom-centre` | confirmado | 46.674400, 24.711400 | 46.674400, 24.711400 | 0 | 6 → 6 | 100 → 31 | OSM way/264745922 · Q656743 «Kingdom Centre» | a 6 m de la referencia (incertidumbre 100 m) |
| `registro:torre-azadi` | confirmado | 51.337600, 35.699700 | 51.337600, 35.699700 | 0 | 42 → 42 | 100 → 67 | OSM node/12949824719 · Q1140026 «Azadi Tower» | a 42 m de la referencia (incertidumbre 100 m) |
| `registro:ping-an` | sustituido | 114.050300, 22.533300 | 114.050355, 22.536640 | 371 | 371 → 0 | 100 → 36 | OSM way/535860513 · Q1077308 «Ping An Finance Centre» | a 371 m de la referencia, fuera de su incertidumbre (100 m); no sigue el patrón GCJ-02 |
| `registro:shanghai-tower` | gcj02 | 121.505500, 31.233500 | 121.501072, 31.235520 | 477 | 482 → 7 | 100 → 32 | Wikidata P625 · Q18547 «Shanghai Tower» | a 482 m de la referencia y a 7 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `registro:swfc` | sustituido | 121.502500, 31.234700 | 121.503040, 31.236577 | 215 | 215 → 0 | 100 → 30 | OSM way/10691100 · Q80852 «Shanghai World Financial Center» | a 215 m de la referencia, fuera de su incertidumbre (100 m); no sigue el patrón GCJ-02 |
| `registro:jin-mao` | confirmado | 121.501300, 31.237600 | 121.501300, 31.237600 | 0 | 40 → 40 | 100 → 65 | OSM way/376075961 · Q80813 «Jin Mao Tower» | a 40 m de la referencia (incertidumbre 100 m) |
| `registro:perla-oriente` | gcj02 | 121.499718, 31.239703 | 121.495269, 31.241703 | 478 | 489 → 21 | 100 → 46 | OSM way/40778038 · Q223207 «Oriental Pearl Tower» | a 489 m de la referencia y a 21 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `registro:cctv` | gcj02 | 116.462800, 39.915200 | 116.456640, 39.913859 | 546 | 440 → 113 | 100 → 138 | OSM relation/7820447 · Q754321 «China Media Group Guanghua Road Office Area» | a 440 m de la referencia y a 113 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `registro:lotte-world-tower` | confirmado | 127.102500, 37.512500 | 127.102500, 37.512500 | 0 | 9 → 9 | 100 → 34 | OSM node/5162137574 · Q494895 «Lotte World Tower» | a 9 m de la referencia (incertidumbre 100 m) |
| `registro:taipei-101` | confirmado | 121.564427, 25.033671 | 121.564427, 25.033671 | 0 | 30 → 30 | 100 → 55 | Wikidata P625 · Q83101 «Taipei 101» | a 30 m de la referencia (incertidumbre 100 m) |
| `registro:petronas` | confirmado | 101.711600, 3.157900 | 101.711600, 3.157900 | 0 | 15 → 15 | 100 → 40 | Wikidata P625 · Q83063 «Petronas Towers» | a 15 m de la referencia (incertidumbre 100 m) |
| `registro:bank-of-china` | confirmado | 114.161389, 22.279167 | 114.161389, 22.279167 | 0 | 22 → 22 | 100 → 47 | OSM way/25604760 · Q214855 «Bank of China Tower» | a 22 m de la referencia (incertidumbre 100 m) |
| `registro:ryugyong` | confirmado | 125.730833, 39.036667 | 125.730833, 39.036667 | 0 | 10 → 10 | 100 → 35 | OSM way/407995274 · Q29272 «Ryugyong Hotel» | a 10 m de la referencia (incertidumbre 100 m; recinto de ±115 m) |
| `registro:cupula-de-la-roca` | confirmado | 35.235278, 31.778056 | 35.235278, 31.778056 | 0 | 0 → 0 | 100 → 30 | Wikidata P625 · Q172077 «Dome of the Rock» | a 0 m de la referencia (incertidumbre 100 m) |
| `registro:templo-cielo` | referencia-dudosa | 116.406600, 39.882200 | 116.406600, 39.882200 | 0 | 269 → 269 | 100 → 100 | OSM way/24824550 · Q125445 «Temple of Heaven» | OSM y Wikidata se separan 269 m: no se toca |
| `registro:mausoleo-ho-chi-minh` | confirmado | 105.834600, 21.036800 | 105.834600, 21.036800 | 0 | 10 → 10 | 100 → 35 | OSM way/37625751 · Q874234 «Ho Chi Minh Mausoleum» | a 10 m de la referencia (incertidumbre 100 m) |
| `registro:landmark-81` | confirmado | 106.721800, 10.794900 | 106.721800, 10.794900 | 0 | 8 → 8 | 100 → 33 | OSM way/622296615 · Q18640924 «Landmark 81» | a 8 m de la referencia (incertidumbre 100 m) |
| `registro:catedral-notre-dame-saigon` | confirmado | 106.699000, 10.779896 | 106.699000, 10.779896 | 0 | 12 → 12 | 100 → 37 | OSM way/801950766 · Q428129 «Saigon Notre-Dame Basilica» | a 12 m de la referencia (incertidumbre 100 m) |
| `registro:victoria-memorial` | confirmado | 88.342600, 22.544845 | 88.342600, 22.544845 | 0 | 12 → 12 | 100 → 37 | Wikidata P625 · Q1356352 «Victoria Memorial» | a 12 m de la referencia (incertidumbre 100 m) |
| `registro:mazar-e-quaid` | confirmado | 67.041000, 24.875400 | 67.041000, 24.875400 | 0 | 22 → 22 | 100 → 47 | Wikidata P625 · Q2571455 «Mazar-e-Quaid» | a 22 m de la referencia (incertidumbre 100 m) |
| `registro:mezquita-faisal` | confirmado | 73.037900, 33.729500 | 73.037900, 33.729500 | 0 | 52 → 52 | 100 → 77 | OSM relation/12715128 · Q500983 «Faisal Mosque» | a 52 m de la referencia (incertidumbre 100 m; recinto de ±120 m) |
| `registro:mezquita-kadhimiya` | confirmado | 44.338100, 33.380000 | 44.338100, 33.380000 | 0 | 26 → 26 | 100 → 51 | OSM way/1245988816 · Q154116 «Al-Kadhimiya Mosque» | a 26 m de la referencia (incertidumbre 100 m) |
| `registro:mezquita-sheikh-zayed` | referencia-dudosa | 54.474700, 24.412800 | 54.474700, 24.412800 | 0 | 13990 → 13990 | 100 → 100 | OSM way/100596043 · Q695604 «Sheikh Zayed Mosque» | OSM y Wikidata se separan 13980 m: no se toca |
| `registro:mezquita-mohammad-al-amin` | confirmado | 35.506369, 33.894969 | 35.506369, 33.894969 | 0 | 0 → 0 | 100 → 30 | Wikidata P625 · Q1942724 «Mohammad Al-Amin Mosque» | a 0 m de la referencia (incertidumbre 100 m) |
| `registro:flame-towers` | confirmado | 49.826458, 40.359956 | 49.826458, 40.359956 | 0 | 4 → 4 | 100 → 30 | OSM way/340060268 · Q80499 «Flame Towers» | a 4 m de la referencia (incertidumbre 100 m) |
| `registro:lakhta-center` | confirmado | 30.178200, 59.987100 | 30.178200, 59.987100 | 0 | 11 → 11 | 100 → 36 | OSM relation/18102137 · Q4255374 «Lakhta Centre» | a 11 m de la referencia (incertidumbre 100 m) |
| `registro:hermitage` | confirmado | 30.314600, 59.939692 | 30.314600, 59.939692 | 0 | 180 → 180 | 100 → 100 | OSM relation/8092294 · Q132783 «Hermitage Museum» | a 180 m de la referencia (incertidumbre 100 m; recinto de ±229 m) |
| `registro:spire-dublin` | confirmado | -6.260300, 53.349800 | -6.260300, 53.349800 | 0 | 3 → 3 | 100 → 30 | OSM way/96578181 · Q1134365 «Spire of Dublin» | a 3 m de la referencia (incertidumbre 100 m) |
| `registro:mezquita-hassan-ii` | confirmado | -7.632700, 33.608300 | -7.632700, 33.608300 | 0 | 29 → 29 | 100 → 54 | OSM relation/6002963 · Q41346 «Hassan II Mosque» | a 29 m de la referencia (incertidumbre 100 m; recinto de ±111 m) |
| `registro:us-bank-tower` | confirmado | -118.254100, 34.051100 | -118.254100, 34.051100 | 0 | 30 → 30 | 100 → 55 | OSM way/23973401 · Q57900 «U.S. Bank Tower» | a 30 m de la referencia (incertidumbre 100 m) |
| `registro:jpmorgan-chase-tower` | confirmado | -95.363889, 29.760556 | -95.363889, 29.760556 | 0 | 0 → 0 | 100 → 30 | Wikidata P625 · Q935919 «JPMorgan Chase Tower» | a 0 m de la referencia (incertidumbre 100 m) |
| `registro:gran-torre-santiago` | confirmado | -70.606400, -33.417000 | -70.606400, -33.417000 | 0 | 37 → 37 | 100 → 62 | OSM way/1179710949 · Q1542408 «Gran Torre Costanera» | a 37 m de la referencia (incertidumbre 100 m) |
| `registro:edificio-copan` | confirmado | -46.644500, -23.546500 | -46.644500, -23.546500 | 0 | 9 → 9 | 100 → 34 | OSM way/8100248 · Q632566 «Edifício Copan» | a 9 m de la referencia (incertidumbre 100 m) |
| `osaka:umeda-sky` | sustituido | 135.490600, 34.705300 | 135.489722, 34.705278 | 80 | 80 → 0 | 60 → 30 | Wikidata P625 · Q1151808 «Umeda Sky Building» | a 80 m de la referencia, fuera de su incertidumbre (60 m) |
| `osaka:abeno-harukas` | confirmado | 135.513600, 34.645900 | 135.513600, 34.645900 | 0 | 64 → 64 | 60 → 60 | OSM way/187296989 · Q16318627 «Abeno Harukas» | a 64 m de la referencia (incertidumbre 60 m; recinto de ±69 m) |
| `seul:gyeongbokgung` | confirmado | 126.977000, 37.579600 | 126.977000, 37.579600 | 0 | 20 → 20 | 60 → 45 | OSM relation/5501517 · Q482485 «Gyeongbokgung» | a 20 m de la referencia (incertidumbre 60 m; recinto de ±347 m) |
| `seul:lotte-world-tower` | confirmado | 127.102500, 37.512600 | 127.102500, 37.512600 | 0 | 20 → 20 | 60 → 45 | OSM node/5162137574 · Q494895 «Lotte World Tower» | a 20 m de la referencia (incertidumbre 60 m) |
| `pionyang:hotel-ryugyong` | confirmado | 125.730600, 39.036500 | 125.730600, 39.036500 | 0 | 19 → 19 | 120 → 44 | OSM way/407995274 · Q29272 «Ryugyong Hotel» | a 19 m de la referencia (incertidumbre 120 m) |
| `pekin:ciudad-prohibida` | gcj02 | 116.397200, 39.916900 | 116.390958, 39.915499 | 555 | 549 → 102 | 60 → 127 | OSM relation/9511883 · Q80290 «Forbidden City» | a 549 m de la referencia y a 102 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `pekin:templo-cielo` | referencia-dudosa | 116.406600, 39.882200 | 116.406600, 39.882200 | 0 | 269 → 269 | 60 → 60 | OSM way/24824550 · Q125445 «Temple of Heaven» | OSM y Wikidata se separan 269 m: no se toca |
| `pekin:cctv` | gcj02 | 116.463600, 39.914900 | 116.457442, 39.913561 | 546 | 495 → 53 | 100 → 78 | OSM relation/7820447 · Q754321 «China Media Group Guanghua Road Office Area» | a 495 m de la referencia y a 53 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `pekin:china-zun` | sustituido | 116.460000, 39.913000 | 116.460278, 39.911389 | 181 | 181 → 0 | 150 → 30 | Wikidata P625 · Q197833 «China Zun» | a 181 m de la referencia, fuera de su incertidumbre (150 m); no sigue el patrón GCJ-02 |
| `pekin:estadio-nido` | gcj02 | 116.396600, 39.992900 | 116.390349, 39.991496 | 555 | 563 → 11 | 60 → 36 | OSM way/152301551 · Q133525 «Beijing National Stadium» | a 563 m de la referencia y a 11 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `shanghai:shanghai-tower` | gcj02 | 121.505500, 31.233500 | 121.501072, 31.235520 | 477 | 482 → 7 | 60 → 32 | Wikidata P625 · Q18547 «Shanghai Tower» | a 482 m de la referencia y a 7 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `shanghai:perla-oriente` | gcj02 | 121.499700, 31.239700 | 121.495251, 31.241699 | 478 | 487 → 22 | 60 → 47 | OSM way/40778038 · Q223207 «Oriental Pearl Tower» | a 487 m de la referencia y a 22 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `shanghai:swfc` | gcj02 | 121.507600, 31.234600 | 121.503180, 31.236626 | 477 | 486 → 14 | 60 → 39 | OSM way/10691100 · Q80852 «Shanghai World Financial Center» | a 486 m de la referencia y a 14 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `shanghai:jin-mao` | sustituido | 121.505500, 31.237000 | 121.501406, 31.237251 | 390 | 390 → 0 | 60 → 33 | OSM way/376075961 · Q80813 «Jin Mao Tower» | a 390 m de la referencia, fuera de su incertidumbre (60 m); no sigue el patrón GCJ-02 |
| `shenzhen:ping-an` | gcj02 | 114.055500, 22.533300 | 114.050396, 22.536032 | 606 | 646 → 68 | 100 → 93 | OSM way/535860513 · Q1077308 «Ping An Finance Centre» | a 646 m de la referencia y a 68 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `shenzhen:kk100` | sustituido | 114.109200, 22.542200 | 114.101581, 22.545706 | 874 | 874 → 0 | 150 → 30 | OSM way/164033632 · Q1470046 «Kingkey 100» | a 874 m de la referencia, fuera de su incertidumbre (150 m); no sigue el patrón GCJ-02 |
| `hong-kong:icc` | confirmado | 114.160300, 22.303300 | 114.160300, 22.303300 | 0 | 12 → 12 | 60 → 37 | OSM way/25590249 · Q317034 «International Commerce Centre» | a 12 m de la referencia (incertidumbre 60 m) |
| `hong-kong:banco-china-hk` | confirmado | 114.161400, 22.279300 | 114.161400, 22.279300 | 0 | 18 → 18 | 60 → 43 | OSM way/25604760 · Q214855 «Bank of China Tower» | a 18 m de la referencia (incertidumbre 60 m) |
| `canton:ctf-guangzhou` | sustituido | 113.325000, 23.120600 | 113.320556, 23.120278 | 456 | 456 → 0 | 120 → 30 | Wikidata P625 · Q168575 «CTF Finance Centre» | a 456 m de la referencia, fuera de su incertidumbre (120 m); no sigue el patrón GCJ-02 |
| `canton:ifc-guangzhou` | gcj02 | 113.323400, 23.117000 | 113.317991, 23.119609 | 625 | 670 → 74 | 120 → 99 | OSM way/184738716 · Q1043438 «Guangzhou International Finance Center» | a 670 m de la referencia y a 75 m de la referencia pasada a GCJ-02: patrón GCJ-02 |
| `taipei:taipei-101` | confirmado | 121.564500, 25.034000 | 121.564500, 25.034000 | 0 | 49 → 49 | 60 → 60 | Wikidata P625 · Q83101 «Taipei 101» | a 49 m de la referencia (incertidumbre 60 m) |
| `taipei:memorial-chiang-kai-shek` | confirmado | 121.521900, 25.034900 | 121.521900, 25.034900 | 0 | 30 → 30 | 60 → 55 | OSM way/1052759757 · Q540794 «Chiang Kai-shek Memorial Hall» | a 30 m de la referencia (incertidumbre 60 m; recinto de ±64 m) |
| `yakarta:mezquita-istiqlal` | confirmado | 106.831100, -6.170200 | 106.831100, -6.170200 | 0 | 13 → 13 | 60 → 38 | OSM relation/9627236 · Q475379 «Istiqlal Mosque» | a 13 m de la referencia (incertidumbre 60 m; recinto de ±119 m) |
| `kuala-lumpur:petronas` | confirmado | 101.711900, 3.157900 | 101.711900, 3.157900 | 0 | 29 → 29 | 60 → 54 | Wikidata P625 · Q83063 «Petronas Towers» | a 29 m de la referencia (incertidumbre 60 m) |
| `kuala-lumpur:torre-kl` | confirmado | 101.703800, 3.152800 | 101.703800, 3.152800 | 0 | 8 → 8 | 60 → 33 | OSM way/589740576 · Q745016 «Kuala Lumpur Tower» | a 8 m de la referencia (incertidumbre 60 m) |
| `kuala-lumpur:merdeka-118` | confirmado | 101.700400, 3.141400 | 101.700400, 3.141400 | 0 | 39 → 39 | 100 → 64 | OSM way/645604854 · Q7969454 «Merdeka 118» | a 39 m de la referencia (incertidumbre 100 m) |
| `kuala-lumpur:masjid-jamek` | confirmado | 101.695600, 3.148900 | 101.695600, 3.148900 | 0 | 12 → 12 | 60 → 37 | OSM way/480717734 · Q1143296 «Sultan Abdul Samad Jamek Mosque» | a 12 m de la referencia (incertidumbre 60 m) |
| `hanoi:mausoleo-ho-chi-minh` | confirmado | 105.834600, 21.036800 | 105.834600, 21.036800 | 0 | 10 → 10 | 60 → 35 | OSM way/37625751 · Q874234 «Ho Chi Minh Mausoleum» | a 10 m de la referencia (incertidumbre 60 m) |
| `hanoi:landmark-72` | confirmado | 105.783800, 21.017000 | 105.783800, 21.017000 | 0 | 44 → 44 | 150 → 69 | Wikidata P625 · Q609140 «AON Hanoi Landmark Tower» | a 44 m de la referencia (incertidumbre 150 m) |
| `ho-chi-minh:landmark-81` | confirmado | 106.721800, 10.794900 | 106.721800, 10.794900 | 0 | 8 → 8 | 100 → 33 | OSM way/622296615 · Q18640924 «Landmark 81» | a 8 m de la referencia (incertidumbre 100 m) |
| `ho-chi-minh:bitexco` | confirmado | 106.704400, 10.771600 | 106.704400, 10.771600 | 0 | 29 → 29 | 60 → 54 | OSM way/804073951 · Q638512 «Bitexco Financial Tower» | a 29 m de la referencia (incertidumbre 60 m) |
| `ho-chi-minh:catedral-notre-dame-saigon` | confirmado | 106.699000, 10.779800 | 106.699000, 10.779800 | 0 | 4 → 4 | 60 → 30 | OSM way/801950766 · Q428129 «Saigon Notre-Dame Basilica» | a 4 m de la referencia (incertidumbre 60 m) |
| `delhi:jama-masjid` | confirmado | 77.233400, 28.650700 | 77.233400, 28.650700 | 0 | 7 → 7 | 60 → 32 | OSM relation/3926057 · Q233678 «Jama Masjid, Delhi» | a 7 m de la referencia (incertidumbre 60 m; recinto de ±62 m) |
| `calcuta:victoria-memorial` | confirmado | 88.342600, 22.544800 | 88.342600, 22.544800 | 0 | 15 → 15 | 60 → 40 | Wikidata P625 · Q1356352 «Victoria Memorial» | a 15 m de la referencia (incertidumbre 60 m) |
| `calcuta:templo-dakshineswar` | confirmado | 88.357600, 22.655000 | 88.357600, 22.655000 | 0 | 16 → 16 | 120 → 41 | OSM way/291865633 · Q1157765 «Dakshineswar Kali Temple» | a 16 m de la referencia (incertidumbre 120 m) |
| `karachi:mazar-e-quaid` | confirmado | 67.041000, 24.875400 | 67.041000, 24.875400 | 0 | 22 → 22 | 100 → 47 | Wikidata P625 · Q2571455 «Mazar-e-Quaid» | a 22 m de la referencia (incertidumbre 100 m) |
| `islamabad:mezquita-faisal` | confirmado | 73.037900, 33.729500 | 73.037900, 33.729500 | 0 | 52 → 52 | 60 → 60 | OSM relation/12715128 · Q500983 «Faisal Mosque» | a 52 m de la referencia (incertidumbre 60 m; recinto de ±120 m) |
| `islamabad:monumento-pakistan` | confirmado | 73.068600, 33.693200 | 73.068600, 33.693200 | 0 | 35 → 35 | 60 → 60 | OSM node/4662888047 · Q3695640 «Pakistan Monument» | a 35 m de la referencia (incertidumbre 60 m) |
| `kabul:palacio-darul-aman` | sustituido | 69.120600, 34.464800 | 69.108944, 34.464799 | 1069 | 1069 → 0 | 120 → 30 | Wikidata P625 · Q902222 «Darul Aman Palace» | a 1069 m de la referencia, fuera de su incertidumbre (120 m) |
| `teheran:torre-azadi` | confirmado | 51.338000, 35.699700 | 51.338000, 35.699700 | 0 | 7 → 7 | 60 → 32 | OSM node/12949824719 · Q1140026 «Azadi Tower» | a 7 m de la referencia (incertidumbre 60 m) |
| `teheran:palacio-golestan` | confirmado | 51.420500, 35.680000 | 51.420500, 35.680000 | 0 | 51 → 51 | 60 → 60 | OSM way/312398800 · Q210610 «Golestan Palace» | a 51 m de la referencia (incertidumbre 60 m) |
| `bagdad:mezquita-kadhimiya` | confirmado | 44.338100, 33.380000 | 44.338100, 33.380000 | 0 | 26 → 26 | 150 → 51 | OSM way/1245988816 · Q154116 «Al-Kadhimiya Mosque» | a 26 m de la referencia (incertidumbre 150 m) |
| `riad:kingdom-centre` | confirmado | 46.674100, 24.711300 | 46.674100, 24.711300 | 0 | 32 → 32 | 60 → 57 | OSM way/264745922 · Q656743 «Kingdom Centre» | a 32 m de la referencia (incertidumbre 60 m) |
| `dubai:burj-khalifa` | confirmado | 55.274400, 25.197200 | 55.274400, 25.197200 | 0 | 24 → 24 | 60 → 49 | Wikidata P625 · Q12495 «Burj Khalifa» | a 24 m de la referencia (incertidumbre 60 m) |
| `abu-dabi:mezquita-sheikh-zayed` | referencia-dudosa | 54.474700, 24.412800 | 54.474700, 24.412800 | 0 | 13990 → 13990 | 60 → 60 | OSM way/100596043 · Q695604 «Sheikh Zayed Mosque» | OSM y Wikidata se separan 13980 m: no se toca |
| `doha:estadio-lusail` | confirmado | 51.490400, 25.420700 | 51.490400, 25.420700 | 0 | 10 → 10 | 200 → 35 | OSM way/684020896 · Q1186333 «Lusail Stadium» | a 10 m de la referencia (incertidumbre 200 m) |
| `kuwait:al-hamra` | confirmado | 47.993000, 29.379000 | 47.993000, 29.379000 | 0 | 39 → 39 | 300 → 64 | OSM way/188381326 · Q557933 «Al Hamra Tower» | a 39 m de la referencia (incertidumbre 300 m) |
| `jerusalen:cupula-roca` | confirmado | 35.235400, 31.778000 | 35.235400, 31.778000 | 0 | 13 → 13 | 60 → 38 | Wikidata P625 · Q172077 «Dome of the Rock» | a 13 m de la referencia (incertidumbre 60 m) |
| `jerusalen:torre-david` | confirmado | 35.228000, 31.776200 | 35.228000, 31.776200 | 0 | 23 → 23 | 60 → 48 | Wikidata P625 · Q1177765 «Tower of David» | a 23 m de la referencia (incertidumbre 60 m) |
| `beirut:mezquita-mohammad-al-amin` | sustituido | 35.506000, 33.895500 | 35.506369, 33.894969 | 68 | 68 → 0 | 60 → 30 | Wikidata P625 · Q1942724 «Mohammad Al-Amin Mosque» | a 68 m de la referencia, fuera de su incertidumbre (60 m) |
| `estambul:santa-sofia` | confirmado | 28.980200, 41.008600 | 28.980200, 41.008600 | 0 | 20 → 20 | 60 → 45 | OSM way/109862851 · Q12506 «Hagia Sophia» | a 20 m de la referencia (incertidumbre 60 m) |
| `estambul:mezquita-azul` | confirmado | 28.976800, 41.005400 | 28.976800, 41.005400 | 0 | 13 → 13 | 60 → 38 | OSM relation/18055570 · Q80541 «Sultan Ahmed Mosque» | a 13 m de la referencia (incertidumbre 60 m; recinto de ±63 m) |
| `estambul:palacio-topkapi` | referencia-dudosa | 28.983400, 41.011500 | 28.983400, 41.011500 | 0 | 24 → 24 | 60 → 60 | OSM node/10284696709 · Q170495 «Topkapı Palace» | OSM y Wikidata se separan 196 m: no se toca |
| `estambul:torre-galata` | confirmado | 28.974100, 41.025600 | 28.974100, 41.025600 | 0 | 10 → 10 | 60 → 35 | OSM way/23236783 · Q91274 «Galata Tower» | a 10 m de la referencia (incertidumbre 60 m) |
| `estambul:palacio-dolmabahce` | referencia-dudosa | 29.000600, 41.039100 | 29.000600, 41.039100 | 0 | 66 → 66 | 60 → 60 | OSM way/24826707 · Q274141 «Dolmabahçe Palace» | OSM y Wikidata se separan 158 m: no se toca |
| `ankara:mezquita-kocatepe` | confirmado | 32.860600, 39.916500 | 32.860600, 39.916500 | 0 | 27 → 27 | 60 → 52 | OSM relation/6276462 · Q853935 «Kocatepe Mosque» | a 27 m de la referencia (incertidumbre 60 m) |
| `ankara:castillo-ankara` | sustituido | 32.864000, 39.941000 | 32.865000, 39.941667 | 113 | 113 → 0 | 60 → 30 | Wikidata P625 · Q206225 «Ankara Castle» | a 113 m de la referencia, fuera de su incertidumbre (60 m) |
| `baku:flame-towers` | sustituido | 49.829300, 40.359400 | 49.826458, 40.359920 | 248 | 248 → 0 | 60 → 84 | OSM way/340060268 · Q80499 «Flame Towers» | a 248 m de la referencia, fuera de su incertidumbre (60 m) |
| `san-petersburgo:hermitage` | confirmado | 30.314600, 59.939800 | 30.314600, 59.939800 | 0 | 169 → 169 | 60 → 60 | OSM relation/8092294 · Q132783 «Hermitage Museum» | a 169 m de la referencia (incertidumbre 60 m; recinto de ±229 m) |
| `san-petersburgo:catedral-san-isaac` | confirmado | 30.306100, 59.934100 | 30.306100, 59.934100 | 0 | 4 → 4 | 60 → 30 | OSM relation/3229838 · Q215423 «Saint Isaac's Cathedral» | a 4 m de la referencia (incertidumbre 60 m) |
| `san-petersburgo:lakhta-center` | confirmado | 30.178200, 59.987100 | 30.178200, 59.987100 | 0 | 11 → 11 | 60 → 36 | OSM relation/18102137 · Q4255374 «Lakhta Centre» | a 11 m de la referencia (incertidumbre 60 m) |
| `viena:hofburg` | confirmado | 16.365600, 48.206600 | 16.365600, 48.206600 | 0 | 33 → 33 | 60 → 58 | OSM relation/3898175 · Q46242 «Hofburg Palace» | a 33 m de la referencia (incertidumbre 60 m; recinto de ±211 m) |
| `viena:palacio-belvedere` | confirmado | 16.380900, 48.191500 | 16.380900, 48.191500 | 0 | 188 → 188 | 60 → 60 | OSM way/546340540 · Q211818 «Belvedere» | a 188 m de la referencia (incertidumbre 60 m; recinto de ±204 m) |
| `budapest:castillo-buda` | confirmado | 19.039600, 47.496200 | 19.039600, 47.496200 | 0 | 24 → 24 | 60 → 49 | OSM relation/6486918 · Q46313 «Buda Castle» | a 24 m de la referencia (incertidumbre 60 m; recinto de ±137 m) |
| `roma:coliseo` | confirmado | 12.492200, 41.890200 | 12.492200, 41.890200 | 0 | 9 → 9 | 60 → 34 | Wikidata P625 · Q10285 «Colosseum» | a 9 m de la referencia (incertidumbre 60 m) |
| `roma:castel-sant-angelo` | confirmado | 12.466300, 41.903100 | 12.466300, 41.903100 | 0 | 5 → 5 | 60 → 30 | OSM way/8035487 · Q486382 «Castel Sant'Angelo» | a 5 m de la referencia (incertidumbre 60 m) |
| `paris:louvre-piramide` | confirmado | 2.336400, 48.860600 | 2.336400, 48.860600 | 0 | 133 → 133 | 60 → 60 | OSM relation/3262297 · Q1075988 «Louvre Palace» | a 133 m de la referencia (incertidumbre 60 m; recinto de ±287 m) |
| `paris:torre-montparnasse` | confirmado | 2.322000, 48.842100 | 2.322000, 48.842100 | 0 | 2 → 2 | 60 → 30 | OSM way/16406633 · Q323767 «Montparnasse Tower» | a 2 m de la referencia (incertidumbre 60 m) |
| `londres:the-shard` | confirmado | -0.086500, 51.504500 | -0.086500, 51.504500 | 0 | 11 → 11 | 60 → 36 | OSM way/31110737 · Q18536 «The Shard» | a 11 m de la referencia (incertidumbre 60 m) |
| `dublin:spire-dublin` | confirmado | -6.260300, 53.349800 | -6.260300, 53.349800 | 0 | 3 → 3 | 60 → 30 | OSM way/96578181 · Q1134365 «Spire of Dublin» | a 3 m de la referencia (incertidumbre 60 m) |
| `dublin:castillo-dublin` | confirmado | -6.267500, 53.342900 | -6.267500, 53.342900 | 0 | 41 → 41 | 60 → 60 | OSM way/350242806 · Q742767 «Dublin Castle» | a 41 m de la referencia (incertidumbre 60 m; recinto de ±105 m) |
| `amsterdam:estacion-central-amsterdam` | confirmado | 4.900300, 52.379100 | 4.900300, 52.379100 | 0 | 17 → 17 | 60 → 42 | OSM way/57856845 · Q50719 «Amsterdam Central station» | a 17 m de la referencia (incertidumbre 60 m; recinto de ±121 m) |
| `madrid:palacio-real-madrid` | confirmado | -3.714300, 40.417900 | -3.714300, 40.417900 | 0 | 10 → 10 | 60 → 35 | OSM relation/30399 · Q171517 «Royal Palace of Madrid» | a 10 m de la referencia (incertidumbre 60 m; recinto de ±111 m) |
| `madrid:estadio-bernabeu` | confirmado | -3.688300, 40.453100 | -3.688300, 40.453100 | 0 | 5 → 5 | 60 → 30 | OSM way/1507411898 · Q164027 «Bernabéu» | a 5 m de la referencia (incertidumbre 60 m; recinto de ±109 m) |
| `barcelona:torre-glories` | confirmado | 2.189700, 41.403600 | 2.189700, 41.403600 | 0 | 18 → 18 | 60 → 43 | OSM way/44213122 · Q336246 «Torre Glòries» | a 18 m de la referencia (incertidumbre 60 m) |
| `lisboa:castillo-san-jorge` | confirmado | -9.133400, 38.713900 | -9.133400, 38.713900 | 0 | 6 → 6 | 60 → 31 | OSM way/1382432568 · Q636780 «Castle of Saint George» | a 6 m de la referencia (incertidumbre 60 m) |
| `copenhague:christiansborg` | sustituido | 12.579900, 55.676100 | 12.579053, 55.675716 | 68 | 68 → 0 | 60 → 68 | OSM way/25992657 · Q940733 «Christiansborg Palace» | a 68 m de la referencia, fuera de su incertidumbre (60 m) |
| `helsinki:catedral-uspenski` | confirmado | 24.960000, 60.168500 | 24.960000, 60.168500 | 0 | 4 → 4 | 60 → 30 | OSM way/15242921 · Q1355001 «Uspenski Cathedral» | a 4 m de la referencia (incertidumbre 60 m) |
| `casablanca:mezquita-hassan-ii` | confirmado | -7.632700, 33.608300 | -7.632700, 33.608300 | 0 | 29 → 29 | 60 → 54 | OSM relation/6002963 · Q41346 «Hassan II Mosque» | a 29 m de la referencia (incertidumbre 60 m; recinto de ±111 m) |
| `nueva-york:empire-state` | confirmado | -73.985700, 40.748400 | -73.985700, 40.748400 | 0 | 14 → 14 | 60 → 39 | Wikidata P625 · Q9188 «Empire State Building» | a 14 m de la referencia (incertidumbre 60 m) |
| `nueva-york:one-world-trade` | confirmado | -74.013400, 40.712700 | -74.013400, 40.712700 | 0 | 34 → 34 | 60 → 59 | Wikidata P625 · Q11245 «One World Trade Center» | a 34 m de la referencia (incertidumbre 60 m) |
| `nueva-york:chrysler` | confirmado | -73.975500, 40.751600 | -73.975500, 40.751600 | 0 | 26 → 26 | 60 → 51 | Wikidata P625 · Q11274 «Chrysler Building» | a 26 m de la referencia (incertidumbre 60 m) |
| `los-angeles:us-bank-tower` | confirmado | -118.254100, 34.051100 | -118.254100, 34.051100 | 0 | 30 → 30 | 60 → 55 | OSM way/23973401 · Q57900 «U.S. Bank Tower» | a 30 m de la referencia (incertidumbre 60 m) |
| `chicago:willis-tower` | confirmado | -87.635900, 41.878900 | -87.635900, 41.878900 | 0 | 19 → 19 | 60 → 44 | OSM way/380868216 · Q29294 «Willis Tower» | a 19 m de la referencia (incertidumbre 60 m) |
| `chicago:trump-chicago` | confirmado | -87.626700, 41.888900 | -87.626700, 41.888900 | 0 | 20 → 20 | 60 → 45 | OSM way/64594680 · Q546221 «Trump International Hotel and Tower» | a 20 m de la referencia (incertidumbre 60 m) |
| `chicago:875-north-michigan` | confirmado | -87.623200, 41.898800 | -87.623200, 41.898800 | 0 | 9 → 9 | 60 → 34 | OSM way/31064573 · Q217727 «875 North Michigan Avenue» | a 9 m de la referencia (incertidumbre 60 m) |
| `san-francisco:transamerica` | confirmado | -122.402800, 37.795200 | -122.402800, 37.795200 | 0 | 9 → 9 | 60 → 34 | Wikidata P625 · Q216865 «Transamerica Pyramid» | a 9 m de la referencia (incertidumbre 60 m) |
| `houston:jpmorgan-chase-tower` | sustituido | -95.364000, 29.759000 | -95.363889, 29.760556 | 173 | 173 → 0 | 120 → 30 | Wikidata P625 · Q935919 «JPMorgan Chase Tower» | a 173 m de la referencia, fuera de su incertidumbre (120 m) |
| `toronto:first-canadian-place` | confirmado | -79.381700, 43.648700 | -79.381700, 43.648700 | 0 | 7 → 7 | 60 → 32 | OSM way/27767627 · Q1052475 «First Canadian Place» | a 7 m de la referencia (incertidumbre 60 m) |
| `ciudad-de-mexico:angel-independencia` | confirmado | -99.167700, 19.427000 | -99.167700, 19.427000 | 0 | 1 → 1 | 60 → 30 | Wikidata P625 · Q928541 «Angel of Independence» | a 1 m de la referencia (incertidumbre 60 m) |
| `ciudad-de-mexico:castillo-chapultepec` | confirmado | -99.181500, 19.420400 | -99.181500, 19.420400 | 0 | 25 → 25 | 60 → 50 | Wikidata P625 · Q1072510 «Chapultepec Castle» | a 25 m de la referencia (incertidumbre 60 m) |
| `la-habana:catedral-habana` | confirmado | -82.351800, 23.141500 | -82.351800, 23.141500 | 0 | 18 → 18 | 60 → 43 | OSM way/23870813 · Q15043487 «Havana Cathedral» | a 18 m de la referencia (incertidumbre 60 m) |
| `santiago:gran-torre-santiago` | confirmado | -70.606400, -33.417000 | -70.606400, -33.417000 | 0 | 37 → 37 | 60 → 60 | OSM way/1179710949 · Q1542408 «Gran Torre Costanera» | a 37 m de la referencia (incertidumbre 60 m) |
| `sao-paulo:edificio-italia` | confirmado | -46.643600, -23.545500 | -46.643600, -23.545500 | 0 | 4 → 4 | 60 → 30 | OSM way/251211619 · Q170610 «Edifício Itália» | a 4 m de la referencia (incertidumbre 60 m) |
| `sao-paulo:edificio-copan` | confirmado | -46.644500, -23.546500 | -46.644500, -23.546500 | 0 | 9 → 9 | 60 → 34 | OSM way/8100248 · Q632566 «Edifício Copan» | a 9 m de la referencia (incertidumbre 60 m) |
| `rio-de-janeiro:cristo-redentor` | confirmado | -43.210500, -22.951900 | -43.210500, -22.951900 | 0 | 5 → 5 | 60 → 30 | OSM node/4919986733 · Q79961 «Christ the Redeemer» | a 5 m de la referencia (incertidumbre 60 m) |
| `rio-de-janeiro:maracana` | confirmado | -43.230200, -22.912200 | -43.230200, -22.912200 | 0 | 5 → 5 | 60 → 30 | OSM relation/4587734 · Q155174 «Maracanã Stadium» | a 5 m de la referencia (incertidumbre 60 m; recinto de ±201 m) |
| `brasilia:palacio-planalto` | confirmado | -47.860900, -15.799000 | -47.860900, -15.799000 | 0 | 16 → 16 | 60 → 41 | OSM way/45817748 · Q496950 «Palácio do Planalto» | a 16 m de la referencia (incertidumbre 60 m) |
| `brasilia:palacio-alvorada` | sustituido | -47.825600, -15.793200 | -47.822175, -15.792772 | 370 | 370 → 0 | 120 → 30 | Wikidata P625 · Q2330391 «Palácio da Alvorada» | a 370 m de la referencia, fuera de su incertidumbre (120 m) |
| `melbourne:mcg` | confirmado | 144.983400, -37.820000 | 144.983400, -37.820000 | 0 | 18 → 18 | 60 → 43 | OSM way/210337258 · Q330136 «Melbourne Cricket Ground» | a 18 m de la referencia (incertidumbre 60 m; recinto de ±143 m) |
| `melbourne:flinders-street` | confirmado | 144.967100, -37.818300 | 144.967100, -37.818300 | 0 | 35 → 35 | 60 → 60 | Wikidata P625 · Q260986 «Flinders Street» | a 35 m de la referencia (incertidumbre 60 m) |

## China continental sin referencia

- `pekin:plaza-tiananmen` (Plaza de Tiananmén)
- `shanghai:el-bund` (El Bund)
- `shenzhen:centro-civico-shenzhen` (Centro Cívico de Shenzhen)
- `shenzhen:china-resources-shenzhen` (Torre China Resources (Bahía de Shenzhen))
- `canton:torre-canton` (Torre de Cantón)
- `canton:opera-canton` (Ópera de Cantón)
- `wuhan:torre-grulla-amarilla` (Torre de la Grulla Amarilla)
- `wuhan:lago-este-wuhan` (Lago del Este)
- `wuhan:instituto-virologia-wuhan` (Instituto de Virología (campus Zhengdian))
