# Electric Eye · hoja de ruta hacia el nivel Caspian Report

Estado a 16/10/2026 (tras la tercera noche: foco, épocas, colores de bloque, render más rápido). El historial completo está en
[`CHANGELOG.md`](../CHANGELOG.md). Lo que se compara con Caspian Report sale de medir fotogramas de un vídeo suyo
(`referencias/caspian-report-ficha.md`). No sabemos con qué programa hacen sus mapas.

## 1. Qué tenemos

| Área | Qué hace Electric Eye hoy | Comprobado |
|---|---|---|
| Mapa base | Estilo Atlas con la paleta medida, relieve fijo tipo grabado (solo montañas), mar en terrazas por profundidad, costas sin trazo, fronteras finas | Vista previa y vídeo |
| Estabilidad | Sin "hervor" de tierra ni mar; cámara continua sin paradas; control de saltos en cada render | Medido: 0 saltos, textura −70 % |
| Rótulos | Solo los países de la historia, en serifa tumbada sobre el mapa; aparecen cuando el país entra | Vídeo |
| Piezas 3D | Modelos 3D reales (Three.js) con luz y sombra: tanque, destructor, portaaviones, submarino, petrolero, portacontenedores, caza, helicóptero, drones, Shahed, misil; fichas hexagonales y peanas en 3D | Vista previa y vídeo |
| Iconos | 19 siluetas propias: soldado, infante, tanque, barco, submarino, avión, helicóptero, dron, dron de ala fija, Shahed, enjambre, misil, explosión, ancla, nuclear, petróleo, fábrica, mando, satélite | Hoja de iconos |
| Cámara | Planos de documental (establecer, acercar, alejar, órbita, deriva, seguir ruta) con límites de velocidad; deriva continua | Vídeo (chat → render) |
| Conflicto y comercio | Foco que oscurece el resto, tramas de zonas en disputa o guerrilla, tráfico marítimo con decenas de barcos 3D | Vista previa y vídeo |
| Movimiento | Flechas de ataque en 3D que avanzan, rutas que se dibujan, unidades que viajan por la ruta (drones, misiles, aviones), frentes que barren un país, objetivos que laten, radares, columnas 3D | Vista previa |
| Texto | Títulos en Oswald con barra de acento, rótulos de papel, fuente en pantalla | Vídeo |
| Óptica | Desenfoque de profundidad, viñeta, etalonaje cálido, desenfoque de movimiento opcional | Vídeo |
| Archivo y datos | Recortes de archivo en marco de televisor antiguo, papel o limpio; gráficos de barras marrones que crecen | Vista previa |
| Drones | Cuadricóptero, ala fija (tipo Bayraktar), Shahed y enjambre; vuelan por su ruta orientados al rumbo | Vídeo (chat → render) |
| Formatos | 16:9, 9:16 (Reel, con zona segura), 4:5, 1:1, 4K | Vídeo |
| Flujo | Chat dentro del editor → Claude monta, revisa y exporta → render en segundo plano → control de calidad → archivo en `D:\Electric Eye (Carpeta Madre)\Salidas` | Prueba de punta a punta |

## 2. Qué falta para ser más Caspian

Por orden de impacto en pantalla:

1. **Vídeo de archivo** dentro del marco (hoy el recorte admite fotos; falta clip de vídeo).
2. **Más tipos de gráfico** (líneas, comparativa) además de las barras. Ya hay **cifras animadas** pegadas al mapa.
3. **Retratos en fichas** (líderes): ya hay fichas de líder con retrato; falta una biblioteca y recorte automático.
4. **Banderas reales** en fichas y unidades (ahora es un paño del color del bando).
5. ~~Modelos 3D reales~~ **hecho** (modelos propios en Three.js; se pueden cargar `.glb` de Kenney o Quaternius en
   `public/modelos/`). Siguiente: más modelos (lanzamisiles, defensa antiaérea, tropas en formación).
6. **Guion → escenas**: pegar el guion de un vídeo y que Claude proponga y monte una pieza por párrafo, con duración
   ajustada a la locución.
7. ~~Fronteras en disputa~~ **hecho**: capa «Territorios en disputa» (47 nombres en español) y **fronteras por época**
   (1914–1994).
8. **Plantillas de escena** reutilizables (bloqueo naval, ofensiva terrestre, ruta comercial, alcance de misiles).

## 3. Cómo lo organizamos

```
Guion ──► Escenas (Claude) ──► Electric Eye (chat) ──► Render en segundo plano ──► Control de calidad ──► Edición final
                                    ▲                                                     │
                                    └──────────── correcciones automáticas ◄──────────────┘
```

- **Motor** (`src/`): el mapa y sus elementos. Cambios visuales siempre con prueba de render y medición.
- **Dirección** (`servidor/guia-de-direccion.md`): las reglas de estilo que sigue Claude. Cada lección de un vídeo
  revisado se convierte en una regla aquí.
- **Producción** (`servidor/render.mjs`, `scripts/analizar-video.py`): render, control de calidad y análisis.

## 4. Cómo trabajarlo de forma profesional

1. **Una pieza = un párrafo del guion** (8–20 s). Nada de piezas largas: se revisan y corrigen mejor.
2. **Pedir siempre** formato, duración, protagonista, acción en orden y título (ver la fórmula en el chat).
3. **Revisar en el editor con ▶** antes de exportar; exportar la final a 30 fps.
4. **Control de calidad**: si el chat avisa de saltos, pedir "corrige los saltos y exporta otra vez".
5. **Mandar cada vídeo final** para análisis cuando algo no convenza: cada problema encontrado se corrige en el motor
   y en la guía, para que no vuelva a pasar.
6. **Edición final** en Premiere o CapCut: locución, música y archivo entre mapas.

## 5. Siguientes mejoras investigadas

Técnicas de documental recogidas de referencias públicas (MapLibre, deck.gl, shipmap.org, mapas de control de ISW,
GEOlayers), por orden de impacto:

1. **Mapa de situación** en una esquina (globo pequeño con el encuadre marcado).
2. **Contadores animados** (cifras que suben, con tipografía de ancho fijo).
3. **Líneas de frente con dientes** hacia el atacante y morfing entre fechas.
4. **Estelas** detrás de barcos y aviones (estilo TripsLayer).
5. **Sombras proyectadas reales** de las piezas 3D (mapa de sombras) en vez de mancha difusa.
6. **Escala y leyenda** que aparecen con cada color.
