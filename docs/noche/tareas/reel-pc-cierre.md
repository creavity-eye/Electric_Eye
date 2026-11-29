# reel-pc-cierre · El reel Necoclí → ISS aprobado también por el juez del PC

**Origen:** render del PC del 23-11 16:50 (commit 31558b610, RTX 4050): terminó (2280/2280, 21 min, batimetría NOAA,
el golfo ya sin cuadrícula), pero el juez del PC dice **RECHAZADO** (`origin/wip/revision-pc:revisiones/20261123-1650/juez.log`):
- [alta] MP4: 6,5 Mbps < 8 Mbps (YouTube 1080p30); el máster de Electric Eye pide 0,35 bpp ≈ 22 Mbps.
- [media] MAR-TRAMA t72 y t74: el agua repite un dibujo (trama 0,22; real ≤ 0,15).
- [media] sin pista de audio (NO se añade música aquí: necesita decisión del usuario; solo anótalo).
Y el defecto visto el 23-11: en t47–48 la nave toca el borde superior y pasa bajo el panel de velocidad
(`ENLACE_BAJA` en `src/camara-orbita.ts`; con 35 m la nave baja a y 0,49 pero la Tierra cae al 37 % < 42 %).

## Qué hacer (de raíz, regla 8; cada arreglo con prueba que falle antes y pase después)
1. **Tasa del MP4:** averigua por qué el render del PC sale a 6,5 Mbps (codificador del navegador/mediabunny, unión de
   piezas, `servidor/render.mjs`/`servidor/tramos.mjs`) y fíjala al máster (≥ 0,35 bpp; el juez local debe dar la misma
   cifra que el del PC). Prueba en node o en la de tramos que lea la tasa del vídeo unido.
2. **Nave t47–48:** otro encuadre del enlace con la inserción que deje la nave dentro del cuadro y fuera del panel
   (aire ≥ 1,5 % del alto) con la Tierra ≥ 42 %: p. ej. mover la nave al lado libre o cambiar el campo, no bajar la
   mirada sola. Comprobación en node en `scripts/prueba-encuadre-orbita.mjs`.
3. **MAR-TRAMA t72–74:** mide qué periodo y dirección domina (autocorrelación) en esos fotogramas del PC y arregla la
   causa (oleaje o textura repetida de la Tierra 3D), sin romper el resto del mar.
Cierra con: juez de entrega local APROBADO en las 4 variantes con los datos del PC (sin GEBCO local), Read de t44–t76,
lámina `docs/img/reel-pc-cierre.jpg`, aprendizaje en CLAUDE.md con su prueba. Sin puerta completa (la pasa el coordinador).
