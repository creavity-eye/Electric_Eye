# noche-luz-iss · La noche de ciudad a la altura de las fotos de la ISS

**Objetivo:** que «luces», «noche» y «noche dramática» pasen por una foto real de la ISS en el navegador, no solo en node.

## Abierto (medido, aprendizajes del 17-11)
1. **Fracción encendida**: en el navegador, lo encendido es el ~3 % del cuadro de la prueba de noche dramática frente al 11–13 % de la
   ISS (el cuadro es casi todo ciudad: mediana 0,23 frente a 0,18). Es calibración de la tesela (`servidor/luces-teselas.mjs`), no del navegador.
2. **Sodio de los tonos medios**: R/B 1,85 frente a 2,6–3,4 de ISS035-E-8056 entre 0,2 y 0,5 de luminancia.
3. **Grano**: el de 2013 es más punteado que la foto (L/local p90 1,59 frente a 1,35); los focos de los polígonos industriales de Nueva
   Jersey salen en racimos blancos.

## Cómo se mide
- `execution/medir_noche.py --mpx` sobre el lienzo del navegador (`eeMapaFotograma`, sin la cartela del pin: `EE_GLOBAL_SIN_PIN=1`) y
  sobre ISS035-E-8056 / ISS064-E-16772 (`referencias/noche/FUENTES.md`), en el mismo encuadre.
- Nueva York y Marsella a z10 y z12; que «luces» siga distinta de «noche dramática».
- Pruebas: `scripts/prueba-luz-urbana.mjs` (amplía con los tres puntos), detector global con `--noche`.
- Lámina `docs/img/noche-luz-iss.jpg` (nuestra junto a la ISS, mismo encuadre). Juez absoluto: «¿pasa por foto de la ISS?».
