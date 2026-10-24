# G · datos con fuente automática
1. Módulo servidor/datos/ con conectores a APIs abiertas y con licencia libre: Banco Mundial (indicadores), Wikidata (CC0), EIA (si responde), R4V. Cada dato devuelve valor + fuente + URL + fecha de consulta; caché en disco.
2. Herramienta MCP `dato_con_fuente` y uso en el chat: el guionista pide cifras ahí, no de memoria.
3. Revisor: una cifra en pantalla sin entrada en servidor/datos/cifras-verificadas.json o sin fuente del conector → aviso bloqueante (con lista de excepciones explícitas).
4. Prueba en verificar.mjs (con red simulada si no hay red). Comprobar con 3 plantillas.
