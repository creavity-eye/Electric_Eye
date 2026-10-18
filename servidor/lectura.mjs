// Tiempos de lectura (docs/REELS-CINE.md §6): cuánto tiene que durar en pantalla cada texto para que se lea, y cuánto
// puede durar sin sobrar. Lo usan el revisor (servidor/mcp.mjs, revisarProyecto), el conector y el chat al crear textos
// (completar), el editor al crear textos (src/main.ts) y la comprobación automática del reel (scripts/comprobar-reel.mjs).
//
// Modelo (§6.2): lectura = t_base + palabras / v, limitada entre el mínimo y el máximo de su tipo. Una cifra con unidad
// cuenta como 2 palabras («2 400 km» = 2); los signos sueltos (≈, —, ·) no cuentan. El fundido de entrada y el de
// salida (0,2 s cada uno) NO son tiempo de lectura: se suman aparte. Lo que va entre paréntesis («(EIA, 2024)»,
// «(aprox.)») es fuente o matiz y no se exige leerlo, como la línea de fuente (§6.2, fila «Fuente») [C].

/** Fundido que no cuenta como lectura, a cada lado del texto (§6.2). */
export const FUNDIDO_LECTURA = 0.2;

/**
 * Tabla de §6.2 por tipo de texto: v (palabras/s), base (s para localizar el texto), min y max (s de lectura, sin
 * fundidos). max null: sin máximo. La leyenda y la fecha «pueden permanecer todo el plano» (§6.2): son referencia fija
 * en su hueco (la fecha de la esquina, como la leyenda, se consulta; no se lee de corrido), así que solo tienen mínimo;
 * el 4,5 s de la tabla para la fecha es lo que tarda en leerse la más larga. Fuentes: Brysbaert 2019, BBC y Netflix
 * (§6.1); los valores por tipo son criterio [C] del documento.
 */
export const LECTURA = {
  titulo: {nombre: 'título', v: 3.0, base: 0.8, min: 2.0, max: 4.5},
  fecha: {nombre: 'fecha', v: 3.0, base: 0.5, min: 1.5, max: null},
  rotulo: {nombre: 'rótulo', v: 3.5, base: 0.5, min: 1.2, max: 4.0},
  cartela: {nombre: 'cartela', v: 2.5, base: 1.0, min: 2.0, max: 4.5},
  subtitulo: {nombre: 'subtítulo', v: 2.8, base: 0.3, min: 1.0, max: 4.5},
  aviso: {nombre: 'aviso', v: 2.5, base: 1.0, min: 2.0, max: 4.0},
  leyenda: {nombre: 'leyenda', v: 3.5, base: 0.5, min: 2.0, max: null},
  cta: {nombre: 'cierre', v: 3.0, base: 0.8, min: 2.5, max: 5.0},
};
export const TIPOS_LECTURA = Object.keys(LECTURA);

const CIFRA = /\d/;
const LETRA = /[\p{L}\p{N}]/u;
/**
 * Palabras que hay que leer. Los grupos de miles («2 400», «2.400») son una sola cifra; una cifra pegada a su unidad
 * («40 %», «40%», «3,2x») cuenta 2, como la cifra y la unidad separadas.
 */
export const contarPalabras = (texto) => {
  const t = String(texto ?? '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/(\d)[\s  .](?=\d{3}(?!\d))/g, '$1')
    .replace(/(\d)\s*%/g, '$1 %');
  let n = 0;
  for (const tok of t.split(/\s+/)) {
    if (tok === '%') { n++; continue; }
    if (!LETRA.test(tok)) continue;
    // Cifra con la unidad pegada («100km», «3,2x»): cifra + unidad.
    n += CIFRA.test(tok) && /\d[.,]?\d*\p{L}/u.test(tok) ? 2 : 1;
  }
  return n;
};
/** Cifras de 5 o más dígitos: +0,3 s cada una (§6.2, cartela). */
const cifrasLargas = (texto) => (String(texto ?? '').replace(/\([^)]*\)/g, ' ').replace(/(\d)[\s  .,](?=\d{3}(?!\d))/g, '$1').match(/\d{5,}/g) ?? []).length;

const r1 = (x) => Math.round(x * 10) / 10;
/**
 * Segundos de lectura que necesita un texto (sin fundidos): {necesita, min, max, palabras}. `necesita` es el modelo sin
 * limitar (si pasa del máximo, el texto es demasiado largo para su tipo); `min` es el mínimo exigible (el modelo, nunca
 * por debajo del mínimo del tipo ni por encima del máximo); `max`, el máximo del tipo (null: sin máximo).
 */
export const lecturaDe = (tipo, texto) => {
  const L = LECTURA[tipo] ?? LECTURA.rotulo;
  const palabras = Math.max(1, contarPalabras(texto));
  const necesita = L.base + palabras / L.v + (tipo === 'cartela' ? 0.3 * cifrasLargas(texto) : 0);
  const min = Math.max(L.min, L.max != null ? Math.min(L.max, necesita) : necesita);
  return {necesita: r1(necesita), min: r1(min), max: L.max, palabras};
};
/**
 * Duración en pantalla que se propone al crear un texto (de «desde» a «hasta»): el modelo limitado entre mínimo y máximo
 * más los dos fundidos. Redondeada a la décima hacia arriba.
 */
export const duracionPropuesta = (tipo, texto) => {
  const {min} = lecturaDe(tipo, texto);
  return Math.ceil((min + 2 * FUNDIDO_LECTURA) * 10 - 1e-6) / 10;
};

/** Cifra con unidad dentro de un texto («≈ 40 km», «20 %», «1,5 millones»): se lee como cartela, no como rótulo. */
const CARTELA = /\d[\d.,\s]*\s*(km²|km2|km\b|%|millones|mil\b|millas|habitantes|kil[oó]metros|toneladas|barriles|bpd|mw\b|gw\b|us\$|\$|€|d[oó]lares|soldados|muertos|desplazados|buques|aviones|misiles|d[ií]as|horas|a[nñ]os)/i;

/**
 * Tipo de lectura de un elemento y el texto que hay que leer, o null si no lleva texto que leer. `lectura` en el
 * elemento manda (texto: rotulo, cartela, subtitulo, aviso; título: titulo, subtitulo, aviso, cta). Si no:
 *   título → «título», o «cierre» (cta) si llega a los 2 últimos s del vídeo; texto y etiqueta de pin → «rótulo», o
 *   «cartela» si es una cifra con unidad; cifra y columna con valor → «cartela»; fecha → «fecha»; leyenda → «leyenda».
 * La fecha vacía (el año de la época o la fecha del frente, que pone el motor) y la fuente no se leen: no cuentan.
 */
export const textoDeLectura = (e, p = {}) => {
  const dur = p.duracion ?? 60;
  const propio = TIPOS_LECTURA.includes(e.lectura) ? e.lectura : null;
  switch (e.tipo) {
    case 'titulo': {
      const texto = [e.texto, e.subtitulo].filter((x) => String(x ?? '').trim()).join(' · ');
      if (!texto) return null;
      const fin = e.hasta ?? dur;
      const cierre = (e.desde ?? 0) > 4 && fin >= dur - 2;
      return {tipo: propio ?? (cierre ? 'cta' : 'titulo'), texto};
    }
    case 'texto': {
      const texto = String(e.texto ?? '').trim();
      if (!texto) return null;
      return {tipo: propio ?? (CARTELA.test(texto) ? 'cartela' : 'rotulo'), texto};
    }
    case 'pin': {
      const texto = String(e.texto ?? '').trim();
      if (!texto || e.etiqueta === 'ninguna') return null;
      return {tipo: propio ?? (CARTELA.test(texto) ? 'cartela' : 'rotulo'), texto};
    }
    case 'columna': {
      const texto = [e.texto, e.valor != null ? `${e.valor} ${e.unidad ?? ''}` : ''].filter((x) => String(x ?? '').trim()).join(' ');
      if (!texto.trim()) return null;
      return {tipo: propio ?? (e.valor != null ? 'cartela' : 'rotulo'), texto};
    }
    case 'cifra':
      return {tipo: propio ?? 'cartela', texto: `${e.prefijo ?? ''}${e.valor ?? ''}${e.sufijo ?? ''} ${e.etiqueta ?? ''}`.trim()};
    case 'fecha': {
      const texto = String(e.texto ?? '').trim();
      return texto ? {tipo: 'fecha', texto} : null;
    }
    case 'leyenda':
      return {tipo: 'leyenda', texto: (e.entradas ?? []).map((x) => x.texto).join(' ') || 'leyenda'};
    default:
      return null;
  }
};

/**
 * Revisión de los tiempos de lectura (§6.4, puntos 1 y 2): una lista de {elemento, tipo, texto, desde, hasta, lectura,
 * min, max, problema: 'corto' | 'largo' | 'sobra', mensaje}. Duración de lectura = hasta − desde − 2 × 0,2 s.
 *   corto: dura menos de lo que tarda en leerse;
 *   largo: el texto no se lee ni en el máximo de su tipo (hay que recortarlo o dividirlo);
 *   sobra: se queda más del máximo de su tipo.
 */
export const revisarLectura = (p) => {
  const dur = p.duracion ?? 60;
  const out = [];
  for (const e of p.elementos ?? []) {
    if (e.oculto) continue;
    const q = textoDeLectura(e, p);
    if (!q) continue;
    const desde = Math.max(0, e.desde ?? 0);
    const hasta = Math.min(dur, e.hasta ?? dur);
    if (hasta <= desde) continue;
    const L = LECTURA[q.tipo];
    const {necesita, min, max, palabras} = lecturaDe(q.tipo, q.texto);
    const lectura = r1(hasta - desde - 2 * FUNDIDO_LECTURA);
    const cita = q.texto.length > 60 ? `${q.texto.slice(0, 57)}…` : q.texto;
    const base = {elemento: e.id ?? null, tipo: q.tipo, texto: q.texto, desde, hasta, lectura, min, max, palabras};
    const nombre = L.nombre;
    if (max != null && necesita > max + 0.05) {
      // Palabras que caben en el máximo: (max − base) × v.
      const caben = Math.max(1, Math.floor((max - L.base) * L.v));
      out.push({...base, problema: 'largo', mensaje: `«${cita}» (${nombre}, ${palabras} palabras) necesita ${necesita} s de lectura y ` +
        `el máximo de un ${nombre} es ${max} s: recórtalo a ${caben} palabras o divídelo en dos.`});
    }
    if (lectura < min - 0.05) {
      const hastaOk = r1(desde + min + 2 * FUNDIDO_LECTURA);
      out.push({...base, problema: 'corto', mensaje: `«${cita}» (${nombre}) dura menos de lo que tarda en leerse: ${lectura} s de ` +
        `lectura (${r1(hasta - desde)} s en pantalla menos los fundidos) y necesita ${min} s; alárgalo hasta el segundo ${hastaOk}` +
        ` (hasta: ${hastaOk}) o recorta el texto.`});
    } else if (max != null && lectura > max + 0.05) {
      const hastaOk = r1(desde + max + 2 * FUNDIDO_LECTURA);
      out.push({...base, problema: 'sobra', mensaje: `«${cita}» (${nombre}) sobra: ${lectura} s de lectura y el máximo de un ${nombre} ` +
        `es ${max} s; termínalo en el segundo ${hastaOk} (hasta: ${hastaOk})${e.hasta == null ? ' en vez de dejarlo hasta el final' : ''}.`});
    }
  }
  return out;
};
