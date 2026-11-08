# Estaciones espaciales

Petición del usuario (04-11): estaciones espaciales actuales con diseño exacto, «100 % exacto; si no se logra, mejor no
hacerlo». Qué entra, qué no y por qué, con cada medida y su fuente.

## 1. Qué entra: la ISS (clave `iss`)

| | |
|---|---|
| Modelo | **Oficial de NASA**: «International Space Station (ISS) (D) (IGOAL)», NASA 3D Resources (Integrated Graphics, Operations and Analysis Laboratory, JSC), github.com/nasa/NASA-3D-Resources, commit 11ebb4e. Configuración actual: Nauka, Prichal, iROSA, Bishop, BEAM. |
| Licencia | README del repositorio: «free and without copyright» (ficha del repositorio: NASA Open Source Agreement 1.3). Uso según las normas de medios de NASA (nasa.gov/nasa-brand-center/images-and-media): se cita «NASA», no implica respaldo, sin logotipos de NASA. En `public/ATRIBUCIONES.md` y en la ficha (`licencia`, `licencia_en`). |
| Archivo | `public/modelos/iss.glb`, 13,6 MB (el original pesa 96 MB) |
| Código | `src/estaciones-espaciales.ts` (carga, ficha, puertos, órbita); familia `estaciones()` en `src/catalogo3d.ts`; la espera `precargarModelos()` (`src/modelos3d.ts`) |

### Conversión (`scripts/estaciones/convertir-iss.mjs`)

- Los datos del CAD están en **pulgadas**. El .glb publicado los escala con **−0,00258 en los tres ejes**: una inversión,
  o sea la estación **en espejo** (Kibo a estribor). La foto NASA iss072e316172 la tiene a babor. Aquí: ×0,0254 (metros)
  y 180° sobre x → +x avance, +y cenit, +z estribor; en el mapa, z arriba.
- **Paneles a beta 0** (el original los trae de canto): así se mide «de punta a punta» como NASA.
- Piezas sueltas < 0,3 m de diagonal quitadas (tornillería, asas, rótulos; invisibles a escala de mapa), malla de 2,55 M
  a 0,85 M triángulos, normales con pliegue de 35°, texturas WebP 512 px, compresión meshopt.

### Medidas (prueba `scripts/prueba-estaciones.mjs`, en `scripts/noche/verificar.mjs`)

| Medida | NASA | .glb | Desvío |
|---|---|---|---|
| Armadura de punta a punta de los paneles («Truss Length») | 109 m (357,5 ft) | 108,29 m | −0,65 % |
| La misma, cifra de 356 ft | 108,5 m | 108,29 m | −0,19 % |
| Par de alas de punta a punta («Solar Array Length») | 73 m (239,4 ft) | 73,42 m | +0,57 % |
| Alto (paneles a beta 0) | no publicado | 30,5 m | medido en el modelo |

Fuente: NASA, «International Space Station Facts and Figures» (hoja de abril de 2020). Ficha del catálogo: 109 × 73 × 30,5 m.
La prueba también exige: sin espejo (Kibo a babor, Columbus a estribor, Cupola y Prichal al nadir, Zvezda a popa),
licencia y fuente ES/EN, nombres ES/EN, 6 puertos dentro de la caja y que Tiangong no esté.

Comparativa con la foto y el render oficiales: `docs/img/estaciones-iss-comparativa.jpg`. Las diferencias con la foto
son solo de postura (giros alfa/beta de paneles y radiadores) y las naves atracadas, que el modelo no trae.

### Puertos de acoplamiento (para el acoplamiento del Starship y la base espacial)

En la ficha (`servidor/catalogo3d.json` → `puertos`; en el código, `ESTACIONES.iss.puertos`). Marco de la pieza, metros
del modelo (en el mapa la pieza va a su ficha, ×1,0065): **x = avance (velocidad), y = babor, z = cenit; origen en el centro
de la planta, a la altura de la base**. Medidos en el .glb con `scripts/estaciones/puertos-iss.mjs` (±0,5 m).

| id | Puerto | p (m) | sentido | Mecanismo | Lo usan |
|---|---|---|---|---|---|
| `ida-2` | IDA-2, Harmony delantero (PMA-2) | 16,29 · 0,17 · 16,55 | +x | IDSS | Crew/Cargo Dragon, Starliner |
| `ida-3` | IDA-3, Harmony cenital (PMA-3) | 11,68 · 0,17 · 22,50 | +z | IDSS | Crew/Cargo Dragon, Starliner |
| `poisk` | Poisk (MRM-2), cenital | −29,98 · 0,72 · 25,99 | +z | SSVP ruso | Soyuz, Progress |
| `rassvet` | Rassvet (MRM-1), nadir | −11,17 · −0,29 · 10,88 | −z | SSVP ruso | Soyuz, Progress |
| `zvezda-popa` | Zvezda, popa | −35,68 · 0,03 · 18,12 | −x | SSVP ruso | Progress (reelevaciones) |
| `prichal-nadir` | Prichal, nadir | −23,73 · −0,01 · 0,29 | −z | SSVP ruso | Soyuz, Progress |

Uso de cada puerto: NASA (Harmony delantero y cenital con IDA-2 e IDA-3 para Dragon y Starliner) y Roscosmos (Poisk,
Rassvet, Prichal y popa del Zvezda para Soyuz y Progress). Un Starship no se ha acoplado nunca a la ISS: si se dibuja, el
puerto compatible es un IDSS (`ida-2` o `ida-3`).

Órbita de referencia en la ficha (`orbita`): 51,64° de inclinación, 370–460 km (NASA; ≈ 400 km, varía con las
reelevaciones). Se coloca en órbita con la API de la base espacial (docs/ESPACIO.md, rama espacio-base).

## 2. Qué no entra: Tiangong

Descartada, por la regla «si no es exacto, no se hace»:

- **No hay modelo oficial ni con licencia libre y fiel.** CMSA no publica modelos 3D; NASA 3D Resources no la tiene; los
  modelos de terceros (Sketchfab y similares) no citan planos ni licencia libre comprobable.
- **Las fuentes primarias no dan las medidas que se ven.** CMSA publica largo, diámetro y masa de cada módulo (Tianhe
  16,6 × 4,2 m; Wentian y Mengtian 17,9 × 4,2 m), pero no la envergadura ni el ancho de los paneles
  flexibles de Wentian y Mengtian (lo que domina la silueta; no hay cifra oficial),
  ni los radiadores, ni la posición exacta de los puertos. Un modelo hecho sobre fotos no se puede comprobar a ±2 % en lo
  que más se ve, así que no se incluye.

Si CMSA publica un modelo o planos con esas medidas, se añade como la ISS (ficha con fuente, prueba ±2 %, comparativa).
