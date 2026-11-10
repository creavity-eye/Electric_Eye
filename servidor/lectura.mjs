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
 * Regla de los 3 s (27-10): ningún texto de pantalla dura menos de 3 s en pantalla. Con los dos fundidos de 0,2 s, eso
 * es un mínimo de lectura de 2,6 s para todos los tipos (de ahí el `min` de la tabla); el máximo de cada tipo sube a
 * ≥ 5 s para que quede margen entre mínimo y máximo. Única excepción: la fecha de la esquina (un año o una fecha corta
 * que el motor cuenta, «1992», «1994»…), que es una sola cifra corta de referencia y conserva su mínimo de 1,5 s.
 */
export const PANTALLA_MIN = 3.0;

/**
 * Tabla de §6.2 por tipo de texto: v (palabras/s), base (s para localizar el texto), min y max (s de lectura, sin
 * fundidos). max null: sin máximo. La leyenda y la fecha «pueden permanecer todo el plano» (§6.2): son referencia fija
 * en su hueco (la fecha de la esquina, como la leyenda, se consulta; no se lee de corrido), así que solo tienen mínimo;
 * el 4,5 s de la tabla para la fecha es lo que tarda en leerse la más larga. Fuentes: Brysbaert 2019, BBC y Netflix
 * (§6.1); los valores por tipo son criterio [C] del documento.
 */
export const LECTURA = {
  titulo: {nombre: 'título', v: 3.0, base: 0.8, min: 2.6, max: 5.0},
  fecha: {nombre: 'fecha', v: 3.0, base: 0.5, min: 1.5, max: null},
  rotulo: {nombre: 'rótulo', v: 3.5, base: 0.5, min: 2.6, max: 5.0},
  cartela: {nombre: 'cartela', v: 2.5, base: 1.0, min: 2.6, max: 5.0},
  subtitulo: {nombre: 'subtítulo', v: 2.8, base: 0.3, min: 2.6, max: 5.0},
  aviso: {nombre: 'aviso', v: 2.5, base: 1.0, min: 2.6, max: 5.0},
  leyenda: {nombre: 'leyenda', v: 3.5, base: 0.5, min: 2.6, max: null},
  cta: {nombre: 'cierre', v: 3.0, base: 0.8, min: 2.6, max: 6.0},
  // Tarjeta de personaje (src/personaje.ts): nombre, cargo y años en un panel que se mira de un vistazo, como el pie de
  // una entrevista; se lee algo más deprisa que una cartela (el nombre se reconoce), y puede quedarse un poco más. [C]
  tarjeta: {nombre: 'tarjeta de personaje', v: 3.0, base: 0.8, min: 2.6, max: 6.0},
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
      return {tipo: propio ?? 'cartela', texto: `${e.prefijo ?? ''}${e.valor ?? ''}${e.unidad ? ` ${e.unidad}` : e.sufijo ?? ''} ${e.etiqueta ?? ''}`.trim()};
    case 'fecha': {
      const texto = String(e.texto ?? '').trim();
      return texto ? {tipo: 'fecha', texto} : null;
    }
    case 'personaje': {
      const texto = [e.persona, e.cargo, e.anios].filter((x) => String(x ?? '').trim()).join(' · ');
      return texto ? {tipo: 'tarjeta', texto} : null;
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

/** Texto de pantalla (título, cartela, aviso, subtítulo, cierre): el que cuenta para el tope de palabras del plano (§6.4.4). */
const DE_PANTALLA = new Set(['titulo', 'cartela', 'aviso', 'subtitulo', 'cta']);
/** Margen al final del plano en el que no puede entrar texto nuevo (§6.4.5). */
export const MARGEN_FIN_PLANO = 0.8;
/** Tolerancia para que un texto siga en el plano siguiente (§6.4.3). */
export const TOLERANCIA_CRUCE = 0.5;
/** Velocidad del tope de palabras por plano (§6.4.4: 9 palabras en 3 s). */
export const PALABRAS_POR_SEGUNDO_PLANO = 3;
/** Tope de palabras de pantalla que entran en un plano de d s: 3 × d (9 en 3 s), redondeado hacia abajo [C]. */
export const topePalabrasPlano = (d) => Math.max(0, Math.floor(PALABRAS_POR_SEGUNDO_PLANO * d + 1e-6));

/**
 * Tramos [desde, hasta] de los planos: cada toma con corte (o la primera) abre un plano, que dura hasta el siguiente corte
 * o el final del vídeo (como planosDe de reencuadre.mjs, sin depender de ese módulo).
 */
export const tramosDePlanos = (p) => {
  const dur = p.duracion ?? 60;
  const cam = [...(p.camara ?? [])].sort((a, b) => a.t - b.t);
  const inicios = [];
  cam.forEach((k, i) => { if (i === 0 || k.corte) inicios.push(i === 0 ? 0 : k.t); });
  if (!inicios.length) inicios.push(0);
  return inicios.map((t, i) => ({desde: t, hasta: i + 1 < inicios.length ? inicios[i + 1] : dur, plano: i + 1}));
};

/**
 * Revisión de los textos frente a los planos (docs/REELS-CINE.md §6.4, puntos 3 a 5). Lista de {elemento, problema:
 * 'cruza' | 'palabras' | 'final', plano, mensaje}.
 *   cruza (3): un texto de pantalla (título, cartela, aviso, subtítulo, cierre) sigue más de 0,5 s en el plano siguiente
 *     sin motivo. Motivo explícito: `cruza: true` en el elemento (sigue con la misma función, p. ej. la cartela que el
 *     corte deja a propósito). Los rótulos y pines del mapa nombran un lugar y lo siguen nombrando en el plano siguiente
 *     (misma función): no cuentan [C]; la leyenda y la fecha son referencia fija.
 *   palabras (4): las palabras de pantalla que entran en un plano pasan de 3 × su duración (9 en 3 s).
 *   final (5): un texto entra en los últimos 0,8 s de un plano y no sigue en el siguiente lo que tarda en leerse.
 */
export const revisarPlanosTexto = (p) => {
  const dur = p.duracion ?? 60;
  const tramos = tramosDePlanos(p);
  const enPlano = (t) => tramos.find((x) => t >= x.desde - 1e-6 && t < x.hasta - 1e-6) ?? tramos[tramos.length - 1];
  const out = [];
  const palabras = new Map();
  for (const e of p.elementos ?? []) {
    if (e.oculto) continue;
    const q = textoDeLectura(e, p);
    if (!q || q.tipo === 'leyenda' || q.tipo === 'fecha') continue;
    const desde = Math.max(0, e.desde ?? 0);
    const hasta = Math.min(dur, e.hasta ?? dur);
    if (hasta <= desde) continue;
    const pl = enPlano(desde);
    const cita = q.texto.length > 50 ? `${q.texto.slice(0, 47)}…` : q.texto;
    const base = {elemento: e.id ?? null, tipo: q.tipo, texto: q.texto, desde, hasta, plano: pl.plano};
    const pantalla = DE_PANTALLA.has(q.tipo);
    if (pantalla) {
      const x = palabras.get(pl) ?? {n: 0, textos: []};
      x.n += lecturaDe(q.tipo, q.texto).palabras;
      x.textos.push(cita);
      palabras.set(pl, x);
    }
    if (pantalla && !e.cruza && pl.hasta < dur - 1e-6 && hasta > pl.hasta + TOLERANCIA_CRUCE + 0.05) {
      out.push({...base, problema: 'cruza', mensaje: `«${cita}» (${LECTURA[q.tipo].nombre}) entra en el plano ${pl.plano} ` +
        `(${r1(pl.desde)}–${r1(pl.hasta)} s) y sigue ${r1(hasta - pl.hasta)} s en el siguiente: termínalo antes del corte ` +
        `(hasta: ${r1(pl.hasta)}) o, si sigue con la misma función a propósito, márcalo con "cruza": true.`});
    }
    if (desde > pl.hasta - MARGEN_FIN_PLANO + 1e-6 && desde < pl.hasta) {
      const resto = hasta - pl.hasta - FUNDIDO_LECTURA;
      if (pl.hasta >= dur - 1e-6 || resto < lecturaDe(q.tipo, q.texto).min - 0.05) {
        out.push({...base, problema: 'final', mensaje: `«${cita}» entra en el segundo ${r1(desde)}, en los últimos ` +
          `${MARGEN_FIN_PLANO} s del plano ${pl.plano} (termina en ${r1(pl.hasta)} s): no da tiempo a leerlo. Hazlo entrar ` +
          `con el plano siguiente (desde: ${r1(pl.hasta)}) o antes del segundo ${r1(pl.hasta - MARGEN_FIN_PLANO)}.`});
      }
    }
  }
  for (const [pl, x] of palabras) {
    const tope = topePalabrasPlano(pl.hasta - pl.desde);
    if (x.n > tope) {
      out.push({elemento: null, problema: 'palabras', plano: pl.plano, desde: pl.desde, hasta: pl.hasta, mensaje: `El plano ` +
        `${pl.plano} (${r1(pl.desde)}–${r1(pl.hasta)} s, ${r1(pl.hasta - pl.desde)} s) mete ${x.n} palabras de título, cartela, ` +
        `aviso o subtítulo y caben ${tope} (3 por segundo): ${x.textos.map((t) => `«${t}»`).join(', ')}. Recorta o pasa ` +
        'un texto al plano siguiente.'});
    }
  }
  return out;
};
