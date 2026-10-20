// Vida por guion: cada país, rótulo, ficha, pin, ruta, zona o capa aparece cuando la narración (los textos de pantalla
// de su plano: títulos, cartelas, avisos, subtítulos, rótulos, cifras, o `p.narracion`) lo trata y se retira cuando deja
// de ser relevante. Nada permanente sin motivo (queja del usuario, 19-10: en «La ruta que abre el hielo» el resaltado
// RUSIA, con hasta = null, se quedaba los 60 s aunque la narración solo hablaba de Rusia en un tramo).
//
// Lo usan el revisor (servidor/mcp.mjs, revisarProyecto: aviso «elemento persistente sin motivo»), la herramienta
// recortar_vidas del conector (la corrección automática que aplica el chat en su paso de revisión), la plantilla de reel
// (servidor/plantilla-reel.mjs, `piezas` de cada paso) y los reels de 90 s (scripts/reel-maestro/reels.mjs).
// Sin dependencias fuera de lectura.mjs.
import {duracionPropuesta, FUNDIDO_LECTURA, textoDeLectura, tramosDePlanos} from './lectura.mjs';

const r2 = (v) => Math.round(v * 100) / 100;

/** Tipos que pueden quedarse «colgados»: lo que se pinta en el mapa con un nombre. */
export const TIPOS_VIDA = new Set(['pais', 'territorio', 'pin', 'ruta', 'zona', 'texto', 'capa', 'trafico', 'columna']);
/** Umbrales del aviso [C]: dura más del 60 % del vídeo (o hasta el final) y cruza 3 planos o más sin que se le nombre. */
export const FRACCION_PERSISTENTE = 0.6;
export const PLANOS_SIN_NOMBRE = 3;

/** Minúsculas sin acentos ni signos: «Múrmansk» y «MURMANSK» son lo mismo. */
export const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9ñ]+/g, ' ').trim();

// Palabras que no identifican nada («ruta de», «zona del», «base»): no cuentan como nombre.
const VACIAS = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'en', 'y', 'a', 'al', 'por', 'con', 'sin', 'para', 'una', 'uno', 'un',
  'ruta', 'rutas', 'zona', 'zonas', 'pin', 'ficha', 'fichas', 'texto', 'rotulo', 'capa', 'pais', 'avance', 'area', 'objetivo',
  'radar', 'mar', 'puerto', 'base', 'norte', 'sur', 'este', 'oeste', 'gran', 'nuevo', 'nueva']);

// Alias de países frecuentes (ISO-3 → formas que la narración usa). El nombre del elemento y su raíz ya cubren el resto
// («Rusia» → «ruso», «rusa», «rusos»).
const ALIAS_ISO = {
  USA: ['estados unidos', 'ee uu', 'eeuu', 'eua', 'norteamericano', 'estadounidense', 'washington'],
  RUS: ['rusia', 'ruso', 'rusa', 'kremlin', 'moscu'], CHN: ['china', 'chino', 'china', 'pekin'], GBR: ['reino unido', 'britanico', 'londres'],
  IRN: ['iran', 'irani', 'teheran'], ISR: ['israel', 'israeli'], UKR: ['ucrania', 'ucraniano', 'kiev'], TWN: ['taiwan', 'taiwanes', 'taipei'],
  PRK: ['corea del norte', 'norcoreano', 'pionyang'], KOR: ['corea del sur', 'surcoreano', 'seul'], SAU: ['arabia saudi', 'saudi'],
  NOR: ['noruega', 'noruego'], CAN: ['canada', 'canadiense'], DNK: ['dinamarca', 'danes', 'groenlandia'], JPN: ['japon', 'japones', 'tokio'],
};

/**
 * Formas con que un elemento puede aparecer en la narración: su nombre, su texto (rótulos, pines) y, para los países, su
 * ISO y sus alias. Cada forma es una expresión que busca la palabra entera; los nombres de una palabra de ≥ 5 letras
 * también por su raíz (Rusia → rus…, China → chin…).
 */
export const formasDe = (e) => {
  // La pieza 3D de un tráfico, un modelo, un ataque o el móvil de una ruta («petrolero») también la nombra: «Petroleros»
  // en un rótulo o en la locución mantiene vivo el tráfico de petroleros (explicador de Ormuz, 20-10).
  const crudas = [e.nombre, e.texto, e.etiqueta, e.capa, e.modelo !== 'mixto' ? e.modelo : null, e.movil]
    .filter((x) => typeof x === 'string' && x.trim() && !/^\p{Extended_Pictographic}/u.test(x));
  if (e.iso) crudas.push(...(ALIAS_ISO[e.iso] ?? []));
  const formas = new Set();
  for (const c of crudas) {
    const n = normalizar(c);
    if (!n) continue;
    // Nombre por defecto («Ficha 1», «Avance en X») sin valor: solo sus palabras significativas.
    const pal = n.split(' ').filter((w) => w.length >= 4 && !VACIAS.has(w) && !/^\d+$/.test(w));
    if (n.split(' ').length <= 3 && pal.length) formas.add(n);
    for (const w of pal) {
      formas.add(w);
      if (w.length >= 5) formas.add(w.replace(/(ia|ea|a|o|e|es|os|as)$/, ''));
    }
  }
  return [...formas].filter((f) => f.length >= 3);
};

export const nombra = (texto, formas) => {
  const t = ` ${normalizar(texto)} `;
  return formas.some((f) => (f.includes(' ') ? t.includes(` ${f} `) : new RegExp(`\\s${f}[a-z]{0,4}\\s`).test(t)));
};

/**
 * Textos de la narración: los de pantalla del proyecto (no la leyenda ni la fecha, que son referencia fija y nombrarían
 * a todos en todo momento) y, si los hay, los de `p.narracion` [{desde, hasta, texto}] (locución o subtítulos).
 */
export const textosNarracion = (p) => {
  const dur = p.duracion ?? 60;
  const out = [];
  for (const e of p.elementos ?? []) {
    if (e.oculto || e.tipo === 'leyenda' || e.tipo === 'fecha') continue;
    const q = textoDeLectura(e, p);
    const texto = q?.texto ?? (e.tipo === 'texto' || e.tipo === 'titulo' ? e.texto : null);
    if (!texto) continue;
    out.push({id: e.id, desde: e.desde ?? 0, hasta: e.hasta ?? dur, texto});
  }
  for (const x of Array.isArray(p.narracion) ? p.narracion : []) {
    if (x?.texto) out.push({id: null, desde: x.desde ?? 0, hasta: x.hasta ?? dur, texto: x.texto});
  }
  return out;
};

/**
 * Protagonista declarado: `protagonista: true` en el elemento, su ISO en `p.opciones.protagonistas`, o el país que nombra
 * el título del gancho (el primer título del vídeo, en los 4 primeros segundos): ese sí puede quedarse toda la pieza.
 */
export const esProtagonista = (e, p) => {
  if (e.protagonista === true) return true;
  if (e.iso && (p.opciones?.protagonistas ?? []).includes(e.iso)) return true;
  if (e.tipo !== 'pais' && e.tipo !== 'territorio') return false;
  // Bloque (OTAN, Pacto de Varsovia, la URSS en 15 repúblicas): 3 países o más del mismo color son una sola convención
  // (la de la leyenda), el tema de la pieza; no se juzgan país a país.
  if (e.tipo === 'pais' && (p.elementos ?? []).filter((x) => !x.oculto && x.tipo === 'pais' && x.color === e.color).length >= 3) return true;
  const gancho = (p.elementos ?? []).filter((x) => !x.oculto && x.tipo === 'titulo' && (x.desde ?? 0) < 4)
    .sort((a, b) => (a.desde ?? 0) - (b.desde ?? 0))[0];
  return Boolean(gancho && nombra([gancho.texto, gancho.subtitulo].filter(Boolean).join(' '), formasDe(e)));
};

/** Planos que cruza un elemento (≥ 0,5 s dentro de cada uno) y, de esos, los que lo nombran. */
const planosDeElemento = (e, p, tramos, narr) => {
  const dur = p.duracion ?? 60;
  const d0 = e.desde ?? 0, d1 = e.hasta ?? dur;
  const formas = formasDe(e);
  return tramos.filter((t) => Math.min(d1, t.hasta) - Math.max(d0, t.desde) >= 0.5).map((t) => ({...t,
    nombrado: formas.length > 0 && narr.some((x) => x.id !== e.id && x.desde < t.hasta && x.hasta > t.desde && nombra(x.texto, formas))}));
};

/**
 * Aviso «elemento persistente sin motivo»: {elemento, nombre, planos, sinNombre, mensaje} por cada elemento de los tipos
 * con nombre que dura hasta el final (o más del 60 % del vídeo), cruza 3 planos o más y tiene una racha de 3 planos o
 * más en que ningún texto de la narración lo nombra. Exentos: el protagonista declarado (esProtagonista) y lo que lleva
 * `fijo: true` (decisión explícita del guion: «el país protagonista todo el vídeo»).
 */
export const elementosPersistentes = (p) => {
  const dur = p.duracion ?? 60;
  const tramos = tramosDePlanos(p);
  if (tramos.length < PLANOS_SIN_NOMBRE) return [];
  const narr = textosNarracion(p);
  const out = [];
  for (const e of p.elementos ?? []) {
    if (e.oculto || !TIPOS_VIDA.has(e.tipo) || e.fijo === true) continue;
    const vida = (e.hasta ?? dur) - (e.desde ?? 0);
    if (e.hasta != null && vida <= FRACCION_PERSISTENTE * dur) continue;
    const pls = planosDeElemento(e, p, tramos, narr);
    if (pls.length < PLANOS_SIN_NOMBRE || esProtagonista(e, p)) continue;
    let racha = 0, peor = 0;
    for (const x of pls) { racha = x.nombrado ? 0 : racha + 1; peor = Math.max(peor, racha); }
    if (peor < PLANOS_SIN_NOMBRE) continue;
    const nombre = e.nombre ?? e.texto ?? e.tipo;
    const conNombre = pls.filter((x) => x.nombrado).map((x) => x.plano);
    out.push({elemento: e.id, nombre, planos: pls.length, sinNombre: pls.length - conNombre.length, mensaje:
      `«${nombre}» (${e.tipo}): elemento persistente sin motivo: ${e.hasta == null ? 'se queda hasta el final' : `dura ${r2(vida)} s de ${dur}`} ` +
      `y cruza ${pls.length} planos, pero ${conNombre.length ? `solo los planos ${conNombre.join(', ')} lo nombran` : 'ningún texto lo nombra'}. ` +
      'Que aparezca cuando la narración lo trata y se retire después: recortar_vidas() ajusta su desde/hasta a esos planos ' +
      '(o, si es el protagonista, pon "fijo": true).'});
  }
  return out;
};

/**
 * Tramos de vida de un elemento según la narración: los planos que lo nombran, juntando los que quedan a menos de 2 planos
 * (un plano sin nombre en medio no lo apaga y enciende). Cada tramo: desde = entrada del primer plano (o el desde del
 * elemento, si entra más tarde), hasta = fin del último plano, con al menos su tiempo de lectura si es un texto.
 * Sin ningún plano que lo nombre: el plano en que entra (lo mínimo para leerse).
 */
export const vidasPorGuion = (e, p) => {
  const tramos = tramosDePlanos(p);
  const narr = textosNarracion(p);
  const pls = planosDeElemento(e, p, tramos, narr);
  if (!pls.length) return [];
  const nombrados = pls.filter((x) => x.nombrado);
  const grupos = [];
  for (const x of nombrados.length ? nombrados : [pls[0]]) {
    const g = grupos.at(-1);
    if (g && x.plano - g.at(-1).plano <= 2) g.push(x);
    else grupos.push([x]);
  }
  const q = textoDeLectura(e, p);
  const lectura = q ? duracionPropuesta(q.tipo, q.texto) : 0;
  return grupos.map((g) => {
    const desde = r2(Math.max(e.desde ?? 0, g[0].desde));
    let fin = g.at(-1).hasta;
    // Lo mínimo para leerse: una pieza que entraría menos de 1,5 s antes del corte sigue en el plano siguiente.
    if (fin - desde < 1.5) fin = tramos.find((t) => t.plano === g.at(-1).plano + 1)?.hasta ?? fin;
    return {desde, hasta: r2(Math.min(p.duracion ?? 60, Math.max(fin, desde + lectura + (lectura ? 2 * FUNDIDO_LECTURA : 0))))};
  });
};

/**
 * Corrección automática: recorta (o parte en varios) los elementos persistentes sin motivo a los tramos que los nombran.
 * Devuelve {elementos, cambios: [{id, nombre, antes: [desde, hasta], despues: [[desde, hasta]…]}]}; `nuevoId` da los id
 * de las copias cuando un elemento se parte. No toca al protagonista ni a lo marcado `fijo`.
 */
export const recortarVidas = (p, {nuevoId = (e, i) => `${e.id}-${i}`} = {}) => {
  const malos = new Set(elementosPersistentes(p).map((x) => x.elemento));
  const cambios = [];
  const elementos = (p.elementos ?? []).flatMap((e) => {
    if (!malos.has(e.id)) return [e];
    const vidas = vidasPorGuion(e, p);
    if (!vidas.length) return [e];
    cambios.push({id: e.id, nombre: e.nombre ?? e.texto ?? e.tipo, antes: [e.desde ?? 0, e.hasta ?? null], despues: vidas.map((v) => [v.desde, v.hasta])});
    return vidas.map((v, i) => ({...e, ...(i ? {id: nuevoId(e, i)} : {}), desde: v.desde, hasta: v.hasta}));
  });
  // Y al revés: lo que un rótulo nombra («Petroleros») vive en el plano del rótulo.
  const o = objetosConSuRotulo({...p, elementos}, {nuevoId: (e, i) => nuevoId(e, `r${i}`)});
  return {elementos: o.elementos, cambios: [...cambios, ...o.cambios]};
};

/** Tipos de «objeto» (algo que se ve en el mapa como pieza 3D o móvil) que un rótulo puede nombrar. */
const TIPOS_OBJETO = new Set(['trafico', 'modelo', 'ataque', 'ruta', 'lanzamiento']);

/**
 * Formas con que un rótulo nombra un objeto: su pieza 3D (modelo de un tráfico, un modelo o un ataque; el móvil de una
 * ruta) y el nombre de un tráfico o un modelo (no el de un ataque o una ruta, que suele llevar países: «Misiles de Irán»).
 * Vacío si no es un objeto.
 */
export const formasObjeto = (x) => {
  if (!x || !TIPOS_OBJETO.has(x.tipo)) return [];
  const crudas = [x.modelo !== 'mixto' ? x.modelo : null, x.movil, ['trafico', 'modelo'].includes(x.tipo) && x.nombre !== 'Tráfico' ? x.nombre : null]
    .filter((n) => typeof n === 'string' && n.trim() && !/^\p{Extended_Pictographic}/u.test(n));
  return [...new Set(crudas.flatMap((n) => formasDe({nombre: n})))];
};

/** Objetos que nombra un texto (formasObjeto). */
export const objetosDeTexto = (texto, elementos) => (elementos ?? []).filter((x) => !x.oculto && nombra(texto, formasObjeto(x)));

/**
 * Un rótulo de objeto («Petroleros») lleva su objeto a la vista: si ninguna pieza que nombra vive al menos la mitad de la
 * vida del rótulo, se añade una copia de la primera (tráfico, modelo o ruta con móvil) que vive el plano del rótulo.
 * Explicador de Ormuz (20-10): el tráfico de petroleros vivía solo en el gancho y «Petroleros» salía sobre mar vacío.
 * Devuelve {elementos, cambios} como recortarVidas.
 */
export const objetosConSuRotulo = (p, {nuevoId = (e, i) => `${e.id}-r${i}`} = {}) => {
  const dur = p.duracion ?? 60;
  const tramos = tramosDePlanos(p);
  const elementos = [...(p.elementos ?? [])];
  const cambios = [];
  let n = 0;
  for (const e of p.elementos ?? []) {
    if (e.oculto || e.tipo !== 'texto' || !String(e.texto ?? '').trim()) continue;
    const suyos = objetosDeTexto(e.texto, elementos);
    if (!suyos.length) continue;
    const d0 = e.desde ?? 0, d1 = e.hasta ?? dur;
    const vivo = suyos.some((x) => Math.min(d1, x.hasta ?? dur) - Math.max(d0, x.desde ?? 0) >= 0.5 * (d1 - d0));
    if (vivo) continue;
    const base = suyos.find((x) => ['trafico', 'modelo'].includes(x.tipo) || (x.tipo === 'ruta' && x.movil));
    if (!base) continue;
    const medio = (d0 + d1) / 2;
    const t = tramos.find((x) => medio >= x.desde - 1e-6 && medio < x.hasta) ?? {desde: d0, hasta: d1};
    const copia = {...base, id: nuevoId(base, ++n), desde: r2(Math.min(d0, t.desde)), hasta: r2(Math.max(d1, t.hasta)), vuelve: true};
    elementos.push(copia);
    cambios.push({id: copia.id, nombre: base.nombre ?? base.modelo ?? base.tipo, antes: [base.desde ?? 0, base.hasta ?? null], despues: [[copia.desde, copia.hasta]]});
  }
  return {elementos, cambios};
};

/** Fin del plano en que cae el segundo t (para dar vida por defecto a una pieza que entra sin «hasta»). */
export const finDelPlano = (p, t) => {
  const tr = tramosDePlanos(p);
  return (tr.find((x) => t >= x.desde - 1e-6 && t < x.hasta) ?? tr.at(-1))?.hasta ?? p.duracion ?? 60;
};
