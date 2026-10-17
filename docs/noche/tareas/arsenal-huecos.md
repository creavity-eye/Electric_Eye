# arsenal-huecos · Sistemas propios que faltan en los 30 países
Estándar obligatorio: docs/noche/estandares/armas.md. Cobertura actual (node -e sobre servidor/catalogo3d.json, piezas de origen propio): EGY 0, VNM 0, SAU 0, THA 0, DZA 0, SGP 0, IDN 1, AUS 2, CAN 2, ITA 3, BRA 3, POL 3, GBR 4. Esos países «usan» importados con su pintura, pero faltan sus sistemas emblemáticos propios. Crea src/armas-paises-huecos.ts con ARMAS_PAISES_HUECOS (mismo nivel de calidad que las familias ya aprobadas; reutiliza KIT_BLINDADOS de src/armas-blindados.ts y las herramientas navales/aéreas existentes):
- GBR: destructor Type 45, fragata Type 26, Ajax, Sky Sabre (CAMM), dron Watchkeeper.
- FRA: obús CAESAR (camión), VBCI, Griffon, submarino Suffren (Barracuda), fragata Horizon.
- DEU: PzH 2000, Puma, fragata F125, submarino Type 212A.
- ITA: Freccia, helicóptero AW249/A129 Mangusta, LHA Trieste, M-346.
- JPN: fragata Mogami, portahelicópteros Izumo, Type 16 MCV.
- KOR: FA-50, K21.
- BRA: KC-390 Millennium, A-29 Super Tucano.
- AUS: MQ-28 Ghost Bat, fragata Hunter, Bushmaster, Hawkei.
- SGP: Bionix II, Hunter AFV, fragata Formidable, submarino Invincible (218SG).
- IDN: KCR-60 (lancha de misiles).
- POL: Borsuk, Piorun (lanzador portátil con tirador o en vehículo Poprad).
- EGY: Ramses II, Fahd.
- VNM: corbeta Molniya (Project 12418) con pintura vietnamita.
- SAU / THA / DZA: si no hay sistema propio relevante, asegúrate de que sus importados principales llevan su pintura y bandera correctas (revísalo en el banco) y documenta la decisión.
Engancha en FAMILIAS de src/catalogo3d.ts + SINONIMOS; regenera el catálogo (node scripts/generar-catalogo3d.mjs) y la tabla (node scripts/generar-tabla-catalogo3d.mjs; añade cabecera de familia si hace falta). Banco scripts/arsenal-huecos/; imágenes docs/img/arsenal-huecos.jpg y 2–3 detalles. Al final imprime la tabla de cobertura por país actualizada en el informe.
