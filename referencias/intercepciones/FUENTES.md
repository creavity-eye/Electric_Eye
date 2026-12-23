# Referentes de intercepciones (Cúpula de Hierro)

Fotos con licencia libre de Wikimedia Commons, descargadas en miniatura de 1280 px el 23-12-2026. Sirven para medir la
forma de una intercepción en el aire frente a un impacto en tierra (`src/efectos-ataque.ts`, `intercepcion` e
`impacto`; prueba `scripts/prueba-particulas.mjs`). Atribución obligatoria: autor, licencia y enlace.

| Archivo | Qué muestra | Original | Autor | Licencia |
|---|---|---|---|---|
| `intercepcion-tel-aviv-2014.jpg` | Dos intercepciones de la Cúpula de Hierro sobre Tel Aviv (24-7-2014), vistas desde la calle: dos bolas de humo claro, pequeñas y compactas, en cielo azul; nada sube del suelo | [File:IronDome-intercepted-rockets-over-Tel-Aviv-2014-07-24.jpg](https://commons.wikimedia.org/wiki/File:IronDome-intercepted-rockets-over-Tel-Aviv-2014-07-24.jpg) | MathKnight-at-TAU (24-7-2014, 11:20) | CC BY 4.0 |
| `lanzamiento-tamir-noche-2014.jpg` | Lanzamiento nocturno de un Tamir (Operación Margen Protector, 2014): la columna blanca de humo es del LANZAMIENTO, en el suelo, no de la intercepción | [File:Iron Dome in Operation Protective Edge.jpg](https://commons.wikimedia.org/wiki/File:Iron_Dome_in_Operation_Protective_Edge.jpg) | Fuerzas de Defensa de Israel | CC BY-SA 3.0 |
| `lanzamiento-tamir-dia-2022.jpg` | Lanzamiento diurno de un Tamir (Operación Amanecer, 2022): nube blanca de salida junto al lanzador | [File:Operation Breaking Dawn I.jpeg](https://commons.wikimedia.org/wiki/File:Operation_Breaking_Dawn_I.jpeg) | Fuerzas de Defensa de Israel | CC BY-SA 3.0 |

No se pudieron bajar (Commons respondió 429 por política de robots): `Operation_Shield_and_Arrow_XVI.jpg`,
`Operation_Shield_and_Arrow_XVII.jpg` y las de Flickr de la Operación Margen Protector. La de `Operation_Shield_and_Arrow_XV`
resultó ser un retrato de soldados con el lanzador detrás (sin intercepción) y se descartó.

## Lo que enseñan (medido, 23-12-2026)

| Medida (`intercepcion-tel-aviv-2014.jpg`, recortes de 70–80 px alrededor de cada bola) | Valor | Qué significa |
|---|---|---|
| Aspecto ancho / alto de la bola | 0,97 y 0,80 | Una bola compacta, algo más alta que ancha; ni columna ni hongo |
| Relleno de su caja | 0,56 y 0,53 | Contorno de coliflor (lóbulos), no un disco |
| Color medio de la bola / cielo | (120, 172, 226) / (77, 130, 194) | Humo claro y fino que deja ver el cielo; nada de negro |
| Columna desde el suelo | ninguna | La intercepción es aérea: el humo se queda a su altura y deriva con el viento |

Lo que no se ve en estas fotos y sí en los vídeos de agencias (Reuters, AP, IDF): los restos encendidos que caen tras el
destello, cada uno con un hilo fino de humo (la «medusa» de las intercepciones de noche). El efecto los dibuja como
restos que caen hasta el suelo con su hilo, sin hilo que suba.

Frente a eso, el impacto de una cabeza de guerra en tierra es una columna oscura que sube del suelo con polvo alrededor:
por eso la forma del impacto se conserva y solo se limita su tamaño en pantalla (`IMPACTO_MAX_PX`), para que una
cabeza de ~500 kg no levante un hongo de 150 km sobre las intercepciones del mismo plano.
