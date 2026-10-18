# Fase 2 · Producción masiva de reels narrativos · propuesta

## Qué se pide
A partir de un **contenido fuente** (transcript, vídeo de alguien hablando, metraje histórico, artículo), producir **en masa** reels verticales para YouTube Shorts, Instagram Reels y TikTok.

Cada reel combina:
- **mapas**;
- **imágenes de archivo**;
- **infografías**;
- **textos con un flujo armónico**;
- **voz en off**.

El sistema decide **cuándo y dónde** entra cada mapa en la narración y **cuánto tiempo** dura. Todo pensado para la legibilidad: cada texto en pantalla el tiempo justo para leerse, ni más ni menos.

## Qué es distinto de Electric Eye
- **Electric Eye es un editor de mapas:** una pieza, un mapa animado, control fino.
- **La Fase 2 es una línea de producción:**
  - entra una fuente y sale un vídeo de 30 a 90 s, con muchos vídeos a la vez;
  - el mapa es solo uno de cinco tipos de plano.

Por eso conviene tratarla como **un producto aparte que usa Electric Eye como su «motor de mapas»**, no como una pestaña más del editor.

## La cadena, sea cual sea la opción

| # | Paso | Qué hace |
|---|---|---|
| 1 | Ingesta | Recibe la fuente: transcript, vídeo con transcripción, URL o texto |
| 2 | Guion | Comprime a 30–90 s con la estructura gancho → contexto → desarrollo → giro → cierre, sin inventar hechos: cada afirmación sale de la fuente o lleva la suya |
| 3 | Lista de planos | Para cada frase decide el tipo de plano (mapa, archivo, infografía, cartela de texto o persona hablando) y su duración, según el tiempo de lectura y de la voz |
| 4 | Producción de cada plano | Mapas con Electric Eye; archivo de bancos libres; infografías con plantillas; texto y subtítulos con el modo reel |
| 5 | Voz en off | Voz sintética o grabada, sincronizada con los subtítulos |
| 6 | Montaje y exportación | Por plataforma, con sus zonas seguras |
| 7 | Revisión | Un juez automático revisa legibilidad, ritmo, zonas seguras y fuentes, y una persona aprueba antes de publicar |

## Las 3 opciones

### Opción A · Módulo «Reels» dentro de Electric Eye
Una pestaña nueva en el editor con la cadena completa: pegas la fuente y sale un borrador de reel en la línea de tiempo, editable.
- **A favor:** reutiliza todo lo hecho (modo reel, zonas seguras, comprobaciones); una sola herramienta; es lo más rápido para ver un primer resultado.
- **En contra:** Electric Eye crece mucho y se vuelve pesado; su línea de tiempo está pensada para mapas, no para mezclar archivo, infografía y voz; producir en masa dentro de un editor es incómodo.
- **Esfuerzo estimado:** medio. Es mi estimación, sin medir.

### Opción B · Producto aparte, «fábrica de reels», que usa Electric Eye como servicio
Un sistema nuevo, en su propio repositorio, con su propia línea de tiempo vertical:
- encarga cada plano de mapa a Electric Eye a través de su conexión de herramientas (MCP) y le devuelve un clip;
- compone el resto: archivo, infografías, subtítulos animados y voz;
- tiene una cola de producción por lotes.

Para componer vídeo con código hay herramientas como Remotion (React) o un montaje con ffmpeg.
> Ojo: la licencia de Remotion es gratuita solo para particulares y empresas pequeñas; para el resto es de pago. **Hay que verificarlo en su página antes de elegirla.**

- **A favor:** cada sistema hace una cosa bien; escala a lotes; Electric Eye sigue ligero; la fábrica puede usar otros motores además de mapas.
- **En contra:** dos sistemas que mantener; hay que definir bien la conexión entre ellos.
- **Esfuerzo estimado:** alto al principio, el que más rinde a largo plazo. Es mi estimación, sin medir.

### Opción C · «Redacción de agentes» sin interfaz nueva
Sin producto nuevo al principio. Dejas fuentes en una carpeta o una hoja de cálculo y un equipo de agentes hace el trabajo:
- **guionista:** escribe el guion;
- **documentalista:** busca archivo libre;
- **director de mapas:** usa Electric Eye;
- **montador:** usa ffmpeg y el modo reel;
- **juez de calidad:** puntúa cada borrador.

Te llegan los borradores para aprobar en una galería sencilla.
- **A favor:** es lo más barato y rápido de arrancar; demuestra el proceso y el estilo antes de construir producto; lo aprendido define qué construir en B.
- **En contra:** depende de sesiones de agentes; no es una herramienta que use un tercero; el control fino es menor.
- **Esfuerzo estimado:** bajo. Es mi estimación, sin medir.

## Recomendación
**Empezar por C y construir B con lo aprendido.**
1. **Fase 2a, opción C, 1–2 semanas:** 10 reels reales de fuentes tuyas, para fijar estilo, ritmo y reglas de legibilidad.
2. **Fase 2b, opción B:** la fábrica, que convierte en producto lo que funcionó.
3. **A queda descartada como destino final:** mezclar producción en masa con el editor lo complicaría para ambos usos.

## Decisiones que necesito de ti

| Decisión | Por qué importa |
|---|---|
| ¿Qué fuentes de vídeo e imágenes vas a usar? | Si son vídeos de terceros (entrevistas, noticieros), los derechos de autor limitan lo que se puede reutilizar. Con la regla de «solo fuentes libres» que fijaste, el archivo saldría de bancos de dominio público o con licencia CC, como Wikimedia Commons, los Archivos Nacionales de EE. UU. o la Biblioteca del Congreso |
| Voz en off: ¿sintética o tu voz? | Las voces sintéticas comerciales son de pago y tienen sus propias condiciones; hay opciones de código abierto con menos calidad. No doy precios porque cambian: hay que mirarlos en cada proveedor |
| Volumen objetivo | ¿Cuántos reels por semana? Define si basta con C o hace falta B pronto |
| Idiomas | ¿Solo español, o también inglés? |
| Marca | ¿Un solo canal o varios estilos? |
