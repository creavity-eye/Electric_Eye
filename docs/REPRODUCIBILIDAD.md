# ¿Quien lo descargue tendrá el mismo resultado que yo?

**Respuesta corta:** con el mismo **proyecto** (`.mapa.json`) y la misma versión de Electric Eye, sí: el mismo mapa,
la misma cámara y los mismos elementos, fotograma a fotograma. Con el mismo **prompt** en el chat, no siempre igual:
Claude puede montar la pieza de otra forma cada vez.

## Lo que es igual en cualquier ordenador

- **Los datos van dentro del repositorio**: países, fronteras, batimetría, relieve, tipografías y modelos 3D. El estilo
  Atlas no descarga nada de internet para pintar el mapa.
- **El render es determinista**: cada fotograma se calcula a partir de su tiempo exacto, no del reloj del ordenador.
  Incluso el tráfico marítimo usa un reparto fijo (no aleatorio): los barcos están en el mismo sitio en cada render.
- **La versión se actualiza sola**: el icono de Electric Eye hace `git pull` al abrirse, así que todos usan la última.
  La versión se ve arriba en el editor (`v AAAA-MM-DD hh:mm`).

## Lo que puede cambiar

| Qué | Por qué | Cuánto |
|---|---|---|
| La composición con el chat | Claude no responde siempre igual al mismo prompt | Puede cambiar encuadres, tiempos y colores |
| Píxeles finos | Cada tarjeta gráfica y navegador suaviza bordes y sombras algo distinto | Inapreciable a simple vista |
| Compresión del vídeo | El codificador por hardware (NVIDIA, Intel, AMD) comprime algo distinto | Inapreciable; el tamaño del archivo varía |
| Velocidad de render | Depende de la tarjeta gráfica | De segundos a minutos por pieza |
| Estilos Satélite y Calles | Se descargan de internet (EOX, OpenFreeMap) | Pueden cambiar si cambian esos servicios |

## Para obtener exactamente el mismo vídeo

1. En el chat: *"guarda el proyecto"* (queda en su carpeta de `Salidas` como `Proyecto (abrir en Electric Eye).mapa.json`).
2. Pasa ese archivo a la otra persona.
3. Ella lo abre (*"abre el proyecto …"* o **Abrir** en el editor) y exporta.

## Requisitos para que funcione igual

- Windows 10/11 (también macOS o Linux a mano), **Edge o Chrome** actualizados y **Node.js 20+** (el instalador lo pone).
- Para el chat: **Claude Code** instalado e iniciado con una cuenta de Claude (o `ANTHROPIC_API_KEY`).
- Una tarjeta gráfica acelera mucho el render. Sin ella funciona, pero lento; el chat avisa con qué tarjeta se renderizó.
