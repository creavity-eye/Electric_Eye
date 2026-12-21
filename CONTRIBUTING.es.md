# Cómo contribuir

Gracias por querer mejorar Electric Eye. Las reglas son pocas.

## Preparar el entorno

```bash
git clone --depth 1 https://github.com/creavity-eye/Electric_Eye.git
cd Electric_Eye
npm install
npm run dev        # editor con recarga en caliente (http://127.0.0.1:5173)
npm run iniciar    # versión completa: editor compilado, puente, chat y render en segundo plano
```

## Antes de abrir un pull request

1. `npm run build` sin errores. Compila TypeScript y regenera `dist/`, que va en el repositorio porque los usuarios
   arrancan el editor compilado.
2. **Prueba visual**: cualquier cambio en el mapa se comprueba con un fotograma (`vista_previa` desde el chat, o
   **Capturar PNG**) y, si afecta al movimiento, con un vídeo corto pasado por el control de calidad:
   `python3 scripts/analizar-video.py video.mp4 --hoja hoja.png`.
3. Si cambias cómo debe dirigir Claude, actualiza `servidor/guia-de-direccion.md`: es lo que lee el chat.

## Estilo del código

- Nombres, comentarios y textos en español, como el resto del proyecto.
- Comentarios que expliquen **por qué**, no qué.
- Nada de datos inventados: cifras, fronteras y nombres salen de fuentes con licencia compatible (ver
  `docs/CREDITOS.md`).

## Informar de un problema

Abre un *issue* con la plantilla **Problema** y adjunta, si puedes, el vídeo o el PNG y el proyecto
(`salidas/proyectos/*.mapa.json`). Con el proyecto se reproduce el fallo exacto (ver `docs/REPRODUCIBILIDAD.md`).
