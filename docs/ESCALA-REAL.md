# Escala real de las piezas 3D

Petición del usuario (03-11): «Todos los objetos grandes y realistas deben estar en relación de aspecto real para que
puedan encajar en todo lado; todo con escala real en comparación con el mundo, 100 % exacto, para hacer vídeos de alta
calidad». Este documento fija la regla, dónde vive en el código, qué se corrigió y cómo se comprueba.

## 1. La regla única

1. **Una pieza mide en el mapa lo que dice su ficha.** La ficha es `metros = [largo, ancho, alto]` (m) de cada pieza del
   catálogo (`src/catalogo3d.ts` → `servidor/catalogo3d.json`). Las 662 piezas la tienen (las 42 que no la traían, en
   `MEDIDAS_SIN_FICHA`, con su fuente; §3).
2. **Metros → mapa con la latitud.** En la capa 3D (`src/modelos3d.ts`), la raíz de la pieza se escala con
   `metrosPorUnidad × MercatorCoordinate.meterInMercatorCoordinateUnits()` del punto donde está: el mismo metro que usan
   MapLibre, los edificios de OSM (`src/ciudad-edificios3d.ts`), los monumentos (`src/hitos3d.ts`) y la vida de la ciudad.
   El alto va en el mismo factor (Mercator usa la misma unidad en z), así que la altura también es la real.
3. **Unidades del modelo = metros, vía la ficha.** Los constructores normalizan cada modelo (largo 1, o la dimensión
   mayor 1). `src/escala-real.ts` mide el cuerpo de la pieza ya construida (caja de las mallas visibles y opacas, sin
   estelas, halos, humo ni el detalle lejano) y saca `metrosPorUnidad` = ficha ÷ modelo en la **medida que manda**: el
   largo en todo lo que tiene morro (armas, vehículos, buques, aviones), la mayor en lo demás (el alto de una torre, de un
   cohete o de un rascacielos). Es exacta por construcción y la prueba lo mide en el mapa.
4. **Proporciones entre objetos idénticas a la realidad.** No hay tamaño en pantalla, ni `tam`/`tamano` por pieza, ni
   «carros a la mitad junto a buques», ni mínimos en píxeles. Un portaaviones Ford de 337 m es 21,5 F-35 de 15,7 m; una pila
   Starship de 123,1 m es el 84 % de su torre de 146 m; un M1 Abrams de 9,77 m cabe en un carril de una calle de OSM.
5. **Si a zoom lejano algo no se ve, se ve su marcador, no se agranda.** Cuando la medida mayor de la pieza no llega a
   `MARCADOR_PX` (9 px CSS) se dibuja un marcador plano (círculo blanco con el color del bando, 12,6 px), fundido entre 9 y
   18 px con la pieza. Para leerla, la solución es la ficha/icono o acercar la cámara, nunca agrandar el modelo.
6. **El modo exagerado existe solo si se pide.** Opciones → «Piezas 3D destacadas (no a escala)» / «Enlarged 3D pieces
   (not to scale)» (`opciones.piezasNoAEscala`, apagado por defecto). Con él vuelve lo de antes: unidades de ~70 px × tipo,
   misiles del 6 % del alcance, Starship ×35 con mínimos en píxeles, baterías ×2,2–3,4.

## 2. Exageraciones encontradas y retiradas (por defecto)

| Dónde | Antes | Ahora |
|---|---|---|
| `src/modelos3d.ts` (unidades: pines `unidad`, móviles de ruta, columnas, `simbolo` al acercarse) | ~70 px de largo en pantalla × `tamanoDe` × `tam` × 0,55–1 por zoom; carros ×0,5 junto a buques | metros de la ficha en su latitud; marcador plano por debajo de 9 px |
| `src/capas.ts` (`esloraKm`: la ruta acaba 2 esloras detrás del buque; separación de columnas) | eslora de 70 px | eslora real de la ficha |
| `src/multitud.ts` (multitudes de época del estilo videojuego y humo de artillería) | 70 px × tam | metros de la ficha |
| `src/capa-ataques.ts` + `src/efectos-ataque.ts` (`vueloMisil`) | misil = 6 % del alcance (un balístico de 1.300 km: 80 km) o 30–42 px | cuerpo del misil = su ficha (Kheibar 10,6 m, Tamir 3 m, cohete genérico 3 m); rastro, resplandor y estrella de la cabeza siguen legibles (son su «icono») |
| `src/efectos-ataque.ts` (`cupulaDeHierro`) | lanzadores y radar ×20 o más | ×1 |
| `src/efectos-combate.ts` (`salvaUrbana`, Cúpula/Patriot en ciudad) | ×3,4 / ×2,2 | ×1 |
| `src/mision-starship.ts` + `src/capa-ataques.ts` (lanzamiento) | vehículos, torre y nube ×35, con mínimos de 80 y 72 px | ×1 (real); la traza, los hitos y el marcador de la nave a escala de continente siguen como estaban. La lógica de rumbo no se toca (rama `starship-zoom`). |

Fuera de esto no se tocó: fichas hexagonales y peanas (son iconos de atlas, no objetos), pictogramas `simbolo` (iconos),
monumentos (`src/hitos3d.ts`, ya a su alto real), edificios OSM, vida de la ciudad y kit urbano (ya en metros).

## 3. Medidas que faltaban (fuentes)

- **Starship Block 2**: propulsor Super Heavy 71 m, nave 52,1 m, pila 123,1 m, Ø 9 m (SpaceX, página de Starship). Torre de
  integración de Starbase (OLP-A) ≈ 146 m (Wikipedia, «SpaceX Starbase»); el modelo la hacía de 145 m (−0,7 %) y ahora
  mide 146. Planta de torre + mesa + rampa: medida en el modelo, **estimada ±15 %**.
- **Tamir**: 3 m × 0,16 m (Rafael; Wikipedia, «Iron Dome»). **Lanzador y radar de la Cúpula de Hierro**: estimados sobre
  fotografías (±15 %), Rafael e IAI no publican medidas.
- **Cohete genérico** de los ataques (Grad/Qassam simplificado): 3 m, **estimado ±50 %** (Qassam-2 1,8–2,3 m, Grad 9M22
  2,87 m).
- **Civiles de ciudad y energía** (skyline, hospital, centro de datos, fábricas, satélites, cohetes, silos, maquinaria,
  mina, aeropuerto, presa, centrales, aerogeneradores Vestas V150, plataforma, terminal y metanero Moss de 288 × 49 m,
  oleoducto, gasoducto, torre de alta tensión, puente atirantado): cada constructor ya construía en metros con la
  instalación de referencia que cita su comentario (`src/modelos-civiles-*.ts`); se pasan a la ficha. Las genéricas
  (skyline, hospital, campus, mina, aeropuerto) son «plausibles» (**estimadas ±25 %**); el aeropuerto es un aeródromo
  pequeño ilustrativo y la constelación de satélites, un esquema (en órbita van a decenas de km).

## 4. Proporción interna: qué se corrige y qué no

La medida que manda queda exacta. Las otras dos se comparan con la ficha y **se corrigen por eje** (escala no uniforme en
un grupo interior, una vez por plantilla, `corregirAFicha` en `src/modelos3d.ts`) **solo donde modelo y ficha miden lo
mismo**:

- **Envergadura de aviones y drones de ala fija** (punta a punta del ala, como la caja del modelo): 22 piezas corregidas
  (JF-17 +12 %, Tejas +8 %, KC-46 +7 %, Su-35 +7 %, J-20 +6 %…).
- **Manga de buques modernos y mercantes** (en portaaviones y anfibios, la cubierta de vuelo, que es lo que da su ficha):
  22 piezas (Izumo −14 %, Kaga −14 %, Sa'ar 6 −13 %, Chakri Naruebet −12 %, Canberra −10 %, portaaviones genérico −9 %…).

La tabla completa, antes/después, está en [ESCALA-REAL-INVENTARIO.md](ESCALA-REAL-INVENTARIO.md).

**No se corrigen** (se miden e informan; deformarían modelos hechos con planos porque la ficha y la caja no miden lo mismo):

- alto de **carros**: unas fichas dan el techo de la torre (T-90M 2,22 m), otras los periscopios (Leopard 2A7 3,0 m);
- ancho de **camiones, autobuses y lanzadores sobre ruedas**: la ficha es sin retrovisores (2,55 m legal), la caja los lleva;
- alto de **aviones y helicópteros**: el publicado es en tierra con el tren fuera; el modelo vuela con el tren recogido;
- envergadura del **Tu-160 y el F-14** (ala de geometría variable: el modelo va a media flecha);
- **misiles** (la ficha mezcla diámetro y envergadura de aletas), **submarinos** (timones de popa y vela), alto de **buques**
  (quilla–tope de mástil frente a un casco sin obra viva);
- **barcos de vela, estandartes y piezas de época sin fuente** (remos, vergas, astas): ilustraciones aproximadas.

Por eso el «100 % exacto» se garantiza y se prueba en la medida que manda (y en los anchos corregidos); las demás
desviaciones quedan documentadas por pieza con su motivo.

## 5. Cómo se comprueba

`scripts/prueba-escala-real.mjs` (en `scripts/noche/verificar.mjs`): pone todo el catálogo en el mapa real (render.html,
fotogramas con la capa 3D) a 26° N (Starbase) y 60° N (Helsinki), lee la caja del cuerpo de cada pieza tal como está
(`window.eeEscalaPiezas`) y exige ±2 % frente a la ficha en la medida que manda y en los anchos corregidos; además, Ford /
F-35, pila Starship / torre y Ford / M1 Abrams en la misma escena (±2 %), que a zoom 5 todas vayan como marcador sin
cambiar de tamaño, y que sin la opción no haya exageración (y con ella, sí).

Escenas de comparación (borrador 720p, 16:9 y 9:16): `docs/img/escala-real-*.jpg` (portaaviones en Norfolk, Starship
junto a su torre en Starbase, carro en una calle de Kiev, F-35 en la pista de Nellis).

## 6. Para piezas nuevas

- Toda pieza nueva del catálogo lleva `metros` con fuente (o «estimado ±x %»). Sin ellos la prueba falla.
- Si la caja del modelo no coincide con la ficha en su medida que manda, no hay que tocar nada: la capa la escala. Si la
  envergadura o la manga se apartan > 2 %, `corregirAFicha` las ajusta; mejor aún, corregir el constructor.
- Nunca un `Math.max(px, …)` ni un factor «para que se lea» en una pieza: si no se lee, marcador, ficha o cámara.
