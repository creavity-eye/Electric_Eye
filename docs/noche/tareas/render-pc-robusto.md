# render-pc-robusto · El render del reel Necoclí → ISS termina en el PC del usuario (RTX 4050, 6 GB)

**Origen:** render de revisión del PC del 22-11-2026 20:47 (Bogotá), commit 298e94c2c, informe en
`origin/wip/revision-pc:revisiones/20261122-2047/{estado.txt,resumen.txt,servidor.log}` (léelo entero ANTES de nada).
Falló al 50 % (1145/2280): las piezas 0–30 s salieron; 30–40 s y 40–50 s no salen nunca. Bloquea la confirmación del
golfo de Urabá en la GPU real (t16,7–17,5 y t37,0–37,4), que es lo único que el usuario espera ver.

## Lo que dice el registro (hechos, no hipótesis)
1. **Pieza 40–50 s (página 2):** cientos de `net::ERR_INSUFFICIENT_RESOURCES` y «no avanzó en 300 s (colgada)».
   Chromium da ese error cuando un proceso tiene demasiadas peticiones en vuelo: algo en ese tramo (relevo mapa → órbita,
   Tierra 3D, teselas de detalle, nubes VIIRS/GIBS, luz, batimetría…) pide teselas SIN cola o sin límite, o las
   peticiones se quedan colgadas porque el servidor del PC responde lento (el PC NO tiene GEBCO local: la batimetría sale
   de NOAA ETOPO 2022 remoto desde 9c278fad6, y NOAA es lento por tesela). La cola `DESCARGAS_A_LA_VEZ` de
   `src/espacio/tierra-real.ts` ya existe: averigua QUÉ peticiones se escapan de ella (o de MapLibre) en t40–50.
2. **Pieza 30–40 s (página 1):** «la página del render se cayó (falta de memoria o de la tarjeta gráfica)» tres veces,
   seguida de `THREE.WebGLProgram: Shader Error 0/1282 - VALIDATE_STATUS false` (contexto perdido) y, al final,
   `GPUInitializationError: WebGL2 is required` (Chrome bloquea WebGL tras varios fallos del proceso de la GPU).
3. **Dos páginas en una GPU de portátil de 6 GB:** el banco medía 0,09–0,10 fotogramas/s con UNA página y aun así se
   abrió la segunda; el aviso dice «la configuración más rápida que cabe (1 página(s))» mientras la línea de arriba dice
   «Render en paralelo: 2 página(s)». En el tramo espacial (Tierra 3D a 1920 + mapa) dos páginas pueden agotar la VRAM.

## Qué hay que hacer (de raíz, regla 8)
- **Reproducir aquí** con los datos del PC: servidor con `EE_DATOS_GRANDES` SIN GEBCO local (como el PC) y, si hace
  falta, NOAA lento simulado; renderizar la pieza 40–50 s (y 30–40 s) en SwiftShader contando peticiones en vuelo por
  host/ruta (`page.on('request'/'requestfinished'/'requestfailed')`) y el pico. Escribe la cifra antes y después.
- **Arreglar la causa:** toda descarga del navegador (MapLibre, Three.js, fetch propios) va por una cola con límite y
  reintento; ninguna petición queda colgada sin tiempo máximo (AbortController); el servidor del PC no deja una tesela
  esperando a NOAA indefinidamente (tiempo máximo y respaldo, sin cambiar lo que se pinta cuando NOAA responde).
- **Memoria de la GPU:** la página que se cae no debe tumbar el render: si una página pierde el contexto WebGL o se cae
  dos veces en el mismo tramo, el render sigue con UNA página (sin abrir otra en esa GPU) y lanza un navegador nuevo
  limpio (no el perfil con WebGL bloqueado). Corrige la incoherencia del banco (si con 1 página es lo más rápido que cabe,
  no se abre la 2.ª en el tramo caro; mide el banco por tramo o por coste, `pesosFotogramas`).
- **Prueba en la puerta** (`scripts/prueba-render-fiable.mjs` o una nueva): simula (a) un servidor de teselas lento que
  deja peticiones colgadas → el pico de peticiones en vuelo no pasa de un límite y el fotograma termina; (b) una página que
  pierde el contexto WebGL → el render termina con una página y no repite con el perfil bloqueado; (c) el caso real del
  banco (1 página más rápida) → no se abre la segunda. Cada caso debe FALLAR con el código de main y pasar con el tuyo.
- No cambies lo que se ve: los fotogramas de las piezas 30–50 s en SwiftShader deben ser idénticos (o con diferencia
  justificada y medida) antes y después.

## Cierre
- `node scripts/noche/verificar.mjs` «TODO BIEN» tras `git merge main`.
- Informe con las cifras (peticiones en vuelo antes/después, pieza 40–50 s terminada aquí con datos del PC y su tiempo),
  un aprendizaje en CLAUDE.md (con su prueba) y, al final, la línea para el usuario:
  `powershell -ExecutionPolicy Bypass -File C:\electric-eye\scripts\pc\render-revision.ps1`
  (el render reanuda desde las 3 piezas guardadas en su disco).
- Lo que solo puede comprobarse en la GPU del usuario se dice así, una vez.
