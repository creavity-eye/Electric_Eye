// Cadenas de valor (supply chains): plantilla reutilizable. Una cadena es un JSON (public/cadenas/<id>.json) con etapas
// ordenadas, nodos con fuente y flujos entre nodos; de ella sale un proyecto normal del editor (16:9 o 9:16, ES o EN) que
// el editor y el render ya saben pintar: mapa del mundo, eslabones que entran por etapas con su pieza 3D, países de cada
// eslabón, flechas en arco con el vehículo que recorre la ruta, leyenda de etapas, cartela de cifra con su fuente y
// créditos. Modo «esquema» (sin mapa): diagrama de flujo animado de un proceso técnico (elemento 'esquema', src/esquema.ts).
// Lo usan la pestaña «Cadenas» (src/cadenas.ts), la herramienta MCP cadena_de_valor (servidor/mcp.mjs) y
// scripts/prueba-cadenas.mjs. Corre en Node y en el navegador.
//
// Regla dura (docs/APRENDIZAJES.md, regla 24): sin fuente {url, titulo, fecha} no hay nodo, ni flujo, ni cifra. Lo que
// falte no se pinta y se dice (validarCadena → problemas). Cifras de una fuente que es un pronóstico o estimación llevan
// `estimado: true` y salen con «(estimado)». Las rutas unen lugares con fuente; su trazado es ilustrativo y la fuente lo dice.

import {adaptarCamaraReel as adaptarReel} from './planos-cine.mjs';
import {ajustarLectura as ajustarLecturaTextos} from './legibilidad.mjs';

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

/** Nombre corto de una fuente, sin fecha (la cartela de una cifra: cabe en una línea y se lee). */
const nombreFuente = (f, idioma) => String(f.cita ? tx(f.cita, idioma) : tx(f.corto, idioma) || f.titulo).split(/[,(]/)[0].trim();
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
  // Encuadre de referencia del revisor y del render (servidor/reencuadre.mjs, anchoRef): 960×540 en 16:9, 303,75×540 en 9:16.
  const [W, H] = vertical ? [303.75, 540] : [960, 540];
  let n = 0;
  const id = (p) => `${p}-${++n}`;
  const el = [];
  const camara = [];
  const L = (v) => tx(v, idioma);
  const fuentes = [];
  const anotar = (f) => { if (f && !fuentes.includes(corto(f, idioma))) fuentes.push(corto(f, idioma)); };
  // A escala de mundo (zoom < 2) la cámara va casi cenital: inclinada, los extremos se iban al horizonte y fuera de cuadro.
  const kf = (t, v, extra = {}) => camara.push({id: id('k'), t: +t.toFixed(2), centro: v.centro, zoom: v.zoom, rumbo: 0,
    inclinacion: v.zoom < 2 ? Math.min(6, v.inclinacion ?? 28) : v.inclinacion ?? 28, curva: 'suave', vuelo: false, ...extra});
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
    // 9:16: el reel pide planos de 2,5–4 s; el esquema no mueve la cámara, así que cada paso abre un plano de ritmo.
    // El primer plano lleva un acercamiento suave (gancho, §7.7); bajo el esquema no se ve, pero el reel lo exige igual.
    const paso = Math.max(2.6, ritmo);
    if (vertical) {
      kf(paso - 0.1, {...v, zoom: +(v.zoom + 0.25).toFixed(2), inclinacion: 0});
      for (let k = 1; k * paso <= dur - 2.6; k++) kf(k * paso, {...v, inclinacion: 0}, {ritmo: true, corte: true});
    }
    return {proyecto: {...base, nombre: L(e.titulo), duracion: dur, camara, elementos: el,
      fuente: `${idioma === 'en' ? 'Source' : 'Fuente'}: ${fuentes.join('; ')}`}, problemas};
  }

  const etapas = idsEtapas(cadena).filter((e) => nodos.some((x) => x.etapa === e));
  // 16:9: 7,5 s por etapa (regla de los 3 s, 27-10): con 6 s, el rótulo de los eslabones tenía 1,6 s antes del corte al
  // plano de ciudad y ajustar_lectura lo adelantaba bajo el título de apertura («TSMC · Taiwan» en el iPhone EN).
  const T0 = 5, E0 = cadena.segundosPorEtapa ?? (formato === '9:16' ? 6 : 7.5), FIN = 7;
  /** 16:9: segundos del plano de cierre de cada etapa, a escala de ciudad sobre el eslabón principal (pieza 3D). */
  // Solo si el eslabón principal es un sitio concreto (lugarNombre: Veldhoven, Tainan); un país o región entera (consumo
  // de la UE) no tiene una pieza que enseñar de cerca.
  const cercaDe = (i) => (!vertical && nodos.find((x) => x.etapa === idsEtapas(cadena).filter((e) => nodos.some((y) => y.etapa === e))[i])?.lugarNombre ? 2.6 : 0);
  /** Grupos de eslabones cercanos (en 9:16, un plano por grupo). */
  const agrupar = (lista) => {
    const gs = [];
    for (const x of lista) {
      const g = gs.find((q) => Math.abs(((q[0].lugar[0] - x.lugar[0] + 540) % 360) - 180) < 25 && Math.abs(q[0].lugar[1] - x.lugar[1]) < 18);
      if (g) g.push(x); else gs.push([x]);
    }
    return gs;
  };
  // En 9:16 cada grupo es un plano de ≥ 3,4 s (el reel pide planos de 2,5–4 s y que cada texto se lea en el suyo).
  const durE = etapas.map((e) => (vertical ? Math.max(E0, 3.8 * agrupar(nodos.filter((x) => x.etapa === e)).length) : E0));
  const INI = durE.map((_, i) => T0 + durE.slice(0, i).reduce((a, b) => a + b, 0));
  const tf = INI[INI.length - 1] + durE[durE.length - 1];
  const dur = +(tf + FIN).toFixed(1);
  const r2 = (x) => +x.toFixed(2);
  const porId = new Map(nodos.map((x) => [x.id, x]));
  const iEtapa = (x) => etapas.indexOf(x.etapa);
  // Sujeto arriba del centro: en 16:9 abajo va el rótulo de la etapa; en 9:16 el sujeto va en y 760 de 1920 (§7.1).
  const subir = vertical ? (0.5 - 760 / 1920) : 0.07;
  const conSujeto = (v) => {
    const k = 512 * 2 ** v.zoom;
    const y = mercY(v.centro[1]) - (subir * H / k) * 2 * Math.PI;
    return {...v, centro: [v.centro[0], +((Math.atan(Math.exp(y)) * 360) / Math.PI - 90).toFixed(3)]};
  };
  // El plano general encuadra también el punto medio de cada ruta (por el camino corto, que es el que se dibuja): una ruta
  // que cruza el Pacífico (Perú → China) se salía del cuadro si solo se encuadraban los eslabones.
  const medio = (a, b) => {
    let lb = b[0];
    if (lb - a[0] > 180) lb -= 360; else if (a[0] - lb > 180) lb += 360;
    const lon = (a[0] + lb) / 2;
    return [((lon + 540) % 360) - 180, (a[1] + b[1]) / 2];
  };
  const porIdN = new Map(nodos.map((x) => [x.id, x]));
  const todos = [...nodos.map((x) => x.lugar), ...flujos.map((f) => medio(porIdN.get(f.desde).lugar, porIdN.get(f.hasta).lugar))];
  // Plano general: 16:9, la cadena entera. 9:16: el mundo entero en la franja vertical era casi todo mar; se encuadra el
  // grupo de eslabones más grande (el centro de la cadena) y en el final solo sale lo que cae en la franja.
  const nucleo = vertical ? agrupar(nodos).sort((a, b) => b.length - a.length)[0].map((x) => x.lugar) : todos;
  const general = conSujeto(encuadre(nucleo, W, H, vertical ? 0.6 : 0.62, vertical ? 1.4 : 0.3, vertical ? 3.4 : 5.2));
  kf(0, {...general, inclinacion: 0});
  kf(T0 - 0.4, {...general, zoom: +(general.zoom + 0.12).toFixed(2), inclinacion: 10});
  // En 9:16 el gancho entra en el segundo 0 y sin subtítulo (el primer plano del reel dura 2,5 s: caben ~7 palabras).
  el.push({id: id('tit'), tipo: 'titulo', nombre: 'Título', texto: L(cadena.titulo), subtitulo: vertical ? '' : L(cadena.subtitulo), posicion: 'centro',
    lectura: 'titulo', desde: vertical ? 0 : 0.2, hasta: T0, fundido: 0.5});
  el.push({id: id('ley'), tipo: 'leyenda', nombre: idioma === 'en' ? 'Stages' : 'Etapas', desde: T0, hasta: null, fundido: 0.5,
    entradas: etapas.map((e) => ({color: etapaDe(cadena, e).color, texto: tx(etapaDe(cadena, e), idioma)}))});

  // Etapas en las que se ve cada nodo: la suya y las de los flujos que salen de él (el origen está en ese plano).
  const ventanas = new Map(nodos.map((x) => [x.id, new Set([iEtapa(x)])]));
  if (!vertical) for (const f of flujos) ventanas.get(f.desde).add(iEtapa(porId.get(f.hasta)));
  /** Tramos [desde, hasta] de una lista de etapas (contiguas juntas) más el plano final; null = hasta el final. */
  const tramos = (idx, entra) => {
    const orden = [...idx].sort((a, b) => a - b);
    const r = [];
    for (const i of orden) {
      const ult = r[r.length - 1];
      // Sin juntar etapas seguidas: entre una y otra la cámara vuela y la pieza saldría de cuadro; vuelve al llegar.
      if (ult && ult.fin === i - 1 && false) ult.fin = i; else r.push({ini: i, fin: i});
    }
    // Cada tramo acaba al cortar al primer plano de ciudad de su etapa (16:9) o al final de la etapa (9:16); el plano
    // final empieza con un corte y lo trae todo de vuelta.
    const t = r.map((x) => ({desde: x.ini === orden[0] ? entra : INI[x.ini] + 1.4, hasta: INI[x.fin] + durE[x.fin] - cercaDe(x.fin)}));
    t.push({desde: tf + 0.3, hasta: null});
    return t.map((x) => ({desde: r2(x.desde), hasta: x.hasta == null ? null : r2(x.hasta)}));
  };
  /** Píxeles (CSS, desde la esquina) de un lugar con una vista: para agrupar rótulos y elegir el lado de la cifra. */
  const pxEn = (v, ll) => {
    const dl = ((ll[0] - v.centro[0] + 540) % 360) - 180;
    const k = 512 * 2 ** v.zoom;
    return [W / 2 + (dl / 360) * k, H / 2 - ((mercY(ll[1]) - mercY(v.centro[1])) / (2 * Math.PI)) * k];
  };
  /** Separa pictogramas que se pisarían con una vista (< 56 px de CSS): los reparte a lo ancho alrededor de su centro. */
  const separar = (v, lista, columnas = false) => {
    const k = 512 * 2 ** v.zoom / 360;
    const r = new Map(lista.map((x) => [x.id, x.lugar]));
    const usados = [];
    for (const x of lista) {
      const p = pxEn(v, x.lugar);
      const g = usados.find((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 44);
      if (g) g.n.push(x); else usados.push({p, n: [x]});
    }
    // Racimo compacto (filas de hasta 3, ordenadas de oeste a este y de norte a sur) centrado en el centro real del grupo:
    // ningún pictograma se aleja más de ~1,5 pictogramas de su lugar (en una fila larga, el último caía en otro país o en el mar).
    for (const g of usados) if (g.n.length > 1) {
      const n = g.n.length, porFila = Math.min(3, Math.ceil(Math.sqrt(n * 1.5))), filas = Math.ceil(n / porFila);
      const ps = g.n.map((x) => pxEn(v, x.lugar));
      const cx = ps.reduce((a, q) => a + q[0], 0) / n, cy = ps.reduce((a, q) => a + q[1], 0) / n;
      // Si el grupo real es más alto que ancho (los Andes), el racimo va en columnas: cada pin queda a su latitud.
      const altoReal = Math.max(...ps.map((q) => q[1])) - Math.min(...ps.map((q) => q[1])) > Math.max(...ps.map((q) => q[0])) - Math.min(...ps.map((q) => q[0]));
      // …salvo que la columna se salga por arriba o por abajo del cuadro.
      const alto = altoReal && cy - (porFila - 1) * 22 - (columnas ? 0 : 90) > H * (columnas ? 0.25 : 0.2) && cy + (porFila - 1) * 22 < H * 0.8;
      const [a1, a2] = alto ? [0, 1] : [1, 0];
      const orden = g.n.map((x, j) => ({x, p: ps[j]})).sort((a, b) => a.p[a1] - b.p[a1]);
      for (let f = 0; f < filas; f++) {
        const fila = orden.slice(f * porFila, (f + 1) * porFila).sort((a, b) => a.p[a2] - b.p[a2]);
        fila.forEach(({x}, j) => {
          const u = (j - (fila.length - 1) / 2) * 44, w = (f - (filas - 1) / 2) * 44;
          const px = cx + (alto ? w : u), py = cy + (alto ? u : w);
          const lon = v.centro[0] + ((px - W / 2) / k);
          const yM = mercY(v.centro[1]) - ((py - H / 2) / (512 * 2 ** v.zoom)) * 2 * Math.PI;
          r.set(x.id, [+lon.toFixed(4), +((Math.atan(Math.exp(yM)) * 360) / Math.PI - 90).toFixed(4)]);
        });
      }
    }
    return r;
  };
  const sitioFinal = new Map();
  /** En 9:16, si un lugar cae en la franja útil del plano final (si no, en el final no se pinta). */
  const cabeFinal = (ll) => {
    const [x, y] = pxEn(general, ll);
    return x > W * 0.12 && x < W * 0.76 && y > H * 0.2 && y < H * 0.62;
  };
  for (const [k2, v2] of separar(general, nodos, true)) sitioFinal.set(k2, v2);
  etapas.forEach((eid, i) => {
    const et = etapaDe(cadena, eid);
    const ti = INI[i];
    const E = durE[i];
    const CERCA = cercaDe(i);
    const propios = nodos.filter((x) => x.etapa === eid);
    const entrantes = flujos.filter((f) => porId.get(f.hasta)?.etapa === eid);
    // Planos de la etapa. 16:9: uno que encuadra sus eslabones y el origen de lo que les llega. 9:16: en la franja vertical
    // no cabe un continente a lo ancho, así que un plano por grupo de eslabones cercanos, con corte entre ellos.
    const grupoGeo = agrupar(propios);
    const planos = vertical
      ? grupoGeo.map((g, k) => ({t0: ti + (k * E) / grupoGeo.length, t1: ti + ((k + 1) * E) / grupoGeo.length, nodos: g,
        vista: conSujeto(encuadre(g.map((x) => x.lugar), W, H, 0.55, 1.6, 3.6))}))
      : [{t0: ti, t1: ti + E, nodos: propios, vista: conSujeto(encuadre([...propios.map((x) => x.lugar),
        ...entrantes.map((f) => porId.get(f.desde).lugar)], W, H, 0.5, 0.3, 4.3))}];
    for (const pl of planos) {
      kf(pl.t0 + (vertical ? 0 : 1.2), {...pl.vista, inclinacion: 32}, vertical ? {corte: true} : {});
      if (vertical) kf(pl.t1 - 0.2, {...pl.vista, zoom: +(pl.vista.zoom + 0.15).toFixed(2), inclinacion: 36});
      else {
        // 16:9: la cámara se queda en la región y al final baja a escala de ciudad sobre el eslabón principal, donde el
        // pictograma se funde con su pieza 3D.
        kf(pl.t1 - CERCA - 0.1, {...pl.vista, zoom: +(pl.vista.zoom + 0.15).toFixed(2), inclinacion: 36});
        if (CERCA) {
          kf(pl.t1 - CERCA, {...conSujeto({centro: pl.nodos[0].lugar, zoom: 5.6}), inclinacion: 40}, {corte: true});
          kf(pl.t1 - 0.1, {...conSujeto({centro: pl.nodos[0].lugar, zoom: 8.2}), inclinacion: 55});
        }
      }
    }
    const planoDe = (x) => planos.find((pl) => pl.nodos.includes(x));
    /** Escala de la pieza en un tramo: la del zoom del plano en que se ve (final o esta etapa). */
    const escalaPieza = (tramo) => {
      const z = tramo.hasta == null && tramo.desde >= tf ? general.zoom : Math.min(...planos.map((pl) => pl.vista.zoom));
      return (z < 1.5 ? 0.55 : z < 2.5 ? 0.75 : 1) * (vertical ? 0.75 : 1);
    };
    // Rótulo de la etapa abajo: «2 · Equipos» y lo que hace el eslabón principal. En 9:16 rótulo y cifra comparten la
    // cabecera: primero uno y luego la otra.
    const principal = propios[0];
    const conCifra = propios.find((x) => x.cifra);
    // En 9:16 el rótulo de la etapa vive en su primer plano y sin el papel (cabe con la cifra); el papel lo cuenta el 16:9.
    el.push({id: id('eta'), tipo: 'titulo', nombre: `${i + 1} · ${tx(et, idioma)}`, texto: `${i + 1} · ${tx(et, idioma)}`,
      subtitulo: vertical ? '' : L(principal.papel), posicion: 'abajo', lectura: 'subtitulo', desde: r2(ti + (vertical ? 0.3 : 0.6)),
      hasta: r2(vertical ? planos[0].t1 : ti + 5.0), fundido: 0.4,
      ...(vertical ? {} : {cruza: true})});
    const grupos = [];
    const sitioEtapa = new Map(planos.flatMap((pl) => [...separar(pl.vista, pl.nodos)]));
    // Los eslabones de origen de lo que llega siguen a la vista en su lugar exacto: un eslabón de esta etapa que caería
    // encima (Matarani junto a Cerro Verde) se aparta lo justo (46 px) en la dirección contraria.
    for (const pl of planos) {
      const k = 512 * 2 ** pl.vista.zoom;
      const fijos = entrantes.map((f) => pxEn(pl.vista, porId.get(f.desde).lugar));
      for (const x of pl.nodos) {
        let p = pxEn(pl.vista, sitioEtapa.get(x.id) ?? x.lugar);
        for (const q of fijos) {
          const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
          if (d >= 46) continue;
          const [ux, uy] = d > 0.5 ? [(p[0] - q[0]) / d, (p[1] - q[1]) / d] : [0, 1];
          p = [q[0] + ux * 46, q[1] + uy * 46];
        }
        const lon = pl.vista.centro[0] + ((p[0] - W / 2) / k) * 360;
        const yM = mercY(pl.vista.centro[1]) - ((p[1] - H / 2) / k) * 2 * Math.PI;
        sitioEtapa.set(x.id, [+lon.toFixed(4), +((Math.atan(Math.exp(yM)) * 360) / Math.PI - 90).toFixed(4)]);
      }
    }
    propios.forEach((x, j) => {
      anotar(x.fuente);
      const pl = planoDe(x);
      const t = r2(vertical ? pl.t0 + 0.4 + pl.nodos.indexOf(x) * 0.3 : ti + 1.0 + j * 0.4);
      // La pieza 3D vive en las etapas que la tratan y vuelve en el plano final, donde se ve la cadena entera (en 9:16,
      // solo en su plano y en el final si cabe en la franja).
      const tr = vertical
        ? [{desde: t, hasta: r2(pl.t1)}, ...(cabeFinal(x.lugar) ? [{desde: r2(tf + 0.4), hasta: null}] : [])]
        : tramos(ventanas.get(x.id), t);
      // El eslabón principal sigue en el plano de ciudad del final de su etapa: ahí su pictograma se funde con la pieza 3D.
      // (El plano de ciudad estrena con el corte su propio tramo de la pieza, sin fundido: se ve continua.)
      if (CERCA && x === principal) tr.splice(1, 0, {desde: r2(ti + E - CERCA), hasta: r2(ti + E), sinFundido: true});
      for (const tramo of tr) {
        // A escala de ciudad, el lugar exacto; en la vista regional o general, separado de sus vecinos si se pisarían.
        // Un tramo que sigue en planos de otras etapas (otro zoom) va a su lugar exacto: el desplazamiento de su etapa, a
        // otra escala, lo alejaría de su sitio (Cerro Verde acababa lejos de Arequipa en el plano de exportación).
        const propio = tramo.hasta != null && tramo.hasta <= ti + E + 0.01;
        const en = tramo.desde >= tf ? sitioFinal.get(x.id) : tramo.sinFundido || !propio ? x.lugar : sitioEtapa.get(x.id) ?? x.lugar;
        el.push({id: id('nodo'), tipo: 'pin', nombre: L(x.empresa), en, texto: '', color: et.color, estilo: 'ficha', etiqueta: 'ninguna',
          // Nivel de detalle por zoom (src/capas.ts, forma 'simbolo'): pictograma de atlas a escala de mundo o región y la
          // pieza 3D del catálogo al acercarse a escala de ciudad (el plano de cierre de cada etapa en 16:9).
          forma: 'simbolo', icono: x.pieza ?? et.pieza, tamano: x.tamano ?? 1.3, rumbo: 30, bando: tx(et, idioma), ...tramo, fundido: 0.4,
          nodo: x.id, ...(x.qid ? {qid: x.qid} : {})});
        if (tramo.sinFundido) { const u = el[el.length - 1]; delete u.sinFundido; u.fundido = 0; }
      }
      const p = pxEn(pl.vista, x.lugar);
      // 9:16: un solo rótulo por plano (dos en 3,8 s no se leían: el segundo salía de cuadro con el acercamiento).
      const g = grupos.find((q) => q.pl === pl && (vertical || Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 120));
      if (g) g.nodos.push(x); else grupos.push({p, t, pl, nodos: [x]});
    });
    for (const g of grupos) {
      const nombres = g.nodos.map((x) => L(x.empresa));
      const lugares = [...new Set(g.nodos.map((x) => L(x.lugarNombre ?? x.pais)))];
      const paises = [...new Set(g.nodos.map((x) => L(x.pais)))];
      // Un rótulo por grupo cercano: con un solo lugar, «A / B · lugar»; con un solo país, «A / B · país»; si no, cada
      // uno con su país («Foxconn · China / Tata Electronics · India»: nunca el país del primero para todos).
      const texto = lugares.length === 1 ? (nombres.includes(lugares[0]) ? nombres.join(' / ') : `${nombres.join(' / ')} · ${lugares[0]}`)
        : paises.length === 1 ? `${nombres.join(' / ')} · ${paises[0]}`
          : g.nodos.map((x) => (L(x.empresa) === L(x.pais) ? L(x.empresa) : `${L(x.empresa)} · ${L(x.pais)}`)).join(' / ');
      // Rótulo bajo el pico del pictograma (estilo 'modelo': cartela anclada arriba y debajo del punto, sin punto propio),
      // no encima: el símbolo ocupa el sitio de arriba.
      // 9:16: planos de 3,8 s; el rótulo entra con el corte y con fundidos cortos para dar sus 3 s en su plano (no puede
      // seguir en el siguiente: otro encuadre, donde se sale o pisa al rótulo de allí).
      const tg = vertical ? r2(g.pl.t0 + 0.05) : g.t;
      // 9:16: anclado en el eslabón más cercano al centro del plano (el sujeto del reel va centrado, §7.1).
      const cx = pxEn(g.pl.vista, g.pl.vista.centro);
      const enG = vertical ? [...g.nodos].sort((a, b) => Math.hypot(...pxEn(g.pl.vista, a.lugar).map((v, k) => v - cx[k])) -
        Math.hypot(...pxEn(g.pl.vista, b.lugar).map((v, k) => v - cx[k])))[0].lugar : g.nodos[0].lugar;
      el.push({id: id('rot'), tipo: 'pin', nombre: texto, en: enG, texto, color: et.color, estilo: 'modelo', etiqueta: 'papel',
        bando: tx(et, idioma), desde: tg, hasta: r2(Math.min(g.nodos.includes(principal) ? g.pl.t1 : g.pl.t1 - CERCA, tg + 5.4)), fundido: vertical ? 0.2 : 0.4});
    }
    // Cifra del eslabón (la primera con fuente), con el nombre de su fuente, en el lado libre del cuadro.
    if (conCifra) {
      const c = conCifra.cifra;
      anotar(c.fuente);
      const v0 = planos[0].vista;
      const xs = [...propios.map((x) => pxEn(v0, x.lugar)[0]), ...entrantes.map((f) => pxEn(v0, porId.get(f.desde).lugar)[0])];
      const lado = vertical ? 'centro' : xs.reduce((a, b) => a + b, 0) / xs.length > W * 0.45 ? 'izquierda' : 'derecha';
      const est = c.estimado ? (idioma === 'en' ? ' (estimate)' : ' (estimado)') : '';
      el.push({id: id('cif'), tipo: 'cifra', nombre: `${L(conCifra.empresa)}: ${L(c.etiqueta)}`, valor: c.valor, prefijo: L(c.prefijo),
        sufijo: L(c.sufijo), decimales: c.decimales ?? 0, etiqueta: `${L(c.etiqueta)}${est} · ${nombreFuente(c.fuente, idioma)}`,
        fuenteDato: {fuente: c.fuente.titulo, url: c.fuente.url, valor: c.valor, fecha: c.fuente.fecha},
        posicion: lado, crece: 1.6, color: et.color, desde: r2(vertical ? (() => { const pl = planoDe(conCifra); return pl.t0 + (pl.t1 - pl.t0 >= 5.5 ? (pl.t1 - pl.t0) / 2 + 0.1 : 0.5); })() : ti + 1.8),
        hasta: r2(vertical ? planoDe(conCifra).t1 : Math.min(ti + E, ti + 1.8 + 5.4)), fundido: 0.4,
        ...(vertical ? {} : {cruza: true})});
    }
    // Flujos que llegan a esta etapa: arco animado; el vehículo recorre la ruta mientras se dibuja y se va al llegar (con
    // un buque en la cabeza la línea se acorta dos esloras, y a escala de mundo eso eran miles de km sin línea).
    entrantes.forEach((f, j) => {
      anotar(f.fuente);
      const a = porId.get(f.desde).lugar, b = porId.get(f.hasta).lugar;
      const veh = VEHICULOS[f.tipo];
      const pl = planoDe(porId.get(f.hasta));
      const desde = r2(vertical ? pl.t0 + 0.3 + j * 0.2 : ti + 0.7 + j * 0.3);
      const fin = vertical ? pl.t1 : ti + E;
      const ruta = {tipo: 'ruta', puntos: [a, b], color: et.color, grosor: 3.2, discontinua: f.tipo === 'cable', forma: 'arco', trazo: 2.4,
        bando: tx(et, idioma), fundido: 0.3};
      if (veh) el.push({...ruta, id: id('viaje'), nombre: `${L(f.que)}: ${tx(NOMBRE_FLUJO[f.tipo], idioma)}`, flecha: false, movil: veh,
        tamanoMovil: f.tipo === 'barco' ? 1.1 : 0.9, desde, hasta: r2(Math.min(fin, desde + 3.2))});
      const nombre = `${L(f.que)} (${tx(NOMBRE_FLUJO[f.tipo], idioma)})`;
      el.push({...ruta, id: id('flujo'), nombre, flecha: true, desde, hasta: r2(fin - CERCA),
        flujo: {desde: f.desde, hasta: f.hasta, tipo: f.tipo}});
      if (!vertical || (cabeFinal(a) && cabeFinal(b))) {
        el.push({...ruta, id: id('flujo-fin'), nombre, flecha: true, trazo: 0, desde: r2(tf + 0.4), hasta: null});
      }
    });
  });
  // Países de cada eslabón: en las etapas de sus nodos y en el final, con el color de la primera etapa que los trae.
  const porPais = new Map();
  for (const x of nodos) {
    if (!x.pais?.iso) continue;
    const q = porPais.get(x.pais.iso) ?? {x, idx: new Set()};
    for (const i of ventanas.get(x.id)) q.idx.add(i);
    porPais.set(x.pais.iso, q);
  }
  for (const [iso, {x, idx}] of porPais) {
    const et = etapaDe(cadena, x.etapa);
    for (const tr of tramos(idx, r2(INI[iEtapa(x)] + 0.8))) {
      el.push({id: id('pais'), tipo: 'pais', nombre: L(x.pais), iso, color: et.color, opacidad: 0.32, borde: true, pulso: false,
        bando: tx(et, idioma), ...tr, fundido: 0.8});
    }
  }
  // Final: la cadena entera a la vista y el cierre.
  kf(tf, {...general, inclinacion: 18}, {corte: true});
  kf(dur, {...general, zoom: +(general.zoom + 0.1).toFixed(2), inclinacion: 22});
  if (cadena.cierre) {
    el.push({id: id('cie'), tipo: 'titulo', nombre: 'Cierre', texto: L(cadena.cierre.texto), subtitulo: vertical ? '' : L(cadena.cierre.subtitulo ?? ''),
      posicion: vertical ? 'arriba' : 'abajo', lectura: 'cta', desde: r2(tf + (vertical ? 0.3 : 1.6)), hasta: r2(Math.min(dur, tf + (vertical ? 5.3 : 7))), fundido: 0.5});
  }
  const pal = idioma === 'en' ? {f: 'Sources', r: 'routes are illustrative between sourced places'} : {f: 'Fuentes', r: 'rutas ilustrativas entre lugares con fuente'};
  const proyecto = {...base, duracion: dur, camara, elementos: el, fuente: `${pal.f}: ${fuentes.join('; ')}; ${pal.r}`,
    // Los nombres de país los dicen los rótulos de cada eslabón: los automáticos se apagan (una ruta los tachaba).
    opciones: {...base.opciones, etiquetasPaises: false, ocultarRotulos: [...porPais.keys()]},
    narracion: etapas.map((e, i) => ({desde: INI[i], hasta: INI[i] + durE[i],
      texto: nodos.filter((x) => x.etapa === e).map((x) => `${L(x.empresa)} ${L(x.pais)} ${L(x.papel)}`).join('. ')}))};
  // 9:16: las reglas del reel (planos de 2,5–4 s, un movimiento por plano, sujeto en y 760) con la misma función que
  // usa cambiar_formato (servidor/planos-cine.mjs).
  if (vertical && adaptarReel) {
    try {
      proyecto.camara = adaptarReel(proyecto, camara, {ancho, alto, duracion: dur, elementos: el}).camara;
    } catch { /* sin adaptar: la cámara de cortes por etapa ya es válida */ }
  }
  // 9:16: el reel parte los planos largos (cortes de ritmo); un texto no cruza un corte: acaba en el primero que encuentra.
  if (vertical) {
    const cortes = proyecto.camara.filter((k) => k.corte || k.ritmo).map((k) => k.t).sort((a, b) => a - b);
    for (const e of proyecto.elementos) {
      if (!(e.tipo === 'titulo' || e.tipo === 'cifra' || (e.tipo === 'pin' && e.texto))) continue;
      const c = cortes.find((x) => x > e.desde + 0.5);
      if (c != null && (e.hasta == null || c < e.hasta)) e.hasta = r2(c);
    }
  }
  // Cada texto se deja leer (servidor/legibilidad.mjs): alarga, adelanta o pasa al plano donde se ve, como hace el chat.
  if (ajustarLecturaTextos) {
    try {
      proyecto.elementos = ajustarLecturaTextos(proyecto).elementos;
    } catch { /* sin ajuste: los tiempos de la plantilla ya están pensados para leerse */ }
  }
  return {proyecto, problemas};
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
