// «Capas de datos» (barra izquierda del Editor, arriba): buscar y añadir con un clic las redes con año del catálogo
// temático — Ferrocarriles 1800–2000, Internet y cables 1850–2026, rutas comerciales — con su año, su avance en el vídeo
// y una leyenda compacta. Antes solo se llegaba por Herramientas → «Capas» (último botón) → catálogo en el inspector, y el
// usuario no encontraba los trenes (03-11). Las colecciones, la búsqueda y los pedidos del chat salen de
// servidor/capas-datos.mjs: el panel, el chat («añade los ferrocarriles de 1900», sin API) y MCP dicen lo mismo.
import {buscarColecciones, capaEncaja, COLECCIONES, type Coleccion, type Pedido, TEMAS} from '../servidor/capas-datos.mjs';
import type {ElemCapa, Proyecto} from './proyecto';
import {cargarCatalogo, type EntradaCatalogo, GRUPOS_ANIO, TINTA_FERRO} from './tematicas';

type Idioma = 'es' | 'en';
export type CtxCapasDatos = {
  proyecto: () => Proyecto;
  tiempo: () => number;
  cambio: (fn: () => void, recargar?: boolean) => void;
  añadir: (c: EntradaCatalogo, extra?: Partial<ElemCapa>) => void;
  quitar: (id: string) => void;
  /** Catálogo completo (Herramientas → Capas, en el inspector). */
  abrirCatalogo: () => void;
  /** Tras añadir los ferrocarriles: quitar los puntos de las ciudades de hoy (se confundían con estaciones). */
  sinCiudades: () => void;
  ajustarFps: (s: number) => number;
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & Record<string, unknown> = {}, ...hijos: (Node | string)[]) => {
  const n = document.createElement(tag);
  Object.assign(n, props);
  for (const h of hijos) n.append(h);
  return n;
};

/** Iconos de línea (24×24, trazo del color de la colección): vía con traviesas, red de nodos, barco con estela. */
const ICONOS: Record<Coleccion['icono'], string> = {
  tren: '<path d="M7 3 4 21M17 3l3 18M6 7h12M5.4 12h13.2M4.7 17h14.6"/>',
  red: '<circle cx="5" cy="6" r="2"/><circle cx="19" cy="7" r="2"/><circle cx="12" cy="18" r="2"/><path d="M7 6.3 17 6.8M6.2 7.7l4.8 8.6M17.8 8.8 13 16.3"/>',
  cable: '<path d="M2 8c3 0 3 3 6 3s3-3 6-3 3 3 6 3 2-1 2-1"/><circle cx="3" cy="8" r="1.6"/><circle cx="21" cy="10" r="1.6"/><path d="M2 17h20" opacity=".5"/>',
  barco: '<path d="M3 14h18l-3 5H6zM12 4v10M12 5l6 7h-6"/><path d="M2 21c2 0 2-1 4-1s2 1 4 1 2-1 4-1 2 1 4 1 2-1 4-1" opacity=".6"/>',
};
const icono = (col: Coleccion) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', 'cd-icono');
  s.style.color = col.color;
  s.innerHTML = ICONOS[col.icono];
  return s;
};

let consulta = '';
let catalogo: EntradaCatalogo[] = [];
let ctxActual: CtxCapasDatos | null = null;
let cajaActual: HTMLElement | null = null;
let idiomaPanel: Idioma = 'es';

/** Capas del catálogo que forman la colección. */
export const capasDe = (col: Coleccion, cat: EntradaCatalogo[] = catalogo) =>
  col.grupo ? cat.filter((c) => c.grupo === col.grupo) : cat.filter((c) => col.capas?.includes(c.id));
const enPieza = (p: Proyecto, id: string) => p.elementos.some((e) => e.tipo === 'capa' && e.capa === id);
/** Cuántas capas de la colección hay en la pieza. */
export const activasDe = (p: Proyecto, col: Coleccion) => capasDe(col).filter((c) => enPieza(p, c.id)).length;

/**
 * Pone la colección en la pieza (todas sus capas, visibles ya en el instante actual: el año es lo que las revela) con su
 * año, o la quita. Devuelve cuántas capas quedan afectadas. Lo usan el botón «Añadir» y el atajo del chat.
 */
export const aplicarPedido = async (ped: Pedido, ctx: CtxCapasDatos, idioma: Idioma): Promise<number> => {
  catalogo = await cargarCatalogo();
  const col = COLECCIONES.find((c) => c.id === ped.coleccion);
  if (!col) return 0;
  const p = ctx.proyecto();
  const capas = capasDe(col);
  if (ped.accion === 'quitar') {
    const n = capas.filter((c) => enPieza(p, c.id)).length;
    for (const c of capas) if (enPieza(p, c.id)) ctx.quitar(c.id);
    if (col.campo && p[col.campo]) ctx.cambio(() => delete p[col.campo!]);
    refrescar();
    return n;
  }
  const t = ctx.tiempo();
  for (const c of capas) {
    if (enPieza(p, c.id)) continue;
    const extra: Partial<ElemCapa> = col.id === 'rutas-comerciales' ? {filtro: {categorias: ['principal', 'media']}, estilo: {flechas: true}}
      : structuredClone((col.extra?.[c.id] ?? {}) as Partial<ElemCapa>);
    ctx.añadir(c, {desde: Math.min(ctx.ajustarFps(t), -0.05), revela: 0, fundido: 0, nombre: p.opciones.idioma === 'en' ? c.nombre_en ?? c.nombre : c.nombre, ...extra});
  }
  if (col.campo) {
    const g = GRUPOS_ANIO[col.grupo!];
    const dentro = (a: number) => Math.min(g.max, Math.max(g.min, Math.round(a)));
    const a0 = dentro(ped.anio ?? p[col.campo]?.anio ?? col.anioInicial ?? g.max);
    ctx.cambio(() => (p[col.campo!] = ped.fin != null ? {anio: a0, fin: dentro(ped.fin), t0: p.duracion - t >= 2 ? ctx.ajustarFps(t) : 0, t1: p.duracion} : {anio: a0}), true);
    ped.anio = a0;
    if (ped.fin != null) ped.fin = dentro(ped.fin);
  }
  if (col.id === 'ferrocarriles' || col.id === 'cables-submarinos') ctx.sinCiudades();
  refrescar();
  return capas.length;
};

/** Repinta el panel con el estado actual del proyecto (tras añadir o quitar desde cualquier sitio). */
export const refrescar = () => {
  if (cajaActual && ctxActual) pintarCapasDatos(cajaActual, ctxActual, idiomaPanel);
};

/** Ilumina la sección un momento y la trae a la vista (lo añadido por el chat se ve dónde está). */
export const señalar = () => {
  const s = document.getElementById('sec-capas-datos');
  if (!s) return;
  s.scrollIntoView({block: 'nearest'});
  s.classList.remove('destello');
  void s.offsetWidth;
  s.classList.add('destello');
  window.setTimeout(() => s.classList.remove('destello'), 1800);
};

/** Control de año de una colección activa: año grande, deslizador, ▶ para que avance en el vídeo. */
function controlAnio(col: Coleccion, ctx: CtxCapasDatos, en: boolean) {
  const p = ctx.proyecto();
  const g = GRUPOS_ANIO[col.grupo!];
  const af = p[col.campo!];
  const anio = af ? af.anio : g.max;
  const animado = Boolean(af?.fin != null && af.t1 != null);
  const id = `cd-${col.id}-anio`;
  const caja = el('div', {className: 'cd-anio'});
  const valor = el('output', {className: 'cd-anio-valor', id: `${id}-valor`, textContent: animado ? `${af!.anio}→${af!.fin}` : String(anio)});
  valor.setAttribute('for', id);
  const rango = el('input', {type: 'range', id, min: String(g.min), max: String(g.max), step: '1', value: String(anio)});
  rango.setAttribute('aria-valuetext', en ? `Year ${anio}` : `Año ${anio}`);
  const etiqueta = el('label', {htmlFor: id, className: 'cd-anio-etq', textContent: en ? g.etiqueta.en : g.etiqueta.es});
  rango.addEventListener('input', () => {
    const n = Number(rango.value);
    ctx.cambio(() => (p[col.campo!] = {anio: n}));
    valor.textContent = String(n);
    rango.setAttribute('aria-valuetext', en ? `Year ${n}` : `Año ${n}`);
    if (animado) refrescar();
  });
  const play = el('button', {type: 'button', className: 'cd-play', id: `cd-${col.id}-play`,
    textContent: animado ? (en ? '■ Stop' : '■ Parar') : (en ? '▶ Animate' : '▶ Animar'),
    title: animado ? (en ? 'Keep the year fixed' : 'Dejar el año fijo')
      : (en ? `The year advances in the video from ${anio >= g.max ? g.desde : anio} to ${g.max}` : `El año avanza en el vídeo de ${anio >= g.max ? g.desde : anio} a ${g.max}`)});
  play.setAttribute('aria-pressed', String(animado));
  play.addEventListener('click', () => {
    const t = ctx.tiempo();
    ctx.cambio(() => {
      if (animado) p[col.campo!] = {anio: af!.anio};
      else p[col.campo!] = {anio: anio >= g.max ? g.desde : anio, fin: g.max, t0: p.duracion - t >= 2 ? ctx.ajustarFps(t) : 0, t1: p.duracion};
    });
    refrescar();
  });
  caja.append(el('div', {className: 'cd-anio-cabeza'}, etiqueta, valor), el('div', {className: 'cd-anio-fila'}, rango, play));
  if (animado) caja.append(el('p', {className: 'cd-nota', textContent: en
    ? `In the video: ${af!.anio} → ${af!.fin} (${(af!.t0 ?? 0).toFixed(1)}–${af!.t1!.toFixed(1)} s). Press play on the timeline.`
    : `En el vídeo: ${af!.anio} → ${af!.fin} (${(af!.t0 ?? 0).toFixed(1)}–${af!.t1!.toFixed(1)} s). Dale a reproducir.`}));
  return caja;
}

/** Leyenda compacta: muestra de color y nombre corto de cada capa (continua = fecha por tramo, discontinua = por línea). */
function leyenda(col: Coleccion, en: boolean) {
  const ul = el('ul', {className: 'cd-leyenda'});
  ul.setAttribute('aria-label', en ? `${col.en}: legend` : `${col.es}: leyenda`);
  for (const c of capasDe(col)) {
    const m = el('i', {className: c.trazo === 'discontinuo' ? 'cd-muestra discontinua' : 'cd-muestra'});
    m.style.setProperty('--tinta', TINTA_FERRO[c.id] ?? col.color);
    const nombre = (en ? c.corto_en ?? c.nombre_en ?? c.nombre : c.corto ?? c.nombre).replace(/\s*\d{4}(?:–\d{4})?\s*$/, '');
    ul.append(el('li', {title: en ? c.nombre_en ?? c.nombre : c.nombre}, m, nombre));
  }
  return ul;
}

function tarjeta(col: Coleccion, ctx: CtxCapasDatos, en: boolean) {
  const p = ctx.proyecto();
  const total = capasDe(col).length;
  const activas = activasDe(p, col);
  const activa = activas > 0;
  const art = el('article', {className: `cd-tarjeta${activa ? ' activa' : ''}`, id: `cd-${col.id}`});
  const nombre = en ? col.en : col.es;
  const titulo = el('div', {className: 'cd-texto'},
    el('b', {textContent: nombre}),
    el('small', {textContent: `${col.anios} · ${en ? `${total} layer${total === 1 ? '' : 's'}` : `${total} capa${total === 1 ? '' : 's'}`}`}));
  const boton = el('button', {type: 'button', className: activa ? 'cd-quitar' : 'cd-anadir primario', id: `cd-${col.id}-boton`,
    textContent: activa ? (en ? 'Remove' : 'Quitar') : (en ? '+ Add' : '+ Añadir')});
  boton.setAttribute('aria-label', activa ? (en ? `Remove ${nombre}` : `Quitar ${nombre}`) : (en ? `Add ${nombre} to the map` : `Añadir ${nombre} al mapa`));
  boton.addEventListener('click', async () => {
    boton.disabled = true;
    await aplicarPedido({accion: activa ? 'quitar' : 'anadir', coleccion: col.id}, ctx, en ? 'en' : 'es');
  });
  art.append(el('div', {className: 'cd-fila'}, icono(col), titulo, boton));
  // Licencia no comercial (cables de TeleGeography): dicho en la tarjeta, añadida o no.
  const nc = col.noComercial ? el('p', {className: 'cd-nota cd-nc', textContent: en ? col.noComercial.en : col.noComercial.es}) : null;
  if (!activa) {
    art.append(el('p', {className: 'cd-resumen', textContent: en ? col.resumen.en : col.resumen.es}));
    if (nc) art.append(nc);
    return art;
  }
  if (nc) art.append(nc);
  if (col.campo) art.append(controlAnio(col, ctx, en));
  art.append(leyenda(col, en));
  if (activas < total) art.append(el('p', {className: 'cd-nota', textContent: en ? `${activas} of ${total} layers in the piece.` : `${activas} de ${total} capas en la pieza.`}));
  const ajustes = el('button', {type: 'button', className: 'cd-enlace', textContent: en ? 'Sources, gaps and per-layer settings →' : 'Fuentes, huecos y ajustes por capa →'});
  ajustes.addEventListener('click', () => ctx.abrirCatalogo());
  art.append(ajustes);
  return art;
}

/** Fila de una capa suelta del catálogo que encaja con la búsqueda (no forma parte de una colección destacada). */
function filaCapa(c: EntradaCatalogo, ctx: CtxCapasDatos, en: boolean) {
  const p = ctx.proyecto();
  const activa = enPieza(p, c.id);
  const nombre = en ? c.nombre_en ?? c.nombre : c.nombre;
  const li = el('li', {className: 'cd-capa'});
  const b = el('button', {type: 'button', className: activa ? 'cd-quitar' : 'cd-anadir', textContent: activa ? (en ? 'Remove' : 'Quitar') : (en ? '+ Add' : '+ Añadir')});
  b.setAttribute('aria-label', `${activa ? (en ? 'Remove' : 'Quitar') : (en ? 'Add' : 'Añadir')} ${nombre}`);
  b.addEventListener('click', () => {
    if (activa) ctx.quitar(c.id);
    else {
      const t = ctx.tiempo();
      // En el segundo 0 entra ya visible (con revelado, en 0 s estaría a opacidad 0 y no se vería hasta reproducir).
      ctx.añadir(c, t <= 0.05 ? {desde: -0.05, revela: 0, fundido: 0} : {});
    }
    refrescar();
  });
  li.append(el('span', {}, el('b', {textContent: nombre}), el('small', {textContent: en ? c.fuente_en ?? c.fuente : c.fuente})), b);
  return li;
}

/** Pinta la sección entera: buscador, colecciones por tema (o resultados) y enlace al catálogo completo. */
export function pintarCapasDatos(caja: HTMLElement, ctx: CtxCapasDatos, idioma: Idioma) {
  ctxActual = ctx;
  cajaActual = caja;
  idiomaPanel = idioma;
  if (!catalogo.length) {
    void cargarCatalogo().then((c) => {
      catalogo = c;
      if (c.length) refrescar();
    });
  }
  const en = idioma === 'en';
  const foco = caja.contains(document.activeElement) ? document.activeElement?.id : '';
  caja.innerHTML = '';
  const buscar = el('input', {type: 'search', id: 'cd-buscar', value: consulta, autocomplete: 'off',
    placeholder: en ? 'Search: railways, cables, rivers…' : 'Buscar: trenes, cables, ríos…'});
  buscar.setAttribute('aria-label', en ? 'Search data layers' : 'Buscar capas de datos');
  buscar.addEventListener('input', () => {
    consulta = buscar.value;
    pintarResultados();
  });
  const cuerpo = el('div', {className: 'cd-cuerpo'});
  cuerpo.setAttribute('aria-live', 'polite');
  const pie = el('button', {type: 'button', className: 'cd-enlace cd-catalogo', id: 'cd-catalogo',
    textContent: en ? `Full catalogue (${catalogo.length || '…'} layers): rivers, population, climate… →` : `Catálogo completo (${catalogo.length || '…'} capas): ríos, población, clima… →`});
  pie.addEventListener('click', () => ctx.abrirCatalogo());
  const pintarResultados = () => {
    cuerpo.innerHTML = '';
    const q = consulta.trim();
    const cols = q ? buscarColecciones(q) : COLECCIONES;
    if (!q) {
      for (const tema of TEMAS) {
        const deTema = cols.filter((c) => c.tema === tema.id);
        if (!deTema.length) continue;
        cuerpo.append(el('h4', {className: 'cd-tema', textContent: en ? tema.en : tema.es}));
        for (const c of deTema) cuerpo.append(tarjeta(c, ctx, en));
      }
      return;
    }
    for (const c of cols) cuerpo.append(tarjeta(c, ctx, en));
    const enColeccion = new Set(cols.flatMap((c) => capasDe(c).map((x) => x.id)));
    const sueltas = catalogo.filter((c) => !enColeccion.has(c.id) && !COLECCIONES.some((k) => k.grupo === c.grupo) && capaEncaja(c, q)).slice(0, 6);
    if (sueltas.length) {
      const ul = el('ul', {className: 'cd-capas'});
      for (const c of sueltas) ul.append(filaCapa(c, ctx, en));
      cuerpo.append(el('h4', {className: 'cd-tema', textContent: en ? 'Other layers (no year control)' : 'Otras capas (sin control de año)'}), ul);
    }
    if (!cols.length && !sueltas.length) cuerpo.append(el('p', {className: 'cd-nota', textContent: en
      ? `Nothing for «${q}». Try railways, internet, cables, trade, rivers, cities, forests… or open the full catalogue.`
      : `Nada con «${q}». Prueba trenes, internet, cables, comercio, ríos, ciudades, bosques… o abre el catálogo completo.`}));
  };
  pintarResultados();
  caja.append(buscar, cuerpo, pie);
  if (foco) queueMicrotask(() => document.getElementById(foco)?.focus());
}
