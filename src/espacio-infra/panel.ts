// Pestaña «Cosmódromos» (Infraestructura espacial, docs/INFRAESTRUCTURA-ESPACIAL.md): puertos espaciales y plataformas
// de todas las naciones con su estado en 2026 (Launch Library 2), cohetes por país con medidas y fuente, e
// infraestructura de la Guerra Fría (URSS y EE. UU.). Buscar, filtrar por nación, estado y época, monitorear
// (lanzamientos 2025–2026 y programados), «Ver en el mapa», «Simular lanzamiento desde aquí» (misión de Starship con el
// cohete de la plataforma) y «Ver en Objetos» (pieza 3D separable). Los proyectos los arma servidor/espacio-infra-proyecto.mjs,
// el mismo módulo que usa el MCP. Textos en el idioma de la interfaz (data-no-traducir) y repintado con «ee-idioma».
import './panel.css';
import {coheteParaPlataforma, proyectoLanzamiento, proyectoPuerto, proyectoSitioGuerraFria, rumboDe} from '../../servidor/espacio-infra-proyecto.mjs';
import {idiomaActual} from '../i18n';
import type {Proyecto} from '../proyecto';

type Doble = {es: string; en: string};
type Pad = {id: string; ll2: number; nombre: Doble; en: [number, number]; precision: string; estado: string; confirmado: boolean;
  lanzamientos: Record<string, number>; ultimo: string | null; proximos: number; siguiente: string | null; cohetes: string[]; nota?: Doble; wiki?: string};
type Puerto = {id: string; nombre: Doble; pais: string; operador: Doble; territorio?: Doble; en: [number, number]; estado: string;
  lanzamientos: Record<string, number>; proximos: number; cohetes: string[]; plataformas: Pad[]; fuente: Doble};
type Cohete = {clave: string; nombre: Doble; pais: string; estado: string; epocas: string[]; fabricante: string; primerVuelo: number | null;
  ultimoVuelo?: number; alto: number | null; diametro: number | null; fuentes: Doble[]; modelo: boolean; pieza: string | null; motivo?: Doble; nota?: Doble;
  lanzamientos: Record<string, number>};
type Sitio = {id: string; pais: string; tipo: string; tipoNombre: Doble; nombre: Doble; en: [number, number]; precision: string; anos: [number, number | null];
  cohetes: string[]; hecho: Doble; fuente: Doble; verificacion?: {estado: string; url: string | null; nota: Doble}};
type Datos = {consulta: string; anio: number; fuentes: Record<string, Doble>; naciones: Record<string, Doble & {iso: string}>;
  estados: Record<string, Doble>; tipos: Record<string, Doble>; puertos: Puerto[]; cohetes: Cohete[]; guerraFria: Sitio[]};

interface Opciones {
  abrirProyecto: (datos: Proyecto, momento?: number) => void;
  pedirAlChat: (texto: string) => void;
  verObjeto: (clave: string) => void;
}

const en = () => idiomaActual() === 'en';
const T = (es: string, ing: string) => (en() ? ing : es);
const L = (d?: Doble | null) => (d ? (en() ? d.en : d.es) : '');
const crear = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const n = document.createElement(tag);
  if (clase) n.className = clase;
  if (texto) n.textContent = texto;
  return n;
};
const boton = (texto: string, clase = '', titulo = '') => {
  const b = crear('button', clase, texto);
  b.type = 'button';
  if (titulo) b.title = titulo;
  return b;
};
const num = (x: number | null | undefined, dec = 1) => (x == null ? '—' : x.toLocaleString(en() ? 'en-US' : 'es-ES', {maximumFractionDigits: dec}));
const fecha = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString(en() ? 'en-GB' : 'es-ES', {day: 'numeric', month: 'short', year: 'numeric'}) : '—');
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const coord = ([lon, lat]: [number, number]) => `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(4)}° ${lon >= 0 ? 'E' : (en() ? 'W' : 'O')}`;
const SVGNS = 'http://www.w3.org/2000/svg';

/** Color de cada estado (con texto siempre al lado: el color nunca es la única señal). */
const COLOR_ESTADO: Record<string, string> = {activa: '#2F8A4C', 'activa-2025': '#3A7CA5', preparacion: '#B7791F', construccion: '#7A5AA6', espera: '#8A8580', inactiva: '#5B5650'};
const COLOR_BLOQUE: Record<string, string> = {SUN: '#C0392B', USA: '#2E5C9A'};
const ESTADO_COHETE: Record<string, Doble> = {servicio: {es: 'En servicio', en: 'In service'}, desarrollo: {es: 'En desarrollo', en: 'In development'}, retirado: {es: 'Retirado', en: 'Retired'}};

export const iniciarInfraEspacial = (o: Opciones) => {
  const capa = document.getElementById('cosmodromos');
  if (!capa) return;
  capa.dataset.noTraducir = '';
  // Lo que se teclea aquí (búsqueda) no llega a los atajos del editor.
  capa.addEventListener('keydown', (e) => e.stopPropagation());
  let datos: Datos | null = null;
  let mundo: {d: string; viewBox: string} | null = null;
  let epoca: 'actual' | 'guerra-fria' = 'actual';
  let pais = '';
  let estado = '';
  let texto = '';
  let sel = '';
  let formato: '16:9' | '9:16' = '16:9';
  let idiomaVideo: 'es' | 'en' | null = null;
  let estadoCohete = '';
  const cont = crear('div', 'gal-contenedor ei');
  capa.append(cont);
  const idiomaDelVideo = () => idiomaVideo ?? (en() ? 'en' : 'es');

  const puertosFiltrados = () => {
    if (!datos) return [];
    const q = norm(texto.trim());
    return datos.puertos.filter((p) => (!pais || p.pais === pais) && (!estado || p.plataformas.some((x) => x.estado === estado))
      && (!q || norm([p.nombre.es, p.nombre.en, p.id, ...p.plataformas.flatMap((x) => [x.nombre.es, x.nombre.en]), ...p.cohetes,
        ...p.cohetes.map((k) => datos!.cohetes.find((c) => c.clave === k)).flatMap((c) => (c ? [c.nombre.es, c.nombre.en] : []))].join(' ')).includes(q)));
  };
  const sitiosFiltrados = () => {
    if (!datos) return [];
    const q = norm(texto.trim());
    return datos.guerraFria.filter((s) => (!pais || s.pais === pais) && (!estado || s.tipo === estado)
      && (!q || norm([s.nombre.es, s.nombre.en, s.tipoNombre.es, s.tipoNombre.en, s.hecho.es, s.hecho.en].join(' ')).includes(q)));
  };
  const cohetesFiltrados = () => (datos?.cohetes ?? []).filter((c) => c.epocas.includes(epoca) && (!pais || c.pais === pais)
    && (!estadoCohete || c.estado === estadoCohete) && (!texto.trim() || norm(`${c.nombre.es} ${c.nombre.en} ${c.clave} ${c.fabricante}`).includes(norm(texto.trim()))));

  const abrir = (p: Record<string, unknown>, momento = 1) => o.abrirProyecto(p as unknown as Proyecto, momento);

  // ── Piezas de la interfaz ──
  const chip = (etiqueta: string, activo: boolean, al: () => void, extra: Partial<HTMLButtonElement> = {}) => {
    const b = boton(etiqueta, 'gal-chip');
    b.setAttribute('aria-pressed', String(activo));
    Object.assign(b, extra);
    b.addEventListener('click', al);
    return b;
  };
  const grupo = (etiqueta: string, hijos: HTMLElement[], id = '') => {
    const g = crear('div', 'ei-grupo');
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', etiqueta);
    if (id) g.id = id;
    g.append(crear('span', 'ei-etq', etiqueta), ...hijos);
    return g;
  };
  const insignia = (est: string, textoEst: string) => {
    const s = crear('span', 'ei-estado', textoEst);
    s.style.setProperty('--c', COLOR_ESTADO[est] ?? COLOR_BLOQUE[est] ?? '#8A8580');
    return s;
  };
  const kpi = (valor: string, etiqueta: string, nota = '') => {
    const k = crear('div', 'ei-kpi');
    k.append(crear('strong', 'ei-kpi-v', valor), crear('span', 'ei-kpi-e', etiqueta));
    if (nota) k.append(crear('span', 'ei-kpi-n', nota));
    return k;
  };

  const pintarMapa = (marco: HTMLElement) => {
    marco.replaceChildren();
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('viewBox', mundo?.viewBox ?? '0 0 360 150');
    svg.setAttribute('class', 'ei-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', epoca === 'actual' ? T('Mapa de puertos espaciales por estado', 'Map of spaceports by status')
      : T('Mapa de sitios de la Guerra Fría', 'Map of Cold War sites'));
    if (mundo) {
      const tierra = document.createElementNS(SVGNS, 'path');
      tierra.setAttribute('d', mundo.d);
      tierra.setAttribute('class', 'ei-tierra');
      svg.append(tierra);
    }
    for (let lat = -60; lat <= 90; lat += 30) {
      const l = document.createElementNS(SVGNS, 'line');
      l.setAttribute('x1', '0'); l.setAttribute('x2', '360'); l.setAttribute('y1', String(90 - lat)); l.setAttribute('y2', String(90 - lat));
      l.setAttribute('class', 'ei-reticula');
      svg.append(l);
    }
    const punto = (id: string, [lon, lat]: [number, number], color: string, r: number, titulo: string) => {
      const g = document.createElementNS(SVGNS, 'g');
      g.setAttribute('class', `ei-punto${id === sel ? ' sel' : ''}`);
      g.setAttribute('transform', `translate(${(lon + 180).toFixed(2)} ${(90 - lat).toFixed(2)})`);
      g.dataset.id = id;
      const c = document.createElementNS(SVGNS, 'circle');
      c.setAttribute('r', String(r));
      c.setAttribute('fill', color);
      const t = document.createElementNS(SVGNS, 'title');
      t.textContent = titulo;
      g.append(t, c);
      g.addEventListener('click', () => elegir(id));
      svg.append(g);
    };
    if (epoca === 'actual') {
      const lista = puertosFiltrados();
      for (const p of [...lista].reverse()) {
        const n = p.lanzamientos[datos!.anio] + p.lanzamientos[datos!.anio - 1];
        punto(p.id, p.en, COLOR_ESTADO[p.estado], Math.max(1.6, Math.min(4.4, 1.4 + Math.sqrt(n) * 0.28)), `${L(p.nombre)} · ${L(datos!.estados[p.estado])}`);
      }
    } else for (const s of sitiosFiltrados()) punto(s.id, s.en, COLOR_BLOQUE[s.pais] ?? '#8A8580', 2.2, `${L(s.nombre)} · ${s.anos[0]}–${s.anos[1] ?? T('hoy', 'today')}`);
    const leyenda = crear('div', 'ei-leyenda');
    if (epoca === 'actual') {
      for (const k of Object.keys(COLOR_ESTADO)) leyenda.append(insignia(k, L(datos!.estados[k])));
      leyenda.append(crear('span', 'ei-tenue', T('· tamaño = lanzamientos 2025–2026', '· size = 2025–2026 launches')));
    } else leyenda.append(insignia('SUN', L(datos!.naciones.SUN)), insignia('USA', L(datos!.naciones.USA)));
    marco.append(svg, leyenda);
  };

  const tarjetaPuerto = (p: Puerto) => {
    const b = crear('button', 'ei-fila');
    b.type = 'button';
    b.dataset.id = p.id;
    b.setAttribute('aria-pressed', String(p.id === sel));
    const cab = crear('span', 'ei-fila-cab');
    cab.append(crear('span', 'ei-pais', p.pais), crear('strong', 'ei-fila-n', L(p.nombre)));
    const n25 = p.lanzamientos[datos!.anio - 1];
    const n26 = p.lanzamientos[datos!.anio];
    const pie = crear('span', 'ei-fila-pie');
    pie.append(insignia(p.estado, L(datos!.estados[p.estado])),
      crear('span', 'ei-tenue', `${p.plataformas.length} ${p.plataformas.length === 1 ? T('plataforma', 'pad') : T('plataformas', 'pads')} · ${datos!.anio}: ${n26} · ${datos!.anio - 1}: ${n25}${p.proximos ? ` · ${T('programados', 'scheduled')}: ${p.proximos}` : ''}`));
    b.append(cab, pie);
    b.addEventListener('click', () => elegir(p.id));
    return b;
  };
  const tarjetaSitio = (s: Sitio) => {
    const b = crear('button', 'ei-fila');
    b.type = 'button';
    b.dataset.id = s.id;
    b.setAttribute('aria-pressed', String(s.id === sel));
    const cab = crear('span', 'ei-fila-cab');
    cab.append(crear('span', 'ei-pais', s.pais === 'SUN' ? T('URSS', 'USSR') : s.pais), crear('strong', 'ei-fila-n', L(s.nombre)));
    const pie = crear('span', 'ei-fila-pie');
    pie.append(insignia(s.pais, L(s.tipoNombre)), crear('span', 'ei-tenue', `${s.anos[0]}–${s.anos[1] ?? T('hoy', 'today')}`));
    b.append(cab, pie);
    b.addEventListener('click', () => elegir(s.id));
    return b;
  };

  const detallePuerto = (p: Puerto) => {
    const d = crear('section', 'ei-detalle');
    d.setAttribute('aria-labelledby', 'ei-det-t');
    const cab = crear('div', 'ei-det-cab');
    const tx = crear('div');
    const h = crear('h2', '', L(p.nombre));
    h.id = 'ei-det-t';
    tx.append(h, crear('p', 'ei-tenue', [L(datos!.naciones[p.pais]), L(p.operador), p.territorio ? `${T('Territorio', 'Territory')}: ${L(p.territorio)}` : ''].filter(Boolean).join(' · ')));
    const acc = crear('div', 'ei-acciones');
    const bVer = boton(T('Ver en el mapa', 'View on the map'), 'primario', T('Abre el puerto en el editor con sus plataformas y cohetes a escala real', 'Opens the spaceport in the editor with its pads and rockets at real scale'));
    bVer.dataset.accion = 'ver';
    bVer.addEventListener('click', () => abrir(proyectoPuerto(datos, p, {idioma: idiomaDelVideo(), formato}).proyecto, 2));
    const bChat = boton(T('Pedir al chat', 'Ask the chat'), '', T('Escribe el pedido en el chat de Claude, sin enviarlo', 'Writes the request in the Claude chat, without sending it'));
    bChat.addEventListener('click', () => o.pedirAlChat(T(`Cuenta en un vídeo de 30 s qué se lanza desde ${p.nombre.es} en ${datos!.anio} (infraestructura_espacial y simular_lanzamiento_desde)`,
      `Tell in a 30 s video what launches from ${p.nombre.en} in ${datos!.anio} (infraestructura_espacial and simular_lanzamiento_desde)`)));
    acc.append(bVer, bChat);
    cab.append(tx, acc);
    const tabla = crear('table', 'ei-tabla');
    const thead = crear('thead');
    const trh = crear('tr');
    for (const c of [T('Plataforma', 'Pad'), T('Coordenadas', 'Coordinates'), T('Estado', 'Status'), String(datos!.anio - 1), String(datos!.anio),
      T('Último · próximo', 'Last · next'), T('Cohetes', 'Rockets'), T('Simular', 'Simulate')]) {
      const th = crear('th', '', c);
      th.scope = 'col';
      trh.append(th);
    }
    thead.append(trh);
    const tbody = crear('tbody');
    const porClave = new Map(datos!.cohetes.map((c) => [c.clave, c]));
    for (const x of p.plataformas) {
      const tr = crear('tr');
      tr.dataset.pad = x.id;
      const tdN = crear('td');
      tdN.append(crear('strong', '', L(x.nombre)));
      if (x.nota) tdN.append(crear('span', 'ei-nota', L(x.nota)));
      const tdC = crear('td', 'ei-mono', coord(x.en));
      if (x.precision === 'complejo') tdC.append(crear('span', 'ei-nota', T('precisión de complejo', 'complex-level precision')));
      const tdE = crear('td');
      tdE.append(insignia(x.estado, L(datos!.estados[x.estado])));
      if (!x.confirmado) tdE.append(crear('span', 'ei-nota ei-sin', T('sin confirmar', 'unconfirmed')));
      const tdR = crear('td');
      for (const k of x.cohetes) {
        const c = porClave.get(k);
        if (!c) continue;
        const s = crear('span', `ei-cohete${c.modelo ? ' con-modelo' : ''}`, L(c.nombre));
        s.title = c.modelo ? T('Pieza 3D a escala real', 'Real-scale 3D piece') : `${T('Sin modelo', 'No model')}: ${L(c.motivo)}`;
        tdR.append(s);
      }
      // Simular: cohete de la plataforma (o el que se elija), rumbo típico del puerto.
      const tdS = crear('td', 'ei-sim');
      const {cohete, sustituto} = coheteParaPlataforma(datos, p, x);
      const selC = crear('select');
      selC.setAttribute('aria-label', `${T('Cohete para simular desde', 'Rocket to simulate from')} ${L(x.nombre)}`);
      const conModelo = datos!.cohetes.filter((c) => c.modelo && c.pieza && c.epocas.includes('actual'));
      for (const c of [...conModelo].sort((a, b) => Number(b.pais === p.pais) - Number(a.pais === p.pais))) {
        const op = crear('option', '', `${L(c.nombre)}${c.pais === p.pais ? '' : ` (${c.pais})`}`);
        op.value = c.clave;
        op.selected = c.clave === cohete.clave;
        selC.append(op);
      }
      const bSim = boton(T('Simular lanzamiento', 'Simulate launch'), 'primario ei-bsim',
        `${T('Rumbo', 'Heading')} ${rumboDe(p.id).rumbo}° · ${L(rumboDe(p.id).fuente)}`);
      bSim.dataset.accion = 'simular';
      bSim.addEventListener('click', () => {
        const r = proyectoLanzamiento(datos, p, x, {cohete: selC.value, idioma: idiomaDelVideo(), formato});
        abrir(r.proyecto, 3);
      });
      tdS.append(selC, bSim);
      if (sustituto) tdS.append(crear('span', 'ei-nota', `${L(sustituto.nombre)}: ${T('sin modelo verificado', 'no verified model')}`));
      tr.append(tdN, tdC, tdE, crear('td', 'ei-num', String(x.lanzamientos[datos!.anio - 1] ?? 0)), crear('td', 'ei-num', String(x.lanzamientos[datos!.anio] ?? 0)),
        crear('td', 'ei-tenue', `${fecha(x.ultimo)} · ${fecha(x.siguiente)}`), tdR, tdS);
      tbody.append(tr);
    }
    tabla.append(thead, tbody);
    const envoltura = crear('div', 'ei-tabla-env');
    envoltura.tabIndex = 0;
    envoltura.setAttribute('role', 'region');
    envoltura.setAttribute('aria-label', T('Plataformas del puerto', 'Spaceport pads'));
    envoltura.append(tabla);
    d.append(cab, envoltura, crear('p', 'ei-fuente', `${T('Fuente', 'Source')}: ${L(p.fuente)}. ${T('Rumbo de la simulación', 'Simulation heading')}: ${rumboDe(p.id).rumbo}° (${L(rumboDe(p.id).fuente)}).`));
    return d;
  };

  const detalleSitio = (s: Sitio) => {
    const d = crear('section', 'ei-detalle');
    d.setAttribute('aria-labelledby', 'ei-det-t');
    const cab = crear('div', 'ei-det-cab');
    const tx = crear('div');
    const h = crear('h2', '', L(s.nombre));
    h.id = 'ei-det-t';
    const precision: Record<string, Doble> = {plataforma: {es: 'coordenada de la plataforma', en: 'pad coordinate'}, instalacion: {es: 'coordenada de la instalación', en: 'facility coordinate'},
      zona: {es: 'coordenada de la base o ciudad (el campo ocupa decenas de km)', en: 'base or town coordinate (the field spans tens of km)'}};
    tx.append(h, crear('p', 'ei-tenue', `${L(datos!.naciones[s.pais])} · ${L(s.tipoNombre)} · ${s.anos[0]}–${s.anos[1] ?? T('hoy', 'today')}`),
      crear('p', '', L(s.hecho)), crear('p', 'ei-mono ei-tenue', `${coord(s.en)} · ${L(precision[s.precision])}`));
    const acc = crear('div', 'ei-acciones');
    const bVer = boton(T('Ver en el mapa', 'View on the map'), 'primario', T('Abre el sitio en el editor', 'Opens the site in the editor'));
    bVer.dataset.accion = 'ver';
    bVer.addEventListener('click', () => abrir(proyectoSitioGuerraFria(datos, s, {idioma: idiomaDelVideo(), formato}).proyecto, 2));
    acc.append(bVer);
    cab.append(tx, acc);
    const cohetes = s.cohetes.map((k) => datos!.cohetes.find((c) => c.clave === k)).filter((c): c is Cohete => Boolean(c));
    const lista = crear('div', 'ei-chips');
    for (const c of cohetes) {
      const b = boton(L(c.nombre), `gal-chip${c.modelo ? ' con-modelo' : ''}`, c.modelo ? T('Ver la pieza 3D en Objetos', 'View the 3D piece in Objects') : `${T('Sin modelo', 'No model')}: ${L(c.motivo)}`);
      if (c.modelo && c.pieza) b.addEventListener('click', () => o.verObjeto(c.pieza!));
      else b.disabled = true;
      lista.append(b);
    }
    const v = s.verificacion;
    const ESTV: Record<string, Doble> = {confirmado: {es: 'Años confirmados', en: 'Years confirmed'}, corregido: {es: 'Años corregidos con la fuente', en: 'Years corrected from the source'},
      parcial: {es: 'Inicio confirmado; final sin verificar', en: 'Start confirmed; end unverified'}, 'sin-verificar': {es: 'Años sin verificar', en: 'Years unverified'}};
    const pv = crear('p', 'ei-fuente');
    if (v) {
      pv.append(crear('strong', v.estado === 'sin-verificar' || v.estado === 'parcial' ? 'ei-sin' : '', L(ESTV[v.estado])), document.createTextNode(` · ${L(v.nota)}`));
      if (v.url) {
        const a = crear('a', '', T(' · ver fuente', ' · view source'));
        a.href = v.url;
        a.target = '_blank';
        a.rel = 'noopener';
        pv.append(a);
      }
    }
    d.append(cab, ...(cohetes.length ? [grupo(T('Cohetes y misiles', 'Rockets and missiles'), [lista])] : []), pv, crear('p', 'ei-fuente', `${T('Fuente', 'Source')}: ${L(s.fuente)}`));
    return d;
  };

  const tablaCohetes = () => {
    const sec = crear('section', 'ei-cohetes');
    sec.setAttribute('aria-labelledby', 'ei-coh-t');
    const h = crear('h2', '', epoca === 'actual' ? T(`Cohetes en ${datos!.anio}`, `Rockets in ${datos!.anio}`) : T('Cohetes y misiles de la Guerra Fría', 'Cold War rockets and missiles'));
    h.id = 'ei-coh-t';
    const filtros = grupo(T('Estado', 'Status'), [['', T('Todos', 'All')], ...Object.entries(ESTADO_COHETE).map(([k, v]) => [k, L(v)])].map(([k, t]) =>
      chip(t, estadoCohete === k, () => { estadoCohete = k; pintar(); })));
    const lista = cohetesFiltrados();
    const con = lista.filter((c) => c.modelo).length;
    const resumen = crear('p', 'ei-tenue', T(`${lista.length} cohetes · ${con} con pieza 3D a escala real (alto y diámetro con fuente, ±2 %) · ${lista.length - con} como ficha (motivo en cada fila)`,
      `${lista.length} rockets · ${con} with a real-scale 3D piece (sourced height and diameter, ±2 %) · ${lista.length - con} as fact sheets (reason on each row)`));
    resumen.setAttribute('role', 'status');
    const tabla = crear('table', 'ei-tabla');
    const trh = crear('tr');
    for (const c of [T('Cohete', 'Rocket'), T('Nación', 'Nation'), T('Estado', 'Status'), T('Alto × diámetro', 'Height × diameter'),
      `${T('Lanz.', 'Launches')} ${datos!.anio - 1} / ${datos!.anio}`, T('Fuente', 'Source'), T('Pieza 3D', '3D piece')]) {
      const th = crear('th', '', c);
      th.scope = 'col';
      trh.append(th);
    }
    const thead = crear('thead');
    thead.append(trh);
    const tbody = crear('tbody');
    for (const c of lista) {
      const tr = crear('tr');
      tr.dataset.cohete = c.clave;
      const tdN = crear('td');
      tdN.append(crear('strong', '', L(c.nombre)), crear('span', 'ei-nota', [c.fabricante, c.primerVuelo ? `${T('primer vuelo', 'first flight')} ${c.primerVuelo}` : '',
        c.ultimoVuelo ? `${T('último', 'last')} ${c.ultimoVuelo}` : ''].filter(Boolean).join(' · ')));
      if (c.nota) tdN.append(crear('span', 'ei-nota', L(c.nota)));
      const tdE = crear('td');
      tdE.append(insignia(c.estado === 'servicio' ? 'activa' : c.estado === 'desarrollo' ? 'preparacion' : 'inactiva', L(ESTADO_COHETE[c.estado])));
      const tdM = crear('td', 'ei-mono', c.alto ? `${num(c.alto, 2)} × ${num(c.diametro, 2)} m` : c.diametro ? `— × ${num(c.diametro, 2)} m` : T('sin confirmar', 'unconfirmed'));
      const tdF = crear('td', 'ei-fuentes', c.fuentes.map(L).join(' · '));
      const td3 = crear('td');
      if (c.modelo && c.pieza) {
        const b = boton(T('Ver en Objetos', 'View in Objects'), 'gal-chip con-modelo', T('Pieza separable: cohete, plataforma y torre', 'Separable piece: rocket, pad and tower'));
        b.dataset.pieza = c.pieza;
        b.addEventListener('click', () => o.verObjeto(c.pieza!));
        td3.append(b);
      } else td3.append(crear('span', 'ei-nota', `${T('Ficha', 'Fact sheet')}: ${L(c.motivo)}`));
      tr.append(tdN, crear('td', '', L(datos!.naciones[c.pais]) || c.pais), tdE, tdM, crear('td', 'ei-num', `${c.lanzamientos[datos!.anio - 1] ?? 0} / ${c.lanzamientos[datos!.anio] ?? 0}`), tdF, td3);
      tbody.append(tr);
    }
    tabla.append(thead, tbody);
    const env = crear('div', 'ei-tabla-env');
    env.tabIndex = 0;
    env.setAttribute('role', 'region');
    env.setAttribute('aria-label', h.textContent ?? '');
    env.append(tabla);
    sec.append(h, filtros, resumen, env);
    return sec;
  };

  const elegir = (id: string) => {
    sel = id;
    pintar();
    document.getElementById('ei-det-t')?.closest('section')?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  };

  let pintadoEn = '';
  const pintar = () => {
    if (!datos) return;
    pintadoEn = idiomaActual();
    const foco = (document.activeElement as HTMLElement | null)?.id;
    const cab = crear('div', 'gal-cabecera');
    const textos = crear('div', 'gal-textos');
    textos.append(crear('h1', '', T('Infraestructura espacial', 'Space infrastructure')),
      crear('p', 'gal-sub', T(`Puertos espaciales, plataformas y cohetes de todas las naciones, y la infraestructura de la Guerra Fría. Datos a ${fecha(datos.consulta)}, con fuente en cada fila.`,
        `Spaceports, launch pads and rockets of every nation, plus Cold War infrastructure. Data as of ${fecha(datos.consulta)}, with a source on every row.`)));
    const lado = crear('div', 'ei-controles');
    lado.append(
      grupo(T('Época', 'Era'), [chip(T(`Actual (${datos.anio})`, `Current (${datos.anio})`), epoca === 'actual', () => { epoca = 'actual'; pais = ''; estado = ''; sel = ''; pintar(); }, {id: 'ei-epoca-actual'}),
        chip(T('Guerra Fría (1947–1991)', 'Cold War (1947–1991)'), epoca === 'guerra-fria', () => { epoca = 'guerra-fria'; pais = ''; estado = ''; sel = ''; pintar(); }, {id: 'ei-epoca-gf'})]),
      grupo(T('Formato', 'Format'), [chip('▭ 16:9', formato === '16:9', () => { formato = '16:9'; pintar(); }), chip('▯ 9:16', formato === '9:16', () => { formato = '9:16'; pintar(); })]),
      grupo(T('Idioma del vídeo', 'Video language'), [chip('ES', idiomaDelVideo() === 'es', () => { idiomaVideo = 'es'; pintar(); }), chip('EN', idiomaDelVideo() === 'en', () => { idiomaVideo = 'en'; pintar(); })]));
    cab.append(textos, lado);

    // Indicadores (monitor)
    const kpis = crear('div', 'ei-kpis');
    if (epoca === 'actual') {
      const pads = datos.puertos.flatMap((p) => p.plataformas);
      const sum = (a: number) => datos!.puertos.reduce((s, p) => s + (p.lanzamientos[a] ?? 0), 0);
      kpis.append(kpi(String(datos.puertos.filter((p) => ['activa', 'activa-2025'].includes(p.estado)).length), T('puertos activos', 'active spaceports'), T(`de ${datos.puertos.length} vigilados`, `of ${datos.puertos.length} monitored`)),
        kpi(String(pads.filter((x) => x.estado === 'activa').length), T(`plataformas con lanzamientos en ${datos.anio}`, `pads with launches in ${datos.anio}`), T(`de ${pads.length}`, `of ${pads.length}`)),
        kpi(num(sum(datos.anio), 0), T(`lanzamientos en ${datos.anio}`, `launches in ${datos.anio}`), T(`${num(sum(datos.anio - 1), 0)} en ${datos.anio - 1}`, `${num(sum(datos.anio - 1), 0)} in ${datos.anio - 1}`)),
        kpi(String(pads.reduce((s, x) => s + x.proximos, 0)), T('lanzamientos programados', 'scheduled launches'), T('según Launch Library 2', 'per Launch Library 2')));
    } else {
      kpis.append(kpi(String(datos.guerraFria.filter((s) => s.pais === 'SUN').length), T('sitios de la URSS', 'Soviet sites')),
        kpi(String(datos.guerraFria.filter((s) => s.pais === 'USA').length), T('sitios de EE. UU.', 'US sites')),
        kpi(String(datos.guerraFria.filter((s) => s.tipo === 'silos' || s.tipo === 'museo').length), T('campos de silos y silos museo', 'silo fields and silo museums')),
        kpi(String(datos.cohetes.filter((c) => c.epocas.includes('guerra-fria')).length), T('cohetes y misiles de época', 'period rockets and missiles')));
    }

    // Filtros
    const filtros = crear('div', 'ei-filtros');
    const lab = crear('label', 'ei-buscar');
    const q = crear('input');
    q.type = 'search';
    q.id = 'ei-buscar';
    q.autocomplete = 'off';
    q.value = texto;
    q.placeholder = epoca === 'actual' ? T('Baikonur, SLC-40, Falcon 9, Larga Marcha…', 'Baikonur, SLC-40, Falcon 9, Long March…') : T('Baikonur, Minuteman, Apolo…', 'Baikonur, Minuteman, Apollo…');
    lab.append(crear('span', 'ei-etq', T('Buscar', 'Search')), q);
    let espera = 0;
    q.addEventListener('input', () => {
      clearTimeout(espera);
      espera = window.setTimeout(() => { texto = q.value; pintar(); }, 160);
    });
    const naciones = [...new Set((epoca === 'actual' ? datos.puertos.map((p) => p.pais) : datos.guerraFria.map((s) => s.pais)))];
    const selP = crear('select');
    selP.id = 'ei-pais';
    selP.append(new Option(T('Todas las naciones', 'All nations'), ''));
    for (const k of naciones.sort((a, b) => L(datos!.naciones[a]).localeCompare(L(datos!.naciones[b])))) {
      const n = epoca === 'actual' ? datos.puertos.filter((p) => p.pais === k).length : datos.guerraFria.filter((s) => s.pais === k).length;
      selP.append(new Option(`${L(datos.naciones[k])} (${n})`, k, false, k === pais));
    }
    selP.addEventListener('change', () => { pais = selP.value; sel = ''; pintar(); });
    const labP = crear('label', 'ei-sel');
    labP.append(crear('span', 'ei-etq', T('Nación', 'Nation')), selP);
    const selE = crear('select');
    selE.id = 'ei-estado';
    selE.append(new Option(epoca === 'actual' ? T('Todos los estados', 'All statuses') : T('Todos los tipos', 'All types'), ''));
    for (const [k, v] of Object.entries(epoca === 'actual' ? datos.estados : datos.tipos)) selE.append(new Option(L(v), k, false, k === estado));
    selE.addEventListener('change', () => { estado = selE.value; pintar(); });
    const labE = crear('label', 'ei-sel');
    labE.append(crear('span', 'ei-etq', epoca === 'actual' ? T('Estado', 'Status') : T('Tipo', 'Type')), selE);
    filtros.append(lab, labP, labE);

    // Mapa + lista
    const cuerpo = crear('div', 'ei-cuerpo');
    const marco = crear('figure', 'ei-mapa');
    pintarMapa(marco);
    const lista = crear('div', 'ei-lista');
    lista.setAttribute('role', 'list');
    lista.setAttribute('aria-label', epoca === 'actual' ? T('Puertos espaciales', 'Spaceports') : T('Sitios de la Guerra Fría', 'Cold War sites'));
    const filas = epoca === 'actual' ? puertosFiltrados().map(tarjetaPuerto) : sitiosFiltrados().map(tarjetaSitio);
    for (const f of filas) {
      const li = crear('div');
      li.setAttribute('role', 'listitem');
      li.append(f);
      lista.append(li);
    }
    const cuenta = crear('p', 'ei-cuenta', T(`${filas.length} resultados`, `${filas.length} results`));
    cuenta.setAttribute('role', 'status');
    if (!filas.length) lista.append(crear('p', 'ei-tenue', T('Nada con estos filtros. Borra la búsqueda o elige «Todas las naciones».', 'Nothing matches these filters. Clear the search or pick «All nations».')));
    const columna = crear('div', 'ei-columna');
    columna.append(filtros, cuenta, lista);
    cuerpo.append(marco, columna);

    // Detalle: el elegido o, si no hay, el primero de la lista
    const elegido = epoca === 'actual' ? (puertosFiltrados().find((p) => p.id === sel) ?? puertosFiltrados()[0]) : (sitiosFiltrados().find((s) => s.id === sel) ?? sitiosFiltrados()[0]);
    if (elegido && !sel) sel = elegido.id;
    const detalle = elegido ? (epoca === 'actual' ? detallePuerto(elegido as Puerto) : detalleSitio(elegido as Sitio)) : crear('div');
    for (const b of lista.querySelectorAll<HTMLElement>('.ei-fila')) b.setAttribute('aria-pressed', String(b.dataset.id === sel));
    for (const g of marco.querySelectorAll<SVGGElement>('.ei-punto')) g.classList.toggle('sel', g.dataset.id === sel);

    const pie = crear('p', 'ei-fuente', `${T('Fuentes', 'Sources')}: ${L(datos.fuentes.ll2)} ${L(datos.fuentes.wikidata)} ${T('Mapa: Natural Earth.', 'Map: Natural Earth.')} ${T('Actualizar: node scripts/espacio/generar-infra.mjs --actualizar.', 'Update: node scripts/espacio/generar-infra.mjs --actualizar.')}`);
    cont.replaceChildren(cab, kpis, cuerpo, detalle, tablaCohetes(), pie);
    if (foco) document.getElementById(foco)?.focus();
    if (foco === 'ei-buscar') {
      const i = document.getElementById('ei-buscar') as HTMLInputElement | null;
      i?.setSelectionRange(i.value.length, i.value.length);
    }
    capa.dataset.listo = '1';
  };

  let montada = false;
  const montar = () => {
    if (montada) return;
    montada = true;
    cont.replaceChildren(crear('p', 'gal-tenue', T('Cargando la infraestructura espacial…', 'Loading space infrastructure…')));
    const traer = (r: string) => fetch(new URL(r, document.baseURI)).then((x) => (x.ok ? x.json() : Promise.reject(new Error(`${r}: ${x.status}`))));
    void Promise.all([traer('datos/espacio/infraestructura.json'), traer('datos/espacio/mundo.json').catch(() => null)]).then(([d, m]) => {
      datos = d as Datos;
      mundo = m as typeof mundo;
      pintar();
    }).catch((e) => cont.replaceChildren(crear('p', 'gal-aviso', `public/datos/espacio/infraestructura.json: ${String(e)}`)));
  };
  document.addEventListener('ee-vista', (e) => { if ((e as CustomEvent).detail === 'cosmodromos') montar(); });
  if (!capa.hidden) montar();
  window.addEventListener('ee-idioma', () => { if (datos && idiomaActual() !== pintadoEn) pintar(); });
};
