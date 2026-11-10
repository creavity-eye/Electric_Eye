# Mapas de mayor nivel (viernes 13-11 por la noche) — encargo completo
Regla del usuario: «si sube el nivel, debe subir todo»: TODOS los estilos de mapa (atlas, hiperreal, satélite, noche, realista, documental, grabado, minimal, calles, retro, videojuego…). Objetivo: mapas «brutales», precisos y con fuente.

## Zonas de prueba (las mismas para todos los agentes, ES/EN, 16:9 y 9:16)
1. Golfo de Urabá / Necoclí (costa tropical, ciudad pequeña) · 2. Boca Chica, Texas (costa llana, Starbase) · 3. Estrecho de Taiwán (montaña + mar) · 4. Estrecho de Ormuz (desierto + mar) · 5. Donbás, Ucrania (llanura agrícola) · 6. Alpes suizos (alta montaña, nieve).
Escalas: continente (z4–5), región (z8–9), ciudad (z12–13), despegue (z14+ inclinado).

## Agente A · Texturas por cobertura de suelo
- Dato: ESA WorldCover 10 m (CC BY 4.0), por zona bajo demanda con caché en $EE_DATOS_GRANDES/worldcover.
- Estilos foto: mezcla de textura por clase (bosque, cultivo, pasto, matorral, desierto/roca, urbano, nieve, humedal) con texturas CC0 (Poly Haven / ambientCG) sobre la foto EOX, solo donde la foto se queda blanda (z ≥ 13).
- Estilos gráficos: paleta por clase + patrón sutil (punteado de bosque, rayado de cultivo, granulado de desierto) sin parecer foto.
- Créditos en docs/CREDITOS.md.

## Agente B · Relieve y luz
- DEM: Copernicus GLO-30 (licencia Copernicus, libre con atribución) donde esté; Terrarium como reserva.
- Sombreado multidireccional + oclusión del cielo (sky-view) precalculados por tesela en el servidor, con caché.
- Sol real (src/sol-mapa.ts) según lugar/fecha/hora: sombras proyectadas largas (horizon map) con sol bajo.
- Perspectiva aérea: bruma por distancia, cálido al sol / frío en sombra, perfiles de directives/estilo-cine-realista.md.

## Agente C · Mar
- Degradado de profundidad GEBCO por estilo; someras desde la foto (foto) o tintas planas por profundidad (gráficos, como atlas clásico).
- Costa exacta OSM (ya en el repo), sin baches ni bordes rectos (scripts/prueba-mar-sin-bache.mjs).
- Estilos foto: reflejo especular del sol y oleaje muy sutil.

## Comunes
- Presupuesto ≤ ~3 s/fotograma con GPU; el servidor precalcula, el editor solo pinta.
- Medir cada estilo y zona con execution/medir_estilo_video.py y execution/naturalidad_foto.py; láminas antes/después por estilo en docs/img/mapas-nivel/ revisadas con Read y juicio duro.
- Ver con GPU real por el circuito del PC (execution/circuito/pedir.py).
- Pruebas nuevas en scripts/noche/verificar.mjs (datos presentes, determinismo, sin manchas, sin mezcla de idiomas).
- Informe NUMERADO.
