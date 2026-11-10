# Analizar un vídeo de referencia fotograma a fotograma
**Entradas.** Un vídeo (archivo local, Drive o enlace público con licencia que permita el análisis).
**Herramienta.** `python3 execution/extraer_fotogramas.py <video> --nombre <slug> [--fps 2]`.
**Salidas.** `referencias/videos/<slug>/` con `fotogramas/`, `cortes/` (un fotograma por cambio de plano), `hojas/` (contactos 5x4 con hora) y `ficha.md`.
Los fotogramas NO se versionan si pesan > 20 MB en total o el vídeo no es nuestro: se guardan en `.tmp/referencias/` o en el disco externo del usuario (`E:\ELECTRIC EYE MEJORA\01_REFERENCIAS_VIDEO\<slug>\`); en git solo `ficha.md` y 1–3 hojas.

## Pasos
1. Extraer. 2. Revisar TODAS las hojas y cada corte con Read. 3. Rellenar la ficha (planos, luz, sombras, texturas, ritmo, rótulos).
4. Convertir cada hallazgo en una regla general (módulo + prueba), nunca en un parche para un vídeo.
5. Comparar nuestro fotograma equivalente con el del referente, lado a lado, en `referencias/videos/<slug>/comparacion-*.jpg`.

## Casos extremos
- Vídeo enorme (> 1 GB): bajar `--fps` a 0.5 y analizar a fondo solo los cortes.
- Sin fuente/licencia clara: sirve para estudiar estilo, nunca como dato.
