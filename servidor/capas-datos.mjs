// «Capas de datos»: las colecciones de capas temáticas que se buscan y se añaden con un clic (barra izquierda del Editor),
// por el chat («añade los ferrocarriles de 1900», sin llamar a la API) y por MCP (anadir_capas_de_datos). Un solo
// catálogo para los tres caminos: así el chat y el panel dicen lo mismo y la prueba (scripts/prueba-capas-datos.mjs) los
// compara. Las capas en sí siguen en public/data/tematicas/catalogo.json; aquí solo se agrupan, se nombran y se buscan.

const sinAcentos = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Texto comparable: sin acentos, minúsculas, signos fuera y espacios simples. */
export const normalizar = (s) => sinAcentos(s).replace(/[^a-z0-9ñ\s-]/g, ' ').replace(/[\s_-]+/g, ' ').trim();

/** Temas de la barra (orden en que salen). */
export const TEMAS = [
  {id: 'transporte', es: 'Transporte', en: 'Transport'},
  {id: 'comunicaciones', es: 'Comunicaciones', en: 'Communications'},
  {id: 'comercio', es: 'Comercio', en: 'Trade'},
];

/**
 * Colecciones destacadas. `grupo` = grupo del catálogo con año común (todas sus capas a la vez, con el año en `campo`);
 * `capas` = capas sueltas del catálogo. `anioInicial`: el año con que entra al añadirla de un clic (el usuario lo mueve).
 */
export const COLECCIONES = [
  {id: 'ferrocarriles', tema: 'transporte', es: 'Ferrocarriles', en: 'Railways', anios: '1800–2000', min: 1800, max: 2000, anioInicial: 1900,
    grupo: 'ferrocarriles-1800-2000', campo: 'anioFerro', icono: 'tren', color: '#8E2A1E',
    resumen: {es: 'Red ferroviaria año a año: Gran Bretaña, EE. UU., Canadá, Europa, Japón, Transiberiano…',
      en: 'The rail network year by year: Great Britain, US, Canada, Europe, Japan, Trans-Siberian…'},
    claves: ['ferrocarril', 'ferrocarriles', 'tren', 'trenes', 'via ferrea', 'vias ferreas', 'vias del tren', 'rutas de tren', 'rutas de trenes',
      'red ferroviaria', 'ferroviaria', 'ferroviario', 'transiberiano', 'alta velocidad', 'railway', 'railways', 'railroad', 'railroads', 'rail',
      'rail network', 'train', 'trains', 'trans siberian', 'high speed rail']},
  {id: 'internet', tema: 'comunicaciones', es: 'Internet y cables', en: 'Internet and cables', anios: '1850–2026', min: 1850, max: 2026, anioInicial: 1990,
    grupo: 'internet-1850-2026', campo: 'anioInternet', icono: 'red', color: '#08506E',
    resumen: {es: 'Telégrafo submarino, ARPANET y fibra submarina, con el año de servicio de cada cable.',
      en: 'Submarine telegraph, ARPANET and submarine fibre, with each cable’s year in service.'},
    claves: ['internet', 'cable', 'cables', 'telegrafo', 'telegrafos', 'fibra', 'fibra optica', 'arpanet',
      'comunicaciones', 'telecomunicaciones', 'telegraph', 'fibre', 'fiber', 'communications']},
  // TeleGeography (CC BY-NC-SA 3.0): uso NO comercial, aprobado expresamente por el usuario el 08-11-2026.
  {id: 'cables-submarinos', tema: 'comunicaciones', es: 'Cables submarinos', en: 'Submarine cables', anios: '1989–2030',
    capas: ['cables-tg', 'cables-tg-amarres'], icono: 'cable', color: '#1F7FA6',
    extra: {'cables-tg-amarres': {filtro: {maximo: 600}, estilo: {radio: 5}}},
    noComercial: {es: 'Datos de TeleGeography (CC BY-NC-SA 3.0): solo uso no comercial.', en: 'TeleGeography data (CC BY-NC-SA 3.0): non-commercial use only.'},
    resumen: {es: 'Los 694 sistemas de hoy (TeleGeography) con su año de servicio, propietarios y 1899 puntos de amarre.',
      en: 'Today’s 694 systems (TeleGeography) with their year in service, owners and 1,899 landing points.'},
    claves: ['cables submarinos', 'cable submarino', 'mapa de cables', 'amarres', 'puntos de amarre', 'telegeography',
      'submarine cable', 'submarine cables', 'undersea cables', 'subsea cables', 'cable map', 'landing points']},
  {id: 'rutas-comerciales', tema: 'comercio', es: 'Rutas comerciales marítimas', en: 'Maritime trade routes', anios: '2012', capas: ['rutas-maritimas'],
    icono: 'barco', color: '#C8862A',
    resumen: {es: 'Rutas de navegación con flechas animadas (trazado de 2012: contexto, no tráfico actual).',
      en: 'Shipping lanes with animated arrows (2012 routes: context, not live traffic).'},
    claves: ['comercio', 'comercio maritimo', 'rutas comerciales', 'rutas maritimas', 'rutas de barcos', 'navegacion', 'barcos', 'trade', 'trade routes',
      'shipping', 'shipping lanes', 'shipping routes', 'maritime', 'ships']},
];

export const coleccion = (id) => COLECCIONES.find((c) => c.id === id) ?? null;

/** Contiene la frase `clave` como palabras enteras (no «rail» dentro de «trail»). */
const tiene = (texto, clave) => ` ${texto} `.includes(` ${clave} `);
/** Puntuación de una colección para una búsqueda (0 = no encaja): clave entera > prefijo de clave > nombre. */
export const puntuar = (col, consulta) => {
  const q = normalizar(consulta);
  if (!q) return 1;
  let mejor = 0;
  for (const k of [...col.claves, normalizar(col.es), normalizar(col.en)]) {
    if (k === q) mejor = Math.max(mejor, 100);
    else if (tiene(q, k)) mejor = Math.max(mejor, 60 + k.length);
    else if (q.length >= 3 && k.startsWith(q)) mejor = Math.max(mejor, 40);
    else if (q.length >= 3 && tiene(k, q)) mejor = Math.max(mejor, 30);
  }
  return mejor;
};
/** Colecciones que encajan con la búsqueda, de más a menos. */
export const buscarColecciones = (consulta) => COLECCIONES.map((c) => [c, puntuar(c, consulta)]).filter(([, n]) => n > 0)
  .sort((a, b) => b[1] - a[1]).map(([c]) => c);

/** ¿Una capa del catálogo encaja con la búsqueda? (nombre ES/EN, grupo o notas). */
export const capaEncaja = (c, consulta) => {
  const q = normalizar(consulta);
  if (q.length < 2) return false;
  const texto = normalizar(`${c.nombre} ${c.nombre_en ?? ''} ${c.grupo} ${c.id}`);
  return q.split(' ').every((w) => texto.includes(w));
};

const VERBO = /^(?:por favor |please |claude )?(?:anade|anademe|agrega|agregame|pon|ponme|mete|meteme|muestra|muestrame|ensena|ensename|dibuja|dibujame|activa|incluye|quiero ver|add|show|put|display|draw|turn on|enable|include|i want)\b/;
const QUITAR = /^(?:por favor |please )?(?:quita|quitame|borra|elimina|oculta|desactiva|remove|hide|delete|turn off|disable)\b/;
/** Mensajes que piden más que una capa (un vídeo, una historia…): esos van a Claude, no al atajo local. */
const OTRA_COSA = /\b(video|videos|reel|reels|historia|story|explica|explain|guion|script|narra|narrate|exporta|export|render|camara|camera|titulo|title)\b/;

/**
 * Pedido de capa en lenguaje natural, sin modelo: «añade los ferrocarriles de 1900», «show railways in 1870»,
 * «pon internet de 1960 a 2026» (el año avanza en el vídeo), «quita los trenes». null si no es (solo) eso.
 * Devuelve {accion: 'anadir'|'quitar', coleccion, anio?, fin?}.
 */
export const pedidoDeCapa = (texto) => {
  const t = normalizar(texto);
  if (!t || t.length > 120) return null;
  const quitar = QUITAR.test(t);
  if (!quitar && !VERBO.test(t)) return null;
  if (OTRA_COSA.test(t)) return null;
  const col = buscarColecciones(t)[0];
  if (!col || puntuar(col, t) < 60) return null;
  if (quitar) return {accion: 'quitar', coleccion: col.id};
  const anios = [...t.matchAll(/\b(1[5-9]\d\d|20\d\d)\b/g)].map((m) => Number(m[1]));
  const r = {accion: 'anadir', coleccion: col.id};
  if (col.min != null && anios.length) {
    const dentro = (a) => Math.min(col.max, Math.max(col.min, a));
    r.anio = dentro(anios[0]);
    if (anios.length > 1 && anios[1] !== anios[0]) r.fin = dentro(anios[1]);
    else if (/\b(anim|avanz|crec|evoluc|animate|grow|advance|evolv)/.test(t)) r.fin = col.max;
  } else if (col.min != null && /\b(anim|avanz|crec|evoluc|animate|grow|advance|evolv)/.test(t)) {
    r.anio = col.min;
    r.fin = col.max;
  }
  return r;
};

/** Frase que dice lo que se hizo (chat y MCP), en el idioma pedido. */
export const resumenPedido = (r, n, idioma = 'es') => {
  const col = coleccion(r.coleccion);
  if (!col) return '';
  const en = idioma === 'en';
  const nombre = en ? col.en : col.es;
  if (r.accion === 'quitar') return en ? `Removed **${nombre}** from the map and the timeline.` : `Quitado **${nombre}** del mapa y de la línea de tiempo.`;
  const capas = en ? `${n} layer${n === 1 ? '' : 's'}` : `${n} capa${n === 1 ? '' : 's'}`;
  const anio = r.fin != null
    ? (en ? `, the year advancing from **${r.anio}** to **${r.fin}** over the video` : `, con el año avanzando de **${r.anio}** a **${r.fin}** en el vídeo`)
    : r.anio != null ? (en ? `, year **${r.anio}**` : `, año **${r.anio}**`) : '';
  return en
    ? `Added **${nombre} ${col.anios}** (${capas})${anio}. You’ll find it under **Data layers** (left bar), with its legend, and as bars in the timeline.`
    : `Añadido **${nombre} ${col.anios}** (${capas})${anio}. Lo tienes en **Capas de datos** (barra izquierda), con su leyenda, y como barras en la línea de tiempo.`;
};
