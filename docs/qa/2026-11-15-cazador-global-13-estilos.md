> Barrido de los 13 estilos que el barrido global no cubría (4 sitios × z6/10/14/17), 15-11, ANTES de los arreglos. Las hojas de «calles» en docs/img/qa/2026-11-15 son ya del después (letras locales, 416aede85).

# Cazador de errores · 2026-11-15

Generado por `node scripts/qa/cazar.mjs` en 25.6 min: 52 proyectos, 208 fotogramas, 102 hallazgos (41 de gravedad alta) en 15 grupos.

Detectores y umbrales: `scripts/qa/detectores.mjs`. Cómo leerlo y cómo reproducir: `docs/qa/README.md`.

## Hallazgos priorizados

| # | Gravedad | Tipo | Hallazgo (ejemplo) | Casos | Cómo reproducirlo | Archivo sospechoso |
|---|---|---|---|---|---|---|
| 1 | alta | BACHE | borron: mancha plana 0.162 · liso 0.163 · borde recto 0 · nitidez 2.67 (detalle 2.66) · rayas 4.15 · trama 0.101 (t = 4 s) | 18: global-selva-congo-calles, global-selva-congo-minimal, global-selva-congo-hipsometrico, global-selva-congo-grabado y 14 más | `node scripts/qa/cazar.mjs --solo=global-selva-congo-calles` · proyectoGlobal(«selva-congo», 'calles') en scripts/qa/global.mjs | src/hiperreal*.ts · servidor/costa-teselas.mjs · src/estilos*.ts |
| 2 | alta | CONSOLA | Failed to load resource: the server responded with a status of 404 () ← https://tiles.openfreemap.org/fonts/Noto%20Sans%20Medium/0-255.pbf | 4: global-selva-congo-calles, global-nueva-york-calles, global-marsella-calles, global-cusco-calles | `node scripts/qa/cazar.mjs --solo=global-selva-congo-calles` · proyectoGlobal(«selva-congo», 'calles') en scripts/qa/global.mjs | ver la pila del error |
| 3 | alta | BACHE | liso, mancha, borron, rayas: mancha plana 0.917 · liso 0.917 · borde recto 0 · nitidez 4.54 · rayas 8.96 · trama 0.076 (t = 4 s) | 3: global-selva-congo-noche, global-selva-congo-luces, global-selva-congo-noche-dramatica | `node scripts/qa/cazar.mjs --solo=global-selva-congo-noche` · proyectoGlobal(«selva-congo», 'noche') en scripts/qa/global.mjs | src/hiperreal*.ts · servidor/costa-teselas.mjs · src/estilos*.ts |
| 4 | alta | NEGRO | fotograma negro (luminancia media 0.037) (t = 1 s) | 2: global-selva-congo-luces, global-cusco-luces | `node scripts/qa/cazar.mjs --solo=global-selva-congo-luces` · proyectoGlobal(«selva-congo», 'luces') en scripts/qa/global.mjs | src/exportar.ts (Renderizador.fotograma) · src/estilos.ts |
| 5 | alta | BACHE | mancha, borron, rayas, trama: mancha plana 0.379 · liso 0.38 · borde recto 0 · nitidez 4.93 (detalle 4.91) · rayas 6.15 · trama 0.342 (t = 4 s) | 1: global-selva-congo-realista | `node scripts/qa/cazar.mjs --solo=global-selva-congo-realista` · proyectoGlobal(«selva-congo», 'realista') en scripts/qa/global.mjs | src/hiperreal*.ts · servidor/costa-teselas.mjs · src/estilos*.ts |
| 6 | alta | BACHE | liso, mancha, rayas: mancha plana 0.863 · liso 0.863 · borde recto 0 · nitidez 3.38 · rayas 9.07 · trama 0.096 (t = 1 s) | 1: global-selva-congo-noche | `node scripts/qa/cazar.mjs --solo=global-selva-congo-noche` · proyectoGlobal(«selva-congo», 'noche') en scripts/qa/global.mjs | src/hiperreal*.ts · servidor/costa-teselas.mjs · src/estilos*.ts |
| 7 | alta | BACHE | liso: mancha plana 0.298 · liso 0.576 · borde recto 0.074 · nitidez 1.49 (detalle 7.1) · rayas 7.64 · trama 0.113 (t = 1 s) | 1: global-selva-congo-coberturas | `node scripts/qa/cazar.mjs --solo=global-selva-congo-coberturas` · proyectoGlobal(«selva-congo», 'coberturas') en scripts/qa/global.mjs | src/hiperreal*.ts · servidor/costa-teselas.mjs · src/estilos*.ts |
| 8 | alta | BACHE | liso, mancha, borron, rayas: mancha plana 0.797 · liso 0.807 · borde recto 0 · nitidez 3.46 (detalle 3.44) · rayas 7.69 · trama 0.156 (t = 4 s) | 1: global-selva-congo-coberturas | `node scripts/qa/cazar.mjs --solo=global-selva-congo-coberturas` · proyectoGlobal(«selva-congo», 'coberturas') en scripts/qa/global.mjs | src/hiperreal*.ts · servidor/costa-teselas.mjs · src/estilos*.ts |
| 9 | alta | BACHE | liso, mancha, borde_recto: mancha plana 0.43 · liso 0.594 · borde recto 0.585 · nitidez 4.78 (detalle 6.47) · rayas 6 · trama 0.128 (t = 1 s) | 1: global-nueva-york-noche | `node scripts/qa/cazar.mjs --solo=global-nueva-york-noche` · proyectoGlobal(«nueva-york», 'noche') en scripts/qa/global.mjs | src/hiperreal*.ts · servidor/costa-teselas.mjs · src/estilos*.ts |
| 10 | alta | BACHE | borde_recto: mancha plana 0.061 · liso 0.091 · borde recto 0.552 · nitidez 25.77 · rayas 5.7 · trama 0.081 (t = 1 s) | 1: global-nueva-york-satelite | `node scripts/qa/cazar.mjs --solo=global-nueva-york-satelite` · proyectoGlobal(«nueva-york», 'satelite') en scripts/qa/global.mjs | src/hiperreal*.ts · servidor/costa-teselas.mjs · src/estilos*.ts |
| 11 | alta | BACHE | borde_recto: mancha plana 0.019 · liso 0.026 · borde recto 0.354 · nitidez 41.57 (detalle 42.21) · rayas 4.78 · trama 0.072 (t = 7 s) | 1: global-marsella-noche-dramatica | `node scripts/qa/cazar.mjs --solo=global-marsella-noche-dramatica` · proyectoGlobal(«marsella», 'noche-dramatica') en scripts/qa/global.mjs | src/hiperreal*.ts · servidor/costa-teselas.mjs · src/estilos*.ts |
| 12 | alta | BACHE | trama: mancha plana 0.005 · liso 0.007 · borde recto 0 · nitidez 9.67 (detalle 10.87) · rayas 1.12 · trama 0.441 (t = 1 s) | 1: global-cusco-grabado | `node scripts/qa/cazar.mjs --solo=global-cusco-grabado` · proyectoGlobal(«cusco», 'grabado') en scripts/qa/global.mjs | src/hiperreal*.ts · servidor/costa-teselas.mjs · src/estilos*.ts |
| 13 | media | PLANO | textura plana a zoom 10.0: 91 % del cuadro sin detalle (t = 4 s) | 4: global-selva-congo-noche, global-selva-congo-luces, global-selva-congo-tierra, global-selva-congo-noche-dramatica | `node scripts/qa/cazar.mjs --solo=global-selva-congo-noche` · proyectoGlobal(«selva-congo», 'noche') en scripts/qa/global.mjs | src/estilos.ts (capas de detalle por zoom) · src/capas.ts |
| 14 | baja | LAVADO | contraste lavado (p98 − p2 = 0.28) (t = 4 s) | 33: global-selva-congo-documental, global-selva-congo-realista, global-selva-congo-noche, global-selva-congo-luces y 29 más | `node scripts/qa/cazar.mjs --solo=global-selva-congo-documental` · proyectoGlobal(«selva-congo», 'documental') en scripts/qa/global.mjs | src/overlay.ts (etalonaje, viñeta) · src/estilos.ts (paleta) |
| 15 | baja | LAVADO | color apagado (saturación media 0.045) (t = 1 s) | 1: global-selva-congo-calles | `node scripts/qa/cazar.mjs --solo=global-selva-congo-calles` · proyectoGlobal(«selva-congo», 'calles') en scripts/qa/global.mjs | src/overlay.ts (etalonaje, viñeta) · src/estilos.ts (paleta) |

## Proyectos

| Proyecto | Formato | Idioma | Estilo | s | Hallazgos | Hoja |
|---|---|---|---|---|---|---|
| Barrido global «Selva del Congo» (selva, documental) | 1920×1080 | es | documental | 75 | 1 (LAVADO) | [hoja](../../docs/img/qa/2026-11-15/global-selva-congo-documental.jpg) |
| Barrido global «Selva del Congo» (selva, realista) | 1920×1080 | es | realista | 29 | 3 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-selva-congo-realista.jpg) |
| Barrido global «Selva del Congo» (selva, noche) | 1920×1080 | es | noche | 58 | 4 (PLANO LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-selva-congo-noche.jpg) |
| Barrido global «Selva del Congo» (selva, luces) | 1920×1080 | es | luces | 12 | 10 (NEGRO PLANO LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-selva-congo-luces.jpg) |
| Barrido global «Selva del Congo» (selva, satelite) | 1920×1080 | es | satelite | 22 | 2 (LAVADO) | [hoja](../../docs/img/qa/2026-11-15/global-selva-congo-satelite.jpg) |
| Barrido global «Selva del Congo» (selva, calles) | 1920×1080 | es | calles | 10 | 8 (CONSOLA LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-selva-congo-calles.jpg) |
| Barrido global «Selva del Congo» (selva, minimal) | 1920×1080 | es | minimal | 34 | 4 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-selva-congo-minimal.jpg) |
| Barrido global «Selva del Congo» (selva, hipsometrico) | 1920×1080 | es | hipsometrico | 29 | 2 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-selva-congo-hipsometrico.jpg) |
| Barrido global «Selva del Congo» (selva, tierra) | 1920×1080 | es | tierra | 22 | 4 (LAVADO PLANO) | [hoja](../../docs/img/qa/2026-11-15/global-selva-congo-tierra.jpg) |
| Barrido global «Selva del Congo» (selva, noche-dramatica) | 1920×1080 | es | noche-dramatica | 12 | 8 (PLANO LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-selva-congo-noche-dramatica.jpg) |
| Barrido global «Selva del Congo» (selva, coberturas) | 1920×1080 | es | coberturas | 41 | 3 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-selva-congo-coberturas.jpg) |
| Barrido global «Selva del Congo» (selva, grabado) | 1920×1080 | es | grabado | 28 | 3 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-selva-congo-grabado.jpg) |
| Barrido global «Selva del Congo» (selva, videojuego) | 1920×1080 | es | videojuego | 32 | 2 (LAVADO) | [hoja](../../docs/img/qa/2026-11-15/global-selva-congo-videojuego.jpg) |
| Barrido global «Nueva York» (ciudad densa, documental) | 1920×1080 | es | documental | 35 | 2 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-nueva-york-documental.jpg) |
| Barrido global «Nueva York» (ciudad densa, realista) | 1920×1080 | es | realista | 22 | 1 (LAVADO) | [hoja](../../docs/img/qa/2026-11-15/global-nueva-york-realista.jpg) |
| Barrido global «Nueva York» (ciudad densa, noche) | 1920×1080 | es | noche | 47 | 3 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-nueva-york-noche.jpg) |
| Barrido global «Nueva York» (ciudad densa, luces) | 1920×1080 | es | luces | 10 | 2 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-nueva-york-luces.jpg) |
| Barrido global «Nueva York» (ciudad densa, satelite) | 1920×1080 | es | satelite | 55 | 1 (BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-nueva-york-satelite.jpg) |
| Barrido global «Nueva York» (ciudad densa, calles) | 1920×1080 | es | calles | 13 | 1 (CONSOLA) | [hoja](../../docs/img/qa/2026-11-15/global-nueva-york-calles.jpg) |
| Barrido global «Nueva York» (ciudad densa, minimal) | 1920×1080 | es | minimal | 28 | 2 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-nueva-york-minimal.jpg) |
| Barrido global «Nueva York» (ciudad densa, hipsometrico) | 1920×1080 | es | hipsometrico | 22 | ninguno | [hoja](../../docs/img/qa/2026-11-15/global-nueva-york-hipsometrico.jpg) |
| Barrido global «Nueva York» (ciudad densa, tierra) | 1920×1080 | es | tierra | 52 | 2 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-nueva-york-tierra.jpg) |
| Barrido global «Nueva York» (ciudad densa, noche-dramatica) | 1920×1080 | es | noche-dramatica | 17 | 2 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-nueva-york-noche-dramatica.jpg) |
| Barrido global «Nueva York» (ciudad densa, coberturas) | 1920×1080 | es | coberturas | 33 | ninguno | [hoja](../../docs/img/qa/2026-11-15/global-nueva-york-coberturas.jpg) |
| Barrido global «Nueva York» (ciudad densa, grabado) | 1920×1080 | es | grabado | 29 | 1 (LAVADO) | [hoja](../../docs/img/qa/2026-11-15/global-nueva-york-grabado.jpg) |
| Barrido global «Nueva York» (ciudad densa, videojuego) | 1920×1080 | es | videojuego | 24 | 1 (LAVADO) | [hoja](../../docs/img/qa/2026-11-15/global-nueva-york-videojuego.jpg) |
| Barrido global «Marsella» (costa Mediterráneo, documental) | 1920×1080 | es | documental | 32 | ninguno | [hoja](../../docs/img/qa/2026-11-15/global-marsella-documental.jpg) |
| Barrido global «Marsella» (costa Mediterráneo, realista) | 1920×1080 | es | realista | 20 | ninguno | [hoja](../../docs/img/qa/2026-11-15/global-marsella-realista.jpg) |
| Barrido global «Marsella» (costa Mediterráneo, noche) | 1920×1080 | es | noche | 43 | 2 (LAVADO) | [hoja](../../docs/img/qa/2026-11-15/global-marsella-noche.jpg) |
| Barrido global «Marsella» (costa Mediterráneo, luces) | 1920×1080 | es | luces | 12 | 1 (LAVADO) | [hoja](../../docs/img/qa/2026-11-15/global-marsella-luces.jpg) |
| Barrido global «Marsella» (costa Mediterráneo, satelite) | 1920×1080 | es | satelite | 43 | ninguno | [hoja](../../docs/img/qa/2026-11-15/global-marsella-satelite.jpg) |
| Barrido global «Marsella» (costa Mediterráneo, calles) | 1920×1080 | es | calles | 11 | 1 (CONSOLA) | [hoja](../../docs/img/qa/2026-11-15/global-marsella-calles.jpg) |
| Barrido global «Marsella» (costa Mediterráneo, minimal) | 1920×1080 | es | minimal | 26 | 2 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-marsella-minimal.jpg) |
| Barrido global «Marsella» (costa Mediterráneo, hipsometrico) | 1920×1080 | es | hipsometrico | 19 | ninguno | [hoja](../../docs/img/qa/2026-11-15/global-marsella-hipsometrico.jpg) |
| Barrido global «Marsella» (costa Mediterráneo, tierra) | 1920×1080 | es | tierra | 45 | 1 (BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-marsella-tierra.jpg) |
| Barrido global «Marsella» (costa Mediterráneo, noche-dramatica) | 1920×1080 | es | noche-dramatica | 15 | 3 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-marsella-noche-dramatica.jpg) |
| Barrido global «Marsella» (costa Mediterráneo, coberturas) | 1920×1080 | es | coberturas | 30 | ninguno | [hoja](../../docs/img/qa/2026-11-15/global-marsella-coberturas.jpg) |
| Barrido global «Marsella» (costa Mediterráneo, grabado) | 1920×1080 | es | grabado | 19 | 2 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-marsella-grabado.jpg) |
| Barrido global «Marsella» (costa Mediterráneo, videojuego) | 1920×1080 | es | videojuego | 20 | ninguno | [hoja](../../docs/img/qa/2026-11-15/global-marsella-videojuego.jpg) |
| Barrido global «Cusco» (montaña Andes, documental) | 1920×1080 | es | documental | 29 | ninguno | [hoja](../../docs/img/qa/2026-11-15/global-cusco-documental.jpg) |
| Barrido global «Cusco» (montaña Andes, realista) | 1920×1080 | es | realista | 20 | 2 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-cusco-realista.jpg) |
| Barrido global «Cusco» (montaña Andes, noche) | 1920×1080 | es | noche | 48 | 3 (LAVADO) | [hoja](../../docs/img/qa/2026-11-15/global-cusco-noche.jpg) |
| Barrido global «Cusco» (montaña Andes, luces) | 1920×1080 | es | luces | 11 | 3 (NEGRO LAVADO) | [hoja](../../docs/img/qa/2026-11-15/global-cusco-luces.jpg) |
| Barrido global «Cusco» (montaña Andes, satelite) | 1920×1080 | es | satelite | 41 | ninguno | [hoja](../../docs/img/qa/2026-11-15/global-cusco-satelite.jpg) |
| Barrido global «Cusco» (montaña Andes, calles) | 1920×1080 | es | calles | 11 | 1 (CONSOLA) | [hoja](../../docs/img/qa/2026-11-15/global-cusco-calles.jpg) |
| Barrido global «Cusco» (montaña Andes, minimal) | 1920×1080 | es | minimal | 26 | 2 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-cusco-minimal.jpg) |
| Barrido global «Cusco» (montaña Andes, hipsometrico) | 1920×1080 | es | hipsometrico | 20 | 1 (BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-cusco-hipsometrico.jpg) |
| Barrido global «Cusco» (montaña Andes, tierra) | 1920×1080 | es | tierra | 39 | ninguno | [hoja](../../docs/img/qa/2026-11-15/global-cusco-tierra.jpg) |
| Barrido global «Cusco» (montaña Andes, noche-dramatica) | 1920×1080 | es | noche-dramatica | 13 | 3 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-cusco-noche-dramatica.jpg) |
| Barrido global «Cusco» (montaña Andes, coberturas) | 1920×1080 | es | coberturas | 29 | ninguno | [hoja](../../docs/img/qa/2026-11-15/global-cusco-coberturas.jpg) |
| Barrido global «Cusco» (montaña Andes, grabado) | 1920×1080 | es | grabado | 27 | 3 (LAVADO BACHE) | [hoja](../../docs/img/qa/2026-11-15/global-cusco-grabado.jpg) |
| Barrido global «Cusco» (montaña Andes, videojuego) | 1920×1080 | es | videojuego | 19 | ninguno | [hoja](../../docs/img/qa/2026-11-15/global-cusco-videojuego.jpg) |
