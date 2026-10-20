# cifras-fuente · datos con fuente automática (mejora de plataforma)
1. Verificar EN LÍNEA (WebSearch/WebFetch) todas las cifras de las plantillas contra la fuente primaria; corregir y registrar URL + fecha de consulta. Si no hay red, decirlo y no marcar nada como verificado.
2. Plataforma: módulo servidor/datos/ con conectores a APIs abiertas (Banco Mundial, EIA, ACLED solo si licencia lo permite, SIPRI si hay descarga libre, Wikidata) que devuelven cifra + fuente + fecha; herramienta MCP `dato_con_fuente`; el revisor bloquea una cifra en pantalla sin fuente registrada.
