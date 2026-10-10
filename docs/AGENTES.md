# El equipo de agentes

Cada pieza la hace un equipo, no un solo asistente. El chat de Electric Eye es el **director**. Reparte el trabajo
entre cuatro agentes especializados, cada uno con su papel y solo con las herramientas que necesita. La definición
está en [`servidor/agentes.json`](../servidor/agentes.json).

```mermaid
flowchart TD
  U([Encargo del usuario]) --> D{{Director<br/>chat}}
  D --> G[🎬 Guionista<br/>escaleta: qué, cuándo, por qué]
  G --> V1[🔍 Verificador<br/>lugares, unidades reales, sin cifras inventadas]
  V1 --> D2[Director monta elementos]
  D2 --> C[🎥 Camarógrafo<br/>planos y encuadre]
  C --> V2[🔍 Verificador<br/>revisa lo montado]
  V2 --> Q[✅ Control de calidad<br/>rúbrica 1–10]
  Q -- CORREGIR --> D2
  Q -- APROBADO --> E[Exportar en segundo plano]
  E --> R[Control de saltos del vídeo]
  R --> I([Informe de calidad al usuario])
```

| Agente | Qué hace | Herramientas |
|---|---|---|
| 🎬 **Guionista** | Convierte el encargo en una escaleta: tramos de tiempo, plano de cámara, qué entra y **por qué está** (qué explica). Decide las piezas 3D según la realidad y lo que **no** se pone. | guía, buscar lugar, ver estado |
| 🔍 **Verificador** | Precisión: lugares con coordenadas reales; unidades que correspondan al actor (un portaaviones solo si ese país lo tiene); rutas marítimas que no crucen tierra; ninguna cifra sin fuente. Marca lo que debe confirmar el usuario. | guía, buscar lugar, ver estado, vista previa |
| 🎥 **Camarógrafo** | Monta la cámara con planos de documental (establecer, acercar, órbita, deriva, seguir ruta, alejar) dentro de los límites de velocidad, y comprueba con la hoja de contactos que la acción está en cuadro cuando ocurre. | planos de cámara, vista previa, hoja de contactos |
| ✅ **Control de calidad** | Puntúa la pieza con la rúbrica y devuelve correcciones concretas. Es exigente: aprueba solo si todas las notas llegan a 8. | hoja de contactos, vista previa, ver estado, estado de exportación |

## Rúbrica del control de calidad

| Criterio | Qué mira |
|---|---|
| **Coloración** | Paleta del atlas, colores por bando coherentes, contraste legible, nada chillón. |
| **Parecido con CaspianReport** | Atlas crema, relieve sobrio, mar en terrazas, piezas sobrias, rótulos con serifa, cámara inclinada que deriva. |
| **Profesionalismo al mostrar y contar** | Un protagonista por plano, orden claro, ritmo, nada tapa la acción, títulos legibles. |
| **¿Resuelve lo que se ordenó?** | Comparación punto por punto con el encargo. |
| **Economía** | ¿Cada elemento es clave? Lista lo que sobra o se puede mejorar. |

Cada criterio se puntúa de 1 a 10 con su motivo. Con alguna nota por debajo de 8, el director aplica las correcciones
y vuelve a pedir nota, con un máximo de 3 rondas. Al final el chat muestra el **informe de calidad**: las cinco notas,
la ruta del vídeo y lo que queda por confirmar.

## ¿Merece la pena?

- **A favor:** un revisor separado detecta lo que el director pasa por alto, como un encuadre que deja fuera la
  acción, una unidad que no corresponde a la realidad o un elemento que sobra. La escaleta previa obliga a que cada
  elemento tenga una razón de estar.
- **En contra:** cada pieza tarda más, entre 5 y 15 minutos más de chat según el número de rondas, y gasta más uso
  de la cuenta de Claude.
- **Cuándo saltarlo:** para cambios pequeños en una pieza ya hecha ("mueve el título", "cambia el color"), el
  director corrige directamente y solo pide nota al control de calidad.
