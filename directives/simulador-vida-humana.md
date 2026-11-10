# Electric Eye: simulador de la vida humana
**Objetivo.** Simular de forma creíble y verificable la vida humana en la Tierra, en el espacio y donde haga falta.

## Estándar visual (no negociable)
| Eje | Exigencia | Cómo se comprueba |
|---|---|---|
| Texturas | Satélite/foto/PBR reales con fuente; sin color plano ni manchas | Varianza local y detector de zonas planas en fotogramas |
| Luz | Sol físico según lugar, fecha y hora; exposición y atmósfera coherentes | Dirección de sombras vs. azimut solar calculado |
| Sombras | Proyectadas, de contacto y autosombra en toda pieza y relieve | Fotograma con y sin sombras: diferencia medible |
| Referentes | Al menos 1 referente real analizado por pieza o escena nueva | `referencias/videos/<x>/ficha.md` enlazada en el commit |
| Datos | Cifras, fechas, lugares con fuente; incertidumbre marcada | Revisor de cifras / `dato_con_fuente` |
| Idiomas | Todo en ES y EN, sin mezclar | Pruebas de idioma |

## Dominios y qué debe sentirse real
- **Combates, guerras, ataques**: unidades y armas reales, trayectorias y tiempos físicos, terreno real, humo/fuego/polvo con luz.
- **Hackeos y ciberataques**: infraestructura real (cables, centros de datos, rutas), cronología verificada; nada de «pantallas de película».
- **Historias de individuos / vidas (escritores, ingenieros, cualquier vida)**: lugares y épocas reales, mapas de su época, objetos y edificios de su tiempo.
- **Historias de objetos**: cadena de valor real, fábricas y rutas reales, la pieza 3D con materiales fieles.
- **Espacio**: órbitas, escalas y tiempos reales; Tierra de calidad foto; transiciones continuas mapa↔espacio.

## Proceso
1. Buscar referentes (directiva `referencias-video.md`). 2. Fijar datos con fuente. 3. Construir con herramientas existentes.
4. Medir con pruebas (tabla de arriba). 5. Revisar fotogramas con juicio duro. 6. Registrar el aprendizaje en CLAUDE.md.
