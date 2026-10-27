// Cadenas de valor (supply chains): plantilla reutilizable. Una cadena es un JSON (public/cadenas/<id>.json) con etapas
// ordenadas, nodos con fuente y flujos entre nodos; de ella sale un proyecto normal del editor (16:9 o 9:16, ES o EN) que
// el editor y el render ya saben pintar: mapa del mundo, eslabones que entran por etapas con su pieza 3D, países de cada
// eslabón, flechas en arco con el vehículo que recorre la ruta, leyenda de etapas, cartela de cifra con su fuente y
// créditos. Modo «esquema» (sin mapa): diagrama de flujo animado de un proceso técnico (elemento 'esquema', src/esquema.ts).
// Lo usan la pestaña «Cadenas» (src/cadenas.ts), la herramienta MCP cadena_de_valor (servidor/mcp.mjs) y
// scripts/prueba-cadenas.mjs. Sin dependencias: corre en Node y en el navegador.
//
// Regla dura (docs/APRENDIZAJES.md, regla 24): sin fuente {url, titulo, fecha} no hay nodo, ni flujo, ni cifra. Lo que
// falte no se pinta y se dice (validarCadena → problemas). Cifras de una fuente que es un pronóstico o estimación llevan
// `estimado: true` y salen con «(estimado)». Las rutas unen lugares con fuente; su trazado es ilustrativo y la fuente lo dice.

/** Catálogo de etapas: nombre, color e icono 3D por defecto. Una cadena nueva elige etapas de aquí (o pone las suyas). */
export const ETAPAS = {
  'materias-primas': {es: 'Materias primas', en: 'Raw materials', color: '#C08A3E', pieza: 'mina'},
  equipos: {es: 'Equipos', en: 'Equipment', color: '#8B5CF6', pieza: 'gigafabrica'},
  diseno: {es: 'Diseño', en: 'Design', color: '#0EA5E9', pieza: 'campus-tecnologico'},
  fabricacion: {es: 'Fabricación', en: 'Manufacturing', color: '#E11D48', pieza: 'fabrica-chips'},
  componentes: {es: 'Componentes', en: 'Components', color: '#F97316', pieza: 'fabrica-chips'},
  encapsulado: {es: 'Encapsulado y prueba', en: 'Packaging & test', color: '#F59E0B', pieza: 'fabrica-chips'},
  montaje: {es: 'Montaje', en: 'Assembly', color: '#10B981', pieza: 'gigafabrica'},
  logistica: {es: 'Logística', en: 'Logistics', color: '#64748B', pieza: 'terminal-contenedores'},
  clientes: {es: 'Clientes', en: 'Customers', color: '#2563EB', pieza: 'campus-tecnologico'},
  cultivo: {es: 'Cultivo', en: 'Farming', color: '#65A30D', pieza: 'silos'},
  exportacion: {es: 'Exportación', en: 'Export', color: '#0891B2', pieza: 'terminal-contenedores'},
  importacion: {es: 'Importación', en: 'Import', color: '#0E7490', pieza: 'terminal-contenedores'},
  tostado: {es: 'Tostado y marcas', en: 'Roasting & brands', color: '#92400E', pieza: 'gigafabrica'},
  refino: {es: 'Refino', en: 'Refining', color: '#B45309', pieza: 'refineria'},
  energia: {es: 'Energía', en: 'Energy', color: '#EAB308', pieza: 'centro-datos'},
  consumo: {es: 'Consumo', en: 'Consumption', color: '#DB2777', pieza: 'skyline'},
};

/** Vehículo 3D que recorre cada tipo de flujo (null: línea sin vehículo, p. ej. cable submarino). */
export const VEHICULOS = {barco: 'portacontenedores', avion: 'avion-carga', tren: 'tren-mercancias', camion: 'camion-carga', cable: null};
const NOMBRE_FLUJO = {barco: {es: 'barco', en: 'ship'}, avion: {es: 'avión', en: 'plane'}, tren: {es: 'tren', en: 'train'},
  camion: {es: 'camión', en: 'truck'}, cable: {es: 'cable', en: 'cable'}};

const tx = (v, idioma) => (v == null ? '' : typeof v === 'string' ? v : (v[idioma] ?? v.es ?? v.en ?? ''));
const esLonLat = (v) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) && Math.abs(v[0]) <= 180 && Math.abs(v[1]) <= 90;
const fuenteValida = (f) => Boolean(f && typeof f === 'object' && /^https?:\/\/\S+\.\S+/.test(f.url ?? '') && String(f.titulo ?? '').trim() &&
  /^\d{4}(-\d{2}(-\d{2})?)?$/.test(String(f.fecha ?? '')));
const textoDoble = (v) => Boolean(v && typeof v === 'object' && String(v.es ?? '').trim() && String(v.en ?? '').trim());

/** Etapa de la cadena con nombre y color (los del catálogo si la cadena no los da). */
export const etapaDe = (cadena, id) => {
  const propia = (cadena.etapas ?? []).find((e) => (typeof e === 'string' ? e : e.id) === id);
  const base = ETAPAS[typeof propia === 'object' && propia.tipo ? propia.tipo : id] ?? {};
  const o = typeof propia === 'object' ? propia : {};
  return {id, es: o.nombre?.es ?? base.es ?? id, en: o.nombre?.en ?? base.en ?? id, color: o.color ?? base.color ?? '#64748B', pieza: o.pieza ?? base.pieza ?? 'gigafabrica'};
};
export const idsEtapas = (cadena) => (cadena.etapas ?? []).map((e) => (typeof e === 'string' ? e : e.id));

/**
 * Revisa una cadena. Devuelve {nodos, flujos, problemas}: solo los nodos y flujos que se pueden pintar (con fuente y
 * lugar; un flujo, con sus dos extremos válidos) y la lista de lo que falta, en español y en inglés.
 */
export const validarCadena = (cadena) => {
  const problemas = [];
  const mal = (es, en) => problemas.push({es, en});
  if (!cadena || typeof cadena !== 'object') return {nodos: [], flujos: [], problemas: [{es: 'No es una cadena', en: 'Not a chain'}]};
  if (!textoDoble(cadena.titulo)) mal('Falta el título en español e inglés', 'Missing the title in Spanish and English');
  const etapas = new Set(idsEtapas(cadena));
  if (!etapas.size) mal('La cadena no tiene etapas', 'The chain has no stages');
  const nodos = [];
  const ids = new Set();
  for (const n of cadena.nodos ?? []) {
    const nom = tx(n?.empresa, 'es') || n?.id || '?';
    if (!n?.id) { mal(`Nodo «${nom}» sin id`, `Node “${nom}” without id`); continue; }
    if (ids.has(n.id)) { mal(`Nodo repetido: ${n.id}`, `Duplicate node: ${n.id}`); continue; }
    if (!fuenteValida(n.fuente)) { mal(`Nodo «${nom}» sin fuente {url, titulo, fecha}: no se pinta`, `Node “${nom}” has no source {url, titulo, fecha}: not drawn`); continue; }
    if (!esLonLat(n.lugar)) { mal(`Nodo «${nom}» sin lugar [lon, lat]: no se pinta`, `Node “${nom}” has no place [lon, lat]: not drawn`); continue; }
    if (!etapas.has(n.etapa)) { mal(`Nodo «${nom}» en una etapa que no está en la cadena (${n.etapa})`, `Node “${nom}” in a stage not in the chain (${n.etapa})`); continue; }
    if (!textoDoble(n.papel)) { mal(`Nodo «${nom}» sin papel en español e inglés`, `Node “${nom}” without role in Spanish and English`); continue; }
    if (!textoDoble(n.pais)) { mal(`Nodo «${nom}» sin país en español e inglés`, `Node “${nom}” without country in Spanish and English`); continue; }
    const limpio = {...n};
    if (n.cifra && !(Number.isFinite(n.cifra.valor) && fuenteValida(n.cifra.fuente) && textoDoble(n.cifra.etiqueta))) {
      mal(`Cifra de «${nom}» sin valor, etiqueta o fuente: no sale`, `Figure of “${nom}” without value, label or source: not shown`);
      delete limpio.cifra;
    }
    if (n.estado && !(textoDoble(n.estado) && fuenteValida(n.estado.fuente ?? n.fuente))) delete limpio.estado;
    ids.add(n.id);
    nodos.push(limpio);
  }
  const flujos = [];
  for (const f of cadena.flujos ?? []) {
    const nom = `${f?.desde} → ${f?.hasta}`;
    if (!ids.has(f?.desde) || !ids.has(f?.hasta)) { mal(`Flujo ${nom} apunta a un nodo que no existe o no se pinta`, `Flow ${nom} points to a missing or undrawn node`); continue; }
    if (!(f.tipo in VEHICULOS)) { mal(`Flujo ${nom} con tipo desconocido (${f.tipo})`, `Flow ${nom} with unknown type (${f.tipo})`); continue; }
    if (!fuenteValida(f.fuente)) { mal(`Flujo ${nom} sin fuente: no se pinta`, `Flow ${nom} has no source: not drawn`); continue; }
    if (!textoDoble(f.que)) { mal(`Flujo ${nom} sin «qué transporta» en español e inglés`, `Flow ${nom} without “what it carries” in Spanish and English`); continue; }
    flujos.push(f);
  }
  if (cadena.esquema) {
    const e = cadena.esquema;
    if (!fuenteValida(e.fuente)) mal('El esquema no tiene fuente: no se monta', 'The diagram has no source: not built');
    for (const p of e.pasos ?? []) if (!textoDoble(p.texto)) mal(`Paso del esquema sin texto ES/EN (${p.pieza})`, `Diagram step without ES/EN text (${p.pieza})`);
  }
  return {nodos, flujos, problemas};
};

/** Todas las fuentes distintas de la cadena (nodos, cifras, flujos, esquema), en orden de aparición. */
export const fuentesDe = (cadena) => {
  const vistas = new Map();
  const add = (f) => { if (fuenteValida(f) && !vistas.has(f.url)) vistas.set(f.url, f); };
  for (const n of cadena.nodos ?? []) { add(n.fuente); add(n.cifra?.fuente); add(n.estado?.fuente); }
  for (const f of cadena.flujos ?? []) add(f.fuente);
  add(cadena.esquema?.fuente);
  return [...vistas.values()];
};

// ── Cámara ──────────────────────────────────────────────────────────────────────────────
const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-80, Math.min(80, lat)) * Math.PI) / 360));
/** Centro y zoom que encuadran unos puntos en un cuadro de W×H px de CSS (teselas de 512 px), con margen. */
export const encuadre = (puntos, W, H, margen = 0.62, zMin = 0.9, zMax = 5.2) => {
  let lo = puntos.map((p) => p[0]);
  // Puntos a ambos lados del antimeridiano (Asia ↔ América): se encuadra por el Pacífico si es más corto.
  const span = (l) => Math.max(...l) - Math.min(...l);
  const pac = lo.map((x) => (x < 0 ? x + 360 : x));
  if (span(pac) < span(lo)) lo = pac;
  const ys = puntos.map((p) => mercY(p[1]));
  const cx = (Math.max(...lo) + Math.min(...lo)) / 2;
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const lat = (Math.atan(Math.exp(cy)) * 360) / Math.PI - 90;
  const dLon = Math.max(span(lo), 4);
  const dY = Math.max(Math.max(...ys) - Math.min(...ys), 0.07);
  const zx = Math.log2((W * margen * 360) / (dLon * 512));
  const zy = Math.log2((H * margen * 2 * Math.PI) / (dY * 512));
  const z = Math.max(zMin, Math.min(zMax, Math.min(zx, zy)));
  return {centro: [+(((cx + 540) % 360) - 180).toFixed(3), +lat.toFixed(3)], zoom: +z.toFixed(2)};
};

const corto = (f, idioma) => {
  const m = String(f.fecha).match(/^(\d{4})(?:-(\d{2}))?/);
  const MES = {es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'], en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']};
  const fecha = m ? (m[2] ? `${MES[idioma][Number(m[2]) - 1]} ${m[1]}` : m[1]) : f.fecha;
  return `${tx(f.corto, idioma) || f.titulo} (${fecha})`;
};

/**
 * Proyecto del editor a partir de una cadena. opciones: formato '16:9' | '9:16', idioma 'es' | 'en', modo 'mapa' |
 * 'esquema'. Lo que no tiene fuente no entra (validarCadena). Devuelve {proyecto, problemas}.
 */
export const cadenaAProyecto = (cadena, {formato = '16:9', idioma = 'es', modo = 'mapa'} = {}) => {
  const {nodos, flujos, problemas} = validarCadena(cadena);
  const vertical = formato === '9:16';
  const [ancho, alto] = vertical ? [1080, 1920] : [1920, 1080];
  const [W, H] = vertical ? [540, 960] : [960, 540];
  let n = 0;
  const id = (p) => `${p}-${++n}`;
  const el = [];
  const camara = [];
  const L = (v) => tx(v, idioma);
  const fuentes = [];
  const anotar = (f) => { if (f && !fuentes.includes(corto(f, idioma))) fuentes.push(corto(f, idioma)); };
  const kf = (t, v, extra = {}) => camara.push({id: id('k'), t: +t.toFixed(2), centro: v.centro, zoom: v.zoom, rumbo: 0, inclinacion: v.inclinacion ?? 28, curva: 'suave', vuelo: false, ...extra});
  const base = {
    version: 1, nombre: L(cadena.titulo), ancho, alto, fps: 30, estilo: cadena.estilo ?? 'atlas',
    opciones: {idioma, soloHistoria: true, ciudades: false, modelos3d: true, ...(cadena.opciones ?? {})},
    ...(vertical ? {zonaSegura: 'estandar'} : {}),
    cadena: {id: cadena.id, modo, formato, idioma},
  };

  if (modo === 'esquema') {
    const e = cadena.esquema;
    if (!e || !fuenteValida(e.fuente)) return {proyecto: null, problemas: [...problemas, {es: 'Esta cadena no tiene esquema con fuente', en: 'This chain has no sourced diagram'}]};
    const ritmo = e.ritmo ?? 2.4;
    const dur = Math.ceil(1 + e.pasos.length * ritmo + 4);
    anotar(e.fuente);
    el.push({id: id('esq'), tipo: 'esquema', nombre: L(e.titulo), titulo: L(e.titulo), color: e.color ?? '#38BDF8', ritmo,
      pasos: e.pasos.map((p) => ({pieza: p.pieza, texto: L(p.texto), ...(p.detalle ? {detalle: L(p.detalle)} : {})})),
      desde: 0, hasta: null, fundido: 0.6});
    const v = encuadre([[0, 20], [100, 30]], W, H);
    kf(0, {...v, inclinacion: 0});
    return {proyecto: {...base, nombre: L(e.titulo), duracion: dur, camara, elementos: el,
      fuente: `${idioma === 'en' ? 'Source' : 'Fuente'}: ${fuentes.join('; ')}`}, problemas};
  }

  const etapas = idsEtapas(cadena).filter((e) => nodos.some((x) => x.etapa === e));
  const T0 = 4.2, E = cadena.segundosPorEtapa ?? 6, FIN = 7;
  const dur = +(T0 + etapas.length * E + FIN).toFixed(1);
  const porId = new Map(nodos.map((x) => [x.id, x]));
  const todos = nodos.map((x) => x.lugar);
  const general = encuadre(todos, W, H, 0.8, 0.6);
  kf(0, {...general, inclinacion: 0});
  kf(T0 - 0.4, {...general, inclinacion: 10});
  // Título.
  el.push({id: id('tit'), tipo: 'titulo', nombre: 'Título', texto: L(cadena.titulo), subtitulo: L(cadena.subtitulo), posicion: 'centro',
    lectura: 'titulo', desde: 0.2, hasta: T0, fundido: 0.5});
  // Leyenda de etapas: entra con la primera y cada fila es una etapa (color = el de sus nodos, flechas y países).
  el.push({id: id('ley'), tipo: 'leyenda', nombre: idioma === 'en' ? 'Stages' : 'Etapas', desde: T0, hasta: null, fundido: 0.5,
    entradas: etapas.map((e) => ({color: etapaDe(cadena, e).color, texto: tx(etapaDe(cadena, e), idioma)}))});
  const paisesPuestos = new Set();
  etapas.forEach((eid, i) => {
    const et = etapaDe(cadena, eid);
    const ti = T0 + i * E;
    const propios = nodos.filter((x) => x.etapa === eid);
    const entrantes = flujos.filter((f) => porId.get(f.hasta)?.etapa === eid);
    const vista = encuadre([...propios.map((x) => x.lugar), ...entrantes.map((f) => porId.get(f.desde).lugar)], W, H, 0.62, 0.9, 4.3);
    kf(ti + 1.2, {...vista, inclinacion: 32});
    kf(ti + E - 0.2, {...vista, zoom: +(vista.zoom + 0.15).toFixed(2), inclinacion: 36});
    // Rótulo de la etapa abajo: «2 · Equipos» y lo que hace el eslabón principal.
    const principal = propios[0];
    // En 9:16 el rótulo y la cifra van en la misma cabecera: primero uno y luego la otra.
    const conCifraAntes = propios.some((x) => x.cifra);
    const finTitulo = vertical && conCifraAntes ? ti + 3.2 : ti + E;
    el.push({id: id('eta'), tipo: 'titulo', nombre: `${i + 1} · ${tx(et, idioma)}`, texto: `${i + 1} · ${tx(et, idioma)}`,
      subtitulo: `${L(principal.empresa)}: ${L(principal.papel)}`, posicion: 'abajo', lectura: 'subtitulo', desde: +(ti + 0.6).toFixed(2), hasta: +finTitulo.toFixed(2), fundido: 0.4});
    // Píxeles (CSS) de un lugar en la vista de la etapa: para agrupar rótulos cercanos y elegir el lado de la cifra.
    const px = (ll) => {
      let dl = ll[0] - vista.centro[0];
      dl = ((dl + 540) % 360) - 180;
      const k = (512 * 2 ** vista.zoom);
      return [W / 2 + (dl / 360) * k, H / 2 - ((mercY(ll[1]) - mercY(vista.centro[1])) / (2 * Math.PI)) * k];
    };
    const grupos = [];
    propios.forEach((x, j) => {
      anotar(x.fuente);
      const t = +(ti + 1.1 + j * 0.45).toFixed(2);
      if (x.pais?.iso && !paisesPuestos.has(x.pais.iso)) {
        paisesPuestos.add(x.pais.iso);
        el.push({id: id('pais'), tipo: 'pais', nombre: L(x.pais), iso: x.pais.iso, color: et.color, opacidad: 0.32, borde: true, pulso: false,
          bando: tx(et, idioma), desde: +(t - 0.3).toFixed(2), hasta: null, fundido: 0.8});
      }
      // La pieza 3D se queda hasta el final (el último plano enseña la cadena entera); el rótulo, solo en su etapa.
      el.push({id: id('nodo'), tipo: 'pin', nombre: L(x.empresa), en: x.lugar, texto: '', color: et.color, estilo: 'ficha', etiqueta: 'ninguna',
        forma: 'unidad', icono: x.pieza ?? et.pieza, tamano: x.tamano ?? 1.5, rumbo: 30, bando: tx(et, idioma), desde: t, hasta: null, fundido: 0.4,
        nodo: x.id, ...(x.qid ? {qid: x.qid} : {})});
      const p = px(x.lugar);
      const g = grupos.find((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 120);
      if (g) g.nodos.push(x); else grupos.push({p, t, nodos: [x]});
    });
    for (const g of grupos) {
      const nombres = g.nodos.map((x) => L(x.empresa));
      const lugares = [...new Set(g.nodos.map((x) => L(x.lugarNombre ?? x.pais)))];
      const lugar = lugares.length === 1 ? lugares[0] : L(g.nodos[0].pais);
      const texto = nombres.includes(lugar) ? nombres.join(' / ') : `${nombres.join(' / ')} · ${lugar}`;
      el.push({id: id('rot'), tipo: 'pin', nombre: texto, en: g.nodos[0].lugar, texto, color: et.color, estilo: 'punto', etiqueta: 'papel',
        bando: tx(et, idioma), desde: g.t, hasta: +(ti + E).toFixed(2), fundido: 0.4});
    }
    // Lado libre para la cifra: el que tiene menos eslabones y orígenes de flujo en pantalla.
    const xs = [...propios.map((x) => px(x.lugar)[0]), ...entrantes.map((f) => px(porId.get(f.desde).lugar)[0])];
    const ladoCifra = vertical ? 'centro' : xs.filter((x) => x > W * 0.6).length > xs.filter((x) => x < W * 0.4).length ? 'izquierda' : 'derecha';
    // Cifra del eslabón (la primera con fuente), con su fuente y fecha en la etiqueta.
    const conCifra = propios.find((x) => x.cifra);
    if (conCifra) {
      const c = conCifra.cifra;
      anotar(c.fuente);
      const est = c.estimado ? (idioma === 'en' ? ' (estimate)' : ' (estimado)') : '';
      el.push({id: id('cif'), tipo: 'cifra', nombre: `${L(conCifra.empresa)}: ${L(c.etiqueta)}`, valor: c.valor, prefijo: L(c.prefijo) ?? '',
        sufijo: L(c.sufijo) ?? '', decimales: c.decimales ?? 0, etiqueta: `${L(c.etiqueta)}${est} · ${corto(c.fuente, idioma)}`,
        posicion: ladoCifra, crece: 1.6, color: et.color, desde: +(vertical ? ti + 3.3 : ti + 1.8).toFixed(2), hasta: +(ti + E).toFixed(2), fundido: 0.4});
    }
    // Flujos que llegan a esta etapa: arco animado con el vehículo de su tipo.
    entrantes.forEach((f, j) => {
      anotar(f.fuente);
      const a = porId.get(f.desde).lugar, b = porId.get(f.hasta).lugar;
      const veh = VEHICULOS[f.tipo];
      const desde = +(ti + 0.7 + j * 0.3).toFixed(2);
      const ruta = {tipo: 'ruta', puntos: [a, b], color: et.color, grosor: 3.2, discontinua: f.tipo === 'cable', forma: 'arco', trazo: 2.8,
        bando: tx(et, idioma), desde, fundido: 0.3};
      // El vehículo recorre la ruta mientras se dibuja y se va al llegar; la línea entera se queda (con un buque en la
      // cabeza la línea se acorta dos esloras, y a escala de mundo eso eran miles de km sin línea).
      if (veh) el.push({...ruta, id: id('viaje'), nombre: `${L(f.que)}: ${tx(NOMBRE_FLUJO[f.tipo], idioma)}`, flecha: false, movil: veh,
        tamanoMovil: f.tipo === 'barco' ? 1.1 : 0.9, hasta: +(desde + 3.4).toFixed(2)});
      el.push({...ruta, id: id('flujo'), nombre: `${L(f.que)} (${tx(NOMBRE_FLUJO[f.tipo], idioma)})`, flecha: true, hasta: null,
        flujo: {desde: f.desde, hasta: f.hasta, tipo: f.tipo}});
    });
  });
  // Final: la cadena entera a la vista y el cierre.
  const tf = T0 + etapas.length * E;
  kf(tf + 1.4, {...general, inclinacion: 18});
  kf(dur, {...general, zoom: +(general.zoom + 0.1).toFixed(2), inclinacion: 22});
  if (cadena.cierre) {
    el.push({id: id('cie'), tipo: 'titulo', nombre: 'Cierre', texto: L(cadena.cierre.texto), subtitulo: L(cadena.cierre.subtitulo ?? ''),
      posicion: vertical ? 'arriba' : 'abajo', lectura: 'cta', desde: tf + 1.6, hasta: dur, fundido: 0.5});
  }
  const pal = idioma === 'en' ? {f: 'Sources', r: 'routes are illustrative between sourced places'} : {f: 'Fuentes', r: 'rutas ilustrativas entre lugares con fuente'};
  return {proyecto: {...base, duracion: dur, camara, elementos: el, fuente: `${pal.f}: ${fuentes.join('; ')}; ${pal.r}`,
    narracion: etapas.map((e, i) => ({desde: T0 + i * E, hasta: T0 + (i + 1) * E,
      texto: nodos.filter((x) => x.etapa === e).map((x) => `${L(x.empresa)} ${L(x.pais)} ${L(x.papel)}`).join('. ')}))}, problemas};
};

/** Textos visibles de un proyecto de cadena (para comprobar que no se mezclan idiomas). */
export const textosProyecto = (p) => {
  const r = [];
  for (const e of p.elementos ?? []) {
    for (const k of ['texto', 'subtitulo', 'etiqueta', 'titulo', 'sufijo', 'prefijo']) if (typeof e[k] === 'string' && e[k].trim()) r.push(e[k]);
    for (const x of e.entradas ?? []) r.push(x.texto);
    for (const x of e.pasos ?? []) { r.push(x.texto); if (x.detalle) r.push(x.detalle); }
  }
  if (p.fuente) r.push(p.fuente);
  return r;
};

/** Textos de la cadena en un idioma (los {es, en} que no son iguales en los dos), para detectar mezclas. */
export const textosDeIdioma = (cadena, idioma) => {
  const r = new Set();
  const visitar = (v) => {
    if (!v || typeof v !== 'object') return;
    if (typeof v.es === 'string' && typeof v.en === 'string') { if (v.es.trim() !== v.en.trim()) r.add(v[idioma].trim()); return; }
    for (const x of Array.isArray(v) ? v : Object.values(v)) visitar(x);
  };
  visitar(cadena);
  for (const e of idsEtapas(cadena)) { const et = etapaDe(cadena, e); if (et.es !== et.en) r.add(et[idioma]); }
  return [...r].filter((s) => s.length >= 4);
};
